// Çizgi roman editörü proje modeli: saf fonksiyonlar, DOM yok.
export const IMAGE_MIME = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp'];
export const AUDIO_MIME = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/ogg',
  'audio/webm', 'audio/aac', 'audio/mp4', 'audio/x-m4a', 'audio/flac'];
export const KINDS = ['cap', 'say', 'think', 'fx'];
const COLS = 3, ROWS = 2;
// Sürüm 1 sınırları [alt, üst, adım]; adım 0 ondalığa izin verir. Sürgüler bunun pratik bir alt aralığını gösterir.
export const NUMS = { width: [1, COLS, 1], height: [1, ROWS, 1], zoom: [0, 100, 0], duration: [0, 60000, 0] };
const KEYS = Object.keys(makePanel());
// Doğrulama iletileri. Varsayılan Türkçe (MCP sunucusu böyle kullanır); editör arayüz dilini verir.
const MSG = {
  tr: {
    panel: (i, m) => `Panel ${i}: ${m}`, obj: 'nesne olmalı', unknown: k => `bilinmeyen alan ${k}`, missing: k => `${k} eksik`,
    str: k => `${k} metin olmalı`, image: 'resim yerel base64 data URL olmalı', audio: 'ses yerel base64 data URL olmalı',
    kind: `kind ${KINDS.join('/')} olmalı`, range: (k, lo, hi, int) => `${k} ${lo}..${hi} aralığında` + (int ? ' tam sayı' : '') + ' olmalı',
    project: 'Proje nesne olmalı', field: k => `Bilinmeyen alan ${k}`, version: 'Desteklenmeyen sürüm', title: 'Başlık metin olmalı',
    panels: 'En az bir panel gerekli', text: 'JSON metni bekleniyor', json: 'Geçersiz JSON',
  },
  en: {
    panel: (i, m) => `Panel ${i}: ${m}`, obj: 'must be an object', unknown: k => `unknown field ${k}`, missing: k => `${k} is missing`,
    str: k => `${k} must be text`, image: 'image must be a local base64 data URL', audio: 'audio must be a local base64 data URL',
    kind: `kind must be ${KINDS.join('/')}`, range: (k, lo, hi, int) => `${k} must be ${int ? 'a whole number ' : ''}from ${lo} to ${hi}`,
    project: 'The project must be an object', field: k => `Unknown field ${k}`, version: 'Unsupported version', title: 'The title must be text',
    panels: 'At least one panel is required', text: 'JSON text expected', json: 'Invalid JSON',
  },
};
const msg = lang => MSG[lang] || MSG.tr;

export function makePanel() {
  return { image: '', imageName: '', audio: '', audioName: '', text: '', kind: 'cap', width: 1, height: 1, zoom: 10, duration: 450 };
}

function isDataUrl(v, mimes) {
  const m = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  return !!m && mimes.includes(m[1]) && m[2].length % 4 === 0;
}

function checkPanel(p, i, M) {
  const fail = (m) => { throw new Error(M.panel(i + 1, m)); };
  if (!p || typeof p !== 'object' || Array.isArray(p)) fail(M.obj);
  for (const k of Object.keys(p)) if (!KEYS.includes(k)) fail(M.unknown(k));
  for (const k of KEYS) if (!(k in p)) fail(M.missing(k));
  for (const k of ['image', 'imageName', 'audio', 'audioName', 'text', 'kind'])
    if (typeof p[k] !== 'string') fail(M.str(k));
  if (p.image && !isDataUrl(p.image, IMAGE_MIME)) fail(M.image);
  if (p.audio && !isDataUrl(p.audio, AUDIO_MIME)) fail(M.audio);
  if (!KINDS.includes(p.kind)) fail(M.kind);
  for (const [k, [lo, hi, step]] of Object.entries(NUMS)) {
    const v = p[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (step && v % step !== 0))
      fail(M.range(k, lo, hi, Boolean(step)));
  }
  return Object.fromEntries(KEYS.map((k) => [k, p[k]]));
}

export function validateProject(d, lang) {
  const M = msg(lang);
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error(M.project);
  for (const k of Object.keys(d)) if (!['version', 'title', 'panels'].includes(k)) throw new Error(M.field(k));
  if (d.version !== 1) throw new Error(M.version);
  if (typeof d.title !== 'string') throw new Error(M.title);
  if (!Array.isArray(d.panels) || !d.panels.length) throw new Error(M.panels);
  return { version: 1, title: d.title, panels: d.panels.map((p, i) => checkPanel(p, i, M)) };
}

export function parseProject(jsonText, lang) {
  const M = msg(lang);
  if (typeof jsonText !== 'string') throw new Error(M.text);
  let d;
  try { d = JSON.parse(jsonText); } catch { throw new Error(M.json); }
  return validateProject(d, lang);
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
