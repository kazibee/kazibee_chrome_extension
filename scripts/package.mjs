import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const { version } = JSON.parse(await readFile('manifest.json','utf8'));
async function list(dir) { const entries=await readdir(dir,{withFileTypes:true}); return (await Promise.all(entries.map(e=>e.isDirectory()?list(dir+'/'+e.name):dir+'/'+e.name))).flat().sort(); }
const files=await list('dist');
const hashes={};
for(const file of files) hashes[file.slice(5)]=createHash('sha256').update(await readFile(file)).digest('hex');
await mkdir('artifacts',{recursive:true});
const name='kazibee-chrome-'+version;
await writeFile('artifacts/'+name+'.sha256.json',JSON.stringify(hashes,null,2)+'\n');
// Python stdlib writes sorted, fixed timestamp ZIPs without local paths or permissions.
execFileSync('python3',['-c',`import pathlib,zipfile
root=pathlib.Path("dist")
with zipfile.ZipFile("artifacts/${name}.zip","w",zipfile.ZIP_DEFLATED) as z:
 for p in sorted(root.rglob("*")):
  if p.is_file():
   info=zipfile.ZipInfo(str(p.relative_to(root)),(2020,1,1,0,0,0)); info.compress_type=zipfile.ZIP_DEFLATED; info.external_attr=0o644<<16; z.writestr(info,p.read_bytes())
`]);
const hash=createHash('sha256').update(await readFile('artifacts/'+name+'.zip')).digest('hex');
await writeFile('artifacts/'+name+'.zip.sha256',hash+'  '+name+'.zip\n');
console.log(name+'.zip '+hash+' ('+files.length+' files); NOT release-qualified');

execFileSync('node',['scripts/inspect-artifact.mjs'],{stdio:'inherit'});
