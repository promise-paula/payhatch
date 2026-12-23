// Follows a real payout backwards through the public records, looking for the payer.
import { createHash } from "node:crypto";
import http2 from "node:http2";
import { API, USDT, ZEC } from "./swap.ts";

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const USDT_BSC = "0x55d398326f99059ff775485246999027b3197955";

async function rpc<T>(urls: string[], method: string, params: unknown): Promise<T> {
  let last: unknown;
  for (const url of urls) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(9000) });
      const j = (await r.json()) as { result?: T; error?: { message?: string } };
      if (j.result) return j.result;
      last = new Error(j.error?.message ?? "No result");
    } catch (e) { last = e; }
  }
  throw last;
}

export interface BnbRecord { ok: boolean; sender: string; to: string; units: string; block: number }
export interface BnbReceipt { status: string; blockNumber: string; logs: { address: string; topics: string[]; data: string }[] }
/** The one USDT transfer to this person in a BNB Chain receipt, and who sent it. */
export function paidIn(r: BnbReceipt, to: string): BnbRecord {
  const at = (t?: string) => `0x${(t ?? "").slice(-40)}`;
  const log = r.logs.find((l) => l.address.toLowerCase() === USDT_BSC && l.topics[0] === TRANSFER && at(l.topics[2]) === to.toLowerCase());
  if (!log) throw new Error("No USDT payment in this transaction");
  return { ok: r.status === "0x1", sender: at(log.topics[1]), to: at(log.topics[2]), units: BigInt(log.data).toString(), block: Number(r.blockNumber) };
}
export const fetchBnb = (tx: string) => rpc<BnbReceipt>(["https://bsc-dataseed.bnbchain.org", "https://bsc-rpc.publicnode.com"], "eth_getTransactionReceipt", [tx]);
export const readBnb = async (tx: string, to: string) => paidIn(await fetchBnb(tx), to);

/** Every Zcash address written anywhere in a record. */
const zcashAddresses = (text: string) => [...new Set(text.match(/\b(?:t[13][1-9A-HJ-NP-Za-km-z]{33}|u1[02-9ac-hj-np-z]{100,}|zs1[02-9ac-hj-np-z]{75})\b/g) ?? [])];

export interface NearRecord { account: string; paid: number; of: number; zcashAddresses: number }
type Entry = { account_id?: string; receiver_id?: string; msg?: string };
/** The account that asked for a payout: whoever moved the USDT into the deposit that was then sent to this person. */
export function askedBy(logs: string[], to: string): string | null {
  const events = logs.flatMap((l) => {
    if (!l.startsWith("EVENT_JSON:")) return [];
    try { const e = JSON.parse(l.slice(11)) as { event: string; data: Entry[] }; return Array.isArray(e.data) ? e.data.map((d) => ({ ...d, event: e.event })) : []; } catch { return []; }
  });
  const out = events.find((e) => e.event === "ft_withdraw" && e.msg?.toLowerCase().includes(to.toLowerCase()));
  return events.find((e) => e.event === "transfer" && !!out?.account_id && e.receiver_id === out.account_id)?.account_id ?? null;
}
export interface NearReceipt { receipts_outcome: { outcome: { executor_id?: string; logs: string[] } }[] }
export const fetchNear = (tx: string) => rpc<NearReceipt>(["https://archival-rpc.mainnet.fastnear.com", "https://rpc.mainnet.near.org"], "EXPERIMENTAL_tx_status", { tx_hash: tx, sender_account_id: "intents.near", wait_until: "NONE" });
type Payout = { near: string; to: string };
/** Reads the chosen payout first, then the others on the list, to see which of them the same account asked for. */
export async function readNear(chosen: Payout, list: Payout[], fetchOne = fetchNear): Promise<NearRecord> {
  const read = async (p: Payout) => {
    const r = await fetchOne(p.near);
    return { account: askedBy(r.receipts_outcome.flatMap((o) => o.outcome.logs), p.to), text: JSON.stringify(r) };
  };
  const [first, ...rest] = await Promise.all([chosen, ...list.filter((p) => p.near !== chosen.near)].map(read));
  if (!first?.account) throw new Error("No account asked for this payout");
  const all = [first, ...rest].map((r) => r.text).join(" ");
  return { account: first.account, paid: 1 + rest.filter((r) => r.account === first.account).length, of: list.length, zcashAddresses: zcashAddresses(all).length };
}

export interface SwapRecord { deposit: string; zats: string; units: string; account: string; otherZcashAddresses: number }
export interface SwapReceipt { status: string; swapDetails: { depositedAmount: string; amountOut: string }; quoteResponse: { quoteRequest: { originAsset: string; destinationAsset: string; recipient: string; refundTo?: string }; quote: { depositAddress: string } } }
/** What the swap service says about one deposit address: the ZEC that came in, the USDT it became, and the account that got it. */
export function readSwap(r: SwapReceipt): SwapRecord {
  const { quoteRequest: ask, quote } = r.quoteResponse;
  if (r.status !== "SUCCESS" || ask.originAsset !== ZEC || ask.destinationAsset !== USDT) throw new Error("This isn't a finished swap from ZEC to USDT");
  return { deposit: quote.depositAddress, zats: r.swapDetails.depositedAmount, units: r.swapDetails.amountOut, account: ask.recipient, otherZcashAddresses: zcashAddresses(JSON.stringify(r)).filter((a) => a !== quote.depositAddress).length };
}
export async function fetchSwap(deposit: string): Promise<SwapReceipt> {
  const r = await fetch(`${API}/status?depositAddress=${deposit}`, { signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error("The swap service didn't answer");
  return (await r.json()) as SwapReceipt;
}

export interface ZcashRecord { height: number; publicInputs: number; publicOutputs: { zats: string; to: string | null }[] }
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
/** The public address an output pays (t1 or t3), or null for any other script. */
export function publicAddress(script: Buffer): string | null {
  const hex = script.toString("hex"), t1 = /^76a914([0-9a-f]{40})88ac$/.exec(hex)?.[1], t3 = /^a914([0-9a-f]{40})87$/.exec(hex)?.[1];
  if (!t1 && !t3) return null;
  const body = Buffer.from(t1 ? `1cb8${t1}` : `1cbd${t3}`, "hex"), sha = (b: Buffer) => createHash("sha256").update(b).digest();
  let n = BigInt(`0x${Buffer.concat([body, sha(sha(body)).subarray(0, 4)]).toString("hex")}`), out = "";
  for (; n > 0n; n /= 58n) out = BASE58[Number(n % 58n)] + out;
  return out;
}
function varint(b: Buffer, i: number): [number, number] {
  let v = 0, m = 1;
  for (;;) { const c = b[i++]!; v += (c & 127) * m; if (c < 128) return [v, i]; m *= 128; }
}
function size(b: Buffer, i: number): [number, number] {
  const c = b[i]!;
  return c < 253 ? [c, i + 1] : c === 253 ? [b.readUInt16LE(i + 1), i + 3] : [b.readUInt32LE(i + 1), i + 5];
}
/** The public part of a Zcash transaction (versions 5 and 6): coins in, coins out. The rest is encrypted. */
export function readPublicPart(raw: Buffer): Omit<ZcashRecord, "height"> {
  const version = raw.readUInt32LE(0) & 0x7fffffff;
  if (version !== 5 && version !== 6) throw new Error(`Unknown Zcash transaction version ${version}`);
  let n: number, i = 20, len: number;
  [n, i] = size(raw, i);
  const publicInputs = n;
  for (let k = 0; k < n; k++) { [len, i] = size(raw, i + 36); i += len + 4; }
  [n, i] = size(raw, i);
  const publicOutputs: ZcashRecord["publicOutputs"] = [];
  for (let k = 0; k < n; k++) { const zats = raw.readBigUInt64LE(i).toString(); [len, i] = size(raw, i + 8); publicOutputs.push({ zats, to: publicAddress(raw.subarray(i, i + len)) }); i += len; }
  if (i > raw.length) throw new Error("Couldn't read the Zcash transaction");
  return { publicInputs, publicOutputs };
}
/** Asks a public Zcash server for the transaction (gRPC over HTTP/2). */
export async function fetchZcash(tx: string): Promise<{ height: number; raw: Buffer }> {
  const hash = Buffer.from(tx, "hex").reverse(), msg = Buffer.concat([Buffer.from([0x1a, hash.length]), hash]);
  const frame = Buffer.concat([Buffer.from([0, 0, 0, 0, msg.length]), msg]);
  let last: unknown;
  for (const host of ["https://zec.rocks:443", "https://na.zec.rocks:443"]) {
    try {
      const body = await new Promise<Buffer>((ok, no) => {
        const c = http2.connect(host), t = setTimeout(() => { c.destroy(); no(new Error("The Zcash server didn't answer")); }, 9000);
        const done = (f: () => void) => { clearTimeout(t); c.close(); f(); };
        c.on("error", (e) => done(() => no(e)));
        const s = c.request({ ":method": "POST", ":path": "/cash.z.wallet.sdk.rpc.CompactTxStreamer/GetTransaction", "content-type": "application/grpc", te: "trailers" });
        const parts: Buffer[] = [];
        s.on("data", (d: Buffer) => parts.push(d)); s.on("error", (e) => done(() => no(e))); s.on("end", () => done(() => ok(Buffer.concat(parts)))); s.end(frame);
      });
      if (body.length < 30) throw new Error("The Zcash server has no such transaction");
      const b = body.subarray(5);
      let raw = Buffer.alloc(0), height = 0, i = 0, tag: number, v: number;
      while (i < b.length) { [tag, i] = varint(b, i); [v, i] = varint(b, i); if ((tag & 7) === 2) { if (tag >> 3 === 1) raw = Buffer.from(b.subarray(i, i + v)); i += v; } else if (tag >> 3 === 2) height = v; }
      return { height, raw };
    } catch (e) { last = e; }
  }
  throw last;
}
export async function readZcash(tx: string): Promise<ZcashRecord> {
  const { height, raw } = await fetchZcash(tx);
  return { height, ...readPublicPart(raw) };
}
