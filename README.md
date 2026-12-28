# Eternal Seed Vault

**v2.0.0 — portable archival and heterogeneous interoperability toolkit**

A working foundation for the original Nexus-Gates cross-computing-era research project. Store binary files in a deterministic, versioned archive, verify their integrity through independent TypeScript and WebAssembly implementations, and exchange data through a documented fixed-width ASCII format. The independent Python reader demonstrates byte-for-byte cross-language interoperability without Node.js.

This is a local research tool, not an encrypted password/seed-phrase vault, distributed network service, or production backup system. The original polyglot experiments remain in the repository as historical prototypes, not as installed runtime components.

## Install and run

Requirements: **Node.js 22 or 24** (including npm), and Git. Download a native installer from [nodejs.org](https://nodejs.org/). Windows PowerShell, Linux shells, Intel macOS and Apple Silicon macOS use the same commands:

```sh
git clone https://github.com/josephjilovec/eternal-seed-vault.git
cd eternal-seed-vault
node --version
npm ci --ignore-scripts
npm run build
npm start -- doctor
npm run demo
```

The build compiles TypeScript and the included WebAssembly Text (WAT) source. It uses locked development dependencies only; the built CLI needs Node.js but no third-party runtime dependencies. The first dependency installation requires registry access. Do not run with administrator privileges. No API keys, quantum hardware, additional compilers, or background services are necessary.

The doctor reports the platform and architecture and checks CRC-32 against a known test vector. The demo creates a fresh temporary directory, writes an archive, validates it, exports fixed-width records, and restores byte-identical data; it reports the directory and SHA-256 digest in JSON.

To install the CLI from a local package after building:

```sh
npm pack
npm install -g ./eternal-seed-vault-2.0.0.tgz
eternal-seed-vault doctor
eternal-seed-vault --help
```

Global installation is optional; do not use sudo. Use the local `npm start -- <command>` form if your system disallows global installations.

## Working with your own files

Create a directory containing input files (for example, `notes.txt` and `sample.bin`). Run the following from the repository root, substituting your own paths:

```sh
npm start -- create archive.json notes.txt sample.bin
npm start -- verify archive.json
npm start -- restore archive.json notes.txt restored-notes.txt
npm start -- export-legacy archive.json sample.bin records.txt
npm start -- import-legacy records.txt recovered.bin imported.json
npm start -- restore imported.json recovered.bin recovered-sample.bin
```

Every restore and export verifies the entire archive before writing anything. Output paths must not already exist; choose a writable directory on a local filesystem supporting hard links (NTFS, APFS and typical Linux filesystems). Use quotation marks for paths with spaces. Files are read as bytes, so text, Unicode content and binary files round-trip without encoding changes.

The independent Python 3.11+ reader is optional and uses only the standard library. After producing a record file:

```sh
python scripts/legacy_reader.py records.txt --output python-restored.bin
```

On macOS or Linux, use `python3` if the command is named that way. Omit `--output` to verify and display metadata only. The reader validates the record structure and SHA-256 before writing a newly named output.

### Limits and integrity

- 1–32 explicitly chosen regular files per archive; no recursive directory collection.
- 1 MiB maximum per entry, 8 MiB total payload, 12 MiB maximum serialized archive.
- Entry names are portable ASCII basenames, 1–100 characters, case-insensitively unique. Spaces, letters, digits, underscores, dots and hyphens are accepted subject to portable-name rules. Paths, reserved device names, and symlink inputs are rejected.
- Canonical Base64 payloads, SHA-256 per entry and over the normalized manifest, plus independently calculated CRC-32 in TypeScript and WASM.
- New outputs are staged and published without overwriting existing files. This is not a crash-durable database or backup policy; retain independent backups.
- SHA-256 and CRC-32 detect accidental corruption, not malicious replacement: anyone able to replace an archive can recalculate its digests. Data is **plaintext**, not encrypted, and there is no signature, authentication, external replication, or recovery of corrupted data. Never use this tool to store secrets without separate trusted encryption.
- The bundled WASM has fixed 1 MiB memory and no imports. The runtime does not load arbitrary WASM modules, execute generated code, or connect to networks.

Read the [format specification](docs/format.md) for exact field and record layouts.

## Architecture and verification responsibilities

| Component | Supported implementation |
| --- | --- |
| Archive coordinator | TypeScript manifest creation, strict validation, file limits |
| Integrity checker | SHA-256 and independent TypeScript CRC-32 |
| WebAssembly verifier | Native WebAssembly CRC-32 over bounded bytes |
| Legacy adapter | 80-column ASCII record export/import |
| Independent reader | Python standard-library validation and restoration |
| CLI | Explicit local operations, no overwrite, machine-readable JSON and failing exit codes |

The supported runtime is not an autonomous AI agent. It is a composable and testable set of coordinator, validation and adapter responsibilities. The ASCII record format is inspired by traditional fixed-width computing; no real mainframe, EBCDIC conversion, or gRPC-over-WASM service is asserted.

## Run tests

```sh
npm ci --ignore-scripts
npm test
npm run test:package
python -m unittest discover -s tests -p test_legacy_reader.py -v
```

The Python tests require the TypeScript build (already completed by npm test). The package check builds an archive tarball, installs it offline in a separate directory and tests the installed CLI and exported module. CI runs the main test suite on Windows, Linux, macOS Intel and Apple Silicon using Node.js 22/24; a separate job checks Node-to-Python file interchange. See [GitHub Actions](https://github.com/josephjilovec/eternal-seed-vault/actions).

## Research prototypes retained for context

The original `eternal-seed-vault/`, `resilience-mesh/`, `global-bridge/`, `monitoring-hub/`, `meta-controller/`, `installer-agent/`, `quantum-interface/`, `omniscience-simulation/`, and `legacy-transpiler/` experiments remain in the source repository. They are excluded from the supported build and published package. Older architecture and implementation reports describe aspirations and simulated components, not verified integrations. Automatic compiler installation and the historical networking bypass orchestration entry points are disabled; simulated transpilation no longer reports a fabricated success or speedup. The Rust cryptography experiment is not used by v2.

Future research could implement explicitly authenticated transport, real mainframe adapters, proven durability and separately benchmarked compute backends; they are not included or required today. See [setup and troubleshooting](SETUP_GUIDE.md).

## License

[GNU GPL v3](LICENSE). The existing repository license is retained; the package metadata now matches it.
