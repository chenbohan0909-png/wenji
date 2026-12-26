// Only static, universally verifiable questions enter the offline strategy.
// No session, locked card or private hint is accepted by the selector.
import {attribute,surname} from './attributes.mjs'
const common=['是男性吗','姓刘吗','姓李吗','姓曹吗']
const specific={
 S:['属于蜀汉阵营吗','属于曹魏阵营吗','属于东吴阵营吗','生前称过帝吗','是曹操的儿子吗','是孙坚的儿子吗','是开国皇帝吗','是医生吗'],
 W:['是梁山一百零八将之一吗','在天罡星之列吗','在梁山排名前十吗','在景阳冈打过虎吗','是梁山好汉吗','是宋朝皇帝吗','在梁山排名前二十吗','在梁山排名前五吗','在梁山排名前三十吗','是地煞星吗'],
 E:['首次称帝在唐朝建立之前吗','是开国皇帝吗','属于明朝或清朝吗','属于汉朝吗','属于宋朝吗','属于清朝吗','属于唐朝吗','属于明朝吗','属于北宋吗','属于西汉吗','属于隋朝吗','属于秦朝吗']
}
export function buildPlan(topic,cards){
 const people=cards.map(({name,id})=>({name,id}))
 const tests=new Map()
 const bases=[...specific[topic],...common,...cards.map(c=>'姓'+surname(c.name)+'吗')]
 for(const q of new Set(bases)){
  const text='此人'+q+'？'
  const answers=cards.map(c=>attribute(c,text)?.[0])
  if(answers.some(x=>!x))continue
  const yes=new Set(people.filter((_,i)=>answers[i]==='是').map(c=>c.id))
  if(yes.size&&yes.size<people.length)tests.set(text,yes)
 }
 return {people,tests}
}
export function select({people,tests},history,skipped,role,opening){
 const seen=new Set(skipped)
 let left=people
 for(const [q,a] of history){
  seen.add(q)
  if(a==='未猜中')left=left.filter(c=>q!=='猜 '+c.name)
  const yes=tests.get(q)
  if(!yes||!['是','否'].includes(a))continue
  const next=left.filter(c=>yes.has(c.id)===(a==='是'))
  if(next.length)left=next
 }
 if(!left.length)throw Error('no action')
 const options=[]
 for(const [q,yes] of tests){
  if(seen.has(q))continue
  const n=left.filter(c=>yes.has(c.id)).length
  const gain=Math.min(n,left.length-n)
  if(gain)options.push({q,gain})
 }
 options.sort((a,b)=>b.gain-a.gain)
 if(!options.length)return {guess:left[0].id}
 const index=history.length||seen.size?0:(role+opening)%Math.min(4,options.length)
 return {q:options[index].q}
}
