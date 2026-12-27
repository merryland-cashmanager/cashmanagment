import test from "node:test";
import assert from "node:assert/strict";
import {staffManagementService as staff,categoryManagementService as cats,cashInService,authService} from "@/services";
import {MockCatalogRepository} from "@/repositories/mock/mock-catalog-repository";
import {transactionRepository} from "@/repositories";
import {account,fixture,current,item,financial,sessionKey} from "../fixtures/access.mjs";

for(const locks of [true,false]){
  test("J concurrent normalized duplicates and delayed reset with Web Locks "+locks,async t=>{
    if(!locks){
      Object.defineProperty(navigator,"locks",{value:undefined,configurable:true});
      t.after(()=>{delete navigator.locks;});
    }
    assert.equal(!!navigator.locks,locks);
    const {admin,as,wellness,adapter}=await fixture(t);
    as(admin);
    const initial=financial();
    const users=await Promise.allSettled(["qa.person"," QA.Person "].map(username=>staff.createStaffAccount({...account(),username})));
    const categories=await Promise.allSettled(["Unique"," uNiQue "].map(name=>cats.createCategory({name,usage:"both",departmentId:"dept_wellness"})));
    if (!locks) {
      assert.ok([...users,...categories].every(r=>r.status==="rejected"));
      assert.equal(financial(),initial);
      return;
    }
    for(const results of [users,categories]) assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
    const repo=new MockCatalogRepository({credentials:adapter});
    const read=adapter.read.bind(adapter);
    const entered=Promise.withResolvers(),release=Promise.withResolvers();
    adapter.read=async()=>{const snapshot=await read();entered.resolve();await release.promise;return snapshot};
    const secret=crypto.randomUUID();
    const rotate=repo.resetStaffPassword({actorAdmin:admin,input:{userId:wellness.id,newPassword:secret,confirmPassword:secret,confirmed:true}});
    await entered.promise;
    const deactivate=staff.setStaffActivation({userId:wellness.id,active:false,confirmed:true});
    if(!locks) await deactivate;
    release.resolve();
    const [result,other]=await Promise.allSettled([rotate,deactivate]);
    assert.equal(other.status,"fulfilled");
    assert.equal(current().catalogUsers[1].active,false);
    assert.equal(result.status,locks?"fulfilled":"rejected");
    assert.equal(initial,financial());
  });
}

test("G pending commit rechecks permission and session after lock acquisition",async t=>{
  const {admin,as,wellness,data}=await fixture(t);
  const before=financial();
  const locks=navigator.locks;
  for(const action of ["reset","permission"]){
    const entered=Promise.withResolvers(),release=Promise.withResolvers();
    // Pause the submission just before the repository takes its actual lock.
    Object.defineProperty(navigator,"locks",{configurable:true,value:{request:async(name,op)=>{
      entered.resolve();await release.promise;return locks.request(name,op);
    }}});
    const user=current().catalogUsers[1];
    as(user);
    const ref=data.get(sessionKey);
    const pending=cashInService.createCashIn(item());
    await entered.promise;
    delete navigator.locks;
    as(admin);
    const secret=crypto.randomUUID();
    if(action==="reset") await staff.resetStaffPassword({userId:wellness.id,newPassword:secret,confirmPassword:secret,confirmed:true});
    else await staff.updateStaffAccount({...user,userId:user.id,categoryAssignments:[]});
    const events=current().auditEvents.length;
    data.set(sessionKey,ref);
    release.resolve();
    assert.ok(!(await pending).ok,action);
    assert.equal(current().auditEvents.length,events);
    assert.equal(financial(),before);
    const session=await authService.getSession();
    assert.equal(Boolean(session.data),action==="permission");
  }
});

test("I catalog revision invalidates report snapshot without changing transactions",async t=>{
  const {as,admin}=await fixture(t);as(admin);
  const before=await transactionRepository.getReportLedgerSnapshot();
  await cats.updateCategory({categoryId:"cat_yoga",name:"Renamed Yoga",usage:"both"});
  const after=await transactionRepository.getReportLedgerSnapshot();
  assert.notEqual(before.snapshotRevisionId,after.snapshotRevisionId);
  assert.deepEqual(before.transactions,after.transactions);
});
