# Setup and troubleshooting — v2.0

## Windows, Linux and macOS

Install Node.js 22 or 24 and Git from their official distributions. Use a terminal (PowerShell on Windows). On an Apple Silicon Mac, install the native arm64 Node build; on an Intel Mac, use x64. Check `node -p "process.platform + ' ' + process.arch"` to verify architecture.

```sh
git clone https://github.com/josephjilovec/eternal-seed-vault.git
cd eternal-seed-vault
npm ci --ignore-scripts
npm run build
npm start -- doctor
npm run demo
```

No separate OS toolchain, credentials, Python environment, database or local server is needed. Python 3.11+ is optional for the independent legacy reader.

- **npm not found:** install Node.js from nodejs.org and reopen the terminal.
- **Windows execution policy:** if PowerShell blocks the npm script, use `npm.cmd` instead of `npm`; do not change system-wide execution policy.
- **Dependency installation:** `npm ci --ignore-scripts` uses the committed lockfile. It requires registry access on a clean machine; the built package runs without network access.
- **Missing dist/crc32.wasm:** from the root, run `npm run build`; avoid building the older research subdirectories for normal use.
- **Output already exists:** choose a different name. The CLI intentionally never overwrites an existing archive or restored file.
- **Hard-link or permission error:** use a writable local NTFS, APFS or Linux filesystem, not a filesystem that lacks hard-link support.
- **Unsupported filename:** rename the input to a portable ASCII basename or use the legacy import command with an explicit portable name.
- **Integrity verification failure:** do not use the data; recover from an independent known-good copy. The vault detects corruption rather than repairing it.

See [README](README.md) for usage and [format](docs/format.md) for the interchange contract. All older component-specific setup instructions are historical and outside the maintained runtime.
