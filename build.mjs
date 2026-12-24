import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const output = resolve(root, 'dist/server');
const [html, worker] = await Promise.all([
  readFile(resolve(root, 'studio.html'), 'utf8'),
  readFile(resolve(root, 'worker.js'), 'utf8'),
]);
await mkdir(output, { recursive: true });
await writeFile(resolve(output, 'index.js'), 'const html=' + JSON.stringify(html) + ';\n' + worker);
console.log('Built dist/server/index.js');
