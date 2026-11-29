import { makePanel, layoutPages, parseProject, serializeProject, IMAGE_MIME, AUDIO_MIME } from 'motor/project';
import { readComic } from 'motor/reader';
import { buildBook } from 'motor/book';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
const blank = () => ({ version: 1, title: 'Adsız proje', panels: [makePanel()] });
let project = blank(), selected = 0, currentPage = 0;
// Sürgünün pratik aralığı; açılan dosyadaki dışarıda kalan değer o kare için sürgüyü genişletir.
const slide = Object.fromEntries(['zoom', 'duration'].map(k => [k, [Number(ui[k].max), Number(ui[k].step)]]));
let dirty = false, busy = 0, playback = null;
const number = i => String(i + 1).padStart(2, '0');
const say = text => { ui.status.textContent = text; };
const allowReplace = () => !dirty || confirm('Kaydedilmemiş değişiklikler var. Açık projeden çıkılsın mı?');
window.addEventListener('beforeunload', e => {
  if (dirty || busy) { e.preventDefault(); e.returnValue = ''; }
});

function buttons() {
  for (const id of ['save', 'exportBook', 'open', 'new']) ui[id].disabled = Boolean(busy || playback);
  ui.preview.disabled = busy > 0;
  document.querySelector('.inspector').inert = Boolean(playback);
  ui.strip.inert = Boolean(playback);
  ui.add.disabled = Boolean(playback);
  ui.remove.disabled = Boolean(playback);
  ui.earlier.disabled = Boolean(playback) || selected === 0;
  ui.later.disabled = Boolean(playback) || selected === project.panels.length - 1;
}
function draw() {
  const pages = layoutPages(project.panels);
  currentPage = pages.findIndex(page => page.some(x => x.index === selected));
  ui.pageNumber.textContent = (currentPage + 1) + ' / ' + pages.length;
  ui.prevPage.disabled = currentPage === 0 || Boolean(playback);
  ui.nextPage.disabled = currentPage + 1 === pages.length || Boolean(playback);
  ui.board.replaceChildren(...pages[currentPage].map(({ index, area }) => {
    const p = project.panels[index];
    const tile = panelButton('tile', index);
    tile.style.gridArea = area;
    if (p.image) tile.style.backgroundImage = 'url("' + p.image + '")';
    if (p.text) {
      const caption = document.createElement('span');
      caption.className = 'caption';
      caption.dataset.kind = p.kind;
      caption.textContent = p.text;
      tile.append(caption);
    } else if (!p.image) tile.textContent = 'Kare ' + number(index);
    return tile;
  }));
}

function panelButton(cls, index) {
  const el = document.createElement('button');
  el.type = 'button';
  el.dataset.index = index;
  el.className = cls + (index === selected ? ' selected' : '');
  el.setAttribute('aria-label', 'Kare ' + number(index));
  el.setAttribute('aria-pressed', index === selected);
  return el;
}
function select(index, focusGroup) {
  selected = index;
  const p = project.panels[index];
  ui.selection.textContent = 'Kare ' + number(index);
  ui.title.value = project.title;
  for (const [key, [max, step]] of Object.entries(slide)) {
    ui[key].max = Math.max(max, p[key]);
    ui[key].step = p[key] % step ? 'any' : step;
  }
  for (const key of ['width', 'height', 'kind', 'zoom', 'duration']) ui[key].value = p[key];
  ui.caption.value = p.text;
  ui.zoomValue.value = '%' + p.zoom;
  ui.durationValue.value = p.duration + ' ms';
  for (const type of ['image', 'audio']) {
    ui[type + 'Name'].textContent = p[type + 'Name'] || (type === 'image' ? 'Görsel seçilmedi' : 'Ses seçilmedi');
    ui[type === 'image' ? 'clearImage' : 'clearAudio'].disabled = !p[type];
  }
  if (ui.listen.getAttribute('src') !== (p.audio || null)) {
    ui.listen.pause();
    if (p.audio) ui.listen.src = p.audio;
    else ui.listen.removeAttribute('src');
    ui.listen.load();
  }
  ui.listen.hidden = !p.audio;
  ui.strip.replaceChildren(...project.panels.map((panel, i) => {
    const btn = panelButton('thumb', i);
    const thumb = document.createElement(panel.image ? 'img' : 'span');
    if (panel.image) { thumb.src = panel.image; thumb.alt = ''; }
    else thumb.className = 'empty-image';
    const name = document.createElement('span');
    name.textContent = 'Kare ' + number(i);
    btn.append(thumb, name);
    return btn;
  }));
  draw();
  buttons();
  if (focusGroup) focusGroup.querySelector('.selected')?.focus({preventScroll:true});
}
for (const parent of [ui.board, ui.strip]) {
  parent.onclick = event => {
    const el = event.target.closest('button[data-index]');
    if (el) select(Number(el.dataset.index), parent);
  };
}
function change() { dirty = true; say('Kaydedilmemiş değişiklikler'); }
ui.title.oninput = () => { project.title = ui.title.value; change(); };
ui.caption.oninput = () => { project.panels[selected].text = ui.caption.value; change(); draw(); };
for (const key of ['width','height','kind','zoom','duration']) {
  ui[key].oninput = () => {
    const p = project.panels[selected];
    p[key] = key === 'kind' ? ui[key].value : Number(ui[key].value);
    ui.zoomValue.value = '%' + p.zoom;
    ui.durationValue.value = p.duration + ' ms';
    change(); draw();
  };
}
ui.add.onclick = () => { project.panels.splice(selected + 1, 0, makePanel()); change(); select(selected + 1); };
ui.remove.onclick = () => {
  const p = project.panels[selected];
  if ((p.text || p.image || p.audio) && !confirm('Kare ' + number(selected) + ' silinsin mi?')) return;
  project.panels.splice(selected, 1);
  if (!project.panels.length) project.panels.push(makePanel());
  change(); select(Math.min(selected, project.panels.length - 1));
};
function move(delta) {
  const p = project.panels.splice(selected, 1)[0];
  project.panels.splice(selected + delta, 0, p);
  change(); select(selected + delta);
}
ui.earlier.onclick = () => move(-1);
ui.later.onclick = () => move(1);
ui.prevPage.onclick = () => select(layoutPages(project.panels)[currentPage - 1][0].index);
ui.nextPage.onclick = () => select(layoutPages(project.panels)[currentPage + 1][0].index);
ui.new.onclick = () => {
  if (!allowReplace()) return;
  project = blank(); dirty = false; select(0); say('Yeni proje açıldı.');
};
function fileData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}
async function work(fn) {
  busy++; buttons();
  try { await fn(); } catch (e) { say(e.message || 'İşlem tamamlanamadı.'); }
  finally { busy--; buttons(); }
}
const mediaVersion = new WeakMap();
function revision(panel, type) {
  const rev = mediaVersion.get(panel) || {};
  mediaVersion.set(panel, rev);
  rev[type] = (rev[type] || 0) + 1;
  return rev[type];
}
function importMedia(file, type, target = project.panels[selected]) {
  if (!file) return;
  const ticket = revision(target, type);
  return work(async () => {
    const formats = type === 'image' ? IMAGE_MIME : AUDIO_MIME;
    if (!formats.includes(file.type.toLowerCase())) throw new Error('Bu dosya biçimi desteklenmiyor. ' + (type === 'image' ? 'PNG, JPEG veya WebP deneyin.' : 'MP3, WAV veya OGG deneyin.'));
    const data = await fileData(file);
    if (type === 'image') {
      const img = new Image(); img.src = data;
      try { await img.decode(); } catch { throw new Error('Görsel açılamadı.'); }
    }
    if (!project.panels.includes(target) || mediaVersion.get(target)[type] !== ticket) return;
    target[type] = data; target[type + 'Name'] = file.name;
    change(); select(selected); say(file.name + ' eklendi.');
  });
}
for (const [type, formats, clear] of [['image', IMAGE_MIME, ui.clearImage], ['audio', AUDIO_MIME, ui.clearAudio]]) {
  const picker = ui[type + 'File'];
  picker.accept = formats.join(',');
  picker.onchange = () => { const file = picker.files[0]; picker.value = ''; importMedia(file, type); };
  clear.onclick = () => {
    const p = project.panels[selected]; revision(p, type);
    p[type] = ''; p[type + 'Name'] = ''; change(); select(selected);
  };
}
ui.stage.ondragover = event => { event.preventDefault(); };
ui.stage.ondrop = event => {
  event.preventDefault();
  if (playback) return;
  const tile = event.target.closest('.tile');
  if (tile) select(Number(tile.dataset.index));
  for (const file of event.dataTransfer.files) {
    if (file.type.startsWith('image/')) importMedia(file, 'image');
    else if (file.type.startsWith('audio/')) importMedia(file, 'audio');
    else say('Kareye bir görsel veya ses dosyası bırakabilirsiniz.');
  }
};
ui.open.onclick = () => ui.projectFile.click();
ui.projectFile.onchange = () => {
  const file = ui.projectFile.files[0]; ui.projectFile.value = '';
  if (!file) return;
  work(async () => {
    const next = parseProject(await file.text());
    if (!allowReplace()) return;
    project = next; dirty = false; select(0); say('Proje açıldı.');
  });
};
function download(text, suffix, mime) {
  const url = URL.createObjectURL(new Blob([text], {type:mime}));
  const a = document.createElement('a');
  a.href = url; a.download = (project.title.trim().replace(/[\\/:*?"<>|]/g, '-') || 'Çizgi roman') + suffix;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
ui.save.onclick = () => work(async () => {
  download(serializeProject(project), '.cizgiroman.json', 'application/json');
  dirty = false; say('Düzenlenebilir proje indirildi.');
});
ui.exportBook.onclick = () => work(async () => {
  download(await buildBook(project), '.html', 'text/html;charset=utf-8');
  say('Okuma kopyası indirildi.');
});
ui.preview.onclick = async () => {
  if (playback) { playback.abort(); return; }
  playback = new AbortController(); ui.listen.pause();
  ui.board.hidden = true; ui.preview.textContent = 'Durdur';
  draw(); buttons();
  // Odak sayfadan kaçınca da Esc önizlemeyi kessin; oynatıcı yalnız kendi odağını dinler.
  const onEsc = event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); playback.abort(); } };
  document.addEventListener('keydown', onEsc);
  try {
    const result = await readComic(ui.stage, project, {
      from: currentPage, signal: playback.signal, onError: say,
      onPage(i, n) { ui.pageNumber.textContent = (i+1) + ' / ' + n; say('Önizleme · Sayfa ' + (i+1)); },
    });
    say(result === 'completed' ? 'Önizleme tamamlandı.' : 'Önizleme durduruldu.');
  } catch (error) { say(error.message); }
  finally {
    document.removeEventListener('keydown', onEsc);
    playback = null; ui.board.hidden = false; ui.preview.textContent = 'Önizle';
    draw(); buttons(); ui.preview.focus();
  }
};

// Örnek proje görselleri tuvalde çizilen basit geometrik desenlerdir; dışarıdan dosya yüklenmez.
function pattern(hue, shape) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 360;
  const g = c.getContext('2d');
  g.fillStyle = `hsl(${hue} 40% 20%)`; g.fillRect(0, 0, 640, 360);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = `hsl(${hue + i * 12} 55% ${35 + i * 4}%)`;
    g.beginPath();
    if (shape === 0) g.arc(80 + i * 60, 180 + Math.sin(i) * 90, 30 + i * 6, 0, Math.PI * 2);
    else if (shape === 1) g.rect(i * 72, 0, 36, 360);
    else { g.moveTo(i * 72, 360); g.lineTo(i * 72 + 36, 120 + (i % 3) * 50); g.lineTo(i * 72 + 72, 360); }
    g.fill();
  }
  return c.toDataURL('image/png');
}
function start() {
  try {
    project = { version:1, title:'Örnek', panels: [
      { ...makePanel(), image:pattern(200, 0), imageName:'daireler.png', width:2, text:'Sabah, şehrin üstünde ince bir sis vardı.' },
      { ...makePanel(), image:pattern(30, 1), imageName:'şeritler.png', kind:'think', text:'Bugün bir şey değişecek.' },
      { ...makePanel(), image:pattern(320, 2), imageName:'üçgenler.png', width:3, kind:'say', text:'Hazırsan başlayalım.' },
    ] };
  } catch { say('Boş projeye bir görsel ekleyerek başlayabilirsiniz.'); }
  select(0);
}
start();
