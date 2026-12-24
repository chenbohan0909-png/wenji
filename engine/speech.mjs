import cast from './roles.js'
const replies=[
 ['是，这一点可以确定。','没错，确实如此。','否，这一点不成立。','不是，记下这一条。','这点我还不能确定，换一问吧。','猜对了，判断得很准。','没猜中，再推敲一下。'],
 ['是呀，被你问到了。','对啦，这回你说对了。','不是哦，再想想？','不对，这次可没猜着。','这我可拿不准，换个问题吧。','猜中啦，瞒不过你。','没猜对，再试一次？'],
 ['是，我核对过了。','没错，可以确认。','否，情况并非如此。','不是，这一点我能确认。','我没法确认，咱们换一问。','猜中了，判断准确。','没有猜中，再核对一下吧。'],
 ['嗯，是的。','对呀，没错。','不是呢，慢慢来。','嗯，不是这样的。','我也不太确定，换个问题好吗？','猜对了，真好！','没猜中，别着急。'],
 ['对，就是这样！','没错，接着来！','不对，再来！','不是，接着问吧！','这可说不准，换一题！','猜中了，漂亮！','没中，再来！'],
 ['是的。','嗯，没错。','不是。','不，并非如此。','还不确定，换一问吧。','猜对了，利落。','没猜中，再想想。']
]
export function line(data,g){
 if(Object.keys(data).length!==1)return
 if(Number.isInteger(data.sample))return cast[data.sample]?.[3]
 if(Number.isInteger(data.example)&&cast[data.example])return cast.spokenQuestion('此人姓曹吗？',data.example)
 if(!g||!['solo','dual','bot'].includes(g.mode)||g.rev!==data.rev||g.pending||g.hint||g.phase==='exit'||!Number.isInteger(g.role)||!replies[g.role])return
 const lines=replies[g.role]
 if(g.notice)return g.notice==='暂时无法确认，请换一个问题。不扣次数。'?lines[4]:undefined
 if(g.phase==='done')return g.result===0||g.result==='draw'?lines[5]:cast[g.role][9]
 if(g.wait&&!g.hint)return cast.spokenQuestion(g.wait,g.role)
 if(g.wait)return
 const row=g.history.at(-1)
 if(row?.side===1&&row.text.startsWith('猜 '))return '我猜是'+row.text.slice(2)
 if(row?.side===0){
  const v=(g.history.filter(r=>r.side===0&&r.answer===row.answer).length-1)%2
  if(row.answer==='是')return lines[v]
  if(row.answer==='否')return lines[2+v]
  if(row.answer==='未猜中')return lines[6]
  if(row.answer==='猜中')return lines[5]
 }
}
export function withLeadIn(b){
 if(b.length<44||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,16)!=='WAVEfmt '||b.readUInt32LE(16)!==16||b.readUInt16LE(20)!==1||b.readUInt16LE(34)!==16||b.toString('ascii',36,40)!=='data'||b.readUInt32LE(40)!==b.length-44)throw Error('invalid audio')
 const rate=b.readUInt32LE(24),frame=b.readUInt16LE(32)
 if(rate<8000||rate>192000||![2,4].includes(frame))throw Error('invalid format')
 const out=Buffer.concat([b.subarray(0,44),Buffer.alloc(Math.round(rate*.16)*frame),b.subarray(44)])
 out.writeUInt32LE(out.length-8,4)
 out.writeUInt32LE(out.length-44,40)
 return out
}
