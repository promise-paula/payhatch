// Exact money. Amounts are whole numbers of the smallest unit, never floats.
const pow = (d: number) => 10n ** BigInt(d);

export function toUnits(text: string, decimals: number, maxPlaces = decimals): bigint | null {
  const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(text.trim());
  if (!m || (m[2]?.length ?? 0) > maxPlaces) return null;
  return BigInt(m[1]!) * pow(decimals) + BigInt((m[2] ?? "").padEnd(decimals, "0") || "0");
}

export function fromUnits(units: bigint, decimals: number): string {
  const s = units.toString().padStart(decimals + 1, "0");
  const frac = s.slice(-decimals).replace(/0+$/, "");
  return frac ? `${s.slice(0, -decimals)}.${frac}` : s.slice(0, -decimals);
}

export const USDT_DECIMALS = 18;
export const ZEC_DECIMALS = 8;
/** What a person types: at most cents-and-a-bit, so nobody is paid a surprising fraction. */
export const usdt = (text: string) => toUnits(text, USDT_DECIMALS, 6);
export const zats = (text: string) => toUnits(text, ZEC_DECIMALS);

/** "1,250.5" for reading. Rounds down to the given places, so a figure is never flattering. */
export function show(units: bigint, decimals: number, places = 2): string {
  const [whole, frac = ""] = fromUnits(units, decimals).split(".");
  const cut = frac.slice(0, places).replace(/0+$/, "");
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return cut ? `${grouped}.${cut.padEnd(Math.min(2, places), "0")}` : grouped;
}
export const showUsdt = (u: bigint, places = 6) => show(u, USDT_DECIMALS, places);
export const showZec = (u: bigint) => fromUnits(u, ZEC_DECIMALS);
