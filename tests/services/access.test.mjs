import test from "node:test";
import assert from "node:assert/strict";
import * as s from "@/services";
import {fixture, current,save,sessionKey,today} from "../fixtures/access.mjs";
import {DEMO_CREDENTIAL_STORAGE_KEY as key,createCredentialVerifier,verifyPasswordAgainstVerifier} from "@/stores/credential-storage";

test("A generic failures, no account switching, session restoration and logout",async t=>{
  const {wellness,login,as,admin,password,data}=await fixture(t);
  const wrong=crypto.randomUUID();
  const attempts=[[{username:"qa.missing"},wrong],[wellness,wrong],[{username:"***"},wrong]];
  const messages=[];
  for(const [user,p] of [...attempts,[wellness,wrong],[wellness,password]]){
    if(messages.length===3){const ledger=current();ledger.catalogUsers[1].active=false;save(ledger);}
    const start=performance.now();
    const r=await s.authService.signIn({username:user.username,password:p});
    assert.equal(r.ok,false);
    messages.push(r.error.message);
    console.log("generic failure sample ms",Math.round(performance.now()-start));
  }
  assert.equal(new Set(messages).size,1);
  assert.match(messages[0],/Invalid username or password/);
  for(const bad of [{username:"",password:""},{username:42,password:null},null]) assert.equal((await s.authService.signIn(bad)).ok,false);
  const ledger=current();ledger.catalogUsers[1].active=true;save(ledger);
  as(admin);
  assert.equal((await s.authService.signIn({username:wellness.username,password})).ok,false);
  assert.equal((await s.authService.getSession()).data.user.id,admin.id);
  assert.ok(await login(wellness));
  assert.equal((await s.authService.getSession()).data.user.id,wellness.id);
  assert.ok((await s.authService.signOut()).ok);
  assert.ok(!data.has(sessionKey));
  for(const raw of ["{",JSON.stringify({userId:admin.id,signedInAt:"bad"}),JSON.stringify({userId:admin.id,signedInAt:new Date().toISOString(),sessionVersion:"1"})]){
    data.set(sessionKey,raw);
    assert.equal((await s.authService.getSession()).data,null);
  }
});

test("K salted credentials, format damage, missing records and storage failure",async t=>{
  const {adapter,data,storage,wellness,password,login}=await fixture(t);
  const a=await createCredentialVerifier(wellness.id,password);
  const b=await createCredentialVerifier(wellness.id,password);
  assert.ok(a.saltBase64!==b.saltBase64 && a.hashBase64!==b.hashBase64);
  assert.equal(a.algorithm,"pbkdf2-sha256");
  assert.equal(a.iterations,100000);
  assert.ok(await verifyPasswordAgainstVerifier(password,a));
  const good=data.get(key);
  for(const corrupt of ["{","", "null", '{"version":2}', '{"version":1,"verifiersByUserId":{}}',good.replace(a.algorithm,"unsupported"),good.replace(/"hashBase64":"[^"]+"/g,'"hashBase64":"bad"')]){
    data.set(key,corrupt);
    assert.ok(!await login(wellness));
    assert.ok(data.get(key)===corrupt);
    await assert.rejects(adapter.read());
  }
  data.set(key,good);
  const fail=()=>{throw Error("internal detail")};
  const get=storage.getItem;
  storage.getItem=k=>k===key?fail():get(k);
  const result=await s.authService.signIn({username:wellness.username,password});
  assert.ok(!result.ok && !result.error.message.includes("internal"));
  storage.getItem=get;
  const set=storage.setItem;
  storage.setItem=fail;
  assert.ok(!await login(wellness));
  storage.setItem=set;
  assert.ok(await login(wellness));
  storage.removeItem=fail;
  assert.ok((await s.authService.signOut()).ok);
  assert.equal((await s.authService.getSession()).data,null);
});

test("K unavailable crypto and interrupted first initialization fail closed",async t=>{
  const {data,storage,wellness,password}=await fixture(t);
  const desc=Object.getOwnPropertyDescriptor(globalThis,"crypto");
  try {
    Object.defineProperty(globalThis,"crypto",{value:undefined,configurable:true});
    assert.ok(!(await s.authService.signIn({username:wellness.username,password})).ok);
  } finally {Object.defineProperty(globalThis,"crypto",desc);}
  data.delete(key);
  storage.setItem=()=>{throw Error("quota")};
  assert.ok(!(await s.authService.signIn({username:wellness.username,password})).ok);
  assert.ok(!data.has(key));
});

test("B direct Admin reads and mutations deny signed-out, stale, inactive and both Staff",async t=>{
  const {as,wellness,pharmacy,admin}=await fixture(t);
  const input={userId:admin.id,role:"admin",actorUserId:admin.id};
  for(const [user,v] of [[null],[admin,99],[wellness],[pharmacy],[wellness,2]]){
    if(v===2){const st=current();st.catalogUsers[1].active=false;save(st);}
    as(user,v);
    for(const [service,methods] of [
      [s.staffManagementService,["getWorkspaceData","createStaffAccount","updateStaffAccount","resetStaffPassword","setStaffActivation"]],
      [s.categoryManagementService,["getWorkspaceData","createCategory","updateCategory","setCategoryActivation"]]
    ]) for(const method of methods) await assert.rejects(service[method](input),e=>["session_invalidated","unauthorized"].includes(e.code));
    for(const [service,methods] of [
      [s.historyService,["getAdminDailyClosingHistory","getAdminAuditTrail"]],
      [s.reportService,["getReportBuilderOptions"]],
      [s.catalogService,["getCatalogSnapshot","getUserCatalogContext","getDepartmentForUser"]],
      [s.notificationService,["listAdminNotifications","markNotificationRead","markAllNotificationsRead"]],
      [s.handoverService,["createHandover"]],
      [s.closingService,["verifyAndLockClosing"]],
      [s.correctionService,["commitAdminCorrection"]],
      [s.adminDashboardService,["getAuthorizedAdminReceiptBlob"]]
    ]) for(const method of methods){
      const result=await service[method](input);
      assert.ok(!result.ok && ["unauthorized","unauthenticated","forbidden","session_invalidated"].includes(result.error.code),method+" "+result.error?.code);
    }
  }
});

test("C Staff projections exclude foreign details, old dates and receipt references",async t=>{
  const {as,wellness,pharmacy}=await fixture(t);
  const st=current();
  const original=st.transactions.find(x=>x.type==="expense");
  original.receiptAttachment={storageKey:"private-test-key",id:"private-test-id"};
  st.transactions.push({...original,id:"older",businessDate:Object.keys(st.openingBalanceByDate).find(day=>day<today)});
  save(st);
  for(const user of [wellness,pharmacy]){
    as(user);
    const workspace=await s.staffWorkspaceService.getStaffTodayWorkspace();
    assert.ok(workspace.ok);
    assert.doesNotMatch(JSON.stringify(workspace),/private-test-key|hashBase64|adjustmentReason|correctedByAdminUserId/);
    for(const tx of st.transactions){
      const result=await s.staffWorkspaceService.getAuthorizedTransactionDetail(tx.id);
      const own=tx.actorUserId===user.id && tx.businessDate===today && ["cash_in","expense"].includes(tx.type);
      assert.equal(result.ok,own);
      if(!own){
        assert.ok(!JSON.stringify(workspace).includes(tx.id));
        assert.ok(!(await s.staffWorkspaceService.getAuthorizedReceiptBlob(tx.id)).ok);
      }
    }
    assert.ok(!(await s.staffWorkspaceService.getAuthorizedReceiptBlob("private-test-id")).ok);
  }
});

test("K no automatic reinitialization after a reset, missing crypto or disabled storage",async t=>{
  const {admin,wellness,as,data,login}=await fixture(t);
  as(admin);
  const fresh=crypto.randomUUID();
  await s.staffManagementService.resetStaffPassword({userId:wellness.id,newPassword:fresh,confirmPassword:fresh,confirmed:true});
  data.delete(key);
  assert.ok(!await login(wellness,fresh));
  assert.ok(!data.has(key));
  const state=current();
  globalThis.window={get localStorage(){throw Error("restricted")}};
  const unavailable=await s.authService.signIn({username:admin.username,password:fresh});
  assert.ok(!unavailable.ok && !unavailable.error.message.includes("restricted"));
  assert.ok(state.catalogRevision>1);
});

test("K secure context unavailable and session clearing failure",async t=>{
  const {as,admin,storage,login,wellness}=await fixture(t);
  globalThis.isSecureContext=false;
  try {assert.ok(!await login(wellness));}finally{delete globalThis.isSecureContext;}
  as(admin);
  storage.setItem=storage.removeItem=()=>{throw Error("quota")};
  assert.ok(!(await s.authService.signOut()).ok);
});

test("K malformed current catalog cannot restore default privileges",async t=>{
  const {data,as,admin}=await fixture(t);
  const state=current();
  state.catalogUsers=null;
  const raw=JSON.stringify(state);
  data.set("cashtrack:demo:ledger:v1",raw);
  as(admin);
  assert.ok(!(await s.authService.getSession()).data);
  assert.ok(data.get("cashtrack:demo:ledger:v1")===raw);
});
