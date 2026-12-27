import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { mkdir,writeFile } from "node:fs/promises";

const adminPaths=["","/cash-in","/expense","/today","/handover","/notifications","/closing","/history","/reports","/staff","/settings"];
const staffPaths=["","/cash-in","/expense","/today","/closing","/profile"];
const routes=[...adminPaths.map(p=>"/admin"+p),...staffPaths.map(p=>"/staff"+p)];
const dialog='[role=dialog],[role=alertdialog]';

export async function checkAccess({send,sessionId,evaluate,visible,visit,until,origin,browserContextId}) {
  const cmd=(method,args={})=>send(method,args,sessionId);
  const evidence=process.env.CT_EVIDENCE_DIR;
  if(evidence) await mkdir(evidence,{recursive:true});
  const capture=async name=>{
    if(!evidence)return;
    assert.ok(await evaluate('![...document.querySelectorAll("input")].some(x=>x.value && /password/.test(x.id))'));
    const {data}=await cmd("Page.captureScreenshot",{format:"png"});
    await writeFile(evidence+"/"+name+".png",Buffer.from(data,"base64"));
  };
  const waitFor=async (expr,label)=>until(async()=>{try{return await evaluate(expr)}catch{return false}},label);
  const go=async(path,text)=>{
    await visit(path);
    await waitFor("location.pathname==="+JSON.stringify(path)+" && document.body?.innerText.includes("+JSON.stringify(text)+")",path);
  };
  const click=async label=>{
    const expr='[...document.querySelectorAll("button")].find(b=>b.offsetWidth && b.innerText.trim().toLowerCase()==='+JSON.stringify(label.toLowerCase())+')';
    await waitFor("!!"+expr,label);
    await evaluate(expr+".click()");
  };
  const key=async (key,code)=>{
    for(const type of ["keyDown","keyUp"])await cmd("Input.dispatchKeyEvent",{type,key,code:key,windowsVirtualKeyCode:code});
  };
  const widths=[320,375,390,430,768,1024,1440];
  const resize=width=>cmd("Emulation.setDeviceMetricsOverride",{width,height:760,deviceScaleFactor:1,mobile:false});
  const measure=async name=>{
    for(const width of widths){
      await resize(width);await pause(160);
      const metrics=await evaluate(`(()=>{
        const d=document.querySelector('${dialog}'),box=d?.getBoundingClientRect();
        const inputs=[...(d||document).querySelectorAll('input')].filter(i=>i.offsetWidth && !i.closest('[aria-hidden=true]') && i.type!=='checkbox' && i.type!=='hidden');
        return [document.documentElement.scrollWidth-innerWidth,box?Math.max(0,box.right-innerWidth,-box.left):0,
          inputs.filter(i=>!i.labels?.length&&!i.ariaLabel&&!i.getAttribute("aria-labelledby")).length,
          [...(d||document).querySelectorAll("button")].filter(b=>b.offsetWidth&&b.offsetHeight<44).length,
          d?d.scrollHeight>d.clientHeight: false];
      })()`);
      console.log("layout",name,width,...metrics);
      assert.ok(metrics[0]<=1&&metrics[1]<=1,name+" overflow");
      if(width===390)await capture(name);
    }
  };
  for(const [path,ready,actions] of [
    ["/admin/staff","Create Staff",["Create Staff","Edit","Reset Password","Deactivate"]],
    ["/admin/settings","Add Category",["Add Category","Edit"]]
  ]){
    await go(path,ready);
    assert.equal(await evaluate('document.querySelectorAll("aside[aria-label=\'Admin navigation\']").length'),1);
    await measure(path.split("/").pop());
    for(const label of actions){
      await click(label);
      await waitFor(`!!document.querySelector('${dialog}')`,label);
      await pause(240);
      if(label==="Reset Password"||label==="Create Staff"){
        const id=label==="Reset Password"?"reset-new-password":"create-staff-password";
        const selector=label==="Reset Password"?"new":"initial";
        assert.ok(await evaluate(`document.getElementById('${id}').type==='password' && !document.getElementById('${id}').value`));
        for(const [action,type] of [["Show","text"],["Hide","password"]]){
          await evaluate(`document.querySelector('[aria-label="${action} ${selector} password"]').click()`);
          await waitFor(`document.getElementById('${id}').type==='${type}'`,action);
        }
      }
      await key("Tab",9);
      assert.ok(await evaluate(`!!document.activeElement.closest('${dialog}')`));
      await measure(path.split("/").pop()+"-"+label.replaceAll(" ","-"));
      await key("Escape",27);
      await waitFor(`!document.querySelector('${dialog}')`,"close "+label);
    }
  }

  const fill=async(id,text)=>{
    await waitFor("!!document.getElementById("+JSON.stringify(id)+")",id);
    await evaluate("document.getElementById("+JSON.stringify(id)+").select()");
    await cmd("Input.insertText",{text});
  };
  const closed=()=>waitFor(`!document.querySelector('${dialog}')`,"dialog closed");
  const ledger='JSON.parse(localStorage.getItem("cashtrack:demo:ledger:v1"))';
  const start=await evaluate(ledger+".transactions.length");
  await go("/admin/staff","Create Staff");
  await click("Create Staff");
  await pause(300);
  const secret=crypto.randomUUID();
  await fill("create-staff-name","QA Fictional");
  await fill("create-staff-username","isolated.user");
  await fill("create-staff-password",secret);
  await fill("create-staff-confirm-password",secret);
  await evaluate(`document.querySelector('[aria-label="Yoga Cash In access"]').click()`);
  await click("Create Staff Account");
  await closed();
  await waitFor(ledger+'.catalogUsers.length===4',"Staff created");
  assert.ok(await evaluate("!JSON.stringify([localStorage,sessionStorage]).includes("+JSON.stringify(secret)+")"));
  await go("/admin/settings","Add Category");
  await click("Add Category");
  await pause(300);
  await fill("create-cat-name","QA Example");
  await click("Create Category");
  await closed();
  await waitFor(ledger+'.catalogCategories.length===9',"category created");
  assert.equal(await evaluate(ledger+".transactions.length"),start);
  console.log("Created Staff with explicit grant and category via UI, transaction count unchanged");

  // Install fictional session references only in this disposable browser context.
  const fixture=mode=>`(()=>{
    const k="cashtrack:demo:session:v1",l="cashtrack:demo:ledger:v1",state=JSON.parse(localStorage.getItem(l));
    const [admin,wellness,pharmacy]=state.catalogUsers;
    const mode=${JSON.stringify(mode)};
    wellness.active=mode!=="inactive";
    localStorage.setItem(l,JSON.stringify(state));
    const user=mode==="admin"?admin:mode==="pharmacy"?pharmacy:mode==="extra"?state.catalogUsers.find(u=>u.username==="isolated.user"):wellness;
    if(mode==="out") localStorage.removeItem(k);
    else localStorage.setItem(k,mode==="invalid"?"{":JSON.stringify({userId:user.id,sessionVersion:mode==="stale"?99:1,signedInAt:new Date().toISOString()}));
  })()`;
  const marker=mode=>mode==="admin"?'[aria-label="Admin navigation"]':'[aria-label="Desktop staff navigation"]';
  const matrix=async mode=>{
    await evaluate(fixture(mode));
    const role=["wellness","pharmacy","extra"].includes(mode)?"staff":mode==="admin"?"admin":"out";
    const forbidden=role==="out"?marker("admin")+","+marker("staff"):marker(role==="admin"?"staff":"admin");
    const watch=await cmd("Page.addScriptToEvaluateOnNewDocument",{source:`new MutationObserver(()=>{if(document.querySelector('${forbidden}')) window.__wrongShell=true}).observe(document,{subtree:true,childList:true})`});
    for(const path of routes){
      const expected=role==="out"?'/login':role==="admin"&&path.startsWith("/staff")?"/admin":path;
      const condition=role==="out"?'!!document.querySelector("#login-username")':role==="staff"&&path.startsWith("/admin")?'document.body?.innerText.includes("Admin access required")':`!!document.querySelector('${marker(role)}')`;
      const stamp=await evaluate("performance.timeOrigin");
      await visit(path);
      await waitFor(`performance.timeOrigin!==${stamp} && location.pathname==='${expected}' && (${condition})`,mode+path);
      assert.ok(!await evaluate("!!window.__wrongShell"),mode+path);
      console.log("route",mode,path,"ok");
    }
    await cmd("Page.removeScriptToEvaluateOnNewDocument",{identifier:watch.identifier});
  };
  await evaluate(fixture("out"));
  await go("/login","Username");
  await pause(350);
  await fill("login-username","isolated.user");
  await fill("login-password",secret);
  await evaluate('document.querySelector("button[type=submit]").click()');
  await waitFor('location.pathname==="/staff" && document.body.innerText.includes("Wellness & Treatment Dashboard")',"created Staff login");
  await cmd("Page.reload");
  await waitFor("document.readyState==='complete' && document.body?.innerText.includes('22,000.00')","created Staff reload");
  console.log("Created Staff login and reload");
  for(const mode of ["admin","wellness","pharmacy","extra","out","inactive","stale","invalid"])await matrix(mode);
  assert.equal((await fetch(origin+"/dev/design-system")).status,404);
  await evaluate(fixture("out"));
  await go("/login","Username");
  await measure("login");
  await resize(390);
  const invalidMessages=[];
  for(const [mode,name,correct] of [["out","qa.unknown"],["out","staff01"],["inactive","staff01"],["inactive","staff01",true]]){
    await evaluate(fixture(mode));
    await evaluate('localStorage.removeItem("cashtrack:demo:session:v1")');
    await cmd("Page.reload");
    await waitFor('!!document.querySelector("#login-password")',"login");
    await pause(400);
    for(const [field,text] of [["username",name],["password",correct?process.env.CT_STAFF01_PASSWORD:crypto.randomUUID()]]){
      await evaluate('document.querySelector("#login-'+field+'").focus()');
      await cmd("Input.insertText",{text});
    }
    await evaluate('document.querySelector("button[type=submit]").click()');
    await waitFor('!!document.querySelector("[role=alert]")',"generic alert");
    invalidMessages.push(await evaluate('document.querySelector("[role=alert]").innerText'));
  }
  assert.equal(new Set(invalidMessages).size,1);
  assert.match(invalidMessages[0],/Invalid username or password/);
  console.log("Four invalid paths:",invalidMessages[0]);
  await evaluate('document.querySelector("#login-password").value="";document.querySelector("#login-username").value=""');
  await capture("generic-error");
  await evaluate(fixture("wellness"));
  await go("/staff/profile","Staff Profile");
  await click("Sign Out");
  await waitFor('location.pathname==="/login"',"logout");
  for(const expression of ["history.back()","history.forward()"]){
    await evaluate(expression);await pause(400);
    assert.ok(!await visible("Staff Profile"));
  }
  const {targetId}=await send("Target.createTarget",{url:origin+"/login",browserContextId});
  const tab=await send("Target.attachToTarget",{targetId,flatten:true});
  const other=expression=>send("Runtime.evaluate",{expression},tab.sessionId);
  await pause(400);
  for(const path of ["/staff","/staff/cash-in","/staff/expense","/staff/closing","/staff/today"]){
    await other(fixture("wellness"));
    await visit(path);
    await waitFor(`location.pathname==='${path}' && !!document.querySelector('${marker("staff")}')`,path);
    if(path==="/staff/cash-in") await fill("cash-in-amount","100");
    if(path==="/staff/expense") await fill("expense-amount","100");
    if(path==="/staff/closing") await fill("staff-closing-actual-cash","22000");
    if(path==="/staff/today"){
      await waitFor('!!document.querySelector("main button.min-h-14")',"today entry");
      await evaluate('document.querySelector("main button.min-h-14").click()');
      await click("Request Correction");
      await fill("staff-correction-reason","QA draft");
    }
    if(path==="/staff/cash-in"){
      const yoga='[...document.querySelectorAll("button[role=radio]")].find(x=>x.innerText.includes("Yoga"))';
      await evaluate(yoga+".click()");
      await other(`(()=>{const s=${ledger};s.catalogPermissions=s.catalogPermissions.filter(p=>p.categoryId!=="cat_yoga");s.catalogRevision++;localStorage.setItem("cashtrack:demo:ledger:v1",JSON.stringify(s))})()`);
      await waitFor("!"+yoga,"stale category removed");
      assert.equal(await evaluate(ledger+".transactions.length"),start);
    }
    await other(fixture("inactive"));
    await waitFor('location.pathname==="/login" && !!document.querySelector("#login-username")',"cross-tab revocation");
    console.log("Cross-tab invalidation",path);
  }
  // Attach a synthetic image to one seed expense inside this disposable context.
  await other(fixture("wellness"));
  await go("/staff","Wellness & Treatment Dashboard");
  const prepared=await cmd("Runtime.evaluate",{awaitPromise:true,returnByValue:true,expression:`(async()=>{
    const s=${ledger};
    const tx=s.transactions.find(x=>x.type==="expense"&&x.businessDate===s.seededBusinessDate&&x.actorUserId===s.catalogUsers[1].id);
    const canvas=document.createElement("canvas");
    const blob=await new Promise(resolve=>canvas.toBlob(resolve));
    const data=await blob.arrayBuffer();
    const attachment={id:"qa-receipt",transactionId:tx.id,fileName:"example.png",sizeBytes:blob.size,mimeType:blob.type,createdAt:tx.createdAt};
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open("cashtrack-demo-receipts",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("receipts",{keyPath:"attachmentId"});
      req.onerror=reject;
      req.onsuccess=()=>{
        const write=req.result.transaction("receipts","readwrite");
        write.objectStore("receipts").put({...attachment,attachmentId:attachment.id,data});
        write.oncomplete=()=>{req.result.close();resolve()};
        write.onerror=reject;
      };
    });
    tx.receiptAttachment=attachment;
    localStorage.setItem("cashtrack:demo:ledger:v1",JSON.stringify(s));
    return tx.referenceCode;
  })()`});
  assert.ok(prepared.result.value);
  await go("/staff/today","Today's Transactions");
  const receiptRow='[...document.querySelectorAll("main button")].find(b=>b.innerText.includes('+JSON.stringify(prepared.result.value)+'))';
  await waitFor("!!"+receiptRow,"receipt row");
  await evaluate(receiptRow+".click()");
  await waitFor('document.querySelector("img[alt^=Receipt]")?.naturalWidth>0',"receipt visible");
  await other(fixture("inactive"));
  await waitFor('location.pathname==="/login" && !document.querySelector("img[alt^=Receipt]")',"receipt revoked");
  console.log("Receipt removed after cross-tab revocation");
  await other(fixture("wellness"));
  await go("/staff","Wellness & Treatment Dashboard");
  await other(fixture("pharmacy"));
  await waitFor('document.body.innerText.includes("Pharmacy Dashboard") && !document.body.innerText.includes("Wellness & Treatment Dashboard")',"account replacement");
  assert.equal(await evaluate(ledger+".transactions.length"),start);
  await send("Target.closeTarget",{targetId});
}
