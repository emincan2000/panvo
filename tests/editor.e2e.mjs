// Uçtan uca: tek dosyalık editör ve indirilen okuma kopyası, çevrimdışı ve ayrı Chromium profilinde.
//   npm run build && npm run test:e2e [-- dist/Panvo-vX.Y.Z.html]
// Test görseli ve sesi burada üretilir. Başka dosya denemek için: CRM_IMAGE=... CRM_AUDIO=...
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, basename, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';

const root = new URL('../', import.meta.url).pathname;
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const license = await readFile(join(root, 'LICENSE'), 'utf8');
const credit = 'Portions Copyright (c) 2026 emincan2000 (Panvo)';
const editorFile = resolve(process.argv[2] || join(root, 'dist/Panvo-v' + version + '.html'));
const work = await mkdtemp(join(tmpdir(), 'panvo-e2e-'));
const shots = process.env.CRM_SHOTS || work;
const profile = join(work, 'profile'), downloads = join(work, 'downloads');
await mkdir(join(work, 'editor')); await mkdir(join(work, 'reader')); await mkdir(downloads);
await copyFile(editorFile, join(work, 'editor/editor.html'));

// Sentetik test girdileri: düz renkli RGB PNG ve kısa sinüs tonlu 16 bit PCM WAV.
function png(w, h, [r, g, b]) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) row.set([r, g, b], 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}
function wav(ms = 600, rate = 8000) {
  const n = rate * ms / 1000, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / rate) * 1200), 44 + i * 2);
  return b;
}
const image = process.env.CRM_IMAGE ? resolve(process.env.CRM_IMAGE) : join(work, 'mavi.png');
const image2 = join(work, 'turuncu.png');
const audio = process.env.CRM_AUDIO ? resolve(process.env.CRM_AUDIO) : join(work, 'ton.wav');
if (!process.env.CRM_IMAGE) await writeFile(image, png(320, 180, [40, 90, 180]));
await writeFile(image2, png(320, 180, [220, 120, 40]));
if (!process.env.CRM_AUDIO) await writeFile(audio, wav());

const SAMPLE_COUNT = 3;
const check = (ok, msg) => { if (!ok) throw new Error(msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const env = { ...process.env }; delete env.LD_LIBRARY_PATH;
const chrome = spawn(process.env.CHROMIUM || 'chromium', ['--headless=new', '--user-data-dir=' + profile, '--remote-debugging-port=0',
  '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
  '--window-size=1400,900', 'about:blank'], { env, stdio: 'ignore' });
let ws;
try {
  let port;
  for (let i = 0; !port; i++) {
    check(i < 200, 'Chromium açılmadı');
    await sleep(50);
    if (existsSync(join(profile, 'DevToolsActivePort'))) port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
    if (port && !port[1]) port = null;
  }
  ws = new WebSocket(`ws://127.0.0.1:${port[0]}${port[1]}`);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map(), listeners = new Set();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.j(new Error(m.error.message)) : p.r(m.result); }
    else for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((r, j) => {
    pending.set(++id, { r, j }); ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  const files = new Map();
  listeners.add(m => {
    if (m.method === 'Browser.downloadWillBegin') files.set(m.params.guid, { name: m.params.suggestedFilename });
    if (m.method === 'Browser.downloadProgress' && m.params.state === 'completed') files.get(m.params.guid).done = true;
  });
  await send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: downloads, eventsEnabled: true });
  async function download(click) {
    const before = new Set(files.keys());
    await click();
    for (let i = 0; ; i++) {
      check(i < 200, 'İndirme gelmedi');
      const guid = [...files.keys()].find(g => !before.has(g) && files.get(g).done);
      if (guid) return { name: files.get(guid).name, text: await readFile(join(downloads, guid), 'utf8') };
      await sleep(50);
    }
  }

  const problems = [];
  async function open(url, label, online = false) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
    listeners.add(m => {
      if (m.sessionId !== s) return;
      if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }, s);
      if (m.method === 'Runtime.exceptionThrown') problems.push(label + ': ' + m.params.exceptionDetails.exception?.description);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(label + ': ' + JSON.stringify(m.params.args.map(a => a.value)));
      const u = m.method === 'Network.requestWillBeSent' && m.params.request.url;
      if (u && !online && !/^(data|blob|file|about):/.test(u)) problems.push(label + ' ağ isteği: ' + u);
    });
    for (const d of ['Page', 'Runtime', 'Network', 'DOM']) await send(d + '.enable', {}, s);
    if (!online) await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, s);
    await send('Page.navigate', { url }, s);
    const page = {
      async eval(expr) {
        const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, s);
        if (r.exceptionDetails) throw new Error(label + ': ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
        return r.result.value;
      },
      async until(expr, msg, ms = 10000) {
        const t = Date.now();
        while (!(await page.eval(expr).catch(() => false))) {
          if (Date.now() - t > ms) throw new Error(label + ': ' + (typeof msg === 'function' ? await msg() : msg));
          await sleep(40);
        }
      },
      async file(selector, path) {
        const { root: doc } = await send('DOM.getDocument', {}, s);
        const { nodeId } = await send('DOM.querySelector', { nodeId: doc.nodeId, selector }, s);
        await send('DOM.setFileInputFiles', { nodeId, files: [path] }, s);
      },
      async shot(name) {
        const r = await send('Page.captureScreenshot', { format: 'png' }, s);
        await writeFile(join(shots, name), Buffer.from(r.data, 'base64'));
      },
      narrow: () => send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true }, s),
    };
    return page;
  }

  // Editör
  const ed = await open(pathToFileURL(join(work, 'editor/editor.html')).href, 'editör');
  await ed.until(`document.querySelectorAll('#strip .thumb').length === 3 && !document.querySelector('main').inert`, 'örnek proje açılmadı');
  await ed.eval(`window.set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    window.ui = id => document.getElementById(id); window.st = () => ui('status').textContent; true`);
  // Lisans: tam metin dosyada, atıf ekranda.
  check(await ed.eval(`ui('license').textContent`) === license, 'editörde lisans metni yok');
  check((await ed.eval(`document.querySelector('.app-credit').textContent`)).includes(credit), 'editörde atıf görünmüyor');
  // Örnek proje: gömülü üç WebP ağsız çözülmeli, hiçbir karede ses olmamalı, kayıtta görseller taşınmalı.
  await ed.until(`ui('title').value === 'Before the Table Is Set' && ui('board').children.length === 3`, 'örnek proje yüklenmedi');
  // Varsayılan arayüz İngilizce: görünen metinde ve erişilebilir adlarda Türkçe kalmamalı.
  check(await ed.eval(`document.documentElement.lang === 'en' && ui('lang').value === 'en'`), 'varsayılan dil İngilizce değil');
  const leftover = await ed.eval(`[document.body.innerText.replace('Türkçe', ''), ...[...document.querySelectorAll('[title],[aria-label],[placeholder]')]
    .flatMap(el => ['title', 'aria-label', 'placeholder'].map(a => el.getAttribute(a) || ''))].filter(t => /[çğıöşüÇĞİÖŞÜ]/.test(t))`);
  check(!leftover.length, 'İngilizce arayüzde Türkçe metin: ' + leftover.join(' | '));
  check(await ed.eval(`[ui('save').textContent.trim(), ui('exportBook').textContent.trim(), ui('preview').textContent, ui('add').textContent.trim(), ui('selection').textContent, ui('prevPage').ariaLabel].join('|')`)
    === 'Save project|Export for readers|Preview|+ Add panel|Panel 01|Previous page', 'İngilizce etiketler yanlış');
  check(await ed.eval(`Promise.all([...ui('board').children].map(async tile => {
    const src = getComputedStyle(tile).backgroundImage.slice(5, -2), img = new Image(), r = tile.getBoundingClientRect();
    if (!src.startsWith('data:image/webp;base64,') || r.width < 50 || r.height < 50) return false;
    img.src = src; await img.decode(); return img.naturalWidth >= 1600;
  })).then(ok => ok.every(Boolean))`), 'örnek görseller görünmüyor veya çözülmedi');
  check(await ed.eval(`!document.querySelector('.tile-audio-dot') && ui('listen').hidden && ui('audioName').textContent === 'No sound selected'`), 'örnek projede ses var');
  const sample = await download(() => ed.eval(`ui('save').click()`));
  const sampleData = JSON.parse(sample.text);
  check(sample.name === 'Before the Table Is Set.cizgiroman.json' && sampleData.panels.length === 3, 'örnek proje kaydı: ' + sample.name);
  check(sampleData.panels.every(p => p.image.startsWith('data:image/webp;base64,') && p.audio === '' && p.audioName === ''), 'örnek kayıtta görsel/ses yanlış');
  check(sampleData.panels.map(p => p.imageName).join() === 'talim-salonu.webp,sessiz-oda.webp,mumlu-masa.webp', 'örnek görsel adları yanlış');
  check(sampleData.panels.every(p => p.text && !/[çğıöşüÇĞİÖŞÜ]/.test(p.text)), 'örnek metin İngilizce değil');
  await ed.shot('editor-ornek.png');
  await ed.eval(`ui('new').click()`);
  await ed.until(`ui('strip').children.length === 1 && st() === 'New project started.'`, 'yeni proje açılmadı');

  await ed.file('#imageFile', image);
  await ed.until(`ui('imageName').textContent === ${JSON.stringify(basename(image))}`, 'görsel eklenmedi');
  await ed.file('#audioFile', audio);
  await ed.until(`ui('audioName').textContent === ${JSON.stringify(basename(audio))} && !ui('listen').hidden`, 'ses eklenmedi');
  await ed.eval(`set('title', 'Deneme kitabı'); set('width', '3'); set('height', '2'); set('kind', 'say');
    set('caption', 'Kapı <b>açıldı</b>.'); set('zoom', '35'); set('duration', '1200'); true`);
  check(await ed.eval(`ui('zoomValue').value + '|' + ui('durationValue').value`) === '35%|1200 ms', 'sürgü etiketi güncellenmedi');
  check(await ed.eval(`ui('board').firstChild.style.gridArea.replaceAll(' ', '')`) === '1/1/3/4', 'kare boyutlanmadı');
  await ed.eval(`ui('add').click(); set('width', '2'); set('kind', 'think'); set('caption', 'İkinci sayfa'); ui('add').click(); set('kind', 'fx'); set('caption', 'Gümm'); true`);
  await ed.file('#imageFile', image2);
  await ed.until(`ui('imageName').textContent === 'turuncu.png'`, 'ikinci görsel eklenmedi');
  check(await ed.eval(`ui('pageNumber').textContent + '|' + ui('board').children.length`) === '2 / 2|2', 'çok sayfa düzeni yanlış');
  check(await ed.eval(`ui('earlier').click(); ui('selection').textContent`) === 'Panel 02', 'kare taşınmadı');
  await ed.eval(`ui('later').click()`);

  const saved = await download(() => ed.eval(`ui('save').click()`));
  check(saved.name === 'Deneme kitabı.cizgiroman.json', 'proje adı: ' + saved.name);
  const data = JSON.parse(saved.text);
  const p0 = data.panels[0];
  check(data.panels.length === 3 && p0.width === 3 && p0.height === 2 && p0.zoom === 35 && p0.duration === 1200 && p0.kind === 'say', 'kaydedilen kare yanlış');
  check(p0.image.startsWith('data:image/') && p0.audio.startsWith('data:audio/') && p0.text === 'Kapı <b>açıldı</b>.', 'kaydedilen medya yanlış');
  check(data.panels.map(p => p.kind).join() === 'say,think,fx' && data.panels[2].imageName === 'turuncu.png', 'kare sırası yanlış');
  const projectPath = join(work, 'proje.cizgiroman.json');
  await writeFile(projectPath, saved.text);

  await ed.eval(`ui('new').click()`);
  await ed.until(`ui('strip').children.length === 1 && ui('title').value === 'Untitled project'`, 'proje kapanmadı');
  await ed.file('#projectFile', projectPath);
  await ed.until(`st() === 'Project opened.'`, 'proje açılmadı');
  check(await ed.eval(`['title','width','height','kind','zoom','duration','caption'].map(k => ui(k).value).join('|') + '|' + ui('zoomValue').value + '|' + ui('imageName').textContent + '|' + ui('listen').src.slice(0, 11)`)
    === `Deneme kitabı|3|2|say|35|1200|Kapı <b>açıldı</b>.|35%|${basename(image)}|data:audio/`, 'açılan proje formu yanlış');
  const again = await download(() => ed.eval(`ui('save').click()`));
  check(again.text === saved.text, 'kaydet-aç-kaydet aynı dosyayı vermedi');

  // Sürgü aralığı dışındaki eski sürüm 1 değerleri kayıpsız açılıp aynen kaydedilmeli.
  for (const [zoom, duration] of [[80, 60000], [12.5, 451]]) {
    const odd = join(work, 'eski.cizgiroman.json');
    const text = JSON.stringify({ ...data, title: 'Eski', panels: [{ ...p0, zoom, duration }] }, null, 2);
    await writeFile(odd, text);
    await ed.file('#projectFile', odd);
    await ed.until(`st() === 'Project opened.' && ui('title').value === 'Eski'`, 'eski dosya açılmadı: ' + zoom);
    check(await ed.eval(`[ui('zoom').value, ui('duration').value, ui('zoomValue').value, ui('durationValue').value].join('|')`)
      === `${zoom}|${duration}|${zoom}%|${duration} ms`, 'eski değer formda yanlış: ' + zoom);
    const resaved = await download(() => ed.eval(`ui('save').click()`));
    check(resaved.text === text, 'eski dosya kayıpsız kaydedilmedi: ' + zoom);
  }
  // MCP sunucusunun yazdığı proje editörde Aç ile açılmalı ve aynen kaydedilmeli.
  {
    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
    const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
    const ws = join(work, 'mcp');
    await mkdir(ws);
    await copyFile(image, join(ws, basename(image)));
    await copyFile(audio, join(ws, basename(audio)));
    const mcp = new Client({ name: 'panvo-e2e', version: '1' });
    await mcp.connect(new StdioClientTransport({ command: process.execPath, args: [join(root, 'mcp/server.mjs'), ws], stderr: 'pipe' }));
    const r = await mcp.callTool({ name: 'create_project', arguments: { path: 'mcp.cizgiroman.json', title: 'MCP kitabı',
      panels: [{ text: 'Uzaktan yazıldı.', kind: 'say', width: 2, image: basename(image), audio: basename(audio) }] } });
    await mcp.close();
    check(!r.isError, 'MCP projesi oluşmadı: ' + r.content[0].text);
    const mcpFile = join(ws, 'mcp.cizgiroman.json');
    await ed.file('#projectFile', mcpFile);
    await ed.until(`st() === 'Project opened.' && ui('title').value === 'MCP kitabı'`, 'MCP projesi açılmadı');
    check(await ed.eval(`ui('caption').value + '|' + ui('imageName').textContent + '|' + ui('listen').src.slice(0, 11)`)
      === `Uzaktan yazıldı.|${basename(image)}|data:audio/`, 'MCP projesi formda yanlış');
    const mcpSaved = await download(() => ed.eval(`ui('save').click()`));
    check(mcpSaved.text === await readFile(mcpFile, 'utf8'), 'MCP projesi editörde kayıpsız kaydedilmedi');
  }
  // Asıl projeye dönünce sürgü yine pratik aralıkta.
  await ed.file('#projectFile', projectPath);
  await ed.until(`st() === 'Project opened.' && ui('title').value === 'Deneme kitabı'`, 'asıl proje geri açılmadı');
  check(await ed.eval(`[ui('zoom').max, ui('zoom').step, ui('duration').max, ui('duration').step].join()`) === '50,1,2000,50', 'sürgü aralığı geri dönmedi');

  // Sürüm 1 sınırı dışındaki değerler projeyi bozmadan reddedilmeli.
  for (const [key, value] of [['zoom', 101], ['duration', 60001]]) {
    const bad = join(work, key + '.cizgiroman.json');
    await writeFile(bad, JSON.stringify({ ...data, title: 'Taşkın', panels: [{ ...p0, [key]: value }] }));
    await ed.file('#projectFile', bad);
    await ed.until(`st().includes(${JSON.stringify(key)}) && st().includes('must be')`, async () => `${key}=${value} reddedilmedi: ` + await ed.eval(`st()`), 3000);
    check(await ed.eval(`ui('title').value`) === 'Deneme kitabı', 'reddedilen dosya projeyi değiştirdi');
  }

  // Editör önizlemesi: oynarken form kilitli, durdurunca geri açılır.
  await ed.eval(`ui('preview').click()`);
  await ed.until(`st().startsWith('Preview · Page 1') && ui('board').hidden`, 'önizleme başlamadı');
  check(await ed.eval(`document.querySelector('.inspector').inert && ui('save').disabled && ui('add').disabled && ui('preview').textContent === 'Stop' && ui('lang').disabled`), 'önizlemede form açık');
  await ed.eval(`ui('preview').click()`);
  await ed.until(`st() === 'Preview stopped.' && ui('preview').textContent === 'Preview' && !ui('board').hidden && !ui('save').disabled`, 'önizleme durmadı');

  const book = await download(() => ed.eval(`ui('exportBook').click()`));
  check(book.name === 'Deneme kitabı.html', 'kitap adı: ' + book.name);
  const bookPath = join(work, 'reader', 'kitap.html');
  check(book.text.includes(license), 'okuma kopyasında lisans metni yok');
  check(book.text.startsWith('<!doctype html><html lang="en">') && book.text.includes('>Read</button>') && book.text.includes('Made with Panvo.'), 'okuma kopyası İngilizce değil');
  await writeFile(bookPath, book.text);

  // Türkçe: arayüz anında değişir, proje ve kirli durumu değişmez, okuma kopyası Türkçe çıkar.
  await ed.eval(`ui('lang').value = 'tr'; ui('lang').dispatchEvent(new Event('change')); true`);
  check(await ed.eval(`[document.documentElement.lang, ui('save').textContent.trim(), ui('exportBook').textContent.trim(), ui('preview').textContent, ui('selection').textContent,
    ui('prevPage').ariaLabel, ui('zoomValue').value, ui('kind').selectedOptions[0].text, ui('title').value].join('|')`)
    === 'tr|Projeyi kaydet|Okuyucuya gönder|Önizle|Kare 01|Önceki sayfa|%35|Konuşma|Deneme kitabı', 'Türkçe arayüz yanlış');
  const trBook = await download(() => ed.eval(`ui('exportBook').click()`));
  check(trBook.name === 'Deneme kitabı.html' && trBook.text.startsWith('<!doctype html><html lang="tr">') && trBook.text.includes('>Oku</button>')
    && trBook.text.includes('Panvo ile hazırlandı.') && trBook.text.includes(license) && trBook.text.includes(credit), 'Türkçe okuma kopyası yanlış');
  check(await ed.eval(`st()`) === 'Okuyucu için tek HTML dosyası indirildi.', 'Türkçe durum iletisi yanlış');
  const trBookPath = join(work, 'reader', 'kitap-tr.html');
  await writeFile(trBookPath, trBook.text);
  {
    const tr = await open(pathToFileURL(trBookPath).href, 'Türkçe okuyucu');
    await tr.until(`document.querySelector('button')?.textContent === 'Oku'`, 'Türkçe kitap açılmadı');
    await tr.eval(`window.btn = document.querySelector('button'); window.st = () => document.querySelector('p').textContent; btn.click(); true`);
    await tr.until(`st() === '1 / 2' && btn.textContent === 'Durdur'`, 'Türkçe okuma başlamadı');
    await tr.eval(`btn.click(); true`);
    await tr.until(`st() === 'Durduruldu' && btn.textContent === 'Yeniden oku'`, 'Türkçe okuma durmadı');
    // Seçim bu tarayıcıda kalır: yeni editör sekmesi Türkçe ve Türkçe örnekle açılır.
    const ed2 = await open(pathToFileURL(join(work, 'editor/editor.html')).href, 'editör 2');
    await ed2.until(`document.documentElement.lang === 'tr' && document.getElementById('title').value === 'Masa Kurulmadan'`, 'dil seçimi hatırlanmadı');
    await ed2.eval(`const l = document.getElementById('lang'); l.value = 'en'; l.dispatchEvent(new Event('change')); true`);
  }
  await ed.eval(`ui('lang').value = 'en'; ui('lang').dispatchEvent(new Event('change')); true`);
  check(await ed.eval(`ui('preview').textContent + '|' + document.documentElement.lang`) === 'Preview|en', 'İngilizceye dönmedi');

  await ed.narrow();
  await ed.until(`document.documentElement.scrollWidth <= innerWidth`, 'editör dar ekranda yatay taşıyor');
  check(await ed.eval(`['save','preview','add','zoom','caption','lang'].every(id => { const r = ui(id).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth; })`), 'dar ekranda düğme dışarıda');
  await ed.shot('editor-360.png');

  // Okuma kopyası ayrı sekmede ve ayrı klasörde, editörden habersiz çalışmalı.
  const rd = await open(pathToFileURL(bookPath).href, 'okuyucu');
  await rd.until(`document.title === 'Deneme kitabı' && document.querySelector('button')`, 'kitap açılmadı');
  check((await rd.eval(`document.querySelector('footer').textContent`)).includes(credit), 'okuma kopyasında atıf görünmüyor');
  await rd.eval(`window.btn = document.querySelector('button'); window.st = () => document.querySelector('p').textContent; btn.click(); true`);
  await rd.until(`st() === '1 / 2' && btn.textContent === 'Stop'`, 'okuma başlamadı');
  await rd.until(`document.querySelector('main').innerHTML.includes('data:image/') && document.querySelector('main').textContent.includes('Kapı <b>açıldı</b>.')`, 'ilk sayfa çizilmedi');
  check(await rd.eval(`!document.querySelector('main b')`), 'metin HTML olarak işlendi');
  await rd.until(`st() === '2 / 2'`, 'ikinci sayfaya geçmedi', 30000);
  await rd.until(`st() === 'The end' && btn.textContent === 'Read again'`, 'kitap bitmedi', 30000);
  await rd.narrow();
  await rd.eval(`btn.click(); true`);
  await rd.until(`st() === '1 / 2'`, 'yeniden okuma başlamadı');
  await rd.until(`document.documentElement.scrollWidth <= innerWidth && document.querySelector('main').getBoundingClientRect().right <= innerWidth`, 'kitap dar ekranda taşıyor');
  await rd.shot('reader-360.png');
  await rd.eval(`btn.click(); true`);
  await rd.until(`st() === 'Stopped' && btn.textContent === 'Read again' && !document.querySelector('main .cm-page')`, 'okuma durmadı');

  // Kaynak kipi: örnek WebP'ler geç gelirken açılan yeni proje ezilmemeli, yükleme hatası da sonraki işe yazılmamalı.
  const held = [], types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
  const server = createServer(async (req, res) => {
    const path = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!path.startsWith(root)) return res.writeHead(403).end();
    const body = await readFile(path).catch(() => null);
    const reply = (ok = body) => ok ? res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(body) : res.writeHead(404).end();
    if (path.endsWith('.webp')) held.push(reply); else reply();
  }).listen(0, '127.0.0.1');
  try {
    await new Promise(r => server.once('listening', r));
    for (const ok of [true, false]) {
      held.length = 0;
      const src = await open(`http://127.0.0.1:${server.address().port}/editor/`, 'kaynak', true);
      for (let i = 0; held.length < SAMPLE_COUNT; i++) { check(i < 200, 'kaynak: örnek görseller istenmedi'); await sleep(50); }
      await src.eval(`document.getElementById('new').click(); true`);
      await src.until(`document.getElementById('status').textContent === 'New project started.'`, 'kaynak: yeni proje açılmadı');
      held.forEach(reply => reply(ok || null));
      await sleep(500);
      check(await src.eval(`document.getElementById('title').value === 'Untitled project' && document.getElementById('strip').children.length === 1
        && document.getElementById('status').textContent === 'New project started.' && document.getElementById('dirtyDot').hidden`),
        'kaynak: geç gelen örnek ' + (ok ? 'yeni projeyi ezdi' : 'hatası yeni projeye yazıldı'));
    }
  } finally { server.close(); }

  check(!problems.length, 'Sorunlar:\n' + problems.join('\n'));
  console.log('Uçtan uca: geçti', shots === work ? '' : '(ekran görüntüleri ' + shots + ')');
} finally {
  ws?.close();
  if (chrome.exitCode === null) { chrome.kill(); await new Promise(r => chrome.once('exit', r)); }
  if (!process.env.CRM_SHOTS) await rm(work, { recursive: true, force: true, maxRetries: 5 }); // Chromium alt süreçleri profile geç yazabilir
}
