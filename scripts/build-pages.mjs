import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const dest=path.join(root,'dist/pages')
fs.mkdirSync(dest,{recursive:true})
fs.copyFileSync(path.join(root,'studio.html'),path.join(dest,'index.html'))
fs.copyFileSync(path.join(root,'studio-mobile.css'),path.join(dest,'studio-mobile.css'))
fs.writeFileSync(path.join(dest,'.nojekyll'),'')
console.log('GitHub Pages frontend built in dist/pages')
