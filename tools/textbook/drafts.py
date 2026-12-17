"""Build PRIVATE draft tables from Windows OCR. Never promote OCR directly."""
from pathlib import Path
from collections import defaultdict
from difflib import SequenceMatcher
import json
import re

root = Path(__file__).resolve().parents[2]
dest = root / '.local/drafts'
dest.mkdir(exist_ok=True, parents=True)
content = root / 'content/pkkya-1'
sections = json.loads((content / 'sections.json').read_text('utf8'))
mapping = json.loads((content / 'rows.json').read_text('utf8'))

def load(name):
    words = defaultdict(list)
    for line in (root / '.local' / name).read_text('utf-8-sig').splitlines():
        p, x, y, w, h, word = line.split(' ',5)
        words[int(p)-1].append((int(x),int(y)+int(h)//2,word))
    return words

def collect(words, start, end, bounds):
    cols = []
    for left,right in zip(bounds, bounds[1:]):
        inside = [(x,y,t) for x,y,t in words if start<=y<end and left<=x<right]
        inside.sort(key=lambda t: ((t[1]-start)//34,t[0]))
        cols.append(' '.join(t for _,_,t in inside))
    return cols

def save(name, value):
    (dest / name).write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf8')

dictionary = defaultdict(list)
for page, words in load('dict.txt').items():
    for x,y,t in words:
        if x<1190 or not t.isdigit() or not 1<=int(t)<=25 or y>1860:
            continue
        parts = collect(words,y-14,y+17,[195,361,589,799,1190])
        dictionary[int(t)].append({'page':page,'raw':parts})
save('dictionary.json',dictionary)
ocr=load('ocr.txt')
decks=defaultdict(list)
for row in mapping:
    page=row['page']
    n=next(s['lesson'] for s in sections if s['start']<=page+1<=s['end'])
    for start,end in zip(row['rows'],row['rows'][1:]):
        raw=collect(ocr[page],start,end,[185,row['word'],row['translation'],1350])
        word=re.sub(r'^\S{1,3}[.,]\s*','',raw[0])
        def similarity(entry):
            return SequenceMatcher(None,word.lower(),entry['raw'][0].lower()).ratio() + SequenceMatcher(None,raw[-1],entry['raw'][-1]).ratio()
        candidate=max(dictionary[n],key=similarity,default=None)
        decks[n].append({'id':f'p1-{n}-{len(decks[n])+1}', 'page':page,
                         'draft':raw,'dictionaryCandidate':candidate,'reviewed':False})
for n,deck in decks.items():
    save(f'{n:02}.json',deck)
print('Draft rows:',sum(map(len,decks.values())),'Dictionary candidates:',sum(map(len,dictionary.values())))
