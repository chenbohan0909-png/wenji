// Each branch owns a stable URL. A preview never calls game APIs.
// Launchable leaves use href; a category supplies children; previews supply neither.
const catalog={
home:{name:"游戏大厅",children:["adventure","party"]},
adventure:{name:"沉浸冒险",tag:"沉浸式",text:"走进故事，用选择改变结局。",art:"adventure-cover.webp",children:["rules","auction","escape","court"]},
party:{name:"轻量派对",tag:"天天派对",text:"猜一猜，画一画，轻松开一局。",art:"party-cover.webp",children:["guess","draw","song","idioms","chain","undercover"]},
rules:{name:"规则之外",tag:"双人合作",text:"各写一条规则，合力找到出口。",art:"wide/5.webp",children:["themes","create"]},
auction:{name:"命运拍卖行",text:"用有限筹码竞拍机会，看看选择如何改变命运。",art:"themed/camp.webp",icon:"⚖"},
escape:{name:"逃离 AI",text:"和 AI 周旋，从对话中找出逃脱的线索。",art:"wide/2.webp",icon:"◇"},
court:{name:"AI 法庭",text:"听证词、举证据，在庭审中为自己的观点辩护。",art:"themed/palace.webp",icon:"§"},
themes:{name:"主题模式",tag:"四个主题",text:"先选世界，再写下属于你们的规则。",art:"adventure-cover.webp",children:["kingdom","hotel","academy","space"]},
hotel:{name:"午夜酒店",text:"前台说酒店没有四楼。午夜的电梯却停在了那里。",art:"worlds.webp",suit:"hotel"},
academy:{name:"魔法学院",text:"赶在最后一堂课结束前解除诅咒，否则你将变成魔法生物。",art:"worlds.webp",suit:"academy"},
space:{name:"太空飞船",text:"找出飞船偏航的原因，趁身体还没完全机械化，重启导航。",art:"worlds.webp",suit:"space"},
kingdom:{name:"猫咪王国",tag:"主题模式 · 双人",text:"探索五处场景，带齐信物，在城门会合。",art:"atlas.webp",suit:"cat",launch:"/cat"},
create:{name:"自定义模式",tag:"自由创造 · 暂未开放",text:"从世界设定开始，和伙伴共同创造故事。",art:"themed/lake.webp",icon:"✧"},
guess:{name:"猜人物",tag:"三种玩法",text:"用是非问答，找出神秘人物。",art:"wide/1.webp",children:["solo","bot","dual"]},
draw:{name:"你画我猜",text:"把题目画出来，让伙伴猜出答案。",art:"wide/3.webp",icon:"✎"},
song:{name:"猜歌名",text:"根据音乐线索，抢答歌曲名称。",art:"wide/5.webp",icon:"♫"},
idioms:{name:"猜成语",text:"从画面和提示中猜出四字成语。",art:"themed/lake.webp",icon:"辞"},
chain:{name:"成语接龙",text:"接住上一个成语的尾字，轮流说出下一个成语。",art:"wide/0.webp",icon:"接"},
undercover:{name:"谁是卧底",text:"描述自己的词语，从细微差别中找出卧底。",art:"wide/2.webp",icon:"？"},
solo:{name:"我来猜",tag:"玩家提问",text:"向 AI 提问，推理它选中的人物。",art:"wide/0.webp",href:"/guess#setup-000"},
bot:{name:"AI 来猜",tag:"AI 提问",text:"你来选人物，回答 AI 的问题。",art:"wide/1.webp",href:"/guess#setup-101"},
dual:{name:"双向对猜",tag:"轮流提问",text:"双方各选一个人物，看谁先猜中。",art:"wide/2.webp",href:"/guess#setup-202"}
};
const main=document.querySelector("main");
const parent=new Map();
for(const [key,node] of Object.entries(catalog)) for(const id of node.children||[])parent.set(id,key);
const sections={
 "游戏房间":[["创建房间","/cat"],["房号加入","/cat#join"],["邀请好友","/cat","建房后可用二维码、链接或房号邀请。"],["选择主持人","/cat","建房后由房主选择，全房共享。"],["难度与规则","/cat","进入房间后选择难度，双方分别提交规则。"]],
 "AI 主持人":[["主题造型","#themes"],["角色介绍与试听","voices"],["外观与互动","interaction"]],
 "社交":[["好友","friends"],["最近一起玩过","partners"],["游戏邀请","invites"]],
 "个人中心":[["虚拟形象","/cat","设置游客昵称并挑选预设形象。"],["服装与装扮","closet"],["最近游玩","recent"],["游戏记录","history"],["成就与称号","badges"],["意见与反馈","feedback","猫咪王国结算后可评价，独立反馈入口暂未开放。"]],
 "玩法提案":[["AI 变形画","paint"],["AI 默契制造局","sync"],["难倒 AI","challenge"],["AI 无限挑战","infinite"],["不许说那个词","taboo"],["万物成案","case"],["AI 平行世界","parallel"],["谁的故事","story"],["兴趣擂台","quiz"],["同频雷达","radar"],["只有我们懂的梗","joke"],["猜猜我是谁","who"]]
};
parent.set("directory","home");
parent.set("proposals","party");
catalog.proposals={name:"更多玩法"};
catalog.directory={name:"全部功能"};
for(const rows of Object.values(sections))for(const [name,key,desc] of rows){
 if(/^[a-z]/.test(key)){
 parent.set(key,rows===sections["玩法提案"]?"proposals":"directory");
 catalog[key]={name,text:desc||"该功能仍在规划中。",art:"themed/palace.webp"};
 }
}
function directory(only=false){
 return Object.entries(only?{"玩法提案":sections["玩法提案"]}:{"推荐游戏":[["猫咪王国","#kingdom"],["猜人物","#guess"],["沉浸冒险","#adventure"],["轻量派对","#party"]],...sections}).map(([title,rows])=>
 '<section class="group"><h2>'+title+'</h2>'+rows.map(([name,key,desc])=>{
 const soon=/^[a-z]/.test(key);
 return '<a href="'+(soon?'#':'')+key+'">'+name+'<small>'+(soon&&key!=="voices"?'暂未开放':desc||'→')+'</small></a>';
 }).join("")+'</section>').join("");
}
function collection(node){
 const faces=cast.map(([name],i)=>
 '<figure><span class="royal" data-suit="'+node.suit+'" data-host="'+i+'"></span><figcaption>'+name+'</figcaption></figure>').join("");
 return '<section class="collection"><h1>'+node.name+' · 主持人图鉴</h1><p>'+node.text+'</p><div>'+faces+'</div>'+(node.launch?'<a class="cta" data-game="cat" href="'+node.launch+'">进入王国　→</a>':'<a class="cta" href="#themes">暂未开放 · 返回主题</a>')+'</section>';
}
let sample;
function stopSample(){
 if(!sample)return;
 sample.pause();URL.revokeObjectURL(sample.src);sample=null;
}
main.addEventListener("click",async e=>{
 const button=e.target.closest("[data-voice]");
 if(!button)return;
 stopSample();
 const status=main.querySelector("output");
 status.textContent="正在加载";
 try{
 const r=await fetch("/api/game?op=speech",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sample:Number(button.dataset.voice)})});
 if(!r.ok)throw Error();
 const blob=await r.blob();
 if(!button.isConnected||sample)return;
 sample=new Audio(URL.createObjectURL(blob));
 sample.onended=()=>{status.textContent="试听结束";stopSample()};
 await sample.play();status.textContent="正在播放 · "+cast[button.dataset.voice][0];
 }catch{status.textContent="未能播放，请重新试听"}
});
function render(){
 stopSample();
 const h=location.hash.slice(1);
 const id=parent.has(h)&&!catalog[h].href?h:"home";
 const node=catalog[id], home=id==="home",back=parent.get(id);
 document.title="问迹 · "+node.name;
 document.body.dataset.page=id;
 const more=document.querySelector(".directory");
 more.textContent=id==="party"?"更多玩法":"全部功能";
 more.href=id==="party"?"#proposals":"#directory";
 document.querySelector("nav").innerHTML=(back?'<a href="#'+back+'">‹ 返回'+catalog[back].name+'</a><span>/</span>':"")+'<strong>'+node.name+'</strong>';
 const art=x=>'style="--art:url(/'+x.art+')"';
 if(id==="voices")main.innerHTML='<output aria-live="polite">选择一位主持人试听</output><section class="voices">'+cast.map(([name,role,tip],i)=>
 '<article><img alt="" src="/themed/N'+i+'-face.webp"><h2>'+name+' · '+role+'</h2><p>'+tip+'</p><button data-voice="'+i+'">试听 '+name+'</button></article>').join("")+'</section>';
 else if(id==="proposals")main.innerHTML=directory(true);
 else if(id==="directory")main.innerHTML=directory();
 else if(node.suit)main.innerHTML=collection(node);
 else if(!node.children){
 main.innerHTML='<section class="preview" '+art(node)+'><div><small>暂未开放</small><h1>'+node.name+'</h1><p>'+node.text+'</p><a class="cta" href="#'+back+'">返回'+catalog[back].name+'　←</a></div></section>';
 }else{
 const cards=node.children.map(key=>{
 const x=catalog[key],live=x.href||x.children||x.launch;
 return '<a data-game="'+key+'" href="'+(x.href||"#"+key)+'" class="tile '+(live?"live":"soon")+'" '+art(x)+'>'+
 '<small>'+(x.tag||"暂未开放")+'</small><div class="copy"><h2>'+x.name+'</h2><p>'+x.text+'</p><b>'+(home?"选择游戏":x.launch?"进入主题":x.suit?"查看主持人":key==="themes"?"选择主题":x.children?(key==="rules"?"选择模式":"选择玩法"):live?"进入游戏":"玩法预告")+' <i>→</i></b></div></a>';
 }).join("");
 main.innerHTML='<section class="grid count'+node.children.length+'" aria-label="'+node.name+'">'+cards+'</section>';
 }
 main.focus({preventScroll:true}); window.scrollTo(0,0);
}
addEventListener("hashchange",render);render();
