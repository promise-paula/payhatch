import test from "node:test";
import assert from "node:assert/strict";
import proof from "../src/lib/proof.json" with { type: "json" };
import { END, runAt, START } from "../src/lib/replay.ts";

const at = (iso: string) => Date.parse(iso), states = (t: number) => runAt(t).people.map((p) => p.state).join();

test("the replay takes as long as the real payment did", () => {
  const s = (END - START) / 1000;
  assert.equal(`${Math.floor(s / 60)} min ${s % 60} s`, proof.approval.took);
});
test("nobody shows as paid before their real payment, or without its record", () => {
  for (let t = START; t <= END; t += 1000)
    for (const [i, p] of runAt(t).people.entries()) {
      assert.equal(p.state === "paid", t >= at(proof.payouts[i]!.paidAt));
      if (p.state === "paid") assert.equal(p.tx, proof.payouts[i]!.bnb);
    }
});
test("it goes through the same steps in the same order", () => {
  assert.equal(runAt(START, false).fund!.state, "approving");
  assert.equal(runAt(START).fund!.state, "sent");
  assert.equal(states(at(proof.approval.arrivedAt) - 1), "waiting,waiting,waiting");
  assert.equal(states(at(proof.approval.arrivedAt)), "sending,sending,sending");
  assert.equal(states(END), "paid,paid,paid");
  assert.ok(runAt(END).closedAt && !runAt(END - 1).closedAt);
});
