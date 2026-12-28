# Eternal Seed Vault v2 interchange specification

## Archive format: ESV/1

UTF-8 JSON with exactly three top-level fields:

- `format`: literal string `ESV/1`
- `entries`: ordered array of 1–32 objects with keys in this canonical order: `name`, `size`, `sha256`, `crc32`, `data`.
- `manifestSha256`: lowercase hexadecimal SHA-256 of compact UTF-8 JSON containing **only** `format` then `entries`, with the canonical entry key order.

Each entry contains a portable ASCII basename (case-insensitively unique), byte length (0–1,048,576), 64 lowercase hexadecimal SHA-256 characters, eight lowercase hexadecimal CRC-32/ISO-HDLC characters, and canonical RFC 4648 Base64 with padding. Array order is significant and preserved. The total data limit is 8 MiB; the serialized file limit is 12 MiB. UTF-8 serialization has no BOM; the writer appends one LF. Field ordering and whitespace in input JSON are normalized during verification.

The CRC-32 algorithm is implemented separately in TypeScript and in the bundled WASM. Canonical test vector: ASCII `123456789` → `cbf43926`. SHA-256 protects data and metadata against accidental changes; neither checksum authenticates an author or protects confidentiality.

## Legacy record format: ESV1

ASCII (not EBCDIC). Every logical record is exactly **80 characters before its line terminator**. LF is emitted, CRLF is accepted, and a missing final newline is accepted. Space padding is significant and must be preserved.

| Record | Columns (1-based) | Value |
| --- | --- | --- |
| Header | 1–4 | Literal ESV1 |
| Header | 5–12 | Total byte length, eight uppercase hexadecimal digits |
| Header | 13–76 | SHA-256 of original bytes, 64 uppercase hexadecimal digits |
| Header | 77–80 | Four ASCII spaces |
| Data | 1–8 | Zero-based byte offset, eight uppercase hexadecimal digits |
| Data | 9 | Literal colon |
| Data | 10–73 | Up to 32 bytes represented as uppercase hexadecimal pairs |
| Data | Remaining | ASCII spaces to column 80 |

The first data offset is zero and increments by 32. There are exactly ceiling(length/32) data records; empty input has only a header. The final payload contains exactly the remaining bytes before right padding. The decoder rejects invalid header, record count, offsets, padding, non-ASCII, length and digest mismatch. Original filenames are not carried in the legacy format: the operator assigns a portable name on import or an explicit output path when using the Python reader.

This simple fixed-width transfer contract is designed for implementation in other languages. It has been tested in Node and Python, not on a physical mainframe or card reader. No encryption or authentication is provided.
