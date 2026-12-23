import Link from "next/link";
import { Hatch } from "@/components/hatch";
import proof from "@/lib/proof.json";
import site from "@/lib/site.json";
import "./front.css";

const HIDDEN = [
  ["Your wallet and its balance", "In none of the payment records"],
  ["The names on your list", "Kept in your browser"],
];
const SHOWN = [
  ["Each address, amount and time", "Public on BNB Chain"],
  ["That people on one list were paid together", "Can be worked out from NEAR’s public records"],
  ["The addresses you pay, and your internet address", "Seen by the swap service, NEAR Intents"],
  ["Moving ZEC from an exchange into your private balance", "Public on Zcash"],
  ["Your private Zcash address, if you have leftovers sent back", "Kept in the swap service’s record of that return"],
];
const NEEDS = "Paying needs Noir Wallet, in Chrome on a computer.";
const STEPS = [
  ["Write the list", "One line per person: name, address, amount. The full cost in ZEC appears before you connect a wallet."],
  ["Approve once in Noir", "Noir sends private ZEC. A swap turns it into USDT in a throwaway account, made in your browser for this list."],
  ["Everyone is paid", "The throwaway account sends each person their exact amount. Then its key is deleted, and leftovers can go back to you."],
];

export default function Home() {
  const [job, promise] = site.thesis.split(/(?<=\.)\s/);
  return (
    <main id="main" className="front">
      <div className="opening">
        <div className="page">
          <div className="pitch">
            <h1><span>{job} </span><span>{promise}</span></h1>
            <p className="lede">Write who gets what, then approve one private ZEC payment. Each person gets the exact USDT on BNB Chain. Amounts and addresses are public. Your wallet isn&rsquo;t.</p>
            <div className="do">
              <Link href="/pay" className="keycap">Pay people</Link>
              <Link href="/find" className="textlink">Try to find the payer</Link>
            </div>
            <p className="needs">{NEEDS}</p>
          </div>
          <Hatch />
        </div>
      </div>
      <div className="ledge on-steel">
        <div className="page">
          <p>{NEEDS}</p>
          <p>Real money, sent to three test accounts of ours. One approval, {proof.approval.took}. <Link href="/replay" className="textlink">Watch it</Link></p>
        </div>
      </div>

      <div className="sight on-steel">
        <div className="page">
          <header>
            <h2>What stays private, and what doesn&rsquo;t</h2>
            <p className="lede">Payhatch hides who paid. It doesn&rsquo;t hide the payments, and someone who knows when you paid could still guess it was you.</p>
            <Link href="/find" className="textlink">Follow a real payment back</Link>
          </header>
          <div className="both">
            <Record title="Behind the hatch: stays private" rows={HIDDEN} kind="closed" />
            <Record title="On the counter: others can see it" rows={SHOWN} kind="open" />
          </div>
        </div>
      </div>

      <div className="steps">
        <div className="page">
          <h2>How a list gets paid</h2>
          <ol>{STEPS.map(([t, d], i) => <li key={t}><h3><span className="sr-only">Step {i + 1}: </span>{t}</h3><p>{d}</p></li>)}</ol>
          <div className="why">
            <div><h3>Why it needs ZEC</h3><p>On BNB Chain, paying someone shows them your wallet, your balance and everyone else you pay. Shielded ZEC has no public history, so there is nothing behind the payment to look up.</p></div>
            <div><h3>If something goes wrong</h3><p>Closing the page pauses the list, and opening it again carries on. If a payment is uncertain, Payhatch checks what happened before you can try again. Payhatch has not been audited, so start small.</p></div>
          </div>
        </div>
      </div>

      <div className="begin on-steel">
        <div className="page">
          <h2>Start with the list</h2>
          <div>
            <p className="lede">You can write it and see the cost without a wallet. Nothing is sent until you approve it in Noir.</p>
            <Link href="/pay" className="keycap keycap-lamp">Pay people</Link>
          </div>
        </div>
      </div>
    </main>
  );
}

function Record({ title, rows, kind }: { title: string; rows: string[][]; kind: "open" | "closed" }) {
  return <section className={`record ${kind}`}><h3>{title}</h3><dl>{rows.map(([what, where]) => <div key={what}><dt>{what}</dt><dd>{where}</dd></div>)}</dl></section>;
}
