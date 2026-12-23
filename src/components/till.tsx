"use client";
import { useEffect, useState } from "react";
import { show, showUsdt, showZec, USDT_DECIMALS } from "@/lib/money";
import { totalUnits, type Person } from "@/lib/people";
import type { Run } from "@/lib/run";
import type { Purse } from "@/lib/wallet";
import { people } from "./ledger";
import { Press } from "./press";

export interface Price { units: bigint; fees: bigint; zats: bigint; usd: number; key: string; at: number }
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
export const clockTime = (ms: number) => clock.format(new Date(ms));

/** The payer's side of the hatch. Holds the cost, the wallet and the one next step. */
export function Till({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <aside className="till on-steel" aria-label={title}>
      <div className="frame"><div className="mouth"><div className="slats" aria-hidden="true" /><div className="inside"><h2>{title}</h2>{children}</div></div></div>
    </aside>
  );
}

export function Cost({ list, unfinished, price, waiting, error }: { list: Person[]; unfinished: number; price: Price | null; waiting: boolean; error: string }) {
  if (!list.length) return <p className="hush">Fill in a line, and the cost in ZEC shows here. You don&rsquo;t need a wallet to see it.</p>;
  return (
    <>
      <dl className="cost">
        <div><dt>{people(list.length)} get{list.length === 1 ? "s" : ""}</dt><dd>{showUsdt(totalUnits(list))} USDT</dd></div>
        <div><dt>Network fees, at most</dt><dd>{price ? `${show(price.fees, USDT_DECIMALS, 3)} USDT` : "…"}</dd></div>
        <div className="owed" data-waiting={!price && waiting}>
          <dt>You send, about</dt>
          <dd>{price ? <><b style={{ "--len": showZec(price.zats).length } as React.CSSProperties}>{showZec(price.zats)}</b> ZEC</> : waiting ? "Getting the price…" : "No price yet"}</dd>
          {price ? <dd className="hush">{dollars.format(price.usd)}, swap cost included. Price at {clockTime(price.at)}.</dd> : null}
        </div>
      </dl>
      {unfinished ? <p className="hush">{unfinished === 1 ? "1 line isn’t finished, so it isn’t" : `${unfinished} lines aren’t finished, so they aren’t`} counted.</p> : null}
      {error ? <p id="price-problem" tabIndex={-1} className="alarm">{error}</p> : null}
    </>
  );
}

export function Balance({ purse, need, busy, onRead }: { purse: Purse; need: bigint | null; busy: boolean; onRead?: () => void }) {
  const short = need !== null && purse.readyZats < need, waiting = purse.privateZats > purse.readyZats + 100_000n;
  return (
    <div className="balance">
      <p>Private and ready in Noir: <b>{showZec(purse.readyZats)} ZEC</b></p>
      {short ? <p className="alarm">You need {showZec(need - purse.readyZats)} ZEC more, plus a small Zcash fee.</p> : null}
      {waiting ? <p className="hush">{showZec(purse.privateZats - purse.readyZats)} ZEC more is waiting for confirmations or kept for fees.</p> : null}
      {onRead ? <Press className="textlink" onClick={onRead} busy={busy}>Read the balance again</Press> : null}
    </div>
  );
}

/** Three things have to happen. Shows which one is happening, and for how long. */
export function Progress({ run, paid }: { run: Run; paid: number }) {
  const f = run.fund!, arrived = f.state === "arrived", n = run.people.length, back = f.state === "refunded", moving = run.people.some((p) => p.state === "waiting" || p.state === "sending");
  const steps: [string, React.ReactNode, "Done" | "Now" | "Next" | "Stopped"][] = [
    ["You approve in Noir", `${showZec(BigInt(f.zats))} ZEC`, f.state === "approving" ? "Now" : "Done"],
    ["The ZEC becomes USDT", back ? "It came back as ZEC" : arrived ? `${showUsdt(BigInt(f.units), 2)} USDT` : f.state === "sent" ? (f.status === "PROCESSING" ? "Swapping now" : "Waiting for Zcash") : "Usually 2 to 3 minutes", back ? "Stopped" : arrived ? "Done" : f.state === "sent" ? "Now" : "Next"],
    ["Each person is paid", `${paid} of ${n}`, paid === n ? "Done" : back || run.closedAt || (arrived && !moving) ? "Stopped" : arrived ? "Now" : "Next"],
  ];
  return <ol className="progress">{steps.map(([what, detail, state]) => <li key={what} data-state={state} aria-current={state === "Now" ? "step" : undefined}><span>{state}</span><div><b>{what}</b><p>{detail}</p></div></li>)}</ol>;
}
function Elapsed({ from }: { from: string }) {
  const read = () => Math.max(0, Math.floor((Date.now() - Date.parse(from)) / 1000));
  const [s, setS] = useState(read);
  useEffect(() => { const t = setInterval(() => setS(Math.max(0, Math.floor((Date.now() - Date.parse(from)) / 1000))), 1000); return () => clearInterval(t); }, [from]);
  return <time dateTime={`PT${s}S`}>{length(s)}</time>;
}
const length = (s: number) => `${s >= 60 ? `${Math.floor(s / 60)} min ` : ""}${s % 60} s`;

/** The whole list on one receipt, once everyone is paid. */
export function Total({ run }: { run: Run }) {
  const f = run.fund!, last = Math.max(...run.people.map((p) => Date.parse(p.paidAt ?? ""))), took = Math.round((last - Date.parse(f.at.approved ?? "")) / 1000);
  return (
    <dl className="cost total">
      <div><dt>You sent</dt><dd>{showZec(BigInt(f.zats))} ZEC</dd></div>
      <div><dt>{people(run.people.length)} got</dt><dd>{showUsdt(totalUnits(run.people))} USDT</dd></div>
      <div><dt>Approvals in Noir</dt><dd>1</dd></div>
      {took > 0 ? <div><dt>From approval to last payment</dt><dd>{length(took)}</dd></div> : null}
    </dl>
  );
}

/** On the closed shutter: what is happening behind it. The shutter lifts only once the USDT is there. */
export function Plate({ run, now }: { run: Run; now?: number }) {
  const f = run.fund!, sent = f.state === "sent", n = run.people.length;
  return (
    <div className="plate" data-live={sent || undefined}>
      <p className="swap"><span className="sum">{showZec(BigInt(f.zats))} <small>ZEC</small></span><span className="into">{sent ? "is becoming" : "pays"}</span><span className="sum">{showUsdt(totalUnits(run.people))} <small>USDT</small></span></p>
      <p className="tick"><i aria-hidden="true" /><span>{sent ? <>For {people(n)}{f.at.approved ? <>, {now ? length(Math.max(0, Math.floor((now - Date.parse(f.at.approved)) / 1000))) : <Elapsed from={f.at.approved} />} so far</> : null}</> : `One payment, for ${people(n)}`}</span></p>
    </div>
  );
}

/** Once people are paid: the point of all this, said about this list. */
export function Outside({ many }: { many: boolean }) {
  return (
    <section className="outside" aria-labelledby="outside-title">
      <h2 id="outside-title">What {many ? "they" : "this person"} can see</h2>
      <dl>
        <div><dt>In {many ? "each" : "the"} payment</dt><dd>The address paid, the amount and the time. The sender is the swap service.</dd></div>
        <div><dt>Not in {many ? "any payment" : "the payment"}</dt><dd>Your wallet, your balance, and the names you typed.</dd></div>
        <div><dt>With some digging</dt><dd>{many ? "NEAR’s public records can show that these people were paid together." : "NEAR’s public records show the swap behind this payment."}</dd></div>
      </dl>
    </section>
  );
}

export function Ticket({ id, onSave }: { id: string; onSave(): void }) {
  return (
    <section className="ticket" aria-labelledby="ticket-title">
      <h2 id="ticket-title">Recovery ticket</h2>
      <div><p>Closing this page pauses the list. Open it again in this browser and it carries on. To finish on another computer, you need this file.</p>
      <p>Anyone who has the file can take money still in this list, so keep it to yourself. The throwaway key is deleted here once everyone is paid.</p></div>
      <p className="stub"><button type="button" className="keycap keycap-paper" onClick={onSave}>Download the ticket</button><span>For list <span className="code">{id}</span></span></p>
    </section>
  );
}
