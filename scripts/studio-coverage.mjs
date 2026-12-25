// Label each UI slice executed by the existing unit tests with its original source offset.
// Separate URLs prevent a V8 report for one slice being mistaken for a different one.
import vm from 'node:vm'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
const ui=fs.readFileSync('studio.html','utf8')
const Native=globalThis.Function
globalThis.Function=new Proxy(Native,{
 construct(target,args){
  const body=args.at(-1)
  if(typeof body!=='string'||!process.argv[1]?.endsWith('test.mjs'))return Reflect.construct(target,args)
  const lines=body.split('\n')
  const starts=[]
  for(let i=0;i<lines.length;i++){
   const row=lines[i]
   if(!/^(?:async )?function \w+|^(?:const|let) \w+/.test(row))continue
   const pos=ui.indexOf(row)
   if(pos<0||pos!==ui.lastIndexOf(row))continue
   const source=ui.slice(pos).split('\n')
   let length=0
   while(length<source.length&&row&&source[length]===lines[i+length])length++
   if(!length)continue
   starts.push([i,ui.slice(0,pos).split('\n').length,length])
   i+=length-1
  }
  if(!starts.length)return Reflect.construct(target,args)
  const tmp='coverage/studio.html.units-'+starts.map(row=>row.join('_')).join('-')+'.mjs'
  const filename=pathToFileURL(tmp).href
  fs.writeFileSync(tmp,'(function(){\n'+body+'\n})')
  return vm.runInThisContext('(function('+args.slice(0,-1).join(',')+'){\n'+body+'\n})',{filename})
 }
})

