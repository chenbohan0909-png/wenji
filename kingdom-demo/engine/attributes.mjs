import {campAnswer} from './camps.mjs'
export const ambiguous=new Set(['秦王','燕王','后主','代王','康王','孝文帝','武帝','太祖','高祖','太宗','文帝','世祖'])
const extra={
 曹操:'曹孟德',孙权:'孙仲谋',司马懿:'司马仲达',曹丕:'曹子桓',曹植:'曹子建',孙策:'孙伯符',庞统:'庞士元',刘禅:'刘公嗣 蜀后主',刘备:'蜀先主',蔡文姬:'蔡琰',
 玄烨:'康熙',胤禛:'雍正',弘历:'乾隆',溥仪:'宣统',朱元璋:'洪武',朱棣:'永乐',朱由检:'崇祯',朱厚照:'正德',拓跋宏:'魏孝文帝',赵佶:'宋徽宗',宋江:'黑三郎',武松:'武行者'
}
export const aliases=c=>[...new Set([c.name,...c.aliases,...(extra[c.name]?.split(' ')||[])])]
export const surname=n=>({宋徽宗:'赵',胡亥:'嬴',忽必烈:'孛儿只斤'}[n]||(/^(玄烨|胤禛|弘历|溥仪|皇太极)$/.test(n)?'爱新觉罗':n.match(/^(诸葛|司马|呼延|西门|公孙|拓跋)/)?.[0]||n[0]))
export const hasSurname=(name,s)=>surname(name)===s||(name==='拓跋宏'&&s==='元')
const surnames=new Set('曹 刘 孙 诸葛 关 张 赵 诸 马 黄 吕 周 司马 董 袁 华 蔡 庞 姜 魏 郭 荀 典 陆 鲁 宋 卢 吴 林 武 李 杨 燕 史 花 晁 扈 潘 西门 高 方 公孙 戴 时 秦 呼延 柴 阮 顾 嬴 王 朱 爱新觉罗 拓跋 元 孛儿只斤 陈 许 徐 郑 谢 冯 萧 唐'.split(' '))
const dyn='秦 西汉 西汉 东汉 蜀汉 隋 唐 武周 唐 北宋 北宋 元 明 明 明 清 清 清 清 秦 西汉 新 曹魏 西晋 北魏 隋 唐 南宋 明 清'.split(' ')
const broad={汉:['西汉','东汉'],宋:['北宋','南宋'],晋:['西晋','东晋']}
const dynastyNames=new Set([...dyn,...Object.keys(broad),'东晋','南唐','辽','金'])
export const dynasty=c=>c.id[0]==='E'?dyn[Number(c.id.slice(1))-1]:undefined
export const rank=c=>Number(c.facts.find(f=>f.claim.includes('梁山一百零八将排第'))?.claim.match(/排第(\d+)位/)?.[1])||0
const cn=n=>n<10?'零一二三四五六七八九'[n]:n<100?(n<20?'':cn(Math.floor(n/10)))+'十'+(n%10?cn(n%10):''):'一百零'+cn(n-100)
const positions=new Map(Array.from({length:108},(_,i)=>[cn(i+1),i+1]))
const prefix=/^(?:请问)?(?:这个人物|这个人|该人物|此人|这人|他|她|你选的人)?/
const yes=/^(?:是不是|是否是|是否|是一个|是个|是属于|是|属于|属不属于|算是|算|在)/
export function attribute(c,q){
 const camp=campAnswer(c,q)
 if(camp)return camp
 const t=c.id[0],s=q.replace(prefix,'').replace(/[？?]$/,'').replace(/(?:对吗|吗|么|嘛|吧)$/,'')
 const a=s.replace(yes,'')
 const out=(v,n)=>[v?'是':'否',n]
 // 本传有明确表字时才判定，曾用字与异写保留给澄清流程。
 const courtesy=s.match(/^(?:的)?(?:表字|字)(?:是|为|叫)?([一-龥]{2})$/u)
 if(t==='S'&&courtesy&&c.name!=='典韦'&&!['长生','翼德','昭姬'].includes(courtesy[1])){
  const zi=c.name==='蔡文姬'?'文姬':c.aliases[0]
  return out(zi===courtesy[1],'按本主题所据本传中记载的表字核对。')
 }
 const m=s.replace(/^是姓/,'姓').replace(/的$/,'').match(/^(?:是不是|是否)?姓(?:氏是)?(.{1,4}?)$/u)
 if(m&&surnames.has(m[1]))return out(hasSurname(c.name,m[1]),'按人物姓氏判断，复姓按全姓，改姓前后均可。')
 if(/^[男女](?:人|生|性|的|性人物)?$/.test(a))return out(a[0]===c.gender,'按本主题人物性别判断。')
 if(t==='E'&&a==='首次称帝在唐朝建立之前')return out(['秦','西汉','东汉','蜀汉','隋','新','曹魏','西晋','北魏'].includes(dynasty(c)),'按首次称帝的时间判断。')
 if(/^(?:生前|曾经|曾|有)?(?:称过帝|称帝|当过皇帝|做过皇帝|皇帝|帝王)$/.test(a)&&t!=='W')
  return out(t==='E'||['刘备','刘禅','曹丕','孙权','宋徽宗'].includes(c.name),'按生前称帝判断，身后追尊不算。')
 if(t==='S'){
  const fixed={
   '曹操的儿子':['曹植','曹丕'],'孙坚的儿子':['孙权','孙策'],'曾在长坂断桥拒敌':['张飞'],'曾设计白衣渡江':['吕蒙'],
   '医生':['华佗'],'医者':['华佗']
  }
  const k=a.replace(/之一$/,'')
  if(Object.hasOwn(fixed,k))return out(fixed[k].includes(c.name),'按人物亲属、主要身份或明确事件判断。')
 }
 if(t==='S'&&/^(?:开国皇帝|蜀汉皇帝|东吴皇帝|曹魏皇帝)$/.test(a)){
  const people={开国皇帝:['曹丕','刘备','孙权'],蜀汉皇帝:['刘备','刘禅'],东吴皇帝:['孙权'],曹魏皇帝:['曹丕']}
  return out(people[a].includes(c.name),'按三国生前即位的政权判断。')
 }
 if(t==='W'){
  const r=rank(c)
  if(['宋朝皇帝','宋朝的皇帝','北宋皇帝','北宋的皇帝'].includes(a))return out(c.id==='W20','限小说中的宋朝皇帝。')
  if(['在景阳冈打过虎','景阳冈打过虎','景阳冈打虎的人'].includes(a)||s==='在景阳冈打过虎')return out(c.id==='W06','按第二十三回的景阳冈情节判断。')
  if(['三十六天罡之一','三十六天罡','36天罡之一'].includes(a))return out(r>0&&r<=36,'按梁山排座次判断。')
  if(['七十二地煞之一','七十二地煞','72地煞之一'].includes(a))return out(r>36,'按梁山排座次判断。')
  if(/^(?:梁山的?)?(?:一百零八|一百单八|一百零八位|108)(?:将|名好汉|条好汉|好汉|位好汉)(?:之一|其中之一|中的一个|里面的|中的一员|里|中)?$/.test(a))return out(r>0,'按第七十一回石碣排座次判断。')
  if(/^(?:梁山好汉|梁山好汉之一|梁山的人|梁山头领|梁山的|梁山成员)$/.test(a))return out(r>0||c.name==='晁盖','按梁山成员判断，包括排座次前的首领。')
  if(/^(?:梁山)?(?:天罡|地煞)(?:星|之列|星之列|星之一|之一|星里|星中的一员)?$/.test(a))return out(r>0&&(a.includes('天罡')?r<=36:r>36),'按石碣座次，前36位属天罡，其余72位属地煞。')
  const pos=a.match(/^(?:梁山)?(?:排名|排行|排在|排|位列|名列)?(第|前)([0-9一二三四五六七八九十百零]{1,5})(?:名|位)?$/)
  if(pos&&/梁山|排名|排行|排在|排第|排前|位列|名列/.test(s)){
   const n=positions.get(pos[2])||Number(pos[2])
   if(n>=1&&n<=108)return out(!!r&&(pos[1]==='前'?r<=n:r===n),'按第七十一回梁山座次判断。')
  }
 }
 if(t==='E'){
  const d=dynasty(c)
  const founder=c.role.includes('开国皇帝')||c.name==='皇太极'
  const founding=a.match(/^(.{1,3}?)朝?的?开国(?:皇帝|君主|之君)$/)
  if(founding&&dynastyNames.has(founding[1])){
   const realm=founding[1]
   const first={汉:'刘邦',宋:'赵匡胤',晋:'司马炎'}
   return out(first[realm]?first[realm]===c.name:realm===d&&founder,'按所问政权第一位皇帝判断。')
  }
  if(/^(开国皇帝|开国之君|开国君主|第一位皇帝|第一个皇帝)$/.test(a))return out(founder,'以本政权建立或改国号后首位皇帝为准，南北宋分计。')
  if(a==='明朝或清朝')return out(['明','清'].includes(d),'按称帝政权判断。')
  const k=a.replace(/(?:的皇帝|皇帝|时期的|时期|的人|的|人)$/,'').replace(/朝$/,'')
  if(dynastyNames.has(k))return out((broad[k]||[k]).includes(d),'按称帝政权判断，武周单列，汉朝合并东西汉。')
 }
 return null
}
