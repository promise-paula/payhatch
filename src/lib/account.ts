// The throwaway account. One is made for each run, holds that run's USDT for about a minute,
// signs one transfer per person, and is then wiped. It never touches the payer's wallet.
import { ed25519 } from "@noble/curves/ed25519.js";
import { base58, hex } from "@scure/base";

export interface Account { id: string; secret: string }
export interface Unsigned { standard: string; payload: string }
export interface Signed extends Unsigned { public_key: string; signature: string }

export function newAccount(): Account {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  return { id: hex.encode(ed25519.getPublicKey(secret)), secret: hex.encode(secret) };
}

export interface Transfer { account: string; to: string; token: string; units: string }

/** The swap service writes the message we sign. Refuse it unless it is exactly the one transfer we asked for. */
export function transferProblem(u: Unsigned, want: Transfer): string | null {
  if (u.standard !== "raw_ed25519") return "The swap service asked for an unknown kind of signature.";
  let m: { signer_id?: unknown; verifying_contract?: unknown; intents?: unknown };
  try { m = JSON.parse(u.payload); } catch { return "The swap service sent a message that can't be read."; }
  if (m.verifying_contract !== "intents.near" || m.signer_id !== want.account) return "The message is for a different account.";
  if (!Array.isArray(m.intents) || m.intents.length !== 1) return "The message does more than one thing.";
  const t = m.intents[0] as { intent?: unknown; receiver_id?: unknown; tokens?: Record<string, unknown> };
  const allowed = new Set(["intent", "receiver_id", "tokens", "memo"]);
  if (t.intent !== "transfer" || Object.keys(t).some((k) => !allowed.has(k))) return "The message is not a plain transfer.";
  if (t.receiver_id !== want.to) return "The message pays a different account.";
  const tokens = Object.entries(t.tokens ?? {});
  if (tokens.length !== 1 || tokens[0]![0] !== want.token || tokens[0]![1] !== want.units) return "The message moves a different amount.";
  return null;
}

export function sign(u: Unsigned, account: Account): Signed {
  const secret = hex.decode(account.secret);
  return {
    standard: u.standard, payload: u.payload,
    public_key: `ed25519:${base58.encode(ed25519.getPublicKey(secret))}`,
    signature: `ed25519:${base58.encode(ed25519.sign(new TextEncoder().encode(u.payload), secret))}`,
  };
}
