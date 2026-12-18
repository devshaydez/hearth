<div align="center">

# Hearth

**Spend what your savings earn. Keep the savings.**

A vault on Gno.land that keeps your GNS staked in GnoSwap's governance staker and pays your bills from the yield, on a schedule, with nobody pressing a button.

[Live app](https://hearth-live.vercel.app/) · [Demo video](https://youtu.be/o8ACYrjR1Us) · [Docs](https://hearth-live.vercel.app/#docs) · [Telegram bot](https://t.me/hearthalerts_bot) · [Vault on the explorer](https://onyx.testnets.gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2) · [Deployments](DEPLOYMENTS.md)

Built for the Gnome Tavern hackathon · Gno.land Onyx (`onyx-1`)

[![Hearth demo video](https://img.youtube.com/vi/o8ACYrjR1Us/maxresdefault.jpg)](https://youtu.be/o8ACYrjR1Us)

</div>

---

## The idea

People who hold a token for the long run have two bad choices when they need to spend: sell some of it, or ignore the yield it throws off. Hearth removes the choice.

You deposit once. The vault stakes your GNS with GnoSwap and, from then on, the **stake and the yield live in separate ledgers**. The stake is never spendable by an order unless you say so. The yield, GnoSwap's protocol fees paid to governance stakers, is what your standing orders spend. Rent, a subscription, a contributor, a community fund: set the order once and it pays itself every period.

Everything that decides who gets paid, how much and when is in the contract. The keeper that triggers each run has no custody and no special rights. Anyone can start a run.

## How it works

```mermaid
flowchart LR
  You([You]) -- Deposit --> Vault
  Vault -- delegate GNS --> Staker[GnoSwap governance staker]
  Staker -- protocol fees --> Vault
  Vault -- Harvest: credit yield --> Ledger[(Yield ledger)]
  Ledger -- Tick: due orders --> Payees([Payees])
  Keeper[Keeper, any caller] -- Harvest + Tick --> Vault
  Guard[Guard mandate] -- reads lockup, halts, yield stalls --> Vault
  Vault -- on-chain log --> Alerts[Alerts]
  Alerts -- private DM --> TG([Telegram])
```

1. **Deposit** pulls GNS into the vault, delegates it to GnoSwap's staker and records your stake and an optional liquid reserve.
2. **Harvest** claims the protocol-fee rewards the vault earned and credits each owner their share through a yield accumulator.
3. **Tick** runs every due order. A fixed order pays a set amount. A percent order pays a share of the yield that arrived since the last run. Anything short becomes arrears and catches up when more yield lands.
4. **Withdraw** follows GnoSwap's undelegation lockup, then one call returns your GNS.

## What you get

1. **Stake-and-spend vault.** One deposit, staked at once, earning for you.
2. **Two ledgers.** Stake and yield are accounted separately, so orders cannot drain your deposit by accident.
3. **Fixed orders.** A set amount every period, in GNS or wugnot.
4. **Percent orders.** A share of the new yield each period. They scale to any amount of yield on their own.
5. **Yield-first funding.** Orders pay from earnings and can optionally fall back to a capped slice of your reserve, always labelled "From your deposit".
6. **Arrears that catch up.** A short period is never forgotten. It is tracked and paid when yield arrives.
7. **Payee consent.** An order can only pay an address that agreed to receive it, through a one-tap accept link.
8. **Guard mandate.** You set a lockup limit and a yield-stall window. If GnoSwap changes the rules, the vault pauses orders and starts your exit for you.
9. **Halt awareness.** If GnoSwap halts withdrawals, new deposits pause and you are alerted.
10. **Reserve and stake moves.** Shift GNS between the earning stake and the liquid reserve whenever you like.
11. **Full order control.** Add, edit, pause, resume and cancel orders from the app.
12. **Anyone can run it.** Harvest and Tick are permissionless. The keeper is a convenience, never a gatekeeper.
13. **Per-person Telegram alerts.** Each person links their own wallet to the bot and gets their own private messages. Alerts are driven by the vault's on-chain log, so a run started from the app, the keeper or anyone else is announced exactly once.
14. **Telegram commands.** Check your position, yield, orders and next payout from chat. The bot only reads. It never moves money.
15. **@username payees.** Pay a name instead of an address, resolved through `gno.land/r/sys/users`.
16. **Public on-chain audit.** One call proves stakes add up, nobody is credited more yield than was received, and the vault holds what it owes.
17. **Built-in activity log.** Every payment, failure and Guard action is recorded by the contract and shown in the app.

## Live on Gno.land mainnet

All seven packages are deployed on `gnoland-1` under the same deployer and passed GPAS review. Realm: [`gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2`](https://gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2). Deploy transactions run from block 2347792 to 2347816 (vault: block 2347811, `Gl0jvcoM6cuQsz9Sk2h8GIk6QqOoxY98zuGKvXGTlsE=`).

| Step on mainnet | What the chain recorded | Block | Transaction |
| --- | --- | --- | --- |
| Deposit 10 GNS | GNS moved from the wallet to the vault, on into GnoSwap's `gov/staker`, and 10 xGNS came back to the vault | 2365056 | [`EC4966813E93...B23F36`](https://gnoscan.io/transactions/details?txhash=EC4966813E930C8416AF46B0CDDC84B2D0132C18CB20ECEBA1F2827309B23F36) |
| Add a fixed order | 0.01 GNS every 300 seconds, with a 0.02 GNS cap | 2365107 | [`BCAA86F0F775...10E1C8`](https://gnoscan.io/transactions/details?txhash=BCAA86F0F775638CFD5E52ACC6788BFF24AFCBC40F13AB91355391D59510E1C8) |
| Harvest and run payouts | `Harvest` then `Tick` in one transaction. The order paid | 2365110 | [`12C3D86024A7...FC8BDF`](https://gnoscan.io/transactions/details?txhash=12C3D86024A702D4883B9CD537A14CF1EB79A714FFD2D6B2DED26CBBE4FC8BDF) |
| Add a percent-of-yield order | 1% of new yield every 900 seconds, with no capital cap | 2365355 | [`778570C90378...7D49FC`](https://gnoscan.io/transactions/details?txhash=778570C90378F5CFC8C147F98D84D85579F4814DC56AA42507EC95A0997D49FC) |
| Run payouts again | `Harvest` then `Tick` with both orders live | 2365370 | [`81FF87CA08E7...085BB8`](https://gnoscan.io/transactions/details?txhash=81FF87CA08E7CE923F1C36D31FF703FFBA902C0CD2E83672C14E463A14085BB8) |
| Cancel an order | `CancelOrder`, order 1 | 2365385 | [`54E0DF83F0B1...C60A3A`](https://gnoscan.io/transactions/details?txhash=54E0DF83F0B1A0D849B63DBB0204292E69D4B7829147D8FA0375C6E5A4C60A3A) |
| Pause an order | `PauseOrder`, order 2 | 2365395 | [`F147A9994319...C6D4DA`](https://gnoscan.io/transactions/details?txhash=F147A999431916DC316D7A014577712ECC417D34D5327D6C9FD48B1A33C6D4DA) |
| Run payouts with the only order paused | `Harvest` then `Tick`. Nothing is processed and no payment event is emitted | 2365409 | [`D513105C0C01...424B60`](https://gnoscan.io/transactions/details?txhash=D513105C0C01A1141DA5EB6800F391D8B1C77A054CC73DECC2542CB2BA424B60) |
| Move 1 GNS from stake to reserve | `MoveToReserve`, 1 GNS | 2365445 | [`27B159427296...F86BF6`](https://gnoscan.io/transactions/details?txhash=27B159427296DDC35E9E378A2E68032B814CD5B9FF72A2FF2F6B313EF2F86BF6) |
| Set the Guard mandate | `SetMandate`: lockup limit 604800 s (7 days), stall window 86400 s (1 day), automatic exits off | 2365458 | [`BDDE1EFDFE0D...806AEE`](https://gnoscan.io/transactions/details?txhash=BDDE1EFDFE0DC0E6AF7BB82A5C8E7BED354A459D0F9413FB01CA482EE5806AEE) |
| Resume an order | `ResumeOrder`, order 2 | 2365503 | [`CFFF29924379...8B8804`](https://gnoscan.io/transactions/details?txhash=CFFF29924379A4BAA33452B091A89B9FAA253733B1A4C2CDA3F64D8E938B8804) |
| Cancel an order | `CancelOrder`, order 2 | 2365512 | [`0CF0D3638FD0...7EED3D`](https://gnoscan.io/transactions/details?txhash=0CF0D3638FD0BE3EA1078D7F5992E8F8B028FD1414652895DB89BE9C467EED3D) |

Open the app on mainnet with `?net=mainnet`.

## Live on Onyx

Deployer `g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax`

| Contract | Path |
| --- | --- |
| Vault | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2` |
| Payees | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_payees2` |
| Guard | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_guard` |
| Status | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_status2` |
| Usernames | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_names` |

Vault address `g13p5u78lrgu09m9g5p66rhv0r3y2skar63nhpc9`. Transaction hashes and measured gas are in [DEPLOYMENTS.md](DEPLOYMENTS.md).

## On-chain proof

Every row is a real transaction on Onyx (`onyx-1`), sent on 2026-12-13 to the live vault. Each hash can be looked up on any Gno node or explorer.

| Scenario | What the chain recorded | Block | Transaction hash |
| --- | --- | --- | --- |
| Harvest GnoSwap fees | Collected 0.05001 GNS and wugnot from the governance staker and credited it to the vault ledger | 1838038 | `QDImyjZxbHi9tK35Dv/nrYR4A7+/qzeu3YaTkhbxYhE=` |
| Add a fixed order | `OrderAdded`, order 2 | 1838041 | `3fRiu0WYOygvB6czeE64Q+23QYT/SY/4hGRlGWFjoc0=` |
| Add a percent-of-yield order | `OrderAdded`, order 3 | 1838043 | `fqht0K2Sf2OHn0Ckier+P+smMaHPz6+tau+bLJdFceI=` |
| Run payouts: paid | 0.05001 GNS moved from the vault to the payee. `OrderPartial`: paid 50010, 79985 carried as arrears | 1838084 | `6BfnKjF36M/Ra+hGQW6KI12pCVAUQskGDaf6/PUOTLI=` |
| Run payouts: no yield available | `OrderFailed` with reason `INSUFFICIENT_YIELD` for orders 2 and 3. Nothing leaves the vault | 1838084 | `6BfnKjF36M/Ra+hGQW6KI12pCVAUQskGDaf6/PUOTLI=` |
| Pause an order | `OrderPaused`, order 2 | 1838088 | `jWm6tT4chpliN1jkTQhP2z4YFCfGo0g83bGAF7aFsDU=` |
| Run payouts with an order paused | Order 2 is skipped. Only orders 1 and 3 are processed | 1838141 | `9w3KkJn5VVyOyLPPKfWyP7FMIbHPrYq7tftLVYCJ5RY=` |
| Resume an order | `OrderResumed`, order 2 | 1838143 | `oDN1H6MHVj/paGkIVOJo/Ro4ktzZRyt9dAd+cJ0GBcg=` |
| Cancel an order | `OrderCancelled`, order 2 | 1838145 | `RBgNrItayc8ZU1OuKwXvXFnMEDH2v8+atBt9VO2n1X4=` |
| Cancel an order | `OrderCancelled`, order 3 | 1838148 | `Q/f+EWmRXUz/4IVH8eAFYaEWWhVte1yRhE9F8qI9pYw=` |

The contract also refuses what it should. These calls were checked by the chain and turned away with the contract's own message, so nothing was recorded and no hash exists:

| Attempt | Contract reply |
| --- | --- |
| An order to a payee who has not accepted | `payee has not accepted` |
| A percent order above 100% | `percent above 100%` |
| A second payout run within 30 seconds | `ticked too recently` |

Earlier proof: the vault staked real GNS with GnoSwap's governance staker, harvested protocol fees on Dec 11 and paid them to a payee through a standing order, with the payment in the activity log and a passing on-chain audit. The scenarios above were run by [scripts/proof.ps1](scripts/proof.ps1), which anyone can rerun against the live vault.

Verify it yourself, no wallet needed:

```
gnokey query vm/qeval -remote https://rpc.onyx.testnets.gno.land:443 \
  -data 'gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2.Audit()'
```

## Trust model

- **The contract decides.** Order rules, payee consent, funding limits and the Guard are enforced on-chain. Nothing off-chain can pay anyone.
- **The keeper has no custody.** It only calls the public Harvest and Tick functions, which any account can call.
- **The bot never signs.** Telegram reads public chain data and sends alerts. Deposits, withdrawals and order changes are confirmed in the app with your wallet.
- **Yield cannot be over-credited.** The accumulator and the audit make it checkable that no owner is credited more than the vault received.
- **Consent first.** A payee must accept before an order can pay them, so a mistyped address never receives funds.

## Repository

| Path | What |
| --- | --- |
| `p/hearthacct` | Accounting package: two ledgers, yield accumulator, payout planning |
| `p/hearthrules` | Mandate rules: lockup too long, withdrawals halted, yield stalled |
| `r/hearth_vault2` | The vault: deposit, harvest, orders, tick, guard, reserve, withdrawals, log, audit |
| `r/hearth_payees2` | Payee registry with propose, accept, decline, remove, rename |
| `r/hearth_guard` | Reads GnoSwap's live lockup and halt state |
| `r/hearth_status2` | Public status and on-chain check |
| `r/hearth_names` | `@username` resolution |
| `keeper/` | Serverless keeper, Telegram bot and alert engine (TypeScript) |
| `web/` | Landing page and app in TypeScript: Adena wallet, direct chain reads, no backend needed |
| `scripts/` | `deploy.ps1` deploys the contracts in order |
| `docs/` | Design, Telegram, deploy, break-glass and walkthrough notes |

## Try it in two minutes

1. Open the [app](https://hearth-live.vercel.app/), connect Adena on Onyx and deposit GNS.
2. Save a mandate, add a payee and add a standing order.
3. Press **Run payouts now**. The vault harvests, pays what is due and writes it to the activity log.
4. Tap **Connect Telegram** and the payment arrives as a private message.

## Build and run

```
# App: TypeScript compiled to one script
cd web && npm install && npm start

# Keeper and bot
cd keeper && npm install && npm run check && npm run build

# Contracts
.\scripts\deploy.ps1 -V2

# Unit tests for the accounting and rules packages
cd p/hearthacct && gno test .
cd p/hearthrules && gno test .
```

Keeper and bot setup is in [docs/TELEGRAM.md](docs/TELEGRAM.md). Add `?demo` to the app address for the guided example mode.

## Stack

Gno on Gno.land Onyx · GnoSwap governance staker and protocol fees · Adena wallet · TypeScript on Vercel for the keeper, bot and alerts · Upstash Redis for chat links · TypeScript front end, no framework, direct JSON-RPC reads.

## License

MIT
