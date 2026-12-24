// 游戏的主阵营包含建国前班底，不代表国籍、在世时朝代或全部任职经历。
const groups={
 魏:'曹操 司马懿 曹丕 曹植 郭嘉 荀彧 张辽 典韦',
 蜀:'刘备 诸葛亮 关羽 张飞 赵云 马超 黄忠 刘禅 庞统 姜维 魏延',
 吴:'孙权 周瑜 孙策 吕蒙 陆逊 鲁肃',
 其他:'吕布 董卓 袁绍 华佗 蔡文姬'
}
const camps=new Map(Object.entries(groups).flatMap(([k,v])=>v.split(' ').map(n=>[n,k])))
const sides={魏:'魏',曹魏:'魏',蜀:'蜀',蜀汉:'蜀',吴:'吴',东吴:'吴',孙吴:'吴'}
export function campQuestion(q){
 const m=/^(?:请问)?(?:他|她|此人|这个人|这个人物|这人|该人物|你选的人)?(?:是属于|是不是属于|属不属于|是否属于|属于|是不是|是否是|是|属|在|算是|算)?(曹魏|魏|蜀汉|蜀|东吴|孙吴|吴)国?(?:的)?(?:阵营|势力|一方|这边|那边|一派|人|人物|的人|成员)?(?:的|的人|的人物|中的人|里|里面)?(?:吗|么|嘛|吧|对吗|对吧)?[？?]?$/u.exec(q)
 return m?sides[m[1]]:null
}
export function campAnswer(c,q){
 if(!c.id.startsWith('S'))return null
 const side=campQuestion(q)
 if(!side||!camps.has(c.name))return null
 return [camps.get(c.name)===side?'是':'否','按主要阵营判断，含建国前班底，不按短期任职判断。']
}
