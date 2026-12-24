// 规则层依据固定、公开的身份特征校验提议。此模块不接收对局对象、谜底或档案正文。
const q=s=>'此人'+s+'？'
import {surname,hasSurname} from './attributes.mjs'
const tests={
 S:[
 ['生前称过帝吗','刘备 刘禅 孙权 曹丕'],
 ['是曹操的儿子吗','曹植 曹丕'],
 ['是开国皇帝吗','刘备 孙权 曹丕'],
 ['是蜀汉皇帝吗','刘备 刘禅'],
 ['是东吴皇帝吗','孙权'],
 ['曾在长坂断桥拒敌吗','张飞'],
 ['是孙坚的儿子吗','孙权 孙策'],
 ['曾设计白衣渡江吗','吕蒙']
 ],
 W:[['是梁山一百零八将之一吗','宋江 卢俊义 吴用 林冲 鲁智深 武松 李逵 杨志 燕青 史进 花荣 公孙胜 戴宗 秦明 呼延灼 柴进 阮小七 张顺 杨雄 扈三娘 孙二娘 顾大嫂 时迁'],['在梁山排名前十吗','宋江 卢俊义 吴用 公孙胜 林冲 秦明 呼延灼 花荣 柴进'],['在景阳冈打过虎吗','武松'],['在天罡星之列吗','宋江 卢俊义 吴用 林冲 鲁智深 武松 李逵 杨志 燕青 史进 花荣 公孙胜 戴宗 秦明 呼延灼 柴进 阮小七 张顺 杨雄']],
 E:[['是开国皇帝吗','嬴政 刘邦 刘秀 刘备 武则天 赵匡胤 忽必烈 朱元璋 王莽 曹丕 司马炎 杨坚 李渊 赵构 皇太极'],['首次称帝在唐朝建立之前吗','嬴政 刘邦 刘彻 刘秀 刘备 杨广 胡亥 刘恒 王莽 曹丕 司马炎 拓跋宏 杨坚'],['是清朝皇帝吗','玄烨 胤禛 弘历 溥仪 皇太极']]
}
export function focus(topic,history,skip,identities,verified=[]){
 const seen=new Set([...history.map(([t])=>t),...skip])
 const checks=new Map(tests[topic].filter(([,s])=>s).map(([t,s])=>[q(t),c=>s.split(' ').includes(c.name)]))
 checks.set(q('是男性吗'),c=>c.gender==='男')
 const names=new Set(identities.map(c=>surname(c.name)))
 for(const name of names)checks.set(q('姓'+name+'吗'),c=>hasSurname(c.name,name))
 for(const [text,yes] of verified)checks.set(text,c=>yes.has(c.id))
 const available=identities.filter(c=>!history.some(([t,a])=>a==='未猜中'&&t==='猜 '+c.name))
 let remaining=available
 let family=false
 for(const [t,a] of history){

  if(checks.has(t)&&['是','否'].includes(a)){
   const subset=remaining.filter(c=>checks.get(t)(c)===(a==='是'))
   if(subset.length)remaining=subset
   if(a==='是'&&t.startsWith('此人姓'))family=true
  }
 }
 const valid=t=>!seen.has(t)&&(!checks.has(t)||(remaining.some(checks.get(t))&&!remaining.every(checks.get(t))))
 const splits=[...checks.keys()].filter(valid)
 const strength=t=>{const yes=remaining.filter(checks.get(t)).length;return Math.min(yes,remaining.length-yes)}
 if(!family){
  splits.sort((a,b)=>strength(b)-strength(a))
 }
 const narrow=family||remaining.length<=4||topic==='W'&&history.length>=2
 const forced=narrow&&remaining.length===1?{guess:remaining[0].id}:narrow&&splits.length?{q:splits[0]}:null
 return {valid,forced,splits,strength,accept:id=>remaining.some(c=>c.id===id),fallback:()=>splits.length?{q:splits[0]}:remaining.length?{guess:remaining[0].id}:null}
}
