import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const temp=await mkdtemp(tmpdir()+'/kazibee-clean-build-');
const run=(args)=>execFileSync('npm',args,{cwd:temp,stdio:'inherit'});
try {
 execFileSync('node',['scripts/stage-source.mjs',temp],{stdio:'inherit'});
 run(['ci','--ignore-scripts','--no-audit','--no-fund']);
 run(['run','verify']);
 execFileSync('node',['scripts/package.mjs'],{cwd:temp,stdio:'inherit'});
 const {version}=JSON.parse(await readFile('package.json','utf8'));
 const name='kazibee-chrome-'+version+'.zip';
 const expected=createHash('sha256').update(await readFile('artifacts/'+name)).digest('hex');
 const actual=createHash('sha256').update(await readFile(temp+'/artifacts/'+name)).digest('hex');
 if(actual!==expected)throw Error('Clean artifact differs');
 const entries=await readdir(temp+'/vendor');if(entries.length!==2)throw Error('Unexpected vendor inputs');
 console.log('Isolated npm ci + verify + package matched ZIP SHA256 '+actual);
} finally {await rm(temp,{recursive:true,force:true});}
