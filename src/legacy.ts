import { MAX_ENTRY, sha256 } from './integrity.js';

const hex8 = (value: number) => value.toString(16).toUpperCase().padStart(8, '0');
export const MAX_LEGACY = (1 + Math.ceil(MAX_ENTRY / 32)) * 82;
export function encodeLegacy(data: Uint8Array): string {
  if (data.byteLength > MAX_ENTRY) throw new Error('Legacy data exceeds 1 MiB');
  const lines = [('ESV1' + hex8(data.length) + sha256(data).toUpperCase()).padEnd(80, ' ')];
  for (let offset = 0; offset < data.length; offset += 32) {
    const chunk = Buffer.from(data.subarray(offset, offset + 32)).toString('hex').toUpperCase();
    lines.push((hex8(offset) + ':' + chunk).padEnd(80, ' '));
  }
  return lines.join('\n') + '\n';
}
export function decodeLegacy(raw: Uint8Array): Buffer {
  if (raw.length > MAX_LEGACY) throw new Error('Legacy file exceeds size limit');
  if (raw.some(byte => byte > 127)) throw new Error('Legacy file must be ASCII');
  const normalized = Buffer.from(raw).toString('ascii').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const header = /^ESV1([0-9A-F]{8})([0-9A-F]{64}) {4}$/.exec(lines[0] ?? '');
  if (!header) throw new Error('Invalid legacy header');
  const length = parseInt(header[1], 16);
  if (length > MAX_ENTRY || lines.length !== 1 + Math.ceil(length / 32)) throw new Error('Invalid legacy record count');
  const data = Buffer.alloc(length);
  for (let i = 1; i < lines.length; i++) {
    const offset = (i - 1) * 32;
    const count = Math.min(32, length - offset);
    const prefix = hex8(offset) + ':';
    const record = lines[i];
    const payload = record.slice(9, 9 + count * 2);
    if (record.length !== 80 || !record.startsWith(prefix) ||
      !/^[0-9A-F]+$/.test(payload) || record.slice(9 + count * 2) !== ' '.repeat(71 - count * 2)) {
      throw new Error('Invalid legacy data record: ' + i);
    }
    Buffer.from(payload, 'hex').copy(data, offset);
  }
  if (sha256(data).toUpperCase() !== header[2]) throw new Error('Legacy digest mismatch');
  return data;
}
