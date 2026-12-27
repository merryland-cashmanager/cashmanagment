import assert from "node:assert/strict";
import {today, item, save, ledgerKey} from "./access.mjs";
import {prior, ok, ledger} from "./reports.mjs";
import {ledgerStorageAdapter} from "@/stores/ledger-storage";
import {buildDefaultReportConfiguration} from "@/lib/reports";
import {cashInService, expenseService, handoverService, correctionService,
  closingService, reportService, adminDashboardService, staffWorkspaceService, historyService} from "@/services";

export async function acceptance(t, f, base) {
  const {as, admin, wellness, pharmacy, data} = f;
  const state = () => JSON.parse(data.get(ledgerKey));
  const seed = ledger(base, 0);
  seed.catalogUsers = base.catalogUsers;
  seed.openingBalanceByDate = {[prior]:1000000};
  seed.closingsByDate = {[prior]:{...seed.closingsByDate[today], id:"qa-first", businessDate:prior}};
  save(seed);
  const noon = date => Date.parse(date+"T12:00:00+05:30");
  t.mock.timers.enable({apis:["Date"], now:noon(prior)});
  try {
    const entry = (amount, user, extra={}) => ({...item(), departmentId:user.departmentId,
      openedBusinessDate:prior, amountInput:String(amount), ...extra});
    as(wellness);
    ok(await cashInService.createCashIn(entry(8500,wellness)));
    const original = state().transactions[0];
    as(pharmacy);
    ok(await cashInService.createCashIn(entry(3200,pharmacy,{categoryId:"cat_op"})));
    ok(await cashInService.createCashIn(entry(6800,pharmacy,{categoryId:"cat_ip",
      collectionMode:"consolidated", consolidatedReference:"QA-BATCH", confirmNoOverlap:true, salesCountInput:"4"})));
    as(wellness);
    ok(await expenseService.createExpense(entry(1250,wellness)));
    as(pharmacy);
    ok(await expenseService.createExpense(entry(750,pharmacy,{categoryId:"cat_pharmacy_supplies"})));
    as(admin);
    for(const amount of [8000,5000]) ok(await handoverService.createHandover(entry(amount,wellness,
      {sourceKey:"shared_counter",physicalReceiptConfirmed:true})));
    const dashboard = async () => ok(await adminDashboardService.getAdminDashboardData()).sharedCounter;
    assert.equal((await dashboard()).sharedCashBalancePaise,1350000);
    const draft = {originalTransactionId:original.id,kind:"reversal_and_replacement",
      amountInput:"8000",reason:"Fictional correction",openedBusinessDate:prior,idempotencyKey:crypto.randomUUID()};
    const {reviewRevision} = ok(await correctionService.previewCorrectionImpact(draft));
    ok(await correctionService.commitAdminCorrection({...draft,reviewRevision}));
    assert.equal((await dashboard()).sharedCashBalancePaise,1300000);
    assert.partialDeepStrictEqual(state().transactions.find(x=>x.id===original.id),original);
    assert.equal(state().correctionOperations.length,1);
    ok(await historyService.getAdminHistoryTransactions());
    ok(await historyService.getAdminAuditTrail());
    as(wellness);
    assert.equal(ok(await staffWorkspaceService.getStaffDashboardData()).sharedCounter.sharedCashBalancePaise,1300000);
    ok(await closingService.submitDailyClosing({targetBusinessDate:prior,openedBusinessDate:prior,
      remarks:"Counted shortage",physicalCountConfirmed:true,actualCashInput:"12800",
      reviewedExpectedPaise:1300000,idempotencyKey:crypto.randomUUID()}));
    as(admin);
    const lock = {businessDate:prior,verifiedCashInput:"12800",physicalCashVerified:true,
      reviewedExpectedPaise:1300000,reviewedRevisionNumber:1,adjustmentReason:"Verified shortage",idempotencyKey:crypto.randomUUID()};
    ok(await closingService.verifyAndLockClosing(lock));
    const locked = state();
    ok(await closingService.verifyAndLockClosing(lock));
    assert.deepEqual(state(),locked);
    assert.deepEqual(locked.transactions.filter(x=>x.type==="adjustment").map(x=>[x.amountPaise,x.actorUserId]),[[-20000,admin.id]]);
    t.mock.timers.setTime(noon(today));
    assert.equal(ledgerStorageAdapter.loadOrSeed(today).openingBalanceByDate[today],1280000);
    assert.equal((await dashboard()).isProvisionalOpening,false);
    as(wellness);
    ok(await cashInService.createCashIn(entry(2000,wellness,{openedBusinessDate:today})));
    assert.equal(ok(await staffWorkspaceService.getStaffDashboardData()).sharedCounter.sharedCashBalancePaise,1480000);
    assert.equal(ok(await staffWorkspaceService.getStaffTodayWorkspace()).transactions.length,1);
    assert.equal((await historyService.getAdminHistoryTransactions()).ok,false);
    as(admin);
    assert.equal((await dashboard()).sharedCashBalancePaise,1480000);
    assert.deepEqual(state().closingsByDate[prior],locked.closingsByDate[prior]);
    assert.deepEqual(state().transactions.filter(x=>x.businessDate===prior),locked.transactions);
    for(const [fromDate,toDate,expected] of [
      [prior,prior,[1000000,1800000,200000,1300000,-20000,1280000]],
      [today,today,[1280000,200000,0,0,0,1480000]],
      [prior,today,[1000000,2000000,200000,1300000,-20000,1480000]]]){
      const report=ok(await reportService.generateFinancialReport({...buildDefaultReportConfiguration("complete_financial"),
        dateRange:{preset:"custom",fromDate,toDate}})).report;
      const totals=["periodOpeningBalance","globalCashIn","globalExpense","globalHandover","globalSignedAdjustments","periodEndingBalance"]
        .map(k=>report.globalSummary[k+"Paise"]);
      assert.deepEqual(totals,expected);
      assert.equal(report.globalSummary.isProvisionalOpening,false);
      assert.equal(report.globalSummary.isProvisionalChain,toDate===today);
      console.log("Acceptance paise",fromDate,toDate,totals);
      if(fromDate!==toDate){
        assert.partialDeepStrictEqual(report.closingRows.find(x=>x.businessDate===prior),{
          lifecycle:"locked", submittedByName:wellness.name, verifiedByName:admin.name,
          submittedCountPaise:1280000, verifiedCountPaise:1280000, closingAdjustmentPaise:-20000
        });
        assert.equal(report.correctionSummary.totalNetBalanceDeltaPaise,-50000);
        assert.deepEqual(report.handoverRows.map(x=>x.amountPaise).sort(),[500000,800000]);
        assert.deepEqual(report.staffSummaries.map(x=>[x.userId,x.cashInTotalPaise,x.expenseTotalPaise]).sort(),
          [[wellness.id,1000000,125000],[pharmacy.id,1000000,75000]].sort());
        for(const rows of [report.departmentSummaries,report.categorySummaries]){
          assert.equal(rows.reduce((n,x)=>n+x.cashInTotalPaise,0),2000000);
          assert.equal(rows.reduce((n,x)=>n+x.expenseTotalPaise,0),200000);
        }
        assert.ok(state().notifications.every(x=>x.recipientUserId===admin.id));
        assert.deepEqual(state().notifications.map(x=>x.type).sort(),["closing_submitted","expense_recorded","expense_recorded"]);
      }
    }
    return state();
  } finally { t.mock.timers.reset() }
}
