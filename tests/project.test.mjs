import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makePanel, parseProject, serializeProject, layoutPages, NUMS } from '../editor/project.mjs';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const JPG = 'data:image/jpeg;base64,/9j/4AAQ';
const WEBP = 'data:image/webp;base64,UklGRg==';
const MP3 = 'data:audio/mpeg;base64,SUQz';
const OGG = 'data:audio/ogg;base64,T2dnUw==';
const WAV = 'data:audio/wav;base64,UklGRg==';
const proj = (panels, extra = {}) => JSON.stringify({ version: 1, title: 'Deneme', panels, ...extra });
const panel = (o = {}) => ({ ...makePanel(), ...o });

test('makePanel varsayılanları', () => {
  assert.deepEqual(makePanel(), { image: '', imageName: '', audio: '', audioName: '', text: '', kind: 'cap', width: 1, height: 1, zoom: 10, duration: 450 });
  assert.notEqual(makePanel(), makePanel());
});

test('farklı medyalarla kaydet-aç veriyi değiştirmez', () => {
  const panels = [
    panel(),
    panel({ image: PNG, imageName: 'a.png', text: 'Kapı açıldı.', width: 2 }),
    panel({ image: JPG, imageName: 'b.jpg', audio: MP3, audioName: 'b.mp3', kind: 'say', height: 2, zoom: 0, duration: 0 }),
    panel({ image: WEBP, audio: OGG, kind: 'think', zoom: 13 }),
    panel({ audio: WAV, audioName: 'c.wav', kind: 'fx', width: 3, height: 2, zoom: 50, duration: 2000 }),
  ];
  const a = parseProject(proj(panels));
  assert.deepEqual(a, { version: 1, title: 'Deneme', panels });
  const text = serializeProject(a);
  assert.deepEqual(parseProject(text), a);
  assert.equal(serializeProject(parseProject(text)), text);
});

test('kötü girişleri reddeder', () => {
  const bad = [
    'not json', '[]', 'null',
    proj([panel()], { version: 2 }), proj([panel()], { version: '1' }), proj([panel()], { title: 5 }),
    proj([]), proj('x'), proj([panel()], { extra: 1 }), proj([null]), proj([panel({ foo: 1 })]),
    JSON.stringify({ version: 1, title: 't', panels: [{ ...makePanel(), duration: undefined }] }),
    proj([panel({ width: 0 })]), proj([panel({ width: 4 })]), proj([panel({ width: 1.5 })]),
    proj([panel({ height: 3 })]), proj([panel({ width: '1' })]), proj([panel({ zoom: -1 })]),
    proj([panel({ zoom: 101 })]), proj([panel({ zoom: '5' })]), proj([panel({ duration: 60001 })]), proj([panel({ duration: 1e9 })]), proj([panel({ duration: -1 })]),
    proj([panel({ kind: 'yell' })]), proj([panel({ text: 3 })]), proj([panel({ imageName: null })]),
    proj([panel({ image: 'https://evil.example/a.png' })]), proj([panel({ image: '//evil/a.png' })]),
    proj([panel({ image: './a.png' })]), proj([panel({ image: '<img src=x onerror=alert(1)>' })]),
    proj([panel({ image: 'data:image/svg+xml;base64,PHN2Zz4=' })]), proj([panel({ image: 'data:text/html;base64,PGI+' })]),
    proj([panel({ image: 'data:image/png,rawdata' })]), proj([panel({ image: 'data:image/png;base64,abc' })]),
    proj([panel({ image: 'data:image/png;base64,ab<c' })]), proj([panel({ image: MP3 })]),
    proj([panel({ audio: PNG })]), proj([panel({ audio: 'javascript:alert(1)' })]),
    proj([panel({ audio: 'http://x/a.mp3' })]),
  ];
  for (const s of bad) assert.throws(() => parseProject(s), Error, s.slice(0, 80));
  assert.throws(() => parseProject(42));
});

test('sürüm 1 dosyalarındaki ondalık ve geniş değerler kayıpsız açılır', () => {
  for (const extra of [{ zoom: 12.5, duration: 451 }, { zoom: 80, duration: 60000 }, { zoom: 100, duration: 1.2 }]) {
    const text = serializeProject({ version: 1, title: 't', panels: [{ ...makePanel(), ...extra }] });
    assert.deepEqual(parseProject(text).panels[0], { ...makePanel(), ...extra });
    assert.equal(serializeProject(parseProject(text)), text);
  }
});

test('editör sürgüleri model sınırları içinde pratik bir aralık', () => {
  const html = readFileSync(new URL('../editor/index.html', import.meta.url), 'utf8');
  for (const k of ['zoom', 'duration']) {
    const [, min, max, step] = html.match(new RegExp(`<input id="${k}" type="range" min="(\\d+)" max="(\\d+)" step="(\\d+)"`)).map(Number);
    assert.equal(min, NUMS[k][0], k);
    assert.ok(max <= NUMS[k][1] && step > 0, k);
  }
  for (const k of ['width', 'height'])
    assert.equal(html.match(new RegExp(`<select id="${k}">[\\s\\S]*?</select>`))[0].match(/<option/g).length, NUMS[k][1], k);
});

test('layout 3x2 ızgarada sırayla ve çakışmasız yerleştirir', () => {
  const L = (...sizes) => layoutPages(sizes.map(([width, height]) => ({ width, height })));
  assert.deepEqual(L([1, 1], [1, 1], [1, 1], [1, 1]), [[
    { index: 0, area: '1 / 1 / 2 / 2' }, { index: 1, area: '1 / 2 / 2 / 3' },
    { index: 2, area: '1 / 3 / 2 / 4' }, { index: 3, area: '2 / 1 / 3 / 2' }]]);
  assert.deepEqual(L([1, 2], [2, 1], [2, 1]), [[
    { index: 0, area: '1 / 1 / 3 / 2' }, { index: 1, area: '1 / 2 / 2 / 4' }, { index: 2, area: '2 / 2 / 3 / 4' }]]);
  assert.deepEqual(L([3, 2], [1, 1]), [[{ index: 0, area: '1 / 1 / 3 / 4' }], [{ index: 1, area: '1 / 1 / 2 / 2' }]]);
  // İkinci satır boşken 3x1 yine aynı sayfaya; 2x2 sığmayınca yeni sayfa.
  assert.deepEqual(L([2, 1], [3, 1], [2, 2]), [
    [{ index: 0, area: '1 / 1 / 2 / 3' }, { index: 1, area: '2 / 1 / 3 / 4' }],
    [{ index: 2, area: '1 / 1 / 3 / 3' }]]);
  // Sıra korunur: sonraki küçük panel önceki sayfadaki boşluğa geri dönmez.
  assert.deepEqual(L([2, 2], [2, 1], [1, 1]).map((p) => p.map((x) => x.index)), [[0], [1, 2]]);
  assert.deepEqual(layoutPages([]), []);
  // Her sayfada hücreler çakışmaz.
  const sizes = Array.from({ length: 40 }, (_, i) => [1 + (i * 7) % 3, 1 + (i * 5) % 2]);
  for (const page of L(...sizes)) {
    const used = new Set();
    for (const { area } of page) {
      const [r, c, r2, c2] = area.split(' / ').map(Number);
      for (let y = r; y < r2; y++) for (let x = c; x < c2; x++) {
        assert.ok(y >= 1 && y <= 2 && x >= 1 && x <= 3);
        assert.ok(!used.has(`${y},${x}`)); used.add(`${y},${x}`);
      }
    }
  }
});

test('doğrulama iletileri varsayılan Türkçe, editör için İngilizce', () => {
  const cases = [['x', /Geçersiz JSON/, /Invalid JSON/], [proj([panel({ zoom: 101 })]), /Panel 1: zoom 0..100 aralığında olmalı/, /Panel 1: zoom must be from 0 to 100/],
    [proj([panel({ width: 4 })]), /tam sayı/, /whole number from 1 to 3/], [proj([panel()], { version: 2 }), /Desteklenmeyen sürüm/, /Unsupported version/],
    [proj([panel({ kind: 'yell' })]), /kind cap\/say\/think\/fx olmalı/, /kind must be cap\/say\/think\/fx/]];
  for (const [text, tr, en] of cases) {
    assert.throws(() => parseProject(text), tr);
    assert.throws(() => parseProject(text, 'tr'), tr);
    assert.throws(() => parseProject(text, 'en'), en);
  }
});
