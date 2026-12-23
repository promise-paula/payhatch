import Link from "next/link";
import site from "@/lib/site.json";
import { Mark } from "./mark";

const PARTS = [
  ["Noir Wallet", "https://zknoir.com", "holds the private ZEC"],
  ["Zcash", "https://z.cash", "keeps the payer private"],
  ["NEAR Intents", "https://near-intents.org", "swaps the ZEC to USDT"],
  ["BNB Chain", "https://www.bnbchain.org", "is where people are paid"],
];

/** The end of every page: what this is, where to go, what it runs on, and the shutter down. */
export function Foot() {
  return (
    <footer className="foot on-steel">
      <div className="page">
        <div className="who">
          <Link href="/" className="brand"><Mark />{site.name}</Link>
          <p>{site.thesis}</p>
        </div>
        <nav aria-label="Footer">
          <h2>Go to</h2>
          <ul><li><Link href="/pay">Pay people</Link></li><li><Link href="/replay">Watch a real payment</Link></li><li><Link href="/find">Find the payer</Link></li><li><a href={site.code} target="_blank" rel="noreferrer">Read the code<span className="sr-only"> on GitHub, opens a new tab</span></a></li></ul>
        </nav>
        <section aria-labelledby="parts">
          <h2 id="parts">What it runs on</h2>
          <ul>{PARTS.map(([name, href, job]) => <li key={name}><a href={href} target="_blank" rel="noreferrer">{name}<span className="sr-only">, opens a new tab</span></a> {job}</li>)}</ul>
        </section>
        <section aria-labelledby="care">
          <h2 id="care">Before you pay</h2>
          <p>Payments can&rsquo;t be undone, and Payhatch has not been audited. Start with a small list.</p>
        </section>
        <p className="last"><span>No account, no cookies, no tracking. Names stay in your browser.</span><span>Made for the BNB Privacy Hackathon.</span></p>
      </div>
      <div className="shutter" aria-hidden="true"><div className="slats" /></div>
    </footer>
  );
}
