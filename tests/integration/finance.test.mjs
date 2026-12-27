import {closingService,createCashInService,categoryManagementService} from "@/services";
import {validateReceiptAttachment,RECEIPT_MAX_BYTES} from "@/stores/receipt-storage";
import {notificationRepository} from "@/repositories";
import {createAdminDashboardService} from "@/services";
import {historyService,reportService,adminDashboardService} from "@/services";
import {buildDefaultReportConfiguration} from "@/lib/reports";
import {MockTransactionRepository} from "@/repositories/mock/mock-transaction-repository";
import {notificationService,buildHandoverSourceOptions} from "@/services";
import {computeAdminStaffSummaries,computeAdminDepartmentSummaries} from "@/lib/ledger";
import test from "node:test";
import assert from "node:assert/strict";
import {fixture,item,save,current,today,account,ledgerKey} from "../fixtures/access.mjs";
import {addDaysToBusinessDate,getCurrentBusinessDateIST} from "@/lib/dates";
import {parseRupeesToPaise} from "@/lib/money";
import {entryImpact} from "@/lib/entry-impact";
import {cashInService,expenseService,handoverService,authService,staffManagementService,createExpenseService} from "@/services";
import {authRepository,catalogRepository,transactionRepository} from "@/repositories";

const yesterday=addDaysToBusinessDate(today,-1);
const adminItem=(amount,extra={})=>({...item(),departmentId:"dept_wellness",amountInput:String(amount),...extra});
const cash=(n,x)=>cashInService.createCashIn(adminItem(n,x));
const spend=(n,x)=>expenseService.createExpense(adminItem(n,x));
const hand=(n,x)=>handoverService.createHandover(adminItem(n,{sourceKey:"shared_counter",physicalReceiptConfirmed:true,...x}));
const batch={departmentId:"dept_pharmacy",categoryId:"cat_ip",collectionMode:"consolidated",consolidatedReference:"ABC-123",confirmNoOverlap:true,salesCountInput:"4"};
const ok=r=>assert.ok(r.ok,r.error?.message);
const balance=(day=today)=>current().transactions.filter(t=>t.businessDate===day).reduce((s,t)=>s+(t.type==="cash_in"?1:-1)*t.amountPaise,current().openingBalanceByDate[day]);
async function setup(t,opening=5000){
  const f=await fixture(t);f.as(f.admin);
  const s=current(), c=s.closingsByDate[today];
  s.transactions=[];s.notifications=[];s.idempotencyReceipts={};
  s.openingBalanceByDate={[today]:opening*100};
  s.closingsByDate={[today]:{...c,status:"open",openingBalancePaise:opening*100}};
  save(s);return f;
}
function history(opening=10000,secondExpense=500,status="open",first="open"){
  const s=current(),c=s.closingsByDate[today];
  for(const [day,start,inc,out,stage] of [[yesterday,opening,2000,1000,first],[today,opening+1000,3000,secondExpense,status]]){
    s.openingBalanceByDate[day]=start*100;
    s.closingsByDate[day]={...c,businessDate:day,id:day,openingBalancePaise:start*100,status:stage};
    for(const [type,value] of [["expense",out],["cash_in",inc]]) s.transactions.push({type,amountPaise:value*100,businessDate:day,id:crypto.randomUUID(),actorUserId:s.catalogUsers[1].id,departmentId:"dept_wellness",categoryId:"cat_yoga",createdAt:new Date().toISOString()});
  }
  save(s);
}
function historical(n,type="expense"){
  const input=adminItem(n,{businessDate:yesterday,backdateReason:"Late posting",amountPaise:n*100});
  return {...input,previewRevision:entryImpact(current(),input,type,today).revision};
}
test("F12.2 workflow nine writes and three expense alerts",async t=>{
  const {admin,wellness,pharmacy,as}=await setup(t,10000);
  as(wellness);ok(await cash(8500));
  as(pharmacy);ok(await cash(3200,{departmentId:pharmacy.departmentId,categoryId:"cat_op"}));ok(await cash(6800,batch));
  as(admin);ok(await cash(1000));
  as(wellness);ok(await spend(1250));
  as(pharmacy);ok(await spend(750,{departmentId:pharmacy.departmentId,categoryId:"cat_pharmacy_supplies"}));
  as(admin);ok(await spend(500));ok(await hand(8000));ok(await hand(5000));
  const {transactions:tx,notifications,auditEvents}=current();
  assert.equal(balance(),1400000);assert.equal(notifications.length,3);
  const params={businessDate:today,transactions:tx,departments:await catalogRepository.listDepartments(),users:current().catalogUsers};
  assert.deepEqual(computeAdminStaffSummaries(params).map(s=>s.cashInTotalPaise),[850000,1000000]);
  assert.equal(computeAdminDepartmentSummaries(params).find(s=>s.departmentId===wellness.departmentId).cashInTotalPaise,950000);
  assert.equal(new Set(tx.map(x=>x.id)).size,9);
  for(const x of tx) assert.ok(auditEvents.some(e=>e.actorUserId===x.actorUserId && e.relatedTransactionIds?.includes(x.id)));
  const sum=list=>list.reduce((s,x)=>s+x.amountPaise,0);
  assert.deepEqual(["cash_in","expense","handover"].map(k=>sum(tx.filter(x=>x.type===k))),[1950000,250000,1300000]);
  assert.deepEqual([admin,wellness,pharmacy].map(u=>sum(tx.filter(x=>x.actorUserId===u.id&&x.type==="cash_in"))),[100000,850000,1000000]);
  assert.equal(sum(tx.filter(x=>x.departmentId===wellness.departmentId && x.type==="expense")),175000);
});
for(const [id,fn,n,end,final,status] of [["A",cash,500,11500,14000],["B",spend,750,10250,12750],["G",cash,500,11500,14000,"submitted"]]){
  test("Backdate "+id,async t=>{
    await setup(t);history(10000,500,status);
    const before=current().transactions;
    const issued=(await reportService.generateFinancialReport(buildDefaultReportConfiguration())).data.report;
    ok(await fn(n,historical(n,fn===cash?"cash_in":"expense")));
    const s=current();
    assert.deepEqual(s.transactions.slice(0,4),before);
    assert.equal((await reportService.verifyPdfDownloadAuthorization(issued)).ok,false);
    const report=await reportService.generateFinancialReport(buildDefaultReportConfiguration());ok(report);
    assert.equal(report.data.report.globalSummary.periodEndingBalancePaise,final*100);
    assert.equal(balance(yesterday),end*100);assert.equal(s.openingBalanceByDate[today],end*100);
    assert.equal(balance(),final*100);assert.equal(s.transactions.at(-1).backdateReason,"Late posting");
    if(status){assert.ok(s.closingsByDate[today].staleExpectedBalanceFlag);assert.ok(!(await cash(1)).ok)}
  });
}
for(const [id,args] of [["C",[0]],["D",[10000,13500]],["E",[10000,500,"open","submitted"]],["E locked",[10000,500,"open","locked"]],["F",[10000,500,"locked"]],["H",[]]]){
  test("Backdate rejection "+id,async t=>{
    await setup(t);history(...args);
    if(id==="C"){
      const s=current();
      s.transactions=s.transactions.filter(tx=>tx.businessDate!==today || tx.type==="cash_in");
      s.transactions.find(tx=>tx.businessDate===today).amountPaise=500000;
      save(s);assert.equal(balance(yesterday),100000);assert.equal(balance(),600000);
    }
    const input=id.startsWith("E")||id==="H"?{businessDate:id==="H"?addDaysToBusinessDate(today,-9):yesterday,previewRevision:"invalid",backdateReason:"Test"}:historical(1500);
    const before=current();assert.ok(!(await spend(1500,input)).ok);assert.deepEqual(current(),before);
  });
}
for(const [id,start,a,b,results] of [
  ["A",5000,()=>spend(4000),()=>spend(3000),[1000,2000]],
  ["B",10000,()=>spend(4000),()=>hand(8000),[6000,2000]],
  ["C",5000,()=>hand(4000),()=>hand(4000),[1000]],
  ["D",5000,()=>cash(1000),()=>cash(2000),[8000]],
  ["E",5000,()=>spend(2000),()=>spend(3000),[0]],
  ["F",5000,()=>spend(500,{idempotencyKey:"dup"}),()=>spend(500,{idempotencyKey:"dup"}),[4500]],
  ["G",5000,()=>cash(500,batch),()=>cash(500,{...batch,consolidatedReference:" abc-123 "}),[5500]],
]){
  test("Q10 "+id,async t=>{
    await setup(t,start);const r=await Promise.all([a(),b()]);
    assert.equal(r.filter(x=>x.ok).length,"DEF".includes(id)?2:1);
    assert.ok(results.includes(balance()/100));assert.equal(current().transactions.length,"DE".includes(id)?2:1);
    assert.equal(current().notifications.length,current().transactions.filter(x=>x.type==="expense").length);
  });
}
test("Q10 I J K submission, stale impact and catalog interleaving",async t=>{
  await setup(t);history();
  const draft=historical(100);
  ok(await cash(50));assert.ok(!(await spend(100,draft)).ok);
  const locks=navigator.locks;
  for(const change of [s=>s.closingsByDate[today].status="submitted",s=>{s.closingsByDate[today].status="open";s.catalogCategories.find(c=>c.id==="cat_yoga").active=false}]){
    const s=current();s.closingsByDate[today].status="open";save(s);
    Object.defineProperty(navigator,"locks",{configurable:true,value:{request:(name,op)=>locks.request(name,()=>{const fresh=current();change(fresh);save(fresh);return op()})}});
    try{assert.ok(!(await cash(5)).ok)}finally{delete navigator.locks}
    assert.equal(balance(),1355000);
  }
});
test("P3 third Staff and P2 restrictions",async t=>{
  const {as,wellness}=await setup(t);
  await staffManagementService.createStaffAccount(account());
  const third=current().catalogUsers.at(-1);assert.equal(current().catalogUsers.filter(u=>u.active&&u.role==="staff").length,3);
  assert.equal(buildHandoverSourceOptions(current().catalogUsers,await catalogRepository.listDepartments()).length,4);
  as(third);ok(await cash(10));as(wellness);ok(await cash(11));
  assert.deepEqual(current().transactions.map(x=>x.actorUserId),[third.id,wellness.id]);assert.equal(balance(),502100);
  assert.ok(!(await cash(10,batch)).ok);assert.ok(!(await spend(1,{businessDate:yesterday})).ok);
});
test("Q4 session events and privacy",async t=>{
  const {login,wellness,as,password}=await setup(t);
  assert.ok(await login(wellness));await authRepository.denied("admin");ok(await authService.signOut());
  as(wellness,99);await Promise.all([authService.getSession(),authService.getSession()]);
  assert.deepEqual(current().auditEvents.map(e=>e.eventType),["login","access_denied","logout","session_revoked"]);
  assert.ok(!JSON.stringify(current()).includes(password));assert.equal(balance(),500000);
});
test("Storage, receipt compensation and unsupported coordinator",async t=>{
  const {storage,data}=await setup(t);
  const staged=new Set();
  const svc=createExpenseService({authRepo:authRepository,catalogRepo:catalogRepository,txRepo:transactionRepository,receiptStorage:{
    saveReceipt:async r=>staged.add(r.id),deleteReceipt:async()=>staged.clear()
  }});
  const original=data.get(ledgerKey);
  storage.setItem=()=>{throw Error("quota")};
  assert.ok(!(await svc.createExpense(adminItem(1,{receiptFile:new File([Buffer.from("89504e470d0a1a0a","hex")],"qa.png",{type:"image/png"})}))).ok);
  assert.equal(staged.size,0);
  Object.defineProperty(navigator,"locks",{configurable:true,value:undefined});
  try{for(const fn of [cash,spend,hand]) assert.ok(!(await fn(1)).ok)}finally{delete navigator.locks}
  assert.equal(data.get(ledgerKey),original);
  for(const raw of ["{",JSON.stringify({...current(),transactions:[{id:"x",amountPaise:1.5}]})]){
    data.set(ledgerKey,raw);assert.throws(current);assert.equal(data.get(ledgerKey),raw);
  }
});
test("Paise boundaries, IST rollover and overdraft",async t=>{
  await setup(t);
  for(const x of ["0","-1","1.001","1e4","1,2","NaN","Infinity","100000000000000"])assert.ok(!parseRupeesToPaise(x).ok,x);
  assert.equal(parseRupeesToPaise("0.01").paise,1);
  for(const fn of [cash,spend,hand])assert.ok(!(await fn(1,{openedBusinessDate:yesterday})).ok);
  for(const fn of [spend,hand])assert.ok(!(await fn("5000.01")).ok);
  assert.equal(getCurrentBusinessDateIST(new Date("2026-01-31T18:29:59Z")),"2026-01-31");
  assert.equal(getCurrentBusinessDateIST(new Date("2026-01-31T18:30:00Z")),"2026-02-01");
});

test("E021 E023 E031 E035 fresh keys, alert retries and reviewed full handover",async t=>{
  const {as,wellness}=await setup(t);
  ok(await cash(1));ok(await cash(1));
  const x=adminItem(2);
  ok(await spend(2,x));ok(await spend(2,x));
  assert.ok(!(await spend(3,{idempotencyKey:x.idempotencyKey})).ok);
  assert.equal(current().notifications.length,1);
  const alert=current().notifications[0];
  assert.equal(alert.readAt,null);assert.equal(alert.relatedTransactionId,current().transactions.at(-1).id);
  ok(await notificationService.markNotificationRead(alert.id));
  ok(await notificationService.markNotificationRead(alert.id));
  assert.ok(current().notifications[0].readAt);
  assert.ok(!(await hand(5000,{reviewedBalancePaise:499900})).ok);
  assert.ok(!(await hand(1,{physicalReceiptConfirmed:false})).ok);
  assert.ok(!(await hand(1,{businessDate:yesterday})).ok);
  assert.ok(!(await hand(1,{sourceKey:"missing"})).ok);
  const full=adminItem(5000);
  ok(await hand(5000,full));ok(await hand(5000,full));assert.equal(balance(),0);
  assert.ok(!(await hand(0.01)).ok);assert.equal(current().notifications.length,1);
  as(wellness);assert.ok(!(await notificationService.getAdminNotificationById(alert.id)).ok);
  assert.ok(!(await hand(1)).ok);
});

test("E027 E033 queued IST rollover and invalid dates",async t=>{
  await setup(t);history();
  for(const businessDate of ["2025-02-29",addDaysToBusinessDate(today,1),yesterday]){
    assert.ok(!(await cash(1,{businessDate,backdateReason:" "})).ok);
  }
  const before=current();
  let day=today;
  const txRepo=new MockTransactionRepository({dateProvider:()=>day});
  const svc=createExpenseService({authRepo:authRepository,catalogRepo:catalogRepository,txRepo,dateProvider:()=>day});
  const locks=navigator.locks;
  Object.defineProperty(navigator,"locks",{configurable:true,value:{request:(name,op)=>locks.request(name,()=>{day=addDaysToBusinessDate(today,1);return op()})}});
  try{assert.ok(!(await svc.createExpense(adminItem(1))).ok)}finally{delete navigator.locks}
  assert.deepEqual(current(),before);
});

test("E026 failure preserves backdate, notification and audit together then retries once",async t=>{
  const {storage,data}=await setup(t);history();
  const draft=historical(10);
  const baseline=data.get(ledgerKey),write=storage.setItem;
  storage.setItem=()=>{throw Error("quota")};
  assert.ok(!(await spend(10,draft)).ok);assert.equal(data.get(ledgerKey),baseline);
  storage.setItem=write;
  ok(await spend(10,draft));ok(await spend(10,draft));
  assert.equal(balance(),1349000);assert.equal(current().notifications.length,1);assert.equal(current().auditEvents.length,1);
  const original=current();
  for(const corrupt of [s=>s.version=-1,s=>delete s.openingBalanceByDate[today],s=>s.transactions[0].amountPaise=-1,
    s=>delete s.transactions[0].id,s=>s.transactions.push(s.transactions[0]),s=>s.idempotencyReceipts.x="missing"]){
    const s=structuredClone(original);corrupt(s);const raw=JSON.stringify(s);data.set(ledgerKey,raw);
    assert.throws(current);assert.equal(data.get(ledgerKey),raw);
  }
  storage.getItem=()=>{throw Error("read")};assert.throws(current);
});

test("F6 Pharmacy categories, count, overlap and scoped references",async t=>{
  const {pharmacy,as}=await setup(t);
  for(const categoryId of ["cat_ip","cat_op","cat_counter_sale"]){
    ok(await cash(1,{departmentId:"dept_pharmacy",categoryId}));
    ok(await cash(2,{...batch,categoryId,consolidatedReference:categoryId}));
  }
  for(const extra of [{salesCountInput:"0"},{salesCountInput:"1.1"},{confirmNoOverlap:false},{consolidatedReference:"  "},{categoryId:"cat_yoga",departmentId:"dept_wellness"}])
    assert.ok(!(await cash(1,{...batch,...extra})).ok);
  as(pharmacy);assert.ok(!(await cash(1,{...batch,consolidatedReference:" CAT_IP "})).ok);
  assert.equal(balance(),500900);
});

test("Q4 failed logout audit clears local identity without claiming success",async t=>{
  const {storage}=await setup(t);
  storage.setItem=()=>{throw Error("quota")};
  assert.ok(!(await authService.signOut()).ok);
  assert.equal(await authRepository.getSession(),null);
});

test("E034 dashboard, filtered history and report share current total",async t=>{
  const {admin}=await setup(t);history();
  ok(await cash(500,historical(500,"cash_in")));ok(await spend(750));
  const dash=await adminDashboardService.getAdminDashboardData();ok(dash);
  const past=await historyService.getAdminHistoryTransactions({datePreset:"custom",fromDate:yesterday,toDate:yesterday});ok(past);
  assert.equal(dash.data.sharedCounter.sharedCashBalancePaise,1325000);
  assert.equal(past.data.liveSharedCounter.sharedCashBalancePaise,1325000);
  const earlier=past.data.transactions.find(tx=>tx.actorUserId===admin.id);
  assert.equal(earlier.backdateReason,"Late posting");
  assert.equal(earlier.businessDate,yesterday);
  const opts=await reportService.getReportBuilderOptions();ok(opts);
  assert.ok(!opts.data.staffMembers.some(u=>u.id===admin.id));
  const report=await reportService.generateFinancialReport(buildDefaultReportConfiguration());ok(report);
  const g=report.data.report.globalSummary;
  assert.deepEqual([g.periodOpeningBalancePaise,g.globalCashInPaise,g.globalExpensePaise,g.periodEndingBalancePaise],[1150000,300000,125000,1325000]);
});

test("E036 no Web Locks rejects writes even when storage works",async t=>{
  await setup(t);
  const before=current();
  Object.defineProperty(navigator,"locks",{configurable:true,value:undefined});
  try{
    for(const fn of [cash,spend,hand]){
      const r=await fn(1);assert.ok(!r.ok);assert.match(r.error.message,/Web Locks/);
    }
  }finally{delete navigator.locks}
  assert.deepEqual(current(),before);
});

test("F8 refused receipt staging and unsupported or empty files",async t=>{
  await setup(t);
  const before=current();
  let attempts=0;
  const svc=createExpenseService({authRepo:authRepository,catalogRepo:catalogRepository,txRepo:transactionRepository,receiptStorage:{
    saveReceipt:async()=>{attempts++;throw Error("storage unavailable")}
  }});
  for(const receiptFile of [new File([],"empty.png",{type:"image/png"}),new File(["test"],"example.txt",{type:"text/plain"}),new File([Buffer.from("89504e470d0a1a0a","hex")],"test.png",{type:"image/png"})]){
    assert.ok(!(await svc.createExpense(adminItem(1,{receiptFile}))).ok);
  }
  assert.equal(attempts,1);assert.deepEqual(current(),before);
});

test("F13 alert attribution and read all, historical event time",async t=>{
  const {admin,as,wellness}=await setup(t);history();
  ok(await spend(50,historical(50)));
  as(wellness);ok(await spend(25,{recipient:"Example",remarks:"Fixture"}));as(admin);
  const entries=current().transactions.slice(-2);
  for(const [i,tx] of entries.entries()){
    const alert=current().notifications.find(x=>x.relatedTransactionId===tx.id);
    for(const field of ["actorUserId","categoryId","departmentId","amountPaise","businessDate","createdAt"])
      assert.equal(alert[field],tx[field]);
    assert.equal(alert.transactionRef,tx.referenceCode);
    assert.equal(alert.balanceSnapshotAtEventPaise,[1095000,1342500][i]);
    assert.equal(getCurrentBusinessDateIST(new Date(alert.createdAt)),today);
    assert.equal(alert.hasReceipt,false);
    ok(await notificationService.getAdminNotificationDetail(alert.id));
  }
  assert.equal((await notificationService.getAdminUnreadCount()).data,2);
  ok(await notificationService.markAllNotificationsRead());
  assert.equal((await notificationService.getAdminUnreadCount()).data,0);
  assert.equal(balance(),1342500);
});

test("F5 F6 invalid payloads and independent daily Pharmacy scopes",async t=>{
  await setup(t);history();
  const before=current();
  for(const x of [{customerName:" "},{departmentId:"missing"},{categoryId:"missing"},{departmentId:"dept_pharmacy",categoryId:"cat_pharmacy_supplies"}])
    assert.ok(!(await cash(10,x)).ok);
  for(const x of [{purpose:" "},{categoryId:"missing"},{departmentId:"dept_pharmacy",categoryId:"cat_ip"}])
    assert.ok(!(await spend(10,x)).ok);
  assert.deepEqual(current(),before);
  const earlier={...historical(10,"cash_in"),...batch,salesCountInput:undefined};
  earlier.previewRevision=entryImpact(current(),earlier,"cash_in",today).revision;
  ok(await cash(10,earlier));ok(await cash(10,earlier));
  assert.ok(!(await cash(10,{...earlier,remarks:"Different"})).ok);
  ok(await cash(10,batch));
  assert.equal(balance(),1352000);
  const s=current();s.closingsByDate[yesterday].recountRequested=true;save(s);
  assert.ok(!(await cash(10,{...earlier,idempotencyKey:crypto.randomUUID()})).ok);
});

test("F8 revoke during receipt staging, missing blob and late access",async t=>{
  const {admin,as,wellness}=await setup(t);
  const deps={authRepo:authRepository,catalogRepo:catalogRepository,txRepo:transactionRepository,notificationRepo:notificationRepository};
  const receiptFile=new File([Buffer.from("89504e470d0a1a0a","hex")],"test.png",{type:"image/png"});
  const files=new Set();
  let revoke=true;
  const receiptStorage={
    saveReceipt:async r=>{files.add(r.attachmentId);if(revoke)as(wellness)},
    deleteReceipt:async id=>files.delete(id),
    getReceiptBlob:async()=>null
  };
  const service=createExpenseService({...deps,receiptStorage});
  assert.ok(!(await service.createExpense(adminItem(100,{receiptFile}))).ok);
  assert.equal(files.size,0);assert.equal(balance(),500000);
  revoke=false;as(admin);
  ok(await service.createExpense(adminItem(100,{receiptFile})));
  const tx=current().transactions.at(-1);
  assert.ok(files.has(tx.receiptAttachment.id));
  assert.ok(current().notifications[0].hasReceipt);
  const dashboard=createAdminDashboardService({...deps,receiptStorage});
  assert.equal((await dashboard.getAuthorizedAdminReceiptBlob(tx.id)).error.code,"not_found");
  receiptStorage.getReceiptBlob=async()=>{as(wellness);return receiptFile};
  assert.ok(!(await dashboard.getAuthorizedAdminReceiptBlob(tx.id)).ok);
});

test("F9 frozen day and storage failures reject outgoing writes",async t=>{
  const {storage}=await setup(t);
  for(const status of ["locked","submitted","open"]){
    const s=current();s.closingsByDate[today].status=status;save(s);
    if(status==="open") storage.setItem=()=>{throw Error("quota")};
    for(const fn of [cash,spend,hand])assert.ok(!(await fn(10)).ok);
    assert.deepEqual(current(),s);
  }
});

test("F8 5 MiB receipt cap before staging",async t=>{
  await setup(t);
  const check=n=>validateReceiptAttachment(new File([new Uint8Array(n)],"sample.jpg",{type:"image/jpeg"}));
  assert.equal((await check(RECEIPT_MAX_BYTES)).ok,true);
  assert.equal((await check(RECEIPT_MAX_BYTES+1)).ok,false);
});

test("Q10 G two injected actor sessions share one coordinated repository",async t=>{
  const {admin,pharmacy}=await setup(t);
  // Isolate identities in Node. Real browser tabs share the same login reference.
  const txRepo=new MockTransactionRepository({adapter:{loadOrSeed:current,saveState:save}});
  function record(user){
    const authRepo={getSession:async()=>({user,signedInAt:"2026-12-12T09:30:00Z",sessionVersion:1})};
    return createCashInService({authRepo,catalogRepo:catalogRepository,txRepo}).createCashIn(adminItem(100,batch));
  }
  const results=await Promise.all([record(admin),record(pharmacy)]);
  assert.equal(results.filter(r=>r.ok).length,1);
  assert.equal(results.find(r=>!r.ok).error.code,"duplicate_reference");
  assert.equal(balance(),510000);
});

test("Q10 I submit closing while expense waits for lock",async t=>{
  await setup(t);
  const entered=Promise.withResolvers(),release=Promise.withResolvers(),locks=navigator.locks;
  Object.defineProperty(navigator,"locks",{configurable:true,value:{request:async(name,op)=>{
    entered.resolve();await release.promise;return locks.request(name,op);
  }}});
  const pending=spend(50);
  await entered.promise;
  delete navigator.locks;
  try {
    ok(await closingService.submitDailyClosing({...item(),actualCashInput:"5000",physicalCountConfirmed:true,reviewedExpectedPaise:500000}));
  }finally{release.resolve()}
  assert.ok(!(await pending).ok);
  assert.equal(current().closingsByDate[today].status,"submitted");
  assert.equal(balance(),500000);
});

test("Q10 J K simultaneous backdate, collection and catalog rename",async t=>{
  await setup(t);history();
  const earlier=historical(100);
  const [past,now]=await Promise.all([spend(100,earlier),cash(50),
    categoryManagementService.updateCategory({categoryId:"cat_food",name:"Updated food",usage:"both"})]);
  ok(now);
  assert.equal(balance(),past.ok?1345000:1355000);
  assert.equal(current().openingBalanceByDate[today],past.ok?1090000:1100000);
  assert.equal(current().catalogCategories.find(x=>x.id==="cat_food").name,"Updated food");
  assert.equal(current().auditEvents.length,past.ok?3:2);
});
