import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("../", import.meta.url).pathname;
const verify = (dir: string) => spawnSync(process.execPath, [join(dir, "evidence/verify.ts"), "--saved"], { encoding: "utf8" });

test("the saved public records back every claim about the group payment", () => {
  const r = verify(root);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
test("the check fails when a record doesn't match the claim", () => {
  const copy = mkdtempSync(join(tmpdir(), "payhatch-"));
  for (const d of ["evidence", "src/lib", "package.json"]) cpSync(join(root, d), join(copy, d), { recursive: true });
  const file = join(copy, "src/lib/proof.json");
  writeFileSync(file, readFileSync(file, "utf8").replace('"usdt": "0.40"', '"usdt": "0.41"'));
  const r = verify(copy);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL {2}0\.41 USDT/);
});
