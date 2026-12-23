# Payhatch

**Pay a whole group in USDT. Nobody you pay can see your wallet.**

On BNB Chain, paying someone shows them your wallet: your balance, your history, and everyone else you pay. Payhatch pays them from a private ZEC balance instead. You write the list, approve one shielded ZEC payment in Noir Wallet, and each person receives the exact USDT on BNB Chain from a swap contract.

![A half-open steel hatch with three pay envelopes on the counter, each stamped Paid](src/app/opengraph-image.png)

## What has been proven, and what hasn't

| | Status |
|---|---|
| One approval of shielded ZEC pays three accounts exact USDT on BNB Chain | **Done with real money.** Links below |
| The payer can't be found in those payments' public records | **Checked on all three chains.** Repeat it on `/find` |
| Nobody is paid twice, even after a crash or a lost answer | **Tested** with a stand-in wallet and swap service |
| Leftover money goes back to the payer | **Tested the same way.** Not yet with real money |

On 23 December 2026, one approval in Noir Wallet sent [0.001547 shielded ZEC](https://blockchair.com/zcash/transaction/192ca4884ecefe0381201a6280e5848d4fedf8d42a21053a5cd1de6e29c1e4e3). The last payment was confirmed 2 min 44 s later. The three accounts are our own, made for this test:

| Received | Account | Records |
|---|---|---|
| exactly 0.30 USDT | `0x557c69624C22a0b8b59d393C4C4987320c74f72e` | [BNB Chain](https://bscscan.com/tx/0x9f7c783fe5151215efbf281bc1a0e4fbe670a412eb62efbf1e6f72fff5d4690c) · [NEAR](https://nearblocks.io/txns/FK6mmbxckneUaG5RpMygTCoDyatN1kC2mG3ZisktUAgS) |
| exactly 0.35 USDT | `0x6231dC357c8A7540FBfBDd918534527AEc47Eee1` | [BNB Chain](https://bscscan.com/tx/0xce38bd5066e7e2e25ae1f19abe0dabd4dbc007f2336d8e56891c3cb840dffc6c) · [NEAR](https://nearblocks.io/txns/2v8JnxdcxDsQ6pjzo7uuAJCPyELXefj2PYDUhiXbEhoq) |
| exactly 0.40 USDT | `0xb60B713AF9272869Ddf7b9711Ca4bA1978805Ac5` | [BNB Chain](https://bscscan.com/tx/0xfd60ff2d8343e1792e3a174788d8beda2bde7620668b4a44e5996bb16f6a7229) · [NEAR](https://nearblocks.io/txns/DSF86VofmG7VShNQruj6ta2EXkmJcJemhKMkyqucBhWf) |

## Run it

You need Node 26 and pnpm. There are no keys or settings to fill in.

```bash
pnpm install
pnpm test                  # no wallet, no network
pnpm build && pnpm start   # then open http://localhost:3000
```

With it running, follow the first of those payments back yourself. No wallet needed:

```bash
curl "http://localhost:3000/api/trace?payment=1&record=bnb"     # who sent the USDT
curl "http://localhost:3000/api/trace?payment=1&record=near"    # the throwaway account, and how many it paid
curl "http://localhost:3000/api/trace?payment=1&record=zcash"   # publicInputs: 0
```

To pay people, use Chrome on a computer with [Noir Wallet](https://zknoir.com) and some shielded ZEC. A list needs about 0.73 USDT in total. **This uses real money, so start small.**

## How a list gets paid

1. **List.** Names, addresses and amounts are checked as you type. The full cost in ZEC appears before any wallet is connected.
2. **One approval.** The browser makes a throwaway account for this list. Noir sends shielded ZEC to the swap, which delivers USDT to that account.
3. **Payouts.** The browser signs one exact transfer per person from the throwaway account, and each arrives on BNB Chain.
4. **Close.** Leftovers worth sending can go back to your private address. Then the throwaway key is deleted.

There is no Payhatch server holding money or keys. The run lives in your browser.

### Why it needs ZEC

The privacy comes from the first step. A shielded Zcash payment has no public sender, so there is nothing behind the payout to look up. Start from any public coin and the trail leads back to your wallet.

### Where the integrations are

| Integration | File |
|---|---|
| Noir Wallet: connect, read the balance, make ZEC private, send shielded | [`src/lib/wallet.ts`](src/lib/wallet.ts) |
| NEAR Intents 1Click: quotes, status, transfers, and every reason to refuse one | [`src/lib/swap.ts`](src/lib/swap.ts) |
| The throwaway account, and the check on each message before signing | [`src/lib/account.ts`](src/lib/account.ts) |
| The run itself: save first, then act | [`src/lib/run.ts`](src/lib/run.ts) |
| Reading a payment back from BNB Chain, NEAR and Zcash | [`src/lib/trace.ts`](src/lib/trace.ts) |

### How it avoids paying twice

- Every step is saved before it happens, so closing the page pauses a list instead of losing it.
- A signed transfer carries a number that works only once. After a lost answer, the same transfer is sent again, never a new one.
- A failed payment is checked with the swap service before it can be retried.
- If Noir closes without answering, the list is locked. It can be cleared only after the swap can no longer take the ZEC, and only if none arrived.
- One browser tab at a time can run a list.

[`test/run.test.ts`](test/run.test.ts) breaks 400 runs with random crashes and lost answers, and checks that nobody is paid twice.

## What stays private, and what doesn't

**Private:** your wallet and its balance are in none of the payment records. The names you type stay in your browser.

**Not private:**

- Each address, amount and time is public on BNB Chain.
- People on one list can be linked to each other through NEAR's public records.
- The swap service sees the addresses you pay and your internet address.
- Moving ZEC from an exchange into your private balance is public on Zcash.
- If you have leftovers sent back, the swap service's record of that return shows your private Zcash address.
- Someone who already knows when you paid, or how much, could still guess it was you.

## Limits

- Payhatch has not been audited.
- It depends on the NEAR Intents swap service. If that is down, a list waits.
- Up to 25 people per list, at least 0.01 USDT each.
- Paying works only where Noir Wallet does: Chrome on a computer.
- The recovery file contains the throwaway key. Anyone who has it can take money still in that list.
