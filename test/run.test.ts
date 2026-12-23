import test from "node:test";
import assert from "node:assert/strict";
import { ed25519 } from "@noble/curves/ed25519.js";
import { base58, hex } from "@scure/base";
import { newAccount, sign, transferProblem, type Signed } from "../src/lib/account.ts";
import { readPeople } from "../src/lib/people.ts";
import * as R from "../src/lib/run.ts";
import { friendly, fundAsk, payAsk, quoteProblems, ServiceError, USDT, ZEC, type Ask, type Quote, type Service } from "../src/lib/swap.ts";

const U1 = "u1" + "q".repeat(176), T1 = "t1Hsc1LR8yKnbbe3twRp88p6vFfC5t7DLbs", FEE = 10009679361277021n;
const NAMES = ["Ada", "Ben", "Chi", "Dayo", "Efe"];
const addr = (i: number) => "0x" + (i + 1).toString(16).padStart(40, "a");
const people = (n: number) => readPeople(Array.from({ length: n }, (_, i) => `${NAMES[i % 5]}, ${addr(i)}, ${i + 1}`).join("\n")).map((l) => l.person!);
const hex64 = (n: number) => n.toString(16).padStart(64, "0");

/** A stand-in for the swap service that keeps real balances and enforces one-time signatures. */
class Ledger implements Service {
  balance = new Map<string, bigint>(); paid = new Map<string, bigint[]>(); returned = 0n; used = new Set<string>(); n = 0; fee = FEE;
  quotes = new Map<string, { ask: Ask; q: Quote; status: string; tx?: string }>();
  flaky = 0; tamper: ((p: string) => string) | null = null; settle = "SUCCESS"; rnd = Math.random;
  bal = (a: string, c: string) => this.balance.get(a + c) ?? 0n;
  add(a: string, c: string, v: bigint) { this.balance.set(a + c, this.bal(a, c) + v); }
  maybe() { if (this.rnd() < this.flaky) throw new ServiceError("lost connection", false); }
  async quote(ask: Ask): Promise<Quote> {
    this.maybe();
    const amt = BigInt(ask.amount), usd = Number(amt / 10n ** 12n) / 1e6;
    const amountIn = ask.originAsset === ZEC && ask.depositType === "ORIGIN_CHAIN" ? amt / 10n ** 12n / 7n : ask.swapType === "EXACT_OUTPUT" ? amt + this.fee : amt;
    const amountOut = ask.swapType === "EXACT_OUTPUT" ? amt : amt / 2n;
    const dep = ask.depositType === "ORIGIN_CHAIN" ? T1 : hex64(++this.n);
    const q: Quote = { quoteRequest: { ...ask }, quote: { amountIn: `${amountIn}`, amountOut: `${amountOut}`, amountInUsd: `${usd * 1.01}`, depositAddress: ask.dry ? undefined : dep } };
    if (!ask.dry) this.quotes.set(dep, { ask, q, status: "PENDING_DEPOSIT" });
    return q;
  }
  async status(d: string) { this.maybe(); const x = this.quotes.get(d)!; return { status: x.status, swapDetails: { destinationChainTxHashes: x.tx ? [{ hash: x.tx }] : [] } }; }
  async announce() { this.maybe(); }
  async prepare(deposit: string, id: string) {
    this.maybe(); const x = this.quotes.get(deposit)!;
    const payload = JSON.stringify({ verifying_contract: "intents.near", signer_id: id, deadline: "2030-01-01T00:00:00Z", nonce: `n${++this.n}`, intents: [{ intent: "transfer", receiver_id: deposit, tokens: { [x.ask.originAsset]: x.q.quote.amountIn } }] });
    return { standard: "raw_ed25519", payload: this.tamper ? this.tamper(payload) : payload };
  }
  async submit(s: Signed) {
    const lostBefore = this.rnd() < this.flaky; if (lostBefore) throw new ServiceError("lost", false);
    const m = JSON.parse(s.payload);
    assert.ok(ed25519.verify(base58.decode(s.signature.slice(8)), new TextEncoder().encode(s.payload), base58.decode(s.public_key.slice(8))));
    assert.equal(hex.encode(base58.decode(s.public_key.slice(8))), m.signer_id);
    const t = m.intents[0], [coin, v] = Object.entries(t.tokens)[0] as [string, string], x = this.quotes.get(t.receiver_id)!;
    if (this.used.has(m.nonce) || this.bal(m.signer_id, coin) < BigInt(v)) throw new ServiceError("simulation failed", true);
    this.used.add(m.nonce); this.add(m.signer_id, coin, -BigInt(v)); x.status = this.settle;
    if (this.settle === "SUCCESS") { x.tx = "0x" + hex64(this.n); if (x.ask.destinationAsset === USDT) this.paid.set(x.ask.recipient, [...(this.paid.get(x.ask.recipient) ?? []), BigInt(x.ask.amount)]); else this.returned += BigInt(x.q.quote.amountOut); }
    else this.add(m.signer_id, coin, BigInt(v));
    this.maybe(); // the answer can get lost after the money moved
  }
  arrive(ok = true) { const x = this.quotes.get(T1)!; x.status = ok ? "SUCCESS" : "REFUNDED"; if (ok) this.add(x.ask.recipient, USDT, BigInt(x.ask.amount)); else this.add(x.ask.refundTo, ZEC, BigInt(x.q.quote.amountIn)); }
}
const setup = async (n = 3) => {
  const l = new Ledger(); let saved = "", clock = Date.parse("2026-12-23T03:00:00Z");
  const d: R.Deps = { service: l, save: (r) => { saved = JSON.stringify(r); }, wait: async (ms) => { clock += ms; }, now: () => clock };
  const acc = newAccount(), run = R.startRun(people(n), acc, await R.readFee(l, acc.id, addr(0), clock), clock);
  run.fund = await R.quoteFunding(run, d);
  return { l, d, run, saved: () => JSON.parse(saved) as R.Run, tick: (ms: number) => { clock += ms; } };
};
const fund = async (s: Awaited<ReturnType<typeof setup>>) => { await R.approve(s.run, async () => "tx", () => false, s.d); s.l.arrive(); await R.followFunding(s.run, s.d, () => true); };

test("one approval pays everyone the exact amount", async () => {
  const s = await setup(5); let opened = 0;
  await R.approve(s.run, async (to, z) => { opened++; assert.equal(to, T1); assert.equal(`${z}`, s.run.fund!.zats); assert.equal(s.saved().fund!.state, "approving", "saved before the wallet opens"); return "tx"; }, () => false, s.d);
  s.l.arrive(); await R.followFunding(s.run, s.d, () => true); await R.payEveryone(s.run, s.d, () => true);
  assert.equal(opened, 1); assert.ok(R.finished(s.run));
  s.run.people.forEach((p) => { assert.deepEqual(s.l.paid.get(p.address), [BigInt(p.units)]); assert.match(p.tx!, /^0x/); });
  R.close(s.run, s.d); assert.equal(s.saved().account.secret, undefined, "the throwaway key is wiped");
});
test("refuses any message that isn't the one transfer we asked for", async () => {
  const a = newAccount(), want = { account: a.id, to: hex64(9), token: USDT, units: "5" };
  const m = (o: object, i: object = {}) => ({ standard: "raw_ed25519", payload: JSON.stringify({ verifying_contract: "intents.near", signer_id: a.id, intents: [{ intent: "transfer", receiver_id: want.to, tokens: { [USDT]: "5" }, ...i }], ...o }) });
  assert.equal(transferProblem(m({}), want), null);
  for (const [o, i] of [[{ signer_id: "x" }], [{ verifying_contract: "evil.near" }], [{ intents: [] }], [{}, { receiver_id: "evil" }], [{}, { tokens: { [USDT]: "6" } }], [{}, { tokens: { [USDT]: "5", [ZEC]: "1" } }], [{}, { intent: "ft_withdraw" }], [{}, { intent: "add_public_key" }], [{}, { msg: "x" }]] as [object, object?][])
    assert.notEqual(transferProblem(m(o, i), want), null, JSON.stringify([o, i]));
  const s = await setup(1); await fund(s);
  s.l.tamper = (p) => p.replace(/"receiver_id":"[^"]+"/, `"receiver_id":"${hex64(666)}"`);
  await R.payEveryone(s.run, s.d, () => true);
  assert.equal(s.run.people[0]!.state, "failed"); assert.equal(s.l.paid.size, 0); assert.equal(s.run.people[0]!.signed, undefined);
});
test("refuses a quote that changed anything", () => {
  const now = Date.now(), ask = payAsk("ab".repeat(32), addr(1), 5n * 10n ** 18n, now), q = (r = {}, v = {}): Quote => ({ quoteRequest: { ...ask, ...r }, quote: { amountIn: "5010000000000000000", amountOut: ask.amount, depositAddress: hex64(3), ...v } });
  assert.deepEqual(quoteProblems(ask, q(), now), []);
  for (const r of [{ recipient: addr(2) }, { destinationAsset: ZEC }, { refundTo: "x" }, { dry: true }, { amount: "1" }]) assert.ok(quoteProblems(ask, q(r), now).length, JSON.stringify(r));
  for (const v of [{ amountOut: "1" }, { amountIn: "0" }, { depositAddress: undefined }, { depositAddress: T1 }, { depositMemo: "7" }, { deadline: new Date(now).toISOString() }]) assert.ok(quoteProblems(ask, q({}, v), now).length, JSON.stringify(v));
  assert.equal(fundAsk("a", 1n).refundType, "INTENTS", "refunds never go to a reused shielded address");
});
test("a rejected approval sends nothing and can be tried again", async () => {
  const s = await setup(1);
  await assert.rejects(R.approve(s.run, async () => { throw new Error("User rejected"); }, () => true, s.d));
  assert.equal(s.run.fund!.state, "quoted");
  s.tick(R.QUOTE_LIFE + 1); await assert.rejects(R.approve(s.run, async () => "tx", () => false, s.d), /10 minutes/);
});
test("a lost approval is never opened twice", async () => {
  const s = await setup(1);
  await assert.rejects(R.approve(s.run, async () => { throw new Error("page closed"); }, () => false, s.d));
  const back = s.saved(); assert.equal(back.fund!.state, "approving");
  await assert.rejects(R.approve(back, async () => "again", () => false, s.d), /price first/);
  await assert.rejects(R.quoteFunding(back, s.d), /already funded/);
  await assert.rejects(R.forgetApproval(back, s.d, async () => 0n), /could still arrive/);
  s.tick(R.CLEAR_AFTER); s.l.arrive(); await assert.rejects(R.forgetApproval(back, s.d, async () => 0n), /has seen/);
  await R.followFunding(back, s.d, () => true); assert.equal(back.fund!.state, "arrived", "picks up the payment it never heard about");
});
test("a list whose ZEC never came can be cleared, but only late and only empty", async () => {
  const s = await setup(1);
  await assert.rejects(R.approve(s.run, async () => { throw new Error("page closed"); }, () => false, s.d));
  s.tick(R.CLEAR_AFTER - 1); await assert.rejects(R.forgetApproval(s.run, s.d, async () => 0n), /could still arrive/);
  s.tick(2); await assert.rejects(R.forgetApproval(s.run, s.d, async () => 1n), /money in the throwaway/);
  await R.forgetApproval(s.run, s.d, async () => 0n); assert.equal(s.run.fund, undefined);
});
test("a refund can go back to the shielded wallet", async () => {
  const s = await setup(2); await R.approve(s.run, async () => "tx", () => false, s.d); s.l.arrive(false); await R.followFunding(s.run, s.d, () => true);
  assert.equal(s.run.fund!.state, "refunded"); assert.throws(() => R.close(s.run, s.d), /holds money/);
  assert.equal(await R.sendBack(s.run, ZEC, BigInt(s.run.fund!.zats), U1, s.d, () => true), "SUCCESS");
  assert.equal(s.l.bal(s.run.account.id, ZEC), 0n); assert.ok(s.l.returned > 0n); R.close(s.run, s.d);
});
test("a payment that comes back can be retried, once", async () => {
  const s = await setup(2); await fund(s); s.l.settle = "REFUNDED"; await R.payEveryone(s.run, s.d, () => true);
  assert.ok(s.run.people.every((p) => p.state === "failed")); assert.throws(() => R.close(s.run, s.d));
  s.l.settle = "SUCCESS"; for (const p of s.run.people) await R.retry(s.run, p, s.d); await R.payEveryone(s.run, s.d, () => true);
  s.run.people.forEach((p) => assert.equal(s.l.paid.get(p.address)!.length, 1));
});
test("a fee rise stops a payment instead of draining someone else's", async () => {
  const s = await setup(2); await fund(s); s.l.fee = FEE * 3n; await R.payEveryone(s.run, s.d, () => true);
  assert.equal(s.l.paid.size, 0); assert.match(s.run.people[0]!.problem!, /fee went up/);
});
test("400 broken runs: crashes and lost answers never pay anyone twice", async () => {
  let crashes = 0;
  for (let seed = 1; seed <= 400; seed++) {
    let x = seed * 2654435761 >>> 0; const rnd = () => (x = (Math.imul(x ^ (x >>> 15), 2246822519) + 1) >>> 0) / 2 ** 32;
    const s = await setup(4); await fund(s); s.l.rnd = rnd; s.l.flaky = 0.3;
    let disk = JSON.stringify(s.run);
    for (let life = 0; life < 80; life++) {
      if (life > 50) s.l.flaky = 0;
      const run = JSON.parse(disk) as R.Run; let dead = false;
      // A dead page can't save or send. Its last save either landed or didn't.
      const live = <A extends unknown[], T>(f: (...a: A) => Promise<T>) => async (...a: A) => { if (dead) throw new Error("dead"); return f(...a); };
      const l = s.l, service: Service = { quote: live((a) => l.quote(a)), status: live((a) => l.status(a)), announce: live(() => l.announce()), prepare: live((a, b) => l.prepare(a, b)), submit: live((a) => l.submit(a)) };
      const d: R.Deps = { ...s.d, service, save: (r) => {
        if (dead) throw new Error("dead");
        if (life < 50 && rnd() < 0.15) { dead = true; crashes++; if (rnd() < 0.5) disk = JSON.stringify(r); throw new Error("dead"); }
        disk = JSON.stringify(r);
      } };
      for (const p of run.people) if (p.state === "failed") await R.retry(run, p, d).catch(() => undefined);
      await R.payEveryone(run, d, () => !dead).catch(() => undefined);
      if (R.finished(JSON.parse(disk))) break;
    }
    const end = JSON.parse(disk) as R.Run;
    assert.ok(R.finished(end), `seed ${seed}: ${end.people.map((p) => p.state + (p.problem ?? ""))}`);
    end.people.forEach((p) => assert.deepEqual(s.l.paid.get(p.address), [BigInt(p.units)], `seed ${seed}`));
  }
  assert.ok(crashes > 200, `${crashes} crashes tested`);
});
test("if saving fails, nothing is sent", async () => {
  const s = await setup(2); await fund(s); let submits = 0; const real = s.l.submit.bind(s.l); s.l.submit = async (x) => { submits++; return real(x); };
  const d: R.Deps = { ...s.d, save: (r) => { if (r.people.some((p) => p.signed)) throw new Error("storage full"); } };
  await R.payEveryone(s.run, d, () => true).catch(() => undefined);
  assert.equal(submits, 0); assert.equal(s.l.paid.size, 0);
  let opened = 0; const t = await setup(1);
  await assert.rejects(R.approve(t.run, async () => { opened++; return "tx"; }, () => false, { ...t.d, save: () => { throw new Error("storage full"); } }));
  assert.equal(opened, 0, "the wallet never opens");
});
test("service messages become plain words", () => {
  assert.match(friendly("Amount is too low for bridge, try at least 723577276422000000", 400), /at least 0\.73 USDT/);
  assert.match(friendly(undefined, 429), /busy/);
  assert.ok(sign({ standard: "raw_ed25519", payload: "{}" }, newAccount()).signature.startsWith("ed25519:"));
});
