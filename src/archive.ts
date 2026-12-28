import { basename } from 'node:path';
import { MAX_ARCHIVE, MAX_ENTRIES, MAX_ENTRY, MAX_TOTAL, sha256, crc32, wasmCrc32 } from './integrity.js';
import { readBounded, publishNew } from './io.js';

export type Input = { name: string; bytes: Uint8Array };
export type Entry = { name: string; size: number; sha256: string; crc32: string; data: string };
export type Manifest = { format: 'ESV/1'; entries: Entry[] };
export type Archive = Manifest & { manifestSha256: string };
const hashPattern = /^[0-9a-f]{64}$/;
const crcPattern = /^[0-9a-f]{8}$/;

export function validName(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._ -]{0,99}$/.test(name) &&
    !/[. ]$/.test(name) && !/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name);
}
function checkName(name: unknown): asserts name is string {
  if (typeof name !== 'string' || !validName(name)) throw new Error('Invalid portable entry name');
}
function object(value: unknown, fields: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).sort().join(',') !== [...fields].sort().join(',')) {
    throw new Error('Unexpected archive structure');
  }
  return value as Record<string, unknown>;
}
function checkCount(count: number): void {
  if (count < 1 || count > MAX_ENTRIES) throw new Error('Archive must contain 1–32 entries');
}
function checkUnique(entries: {name: string}[]): void {
  const names = new Set<string>();
  for (const {name} of entries) {
    const key = name.toLowerCase();
    if (names.has(key)) throw new Error('Duplicate portable entry name: ' + name);
    names.add(key);
  }
}
function checkedEntry(name: string, bytes: Uint8Array): Entry {
  checkName(name);
  if (bytes.length > MAX_ENTRY) throw new Error('Entry exceeds 1 MiB: ' + name);
  const checksum = crc32(bytes);
  if (wasmCrc32(bytes) !== checksum) throw new Error('Independent WASM CRC-32 mismatch');
  return {name, size: bytes.length, sha256: sha256(bytes), crc32: checksum, data: Buffer.from(bytes).toString('base64')};
}
function assemble(entries: Entry[]): Archive {
  checkCount(entries.length);
  checkUnique(entries);
  if (entries.reduce((sum, e) => sum + e.size, 0) > MAX_TOTAL) throw new Error('Archive exceeds 8 MiB of data');
  const manifest: Manifest = {format: 'ESV/1', entries};
  return {...manifest, manifestSha256: sha256(JSON.stringify(manifest))};
}
export function createArchive(inputs: Input[]): Archive {
  checkCount(inputs.length);
  checkUnique(inputs);
  if (inputs.reduce((sum, e) => sum + e.bytes.length, 0) > MAX_TOTAL) throw new Error('Archive exceeds 8 MiB of data');
  return assemble(inputs.map(e => checkedEntry(e.name, e.bytes)));
}
export function archiveFiles(paths: string[]): Archive {
  checkCount(paths.length);
  const inputs: Input[] = [];
  let total = 0;
  for (const path of paths) {
    const name = basename(path);
    checkName(name);
    const bytes = readBounded(path, MAX_ENTRY);
    total += bytes.length;
    if (total > MAX_TOTAL) throw new Error('Archive exceeds 8 MiB of data');
    inputs.push({name, bytes});
  }
  return createArchive(inputs);
}
export function decodeArchive(raw: Uint8Array): Archive {
  if (raw.length > MAX_ARCHIVE) throw new Error('Archive file exceeds 12 MiB');
  const parsed: unknown = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(raw));
  const top = object(parsed, ['format','entries','manifestSha256']);
  if (top.format !== 'ESV/1' || !Array.isArray(top.entries) ||
      typeof top.manifestSha256 !== 'string' || !hashPattern.test(top.manifestSha256)) throw new Error('Unsupported archive format');
  checkCount(top.entries.length);
  let total = 0;
  const entries = top.entries.map(value => {
    const e = object(value, ['name','size','sha256','crc32','data']);
    checkName(e.name);
    if (typeof e.size !== 'number' || !Number.isSafeInteger(e.size) || e.size < 0 || e.size > MAX_ENTRY ||
        typeof e.sha256 !== 'string' || !hashPattern.test(e.sha256) ||
        typeof e.crc32 !== 'string' || !crcPattern.test(e.crc32) ||
        typeof e.data !== 'string' || e.data.length !== Math.ceil(e.size / 3) * 4) {
      throw new Error('Invalid entry metadata: ' + e.name);
    }
    total += e.size;
    if (total > MAX_TOTAL) throw new Error('Archive exceeds 8 MiB of data');
    const bytes = Buffer.from(e.data, 'base64');
    if (bytes.length !== e.size || bytes.toString('base64') !== e.data) throw new Error('Invalid base64: ' + e.name);
    const expected = checkedEntry(e.name, bytes);
    if (expected.sha256 !== e.sha256 || expected.crc32 !== e.crc32) throw new Error('Integrity check failed: ' + e.name);
    return expected;
  });
  const expected = assemble(entries);
  if (expected.manifestSha256 !== top.manifestSha256) throw new Error('Manifest integrity check failed');
  return expected;
}
export function openArchive(path: string): Archive {
  return decodeArchive(readBounded(path, MAX_ARCHIVE));
}
export function saveArchive(path: string, archive: Archive): void {
  const data = Buffer.from(JSON.stringify(archive) + '\n');
  decodeArchive(data);
  publishNew(path, data);
}
export function getEntry(archive: Archive, name: string): Buffer {
  const entry = archive.entries.find(e => e.name === name);
  if (!entry) throw new Error('No such entry: ' + name);
  return Buffer.from(entry.data, 'base64');
}
export function describeArchive(archive: Archive) {
  return {format: archive.format, manifestSha256: archive.manifestSha256,
    entries: archive.entries.map(({data: _data, ...metadata}) => metadata), integrity: 'verified',
    verification: ['sha256', 'typescript-crc32', 'wasm-crc32']};
}
