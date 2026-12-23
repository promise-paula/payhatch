import proof from "@/lib/proof.json";
import { fetchSwap, readBnb, readNear, readSwap, readZcash } from "@/lib/trace";

// Only the published payouts can be traced, so this can't be used to look anyone else up.
export async function GET(request: Request) {
  const url = new URL(request.url), p = proof.payouts.find((x) => x.id === url.searchParams.get("payment"));
  if (!p) return Response.json({ message: "No such payment." }, { status: 404 });
  const step = url.searchParams.get("record");
  try {
    const record = step === "bnb" ? await readBnb(p.bnb, p.to) : step === "near" ? await readNear(p, proof.payouts) : step === "swap" ? readSwap(await fetchSwap(proof.approval.deposit)) : step === "zcash" ? await readZcash(proof.approval.zcash) : null;
    if (!record) return Response.json({ message: "No such record." }, { status: 404 });
    return Response.json({ record, readAt: new Date().toISOString() }, { headers: { "cache-control": "public, max-age=0, s-maxage=30" } });
  } catch {
    return Response.json({ message: "This public server didn't answer." }, { status: 502 });
  }
}
