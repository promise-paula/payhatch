// Checks the group payment on the three blockchains, and in the swap service's own record. No wallet, no key, and nothing from payhatch.vercel.app.
//   pnpm verify           reads the public servers now
//   pnpm verify --saved   reads the copies in this folder, with no network
//   pnpm verify --save    reads the public servers and replaces the copies
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import proof from "../src/lib/proof.json" with { type: "json" };
import { showUsdt, showZec, usdt } from "../src/lib/money.ts";
import { fetchBnb, fetchNear, fetchSwap, fetchZcash, paidIn, readNear, readPublicPart, readSwap, type BnbReceipt, type NearReceipt, type SwapReceipt } from "../src/lib/trace.ts";

const dir = new URL("./records/", import.meta.url), saved = process.argv.includes("--saved"), save = process.argv.includes("--save");
if (save) mkdirSync(dir, { recursive: true });
async function record<T>(file: string, live: () => Promise<T>, keep: (r: T) => unknown = (r) => r): Promise<T> {
  if (saved) return JSON.parse(readFileSync(new URL(file, dir), "utf8")) as T;
  const r = await live();
  if (save) writeFileSync(new URL(file, dir), JSON.stringify(keep(r), null, 1) + "\n");
  return r;
}
/** The part of a NEAR record that says what happened: every contract's event log, without the call arguments. */
const outcome = (r: NearReceipt) => ({ receipts_outcome: r.receipts_outcome.map(({ outcome: o }) => ({ outcome: { executor_id: o.executor_id, logs: o.logs } })) });
/** The part of the swap service's record that ties the ZEC to the USDT. */
const swapped = (r: SwapReceipt) => ({
  status: r.status, swapDetails: { depositedAmount: r.swapDetails.depositedAmount, amountOut: r.swapDetails.amountOut },
  quoteResponse: { quoteRequest: { originAsset: r.quoteResponse.quoteRequest.originAsset, destinationAsset: r.quoteResponse.quoteRequest.destinationAsset, recipient: r.quoteResponse.quoteRequest.recipient, refundTo: r.quoteResponse.quoteRequest.refundTo }, quote: { depositAddress: r.quoteResponse.quote.depositAddress } },
});

let failed = 0;
const check = (ok: boolean, line: string) => { if (!ok) failed++; console.log(`${ok ? "  ok  " : " FAIL "} ${line}`); };

console.log(saved ? "Reading the saved copies in evidence/records\n" : "Reading public servers now\n");
console.log("BNB Chain: did each person get the exact amount, and who sent it?");
const senders = new Set<string>();
for (const p of proof.payouts) {
  const r = paidIn(await record<BnbReceipt>(`bnb-${p.id}.json`, () => fetchBnb(p.bnb)), p.to);
  senders.add(r.sender);
  check(r.ok && BigInt(r.units) === usdt(p.usdt), `${p.usdt} USDT to ${p.to}, sent by ${r.sender}, block ${r.block}`);
}
check(senders.size === 1, "one swap contract sent all of them");

console.log("\nNEAR: who asked for those payments?");
const near = await readNear(proof.payouts[0]!, proof.payouts, (tx) => record<NearReceipt>(`near-${proof.payouts.find((p) => p.near === tx)!.id}.json`, () => fetchNear(tx), outcome));
check(near.paid === proof.payouts.length, `throwaway account ${near.account} asked for ${near.paid} of ${near.of}`);
check(near.zcashAddresses === 0, `Zcash addresses in those records: ${near.zcashAddresses}`);

console.log("\nSwap service: where did that account get its USDT?");
const swap = readSwap(await record<SwapReceipt>("swap.json", () => fetchSwap(proof.approval.deposit), swapped));
const owed = proof.payouts.reduce((n, p) => n + usdt(p.usdt)!, 0n);
check(swap.account === near.account && swap.zats === proof.approval.zats && BigInt(swap.units) >= owed, `the same account got ${showUsdt(BigInt(swap.units), 4)} USDT for ${showZec(BigInt(swap.zats))} ZEC sent to ${swap.deposit}`);
check(swap.otherZcashAddresses === 0, `other Zcash addresses in that record: ${swap.otherZcashAddresses}`);

console.log("\nZcash: where did the money come from?");
const z = await record("zcash.json", async () => { const { height, raw } = await fetchZcash(proof.approval.zcash); return { height, raw: raw.toString("hex") }; });
const pub = readPublicPart(Buffer.from(z.raw, "hex"));
check(pub.publicInputs === 0, `public sources of money: ${pub.publicInputs} (block ${z.height})`);
check(pub.publicOutputs.length === 1 && pub.publicOutputs[0]!.zats === swap.zats && pub.publicOutputs[0]!.to === swap.deposit, `sent once, for the whole list: ${showZec(BigInt(pub.publicOutputs[0]?.zats ?? 0))} ZEC to ${pub.publicOutputs[0]?.to}, the same address`);

console.log(failed ? `\n${failed} checks failed` : "\nAll checks passed. None of these records shows a payer’s wallet.");
process.exitCode = failed ? 1 : 0;
