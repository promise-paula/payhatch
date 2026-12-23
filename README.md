# Payhatch

**Pay a whole group in USDT. Nobody you pay can see your wallet.**

On BNB Chain, paying someone shows them your wallet: your balance, your history, and everyone else you pay. Payhatch pays them from a private ZEC balance instead. You write the list, approve one shielded ZEC payment in Noir Wallet, and each person receives the exact USDT on BNB Chain from a swap contract.

![A half-open steel hatch with three pay envelopes on the counter, each stamped Paid](src/app/opengraph-image.png)

**[Open the app](https://payhatch.vercel.app)** · **[Watch a real payment](https://payhatch.vercel.app/replay)** · **[Try to find who paid](https://payhatch.vercel.app/find)** · **[See the evidence](evidence/)**

## Judges, start here

| Time | Do this | What it shows |
|---|---|---|
| 1 minute | Open [the replay](https://payhatch.vercel.app/replay) and press Play. No wallet needed | The real payment on the pay screen, step by step, 12 times faster than it happened |
| 1 minute | Open [Find the payer](https://payhatch.vercel.app/find) and follow that payment back | BNB Chain shows a swap contract, NEAR a throwaway account, the swap service the ZEC that paid for it, and Zcash no public source |
| 2 minutes | Clone this repository and run `pnpm install && pnpm verify` | The same result straight from the blockchains and the swap service, without our website |
| 1 minute | Open [the pay screen](https://payhatch.vercel.app/pay) and write a list | The full cost in ZEC, before any wallet is connected |
| 5 minutes | Read [the run](src/lib/run.ts) and [its tests](test/run.test.ts) | One approval, exact payments, and nobody paid twice |

## What has been proven, and what hasn't

| | Status |
|---|---|
| One approval of shielded ZEC pays three accounts exact USDT on BNB Chain | **Done with real money.** Links below |
| The payer can't be found in those payments' public records | **Checked on all three chains and in the swap service's record.** Repeat it on [`/find`](https://payhatch.vercel.app/find) or with `pnpm verify` |
| Nobody is paid twice, even after a crash or a lost answer | **Tested** with a stand-in wallet and swap service |
| Leftover money goes back to the payer | **Tested the same way.** Not yet with real money |

On 23 December 2026, one approval in Noir Wallet sent [0.001547 shielded ZEC](https://blockchair.com/zcash/transaction/192ca4884ecefe0381201a6280e5848d4fedf8d42a21053a5cd1de6e29c1e4e3). The last payment was confirmed 2 min 44 s later. The three accounts are our own, made for this test:

| Received | Account | Records |
|---|---|---|
| exactly 0.30 USDT | `0x557c69624C22a0b8b59d393C4C4987320c74f72e` | [BNB Chain](https://bscscan.com/tx/0x9f7c783fe5151215efbf281bc1a0e4fbe670a412eb62efbf1e6f72fff5d4690c) · [NEAR](https://nearblocks.io/txns/FK6mmbxckneUaG5RpMygTCoDyatN1kC2mG3ZisktUAgS) |
| exactly 0.35 USDT | `0x6231dC357c8A7540FBfBDd918534527AEc47Eee1` | [BNB Chain](https://bscscan.com/tx/0xce38bd5066e7e2e25ae1f19abe0dabd4dbc007f2336d8e56891c3cb840dffc6c) · [NEAR](https://nearblocks.io/txns/2v8JnxdcxDsQ6pjzo7uuAJCPyELXefj2PYDUhiXbEhoq) |
| exactly 0.40 USDT | `0xb60B713AF9272869Ddf7b9711Ca4bA1978805Ac5` | [BNB Chain](https://bscscan.com/tx/0xfd60ff2d8343e1792e3a174788d8beda2bde7620668b4a44e5996bb16f6a7229) · [NEAR](https://nearblocks.io/txns/DSF86VofmG7VShNQruj6ta2EXkmJcJemhKMkyqucBhWf) |

![Payhatch after the payment: three envelopes of 0.30, 0.35 and 0.40 USDT, each stamped Paid. You sent 0.001547 ZEC, 3 people got 1.05 USDT, 1 approval in Noir, 2 min 44 s from approval to last payment](evidence/screens/three-people-paid.png)

*The end of [the replay](https://payhatch.vercel.app/replay): one approval, three people paid. The amounts and payment times are in the public records above. The 2 min 44 s was timed on our screen.*

![Following the 0.30 USDT payment back in four steps. BNB Chain: a swap contract. NEAR: a throwaway account. The swap service: 0.001547 ZEC. Zcash: hidden, with no public source of money. The trail stops here](evidence/screens/payer-hidden.png)

*The same payment followed backwards on [Find the payer](https://payhatch.vercel.app/find), read live from the public records.*

## For the Shielded Labs × NoirWallet track

**The problem.** Anyone you pay on BNB Chain can open your wallet in an explorer. Pay a freelancer, and they also see how much you hold and who else you pay.

**The ZEC use case.** Shielded ZEC is what pays. The payer keeps a private balance in Noir Wallet and spends it as USDT on BNB Chain, without a public wallet in between. That first step is what hides the payer: start from a public wallet instead, and each payout can be traced back to it.

| Criterion | Our answer | Where to check |
|---|---|---|
| Functionality | A complete flow on mainnet: shielded ZEC, one approval, a swap, three exact USDT payments | [`pnpm verify`](evidence/), and the links under [What has been proven](#what-has-been-proven-and-what-hasnt) |
| Practical ZEC adoption | ZEC becomes money you can pay a team with. The payer never handles a second coin, and leftovers can go back to the private balance | [Sending from the shielded balance](https://github.com/promise-paula/payhatch/blob/60dce52247f2f824819a60588409c11adb1b624e/src/lib/wallet.ts#L28-L30) |
| Value to the BNB Chain ecosystem | Every list turns ZEC held on another chain into USDT on BNB Chain, in the hands of several people at once. They need no new wallet, no ZEC and no sign-up. [What it costs](#what-it-costs) | [The quote for each person](https://github.com/promise-paula/payhatch/blob/60dce52247f2f824819a60588409c11adb1b624e/src/lib/swap.ts#L30-L34) |
| User experience | A list, one full price before connecting, one approval, and a stamp when each person is paid | [The pay screen](https://payhatch.vercel.app/pay), and [the replay](https://payhatch.vercel.app/replay) of a real one |
| Adoption potential | Made for people who hold ZEC and pay several others: contributors, freelancers, small teams. That job comes back every month, and one approval covers up to 25 people | [Limits](#limits) says what is still missing |

### What it costs

The payer sees one price with everything in it. These are the swap service's own prices from practice quotes on 23 December 2026, with nothing sent. The price on [the pay screen](https://payhatch.vercel.app/pay) is live.

| List | People receive | The payer sends, in ZEC worth |
|---|---|---|
| 5 people, 50 USDT each | 250 USDT | $253.09 |
| 5 people, 200 USDT each | 1,000 USDT | $1,012.48 |
| 25 people, 100 USDT each | 2,500 USDT | $2,531.75 |

That is about 1.25% in all, including about 0.01 USDT of network fee per person. The payer needs no BNB. What arrives is the ordinary USDT of BNB Chain ([`0x55d3…7955`](https://bscscan.com/token/0x55d398326f99059ff775485246999027b3197955)), so it works in the wallets and apps people already use there.

### How it differs from CrossPay

[CrossPay](https://zodl.com/private-cross-chain-payments-with-zashi-crosspay/), in the Zodl wallet (formerly Zashi), already pays an exact amount in another coin from shielded ZEC. Its published steps cover one payment to one address. To pay one person, it does the job. Payhatch is for a list: up to 25 people, one price for all of them, one approval, protection against paying anyone twice, and receipts for the whole list. It also brings this to Noir Wallet, in the browser.

## Run it

You need Node 26 and pnpm. There are no keys or settings to fill in.

```bash
git clone https://github.com/promise-paula/payhatch && cd payhatch
pnpm install
pnpm test                  # 32 tests, no wallet, no network
pnpm verify                # the real payment, read from public records
pnpm build && pnpm start   # then open http://localhost:3000
```

To pay people, use Chrome on a computer with [Noir Wallet](https://zknoir.com) and some shielded ZEC. A list needs about 0.73 USDT in total. **This uses real money, so start small.**

## How a list gets paid

```mermaid
flowchart LR
  A["Noir Wallet<br/>shielded ZEC"] -->|"one approval"| B["NEAR Intents<br/>swap"]
  B -->|"USDT"| C["Throwaway account<br/>made in your browser"]
  C -->|"exact amount"| D["Person 1<br/>BNB Chain"]
  C -->|"exact amount"| E["Person 2<br/>BNB Chain"]
  C -->|"exact amount"| F["Person 3<br/>BNB Chain"]
```

1. **List.** Names, addresses and amounts are checked as you type. The full cost in ZEC appears before any wallet is connected.
2. **One approval.** The browser makes a throwaway account for this list. Noir sends shielded ZEC to the swap, which delivers USDT to that account.
3. **Payouts.** The browser signs one exact transfer per person from the throwaway account, and each arrives on BNB Chain.
4. **Close.** Leftovers worth sending can go back to your private address. Then the throwaway key is deleted.

There is no Payhatch server holding money or keys. The run lives in your browser.

### Why it needs ZEC

The privacy comes from the first step. A shielded Zcash payment has no public sender, so there is nothing behind the payout to look up. Start from a public wallet instead, and each payout can be traced back to it.

### How the integrations work

Payhatch has no smart contract of its own. These are the lines that do the work:

| Piece | What it does | Code |
|---|---|---|
| **Zcash Wallet Adapter** (Noir Wallet) | Connects, reads the shielded balance and asks for one shielded send. The package is `@rhea-finance/zcash-wallet-adapter`, built in [NoirWallet's repository](https://github.com/NoirWallet/zcash-wallet-adapter) | [connect](https://github.com/promise-paula/payhatch/blob/60dce52247f2f824819a60588409c11adb1b624e/src/lib/wallet.ts#L11-L16), [send](https://github.com/promise-paula/payhatch/blob/60dce52247f2f824819a60588409c11adb1b624e/src/lib/wallet.ts#L28-L30), [shield public ZEC](https://github.com/promise-paula/payhatch/blob/60dce52247f2f824819a60588409c11adb1b624e/src/lib/wallet.ts#L31) |
| **NEAR Intents 1Click**, ZEC to USDT | Buys an exact amount of USDT with the ZEC, and delivers it to the throwaway account | [quote request](https://github.com/promise-paula/payhatch/blob/60dce52247f2f824819a60588409c11adb1b624e/src/lib/swap.ts#L25-L29) |
| **NEAR Intents 1Click**, USDT to each person | Same coin in and out with no slippage, so each person gets the exact amount | [quote request](https://github.com/promise-paula/payhatch/blob/60dce52247f2f824819a60588409c11adb1b624e/src/lib/swap.ts#L30-L34) |
| **Quote check** | Refuses a quote if anything differs from the request | [every reason to refuse](https://github.com/promise-paula/payhatch/blob/60dce52247f2f824819a60588409c11adb1b624e/src/lib/swap.ts#L45-L59) |
| **Signature check** | The swap service writes the message to be signed. Payhatch refuses it unless it is exactly the one transfer asked for | [the check](https://github.com/promise-paula/payhatch/blob/60dce52247f2f824819a60588409c11adb1b624e/src/lib/account.ts#L17-L31) |
| **Tracing a payment back** | Reads BNB Chain, NEAR, the swap service's record and the raw Zcash transaction | [`trace.ts`](src/lib/trace.ts) |

To send shielded ZEC from your own app, these are the calls Payhatch makes:

```ts
import { NoirZcashWalletAdapter } from "@rhea-finance/zcash-wallet-adapter/noir-wallet";

const noir = new NoirZcashWalletAdapter({ network: "mainnet" });
await noir.connect();
const txid = await noir.signAndSendTransaction({ to, amount, fundingSource: "shielded" });
```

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
- Only we have used it so far, with our own test accounts.
- It depends on the NEAR Intents swap service. If that is down, a list waits.
- Up to 25 people per list, at least 0.01 USDT each.
- Paying works only where Noir Wallet does: Chrome on a computer.
- The recovery file contains the throwaway key. Anyone who has it can take money still in that list.

## Licence

[MIT](LICENSE). Use it, change it and build on it.
