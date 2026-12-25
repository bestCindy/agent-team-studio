import {build} from 'esbuild'
await build({entryPoints:['worker/entry.generated.mjs'],outfile:'dist/server/index.js',bundle:true,format:'esm',platform:'browser',target:'es2022',conditions:['worker','browser'],minify:true,logLevel:'warning',define:{'process.env.NODE_ENV':'"production"'}})
