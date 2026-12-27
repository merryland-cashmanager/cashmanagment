import { strict as assert } from "node:assert";
import { getCurrentBusinessDateIST } from "@/lib/dates";
import { ledgerStorageAdapter, DEMO_LEDGER_STORAGE_KEY } from "@/stores/ledger-storage";
import { BrowserCredentialStorageAdapter, createCredentialVerifier } from "@/stores/credential-storage";
import { authService } from "@/services";

export const today = getCurrentBusinessDateIST();
export const sessionKey = "cashtrack:demo:session:v1";
export const ledgerKey = DEMO_LEDGER_STORAGE_KEY;
export const current = () => ledgerStorageAdapter.loadOrSeed(today);
export const save = state => ledgerStorageAdapter.saveState(state);
export const yoga = { categoryId:"cat_yoga", canCashIn:true, canExpense:true };
export const account = (initialPassword=crypto.randomUUID()) => ({confirmPassword:initialPassword,name:"Fictional Tester",username:"qa.person",departmentId:"dept_wellness",categoryAssignments:[yoga],initialPassword});
export const item = () => ({categoryId:yoga.categoryId,amountInput:"10.00",collectionMode:"individual",customerName:"Example",purpose:"Test",openedBusinessDate:today,idempotencyKey:crypto.randomUUID()});

export function financial() {
  const {transactions,closingsByDate,openingBalanceByDate,notifications,correctionOperations,correctionRequests}=current();
  const balance=transactions.filter(tx=>tx.businessDate===today).reduce((sum,tx)=>sum+(["expense","handover"].includes(tx.type)?-1:1)*tx.amountPaise,openingBalanceByDate[today]);
  assert.equal(balance,2200000);
  return JSON.stringify({transactions,closingsByDate,openingBalanceByDate,notifications,correctionOperations,correctionRequests});
}

export async function fixture(t) {
  const data=new Map();
  const storage={getItem:key=>data.get(key)??null,setItem:(key,v)=>data.set(key,v),removeItem:key=>data.delete(key)};
  globalThis.window={localStorage:storage};
  t.after(()=>{delete globalThis.window;});
  save(current());
  const users=current().catalogUsers;
  const [admin,wellness,pharmacy]=users;
  const adapter=new BrowserCredentialStorageAdapter();
  const state=await adapter.read();
  const password=crypto.randomUUID();
  state.verifiersByUserId[wellness.id]=await createCredentialVerifier(wellness.id,password);
  await adapter.write(state);
  // Install only a reference. Real repository resolves activity, version and role.
  function as(user,version=user?.sessionVersion??1) {
    if (!user) return data.delete(sessionKey);
    data.set(sessionKey,JSON.stringify({userId:user.id,sessionVersion:version,signedInAt:new Date().toISOString()}));
  }
  async function login(user,secret=password) {
    as(null);
    return (await authService.signIn({username:user.username,password:secret})).ok;
  }
  return {data,storage,admin,wellness,pharmacy,adapter,as,login,password};
}

