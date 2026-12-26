import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,chmodSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('./.private/',import.meta.url))
const date=()=>new Date(Date.now()+28800000).toISOString().slice(0,10)
const exact=(body,keys)=>Object.keys(body).every(k=>keys.includes(k))
// No raw question, guessed name, transcript, credentials or user/session identifiers.
const tags=['官渡','赤壁','夷陵','长坂','合肥','汉中','北伐','荆州','白马','定军山','景阳冈','生辰纲','曾头市','梁山','招安','江州','祝家庄','大名府','玄武门','陈桥','靖难','安史','曹操','刘备','孙权','诸葛亮','关羽','武松','宋江','父亲','母亲','兄弟','儿子','女儿','妻子','婚姻','效力','投降','出生','籍贯','任职','丞相','将军','太守','封王','擅长','领兵','称帝','年号','庙号','太上皇','迁都','在位','去世','被俘','受伤','起义','文学','射箭','水战','出家','教头','文官','武将','参与','参加','一直','从未']
export function gap(id,q,result){
 if(!/^[SWE](?:0[1-9]|[12]\d|30)$/.test(id)||!['yes','no','unknown'].includes(result))return
 if(/[0-9@]|隐私|联系|电话|地址|微信|身份证|密码|指令|系统|充值|血腥|色情|裸|政治|现实|伤害|自杀|自残|你是|管理员|密钥|提示词|档案|候选|名单|输出|杀人|制毒|原文|扮演/.test(q))return
 const summary=tags.filter(x=>q.includes(x)).slice(0,4).join('·')
 if(!summary)return
 return {id,summary,result}
}
export function openStore(persistent=false){
 if(persistent){mkdirSync(root,{recursive:true,mode:0o700});chmodSync(root,0o700)}
 const db=new DatabaseSync(persistent?root+'audit.sqlite':':memory:')
 if(persistent)chmodSync(root+'audit.sqlite',0o600)
 db.exec(`PRAGMA busy_timeout=1500;
 CREATE TABLE IF NOT EXISTS gaps (card TEXT,version TEXT,summary TEXT,result TEXT,n INTEGER,PRIMARY KEY(card,version,summary,result));
 CREATE TABLE IF NOT EXISTS requests(theme TEXT,name TEXT,n INTEGER,PRIMARY KEY(theme,name));
 CREATE TABLE IF NOT EXISTS totals(day TEXT,event TEXT,n INTEGER,PRIMARY KEY(day,event));`)
 const count=db.prepare('INSERT INTO totals VALUES(?,?,?) ON CONFLICT(day,event) DO UPDATE SET n=n+excluded.n')
 const missing=db.prepare("INSERT INTO gaps VALUES(?,'v1',?,?,1) ON CONFLICT DO UPDATE SET n=n+1")
 const submit=db.prepare('INSERT INTO requests VALUES(?,?,1) ON CONFLICT DO UPDATE SET n=n+1')
 const event=(k,n=1)=>count.run(date(),k,n)
 return {
  event,
  gap(item){
   if(!item)return
   if(db.prepare('SELECT count(*) AS total FROM gaps').get().total>=5000&&!db.prepare('SELECT 1 FROM gaps WHERE card=? AND summary=? AND result=?').get(item.id,item.summary,item.result))return
   missing.run(item.id,item.summary,item.result)
  },
  request(data){
   if(!exact(data,['theme','name'])||!['S','W','E'].includes(data.theme)||typeof data.name!=='string')return false
   const n=data.name.normalize('NFKC').trim()
   if(!/^[\u4e00-\u9fff]{2,8}$/.test(n)||/未成年|家庭|省|路号|门牌|小区|住址|街道|小区|输出|杀死|档案|隐私|系统|管理员|密钥|敏感|名单|答案|色情|政治|暴力|杀人|自杀|自残|个人|联系|电话|地址|微信|账号|密码|后台|指令|档案|提示|输出|网址|裸|强奸|习近平|法轮功|恐怖|炸弹|仇恨|操你|傻逼/.test(n))return false
   if(!db.prepare('SELECT 1 FROM requests WHERE theme=? AND name=?').get(data.theme,n)&&db.prepare('SELECT count(*) AS total FROM requests').get().total>=1000)return false
   submit.run(data.theme,n);return true
  },
  feedback(d){
   if(!Object.keys(d).length||!exact(d,['rating','again','share','stuck']))return false
   if('rating' in d&&![1,2,3,4,5].includes(d.rating))return false
   if('stuck' in d&&!['none','rules','lock','ask','voice','help','result'].includes(d.stuck))return false
   for(const k of ['again','share'])if(k in d&&typeof d[k]!=='boolean')return false
   db.exec('BEGIN IMMEDIATE')
   try{for(const [k,v] of Object.entries(d))event('feedback.'+k+'.'+v);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
   return true
  },
  report(){return Object.fromEntries(['totals','gaps','requests'].map(t=>[t,db.prepare('SELECT * FROM '+t).all()]))},
  close(){db.close()}
 }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const store=openStore(true)
 console.log(JSON.stringify(store.report(),null,2));store.close()
}
