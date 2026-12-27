import test from "node:test";
import {fixture,current} from "../fixtures/access.mjs";
import {acceptance} from "../fixtures/acceptance.mjs";

test("Two IST days reconcile across dashboards, correction, lock, carry and reports",async t=>{
  const f=await fixture(t);
  await acceptance(t,f,current());
});
