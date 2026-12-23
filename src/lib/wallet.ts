import type { NoirZcashWalletAdapter } from "@rhea-finance/zcash-wallet-adapter/noir-wallet";
import { fromUnits, zats, ZEC_DECIMALS } from "./money.ts";
import { isShielded } from "./swap.ts";

export interface Purse { shielded: string; publicZats: bigint; privateZats: bigint; readyZats: bigint }
let adapter: Promise<NoirZcashWalletAdapter> | null = null;
const noir = () => (adapter ??= import("@rhea-finance/zcash-wallet-adapter/noir-wallet").then((m) => new m.NoirZcashWalletAdapter({ network: "mainnet" })));
const amount = (s?: string) => zats(s ?? "0") ?? 0n;

export const installed = async () => (await noir()).detect();
async function purse(shielded: string | undefined): Promise<Purse> {
  if (!shielded || !isShielded(shielded)) throw new Error("Noir Wallet didn't share a private address. Open Noir, check it's on a Zcash account, and connect again.");
  const b = await (await noir()).getBalance();
  return { shielded, publicZats: amount(b.transparent), privateZats: amount(b.shielded), readyZats: amount(b.available ?? b.shielded) };
}
export async function connect(): Promise<Purse> { return purse((await (await noir()).connect()).shielded); }
/** Reads an existing connection without opening a window. */
export async function reconnect(): Promise<Purse | null> {
  const n = await noir();
  if (!(await n.detect())) return null;
  const c = await n.getAccounts();
  return c ? purse(c.shielded) : null;
}
export async function room(to: string): Promise<{ most: bigint; fee?: string }> {
  const m = await (await noir()).getMaxTransfer({ to, fundingSource: "shielded" });
  return { most: amount(m.maxAmount), fee: m.fee };
}
export async function sendPrivate(to: string, z: bigint): Promise<string> {
  return (await noir()).signAndSendTransaction({ to, amount: fromUnits(z, ZEC_DECIMALS), fundingSource: "shielded" });
}
export const makePrivate = async () => (await noir()).shieldFunds();
/** True only when the person said no. Anything else might have been sent. */
export const saidNo = (e: unknown) => (e as { code?: unknown } | null)?.code === "USER_REJECTED";
