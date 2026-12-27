import test from "node:test";
import assert from "node:assert/strict";
import {computeSharedCounterSnapshot} from "@/lib/ledger";
import {parseRupeesToPaise,MAX_SAFE_PAISE_LIMIT} from "@/lib/money";

test("E015–019 canonical INR and checked sums",()=>{
  for(const bad of ["", "0", "-0.01", "1.999", "1e3", "1,2", "1 0","1000000000.00","NaN","Infinity"])
    assert.equal(parseRupeesToPaise(bad).ok,false,bad);
  assert.equal(parseRupeesToPaise("999999999.99").paise,MAX_SAFE_PAISE_LIMIT);
  assert.equal(parseRupeesToPaise("1,23,456.78").paise,12345678);
  const paise=x=>parseRupeesToPaise(x).paise;
  assert.deepEqual(["0.01","0.50"," 100 ","100.1"].map(paise),[1,50,10000,10010]);
  assert.equal(paise("100.10")+paise("200.20"),30030);
  assert.ok(!parseRupeesToPaise(Number.MAX_SAFE_INTEGER+1).ok);
  const businessDate="2026-12-12";
  const tx={businessDate,type:"cash_in",amountPaise:1};
  assert.throws(()=>computeSharedCounterSnapshot({businessDate,transactions:[tx],openingBalancePaise:Number.MAX_SAFE_INTEGER}),/Unsafe/);
  assert.throws(()=>computeSharedCounterSnapshot({businessDate,transactions:[{...tx,amountPaise:Number.MAX_SAFE_INTEGER},tx],openingBalancePaise:0}),/Unsafe/);
});
