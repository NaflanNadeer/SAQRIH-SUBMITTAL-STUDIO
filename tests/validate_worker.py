"""Synthetic offline evaluation. Requires the same isolated image as the worker."""
import json
import subprocess
import unittest
from io import BytesIO
from zipfile import ZipFile

def extract(ext, data):
    proc = subprocess.run(
        ['docker', 'run', '--rm', '-i', '--network', 'none', '--read-only',
         '--memory', '1g', '--cpus', '1', '--pids-limit', '16', '--cap-drop', 'ALL',
         '--security-opt', 'no-new-privileges', '--entrypoint', 'python',
         'saq-validator:m4', '-I', '-B', '/extract.py', ext],
        input=data, capture_output=True, timeout=90, check=True)
    return json.loads(proc.stdout)

def archive(path, xml):
    data = BytesIO()
    with ZipFile(data, 'w') as z:
        z.writestr(path,xml)
    return data.getvalue()

class Worker(unittest.TestCase):
    def test_word(self):
        payload = archive('word/document.xml','''<w:document xmlns:w="urn:word">
          <w:p><w:r><w:t>Width </w:t></w:r><w:r><w:t>10 mm</w:t></w:r></w:p>
          <w:p><w:r><w:t>عرض</w:t></w:r></w:p></w:document>''')
        self.assertEqual(extract('docx',payload),[
            ['word/document.xml#p1','Width 10 mm'],['word/document.xml#p2','عرض']])

    def test_cells(self):
        payload=archive('xl/worksheets/sheet1.xml','''<worksheet xmlns="urn:sheet">
        <row r="2"><c r="A2" t="inlineStr"><is><t>Example</t></is></c>
        <c r="B2"><f>1+1</f><v>2</v></c><c r="C2"><v>1.20</v></c></row></worksheet>''')
        rows=extract('xlsx',payload)
        self.assertEqual(rows[0][0],'xl/worksheets/sheet1.xml#2')
        self.assertEqual(json.loads(rows[0][1]),{'A2':'Example','B2':None,'C2':'1.20'})

    def test_ocr(self):
        from PIL import Image,ImageDraw,ImageFont
        page=Image.new('RGB',(1200,480),'white')
        draw=ImageDraw.Draw(page)
        for y,label,size in [(40,'Synthetic width 10 mm',62),(220,'مستند اختبار',70)]:
            draw.text((30,y),label,font=ImageFont.truetype('DejaVuSans.ttf',size),fill='black')
        data=BytesIO()
        page.save(data,format='PDF',resolution=150)
        self.assertEqual(extract('pdf',data.getvalue()),[['PDF 1 · OCR','Synthetic width 10 mm\nمستند اختبار']])

if __name__ == '__main__':
    unittest.main()
