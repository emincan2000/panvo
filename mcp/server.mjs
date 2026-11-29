#!/usr/bin/env node
// Panvo MCP sunucusu (stdio): node mcp/server.mjs <çalışma-klasörü>
// Yalnız verilen klasördeki .cizgiroman.json projelerini ve medya dosyalarını okur ve yazar.
import { readFile, writeFile, realpath, stat, lstat, open, rename, rm, link } from 'node:fs/promises';
import { hostname } from 'node:os';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { makePanel, parseProject, serializeProject, layoutPages, KINDS, NUMS } from '../editor/project.mjs';

const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
// shortcut: medya başına sabit üst sınır; editör sınır koymuyor, büyük projeler gerekirse yükseltilir.
const MAX_MEDIA = 32 * 1024 * 1024;
const at = (b, off, s) => b.subarray(off, off + s.length).toString('latin1') === s;
const ftyp = (b) => at(b, 4, 'ftyp');
// Uzantı -> [MIME, imza denetimi]. MIME değerleri editor/project.mjs listelerindedir.
const MEDIA = {
  image: {
    png: ['image/png', (b) => at(b, 0, '\x89PNG')], jpg: ['image/jpeg', (b) => at(b, 0, '\xff\xd8\xff')],
    jpeg: ['image/jpeg', (b) => at(b, 0, '\xff\xd8\xff')], gif: ['image/gif', (b) => at(b, 0, 'GIF8')],
    webp: ['image/webp', (b) => at(b, 0, 'RIFF') && at(b, 8, 'WEBP')], avif: ['image/avif', ftyp],
    bmp: ['image/bmp', (b) => at(b, 0, 'BM')],
  },
  audio: {
    mp3: ['audio/mpeg', (b) => at(b, 0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)],
    wav: ['audio/wav', (b) => at(b, 0, 'RIFF') && at(b, 8, 'WAVE')], ogg: ['audio/ogg', (b) => at(b, 0, 'OggS')],
    oga: ['audio/ogg', (b) => at(b, 0, 'OggS')], opus: ['audio/ogg', (b) => at(b, 0, 'OggS')],
    webm: ['audio/webm', (b) => at(b, 0, '\x1a\x45\xdf\xa3')],
    aac: ['audio/aac', (b) => at(b, 0, 'ADIF') || (b[0] === 0xff && (b[1] & 0xf6) === 0xf0)],
    m4a: ['audio/mp4', ftyp], flac: ['audio/flac', (b) => at(b, 0, 'fLaC')],
  },
};

const arg = process.argv[2];
if (!arg) {
  console.error('Kullanım: node mcp/server.mjs <çalışma-klasörü>');
  process.exit(1);
}
const ROOT = await realpath(arg).catch(() => null);
if (!ROOT || !(await stat(ROOT)).isDirectory()) {
  console.error('Çalışma klasörü bulunamadı: ' + arg);
  process.exit(1);
}

const insideRoot = (real) => real === ROOT || real.startsWith(ROOT + path.sep);
// Göreli yolu çözer; asıl sınır realpath denetimidir, '..' reddi yalnız açık hata iletisi için.
function resolveRel(rel) {
  if (!rel || rel.includes('\0') || path.isAbsolute(rel) || path.win32.isAbsolute(rel) || rel.split(/[\\/]/).includes('..'))
    throw new Error(`Yol çalışma klasörüne göre göreli olmalı ve .. içermemeli: ${rel}`);
  return path.resolve(ROOT, rel);
}
async function existingFile(rel) {
  const abs = resolveRel(rel);
  const real = await realpath(abs).catch(() => { throw new Error(`Dosya bulunamadı: ${rel}`); });
  if (!insideRoot(real)) throw new Error(`Dosya çalışma klasörünün dışına çıkıyor: ${rel}`);
  if (!(await stat(real)).isFile()) throw new Error(`Dosya değil: ${rel}`);
  return real;
}
// Proje yolu: .cizgiroman.json uzantılı, klasörü çalışma klasöründe, kendisi sembolik bağ değil.
async function projectPath(rel) {
  if (!rel.endsWith('.cizgiroman.json')) throw new Error('Proje dosyası .cizgiroman.json ile bitmeli');
  const abs = resolveRel(rel);
  const dir = await realpath(path.dirname(abs)).catch(() => { throw new Error(`Klasör bulunamadı: ${path.dirname(rel)}`); });
  if (!insideRoot(dir)) throw new Error(`Proje klasörü çalışma klasörünün dışına çıkıyor: ${rel}`);
  const file = path.join(dir, path.basename(abs));
  const info = await lstat(file).catch(() => null);
  if (info && !info.isFile()) throw new Error(`Proje yolu düz bir dosya değil: ${rel}`);
  return { file, exists: !!info };
}

async function loadMedia(rel, type) {
  const ext = path.extname(rel).slice(1).toLowerCase();
  const entry = MEDIA[type][ext];
  if (!entry) throw new Error(`Desteklenmeyen ${type === 'image' ? 'görsel' : 'ses'} uzantısı: .${ext}. Desteklenen: ${Object.keys(MEDIA[type]).join(', ')}`);
  const file = await existingFile(rel);
  if ((await stat(file)).size > MAX_MEDIA) throw new Error(`Dosya ${MAX_MEDIA / 1048576} MB sınırını aşıyor: ${rel}`);
  const bytes = await readFile(file);
  if (!bytes.length || !entry[1](bytes)) throw new Error(`Dosya içeriği .${ext} biçimine uymuyor: ${rel}`);
  return { data: `data:${entry[0]};base64,${bytes.toString('base64')}`, name: path.basename(rel) };
}

// Geçici dosyaya yazıp diske işler, sonra tek adımda yerine taşır; yarım dosya oluşmaz.
// fresh: yeni dosya, tamamlanmış haliyle ve var olanı ezmeden (hard link) yayımlanır.
async function writeAtomic(file, text, fresh = false) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${randomUUID()}.tmp`);
  try {
    const fh = await open(tmp, 'wx');
    try { await fh.writeFile(text); await fh.sync(); } finally { await fh.close(); }
    if (!fresh) return await rename(tmp, file);
    const taken = Object.assign(new Error('EEXIST'), { code: 'EEXIST' });
    try { await link(tmp, file); } catch (e) {
      if (e.code === 'EEXIST') throw taken;
      // shortcut: hard link olmayan dosya sistemlerinde (FAT/exFAT) yalnız proje kilidi korur; MCP dışı bir yazar aynı anda aynı adı yaratırsa ezilebilir.
      if (await lstat(file).catch(() => null)) throw taken;
      await rename(tmp, file);
    }
  } finally {
    await rm(tmp, { force: true });
  }
}

// Süreçler arası proje kilidi: aynı dosyaya aynı anda tek yazar. Kilit, proje yanındaki
// .<ad>.lock dosyasıdır; 'wx' ile alınır, iş bitince (hata olsa da) silinir.
const LOCK_WAIT = 10_000;
const HOST = hostname();
const ME = JSON.stringify({ pid: process.pid, host: HOST });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
// Kilit dosyasını yoksa yaratıp sahibini yazar; varsa false döner. Yarıda kalırsa kendi yarattığını siler.
async function tryLock(lock) {
  let fh;
  try { fh = await open(lock, 'wx'); } catch (e) { if (e.code === 'EEXIST') return false; throw e; }
  try { await fh.writeFile(ME); } catch (e) { await fh.close().catch(() => {}); await rm(lock, { force: true }); throw e; }
  await fh.close();
  return true;
}
async function lockInfo(lock) {
  try {
    const text = await readFile(lock, 'utf8');
    let owner = null;
    try { owner = JSON.parse(text); } catch {}
    return { owner, mtime: (await stat(lock)).mtimeMs };
  } catch { return null; } // kilit bu arada kalktı
}
// Yetim kilit: sahibi bu makinede çalışmayan bir süreç, ya da sahibini yazamadan ölmüş eski boş kilit.
// Başka makinedeki (ağ klasörü) ya da hâlâ çalışan sahibin kilidine dokunulmaz.
const orphan = (l) => l.owner?.host ? l.owner.host === HOST && !alive(l.owner.pid) : Date.now() - l.mtime > LOCK_WAIT;
// Yetim kilidi aynı anda tek süreç kaldırır (.break kilidi); böylece başkasının yeni aldığı kilit silinmez.
async function breakOrphan(lock) {
  const brk = lock + '.break';
  if (!(await tryLock(brk))) return false;
  try {
    const now = await lockInfo(lock);
    if (!now || !orphan(now)) return !now;
    await rm(lock, { force: true });
    return true;
  } finally {
    await rm(brk, { force: true });
  }
}
async function withLock(file, fn) {
  const lock = path.join(path.dirname(file), `.${path.basename(file)}.lock`);
  const deadline = Date.now() + LOCK_WAIT;
  while (!(await tryLock(lock))) {
    const held = await lockInfo(lock);
    if (!held || (orphan(held) && await breakOrphan(lock))) continue;
    if (Date.now() > deadline) {
      const who = held.owner ? ` (pid ${held.owner.pid}, ${held.owner.host})` : '';
      throw new Error(`${path.basename(file)} şu an başka bir süreç tarafından düzenleniyor${who}; biraz sonra tekrar deneyin. ` +
        `O süreç artık çalışmıyorsa ${lock} ve varsa ${lock}.break dosyasını silin.`);
    }
    await sleep(15 + Math.random() * 35);
  }
  try { return await fn(); } finally { await rm(lock, { force: true }); }
}

const num = (k) => {
  const [lo, hi, step] = NUMS[k];
  const n = z.number().min(lo).max(hi);
  return (step ? n.int() : n).optional();
};
const panelFields = {
  text: z.string().optional().describe('Kare metni'),
  kind: z.enum(KINDS).optional().describe('Metin türü: cap anlatım, say konuşma, think düşünce, fx efekt'),
  width: num('width').describe('Genişlik, sütun (1-3)'),
  height: num('height').describe('Yükseklik, satır (1-2)'),
  zoom: num('zoom').describe('Açılış yakınlaştırması (0-100)'),
  duration: num('duration').describe('Açılış animasyonu süresi, ms (0-60000)'),
  image: z.string().optional().describe('Çalışma klasörüne göre görsel yolu (png, jpg, webp, gif, avif, bmp); "" görseli kaldırır'),
  audio: z.string().optional().describe('Çalışma klasörüne göre ses yolu (mp3, wav, ogg, aac, m4a, webm, flac); "" sesi kaldırır'),
};
const projectField = z.string().describe('Çalışma klasörüne göre .cizgiroman.json yolu');
const panelNo = z.number().int().min(1).describe('Kare numarası, 1den başlar');

async function applyFields(panel, input) {
  for (const k of ['text', 'kind', 'width', 'height', 'zoom', 'duration']) if (input[k] !== undefined) panel[k] = input[k];
  for (const type of ['image', 'audio']) {
    if (input[type] === undefined) continue;
    const { data, name } = input[type] === '' ? { data: '', name: '' } : await loadMedia(input[type], type);
    panel[type] = data;
    panel[type + 'Name'] = name;
  }
  return panel;
}

const mediaInfo = (data, name) => {
  if (!data) return null;
  const [, mime, b64] = /^data:([^;]+);base64,(.*)$/.exec(data);
  return { name, mime, bytes: (b64.length / 4) * 3 - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0) };
};
// Medya içeriği yerine adı, türü ve boyutu döner; çıktıda base64 olmaz.
function summary(rel, project) {
  const pageOf = [];
  layoutPages(project.panels).forEach((page, i) => page.forEach((cell) => { pageOf[cell.index] = i + 1; }));
  return {
    path: rel, version: project.version, title: project.title,
    panelCount: project.panels.length, pageCount: pageOf.at(-1),
    panels: project.panels.map((p, i) => ({
      panel: i + 1, page: pageOf[i], text: p.text, kind: p.kind, width: p.width, height: p.height,
      zoom: p.zoom, duration: p.duration, image: mediaInfo(p.image, p.imageName), audio: mediaInfo(p.audio, p.audioName),
    })),
  };
}
const reply = (rel, project) => ({ content: [{ type: 'text', text: JSON.stringify(summary(rel, project), null, 2) }] });

// Araç çağrıları sırayla çalışır; aynı projeye eşzamanlı yazımlar birbirini ezmez.
let queue = Promise.resolve();
const serial = (fn) => (args) => {
  const run = queue.then(() => fn(args));
  queue = run.catch(() => {});
  return run;
};

async function readProject(rel) {
  const { file, exists } = await projectPath(rel);
  if (!exists) throw new Error(`Proje bulunamadı: ${rel}`);
  const text = await readFile(file, 'utf8');
  let project;
  try { project = parseProject(text); } catch (e) { throw new Error(`${rel} açılamadı: ${e.message}`); }
  return { file, text, project };
}
// Oku-değiştir-yaz kilit altında yapılır; başka bir MCP sunucusu arada yazamaz.
async function editProject(rel, edit) {
  return withLock((await projectPath(rel)).file, async () => {
    const { file, text, project } = await readProject(rel);
    await edit(project);
    const out = serializeProject(project);
    // Kilidi tanımayan bir yazar (ör. elle kopyalanan dosya) arada değiştirdiyse onun işini ezme.
    if ((await readFile(file, 'utf8')) !== text) throw new Error(`${rel} okunduktan sonra başka biri tarafından değiştirildi; tekrar deneyin`);
    await writeAtomic(file, out);
    return reply(rel, parseProject(out));
  });
}
const checkNo = (project, n, extra = 0) => {
  const max = project.panels.length + extra;
  if (n > max) throw new Error(`Kare numarası 1-${max} aralığında olmalı`);
};

const server = new McpServer({ name: 'panvo', version });

server.registerTool('create_project', {
  title: 'Proje oluştur',
  description: 'Çalışma klasöründe yeni bir Panvo projesi (.cizgiroman.json) oluşturur. Var olan dosyanın üzerine yazmaz. panels verilmezse tek boş kare açılır. Dosya editörde Aç ile açılır.',
  inputSchema: { path: projectField, title: z.string().describe('Proje başlığı'), panels: z.array(z.object(panelFields)).optional().describe('Baştan eklenecek kareler') },
}, serial(async ({ path: rel, title, panels }) => {
  const exists = new Error(`Dosya zaten var, üzerine yazılmaz: ${rel}`);
  const { file } = await projectPath(rel);
  return withLock(file, async () => {
    if ((await projectPath(rel)).exists) throw exists;
    const list = [];
    for (const input of panels?.length ? panels : [{}]) list.push(await applyFields(makePanel(), input));
    const out = serializeProject({ version: 1, title, panels: list });
    // Dosya adı yalnız tamamlanmış içerikle görünür; süreç ölürse boş proje kalmaz.
    await writeAtomic(file, out, true).catch((e) => { throw e.code === 'EEXIST' ? exists : e; });
    return reply(rel, parseProject(out));
  });
}));

server.registerTool('get_project', {
  title: 'Projeyi oku',
  description: 'Projenin başlığını, sayfa düzenini ve karelerini özetler. Görsel ve seslerin yalnız adı, türü ve bayt boyutu döner.',
  inputSchema: { path: projectField },
  annotations: { readOnlyHint: true },
}, serial(async ({ path: rel }) => reply(rel, (await readProject(rel)).project)));

server.registerTool('add_panel', {
  title: 'Kare ekle',
  description: 'Projeye yeni kare ekler. Verilmeyen alanlar editör varsayılanlarını alır (cap, 1x1, zoom 10, 450 ms).',
  inputSchema: { path: projectField, position: panelNo.optional().describe('Yeni karenin numarası; verilmezse sona eklenir'), ...panelFields },
}, serial(async ({ path: rel, position, ...input }) => editProject(rel, async (project) => {
  if (position) checkNo(project, position, 1);
  const panel = await applyFields(makePanel(), input);
  project.panels.splice(position ? position - 1 : project.panels.length, 0, panel);
})));

server.registerTool('update_panel', {
  title: 'Kareyi güncelle',
  description: 'Bir karenin yalnız verilen alanlarını değiştirir. image veya audio için "" o medyayı kaldırır.',
  inputSchema: { path: projectField, panel: panelNo, ...panelFields },
}, serial(async ({ path: rel, panel, ...input }) => editProject(rel, async (project) => {
  checkNo(project, panel);
  await applyFields(project.panels[panel - 1], input);
})));

server.registerTool('remove_panel', {
  title: 'Kareyi sil',
  description: 'Bir kareyi projeden siler. Projede en az bir kare kalmalıdır.',
  inputSchema: { path: projectField, panel: panelNo },
  annotations: { destructiveHint: true },
}, serial(async ({ path: rel, panel }) => editProject(rel, async (project) => {
  checkNo(project, panel);
  if (project.panels.length === 1) throw new Error('Son kare silinemez; projede en az bir kare olmalı');
  project.panels.splice(panel - 1, 1);
})));

await server.connect(new StdioServerTransport());
