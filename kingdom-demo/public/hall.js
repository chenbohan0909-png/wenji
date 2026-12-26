let roundTicket=''
async function gameRequest(path,options={}){
 const request={...options}
 if(options.body&&options.headers?.['X-Round']&&roundTicket){
  request.body=JSON.stringify({...JSON.parse(options.body),ticket:roundTicket})
 }
 const r=await fetch('/api/game?op='+path.slice(1),request)
 if(!r.ok||!['/new','/move','/state'].includes(path))return r
 const data=await r.json()
 roundTicket=data.ticket
 delete data.ticket
 return Response.json(data)
}
const $=q=>document.querySelector(q),audio=$('audio'),dialog=$('dialog')
music15.add($('header'),$('#stats'))
music15.speech(audio)
const firstVisit=!localStorage.wjWelcome||localStorage.wjIntroPending==='1'
if(firstVisit)localStorage.wjIntroPending='1'
const state=JSON.parse(localStorage.wjWelcome||'{"who":1,"t":0,"m":0,"name":"过客"}')
const validTitle9=value=>typeof voiceAddress9==='function'&&voiceAddress9(value)
if(state.address&&!validTitle9(state.address))state.address=''
state.t=-1
const save=()=>localStorage.wjWelcome=JSON.stringify(state)
const themeCode=()=> 'SWE'[state.t] || 'N'
const look=i=>'themed/'+themeCode()+i+'-face.webp'
const inks=['#174642','#682e20','#122b45','#34492c','#623419','#312950']
function costume(node,i){
 const code=themeCode()
 const target=node.id==='bust'?document.body:$('#pick')
 target.dataset.portrait=code+i
 const path=code==='N'?'wide/'+i+'.webp':'themed/'+code+i+'.webp'
 target.toggleAttribute('data-layered',code!=='N')
 target.style.setProperty('--painting','url("'+path+'")')
}
function records(){
 try{const rows=JSON.parse(localStorage.wjRecords||'[]');return Array.isArray(rows)?rows:[]}catch{return []}
}
// 只使用同一对手最近的已结算记录。回忆不进入问答、语音或新局请求。
function lastMatch13(role){
 if(state.hideMemory)return null
 return records().reverse().find(r=>r?.role===role&&['S','W','E'].includes(r.theme)&&
  [0,1,2].includes(r.m)&&[0,1,2].includes(r.level)&&[0,1,'draw','limit'].includes(r.result))
}
function memory13(){
 const link=$('#again13'),role=state.who,row=lastMatch13(role)
 link.hidden=!row
 link.parentElement.classList.toggle('known13',!!row)
 link.onclick=null
 if(!row)return
 const theme='SWE'.indexOf(row.theme)
 const names=['三国正史','水浒传','古代皇帝'],modes=['我来猜','AI 来猜','双向对猜'],levels=['简单','普通','困难']
 const rival=cast[role][0]
 const result=row.result==='draw'?'上次平局':row.result==='limit'?'上次对手超限':row.m===1&&row.botHit?'上次'+rival+'猜中':row.result===0?'上次你赢了':'上次'+rival+'赢了'
 link.textContent='和'+rival+'再战'+['三国','水浒','皇帝'][theme]+' ›'
 link.onclick=()=>{
  stopSample()
  const lines=[
   ['上回你先看透了局势。这回，我也有了新思路。','上回胜负已分，今局从头落子。','上回不分高下，再对弈一局如何？'],
   ['上回让你抓住了破绽。这次我可要藏好了！','上回我抢先了一步。要不要再比一场？','上回打了个平手，今天来分个高下？'],
   ['上次你赢了。我又琢磨了一遍提问的顺序。','上回的结果我还记得。这次换个问法，如何？','上回平局。我们再来核对几条线索？'],
   ['上回你赢了，今天也一起慢慢猜吧。','又见面啦。咱们不赶时间，慢慢来。','上回我们想到一块儿了。再玩一局吧？'],
   ['上次你赢得漂亮！这次我可要追上了。','上回我赢了，这次换你出招！','上回打平了！再来一局，痛快点！'],
   ['上回你赢了。我也想试试新的思路。','上回已经有了答案。今天再解一道谜吧。','上回不分胜负，今天再试一次吧。']
  ]
  const quote=row.result==='limit'?'上回我用尽了次数也没猜到。再考考我吧？':lines[role][row.result==='draw'?2:row.result]
  const box=document.createElement('dialog')
  box.className='memory13';box.setAttribute('aria-labelledby','title13')
  box.innerHTML=`<div class="scene13"><button aria-label="关闭">×</button><div><small></small><h2 id="title13"></h2></div></div>
   <div class="paper13"><p></p><div class="facts13"></div>
   <button class="play13">沿用上局设置</button><button class="stay13">留在大厅</button></div>`
  box.style.setProperty('--shade13',inks[role])
  box.style.setProperty('--art13','url(wide/'+role+'.webp)')
  box.querySelector('small').textContent=result
  box.querySelector('h2').textContent=rival+'邀你再战'
  box.querySelector('p').textContent=greeting9(quote)
  for(const v of [names[theme],modes[row.m],levels[row.level]]){
   const item=document.createElement('span');item.textContent=v;box.querySelector('.facts13').append(item)
  }
  box.querySelector('.scene13 button').onclick=box.querySelector('.stay13').onclick=()=>box.close()
  box.querySelector('.play13').onclick=()=>{
   box.close()
   state.t=theme;state.m=row.m;render()
   openSetup(row.level)
  }
  box.onclose=()=>box.remove()
  document.body.append(box);box.showModal()
 }
}
function render(){
 const {who,t,m,name}=state,[n,a,line]=cast[who]
 save();stopSample();$('#play').hidden=!!state.muted;$('#play').style.display=state.muted?'none':'';
 document.body.style.setProperty('--focus',[18,22,17,21,18,16][who]+'%')
 document.body.style.setProperty('--art','url("'+'wide/'+who+'.webp'+'")')
 document.body.style.setProperty('--ink',inks[who])
 document.body.toggleAttribute('data-still',!!state.still)
 document.body.className='SWE'[t]||'N'
 music15.theme(themeCode())
 $('#chooseNote').textContent='';$('#greeting').append($('#tag'),$('.line'));if(t>=0){$('.stage').append($('#tag'));$('h1').after($('.line'))}
 $('#motif').setAttribute('d',['M0 2H35V34H8V10H27V26H16V18H21M0 40H41V2','M-21 38Q0 -4 21 38T63 38M-21 29Q0 -13 21 29T63 29','M21 0L42 21L21 42L0 21Z M21 10L32 21L21 32L10 21Z'][Math.max(0,t)])
 $('#user strong').textContent=name;avatar9($('#user span'),state.avatar,name)
 $('#tag').innerHTML=n+'<small>'+a+'</small>';$('#hello').textContent=greeting9(line)
 memory13()
 const bust=$('#bust')
 bust.hidden=t<0;bust.setAttribute('aria-label',n)
 costume(bust,who)
 document.querySelectorAll('nav').forEach((nav,j)=>Array.from(nav.children).forEach((b,i)=>{
 b.setAttribute('aria-pressed',i===[t,m][j]);b.onclick=()=>{state[j?'m':'t']=!j&&t===i?-1:i;render()}
 }))
}
function popup(title,content){
 $('h2').textContent=title;$('#body').innerHTML=content;dialog.showModal()
}
let sampleURL='',sampleTicket=0
function stopSample(){
 sampleTicket++;audio.pause()
 if(sampleURL){URL.revokeObjectURL(sampleURL);sampleURL=''}
}
// 此包仅启用固定样音。
async function greetingClip9(){return null}
async function playSample(index){
 const playing=!audio.paused
 stopSample()
 if(playing)return
 const ticket=sampleTicket
 const personal=await greetingClip9(index)
 if(ticket!==sampleTicket)return
 if(personal)audio.src=sampleURL=URL.createObjectURL(personal)
 else if(location.protocol==='file:')audio.src=cast[index][5]+'.wav'
 else{
  const res=await gameRequest('/speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sample:index})})
  if(!res.ok)throw Error()
  const blob=await res.blob()
  if(ticket!==sampleTicket)return
  audio.src=sampleURL=URL.createObjectURL(blob)
 }
 await audio.play()
}
$('#play').onclick=()=>playSample(state.who).catch(()=>$('#chooseNote').textContent='暂时无法试听，请稍后重试。')
$('#start').onclick=()=>{
 if(state.t<0){$('#chooseNote').textContent='请先选择一个主题';$('nav button').focus();return}
 openSetup()
}
$('#rules').onclick=()=>{
 popup('玩法规则','<p>我来猜 · 你提问，对手只答是或否。根据线索猜出对手选的人物。</p><p>AI 来猜 · 你先选定人物，再如实回答对手的问题。</p><p>双向对猜 · 双方各选一人，轮流提问。</p><p>每个有效问题或正式猜测计一次。双向同轮猜中判平，先手猜中后，后手仍有一次行动。</p><button id="review8">重看新手教程</button><button id="tipsReset14">重置对局提示</button><p id="tipsStatus14" role="status"></p>')
 $('#review8').onclick=guide8
 $('#tipsReset14').onclick=()=>{
  delete state.tips14;save()
  $('#tipsStatus14').textContent='下次遇到相应操作时，会再次显示提示。'
  $('#tipsReset14').disabled=true
 }
}
$('#settings').onclick=()=>{
 popup('设置','<label><input type="checkbox">关闭角色试听</label><p><label><input id="musicSetting15" type="checkbox">背景音乐</label></p><p><label><input id="still7" type="checkbox">减少动态效果</label></p><small>开启后人物保持静止，也会遵循系统的减少动态效果设置。</small><p><label><input id="memoryToggle13" type="checkbox">显示上次交手记录</label></p><p><button id="erase6">清除全部本地数据</button></p>')
 music15.paint();$('#musicSetting15').onchange=e=>music15.mute(!e.target.checked)
 const memory=$('#memoryToggle13')
 memory.checked=!state.hideMemory
 memory.onchange=()=>{state.hideMemory=!memory.checked;save();memory13()}
 const still=$('#still7')
 still.checked=!!state.still
 still.onchange=()=>{state.still=still.checked;save();document.body.toggleAttribute('data-still',state.still)}
 $('#erase6').onclick=()=>{
  popup('确认清除？','<p>昵称、偏好、反馈草稿和全部本机战绩都将删除，清除后不可恢复。</p><button id="eraseNow">确认清除</button><button id="keep6">取消</button>')
  $('#keep6').onclick=()=>dialog.close()
  $('#eraseNow').onclick=()=>{
   for(const k of ['wjWelcome','wjDraft','wjRecords','wjMusicOff','wjEntrance16','wjIntroPending'])localStorage.removeItem(k)
   location.reload()
  }
 }
 const box=$('#body input');box.checked=!!state.muted;box.onchange=()=>{state.muted=box.checked;audio.pause();save();render()}
}
$('#stats').onclick=()=>journal.stats()
function avatar9(el,id,name){
 el.replaceChildren()
 if(Number.isInteger(id)&&cast[id]){
  const img=new Image()
  img.alt='';img.src='themed/N'+id+'-face.webp'
  el.append(img)
 }else el.textContent=Array.from(name)[0]
}
function greeting9(line,address=state.address){
 return validTitle9(address)?address+'，'+line:line
}
function profile9(){
 if(dialog.open)return
 stopSample()
 let selected=state.avatar??null
 const previewRole=()=>selected??state.who
 if(location.hash==='#profile')history.replaceState(null,'',location.pathname+location.search)
 dialog.classList.add('profile9')
 dialog.setAttribute('aria-label','个人资料')
 dialog.addEventListener('close',()=>{
  dialog.classList.remove('profile9')
  dialog.removeAttribute('aria-label')
 },{once:true})
 popup('个人资料',`<form id="profileForm9">
  <div class="banner9"><span id="portrait9"></span><div><small>问迹　·　个人资料</small><strong id="display9"></strong></div></div>
  <div class="fields9">
   <div class="caption9">我的头像 <button type="button" id="initial9">使用昵称首字</button></div>
   <div id="choices9" role="group" aria-label="选择头像"></div>
   <label for="nickname9">昵称</label>
   <input id="nickname9" placeholder="过客" maxlength="6" autocomplete="off">
   <label for="address9">希望对手怎么称呼你？</label>
   <input id="address9" placeholder="称呼仅用于文字问候" maxlength="6" autocomplete="off">
   <div class="sample9"><b></b><span></span></div>
   <button type="button" id="demo9" aria-live="polite">▶ 试听原声</button>
   <small>1 至 6 个汉字。称呼只在文字中显示，试听播放角色原声。</small>
   <div class="actions9"><button type="button" id="cancel9">取消</button><button type="submit">保存资料</button></div>
  </div></form>`)
 const demo=$('#demo9'),sample=music15.speech(new Audio())
 let pending,url
 function idle(){
  demo.disabled=!!address.value.trim()&&!validTitle9(address.value.trim())
  address.setAttribute('aria-invalid',String(demo.disabled))
  $('#profileForm9 button[type=submit]').disabled=demo.disabled
  if(demo.disabled){demo.textContent='请换一个合适的称呼（1 至 6 个汉字）';return}
  demo.textContent='▶ 试听'+cast[previewRole()][0]+'的原声'
 }
 function reset(){
  pending?.abort();pending=null
  sample.pause()
  if(url){URL.revokeObjectURL(url);url=null}
  idle()
 }
 demo.onclick=async()=>{
  if(pending)return reset()
  const request=pending=new AbortController()
  const timer=setTimeout(()=>request.abort(),26000)
  demo.textContent='正在准备语音，点击取消'
  const word=address.value.trim(),role=previewRole()
  let blob
  try{
   {
    const res=await gameRequest('/speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sample:role}),signal:request.signal})
    if(!res.ok)throw res.status
    blob=await res.blob()
   }
   if(!blob)throw Error()
  }catch(e){
   if(request!==pending)return
   reset()
   demo.textContent=e===400?'请检查称呼格式':e===429?'语音暂不可用，请稍后再试':'暂时无法播放，点击重试'
   return
  }finally{clearTimeout(timer)}
  if(request!==pending)return
  sample.src=url=URL.createObjectURL(blob)
  demo.textContent='■ 停止试听'
  try{await sample.play()}catch{
   if(request===pending){reset();demo.textContent='播放失败，点击重试'}
  }
 }
 sample.onended=reset
 dialog.addEventListener('close',reset,{once:true})
 const name=$('#nickname9'),address=$('#address9'),row=$('#choices9')
 name.value=state.name==='过客'?'':state.name
 address.value=state.address||''
 const nickname=()=>name.value.trim()||'过客'
 function preview(){
  avatar9($('#portrait9'),selected,nickname())
  $('#display9').textContent=nickname()
  $('.sample9 b').textContent=cast[previewRole()][0]
  $('.sample9 span').textContent=greeting9(cast[previewRole()][2],address.value.trim())
  Array.from(row.children).forEach((el,i)=>el.setAttribute('aria-pressed',i===selected))
  $('#initial9').setAttribute('aria-pressed',selected===null)
 }
 cast.forEach(([title],i)=>{
  const btn=document.createElement('button')
  btn.type='button';btn.setAttribute('aria-label',title+'头像')
  avatar9(btn,i,title)
  btn.onclick=()=>{selected=i;reset();preview()}
  row.append(btn)
 })
 $('#initial9').onclick=()=>{selected=null;reset();preview()}
 name.oninput=preview
 address.oninput=()=>{reset();preview()}
 idle()
 $('#cancel9').onclick=()=>dialog.close()
 $('#profileForm9').onsubmit=e=>{
  e.preventDefault()
  if(address.value.trim()&&!validTitle9(address.value.trim())){idle();address.focus();return}
  state.avatar=selected;state.name=nickname();state.address=address.value.trim()
  dialog.close();render()
 }
 preview()
}
$('#user').onclick=profile9
$('#user').setAttribute('title','编辑个人资料')
$('#feedback').onclick=()=>feedback10.open()

function drawOpeningRole16(){
 // 每轮抽完六人再洗牌，跨轮也避开上一位。
 const ids=cast.map((_,i)=>String(i))
 const [last,...rest]=(localStorage.wjEntrance16||'').split('')
 const pool=rest.length?ids.filter(id=>rest.includes(id)):ids
 const available=pool.filter(id=>id!==last)
 const choices=available.length?available:ids.filter(id=>id!==last)
 const role=choices[Math.floor(Math.random()*choices.length)]
 localStorage.wjEntrance16=role+pool.filter(id=>id!==role).join('')
 return Number(role)
}
const openingRole16=location.hash?null:drawOpeningRole16()
if(firstVisit&&openingRole16!==null)state.who=openingRole16
render()

// 演示只用固定示例，不开局，也不改变已选对手、主题或玩法。
function guide8(){
 localStorage.removeItem('wjIntroPending')
 stopSample()
 const pages=[
  ['选一位对手','绯宁','来猜猜我想的是谁？',1,
   '<p>在大厅点「换对手」，可以看看六位对手的性格，听听他们的声音。</p><p>选好主题，人物就会换装。第一次玩，试试「我来猜」。</p>'],
  ['先问一个是非题','青衡','我想好了一位三国人物。',0,
   '<p>哪一句能用「是」或「否」回答？</p><div class="answers8"><button>他姓刘吗？</button><button>他姓什么？</button></div><p id="reply8" role="status">点一句试试，不计入战绩。</p>'],
  ['有把握了再猜','墨川','线索越多，范围越小。',2,
   '<p>点「提问」继续找线索，或点「猜答案」输入一个人名，核对后再确认。每次有效提问或猜测都算一次。</p><p>回到大厅选择主题和玩法，点「开始游戏」就能设置难度。</p>']
 ]
 dialog.classList.add('guide8')
 dialog.setAttribute('aria-labelledby','title8')
 dialog.addEventListener('close',()=>{
  dialog.classList.remove('guide8')
  dialog.removeAttribute('aria-labelledby')
  if(location.hash==='#guide')history.replaceState(null,'',location.pathname+location.search)
 },{once:true})
 function showPage(i){
  const [title,name,line,role,copy]=pages[i]
  popup('新手教程',`<div class="view8" style="--shade8:${inks[role]};--art8:url(wide/${role}.webp)">
   <div><b>${name}</b>${line}</div></div>
   <div class="sheet8">
   <div class="step8">问迹　·　新手教程　 0${i+1} / 03</div>
   <h3 id="title8" tabindex="-1">${title}</h3>${copy}
   <div class="buttons8">
    ${i<2?'<button id="skip8">跳过教程</button>':''}
    ${i?'<button id="back8">上一步</button>':''}
    ${i<2?'<button id="next8">下一步</button>':'<button id="skip8">返回大厅</button>'}
   </div></div>`)
  $('#title8').focus({preventScroll:true})
  dialog.scrollTop=0
  $('#skip8').onclick=()=>dialog.close()
  if(i)$('#back8').onclick=()=>showPage(i-1)
  if(i<2)$('#next8').onclick=()=>showPage(i+1)
  const answers=dialog.querySelectorAll('.answers8 button')
  answers.forEach((b,j)=>b.onclick=()=>{
   answers.forEach(a=>a.setAttribute('aria-pressed',a===b))
   $('#reply8').textContent=j?'这句要回答具体的姓氏。换成「他姓刘吗？」试试。':'青衡答「是」。接下来可以问「他做过皇帝吗？」'
  })
 }
 showPage(0)
}
const gate16=$('#gate16')
if(!location.hash){
 const role=openingRole16
 gate16.dataset.role=role
 gate16.style.setProperty('--shade16',inks[role])
 gate16.style.setProperty('--art16','url(wide/'+role+'.webp)')
 music15.add(gate16)
 gate16.oncancel=e=>e.preventDefault()
 gate16.showModal()
 $('#enter16').onclick=()=>{
  $('#enter16').disabled=true
  music15.enter()
  crossClouds16()
 }
}
else if(location.hash==='#profile')profile9()
else if(!location.hash.startsWith('#setup-')&&(firstVisit&&location.hash!=='#nominate')||location.hash==='#guide')guide8()
window.addEventListener('hashchange',()=>{
 if(location.hash==='#profile'&&!document.querySelector('dialog[open]'))profile9()
 if(location.hash==='#guide'&&!document.querySelector('dialog[open]'))guide8()
})
// 云身沿用人物色相，保留原画的金线、纸纹和象牙白高光。
const pigments16=[[75,143,136],[206,94,69],[74,106,163],[118,155,76],[211,127,42],[132,97,180]]
const silk16=new Image()
if(gate16.open&&!state.still&&!matchMedia('(prefers-reduced-motion: reduce)').matches)silk16.src='wide/cloud16.png'
function cloudArt16(id){
 const art=document.createElement('canvas')
 art.width=1536;art.height=900
 const c=art.getContext('2d')
 c.drawImage(silk16,0,0)
 const pixels=c.getImageData(0,0,1536,900),d=pixels.data,tone=pigments16[id]
 for(let i=0;i<d.length;i+=4){
  if(d[i+3]<10){d[i+3]=0;continue}
  const r=d[i],g=d[i+1],b=d[i+2],light=(r+2*g+b)/4
  if(r-b>49&&r>g+12)continue
  const k=Math.max(0,Math.min(.94,(244-light)/85))
  for(let j=0;j<3;j++)d[i+j]=light+(tone[j]-126)*k+(1-k)*(9-j*11)
 }
 c.putImageData(pixels,0,0)
 return art
}
async function crossClouds16(){
 const enter=()=>{gate16.close();if(firstVisit)guide8()}
 if(state.still||matchMedia('(prefers-reduced-motion: reduce)').matches||!silk16.src)return enter()
 const veil=document.createElement('dialog'),canvas=document.createElement('canvas')
 veil.id='cloud16';veil.setAttribute('aria-label','进入问迹')
 veil.oncancel=e=>e.preventDefault()
 veil.append(canvas);document.body.append(veil)
 let switched=false
 try{
  await Promise.race([silk16.decode(),new Promise(resolve=>setTimeout(resolve,320))])
  if(!silk16.naturalWidth)throw Error()
  const from=Number(gate16.dataset.role),to=state.who
  const a=cloudArt16(from),b=from===to?a:cloudArt16(to)
  const ctx=canvas.getContext('2d'),scale=Math.min(devicePixelRatio,1440/Math.max(innerWidth,innerHeight))
  const w=canvas.width=Math.round(innerWidth*scale),h=canvas.height=Math.round(innerHeight*scale)
  const unit=Math.max(w,h*.94)
  const clamp=x=>Math.max(0,Math.min(1,x))
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
  function draw(t){
   const p=t/1560,blend=smooth((p-.35)/.31),phase=p*2-1
   const strength=1-Math.abs(phase),cover=smooth((strength-.53)/.43)
   const pearl=4*blend*(1-blend)
   const tint=pigments16[from].map((v,j)=>Math.round((v+(pigments16[to][j]-v)*blend)*(1-.79*pearl)+[244,224,188][j]*.79*pearl))
   ctx.clearRect(0,0,w,h)
   const wash=ctx.createLinearGradient(0,h,w,0)
   wash.addColorStop(0,'rgb('+tint+')')
   wash.addColorStop(.55,'rgb('+tint.map(v=>Math.round(v*.55+107))+')')
   wash.addColorStop(1,'rgb('+tint+')')
   ctx.globalAlpha=cover;ctx.fillStyle=wash;ctx.fillRect(0,0,w,h)
   // 前后景沿对角线交错掠过，云头近中线时减速。
   function ribbon(thin,side,y0,y1,size,angle,delay,alpha){
    const q=phase+delay,travel=q*(.53+.85*q*q)
    const x=w*(.5+side*travel),y=h*(y0+(y1-y0)*q+Math.sin(q*3)*.06)
    const width=unit*size*(1+.13*strength),height=width*(thin?270:510)/1536
    ctx.save();ctx.translate(x,y);ctx.rotate(angle+side*q*.095)
    ctx.scale(side,side)
    const opacity=smooth(strength*(phase>0?1.75:2.7))*alpha
    function layer(img,amount){
     if(amount<=0)return
     ctx.globalAlpha=amount
     ctx.drawImage(img,0,thin?630:0,1536,thin?270:510,-width/2,-height/2,width,height)
    }
    layer(a,opacity*(1-blend)/(1-opacity*blend||1))
    layer(b,opacity*blend)
    ctx.restore()
   }
   ribbon(true,1,.21,.05,1.15,-.19,.18,.64)
   ribbon(true,-1,.77,.52,1.12,-.17,.12,.69)
   ribbon(false,-1,.14,.39,1.24,-.09,.09,.94)
   ribbon(false,1,.86,.63,1.36,-.07,.13,.97)
   ribbon(true,-1,.51,.12,1.26,-.31,-.04,.66)
   ribbon(false,1,.55,.55,1.42,-.23,-.04,.96)
   ribbon(false,-1,.32,.01,1.04,-.22,-.12,.87)
   if(pearl>0){
    ctx.globalCompositeOperation='screen'
    ctx.globalAlpha=.23*pearl;ctx.fillStyle='#ffe7bd';ctx.fillRect(0,0,w,h)
    ctx.globalCompositeOperation='source-over'
   }
   for(let i=0;i<64;i++){
    const x=((i*.618+p*.26)%1)*w,y=((i*.373+1-p*.25)%1)*h
    const r=unit*(.00045+.0011*(i%7)/7)
    ctx.globalAlpha=strength*(.5+.48*Math.sin(i*12+p*14));ctx.fillStyle='#ffdf92'
    ctx.beginPath();ctx.ellipse(x,y,r*1.7,r*.7,-.7,0,Math.PI*2);ctx.fill()
   }
   ctx.globalAlpha=1
  }
  veil.showModal()
  gate16.classList.add('depart16')
  await new Promise((resolve,reject)=>{
   let start
   function tick(now){
    try{
     start??=now
     const t=now-start
     if(t>=780&&!switched){
      draw(780);enter();switched=true
      if(firstVisit){veil.close();veil.showModal()}
     }else draw(t)
     if(t<1560)requestAnimationFrame(tick);else resolve()
    }catch(e){reject(e)}
   }
   requestAnimationFrame(tick)
  })
 }catch{if(!switched)enter()}
 finally{veil.close();veil.remove();if(firstVisit)$('#title8')?.focus({preventScroll:true})}
}

$('#closePublic').onclick=()=>dialog.close()
