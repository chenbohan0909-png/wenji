// One independent music bus. Only decoded Sound tracks enter it; speech stays separate.
const music15=(()=>{
 let waiting=!location.hash
 let ctx,bus,playing,requested='N',loading='',ticket=0,off=localStorage.wjMusicOff==='1'
 const clips=new Map(),talking=new Set(),recording=new Set()
 // Enter just before the first clear attack. Subsequent loops retain the full track.
 const entry={N:.21,S:.75,W:0,E:.99}
 const download=key=>fetch('bgm/'+key+'.mp3').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
 let lobby=off?null:download('N')
 function paint(){
  for(const b of document.querySelectorAll('.music15')){
   b.setAttribute('aria-pressed',String(!off))
   b.setAttribute('aria-label',off?'开启背景音乐':'关闭背景音乐')
   b.title=b.getAttribute('aria-label')
  }
  const box=document.querySelector('#musicSetting15')
  if(box)box.checked=!off
 }
 function level(quick=false){
  if(!bus)return
  const v=off||document.hidden||recording.size ? 0 : talking.size ? .042 : .34
  const g=bus.gain,t=ctx.currentTime
  g.cancelScheduledValues(t);g.setTargetAtTime(v,t,v===0 ? .009 : talking.size ? .04 : playing&&!quick ? .22 : .025)
 }
 function track(key){
  if(!clips.has(key)){
   const bytes=key==='N'&&lobby?lobby:download(key)
   if(key==='N')lobby=null
   const request=bytes.then(b=>{
    if(!b)throw Error()
    return ctx.decodeAudioData(b)
   }).catch(e=>{clips.delete(key);throw e})
   clips.set(key,request)
  }
  return clips.get(key)
 }
 async function sync(){
  if(!ctx||off||document.hidden||ctx.state==='closed')return
  const key=requested
  if(playing?.key===key){if(loading){ticket++;loading=''}return}
  if(loading===key)return
  const id=++ticket;loading=key
  try{
   const data=await track(key)
   if(id!==ticket||off||document.hidden||requested!==key)return
   const src=ctx.createBufferSource(),gain=ctx.createGain(),now=ctx.currentTime
   src.buffer=data;src.loop=true;src.connect(gain);gain.connect(bus)
   gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(1,now+(playing ? .14 : .075))
   src.onended=()=>{src.disconnect();gain.disconnect()}
   src.start(now,entry[key])
   if(playing){
    const old=playing.gain.gain
    old.cancelScheduledValues(now);old.setValueAtTime(old.value,now)
    old.linearRampToValueAtTime(0,now+.14);playing.src.stop(now+.16)
   }
   playing={src,gain,key}
   document.body.dataset.music=key
  }catch{if(id===ticket&&playing){playing.gain.gain.setTargetAtTime(0,ctx.currentTime,.08);playing.src.stop(ctx.currentTime+.4);playing=null;delete document.body.dataset.music}}
  finally{if(id===ticket)loading=''}
 }
 function unlock(){
  if(waiting||off||document.hidden)return
  try{
   if(!ctx){
    ctx=new (window.AudioContext||window.webkitAudioContext)()
    bus=ctx.createGain();bus.gain.value=0;bus.connect(ctx.destination);level()
   }
   if(ctx.state!=='running')ctx.resume().catch(()=>{})
   sync()
  }catch{}
 }
 function mute(value){
  off=value
  try{localStorage.wjMusicOff=off?'1':'0'}catch{}
  paint();level(true)
  if(off){ticket++;loading='';if(ctx)ctx.suspend().catch(()=>{})}
  else unlock()
 }
 function add(parent,before=null){
  const b=document.createElement('button');b.type='button';b.className='music15'
  b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 17V6l11-2v11M9 9l11-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.4"/><ellipse cx="17" cy="15.5" rx="3" ry="2.4"/><path class="slash15" d="M3 3l18 18"/></svg>'
  b.onclick=()=>mute(!off)
  parent.insertBefore(b,before);paint()
 }
 function speech(a){
  const release=()=>{talking.delete(a);level()}
  a.addEventListener('playing',()=>{talking.add(a);level()})
  for(const event of ['ended','pause','error','emptied'])a.addEventListener(event,release)
  return a
 }
 function mic(){
  const id={};recording.add(id);level()
  return ()=>{recording.delete(id);level()}
 }
 for(const event of ['click','keydown','touchend'])document.addEventListener(event,e=>{
  if(!e.target.closest?.('.music15,#musicSetting15')&&(!ctx||ctx.state!=='running'||(!loading&&playing?.key!==requested)))unlock()
 },true)
 document.addEventListener('visibilitychange',()=>{
  level()
  if(document.hidden)ctx?.suspend().catch(()=>{})
  else unlock()
 })
 // Enter from a trusted click so browsers can start audio.
 unlock()
 return {enter(){waiting=false;unlock()},add,speech,mic,mute,paint,theme(key){requested=key;sync()}}
})()
