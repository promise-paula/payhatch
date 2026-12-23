import type { Metadata } from "next";
import { Finder } from "@/components/finder";
import "./find.css";

export const metadata: Metadata = { title: "Find the payer", description: "Follow a real group payment back through three public records and see where the trail stops." };

export default function Find() {
  return (
    <main id="main" className="find">
      <Finder>
      <h1>Try to find who paid</h1>
      <p className="lede">One approval paid these three test accounts of ours, with real money. Follow a payment backwards, the way whoever got it might. Each step reads a public record live.</p>
      </Finder>
    </main>
  );
}
