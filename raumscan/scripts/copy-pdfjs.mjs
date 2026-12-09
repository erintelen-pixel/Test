// Kopiert pdf.js in den public-Ordner, damit die Web-App PDF-Grundrisse ohne CDN rendern kann.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'pdfjs-dist', 'build');
const dest = join(root, 'public', 'pdfjs');
if (!existsSync(src)) {
  console.warn('pdfjs-dist nicht gefunden, überspringe.');
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) copyFileSync(join(src, f), join(dest, f));
console.log('pdf.js → public/pdfjs');
