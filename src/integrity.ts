import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const MAX_ENTRY = 1024 * 1024;
export const MAX_ENTRIES = 32;
export const MAX_TOTAL = 8 * MAX_ENTRY;
export const MAX_ARCHIVE = 12 * MAX_ENTRY;
export const sha256 = (data: Uint8Array | string): string =>
  createHash('sha256').update(data).digest('hex');

export function crc32(data: Uint8Array): string {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

let wasm: { memory: WebAssembly.Memory; crc32: (length: number) => number } | undefined;
export function wasmCrc32(data: Uint8Array): string {
  if (data.byteLength > MAX_ENTRY) throw new Error('WASM input exceeds 1 MiB');
  if (!wasm) {
    const bytes = Uint8Array.from(readFileSync(new URL('./crc32.wasm', import.meta.url)));
    const mod = new WebAssembly.Module(bytes);
    if (WebAssembly.Module.imports(mod).length !== 0) throw new Error('Unexpected WASM imports');
    const instance = new WebAssembly.Instance(mod);
    const { memory, crc32 } = instance.exports;
    if (!(memory instanceof WebAssembly.Memory) || typeof crc32 !== 'function') {
      throw new Error('Invalid bundled WASM module');
    }
    wasm = { memory, crc32: crc32 as (length: number) => number };
  }
  const view = new Uint8Array(wasm.memory.buffer);
  view.set(data);
  try {
    return (wasm.crc32(data.length) >>> 0).toString(16).padStart(8, '0');
  } finally {
    view.fill(0, 0, data.length);
  }
}
