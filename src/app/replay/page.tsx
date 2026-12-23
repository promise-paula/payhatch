import type { Metadata } from "next";
import { Replay } from "@/components/replay";
import "../pay/pay.css";

export const metadata: Metadata = { title: "Watch a real payment", description: "A replay of a real group payment: one approval of shielded ZEC, three exact USDT payments on BNB Chain. No wallet needed." };

export default function Page() {
  return (
    <main id="main">
      <Replay>
        <p className="tag">A replay. Nothing is sent from this page.</p>
        <h1>Watch a real payment</h1>
        <p className="lede">On 23 December 2026, one approval in Noir Wallet paid three test accounts of ours with real money. This is the pay screen again, at the times each step really happened.</p>
      </Replay>
    </main>
  );
}
