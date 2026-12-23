"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { newAccount } from "@/lib/account";
import { readBalance } from "@/lib/balance";
import { show, showUsdt, showZec, USDT_DECIMALS } from "@/lib/money";
import { MAX_PEOPLE, totalUnits, type Person } from "@/lib/people";
import { checkRows, fromDraft, toCsv, toDraft } from "@/lib/rows";
import * as R from "@/lib/run";
import { forgetRun, readDraft, readRun, saveDraft, saveRun } from "@/lib/store";
import { fundAsk, service, USDT, ZEC } from "@/lib/swap";
import * as wallet from "@/lib/wallet";
import { fieldId, Ledger, newLine, pad, people, Written, type Line, type Seen } from "./ledger";
import { bscTx, Packet } from "./packet";
import { Press } from "./press";
import { Balance, clockTime, Cost, Outside, Plate, Progress, Ticket, Till, Total, type Price } from "./till";

interface Left { usdt: bigint; zec: bigint }
const NOBODY = "0".repeat(63) + "1"; // practice quotes need an account; this one never receives anything
const SHIELD_MIN = 100_000n;
const RETURN_MIN = { usdt: 3n * 10n ** 17n, zec: 40_000n }; // below this the network fee eats it
const REPRICE = 60_000;
const words = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

export function PayDesk() {
  const [lines, setLines] = useState<Line[]>(() => [1, 2, 3].map((id) => ({ id: -id, name: "", address: "", amount: "" })));
  const [seen, setSeen] = useState<Seen>({});
  const [step, setStep] = useState<"list" | "review">("list");
  const [price, setPrice] = useState<Price | null>(null);
  const [priceError, setPriceError] = useState("");
  const [asks, setAsks] = useState(0);
  const [purse, setPurse] = useState<wallet.Purse | null>(null);
  const [noir, setNoir] = useState<"looking" | "missing" | "found">("looking");
  const [run, setRun] = useState<R.Run | null>(null);
  const [left, setLeft] = useState<Left | null>(null);
  const [doing, setDoing] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [said, setSaid] = useState("");
  const [elsewhere, setElsewhere] = useState(false);
  const [spin, setSpin] = useState(0);
  const [hiding, setHiding] = useState(false); // ZEC is on its way into the private balance
  const live = useRef<R.Run | null>(null);
  const alive = useRef(true);

  const deps = useMemo<R.Deps>(() => ({
    service, now: () => Date.now(), wait: (ms) => new Promise((ok) => setTimeout(ok, ms)),
    save: (r) => { saveRun(r); if (alive.current) setRun(structuredClone(r)); },
  }), []);

  // Pick up where this browser left off.
  useEffect(() => {
    alive.current = true;
    const t = setTimeout(() => {
      const kept = readRun(), draft = fromDraft(readDraft()).map(newLine);
      live.current = kept; setRun(kept);
      if (draft.length) { setLines(pad(draft)); setSeen(Object.fromEntries(draft.map((l) => [l.id, { address: true, amount: true }]))); }
      wallet.installed().then(async (yes) => { setNoir(yes ? "found" : "missing"); if (yes) setPurse(await wallet.reconnect()); }).catch(() => undefined);
    }, 0);
    return () => { alive.current = false; clearTimeout(t); };
  }, []);

  const checked = useMemo(() => checkRows(lines), [lines]);
  const list = useMemo(() => checked.flatMap((c) => (c.person ? [c.person] : [])), [checked]);
  const written = checked.filter((c) => !c.blank).length;
  const ready = list.length > 0 && list.length === written && written <= MAX_PEOPLE;
  // The price covers the lines that are finished. Only a finished list can be paid.
  const key = list.length > 0 && list.length <= MAX_PEOPLE ? list.map((p) => p.address + p.units).join() : "";
  const write = (l: Line[]) => { setLines(l); saveDraft(toDraft(l)); setNote(null); setSaid(""); }; // what was said about the old list no longer holds

  // A live price before any wallet is connected, and a fresh one while the list is being checked.
  useEffect(() => {
    if (!key || run) return;
    let on = true;
    const t = setTimeout(async () => {
      try { const p = await estimate(list, key); if (on) { setPrice(p); setPriceError(""); } }
      catch (e) { if (on) { setPrice(null); setPriceError(words(e)); } }
    }, 600);
    return () => { on = false; clearTimeout(t); };
  }, [key, list, run, asks]);
  useEffect(() => {
    if (step !== "review" || run || doing) return;
    const t = setInterval(() => setAsks((n) => n + 1), REPRICE);
    return () => clearInterval(t);
  }, [step, run, doing]);
  const now = price?.key === key && key ? price : null, badPrice = key ? priceError : "", tooSmall = badPrice.includes("too small");

  // The engine. One tab at a time holds the lock, so two tabs can't pay the same list.
  const moving = run?.fund && run.fund.state !== "quoted" && !run.closedAt;
  useEffect(() => {
    if (!moving) return;
    let on = true;
    const stop = new AbortController(), slow = setTimeout(() => setElsewhere(true), 2500);
    navigator.locks.request("payhatch-run", { signal: stop.signal }, async () => {
      clearTimeout(slow); if (!on) return;
      setElsewhere(false);
      const r = readRun(); if (!r) return;
      live.current = r; setRun(structuredClone(r));
      const up = () => on;
      await R.followFunding(r, deps, up);
      while (on && r.fund?.state === "arrived" && r.people.some((p) => p.state === "waiting" || p.state === "sending")) await R.payEveryone(r, deps, up);
      if (!on || (r.fund?.state !== "arrived" && r.fund?.state !== "refunded")) return;
      const [usdt, zec] = await Promise.all([readBalance(r.account.id, USDT), readBalance(r.account.id, ZEC)]);
      if (!on) return;
      setLeft({ usdt, zec });
      if (R.finished(r) && usdt < RETURN_MIN.usdt && zec < RETURN_MIN.zec) R.close(r, deps);
    }).catch((e: unknown) => { if (on && (e as Error)?.name !== "AbortError") setNote({ text: words(e), bad: true }); });
    return () => { on = false; clearTimeout(slow); stop.abort(); };
  }, [moving, deps, spin]);

  const act = useCallback(async (label: string, f: () => Promise<void>) => {
    setDoing(label); setNote(null);
    try { await f(); } catch (e) { setNote({ text: words(e), bad: true }); } finally { setDoing(""); }
  }, []);
  const connect = () => act("Waiting for Noir Wallet…", async () => {
    if (!(await wallet.installed())) { setNoir("missing"); throw new Error("Noir Wallet isn’t in this browser yet. Install it, then reload this page. Your list stays."); }
    setNoir("found"); setPurse(await wallet.connect());
  });
  const refresh = () => act("Reading your balance…", async () => { setPurse(await wallet.reconnect()); setHiding(false); });
  const shield = () => act("Approve it in Noir Wallet…", async () => { await wallet.makePrivate(); setHiding(true); setNote({ text: "Your ZEC is becoming private. It takes about 5 minutes. Then read the balance again." }); });

  const pay = () => act("Checking the price…", async () => {
    if (!now) return;
    if (readRun() && !readRun()!.closedAt) throw new Error("Another list is being paid in this browser. Reload the page to see it.");
    const account = newAccount(), fee = await R.readFee(service, account.id, list[0]!.address, Date.now());
    const r = R.startRun(list, account, fee, Date.now());
    r.fund = await R.quoteFunding(r, deps);
    const cost = BigInt(r.fund.zats);
    if (cost * 100n > now.zats * 102n) { setPrice({ ...now, zats: cost, usd: Number(r.fund.usd), at: Date.now() }); throw new Error("The price just went up. Check the new total, then approve again."); }
    const room = await wallet.room(r.fund.deposit); r.fund.walletFee = room.fee;
    if (cost > room.most) throw new Error(`You need ${showZec(cost)} private ZEC ready to spend. You can send at most ${showZec(room.most)}.`);
    setDoing("Check the amount in Noir’s window, then approve it there.");
    await navigator.locks.request("payhatch-run", { ifAvailable: true }, async (lock) => {
      if (!lock) throw new Error("Payhatch is paying a list in another tab.");
      live.current = r;
      try { await R.approve(r, wallet.sendPrivate, wallet.saidNo, deps); }
      catch (e) {
        if (wallet.saidNo(e)) { forgetRun(); live.current = null; setRun(null); throw new Error("You rejected it in Noir. Nothing was sent."); }
        if (r.fund?.state === "approving") throw new Error("Noir closed without an answer.");
        throw e;
      }
    });
    saveDraft("");
  });
  const clear = () => act("Checking with the swap service…", async () => {
    const r = live.current!;
    await R.forgetApproval(r, deps, async () => (await readBalance(r.account.id, USDT)) + (await readBalance(r.account.id, ZEC)));
    forgetRun(); live.current = null; setRun(null); setLeft(null); setStep("list"); setNote({ text: "Cleared. No ZEC was sent for that list." });
  });
  const again = () => act("Checking what happened…", async () => {
    const r = live.current!;
    try { for (const p of r.people) if (p.state === "failed") await R.retry(r, p, deps); } finally { setSpin((n) => n + 1); }
  });
  const bringBack = () => act("Sending it back to your private address…", async () => {
    const r = live.current!, to = purse?.shielded; if (!to || !left) return;
    for (const [coin, units, min] of [[ZEC, left.zec, RETURN_MIN.zec], [USDT, left.usdt, RETURN_MIN.usdt]] as const) {
      if (units < min) continue;
      const out = await R.sendBack(r, coin, units, to, deps, () => alive.current);
      if (out === "waiting") throw new Error("It's on its way but taking longer than usual. Press again to check.");
      if (out !== "SUCCESS") throw new Error("It couldn't be sent back this time. The money is still in the account. Try again.");
    }
    R.close(r, deps); setNote({ text: "Sent back to your private address. Noir shows it after a few confirmations." });
  });
  const fresh = () => { forgetRun(); live.current = null; setRun(null); write(pad([])); setSeen({}); setLeft(null); setNote(null); setPrice(null); setStep("list"); };
  const keepFile = () => download(`payhatch-recovery-${run?.id}.json`, "application/json", JSON.stringify(live.current ?? run));
  const receipts = () => download(`payhatch-receipts-${run?.id}.csv`, "text/csv", toCsv([["Name", "Address", "USDT", "Paid at (UTC)", "Record", "Swap ID"],
    ...run!.people.map((p) => [p.name, p.address, showUsdt(BigInt(p.units), 18).replace(/,/g, ""), p.state === "paid" ? p.paidAt ?? "" : "Not paid", p.tx ? bscTx(p.tx) : "", p.deposit ?? ""])]));
  const openFile = async (f?: File) => {
    if (!f) return;
    const r = readRun(await f.text());
    if (!r) return setNote({ text: "That isn't a Payhatch recovery ticket.", bad: true });
    try { saveRun(r); live.current = r; setRun(r); setNote(null); } catch (e) { setNote({ text: words(e), bad: true }); }
  };

  // Moving on is never blocked silently: it goes to the first thing that needs fixing.
  const review = () => {
    if (ready && !badPrice) { setStep("review"); setNote(null); setSaid(""); return; }
    setSeen(Object.fromEntries(lines.map((l) => [l.id, { address: true, amount: true }])));
    const at = checked.findIndex((c) => c.address || c.amount), to = at >= 0 ? fieldId(lines[at]!.id, checked[at]!.address ? "address" : "amount") : written > MAX_PEOPLE ? "too-many" : written ? "price-problem" : fieldId(lines[0]!.id, "name");
    if (!written) setNote({ text: "Add at least one person first.", bad: true });
    setTimeout(() => document.getElementById(to)?.focus(), 0);
  };

  // A new step starts at its heading, for the eye and for a screen reader.
  const stage = run ? "run" : step, title = useRef<HTMLHeadingElement>(null), was = useRef(stage);
  useEffect(() => {
    if (was.current === stage) return;
    was.current = stage; title.current?.focus({ preventScroll: true }); window.scrollTo(0, 0);
  }, [stage]);
  // When the button someone just used goes away, they land on the heading, not at the top of the page.
  const held = useRef<Element | null>(null);
  useEffect(() => {
    if (!held.current || held.current.isConnected) return;
    held.current = null; if (document.activeElement === document.body) title.current?.focus({ preventScroll: true });
  });

  const paid = run?.people.filter((p) => p.state === "paid").length ?? 0;
  const failed = run?.people.filter((p) => p.state === "failed") ?? [];
  const back = left && (left.usdt >= RETURN_MIN.usdt || left.zec >= RETURN_MIN.zec) ? (left.usdt >= RETURN_MIN.usdt ? `${showUsdt(left.usdt, 2)} USDT` : `${showZec(left.zec)} ZEC`) : "";
  const going = !!run && !run.closedAt && run.fund?.state !== "refunded" && run.people.some((p) => p.state === "waiting" || p.state === "sending");
  const tell = run ? telling(run, paid, failed.length, !!doing, back) : step === "list" ? { title: "Who gets paid?", text: "Write the list and see the full cost first. Nothing is sent until you approve it in Noir." }
    : { title: "Check it before you pay", text: "Payments on BNB Chain can’t be undone. Check each address with the person." };
  useEffect(() => {
    if (!run) return;
    const before = document.title; document.title = `${tell.title} (${paid} of ${run.people.length} paid)`;
    return () => { document.title = before; };
  }, [run, tell.title, paid]);

  const short = !!now && !!purse && purse.readyZats < now.zats;
  const status = <div className="status" aria-live="polite">{doing ? <p>{doing}</p> : note ? <p className={note.bad ? "alarm" : ""}>{note.text}</p> : null}</div>;
  const shut = run?.fund?.state === "approving" || run?.fund?.state === "sent";
  const at = stage === "list" ? 0 : stage === "review" ? 1 : 2;

  return (
    <div className="stage desk" data-stage={stage} onFocus={(e) => { held.current = e.target; }}>
      <p className="sr-only" aria-live="polite">{run ? `${tell.title}. ${paid} of ${run.people.length} paid.` : said}</p>
      <div className="wall"><div className="page stand">
      <header>
        <ol className="way" aria-label="Steps">{["List", "Check", "Pay"].map((s, i) => <li key={s} aria-current={i === at ? "step" : undefined} data-done={i < at || undefined}>{s}</li>)}</ol>
        <h1 ref={title} tabIndex={-1}>{tell.title}</h1>
        <p className="lede">{tell.text}</p>
      </header>

      {stage === "list" ? (
        <>
          <div className="work">
            <Ledger lines={lines} checked={checked} seen={seen} onLines={write} onSeen={setSeen} onReview={review} say={setSaid} />
          </div>
          <Till title="What it costs">
            <Cost list={list} unfinished={written - list.length} price={now} waiting={!!key && !now && !badPrice} error={badPrice} />
            {purse ? <Balance purse={purse} need={now?.zats ?? null} busy={!!doing} onRead={refresh} /> : null}
            {status}
            {badPrice && !tooSmall ? <Amber onClick={() => setAsks((n) => n + 1)} busy={!!doing}>Get the price again</Amber>
              : <Amber type="submit" form="ledger">{ready ? `Check ${list.length === 1 ? "1 payment" : `${list.length} payments`}` : "Check the list"}</Amber>}
          </Till>
        </>
      ) : stage === "review" ? (
        <>
          <div className="work">
            <section className="sheet" aria-label="Your list"><Written list={list} /><p className="sumline"><button type="button" className="keycap keycap-paper" onClick={() => setStep("list")}>Change the list</button><span>{people(list.length)}, <b>{showUsdt(totalUnits(list))} USDT</b></span></p></section>
            <section className="shows" aria-labelledby="shows-title">
              <h2 id="shows-title">What others can see</h2>
              <ul>
                <li>Each address, amount and time is public on BNB Chain.</li>
                <li>NEAR&rsquo;s public records can link the people on this list to each other.</li>
                <li>The swap service, NEAR Intents, sees their addresses and your internet address.</li>
                <li>Your wallet, its balance and the names you typed are in none of the payments.</li>
              </ul>
            </section>
          </div>
          <Till title="What it costs">
            <Cost list={list} unfinished={0} price={now} waiting={!now && !badPrice} error={badPrice} />
            {purse ? <Balance purse={purse} need={now?.zats ?? null} busy={!!doing} onRead={short && hiding ? undefined : refresh} /> : null}
            {!purse && noir === "missing" ? <p>Paying needs Noir Wallet, a private ZEC wallet for Chrome on a computer. Install it, then reload this page. Your list stays.</p> : null}
            {status}
            {badPrice ? <Amber onClick={() => setAsks((n) => n + 1)} busy={!!doing}>Get the price again</Amber>
              : !purse ? (noir === "missing" ? <><a className="keycap keycap-lamp" href="https://zknoir.com" target="_blank" rel="noreferrer">Get Noir Wallet<span className="sr-only">, opens a new tab</span></a><Link href="/replay" className="textlink">Watch a real payment first</Link></> : <Amber onClick={connect} busy={!!doing}>Connect Noir Wallet</Amber>)
              : short && hiding ? <Amber onClick={refresh} busy={!!doing}>Read the balance again</Amber>
              : short ? (purse.publicZats >= SHIELD_MIN ? <Amber onClick={shield} busy={!!doing}>{`Make ${showZec(purse.publicZats)} ZEC private`}</Amber> : null)
              : <Amber onClick={pay} busy={!!doing || !now}>Approve in Noir</Amber>}
            {short && purse!.publicZats < SHIELD_MIN ? <p>Add ZEC to Noir and make it private, then read the balance again.</p> : null}
            <p className="hush">Noir shows the exact ZEC before you approve.</p>
          </Till>
        </>
      ) : run ? (
        <>
          <Till title={run.closedAt ? (paid === run.people.length ? "All done" : "Closed") : "Where the money is"}>
            {run.closedAt && paid === run.people.length ? <Total run={run} /> : <Progress run={run} paid={paid} />}
            {elsewhere && !doing ? <p>This list is being paid in another tab. Keep that one open.</p> : null}
            {status}
            {run.closedAt ? <>
                <p>{left && left.usdt > 0n && left.usdt < RETURN_MIN.usdt ? `${show(left.usdt, USDT_DECIMALS, 4)} USDT was too little to send back. ` : ""}The throwaway key is deleted.</p>
                <Amber onClick={fresh} busy={!!doing}>Pay another list</Amber>
              </>
              : run.fund?.state === "approving" ? (doing ? null : <Uncertain fund={run.fund} onClear={clear} />)
              : failed.length && !going ? <>
                  <Amber onClick={again} busy={!!doing}>{failed.length === 1 ? `Try ${failed[0]!.name || "that payment"} again` : `Try these ${failed.length} again`}</Amber>
                  {back ? <Press className="textlink" onClick={purse ? bringBack : connect} busy={!!doing}>{purse ? `Send ${back} back to me instead` : "Connect Noir to get it back instead"}</Press> : null}
                </>
              : back ? <>
                  <p>{back} is still in the throwaway account. It can go to your private Zcash address, less 0.00032 ZEC for the network. The swap service&rsquo;s record of that return shows your private address.</p>
                  <Amber onClick={purse ? bringBack : connect} busy={!!doing}>{purse ? "Send it back to me" : "Connect Noir to get it back"}</Amber>
                </>
              : run.fund?.state === "refunded" && left ? <>
                  <p>Nothing has reached the throwaway account yet.</p>
                  <Amber onClick={() => setSpin((n) => n + 1)} busy={!!doing}>Look again</Amber>
                  <Clear fund={run.fund} asking={!!doing} onClear={clear} />
                </>
              : null}
            {paid && !going ? <button type="button" className="textlink" onClick={receipts}>Save the receipts (.csv)</button> : null}
          </Till>
          <div className="work">
            <section className="counter on-steel" data-shut={shut || undefined} aria-label={`Payments, ${paid} of ${run.people.length} paid`}>
              <div className="frame"><div className="mouth"><div className="slats" aria-hidden="true" />
                {shut ? <Plate run={run} /> : null}
                <ol className="packets" data-many={run.people.length > 9 || undefined}>{run.people.map((p, i) => <Packet key={p.id} p={p} n={i + 1} over={!!run.closedAt || run.fund?.state === "refunded"} />)}</ol>
              </div></div>
            </section>
          </div>
        </>
      ) : null}
      </div></div>

      <div className="ledge on-steel"><div className="page"><p>{!run ? (step === "list" ? <>Paying needs Noir Wallet, in Chrome on a computer. <Link href="/replay" className="textlink">Watch a real payment instead</Link></> : "Payhatch has not been audited, so start small.") : `${run.people.length > 1 ? "The names stay" : "The name stays"} with you. Everything on an envelope is public.`}</p></div></div>
      {stage === "list" ? <div className="floor on-steel"><div className="page"><label className="textlink open-ticket">Open a recovery ticket<input type="file" accept="application/json,.json" onChange={(e) => { void openFile(e.target.files?.[0]); e.target.value = ""; }} /></label></div></div>
        : run && !run.closedAt && run.fund?.state !== "quoted" ? <div className="floor"><div className="page"><Ticket id={run.id} onSave={keepFile} /></div></div>
        : run && paid ? <div className="floor on-steel"><div className="page"><Outside many={run.people.length > 1} /></div></div>
        : null}
    </div>
  );
}

/** The next step. One at a time, always amber. */
function Amber(p: React.ComponentProps<typeof Press>) {
  return <Press className="keycap keycap-lamp" {...p} />;
}
/** Noir hasn't answered. Money may be on its way, so this never offers to pay again. */
function Uncertain({ fund, onClear }: { fund: R.Funding; onClear(): void }) {
  return <><p><b>Don&rsquo;t pay this list again.</b> Look at Activity in Noir. If the payment is there, leave this page open and it carries on by itself.</p><Clear fund={fund} asking={false} onClear={onClear} /></>;
}
function Clear({ fund, asking, onClear }: { fund: R.Funding; asking: boolean; onClear(): void }) {
  const at = R.clearableAt(fund), [open, setOpen] = useState(() => Date.now() >= at);
  useEffect(() => { if (open) return; const t = setTimeout(() => setOpen(true), Math.max(0, at - Date.now())); return () => clearTimeout(t); }, [open, at]);
  return open ? <Press className="textlink" onClick={onClear} busy={asking}>No payment in Noir? Clear this list</Press>
    : <p className="hush">If nothing is there, you can clear this list at {clockTime(at)}. Until then your ZEC could still arrive.</p>;
}

async function estimate(list: Person[], key: string): Promise<Price> {
  const fee = await R.readFee(service, NOBODY, list[0]!.address, Date.now()), fees = fee * BigInt(list.length), units = totalUnits(list);
  const q = await service.quote({ ...fundAsk(NOBODY, units + fees), dry: true });
  return { units, fees, zats: BigInt(q.quote.amountIn), usd: Number(q.quote.amountInUsd), key, at: Date.now() };
}
function download(name: string, type: string, text: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
/** The one message of the moment: what is true now, and what happens next. */
function telling(r: R.Run, paid: number, failed: number, asking: boolean, back: string): { title: string; text: string } {
  const n = r.people.length, s = r.fund?.state;
  if (paid === n) return { title: n === 1 ? "They’re paid" : "Everyone is paid", text: "Each envelope links to its public record on BNB Chain." };
  if (r.closedAt) return { title: "This list is closed", text: paid ? `${paid} of ${n} were paid. The rest came back to you.` : "Nobody was paid. The money came back to you." };
  if (s === "approving") return asking ? { title: "Approve it in Noir", text: "Noir has opened with one payment for the whole list." } : { title: "Checking if your ZEC left", text: "Noir didn’t answer, so Payhatch is asking the swap service." };
  if (s === "refunded") return { title: "The swap didn’t go through", text: back ? "Nobody was paid. Your ZEC came back to the throwaway account, and you can have it back." : "Nobody was paid." };
  if (s === "sent") return { title: "Your ZEC is on its way", text: "It usually takes 2 to 3 minutes to become USDT. Then everyone is paid without another approval." };
  if (failed && paid + failed === n) return { title: `${people(failed)} ${failed === 1 ? "isn’t" : "aren’t"} paid yet`, text: "Their money is safe in the throwaway account. Trying again can’t pay anyone twice." };
  return { title: `Paying ${people(n)}`, text: "Each payment goes out on its own. Keep this page open until they land." };
}
