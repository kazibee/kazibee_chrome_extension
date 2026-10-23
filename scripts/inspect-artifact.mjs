import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
export function inspectManifest(manifest){
 if(manifest.manifest_version!==3||manifest.minimum_chrome_version!=='153'||manifest.incognito!=='not_allowed')throw Error('Unsupported manifest baseline');
 if(JSON.stringify([...manifest.permissions].sort())!==JSON.stringify(['alarms','debugger','scripting','tabs']))throw Error('Unexpected permission');
 if(JSON.stringify(manifest.host_permissions)!==JSON.stringify(['<all_urls>']))throw Error('Unexpected host_permissions');
 for(const key of ['optional_host_permissions','optional_permissions','externally_connectable','content_scripts','web_accessible_resources'])if(key in manifest)throw Error('Unreviewed external surface: '+key);
 if(manifest.content_security_policy.extension_pages!=="script-src 'self'; object-src 'none'; base-uri 'none'")throw Error('Unexpected CSP');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const manifest=JSON.parse(await readFile('dist/manifest.json','utf8'));inspectManifest(manifest);
 const provenance=JSON.parse(await readFile('dist/provenance.json','utf8'));
 if(provenance.version!==manifest.version||provenance.protocolVersion!==1)throw Error('Incompatible artifact provenance');
 for(const [name,expected]of Object.entries(provenance.inputs))if(createHash('sha256').update(await readFile(name)).digest('hex')!==expected)throw Error('Stale bundled source: '+name);
 const base='artifacts/kazibee-chrome-'+manifest.version;
 const hashes=JSON.parse(await readFile(base+'.sha256.json','utf8'));
 const allowed=['icons/128.png','icons/16.png','icons/32.png','icons/48.png','manifest.json','options.html','popup.html','popup.js','provenance.json','ui.css','worker.js'];
 if(JSON.stringify(Object.keys(hashes).sort())!==JSON.stringify(allowed.sort()))throw Error('Unreviewed artifact file');
 for(const [name,expected]of Object.entries(hashes))if(createHash('sha256').update(await readFile('dist/'+name)).digest('hex')!==expected)throw Error('Artifact hash mismatch: '+name);
 execFileSync('python3',['-c',`import hashlib,json,zipfile,sys
with zipfile.ZipFile(sys.argv[1]) as z:
 expected=json.load(open(sys.argv[2])); assert sorted(z.namelist())==sorted(expected)
 for name,digest in expected.items(): assert hashlib.sha256(z.read(name)).hexdigest()==digest
`,base+'.zip',base+'.sha256.json'],{stdio:'inherit'});
 console.log('ZIP independently inspected: exact allowlisted contents, manifest and per-file hashes');
}
