import test from "node:test";
import assert from "node:assert/strict";
import { fromUnits, show, showUsdt, toUnits, usdt } from "../src/lib/money.ts";
import { addressProblem, checksum, readPeople, totalUnits } from "../src/lib/people.ts";

const A = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed", B = "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359";

test("amounts are exact and never floats", () => {
  assert.equal(usdt("0.1")! + usdt("0.2")!, usdt("0.3"));
  assert.equal(usdt("1"), 10n ** 18n);
  for (const bad of ["", "-1", "1e3", "1.", ".5", "0.0000001", "abc", "1 000"]) assert.equal(usdt(bad), null, bad);
  assert.equal(fromUnits(154700n, 8), "0.001547");
  assert.equal(fromUnits(100000000n, 8), "1");
  assert.equal(showUsdt(toUnits("1250.5", 18)!), "1,250.50");
  assert.equal(show(toUnits("0.999", 18)!, 18, 2), "0.99", "rounds down");
});
test("a mistyped address is caught by its checksum", () => {
  assert.equal(checksum(A.toLowerCase()), A);
  assert.equal(checksum("0x55d398326f99059ff775485246999027b3197955"), "0x55d398326f99059fF775485246999027B3197955");
  assert.equal(addressProblem(A), null);
  assert.match(addressProblem(A.replace("5aAe", "5aAd"))!, /typo/);
  assert.equal(addressProblem(A.toLowerCase()), null, "all lower case carries no checksum");
  assert.match(addressProblem("0x" + "0".repeat(40))!, /empty/);
});
test("reads names, amounts and pasted rows", () => {
  const good = readPeople(`Ada, ${A}, 25\n${B} 12.5 USDT\n\n`);
  assert.deepEqual(good.map((l) => [l.line, l.person?.name, l.person?.address, l.person?.units]), [[1, "Ada", A, (25n * 10n ** 18n).toString()], [2, "", B, "12500000000000000000"]]);
  assert.equal(readPeople(`Ada Obi\t${A}\t1,250.75`)[0]!.person!.units, usdt("1250.75")!.toString());
  assert.equal(readPeople(`Ada\t40\t${A}`)[0]!.person!.units, usdt("40")!.toString());
  assert.equal(totalUnits(good.map((l) => l.person!)), usdt("37.5"));
});
test("explains each bad line instead of dropping it", () => {
  const p = (s: string) => readPeople(s)[0]!.problem ?? "";
  assert.match(p("Ada 25"), /address/);
  assert.match(p(`Ada ${A}`), /amount/);
  assert.match(p(`Ada ${A} 25,50`), /point/);
  assert.match(p(`Ada ${A} 0.001`), /smallest/);
  assert.match(p(`Ada ${A} 0.0000001`), /6 decimal/);
  assert.match(p(`Ada ${A}99 5`), /42 characters/);
  assert.match(p(`Ada ${A} -5`), /amount/);
  assert.match(readPeople(`${A} 1\n${A.toLowerCase()} 2`)[1]!.problem!, /line 1/);
});
