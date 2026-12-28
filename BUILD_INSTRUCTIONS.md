# Building the maintained v2 runtime

From the repository root with Node.js 22 or 24 and npm:

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run test:package
npm pack
```

The strict TypeScript build covers only `src/`. The build script converts `wasm/crc32.wat` to `dist/crc32.wasm` using the version-pinned WABT compiler. The package includes source, compiled outputs, and the existing GPL v3 license. It does not depend on older research components or optional compiler toolchains. For usage and platform-specific troubleshooting see [README](README.md) and [SETUP_GUIDE](SETUP_GUIDE.md).
