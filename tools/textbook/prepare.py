# /// script
# requires-python = ">=3.11"
# dependencies = ["pypdf==7.4.1", "pypdfium2>=5,<6", "pillow>=12"]
# ///
"""Split the known edition, verifying every page against the source."""
from pathlib import Path
import hashlib, json
from pypdf import PdfReader, PdfWriter
import pypdfium2 as pdfium

ROOT = Path(__file__).resolve().parents[2]
src = ROOT / 'ПККЯ часть 1.pdf'
dest = ROOT / '.local/book'
dest.mkdir(exist_ok=True, parents=True)
if hashlib.sha256(src.read_bytes()).hexdigest() != '9826681d92ce6b4a2400c9628900b5835f4140a08a5626f68ae5d6de3bc28d67':
    raise ValueError('This edition has not been mapped. Check page numbers before importing.')
sections = json.loads((ROOT / 'content/pkkya-1/sections.json').read_text('utf8'))
reader = PdfReader(src)
assert len(reader.pages) == 329
original = pdfium.PdfDocument(src)
def thumbnail(doc, index):
    page = doc[index]
    try:
        return page.render(scale=0.28).to_pil().convert('L').tobytes()
    finally:
        page.close()

hashes = {}
position = 1
for s in sections:
    assert position == s['start']
    path = dest / (s['id'] + '.pdf')
    writer = PdfWriter()
    writer.append(reader, (position-1, s['end']))
    writer.write(path)
    writer.close()
    with pdfium.PdfDocument(path) as part:
        assert len(part) == s['end']-position+1
        for index in range(len(part)):
            assert thumbnail(part,index) == thumbnail(original,position-1), position
            position += 1
    hashes[s['id']] = hashlib.sha256(path.read_bytes()).hexdigest()
assert position == 330
(dest / 'checksums.json').write_text(json.dumps(hashes,indent=2))
print(f'Verified {position-1} pages in {len(hashes)} PDFs.')
