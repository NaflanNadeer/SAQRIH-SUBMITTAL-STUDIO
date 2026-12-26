"""Bounded admission checks only. Never render or execute document content."""
import sys
from io import BytesIO
from zipfile import ZipFile
from defusedxml import ElementTree
from pypdf import PdfReader
from pypdf.generic import IndirectObject


def require(ok):
    if not ok:
        raise ValueError()


def pdf(data):
    require(data.startswith(b'%PDF-') and data.rstrip().endswith(b'%%EOF'))
    doc = PdfReader(BytesIO(data), strict=True)
    require(not doc.is_encrypted and 1 <= len(doc.pages) <= 300)
    pending, seen = [doc.trailer], set()
    forbidden = {'/JS','/JavaScript','/OpenAction','/AA','/Launch','/EmbeddedFiles',
                 '/EmbeddedFile','/RichMedia','/SubmitForm','/GoToR','/XFA','/URI',
                 '/AcroForm','/Filespec','/ImportData','/Movie','/Sound','/EF'}
    while pending:
        item = pending.pop()
        if isinstance(item, IndirectObject):
            key = (item.idnum, item.generation)
            if key in seen:
                continue
            seen.add(key)
            require(len(seen) <= 50000)
            item = item.get_object()
        if isinstance(item, dict):
            require(not forbidden.intersection(item))
            if item.get('/Subtype') == '/Image':
                require(0 < int(item['/Width']) * int(item['/Height']) <= 25000000)
            pending.extend(item.values())
        elif isinstance(item, list):
            pending.extend(item)
        elif isinstance(item, str):
            require(item not in forbidden)


def office(data, ext):
    main, root, mime = {
        'docx': ('word/document.xml','document','wordprocessingml.document'),
        'xlsx': ('xl/workbook.xml','workbook','spreadsheetml.sheet')
    }[ext]
    require(data.startswith(b'PK\x03\x04'))
    with ZipFile(BytesIO(data)) as z:
        files = z.infolist()
        require(len(files) <= 2000 and sum(f.file_size for f in files) <= 64*1024**2)
        names = {f.filename.lower() for f in files}
        require(len(names) == len(files) and {'[content_types].xml','_rels/.rels',main} <= names)
        cells = 0
        declared = False
        for f in files:
            path = f.filename.lower()
            require(not path.startswith('/') and '\\' not in path and '..' not in path.split('/'))
            require(not f.flag_bits & 1 and f.file_size <= 200*max(1,f.compress_size))
            require(not any(k in path for k in ('activex','embeddings','externallinks','macrosheets','vbaproject')))
            if f.is_dir():
                continue
            raw = z.read(f)
            if path.endswith(('.png','.jpg','.jpeg')):
                require(raw.startswith((b'\x89PNG\r\n\x1a\n', b'\xff\xd8\xff')))
                continue
            require(path.endswith(('.xml','.rels')))
            tree = ElementTree.fromstring(raw, forbid_dtd=True)
            if path == main:
                require(tree.tag.endswith('}'+root))
            for e in tree.iter():
                tag = e.tag.split('}')[-1]
                if path == '[content_types].xml' and e.get('PartName') == '/'+main:
                    declared = e.get('ContentType') == 'application/vnd.openxmlformats-officedocument.'+mime+'.main+xml'
                require(e.get('TargetMode','').lower() != 'external')
                require(not any(s in e.get('ContentType','').lower() for s in ('macroenabled','vba','oleobject')))
                require(tag not in ('altChunk','oleObject','externalReference','instrText','fldSimple'))
                if tag == 'c':
                    cells += 1
                    require(cells <= 250000)
        require(declared)


try:
    content = sys.stdin.buffer.read(10*1024**2+1)
    require(0 < len(content) <= 10*1024**2)
    if sys.argv[1] == 'pdf':
        pdf(content)
    else:
        office(content, sys.argv[1])
except Exception:
    sys.exit(3)
print('valid')
