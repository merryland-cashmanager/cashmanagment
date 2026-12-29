import assert from "node:assert/strict";
import test from "node:test";
import { connectionOptions } from "@backend/db/connection";

test("a database on this machine needs no encryption", () => {
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    const url = `postgres://app:pw@${host}:5432/cashtrack`;
    assert.deepEqual(connectionOptions(url), { connectionString: url });
  }
});

test("any other database is always encrypted and its certificate checked, whatever the address says", () => {
  const base = "postgres://app.ref:p%40ss@aws-1-ap-south-1.pooler.supabase.com:6543/postgres";
  for (const url of [base, `${base}?sslmode=disable`, `${base}?sslmode=no-verify`, `${base}?sslmode=require&sslrootcert=x`]) {
    assert.deepEqual(connectionOptions(url), { connectionString: base, ssl: { rejectUnauthorized: true, ca: undefined } }, url);
  }
  // Some hosts store a multi-line setting on one line.
  assert.equal(connectionOptions(base, "-----BEGIN-----\\nabc\\n-----END-----").ssl.ca, "-----BEGIN-----\nabc\n-----END-----");
});
