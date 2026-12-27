"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatINR, parseRupeesToPaise } from "@/lib/money";
import { entryOptions, reviewEntry } from "@/services/admin-entry-service";
import { cashInService, expenseService } from "@/services";
import { validateReceiptAttachment } from "@/stores/receipt-storage";

export function AdminEntry({type}:{type:"expense"|"cash_in"}) {
  const expense = type==="expense";
  const title = expense ? "Expense" : "Cash In";
  const [options,setOptions] = useState<Awaited<ReturnType<typeof entryOptions>>>();
  const [department,setDepartment] = useState("");
  const [category,setCategory] = useState("");
  const [date,setDate] = useState("");
  const [batch,setBatch] = useState(false);
  const [preview,setPreview] = useState<Awaited<ReturnType<typeof reviewEntry>>>();
  const [message,setMessage] = useState("");
  const [summary,setSummary] = useState("");
  const [url,setUrl] = useState("");
  const [busy,setBusy] = useState(false);
  const key = useRef("");
  const pending = useRef(false);
  useEffect(()=>{
    entryOptions().then(o=>{
      setOptions(o);
      setDate(o.dates.includes(o.today)?o.today:"");
      if(!navigator.locks) setMessage("Saving requires Web Locks on localhost or HTTPS.");
    }).catch(e=>setMessage(e.message));
  },[]);
  useEffect(()=>()=>{if(url) URL.revokeObjectURL(url)},[url]);
  const categories = options?.categories.filter(c=>c.departmentId===department && c.allowedTransactionTypes.includes(type));
  const selected = categories?.find(c=>c.id===category);
  const earlier = date && date!==options?.today;

  async function submit(form: HTMLFormElement) {
    if (!options || pending.current) return;
    const fields = new FormData(form);
    const read = (field:string)=>String(fields.get(field)??"").trim();
    pending.current=true;
    setBusy(true);
    setMessage("");
    try {
      const amountInput = read("amount");
      const amount = parseRupeesToPaise(amountInput);
      if(!amount.ok) throw new Error(amount.error);
      const file = fields.get("receipt");
      const receiptFile = file instanceof File && file.name ? file : null;
      if(receiptFile) {
        const result = await validateReceiptAttachment(receiptFile);
        if(!result.ok) throw new Error(result.error);
      }
      key.current ||= crypto.randomUUID();
      const input = {
        departmentId:department,categoryId:category,businessDate:date,openedBusinessDate:options.today,
        backdateReason:read("reason") || undefined,amountInput,amountPaise:amount.paise,
        idempotencyKey:key.current,previewRevision:preview?.revision,remarks:read("remarks"),
      };
      if(!preview) {
        setSummary([options.departments.find(d=>d.id===department)?.name,selected?.name,
          formatINR(amount.paise), read("purpose") || read("customer") || read("reference"),
          read("reason")].filter(Boolean).join(" · "));
        setPreview(await reviewEntry(input,type));
        return;
      }
      const result = expense
        ? await expenseService.createExpense({...input,purpose:read("purpose"),recipient:read("recipient"),receiptFile})
        : await cashInService.createCashIn({...input,customerName:read("customer"),
            collectionMode:batch?"consolidated":"individual",consolidatedReference:read("reference"),
            salesCountInput:read("count"),confirmNoOverlap:fields.has("confirmed")});
      if(!result.ok) throw new Error(result.error.message);
      setMessage(title+" saved for "+date+" · "+formatINR(amount.paise));
      key.current="";
      form.reset();
      setBatch(false);
      setDepartment("");
      setCategory("");
      setDate(options.dates.includes(options.today)?options.today:"");
      setUrl("");
      setPreview(undefined);
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Unable to save. Review before retrying.");
      setPreview(undefined);
    } finally { pending.current=false; setBusy(false); }
  }

  return <section className="mx-auto max-w-2xl space-y-4">
    <h1 className="text-2xl font-semibold">Admin {title}</h1>
    <p>Shared cash counter · Recorded under your Admin account</p>
    {options && <form className="space-y-5 rounded-xl border bg-card p-5" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget)}} onChange={()=>{setPreview(undefined);setMessage("")}}>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1 [&_input]:min-h-11 [&_input]:min-w-0 [&_input]:rounded-md [&_input]:border [&_input]:p-2 [&_select]:h-11 [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:px-2">
        <label>Business date · IST<select name="date" required value={date} onChange={e=>setDate(e.target.value)}>
          <option value="">Choose an open day</option>{options.dates.map(d=><option key={d} value={d}>{d}{d===options.today?" · Today":" · Earlier open day"}</option>)}
        </select></label>
        {earlier && <label>Earlier entry affects later openings. Explain why this was missed.
          <input name="reason" required pattern=".*\S.*" /></label>}
        <label>Department<select required name="department" value={department} onChange={e=>{setDepartment(e.target.value);setCategory("");setBatch(false)}}>
          <option value="">Select department</option>{options.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
        </select></label>
        <label>Category<select required name="category" value={category} onChange={e=>{setCategory(e.target.value);setBatch(false)}}>
          <option value="">Select category</option>{categories?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <label>Amount (₹)<input required inputMode="decimal" name="amount" placeholder="0.00" /></label>
        {expense ? <>
          <label>Purpose<input required name="purpose"/></label>
          <label>Recipient (optional)<input name="recipient"/></label>
          <label>Receipt (optional) · JPEG, PNG or WebP<input name="receipt" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setUrl(e.target.files?.[0]?URL.createObjectURL(e.target.files[0]):"")}/></label>
          {url && <Button type="button" variant="secondary" onClick={e=>{
            const file = e.currentTarget.form?.elements.namedItem("receipt");
            if(file instanceof HTMLInputElement) file.value="";
            setUrl("");
            setPreview(undefined);
          }}>Remove receipt</Button>}
          {url && <span role="img" aria-label="Receipt preview" className="h-44 bg-contain bg-center bg-no-repeat" style={{backgroundImage:`url(${url})`}}/>}
        </> : <>
          {selected?.supportsConsolidatedCollection && <label>Collection mode<select value={batch?"batch":"one"} onChange={e=>setBatch(e.target.value==="batch")}>
            <option value="one">Individual</option><option value="batch">Consolidated</option></select></label>}
          {batch ? <>
            <label>Consolidated reference<input required name="reference"/></label>
            <label>Sales count (optional)<input name="count" inputMode="numeric"/></label>
            <label className="grid-cols-[auto_1fr] items-center"><input type="checkbox" required name="confirmed"/>No sales overlap with other entries</label>
          </> : <label>Customer or patient name<input name="customer" required/></label>}
        </>}
        <label>Remarks (optional)<input name="remarks"/></label>
      </fieldset>
      {preview && <div className="space-y-2 rounded-lg bg-muted p-4" aria-live="polite">
        <strong>Review {title} · {date}</strong>
        <p className="break-words">{summary}</p>
        {preview.rows.map(r=><p key={r.day}>{r.day} · {r.status}{r.status==="submitted"?" · recount required":""}<br/>
          {r.day!==date && "Provisional "}Opening {formatINR(r.opening)} → {formatINR(r.nextOpening)}<br/>
          Balance {formatINR(r.before)} → {formatINR(r.after)}</p>)}
        {preview.issue && <p role="alert">{preview.issue}</p>}
      </div>}
      <Button disabled={busy || !!preview?.issue || !navigator.locks} type="submit">{preview?"Confirm ":"Review "}{title}</Button>
    </form>}
    <p role="status" className="break-words font-medium">{message}</p>
  </section>;
}
