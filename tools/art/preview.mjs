import fs from 'node:fs';

const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const title = (n) => (n === '21-extra' ? 'Урок 21 · дополнение' : 'Урок ' + n);

// Автономная галерея для вычитки. Не копируется в приложение и не требует сервера.
export function preview(svg, entries) {
  const options = [...new Set(entries.map((row) => row.lesson))].map(
    (n) => `<option value="${n}">${title(n)}</option>`,
  );
  const cards = entries.map(
    ({ lesson, id, word, translation }) => `
    <article data-lesson="${lesson}">
      <small>${title(lesson)} · № ${id.split('-').at(-1)}</small>
      <svg viewBox="0 0 180 100" aria-hidden="true"><use href="#${id}"/></svg>
      <h2 lang="xal">${escape(word)}</h2>
      <div>${escape(translation)}</div>
    </article>`,
  );
  const html = `<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Хальмг book · Иллюстрации</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1480px;padding:0 4vw 40px;color:#21302d;background:#f8f6f0;font:16px/1.45 system-ui}
h1,h2{font-family:Georgia,serif;line-height:1.15}h1{font-size:clamp(25px,4vw,40px);margin:26px 0 12px}h1 i{color:#a03928;font-weight:400}
h2{font-size:24px;color:#19574b;margin:10px 0 5px}nav{background:#f8f6f0;position:sticky;top:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 0 18px;z-index:1}
input,select,article{border:1px solid #e6dece;border-radius:12px;background:#fffefa;padding:12px}
input,select{min-width:0;font:inherit;color:inherit}input{flex:1;min-width:145px}select{max-width:46%}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(224px,100%),1fr));gap:12px}
article{overflow-wrap:anywhere;max-width:480px;padding:16px}article svg{margin:12px auto 0;display:block;width:100%;height:115px}
small,output{color:#716455;font-size:14px}
@media(max-width:550px){main{grid-template-columns:1fr 1fr;gap:6px}article{padding:9px;font-size:14px}article svg{height:74px}h2{font-size:20px}small{font-size:11px}}
</style>
<body><div style="width:0;height:0;overflow:hidden">${svg}</div>
<h1>Хальмг <i>book</i> · Иллюстрации</h1>
<nav><select aria-label="Урок"><option value="">Все уроки</option>${options.join('')}</select>
<input type="search" aria-label="Поиск" placeholder="Слово или перевод"><output></output></nav>
<main>${cards.join('')}</main>
<script>
const input=document.querySelector('input'), select=document.querySelector('select');
const items=[...document.querySelectorAll('article')].map(el=>[el,el.querySelector('h2').textContent.toLowerCase()+' '+el.querySelector('div').textContent.toLowerCase()]);
function filter(){
  let count=0;
  const q=input.value.trim().toLowerCase();
  for(const [el,text] of items){
    el.hidden=!!(select.value&&el.dataset.lesson!==select.value)||!text.includes(q);
    if(!el.hidden) count++;
  }
  document.querySelector('output').textContent=count+' из '+items.length;
  window.scrollTo(0,0);
}
input.oninput=select.onchange=filter;filter();
</script></body></html>`;
  fs.mkdirSync('.local', { recursive: true });
  fs.writeFileSync('.local/cards.html', html);
  console.log('Галерея сохранена в .local/cards.html');
}
