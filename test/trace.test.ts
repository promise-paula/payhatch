import test from "node:test";
import assert from "node:assert/strict";
import { askedBy, readPublicPart } from "../src/lib/trace.ts";

const event = (name: string, d: object) => `EVENT_JSON:${JSON.stringify({ standard: "dip4", version: "0.4.3", event: name, data: [d] })}`;
const PAID = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed", OTHER = "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359";
// The shape of a real payout: a maker pays the bridge fee into the same transaction, next to the payer's transfer.
const logs = [
  "plain text", "EVENT_JSON:{broken",
  event("transfer", { account_id: "throwaway", receiver_id: "deposit", tokens: {} }),
  event("transfer", { account_id: "someone-else", receiver_id: "another-deposit", tokens: {} }),
  event("ft_withdraw", { account_id: "deposit", receiver_id: "omni.bridge.near", msg: JSON.stringify({ recipient: `bnb:${PAID}` }) }),
];

test("a payout leads back to the account that funded its deposit", () => {
  assert.equal(askedBy(logs, PAID), "throwaway");
  assert.equal(askedBy(logs, PAID.toLowerCase()), "throwaway");
  assert.equal(askedBy(logs, OTHER), null, "someone this record didn't pay");
  assert.equal(askedBy(logs.slice(0, 4), PAID), null, "no payout in the record");
});
test("counts the public inputs and outputs of a Zcash transaction", () => {
  const head = Buffer.alloc(20); head.writeUInt32LE(0x80000005, 0);
  const out = Buffer.alloc(8); out.writeBigUInt64LE(154700n);
  const none = readPublicPart(Buffer.concat([head, Buffer.from([0, 1]), out, Buffer.from([1, 0x51])]));
  assert.deepEqual(none, { publicInputs: 0, publicOutputs: [{ zats: "154700" }] });
  const one = readPublicPart(Buffer.concat([head, Buffer.from([1]), Buffer.alloc(36), Buffer.from([1, 0x51]), Buffer.alloc(4), Buffer.from([0])]));
  assert.deepEqual(one, { publicInputs: 1, publicOutputs: [] });
});
