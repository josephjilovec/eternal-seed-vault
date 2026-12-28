import { readFile, mkdir, writeFile } from 'node:fs/promises';
import wabtFactory from 'wabt';

const wabt = await wabtFactory();
const source = await readFile(new URL('../wasm/crc32.wat', import.meta.url), 'utf8');
const module = wabt.parseWat('crc32.wat', source);
try {
  module.resolveNames();
  module.validate();
  const { buffer } = module.toBinary({ canonicalize_lebs: true });
  await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
  await writeFile(new URL('../dist/crc32.wasm', import.meta.url), buffer);
} finally {
  module.destroy();
}
