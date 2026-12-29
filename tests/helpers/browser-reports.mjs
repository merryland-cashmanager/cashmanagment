import {acceptance} from "../fixtures/acceptance.mjs";
import {fixture,save,ledgerKey,today} from "../fixtures/access.mjs";
import {ledger,correct,prior} from "../fixtures/reports.mjs";
import {transactionRepository} from "@/repositories";
import {mkdir,readdir,readFile,writeFile,unlink} from "node:fs/promises";
import {join} from "node:path";
import {setTimeout as pause} from "node:timers/promises";
import assert from "node:assert/strict";

export async function checkReports({send,sessionId,evaluate,until,visit,browserContextId,profile,t}){
  const f=await fixture(t);
  const {as,admin}=f;as(admin);
  const original=await evaluate('localStorage.getItem('+JSON.stringify(ledgerKey)+')'),base=JSON.parse(original);
  const dir=join(profile,"downloads"),screens=process.env.CT_EVIDENCE_DIR,output=screens&&join(screens,"..","pdfs");
  await mkdir(dir);
  if(output){await mkdir(screens,{recursive:true});await mkdir(output,{recursive:true})}
  await send("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:dir,browserContextId});
  const put=raw=>evaluate('localStorage.setItem('+JSON.stringify(ledgerKey)+','+JSON.stringify(raw)+')');
  const btn=id=>'document.querySelector(\'[data-testid="'+id+'"]\')';
  const preview=btn("report-preview-panel"),dl=btn("download-pdf-btn"),go=btn("generate-preview-btn");
  const tab=async label=>{
    assert.ok(await evaluate('(()=>{const b=[...document.querySelectorAll("button")].find(x=>x.innerText.trim()==='+JSON.stringify(label)+');b.dispatchEvent(new MouseEvent("mousedown",{bubbles:true}));b.click();return true})()'),label);
    await pause(80);
  };
  const ready=()=>until(()=>evaluate(dl+'?.disabled===false'),"download enabled");
  async function shoot(label){
    for(const width of [320,375,390,430,768,1024,1440]){
      await send("Emulation.setDeviceMetricsOverride",{width,height:870,deviceScaleFactor:1,mobile:false},sessionId);
      await evaluate(label==="builder"?"scrollTo(0,0)":label==="filters"?'document.querySelector("#report-filter-department").scrollIntoView({block:"center"})':dl+'.scrollIntoView({block:"center"})');
      await pause(150);
      const overflow=await evaluate("document.documentElement.scrollWidth-innerWidth");
      console.log(label,width,"overflow",overflow);
      if(screens)await writeFile(join(screens,label+width+".png"),Buffer.from((await send("Page.captureScreenshot",{},sessionId)).data,"base64"));
      assert.ok(overflow<=0);
    }
    await send("Emulation.clearDeviceMetricsOverride",{},sessionId);
  }
  async function select(field,label){
    const trigger='document.querySelector("#report-filter-'+field+'")';
    await evaluate(trigger+'.click()');
    const item='[...document.querySelectorAll("[role=option]")].find(x=>x.innerText.trim()==='+JSON.stringify(label)+')';
    await until(()=>evaluate('!!'+item),"option "+label);
    await evaluate(item+'.click()');
    await until(()=>evaluate(trigger+'.innerText.includes('+JSON.stringify(label)+')'),"selected "+label);
  }
  async function concurrentCollection(){
    const {targetId}=await send("Target.createTarget",{url:"about:blank",browserContextId});
    const {sessionId:id}=await send("Target.attachToTarget",{targetId,flatten:true});
    const other=async expression=>(await send("Runtime.evaluate",{expression,returnByValue:true},id)).result.value;
    try{
      await send("Page.navigate",{url:await evaluate('location.origin+"/admin/cash-in"')},id);
      await until(()=>other('!!document.querySelector("select[name=department]")'),"second tab");
      for(const [name,value] of [["department","dept_wellness"],["category","cat_yoga"],["amount","25"],["customer","QA ledger change"]]){
        await other(`(()=>{const x=document.querySelector('[name="${name}"]');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(x),'value').set.call(x,'${value}');x.dispatchEvent(new Event(x.tagName==="SELECT"?"change":"input",{bubbles:true}))})()`);
      }
      const submit='document.querySelector("button[type=submit]")';
      await other(submit+'.click()');
      await until(()=>other(submit+'.innerText.includes("Confirm")'),"cash confirmation");
      // The first tab's renderer can block its CDP response. Schedule in the independent tab.
      await other('window.commitDelay=0;window.start=Date.now();setTimeout(()=>{window.commitDelay=Date.now()-window.start;'+submit+'.click()},100)');
      const raceStart=Date.now();
      await evaluate(dl+'.click()');
      await until(()=>evaluate('JSON.parse(localStorage.getItem('+JSON.stringify(ledgerKey)+')).transactions.length===500'),"other tab committed");
      await until(()=>evaluate('document.body.innerText.includes("Preview Outdated")'),"stale after render");
      await until(()=>evaluate('!document.body.innerText.includes("Generating PDF...")'),"render settled");
      console.log("Concurrent export",Date.now()-raceStart,"ms, other tab submitted after",await other("window.commitDelay"),"ms",await evaluate('document.querySelector("[role=alert]")?.innerText'),(await readdir(dir)).length);
      assert.deepEqual(await readdir(dir),[]);
      assert.ok(await evaluate(dl+".disabled"));
      console.log("E059 second tab Admin cash in during 499-row render blocked stale download");
    }finally{await send("Target.closeTarget",{targetId})}
  }
  async function interruptedExport(mode){
    await put(JSON.stringify(ledger(base,1)));
    const stamp=await evaluate("performance.timeOrigin");
    await visit("/admin/reports");
    await until(()=>evaluate("performance.timeOrigin!=="+stamp+"&&!!"+go),"fresh builder");
    await evaluate(go+".click()");await ready();
    // Hold only the existing local font fetch to control the timing of a real render.
    await evaluate(`window.originalFetch=window.fetch;
      window.fetch=async function(input,...args){
        if(String(input.url??input).includes("Geist-Regular.ttf")){
          window.fontPending=true;
          await new Promise(resolve=>{window.releaseFont=resolve});
        }
        return window.originalFetch(input,...args)
      };${dl}.click()`);
    await until(()=>evaluate("window.fontPending===true"),"pending PDF font");
    assert.ok(await evaluate(dl+'.disabled && '+dl+'.innerText.includes("Generating")'));
    if(mode==="session"){
      await evaluate('window.sessionKey="cashtrack:demo:session:v1";window.saved=localStorage.getItem(sessionKey);localStorage.removeItem(sessionKey)');
    }else{
      await evaluate(`document.querySelector('a[href="/admin/history"]').click()`);
      await until(()=>evaluate('location.pathname==="/admin/history" && !'+dl+'?.getClientRects().length'),"report view left");
      console.log("Reports DOM retained by router",await evaluate("!!"+dl));
    }
    await evaluate('window.fetch=window.originalFetch;window.releaseFont()');
    if(mode==="session"){
      await until(()=>evaluate('document.body.innerText.includes("Sign in as Owner")'),"session blocked");
      await evaluate('localStorage.setItem(sessionKey,window.saved)');
    }
    await pause(800);
    assert.deepEqual(await readdir(dir),[]);
    console.log("Interrupted PDF",mode,"blocked with no file");
  }
  async function run(name,scenario,preset="complete_financial",range="today"){
    console.log("Starting",name);
    let state=scenario==="acceptance"?main:ledger(base,scenario==="corrected"?[["cash_in",5100,0]]:scenario);
    save(state);
    if(scenario==="corrected")state=await correct(state.transactions[0],1500);
    const start=performance.now();
    await transactionRepository.getReportLedgerSnapshot();
    const snapshotMs=+(performance.now()-start).toFixed(2);
    const raw=JSON.stringify(state);
    await put(raw);
    const stamp=await evaluate("performance.timeOrigin");
    await visit("/admin/reports");
    const card=btn("report-preset-"+preset);
    await until(()=>evaluate('performance.timeOrigin!=='+stamp+'&&!!'+card),"preset "+preset);
    await evaluate(card+".click()");await pause(100);
    if(range!=="today"){
      await tab(range);
      if(range==="Custom Range"){
        for(const [field,value] of [["from",scenario==="month"?Object.keys(state.openingBalanceByDate).sort()[0]:prior],["to",today]]){
          const cell='document.querySelector(\'[data-date="'+value+'"]\')';
          await evaluate('document.querySelector("#report-'+field+'-date").click()');
          await until(()=>evaluate('!!document.querySelector("[data-date]")'),"calendar "+field);
          for(let i=0;i<24&&!await evaluate("!!"+cell);i++){
            await evaluate('document.querySelector("[aria-label=\\"Previous month\\"]").click()');
            await pause(30);
          }
          await evaluate(cell+".click()");
          await until(()=>evaluate('!document.querySelector("[data-date]")&&document.querySelector("#report-'+field+'-date").dataset.value==='+JSON.stringify(value)),"picked "+field);
          await pause(100);
        }
      }
    }
    if(scenario==="filtered"){
      await evaluate('[...document.querySelectorAll("button")].find(x=>x.innerText.includes("Advanced Filters")).click()');
      await select("department","Wellness & Treatment");
      if(name==="no-matches"){
        await select("category","Yoga");await select("staff","Third Staff");await select("type","Expenses");
      }else await shoot("filters");
    }
    if(name==="detail-only"){
      await tab("Detailed Transactions");
      for(const section of ["daily_closing_details","department_breakdown","global_financial_summary"]){
        await evaluate('document.querySelector("#report-sec-'+section+'").click()');
      }
    }
    if(name==="one-row"){
      assert.ok(await evaluate("isSecureContext && !!navigator.locks"));
      await evaluate('Object.defineProperty(navigator,"locks",{value:undefined,configurable:true})');
      assert.ok(await evaluate("!navigator.locks"));
      console.log("Existing authenticated session with Web Locks unavailable, read only");
    }
    if(scenario==="corrected")await evaluate('document.querySelector("#report-sec-correction_audit_details").click()');
    if(name==="complete-financial-report")await shoot("builder");
    const begin=Date.now();
    await evaluate(go+'.click()');
    await until(()=>evaluate('!!'+preview),"report preview "+name);
    await ready();
    const previewMs=Date.now()-begin;
    const body=await evaluate(preview+'.innerText');
    if(scenario==="acceptance"){
      assert.ok(body.includes(name==="acceptance-day1"?"12,800.00":"14,800.00"));
      if(screens)await writeFile(join(screens,name+".png"),Buffer.from((await send("Page.captureScreenshot",{},sessionId)).data,"base64"));
    }
    if(scenario==="filtered"){
      assert.match(body,/17,000.00/);
      if(name!=="no-matches")assert.match(body,/6,000.00/);
    }
    if(scenario==="text"){
      assert.ok(body.includes("മീര") && body.includes("substituted"));
      await shoot("preview");
    }
    if(name==="precision"){
      for(const amount of ["0.01","0.50","100.10","200.20","300.30","10,601.11","0.00"])assert.ok(body.includes(amount));
    }
    if(scenario==="multi"&&range==="Custom Range")assert.match(body,/12,300.00/);
    if(name==="complete-financial-report"){
      assert.match(body,/14,000.00/);
      await evaluate('window.blobs=new Set();window.make=URL.createObjectURL.bind(URL);window.drop=URL.revokeObjectURL.bind(URL);URL.createObjectURL=b=>{const u=window.make(b);window.blobs.add(u);return u};URL.revokeObjectURL=u=>{window.blobs.delete(u);window.drop(u)}');
      await evaluate('window.realClick=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){throw Error("QA download failure")};'+dl+'.click()');
      await until(()=>evaluate('document.body.innerText.includes("QA download failure")'),"recoverable download error");
      await evaluate('HTMLAnchorElement.prototype.click=window.realClick');
      assert.equal(await evaluate('document.querySelectorAll("a[download]").length'),0);
      console.log("E066 forced failure cleaned up, retrying");
    }
    if(scenario>500){
      await evaluate(dl+'.click()');
      await until(()=>evaluate('document.body.innerText.includes("500-row")'),"limit");
      assert.deepEqual(await readdir(dir),[]);
      console.log("Blocked",scenario,"previewMs",previewMs,"snapshotMs",snapshotMs);
      if(scenario===501){await shoot("limit");return}
      await tab("Summary Only");
      assert.ok(await evaluate(dl+".disabled"));
      await evaluate(go+".click()");await ready();
    }
    const render=Date.now();
    await evaluate(dl+'.click();'+dl+'.click()');
    for(let i=0;i<1200;i++){
      await pause(100);
      const files=(await readdir(dir)).filter(f=>f.endsWith(".pdf"));
      if(!files.length)continue;
      assert.equal(files.length,1);
      assert.match(files[0],/^CashTrack_[a-zA-Z_]+_\d{4}-\d{2}-\d{2}(_to_\d{4}-\d{2}-\d{2})?\.pdf$/);
      const file=join(dir,files[0]),bytes=await readFile(file);
      // Chrome creates the file before it writes the contents.
      if(!bytes.length)continue;
      assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
      if(output)await writeFile(join(output,name+".pdf"),bytes);
      await unlink(file);
      console.log("PDF",name,files[0],{snapshotMs,previewMs,downloadMs:Date.now()-render,bytes:bytes.length});
      assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(ledgerKey)+')==='+JSON.stringify(raw)),true);
      if(name==="complete-financial-report"){
        assert.equal(await evaluate("window.blobs.size"),2);
        await pause(10200);
        assert.equal(await evaluate("window.blobs.size"),0);
        console.log("Both object URLs revoked after download failure and retry");
      }
      if(scenario==="filtered"){
        await tab("Clear Filters");
        assert.ok(await evaluate(dl+".disabled"));
        assert.ok(await evaluate('document.body.innerText.includes("Preview Outdated")'));
      }
      if(scenario===499)await concurrentCollection();
      return;
    }
    assert.fail("No PDF for "+name);
  }
  const main=await acceptance(t,f,base);
  try{
    await run("acceptance-range","acceptance","complete_financial","Custom Range");
    await run("acceptance-day1","acceptance","complete_financial","Yesterday");
    await run("acceptance-day2","acceptance");
    await interruptedExport("session");
    await interruptedExport("unmount");
    await run("complete-financial-report","single");
    for(const id of ["cash_collection","expense","balance_on_hand","handover","department","category","staff","daily_closing","custom"])await run(id,"single",id);
    await run("wellness","filtered");
    await run("no-matches","filtered");
    await run("detail-only","single","custom");
    await run("multi-day-financial-report","multi","complete_financial","Custom Range");
    for(const id of ["daily_closing","balance_on_hand","custom"])await run("two-days-"+id,"multi",id,"Custom Range");
    await run("precision",[...[0.01,0.50,100.10,200.20,300.30].map(n=>["cash_in",n]),["handover",10601.11,0]]);
    await run("daily-closing-shortage-report","shortage","daily_closing");
    await run("corrected-transaction-report","corrected");
    await run("backdated-entry-report","backdate","complete_financial","Yesterday");
    await run("mixed-text","text");
    await run("long-fields","long");
    await run("closing-30-days","month","daily_closing","Custom Range");
    await run("monthly","multi","complete_financial","This Month");
    await run("empty-report",0);
    await run("one-row",1);
    await run("multi-page-110-row-report",110);
    await run("boundary-499",499);
    await run("maximum-supported-detail-report",Array.from({length:500},(_,i)=>i%2?["expense",1]:["cash_in",2]));
    await run("over-limit",501);
    await run("summary-800",800);
  }finally{await put(original)}
}
