// NEAR Intents 1Click: ZEC in, USDT out. Every quote is checked before money moves.
import type { Signed, Unsigned } from "./account.ts";

export const API = "https://1click.chaindefuser.com/v0";
export const ZEC = "nep141:zec.omft.near";
export const USDT = "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near";
const HOUR = 3_600_000;

type Side = "ORIGIN_CHAIN" | "DESTINATION_CHAIN" | "INTENTS";
export interface Ask {
  dry: boolean; swapType: "EXACT_OUTPUT" | "EXACT_INPUT"; slippageTolerance: number;
  originAsset: string; depositType: Side; destinationAsset: string; amount: string;
  refundTo: string; refundType: Side; recipient: string; recipientType: Side; deadline: string;
}
export interface Quote {
  quote: { amountIn: string; amountOut: string; amountInUsd?: string; amountOutUsd?: string; depositAddress?: string; depositMemo?: string | null; withdrawFee?: string; refundFee?: string; timeEstimate?: number; deadline?: string };
  quoteRequest: Ask;
}
export interface Status {
  status: string;
  swapDetails?: { destinationChainTxHashes?: { hash: string }[]; nearTxHashes?: string[]; amountOut?: string | null; refundedAmount?: string | null };
}
const base = (account: string, now: number) => ({ dry: false, refundTo: account, refundType: "INTENTS" as Side, deadline: new Date(now + 2 * HOUR).toISOString() });

/** ZEC from the shielded wallet becomes USDT in the throwaway account. Refunds go there too, never to a reused address. */
export const fundAsk = (account: string, units: bigint, now = Date.now()): Ask => ({
  ...base(account, now), swapType: "EXACT_OUTPUT", slippageTolerance: 100, originAsset: ZEC, depositType: "ORIGIN_CHAIN",
  destinationAsset: USDT, amount: units.toString(), recipient: account, recipientType: "INTENTS",
});
/** Exactly `units` USDT to one person on BNB Chain. Same coin in and out, so no price can move. */
export const payAsk = (account: string, to: string, units: bigint, now = Date.now()): Ask => ({
  ...base(account, now), swapType: "EXACT_OUTPUT", slippageTolerance: 0, originAsset: USDT, depositType: "INTENTS",
  destinationAsset: USDT, amount: units.toString(), recipient: to, recipientType: "DESTINATION_CHAIN",
});
/** Whatever is left goes back to the payer's private Zcash address. */
export const returnAsk = (account: string, coin: string, units: bigint, shielded: string, now = Date.now()): Ask => ({
  ...base(account, now), swapType: "EXACT_INPUT", slippageTolerance: 100, originAsset: coin, depositType: "INTENTS",
  destinationAsset: ZEC, amount: units.toString(), recipient: shielded, recipientType: "DESTINATION_CHAIN",
});

const whole = (s: unknown): s is string => typeof s === "string" && /^\d+$/.test(s) && BigInt(s) > 0n;
export const isTransparent = (a: string) => /^t[13][1-9A-HJ-NP-Za-km-z]{33}$/.test(a);
export const isShielded = (a: string) => /^u1[02-9ac-hj-np-z]{100,}$/.test(a) || /^zs1[02-9ac-hj-np-z]{75}$/.test(a);

/** Every reason this quote must not be used. Empty means it matches what we asked for. */
export function quoteProblems(ask: Ask, q: Quote, now = Date.now()): string[] {
  const out: string[] = [], r = q.quoteRequest, v = q.quote;
  if (!r || !v) return ["The swap service sent an incomplete quote."];
  if (r.dry) out.push("This is a practice quote.");
  for (const k of ["swapType", "originAsset", "destinationAsset", "amount", "recipient", "recipientType", "refundTo", "refundType", "depositType"] as const)
    if (String(r[k]).toLowerCase() !== String(ask[k]).toLowerCase()) out.push(`The quote changed the ${k}.`);
  if (!whole(v.amountIn) || !whole(v.amountOut)) out.push("The quote has no valid amount.");
  else if (ask.swapType === "EXACT_OUTPUT" ? v.amountOut !== ask.amount : v.amountIn !== ask.amount) out.push("The quote is for a different amount.");
  if (!v.depositAddress) out.push("The quote has no deposit address.");
  else if (ask.depositType === "ORIGIN_CHAIN" ? !isTransparent(v.depositAddress) : !/^[0-9a-f]{64}$/.test(v.depositAddress)) out.push("The deposit address is not the expected kind.");
  if (v.depositMemo) out.push("The deposit needs a memo, which Payhatch does not send.");
  if (v.deadline && Date.parse(v.deadline) < now + HOUR / 2) out.push("The quote expires too soon.");
  return out;
}
/** Funding may cost a little more than face value. More than 4% means something is wrong. */
export function overpriced(q: Quote, units: bigint): boolean {
  const usd = Number(q.quote.amountInUsd), face = Number(units / 10n ** 12n) / 1e6;
  return !(usd > 0) || usd > face * 1.04 + 0.05;
}

export interface Service {
  quote(ask: Ask): Promise<Quote>;
  status(deposit: string): Promise<Status>;
  announce(deposit: string, txid: string): Promise<void>;
  prepare(deposit: string, account: string): Promise<Unsigned>;
  submit(signed: Signed): Promise<void>;
}
/** `sure` means the service answered and said no. Otherwise we don't know if it went through. */
export class ServiceError extends Error {
  readonly sure: boolean;
  constructor(message: string, sure: boolean) { super(message); this.sure = sure; }
}
async function call<T>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API + path, { ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000) });
  } catch { throw new ServiceError("The swap service didn't answer. Check your connection.", false); }
  const j = (await r.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!r.ok || !j) throw new ServiceError(friendly(j?.message, r.status), r.status >= 400 && r.status < 500 && r.status !== 429);
  return j;
}
export function friendly(message: string | undefined, status: number): string {
  const low = /try at least (\d+)/.exec(message ?? "");
  if (low) return `The total is too small to swap. It needs to be at least ${(Math.ceil(Number(BigInt(low[1]!) / 10n ** 14n) / 100) / 100).toFixed(2)} USDT.`;
  if (status === 429) return "The swap service is busy. Wait a minute and try again.";
  return message ? `The swap service said: ${message}` : "The swap service had a problem. Try again.";
}
export const service: Service = {
  quote: (ask) => call<Quote>("/quote", ask),
  status: (d) => call<Status>(`/status?depositAddress=${encodeURIComponent(d)}`),
  announce: async (depositAddress, txHash) => { await call("/deposit/submit", { depositAddress, txHash }); },
  prepare: async (depositAddress, signerId) => (await call<{ intent: Unsigned }>("/generate-intent", { type: "swap_transfer", standard: "raw_ed25519", signerId, depositAddress })).intent,
  submit: async (signedData) => { await call("/submit-intent", { type: "swap_transfer", signedData }); },
};
