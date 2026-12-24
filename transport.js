let roundTicket=''
async function gameRequest(path,options={}){
 const request={...options}
 if(options.body&&options.headers?.['X-Round']&&roundTicket){
  request.body=JSON.stringify({...JSON.parse(options.body),ticket:roundTicket})
 }
 const r=await fetch('/api/game?op='+path.slice(1),request)
 if(!r.ok||!['/new','/move','/state'].includes(path))return r
 const data=await r.json()
 roundTicket=data.ticket
 delete data.ticket
 return Response.json(data)
}
