// 只有已确认的公开行动会进入此函数。
export function settle(g,hit){
 const a=g.turn,b=1-a
 g.counts[a]++
 if(g.phase==='extra'){
  if(hit||g.counts[a]>=g.limit)g.phase='done'
  return
 }
 if(g.mode!=='dual'){
  if(hit||g.counts[a]>=g.limit&&g.mode==='bot'){
   g.phase='done';g.result=hit?a:'limit'
  }
  return
 }
 if(a===g.first){g.lastChance=hit;g.turn=b;return}
 if(hit&&g.lastChance){g.result='draw';g.phase='done'}
 else if(hit||g.lastChance){
  g.result=hit?a:b;g.turn=1-g.result;g.limit=g.counts[g.result]+10;g.phase='choice'
 }else g.turn=b
 g.lastChance=false
}
export function aiLimit(size,level='简单'){
 return Math.ceil(Math.log2(size))*2+({简单:6,普通:5,困难:4}[level]??6)
}
