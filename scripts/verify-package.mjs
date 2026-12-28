import {mkdtempSync, mkdirSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root = fileURLToPath(new URL('../',import.meta.url));
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run using npm run test:package');
const folder=mkdtempSync(join(tmpdir(),'esv packed install '));
function run(args,cwd) {
  const p=spawnSync(process.execPath,args,{cwd,encoding:'utf8',timeout:180000});
  if(p.status!==0) throw new Error(p.error?.message || p.stderr || p.stdout || 'Command failed');
  return p.stdout;
}
try {
  run([npm,'pack','--ignore-scripts','--pack-destination',folder],root);
  const tar=readdirSync(folder).find(f=>f.endsWith('.tgz'));
  if(!tar) throw new Error('Package not produced');
  const installed=join(folder,'clean install');mkdirSync(installed);
  run([npm,'install','--offline','--ignore-scripts','--no-audit','--no-fund',join(folder,tar)],installed);
  const cli=join(installed,'node_modules','eternal-seed-vault','dist','cli.js');
  const doctor=JSON.parse(run([cli,'doctor'],installed));
  if(doctor.selfTest.wasm!=='cbf43926') throw new Error('Packed WASM self-test failed');
  const demo=JSON.parse(run([cli,'demo',join(installed,'demo output')],installed));
  if(demo.legacyRoundTrip!=='byte-identical') throw new Error('Packed demo failed');
  run(['--input-type=module','-e','import {wasmCrc32} from "eternal-seed-vault"; if(wasmCrc32(new TextEncoder().encode("123456789"))!=="cbf43926") process.exit(1);'],installed);
  console.log('Packed archive CLI and import verified without runtime dependencies.');
} finally {rmSync(folder,{recursive:true,force:true});}
