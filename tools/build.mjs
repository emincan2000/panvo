// Tek dosyalık çevrimdışı editörü kaynaklardan üretir: npm run build
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const base = new URL('editor/', root);
const read = path => readFile(new URL(path, base), 'utf8');
const data = async (path, mime) => {
  const bytes = await readFile(new URL(path, base));
  return 'data:' + mime + ';base64,' + bytes.toString('base64');
};

let html = await read('index.html');
for (const [tag, id, path] of html.matchAll(/<link id="([^"]+)" rel="stylesheet" href="([^"]+)">/g)) {
  const css = await read(path);
  html = html.replace(tag, () => '<style id="' + id + '">' + css + '</style>');
}
// Lisans metni dosyanın içinde taşınır; okuma kopyası da buradan alır.
const license = await readFile(new URL('LICENSE', root), 'utf8');
const licenseTag = '<link id="license" rel="license" href="../LICENSE">';
if (!html.includes(licenseTag) || license.includes('</')) throw new Error('Lisans gömülemedi');
html = html.replace(licenseTag, () => '<script type="text/plain" id="license">' + license + '</script>');
const modules = /(<script id="modules" type="importmap">)([^<]+)(<\/script>)/;
const map = JSON.parse(html.match(modules)[2]);
for (const name of Object.keys(map.imports)) map.imports[name] = await data(map.imports[name], 'text/javascript');
html = html.replace(modules, (_, start, value, end) => start + JSON.stringify(map) + end);

let editor = await read('editor.js');
// Örnek kare görselleri tek dosyaya gömülür; böylece derlenmiş editör ağsız açılır.
const samples = [...editor.matchAll(/'(\.\/samples\/[\w-]+\.webp)'/g)];
if (samples.length !== 3) throw new Error('Örnek görsel sayısı 3 değil: ' + samples.length);
for (const [quoted, path] of samples) {
  const url = await data(path, 'image/webp');
  editor = editor.replace(quoted, () => "'" + url + "'");
}
html = html.replace('<script type="module" src="./editor.js"></script>', () => '<script type="module">' + editor + '</script>');

const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const out = new URL('dist/Panvo-v' + version + '.html', root);
await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(out, html);
console.log(out.pathname);
