import { playComicPage } from 'motor/player';
import { layoutPages } from 'motor/project';

// 1-sample silent PCM WAV to bless a reused Audio element during the user's play gesture on mobile browsers.
const SILENT_AUDIO = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
const LOAD_TIMEOUT = 5000;
const MESSAGES = {
  blocked: 'The browser blocked automatic sound; tap the page to turn sound on.',
  failed: 'This sound cannot be played in this browser.',
};

function createVoicePlayer(stage, signal, onError, messages) {
  const audio = new Audio();
  audio.preload = 'auto';
  let playToken = 0;
  let unlocked = false;
  let active = false;

  const reset = () => {
    audio.onended = audio.onerror = audio.onloadedmetadata = audio.onplaying = null;
    audio.pause();
    audio.muted = false;
    audio.removeAttribute('src');
    audio.load();
  };

  const prime = () => {
    if (unlocked || active || signal?.aborted) return;
    const token = ++playToken;
    audio.muted = true;
    audio.src = SILENT_AUDIO;
    const attempt = audio.play();
    if (!attempt || typeof attempt.then !== 'function') {
      unlocked = true;
      return;
    }
    attempt.then(
      () => {
        unlocked = true;
        if (token === playToken && !active) reset();
      },
      () => {
        if (token === playToken && !active) {
          audio.muted = false;
          audio.removeAttribute('src');
        }
      },
    );
  };

  const onGesture = () => {
    if (!unlocked && !active) prime();
  };

  prime();
  stage?.addEventListener?.('pointerdown', onGesture, { capture: true });

  const speak = (bubble, turnSignal) => {
    if (!bubble.audio || turnSignal.aborted) return false;
    return new Promise(resolve => {
      const token = ++playToken;
      active = true;
      let settled = false;
      let loadTimer;
      const finish = played => {
        if (settled) return;
        settled = true;
        clearTimeout(loadTimer);
        turnSignal.removeEventListener('abort', abort);
        if (token === playToken) {
          active = false;
          reset();
        }
        resolve(played);
      };
      const abort = () => finish(false);
      const failed = err => {
        if (settled || token !== playToken) return;
        if (turnSignal.aborted || err?.name === 'AbortError') {
          finish(false);
          return;
        }
        if (err?.name === 'NotAllowedError') {
          unlocked = false;
          onError?.(messages.blocked);
        } else {
          onError?.(messages.failed);
        }
        finish(false);
      };
      const onReady = () => {
        if (token === playToken) clearTimeout(loadTimer);
      };
      audio.onended = () => { if (token === playToken) finish(true); };
      audio.onerror = () => failed();
      audio.onloadedmetadata = onReady;
      audio.onplaying = () => { unlocked = true; onReady(); };
      turnSignal.addEventListener('abort', abort, { once: true });
      loadTimer = setTimeout(() => {
        if (!settled && token === playToken && audio.readyState < 1) failed();
      }, LOAD_TIMEOUT);
      audio.muted = false;
      audio.src = bubble.audio;
      const attempt = audio.play();
      if (attempt && typeof attempt.then === 'function') {
        attempt.then(() => { if (token === playToken) unlocked = true; }, failed);
      }
    });
  };

  const stop = () => {
    if (!active) return;
    playToken++;
    active = false;
    reset();
  };

  const dispose = () => {
    playToken++;
    active = false;
    stage?.removeEventListener?.('pointerdown', onGesture, { capture: true });
    reset();
  };

  return { speak, stop, dispose };
}

export async function readComic(stage, project, { signal, onPage, onError, from = 0, timings, messages = MESSAGES } = {}) {
  if (signal?.aborted) return 'skipped';
  const pages = layoutPages(project.panels);
  const start = Math.max(0, from | 0);
  const hasAudio = pages.slice(start).some(page => page.some(({ index }) => Boolean(project.panels[index]?.audio)));
  const voice = hasAudio ? createVoicePlayer(stage, signal, onError, messages) : null;
  try {
    for (let i = start; i < pages.length; i++) {
      if (signal?.aborted) return 'skipped';
      onPage?.(i, pages.length);
      const panels = pages[i].map(({ index, area }) => {
        const p = project.panels[index];
        const hasText = typeof p.text === 'string' && p.text.trim().length > 0;
        const hasClip = Boolean(p.audio);
        return {
          area, image: p.image, duration: p.duration, zoom: p.zoom,
          bubbles: hasText || hasClip ? [{ text: hasText ? p.text : '', audio: p.audio, kind: p.kind, x: 5, y: 6, tail: 'l' }] : [],
        };
      });
      const result = await playComicPage(stage, panels, {
        signal,
        speak: voice?.speak,
        stopVoice: voice?.stop,
        timings: { voiceTimeout: Infinity, ...timings },
      });
      if (result === 'skipped') return result;
    }
    return 'completed';
  } finally {
    voice?.dispose();
  }
}
