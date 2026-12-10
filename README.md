# Hearth

**Spend what your savings earn. Keep the savings.**

Hearth is a vault on Gno.land where your GNS stays staked in GnoSwap's
governance staker and only the yield is spendable. Set standing orders once
(a fixed amount, or a share of new yield, every period) and the vault pays
people from the earnings automatically. The deposit is never touched unless
you allow a capped amount from a reserve you choose.

Built for the Gnome Tavern hackathon on the Onyx testnet.

## What you get

- **Deposit once.** The vault stakes your GNS with GnoSwap and keeps a liquid reserve if you ask for one.
- **Standing orders.** Pay a person or a project every day, week or month: a fixed amount or a percentage of new yield, per token.
- **Yield first.** Orders are paid from harvested GnoSwap protocol fees. Optionally yield first, then a capped slice of your reserve, labelled "From your deposit".
- **A guard you set.** A mandate with a lockup limit and a yield-stall window. If GnoSwap changes the rules, the vault starts your exit for you.
- **Payees accept first.** Nobody can be paid who has not accepted.
- **Alerts on Telegram.** Each person connects their own wallet to the bot and gets their own messages: `@hearthalerts_bot`.
- **Checkable.** An on-chain audit confirms stakes add up, nobody is credited more yield than was received, and the vault holds what it owes.

## Live on Onyx (onyx-1)

Deployer: `g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax`

| Contract | Path |
| --- | --- |
| Vault | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2` |
| Payees | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_payees2` |
| Guard | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_guard` |
| Status | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_status2` |
| Usernames | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_names` |

Vault address: `g13p5u78lrgu09m9g5p66rhv0r3y2skar63nhpc9`.
The vault delegates to GnoSwap's staker, and anyone can read its position,
activity and audit straight from the chain:

```
gnokey query vm/qeval -remote https://rpc.onyx.testnets.gno.land:443 \
  -data 'gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2.Audit()'
```

## How it works

1. `Deposit` pulls GNS into the vault, delegates it to GnoSwap's governance staker and records your stake in an accounting package with two separate ledgers: **stake** and **yield**.
2. `Harvest` claims GnoSwap protocol-fee rewards for the vault and credits each owner their share through a yield accumulator.
3. `Tick` runs each owner's due orders. Fixed orders pay a set amount; percent orders pay a share of yield that arrived since the last run. Unpaid amounts become arrears and catch up later.
4. The keeper (a small TypeScript service on a schedule) calls Harvest and Tick. It has no special power: anyone can call them, and the rules live in the contract.
5. Withdrawals follow GnoSwap's 7-day undelegation lockup, then `ClaimWithdraw` returns the GNS.

## Layout

| Path | What |
| --- | --- |
| `p/hearthacct` | Pure accounting package (two ledgers, yield accumulator, payout planning). Tested. |
| `p/hearthrules` | Pure mandate rules (lockup too long, withdrawals halted, yield stalled). Tested. |
| `r/hearth_vault2` | The vault: deposit, harvest, orders, tick, guard, reserve, withdrawals, activity log, audit |
| `r/hearth_payees2` | Payee registry with accept, decline, remove, rename |
| `r/hearth_guard` | Reads GnoSwap's live lockup and halt state |
| `r/hearth_status2` | Public dashboard with the on-chain check |
| `r/hearth_names` | `@username` lookup through `gno.land/r/sys/users` |
| `keeper/` | Serverless keeper (Harvest + Tick) and the Telegram bot |
| `web/` | Landing page and app (Adena wallet, reads straight from the chain) |
| `scripts/` | `deploy.ps1` deploys in order (`-V2` for the current set) |
| `docs/` | Design, Telegram, deploy and walkthrough notes |

## Run it

App (static files, no build step):

```
cd web
npx serve .
```

Open the address it prints, connect Adena on Onyx and deposit. Add `?demo` to the address for the guided example mode.

Keeper and bot: see `docs/TELEGRAM.md` and `keeper/.env.example`.

Deploy the contracts: `.\scripts\deploy.ps1 -V2`.

Tests: `cd p/hearthacct && gno test .` and `cd p/hearthrules && gno test .`
