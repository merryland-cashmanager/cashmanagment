import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";

export async function checkFinance({send,sessionId,evaluate,until,origin,browserContextId}) {
  const key="cashtrack:demo:ledger:v1";
  const initial=await evaluate(`localStorage.getItem('${key}')`);
  const state=JSON.parse(initial), day=state.seededBusinessDate;
  const prior=Object.keys(state.closingsByDate).find(d=>d<day);
  const ledger=`JSON.parse(localStorage.getItem('${key}'))`;
  const {targetId}=await send("Target.createTarget",{url:"about:blank",browserContextId});
  const second=(await send("Target.attachToTarget",{targetId,flatten:true})).sessionId;
  const run=async(id,expression)=>(await send("Runtime.evaluate",{expression,returnByValue:true},id)).result.value;
  const tabs=[sessionId,second];
  const dir=process.env.CT_EVIDENCE_DIR;
  if(dir) await mkdir(dir,{recursive:true});
  async function prepare(id,path,value,earlier=false,mode=""){
    const expense=path==="expense";
    await send("Page.navigate",{url:"about:blank"},id);
    await until(()=>run(id,'location.href==="about:blank"'),"clean form");
    await send("Page.navigate",{url:origin+"/admin/"+path},id);
    await until(()=>run(id,'!!document.querySelector("select[name=department]") && location.pathname.endsWith("/'+path+'")'),path);
    async function fill(name,v){
      await run(id,`(()=>{const x=document.querySelector('[name="${name}"]');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(x),'value').set.call(x,'${v}');x.dispatchEvent(new Event(x.tagName==="SELECT"?"change":"input",{bubbles:true}))})()`);
    }
    if(earlier){await fill("date",earlier);await fill("reason","Delayed posting")}
    await fill("department",mode?"dept_pharmacy":"dept_wellness");
    await fill("category",mode?"cat_ip":"cat_yoga");
    await fill("amount",value);
    if(mode==="batch"){
      await run(id,'[...document.querySelectorAll("button")].find(b=>b.innerText==="Batch of sales").click()');
      await until(()=>run(id,'!!document.querySelector("[name=reference]")'),"batch fields");
      await fill("reference","QA Batch");
      await run(id,'document.querySelector("#admin-entry-confirmed").click()');
    }else await fill(expense?"purpose":"customer","Fictional example");
    if(earlier && expense){
      for (const mime of ["image/jpeg","image/webp","invalid"]){
        await send("Runtime.evaluate",{awaitPromise:true,expression:`(async()=>{
          const blob="${mime}"==="invalid"?new Blob(["broken"],{type:"image/png"}):
            await new Promise(resolve=>document.createElement("canvas").toBlob(resolve,"${mime}"));
          const input=document.querySelector("[name=receipt]"), files=new DataTransfer();
          files.items.add(new File([blob],"example."+blob.type.split("/")[1],{type:blob.type}));
          input.files=files.files;input.dispatchEvent(new Event("change",{bubbles:true}));
        })()`},id);
        await until(()=>run(id,`!!document.querySelector("[aria-label='Receipt preview']")`),"preview "+mime);
        await run(id,'document.querySelector("button[type=submit]").click()');
        await until(()=>run(id,mime==="invalid"?'document.body.innerText.includes("could not be opened")':'document.querySelector("button[type=submit]").innerText.includes("Confirm")'),mime);
        await run(id,'[...document.querySelectorAll("button")].find(b=>b.innerText==="Remove receipt").click()');
        const confirm='[...document.querySelectorAll("[role=alertdialog] button")].find(b=>b.innerText==="Remove photo")';
        await until(()=>run(id,"!!"+confirm),"remove confirmation");
        await run(id,confirm+".click()");
        await until(()=>run(id,`!document.querySelector("[aria-label='Receipt preview']") && !document.querySelector("[role=alertdialog]")`),"removed "+mime);
      }
      console.log("JPEG and WebP reviewed, corrupt PNG rejected, previews removed");
      await send("Runtime.evaluate",{awaitPromise:true,expression:`(async()=>{
        const canvas=document.createElement("canvas");
        const context=canvas.getContext("2d");
        context.fillStyle="#215745";
        context.fillRect(0,0,300,150);
        context.font="22px sans-serif";
        context.fillStyle="white";
        context.fillText("QA receipt",86,81);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve));
        const input=document.querySelector("[name=receipt]"), files=new DataTransfer();
        files.items.add(new File([blob],"example.png",{type:blob.type}));
        input.files=files.files;input.dispatchEvent(new Event("change",{bubbles:true}));
      })()`},id);
      await until(()=>run(id,`!!document.querySelector("[aria-label='Receipt preview']")`),"receipt preview");
    }
    await run(id,'document.querySelector("button[type=submit]").click()');
    await until(()=>run(id,'document.querySelector("button[type=submit]")?.innerText.includes("Confirm")'),"impact "+path);
    if(dir && (earlier || mode==="batch")) for(const width of [320,375,390,430,768,1024,1440]){
      await send("Emulation.setDeviceMetricsOverride",{width,height:1600,deviceScaleFactor:1,mobile:false},id);
      await wait(100);
      assert.ok(await run(id,'document.documentElement.scrollWidth<=innerWidth'),path+" "+width);
      const {data}=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true},id);
      await writeFile(dir+"/"+path+"-"+mode+"-"+width+".png",Buffer.from(data,"base64"));
    }
  }
  const submit=id=>run(id,'document.querySelector("button[type=submit]").click()');
  async function install(opening){
    state.openingBalanceByDate={[day]:opening};
    state.closingsByDate={[day]:{...state.closingsByDate[day],openingBalancePaise:opening,status:"open"}};
    state.transactions=[];state.idempotencyReceipts={};
    await evaluate(`localStorage.setItem('${key}',${JSON.stringify(JSON.stringify(state))})`);
  }
  await install(500000);
  await Promise.all(tabs.map((id,i)=>prepare(id,"expense",i?3000:4000)));
  await Promise.all(tabs.map(submit));
  await until(()=>evaluate(ledger+".transactions.length===1"),"single expense");
  await wait(500);
  assert.equal(await evaluate(ledger+".transactions.length"),1);
  console.log("Two Chrome tabs A one expense",await evaluate(ledger+".transactions[0].amountPaise"));
  await install(500000);
  await Promise.all(tabs.map((id,i)=>prepare(id,"cash-in",i?2000:1000)));
  await Promise.all(tabs.map(submit));
  await until(()=>evaluate(ledger+".transactions.length===2"),"two collections");
  assert.equal(await evaluate(ledger+".transactions.reduce((s,t)=>s+t.amountPaise,500000)"),800000);
  console.log("Two Chrome tabs D ending 800000");
  await install(500000);
  await Promise.all(tabs.map(id=>send("Page.enable",{},id)));
  const overrides=await Promise.all(tabs.map(id=>send("Page.addScriptToEvaluateOnNewDocument",{source:'crypto.randomUUID=()=>"72ae84e3-68ac-48c0-8cba-e137332ed847"'},id)));
  await Promise.all(tabs.map(id=>prepare(id,"expense",500)));
  await Promise.all(tabs.map(submit));
  for(const id of tabs) await until(()=>run(id,'document.body.innerText.includes("Expense saved")'),"both duplicate replies");
  assert.equal(await evaluate(ledger+".transactions.length"),1);
  await Promise.all(tabs.map((id,i)=>send("Page.removeScriptToEvaluateOnNewDocument",{identifier:overrides[i].identifier},id)));
  console.log("Two Chrome tabs F duplicate submission, one expense");
  await install(500000);
  state.openingBalanceByDate[prior]=500000;
  state.closingsByDate[prior]={...state.closingsByDate[day],businessDate:prior,id:"qaEarlier"};
  await evaluate(`localStorage.setItem('${key}',${JSON.stringify(JSON.stringify(state))})`);
  for(const [path,n,expected] of [["cash-in",500,550000],["expense",750,475000]]){
    await prepare(sessionId,path,n,prior);
    await submit(sessionId);
    await until(()=>evaluate(ledger+".openingBalanceByDate['"+day+"']==="+expected),"propagation "+path);
    console.log("Earlier",path,"opening",expected);
  }
  assert.ok(await evaluate(ledger+".transactions.at(-1).receiptAttachment.id.length>0"));
  for(const mode of ["individual","batch"]){
    await prepare(sessionId,"cash-in",100,false,mode);
    await evaluate('document.querySelector("button[type=submit]").click();document.querySelector("button[type=submit]").click()');
    await until(()=>evaluate(ledger+".transactions.at(-1).collectionMode==='"+(mode==="batch"?"consolidated":"individual")+"'"),mode);
  }
  assert.equal(await evaluate(ledger+".transactions.length"),4);
  assert.equal(await evaluate(ledger+".notifications.filter(x=>x.relatedTransactionId==="+ledger+".transactions[1].id).length"),1);
  console.log("Admin Pharmacy both modes, double click, receipt metadata and one expense alert");
  await prepare(sessionId,"expense",9000);
  assert.ok(await evaluate('document.body.innerText.includes("Insufficient cash") && document.querySelector("button[type=submit]").disabled'));
  await send("Page.navigate",{url:origin+"/admin/handover"},sessionId);
  await until(()=>evaluate('!!document.querySelector("#handover-amount")'),"handover");
  await evaluate('document.querySelector("#handover-amount").focus()');
  await send("Input.insertText",{text:"100"},sessionId);
  await evaluate('document.querySelector("[role=radio][value=shared_counter]").click();document.querySelector("#handover-physical-ack").click()');
  await wait(150);
  await evaluate('document.querySelector("button[type=submit]").click()');
  await until(()=>evaluate('!!document.querySelector("[role=alertdialog]")'),"handover dialog");
  await evaluate('[...document.querySelectorAll("[role=alertdialog] button")].find(x=>x.innerText.includes("Confirm Handover")).click()');
  await until(()=>evaluate(ledger+".transactions.at(-1).type==='handover'"),"handover committed");
  console.log("Admin handover and overdraft block");
  await send("Page.enable",{},second);
  await send("Page.addScriptToEvaluateOnNewDocument",{source:"Object.defineProperty(navigator,'locks',{value:undefined})"},second);
  await send("Page.navigate",{url:origin+"/admin/expense"},second);
  await until(()=>run(second,'document.body.innerText.includes("Saving requires Web Locks") && document.querySelector("button[type=submit]")?.disabled'),"unsupported write blocked");
  await send("Target.closeTarget",{targetId});
  await send("Emulation.clearDeviceMetricsOverride",{},sessionId);
  await evaluate(`localStorage.setItem('${key}',${JSON.stringify(initial)})`);
  console.log("Unsupported writes disabled. Restored isolated fixture.");
}

export async function staffFinance({evaluate,visit,until,send,sessionId,user}){
  const ledger='JSON.parse(localStorage.getItem("cashtrack:demo:ledger:v1"))';
  for(const path of ["cash-in","expense"]){
    const count=await evaluate(ledger+".transactions.length");
    await visit("/staff/"+path);
    await until(()=>evaluate(`!!document.getElementById("${path}-amount")`),user+" "+path);
    await evaluate('document.querySelector("form [role=radio]").click()');
    for(const [field,text] of [["amount","10.25"],[path==="expense"?"purpose":"customer-name","Fictional QA"]]){
      await until(()=>evaluate(`!!document.getElementById("${path}-${field}")`),field);
      await evaluate(`document.getElementById("${path}-${field}").focus()`);
      await send("Input.insertText",{text},sessionId);
    }
    await evaluate('document.querySelector("form button[type=submit]").click()');
    await until(()=>evaluate(ledger+".transactions.length==="+(count+1)),user+" "+path+" posted");
    assert.equal(await evaluate(ledger+".transactions.at(-1).amountPaise"),1025);
    console.log(user,path,"posted",1025);
  }
}
