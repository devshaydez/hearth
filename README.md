# Hearth

A vault on Gno.land where your GNS stays staked in GnoSwap and only the
yield is spendable. Set standing orders once; the vault pays people from the
earnings automatically, and never touches the deposit.

Status: work in progress for the Gnome Tavern hackathon (Onyx testnet).
Everything here is testnet only.

## Layout

| Path | What |
| --- | --- |
| `p/hearthacct` | Pure accounting package (two ledgers, yield accumulator, payout planning). Tested. |
| `p/hearthrules` | Pure mandate rules (lockup too long, withdrawals halted, yield stalled). Tested. |
| `r/hearth_vault` | The vault: deposit, harvest, standing orders, tick, guard, withdrawals, on-chain audit |
| `r/hearth_guard` | Reads GnoSwap's live lockup and halt state |
| `r/hearth_payees` | Payee registry: a payee must accept before it can be paid |
| `r/hearth_status` | Public dashboard with the on-chain check |
| `keeper/` | TypeScript service that calls Harvest and Tick, with Telegram alerts |
| `scripts/` | `deploy.ps1` deploys everything in order |
| `web/` | Landing page and app (not written yet) |
| `docs/DESIGN.md` | Engineering design doc |

## Verified so far (Onyx, December 2026)

- Governance stakers get 0% of GNS emission; yield is protocol fees only.
- Undelegation lockup is 604800 s (7 days).
- GnoSwap router swap and gov/staker Delegate both work from a plain account.

Not yet verified: whether fees accrue to a governance staker at useful volume.

## Tests

Packages: `cd p/hearthacct && gno test .` and `cd p/hearthrules && gno test .`
Keeper types: `cd keeper && npm install && npm run check`

Status: the contracts type-check against stubs of the GnoSwap APIs but have not
yet been compiled by `gno` or deployed. See `docs/DEPLOY.md`.
