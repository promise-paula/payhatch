import { showUsdt } from "@/lib/money";
import type { Payment } from "@/lib/run";

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const bscTx = (tx: string) => `https://bscscan.com/tx/${tx}`;
const time = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
export const when = (iso: string) => `${time.format(new Date(iso))} UTC`;
const here = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Flap() {
  return <svg className="flap" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H100L56 28Q50 32 44 28Z" fill="oklch(0.94 0.024 88)" stroke="oklch(0.72 0.04 85)" strokeWidth="1" vectorEffect="non-scaling-stroke" /></svg>;
}
/** `local` shows the reader's own clock; use it only for what is drawn in their browser. */
export function Paid({ tx, at, local }: { tx?: string; at?: string; local?: boolean }) {
  return (
    <p className="receipt"><span className="stamp">Paid</span>
      {tx ? <a className="textlink" href={bscTx(tx)} target="_blank" rel="noreferrer">{at ? <time dateTime={at}>{local ? here.format(new Date(at)) : when(at)}</time> : "See the record"}<span className="sr-only">, see it on BscScan, opens a new tab</span></a> : null}
    </p>
  );
}

const WORD = { waiting: "Waiting", sending: "On its way", failed: "Not paid" };
/** One person on the counter. The name stays on the dark side: nobody outside sees it. */
export function Packet({ p, n, over, local = true }: { p: Payment; n: number; over: boolean; local?: boolean }) {
  const sum = showUsdt(BigInt(p.units));
  return (
    <li className="place" data-state={p.state}>
      <h3>{p.name || `Person ${n}`}</h3>
      <div className="envelope">
        {p.state === "waiting" ? null : <Flap />}
        <div className="window"><p className="sum" style={{ "--len": Math.max(sum.length, 4) } as React.CSSProperties}>{sum} <small>USDT</small></p></div>
        <dl><div><dt>To</dt><dd title={p.address}>{shortAddress(p.address)}</dd></div></dl>
        {p.state === "paid" ? <Paid tx={p.tx} at={p.paidAt} local={local} /> : <p className="receipt"><b>{over && p.state === "waiting" ? "Not sent" : WORD[p.state]}</b></p>}
        {p.problem ? <p className="fine reason">{p.problem}</p> : null}
      </div>
    </li>
  );
}
