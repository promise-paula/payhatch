/** What a throwaway account holds, read from the public NEAR contract. */
export async function readBalance(account: string, coin: string): Promise<bigint> {
  const args = btoa(JSON.stringify({ account_id: account, token_id: coin }));
  let last: unknown;
  for (const url of ["https://free.rpc.fastnear.com", "https://rpc.mainnet.near.org"]) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "query", params: { request_type: "call_function", finality: "final", account_id: "intents.near", method_name: "mt_balance_of", args_base64: args } }), signal: AbortSignal.timeout(12_000) });
      const j = (await r.json()) as { result?: { result?: number[] } };
      if (j.result?.result) return BigInt(JSON.parse(String.fromCharCode(...j.result.result)) as string);
    } catch (e) { last = e; }
  }
  throw last ?? new Error("Couldn't read what is left in the account.");
}
