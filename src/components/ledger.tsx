"use client";
import { useEffect, useRef, useState } from "react";
import { showUsdt, USDT_DECIMALS, show } from "@/lib/money";
import { MAX_PEOPLE, totalUnits, type Person } from "@/lib/people";
import { EMPTY, isBlank, splitLines, type Checked, type Row } from "@/lib/rows";

export type Line = Row & { id: number };
export type Seen = Record<number, { address?: boolean; amount?: boolean }>;
const MOST_LINES = 200;
let last = 0;
export const newLine = (r: Row = EMPTY): Line => ({ ...r, id: ++last });
/** Always leaves somewhere to write. */
export const pad = (lines: Line[]) => (lines.length >= 3 ? lines : [...lines, ...Array.from({ length: 3 - lines.length }, () => newLine())]);
export const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
export const fieldId = (id: number, f: keyof Row) => `${f}-${id}`;

export function Ledger({ lines, checked, seen, onLines, onSeen, onReview, say }: {
  lines: Line[]; checked: Checked[]; seen: Seen; onLines(l: Line[]): void; onSeen(s: Seen): void; onReview(): void; say(text: string): void;
}) {
  const [pasting, setPasting] = useState(false);
  const [gone, setGone] = useState<{ line: Line; at: number } | null>(null);
  const goTo = useRef("");
  useEffect(() => { if (goTo.current) { document.getElementById(goTo.current)?.focus(); goTo.current = ""; } });

  const list = checked.flatMap((c) => (c.person ? [c.person] : []));
  const written = checked.filter((c) => !c.blank).length;

  const edit = (id: number, f: keyof Row, value: string) => {
    onLines(lines.map((l) => (l.id === id ? { ...l, [f]: value } : l)));
    if (f !== "name" && seen[id]?.[f]) onSeen({ ...seen, [id]: { ...seen[id], [f]: false } });
  };
  const add = () => { const l = newLine(); goTo.current = fieldId(l.id, "name"); onLines([...lines, l]); };
  const remove = (at: number) => {
    const line = lines[at]!, rest = pad(lines.filter((_, i) => i !== at));
    setGone(isBlank(line) ? null : { line, at }); goTo.current = fieldId(rest[Math.min(at, rest.length - 1)]!.id, "name"); onLines(rest);
    if (!isBlank(line)) say(`${line.name || `Person ${at + 1}`} removed.`);
  };
  const undo = () => { if (!gone) return; const next = [...lines]; next.splice(gone.at, 0, gone.line); goTo.current = fieldId(gone.line.id, "name"); onLines(next); setGone(null); };
  const place = (text: string, at: number) => {
    const all = splitLines(text), fresh = all.slice(0, MOST_LINES).map(newLine);
    if (!fresh.length) return false;
    const kept = (l: Line) => !isBlank(l), next = [...lines.slice(0, at).filter(kept), ...fresh, ...lines.slice(at).filter(kept)];
    onSeen({ ...seen, ...Object.fromEntries(fresh.map((l) => [l.id, { address: true, amount: true }])) });
    onLines(pad(next)); setGone(null);
    say(`${people(fresh.length)} added.${all.length > fresh.length ? ` The other ${all.length - fresh.length} lines were left out.` : ""}`);
    return true;
  };
  const onPaste = (e: React.ClipboardEvent, at: number) => {
    const text = e.clipboardData.getData("text/plain"), found = splitLines(text), row = found[0];
    // One value goes into the field as usual. Whole lines become people.
    if (!row || (found.length === 1 && !(row.address && (row.name || row.amount)))) return;
    e.preventDefault(); place(text, isBlank(lines[at]!) ? at : at + 1);
  };
  const onKey = (e: React.KeyboardEvent, at: number, f: keyof Row) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    if (f !== "amount") return document.getElementById(fieldId(lines[at]!.id, f === "name" ? "address" : "amount"))?.focus();
    if (lines[at + 1]) document.getElementById(fieldId(lines[at + 1]!.id, "name"))?.focus(); else add();
  };
  // A problem shows when someone leaves the field, or leaves the row, never while they type.
  const onBlur = (e: React.FocusEvent<HTMLElement>, l: Line) => {
    if (isBlank(l)) return;
    const f = (e.target as HTMLInputElement).name as keyof Row, out = !e.currentTarget.contains(e.relatedTarget as Node | null);
    const now = { ...seen[l.id] };
    if (out) { now.address = true; now.amount = true; } else if (f !== "name" && l[f]) now[f] = true;
    if (now.address !== seen[l.id]?.address || now.amount !== seen[l.id]?.amount) {
      onSeen({ ...seen, [l.id]: now });
      const c = checked[lines.indexOf(l)], text = (f === "address" && c?.address) || (f === "amount" && c?.amount) || (out && (c?.address || c?.amount));
      if (text) say(`${l.name || `Person ${lines.indexOf(l) + 1}`}: ${text}`);
    }
  };
  const field = (l: Line, i: number, f: keyof Row, label: string, more: React.ComponentProps<"input">) => {
    const problem = f === "name" || !seen[l.id]?.[f] ? undefined : checked[i]?.[f], id = fieldId(l.id, f);
    return (
      <div className={`field field-${f}`}>
        <label htmlFor={id}>{label}<span className="sr-only">, person {i + 1}</span></label>
        <input id={id} name={f} value={l[f]} onChange={(e) => edit(l.id, f, e.target.value)} onPaste={(e) => onPaste(e, i)} onKeyDown={(e) => onKey(e, i, f)}
          autoComplete="off" autoCorrect="off" spellCheck={false} aria-invalid={!!problem} aria-describedby={problem ? `${id}-problem` : undefined} {...more} />
        {problem ? <p id={`${id}-problem`} className="problem">{problem}</p> : null}
      </div>
    );
  };

  return (
    <form id="ledger" className="ledger" onSubmit={(e) => { e.preventDefault(); onReview(); }} noValidate>
      <div className="heads" aria-hidden="true"><span>Name</span><span>BNB Chain address</span><span>USDT</span></div>
      <ol>
        {lines.map((l, i) => (
          <li key={l.id} onBlur={(e) => onBlur(e, l)}>
            <span className="no" aria-hidden="true">{i + 1}</span>
            {field(l, i, "name", "Name", { maxLength: 80, enterKeyHint: "next" })}
            {field(l, i, "address", "BNB Chain address", { placeholder: "0x…", autoCapitalize: "none", enterKeyHint: "next" })}
            {field(l, i, "amount", "USDT", { placeholder: "0.00", inputMode: "decimal", enterKeyHint: "next" })}
            <button type="button" className="drop" onClick={() => remove(i)}><span aria-hidden="true">×</span><span className="sr-only">Remove {l.name || `person ${i + 1}`}</span></button>
          </li>
        ))}
      </ol>
      <div className="under">
        <div className="tools">
          <button type="button" className="keycap keycap-paper" onClick={add}>Add a person</button>
          <button type="button" id="paste-toggle" className="textlink" aria-expanded={pasting} aria-controls="paste-box" onClick={() => { setPasting(!pasting); if (!pasting) goTo.current = "paste"; }}>Paste a list</button>
          {gone ? <button type="button" className="textlink" onClick={undo}>Undo remove{gone.line.name ? ` ${gone.line.name}` : ""}</button> : null}
        </div>
        <p className="sumline">{!written || written > MAX_PEOPLE ? null : <>{list.length < written ? `${list.length} of ${people(written)} ready` : people(written)}, <b>{showUsdt(totalUnits(list))} USDT</b></>}</p>
      </div>
      {written > MAX_PEOPLE ? <p id="too-many" tabIndex={-1} className="problem wide">Pay up to {MAX_PEOPLE} people at a time. This list has {written}, so remove {written - MAX_PEOPLE}.</p> : null}
      <div id="paste-box" className="paste" hidden={!pasting}>
        <label htmlFor="paste">Paste rows from a spreadsheet, or lines like: Ada, 0x…, 25</label>
        <textarea id="paste" rows={5} spellCheck={false} autoCapitalize="none" autoComplete="off" />
        <button type="button" className="keycap keycap-paper" onClick={() => { const box = document.getElementById("paste") as HTMLTextAreaElement; if (place(box.value, lines.length)) { box.value = ""; setPasting(false); goTo.current = "paste-toggle"; } else box.focus(); }}>Add these people</button>
      </div>
      <p className="fine limits">Up to {MAX_PEOPLE} people, at least 0.01 USDT each and about 0.73 USDT in all. Names stay in this browser.</p>
    </form>
  );
}

/** The list, read only, with every address whole. */
export function Written({ list }: { list: Person[] }) {
  return (
    <ol className="written">
      {list.map((p, i) => <li key={p.address}><span className="no" aria-hidden="true">{i + 1}</span><b>{p.name || `Person ${i + 1}`}</b><span className="code">{p.address}</span><span className="amt">{show(BigInt(p.units), USDT_DECIMALS, 6)} <small>USDT</small></span></li>)}
    </ol>
  );
}
