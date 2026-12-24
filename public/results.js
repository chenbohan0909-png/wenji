function put(parent,tag,text,cls){
 const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n
}
function action(p,t,fn,cls){const b=put(p,'button',t,cls);b.onclick=fn;return b}
const journal=(()=>{
const modes=['我来猜','AI 来猜','双向对猜'],themes=['三国正史','水浒传','古代皇帝'],levels=['简单','普通','困难']
const axes=['竞技能力','知识储备','逻辑推理','精准判断','知识广度','思维敏捷']
function weighted(rows,measure){
 const part=a=>{
  const list=a.map(measure).filter(Number.isFinite)
  return list.length?list.reduce((a,b)=>a+b,0)/list.length:null
 }
 const newer=part(rows.slice(-20)),older=part(rows.slice(0,-20))
 const n=newer===null?older:older===null?newer:.7*newer+.3*older
 return n===null?null:Math.round(Math.min(100,Math.max(0,n)))
}
function metrics(rows){
 if(rows.length<5)return axes.map(()=>null)
 const themes=new Set(rows.filter(r=>r.hit).map(r=>r.theme))
 return [
 weighted(rows,r=>r.m===2&&[0,1].includes(r.result)?100*(r.result===0):null),
 weighted(rows,r=>r.checked?100*r.correct/r.checked:null),
 weighted(rows,r=>r.hit?100*Math.min(1,5/(r.q+r.tries)):null),
 weighted(rows,r=>r.tries?100*Number(r.hit)/r.tries:null),
 themes.size?Math.round(100*themes.size/3):null,
 weighted(rows,r=>r.hit&&r.seconds>0?100*Math.min(1,8/r.seconds):null)]
}
function titleFor(rows){
 if(rows.length<10)return ''
 if(new Set(rows.filter(r=>r.hit).map(r=>r.theme)).size===3)return '三卷通识'
 if(rows.filter(r=>r.m===2&&r.result===0).length>=5)return '对弈高手'
 if(rows.filter(r=>r.hit&&r.tries===1).length>=5)return '一猜即中'
 return '十局问客'
}
const ink17=['#126a60','#ab471f','#60519a']
function radar(parent,series){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 320 276');svg.setAttribute('class','radar');svg.setAttribute('aria-hidden','true')
 const point=(i,r)=>[160+r*Math.sin(i*Math.PI/3),138-r*Math.cos(i*Math.PI/3)]
 function shape(tag,params){
  const n=document.createElementNS(svg.namespaceURI,tag)
  for(const [k,v] of Object.entries(params))n.setAttribute(k,v)
  svg.append(n);return n
 }
 for(const r of [20,40,60,80,100])shape('polygon',{points:axes.map((_,i)=>point(i,r)).join(' '),stroke:'#c8d3c9',fill:'none'})
 axes.forEach((label,i)=>{
  const [x,y]=point(i,100)
  shape('line',{x1:160,y1:138,x2:x,y2:y,stroke:'#c8d3c9'})
  const [tx,ty]=point(i,132)
  shape('text',{x:tx,y:ty+4,'text-anchor':'middle',fill:'#174d44','font-size':12}).textContent=label
 })
 for(const {values,level} of series){
  const color=ink17[level]||ink17[0],dash=['none','7 3','2 3'][level]||'none'
  if(values.every(Number.isFinite))shape('polygon',{points:values.map((v,i)=>point(i,v)).join(' '),fill:color+(series.length>1?'10':'29')})
  values.forEach((v,i)=>{
   if(v===null)return
   const [cx,cy]=point(i,v),next=values[(i+1)%6]
   if(next!==null){const [x2,y2]=point(i+1,next);shape('line',{x1:cx,y1:cy,x2,y2,stroke:color,'stroke-width':2,'stroke-dasharray':dash})}
   shape('circle',{cx,cy,r:4,fill:color,stroke:'#fff4df'})
  })
 }
 parent.append(svg)
}
function summarize(rows){
 const dual=rows.filter(r=>r.m===2),solo=rows.filter(r=>!r.m),bot=rows.filter(r=>r.m===1)
 const w=dual.filter(r=>r.result===0).length,l=dual.filter(r=>r.result===1).length
 let streak=0
 for(const r of dual){if(r.result===0)streak++;if(r.result===1)streak=0}
 const hit=rows.filter(r=>r.hit),help=rows.filter(r=>r.m!==0)
 const pct=(a,b)=>b?Math.round(a*100/b)+'%':'暂无数据'
 return ['双向胜率 '+pct(w,w+l)+' · '+w+' 胜 '+l+' 负 '+(dual.length-w-l)+' 平 · 当前 '+streak+' 连胜',
 '我猜中 '+(solo.length?solo.filter(r=>r.hit).length+'/'+solo.length+' 局':'暂无数据')+' · 对手限内猜中 '+(bot.length?bot.filter(r=>r.botHit).length+'/'+bot.length+' 局':'暂无数据'),
 '猜中时平均提问 '+(hit.length?(hit.reduce((s,r)=>s+r.q,0)/hit.length).toFixed(1)+' 次':'暂无数据'),
 '正式猜测正确率 '+pct(hit.length,rows.reduce((s,r)=>s+r.tries,0))+' · 求助率 '+pct(help.filter(r=>r.help).length,help.length)]
}
function retrospective(g,d,elapsed){
 if(g?.phase!=='done')return

 const rows=g.history.slice(0,g.review.scoredRows),mine=rows.filter(r=>!r.side)
 const qs=mine.filter(r=>r.text!=='猜人'),guesses=mine.length-qs.length
 const hit=mine.some(r=>r.answer==='猜中')
 if(g.mode!=='bot'){
  put(d,'h3','我的推理')
  if(mine.length&&elapsed>0)put(d,'small','平均主动思考 '+(elapsed/1000/mine.length).toFixed(1)+' 秒 / 次')
  put(d,'p','提问 '+qs.length+' 次，正式猜测 '+guesses+' 次。'+(hit?'第 '+mine.length+' 次行动猜中。':'本局计分阶段未猜中。'))
  const first=mine.findIndex(r=>r.text==='猜人')
  const repeat=qs.length-new Set(qs.map(r=>r.text.replace(/^(他|她|这个人|此人)/,''))).size
  put(d,'p',repeat?'有 '+repeat+' 次重复提问。下局出手前可以先看公开记录。':first>=0&&mine[first].answer==='未猜中'?'第 '+(first+1)+' 次行动首次猜错。下一局可以先用一个是非问题核对猜想，再提交人名。':hit?'这局只猜了一次就命中。下次可以尝试减少前面的提问。':!mine.length?'本局没有有效提问或猜测，暂时无法分析。':'还没有猜中。下局可以在掌握两三条线索后尝试验证一个人选。')
 }
 if(g.mode!=='solo'){
  put(d,'h3','我的回答')
  put(d,'p','私下求助 '+g.review.help.length+' 次。')
  const {checked,correct,disputes}=g.review
  put(d,'p',checked?'可独立核实 '+checked+' 次，回答一致 '+correct+' 次。':'暂无可独立核实的回答。')
  for(const h of disputes)put(d,'p',h.question+' 你答“'+h.reply+'”，规则判为“'+h.expected+'”。'+h.basis)
 }
 if(g.review.help.length){
  put(d,'h3','私下核实 · 仅自己可见')
  for(const h of g.review.help)put(d,'p',h.question+' 建议“'+h.suggestion+'”。'+h.basis+' 你的选择为'+(h.reply||'未提交')+'。')
 }
 if(rows.length<g.history.length)put(d,'small','另有 '+(g.history.length-rows.length)+' 次续猜行动，不计入成绩。')
 put(d,'small','本机规则分析，仅本局可查看，不上传对话。')
}
function record(g,m,level,elapsed){
 const mine=g.history.slice(0,g.review.scoredRows).filter(r=>!r.side)
 const tries=mine.filter(r=>r.text==='猜人'),theme=g.themeCode,hit=tries.some(r=>r.answer==='猜中')
 const row={theme,m,level,role:g.role,result:g.result,help:g.review.usedHelp,hit,
  q:mine.length-tries.length,tries:tries.length,checked:g.review.checked,correct:g.review.correct,
  seconds:mine.length&&elapsed?Math.max(.01,Math.round(elapsed/mine.length/10)/100):null,
  botHit:!g.review.surrender&&g.result===1}
 try{
  localStorage.wjRecords=JSON.stringify([...records(),row])
  if(m!==1){
   state.recentWins??={}
   state.recentWins[theme]=[...(state.recentWins[theme]||[]),hit].slice(-5)
   save()
  }
 }catch{g.saveFailed=true}
}
function finish({g,round,name,mode,level,elapsed,guesses,speak,settings,close,setBack,auto}){
 const r=g.review
 const scene=put(round,'div','','land6')
 music15.add(scene)
 put(scene,'div',themes[state.t]+'　/　'+modes[mode]+'　/　'+levels[level],'folio6')
 const quote=put(scene,'div','','quote6')
 put(quote,'b',name)
 put(quote,'div',g.spoken||(r.surrender?'歇一歇，下局再会。':g.result===0?'好眼力，正是此人。':g.result==='draw'?'棋逢对手，幸会！':'谜底已揭，一起回看这局吧。'))
 const msg=put(quote,'span','');msg.id='sayStatus';msg.setAttribute('role','status')
 if(g.spoken){
  action(quote,'▷ 播放',()=>speak(msg),'replay')
  if(auto)speak(msg)
 }
 const paper=put(round,'div','','sheet6')
 function view(tab){
  paper.replaceChildren()
  const d=put(paper,'div','','leaf6')
  setBack(tab?()=>view(0):null)
  if(tab){
   action(d,'‹ 返回结算',()=>view(0))
   put(d,'h2',tab===1?'对局回顾':'智能复盘')
   if(tab===2)retrospective(g,d,elapsed)
   else{
    if(!g.history.length)put(d,'p','本局还没有行动记录。')
    g.history.forEach((row,i)=>{
     if(i===r.scoredRows)put(d,'h3','续猜 · 不计成绩')
     const item=put(d,'div','','log6')
     put(item,'b',String(i+1).padStart(2,'0')+'　'+(row.side?name:'我'))
     put(item,'span',guesses.has(i)?'猜 '+guesses.get(i):row.text)
     put(item,'strong',row.answer)
    })
   }
  }else{
   put(d,'div','问 迹　◆　本 局 结 算','mark6')
   put(d,'h2',r.surrender?'你已认输':({0:'你赢了',1:mode===1?name+'猜中了':name+'获胜',draw:'双方平局',limit:'对手未在限额内猜中'})[g.result]||'本局结束')
   put(d,'p','你行动 '+g.counts[0]+' 次　·　'+name+'行动 '+g.counts[1]+' 次')
   r.portraits.forEach((c,i)=>{
    if(g.same&&i)return
    const card=put(d,'div','','card6')
    put(card,'span',g.same?'心有灵犀 · 同一谜底':i||mode===1?'你的谜底':name+'的谜底')
    put(card,'strong',c.name)
    put(card,'div',c.role)
    if(c.fact)put(card,'div','冷知识　'+c.fact,'fact6')
   })
   if(r.unlisted){
    put(d,'p',r.unlisted+' 次猜测不在本主题中，按猜错计。')
    action(d,'申请收录人物',()=>nominate11(false),'apply11')
   }
   if(g.saveFailed)put(d,'p','本机存储不足，战绩可能未保存。')
   const tools=put(d,'div','','row6')
   action(tools,'对局回顾',()=>view(1));action(tools,'智能复盘',()=>view(2))
   action(d,'再来一局',()=>{settings();if(!mode)$('#launch').click();else $('#secret').focus()},'again6')
   action(d,'分享游戏',share18,'invite18')
   const links=put(d,'div','','row6')
   action(links,'更换设置',settings)
   action(links,'评价本局',()=>feedback10.open(true))
   action(links,'返回大厅',close)
  }
  paper.scrollTop=0;$('#ready').scrollTop=0
  d.tabIndex=-1;d.focus({preventScroll:true})
 }
 view(0)
}
function stats(){
 popup('我的战绩','')
 dialog.classList.add('book6')
 dialog.addEventListener('close',()=>dialog.classList.remove('book6'),{once:true})
 const root=$('#body'),rows=records(),filters=put(root,'div','','filters6')
 function select(label,items){
  const s=put(filters,'select','');s.setAttribute('aria-label',label)
  for(const t of [label,...items])s.add(new Option(t))
  s.onchange=draw;return s
 }
 const inputs=[select('全部玩法',modes),select('全部主题',themes),select('全部对手',cast.map(c=>c[0])),select('全部难度',levels)]
 let compare17=false
 const main=put(root,'div','','summary6')
 function draw(){
  main.replaceChildren()
  const list=rows.filter(r=>[r.m,'SWE'.indexOf(r.theme),r.role,r.level].every((n,i)=>!inputs[i].selectedIndex||inputs[i].selectedIndex===n+1))
  const n=list.length,rank=titleFor(rows)
  const left=put(main,'div','')
  const player9=put(left,'h3',state.name+'　'+(rank||'初入问迹'))
  if(Number.isInteger(state.avatar)){
   const icon=document.createElement('span');icon.className='recordAvatar9'
   avatar9(icon,state.avatar,state.name);player9.prepend(icon)
  }
  put(left,'b','已结算 '+n+' 局　·　本机记录')
  for(const line of summarize(list))put(left,'p',line)
  const recent=list.slice(-5).reverse()
  if(n>=10){
   const now=metrics(list.slice(-5)),prev=metrics(list.slice(-10,-5))
   const changes=axes.flatMap((a,i)=>now[i]===null||prev[i]===null?[]:[{a,d:now[i]-prev[i]}])
   changes.sort((a,b)=>Math.abs(b.d)-Math.abs(a.d))
   const best=changes[0]
   if(best){
    put(left,'h3','阶段对比')
    put(left,'p','最近 5 局与此前 5 局相比，'+(best.d?best.a+(best.d>0?'提升 ':'下降 ')+Math.abs(best.d)+' 分。':'有记录的维度保持稳定。'))
   }
  }
  if(n)put(left,'h3','近期对局')
  for(const r of recent)put(left,'div',[themes['SWE'.indexOf(r.theme)],cast[r.role][0],modes[r.m],levels[r.level],r.m===1?r.botHit?'猜中':r.result==='limit'?'超限':'认输':({0:'胜',1:'负',draw:'平'})[r.result]].join(' · '),'recent6')
  const right=put(main,'div','','chart6')
  const selected=inputs[3].selectedIndex-1
  const stage=n=>n<5?'还差 '+(5-n)+' 局':n<10?'预览':'正式'
  const groups=levels.map((label,level)=>{
   const sample=list.filter(r=>r.level===level)
   return {label,level,count:sample.length,values:metrics(sample)}
  })
  const heading=put(right,'h3','六维能力')
  const tabs=put(right,'div','','tabs17')
  const panel=put(right,'div','','scores17')
  function chart(compare){
   if(selected<0)compare17=compare
   panel.replaceChildren()
   for(const [i,button] of Array.from(tabs.children).entries())button.setAttribute('aria-pressed',String(i===Number(compare)))
   heading.textContent=compare?'六维能力 · 难度对比':'六维能力 · '+(n<5?'积累中 '+n+'/5':n<10?'预览 '+n+'/10':'百分制')
   const series=compare?groups:[{level:selected,values:metrics(list)}]
   const eligible=series.filter(s=>s.values.some(Number.isFinite))
   if(eligible.length)radar(panel,eligible)
   if(compare){
    const table=put(panel,'table','','compare17')
    table.setAttribute('aria-label','各难度六维评分')
    const head=table.createTHead().insertRow()
    put(head,'th','难度')
    for(const g of groups){
     const cell=put(head,'th',g.label)
     cell.style.setProperty('--line17',ink17[g.level])
     put(cell,'small',g.count+' 局')
    }
    const body=table.createTBody()
    const status=body.insertRow()
    put(status,'th','进度')
    groups.forEach(g=>put(status,'td',stage(g.count)))
    axes.forEach((axis,i)=>{
     const row=body.insertRow();put(row,'th',axis)
     groups.forEach(g=>put(row,'td',g.values[i]??'—'))
    })
    put(panel,'p','各难度满 5 局可预览，满 10 局正式展示。缺少样本的项目以「—」表示。')
   }else{
    if(n>=5){
     const legend=put(panel,'div','','values6')
     axes.forEach((a,i)=>put(legend,'div',a+' '+(series[0].values[i]??'待解锁')))
    }
    put(panel,'p',n<5?'再完成 '+(5-n)+' 局可预览。':n<10?'满 10 局正式展示。':'分数来自当前筛选范围。')
   }
  }
  if(selected<0){
   action(tabs,'综合表现',()=>chart(false))
   action(tabs,'难度对比',()=>chart(true))
  }
  chart(selected<0&&compare17)
 }
 draw()
 const info=put(root,'details','')
 put(info,'summary','评分说明与隐私')
 put(info,'p','可筛选难度单独查看。近 20 局占七成，更早占三成，只有一组有样本时用该组。竞技看双向胜率，知识看独立回答正确率，判断看每局猜测命中率。广度按累计猜中的主题占比计算。')
 put(info,'p','猜中局中，推理按 5 次行动、敏捷按平均 8 秒以内满分，超出按比例折算。仅统计前台主动思考时间。满 10 局可获称号。试玩评分仅供参考，战绩只存本机，不保存问答和谜底。')
}
return {record,finish,stats}
})()

// 评价只关联当前页面最近一次结算。自由文字草稿不进入请求体。
const feedback10=(()=>{
 let last=null
 const groups=[
  ['rating','这局玩得怎么样？',[[1,'1'],[2,'2'],[3,'3'],[4,'4'],[5,'5']]],
  ['stuck','哪一步最不顺手？',[['none','都顺利'],['rules','看规则'],['lock','选人物'],['ask','提问'],['voice','语音'],['help','求助'],['result','看结算']]],
  ['again','还想再玩一局吗？',[[true,'想'],[false,'暂时不想']]],
  ['share','愿意推荐给朋友吗？',[[true,'愿意'],[false,'暂时不愿意']]]
 ]
 function open(inRound=false){
  const entry=last
  const box=document.createElement('dialog')
  box.className='survey10';box.setAttribute('aria-labelledby','title10')
  box.innerHTML=`<div class="cap10"><div><small></small><h2 id="title10"></h2></div><button aria-label="关闭评价">×</button></div><div class="body10"></div>`
  const main=box.querySelector('.body10')
  box.querySelector('small').textContent=entry?.title||'问迹　·　试玩'
  box.querySelector('h2').textContent=inRound?'评价本局':'意见反馈'
  box.querySelector('button').onclick=()=>box.close()
  box.onclose=()=>{if(entry?.refresh===draw)entry.refresh=null;box.remove()}
  function draw(){
   main.replaceChildren()
   if(!entry||entry.sent||entry.closed){
    box.scrollTop=0
    const title=!entry?'完成一局后就能评价':entry.sent?'谢谢你的反馈':'这局已结束评价'
    const text=!entry?'结算时可以直接评价，也可以回到大厅，在下一局开始前填写。':entry.sent?'这局的评价已收到，无需重复提交。':'本局评价已过期或已提交。下一局结束后可以再次评价。'
    const note=put(main,'div','','note10')
    put(note,'strong',title);put(note,'p',text)
    if(!entry||!inRound)draft(main,!entry)
    action(main,inRound?'返回结算':'返回大厅',()=>box.close(),'submit10')
    return
   }
   put(main,'p','任选一项即可提交。再点一次可取消选择。','hint10')
   const {values}=entry
   for(const [field,label,options] of groups){
    const group=put(main,'fieldset','','field10 '+field)
    put(group,'legend',label)
    const row=put(group,'div','','picks10')
    for(const [value,text] of options){
     const b=action(row,text,()=>{
      if(values[field]===value)delete values[field]
      else values[field]=value
      Array.from(row.children).forEach((el,i)=>el.setAttribute('aria-pressed',options[i][0]===values[field]))
      submit.disabled=!Object.keys(values).length
      status.textContent=''
     })
     b.setAttribute('aria-pressed',values[field]===value)
     if(field==='rating')b.setAttribute('aria-label',text+' 分')
    }
    if(field==='rating'){
     const scale=put(group,'div','','scale10')
     put(scale,'span','不满意');put(scale,'span','很满意')
    }
    group.disabled=entry.pending
   }
   const status=put(main,'p',entry.error||'','issue10');status.setAttribute('role','status')
   const submit=action(main,entry.pending?'正在提交…':'提交评价',async()=>{
    if(entry.pending||entry.sent||entry.closed||entry!==last||!Object.keys(values).length)return
    entry.pending=true;entry.error=''
    main.querySelectorAll('fieldset').forEach(el=>el.disabled=true)
    submit.disabled=true;submit.textContent='正在提交…'
    try{
     const r=await gameRequest('/feedback',{method:'POST',headers:{'Content-Type':'application/json','X-Round':entry.key},body:JSON.stringify(values),signal:AbortSignal.timeout(10000)})
     if(r.status===202&&(await r.json()).accepted===true)entry.sent=true
     else if(r.status===403||r.status===409)entry.closed=true
     else entry.error=r.status===429?'操作太快了，请稍后再试。':'未能提交，请稍后重试。'
    }catch{entry.error='未收到确认，已保留选择。请检查网络后重试。'}
    finally{
     entry.pending=false
     if(entry.sent||entry.closed){entry.key='';entry.values={}}
     entry.refresh?.()
    }
   },'submit10')
   submit.disabled=entry.pending||!Object.keys(values).length
   put(main,'p','仅统计所选项，不上传昵称、问答或语音。','hint10 privacy10')
   if(!inRound)draft(main,false)
   if(entry.error)status.scrollIntoView({block:"nearest"})
  }
  function draft(parent,expanded){
   const det=put(parent,'details','','draft10');det.open=expanded
   put(det,'summary','本机草稿')
   const input=put(det,'textarea','');input.rows=3;input.placeholder='先记下遇到的问题…';input.setAttribute('aria-label','本机草稿')
   input.value=localStorage.wjDraft||''
   const info=put(det,'p','仅保存在这台设备上，不随评价提交。','hint10')
   input.oninput=()=>{try{localStorage.wjDraft=input.value;info.textContent='已保存在本机，不随评价提交。'}catch{info.textContent='本机保存失败，请先复制文字。'}}
  }
  if(entry)entry.refresh=draw
  document.body.append(box);draw();box.showModal()
 }
 return {open,begin(key,title){last={key,title,values:{},pending:false}},clear(){last=null}}
})()

// 人物申请与对局独立。只传玩家明确填写的姓名和主题。
function nominate11(fromSetup=false){
 if(document.querySelector('.nomination11[open]'))return
 const box=document.createElement('dialog')
 box.className='survey10 nomination11'
 box.setAttribute('aria-labelledby','title11')
 box.innerHTML=`<div class="cap10"><div><small>问迹　·　人物志</small><h2 id="title11">申请收录人物</h2></div><button aria-label="关闭申请">×</button></div>
 <form class="body10">
 <fieldset class="field10"><legend>人物所属主题</legend><div class="picks10"></div></fieldset>
 <label for="candidate11">人物姓名</label>
 <input id="candidate11" autocomplete="off" spellcheck="false" lang="zh-CN" placeholder="请输入人物全名">
 <p class="hint10">请填写 2 至 8 个汉字，仅限历史或文学人物。请勿填写个人信息。</p>
 <p class="message11" role="alert"></p>
 <button class="submit10" type="submit">提交收录申请</button>
 <p class="hint10 privacy10">审核通过后才会加入题库。</p></form>`
 const form=box.querySelector('form'),input=form.querySelector('input'),msg=form.querySelector('.message11')
 const submit=form.querySelector('.submit10'),row=form.querySelector('.picks10')
 const themes=['三国正史','水浒传','古代皇帝']
 let selected=state.t,waiting=false,typing=false
 function update(){
  Array.from(row.children).forEach((b,i)=>b.setAttribute('aria-pressed',i===selected))
  const art=['camp','lake','palace'][selected]||'lake'
  box.style.setProperty('--scene11','url(themed/'+art+'.webp)')
  submit.disabled=waiting||selected<0||!input.value.trim()
 }
 themes.forEach((theme,i)=>{
  const b=action(row,theme,()=>{selected=i;msg.textContent='';update()})
  b.type='button'
 })
 const close=()=>box.close()
 box.querySelector('.cap10 button').onclick=close
 box.onclose=()=>{
  box.remove()
  if(location.hash==='#nominate')history.replaceState(null,'',location.pathname+location.search)
  if(fromSetup&&$('#ready').open)$('#secret').focus()
 }
 input.oncompositionstart=()=>{typing=true}
 input.oncompositionend=()=>{typing=false;update()}
 input.oninput=()=>{msg.textContent='';update()}
 form.onsubmit=async e=>{
  e.preventDefault()
  if(waiting||typing||selected<0)return
  const name=input.value.trim()
  if(!/^[\u4e00-\u9fff]{2,8}$/.test(name)){
   msg.textContent='请用 2 至 8 个汉字填写人物姓名。';input.focus();return
  }
  waiting=true;update();input.readOnly=true;form.querySelector('fieldset').disabled=true
  msg.textContent='';submit.textContent='正在提交…'
  try{
   const res=await gameRequest('/nominate',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({theme:'SWE'[selected],name}),signal:AbortSignal.timeout(10000)})
   if(res.status!==202||!(await res.json()).accepted)throw res.status
   if(!box.open)return
   form.replaceChildren()
   const note=put(form,'div','','note10')
   note.setAttribute('role','status')
   put(note,'strong','已收到收录申请')
   put(note,'p',themes[selected]+' · '+name)
   put(note,'p','审核通过后才会加入题库。'+(fromSetup?'本局请先换一位已收录的人物。':''))
   const done=action(form,fromSetup?'返回开局设置':'完成',close,'submit10')
   done.type='button';done.focus();box.scrollTop=0
  }catch(err){
   waiting=false;input.readOnly=false;form.querySelector('fieldset').disabled=false
   msg.textContent=err===400?'请核对主题和人名，仅填写历史或文学人物姓名。':err===429?'提交过于频繁，请稍后再试。':'暂时无法确认提交结果，请稍后重试。'
   submit.textContent='重新提交';update()
  }
 }
 document.body.append(box);update();box.showModal()
}
$('#nominate11').onclick=()=>nominate11()
function previewNomination11(){
 if(location.hash==='#nominate'&&!document.querySelector('dialog[open]'))nominate11()
}
window.addEventListener('hashchange',previewNomination11)
previewNomination11()

// 分享只使用试玩服务发放的公共入口，不读取页面地址、玩家资料或对局。
async function share18(){
 const box=put(document.body,'dialog','','share18')
 box.setAttribute('aria-labelledby','shareTitle18')
 const title=put(box,'h2','分享问迹');title.id='shareTitle18'
 const content=put(box,'div','','inviteBody18')
 const status=put(box,'p','正在准备链接…','status18');status.setAttribute('role','status')
 action(box,'关闭',()=>box.close(),'close18')
 let timer
 box.onclose=()=>{clearTimeout(timer);box.remove()}
 box.showModal()
 function expire(){
  content.replaceChildren()
  status.textContent='试玩链接已失效。'
 }
 try{
  const r=await gameRequest('/share-info',{cache:'no-store',signal:AbortSignal.timeout(5000)})
  if(!r.ok)throw Error()
  const {url}=await r.json()
  const qr=url==='https://wenji-trial.vercel.app/?from=share'?'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQMAAAEDAQAAAAAZqlxmAAAB/0lEQVR4nO1ZS66bQBCsBkuwm3cDuMn4ZgM3wzeBG8AOJExF3eD3wiZRFJ5DRtQGZtyC7q6hfxbi1+iS3wgAl8Qelz/2uPzxPf4YRJEPcodIDqBOnraVxOZ1kOwLknPWF81PK5IUkm181jaQOWOLsEDNrGTOeiBEZ23ydTuUvtJldw/Lv9TjPRKOtZCDlKi/8S0nkPBc2QwJ9EArHFm9XY+3SHQicsNQAnjmg6+ZYNKYfOxbThKlNvTwFI77zThj8mJnl5xt0yK0r6KLyVgZrMgRBYnUbFcU0eZbaifk2o1UBJmBtdaIk1ukym216KUJQNZHyy18pfZhS0S+WlIqxZFy2wThqBnWjrBVjmSDKLlVaGVckMsapbZLnNa2CEs6OjZhbYVeTNtv0fW3npJOObpQMRtd64U3aLd7Ok0P+m7xOsKAaz2RjpqP4uS2BGSSDw3N6WirGYPXRHQyTY+QcFpP6BF+VDLppAb4bIXOpelBUQoyW52sl5eZ0eZbQ2/BeMu+7LU5iPK7FZs5Aja0GCQInrmVVGfT9BCJ4tXqhadIwVpjsq7+5Bn/3cxxg2YgdUGEtVTydTvYpEY+8BDltgs8q6aHSHT3mres8zZ+c6wjncLBWj1niWgq2oeR2gVZop45Pii3rCtRy+T6U2r6lxJy/Vt9Sl6SS2KHyx/Y4QfJjqC2qX3hHwAAAABJRU5ErkJggg==':''
  if(!box.open)return
  if(url!==location.origin+'/?from=share')throw Error()
  put(content,'p','邀请朋友独立开局')
  if(qr?.startsWith('data:image/png;base64,')){
   const img=put(content,'img','');img.alt='问迹试玩二维码';img.src=qr
  }
  const field=put(content,'input','');field.readOnly=true;field.value=url;field.setAttribute('aria-label','游戏链接')
  field.onclick=()=>field.select()
  const buttons=put(content,'div','','shareActions18')
  action(buttons,'复制链接',async()=>{

   try{
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(url)
    else{field.focus();field.select();if(!document.execCommand('copy'))throw Error()}
    status.textContent='已复制游戏链接。'
   }catch{field.focus();field.select();status.textContent='已选中链接，请手动复制。'}
  })
  if(navigator.share)action(buttons,'系统分享',async()=>{

   try{await navigator.share({url})}catch(e){if(e.name!=='AbortError')status.textContent='请复制链接分享。'}
  })
  status.textContent='只分享游戏入口，不含本局记录。'
 }catch{
  if(!box.open)return
  status.textContent='暂时没有可用的试玩链接。'
  action(content,'重试',()=>{box.close();share18()})
 }
}
$('#share18').onclick=share18
