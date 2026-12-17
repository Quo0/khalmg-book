import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = file=>JSON.parse(fs.readFileSync(file,'utf8'));
const sections=read('content/pkkya-1/sections.json');
assert.deepEqual(sections.flatMap(s=>Array.from({length:s.end-s.start+1},(_,i)=>s.start+i)),Array.from({length:329},(_,i)=>i+1));
assert.equal(sections.filter(s=>s.lesson).length,25);
assert.equal(sections.find(s=>s.lesson===7).grammar,80);
assert.equal(sections.find(s=>s.lesson===13).grammar,137);
const rows=read('content/pkkya-1/rows.json');
const counts=sections.filter(s=>s.lesson).map(s=>rows.filter(r=>r.page>=s.vocab&&r.page<=s.vocabEnd).reduce((n,r)=>n+r.rows.length-1,0));
assert.deepEqual(counts,[38,45,46,45,53,53,50,52,53,47,53,50,54,46,51,42,53,51,51,48,46,51,42,47,45]);
for(const r of rows)assert.ok(r.rows.every((y,i)=>i===0||y-r.rows[i-1]>24));
const words=read('content/pkkya-1/01.json');
assert.equal(words.length,38);
assert.equal(words[35][0],'көвүн');
for(const [x,ipa,pos,ru] of words){
assert.match(x,/^[а-яёәөүһҗң]+$/u);
assert.ok(ipa&&pos&&ru);
}
for (const s of sections) {
 const file = '.local/book/'+s.id+'.pdf';
 if(fs.existsSync('.local/book')) assert.ok(fs.statSync(file).size>500);
}
console.log('329 страниц, 25 уроков и 38 слов проверены');
