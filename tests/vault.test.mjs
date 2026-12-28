import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync, symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {crc32, wasmCrc32, sha256, MAX_ENTRY} from '../dist/integrity.js';
import {createArchive, decodeArchive, getEntry, validName, archiveFiles, saveArchive, openArchive} from '../dist/archive.js';
import {encodeLegacy, decodeLegacy} from '../dist/legacy.js';
import {publishNew, readBounded} from '../dist/io.js';

const example = () => createArchive([{name:'a.txt',bytes:Buffer.from('hello')}, {name:'empty.dat',bytes:Buffer.alloc(0)}]);
const wire = a => Buffer.from(JSON.stringify(a));
const bytes = n => Buffer.from(Array.from({length:n}, (_,i) => (i * 127 + 5) % 256));
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
function workspace(t) {
  const path = mkdtempSync(join(tmpdir(),'ESV tests '));
  t.after(() => rmSync(path,{recursive:true,force:true}));
  return path;
}
function call(...args) {
  return spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:20000});
}
test('CRC-32 canonical published vector in both engines', () => {
  assert.equal(crc32(Buffer.from('123456789')), 'cbf43926');
  assert.equal(wasmCrc32(Buffer.from('123456789')), 'cbf43926');
});
for (const n of [0,1,31,32,33,255,4096,MAX_ENTRY]) {
  test('Independent CRC and fixed-width byte round trip: '+n, () => {
    const input = bytes(n);
    assert.equal(wasmCrc32(input), crc32(input));
    const legacy = encodeLegacy(input);
    assert.ok(legacy.trimEnd().length > 0);
    assert.ok(legacy.split('\n').slice(0,-1).every(line=>line.length===80));
    assert.deepEqual(decodeLegacy(Buffer.from(legacy)),input);
  });
}
test('native WASM rejects oversized input', () => assert.throws(()=>wasmCrc32(Buffer.alloc(MAX_ENTRY+1)),/exceeds/));
test('deterministic archive and byte-identical reconstruction', () => {
  const a=example(); assert.deepEqual(decodeArchive(wire(a)),a);
  assert.equal(example().manifestSha256,a.manifestSha256);
  assert.deepEqual(getEntry(a,'a.txt'), Buffer.from('hello'));
  assert.deepEqual(getEntry(a,'empty.dat'), Buffer.alloc(0));
});
for (const [name,mutate] of [
  ['altered payload',a=>a.entries[0].data=Buffer.from('world').toString('base64')],
  ['altered digest',a=>a.entries[0].sha256='0'.repeat(64)],
  ['altered CRC',a=>a.entries[0].crc32='00000000'],
  ['altered manifest',a=>a.manifestSha256='0'.repeat(64)],
  ['entry order changed',a=>a.entries.reverse()],
  ['invalid base64',a=>a.entries[0].data='!!!!===='],
  ['declared size mismatch',a=>a.entries[0].size=6],
  ['unknown property',a=>a.extra=true],
  ['unsupported version',a=>a.format='ESV/999'],
  ['unsafe name',a=>a.entries[0].name='../escape'],
  ['duplicate name',a=>a.entries[1].name='A.TXT']
]) {
  test('reject archive '+name,()=>{const a=example();mutate(a);assert.throws(()=>decodeArchive(wire(a)));});
}
for (const name of ['../x','/tmp/x','a/b','a\\b','CON','con.txt','NUL','file.','file ','a:b','', '.hidden']) {
  test('reject unsafe portable filename '+JSON.stringify(name),()=>assert.equal(validName(name),false));
}
test('accept filename containing spaces',()=>assert.ok(validName('research notes.txt')));
test('archive limits',()=>{
  assert.throws(()=>createArchive([]),/entries/);
  assert.throws(()=>createArchive([{name:'a',bytes:Buffer.alloc(MAX_ENTRY+1)}]),/exceeds/);
  assert.throws(()=>createArchive(Array.from({length:33},(_,i)=>({name:'x'+i,bytes:Buffer.alloc(0)}))),/entries/);
  assert.throws(()=>createArchive(Array.from({length:9},(_,i)=>({name:'x'+i,bytes:Buffer.alloc(MAX_ENTRY)}))),/exceeds/);
});
test('reject invalid JSON and UTF-8',()=>{
  assert.throws(()=>decodeArchive(Buffer.from('{')));
  assert.throws(()=>decodeArchive(Buffer.from([255])));
});
test('legacy accepts LF, CRLF and no final newline',()=>{
  const s=encodeLegacy(bytes(33));
  assert.deepEqual(decodeLegacy(Buffer.from(s.replace(/\n/g,'\r\n'))),bytes(33));
  assert.deepEqual(decodeLegacy(Buffer.from(s.slice(0,-1))),bytes(33));
});
for (const [name,mutate] of [
  ['bad header',s=>'X'+s.slice(1)],
  ['wrong offset',s=>s.slice(0,81)+'00000001'+s.slice(89)],
  ['short record',s=>s.slice(0,-2)+'\n'],
  ['extra record',s=>s+'\n'],
  ['bad data',s=>s.slice(0,90)+'FF'+s.slice(92)],
  ['non-ASCII',s=>s.replace('ESV1','ÉSV1')]
]) {
  test('reject legacy '+name,()=>assert.throws(()=>decodeLegacy(Buffer.from(mutate(encodeLegacy(bytes(33)))))));
}
test('output is exclusively published; original survives collision',t=>{
  const folder=workspace(t), path=join(folder,'a.txt');
  publishNew(path,'old');
  assert.throws(()=>publishNew(path,'new'));
  assert.equal(readFileSync(path,'utf8'),'old');
});
test('input file size and directory guards',t=>{
  const folder=workspace(t), path=join(folder,'large.txt');
  writeFileSync(path,bytes(17));
  assert.throws(()=>readBounded(path,16),/limit/);
  assert.throws(()=>readBounded(folder,100),/regular file/);
});
test('source symbolic link is rejected where supported',t=>{
  const folder=workspace(t), path=join(folder,'real.txt'), link=join(folder,'link.txt');
  writeFileSync(path,'safe');
  try {symlinkSync(path,link,'file');} catch(e) {if(process.platform==='win32'&&['EPERM','EACCES'].includes(e.code)){t.skip('symlink privilege unavailable');return}throw e;}
  assert.throws(()=>readBounded(link,100),/regular file/);
});
test('restore, archive create, verify, legacy export/import through CLI',t=>{
  const dir=workspace(t), source=join(dir,'with spaces.bin'), archive=join(dir,'archive.json'), records=join(dir,'records.txt'), restored=join(dir,'restored.bin'), second=join(dir,'imported.json');
  writeFileSync(source,bytes(257));
  for(const args of [
    ['create',archive,source],['verify',archive],['export-legacy',archive,'with spaces.bin',records],
    ['import-legacy',records,'imported.bin',second],['restore',second,'imported.bin',restored]
  ]) {const p=call(...args);assert.equal(p.status,0,p.stderr);assert.doesNotThrow(()=>JSON.parse(p.stdout));}
  assert.deepEqual(readFileSync(restored),readFileSync(source));
  assert.equal(call('restore',second,'imported.bin',restored).status,1);
  assert.equal(call('restore',second,'missing',join(dir,'missing')).status,1);
  const a=JSON.parse(readFileSync(archive));a.entries[0].data='A'.repeat(a.entries[0].data.length);writeFileSync(archive,JSON.stringify(a));
  assert.equal(call('verify',archive).status,1);
  assert.equal(call('restore',archive,'with spaces.bin',join(dir,'fail.bin')).status,1);
});
test('doctor verifies real WASM; demo leaves exact byte output',t=>{
  const folder=join(workspace(t),'demo path');
  const doctor=call('doctor');assert.equal(doctor.status,0,doctor.stderr);
  assert.equal(JSON.parse(doctor.stdout).selfTest.wasm,'cbf43926');
  const demo=call('demo',folder);assert.equal(demo.status,0,demo.stderr);
  assert.equal(JSON.parse(demo.stdout).legacyRoundTrip,'byte-identical');
  assert.equal(sha256(readFileSync(join(folder,'restored.txt'))),JSON.parse(demo.stdout).sha256);
  assert.equal(call('demo',folder).status,1);
});
test('library verifies on-disk archive and missing entry fails',t=>{
  const folder=workspace(t), input=join(folder,'sample.txt'), archive=join(folder,'vault.json');
  writeFileSync(input,'hello');
  saveArchive(archive,archiveFiles([input]));
  assert.equal(getEntry(openArchive(archive),'sample.txt').toString(),'hello');
  assert.throws(()=>getEntry(openArchive(archive),'missing'),/No such entry/);
});
