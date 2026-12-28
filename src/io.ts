import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync, mkdtempSync,
  openSync, readSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** Read only bounded regular files; never follow symlinks intentionally. */
export function readBounded(path: string, max: number): Buffer {
  const before = lstatSync(path);
  if (!before.isFile() || before.size > max) throw new Error('Not a regular file or size limit exceeded: ' + path);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.size > max || st.dev !== before.dev || st.ino !== before.ino) {
      throw new Error('File changed or exceeded size limit: ' + path);
    }
    const buf = Buffer.alloc(st.size + 1);
    let count = 0;
    while (count < buf.length) {
      const n = readSync(fd, buf, count, buf.length - count, null);
      if (n === 0) break;
      count += n;
    }
    const after = fstatSync(fd);
    if (count !== st.size || after.size !== st.size || after.mtimeMs !== st.mtimeMs) {
      throw new Error('File changed during read: ' + path);
    }
    return buf.subarray(0, count);
  } finally {
    closeSync(fd);
  }
}

/** Publish completed data without replacing an existing file. Same-filesystem hard link. */
export function publishNew(path: string, data: Uint8Array | string): void {
  const target = resolve(path);
  const tempDir = mkdtempSync(join(dirname(target), '.esv-write-'));
  const temporary = join(tempDir, 'data');
  try {
    const fd = openSync(temporary, 'wx', 0o600);
    try {
      writeFileSync(fd, data);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    linkSync(temporary, target); // fails if target exists; no overwrite
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}
