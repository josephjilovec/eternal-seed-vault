#!/usr/bin/env python3
"""Independent standard-library verifier for ESV/1 fixed-width record files."""

import argparse
import hashlib
import json
import re
import sys
import zlib
from pathlib import Path

MAX_ENTRY = 1024 * 1024
MAX_WIRE = (1 + (MAX_ENTRY + 31) // 32) * 82
HEADER = re.compile(rb"ESV1([0-9A-F]{8})([0-9A-F]{64}) {4}")
HEX = re.compile(rb"[0-9A-F]+")


def decode(raw: bytes) -> bytes:
    if len(raw) > MAX_WIRE or any(byte > 127 for byte in raw):
        raise ValueError("Record file exceeds size limit or is not ASCII")
    lines = raw.replace(b"\r\n", b"\n").split(b"\n")
    if lines[-1] == b"":
        lines.pop()
    header = HEADER.fullmatch(lines[0]) if lines else None
    if not header:
        raise ValueError("Invalid header")
    length = int(header.group(1), 16)
    if length > MAX_ENTRY or len(lines) != 1 + (length + 31) // 32:
        raise ValueError("Invalid length or record count")
    data = bytearray()
    for i, line in enumerate(lines[1:]):
        offset = i * 32
        count = min(32, length - offset)
        payload = line[9:9 + count * 2]
        if (len(line) != 80 or line[:9] != f"{offset:08X}:".encode("ascii")
                or not HEX.fullmatch(payload)
                or line[9 + count * 2:] != b" " * (71 - 2 * count)):
            raise ValueError(f"Invalid data record {i + 1}")
        data.extend(bytes.fromhex(payload.decode("ascii")))
    if hashlib.sha256(data).hexdigest().upper().encode("ascii") != header.group(2):
        raise ValueError("SHA-256 mismatch")
    return bytes(data)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("records", type=Path)
    parser.add_argument("--output", type=Path, help="Optional new output file; never overwritten")
    args = parser.parse_args()
    try:
        if not args.records.is_file() or args.records.is_symlink():
            raise ValueError("Input must be a regular file")
        with args.records.open("rb") as source:
            data = decode(source.read(MAX_WIRE + 1))
        if args.output is not None:
            with args.output.open("xb") as output:
                output.write(data)
        print(json.dumps({"status": "verified", "size": len(data),
                          "sha256": hashlib.sha256(data).hexdigest(),
                          "crc32": f"{zlib.crc32(data):08x}"}))
        return 0
    except (OSError, ValueError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
