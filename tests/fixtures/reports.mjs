import {today,current} from "./access.mjs";
import {addDaysToBusinessDate} from "@/lib/dates";
import {correctionService} from "@/services";
import assert from "node:assert/strict";

export const prior=addDaysToBusinessDate(today,-1);
export const ok=r=>{assert.ok(r.ok,r.error?.message);return r.data};
export async function correct(tx,n,extra={}){
  const input={originalTransactionId:tx.id,kind:n===null?"reversal_only":"reversal_and_replacement",
    amountInput:n===null?undefined:String(n),reason:"Fictional correction",openedBusinessDate:today,idempotencyKey:crypto.randomUUID(),...extra};
  const {reviewRevision}=ok(await correctionService.previewCorrectionImpact(input));
  ok(await correctionService.commitAdminCorrection({...input,reviewRevision}));
  return current();
}
export function ledger(base,scenario){
  const s=structuredClone(base),template=s.closingsByDate[today];
  Object.assign(s,{transactions:[],notifications:[],auditEvents:[],idempotencyReceipts:{},openingBalanceByDate:{},closingsByDate:{},correctionOperations:[],correctionRequests:[]});
  const [admin,staff]=s.catalogUsers;
  s.catalogUsers.push({...staff,id:"third",username:"third",name:"Third Staff",displayLabel:"Third Staff"});
  function day(date,opening,rows,delta=0){
    let expected=opening*100;
    const id="day"+date,stamp=today+"T06:00:00.000Z";
    s.openingBalanceByDate[date]=expected;
    if(delta)rows.push(["adjustment",delta,0,{linkedClosingId:id}]);
    for(const [type,n,index=1,extra] of rows){
      const shared=["handover","adjustment"].includes(type),actor=s.catalogUsers[index];
      const ref="QA"+String(s.transactions.length+1).padStart(4,"0");
      const amountPaise=Math.round(n*100);
      s.transactions.push({id:ref,referenceCode:ref,type,amountPaise,businessDate:date,createdAt:date+"T04:00:00.000Z",
        actorUserId:actor.id,actorNameSnapshot:actor.name,departmentId:shared?null:index===2?"dept_pharmacy":"dept_wellness",
        categoryId:shared?null:index===2?(type==="expense"?"cat_pharmacy_supplies":"cat_ip"):"cat_yoga",
        ...(type==="cash_in"?{collectionMode:"individual",customerName:"Example"}:type==="expense"?{purpose:"Supplies"}:
        type==="handover"?{sourceReference:"Shared Counter / All Staff",handoverSourceType:"shared_counter",receivedByUserId:admin.id}:{}),...extra});
      if(type!=="adjustment")expected+=amountPaise*(type==="cash_in"?1:-1);
    }
    const final=expected+delta*100;
    s.closingsByDate[date]={...template,id,businessDate:date,openingBalancePaise:opening*100,expectedClosingPaise:expected,
      ...(delta?{status:"locked",actualCountedPaise:final,differencePaise:delta*100,verifiedCountPaise:final,finalClosingBalancePaise:final,
        adjustmentTransactionId:s.transactions.at(-1).id,adjustmentPaise:delta*100,verifiedByUserId:admin.id,submittedByUserId:staff.id,
        submittedAt:date+"T05:00:00.000Z",verifiedAt:date===today?stamp:date+"T06:00:00.000Z"}:{})};
  }
  const trio=(a,b,c)=>[["cash_in",a],["expense",b],["handover",c,0]];
  if(scenario==="month"){
    for(let i=0;i<30;i++)day(addDaysToBusinessDate(today,i-29),10000+i%2*100,[],i%2?-100:100);
  }else if(scenario==="long"){
    day(today,10000,[
      ["cash_in",14,1,{customerName:"Guest ".repeat(20),remarks:"<b>Example</b> & ".padEnd(300,"X"),actorNameSnapshot:"Long Name ".repeat(6),categoryNameSnapshot:"Group ".repeat(10)}],
      ["cash_in",22,2,{collectionMode:"consolidated",consolidatedReference:"A".repeat(64),customerName:undefined}],
      ["expense",10,1,{purpose:"Purpose ".repeat(20),recipient:"Recipient ".repeat(12),remarks:"Line 1\nLine 2",receiptAttachment:{storageKey:"private-test-key"}}]
    ]);
  }else if(typeof scenario==="number")day(today,10000,Array.from({length:scenario},()=>["cash_in",1.01]));
  else if(Array.isArray(scenario))day(today,10000,scenario);
  else if(scenario==="multi"||scenario==="history"){
    day(prior,10000,scenario==="multi"?trio(4000,1000,2000):trio(2000,1000,0).slice(0,2),scenario==="multi"?-200:0);
    day(today,scenario==="multi"?10800:11000,trio(3000,500,1000).slice(0,scenario==="multi"?3:2));
  }else if(scenario==="backdate"){
    day(prior,10000,[["cash_in",500,0,{createdAt:today+"T04:00:00.000Z",backdateReason:"Late posting",isBackdated:true}]]);
    day(today,10500,[]);
  }else if(scenario==="text")day(today,10000,[["cash_in",12345678.91,1,{customerName:"José & മീര (Test)",remarks:"Long "+"W".repeat(75)+" end"}]]);
  else if(scenario==="filtered")day(today,10000,[["cash_in",5000],["cash_in",2000,3],["cash_in",1000,0],["expense",1500],["expense",500,0],["cash_in",7000,2],["expense",1000,2],["handover",5000,0]]);
  else {assert.ok(["shortage","single"].includes(scenario));day(today,10000,trio(19500,2500,13000),scenario==="shortage"?-200:0)}
  return s;
}
