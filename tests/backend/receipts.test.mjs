import assert from "node:assert/strict";
import test from "node:test";
import { receiptRoute, uploadReceiptRoute } from "@backend/routes/receipts";
import { updateStaffRoute } from "@backend/routes/staff";
import { createClinic } from "./helpers/clinic.mjs";
import { code, entryHelpers } from "./helpers/entries.mjs";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const JPEG = Buffer.from("ffd8ffe000104a46494600010101", "hex");
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([20, 0, 0, 0]), Buffer.from("WEBPVP8 ")]);

async function setup(t) {
  const clinic = await createClinic(t);
  const upload = (bytes, { name = "bill.png", ...options } = {}) =>
    clinic.call(uploadReceiptRoute, { person: "aarav", method: "POST", raw: bytes, headers: { "x-file-name": encodeURIComponent(name), "content-type": "image/png" }, ...options });
  const view = (id, person) => clinic.call(receiptRoute, { person, params: { id } });
  return { ...clinic, ...entryHelpers(clinic), upload, view };
}

test("photos are recognised by their content, not their name", async (t) => {
  const { upload, ownerQuery, storage } = await setup(t);
  for (const bytes of [PNG, JPEG, WEBP]) assert.equal((await upload(bytes, { name: "photo.txt" })).status, 200);
  assert.deepEqual((await ownerQuery("select mime_type from receipts order by id")).map((row) => row.mime_type), ["image/png", "image/jpeg", "image/webp"]);
  assert.equal(code(await upload(Buffer.from("<html><script>alert(1)</script>"), { name: "photo.jpg" })), "invalid_input");
  assert.equal(code(await upload(Buffer.alloc(0))), "invalid_input");
  assert.equal(storage.files.size, 3);
  assert.ok([...storage.files.keys()].every((key) => !key.includes("photo")));
});

test("F8 a photo may be 4 MB and not a byte more", async (t) => {
  const { upload, storage } = await setup(t);
  const photo = (size) => Buffer.concat([JPEG, Buffer.alloc(size - JPEG.length)]);
  assert.equal(code(await upload(photo(4194304))), "ok");
  assert.equal(code(await upload(photo(4194305))), "invalid_input");
  assert.equal(storage.files.size, 1);
});

test("a storage failure is reported and leaves no record", async (t) => {
  const { upload, storage, count } = await setup(t);
  storage.put = async () => { throw new Error("bucket offline at https://secret.example"); };
  const response = await upload(PNG);
  assert.deepEqual([response.status, response.body.error.code], [502, "receipt_storage_failed"]);
  assert.doesNotMatch(response.body.error.message, /secret/);
  assert.equal(await count("receipts"), 0);
});

test("only people who can record expenses may upload", async (t) => {
  const { upload, call, ids } = await setup(t);
  assert.equal((await upload(PNG, { person: null })).status, 401);
  assert.equal(code(await upload(PNG, { person: "admin" })), "ok");
  await call(updateStaffRoute, { method: "PATCH", params: { id: ids.priya }, body: { name: "Priya Pillai", username: "staff02", departmentId: ids.pharmacy, categoryAssignments: [{ categoryId: ids.ip, canCashIn: true, canExpense: false }] } });
  assert.equal((await upload(PNG, { person: "priya" })).status, 403);
});

test("staff can open only their own receipt from today; the owner can open any", async (t) => {
  const { upload, expense, view, ids, clock, storage, signInAs } = await setup(t);
  const attach = async (person, changes) => {
    const { receiptId } = (await upload(PNG, { person, name: 'my "bill"\r\nSet-Cookie: x=1 बिल.png' })).body.data;
    return (await expense(10, { receiptId, ...changes }, { person })).body.data.transaction;
  };
  const own = await attach("aarav");
  const other = await attach("priya", { departmentId: ids.pharmacy, categoryId: ids.supplies });
  assert.equal(own.receiptAttachment.mimeType, "image/png");
  assert.ok(!("storageKey" in own.receiptAttachment));

  const image = await view(own.id, "aarav");
  assert.deepEqual(Buffer.from(image.body), PNG);
  assert.deepEqual([image.headers.get("content-type"), image.headers.get("cache-control"), image.headers.get("x-content-type-options")], ["image/png", "no-store", "nosniff"]);
  assert.match(image.headers.get("content-disposition"), /^inline; filename\*=UTF-8''[\w%.'()*~!-]+$/);
  assert.equal(image.headers.get("set-cookie"), null);
  assert.equal((await view(other.id, "aarav")).status, 404);
  assert.equal((await view(other.id, "admin")).status, 200);
  const plain = (await expense(1, {}, { person: "aarav" })).body.data.transaction;
  assert.equal((await view(plain.id, "admin")).status, 404);
  storage.files.clear();
  assert.equal((await view(own.id, "admin")).status, 404, "a missing file is not found, not a crash");
  clock.set(new Date("2026-12-29T19:00:00Z"));
  await signInAs("aarav");
  assert.equal((await view(own.id, "aarav")).status, 404);
});
