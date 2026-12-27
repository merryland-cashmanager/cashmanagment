"""Check the two reviewed Chrome fixtures with external QA tools pypdf and Poppler."""
from pathlib import Path
from pypdf import PdfReader
from subprocess import run
import re
import sys

root = Path(sys.argv[1])
for version,folder in [('before',root.parent/'12.4'),('after',root/'after')]:
    out=root/version/'pages'
    out.mkdir(exist_ok=True,parents=True)
    for filename,count,totals in [
        ('complete-financial-report',3,['10,000','19,500','2,500','13,000','14,000']),
        ('maximum-supported-detail-report',500,['10,000','500','250','10,250'])
    ]:
        pdf=folder/'pdfs'/(filename+'.pdf')
        assert pdf.read_bytes().startswith(b'%PDF-')
        pages=[p.extract_text() for p in PdfReader(pdf).pages]
        text='\n'.join(pages)
        assert all('₹'+amount+'.00' in text for amount in totals)
        refs=re.findall(r'QA\d{4}',text)
        assert sorted(refs)==[f'QA{i:04}' for i in range(1,count+1)]
        assert all(f'Page {i} of {len(pages)}' in p and len(p)>165 for i,p in enumerate(pages,1))
        heading=next(i for i,p in enumerate(pages,1) if 'Cash In Transactions (' in p)
        first=next(i for i,p in enumerate(pages,1) if re.search(r'QA\d{4}',p))
        print(version,filename,pdf.stat().st_size,'bytes',len(pages),'pages, heading',heading,'first data',first,'unique',len(set(refs)),'INR',totals)
        if version=='after':
            assert heading==first
            for i,p in enumerate(pages,1):
                if re.search(r'QA\d{4}',p):
                    assert 'Ref Date / Time' in p,(filename,i)
        for n in sorted({2,heading,first,len(pages),(len(pages)+1)//2}):
            run(['pdftoppm','-png','-scale-to','1050','-singlefile','-f',str(n),'-l',str(n),str(pdf),str(out/f'{filename}-{n}')],check=True)
