import { build } from 'esbuild';
import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
// Test builds: KAZIBEE_EXT_OUTDIR (default dist) and KAZIBEE_BRIDGE_PORTS ("47835,47834") pin a disposable app instance.
const outdir = process.env.KAZIBEE_EXT_OUTDIR || 'dist';
const bridgePorts = (process.env.KAZIBEE_BRIDGE_PORTS || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0);
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir + '/icons', { recursive: true });
const manifest = JSON.parse(await readFile('manifest.json', 'utf8'));
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
if (manifest.version !== pkg.version) throw Error('Version mismatch');
const result = await build({ entryPoints: ['src/worker.ts','src/popup.ts'], outdir, bundle:true,
  platform:'browser', format:'esm', target:'chrome153', minify:false, sourcemap:false, metafile:true,
  define: { __KAZIBEE_BRIDGE_PORTS__: JSON.stringify(bridgePorts) } });
for (const input of Object.keys(result.metafile.inputs)) {
  if (/cdp-transport|node:|sharp|playwright|cheerio/.test(input)) throw Error('Forbidden runtime input: '+input);
}
await cp('public',outdir,{recursive:true});
await cp('manifest.json',outdir+'/manifest.json');
function crc32(buffer) {
  let crc=0xffffffff;
  for (const byte of buffer) { crc ^= byte; for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0); }
  return (crc^0xffffffff)>>>0;
}
function chunk(type, data) {
  const name=Buffer.from(type); const size=Buffer.alloc(4); size.writeUInt32BE(data.length);
  const crc=Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([name,data])));
  return Buffer.concat([size,name,data,crc]);
}
for (const n of [16,32,48,128]) {
  const raw=Buffer.alloc((n*4+1)*n);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=y*(n*4+1)+1+x*4;
    const mark=(x>n*.24&&x<n*.38&&y>n*.2&&y<n*.8) || (Math.abs(x-n*.4-Math.abs(y-n*.5)*.8)<n*.09&&x<n*.8);
    raw.set(mark?[255,255,255,255]:[35,44,60,255],i);
  }
  const header=Buffer.alloc(13); header.writeUInt32BE(n,0);header.writeUInt32BE(n,4);header[8]=8;header[9]=6;
  await writeFile(outdir+'/icons/'+n+'.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}
const inputs = {};
for (const name of Object.keys(result.metafile.inputs).sort()) {
  if (name.startsWith('<define:')) continue; // esbuild's pseudo-input for `define`, not a file
  inputs[name] = createHash('sha256').update(await readFile(name)).digest('hex');
}
await writeFile(outdir+'/provenance.json',JSON.stringify({ version:pkg.version, protocolVersion:1, capabilities:['tabs','navigate','observe','click','hover','type','press','scroll','back','close','screenshot'], inputs, ...(bridgePorts.length ? { bridgePorts } : {}) },null,2)+'\n');
console.log('Built local Manifest V3 extension into '+outdir+'; '+Object.keys(inputs).length+' audited inputs'+(bridgePorts.length ? '; bridge ports '+bridgePorts.join(',') : ''));
