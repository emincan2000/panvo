// Çizgi roman editörü proje modeli: saf fonksiyonlar, DOM yok.
export const IMAGE_MIME = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp'];
export const AUDIO_MIME = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/ogg',
  'audio/webm', 'audio/aac', 'audio/mp4', 'audio/x-m4a', 'audio/flac'];
export const KINDS = ['cap', 'say', 'think', 'fx'];
const COLS = 3, ROWS = 2;
// Sürüm 1 sınırları [alt, üst, adım]; adım 0 ondalığa izin verir. Sürgüler bunun pratik bir alt aralığını gösterir.
export const NUMS = { width: [1, COLS, 1], height: [1, ROWS, 1], zoom: [0, 100, 0], duration: [0, 60000, 0] };
const KEYS = Object.keys(makePanel());

export function makePanel() {
  return { image: '', imageName: '', audio: '', audioName: '', text: '', kind: 'cap', width: 1, height: 1, zoom: 10, duration: 450 };
}

function isDataUrl(v, mimes) {
  const m = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  return !!m && mimes.includes(m[1]) && m[2].length % 4 === 0;
}

function checkPanel(p, i) {
  const fail = (msg) => { throw new Error(`Panel ${i + 1}: ${msg}`); };
  if (!p || typeof p !== 'object' || Array.isArray(p)) fail('nesne olmalı');
  for (const k of Object.keys(p)) if (!KEYS.includes(k)) fail(`bilinmeyen alan ${k}`);
  for (const k of KEYS) if (!(k in p)) fail(`${k} eksik`);
  for (const k of ['image', 'imageName', 'audio', 'audioName', 'text', 'kind'])
    if (typeof p[k] !== 'string') fail(`${k} metin olmalı`);
  if (p.image && !isDataUrl(p.image, IMAGE_MIME)) fail('resim yerel base64 data URL olmalı');
  if (p.audio && !isDataUrl(p.audio, AUDIO_MIME)) fail('ses yerel base64 data URL olmalı');
  if (!KINDS.includes(p.kind)) fail(`kind ${KINDS.join('/')} olmalı`);
  for (const [k, [lo, hi, step]] of Object.entries(NUMS)) {
    const v = p[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (step && v % step !== 0))
      fail(`${k} ${lo}..${hi} aralığında` + (step ? ' tam sayı' : '') + ' olmalı');
  }
  return Object.fromEntries(KEYS.map((k) => [k, p[k]]));
}

export function validateProject(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('Proje nesne olmalı');
  for (const k of Object.keys(d)) if (!['version', 'title', 'panels'].includes(k)) throw new Error(`Bilinmeyen alan ${k}`);
  if (d.version !== 1) throw new Error('Desteklenmeyen sürüm');
  if (typeof d.title !== 'string') throw new Error('Başlık metin olmalı');
  if (!Array.isArray(d.panels) || !d.panels.length) throw new Error('En az bir panel gerekli');
  return { version: 1, title: d.title, panels: d.panels.map(checkPanel) };
}

export function parseProject(jsonText) {
  if (typeof jsonText !== 'string') throw new Error('JSON metni bekleniyor');
  let d;
  try { d = JSON.parse(jsonText); } catch { throw new Error('Geçersiz JSON'); }
  return validateProject(d);
}

export function serializeProject(project) {
  return JSON.stringify(validateProject(project), null, 2);
}

// Sırayla 3x2 ızgara; panel yalnız son sayfaya yerleşir, sığmazsa yeni sayfa açılır.
export function layoutPages(panels) {
  const pages = [];
  let grid = null, page = null;
  panels.forEach((p, index) => {
    const w = Math.min(COLS, Math.max(1, p.width | 0)), h = Math.min(ROWS, Math.max(1, p.height | 0));
    let spot = grid && findSpot(grid, w, h);
    if (!spot) {
      grid = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
      page = [];
      pages.push(page);
      spot = findSpot(grid, w, h);
    }
    const [r, c] = spot;
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) grid[y][x] = true;
    page.push({ index, area: `${r + 1} / ${c + 1} / ${r + h + 1} / ${c + w + 1}` });
  });
  return pages;
}

function findSpot(grid, w, h) {
  for (let r = 0; r + h <= ROWS; r++)
    for (let c = 0; c + w <= COLS; c++) {
      let free = true;
      for (let y = r; free && y < r + h; y++) for (let x = c; free && x < c + w; x++) free = !grid[y][x];
      if (free) return [r, c];
    }
  return null;
}
