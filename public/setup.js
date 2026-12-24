// 私密人名只从输入框传给 /new。会话凭证和对局草稿仅驻留内存。
const openSetup=(()=>{
 music15.add($('#pick .rail'))
 music15.add($('#ready .crest'),$('#dismiss'))
 const box=$('#ready'),options=$('#options'),round=$('#round'),secret=$('#secret')
 const modes=['solo','bot','dual'],titles=['我来猜','AI 来猜','双向对猜'],levels=['简单','普通','困难']
 let hasMic=false
 let mode,level,rec,key='',game=null,busy=false,draft='',listening=null,player=null,sequence=0
 const local=true
 // 保持普通文本框，让系统输入法正常组词。遮挡只在显示层处理。
 let composing=false
 let started=null,elapsed=0,speaking=false,transcribing=false,recorded=false,back=null
 function clock(){
  const now=performance.now()
  if(started!==null)elapsed+=now-started
  started=box.open&&!document.hidden&&!busy&&!rescue.open&&!speaking&&!transcribing&&game?.phase==='play'&&!game.turn?now:null
 }
 document.addEventListener('visibilitychange',clock)
 function resetBook(){
  back=null;started=null;elapsed=0;recorded=false
  box.classList.remove('finished')
 }
 function maskName(){
  $('#nameMask').textContent='●'.repeat(Array.from(secret.value).length)
 }
 function revealName(visible){
  secret.parentElement.classList.toggle('revealed',visible)
  $('#peek').textContent=visible?'隐藏':'显示'
  $('#peek').setAttribute('aria-pressed',String(visible))
  maskName()
 }
 function clearLock(){composing=false;secret.value='';revealName(false);$('#issue').textContent=''}
 function stop(){
  sequence++;speaking=false;transcribing=false;clock();stopSample()
  if(listening){const r=listening;listening=null;r.abort()}
  if(player){player.pause();URL.revokeObjectURL(player.src);player=null}
 }
 function prefs(){
  state.m=mode;state.levels??={};state.levels[themeCode()]=level
  state.readOut=$('#speak').checked;if(mode===2)state.mic=$('#dictate').checked
  save()
 }
 function paint(){
  for(const [id,i] of [['ways',mode],['levels',level]])
   Array.from($('#'+id).children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
  $('#how').textContent=['对手出题。你可以问是非题，也可以直接猜人。','你出题，对手来猜。按事实回答是或否，不确定时可私下求助。','双方各出一题，轮流问或猜。首局随机先手，同轮猜中算平局。'][mode]
  $('#range').textContent=mode===1?'只限制对手的行动次数，开局后显示上限。你可自由选人。':['以熟悉的人物为主，不抽冷门人物。','以知名人物为主，偶尔遇到冷门人物。','冷门人物更常出现，适合熟悉本主题的玩家。'][level]+(mode===2?' 只影响对手出题。':'')
  $('#suggest').textContent=mode===1?'按难度限制次数':'推荐'+levels[rec]+(state.recentWins?.[themeCode()]?.length?' · 参考近期猜中情况':' · 从熟悉的人物开始')
  $('#privateLock').hidden=mode===0
  $('#dictate').closest('label').hidden=mode!==2
  $('#dictate').disabled=mode!==2||!hasMic
  $('#soundInfo').textContent=(mode===0?'用文字提问或猜人。':mode===1?'点击“是”或“否”回答。':!hasMic?'当前无法使用本机听写，可打字。':$('#dictate').checked?'点击麦克风开始，本机转写，核对后发送。':'默认文字输入，可选本地听写。')+($('#speak').checked?' 仅部分固定台词有语音。':'')
  $('#launch').textContent=mode===0?'开始对局':'锁定并开局'
 }
 function settings(previousLevel){
  resetBook();box.classList.remove("battle")
  stop();clip=null;clearLock();draft='';game=null;round.replaceChildren();round.hidden=true;options.hidden=false
  $('#heading').textContent='开局设置';$('#dismiss').hidden=false
  $('#chapter').textContent=$('nav button[aria-pressed=true]').textContent+'　·　'+cast[state.who][0]
  $('#rival').src=look(state.who)
  const wins=state.recentWins?.[themeCode()]||[]
  rec=wins.filter(Boolean).length>=4?2:wins.filter(Boolean).length>=2?1:0
  mode=state.m;level=Number.isInteger(previousLevel)?previousLevel:(state.levels?.[themeCode()]??rec)
  $('#dictate').checked=state.mic!==false&&hasMic
  $('#speak').checked=state.readOut??!state.muted
  paint();box.scrollTop=0
 }
 for(const [i,b] of Array.from($('#ways').children).entries())b.onclick=()=>{if(i!==mode)clearLock();mode=i;paint()}
 for(const [i,b] of Array.from($('#levels').children).entries())b.onclick=()=>{level=i;paint()}
 $('#dictate').onchange=$('#speak').onchange=paint
 secret.oncompositionstart=()=>{composing=true}
 secret.oncompositionend=()=>{composing=false;maskName()}
 secret.oninput=()=>{maskName();$('#issue').textContent=''}
 $('#peek').onclick=()=>revealName(!secret.parentElement.classList.contains('revealed'))
 $('#audition').onclick=async()=>{if(!audio.paused)return audio.pause();try{await playSample(state.who)}catch{$('#soundInfo').textContent='试听未能播放，可以使用文字。'}}
 audio.addEventListener('play',()=>$('#audition').textContent='Ⅱ 暂停试听')
 audio.addEventListener('pause',()=>$('#audition').textContent='▷ 试听原声')
 $('#dismiss').onclick=()=>box.close()
 box.oncancel=e=>{if(back){e.preventDefault();back();return}if(busy||game&&!['done','exit'].includes(game.phase))e.preventDefault()}
 box.onclose=()=>{clear12();resetBook();box.classList.remove("battle");guesses.clear();stop();clip=null;clearLock();round.replaceChildren();game=null;draft='';render()}
 function lock(v){busy=v;clock();$('#paper').inert=v;$('#dismiss').disabled=v}
 async function api(path,data){
  const r=await gameRequest('/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(key?{'X-Round':key}:{})},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)})
  if(r.status===400&&r.headers.get('X-Round-Error')==='stale-revision')throw 'stale'
  if(r.status===429&&(path==='move'||path==='state'))until12=Date.now()+1000*Math.max(1,Number(r.headers.get('Retry-After'))||2)
  if(!r.ok)throw r.status
  return path==='speech'?r.blob():r.json()
 }
 $('#launch').onclick=async()=>{
  if(busy||composing)return
  const data={theme:themeCode(),role:state.who,level,mode:modes[mode]}
  if(mode){
   data.person=secret.value.trim()
   if(!data.person){$('#issue').textContent='请先输入你想让对手猜的人物姓名。';secret.focus();return}
  }
  stop();lock(true);$('#issue').textContent='正在准备对局…'
  try{
   const health=await (await gameRequest('/health',{signal:AbortSignal.timeout(3000)})).json()
   if(health.mode!=='local')throw 503
   const g=await api('new',data)
   feedback10.clear();key=g.key;delete g.key;clearLock();prefs();show(g)
  }catch(e){
   revealName(false)
   if(e===403)key=''
   $('#issue').textContent=e===400&&mode?'本主题未能唯一匹配，请核对姓名或改用全名。':e===429?'操作较频繁，请稍后再试。':'未能开局，请稍后重试。'
   if(e===400&&mode){
    const apply=document.createElement('button')
    apply.textContent='申请收录人物'
    apply.onclick=()=>nominate11(true)
    $('#issue').append(apply)
   }
  }finally{lock(false)}
 }
 function el(tag,text,parent=round){
  const n=document.createElement(tag);n.textContent=text;parent.append(n);return n
 }
 function button(text,fn,parent=round){
  const b=el('button',text,parent);b.onclick=fn;return b
 }
 // 请求不确定时只读取状态。离开当前页面后不保存凭证和草稿。
 const rescue=document.createElement('dialog')
 rescue.className='survey10 recovery12'
 rescue.setAttribute('aria-labelledby','recoverTitle')
 rescue.innerHTML=`<div class="cap10"><div><small>问迹　·　对局</small><h2 id="recoverTitle"></h2></div></div>
 <div class="body10"><p role="status"></p><div class="choices12"></div></div>`
 document.body.append(rescue)
 let timer12,kind12='',attempt12=0,until12=0,retry12=null
 const active12=()=>box.open&&game&&!['exit','done'].includes(game.phase)
 function clear12(){
  clearTimeout(timer12);kind12='';attempt12=0;retry12=null;until12=0
  if(rescue.open)rescue.close()
 }
 function sync12(){
  if(!active12()||busy||!rescue.open||kind12!=='sync'||Date.now()<until12)return
  move('state')
 }
 function leave12(){
  key='';clear12();box.close()
 }
 function panel12(kind,wait=0){
  clearTimeout(timer12)
  kind12=kind
  const title=rescue.querySelector('h2'),message=rescue.querySelector('p'),actions=rescue.querySelector('.choices12')
  actions.replaceChildren()
  const option=(label,fn)=>button(label,fn,actions)
  if(kind==='expired'){
   title.textContent='本局已失效'
   message.textContent='无法恢复这局的进度。你可以回到大厅重新开局。'
   option('返回大厅',leave12)
  }else if(kind==='leave'){
   title.textContent='确定离开本局？'
   message.textContent='离开后无法继续这局，也不会揭晓谜底。'
   option('继续等待',()=>panel12(retry12?'model':'sync'))
   option('确认离开',leave12)
  }else if(kind==='model'){
   title.textContent='对手暂时无法回答'
   message.textContent='自动重试后仍未收到回答。可以重试这次操作，或离开本局。'
   option('重试',()=>{const retry=retry12;clear12();retry()})
   option('离开本局',()=>panel12('leave'))
  }else if(kind==='loading'){
   title.textContent='正在同步本局'
   message.textContent='正在核对上一回合的进度，不会重复提交。'
  }else{
   title.textContent=navigator.onLine?'正在确认对局进度':'网络已断开'
   message.textContent=!navigator.onLine?'请保留这个页面。联网后会自动同步，不会重复提交。':
    wait?'上次操作还在处理中，稍后自动同步。':'暂时无法确认进度。请保留这个页面，连接恢复后再同步。'
   const sync=option('同步状态',sync12)
   option('离开本局',()=>panel12('leave'))
   const delay=Math.max(wait,until12-Date.now())
   if(delay>0){
    sync.disabled=true
    timer12=setTimeout(()=>{sync.disabled=false;if(wait>0&&!document.hidden&&navigator.onLine)sync12()},delay+50)
   }
  }
  if(!rescue.open){stop();rescue.showModal();clock()}
  actions.querySelector('button:not(:disabled)')?.focus({preventScroll:true})
 }
 rescue.oncancel=e=>{e.preventDefault();if(kind12==='leave')panel12(retry12?'model':'sync')}
 window.addEventListener('offline',()=>{
  if(active12()&&!busy&&!rescue.open)panel12('sync')
 })
 function resumed12(){
  if(!document.hidden&&navigator.onLine&&kind12==='sync')sync12()
 }
 window.addEventListener('online',resumed12)
 window.addEventListener('pageshow',resumed12)
 document.addEventListener('visibilitychange',resumed12)
 async function move(op,arg){
  if(busy||!game||(rescue.open&&op!=='state'))return
  const syncing=op==='state'
  stop();lock(true)
  if(rescue.open)panel12('loading')
  const msg=$('#sayStatus')
  msg.textContent=syncing?'正在同步…':'正在处理…'
  try{
   let g
   if(syncing)g=await api('state',{})
   else{
    const data={op,arg,rev:game.rev}
    try{g=await api('move',data)}
    catch(err){
     if(err!==503)throw err
     msg.textContent='暂时无法回答，正在重试…'
     g=await api('move',data)
    }
   }
   const unchanged=syncing&&game.rev===g.rev
   const cancelled=syncing&&game.pending&&!g.pending&&g.history.length===game.history.length&&g.phase===game.phase
   if(!unchanged&&!cancelled&&!g.pending&&op!=='cancel'&&!g.notice)draft=''
   clear12()
   show(g,unchanged)
  }catch(e){
   if(e===403){key='';panel12('expired')}
   else if(e===400&&!syncing){
    msg.textContent='请核对输入内容。'
    button('同步状态',()=>move('state'),msg)
   }else if(e===503&&!syncing){
    retry12=()=>move(op,arg)
    panel12('model')
   }else{
    // 同步轮询有次数上限。限频时即使切换前后台也要等到允许时再发起。
    const delay=e===429?Math.max(0,until12-Date.now()):e===409?1200:450
    const auto=navigator.onLine&&attempt12++<3
    panel12('sync',auto?delay:0)
   }
  }finally{lock(false)}
 }
 // 仅在当前公开回合内复用已经请求到的录音，方便用户点按重播。
 let clip=null
 async function speak(msg){
  const g=game
  stop()
  speaking=true;clock()
  const id=sequence
  const replay=round.querySelector('.replay')
  msg.textContent=''
  try{
   if(clip?.rev!==g.rev){
    const personal=g.openingVoice?await greetingClip9(state.who):null
    if(id!==sequence||g!==game)return 'cancel'
    const blob=personal??await api('speech',g.openingVoice?{sample:state.who}:{rev:g.rev})
    if(id!==sequence||g!==game)return 'cancel'
    clip={rev:g.rev,blob}
   }
   const a=player=music15.speech(new Audio(URL.createObjectURL(clip.blob)))
   const done=new Promise(resolve=>{
    a.onended=()=>resolve('ended')
    a.onerror=()=>resolve('error')
    a.onpause=()=>resolve(a.ended?'ended':'paused')
   })
   msg.textContent='正在播报…'
   await a.play()
   const result=await done
   if(id!==sequence||g!==game)return 'cancel'
   if(result!=='ended')throw Error('interrupted')
   if(replay)replay.textContent='▷ 重播'
   msg.textContent=''
   return 'played'
  }catch(err){
   if(id!==sequence||g!==game)return 'cancel'
   if(err===424){
    if(replay){replay.textContent='仅文字';replay.disabled=true}
    msg.textContent='这句暂无原声录音，已保留文字。'
    return 'missing'
   }
   if(replay)replay.textContent='▷ 播放'
   msg.textContent=err===429?'请求较多，请稍后播放。':err===403||err===409?'回合已变化，请在选项中同步状态。':err?.name==='NotAllowedError'?'浏览器未允许自动播放，请点击播放。':'播报中断，请点播放重试。'
   return 'retry'
  }finally{
   if(id===sequence){speaking=false;clock()}
   if(id===sequence&&player){URL.revokeObjectURL(player.src);player=null}
  }
 }
 async function listen(field,msg,button){
  if(listening){listening.stop();return}
  if(mode!==2||!state.mic||!game.allowed.includes('ask'))return
  stop()
  const id=sequence,rev=game.rev,controller=new AbortController()
  const releaseMusic=music15.mic()
  let stream,ctx,processor,timer,recorded=0,voiced=0,silence=0,finishing=false
  const chunks=[]
  const current=()=>id===sequence&&field.isConnected&&game?.rev===rev
  function release(){
   releaseMusic()
   clearTimeout(timer)
   stream?.getTracks().forEach(track=>track.stop())
   processor?.disconnect()
   if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{})
   field.readOnly=false
   button.textContent='麦克风';button.disabled=false
  }
  function cancel(){controller.abort();release();chunks.length=0}
  async function finish(){
   if(finishing||!current())return
   finishing=true;release()
   if(!processor||voiced<2){
    listening=null;chunks.length=0;msg.textContent='没听清，请再说一次或输入文字。';return
   }
   button.disabled=true;field.readOnly=true;msg.textContent='本机转写中…';transcribing=true;clock()
   const pcm=new Int16Array(recorded)
   let i=0
   for(const frame of chunks)for(const v of frame)pcm[i++]=Math.max(-32768,Math.min(32767,v*32768))
   chunks.length=0
   try{
    const res=await gameRequest('/transcribe',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Round':key,'X-Revision':rev},body:pcm,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])})
    if(!res.ok)throw Error()
    const {text}=await res.json()
    if(!current()||!text)return
    field.value=draft=text
    msg.textContent='已转写，请核对人名并编辑，再手动发送。'
   }catch{if(current())msg.textContent='转写未完成，原草稿已保留，可重试或打字。'}
   finally{pcm.fill(0);if(current()){transcribing=false;clock();listening=null;release()}}
  }
  listening={abort:cancel,stop:finish}
  button.textContent='取消';msg.textContent='请允许访问麦克风。'
  try{
   ctx=new AudioContext({sampleRate:16000})
   await ctx.resume()
   if(!current()||finishing){release();return}
   await ctx.audioWorklet.addModule('/recorder.js')
   if(!current()||finishing)return
   stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true,echoCancellation:true},video:false})
   if(!current()||finishing){release();return}
   const source=ctx.createMediaStreamSource(stream)
   processor=new AudioWorkletNode(ctx,'voice-input')
   processor.port.onmessage=({data})=>{
    if(!current()||finishing)return
    chunks.push(data);recorded+=data.length
    const volume=Math.sqrt(data.reduce((s,v)=>s+v*v,0)/data.length)
    if(volume>.009){voiced++;silence=0}else silence++
    if((voiced>=3&&silence>=16)||recorded>=240000)finish()
   }
   source.connect(processor);processor.connect(ctx.destination)
   timer=setTimeout(finish,15500)
   field.readOnly=true;button.textContent='结束'
   msg.textContent='正在听写，停顿约一秒自动结束。'
  }catch(err){
   if(!current())return
   release()
   if(current()){listening=null;msg.textContent=err.name==='NotAllowedError'?'麦克风未获授权，仍可打字。':'无法使用麦克风，请用文字输入。'}
  }
 }
 // 每次只渲染服务端允许的操作。公开卷宗只读取 history。
 let page='log',generation=0,guesses=new Map(),guessDraft=''
 // 每类操作只提示一次；仅持久化是否看过，不保存题目或回答。
 const tips14={
  ask:['提问与猜人','问是非题点「提问」。猜人时输入姓名，点「猜答案」后再确认。'],
  mic:['语音输入','点「麦克风」说话。转成文字后可以修改，点「提问」或「猜答案」才会发送。'],
  help:['私下求助','拿不准时点「私下求助」。只有你能看到核实结果，仍由你作答。'],
  split:['问答分栏','点「问答分栏」，分别查看你和对手问过的问题。']
 }
 function seen14(id){
  state.tips14??={}
  state.tips14[id]=true
  try{save()}catch{}
 }
 function firstTip14(g,dock,tabs){
  if(document.hidden||!box.open||g.phase!=='play'||g.pending||g.autoStep||g.notice||g.hint||g.lastChance||g.mustSkip)return
  const asking=g.allowed.includes('ask'),seen=state.tips14||{}
  const id=asking&&mode===2&&state.mic&&hasMic&&!seen.mic?'mic':
   asking&&!seen.ask?'ask':g.question&&g.allowed.includes('hint')&&!seen.help?'help':
   mode===2&&g.history.length&&page==='log'&&!seen.split?'split':null
  if(!id)return
  const note=document.createElement('aside')
  note.className='tip14';note.dataset.tip=id;note.setAttribute('role','note')
  const [title,text]=tips14[id]
  const copy=el('div','',note)
  el('b',title,copy);copy.append(text)
  const dismiss=button('×',()=>note.remove(),note)
  dismiss.setAttribute('aria-label','关闭操作提示')
  if(id==='split')tabs.after(note)
  else dock.prepend(note)
  seen14(id)
 }
 function show(g,quiet=false){
  if(clip?.rev!==g.rev)clip=null
  if(!game){page='log';guesses.clear();guessDraft=''}
  const prev=game
  if(prev?.pending?.includes('人名')&&g.history.length>prev.history.length)
   guesses.set(g.history.length-1,guessDraft)
  if(!g.spoken&&!g.question&&!g.history.length&&g.allowed.includes('ask')&&!g.notice){
   g.openingVoice=true;g.spoken=cast[state.who][2]
  }
  game=g;round.replaceChildren();round.hidden=false;options.hidden=true;box.scrollTop=0
  box.classList.add('battle')
  const version=++generation, name=cast[state.who][0],ended=['done','exit'].includes(g.phase)
  const title=['三国正史','水浒传','古代皇帝'][state.t]
  if(g.phase==='done'){
   box.classList.add('finished')
   $('#heading').textContent='本局结算'
   if(!recorded){
    recorded=true
    feedback10.begin(key,[title,titles[mode],name].join(' · '))
    journal.record(g,mode,level,elapsed)
   }
   journal.finish({g,round,name,mode,level,elapsed,guesses,speak,stop,settings,
    close:()=>box.close(),setBack:f=>back=f,auto:!quiet&&state.readOut})
   return
  }
  const active=g.pending?'请确认':ended?'已结束':g.phase==='choice'?'胜负已定':g.turn?(g.question?'请你作答':name+'思考中'):'轮到你'
  $('#heading').textContent=titles[mode]
  $('#dismiss').hidden=true
  function node(tag,cls,text,parent=round){
   const n=el(tag,text,parent);n.className=cls;return n
  }
  function btn(label,fn,parent,cls=''){
   const n=button(label,fn,parent);n.className=cls;return n
  }
  const act=(label,op,parent,cls)=>btn(label,()=>move(op),parent,cls)
  const bar=node('div','battlebar','')
  node('b','logo5','问迹',bar)
  node('span','game-title',title+' · '+titles[mode]+' · '+levels[level],bar)
  music15.add(bar)
  const menu=btn('选项',()=>{drawer.hidden=!drawer.hidden;menu.setAttribute('aria-expanded',String(!drawer.hidden))},bar)
  menu.setAttribute('aria-expanded','false')
  const drawer=node('div','drawer','')
  drawer.hidden=true
  node('b','','对局选项',drawer)
  btn('收起',()=>{drawer.hidden=true;menu.setAttribute('aria-expanded','false')},drawer)
  for(const [prop,label] of [['mic','语音输入'],['readOut','角色播报']]){
   if(prop==='mic'&&(mode!==2||!hasMic))continue
   const wrap=el('label','',drawer),check=el('input','',wrap)
   check.type='checkbox';check.checked=!!state[prop];wrap.append(label)
   check.onchange=()=>{
    stop();state[prop]=check.checked;save()
    $('#'+(prop==='mic'?'dictate':'speak')).checked=check.checked
    show(g,prop!=='readOut'||!check.checked)
   }
  }
  if(!ended&&!g.pending){
   btn('同步状态',()=>move('state'),drawer)
   if(g.allowed.includes('give'))act('认输','give',drawer)
   if(g.allowed.includes('leave'))act('退出本局','leave',drawer)
  }
  const scene=node('div','opponent','')
  const actor=node('div','stand','',scene)
  actor.setAttribute('role','img');actor.setAttribute('aria-label',name)
  node('div','nameplate',name,scene)
  const bubble=node('div','dialogue','',scene)
  const face=node('img','face5','',bubble);face.src=look(state.who);face.alt=''
  const last=g.history.at(-1)
  const speech=g.spoken||g.question||(ended?(g.phase==='exit'?'下次再会。':'这一局结束了。'):g.phase==='choice'?'这一局胜负已定。':g.autoStep?'让我想想……':last?.side===0?last.answer:mode===2?'轮到你来问了。':'我已选好人物，请出题吧。')
  node('div','words',g.openingVoice&&!last&&!g.question?greeting9(speech):speech,bubble).setAttribute('aria-live','polite')
  const desk=node('div','desk','')
  const score=node('div','score','',desk);score.setAttribute('aria-label','双方行动次数')
  for(const side of [0,1]){
   if(side)node('span','turn5',active,score)
   const count=node('div','count','',score)
   node('span','',side?name:'我',count)
   node('b','',String(g.counts[side]).padStart(2,'0'),count)
   node('span','',side&&mode===1?'/ '+g.limit+' 次':'次',count)
  }
  const notes=node('div','notebook','',desk)
  const tabs=node('div','booktabs','',notes)
  const log=node('div','ledger','',notes)
  function historyView(which){
   page=which;log.replaceChildren()
   Array.from(tabs.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===(page==='log'?0:1))))
   const sides=page==='log'?[null]:[0,1]
   log.classList.toggle('split',sides.length===2)
   for(const side of sides){
    const col=node('div','column','',log)
    if(side!==null)node('b','column-title',side?'对方的提问':'我的提问',col)
    let num=0
    g.history.forEach((row,idx)=>{
     if(side!==null&&side!==row.side)return
     const line=node('div','qa','',col)
     num++
     node('span','by',side===null?(row.side?name:'我'):String(num).padStart(2,'0'),line)
     node('span','query',guesses.has(idx)?'猜 '+guesses.get(idx):row.text,line)
     node('span','answer'+(['否','未猜中'].includes(row.answer)?' neg':''),row.answer,line)
    })
    if(!num)node('div','empty5',side===null?'确认后的问答会记在这里':'尚无提问',col)
   }
   log.scrollTop=log.scrollHeight
  }
  btn('公开记录',()=>historyView('log'),tabs)
  btn('问答分栏',()=>{
   if(mode===2&&!state.tips14?.split)seen14('split')
   notes.querySelector('[data-tip="split"]')?.remove()
   historyView('split')
  },tabs)
  historyView(page)
  const dock=node('div','dock','',desk)
  const msg=node('div','feedback5','',dock);msg.id='sayStatus';msg.setAttribute('role','status')
  if(g.spoken&&!g.autoStep&&!g.pending)btn(state.readOut?'▷ 重播':'▷ 播放',()=>speak(msg),bubble,'replay')
  if(g.notice)node('div','warning5',g.notice,dock)
  if(g.lastChance)node('div','warning5','本轮最后一次行动，猜中可判平。',dock)
  if(g.phase==='extra')node('div','warning5','续猜不改变成绩 · 最多到第 '+g.limit+' 次',dock)
  const actions=()=>node('div','actions5','',dock)
  if(g.pending){
   menu.hidden=true
   node('div','prompt5',g.pending,dock)
   if(g.pending.includes('人名')){guessDraft=draft.trim();node('b','guessed',guessDraft,dock)}
   const row=actions();act('取消','cancel',row);act('确认','confirm',row,'solid')
   return
  }
  if(ended){
   const result=g.phase==='exit'?'已退出，不揭晓谜底':({0:'你赢了',1:name+'获胜',draw:'双方平局',limit:'对手未在限额内猜中'})[g.result]||'本局结束'
   node('div','prompt5',result,dock)
   if(g.reveal)node('div','reveal5','对手的谜底是'+g.reveal+(g.same?' · 心有灵犀':''),dock)
   const row=actions();btn('返回大厅',()=>box.close(),row);btn('再来一局',settings,row,'solid')
  }else if(g.phase==='choice'){
   node('div','prompt5',(g.result===0?'你':name)+'已胜，'+(g.turn?name:'你')+'可继续猜至第 '+g.limit+' 次。',dock)
   const row=actions();act('立即揭晓','reveal',row);act('继续猜','more',row,'solid')
  }else if(g.allowed.includes('ask')){
   const entry=node('div','ask5','',dock)
   const field=el('input','',entry);field.id='draft4';field.placeholder='输入一个是非问题或人物姓名';field.maxLength=64;field.autocomplete='off';field.value=draft;field.oninput=()=>draft=field.value
   field.setAttribute('aria-label','问题或人名')
   if(mode===2&&state.mic&&hasMic)btn('麦克风',e=>listen(field,msg,e.currentTarget),entry)
   const row=actions()
   for(const [op,label] of [['ask','提问'],['guess','猜答案']])btn(label,()=>{
    if(listening){msg.textContent='请先结束听写，核对文字后再发送。';return}
    const q=field.value.trim()
    if(!q){field.focus();msg.textContent=op==='ask'?'请先输入问题。':'请先输入一个人名。';return}
    draft=q;move(op,q)
   },row,op==='ask'?'solid':'')
  }else if(g.question){
   if(g.hint){
    const hint=node('div','private','',dock)
    node('b','','仅自己可见',hint);node('div','',g.hint,hint)
    if(g.basis){const detail=el('details','',hint);el('summary','查看依据',detail);el('div',g.basis,detail)}
   }
   const row=actions()
   for(const [op,label] of [['yes','是'],['no','否'],['hint','私下求助'],['skip','换问']]){
    if(!g.allowed.includes(op)||op==='hint'&&g.hint)continue
    act(label,op,row,op==='yes'?'solid':op==='hint'?'assist':'')
   }
  }else if(g.autoStep){
   const advance=()=>{
     if(game!==g||!box.open||busy||generation!==version||!msg.isConnected)return
     if(rescue.open)return
     if(!drawer.hidden||document.hidden){setTimeout(advance,400);return}
     move('step')
    }
   node('div','thinking5',name+'正在思考……',dock)
   const playThenAdvance=async()=>{
    const outcome=await speak(msg)
    if(!msg.isConnected||game!==g||outcome==='cancel')return
    if(outcome==='retry'){
     btn('播放',playThenAdvance,msg)
     btn('继续',advance,msg)
    }else setTimeout(advance,outcome==='missing'?1800:120)
   }
   if(!quiet&&g.spoken&&state.readOut)playThenAdvance()
   else setTimeout(advance,650)
  }
  firstTip14(g,dock,tabs)
  if(!quiet&&!g.autoStep&&g.spoken&&state.readOut)speak(msg)
 }
 if(local&&navigator.mediaDevices?.getUserMedia&&window.AudioWorkletNode&&window.AudioContext){
  gameRequest('/voice-status').then(r=>r.json()).then(status=>{
   hasMic=status.recognition===true
   if(box.open&&!game){$('#dictate').checked=state.mic!==false&&hasMic;paint()}
  }).catch(()=>{})
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&listening){stop();$('#sayStatus').textContent='听写已取消。'}})
 const handoff=location.hash.match(/^#setup-([0-5])([0-2])([0-2])$/)
 function open(previousLevel){
  settings(previousLevel);box.showModal()
 }
 if(local&&handoff){
  history.replaceState(null,'',location.pathname)
  ;[state.who,state.t,state.m]=handoff.slice(1).map(Number);render();open()
 }
 return open
})()
