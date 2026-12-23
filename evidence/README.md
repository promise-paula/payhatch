# Evidence

Payhatch claims that one approval of shielded ZEC paid three accounts exact USDT, and that no public record leads back to the payer. This folder checks that without using the Payhatch website.

```bash
pnpm install
pnpm verify           # reads BNB Chain, NEAR, the swap service and Zcash now
pnpm verify --saved   # reads the copies in records/, with no network
```

It runs ten checks and stops with an error if any of them fails. Together they join the whole path: the Zcash transaction pays an address, the swap service says what that address bought and for which account, and that same account asked for the three payments. The claims it checks are in [`src/lib/proof.json`](../src/lib/proof.json), which is also what the website shows.

| File | What it is |
|---|---|
| `records/bnb-1.json` to `bnb-3.json` | The full BNB Chain receipt of each payment |
| `records/near-1.json` to `near-3.json` | The event logs of each payment on NEAR. The call arguments are left out to keep the files readable. The live check reads the whole record |
| `records/swap.json` | The swap service's record: the ZEC that came in, the USDT it became, and the account that got it. Prices and internal IDs are left out |
| `records/zcash.json` | The full Zcash transaction, as raw bytes |

The copies were saved from public servers on 23 December 2026. They are here so the proof still works if an explorer is down.

## What this doesn't prove

- The link between the ZEC and the USDT rests on the swap service's own record. The amounts and addresses in it match both blockchains.
- That the three accounts belong to different people. They don't: they are our own test accounts.
- That a payer can never be guessed. Someone who already knows when you paid, or how much, could still connect it to you.
