import test from "node:test";
import assert from "node:assert/strict";
import {fixture,current,save,today,ledgerKey} from "../fixtures/access.mjs";
import {ledger,correct,prior,ok} from "../fixtures/reports.mjs";
import {reportService as service} from "@/services";
import {REPORT_PRESETS,buildDefaultReportConfiguration as config} from "@/lib/reports";
const generate=async(c=config("complete_financial"))=>ok(await service.generateFinancialReport(c)).report;
const totals=r=>["periodOpeningBalance","globalCashIn","globalExpense","globalHandover","globalSignedAdjustments","periodEndingBalance"].map(k=>r.globalSummary[k+"Paise"]/100);
const range=(preset="complete_financial",fromDate=prior,toDate=today)=>({...config(preset),dateRange:{preset:"custom",fromDate,toDate}});
async function setup(t){
  const f=await fixture(t);f.as(f.admin);return {...f,base:current()};
}
test("Staff breakdown excludes Admin without losing Admin cash",async t=>{
  const {base,admin}=await setup(t);save(ledger(base,"filtered"));
  const r=await generate();
  assert.deepEqual(totals(r),[10000,15000,3000,5000,0,17000]);
  assert.ok(r.cashInRows.some(x=>x.actorUserId===admin.id));
  assert.ok(!r.staffSummaries.some(x=>x.userId===admin.id));
  assert.equal((await generate(config("staff"))).cashInRows.length,3);
});
test("same Admin new login invalidates issued PDF",async t=>{
  const {as,admin}=await setup(t);const r=await generate();as(admin);
  assert.equal((await service.verifyPdfDownloadAuthorization(r)).ok,false);
});
test("Ten presets, baseline, signed shortage and immutable two-day reconciliation",async t=>{
  const {base,data}=await setup(t);
  assert.deepEqual(totals(await generate()),[15000,14500,2500,5000,0,22000]);
  assert.equal(REPORT_PRESETS.length,10);
  const weekStart = new Date(today+"T00:00:00Z");
  weekStart.setUTCDate(weekStart.getUTCDate()-6);
  for(const [preset,start] of [["today",today],["last_7_days",weekStart.toISOString().slice(0,10)],["this_month",today.slice(0,8)+"01"]]){
    const report=await generate({...config("complete_financial"),dateRange:{preset}});
    assert.deepEqual([report.resolvedFromDate,report.resolvedToDate],[start,today]);
  }
  save(ledger(base,0));
  for(const {id} of REPORT_PRESETS){
    const c=config(id);const r=await generate(c);
    assert.deepEqual(totals(r),[10000,0,0,0,0,10000]);
    assert.equal(r.totalDetailRowsCount,0);
    assert.equal((await service.validateReportConfiguration({...c,selectedSections:[]})).ok,false);
  }
  for(const [scenario,expected] of [["single",[10000,19500,2500,13000,0,14000]],["shortage",[10000,19500,2500,13000,-200,13800]],["multi",[10000,7000,1500,3000,-200,12300]]]){
    save(ledger(base,scenario));const before=data.get(ledgerKey);
    for(const {id} of REPORT_PRESETS){
      const r=await generate(scenario==="multi"?range(id):config(id));
      assert.equal(r.configuration.reportType,id);
      assert.deepEqual(totals(r),expected);
      ok(await service.verifyPdfDownloadAuthorization(r));
      assert.equal(data.get(ledgerKey),before);
    }
    if(scenario==="multi")assert.deepEqual(totals(await generate()),[10800,3000,500,1000,0,12300]);
  }
});
test("E056 E062 historical filters preserve original attribution and shared cash",async t=>{
  const {base,wellness}=await setup(t),s=ledger(base,"filtered");
  const u=s.catalogUsers[1];Object.assign(u,{active:false,name:"Renamed",departmentId:"dept_pharmacy"});
  const cat=s.catalogCategories.find(c=>c.id==="cat_yoga");cat.active=false;
  s.transactions[0].categoryNameSnapshot="Earlier";cat.name="Later";
  save(s);
  for(const [filters,amount] of [[{departmentId:"dept_wellness"},6000],[{departmentId:"dept_pharmacy"},6000],[{categoryId:"cat_yoga"},6000],[{actorUserId:wellness.id,departmentId:"dept_wellness"},3500],[{actorUserId:"third",transactionType:"expense"},0]]){
    const c=config("complete_financial");Object.assign(c.filters,filters);
    const r=await generate(c);
    assert.equal(r.filteredSummary.netActivityPaise,amount*100);
    assert.equal(totals(r)[5],17000);assert.equal(r.handoverRows.length,0);
    if(filters.categoryId){
      const options=ok(await service.getReportBuilderOptions());
      assert.ok(options.staffMembers.find(x=>x.id===wellness.id).historicalDepartmentIds.includes("dept_wellness"));
      assert.equal(r.staffSummaries.find(x=>x.userId===wellness.id).departmentId,"dept_wellness");
      const row=r.cashInRows.find(x=>x.actorUserId===wellness.id);
      assert.equal(row.actorName,wellness.name);assert.equal(row.categoryName,"Earlier");
    }
  }
});
test("E057 correction projection A B C and expense reversal, chained and historical",async t=>{
  const {base}=await setup(t);
  for(const [type,initial,next,end] of [["cash_in",5100,1500,11500],["expense",1200,800,9200],["cash_in",500,null,10000],["expense",500,null,10000],["expense",500,500,9500]]){
    const s=ledger(base,[[type,initial,0]]);save(s);
    await correct(s.transactions[0],next,next===initial?{purpose:"Revised supplies"}:{});
    const r=await generate();assert.equal(totals(r)[5],end);
    assert.equal(r.cashInRows.length+r.expenseRows.length,next?1:0);assert.equal(r.correctionRows.length,1);
    assert.equal(current().transactions.length,next?3:2);
    const c=config("complete_financial");c.filters.categoryId="cat_ip";
    assert.equal((await generate(c)).correctionRows.length,0);
    if(initial===5100){await correct(current().transactions.at(-1),1000);assert.equal(totals(await generate())[5],11000)}
  }
  const s=ledger(base,"history");save(s);
  const first=await generate(range());assert.equal(totals(first)[5],13500);
  assert.equal((await generate()).globalSummary.isProvisionalOpening,true);
  assert.equal(totals(await generate())[0],11000);
  await correct(s.transactions[0],1500);
  assert.equal((await service.verifyPdfDownloadAuthorization(first)).ok,false);
  assert.equal(totals(await generate(range("complete_financial",prior,prior)))[5],10500);
  assert.deepEqual(totals(await generate()),[10500,3000,500,0,0,13000]);
  assert.equal(totals(await generate(range()))[5],13000);
  assert.deepEqual(current().transactions.filter(x=>x.businessDate===today),s.transactions.slice(2));
});
test("Pharmacy batch counts, corrected reference, Admin counter sale and receipt privacy E067",async t=>{
  const {base}=await setup(t);
  const s=ledger(base,[["cash_in",100,2],["cash_in",300,2,{categoryId:"cat_op",collectionMode:"consolidated",salesCount:9,consolidatedReference:"Batch A",customerName:undefined}],
    ["cash_in",400,0,{categoryId:"cat_counter_sale",departmentId:"dept_pharmacy"}],["expense",5,2,{receiptAttachment:{storageKey:"private-test-key"}}]]);
  save(s);await correct(s.transactions[1],200,{consolidatedReference:"Batch B"});
  const r=await generate();assert.equal(r.globalSummary.globalConsolidatedSalesCount,9);
  assert.equal(r.cashInRows.length,3);assert.equal(totals(r)[1],700);
  assert.ok(r.cashInRows.some(x=>x.consolidatedReference==="Batch B"&&!x.customerName));
  assert.equal(r.expenseRows[0].hasReceipt,true);assert.ok(!JSON.stringify(r).includes("private-test-key"));
});
test("E058 business date governs late postings and missing coverage remains unknown",async t=>{
  const {base,data}=await setup(t);save(ledger(base,"backdate"));
  const before=data.get(ledgerKey),c=config("complete_financial");
  assert.deepEqual(totals(await generate()),[10500,0,0,0,0,10500]);
  c.dateRange.preset="yesterday";const r=await generate(c);
  assert.equal(r.cashInRows[0].createdAt.slice(0,10),today);assert.equal(totals(r)[1],500);
  c.dateRange.preset="last_7_days";const wide=await generate(c);
  assert.equal(wide.globalSummary.periodOpeningAvailable,false);assert.equal(wide.missingClosingDatesCount,5);
  assert.equal(data.get(ledgerKey),before);
});
test("E059 E068 invalid options, session, stale ledger and tampered preview fail closed",async t=>{
  const {as,wellness,admin,base}=await setup(t);
  const c=config("custom");
  for(const change of [{selectedSections:[]},{selectedSections:["invalid"]},{detailLevel:"unknown"},{reportType:"unknown"},
    ...[{departmentId:"dept_pharmacy",categoryId:"cat_yoga"},{categoryId:"unknown"},{transactionType:"handover",departmentId:"dept_wellness"},{actorUserId:admin.id}].map(x=>({filters:{...c.filters,...x}}))]){
    assert.equal((await service.generateFinancialReport({...c,...change})).ok,false);
  }
  const r=await generate();r.totalDetailRowsCount=0;
  assert.equal((await service.verifyPdfDownloadAuthorization(r)).ok,false);
  for(const scenario of ["single","shortage","multi","backdate","filtered"]){
    const issued=await generate();save(ledger(base,scenario));assert.equal((await service.verifyPdfDownloadAuthorization(issued)).ok,false);
  }
  const issued=await generate();
  for(const user of [wellness,null]){
    as(user);assert.equal((await service.generateFinancialReport(c)).ok,false);
    assert.equal((await service.verifyPdfDownloadAuthorization(issued)).ok,false);
  }
});
test("Q28 corrupt storage and read failure preserve original bytes",async t=>{
  const {base,data,storage}=await setup(t);
  for(const mutate of [s=>s.transactions.push(s.transactions[0]),s=>s.transactions[0].amountPaise=0,
    s=>s.transactions[0].amountPaise=Number.MAX_SAFE_INTEGER,s=>s.catalogUsers=[],s=>s.correctionOperations=[{}],
    s=>s.closingsByDate[today].version=0,s=>delete s.openingBalanceByDate[today],null]){
    const s=ledger(base,1);if(mutate)mutate(s);const raw=mutate?JSON.stringify(s):"{";
    data.set(ledgerKey,raw);
    assert.equal((await service.generateFinancialReport(config("complete_financial"))).ok,false);
    assert.equal(data.get(ledgerKey),raw);
  }
  storage.getItem=()=>{throw Error("Unavailable")};
  assert.equal((await service.getReportBuilderOptions()).ok,false);
});
test("E069 signed closing pages, rollover gap, legacy and attributed handovers",async t=>{
  const {base,wellness,data}=await setup(t);
  save(ledger(base,"month"));
  const s=current(),c=range("daily_closing",Object.keys(s.openingBalanceByDate).sort()[0]);
  const r=await generate(c);
  assert.equal(r.closingRows.length,30);assert.equal(r.adjustmentRows.length,30);
  assert.deepEqual(totals(r),[10000,0,0,0,0,10000]);
  delete s.closingsByDate[today];delete s.openingBalanceByDate[today];s.transactions.pop();
  save(s);const before=data.get(ledgerKey);
  assert.equal((await generate()).closingRows.length,0);
  assert.equal(data.get(ledgerKey),before);
  save(ledger(base,[["handover",1000,0],["handover",2000,0,{handoverSourceType:"staff",handoverSourceUserId:wellness.id,sourceReference:wellness.name}],
    ["handover",7000,0,{handoverSourceType:undefined,sourceReference:undefined}]]));
  const all=await generate(config("handover"));
  assert.deepEqual(totals(all),[10000,0,0,10000,0,0]);
  assert.ok(all.handoverRows.some(x=>x.sourceReference==="Source not recorded"&&x.handoverTransferLabel.includes("Full")));
  const hand=config("handover");hand.filters.actorUserId=wellness.id;
  assert.equal((await generate(hand)).filteredSummary.handoverTotalPaise,200000);
});
test("Pending and rejected requests cannot affect totals",async t=>{
  const {correctionService}=await import("@/services");
  const {base,wellness,admin,as}=await setup(t);
  save(ledger(base,[["cash_in",200]]));as(wellness);
  ok(await correctionService.createStaffCorrectionRequest({transactionId:"QA0001",kind:"reversal_only",reason:"Review duplicate",openedBusinessDate:today,idempotencyKey:crypto.randomUUID()}));
  as(admin);
  for(const status of ["pending","rejected"]){
    const r=await generate();
    assert.equal(r.uncommittedCorrectionRequests[0].status,status);assert.equal(totals(r)[5],10200);
    if(status==="pending")ok(await correctionService.rejectCorrectionRequest({requestId:current().correctionRequests[0].id,reason:"Valid collection",idempotencyKey:crypto.randomUUID()}));
  }
});
test("Long custom spans count every missing day without synthesizing dates",async t=>{
  const {addDaysToBusinessDate}=await import("@/lib/dates");
  const {base}=await setup(t);save(ledger(base,0));
  const r=await generate(range("daily_closing",addDaysToBusinessDate(today,-600)));
  assert.equal(r.missingClosingDatesCount,600);assert.equal(r.closingRows.length,1);
});
