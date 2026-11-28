import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { clean } from "../api/data.js";

// load the page's math (everything before render) into a sandbox
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const js = html.split("<script>")[1].split("function render(){")[0];
const ctx = vm.createContext({ document: {} });
vm.runInContext(js + ";this.api={S,run,parts,target,ym}", ctx);
const { S, run, parts, target, ym } = ctx.api;

test("statement balance replaces the calculated balance from that month on", () => {
  S.statements = [];
  const P0 = parts(), a0 = run(P0.pre, k => P0.m[k] || 0, P0.ov);
  const k = ym("2027-03"), row = a0.rows.find(r => r.d === k);
  S.statements = [{ m: "2027-03", b: row.b + 1000 }];
  const P = parts(), a = run(P.pre, k => P.m[k] || 0, P.ov), r = a.rows.find(r => r.d === k);
  assert.equal(r.b, row.b + 1000);
  assert.ok(Math.abs(r.c - row.b) < 1e-6);
  assert.ok(a.rows.length >= a0.rows.length);
  S.statements = [];
});

test("target finds the smallest whole-dollar monthly extra", () => {
  const P = parts(), f = ym("2026-12"), tg = ym("2040-12");
  const x = target(P, tg, f), go = x => run(P.pre, k => (P.m[k] || 0) + (k >= f ? x : 0), P.ov);
  const end = q => q.rows[q.rows.length - 1].d;
  assert.ok(x > 0);
  assert.ok(end(go(x)) <= tg);
  assert.ok(end(go(x - 1)) > tg);
  assert.equal(target(P, ym("2099-01"), f), 0);
  assert.equal(target(P, f - 1, f), null);
});

test("api rejects bad data and rounds amounts", () => {
  assert.deepEqual(clean({ extras: [{ m: "2026-11", a: "4500.004" }] }), { extras: [{ m: "2026-11", a: 4500 }], statements: [] });
  assert.throws(() => clean({ extras: [{ m: "2026-13", a: 1 }] }));
  assert.throws(() => clean({ extras: [{ m: "2026-11", a: -5 }] }));
  assert.throws(() => clean({ extras: "x" }));
});
