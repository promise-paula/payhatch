import type { Metadata } from "next";
import { PayDesk } from "@/components/pay-desk";
import "./pay.css";

export const metadata: Metadata = { title: "Pay people", description: "Write who gets what, approve once in Noir Wallet, and each person receives exact USDT on BNB Chain." };
export default function Pay() {
  return <main id="main"><PayDesk /></main>;
}
