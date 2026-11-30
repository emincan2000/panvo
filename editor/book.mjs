function asModule(source) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([source], { type: 'text/javascript' }));
  });
}

async function load(url, fail) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(fail);
  return r.text();
}
const json = value => JSON.stringify(value).replaceAll('<', '\\u003c');

// T: the reader strings of the chosen language (STRINGS[lang].book plus audio and readerFail).
export async function buildBook(project, T) {
  const data = json(project); // tıklama anı: okuyucu dosyaları beklenirken yapılan düzenlemeler kitaba girmez
  const source = JSON.parse(document.querySelector('#modules').textContent).imports;
  const imports = {};
  for (const name of ['motor/project', 'motor/player', 'motor/reader']) {
    imports[name] = source[name].startsWith('data:') ? source[name] : await asModule(await load(source[name], T.readerFail));
  }
  const styles = await Promise.all(['playerStyle', 'readerStyle', 'editorStyle'].map(id => {
    const el = document.getElementById(id);
    return el.tagName === 'STYLE' ? el.textContent : load(el.href, T.readerFail);
  }));
  const licenseEl = document.getElementById('license');
  const license = licenseEl.tagName === 'SCRIPT' ? licenseEl.textContent : await load(licenseEl.href, T.readerFail);
  // Lisansın 1. maddesi: üründe kullanılınca bu atıf belgede yer almalı.
  const credit = license.match(/^\s*(Portions Copyright .+)$/m)[1];
  const text = s => s.replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  return `<!doctype html><html lang="${T.lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Panvo</title><script type="text/plain" id="license">${license}</script><style>
  ${styles.join('\n')}
  *,*::before,*::after{box-sizing:border-box}
  html{background:#111318;color:#f3ede4}
  body{min-height:100dvh;display:grid;align-content:center;gap:clamp(.75rem,2vw,1.25rem);background:radial-gradient(ellipse at 50% 0%,#222633 0%,#111318 68%);color:#f3ede4;font:15px/1.45 ui-sans-serif,system-ui,-apple-system,sans-serif;margin:auto;max-width:1240px;padding:clamp(.85rem,2.4vw,2rem)}
  header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.75rem 1.25rem;padding:0;border:0;background:transparent}
  h1{margin:0;font:700 clamp(1.35rem,3vw,2.15rem)/1.15 "Iowan Old Style","Palatino Linotype",Georgia,serif;letter-spacing:-.02em;color:#f7f1e6;overflow-wrap:anywhere}
  button{font:600 .95rem/1.2 inherit;color:#1b110d;background:#f27656;padding:.62rem 1.3rem;border:1px solid #ff977c;border-radius:9px;cursor:pointer;box-shadow:0 6px 18px rgba(242,118,86,.24);transition:background .15s,transform .12s}
  button:hover{background:#ff8c6e}
  button:active{transform:translateY(1px)}
  button:focus-visible{outline:2px solid #ffb19b;outline-offset:3px}
  main{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:4px;background:linear-gradient(155deg,#faf3e5,#ede2cb);box-shadow:0 22px 60px rgba(0,0,0,.62),0 0 0 1px rgba(255,248,236,.14)}
  p{margin:0;color:#b8bcc8;font-size:.92rem;font-variant-numeric:tabular-nums}
  footer{color:#868b98;font-size:.78rem;text-align:center;overflow-wrap:anywhere}
  </style>
  <header><h1></h1><button type="button">${text(T.read)}</button></header><main id="stage" class="reading-stage" aria-label="${text(T.comic)}"></main><p role="status">${text(T.hint)}</p><footer><small>${text(T.made)} ${text(T.license)} ${credit}</small></footer>
  <script type="application/json" id="project">${data}</script><script type="application/json" id="strings">${json(T)}</script><script type="importmap">${json({imports})}</script>
  <script type="module">
  import {readComic} from 'motor/reader';
  const project=JSON.parse(document.getElementById('project').textContent), T=JSON.parse(document.getElementById('strings').textContent);
  document.title=document.querySelector('h1').textContent=project.title;
  const button=document.querySelector('button'), status=document.querySelector('p');
  let controller;
  button.onclick=async()=>{
    if(controller){controller.abort();return}
    controller=new AbortController();button.textContent=T.stop;
    const onEsc=e=>{if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();controller.abort()}};document.addEventListener('keydown',onEsc);
    try{
      const result=await readComic(document.querySelector('main'),project,{signal:controller.signal,messages:T.audio,onPage:(i,n)=>status.textContent=(i+1)+' / '+n,onError:s=>status.textContent=s});
      status.textContent=result==='completed'?T.end:T.stopped;
    }finally{document.removeEventListener('keydown',onEsc);controller=null;button.textContent=T.again}
  };
  </script></html>`;
}
