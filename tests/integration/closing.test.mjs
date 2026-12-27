import {ledgerStorageAdapter} from "@/stores/ledger-storage";
import {getCurrentBusinessDateIST} from "@/lib/dates";
import test from "node:test";
import assert from "node:assert/strict";
import {fixture,current,save,item,today,account,ledgerKey} from "../fixtures/access.mjs";
import {closingService as close,correctionService as corrections,cashInService,expenseService,handoverService,historyService,staffManagementService,notificationService,reportService} from "@/services";
import {transactionRepository as repo} from "@/repositories";
import {addDaysToBusinessDate} from "@/lib/dates";
import {buildDefaultReportConfiguration} from "@/lib/reports";

async function closingReport(){
  return ok(await reportService.generateFinancialReport(buildDefaultReportConfiguration("daily_closing"))).report.closingRows[0];
}
const prior=addDaysToBusinessDate(today,-1),key=()=>crypto.randomUUID();
const ok=r=>{assert.ok(r.ok,r.error?.message);return r.data};
const deny=r=>assert.equal(r.ok,false);
function balance(day=today,s=current()){
  return s.transactions.filter(x=>x.businessDate===day).reduce((v,x)=>v+x.amountPaise*(["expense","handover"].includes(x.type)?-1:1),s.openingBalanceByDate[day]);
}
async function setup(t,opening=14000){
  const f=await fixture(t),s=current();
  assert.equal(balance(),2200000);
  const c=s.closingsByDate[today];
  s.transactions=[];s.notifications=[];s.auditEvents=[];s.idempotencyReceipts={};
  s.openingBalanceByDate={[today]:opening*100};
  s.closingsByDate={[today]:{...c,openingBalancePaise:opening*100,expectedClosingPaise:opening*100}};
  save(s);f.as(f.admin);return f;
}
function twoDays(out=500){
  const s=current(),c=s.closingsByDate[today];
  for(const [day,opening,inc,expense] of [[prior,10000,2000,1000],[today,11000,3000,out]]){
    s.openingBalanceByDate[day]=opening*100;
    s.closingsByDate[day]={...c,id:"day"+day,businessDate:day,openingBalancePaise:opening*100,expectedClosingPaise:(opening+inc-expense)*100};
    for(const [type,n] of [["cash_in",inc],["expense",expense]]){
      s.transactions.push({type,id:key(),referenceCode:"QA-"+s.transactions.length,businessDate:day,createdAt:new Date().toISOString(),actorUserId:s.catalogUsers[1].id,categoryId:"cat_yoga",departmentId:"dept_wellness",amountPaise:n*100,...(type==="cash_in"?{customerName:"Example",collectionMode:"individual"}:{purpose:"Test"})});
    }
  }
  save(s);
}
const entry=(n,x)=>({...item(),departmentId:"dept_wellness",amountInput:String(n),...x});
const cash=(n,x)=>cashInService.createCashIn(entry(n,x));
const spend=(n,x)=>expenseService.createExpense(entry(n,x));
const hand=n=>handoverService.createHandover(entry(n,{sourceKey:"shared_counter",physicalReceiptConfirmed:true}));
const submit=(n,day=today,x={})=>close.submitDailyClosing({remarks:"Fictional physical count",targetBusinessDate:day,openedBusinessDate:today,physicalCountConfirmed:true,actualCashInput:String(n),reviewedExpectedPaise:balance(day),idempotencyKey:key(),...x});
const lockInput=(n,day=today)=>({businessDate:day,verifiedCashInput:String(n),physicalCashVerified:true,reviewedExpectedPaise:balance(day),reviewedRevisionNumber:current().closingsByDate[day].currentRevisionNumber??1,adjustmentReason:"Counted discrepancy",verifiedDiffersReason:"Physical recount",idempotencyKey:key()});
const lock=(n,day=today,x={})=>close.verifyAndLockClosing({...lockInput(n,day),...x});
const recount=(day=today)=>close.requestClosingRecount({businessDate:day,expectedRevisionNumber:1,reason:"Count again",idempotencyKey:key()});
const draft=(tx,n,x={})=>({originalTransactionId:tx.id,kind:n===null?"reversal_only":"reversal_and_replacement",amountInput:n===null?undefined:String(n),reason:"Fictional correction",openedBusinessDate:today,idempotencyKey:key(),...x});
async function reviewed(d){
  const preview=ok(await corrections.previewCorrectionImpact(d));
  return {...d,reviewRevision:preview.reviewRevision};
}
const commit=d=>corrections.commitAdminCorrection(d);
const request=(tx,n)=>corrections.createStaffCorrectionRequest({...draft(tx,n),transactionId:tx.id});

for(const [name,start,count] of [["A",14000,14000],["B",14000,13800],["C",14000,14300],["D",0,0],["E",500,0]]){
  test("E037–040 E048 closing "+name+" and G replay",async t=>{
    const {wellness,as,admin}=await setup(t,start);
    as(wellness);ok(await submit(count));deny(await lock(count));
    as(admin);const input=lockInput(count);
    delete input.verifiedDiffersReason;
    if(start===count)delete input.adjustmentReason;
    ok(await close.verifyAndLockClosing(input));const s=current();
    const row=await closingReport();
    assert.equal(row.expectedBeforeAdjustmentPaise,start*100);
    assert.equal(row.finalVerifiedBalancePaise,count*100);
    assert.equal(row.verifiedByName,admin.name);
    assert.equal(row.lockedAt,s.closingsByDate[today].verifiedAt);
    assert.equal(s.closingsByDate[today].finalClosingBalancePaise,count*100);
    assert.equal(balance(),count*100);
    assert.equal(ledgerStorageAdapter.loadOrSeed(addDaysToBusinessDate(today,1)).openingBalanceByDate[addDaysToBusinessDate(today,1)],count*100);
    assert.deepEqual(s.transactions.map(tx=>[tx.type,tx.amountPaise]),start===count?[]:[["adjustment",(count-start)*100]]);
    ok(await close.verifyAndLockClosing(input));assert.deepEqual(current(),s);
    deny(await submit(count));deny(await recount());deny(await lock(count));
    if(s.transactions.length)deny(await commit(draft(s.transactions[0],1)));
  });
}
test("E041 E042 F H I J recount, frozen mutations, override and stale revision",async t=>{
  const {as,wellness,admin}=await setup(t,13500);
  as(wellness);ok(await cash(500));const tx=current().transactions[0];
  deny(await submit(-1));deny(await submit(13800,today,{physicalCountConfirmed:false}));
  deny(await submit(13800,prior));ok(await submit(13800));
  // Branch from the original submission to check the independent override fixture.
  const submitted=current();
  as(admin);ok(await lock(13900));
  const verified=current().closingsByDate[today];
  assert.equal(verified.actualCountedPaise,1380000);
  assert.equal(verified.submissionRevisions[0].submittedByUserId,wellness.id);
  assert.equal(verified.verifiedCountOverrideReason,"Physical recount");
  assert.equal(verified.adjustmentPaise,-10000);
  assert.equal(verified.finalClosingBalancePaise,1390000);
  save(submitted);
  const stale=lockInput(13900);
  for(const state of ["submitted","recount"]){
    if(state==="recount"){as(admin);ok(await recount());deny(await lock(13900))}
    const open=await closingReport();
    assert.equal(open.finalVerifiedBalancePaise,null);assert.equal(open.verifiedCountPaise,null);
    assert.equal(open.submittedCountPaise,1380000);
    as(wellness);deny(await request(tx,100));deny(await spend(1));deny(await cash(1));
    as(admin);deny(await hand(1));deny(await commit(draft(tx,100)));deny(await spend(1));deny(await cash(1));
    assert.equal(balance(),1400000);
  }
  as(wellness);ok(await submit(13950));as(admin);
  deny(await close.verifyAndLockClosing(stale));
  deny(await lock(13900,today,{verifiedDiffersReason:""}));deny(await lock(13900,today,{adjustmentReason:""}));
  ok(await lock(13900));
  const c=current().closingsByDate[today];
  const override=await closingReport();
  assert.equal(override.submittedCountPaise,1395000);
  assert.equal(override.verifiedCountPaise,1390000);
  assert.deepEqual(c.submissionRevisions.map(r=>r.actualCountedPaise),[1380000,1395000]);
  assert.equal(c.verifiedCountPaise,1390000);assert.equal(balance(),1390000);
});
test("E044–047 chronological reconciliation and range totals",async t=>{
  await setup(t);twoDays();
  const s=current();s.transactions[0].amountPaise=400000;
  for(const [day,n] of [[prior,2000],[today,1000]])s.transactions.push({...s.transactions[0],id:key(),businessDate:day,type:"handover",amountPaise:n*100});
  save(s);assert.equal(balance(prior),1100000);
  ok(await submit(12500));deny(await lock(12500));
  ok(await submit(10800,prior));ok(await lock(10800,prior));
  assert.equal(current().openingBalanceByDate[today],1080000);
  assert.equal(balance(),1230000);assert.ok(current().closingsByDate[today].recountRequested);
  deny(await lock(12300));ok(await submit(12300));ok(await lock(12300));
  const config=buildDefaultReportConfiguration();
  config.dateRange={preset:"custom",fromDate:prior,toDate:today};
  const g=ok(await reportService.generateFinancialReport(config)).report.globalSummary;
  assert.deepEqual([g.periodOpeningBalancePaise,g.globalCashInPaise,g.globalExpensePaise,g.globalHandoverPaise,g.globalSignedAdjustmentsPaise,g.periodEndingBalancePaise],[1000000,700000,150000,300000,-20000,1230000]);
});
for(const [id,fn,n,next,result] of [["A",cash,5100,1500,11500],["B",spend,1200,800,9200],["C",cash,500,null,10000],["D",spend,500,null,10000],["E",cash,500,500,10500]]){
  test("E049–050 correction "+id+" H J retry and attribution",async t=>{
    const {admin}=await setup(t,10000);ok(await fn(n));const original=current().transactions[0];
    const input=await reviewed(draft(original,next,id==="E"?{customerName:"Corrected"}:{}));
    const before=await repo.getReportLedgerSnapshot();
    ok(await commit(input));const s=current();assert.equal(balance(),result*100);
    assert.equal(s.transactions[0].amountPaise,n*100);
    assert.equal(s.transactions[1].amountPaise,-n*100);
    assert.equal(s.transactions.length,next===null?2:3);
    assert.equal(s.correctionOperations[0].correctedByUserId,admin.id);
    assert.equal(s.correctionOperations[0].originalActorUserId,admin.id);
    assert.notEqual((await repo.getReportLedgerSnapshot()).snapshotRevisionId,before.snapshotRevisionId);
    ok(await commit(input));assert.deepEqual(current(),s);
    if(next!==null){
      deny(await commit({...input,amountInput:"999"}));
      ok(await commit(await reviewed(draft(s.transactions[2],100))));
      assert.equal(balance(),fn===cash?1010000:990000);
    }
  });
}
test("F G Staff request, rejection and resolution",async t=>{
  const {as,wellness,admin,pharmacy}=await setup(t);
  as(wellness);ok(await cash(200));const tx=current().transactions[0];
  as(pharmacy);deny(await request(tx,100));as(wellness);
  ok(await request(tx,100));deny(await request(tx,100));deny(await commit(draft(tx,100)));
  as(admin);const requestId=current().correctionRequests[0].id;
  ok(await corrections.rejectCorrectionRequest({requestId,reason:"Verified original",idempotencyKey:key()}));
  assert.equal(balance(),1420000);
  as(wellness);ok(await request(tx,100));as(admin);
  const pending=current().correctionRequests.find(r=>r.status==="pending");
  ok(await commit(await reviewed(draft(tx,100,{requestId:pending.id}))));
  assert.equal(balance(),1410000);assert.equal(current().transactions.at(-1).actorUserId,wellness.id);
});
test("I K E051 insufficient and locked correction",async t=>{
  await setup(t,0);ok(await cash(500));ok(await spend(400));const tx=current().transactions[0];
  deny(await commit(await reviewed(draft(tx,null))));ok(await submit(100));ok(await lock(100));
  const before=current();assert.ok(ok(await corrections.previewCorrectionImpact(draft(tx,null))).historicalImpact.policyBlocked);
  assert.equal((await commit(draft(tx,null))).error.code,"policy_blocked");assert.deepEqual(current(),before);
});
for(const mode of ["open","submitted","negative","stale","locked","expense","reverse"]){
  test("Historical correction "+mode,async t=>{
    await setup(t);twoDays(mode==="negative"?13750:500);
    if(mode==="submitted")ok(await submit(13500));
    if(mode==="locked"){const s=current();s.closingsByDate[today].status="locked";save(s)}
    const input=await reviewed(draft(current().transactions[mode==="expense"?1:0],mode==="reverse"?null:mode==="expense"?500:1500));
    if(mode==="stale")ok(await cash(1));
    const before=current(),r=await commit(input);
    if(["negative","stale","locked"].includes(mode)){deny(r);assert.deepEqual(current(),before);return}
    ok(r);const end=mode==="expense"?1150000:mode==="reverse"?900000:1050000;
    assert.equal(balance(prior),end);assert.equal(current().openingBalanceByDate[today],end);
    assert.equal(balance(),end+250000);
    assert.deepEqual(current().transactions.filter(x=>x.businessDate===today),before.transactions.filter(x=>x.businessDate===today));
    if(mode==="submitted")assert.ok(current().closingsByDate[today].recountRequested);
  });
}

test("Storage integrity rejects corrupt revisions, adjustment and correction lineage",async t=>{
  const {data}=await setup(t);
  ok(await cash(100));ok(await commit(await reviewed(draft(current().transactions[0],80))));
  ok(await submit(14000));ok(await lock(14000));
  const good=current();
  const cases=[
    s=>s.closingsByDate[today].version=0,
    s=>s.closingsByDate[today].submissionRevisions[0].revisionNumber=9,
    s=>s.closingsByDate[today].adjustmentTransactionId="missing",
    s=>s.transactions.find(x=>x.entryRole==="reversal").reversesTransactionId="missing",
    s=>s.correctionOperations=[],
    s=>s.correctionOperations.push(s.correctionOperations[0]),
    s=>s.transactions=s.transactions.filter(x=>x.entryRole!=="replacement"),
    s=>{s.openingBalanceByDate[prior]=1400000;s.closingsByDate[prior]={...s.closingsByDate[today],businessDate:prior}},
  ];
  for(const change of cases){
    const state=structuredClone(good);change(state);const raw=JSON.stringify(state);
    data.set(ledgerKey,raw);assert.throws(current,undefined,String(change));assert.equal(data.get(ledgerKey),raw);
  }
});
test("E055 earlier closing shortage cannot overdraw a later date",async t=>{
  await setup(t);twoDays(13750);ok(await submit(10000,prior));
  const before=current();deny(await lock(10000,prior));assert.deepEqual(current(),before);
});
test("Q19 queued Staff correction rechecks permission",async t=>{
  const {as,wellness}=await setup(t);as(wellness);ok(await cash(200));
  await queueChange(()=>request(current().transactions[0],100),()=>{
    const s=current();s.catalogPermissions=s.catalogPermissions.filter(p=>p.userId!==wellness.id);save(s);
  });
  assert.equal(current().correctionRequests.length,0);
});
async function queueChange(action,change){
  const locks=navigator.locks;
  let entered=false;
  Object.defineProperty(navigator,"locks",{configurable:true,value:{request:(name,op)=>locks.request(name,()=>{
    entered=true;change();return op();
  })}});
  try{deny(await action());assert.ok(entered)}finally{delete navigator.locks}
}
test("Q19 queued closing and correction reject revoked version",async t=>{
  const {as,admin}=await setup(t);ok(await cash(100));
  const input=await reviewed(draft(current().transactions[0],90));
  for(const action of [()=>commit(input),()=>submit(14100)]){
    as(current().catalogUsers[0]);
    await queueChange(action,()=>{
      const s=current();s.catalogUsers.find(x=>x.id===admin.id).sessionVersion++;save(s);
    });
    assert.equal(current().closingsByDate[today].status,"open");assert.equal(balance(),1410000);
  }
});

for(const failure of ["quota","no coordinator"]){
  test("Atomic failure "+failure+" closing, reconciliation, request, rejection, audit, notifications",async t=>{
    const {storage,as,admin,wellness,data}=await setup(t);
    async function blocked(action){
      const before=data.get(ledgerKey),write=storage.setItem;
      if(failure==="quota")storage.setItem=()=>{throw Error("quota exceeded")};
      else Object.defineProperty(navigator,"locks",{configurable:true,value:undefined});
      try{deny(await action());assert.equal(data.get(ledgerKey),before)}
      finally{storage.setItem=write;if(failure!=="quota")delete navigator.locks}
    }
    twoDays();as(wellness);const tx=current().transactions[2];
    await blocked(()=>request(tx,100));ok(await request(tx,100));as(admin);
    const id=current().correctionRequests[0].id;
    await blocked(()=>corrections.rejectCorrectionRequest({requestId:id,reason:"Keep original",idempotencyKey:key()}));
    const input=await reviewed(draft(current().transactions[0],1000));
    await blocked(()=>commit(input));await blocked(()=>submit(10900,prior));
    ok(await submit(10900,prior));await blocked(()=>recount(prior));
    await blocked(()=>lock(10900,prior));await blocked(()=>notificationService.markAllNotificationsRead());
    const reviewedLock=lockInput(10900,prior);const get=storage.getItem;storage.getItem=()=>{throw Error("restricted")};
    try{deny(await close.verifyAndLockClosing(reviewedLock))}finally{storage.getItem=get}
    assert.equal(balance(),1350000);
  });
}

test("E043 three Staff share submission, recount and one lock",async t=>{
  const {as,wellness,pharmacy,admin}=await setup(t);
  await staffManagementService.createStaffAccount(account());
  const third=current().catalogUsers.at(-1);as(third);
  const results=await Promise.all([submit(14000),submit(14000)]);
  assert.equal(results.filter(r=>r.ok).length,1);
  for(const user of [wellness,pharmacy]){
    as(user);deny(await submit(14000));ok(await close.getStaffClosingWorkspace());
  }
  as(admin);ok(await recount());as(pharmacy);ok(await submit(13950));as(admin);
  const concurrent=await Promise.all([lock(13950),lock(13950)]);
  assert.equal(concurrent.filter(r=>r.ok).length,1);
  const s=current(),c=s.closingsByDate[today];
  assert.deepEqual(c.submissionRevisions.map(r=>r.submittedByUserId),[third.id,pharmacy.id]);
  assert.equal(c.adjustmentPaise,-5000);assert.equal(s.transactions.length,1);
  assert.equal(s.notifications.filter(n=>n.type==="closing_submitted").length,2);
  for(const type of ["closing_submitted","closing_recount_requested","closing_resubmitted","closing_verified_locked","closing_adjustment_created"]){
    const events=s.auditEvents.filter(e=>e.eventType===type);
    assert.equal(events.length,1,type);assert.equal(events[0].businessDate,today);
    assert.ok(Number.isFinite(Date.parse(events[0].occurredAt)));
  }
  assert.equal(new Set(s.auditEvents.map(e=>e.id)).size,s.auditEvents.length);
});

test("E044 E045 sparse missed days, overdue dedup and carry",async t=>{
  const {as,admin,wellness}=await setup(t);
  const s=current(),earlier=addDaysToBusinessDate(today,-4);
  for(const day of [prior,earlier]){
    s.openingBalanceByDate[day]=1400000;
    s.closingsByDate[day]={...s.closingsByDate[today],id:day,businessDate:day};
  }
  save(s);as(wellness);
  const staff=ok(await close.getStaffClosingWorkspace());
  assert.ok(staff.sharedCounter.isProvisionalOpening);
  assert.ok(!JSON.stringify(staff).includes("Fictional correction"));
  as(admin);ok(await close.getAdminClosingWorkspace());ok(await close.getAdminClosingWorkspace());
  const overdue=current().notifications.filter(x=>x.type==="closing_overdue");
  assert.equal(overdue.length,2);
  assert.equal(new Set(overdue.map(x=>x.eventId)).size,2);
  ok(await submit(13800,earlier));ok(await lock(13800,earlier));
  assert.equal(current().openingBalanceByDate[today],1380000);
  assert.equal(Object.keys(current().closingsByDate).length,3);
  assert.ok(current().auditEvents.some(e=>e.eventType==="opening_balance_reconciled"));
});

test("E052 E053 rename, permission changes and inactive historical filtering",async t=>{
  const {as,admin,wellness}=await setup(t);as(wellness);ok(await cash(200));as(admin);
  const original=current().transactions[0];
  const s=current();const user=s.catalogUsers.find(u=>u.id===wellness.id);
  Object.assign(user,{name:"Changed name",departmentId:"dept_pharmacy",active:false});
  s.catalogPermissions=s.catalogPermissions.filter(p=>p.userId!==wellness.id);
  Object.assign(s.catalogCategories.find(c=>c.id==="cat_yoga"),{name:"Changed category",active:false,allowedTransactionTypes:["expense"]});
  save(s);
  ok(await commit(await reviewed(draft(original,125))));
  const history=ok(await historyService.getAdminHistoryTransactions({actorUserId:wellness.id,categoryId:"cat_yoga"}));
  assert.equal(history.effectiveSummary.effectiveCashInPaise,12500);
  assert.equal(history.effectiveSummary.rawAuditCount,3);
  for(const tx of history.transactions){
    assert.equal(tx.actorName,original.actorNameSnapshot);assert.equal(tx.categoryName,original.categoryNameSnapshot);
    assert.equal(tx.departmentId,original.departmentId);
  }
  assert.ok(history.staffMembers.some(u=>u.id===wellness.id));
  assert.equal(ok(await historyService.getAdminHistoryTransactions({correctionStatus:"effective"})).totalMatchedCount,1);
});
test("E054 receipt-linked replacement and audit privacy",async t=>{
  const {as,wellness,admin}=await setup(t);as(wellness);ok(await spend(100));
  const s=current(),tx=s.transactions[0];
  tx.receiptAttachment={transactionId:tx.id,id:"test-receipt",storageKey:"private-key",mimeType:"image/png",fileName:"qa.png",sizeBytes:20,createdAt:tx.createdAt};save(s);
  ok(await request(tx,50));as(admin);
  const req=current().correctionRequests[0];
  const alert=current().notifications.find(n=>n.type==="correction_requested");
  assert.equal(alert.actorUserId,wellness.id);assert.equal(alert.recipientUserId,admin.id);
  assert.equal(alert.businessDate,today);ok(await notificationService.getAdminNotificationDetail(alert.id));
  ok(await commit(await reviewed(draft(tx,50,{requestId:req.id}))));
  const after=current(),replacement=after.transactions.at(-1);
  assert.deepEqual(after.transactions[0].receiptAttachment,tx.receiptAttachment);
  assert.equal(replacement.receiptAttachment.id,tx.receiptAttachment.id);
  assert.equal(replacement.receiptAttachment.transactionId,replacement.id);
  assert.equal(after.notifications.filter(x=>x.type==="expense_recorded").length,1);
  assert.doesNotMatch(JSON.stringify(after.auditEvents),/private-key|storageKey|saltBase64|hashBase64|sessionToken/);
  for(const type of ["expense_created","correction_requested","correction_committed","reversal_created","replacement_created"])
    assert.equal(after.auditEvents.filter(e=>e.eventType===type).length,1,type);
});

test("Pharmacy lineage and competing effective references",async t=>{
  const {admin,as,pharmacy}=await setup(t);
  const batch=ref=>({departmentId:"dept_pharmacy",categoryId:"cat_op",collectionMode:"consolidated",consolidatedReference:ref,confirmNoOverlap:true});
  as(pharmacy);ok(await cash(100,batch("A100")));as(admin);ok(await cash(100,batch("B100")));
  const [first,other]=current().transactions;
  deny(await corrections.previewCorrectionImpact(draft(first,90,{consolidatedReference:" b100 "})));
  ok(await commit(await reviewed(draft(first,90))));
  const next=current().transactions.at(-1);
  const a=await reviewed(draft(next,80,{consolidatedReference:"Unused"}));
  const b=await reviewed(draft(other,90,{consolidatedReference:"unused"}));
  const results=await Promise.all([commit(a),commit(b)]);
  assert.equal(results.filter(r=>r.ok).length,1);
  const changed=current().transactions.at(-1);
  ok(await commit(await reviewed(draft(changed,null))));
  assert.equal(current().correctionOperations.length,3);
});
test("Q10 submit versus collection, expense, transfer and correction",async t=>{
  await setup(t);ok(await cash(100));
  const pristine=current(),input=await reviewed(draft(pristine.transactions[0],50));
  for(const action of [()=>cash(10),()=>spend(10),()=>hand(10),()=>commit(input)]){
    save(pristine);
    const [submission,other]=await Promise.all([submit(14100),action()]);
    assert.equal([submission,other].filter(r=>r.ok).length,1);
    if(submission.ok){assert.equal(balance(),1410000);assert.equal(current().transactions.length,1)}
    else assert.equal(current().closingsByDate[today].status,"open");
  }
});
test("Q10 competing correction, verification, recount and notification writes",async t=>{
  await setup(t);ok(await cash(200));ok(await spend(25));
  const tx=current().transactions[0];
  const a=await reviewed(draft(tx,100)),b=await reviewed(draft(tx,150));
  const [one,two,mark]=await Promise.all([commit(a),commit(b),notificationService.markAllNotificationsRead()]);
  assert.equal([one,two].filter(r=>r.ok).length,1);ok(mark);
  assert.ok(current().notifications[0].readAt);assert.equal(current().correctionOperations.length,1);
  ok(await submit(balance()/100));
  const r=await Promise.all([lock(balance()/100),recount()]);
  assert.equal(r.filter(x=>x.ok).length,1);
});
test("Q10 correction versus collection and historical reconciliation",async t=>{
  await setup(t);twoDays();
  const input=await reviewed(draft(current().transactions[0],1500));
  const [correct,collection]=await Promise.all([commit(input),cash(100)]);
  ok(collection);assert.equal(balance(),correct.ok?1310000:1360000);
  const expense=await reviewed(draft(current().transactions[1],750));
  const r=await Promise.all([submit(balance(prior)/100,prior),commit(expense)]);
  assert.equal(r.filter(x=>x.ok).length,1);
  assert.equal(balance(prior),current().openingBalanceByDate[today]);
});

test("C7 closing attribution survives rename and legacy Admin recount",async t=>{
  const {as,admin,wellness}=await setup(t);as(wellness);ok(await submit(14000));as(admin);
  const s=current();s.catalogUsers[1].name="Renamed";save(s);
  const records=ok(await historyService.getAdminDailyClosingHistory()).records;
  assert.equal(records[0].submittedByName,wellness.name);
  assert.equal((await closingReport()).submittedByName,wellness.name);
  const c=s.closingsByDate[today];delete c.submissionRevisions;delete c.currentRevisionNumber;
  c.submittedByUserId=admin.id;save(s);ok(await recount());
  assert.equal(current().closingsByDate[today].submissionRevisions[0].submittedByRole,"admin");
});
test("C5 stale request fingerprint prevents approval",async t=>{
  const {as,wellness,admin}=await setup(t);as(wellness);ok(await cash(300));
  const tx=current().transactions[0];ok(await request(tx,150));as(admin);
  const s=current();s.transactions[0].remarks="Changed outside review";save(s);
  const input=await reviewed(draft(tx,150,{requestId:s.correctionRequests[0].id}));
  deny(await commit(input));assert.equal(current().correctionRequests[0].status,"pending");
});
test("C1 invalid counts, missing explanations and unestablished date",async t=>{
  await setup(t);
  for(const n of ["","-1","NaN","1.234"])deny(await submit(n));
  deny(await submit(13000,today,{remarks:" "}));
  deny(await submit(0,prior,{reviewedExpectedPaise:0}));
  ok(await submit(14000));deny(await lock(14000,today,{physicalCashVerified:false}));
  deny(await recount(addDaysToBusinessDate(today,1)));
  deny(await lock(14000,today,{reviewedExpectedPaise:1}));
  assert.equal(current().closingsByDate[today].status,"submitted");
});
test("C6 direct repository locked policy and stale-day requests",async t=>{
  const {as,admin,wellness}=await setup(t);as(wellness);ok(await cash(100));
  const tx=current().transactions[0];as(admin);
  const input=await reviewed(draft(tx,80));
  let payload;
  const original=repo.commitCorrectionRecord;
  repo.commitCorrectionRecord=async p=>{payload=p;throw Error("capture before publication")};
  try{deny(await commit(input))}finally{repo.commitCorrectionRecord=original}
  ok(await submit(14100));await assert.rejects(repo.commitCorrectionRecord(payload),/submitted/);
  ok(await recount());await assert.rejects(repo.commitCorrectionRecord(payload),/recount/);
  ok(await submit(14100));ok(await lock(14100));
  const before=current();await assert.rejects(repo.commitCorrectionRecord(payload),/Locked historical/);
  assert.deepEqual(current(),before);
  as(wellness);deny(await corrections.createStaffCorrectionRequest({...draft(tx,50),transactionId:tx.id,openedBusinessDate:prior}));
});
test("C3 queued Staff count and review cannot cross IST midnight",async t=>{
  const {as,wellness,admin}=await setup(t);as(wellness);ok(await cash(100));
  const before=current(),tx=before.transactions[0],day=repo.dateProvider;
  const rollover=()=>{repo.dateProvider=()=>addDaysToBusinessDate(today,1)};
  try{
    for(const action of [()=>submit(14100),()=>request(tx,50)]){
      try{await queueChange(action,rollover)}finally{repo.dateProvider=day}
    }
    as(admin);const input=await reviewed(draft(tx,50));
    await queueChange(()=>commit(input),rollover);
  }finally{repo.dateProvider=day}
  assert.deepEqual(current(),before);
});
test("C5 Admin backdated Pharmacy and Staff expense keep their business day",async t=>{
  const {as,admin,wellness}=await setup(t);twoDays();
  const {entryImpact}=await import("@/lib/entry-impact");
  for(const [type,record,categoryId] of [["cash_in",cash,"cat_op"],["expense",spend,"cat_pharmacy_supplies"]]){
    const input=entry(100,{amountPaise:10000,departmentId:"dept_pharmacy",categoryId,businessDate:prior,backdateReason:"Late posting"});
    input.previewRevision=entryImpact(current(),input,type,today).revision;
    ok(await record(100,input));const tx=current().transactions.at(-1);
    ok(await commit(await reviewed(draft(tx,60))));
    const latest=current().transactions.at(-1);
    assert.equal(latest.businessDate,prior);assert.equal(latest.actorUserId,admin.id);
    assert.equal(current().openingBalanceByDate[today],balance(prior));
  }
  as(wellness);ok(await spend(100));as(admin);
  ok(await commit(await reviewed(draft(current().transactions.at(-1),50))));
  assert.equal(current().transactions.at(-1).actorUserId,wellness.id);
  assert.equal(balance(),1345000);
});

test("C4 month, leap day, year and sparse rollover retain verified opening",async t=>{
  await setup(t);ok(await submit(13800));ok(await lock(13800));
  const original=current();
  for(const [date,next] of [["2028-02-28","2028-02-29"],["2028-02-29","2028-03-01"],["2028-12-31","2029-01-01"],["2029-01-31","2029-02-04"]]){
    const s=structuredClone(original);
    s.closingsByDate={[date]:{...s.closingsByDate[today],businessDate:date}};
    s.openingBalanceByDate={[date]:1400000};s.seededBusinessDate=date;s.idempotencyReceipts={};
    s.transactions[0].businessDate=date;save(s);
    const reloaded=ledgerStorageAdapter.loadOrSeed(next);
    assert.equal(reloaded.openingBalanceByDate[next],1380000);
    assert.equal(Object.keys(reloaded.closingsByDate).length,2);
    assert.equal(reloaded.closingsByDate[next].actualCountedPaise,null);
    assert.equal(getCurrentBusinessDateIST(new Date(date+"T18:30:00Z")),addDaysToBusinessDate(date,1));
  }
});
test("E055 negative expected cash cannot be locked or clamped",async t=>{
  await setup(t);twoDays(15000);
  assert.equal(balance(),-100000);
  ok(await submit(11000,prior));ok(await lock(11000,prior));
  const view=ok(await historyService.getAdminDailyClosingHistory()).records.find(x=>x.closing.businessDate===today);
  assert.ok(view.negativeExpectedBalance);
  const submitted=await submit(0);
  if(submitted.ok)deny(await lock(0));
  assert.equal(balance(),-100000);assert.notEqual(current().closingsByDate[today].status,"locked");
});
test("Q10 backdate versus verification",async t=>{
  await setup(t);twoDays();ok(await submit(13500));
  const {entryImpact}=await import("@/lib/entry-impact");
  const x=entry(100,{amountPaise:10000,businessDate:prior,backdateReason:"Prior activity"});
  x.previewRevision=entryImpact(current(),x,"cash_in",today).revision;
  const [back,verify]=await Promise.all([cash(100,x),lock(13500)]);
  ok(back);deny(verify);assert.equal(balance(),1360000);
  assert.ok(current().closingsByDate[today].recountRequested);
});
test("C1 C5 alert retries and audited request rejection",async t=>{
  const {as,admin,wellness}=await setup(t);
  as(wellness);ok(await cash(200));const tx=current().transactions[0];
  const requestInput={...draft(tx,100),transactionId:tx.id};
  ok(await corrections.createStaffCorrectionRequest(requestInput));
  await corrections.createStaffCorrectionRequest(requestInput);
  assert.equal(current().notifications.length,1);assert.equal(current().correctionRequests.length,1);
  as(admin);const r={requestId:current().correctionRequests[0].id,idempotencyKey:key(),reason:"Retain original"};
  deny(await corrections.rejectCorrectionRequest({...r,reason:" "}));
  ok(await corrections.rejectCorrectionRequest(r));deny(await corrections.rejectCorrectionRequest({...r,idempotencyKey:key()}));
  assert.equal(current().auditEvents.filter(e=>e.eventType==="correction_request_rejected").length,1);
  const op={idempotencyKey:key()};ok(await submit(14200,today,op));ok(await submit(14200,today,op));
  assert.equal(current().notifications.filter(x=>x.type==="closing_submitted").length,1);
  assert.equal(current().closingsByDate[today].submissionRevisions[0].submittedByRole,"admin");
  ok(await notificationService.markAllNotificationsRead());assert.equal((await notificationService.getAdminUnreadCount()).data,0);
});

test("F2 independent seed calculation and C5 eligible handover correction",async t=>{
  const {as,admin,wellness}=await fixture(t);
  const s=current(),tx=s.transactions.filter(x=>x.businessDate===today);
  const totals=["cash_in","expense","handover","adjustment"].map(type=>
    tx.filter(x=>x.type===type).reduce((sum,x)=>sum+x.amountPaise,0));
  assert.deepEqual([s.openingBalanceByDate[today],...totals,balance()],[1500000,1450000,250000,500000,0,2200000]);
  console.log("Seed paise",s.openingBalanceByDate[today],totals,"ending",balance());
  as(admin);ok(await hand(500));const original=current().transactions.at(-1);
  as(wellness);deny(await request(original,300));deny(await commit(draft(original,300)));
  as(admin);ok(await commit(await reviewed(draft(original,300))));
  assert.equal(balance(),2170000);assert.equal(current().transactions.at(-1).receivedByUserId,admin.id);
  assert.equal(current().notifications.length,s.notifications.length);
});
test("C7 Staff request rejection stays nonfinancial, historical filters use business date",async t=>{
  const {admin,wellness,as}=await setup(t);twoDays();
  as(wellness);deny(await request(current().transactions[0],100));
  as(admin);const historical=current().transactions[0];
  ok(await commit(await reviewed(draft(historical,1500))));
  const filters={datePreset:"custom",fromDate:prior,toDate:prior,typeFilter:"cash_in",categoryId:"cat_yoga",departmentId:"dept_wellness",actorUserId:wellness.id};
  const history=ok(await historyService.getAdminHistoryTransactions(filters));
  assert.equal(history.effectiveSummary.effectiveCashInPaise,150000);
  assert.equal(history.transactions.length,3);
  assert.ok(history.transactions.every(x=>x.businessDate===prior));
  assert.equal(ok(await historyService.getAdminHistoryTransactions({...filters,searchQuery:"no such transaction"})).totalMatchedCount,0);
  const page=ok(await historyService.getAdminHistoryTransactions({...filters,page:999}));
  assert.equal(page.page,page.totalPages);
  assert.equal(history.liveSharedCounter.sharedCashBalancePaise,1300000);
  as(wellness);deny(await historyService.getAdminHistoryTransactions());deny(await historyService.getAdminAuditTrail());
});
