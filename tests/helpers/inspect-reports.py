"""Offline verification of fictional Chrome exports using external QA tools only."""
from pathlib import Path
import re
import subprocess
import sys
from pypdf import PdfReader

root = Path(sys.argv[1])
# Independent INR controls and expected selected financial detail references.
daily = "10,000 19,500 2,500 13,000 14,000"
period = "7,000 1,500 3,000 -200 12,300"
cases = {
    "complete-financial-report": ("Single", daily, 3),
    "cash_collection": ("Single", "19,500", [1]),
    "expense": ("Single", "2,500", [2]),
    "balance_on_hand": ("Single", daily, 0),
    "handover": ("Single", "13,000", [3]),
    "department": ("Single", "19,500 2,500 +17,000", 0),
    "category": ("Single", "19,500 2,500", 0),
    "staff": ("Single", "19,500 2,500 +17,000", 0),
    "daily_closing": ("Single", "10,000 19,500 15,500 14,000", 0),
    "wellness": ("Wellness filter", "8,000 2,000 +6,000 17,000", 5),
    "no-matches": ("Third Staff expenses", "0 17,000", 0),
    "detail-only": ("Only cash and expense", "19,500 2,500", 2),
    "custom": ("Single", daily, 2),
    "multi-day-financial-report": ("Two days", "10,000 "+period, 7),
    "precision": ("Exact zero", "0.01 0.50 100.10 200.20 300.30 601.11 10,601.11 0", 6),
    "two-days-daily_closing": ("Two days", "10,000 11,000 10,800 -200 12,300", [4]),
    "two-days-balance_on_hand": ("Two days", "10,000 "+period, [4]),
    "two-days-custom": ("Two days", "10,000 "+period, [1,2,5,6]),
    "monthly": ("Partial month", period, 7),
    "daily-closing-shortage-report": ("Shortage", "14,000 -200 13,800", [4]),
    "corrected-transaction-report": ("Admin + audit", "5,100 1,500 -3,600 11,500", 2),
    "backdated-entry-report": ("Yesterday", "500 10,500", 1),
    "mixed-text": ("Mixed script", "1,23,45,678.91 1,23,55,678.91", 1),
    "long-fields": ("Max fields", "36 10 10,026", 3),
    "closing-30-days": ("30 locks", "+100 -100 10,000 10,100", 30),
    "empty-report": ("Empty", "0 10,000", 0),
    "one-row": ("One", "1.01 10,001.01", 1),
    "multi-page-110-row-report": ("110", "111.10 10,111.10", 110),
    "boundary-499": ("499", "503.99 10,503.99", 499),
    "maximum-supported-detail-report": ("250 in + 250 out", "500 250 10,250", 500),
    "summary-800": ("800 summary", "808 10,808", 0),
}
renders = root/"renders"
renders.mkdir(exist_ok=True)
print("# PDF extraction matrix\n\nINR control values follow the selected sections. Row counts exclude summary tables and include signed adjustment and selected audit rows. Visual review is recorded separately by filename in RESULTS.md.\n")
print("|File|Report|Fixture|Expected INR|Extracted INR|Expected rows|Actual rows|Pages|Bytes|Rendered pages|Extraction|")
print("|---|---|---|---|---|---:|---:|---:|---:|---|---|")
for name,(fixture,values,ids) in cases.items():
    file = root/"pdfs"/(name+".pdf")
    pdf = PdfReader(file)
    pages = pdf.pages
    texts = []
    for i,page in enumerate(pages,1):
        assert abs(float(page.mediabox.width)-595.28)<1 and abs(float(page.mediabox.height)-841.89)<1
        text = page.extract_text()
        assert f"Page {i} of {len(pages)}" in text and "Demo Data" in text and len(text)>165, (file,i)
        texts.append(text)
    text = "\n".join(texts)
    assert all(not list(page.images) for page in pages)
    assert not re.search(r"private-test-key|sessionVersion|password|verifiersBy|cashtrack:demo|data:image|localStorage",text+str(pdf.metadata),re.I)
    assert "GENERATED (IST)" in text and "APPLIED FILTERS" in text
    if name=="corrected-transaction-report":
        expected=["CT-COR-001","CT-RP-001"]
        actual=re.findall(r"^CT-(?:COR|RP)-\d+",text,re.M)
    else:
        expected=[f"QA{x:04}" for x in (range(1,ids+1) if isinstance(ids,int) else ids)]
        actual=re.findall(r"QA\d{4}",text)
    assert sorted(expected)==sorted(actual), (name,len(expected),len(actual))
    if name=="detail-only":
        assert "Global Financial Summary" not in text and "Daily Closing &" not in text and "Department Summary" not in text
    if name=="summary-800":
        assert "Cash In Transactions (" not in text
    if name=="daily-closing-shortage-report":
        assert "Sub: " in text and "Ver: " in text and "Verified & Locked" in text
    if name=="mixed-text":
        assert "José & ???" in text and "substituted" in text
    if name=="backdated-entry-report":
        assert "Recorded " in text
    if name=="long-fields":
        assert "unverified" in text and "Line 2" in text and "<b>Example</b>" in text
    amounts=re.findall(r"([+-]?)₹([\d,]+\.\d\d)",text)
    extracted=[sign+amount.removesuffix(".00") for sign,amount in amounts]
    assert all(v in extracted for v in values.split()), (name,values,set(extracted))
    found=" ".join(extracted[extracted.index(v)] for v in values.split())
    sample=sorted({1,(len(pages)+1)//2,len(pages)//2+1,len(pages)})
    for n in sample:
        subprocess.run(["pdftoppm","-f",str(n),"-l",str(n),"-singlefile","-scale-to","1100","-png",str(file),str(renders/f"{name}-{n}")],check=True)
    label=re.split(r" \d",text.split(" · ")[1])[0]
    status="Font limitation" if name=="mixed-text" else "Pass"
    print(f"|[{file.name}](pdfs/{file.name})|{label}|{fixture}|{values}|{found}|{len(expected)}|{len(actual)}|{len(pages)}|{file.stat().st_size}|{', '.join(map(str,sample))}|{status}|")
