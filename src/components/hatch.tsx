import proof from "@/lib/proof.json";
import { Flap, Paid, shortAddress } from "./packet";

/** The signature: real payments on the counter, and an opening nobody outside can see into. */
export function Hatch() {
  return (
    <section className="hatchway on-steel" aria-label="A real group payment" data-signature>
      <div className="frame">
        <div className="mouth">
          <div className="slats" aria-hidden="true" />
          <p className="unseen"><b>The payer is behind here.</b>Their wallet is in none of these payments.</p>
          <div className="handed" data-count={proof.payouts.length}>
            {proof.payouts.map((p) => (
              <article key={p.id} className="envelope">
                <Flap />
                <p className="window sum">{p.usdt} <small>USDT</small></p>
                <dl>
                  <div><dt>To</dt><dd title={p.to}>{shortAddress(p.to)}</dd></div>
                  <div><dt>From</dt><dd>swap contract</dd></div>
                </dl>
                <Paid tx={p.bnb} at={p.paidAt} />
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
