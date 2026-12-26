import {get,put,BlobPreconditionFailedError} from '@vercel/blob'
import {temporaryRooms} from '../kingdom/temporary-rooms.mjs'
import {RevisionConflict} from '../kingdom/room-codec.mjs'
import {redisRooms} from '../kingdom/redis-rooms.mjs'
import {waitUntil,getCache} from '@vercel/functions'
import {randomInt} from 'node:crypto'
import QRCode from 'qrcode'
import {room} from '../kingdom/engine.mjs'
import {play} from '../kingdom/adventure.mjs'
import {official} from '../kingdom/model.mjs'

const ttl=7200000
const storeMode=process.env.KINGDOM_ROOM_STORE || (process.env.KV_REST_API_URL?'redis':'blob')
const heartbeatInterval=storeMode==='redis'?3000:2200
let sessionStore
function initStore(){
 if(sessionStore || storeMode==='blob')return
 if(storeMode==='redis')sessionStore=redisRooms(process.env,ttl)
 else if(storeMode==='runtime')sessionStore=temporaryRooms(getCache({namespace:'kingdom-demo-v1'}),process.env.WENJI_ROUND_KEY,ttl)
 else throw Error('Unknown room store')
}
const conflict=e=>e instanceof BlobPreconditionFailedError||e instanceof RevisionConflict
const encode=r=>JSON.stringify(r,(k,v)=>v instanceof Set?[...v]:v instanceof Promise?undefined:v)
async function read(path){
 if(sessionStore){
  const {data,etag}=await sessionStore.load(path)
  if(!data)return {}
  const r=JSON.parse(data)
  if(r.g)r.g.seen=new Set(r.g.seen)
  return {r,etag}
 }
 const result=await get(path,{access:'private',useCache:false,headers:{"Accept-Encoding":"identity"}})
 if(!result)return {}
 const r=await new Response(result.stream).json()
 if(r.g)r.g.seen=new Set(r.g.seen)
 return {r,etag:result.blob.etag}
}
const save=(path,r,etag)=>sessionStore?sessionStore.save(path,encode(r),etag):put(path,encode(r),{
 access:'private',contentType:'application/octet-stream',addRandomSuffix:false,
 ...(etag?{allowOverwrite:true,ifMatch:etag}:{})
})
function recover(r){
 delete r.busyUntil
 delete r.pending
 if(!r.world){r.phase='未通过校验'}
 for(const p of r.players)if(p.wait){delete p.wait;p.note='行动推演中断，请重试。'}
 r.version++
}
// Keep the lease until all stages, including a chained world build, settle.
async function finish(path,r,etag){
 try{
  let last
  while(r.pending && last!==r.pending){last=r.pending;await last}
  await Promise.all(r.players.map(p=>p.wait?.task))
  delete r.pending
  delete r.busyUntil
 }catch{recover(r)}
 if(r.world&&!r.g)play(r,r.players[0].key,{op:"sync"},Date.now())
 if(r.g){
  const now=Date.now()
  for(const p of r.players)if(!p.gone)p.last=now
  r.end+=Math.max(0,now-r.g.last)
  r.g.last=now
 }
 r.touch=Date.now()
 for(let retry=0;;retry++){
  try{await save(path,r,etag);return}
  catch(e){
   if(!sessionStore||!conflict(e)||retry>=3)throw e
   await new Promise(resolve=>setTimeout(resolve,120+retry*160))
   if((await read(path)).etag!==etag)return
  }
 }
}
function snapshot(id,r,s){
 s.listening=!!r.players[s.me]?.listen
 if(s.adventure)s.narration={host:s.host,personal:s.mission,scene:s.places[s.players[s.me].pos],message:s.note||''}
 return {id,...s}
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const send=(data,code=200)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 const origin='https://'+req.headers.host
 const q=new URL(req.url,origin).searchParams
 try{
 if(req.method==='GET'&&q.get('channel')==='qr'&&/^\d{6}$/.test(q.get('r'))){
  res.setHeader('Content-Type','image/png')
  return res.end(await QRCode.toBuffer(origin+'/cat?r='+q.get('r'),{width:320}))
 }
 if(req.method!=='POST'||req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json'))return send({error:'请从试玩页面进入'},403)
 const signal=q.get('channel')==='signal'
 let {id,key,op,arg,round,epoch,uid,pass}=req.body||{}
 if(!/^[a-f0-9]{32}$/.test(key)||JSON.stringify(req.body).length>(signal?16000:2048))return send({error:'请求无效'},400)
 const create=op==='create'&&!signal
 if(create&&(!process.env.TRIAL_PIN||pass!==process.env.TRIAL_PIN))return send({error:'试玩口令不正确'},403)
 if(!create&&!/^\d{6}$/.test(id))return send({error:'请输入六位房间号'},400)
 initStore()
 for(let retry=0;retry<5;retry++){
  if(create)id=String(randomInt(100000,1000000))
  const path='rooms/'+id+'.json'
  let {r,etag}=await read(path)
  const now=Date.now()
  // A partner can finish readying just before this seat submits. Allow
  // the phase to catch up without resubmitting an already-applied action.
  const waitingForProposal=op==='submit' && r?.phase==='准备'
  const staleCache=storeMode==='runtime' && (!r || (op!=='join'&&!r.players.some(p=>p.key===key)))
  if(sessionStore&&!create && retry<4 && (staleCache || waitingForProposal ||
    (r&&Number.isSafeInteger(req.body.minVersion)&&r.version<req.body.minVersion))){
    await new Promise(resolve=>setTimeout(resolve,120+retry*75))
    continue
  }
  if(sessionStore && !create && r && Number.isSafeInteger(req.body.minVersion)&&r.version<req.body.minVersion)
    return send({error:'房间正在同步，请重试'},503)
  if(create){
    if(r&&now-r.touch<ttl)continue
    r=room(true)
  }else if(!r||now-r.touch>=ttl)return send({error:'房间不存在或已过期'},404)
  // The most recent successful sync can be newer than the stored heartbeat.
  // Leave a full ten seconds even when that sync skipped a redundant write.
  r.presenceGraceMs=10000+(storeMode==='redis'?heartbeatInterval:0)
  const seat=r.players.findIndex(p=>p.key===key)
  if(!create&&seat<0&&op!=='join')return send({error:'请重新入房'},403)
  if(waitingForProposal)return send({error:'请等双方准备好后再提交规则'},409)
  if(r.busyUntil>now){
   if(signal)return send([],503)
   if(r.g)for(const p of r.players)if(!p.gone)p.last=now
   if(op==='sync'&&seat>=0)return send(snapshot(id,r,play(r,key,{op:'sync'},now)))
   if(!r.players[seat]?.wait||!['move','npc','inspect'].includes(op))
    return send({error:'本轮推演中，请稍后再操作'},503)
   // Only a successful replacement writes a new ETag, invalidating the old result.
   try{
    const s=play(r,key,{op,arg,epoch,round,uid},now,official)
    if(r.players[seat].wait)return send(snapshot(id,r,s))
    delete r.busyUntil
    r.touch=now
    await save(path,r,etag)
    return send(snapshot(id,r,s))
   }catch(e){
    if(conflict(e))continue
    if(e.name==='Error')return send({error:e.message},400)
    throw e
   }
  }
  const expired=!!r.busyUntil
  if(expired)recover(r)
  let data,unlock
  const gate=new Promise(resolve=>{unlock=resolve})
  const ask=async(job,input,current)=>{
   if(!await gate)throw Object.assign(Error('请求已取消'),{stopRetry:true})
   if((r.calls||0)>=180)throw Object.assign(Error('本房间已达模型调用上限'),{stopRetry:true,budget:true})
   r.calls=(r.calls||0)+1
   try{return await official(job,input,current)}
   finally{
    // Sync requests cannot persist heartbeats while the model holds this revision.
    if(r.g)for(const p of r.players)if(!p.gone)p.last=Date.now()
   }
  }
  if(signal){
   if(seat<0||r.players.length!==2)return send([],403)
   r.boxes??=[[],[]]
   if(arg){
    if(!['offer','answer','ice','bye','hello'].includes(arg.kind))return send([],400)
    r.boxes[1-seat].push({msg:arg,until:now+15000})
    r.boxes[1-seat]=r.boxes[1-seat].slice(-30)
   }
   data=r.boxes[seat].splice(0).filter(x=>x.until>now).map(x=>x.msg)
   if(!arg&&!data.length&&!expired)return send([])
  }else{
   const version=r.version,last=r.players[seat]?.last||0
   try{
    const s=play(r,key,{op:create?'join':op,arg,epoch,round,uid},now,ask)
    data=snapshot(id,r,s)
   }catch(e){unlock(false);return send({error:e.message},400)}
   if(op==='sync'&&!expired&&version===r.version&&(!r.g||data.ended||now-last<heartbeatInterval))return send(data)
  }
  const asyncJob=r.pending||r.players.some(p=>p.wait?.task)
  if(asyncJob)r.busyUntil=now+115000
  r.touch=now
  try{
   const saved=await save(path,r,etag)
   if(create)console.info('kingdom-room-store',storeMode,'created')
   unlock(true)
   if(asyncJob)waitUntil(finish(path,r,saved.etag).catch(e=>{if(!conflict(e))console.error('room completion',e.name)}))
   return send(data)
  }catch(e){
   unlock(false)
   if(conflict(e)){
     if(retry===4)console.warn('room conflict',op,r.phase,etag?.length,etag?.startsWith('W/'))
     await new Promise(resolve=>setTimeout(resolve,40+randomInt(120)))
     continue
   }
   throw e
  }
 }
 send({error:'房间正在同步，请重试'},503)
 }catch(e){console.error('room storage',e.name,e.message?.slice(0,130));send({error:'房间服务暂不可用，请稍后再试'},503)}
}
