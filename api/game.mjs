import {create} from '../engine/server.mjs'
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
const key=Buffer.from(process.env.WENJI_ROUND_KEY||'','hex')
if(key.length!==32)throw Error('Missing round key')
function seal(id,round){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 cipher.setAAD(Buffer.from(id))
 return Buffer.concat([iv,cipher.update(JSON.stringify(round)),cipher.final(),cipher.getAuthTag()]).toString('base64url')
}
function open(id,token){
 const data=Buffer.from(token,'base64url')
 const cipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
 cipher.setAAD(Buffer.from(id));cipher.setAuthTag(data.subarray(-16))
 return JSON.parse(Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]).toString())
}
const run=create(seal,open)
export default async function handler(req,res){
 const origin='https://'+req.headers.host
 const route=new URL(req.url,origin).searchParams.get('op')
 if(!['health','new','move','state','feedback','nominate','speech','share-info','voice-status'].includes(route)){
  res.statusCode=404;return res.end()
 }
 if(req.method==='GET'&&['share-info','voice-status'].includes(route)){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json')
  return res.end(JSON.stringify(route==='share-info'?{url:origin+'/?from=share'}:{recognition:false}))
 }
 req.url='/'+route
 return run(req,res,origin)
}
