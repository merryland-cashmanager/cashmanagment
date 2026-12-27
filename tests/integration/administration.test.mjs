import test from "node:test";
import assert from "node:assert/strict";
import {staffManagementService as staff,categoryManagementService as cats,authService as auth,cashInService as cash,expenseService as expenses,createStaffWorkspaceService} from "@/services";
import {authRepository,catalogRepository,transactionRepository} from "@/repositories";
import {fixture,current,save,sessionKey,financial,account,yoga,item,ledgerKey,today} from "../fixtures/access.mjs";
import {DEMO_CREDENTIAL_STORAGE_KEY as credKey} from "@/stores/credential-storage";

const category={name:"Test category",usage:"both",departmentId:"dept_wellness"};
const reset=(user,newPassword=crypto.randomUUID())=>({userId:user.id,newPassword,confirmPassword:newPassword,confirmed:true,expectedCatalogRevision:current().catalogRevision});
const edit=user=>({userId:user.id,name:user.name,username:user.username,departmentId:user.departmentId,categoryAssignments:[yoga]});
const activate=(user,active)=>staff.setStaffActivation({userId:user.id,active,confirmed:true});
const change=(usage,name="Yoga")=>cats.updateCategory({categoryId:yoga.categoryId,usage,name,confirmedAccessImpact:true});
const toggle=active=>cats.setCategoryActivation({categoryId:yoga.categoryId,active,confirmed:true});

test("D account validation, explicit grants and normalized reservations",async t=>{
  const {as,admin,wellness,login}=await fixture(t);
  as(admin);
  const initial=financial();
  for(const invalid of [{name:""},{username:""},{initialPassword:""},{departmentId:""},{departmentId:"unknown"},{username:admin.username},{username:wellness.username.toUpperCase()},{categoryAssignments:[{...yoga,categoryId:"unknown"}]},{categoryAssignments:[{...yoga,categoryId:"cat_ip"}]}]){
    await assert.rejects(staff.createStaffAccount({...account(),...invalid}));
  }
  assert.equal(current().auditEvents.length,0);
  const input={...account(),username:"  Test01 ",role:"admin"};
  const {user}=await staff.createStaffAccount(input);
  assert.equal(user.role,"staff");
  assert.equal(user.username,"Test01");
  await assert.rejects(staff.createStaffAccount({...account(),username:"test01"}));
  const none=await staff.createStaffAccount({...account(),categoryAssignments:[]});
  assert.ok(!current().catalogPermissions.some(p=>p.userId===none.user.id));
  assert.ok(await login(user,input.initialPassword));
  assert.equal(financial(),initial);
});

test("E F password rotation, stale reset, revocation, deactivation and reactivation",async t=>{
  const {as,admin,wellness,login,password,data}=await fixture(t);
  const initial=financial();
  assert.ok(await login(wellness));
  const previous=data.get(sessionKey);
  as(admin);
  const input=reset(wellness);
  await assert.rejects(staff.resetStaffPassword({...input,newPassword:""}));
  await assert.rejects(staff.resetStaffPassword(reset(admin)));
  await staff.resetStaffPassword(input);
  await assert.rejects(staff.resetStaffPassword(input));
  assert.equal(current().auditEvents.filter(e=>e.eventType==="staff_password_reset").length,1);
  data.set(sessionKey,previous);
  assert.equal((await auth.getSession()).data,null);
  assert.ok(!await login(wellness,password));
  assert.ok(await login(wellness,input.newPassword));
  const active=data.get(sessionKey);
  as(admin);
  await assert.rejects(staff.setStaffActivation({userId:wellness.id,active:false,confirmed:false}));
  await activate(wellness,false);
  data.set(sessionKey,active);
  assert.equal((await auth.getSession()).data,null);
  assert.ok(!await login(wellness,input.newPassword));
  as(admin);
  await assert.rejects(staff.createStaffAccount({...account(),username:wellness.username}));
  await activate(wellness,true);
  assert.ok(await login(wellness,input.newPassword));
  assert.ok(![...data.values()].some(v=>v.includes(input.newPassword)||v.includes(password)));
  assert.equal(initial,financial());
});

test("H I M N catalog edits preserve ledger, identity, attribution and audit privacy",async t=>{
  const {admin,as,wellness,login,data}=await fixture(t);
  as(admin);
  const initial=financial(),input=account(),created=await staff.createStaffAccount(input);
  const pw=reset(created.user);
  await staff.resetStaffPassword(pw);
  const renamed={...edit(wellness),username:"qa.renamed",name:"Renamed Tester"};
  await staff.updateStaffAccount(renamed);
  assert.equal(financial(),initial);
  const move={...renamed,departmentId:"dept_pharmacy",categoryAssignments:[{categoryId:"cat_ip",canCashIn:true,canExpense:false}]};
  await assert.rejects(staff.updateStaffAccount(move));
  await assert.rejects(staff.updateStaffAccount({...move,confirmDepartmentChange:true,categoryAssignments:[yoga]}));
  await staff.updateStaffAccount({...move,confirmDepartmentChange:true});
  as(wellness);
  assert.equal((await auth.getSession()).data,null);
  assert.ok(await login(renamed));
  assert.ok(!(await cash.createCashIn(item())).ok);
  assert.ok(!(await expenses.createExpense(item())).ok);
  as(admin);
  await activate(wellness,false);
  await activate(wellness,true);
  const {category:cat}=await cats.createCategory(category);
  assert.ok(!current().catalogPermissions.some(p=>p.categoryId===cat.id));
  await change("cash_in","Historical Yoga");
  await toggle(false);
  await toggle(true);
  assert.equal(financial(),initial);
  const events=current().auditEvents.filter(e=>e.entityType!=="session");
  const kinds=events.map(e=>e.eventType);
  for(const kind of ["staff_account_created","staff_password_reset","staff_details_updated","staff_department_changed","staff_categories_updated","staff_deactivated","staff_activated","category_created","category_updated","category_deactivated","category_activated"]) assert.ok(kinds.includes(kind),kind);
  assert.equal(new Set(events.map(e=>e.id)).size,events.length);
  for(const e of events){
    assert.equal(e.actorUserId,admin.id);
    assert.ok(e.entityId && Number.isFinite(Date.parse(e.occurredAt)) && e.afterValues);
    assert.ok(!/saltBase64|hashBase64|verifier|token/i.test(JSON.stringify(e)));
  }
  for(const secret of [pw.newPassword,input.initialPassword]) assert.ok(![...data.values()].some(v=>v.includes(secret)));
  console.log("Admin-only changes: initial and final 2200000 paise, unchanged financial records");
});

test("G category validation, deactivation, dormant restoration and usage",async t=>{
  const {as,admin,wellness}=await fixture(t);
  as(admin);
  for(const invalid of [{name:" yOgA "},{name:" "},{departmentId:"unknown"},{usage:"unknown"}]) await assert.rejects(cats.createCategory({...category,...invalid}));
  await assert.rejects(change("unknown"));
  await assert.rejects(cats.updateCategory({...category,categoryId:yoga.categoryId,departmentId:"dept_pharmacy"}));
  await toggle(false);
  await assert.rejects(staff.createStaffAccount(account()));
  await toggle(true);
  assert.ok(current().catalogPermissions.some(p=>p.userId===wellness.id&&p.categoryId===yoga.categoryId&&p.canCashIn));
});

for(const scenario of ["grant removal","deactivate category","withdraw expense","withdraw collection","deactivate user","reset password"]){
  test("G stale form after "+scenario,async t=>{
    const {as,admin,wellness}=await fixture(t);
    as(wellness);
    const input=item(),initial=financial();
    as(admin);
    if(scenario==="grant removal") await staff.updateStaffAccount({...edit(wellness),categoryAssignments:[]});
    if(scenario==="deactivate category") await toggle(false);
    if(scenario==="withdraw expense") await change("cash_in");
    if(scenario==="withdraw collection") await change("expense");
    if(scenario==="deactivate user") await activate(wellness,false);
    if(scenario==="reset password") await staff.resetStaffPassword(reset(wellness));
    const count=current().auditEvents.length;
    as(wellness);
    if(scenario!=="withdraw expense") assert.ok(!(await cash.createCashIn(input)).ok);
    if(scenario!=="withdraw collection") assert.ok(!(await expenses.createExpense(input)).ok);
    assert.equal(financial(),initial);
    assert.equal(current().auditEvents.filter(e=>e.entityType!=="session").length,count);
  });
}

test("Authorized current-day collection and expense still work",async t=>{
  const {as,wellness}=await fixture(t);as(wellness);
  const before=current();
  for(const result of [await cash.createCashIn(item()),await expenses.createExpense(item())]) assert.ok(result.ok,result.error?.code);
  assert.equal(current().transactions.length,before.transactions.length+2);
  assert.equal(current().notifications.length,before.notifications.length+1);
});

test("K failed credential or ledger writes roll back create and reset",async t=>{
  const {as,admin,wellness,data,storage}=await fixture(t);
  as(admin);
  const set=storage.setItem;
  for(const key of [ledgerKey,credKey]){
    storage.setItem=(k,v)=>{if(k===key) throw Error("quota"); set(k,v)};
    for(const run of [()=>staff.createStaffAccount(account()),()=>staff.resetStaffPassword(reset(wellness)),()=>key===ledgerKey?cats.createCategory(category):staff.createStaffAccount(account())]){
      const before=JSON.stringify([...data]);
      await assert.rejects(run());
      assert.ok(before===JSON.stringify([...data]));
    }
  }
  storage.setItem=set;
  data.set(ledgerKey,"{");
  await assert.rejects(cats.createCategory(category));
  assert.equal(data.get(ledgerKey),"{");
});

test("L account change while reading a receipt",async t=>{
  const {as,wellness,pharmacy}=await fixture(t);
  const ledger=current(),tx=ledger.transactions.find(x=>x.type==="expense"&&x.businessDate===today);
  tx.receiptAttachment={id:"qa-photo",fileName:"sample.png",mimeType:"image/png",sizeBytes:1};
  save(ledger);
  const own=tx.actorUserId===wellness.id?wellness:pharmacy;
  as(own);
  let read=false;
  const service=createStaffWorkspaceService({authRepo:authRepository,catalogRepo:catalogRepository,txRepo:transactionRepository,receiptStorage:{async getReceiptBlob(){read=true;as(own===wellness?pharmacy:wellness);return new Blob(["x"]);}}});
  const result=await service.getAuthorizedReceiptBlob(tx.id);
  assert.ok(read&&!result.ok);
});

test("L sign-out during account preparation cancels the save",async t=>{
  const {as,admin}=await fixture(t);as(admin);
  const pending=staff.createStaffAccount(account());
  await new Promise(resolve=>setImmediate(resolve));
  as(null);
  await assert.rejects(pending);
  assert.equal(current().catalogUsers.length,3);
});

test("I inactive historical filters, stale report and stable report totals",async t=>{
  const {reportService}=await import("@/services");
  const {buildDefaultReportConfiguration}=await import("@/lib/reports");
  const {as,admin,wellness}=await fixture(t);
  as(admin);
  const config=buildDefaultReportConfiguration();
  const before=(await reportService.getReportPreviewData(config)).data.report;
  await activate(wellness,false);
  await toggle(false);
  const options=(await reportService.getReportBuilderOptions()).data;
  assert.ok(options.categories.some(c=>c.id===yoga.categoryId&&!c.active));
  assert.ok(options.staffMembers.some(u=>u.id===wellness.id&&!u.active));
  assert.ok(!(await reportService.verifyPdfDownloadAuthorization(before)).ok);
  const after=(await reportService.getReportPreviewData(config)).data.report;
  assert.deepEqual(after.globalSummary,before.globalSummary);
  assert.equal(after.globalSummary.periodEndingBalancePaise,2200000);
});

test("I transaction-time snapshots survive identity and catalog edits",async t=>{
  const {as,admin,wellness}=await fixture(t);
  as(wellness);
  const result=await cash.createCashIn(item());
  assert.ok(result.ok);
  const tx=current().transactions.find(x=>x.actorNameSnapshot===wellness.name);
  assert.ok(tx && tx.departmentNameSnapshot && tx.categoryNameSnapshot==="Yoga");
  as(admin);
  await staff.updateStaffAccount({...edit(wellness),name:"Changed Name"});
  await change("both","Changed category");
  assert.deepEqual(current().transactions.find(x=>x.id===tx.id),tx);
});
