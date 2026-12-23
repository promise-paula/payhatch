# Evidence

Payhatch claims that one approval of shielded ZEC paid three accounts exact USDT, and that no public record leads back to the payer. This folder checks that without using the Payhatch website.

```bash
pnpm install
pnpm verify           # reads BNB Chain, NEAR and Zcash now, from public servers
pnpm verify --saved   # reads the copies in records/, with no network
```

It runs eight checks and stops with an error if any of them fails. The claims it checks are in [`src/lib/proof.json`](../src/lib/proof.json), which is also what the website shows.

| File | What it is |
|---|---|
| `records/bnb-1.json` to `bnb-3.json` | The full BNB Chain receipt of each payment |
| `records/near-1.json` to `near-3.json` | The event logs of each payment on NEAR. The call arguments are left out to keep the files readable. The live check reads the whole record |
| `records/zcash.json` | The full Zcash transaction, as raw bytes |

The copies were saved from public servers on 23 December 2026. They are here so the proof still works if an explorer is down.

## What this doesn't prove

- That the three accounts belong to different people. They don't: they are our own test accounts.
- That a payer can never be guessed. Someone who already knows when you paid, or how much, could still connect it to you.
