<div align="center">

# Hearth

**Spend what your savings earn. Keep the savings.**

A vault on Gno.land that keeps your GNS staked in GnoSwap's governance staker and pays your bills from the yield, on a schedule, with nobody pressing a button.

[Live app](https://hearth-live.vercel.app/) · [Telegram bot](https://t.me/hearthalerts_bot) · [Vault on the explorer](https://onyx.testnets.gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2) · [Deployments](DEPLOYMENTS.md)

Built for the Gnome Tavern hackathon · Gno.land Onyx (`onyx-1`)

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

**Proof it runs.** The vault holds a live stake in GnoSwap's governance staker. It has harvested real protocol fees from GnoSwap and paid them out through a standing order, with the payment and the on-chain activity log visible in the app. The audit passes on every run.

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
