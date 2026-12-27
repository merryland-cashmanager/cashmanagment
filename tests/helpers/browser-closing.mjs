import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";

export async function checkClosing({send,sessionId,evaluate,until,origin,browserContextId}){
  const k="cashtrack:demo:ledger:v1", sk="cashtrack:demo:session:v1";
  const original=await evaluate(`localStorage.getItem('${k}')`);
  const ref=await evaluate(`localStorage.getItem('${sk}')`);
  const base=JSON.parse(original),day=base.seededBusinessDate;
  const ledger=`JSON.parse(localStorage.getItem('${k}'))`;
  const closing=ledger+".closingsByDate['"+day+"']";
  const dir=process.env.CT_EVIDENCE_DIR;
  const run=async(expr,id=sessionId)=>(await send("Runtime.evaluate",{expression:expr,returnByValue:true},id)).result.value;
  const save=async(key,value)=>evaluate(`localStorage.setItem('${key}',${JSON.stringify(value)})`);
  const role=i=>save(sk,JSON.stringify({userId:base.catalogUsers[i].id,sessionVersion:1,signedInAt:new Date().toISOString()}));
  async function fixture(owner=1){
    const tx=base.transactions.find(x=>x.businessDate===day&&x.type==="cash_in"&&x.categoryId==="cat_yoga");
    await save(k,JSON.stringify({...base,transactions:[{...tx,actorUserId:base.catalogUsers[owner].id,amountPaise:400000,referenceCode:"QA-101",actorNameSnapshot:base.catalogUsers[owner].name}],
      closingsByDate:{[day]:{...base.closingsByDate[day],openingBalancePaise:1000000,expectedClosingPaise:1400000}},
      openingBalanceByDate:{[day]:1000000},notifications:[],idempotencyReceipts:{}}));
  }
  const check=async(expr,label,id=sessionId)=>{
    try{await until(()=>run(expr,id),label)}
    catch(e){
      console.log("Waiting for",label,await run('Array.from(document.querySelectorAll("button,[role=tab]")).map(x=>x.innerText.split("\\n")[0]).filter(Boolean).slice(-12)',id));
      throw e;
    }
  };
  const go=async(path,id=sessionId)=>{
    const stamp=await run("performance.timeOrigin",id);
    await send("Page.navigate",{url:origin+path},id);
    await check(`performance.timeOrigin!==${stamp} && location.pathname+location.search==='${path}' && document.readyState==='complete'`,path,id);
  };
  const button=text=>`[...document.querySelectorAll("button,[role=tab]")].find(b=>(b.innerText.trim().toLowerCase()===${JSON.stringify(text.toLowerCase())}||b.querySelector("span")?.innerText?.trim()===${JSON.stringify(text)})&&!b.disabled)`;
  async function click(text,id=sessionId){
    await check("!!"+button(text),text,id);await run(`(()=>{const b=${button(text)};if(b.role==="tab"||b.getAttribute("role")==="tab")b.dispatchEvent(new MouseEvent("mousedown",{bubbles:true}));b.click()})()`,id);
  }
  async function fill(field,value,id=sessionId){
    await check(`!!document.getElementById('${field}')`,field,id);
    await run(`(()=>{const el=document.getElementById('${field}');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,"${value}");el.dispatchEvent(new Event("input",{bubbles:true}))})()`,id);
  }
  async function shots(name){
    if(!dir)return;
    await mkdir(dir,{recursive:true});
    for(const width of [320,375,390,430,768,1024,1440]){
      await send("Emulation.setDeviceMetricsOverride",{width,height:980,mobile:false,deviceScaleFactor:1},sessionId);
      await wait(130);
      const overflow=await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll("[role=dialog],[role=alertdialog]")].map(x=>x.scrollWidth-x.clientWidth))');
      console.log("closing layout",name,width,overflow);
      const {data}=await send("Page.captureScreenshot",{format:"png"},sessionId);
      await writeFile(dir+"/"+name+"-"+width+".png",Buffer.from(data,"base64"));
    }
    await send("Emulation.clearDeviceMetricsOverride",{},sessionId);
  }
  async function prepareStaff(amount,id=sessionId,recount=false){
    await go("/staff/closing",id);
    await fill("staff-closing-actual-cash",amount,id);
    await fill("staff-closing-remarks","Physical count",id);
    await run('document.querySelector("#staff-closing-ack").click()',id);
    await click(recount?"Review & Resubmit Recount":"Review & Submit Daily Closing",id);
    await check("!!"+button("Submit Daily Closing"),"staff review",id);
  }
  async function followAlert(title,href){
    await go("/admin/notifications");
    const row=`[...document.querySelectorAll("button")].find(b=>b.innerText.includes("${title}"))`;
    await check("!!"+row,title);await evaluate(row+".click()");
    const link=`document.querySelector('[role=dialog] a[href="${href}"]')`;
    await check("!!"+link,href);await evaluate(link+".click()");
    await check(`location.pathname+location.search==="${href}"`,"linked route");
    console.log("Opened alert target",href);
  }
  await fixture();await role(1);
  const {targetId}=await send("Target.createTarget",{url:"about:blank",browserContextId});
  const second=(await send("Target.attachToTarget",{targetId,flatten:true})).sessionId;
  await send("Runtime.enable",{},second);
  await Promise.all([prepareStaff(13800),prepareStaff(13800,second)]);
  await shots("staff-confirm");
  await Promise.all([sessionId,second].map(id=>run(button("Submit Daily Closing")+".click()",id)));
  await check(closing+'.status==="submitted"',"submission");await wait(300);
  assert.equal(await evaluate(closing+".submissionRevisions.length"),1);
  console.log("Two tabs submitted one count revision");
  await role(0);await followAlert("Daily Closing Submitted","/admin/closing");await click("Request Recount");
  await fill("admin-recount-reason","Please count again");await shots("recount");
  await click("Send Recount Request");await check(closing+".recountRequested","recount");
  await role(2);await prepareStaff(13950,sessionId,true);await click("Submit Daily Closing");
  await check(closing+".submissionRevisions.length===2","revision");
  await role(0);
  for(const amount of [13950,14000,14300]){
    if(amount!==13950){
      await fixture();await go("/admin/closing");
      await fill("admin-submit-cash",amount);await fill("admin-submit-remarks","Count checked");
      await evaluate('document.querySelector("#admin-submit-ack").click()');
      await click("Submit Physical Cash Count");await click("Submit Count");
      await check(closing+'.status==="submitted"',"admin submit");
    }
    await go("/admin/closing");
    await fill("admin-verified-cash",amount);
    if(amount!==14000)await fill("admin-adjustment-reason","Physical count difference");
    await evaluate('document.querySelector("#admin-verify-ack").click()');
    await click("Review & Lock Business Day");
    await check("!!"+button("Confirm & Lock Day"),"lock review");
    if(amount===13950)await shots("lock");
    if(amount===13950){
      await go("/admin/closing",second);
      await fill("admin-verified-cash",amount,second);
      await fill("admin-adjustment-reason","Physical count difference",second);
      await run('document.querySelector("#admin-verify-ack").click()',second);
      await click("Review & Lock Business Day",second);
      await check("!!"+button("Confirm & Lock Day"),"second review",second);
      await Promise.all([sessionId,second].map(id=>run(button("Confirm & Lock Day")+".click()",id)));
    }else await click("Confirm & Lock Day");
    await check(closing+'.status==="locked"',"lock");
    assert.equal(await evaluate(closing+".finalClosingBalancePaise"),amount*100);
    if(amount===13950){
      await wait(400);
      assert.equal(await evaluate(ledger+'.transactions.filter(x=>x.type==="adjustment").length'),1);
      assert.equal(await evaluate(ledger+'.auditEvents.filter(x=>x.eventType==="closing_verified_locked").length'),1);
      console.log("Competing verifications, one lock and adjustment");
    }
    console.log("Locked",amount);
  }
  const lockedState=await evaluate(`localStorage.getItem('${k}')`);
  await fixture();
  const handoverTabs=[sessionId,second];
  await Promise.all(handoverTabs.map(async id=>{
    await go("/admin/handover",id);
    await fill("handover-amount",10000,id);
    await check('!!document.getElementById("handover-source-shared_counter")',"source",id);
    await run('document.getElementById("handover-source-shared_counter").click()',id);
    await run('document.getElementById("handover-physical-ack").click()',id);
    await click("Review & Confirm Handover",id);
    await check("!!"+button("Confirm Handover"),"handover dialog",id);
  }));
  await Promise.all(handoverTabs.map(id=>run(button("Confirm Handover")+".click()",id)));
  await check(ledger+'.transactions.some(x=>x.type==="handover")',"handover commit");
  await wait(400);
  assert.deepEqual(await evaluate(ledger+'.transactions.filter(x=>x.type==="handover").map(x=>x.amountPaise)'),[1000000]);
  assert.equal(await evaluate(ledger+'.auditEvents.filter(x=>x.eventType==="handover_created").length'),1);
  console.log("Two handover reviews, one deduction and one audit");
  // Simulate a second tab publishing revocation while the real UI write waits.
  for(const revoke of ["permission","session"]){
    await fixture();
    await role(1);
    await go("/staff/cash-in");
    await check('!!document.querySelector("form [role=radio]")',"category");
    await evaluate('document.querySelector("form [role=radio]").click()');
    await fill("cash-in-amount",10);
    await fill("cash-in-customer-name","QA Example");
    const lockName="cashtrack:ledger:mutation:v1";
    await run(`window.releaseQa=null;navigator.locks.request("${lockName}",()=>new Promise(resolve=>window.releaseQa=resolve));true`,second);
    await check('!!window.releaseQa',"held lock",second);
    await evaluate('document.querySelector("form button[type=submit]").click()');
    await run(`window.queuedQa=false;window.qaTimer=setInterval(async()=>{
      if((await navigator.locks.query()).pending.some(x=>x.name==="${lockName}")){
        window.queuedQa=true;clearInterval(window.qaTimer)
      }
    },20);true`,second);
    await check("window.queuedQa","queued Staff collection",second);
    await run(`(()=>{
      const state=${ledger};
      if("${revoke}"==="session")localStorage.removeItem("${sk}");
      else {
        state.catalogPermissions=state.catalogPermissions.filter(p=>p.userId!==state.catalogUsers[1].id);
        state.catalogRevision++;
        localStorage.setItem("${k}",JSON.stringify(state));
      }
      window.releaseQa()
    })()`,second);
    await wait(600);
    assert.equal(await run(ledger+".transactions.length",second),1);
    assert.equal(await run(ledger+".notifications.length",second),0);
    console.log("Queued Staff collection rejected after second-tab",revoke,"revocation");
  }
  await role(0);
  await send("Target.closeTarget",{targetId});
  await save(k,lockedState);
  const openTx=async path=>{
    await go(path);
    const selector='[...document.querySelectorAll("button")].find(b=>b.innerText.includes("QA-101"))';
    await check("!!"+selector,"transaction "+path);
    await evaluate(selector+".click()");
  };
  await openTx("/admin/today");await click("Correct Transaction");
  await fill("admin-corr-amount",3000);await fill("admin-correction-reason","Check lock");await click("Review Impact");
  await check('document.body.innerText.includes("Locked historical correction policy")',"locked preview");
  assert.ok(!await evaluate("!!"+button("Confirm Correction")));
  assert.equal(await evaluate(ledger+".correctionOperations.length"),0);
  console.log("Locked correction preview blocked");
  for(const reject of [true,false]){
    await fixture();await role(1);await openTx("/staff/today");await click("Request Correction");
    await fill("staff-corr-amount",3500);await fill("staff-correction-reason","Check amount");
    if(reject)await shots("request");
    await click("Submit Request");await check(ledger+".correctionRequests.length===1","new request");
    await role(0);await followAlert("Correction Requested","/admin/history?tab=corrections");
    if(reject){
      await click("Reject Request");await fill("admin-reject-reason","Original confirmed");await click("Confirm Rejection");
      await check(ledger+'.correctionRequests[0].status==="rejected"',"reject");
    }else{
      await click("Review & Correct");await fill("admin-correction-reason","Amount verified");
      await click("Review Impact");await click("Confirm Correction");await check(ledger+".correctionOperations.length===1","approved");
    }
    console.log("Staff request reviewed",reject?"rejected":"corrected");
  }
  for(const reverse of [false,true]){
    await fixture(0);await openTx("/admin/today");await click("Correct Transaction");
    if(reverse)await click("Duplicate Reversal-Only");else await fill("admin-corr-amount",3000);
    await fill("admin-correction-reason","Verified correction");await click("Review Impact");
    await check("!!"+button("Confirm Correction"),"impact review");
    if(!reverse)await shots("impact");
    await click("Confirm Correction");await check(ledger+".correctionOperations.length===1","commit");
    assert.equal(await evaluate(ledger+".transactions.length"),reverse?2:3);
    console.log("Admin correction",reverse?"reversal":"replacement");
  }
  await fixture(0);
  const historical=JSON.parse(await evaluate(`localStorage.getItem('${k}')`));
  const earlier=Object.keys(base.closingsByDate).find(d=>d<day);
  historical.transactions[0].businessDate=earlier;
  historical.closingsByDate[earlier]={...historical.closingsByDate[day],businessDate:earlier,id:"earlier"};
  historical.openingBalanceByDate[earlier]=1000000;
  historical.openingBalanceByDate[day]=1400000;
  historical.closingsByDate[day].openingBalancePaise=1400000;
  await save(k,JSON.stringify(historical));
  const target=await send("Target.createTarget",{url:"about:blank",browserContextId});
  const other=(await send("Target.attachToTarget",{targetId:target.targetId,flatten:true})).sessionId;
  await send("Runtime.enable",{},other);
  const tabs=[sessionId,other];
  await Promise.all(tabs.map(async(id,i)=>{
    await send("Emulation.setDeviceMetricsOverride",{width:1440,height:930,mobile:false,deviceScaleFactor:1},id);
    await go("/admin/history",id);await click("Inspect",id);await click("Correct Transaction",id);
    await fill("admin-corr-amount",i?3100:3000,id);await fill("admin-correction-reason","Historical check",id);
    await click("Review Impact",id);await check("!!"+button("Confirm Correction"),"historical review",id);
  }));
  await Promise.all(tabs.map(id=>run(button("Confirm Correction")+".click()",id)));
  await check(ledger+".correctionOperations.length===1","historical correction");
  await wait(350);assert.equal(await evaluate(ledger+".transactions.length"),3);
  assert.ok([1300000,1310000].includes(await evaluate(closing+".openingBalancePaise")));
  await send("Target.closeTarget",{targetId:target.targetId});
  console.log("Two tabs, one historical correction and one propagated opening");
  await go("/admin/history?tab=audit");await click("Inspect");
  await check('!!document.querySelector("[role=dialog]")',"audit detail");await shots("audit");
  await save(k,original);await save(sk,ref);await go("/admin");
}
