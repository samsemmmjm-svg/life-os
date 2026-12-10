import {createHash} from 'node:crypto';
import {readFile, readdir, writeFile} from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const template = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8');
const assets = (await readdir(new URL('assets/', dist))).sort().map((file) => `assets/${file}`);
const files = ['index.html', 'lang-boot.js', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', ...assets];
const hash = createHash('sha256').update(template);
for (const file of files) hash.update(await readFile(new URL(file, dist)));
const version = hash.digest('hex').slice(0, 14);
const source = template.replace('/*__VERSION__*/ null', JSON.stringify(version))
  .replace('/*__PRECACHE__*/ []', JSON.stringify(['/', ...files.filter((name) => name !== 'index.html').map((name) => `/${name}`)]));
await writeFile(new URL('sw.js', dist), source);
console.log(`PWA shell ${version}: ${files.length} local files`);
