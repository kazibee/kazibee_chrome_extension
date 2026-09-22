import { cp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const destination=resolve(process.argv[2]??'artifacts/source');
await mkdir(destination,{recursive:true});
for(const item of ['package.json','package-lock.json','tsconfig.json','eslint.config.mjs','manifest.json','src','public','scripts','tests','.github','docs'])await cp(item,destination+'/'+item,{recursive:true});
console.log('Standalone review source staged at '+destination);
