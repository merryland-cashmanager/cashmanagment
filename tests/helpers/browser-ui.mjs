import {readFileSync} from "node:fs";
const axe=readFileSync("node_modules/axe-core/axe.min.js","utf8");
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {setTimeout as pause} from "node:timers/promises";

const widths=[320,375,390,430,768,1024,1440];
const paths={
  admin:["","today","cash-in","expense","handover","closing","history","reports","notifications","staff","settings"],
  staff:["","cash-in","expense","today","closing","profile"]
};
const metrics=`(() => {
  const nav=performance.getEntriesByType('navigation')[0];
  const js=performance.getEntriesByType('resource').filter(r=>r.name.includes('.js')).reduce((sum,r)=>sum+r.transferSize,0);
  return [Math.round(nav.duration),performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,js,document.title];
})()`;
const audit=`(() => {
  const controls=[...document.querySelectorAll('button,a[href],input,textarea,select,[role=switch],[role=checkbox]')]
    .filter(x=>x.getClientRects().length && !x.disabled && !x.closest('[aria-hidden=true]'));
  const targets=controls.map(x=>x.getBoundingClientRect());
  const small=targets.filter(r=>r.width<44||r.height<44).length;
  const off=targets.filter(r=>r.left < -1 || r.right>innerWidth+1).length;
  const unnamed=controls.filter(x=>!x.innerText?.trim()&&!x.labels?.length&&!x.getAttribute('aria-label')&&!x.getAttribute('aria-labelledby')&&!x.title&&!x.querySelector('img[alt]')).length;
  return [Math.max(0,document.documentElement.scrollWidth-innerWidth),controls.length,small,off,unnamed,document.querySelectorAll('h1').length];
})()`;

export async function checkUI({send,sessionId,evaluate,visit,until,role}){
  const baseline=!!process.env.CT_UI_BASELINE;
  const dir=process.env.CT_EVIDENCE_DIR;
  const cdp=(method,args)=>send(method,args,sessionId);
  const size=(width,height=850)=>cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
  const shot=async label=>{
    if(!dir)return;
    await mkdir(dir,{recursive:true});
    const {data}=await cdp("Page.captureScreenshot",{format:"jpeg",quality:78});
    await writeFile(dir+"/"+label+".jpg",Buffer.from(data,"base64"));
  };
  await cdp("Network.enable",{});
  const load=async path=>{
    const stamp=await evaluate("performance.timeOrigin");
    await visit(path);
    await until(()=>evaluate('performance.timeOrigin!=='+stamp+'&&document.readyState==="complete"&&document.body.innerText.length>30'),path);
    await pause(180);
  };
  if(role==="login"){
    console.log("Environment",(await send("Browser.getVersion")).product,process.platform,process.arch);
    await load("/dev/design-system");
    console.log("Development-only",await evaluate("document.title"),await evaluate('document.body.innerText.includes("404")'));
    await load("/");
    console.log("Root redirect",await evaluate("location.pathname"));
  }
  const routes=role==="login"?["/login"]:paths[role].map(p=>"/"+role+(p?"/"+p:""));
  for(const path of routes){
    const name=path.slice(1).replaceAll("/","-");
    await size(390);
    for(const cold of [true,false]){
      await cdp("Network.setCacheDisabled",{cacheDisabled:cold});
      await load(path);
      assert.equal(await evaluate("location.pathname"),path);
      console.log("perf",path,cold?"uncached":"cache-enabled",JSON.stringify(await evaluate(metrics)));
    }
    await evaluate(axe+";true");
    const checks=await cdp("Runtime.evaluate",{expression:`axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}}).then(r=>r.violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target[0],v.nodes[0].failureSummary.slice(0,180)]))`,awaitPromise:true,returnByValue:true});
    console.log("axe",path,JSON.stringify(checks.result.value));
    for(const width of widths){
      await size(width);await pause(85);
      const row=await evaluate(audit);
      console.log("layout-ui",path,width,...row);
      if(!baseline)assert.equal(row[0],0,path+" "+width);
      if([320,1440].includes(width))await shot(name+"-"+width);
    }
    if(["/login","/admin","/admin/expense","/admin/reports","/staff","/staff/cash-in"].includes(path)){
      for(const [w,h] of [[375,510],[812,375]]){
        await size(w,h);await pause(100);
        console.log("short",path,w,h,...await evaluate(audit));
        await shot(name+"-"+w+"x"+h);
      }
      await size(390);
      await evaluate('document.documentElement.style.fontSize="200%"');
      await pause(100);
      console.log("scale200",path,...await evaluate(audit));
      console.log("wide",path,await evaluate(`[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,4).map(x=>x.tagName+"."+String(x.className).slice(0,60))`));
      await shot(name+"-scaled");
    }
  }
  if(!baseline){
    await import("./resolve.mjs");
    await exercise({role,evaluate,load,until,size,shot,cdp});
  }
  await cdp("Emulation.clearDeviceMetricsOverride",{});
}

async function exercise({role,evaluate,load,until,size,shot,cdp}){
  const press=async(key,code,modifiers=0)=>{
    for(const type of ["keyDown","keyUp"])await cdp("Input.dispatchKeyEvent",{type,key,code:key,windowsVirtualKeyCode:code,modifiers,...(type==="keyDown"&&key==="Enter"?{text:"\r"}:{})});
  };
  await size(375,620);
  await cdp("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  assert.ok(await evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches'));
  if(role==="login"){
    await evaluate('document.querySelector("#login-username").focus()');
    await press("Tab",9);
    assert.equal(await evaluate('document.activeElement.id'),"login-password");
    await press("Tab",9,8);
    assert.equal(await evaluate('document.activeElement.id'),"login-username");
    await evaluate('document.querySelector("button[type=submit]").click()');
    await until(()=>evaluate('!!document.querySelector("[aria-invalid=true]")'),"login error");
    await shot("required");
    console.log("Keyboard Tab and Shift Tab, login error, reduced motion",await evaluate('getComputedStyle(document.querySelector("button")).transitionDuration'));
  }
  if(role==="admin"){
    await load("/admin");
    console.log("capabilities",await evaluate('[isSecureContext,!!crypto.subtle,!!navigator.locks,!!indexedDB,!!localStorage,!!URL.createObjectURL,!!navigator.serviceWorker,document.querySelectorAll("link[rel=manifest]").length]'));
    const menu='document.querySelector(\'[aria-label="Open admin menu"]\')';
    await evaluate(menu+'.focus()');
    console.log("Menu focused",await evaluate('document.activeElement==='+menu));
    await press(" ",32);
    await until(()=>evaluate('!!document.querySelector("[role=dialog]")'),"keyboard drawer");
    await pause(250);await shot("drawer");
    await press("Tab",9);
    assert.ok(await evaluate('!!document.activeElement.closest("[role=dialog]")'));
    await press("Escape",27);
    await until(()=>evaluate('!document.querySelector("[role=dialog]")'),"drawer dismiss");
    await pause(200);
    console.log("Drawer focus returns",await evaluate('document.activeElement==='+menu));
    await load("/admin/notifications");
    const toggle='document.querySelector("[aria-describedby=device-note]")';
    await until(()=>evaluate('!!'+toggle),"mock preference");
    await evaluate(toggle+'.focus()');await press(" ",32);
    await until(()=>evaluate(toggle+'.getAttribute("aria-checked")==="true"'),"keyboard preference");
    await load("/admin/notifications");
    await until(()=>evaluate(toggle+'.getAttribute("aria-checked")==="true"'),"persisted mock");
    await evaluate(toggle+'.scrollIntoView({block:"center"})');await pause(220);await shot("device");
    await evaluate('window.savedSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException("Quota","QuotaExceededError")};'+toggle+'.click()');
    await until(()=>evaluate('document.body.innerText.includes("Preference unavailable")'),"preference quota");
    await shot("quota");
    await evaluate('Storage.prototype.setItem=window.savedSet;'+toggle+'.click()');
    await until(()=>evaluate(toggle+'.getAttribute("aria-checked")==="false"'),"preference off");
    console.log("Simulation persisted, quota error and retry, no push permission requested");
    await load("/admin/notifications");
    const alert='[...document.querySelectorAll("main button")].find(x=>x.classList.contains("group"))';
    if(await evaluate("!!"+alert)){
      await evaluate(alert+".focus()");await press("Enter",13);
      await until(()=>evaluate('!!document.querySelector("[role=dialog]")'),"notification");
      await pause(250);await shot("notification");
      await press("Escape",27);
      await until(()=>evaluate('!document.querySelector("[role=dialog]")'),"dismiss detail");
      console.log("Notification detail entered and dismissed by keyboard");
    }
    await load("/admin/reports");
    const preview='document.querySelector("[data-testid=generate-preview-btn]")';
    const download='document.querySelector("[data-testid=download-pdf-btn]")';
    await cdp("Network.setCacheDisabled",{cacheDisabled:true});
    const network=offline=>cdp("Network.emulateNetworkConditions",{offline,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    try{
      await network(true);
      await evaluate(preview+".click()");
      await until(()=>evaluate(download+".disabled===false"),"offline preview");
      console.log("Offline local preview",await evaluate("!navigator.onLine && !!localStorage.length"));
      // Check whether the local renderer chunk can be obtained while disconnected.
      console.log("Offline uncached font available",(await cdp("Runtime.evaluate",{expression:'fetch("/fonts/Geist-Regular.ttf",{cache:"no-store"}).then(r=>r.ok,()=>false)',awaitPromise:true,returnByValue:true})).result.value);
      const nav=await cdp("Page.navigate",{url:await evaluate('location.origin+"/admin/reports"')});
      console.log("Offline reload",nav.errorText??"loaded");
    }finally{await network(false);await cdp("Network.setCacheDisabled",{cacheDisabled:false})}
    await pause(300);
    await load("/admin");
    const key="cashtrack:demo:ledger:v1";
    const raw=await evaluate('localStorage.getItem("'+key+'")');
    try{
      const {ledger}=await import("../fixtures/reports.mjs");
      for(const n of [0,100,500,1000]){
        const state=ledger(JSON.parse(raw),n);
        await evaluate('localStorage.setItem("'+key+'",'+JSON.stringify(JSON.stringify(state))+')');
        const start=Date.now();
        await load("/admin");
        const expected=(10000+n*1.01).toLocaleString("en-IN",{minimumFractionDigits:2});
        await until(()=>evaluate('document.body.innerText.includes("'+expected+'")'),"ledger "+n);
        const dash=Date.now();
        await load("/admin/history");
        if(n){
          const search='document.querySelector("#history-tx-search")';
          await until(()=>evaluate("!!"+search),"history input");
          await evaluate(search+'.focus()');
          await cdp("Input.insertText",{text:"QA0001"});
          await until(()=>evaluate('document.body.innerText.includes("QA0001")'),"oldest result");
          await evaluate("window.scrollTo(0,document.body.scrollHeight)");
        }
        console.log("large",n,expected,"dashboardMs",dash-start,"historyMs",Date.now()-dash);
        if(n===1000)await shot("history1000");
      }
      await evaluate('localStorage.setItem("'+key+'","{")');
      await visitCorruption();
      async function visitCorruption(){
        await load("/admin");
        assert.ok(await evaluate('localStorage.getItem("'+key+'")==="{"'));
        console.log("Corrupt ledger preserved",await evaluate('location.pathname'),await evaluate('!document.body.innerText.includes("22,000.00")'));
        await shot("corrupt");
      }
    }finally{
      await evaluate('localStorage.setItem("'+key+'",'+JSON.stringify(raw)+')');
    }
    await load("/admin");
    await until(()=>evaluate('document.body.innerText.includes("22,000.00")'),"restored isolated admin");
  }
  await cdp("Emulation.setEmulatedMedia",{features:[]});
}
