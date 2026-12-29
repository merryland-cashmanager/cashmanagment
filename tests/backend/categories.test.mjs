import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { catalogRoute, categoryWorkspaceRoute, createCategoryRoute, setCategoryActivationRoute, updateCategoryRoute } from "@backend/routes/categories";
import { createClinic } from "./helpers/clinic.mjs";

const code = (response) => response.body.error?.code ?? "ok";

async function setup(t) {
  const clinic = await createClinic(t);
  const { call, ids } = clinic;
  return {
    ...clinic,
    create: (changes, options) =>
      call(createCategoryRoute, { method: "POST", body: { name: "Massage", usage: "both", departmentId: ids.wellness, ...changes }, ...options }),
    update: (changes, id = ids.yoga) => call(updateCategoryRoute, { method: "PATCH", params: { id }, body: { name: "Yoga", usage: "both", ...changes } }),
    activate: (active, changes) => call(setCategoryActivationRoute, { method: "POST", params: { id: ids.yoga }, body: { active, confirmed: true, ...changes } }),
  };
}

test("G new categories are checked, and nobody gets access automatically", async (t) => {
  const { create, ids, ownerQuery, audits } = await setup(t);
  for (const [change, expected] of [
    [{ name: " yOgA " }, "duplicate_category"], [{ name: " " }, "invalid_input"], [{ name: "x".repeat(81) }, "invalid_input"],
    [{ departmentId: randomUUID() }, "validation_error"], [{ usage: "unknown" }, "invalid_input"],
  ]) assert.equal(code(await create(change)), expected, JSON.stringify(change));
  assert.equal((await create({}, { person: "aarav" })).status, 403);

  const { workspace } = (await create({ name: " Head   Massage " })).body.data;
  const entry = workspace.categories.find((category) => category.name === "Head Massage");
  assert.deepEqual([entry.usage, entry.assignedStaffCount, entry.supportsConsolidatedCollection, entry.active], ["both", 0, false, true]);
  assert.equal((await ownerQuery("select count(*) as n from user_category_permissions where category_id = 6"))[0].n, 0);
  assert.equal((await audits("category_created"))[0].entity_label, "Head Massage");

  const pharmacy = (await create({ name: "Yoga", departmentId: ids.pharmacy, usage: "cash_in" })).body.data.workspace;
  assert.equal(pharmacy.categories.find((category) => category.name === "Yoga" && category.departmentId === ids.pharmacy).supportsConsolidatedCollection, true);
});

test("restricting a category's use needs a confirmation and removes that access", async (t) => {
  const { update, ids, ownerQuery, audits } = await setup(t);
  assert.equal(code(await update({ usage: "cash_in" })), "usage_change_requires_confirmation");
  assert.equal(code(await update({ usage: "cash_in", confirmedAccessImpact: true, name: "Yoga Class" })), "ok");
  assert.deepEqual(await ownerQuery("select can_cash_in, can_expense from user_category_permissions where user_id = 2 and category_id = 1"), [{ can_cash_in: true, can_expense: false }]);
  const [audit] = await audits("category_updated");
  assert.deepEqual([audit.before_values, audit.after_values], [{ name: "Yoga", usage: "both" }, { name: "Yoga Class", usage: "cash_in" }]);
  assert.equal(code(await update({ usage: "expense", confirmedAccessImpact: true })), "ok");
  assert.equal((await ownerQuery("select count(*) as n from user_category_permissions where user_id = 2 and category_id = 1"))[0].n, 0, "no access left means no row");
  assert.equal(code(await update({ name: "food" })), "duplicate_category");
  assert.equal(code(await update({}, randomUUID())), "not_found");
  assert.equal(code(await update({ departmentId: ids.pharmacy })), "category_department_locked");
});

test("closing and reopening a category", async (t) => {
  const { activate, call, audits } = await setup(t);
  assert.equal(code(await activate(false, { confirmed: false })), "invalid_input");
  const closed = (await activate(false, { expectedCatalogRevision: 1 })).body.data.workspace;
  assert.deepEqual([closed.activeCategoryCount, closed.inactiveCategoryCount, closed.catalogRevision], [4, 1, 2]);
  assert.equal(code(await activate(false)), "validation_error");
  assert.equal(code(await activate(true, { expectedCatalogRevision: 1 })), "stale_revision");
  assert.equal(code(await activate(true)), "ok");
  assert.equal((await audits("category_deactivated")).length, 1);
  assert.equal((await audits("category_activated")).length, 1);
  assert.equal((await call(categoryWorkspaceRoute, { person: "priya" })).status, 403);
});

test("the category list names staff who would lose their last cash-in or expense category", async (t) => {
  const { call } = await setup(t);
  const { data } = (await call(categoryWorkspaceRoute)).body;
  const byName = Object.fromEntries(data.categories.map((category) => [category.name, category.staffAtRiskIfDisabledNames]));
  assert.deepEqual(byName, { Yoga: [], Food: [], IP: [], OP: [], "Medicines & Stock": ["Priya Pillai"] });
});

test("the catalog shows staff only their own department and categories", async (t) => {
  const { call, ids } = await setup(t);
  const staff = (await call(catalogRoute, { person: "priya" })).body.data;
  assert.equal(staff.department.id, ids.pharmacy);
  assert.deepEqual(staff.categories.map((category) => category.name).sort(), ["IP", "Medicines & Stock", "OP"]);
  assert.ok(staff.permissions.every((permission) => permission.userId === ids.priya));
  assert.deepEqual([staff.users, staff.departments], [[], []]);
  const owner = (await call(catalogRoute)).body.data;
  assert.deepEqual([owner.departments.length, owner.categories.length, owner.users.length], [2, 5, 3]);
});
