import * as delivery from '../worker/delivery.mjs'
export function fixture(server,secret,mcp) {
 const teams=[0,1,2,3].map(delivery.preset)
 const io={
  model:async(r,body)=>{
   r.requests++
   const response=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json','X-DS-Key':r.key},body:JSON.stringify(body)})
   const data=await response.json()
   if(!response.ok)throw Error(data.error)
   return data.result
  },
  secret:()=>secret,
  mcp
 }
 return {...delivery,teams,requestStep(r){
  r.library={skills:[],servers:server?[server]:[]}
  return delivery.requestStep(r,io)
 }}
}
