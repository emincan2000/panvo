function asModule(source) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([source], { type: 'text/javascript' }));
  });
}

async function load(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Okuyucu dosyası yüklenemedi.');
  return r.text();
}
const json = value => JSON.stringify(value).replaceAll('<', '\\u003c');

export async function buildBook(project) {
  const data = json(project); // tıklama anı: okuyucu dosyaları beklenirken yapılan düzenlemeler kitaba girmez
  const source = JSON.parse(document.querySelector('#modules').textContent).imports;
  const imports = {};
  for (const name of ['motor/project', 'motor/player', 'motor/reader']) {
    imports[name] = source[name].startsWith('data:') ? source[name] : await asModule(await load(source[name]));
  }
  const styles = await Promise.all(['playerStyle', 'readerStyle', 'editorStyle'].map(id => {
    const el = document.getElementById(id);
    return el.tagName === 'STYLE' ? el.textContent : load(el.href);
  }));
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Çizgi roman</title><style>
  ${styles.join('\n')}
  *{box-sizing:border-box}body{background:#18151b;color:#f8eee0;font:1rem system-ui;margin:auto;max-width:1280px;padding:2vw}header{display:flex;align-items:center;justify-content:space-between}h1{font:600 clamp(22px,3vw,42px) Georgia,serif;overflow-wrap:anywhere}button{font:inherit;color:inherit;background:#42303b;padding:.6em 1.3em;border:1px solid #c99185;border-radius:6px;cursor:pointer}main{position:relative;background:#252027;aspect-ratio:16/9;overflow:hidden}p{color:#d4c5c3}</style>
  <header><h1></h1><button>Oku</button></header><main id="stage" class="reading-stage" aria-label="Çizgi roman"></main><p role="status">Kareye dokunarak veya sağ okla ilerleyebilirsin.</p>
  <script type="application/json" id="project">${data}</script><script type="importmap">${json({imports})}</script>
  <script type="module">
  import {readComic} from 'motor/reader';
  const project=JSON.parse(document.getElementById('project').textContent);
  document.title=document.querySelector('h1').textContent=project.title;
  const button=document.querySelector('button'), status=document.querySelector('p');
  let controller;
  button.onclick=async()=>{
    if(controller){controller.abort();return}
    controller=new AbortController();button.textContent='Durdur';
    const onEsc=e=>{if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();controller.abort()}};document.addEventListener('keydown',onEsc);
    try{
      const result=await readComic(document.querySelector('main'),project,{signal:controller.signal,onPage:(i,n)=>status.textContent=(i+1)+' / '+n,onError:s=>status.textContent=s});
      status.textContent=result==='completed'?'Son':'Durduruldu';
    }finally{document.removeEventListener('keydown',onEsc);controller=null;button.textContent='Yeniden oku'}
  };
  </script></html>`;
}
