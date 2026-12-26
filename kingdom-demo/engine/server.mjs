import {openStore} from './audit-store.mjs'
import cast from './roles.js'
import {createHash} from 'node:crypto'
const approved=["Moon", "Cherry", "Chinese (Mandarin)_Reliable_Executive", "zh_female_xiaohe_uranus_bigtts", "zh_male_m191_uranus_bigtts", "Chinese (Mandarin)_Mature_Woman"]
const clips=[["check0", "e6ff7f7f195c22c874b73757c0c9c1ca738e885b7706e83536090b1fefc80ca5"], ["check1", "e61e8fbbe8f46eb6710bacde1fe05e947593181f89e9a5035076a5e84c04be2d"], ["mini2a", "29b8807dc1db905a93dd81a4de7ba693ede5790e4c5fa3fb84f0d244a95734ac"], ["six3a", "4a5c07fd8c80c4f2ef97c200e02dca21cba946f4c6cf6260822a7ffd290b394a"], ["six4a", "5298650835ded04377afae57c547ccd5a55d010059ad41495a77aa2be41accb5"], ["mini5a", "c83a34267f538cab3419191a33096215e03639b454df2c7a76c3c309f9fc2486"], ["check2", "690af111af837de8e08873cf9daa34e88bd1e9b19cbe40d006bcdb90b8e60da5"], ["check3", "717a866e3de3a98587899cde4b07f2f3bd49885dd6c15a3b209aa4f97df2a5db"], ["mini2b", "1520b61758403a2024e999c1c38ad860107f6ffc39953c33782695a5ae30ee7c"], ["six3b", "31252a0cbdd219254bd126d066208f82bcf80002520b9390c93d787631407d81"], ["six4b", "c063a3ef1f3571793ae14f0a8cd55b90dbd535e2eeee2094778e723a3395c116"], ["mini5b", "7129795c92ee4bcf13ae0c8b8c86d9f2ba9377ba92629d1ec43e22fbe45ed365"]]
import {line,withLeadIn} from './speech.mjs'
import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {start,display,move} from './play.mjs'
function scene(game){
 const state=display(game)
 const spoken=line({rev:game.rev},game)
 if(spoken)state.spoken=spoken
 return state
}
export function create(seal,open){
 const store=openStore()
 const local=Object.assign(async()=>{throw Error('offline')},{localOnly:true})
 const metric=(k,n)=>{try{store.event(k,n)}catch{ /* Do not expose diagnostics or interrupt a game. */ }}
 const sessions=new Map(),rates=new Map()
 return async(req,res,origin)=>{
  const started=performance.now()
  const send=(status,x,type='application/json')=>{
   if(status>=400)metric('http.'+status)
   if(req.url==='/move'&&status===200){metric('move.count');metric('move.ms',Math.round(performance.now()-started))}
   res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Permissions-Policy':'camera=(), geolocation=(), microphone=(self)','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"})
   res.end(Buffer.isBuffer(x)?x:JSON.stringify(x))
  }
  try{
   if(req.headers.host!==new URL(origin).host)return send(403,{})
   if(req.method==='GET'||req.method==='HEAD'){
    if(req.url==='/health')return send(200,{version:1,mode:'local'})
    return send(404,{})
   }
   if(req.method!=='POST'||!['/new','/move','/state','/speech','/feedback','/nominate'].includes(req.url))return send(404,{})
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{})
   const now=Date.now()
   for(const [k,s] of sessions)if(s.until<now&&!s.busy)sessions.delete(k)
   const bucket=Math.floor(now/10000)
   if(!rates.has(bucket)){rates.clear();rates.set(bucket,0)}
   rates.set(bucket,rates.get(bucket)+1)
   if(rates.get(bucket)>50){res.setHeader('Retry-After',Math.ceil((10000-now%10000)/1000));return send(429,{})}
   if(Number(req.headers['content-length'])>131072)return send(413,{})
   let data=req.body
   if(data===undefined){const buf=[];for await(const chunk of req)buf.push(chunk);data=JSON.parse(Buffer.concat(buf).toString())}
   if(Buffer.isBuffer(data)||typeof data==='string')data=JSON.parse(data.toString())
   if(!data||Array.isArray(data)||typeof data!=='object')return send(400,{})
   let key=req.headers['x-round'],old=sessions.get(key),g
   const ticket=data.ticket
   delete data.ticket
   if(Buffer.byteLength(JSON.stringify(data))>512)return send(413,{})
   if(key!==undefined){
    if(!/^[a-f0-9]{64}$/.test(key)||typeof ticket!=='string'||ticket.length>130000)return send(403,{})
    const restored=open(key,ticket)
    if(restored.until<=now)return send(403,{})
    if(!old||(!old.busy&&old.until<restored.until)){
     old=restored;sessions.set(key,old)
    }
   }
   if(req.url==='/nominate'){
    if(key)return send(400,{})
    try{return store.request(data)?send(202,{accepted:true}):send(400,{})}
    catch{return send(503,{})}
   }
   if(req.url==='/feedback'){
    if(!old||old.until<=Date.now())return send(403,{})
    if(old.busy||old.rated||old.game.phase!=='done')return send(409,{})
    try{if(!store.feedback(data))return send(400,{})}catch{return send(503,{})}
    old.rated=true
    return send(202,{accepted:true})
   }
   if(req.url==='/speech'){
    if(Object.hasOwn(data,'address'))return send(424,{})
    const round=old&&!old.busy&&old.until>Date.now()?old.game:null
    const text=line(data,round)
    if(!text)return send(403,{})
    try{
     const role=data.sample??data.example??round.role
     const fixed=data.example!==undefined||data.sample!==undefined
     if(!Number.isInteger(role)||!approved[role]||cast[role][4]!==approved[role])return send(403,{})
     let wav
     // 仅复用与本回合公开台词逐字匹配的同角色样音。
     const example=text===line({example:role})
     if(fixed||example||text===line({sample:role})){
      const [file,hash]=clips[role+(example?6:0)]
      wav=readFileSync(new URL('./'+file+'.wav',import.meta.url))
      if(createHash('sha256').update(wav).digest('hex')!==hash)return send(503,{})
     }else return send(424,{})
     if(data.rev&&(sessions.get(key)?.game.rev!==data.rev||old.busy||old.until<=Date.now()))return send(409,{})
     return send(200,withLeadIn(wav),'audio/wav')
    }catch(e){if(e.message==='offline')return send(424,{});if(e.message==='budget')return send(429,{});metric(e.name==='TimeoutError'?'voice.timeout':'voice.error');return send(503,{})}
   }
   if(req.url==='/state'){
    if(!old||old.until<=Date.now()||Object.keys(data).length)return send(403,{})
    if(old.busy)return send(409,{})
    return send(200,{...scene(old.game),ticket:seal(key,old)})
   }
   if(req.url==='/new'){
    if(key&&(!old||old.busy||!['exit','done'].includes(old.game.phase)))return send(409,{})
    if(Object.keys(data).some(k=>!['mode','theme','person','role','level'].includes(k))||('person' in data&&(typeof data.person!=='string'||data.person.length>32)))return send(400,{})
    if(sessions.size>=128)sessions.delete(sessions.keys().next().value)
    g=start(data,old?.game)
    if(old){sessions.delete(key);metric('round.again')}
    metric('round.new.'+g.mode)
    key=randomBytes(32).toString('hex')
   }else{
    if(!old||old.until<=Date.now())return send(403,{})
    if(old.busy)return send(409,{})
    if(data.rev!==old.game.rev){
     res.setHeader('X-Round-Error','stale-revision')
     return send(400,{})
    }
    old.busy=true
    try{
     g=await move(old.game,data,local)
    }catch(e){return send(e.message==='model'?503:400,{})}
    finally{old.busy=false}
   }
   if(g.gap){
    try{store.gap(g.gap)}catch{metric('store.error')}
    delete g.gap
   }
   const began=req.url==='/new'?Date.now():old.began
   const tokens=req.url==='/new'?0:old.tokens
   if(req.url==='/move'&&data.op==='ask'&&g.counts[0]>old.game.counts[0]){
    metric('question.count');metric('question.ms',Math.round(performance.now()-started))
   }
   if(g.phase==='done'){
    metric('round.done.'+g.mode)
    metric('round.actions.'+g.mode,g.counts[0]+g.counts[1])
    metric('round.elapsedMs.'+g.mode,Math.max(0,Date.now()-began))
    metric('round.tokens.'+g.mode,tokens)
   }
   if(g.phase==='exit'){
    metric('round.exit')
    // Keep only the public exit state and rematch metadata. No private notes or lock.
    const {role,level,opening,mode,topic,turn,phase,rev,result,limit,counts,first,recent}=g
    g={role,level,opening,mode,topic,turn,phase,rev,result,limit,counts,first,recent,history:[]}
   }
   sessions.set(key,{game:g,began,tokens,until:Date.now()+3600000})
   return send(200,{...scene(g),ticket:seal(key,sessions.get(key)),...req.url==='/new'?{key}:{}})
  }catch{return send(400,{})}
 }
}
