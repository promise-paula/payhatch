// One run: one Noir approval, then one exact payment per person. Every step is saved before it
// happens, so closing the page can pause a run but can never pay someone twice.
import { sign, transferProblem, type Account, type Signed } from "./account.ts";
import type { Person } from "./people.ts";
import { fundAsk, overpriced, payAsk, quoteProblems, returnAsk, ServiceError, USDT, type Ask, type Quote, type Service } from "./swap.ts";

export type Final = "SUCCESS" | "REFUNDED" | "FAILED";
export const isFinal = (s?: string): s is Final => s === "SUCCESS" || s === "REFUNDED" || s === "FAILED";

export interface Payment extends Person {
  id: string;
  state: "waiting" | "sending" | "paid" | "failed";
  deposit?: string;
  signed?: Signed;
  tx?: string;
  paidAt?: string;
  problem?: string;
}
export interface Funding {
  state: "quoted" | "approving" | "sent" | "arrived" | "refunded";
  deposit: string;
  /** ZEC to send, in zatoshi. */
  zats: string;
  /** What this many zatoshi was worth when quoted. */
  usd?: string;
  /** USDT that will reach the throwaway account. */
  units: string;
  walletFee?: string;
  quotedAt: string;
  txid?: string;
  status?: string;
  at: Partial<Record<"approved" | "arrived", string>>;
}
export interface Run {
  version: 1;
  id: string;
  createdAt: string;
  /** `secret` is wiped once nothing is left in the account. */
  account: { id: string; secret?: string };
  people: Payment[];
  /** Network fee set aside per person, in USDT units. */
  feeEach: string;
  fund?: Funding;
  returned?: { deposit: string; signed: Signed; coin: string; zats: string; to: string; state: "sending" | "done" | "failed"; tx?: string }[];
  closedAt?: string;
}
export interface Deps {
  service: Service;
  save(run: Run): void;
  wait(ms: number): Promise<void>;
  now(): number;
}
export const QUOTE_LIFE = 10 * 60_000;

export function startRun(people: Person[], account: Account, feeEach: bigint, now: number): Run {
  return {
    version: 1, id: account.id.slice(0, 12), createdAt: new Date(now).toISOString(), account: { ...account }, feeEach: feeEach.toString(),
    people: people.map((p, i) => ({ ...p, id: `${i + 1}`, state: "waiting" })),
  };
}
export const toFund = (run: Pick<Run, "people" | "feeEach">) => run.people.reduce((n, p) => n + BigInt(p.units) + BigInt(run.feeEach), 0n);

/** Today's network fee for one payment, plus a fifth in case it rises while the ZEC is moving. */
export async function readFee(service: Service, account: string, to: string, now: number): Promise<bigint> {
  const q = await service.quote({ ...payAsk(account, to, 10n ** 18n, now), dry: true });
  const fee = BigInt(q.quote.amountIn) - BigInt(q.quote.amountOut);
  if (fee <= 0n || fee > 5n * 10n ** 17n) throw new Error("The network fee looks wrong right now. Try again later.");
  return fee + fee / 5n;
}

const must = (ask: Ask, q: Quote, now: number) => {
  const bad = quoteProblems(ask, q, now);
  if (bad.length) throw new Error(bad.join(" "));
};

export async function quoteFunding(run: Run, d: Deps): Promise<Funding> {
  if (run.fund && run.fund.state !== "quoted") throw new Error("This run is already funded.");
  const units = toFund(run), ask = fundAsk(run.account.id, units, d.now()), q = await d.service.quote(ask);
  must(ask, q, d.now());
  if (overpriced(q, units)) throw new Error("The swap price is unusually high right now. Nothing was sent. Try again in a few minutes.");
  return { state: "quoted", deposit: q.quote.depositAddress!, zats: q.quote.amountIn, usd: q.quote.amountInUsd, units: units.toString(), quotedAt: new Date(d.now()).toISOString(), at: {} };
}
export const quoteIsOld = (f: Funding, now: number) => now - Date.parse(f.quotedAt) > QUOTE_LIFE;

/** Opens the wallet once. The run is marked before it opens, so a reload can't lead to a second send. */
export async function approve(run: Run, send: (to: string, zats: bigint) => Promise<string>, rejected: (e: unknown) => boolean, d: Deps): Promise<void> {
  const f = run.fund;
  if (!f || f.state !== "quoted") throw new Error("Get a price first.");
  if (quoteIsOld(f, d.now())) throw new Error("This price is over 10 minutes old. Get a new one.");
  f.state = "approving"; d.save(run);
  try { f.txid = await send(f.deposit, BigInt(f.zats)); }
  catch (e) { if (rejected(e)) { f.state = "quoted"; d.save(run); } throw e; }
  f.state = "sent"; f.at.approved = new Date(d.now()).toISOString(); d.save(run);
  await d.service.announce(f.deposit, f.txid).catch(() => undefined); // only a speed-up
}

/** Follows the ZEC until it is USDT in the throwaway account, or comes back. */
export async function followFunding(run: Run, d: Deps, alive: () => boolean, every = 6000): Promise<void> {
  const f = run.fund!;
  while (alive() && (f.state === "sent" || f.state === "approving")) {
    const s = await d.service.status(f.deposit).catch(() => null);
    if (s && s.status !== f.status) {
      f.status = s.status;
      if (s.status === "SUCCESS") { f.state = "arrived"; f.at.arrived = new Date(d.now()).toISOString(); }
      else if (isFinal(s.status)) f.state = "refunded";
      // The wallet paid but this page never heard back, for example after a reload.
      else if (f.state === "approving" && s.status !== "PENDING_DEPOSIT") f.state = "sent";
      d.save(run);
    }
    if (f.state === "sent" || f.state === "approving") await d.wait(every);
  }
}
/** The swap service takes the ZEC for 2 hours. Until then, and a margin, it could still arrive. */
export const CLEAR_AFTER = 135 * 60_000;
export const clearableAt = (f: Funding) => Date.parse(f.quotedAt) + CLEAR_AFTER;
/** Drops a run whose ZEC never came. Only once the quote is dead, and nothing was seen or held. */
export async function forgetApproval(run: Run, d: Deps, held: () => Promise<bigint>): Promise<void> {
  const f = run.fund;
  if (f?.state !== "approving" && f?.state !== "refunded") throw new Error("There is nothing to clear.");
  if (d.now() < clearableAt(f)) throw new Error("Your ZEC could still arrive. Wait before clearing this list.");
  const s = await d.service.status(f.deposit);
  if (f.state === "approving" && s.status !== "PENDING_DEPOSIT") throw new Error("The swap service has seen your ZEC. Don't send again.");
  if ((await held()) > 0n) throw new Error("There is money in the throwaway account. Bring it back first.");
  delete run.fund; d.save(run);
}

type Move = { deposit?: string; signed?: Signed; tx?: string };
/** Signs and submits one transfer, then waits for the result. Safe to call again at any point. */
async function move(m: Move, ask: () => Ask, run: Run, d: Deps, alive: () => boolean, tries: number): Promise<Final | "unsent" | "waiting"> {
  const account = run.account;
  if (!m.signed) {
    if (!account.secret) throw new Error("This run is closed.");
    const a = ask(), q = await d.service.quote(a);
    must(a, q, d.now());
    if (a.depositType === "INTENTS" && a.originAsset === USDT && a.recipientType === "DESTINATION_CHAIN" && a.destinationAsset === USDT && BigInt(q.quote.amountIn) > BigInt(a.amount) + BigInt(run.feeEach))
      throw new Error("The network fee went up. Nothing was sent to this person.");
    const deposit = q.quote.depositAddress!, unsigned = await d.service.prepare(deposit, account.id);
    const bad = transferProblem(unsigned, { account: account.id, to: deposit, token: a.originAsset, units: q.quote.amountIn });
    if (bad) throw new Error(bad);
    m.signed = sign(unsigned, account as Account); m.deposit = deposit; d.save(run);
  }
  let refused = false;
  const submit = async () => { try { await d.service.submit(m.signed!); refused = false; } catch (e) { refused = e instanceof ServiceError && e.sure; } };
  const first = await d.service.status(m.deposit!).catch(() => null);
  // Sending the same signed message again is safe: it carries a number that works only once.
  if (!first || first.status === "PENDING_DEPOSIT") await submit();
  for (let i = 0; i < tries && alive(); i++) {
    const s = await d.service.status(m.deposit!).catch(() => null);
    if (s && isFinal(s.status)) { m.tx = s.swapDetails?.destinationChainTxHashes?.[0]?.hash ?? m.tx; return s.status; }
    if (s?.status === "PENDING_DEPOSIT") {
      if (refused && i >= 4) return "unsent"; // refused, and nothing has moved after several looks
      if (!refused && i % 5 === 4) await submit();
    }
    await d.wait(2500);
  }
  return "waiting";
}

export async function payOne(run: Run, p: Payment, d: Deps, alive: () => boolean, tries = 60): Promise<void> {
  if (p.state === "paid" || p.state === "failed") return;
  if (run.fund?.state !== "arrived") throw new Error("The USDT hasn't arrived yet.");
  p.state = "sending"; delete p.problem; d.save(run);
  try {
    const r = await move(p, () => payAsk(run.account.id, p.address, BigInt(p.units), d.now()), run, d, alive, tries);
    if (r === "SUCCESS") { p.state = "paid"; p.paidAt = new Date(d.now()).toISOString(); }
    else if (r === "waiting") p.problem = alive() ? "Taking longer than usual. Still checking." : undefined;
    else { p.state = "failed"; p.problem = r === "unsent" ? "The payment was refused. Nothing left the account." : "The payment came back. This person was not paid."; }
  } catch (e) {
    // Before signing nothing can have moved, so this is safe to retry.
    p.state = p.signed ? "sending" : "failed"; p.problem = e instanceof Error ? e.message : String(e);
  }
  if (!p.problem) delete p.problem;
  d.save(run);
}
/** Only for a payment that certainly didn't happen. Asks the service once more before clearing it. */
export async function retry(run: Run, p: Payment, d: Deps): Promise<void> {
  if (p.state !== "failed") throw new Error("This payment hasn't failed.");
  if (p.deposit) {
    const s = await d.service.status(p.deposit);
    if (s.status === "SUCCESS") { p.state = "paid"; p.tx = s.swapDetails?.destinationChainTxHashes?.[0]?.hash; d.save(run); return; }
    if (s.status !== "PENDING_DEPOSIT" && !isFinal(s.status)) throw new Error("This payment is still moving. Wait a moment.");
    // Still pending: the old signature stays valid, so reuse it instead of signing a second payment.
    if (s.status !== "PENDING_DEPOSIT") { delete p.signed; delete p.deposit; }
  }
  p.state = "waiting"; delete p.problem; d.save(run);
}
export async function payEveryone(run: Run, d: Deps, alive: () => boolean, atOnce = 3): Promise<void> {
  const queue = run.people.filter((p) => p.state === "waiting" || p.state === "sending");
  await Promise.all(Array.from({ length: Math.min(atOnce, queue.length) }, async () => {
    for (let p = queue.shift(); p && alive(); p = queue.shift()) await payOne(run, p, d, alive);
  }));
}
/** Sends what is left to the payer's private Zcash address. Returns null when it's too little to send. */
export async function sendBack(run: Run, coin: string, units: bigint, shielded: string, d: Deps, alive: () => boolean): Promise<Final | "unsent" | "waiting"> {
  if (run.people.some((p) => p.state === "sending")) throw new Error("Wait for the payments to finish first.");
  const list = (run.returned ??= []);
  let r = list.find((x) => x.state === "sending" && x.coin === coin);
  if (!r) {
    const a = returnAsk(run.account.id, coin, units, shielded, d.now()), q = await d.service.quote(a);
    must(a, q, d.now());
    if (!run.account.secret) throw new Error("This run is closed.");
    const deposit = q.quote.depositAddress!, unsigned = await d.service.prepare(deposit, run.account.id);
    const bad = transferProblem(unsigned, { account: run.account.id, to: deposit, token: coin, units: q.quote.amountIn });
    if (bad) throw new Error(bad);
    r = { deposit, signed: sign(unsigned, run.account as Account), coin, zats: q.quote.amountOut, to: shielded, state: "sending" };
    list.push(r); d.save(run);
  }
  const held = r, out = await move(held, () => { throw new Error("Already signed."); }, run, d, alive, 80);
  if (out === "SUCCESS") held.state = "done"; else if (out !== "waiting") held.state = "failed";
  d.save(run);
  return out;
}
export const finished = (run: Run) => run.people.every((p) => p.state === "paid");
/** Forgets the throwaway key. Only when nobody is waiting and nothing worth sending is left. */
export function close(run: Run, d: Deps): void {
  if (!finished(run) && run.fund && run.fund.state !== "quoted" && !run.returned?.some((r) => r.state === "done")) throw new Error("This run still holds money.");
  if (run.returned?.some((r) => r.state === "sending")) throw new Error("Money is still on its way back.");
  delete run.account.secret; run.closedAt = new Date(d.now()).toISOString(); d.save(run);
}
