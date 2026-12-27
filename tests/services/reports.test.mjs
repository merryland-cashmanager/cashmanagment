import test from "node:test";
import assert from "node:assert/strict";
import {createReportService} from "@/services/report-service";
import {authRepository,catalogRepository,transactionRepository} from "@/repositories";
import {fixture,save,current,today} from "../fixtures/access.mjs";
import {ledger,ok,prior} from "../fixtures/reports.mjs";
import {buildDefaultReportConfiguration as config,REPORT_PDF_MAX_DETAIL_ROWS} from "@/lib/reports";

test("E059 service rejects interleaved writes and IST rollover",async t=>{
  const {admin,as}=await fixture(t);as(admin);
  let day=today,change;
  const catalogRepo=Object.create(catalogRepository);
  catalogRepo.listCategories=async()=>{
    const result=await catalogRepository.listCategories();
    if(change)change();
    return result;
  };
  const service=createReportService({authRepo:authRepository,txRepo:transactionRepository,catalogRepo,dateProvider:()=>day});
  const generate=()=>service.generateFinancialReport(config("complete_financial"));
  const r=ok(await generate()).report;day=prior;
  assert.equal((await service.verifyPdfDownloadAuthorization(r)).error.code,"date_rollover");day=today;
  const base=current();
  for(const edit of [s=>s.catalogRevision++,s=>s.openingBalanceByDate[today]=s.closingsByDate[today].openingBalancePaise=1200000,
    s=>s.closingsByDate[today].version++,s=>s.closingsByDate[today].status="submitted"]){
    save(base);change=()=>{const s=current();edit(s);save(s)};
    assert.equal((await generate()).error.code,"conflict");
  }
  for(const type of ["cash_in","expense","handover"]){
    save(ledger(base,0));change=()=>save(ledger(base,[[type,1,type==="handover"?0:1]]));
    assert.equal((await generate()).error.code,"conflict");
  }
});
test("E063–65 selection controls PDF limit, without preview truncation",async t=>{
  const {admin,as}=await fixture(t);as(admin);
  const service=createReportService({authRepo:authRepository,txRepo:transactionRepository,catalogRepo:catalogRepository});
  assert.equal(REPORT_PDF_MAX_DETAIL_ROWS,500);
  const base=current();
  for(const n of [0,1,110,499,500,501,800]){
    save(ledger(base,n));
    const report=ok(await service.generateFinancialReport(config("complete_financial"))).report;
    assert.equal(report.totalDetailRowsCount,n);assert.equal(report.cashInRows.length,n);
    assert.equal((await service.verifyPdfDownloadAuthorization(report)).ok,n<=500);
    ok(await service.verifyPdfDownloadAuthorization(ok(await service.generateFinancialReport(config("balance_on_hand"))).report));
  }
});
test("Q19 authorization required for options, validation, generation and download",async t=>{
  const {admin,wellness,as}=await fixture(t);as(admin);
  const service=createReportService({authRepo:authRepository,txRepo:transactionRepository,catalogRepo:catalogRepository});
  const c=config("complete_financial");
  const r=ok(await service.generateFinancialReport(c)).report;
  for(const user of [null,wellness,admin]){
    as(user,user===admin?999:1);
    for(const result of [await service.getReportBuilderOptions(),await service.validateReportConfiguration(c),
      await service.getReportPreviewData(c),await service.verifyPdfDownloadAuthorization(r)])assert.equal(result.ok,false);
  }
});
