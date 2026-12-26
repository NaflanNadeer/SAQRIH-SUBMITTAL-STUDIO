"""Merge a generated cover and ordered cleared PDFs without importing annotations."""
import sys
from io import BytesIO
from pypdf import PdfReader, PdfWriter

out = PdfWriter()
count = 0
sources = []
while True:
    length = sys.stdin.buffer.read(4)
    if not length:
        break
    n = int.from_bytes(length, "big")
    if not 0 < n <= 32*1024*1024:
        raise ValueError()
    block = sys.stdin.buffer.read(n)
    if len(block) != n:
        raise ValueError()
    src = PdfReader(BytesIO(block), strict=True)
    sources.append(src)
    count += len(src.pages)
    if count > 600 or not src.pages or src.is_encrypted:
        raise ValueError()
    for page in src.pages:
        out.add_page(page, excluded_keys=['/Annots','/AA','/PresSteps','/Dur','/Trans'])
if len(sources)<2:
    raise ValueError()
result = BytesIO()
out.write(result)
result.seek(0)
if len(PdfReader(result,strict=True).pages)!=count:
    raise ValueError()
sys.stdout.buffer.write(result.getvalue())
