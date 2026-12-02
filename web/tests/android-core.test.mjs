// The Android app runs the same checks as the website: its bundled core must give identical results.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { analyse } from "../src/lib/scan/bill-ocr.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "../..");

test("the Android core bundle is up to date and matches the website scanner", () => {
  const dest = path.join(ROOT, "android/app/src/main/assets/zhapto-core.js");
  const before = fs.readFileSync(dest, "utf8");
  execFileSync("node", [path.join(ROOT, "scripts/build_android_core.mjs")]);
  assert.equal(fs.readFileSync(dest, "utf8"), before, "run node scripts/build_android_core.mjs and commit the result");
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(before, sandbox);
  const screens = [
    { name: "order-1", text: "Bill details\nItem Total 101\nDelivery Fee 235\nHandling Fee 215\nTo Pay 151" },
    { name: "deals", text: "LOWEST PRICE DEALS\nCorn Flakes 10 mins 3 left\nApply for a co-branded Credit Card" },
  ];
  const a = sandbox.ZhaptoCore.analyse(screens);
  const b = analyse(screens);
  assert.equal(JSON.stringify(a.checklist), JSON.stringify(b.checklist));
  assert.equal(JSON.stringify(a.bills.map((x) => x.bill)), JSON.stringify(b.bills.map((x) => x.bill)));
  assert.equal(a.checklist.length, 13);
});
