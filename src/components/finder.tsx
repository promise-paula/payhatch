"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { showUsdt, showZec, usdt } from "@/lib/money";
import proof from "@/lib/proof.json";
import { API } from "@/lib/swap";
import type { BnbRecord, NearRecord, SwapRecord, ZcashRecord } from "@/lib/trace";
import { shortAddress, when } from "./packet";
import { Press } from "./press";

type Key = "bnb" | "near" | "swap" | "zcash";
type Row = { state: "reading" | "read" | "failed"; readAt?: string; record?: unknown };
const STEPS: { key: Key; place: string; asks: string }[] = [
  { key: "bnb", place: "BNB Chain", asks: "Who sent the USDT?" },
  { key: "near", place: "NEAR, where the swap happened", asks: "Who asked for it?" },
  { key: "swap", place: "NEAR Intents, the swap service", asks: "What paid for it?" },
  { key: "zcash", place: "Zcash, where the money started", asks: "Whose ZEC was it?" },
];

export function Finder({ children }: { children: React.ReactNode }) {
  const [pick, setPick] = useState(0);
  const [rows, setRows] = useState<Partial<Record<Key, Row>>>({});
  const turn = useRef(0);
  const p = proof.payouts[pick]!;
  const busy = Object.values(rows).some((r) => r.state === "reading");
  const read = async (key: Key, id: string, mine: number) => {
    setRows((r) => ({ ...r, [key]: { state: "reading" } }));
    let row: Row = { state: "failed" };
    try { const r = await fetch(`/api/trace?payment=${id}&record=${key}`); if (r.ok) row = { state: "read", ...(await r.json()) }; } catch { /* shown as failed */ }
    if (mine === turn.current) setRows((r) => ({ ...r, [key]: row }));
    return row.state === "read";
  };
  const follow = async (from = 0) => {
    const mine = ++turn.current;
    if (from === 0) setRows({});
    for (const s of STEPS.slice(from)) if (mine !== turn.current || !(await read(s.key, p.id, mine))) return;
  };
  const link: Record<Key, string> = { bnb: `https://bscscan.com/tx/${p.bnb}`, near: `https://nearblocks.io/txns/${p.near}`, swap: `${API}/status?depositAddress=${proof.approval.deposit}`, zcash: `https://blockchair.com/zcash/transaction/${proof.approval.zcash}` };

  const done = rows.zcash?.state === "read";

  return (
    <div className="stage">
      <div className="wall"><div className="page finder">
      {children}
      <fieldset>
        <legend>Pick a payment</legend>
        <div className="picks">
          {proof.payouts.map((x, i) => (
            <label key={x.id} className="keycap keycap-paper pick">
              <input type="radio" name="payment" checked={i === pick} onChange={() => { turn.current++; setRows({}); setPick(i); }} />
              <span><b>{x.usdt} USDT</b> to {shortAddress(x.to)}<small>{when(x.paidAt)}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      <Press className={done ? "keycap keycap-paper" : "keycap"} onClick={() => void follow()} busy={busy}>{busy ? "Following the money…" : done ? "Follow it again" : "Follow the money"}</Press>

      <ol className="trail" aria-live="polite">
        {STEPS.map((s, i) => {
          const row = rows[s.key], end = s.key === "zcash", state = row?.state ?? "unread";
          const body = !row ? <p className="hint">Not looked up yet.</p>
            : row.state === "reading" ? <p>Reading the public record…</p>
            : row.state === "failed" ? <><p>This public server didn&rsquo;t answer. That says nothing about the payment.</p><button type="button" className="textlink" onClick={() => void follow(i)}>Read it again</button></>
            : <Answer step={s.key} record={row.record} usd={p.usdt} />;
          return (
            <li key={s.key} data-state={state}>
              <p className="where">{s.place}</p>
              <h2>{s.asks}</h2>
              {end ? <div className="frame on-steel"><div className="mouth"><div className="slats" aria-hidden="true" /><div className="found">{body}</div></div></div> : <div className="found">{body}</div>}
              <p className="source">
                <a className="textlink" href={link[s.key]} target="_blank" rel="noreferrer">Open the record<span className="sr-only"> on {s.place.split(",")[0]}, opens a new tab</span></a>
                {row?.readAt ? <span>Read {new Date(row.readAt).toLocaleTimeString("en-GB", { timeZone: "UTC" })} UTC</span> : null}
              </p>
            </li>
          );
        })}
      </ol>
      </div></div>
      {done ? <div className="floor on-steel"><div className="page end"><div><h2><span>The trail stops here.</span> <span>No wallet, no balance, no name.</span></h2><p>That isn&rsquo;t the same as invisible. Someone who already knows when you paid, or how much, could still guess it was you.</p></div><Link href="/pay" className="keycap keycap-lamp">Pay people this way</Link></div></div> : null}
    </div>
  );
}

function Answer({ step, record, usd }: { step: Key; record: unknown; usd: string }) {
  if (step === "bnb") {
    const r = record as BnbRecord, exact = r.units === usdt(usd)!.toString();
    return <><p className="answer">A swap contract</p><p><span className="id" title={r.sender}>{shortAddress(r.sender)}</span> sent {showUsdt(BigInt(r.units))} USDT{exact ? ", the exact amount" : ""}. It pays out for everyone who uses the swap, so it says nothing about the payer.</p></>;
  }
  if (step === "near") {
    const r = record as NearRecord;
    return <><p className="answer">A throwaway account</p><p><span className="id" title={r.account}>{r.account.slice(0, 6)}…{r.account.slice(-4)}</span> asked for {r.paid === r.of ? `all ${r.of}` : `${r.paid} of the ${r.of}`} payments, so they can be linked to each other. {r.zcashAddresses === 0 ? "The records contain no Zcash address." : `The records contain ${r.zcashAddresses} Zcash addresses.`}</p></>;
  }
  if (step === "swap") {
    const r = record as SwapRecord;
    return <><p className="answer">{showZec(BigInt(r.zats))} ZEC</p><p>Sent to the swap&rsquo;s address <span className="id" title={r.deposit}>{shortAddress(r.deposit)}</span>. It became {showUsdt(BigInt(r.units), 2)} USDT for the same throwaway account, <span className="id" title={r.account}>{shortAddress(r.account)}</span>. {r.otherZcashAddresses === 0 ? "The record names no other Zcash address." : `The record names ${r.otherZcashAddresses} other Zcash addresses.`}</p></>;
  }
  const r = record as ZcashRecord, out = r.publicOutputs[0], same = out?.to === proof.approval.deposit;
  return <><p className="answer">{r.publicInputs === 0 ? "Hidden" : `${r.publicInputs} public sources`}</p><p>Public sources of money in this transaction: <b>{r.publicInputs}</b>.{out ? ` It shows ${showZec(BigInt(out.zats))} ZEC going to ${same ? "that same swap address" : "a public address"}, and nothing about where it came from.` : ""}</p></>;
}
