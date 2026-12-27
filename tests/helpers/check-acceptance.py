"""Verify actual Chrome downloads using the existing external pypdf QA runtime."""
from pathlib import Path
from pypdf import PdfReader
import re
import sys

root = Path(sys.argv[1])
day1 = "IN-101 IN-102 IN-103 EX-101 EX-102 HO-001 HO-002 RP-001 ADJ-001".split()
day2 = ["IN-106"]
for name, amounts, expected in [
    ("day1", [10000,18000,2000,13000,-200,12800], day1),
    ("day2", [12800,2000,0,0,0,14800], day2),
    ("range", [10000,20000,2000,13000,-200,14800], day1+day2),
]:
    pages = [p.extract_text() for p in PdfReader(root/f"acceptance-{name}.pdf").pages]
    text = "\n".join(pages)
    summary = text.split("Formula:",1)[1]
    values = re.findall(r"-?₹[\d,]+\.\d\d",summary)[:6]
    assert values == [("-" if n<0 else "")+f"₹{abs(n):,}.00" for n in amounts], values
    assert "Authoritative opening" in summary and "Provisional carry-forward" not in summary
    assert ("VERIFIED CLOSING BALANCE" if name=="day1" else "CURRENT EXPECTED LEDGER BALANCE") in summary
    refs = re.findall(r"CT-([A-Z]+-\d+)",text)
    assert sorted(refs)==sorted(expected), refs
    print(name, len(pages), "pages", values, "opening confirmed", refs)
for name,count in [("complete-financial-report",3),("boundary-499",499),("maximum-supported-detail-report",500)]:
    pages=[p.extract_text() for p in PdfReader(root/(name+".pdf")).pages]
    refs=re.findall(r"QA\d{4}","\n".join(pages))
    assert sorted(refs)==[f"QA{i:04}" for i in range(1,count+1)]
    assert all(f"Page {i} of {len(pages)}" in p for i,p in enumerate(pages,1))
    heading=next(i for i,p in enumerate(pages) if "Cash In Transactions (" in p)
    assert re.search(r"QA\d{4}",pages[heading])
    assert all("Ref Date / Time" in p for p in pages if re.search(r"QA\d{4}",p))
    print(name,len(pages),"pages",len(refs),"unique references, heading with data, repeated headers")
