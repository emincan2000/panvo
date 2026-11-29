const defaults = {
  panelIn: 420, bubbleIn: 260, bubbleGap: 350, voiceTimeout: 60000,
  voicedHold: 700, readHold: 1600, perChar: 45, finalHold: 2500,
};

const cssUrl = url => `url("${String(url).replace(/["\\\n\r\f]/g, char => '\\' + char.codePointAt(0).toString(16) + ' ')}")`;

function wait(ms, signal) {
  if (signal.aborted || ms <= 0) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(finish, ms);
    signal.addEventListener('abort', finish, { once: true });
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    }
  });
}

const prefersReducedMotion = doc => Boolean(doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

async function animate(el, scale, duration, easing, signal, reduced = false) {
  if (reduced || signal.aborted || duration <= 0 || typeof el.animate !== 'function') return;
  const animation = el.animate([
    { opacity: 0, transform: `scale(${scale})` },
    { opacity: 1, transform: 'none' },
  ], { duration, easing });
  try {
    await wait(duration, signal);
  } finally {
    animation.cancel();
  }
}

function imageSize(doc, url, signal) {
  if (!url || signal?.aborted) return Promise.resolve(null);
  return new Promise(resolve => {
    const img = doc.createElement('img');
    const finish = () => {
      img.onload = img.onerror = null;
      signal?.removeEventListener('abort', abort);
      resolve(img.naturalWidth ? [img.naturalWidth, img.naturalHeight] : null);
    };
    const abort = () => {
      finish();
      img.removeAttribute('src');
    };
    img.onload = img.onerror = finish;
    signal?.addEventListener('abort', abort, { once: true });
    img.src = url;
  });
}

export async function pinBg(el, url, size = 'cover', pos = '50% 50%', signal) {
  const percent = '(-?\\d+(?:\\.\\d+)?)%';
  const byHeight = new RegExp(`^auto ${percent}$`).exec(size);
  const byWidth = new RegExp(`^${percent} auto$`).exec(size);
  const position = new RegExp(`^${percent} ${percent}$`).exec(pos === 'center' ? '50% 50%' : pos);
  if (!position || (size !== 'cover' && size !== 'contain' && !byHeight && !byWidth)) return null;
  const natural = await imageSize(el.ownerDocument, url, signal);
  const width = el.clientWidth;
  const height = el.clientHeight;
  if (signal?.aborted || !natural || !width || !height) return null;
  const [nw, nh] = natural;
  let scale = Math.max(width / nw, height / nh);
  if (byHeight) scale = height * Number(byHeight[1]) / 100 / nh;
  else if (byWidth) scale = width * Number(byWidth[1]) / 100 / nw;
  else if (size === 'contain') scale = Math.min(width / nw, height / nh);
  const bw = nw * scale;
  const bh = nh * scale;
  const ox = (width - bw) * Number(position[1]) / 100;
  const oy = (height - bh) * Number(position[2]) / 100;
  const previousTransition = el.style.transition;
  el.style.transition = 'none';
  el.style.backgroundSize = `${bw}px ${bh}px`;
  el.style.backgroundPosition = `${ox}px ${oy}px`;
  void el.offsetWidth;
  el.style.transition = previousTransition;
  return { el, ox, oy, room: { l: -ox, t: -oy, r: bw + ox - width, b: bh + oy - height } };
}

export function focusPanel(page, panel, growth = 46) {
  page.classList.toggle('focus', !!panel);
  const width = page.clientWidth;
  const height = page.clientHeight;
  for (const el of page.querySelectorAll(':scope > .cm-panel')) {
    const active = el === panel;
    el.classList.toggle('cm-on', active);
    const fit = el._fit;
    if (!fit) continue;
    el._box ||= {
      l: el.offsetLeft, t: el.offsetTop,
      r: width - el.offsetLeft - el.offsetWidth, b: height - el.offsetTop - el.offsetHeight,
    };
    const grow = edge => active ? Math.max(0, Math.min(growth, fit.room[edge], el._box[edge] + 18)) : 0;
    const left = grow('l');
    const top = grow('t');
    el.style.margin = `${-top}px ${-grow('r')}px ${-grow('b')}px ${-left}px`;
    fit.el.style.backgroundPosition = `${fit.ox + left}px ${fit.oy + top}px`;
  }
}

async function playVoice(bubble, speak, stopVoice, timeout, signal) {
  if (!speak || signal.aborted) return false;
  const voice = new AbortController();
  let settled = false;
  let timer;
  let onAbort;
  const stop = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (onAbort) signal.removeEventListener('abort', onAbort);
    voice.abort();
    stopVoice?.();
  };
  let speech;
  try {
    speech = speak(bubble, voice.signal);
  } catch {
    return false;
  }
  if (!speech || typeof speech.then !== 'function') {
    if (signal.aborted) stop();
    return !signal.aborted && Boolean(speech);
  }
  if (signal.aborted) {
    stop();
    return false;
  }
  return new Promise(resolve => {
    onAbort = () => {
      stop();
      resolve(false);
    };
    if (Number.isFinite(timeout)) timer = setTimeout(onAbort, timeout);
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(speech).then(
      value => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
        resolve(Boolean(value));
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
        resolve(false);
      },
    );
  });
}

export async function playComicPage(container, panels, { signal, speak, stopVoice, onPanel, onExit, timings } = {}) {
  if (signal?.aborted) return 'skipped';
  const doc = container.ownerDocument;
  const reduced = prefersReducedMotion(doc);
  const time = { ...defaults, ...timings };
  const page = doc.createElement('div');
  page.className = 'cm-page cm-player';
  page.tabIndex = 0;
  const previousFocus = doc.activeElement;
  const playback = new AbortController();
  let step;
  let result;
  const skip = () => {
    playback.abort();
    step?.abort();
  };
  const advance = () => step?.abort();
  const onPointerDown = event => {
    if (event.button > 0) return;
    advance();
  };
  const onKey = event => {
    if (!['Enter', ' ', 'ArrowRight', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (event.key === 'Escape') skip();
    else advance();
  };
  page.addEventListener('pointerdown', onPointerDown);
  page.addEventListener('keydown', onKey);
  signal?.addEventListener('abort', skip, { once: true });
  try {
    container.append(page);
    page.focus({ preventScroll: true });
    for (const panel of panels) {
      if (playback.signal.aborted) return (result = 'skipped');
      step = new AbortController();
      const el = doc.createElement('div');
      el.className = panel.cls ? `cm-panel ${panel.cls}` : 'cm-panel';
      el.style.gridArea = panel.area || '';
      if (reduced) el.style.transition = 'none';
      // Authored zoom moves the artwork inside its frame. Speech bubbles stay still.
      const art = panel.zoom == null ? el : doc.createElement('div');
      if (art !== el) {
        art.className = 'cm-art';
        el.append(art);
      }
      art.style.backgroundImage = panel.bg || (panel.image ? cssUrl(panel.image) : '');
      art.style.backgroundSize = panel.size || 'cover';
      art.style.backgroundPosition = panel.pos || 'center';
      if (panel.overlay) {
        const overlay = doc.createElement('div');
        overlay.className = 'cm-overlay';
        overlay.style.backgroundImage = cssUrl(panel.overlay);
        el.append(overlay);
      }
      page.append(el);
      const bgUrl = /^url\(\s*(?:"([^"]+)"|'([^']+)'|([^)]*?))\s*\)/.exec(panel.bg || '');
      if (art === el) el._fit = await pinBg(el, bgUrl?.[1] || bgUrl?.[2] || bgUrl?.[3] || panel.image, panel.size, panel.pos, step.signal);
      if (!step.signal.aborted) {
        focusPanel(page, el);
        onPanel?.(panel);
        if (art === el) {
          await animate(el, 1.06, time.panelIn, 'ease-out', step.signal, reduced);
        } else {
          const zoom = Number.isFinite(panel.zoom) ? Math.max(0, panel.zoom) : 0;
          const duration = Number.isFinite(panel.duration) ? Math.max(0, panel.duration) : time.panelIn;
          if (zoom > 0) art.style.transform = `scale(${1 + zoom / 100})`;
          if (!reduced && duration > 0 && zoom > 0 && typeof art.animate === 'function') {
            const motion = art.animate(
              [{ transform: 'scale(1)' }, { transform: art.style.transform }],
              { duration, easing: 'ease-out' },
            );
            try { await wait(duration, step.signal); }
            finally { motion.cancel(); }
          }
        }
      }
      let chars = 0;
      let voiced = false;
      for (const bubble of panel.bubbles || []) {
        if (playback.signal.aborted) return (result = 'skipped');
        const text = bubble.text ?? '';
        const hasText = text.trim().length > 0;
        const label = hasText ? doc.createElement('div') : null;
        if (label) {
          label.className = `cm-b ${bubble.kind || 'say'}${bubble.tail ? ' t-' + bubble.tail : ''}`;
          label.style.left = `${bubble.x ?? 5}%`;
          label.style.top = `${bubble.y ?? 5}%`;
          label.textContent = text;
          el.append(label);
        }
        if (step.signal.aborted) continue;
        const [didSpeak] = await Promise.all([
          playVoice(bubble, speak, stopVoice, time.voiceTimeout, step.signal),
          label && animate(label, .6, time.bubbleIn, 'cubic-bezier(.3,1.6,.6,1)', step.signal, reduced),
        ]);
        if (didSpeak) voiced = true;
        else if (hasText) chars += text.length;
        await wait(time.bubbleGap, step.signal);
      }
      await wait(voiced && !chars ? time.voicedHold : time.readHold + chars * time.perChar, step.signal);
    }
    if (playback.signal.aborted) return (result = 'skipped');
    step = new AbortController();
    focusPanel(page, null);
    await wait(time.finalHold, step.signal);
    return (result = playback.signal.aborted ? 'skipped' : 'completed');
  } finally {
    skip();
    page.removeEventListener('pointerdown', onPointerDown);
    page.removeEventListener('keydown', onKey);
    signal?.removeEventListener('abort', skip);
    try {
      if (result) await onExit?.(result);
    } finally {
      const restoreFocus = page.contains(doc.activeElement);
      page.remove();
      if (restoreFocus && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    }
  }
}
