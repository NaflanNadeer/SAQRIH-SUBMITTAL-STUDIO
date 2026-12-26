"""Read-only native text extraction. Never evaluate workbook formulas."""
from io import BytesIO
from zipfile import ZipFile
import sys
import json
from defusedxml import ElementTree as xml
from pypdf import PdfReader

def text(node):
    return ''.join(
        t.text or '' for t in node.iter() if t.tag.endswith('}t'))

def recognize(image):
    # Sparse scans can lose isolated RTL lines during automatic page segmentation.
    import tesserocr
    from PIL import ImageOps
    gray = image.convert("L")
    ink = ImageOps.invert(gray).point(lambda x: 255 if x > 128 else 0)
    bands = []
    for y, active in enumerate(ink.getprojection()[1]):
        if active:
            if not bands or y - bands[-1][1] > 10:
                bands.append([y,y])
            else:
                bands[-1][1] = y
    if 0 < len(bands) <= 20 and all(12 <= b-a <= 240 for a,b in bands):
        lines = []
        with tesserocr.PyTessBaseAPI(path='/models',lang='eng+ara',psm=13) as api:
            for top,bottom in bands:
                area = (0,top,gray.width,bottom+1)
                box = ink.crop(area).getbbox()
                line = gray.crop(area).crop(box)
                api.SetImage(ImageOps.expand(line, border=10, fill=255))
                lines.append(api.GetUTF8Text().strip())
        return '\n'.join(lines)
    with tesserocr.PyTessBaseAPI(path='/models',lang='eng+ara') as api:
        api.SetImage(gray)
        return api.GetUTF8Text()

def extract(data, fmt):
    if fmt == 'pdf':
        rendered = None
        for page, src in enumerate(PdfReader(data, strict=True).pages, 1):
            native = src.extract_text()
            if native.strip():
                yield [f'PDF {page}',native]
                continue
            import pypdfium2
            import tesserocr
            if rendered is None:
                rendered = pypdfium2.PdfDocument(data.getvalue())
            canvas = rendered[page-1]
            width, height = canvas.get_size()
            if not 0 < width <= 4000 or not 0 < height <= 4000 or width * height * 9 > 20000000:
                raise ValueError()
            bitmap = canvas.render(scale=3)
            yield [f'PDF {page} · OCR',recognize(bitmap.to_pil())]
            bitmap.close()
            canvas.close()
        return
    with ZipFile(data) as archive:
        def read(path):
            return xml.fromstring(archive.read(path), forbid_dtd=True)
        if fmt == 'docx':
            for index, para in enumerate(read('word/document.xml').findall('.//{*}p'), 1):
                value = text(para)
                if value.strip():
                    yield [f'word/document.xml#p{index}',value]
            return
        strings = []
        if 'xl/sharedStrings.xml' in archive.namelist():
            strings = [text(si) for si in read('xl/sharedStrings.xml')]
        for path in sorted(archive.namelist()):
            if not path.startswith('xl/worksheets/sheet') or not path.endswith('.xml'):
                continue
            for row in read(path).findall('.//{*}row'):
                cells = {}
                for cell in row.findall('{*}c'):
                    value = cell.findtext('{*}v','')
                    if cell.find('{*}f') is not None or cell.get('t') == 'e':
                        value = None
                    elif cell.get('t') == 's':
                        value = strings[int(value)]
                    elif cell.get('t') == 'inlineStr':
                        value = text(cell)
                    key = cell.attrib['r']
                    if key in cells:
                        raise ValueError()
                    cells[key] = value
                yield [path+'#'+row.attrib['r'],json.dumps(cells,ensure_ascii=False)]

if __name__ == '__main__':
    content = sys.stdin.buffer.read(10485761)
    if len(content)>10485760:
        sys.exit(3)
    rows = list(extract(BytesIO(content),sys.argv[1]))
    payload = json.dumps(rows,ensure_ascii=False).encode()
    if len(payload)>4000000 or len(rows)>10000:
        sys.exit(3)
    sys.stdout.buffer.write(payload)
