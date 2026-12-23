// The list as typed: one row per person. Each field is read on its own, so digits in a name can
// never be taken for an amount.
import { addressProblem, readPeople, type Person } from "./people.ts";

export interface Row { name: string; address: string; amount: string }
export interface Checked { blank: boolean; person?: Person; address?: string; amount?: string }

const NUMBER = String.raw`\$?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:\s*usdt)?`;
const isNumber = new RegExp(`^${NUMBER}$`, "i"), numberLast = new RegExp(String.raw`^(.*?)[\s,;]+(${NUMBER})$`, "i");
// Spaces, separators and quotes around a value, and the invisible characters web pages add to copied text.
const trim = (s: string) => s.replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/^[\s,;"]+|[\s,;"]+$/g, "");
const one = (s: string) => s.replace(/[\t\r\n]+/g, " ");

export const EMPTY: Row = { name: "", address: "", amount: "" };
export const isBlank = (r: Row) => !trim(r.name) && !trim(r.address) && !trim(r.amount);

export function checkRows(rows: Row[]): Checked[] {
  const seen = new Map<string, number>();
  return rows.map((r, i) => {
    if (isBlank(r)) return { blank: true };
    const out: Checked = { blank: false }, address = trim(r.address), amount = trim(r.amount);
    const wrong = address ? addressProblem(address) : "Add their BNB Chain address.";
    const earlier = seen.get(address.toLowerCase());
    if (wrong) out.address = wrong;
    else if (earlier) out.address = `Same address as person ${earlier}. Combine them into one.`;
    else seen.set(address.toLowerCase(), i + 1);
    // The amount is checked against a known good address, so its message never depends on the other field.
    const read = isNumber.test(amount) ? readPeople(`${wrong ? "0x" + "1".repeat(40) : address}, ${amount}`)[0]! : null;
    if (!amount) out.amount = "Add an amount in USDT.";
    else if (!read) out.amount = "Write the amount as a number, like 25.50.";
    else if (read.problem) out.amount = read.problem;
    if (!out.address && !out.amount) out.person = { ...read!.person!, name: trim(one(r.name)).slice(0, 40) };
    return out;
  });
}

/** Turns pasted lines into rows. Anything it can't place stays visible in a field, to be corrected. */
export function splitLines(text: string): Row[] {
  const out: Row[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!trim(line)) continue;
    const found = /(?<![0-9a-zA-Z])0x[0-9a-zA-Z]+/.exec(line);
    if (found) {
      const before = line.slice(0, found.index), after = line.slice(found.index + found[0].length);
      const row: Row = { name: trim(one(before)), address: found[0], amount: "" };
      const cells = after.split("\t").map(trim).filter(Boolean);
      if (line.includes("\t") && cells.length) {
        const at = Math.max(0, cells.findIndex((c) => isNumber.test(c)));
        row.amount = cells[at]!;
        if (!row.name && at > 0) row.name = cells.slice(0, at).join(" ");
      } else if (trim(after)) {
        const both = row.name ? null : numberLast.exec(trim(after));
        if (both && /\p{L}/u.test(both[1]!)) { row.name = trim(both[1]!); row.amount = both[2]!; } else row.amount = trim(after);
      } else {
        const both = numberLast.exec(row.name);
        if (both) { row.name = trim(both[1]!); row.amount = both[2]!; } else if (isNumber.test(row.name)) { row.amount = row.name; row.name = ""; }
      }
      out.push(row); continue;
    }
    if (!out.length && !/\d/.test(line)) continue; // a heading row
    const cells = line.split(line.includes("\t") ? "\t" : /[,;]/).map(trim);
    if (cells.length === 3) out.push({ name: cells[0]!, address: cells[1]!, amount: cells[2]! });
    else {
      const both = numberLast.exec(trim(one(line)));
      out.push(both ? { name: trim(both[1]!), address: "", amount: both[2]! } : { ...EMPTY, name: trim(one(line)) });
    }
  }
  return out;
}

export const toDraft = (rows: Row[]) => rows.filter((r) => !isBlank(r)).map((r) => [r.name, r.address, r.amount].map(one).join("\t")).join("\n");
export const fromDraft = (text: string): Row[] =>
  text.split("\n").filter((l) => l.trim()).flatMap((l) => { const c = l.split("\t"); return c.length === 3 ? [{ name: c[0]!, address: c[1]!, amount: c[2]! }] : splitLines(l); });

/** Receipts for a spreadsheet. A leading apostrophe stops a name from running as a formula. */
export function toCsv(rows: string[][]): string {
  const cell = (s: string) => { const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
