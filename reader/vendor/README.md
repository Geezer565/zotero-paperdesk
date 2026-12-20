# PDF.js assets

PaperDesk's web reader uses [Mozilla PDF.js 6.5.438](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438), retrieved from the [official npm package](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz) on 2026-12-20. These assets are hosted alongside the reader. No CDN is needed at runtime.

Package integrity from npm was verified before extraction.

```text
sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==
```

- `pdf.min.mjs` and `pdf.worker.min.mjs` are the unmodified builds in the package's `build/` directory. We adapted the text selection styles from `web/pdf_viewer.css` in `../style.css`. See the [Apache 2.0 license](LICENSE).
- `cmaps.json` contains the 168 `cmaps/*.bcmap` files, packed as a JSON dictionary of filenames to base64-encoded bytes. The viewer fetches it only for documents requiring predefined character maps. See [Adobe's CMap distribution terms](LICENSE.cmaps).

The online reader uses system font fallbacks and omits optional WebAssembly codecs. Unsupported image encodings, password-protected PDFs and some non-embedded fonts may require a local PDF reader. Scanned documents without a text layer allow manual notes only.
