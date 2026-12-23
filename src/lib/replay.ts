// The real group payment, moment by moment. Every time comes from proof.json, so nothing here is invented.
import { usdt } from "./money.ts";
import proof from "./proof.json" with { type: "json" };
import type { Payment, Run } from "./run.ts";

const { approval, payouts } = proof, ms = (iso: string) => Date.parse(iso);
export const START = ms(approval.at);
export const END = Math.max(...payouts.map((p) => ms(p.paidAt)));
/** How many times faster than it happened. */
export const SPEED = 12;

/** What the payer's screen knew at this moment. Before START, Noir is still waiting for the approval. */
export function runAt(now: number, approved = now >= START): Run {
  const arrived = now >= ms(approval.arrivedAt);
  return {
    version: 1, id: "replay", createdAt: approval.at, account: { id: "replay" }, feeEach: "0",
    fund: {
      state: !approved ? "approving" : arrived ? "arrived" : "sent", deposit: approval.deposit, zats: approval.zats, units: approval.units, quotedAt: approval.at,
      status: arrived ? "SUCCESS" : now >= ms(approval.seenAt) ? "PROCESSING" : "PENDING_DEPOSIT", at: approved ? { approved: approval.at } : {},
    },
    people: payouts.map((p): Payment => ({
      id: p.id, name: "", address: p.to, units: usdt(p.usdt)!.toString(),
      ...(now >= ms(p.paidAt) ? { state: "paid", tx: p.bnb, paidAt: p.paidAt } : { state: arrived ? "sending" : "waiting" }),
    })),
    ...(now >= END ? { closedAt: new Date(END).toISOString() } : {}),
  };
}
