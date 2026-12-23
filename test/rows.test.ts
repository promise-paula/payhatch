import test from "node:test";
import assert from "node:assert/strict";
import { usdt } from "../src/lib/money.ts";
import { checkRows, EMPTY, fromDraft, splitLines, toCsv, toDraft } from "../src/lib/rows.ts";

const A = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed", B = "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359";
const row = (name: string, address: string, amount: string) => ({ name, address, amount });

test("each field is read on its own", () => {
  const [a, b] = checkRows([row("Unit 7, 900", A, "25"), row(`0x99 ${B} 500`, B, "1,250.50 USDT")]);
  assert.deepEqual([a!.person!.name, a!.person!.address, a!.person!.units], ["Unit 7, 900", A, usdt("25")!.toString()]);
  assert.equal(b!.person!.address, B); assert.equal(b!.person!.units, usdt("1250.50")!.toString());
});
test("an unclear amount is never guessed", () => {
  for (const bad of ["1 500", "25,50", "1e3", "-4", "25 or 30", "2.5.1", "0", "0.009", "0.0000001", "abc"]) {
    const [c] = checkRows([row("Ada", A, bad)]);
    assert.ok(c!.amount && !c!.person, bad);
  }
});
test("both fields are explained at once, and blank rows are ignored", () => {
  const [a, b, c] = checkRows([row("Ada", "0x123", "x"), EMPTY, row("", "", "5")]);
  assert.match(a!.address!, /42 characters/); assert.match(a!.amount!, /number/);
  assert.equal(b!.blank, true); assert.match(c!.address!, /Add their/); assert.equal(c!.amount, undefined);
});
test("the same address twice is caught whatever its case", () => {
  const got = checkRows([row("Ada", A, "1"), EMPTY, row("Ben", A.toLowerCase(), "2")]);
  assert.match(got[2]!.address!, /person 1/); assert.ok(got[0]!.person);
});
test("pasted lines land in the right fields", () => {
  const cases: [string, ReturnType<typeof row>][] = [
    [`Ada, ${A}, 25`, row("Ada", A, "25")],
    [`${A} 12.5 USDT`, row("", A, "12.5 USDT")],
    [`Ada Obi\t${A}\t1,250.75`, row("Ada Obi", A, "1,250.75")],
    [`Unit 7\t${A}\t25\tUSDT\tthanks`, row("Unit 7", A, "25")],
    [`Ada\t40\t${A}`, row("Ada", A, "40")],
    [`${A}, Ada, 25`, row("Ada", A, "25")],
    [`${A}\tAda\t25`, row("Ada", A, "25")],
    [`"Obi, Ada",${A},"1,250.75"`, row("Obi, Ada", A, "1,250.75")],
    [`Ada, ada.eth, 25`, row("Ada", "ada.eth", "25")],
    [`Ada 25`, row("Ada", "", "25")],
    [`Ada, ${A}, 25, 30`, row("Ada", A, "25, 30")],
  ];
  for (const [text, want] of cases) assert.deepEqual(splitLines(text), [want], text);
  assert.deepEqual(splitLines(`Name, Address, USDT\r\nAda, ${A}, 1\r\n\r\nBen, ${B}, 2`).map((r) => r.name), ["Ada", "Ben"]);
  assert.ok(checkRows(splitLines(`Ada, ${A}, 25, 30`))[0]!.amount, "two amounts are questioned, not chosen between");
});
test("a draft comes back as it was typed", () => {
  const rows = [row("Adébáyọ̀", A, "25"), row("Ben", "0x12", ""), row("", "", "5")];
  assert.deepEqual(fromDraft(toDraft([...rows, EMPTY])), rows);
});
test("receipts can't run as formulas", () => {
  assert.equal(toCsv([["=1+1", "a,b", 'say "hi"']]), `'=1+1,"a,b","say ""hi"""\r\n`);
});
