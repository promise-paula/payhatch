import type { Run } from "./run.ts";
const KEY = "payhatch-run", DRAFT = "payhatch-list";
/** Throws if the browser can't keep it, so nothing is sent that couldn't be recovered. */
export function saveRun(run: Run) {
  const text = JSON.stringify(run);
  localStorage.setItem(KEY, text);
  if (localStorage.getItem(KEY) !== text) throw new Error("This browser isn't saving data. Nothing was sent. Try a normal window, not a private one.");
}
export function readRun(text = localStorage.getItem(KEY)): Run | null {
  if (!text) return null;
  try {
    const r = JSON.parse(text) as Run;
    const good = r.version === 1 && /^[0-9a-f]{64}$/.test(r.account?.id ?? "") && Array.isArray(r.people) && r.people.every((p) => /^0x[0-9a-fA-F]{40}$/.test(p.address) && /^\d+$/.test(p.units));
    return good ? r : null;
  } catch { return null; }
}
export const forgetRun = () => localStorage.removeItem(KEY);
export const saveDraft = (t: string) => { try { sessionStorage.setItem(DRAFT, t); } catch { /* only a convenience */ } };
export const readDraft = () => { try { return sessionStorage.getItem(DRAFT) ?? ""; } catch { return ""; } };
