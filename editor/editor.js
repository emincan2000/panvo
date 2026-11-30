import { makePanel, layoutPages, parseProject, serializeProject, IMAGE_MIME, AUDIO_MIME } from 'motor/project';
import { readComic } from 'motor/reader';
import { buildBook } from 'motor/book';
import { LANGS, STRINGS, applyStrings } from 'motor/i18n';

// Interface language: English unless the reader picked another one before (kept in this browser only).
const LANG_KEY = 'panvo.lang';
let lang = 'en';
try { if (LANGS.includes(localStorage.getItem(LANG_KEY))) lang = localStorage.getItem(LANG_KEY); } catch {}
let T = STRINGS[lang];

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
const blank = () => ({ version: 1, title: T.untitled, panels: [makePanel()] });
let project = blank(), selected = 0, currentPage = 0;
// Sürgünün pratik aralığı; açılan dosyadaki dışarıda kalan değer o kare için sürgüyü genişletir.
const slide = Object.fromEntries(['zoom', 'duration'].map(k => [k, [Number(ui[k].max), Number(ui[k].step)]]));
let dirty = false, busy = 0, playback = null, loadGen = 0;
const number = i => String(i + 1).padStart(2, '0');
const say = text => { ui.status.textContent = text; };
const setDirty = value => { dirty = value; loadGen++; if (ui.dirtyDot) ui.dirtyDot.hidden = !dirty; };
const allowReplace = () => !dirty || confirm(T.confirmReplace);
window.addEventListener('beforeunload', e => {
  if (dirty || busy) { e.preventDefault(); e.returnValue = ''; }
});

function buttons() {
  const playing = Boolean(playback);
  for (const id of ['save', 'exportBook', 'open', 'new']) ui[id].disabled = Boolean(busy || playing);
  ui.preview.disabled = busy > 0;
  ui.preview.textContent = playing ? T.stop : T.preview;
  ui.lang.disabled = playing;
  document.body.classList.toggle('is-preview', playing);
  if (ui.previewBar) ui.previewBar.hidden = !playing;
  document.querySelector('.inspector').inert = playing;
  ui.strip.inert = playing;
  ui.add.disabled = playing;
  ui.remove.disabled = playing;
  ui.earlier.disabled = playing || selected === 0;
  ui.later.disabled = playing || selected === project.panels.length - 1;
}

function updateMeta(p) {
  const tag = T.panel(number(selected));
  if (ui.activePill) ui.activePill.textContent = tag;
  if (ui.selectionMeta) ui.selectionMeta.textContent = T.meta(currentPage + 1, p.width, p.height);
  if (ui.panelCount) ui.panelCount.textContent = String(project.panels.length);
  if (ui.gridPreview) {
    [...ui.gridPreview.children].forEach((cell, idx) => {
      const col = idx % 3, row = Math.floor(idx / 3);
      cell.classList.toggle('on', col < p.width && row < p.height);
    });
  }
}

function emptyTileCue() {
  const wrap = document.createElement('span');
  wrap.className = 'tile-empty';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none"><rect x="3" y="4.5" width="18" height="15" rx="2.5" stroke="currentColor" stroke-width="1.6"/><circle cx="8.5" cy="9.5" r="1.5" fill="currentColor"/><path d="M5 17l4.8-4.8a1 1 0 0 1 1.4 0L14 15l2.2-2.2a1 1 0 0 1 1.4 0L20 15.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>';
  wrap.lastChild.textContent = T.addImageCue;
  return wrap;
}

function draw() {
  const pages = layoutPages(project.panels);
  currentPage = pages.findIndex(page => page.some(x => x.index === selected));
  ui.pageNumber.textContent = (currentPage + 1) + ' / ' + pages.length;
  ui.prevPage.disabled = currentPage === 0 || Boolean(playback);
  ui.nextPage.disabled = currentPage + 1 === pages.length || Boolean(playback);
  updateMeta(project.panels[selected]);

  ui.board.replaceChildren(...pages[currentPage].map(({ index, area }) => {
    const p = project.panels[index];
    const tile = panelButton('tile', index);
    tile.style.gridArea = area;
    if (p.image) {
      tile.style.backgroundImage = 'url("' + p.image + '")';
      tile.classList.add('has-image');
    } else {
      tile.classList.add('is-empty');
    }
    if (p.text) {
      const caption = document.createElement('span');
      caption.className = 'caption';
      caption.dataset.kind = p.kind;
      caption.textContent = p.text;
      tile.append(caption);
    } else if (!p.image) {
      tile.append(emptyTileCue());
    }
    const badge = document.createElement('span');
    badge.className = 'tile-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = number(index);
    if (p.audio) {
      const dot = document.createElement('span');
      dot.className = 'tile-audio-dot';
      badge.append(dot);
    }
    tile.append(badge);
    return tile;
  }));

  const thumbs = ui.strip.children;
  for (let i = 0; i < thumbs.length; i++) {
    const size = thumbs[i].querySelector('.thumb-size');
    if (size && project.panels[i]) size.textContent = project.panels[i].width + '×' + project.panels[i].height;
  }
}

function panelButton(cls, index) {
  const el = document.createElement('button');
  el.type = 'button';
  el.dataset.index = index;
  el.className = cls + (index === selected ? ' selected' : '');
  el.setAttribute('aria-label', T.panel(number(index)));
  el.setAttribute('aria-pressed', index === selected);
  return el;
}

function select(index, focusGroup) {
  selected = index;
  const p = project.panels[index];
  ui.selection.textContent = T.panel(number(index));
  ui.title.value = project.title;
  for (const [key, [max, step]] of Object.entries(slide)) {
    ui[key].max = Math.max(max, p[key]);
    ui[key].step = p[key] % step ? 'any' : step;
  }
  for (const key of ['width', 'height', 'kind', 'zoom', 'duration']) ui[key].value = p[key];
  ui.caption.value = p.text;
  ui.zoomValue.value = T.zoomValue(p.zoom);
  ui.durationValue.value = p.duration + ' ms';

  for (const type of ['image', 'audio']) {
    ui[type + 'Name'].textContent = p[type + 'Name'] || (type === 'image' ? T.noImage : T.noAudio);
    ui[type === 'image' ? 'clearImage' : 'clearAudio'].disabled = !p[type];
  }
  if (ui.imagePreview && ui.imageEmpty && ui.imageDrop) {
    ui.imageDrop.classList.toggle('has-media', Boolean(p.image));
    if (p.image) {
      ui.imagePreview.src = p.image;
      ui.imagePreview.hidden = false;
      ui.imageEmpty.hidden = true;
    } else {
      ui.imagePreview.removeAttribute('src');
      ui.imagePreview.hidden = true;
      ui.imageEmpty.hidden = false;
    }
  }
  if (ui.imagePickerLabel) ui.imagePickerLabel.textContent = p.image ? T.changeImage : T.chooseImage;
  if (ui.audioPickerLabel) ui.audioPickerLabel.textContent = p.audio ? T.changeAudio : T.chooseAudio;

  if (ui.listen.getAttribute('src') !== (p.audio || null)) {
    ui.listen.pause();
    if (p.audio) ui.listen.src = p.audio;
    else ui.listen.removeAttribute('src');
    ui.listen.load();
  }
  ui.listen.hidden = !p.audio;

  ui.strip.replaceChildren(...project.panels.map((panel, i) => {
    const btn = panelButton('thumb', i);
    const media = document.createElement('span');
    media.className = 'thumb-media';
    const thumb = document.createElement(panel.image ? 'img' : 'span');
    if (panel.image) { thumb.src = panel.image; thumb.alt = ''; }
    else thumb.className = 'empty-image';
    media.append(thumb);
    if (panel.audio) {
      const audioDot = document.createElement('span');
      audioDot.className = 'thumb-audio';
      audioDot.setAttribute('aria-hidden', 'true');
      media.append(audioDot);
    }
    const footer = document.createElement('span');
    footer.className = 'thumb-footer';
    const name = document.createElement('span');
    name.className = 'thumb-name';
    name.textContent = T.panel(number(i));
    const size = document.createElement('span');
    size.className = 'thumb-size';
    size.textContent = panel.width + '×' + panel.height;
    footer.append(name, size);
    btn.append(media, footer);
    return btn;
  }));

  draw();
  buttons();
  const activeThumb = ui.strip.querySelector('.selected');
  activeThumb?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  if (focusGroup) focusGroup.querySelector('.selected')?.focus({ preventScroll: true });
}

for (const parent of [ui.board, ui.strip]) {
  parent.onclick = event => {
    const el = event.target.closest('button[data-index]');
    if (el) select(Number(el.dataset.index), parent);
  };
  parent.onkeydown = event => {
    if (playback) return;
    if (event.key === 'ArrowRight' && selected < project.panels.length - 1) {
      event.preventDefault(); select(selected + 1, parent);
    } else if (event.key === 'ArrowLeft' && selected > 0) {
      event.preventDefault(); select(selected - 1, parent);
    }
  };
}

function change() { setDirty(true); say(T.unsaved); }
ui.title.oninput = () => { project.title = ui.title.value; change(); };
ui.caption.oninput = () => { project.panels[selected].text = ui.caption.value; change(); draw(); };
for (const key of ['width', 'height', 'kind', 'zoom', 'duration']) {
  ui[key].oninput = () => {
    const p = project.panels[selected];
    p[key] = key === 'kind' ? ui[key].value : Number(ui[key].value);
    ui.zoomValue.value = T.zoomValue(p.zoom);
    ui.durationValue.value = p.duration + ' ms';
    change(); draw();
  };
}
ui.add.onclick = () => { project.panels.splice(selected + 1, 0, makePanel()); change(); select(selected + 1); };
ui.remove.onclick = () => {
  const p = project.panels[selected];
  if ((p.text || p.image || p.audio) && !confirm(T.confirmRemove(number(selected)))) return;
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
  project = blank(); setDirty(false); select(0); say(T.newOpened);
};
function fileData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(T.readFail));
    reader.readAsDataURL(file);
  });
}
async function work(fn) {
  busy++; buttons();
  try { await fn(); } catch (e) { say(e.message || T.failed); }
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
    if (!formats.includes(file.type.toLowerCase())) throw new Error(type === 'image' ? T.badImage : T.badAudio);
    const data = await fileData(file);
    if (type === 'image') {
      const img = new Image(); img.src = data;
      try { await img.decode(); } catch { throw new Error(T.imageDecode); }
    }
    if (!project.panels.includes(target) || mediaVersion.get(target)[type] !== ticket) return;
    target[type] = data; target[type + 'Name'] = file.name;
    change(); select(selected); say(T.added(file.name));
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

if (ui.imageEmpty) ui.imageEmpty.onclick = () => { if (!playback) ui.imageFile.click(); };

function bindDropZone(el, type) {
  if (!el) return;
  el.ondragover = event => { event.preventDefault(); if (!playback) el.classList.add('is-dragover'); };
  el.ondragleave = event => { if (!el.contains(event.relatedTarget)) el.classList.remove('is-dragover'); };
  el.ondrop = event => {
    event.preventDefault();
    el.classList.remove('is-dragover');
    if (playback) return;
    const file = [...event.dataTransfer.files].find(f => f.type.startsWith(type + '/'));
    if (file) importMedia(file, type);
    else say(type === 'image' ? T.dropImageHere : T.dropAudioHere);
  };
}
bindDropZone(ui.imageDrop, 'image');
bindDropZone(ui.audioDrop, 'audio');

let hoverTile = null;
const clearStageDrag = () => { if (hoverTile) { hoverTile.classList.remove('is-dragover'); hoverTile = null; } };
ui.stage.ondragover = event => {
  event.preventDefault();
  if (playback) return;
  const tile = event.target.closest('.tile');
  if (tile !== hoverTile) {
    clearStageDrag();
    if (tile) { tile.classList.add('is-dragover'); hoverTile = tile; }
  }
};
ui.stage.ondragleave = event => { if (!ui.stage.contains(event.relatedTarget)) clearStageDrag(); };
ui.stage.ondrop = event => {
  event.preventDefault();
  clearStageDrag();
  if (playback) return;
  const tile = event.target.closest('.tile');
  if (tile) select(Number(tile.dataset.index));
  for (const file of event.dataTransfer.files) {
    if (file.type.startsWith('image/')) importMedia(file, 'image');
    else if (file.type.startsWith('audio/')) importMedia(file, 'audio');
    else say(T.dropPanel);
  }
};

ui.open.onclick = () => ui.projectFile.click();
ui.projectFile.onchange = () => {
  const file = ui.projectFile.files[0]; ui.projectFile.value = '';
  if (!file) return;
  work(async () => {
    const next = parseProject(await file.text(), lang);
    if (!allowReplace()) return;
    project = next; setDirty(false); select(0); say(T.opened);
  });
};
function download(text, suffix, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = (project.title.trim().replace(/[\\/:*?"<>|]/g, '-') || T.fileStem) + suffix;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
ui.save.onclick = () => work(async () => {
  download(serializeProject(project), '.cizgiroman.json', 'application/json');
  setDirty(false); say(T.saved);
});
ui.exportBook.onclick = () => work(async () => {
  download(await buildBook(project, { ...T.book, audio: T.audio, readerFail: T.readerFail }), '.html', 'text/html;charset=utf-8');
  say(T.exported);
});
ui.preview.onclick = async () => {
  if (playback) { playback.abort(); return; }
  playback = new AbortController(); ui.listen.pause();
  ui.board.hidden = true;
  draw(); buttons();
  // Odak sayfadan kaçınca da Esc önizlemeyi kessin; oynatıcı yalnız kendi odağını dinler.
  const onEsc = event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); playback.abort(); } };
  document.addEventListener('keydown', onEsc);
  try {
    const result = await readComic(ui.stage, project, {
      from: currentPage, signal: playback.signal, onError: say, messages: T.audio,
      onPage(i, n) { ui.pageNumber.textContent = (i + 1) + ' / ' + n; say(T.previewPage(i + 1)); },
    });
    say(result === 'completed' ? T.previewDone : T.previewStopped);
  } catch (error) { say(error.message); }
  finally {
    document.removeEventListener('keydown', onEsc);
    playback = null; ui.board.hidden = false;
    draw(); buttons(); ui.preview.focus();
  }
};

// Örnek kareler (sessiz): kaynakta yandaki WebP dosyaları okunur, derlemede build.mjs bunları data: adresiyle değiştirir.
// Metinler açılıştaki dilde gelir; sonra dil değişse de proje içeriği olarak kalır.
const SAMPLES = [
  { image: './samples/talim-salonu.webp', imageName: 'talim-salonu.webp', width: 2, kind: 'cap' },
  { image: './samples/sessiz-oda.webp', imageName: 'sessiz-oda.webp', kind: 'think' },
  { image: './samples/mumlu-masa.webp', imageName: 'mumlu-masa.webp', width: 3, kind: 'cap' },
];
async function dataUrl(src) {
  if (src.startsWith('data:')) return src;
  const response = await fetch(src);
  if (!response.ok) throw new Error(src);
  const blob = new Blob([await response.blob()], { type: 'image/webp' });
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result); r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function setLang(next) {
  lang = next; T = STRINGS[lang];
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
  document.documentElement.lang = ui.lang.value = lang;
  applyStrings(document, T);
  select(selected); say('');
}
ui.lang.onchange = () => setLang(ui.lang.value);

async function start() {
  setLang(lang);
  const sample = T.sample;
  setDirty(false); select(0);
  // Yükleme sürerken yeni/açma/düzenleme/kaydetme olduysa örnek ve hatası onun üstüne yazılmaz.
  const mine = loadGen;
  try {
    const panels = await Promise.all(SAMPLES.map(async ({ image, ...rest }, i) =>
      ({ ...makePanel(), ...rest, text: sample.texts[i], image: await dataUrl(image) })));
    if (loadGen !== mine) return;
    project = { version: 1, title: sample.title, panels };
    setDirty(false); select(0);
  } catch { if (loadGen === mine) say(T.sampleFail); }
}
start();
