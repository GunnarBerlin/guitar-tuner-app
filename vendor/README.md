# Vendored third-party code

Local, version-pinned copies. No CDN, package manager or build step is used at runtime.
The files were taken from the official npm tarballs (not from a CDN bundle).

| File | Origin | Version | Licence |
|---|---|---|---|
| `pitchy.js` | [Pitchy](https://github.com/ianprime0509/pitchy), `package/index.js` from the npm tarball | 4.1.0 | MIT, Copyright 2018-2021 Ian Johnson (`LICENSE-pitchy.txt`) |
| `fft.js` | [fft.js](https://github.com/indutny/fft.js), `package/lib/fft.js` from the npm tarball | 4.0.4 | MIT, Copyright Fedor Indutny, 2017 (`LICENSE-fft.js.txt`) |

Pitchy's only runtime dependency is fft.js. Neither package has other dependencies.

## Sources

- Pitchy tarball: https://registry.npmjs.org/pitchy/-/pitchy-4.1.0.tgz
  - SHA-1 `d67e8ef14512db7d2d0ab8ab51b8a7f6d3dc712b` (matches the npm registry `dist.shasum`)
- fft.js tarball: https://registry.npmjs.org/fft.js/-/fft.js-4.0.4.tgz
  - SHA-1 `ffed83a397e58039141c804c1dbe1910dced8e6e` (matches the npm registry `dist.shasum`)
- Downloaded 2026-12-03.

## Licence notices

- `LICENSE-pitchy.txt` is a byte-identical copy of the `LICENSE` file in the Pitchy 4.1.0 tarball.
- The fft.js 4.0.4 tarball ships no separate LICENSE file. `LICENSE-fft.js.txt` is the licence section of its `README.md`, copied verbatim (from "This software is licensed under the MIT License." to the end of the file). The package declares `"license": "MIT"` in `package.json`.
- Note: Pitchy's GitHub `main` branch now declares 0BSD, but the pinned 4.1.0 package declares and ships MIT. The MIT notice applies to the files here.

## Modifications

Each file differs from the original by exactly one line, so that the files load as ES modules in a browser without a bundler or import map. No logic was changed.

`pitchy.js` (original: `package/index.js`), line 1:
```diff
-import FFT from "fft.js";
+import FFT from "./fft.js";
```

`fft.js` (original: `package/lib/fft.js`), line 43:
```diff
-module.exports = FFT;
+export default FFT;
```

## SHA-256

Originals (from the tarballs):

```
79b92333cde9ec16798757f73b624abd13522da31e8fab2993c19d319b3bb36e  pitchy 4.1.0 package/index.js
4092b92cec888377666265b724d676628d377d4d5f56b03b76d9c2c27fd061ea  fft.js 4.0.4 package/lib/fft.js
3dd8c40c5b5a0ee4c79be3ecd0499e8fefebf002ebcff4170c419168278f97cd  pitchy 4.1.0 package/LICENSE
```

Files in this directory:

```
443e3c6797c72ce54dab9fa551a80f80b84cba136812d984683035888d0889ab  pitchy.js (modified)
8d2fd1f37385f571fbc8ea7cf43f967fc9f4349ef466f7ab5ca88b3b6a32536d  fft.js (modified)
3dd8c40c5b5a0ee4c79be3ecd0499e8fefebf002ebcff4170c419168278f97cd  LICENSE-pitchy.txt
2587ff6443c524b3427871376cbf7d755bbd0512b9e8142e601f9e447c599f75  LICENSE-fft.js.txt
```

Verify with `sha256sum vendor/*` (this README is not part of the list).
Do not edit the vendored files by hand. To upgrade, repeat the download, re-apply the two one-line edits and update this file.
