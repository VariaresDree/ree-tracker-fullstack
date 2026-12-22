// src/test/pdfWasm.test.js
// A pdf.js upgrade could rename these, and the build would fail, or scans would go
// blank. Fail here first, with the reason.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { PDF_WASM_FILES, pdfWasmPlugin, pdfWasmSource } from '../../scripts/pdfWasmPlugin.js';

// The standard build calls Map.getOrInsertComputed to draw any page: Chrome 145,
// iOS 26.2 and later only, so an older phone couldn't read a PDF at all. The legacy
// build brings its own, and the page and its worker must be the same build.
describe('the pdf.js build', () => {
  it.each(['src/components/PdfCanvasViewer.jsx', 'src/features/library/readPdfText.js'])('%s uses the one for older browsers, worker included', (file) => {
    const used = [...readFileSync(resolve(__dirname, '../..', file), 'utf8').matchAll(/'(pdfjs-dist[^']*)'/g)].map((m) => m[1]).sort();
    expect(used).toEqual(['pdfjs-dist/legacy/build/pdf.min.mjs', 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url']);
  });

  it('is past the versions a crafted PDF could run code in (before 6.2.108)', () => {
    const [major, minor] = createRequire(import.meta.url)('pdfjs-dist/package.json').version.split('.').map(Number);
    expect(major * 100 + minor).toBeGreaterThan(602);
  });
});

describe('pdf.js image decoders', () => {
  it.each(PDF_WASM_FILES)('%s is in the package', (name) => {
    expect(existsSync(pdfWasmSource(name))).toBe(true);
    expect(statSync(pdfWasmSource(name)).size).toBeGreaterThan(1000);
  });

  it('every one goes into the build, where the precache will find it', () => {
    const emitted = [];
    pdfWasmPlugin().generateBundle.call({ emitFile: (f) => emitted.push(f.fileName) });
    expect(emitted).toEqual(PDF_WASM_FILES.map((n) => `pdfjs-wasm/${n}`));
  });
});
