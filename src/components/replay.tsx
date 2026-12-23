"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import proof from "@/lib/proof.json";
import { END, runAt, SPEED, START } from "@/lib/replay";
import { Packet } from "./packet";
import { Press } from "./press";
import { Outside, Plate, Progress, Till, Total } from "./till";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });

/** The real group payment on the pay screen's own parts, so it can be seen without a wallet. */
export function Replay({ children }: { children: React.ReactNode }) {
  const [now, setNow] = useState<number | null>(null); // the moment being shown; null until it is played
  const [playing, setPlaying] = useState(false);
  const next = useRef<HTMLParagraphElement>(null), moved = useRef(false), counter = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!playing) return;
    const from = performance.now();
    const t = setInterval(() => {
      const at = Math.min(END, START + (performance.now() - from) * SPEED);
      setNow(at); if (at >= END) setPlaying(false);
    }, 1000 / SPEED);
    return () => clearInterval(t);
  }, [playing]);

  const run = runAt(now ?? START, now !== null), state = run.fund!.state, over = !!run.closedAt;
  const paid = run.people.filter((p) => p.state === "paid").length, n = run.people.length, shut = state === "approving" || state === "sent";
  const play = () => {
    moved.current = true; setNow(START); setPlaying(true);
    // On a phone the envelopes are below the button, so bring them into view.
    if ((counter.current?.getBoundingClientRect().bottom ?? 0) > window.innerHeight) counter.current?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const skip = () => { setPlaying(false); setNow(END); };
  // The button that was used goes away at the end, so the keyboard lands on the result.
  useEffect(() => { if (over && moved.current && document.activeElement === document.body) next.current?.focus({ preventScroll: true }); }, [over]);
  const said = now === null ? "" : over ? "Everyone is paid." : state === "sent" ? "The ZEC is on its way." : paid ? `${paid} of ${n} paid.` : `The USDT arrived. Paying ${n} people.`;

  return (
    <div className="stage desk replay" data-stage="run">
      <p className="sr-only" aria-live="polite">{said}</p>
      <div className="wall"><div className="page stand">
        <header>{children}</header>
        <Till title={over ? "All done" : "Where the money is"}>
          {over ? <Total run={run} /> : <Progress run={run} paid={paid} />}
          <p className="pace"><b>{now === null ? "Not started" : `${clock.format(now)} UTC`}</b><span>{SPEED} times faster than it happened</span></p>
          {over ? <><Link href="/find" className="keycap keycap-lamp">Try to find who paid</Link><button type="button" className="textlink" onClick={play}>Play it again</button></>
            : now === null ? <Press className="keycap keycap-lamp" onClick={play}>Play the real payment</Press>
            : <button type="button" className="textlink" onClick={skip}>Skip to the end</button>}
        </Till>
        <div className="work">
          <section ref={counter} className="counter on-steel" data-shut={shut || undefined} aria-label={`Payments, ${paid} of ${n} paid`}>
            <div className="frame"><div className="mouth"><div className="slats" aria-hidden="true" />
              {shut ? <Plate run={run} now={now ?? undefined} /> : null}
              <ol className="packets">{run.people.map((p, i) => <Packet key={p.id} p={p} n={i + 1} over={over} local={false} />)}</ol>
            </div></div>
          </section>
        </div>
      </div></div>
      <div className="ledge on-steel"><div className="page"><p ref={next} tabIndex={-1}>{over ? `One approval paid ${n} people in ${proof.approval.took}. Each envelope links to its public record.` : "The approval time comes from our screen. Every other time comes from public records."}</p></div></div>
      {over ? <div className="floor on-steel"><div className="page"><Outside many /></div></div> : null}
    </div>
  );
}
