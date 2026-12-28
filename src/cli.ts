#!/usr/bin/env node
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { archiveFiles, createArchive, describeArchive, getEntry, openArchive, saveArchive } from './archive.js';
import { encodeLegacy, decodeLegacy, MAX_LEGACY } from './legacy.js';
import { readBounded, publishNew } from './io.js';
import { crc32, wasmCrc32, sha256 } from './integrity.js';

const HELP = `Eternal Seed Vault 2.0.0 — local archive interoperability
Usage:
  eternal-seed-vault create <archive.json> <file> [file ...]
  eternal-seed-vault verify <archive.json>
  eternal-seed-vault restore <archive.json> <entry-name> <output-file>
  eternal-seed-vault export-legacy <archive.json> <entry-name> <records.txt>
  eternal-seed-vault import-legacy <records.txt> <entry-name> <archive.json>
  eternal-seed-vault doctor
  eternal-seed-vault demo [new-output-directory]

No network, credentials, generated-code execution, or automatic installation.
Archives are plaintext; checksums detect corruption, not malicious replacement.`;
const emit = (value: unknown) => console.log(JSON.stringify(value, null, 2));
function requireArgs(args: string[], count: number): void {
  if (args.length !== count) throw new Error('Wrong number of arguments; use --help');
}
function demo(path?: string): void {
  const folder = path ? resolve(path) : mkdtempSync(join(tmpdir(), 'eternal seed vault '));
  if (path) mkdirSync(folder);
  const body = Buffer.from('Eternal Seed Vault — portable bytes\n', 'utf8');
  const archivePath = join(folder, 'archive.json');
  saveArchive(archivePath, createArchive([{name: 'sample.txt', bytes: body}]));
  const verified = openArchive(archivePath);
  const legacyPath = join(folder, 'records.txt');
  publishNew(legacyPath, encodeLegacy(getEntry(verified, 'sample.txt')));
  const restored = decodeLegacy(readBounded(legacyPath, MAX_LEGACY));
  if (!restored.equals(body)) throw new Error('Legacy round trip failed');
  publishNew(join(folder, 'restored.txt'), restored);
  emit({status: 'verified', directory: folder, sha256: sha256(restored),
    legacyRoundTrip: 'byte-identical', archive: describeArchive(verified)});
}

export function main(argv = process.argv.slice(2)): number {
  const [command, ...args] = argv;
  try {
    switch (command) {
      case '--help': case '-h': case undefined: console.log(HELP); break;
      case '--version': requireArgs(args, 0); console.log('2.0.0'); break;
      case 'doctor': {
        requireArgs(args, 0);
        const sample = Buffer.from('123456789');
        const js = crc32(sample), wasm = wasmCrc32(sample);
        if (js !== 'cbf43926' || wasm !== js) throw new Error('CRC-32 self-test failed');
        emit({status:'ready', node:process.version, platform:process.platform, architecture:process.arch,
          selfTest:{typescript:js, wasm}, network:'disabled'});
        break;
      }
      case 'create': {
        if (args.length < 2) throw new Error('Provide an archive path and at least one input file');
        const archive = archiveFiles(args.slice(1));
        saveArchive(args[0], archive);
        emit(describeArchive(openArchive(args[0])));
        break;
      }
      case 'verify': requireArgs(args, 1); emit(describeArchive(openArchive(args[0]))); break;
      case 'restore': requireArgs(args, 3); publishNew(args[2], getEntry(openArchive(args[0]), args[1])); emit({status:'restored', output:args[2]}); break;
      case 'export-legacy': requireArgs(args, 3); publishNew(args[2], encodeLegacy(getEntry(openArchive(args[0]), args[1]))); emit({status:'exported', output:args[2]}); break;
      case 'import-legacy': {
        requireArgs(args, 3);
        const data = decodeLegacy(readBounded(args[0], MAX_LEGACY));
        saveArchive(args[2], createArchive([{name:args[1], bytes:data}]));
        emit(describeArchive(openArchive(args[2])));
        break;
      }
      case 'demo': if (args.length > 1) throw new Error('Expected at most one directory'); demo(args[0]); break;
      default: throw new Error('Unknown command; use --help');
    }
    return 0;
  } catch (error) {
    console.error('Error: ' + (error instanceof Error ? error.message : String(error)));
    return 1;
  }
}
process.exitCode = main();
