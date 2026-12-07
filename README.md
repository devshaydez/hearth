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
| `r/` | Realms: vault, guard, status, payee registry (not written yet) |
| `keeper/` | TypeScript service that calls Harvest / Tick / Guard (not written yet) |
| `web/` | Landing page and app (not written yet) |
| `docs/DESIGN.md` | Engineering design doc |

## Verified so far (Onyx, December 2026)

- Governance stakers get 0% of GNS emission; yield is protocol fees only.
- Undelegation lockup is 604800 s (7 days).
- GnoSwap router swap and gov/staker Delegate both work from a plain account.

Not yet verified: whether fees accrue to a governance staker at useful volume.

## Tests

Accounting core: `cd p/hearthacct && gno test .`
