import { keccak_256 } from "@noble/hashes/sha3.js";
import { usdt } from "./money.ts";

export interface Person {
  name: string;
  address: string;
  /** USDT, 18 decimals, as a decimal string so it survives JSON. */
  units: string;
}
export interface Line {
  line: number;
  text: string;
  person?: Person;
  problem?: string;
}
/** One Noir approval pays at most this many. Keeps a run short enough to watch to the end. */
export const MAX_PEOPLE = 25;

export function checksum(address: string): string {
  const low = address.slice(2).toLowerCase();
  const hash = keccak_256(new TextEncoder().encode(low));
  return `0x${[...low].map((c, i) => (((hash[i >> 1]! >> (i % 2 ? 0 : 4)) & 15) > 7 ? c.toUpperCase() : c)).join("")}`;
}

export function addressProblem(a: string): string | null {
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return "The address should start with 0x and have 42 characters.";
  if (/^0x0{40}$/.test(a)) return "That is the empty address. Money sent there is gone.";
  const body = a.slice(2);
  const mixed = /[a-f]/.test(body) && /[A-F]/.test(body);
  if (mixed && checksum(a) !== a) return "This address has a typo. Copy it again.";
  return null;
}

/** Reads "Ada, 0x…, 25", "0x… 25", or rows pasted from a spreadsheet. */
export function readPeople(text: string): Line[] {
  const seen = new Map<string, number>();
  const out: Line[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const line = i + 1;
    const bad = (problem: string) => out.push({ line, text: raw, problem });
    const address = /\b0x[0-9a-zA-Z]+/.exec(raw)?.[0];
    if (!address) return bad("Add their BNB Chain address.");
    const wrong = addressProblem(address);
    if (wrong) return bad(wrong);
    const at = raw.indexOf(address);
    const before = raw.slice(0, at), after = raw.slice(at + address.length);
    const number = /(?:^|[\s,;])\$?(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(?:usdt)?\s*$/i;
    let amount = number.exec(after), name = before;
    if (!amount) { amount = number.exec(before.replace(/[\s,;]+$/, "")); if (amount) name = before.slice(0, amount.index); }
    if (!amount) return bad("Add an amount in USDT.");
    // "25,50" could mean 25.50 or 2,550. Only accept commas that group thousands.
    const digits = amount[1]!;
    if (digits.includes(",") && !/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(digits)) return bad("Write the amount with a point, like 25.50.");
    const units = usdt(digits.replace(/,/g, "").replace(/^\./, "0."));
    if (units === null) return bad("Use at most 6 decimal places.");
    if (units < 10n ** 16n) return bad("The smallest payment is 0.01 USDT.");
    const key = address.toLowerCase(), earlier = seen.get(key);
    if (earlier) return bad(`Same address as line ${earlier}. Combine them into one line.`);
    seen.set(key, line);
    out.push({ line, text: raw, person: { name: name.replace(/^[\s,;"']+|[\s,;"']+$/g, "").slice(0, 40), address: checksum(address), units: units.toString() } });
  });
  return out;
}
export const totalUnits = (people: { units: string }[]) => people.reduce((n, p) => n + BigInt(p.units), 0n);
