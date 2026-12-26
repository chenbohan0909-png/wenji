const cast=[
 ['青衡','白鹤 · 男','先辨时代与阵营，证据足了再猜。','落子之前，先看清全局。','Moon',.95,1,'','且看这一问。','此局已定，下局再会。'],
 ['绯宁','赤狐 · 女','爱从姓氏切入，抓到线索就追问。','藏好你的谜底，我来找破绽。','Cherry',1.08,1.1,'','我有个想法。','好一番斗智！'],
 ['墨川','玄猫 · 男','重视官职和履历，习惯多核对一次。','我先想想啊，你选的会是谁呢？','Chinese (Mandarin)_Reliable_Executive',.88,.87,'','再核对一处。','疑团解开了。'],
 ['竹音','玉兔 · 女','先问人物身份，循序缩小范围。','想好了吗？那我开始猜啦。','zh_female_xiaohe_uranus_bigtts',.93,1.06,'','慢慢来。','辛苦啦，再来一局吗？'],
 ['焕野','赤虎 · 男','偏爱标志性事件，敢于提前猜人。','这回我先猜，你可别放水啊！','zh_male_m191_uranus_bigtts',1.13,.98,'','接招！','痛快！下局再比。'],
 ['月白','雪鸮 · 女','善用时间与地域线索，谨慎排除。','好，我们开始吧。','Chinese (Mandarin)_Mature_Woman',.98,.94,'','让我想想。','这一局，已有眉目。']
]
function spokenQuestion(q,role){
 if(role<2)return q==='此人姓曹吗？'?cast[role][8]+q:q
 if(q==='此人姓曹吗？')return ['','','你想的这个人，姓曹吗？','这个人姓曹吗？','他是不是姓曹？','你选的这个人姓曹吗？'][role].replace('他是不是','这个人是不是')
 return q.replace(/^此人/,'这个人')
}
cast.spokenQuestion=spokenQuestion
if(typeof module!=='undefined')module.exports=cast
