// MCP sunucusunu resmî istemciyle stdio üzerinden uçtan uca dener.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, symlink, rm } from 'node:fs/promises';
import { tmpdir, hostname } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { LATEST_PROTOCOL_VERSION } from '@modelcontextprotocol/sdk/types.js';
import { makePanel, parseProject, serializeProject } from '../editor/project.mjs';

const SERVER = fileURLToPath(new URL('../mcp/server.mjs', import.meta.url));
// 1x1 kırmızı PNG ve kısa bir WAV: imza denetimini geçen gerçek baytlar.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.from([36, 0, 0, 0]), Buffer.from('WAVEfmt '),
  Buffer.from([16, 0, 0, 0, 1, 0, 1, 0, 0x40, 0x1f, 0, 0, 0x80, 0x3e, 0, 0, 2, 0, 16, 0]), Buffer.from('data'), Buffer.alloc(4)]);

let dir, outside, client, negotiated;
const connect = async (onVersion) => {
  const c = new Client({ name: 'panvo-test', version: '1.0.0' });
  const transport = new StdioClientTransport({ command: process.execPath, args: [SERVER, dir], stderr: 'pipe' });
  if (onVersion) transport.setProtocolVersion = onVersion; // istemci anlaşılan sürümü buraya bildirir
  await c.connect(transport);
  return c;
};
const call = async (name, args, via = client) => {
  const r = await via.callTool({ name, arguments: args });
  const text = r.content[0].text;
  assert.ok(!/base64|data:/.test(text), 'çıktıda medya içeriği olmamalı');
  return { error: !!r.isError, text, data: r.isError ? null : JSON.parse(text) };
};
const fails = async (name, args, re) => {
  const r = await call(name, args);
  assert.ok(r.error, `${name} hata vermeliydi: ${r.text}`);
  if (re) assert.match(r.text, re);
};
const load = async (rel) => parseProject(await readFile(path.join(dir, rel), 'utf8'));

test.before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'panvo-mcp-'));
  outside = await mkdtemp(path.join(tmpdir(), 'panvo-disari-'));
  await mkdir(path.join(dir, 'medya'));
  await writeFile(path.join(dir, 'medya/kapi.png'), PNG);
  await writeFile(path.join(dir, 'medya/gicirti.wav'), WAV);
  await writeFile(path.join(dir, 'medya/sahte.png'), 'bu bir görsel değil');
  await writeFile(path.join(outside, 'gizli.png'), PNG);
  await symlink(path.join(outside, 'gizli.png'), path.join(dir, 'medya/kacis.png'));
  await symlink(outside, path.join(dir, 'disari'));
  client = await connect((v) => { negotiated = v; });
});
test.after(async () => {
  await client?.close();
  await rm(dir, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
});

test('el sıkışma ve araç listesi', async () => {
  assert.equal(client.getServerVersion().name, 'panvo');
  assert.equal(negotiated, LATEST_PROTOCOL_VERSION);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['add_panel', 'create_project', 'get_project', 'remove_panel', 'update_panel']);
  assert.deepEqual(tools.find((t) => t.name === 'update_panel').inputSchema.properties.kind.enum, ['cap', 'say', 'think', 'fx']);
});

test('medyalı proje oluştur, düzenle ve editör biçiminde oku', async () => {
  const rel = 'ilk.cizgiroman.json';
  const made = await call('create_project', { path: rel, title: 'Gece Kapısı', panels: [
    { text: 'Kapı gıcırdadı.', image: 'medya/kapi.png', width: 2 },
    { text: 'Kim var orada?', kind: 'say', audio: 'medya/gicirti.wav' },
  ] });
  assert.ok(!made.error, made.text);
  assert.equal(made.data.panelCount, 2);
  assert.deepEqual(made.data.panels[0].image, { name: 'kapi.png', mime: 'image/png', bytes: PNG.length });
  assert.deepEqual(made.data.panels[1].audio, { name: 'gicirti.wav', mime: 'audio/wav', bytes: WAV.length });

  await fails('create_project', { path: rel, title: 'Ezme' }, /zaten var/);
  assert.equal((await load(rel)).title, 'Gece Kapısı');

  const added = await call('add_panel', { path: rel, position: 1, text: 'Önsöz', kind: 'fx', height: 2, zoom: 0, duration: 1200 });
  assert.equal(added.data.panels[0].text, 'Önsöz');
  await call('update_panel', { path: rel, panel: 2, image: '', audio: 'medya/gicirti.wav', kind: 'think', zoom: 12.5 });
  await call('update_panel', { path: rel, panel: 3, width: 3, height: 2, audio: '' });
  await call('remove_panel', { path: rel, panel: 1 });

  const text = await readFile(path.join(dir, rel), 'utf8');
  const p = parseProject(text);
  assert.equal(serializeProject(p), text, 'dosya editörün kaydettiği biçimde olmalı');
  assert.deepEqual(p.panels, [
    { ...makePanel(), text: 'Kapı gıcırdadı.', kind: 'think', width: 2, zoom: 12.5,
      audio: 'data:audio/wav;base64,' + WAV.toString('base64'), audioName: 'gicirti.wav' },
    { ...makePanel(), text: 'Kim var orada?', kind: 'say', width: 3, height: 2 },
  ]);
  const read = await call('get_project', { path: rel });
  assert.equal(read.data.pageCount, 2);
  assert.deepEqual(read.data.panels.map((x) => x.page), [1, 2]);
});

test('eşzamanlı çağrılar güncelleme kaybetmez', async () => {
  const rel = 'yarış.cizgiroman.json';
  await call('create_project', { path: rel, title: 'Yarış' });
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => call('add_panel', { path: rel, text: 'Kare ' + i, image: 'medya/kapi.png' })));
  assert.ok(results.every((r) => !r.error));
  const p = await load(rel);
  assert.equal(p.panels.length, 13);
  assert.deepEqual(p.panels.slice(1).map((x) => x.text).sort(), Array.from({ length: 12 }, (_, i) => 'Kare ' + i).sort());
});

test('iki ayrı sunucu süreci aynı projeye aynı anda yazınca başarılı her yazım diske işlenir', async () => {
  const rel = 'iki-surec.cizgiroman.json';
  const other = await connect();
  try {
    // İki süreç aynı adı aynı anda yaratmaya çalışır: biri kazanır, öbürü ezmeden reddedilir.
    const made = await Promise.all([client, other].map((c, i) => call('create_project', { path: rel, title: 'Süreç ' + i, panels: [{ image: 'medya/kapi.png' }] }, c)));
    assert.equal(made.filter((r) => !r.error).length, 1, made.map((r) => r.text).join('\n'));
    assert.match(made.find((r) => r.error).text, /zaten var/);
    assert.equal((await load(rel)).title, made.find((r) => !r.error).data.title);

    const results = await Promise.all([client, other].flatMap((c, s) => Array.from({ length: 8 }, (_, i) =>
      call('add_panel', { path: rel, text: `s${s}-${i}`, image: 'medya/kapi.png' }, c).then((r) => ({ ...r, id: `s${s}-${i}` })))));
    const ok = results.filter((r) => !r.error).map((r) => r.id);
    for (const r of results.filter((r) => r.error)) assert.match(r.text, /tekrar deneyin/); // yalnız tekrar denenebilir hata
    const onDisk = (await load(rel)).panels.slice(1).map((x) => x.text);
    assert.equal(onDisk.length, ok.length, `${ok.length} başarılı yanıt, diskte ${onDisk.length} yeni kare`);
    assert.deepEqual([...onDisk].sort(), [...ok].sort());
    assert.ok(ok.length >= 14, `yoğunlukta çoğu çağrı beklemeli, başarısız olmamalı: ${ok.length}/16`);
    assert.ok(!(await readdir(dir)).some((f) => /\.(lock|break|tmp)$/.test(f)), 'kilit ya da geçici dosya kalmamalı');
  } finally {
    await other.close();
  }
});

test('yetim kilit kaldırılır, çalışan sürecin kilidi beklenir ve ezilmez', async () => {
  const rel = 'kilit.cizgiroman.json';
  const lock = path.join(dir, '.kilit.cizgiroman.json.lock');
  await call('create_project', { path: rel, title: 'Kilit' });
  // Ölmüş sürecin bıraktığı kilit: sahibi çalışmıyor, sunucu kendisi kaldırır.
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  await writeFile(lock, JSON.stringify({ pid: dead, host: hostname() }));
  assert.ok(!(await call('add_panel', { path: rel, text: 'yetimden sonra' })).error);
  await assert.rejects(readFile(lock), { code: 'ENOENT' });

  // Çalışan bir sürecin (bu test) kilidi: sunucu bekler, dosyaya ve kilide dokunmaz.
  const mine = JSON.stringify({ pid: process.pid, host: hostname() });
  await writeFile(lock, mine);
  const before = await readFile(path.join(dir, rel), 'utf8');
  const pending = call('add_panel', { path: rel, text: 'kilit kalkınca' });
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(await readFile(path.join(dir, rel), 'utf8'), before);
  assert.equal(await readFile(lock, 'utf8'), mine);
  await rm(lock);
  assert.ok(!(await pending).error);
  assert.deepEqual((await load(rel)).panels.map((x) => x.text), ['', 'yetimden sonra', 'kilit kalkınca']);
});

test('hatalı istekler dosyayı değiştirmez ve dışarı çıkamaz', async () => {
  const rel = 'saglam.cizgiroman.json';
  await call('create_project', { path: rel, title: 'Sağlam' });
  const before = await readFile(path.join(dir, rel), 'utf8');
  await fails('update_panel', { path: rel, panel: 1, image: '../' + path.basename(outside) + '/gizli.png' }, /göreli/);
  await fails('update_panel', { path: rel, panel: 1, image: path.join(outside, 'gizli.png') }, /göreli/);
  await fails('update_panel', { path: rel, panel: 1, image: 'medya/kacis.png' }, /dışına/);
  await fails('update_panel', { path: rel, panel: 1, image: 'disari/gizli.png' }, /dışına/);
  await fails('update_panel', { path: rel, panel: 1, image: 'medya/sahte.png' }, /uymuyor/);
  await fails('update_panel', { path: rel, panel: 1, image: 'medya/gicirti.wav' }, /uzantısı/);
  await fails('update_panel', { path: rel, panel: 1, image: 'medya/yok.png' }, /bulunamadı/);
  await fails('update_panel', { path: rel, panel: 1, width: 4 });
  await fails('update_panel', { path: rel, panel: 1, kind: 'bağır' });
  await fails('update_panel', { path: rel, panel: 2, text: 'x' }, /1-1/);
  await fails('remove_panel', { path: rel, panel: 1 }, /Son kare/);
  await fails('get_project', { path: 'saglam.json' }, /cizgiroman/);
  await fails('create_project', { path: 'disari/kacak.cizgiroman.json', title: 'Kaçak' }, /dışına/);
  await fails('create_project', { path: '../kacak.cizgiroman.json', title: 'Kaçak' }, /göreli/);
  await symlink(path.join(dir, rel), path.join(dir, 'bag.cizgiroman.json'));
  await fails('update_panel', { path: 'bag.cizgiroman.json', panel: 1, text: 'x' }, /düz bir dosya/);
  assert.equal(await readFile(path.join(dir, rel), 'utf8'), before);
  assert.deepEqual(await readdir(outside), ['gizli.png']);
  assert.ok(!(await readdir(dir)).some((f) => f.endsWith('.tmp')), 'geçici dosya kalmamalı');
});

test('önceden var olan v1 projesi okunur ve medyası korunur', async () => {
  const rel = 'eski.cizgiroman.json';
  const old = { version: 1, title: 'Eski', panels: [{ ...makePanel(), image: 'data:image/webp;base64,UklGRg==', imageName: 'eski.webp', text: 'Eski kare' }] };
  await writeFile(path.join(dir, rel), JSON.stringify(old));
  const read = await call('get_project', { path: rel });
  assert.deepEqual(read.data.panels[0].image, { name: 'eski.webp', mime: 'image/webp', bytes: 4 });
  await call('update_panel', { path: rel, panel: 1, text: 'Yeni metin' });
  assert.deepEqual((await load(rel)).panels[0], { ...old.panels[0], text: 'Yeni metin' });

  await writeFile(path.join(dir, 'bozuk.cizgiroman.json'), '{"version":2}');
  await fails('get_project', { path: 'bozuk.cizgiroman.json' }, /sürüm/);
});
