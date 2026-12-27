import {checkUI} from "../helpers/browser-ui.mjs";
import { checkClosing } from "../helpers/browser-closing.mjs";
import { checkFinance, staffFinance } from "../helpers/browser-finance.mjs";
import { existsSync } from "node:fs";
import { checkAccess } from "../helpers/browser-access.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

const origin = "http://127.0.0.1:34789";
async function until(check, label) {
  for (let i=0; i<100; i++) {
    if (await check()) return;
    await pause(100);
  }
  assert.fail("Timeout waiting for " + label);
}

test("isolated production dashboard smoke", {timeout:360000}, async t => {
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","34789"], {stdio:"inherit"});
  t.after(async () => {
    if (server.exitCode === null && server.kill()) await once(server,"exit");
  });
  await until(async () => {
    assert.equal(server.exitCode,null);
    return fetch(origin+"/login").then(r=>r.ok,()=>false);
  }, "production server");
  const profile = await mkdtemp(join(tmpdir(),"ct-smoke-"));
  const chrome = spawn(process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ["--headless=new","--no-first-run","--disable-background-networking","--user-data-dir="+profile,"--remote-debugging-pipe","about:blank"],
    {stdio:["ignore","ignore","ignore","pipe","pipe"]});
  t.after(async () => {
    if (chrome.exitCode === null && chrome.kill()) await once(chrome,"exit");
    await rm(profile,{recursive:true,force:true,maxRetries:3});
  });
  // A private pipe keeps the test browser off the network.
  let seq=0, buffer="";
  const pending = new Map();
  const errors = {console:0,exceptions:0,hydration:0};
  chrome.stdio[4].setEncoding("utf8").on("data",chunk=>{
    const frames=(buffer+chunk).split("\0");
    buffer=frames.pop();
    for (const frame of frames) {
      const msg=JSON.parse(frame);
      if(msg.method==="Runtime.exceptionThrown") errors.exceptions++;
      if(msg.method==="Runtime.consoleAPICalled") {
        if(msg.params.type==="error") errors.console++;
        if(/hydration|hydrating/i.test(JSON.stringify(msg.params.args))) errors.hydration++;
      }
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
    }
  });
  async function send(method,params={},sessionId) {
    const id=++seq;
    const response=new Promise(resolve=>pending.set(id,resolve));
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+"\0");
    const msg=await response;
    if (msg.error || msg.result.exceptionDetails) throw Error("Chrome command failed: "+method);
    return msg.result;
  }
  if (existsSync(".env.qa.local")) process.loadEnvFile(".env.qa.local");
  for (const [user,heading] of [["admin","Admin Counter Dashboard"],["staff01","Wellness & Treatment Dashboard"],["staff02","Pharmacy Dashboard"]]) {
    const password=process.env["CT_"+user.toUpperCase()+"_PASSWORD"];
    if (!password) throw Error("Provide the fictional demo password for "+user);
    const {browserContextId}=await send("Target.createBrowserContext");
    const {targetId}=await send("Target.createTarget",{url:"about:blank",browserContextId});
    const {sessionId}=await send("Target.attachToTarget",{targetId,flatten:true});
    await send("Runtime.enable",{},sessionId);
    const evaluate=async expression=>(await send("Runtime.evaluate",{expression,returnByValue:true},sessionId)).result.value;
    const visit=path=>send("Page.navigate",{url:origin+path},sessionId);
    const visible=async text=>(await evaluate("document.body?.innerText || ''")).includes(text);
    const audit=role=>checkUI({send,sessionId,evaluate,visit,until,role});
    if(user==="admin")await audit("login");
    await visit("/login");
    await until(()=>evaluate('!!document.querySelector("#login-username")'),"login");
    await pause(600);
    for (const [field,text] of [["username",user],["password",password]]) {
      await evaluate('document.querySelector("#login-'+field+'").focus()');
      await send("Input.insertText",{text},sessionId);
    }
    await evaluate('document.querySelector("button[type=submit]").click()');
    await until(async()=>await visible(heading) && await visible("22,000.00"),heading);
    console.log("Login, dashboard and seed balance verified",heading);
    if(user!=="staff02")await audit(user==="admin"?"admin":"staff");
    if(process.env.CT_UI_BASELINE){await send("Target.disposeBrowserContext",{browserContextId});continue}
    if (user==="admin") {
      for (const [path,text] of [["reports","Generate Preview"],["staff","Staff & Access Management"],["settings","Category Management"]]) {
        await visit("/admin/"+path);
        await until(()=>visible(text),path);
        console.log("Loaded",path);
      }
    }
    assert.ok(await evaluate("!JSON.stringify([localStorage,sessionStorage]).includes("+JSON.stringify(password)+")"));
    if(user==="admin") await checkClosing({send,sessionId,evaluate,until,origin,browserContextId});
    if(user==="admin"){
      await import("../helpers/resolve.mjs");
      const {checkReports}=await import("../helpers/browser-reports.mjs");
      await checkReports({send,sessionId,evaluate,until,visit,browserContextId,profile,t});
    }
    if(user==="admin") await checkFinance({send,sessionId,evaluate,until,origin,browserContextId});
    if(user==="admin") await checkAccess({send,sessionId,evaluate,visible,visit,until,origin,browserContextId});
    if(user!=="admin") await staffFinance({evaluate,visit,until,send,sessionId,user});
    await send("Target.disposeBrowserContext",{browserContextId});
  }
  console.log("Observed browser errors",errors);
  assert.deepEqual(errors,{console:0,exceptions:0,hydration:0});
});
