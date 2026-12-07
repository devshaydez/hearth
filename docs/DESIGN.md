# Hearth: standing payouts from staking yield

Engineering design doc · Draft v1 · December 7, 2026 · For the Gnome Tavern hackathon on Gno.land (deadline December 18, 2026, 01:00 UTC)

Hearth is a working name. Hackathon rules forbid project names that start with “Gno” or imply an official link to Gno.land. In code, call the recurring payments “payouts”, because GnoSwap already has separate “order” realms (DCA and limit orders) and we want no naming collisions.

## 1. What we are building

Hearth is a vault realm on Gno.land. A depositor stakes GNS through GnoSwap’s governance staker (gov/staker). That staking earns protocol-fee rewards. The vault collects those rewards and uses them to pay people automatically, on schedules the depositor sets. We call these schedules standing orders. The deposit itself stays staked.

Three ideas make it more than a wrapper:

- Two ledgers. Principal and yield are tracked separately. A payment comes from earnings unless the depositor explicitly allows capital for that particular order.
- Rules enforced by the contract. The depositor sets a mandate (limits and exit conditions). A permissionless Guard function compares the mandate with GnoSwap’s live settings and acts only if a rule is truly broken.
- A keeper with no special power. A small TypeScript service calls the vault every few minutes. If it is hacked or offline, no rule can be broken. Payments are delayed, not lost.

Every important event sends a Telegram alert.

Judging weights: technical quality 40%, user appeal 20%, creativity 20%, docs and demo 20%. The submission needs a live deployment on the Gno.land testnet (Onyx), a public repo, a genuine Gno component, a README and a demo video.

## 2. What we verified online, and what we did not

Sources are listed in section 21. “Verified” means read in published source code or docs. Nothing here has been run against a live chain.

Confirmed:

- gov/staker exposes Delegate, Undelegate, Redelegate, CollectReward, CollectProtocolFeeReward and CollectUndelegatedGns. Amounts are int64. Undelegating removes the stake immediately and starts a lockup. CollectUndelegatedGns releases the GNS once the lockup has passed.
- The undelegation lockup defaults to 7 days. GnoSwap’s admin or governance can change it. It can be read with GetUnDelegationLockupPeriod(), which returns seconds.
- Claimable rewards can be read with GetClaimableRewardByAddress(addr). It returns the emission amount plus a map of token path to amount.
- Halt state can be read. The halt realm (gno.land/r/gnoswap/halt/v1) exposes IsHalted(...), IsHaltedWithdraw() and GetHaltConfig(). Halt levels are None, SafeMode, Emergency and Complete. While the Withdraw scope is halted, Undelegate and the collect functions revert.
- Protocol fees go 100% to governance stakers by default (DevOps gets 0%), and governance can change that. Fee sources at default settings: router swap fee 0.15%, pool creation fee 100 GNS, LP withdrawal fee 1% of fees claimed, unstaking fee 1% of staking rewards. Fees are paid in whatever token they were collected in.
- Onyx runs mainnet’s code and package set. Onyx’s protocol\_fee README matches mainnet’s.
- The tx-indexer GraphQL API supports queries and real-time subscriptions, and can return events emitted by transactions. The RPC websocket has no event subscription. We found no native scheduler or cron on Gno.
- Official clients are Go (gnoclient) and JS/TS (gno-js-client, tm2-js-client). We found no Rust SDK.

Correction to earlier planning: GNS emission to governance stakers defaults to 0%. The default emission split is liquidity stakers 70–75%, DevOps 20%, community pool 5–10%. So a GNS delegator’s yield is protocol fees only, unless governance changes the split. Earlier drafts assumed emissions as the dependable yield. That was wrong.

Not verified (needs a live check, section 19):

- How much fee volume exists on Onyx right now, and whether Onyx’s emission split matches mainnet’s.
- The lockup value currently set on Onyx.
- Exact cross-realm call syntax and the approval flow. We confirm these by compiling against the live packages.
- Whether Onyx’s indexer has subscriptions enabled. The keeper does not depend on them.

## 3. Product behavior

Alice deposits 10,000 GNS and sets aside a 1,000 GNS reserve. 9,000 GNS is staked. She adds three standing orders:

1. Pay Bob 5 GNS every day. Funding: yield only.
2. Send 20% of newly earned wugnot yield to @communityfund every week. Funding: yield only.
3. Pay 50 GNS monthly to @landlord. Funding: yield, then capital, capped at 20 GNS of capital per period.

What happens next, with no action from Alice:

- Every \~15 minutes the keeper calls Harvest (collect new rewards) and then Tick for each owner. Tick pays whatever is due.
- If yield falls short on order 1, Bob gets a partial payment, the shortfall is recorded as arrears, and an alert says so. Order 1 never touches principal. The shortfall is caught up when yield arrives.
- Order 3 uses yield first, then the reserve up to its cap. Every capital draw is labeled as capital in the events and the UI.
- If GnoSwap’s lockup is raised above Alice’s limit, Guard starts an exit of her staked GNS and an alert fires.

Withdrawal is explicit: RequestWithdraw starts the undelegation, and after the lockup ClaimWithdraw returns the GNS. Withdrawing principal reduces the stake that earns, so it is never a silent side effect.

The demo uses short periods (minutes), so judges see payments inside a short video.

## 4. Architecture

```
 Depositor / payee (Adena wallet)           Telegram channel
        |  signs txs                              ^
        v                                         |
 Front end (Vercel, TS) --- /api/notify ---> Alerter (Vercel function)
        |                                         ^
        v                                         | events: Tick result / indexer
 +------------------------ Gno.land (Onyx) ----------------------------+
 |  Vault realm  <-- uses p/ accounting package                        |
 |    |  Harvest / Tick(owner) / Guard(owner)                          |
 |    +--> GnoSwap gov/staker (Delegate, Undelegate, Collect*)         |
 |    +--> GnoSwap halt realm (IsHalted*)                              |
 |    +--> GRC20 tokens (GNS and fee tokens)                           |
 |    +--> r/sys/users (ResolveName for @usernames)                    |
 +-----------------------------^---------------------------------------+
                               |  every ~15 min
                      Keeper (Vercel function, TS) <-- schedule
```

## 5. Components

- Accounting package (p/, pure). Ledger math, reward-per-share accumulators, payout due-date math, invariants. No chain calls, so any other realm can import it. This is the reusable piece that helps the “adoption” criterion for the retention prize.
- Vault realm (r/). State, entry points, events, and a Render() page that works as a free fallback dashboard.
- Keeper (TypeScript). Calls Harvest and Tick(owner) for each owner, parses the events in the result, and posts alerts.
- Alerter (Vercel route). Verifies user-action transactions and posts to Telegram.
- Front end (TypeScript). Three screens, Adena for signing.

## 6. Data model and accounting

Assets: principal is GNS. Yield arrives in one or more fee tokens. A reserve is GNS held unstaked.

Per owner:

- stakedPrincipal (earning), reserve (liquid, not earning), exiting entries (amount, requestedAt)
- mandate (section 9)
- payouts, at most 10 active: id, payee address (and the @username it was resolved from), token, kind (FIXED amount or PERCENT of newly accrued yield), period, nextDue, funding mode, capitalCapPerPeriod, state (ACTIVE, PAUSED, CANCELLED), arrears
- yieldLedger\[token\]: claimable yield credited to this owner
- rewardDebt\[token\]: the accumulator checkpoint

Global:

- totalStaked, delegatee (the vault itself in v1)
- accYieldPerShare\[token\] in fixed-point, using an overflow-safe integer type (GnoSwap itself uses u256)
- an allowlist of yield tokens (cap about 5, so gas stays bounded)
- balances held per token, lastHarvest

Settlement uses the standard reward-per-share pattern. When an owner’s stake changes, or Tick runs, pending = stake × (acc − debt) ÷ scale. It is credited to yieldLedger and the debt is updated. Exiting amounts stop earning at Undelegate time, matching gov/staker. Percent payouts take a share of yield accrued since the last run, so they can never exceed yield.

Invariants, each covered by tests:

1. GNS conservation: the sum over owners of (staked + reserve + exiting) equals GNS held, plus GNS delegated, plus GNS in undelegation.
2. A yield-only payout never changes any principal ledger.
3. For each token, the vault’s balance is at least the sum of owners’ yieldLedger.
4. Rounding dust stays in the vault and never becomes a claim.
5. Running Tick twice inside the minimum interval pays nothing twice.

Because yield tokens differ from the principal token, capital funding exists only for GNS-denominated payouts.

## 7. Funding modes

Each payout is either YIELD\_ONLY or YIELD\_THEN\_CAPITAL.

- Yield is always used first.
- Capital is drawn only from the owner’s reserve, and only for GNS payouts. This is instant, because reserve GNS is not staked.
- Per-payout limits: capitalCapPerPeriod and a reserveFloor that is never crossed.
- Every draw is tagged source=capital in events. The UI shows a separate counter of capital used.
- Honest framing: capital-funded payouts reduce principal. The product’s main promise (principal untouched) applies only to YIELD\_ONLY payouts.
- Stretch: auto-refill the reserve by undelegating. It arrives only after the lockup (7 days by default), so it cannot cover urgent payments.

## 8. Harvest, Tick and Guard

Harvest() is permissionless. For each allowlisted token with claimable rewards, it calls CollectProtocolFeeReward(token) and folds the result into the accumulators. We collect per token because gov/staker’s all-token collect path grows with the number of fee tokens, and per-token collection has bounded work.

Tick(owner) is permissionless and has a minimum interval. Steps:

1. Guard(owner) runs first, so a broken rule takes effect before any payment.
2. Settle the owner’s yield from the accumulators.
3. For due payouts, oldest first and up to a fixed maximum: compute owed amount (including arrears), choose the funding source, pre-check balances, transfer, update arrears, emit an event.
4. Emit a TickSummary event.

If a payout cannot be paid, Tick records the reason and moves on instead of reverting. Failure reasons: INSUFFICIENT\_YIELD, CAPITAL\_NOT\_ALLOWED, CAPITAL\_CAP\_REACHED, RESERVE\_EMPTY, PAYEE\_INVALID, TOKEN\_ERROR, PAUSED\_BY\_GUARD.

Gas is bounded: at most 10 payouts per owner, one owner per call, and the keeper loops over owners off-chain.

## 9. Mandate and Guard rules (v1)

The mandate is the owner’s rulebook, stored on-chain and readable by anyone. Guard(owner) is a button anyone can press. It reads GnoSwap’s live state, and acts only if a rule is broken, using only actions the mandate allows. The caller cannot choose the action.

- R1, lockup too long: if GetUnDelegationLockupPeriod() exceeds mandate.maxLockup, start an exit of that owner’s staked principal.
- R2, withdrawals halted: if IsHaltedWithdraw() is true or the halt level is Emergency or Complete, pause new deposits and alert. Exiting is impossible during a halt.
- R3, yield stalled: if no yield has been credited within mandate.stallWindow, alert. Optionally start an exit.
- R4 (stretch), fee share dropped: if the share of protocol fees going to governance stakers falls below a threshold, alert.

What Guard cannot do: beat a halt or an exploit, protect against a falling GNS price, or shorten a lockup that has already started. It can only start an exit sooner and make everyone aware. The README must say so.

Why the contract checks the rules itself: the keeper is a server holding a key, which is the easiest piece to compromise. Because Guard verifies conditions on-chain, a hacked keeper can do nothing the mandate does not allow.

## 10. Break-glass exit (stretch goal)

Purpose: let an owner get out even if their wallet key can no longer be trusted.

Design sketch:

- At setup the owner stores a commitment: SHA-256 of a secret.
- PanicCommit(h), where h = hash(secret, destination, nonce).
- After at least one block, PanicReveal(secret, destination, nonce). The contract checks both hashes, starts an exit of the owner’s principal, and routes the proceeds only to that destination.
- Someone who steals the owner’s key does not know the secret and cannot change the destination.

Limits to state plainly:

- A thief could grief by overwriting a pending commit.
- It is an application-level second factor. It does not change the chain’s signature scheme. Do not call it quantum-proof.
- Context: a December 5 post on a community realm, credited to Jae Kwon, says the chain-level plan relies on seed-based re-keying and hybrid validator keys. Its claims about a recent NSA warning were not independently verified. Our feature is meant to be additive to whatever the chain does.

Build this only if sections 8 and 9 are finished by December 14.

## 11. Alerts

Channel: Telegram. It is free. Setup: create a bot with BotFather, create a public channel, add the bot as an admin, and send messages through the Bot API sendMessage method using the channel name as chat\_id. Version 1 is one public alerts channel. Per-user direct messages are a stretch goal and need storage that maps a chat id to an address, plus the user pressing Start on the bot.

The realm emits an event for every state change (chain.Emit, formerly std.Emit). Two paths turn events into messages, and neither needs a database:

- Keeper path: the keeper reads the events in the Tick or Harvest transaction result and posts a summary.
- User path: after a user action succeeds, the front end calls /api/notify with the transaction hash. The server verifies the transaction through the indexer and posts the message.

Event catalogue:

- User actions: Deposited, WithdrawRequested, WithdrawReady, WithdrawClaimed, OrderAdded, OrderEdited, OrderCancelled, MandateChanged.
- Keeper actions: Harvested (token, amount), OrderPaid (id, payee, token, amount, source = yield or capital), OrderPartial (id, paid, owed), OrderFailed (id, reason), OrderAtRisk (id, due in, shortfall), GuardTriggered (rule, action), DepositsPaused, ExitStarted, KeeperHeartbeat (daily).

OrderAtRisk is the “will fail” warning. At each Tick, for payouts due in the next 24 hours, compare required amount with available yield (plus capital if allowed). If there is a shortfall, emit it.

Noise policy: at most one message per Tick, and only if something happened. One daily heartbeat. At-risk alerts fire once per order per period.

A dead keeper cannot report that it is dead. Detecting that needs a second, independent scheduled check that alerts if the last Tick is too old. This is a stretch item.

## 12. Keeper and hosting

The keeper is a TypeScript function on Vercel. Facts from Vercel’s docs:

- On the free Hobby plan, cron jobs run at most once a day, with timing only guaranteed within the hour.
- A newer Schedules feature (beta) allows every 15 minutes on Hobby.
- Pro allows every minute.
- Functions on Hobby run for about 5 minutes at most and cannot hold a live subscription open. So the keeper polls on a schedule instead of streaming events.
- Hobby is for non-commercial use only. Fine for the hackathon. Revisit before any production launch.

Options, in order of preference:

1. Vercel Schedules every 15 minutes (beta, may change).
2. A free external scheduler that calls /api/tick with a secret header. We have not tested which one to use.
3. Vercel Pro for per-minute checks.

Keeper key: used only to pay gas. Keep it in Vercel environment variables, fund it with a small amount of GNOT, and protect /api/tick with a secret. Because Harvest, Tick and Guard are permissionless, the key needs no privileges, and a leaked key can only press buttons that do nothing unless rules are broken.

Because the schedule is 15 minutes, “event-driven” in practice means “checked every 15 minutes”. With a lockup measured in days that is acceptable, and the README states it.

## 13. Front end

A thin TypeScript app on Vercel, three screens:

1. Deposit and position: deposit, reserve, stake, withdraw request and claim, yield and capital counters.
2. Standing orders and mandate: add, edit, cancel, choose funding mode and caps, set payee by @username, set Guard rules.
3. Activity and status: recent payments, failures, arrears, Guard state, time of last Tick.

Signing uses Adena. Reads use the Gno JS clients (queries and Render calls). The realm’s own Render() page remains available as a no-frontend fallback and for judges. Check Adena’s current developer docs for the contract-call API, since the examples we found are older.

## 14. Gno implementation notes

- State-changing realm functions are crossing functions that take a realm value first. GnoSwap’s docs show calls like Delegate(cross(cur), ...). Confirm exact syntax by compiling against the live packages.
- The vault must approve gov/staker to spend its GNS before calling Delegate.
- Call GnoSwap through public proxy package paths, not versioned implementation paths (v1, v2). Implementations get upgraded behind the proxies.
- Amounts are int64 in GnoSwap’s API. Guard against overflow and negative values.
- Pre-validate everything. Assume a panic in a cross-realm call aborts the whole transaction.
- Never store a realm value. GnoSwap and system realms explicitly reject stale or spoofed realm values.
- Deploy under your own address namespace. Anyone can deploy under their own address, so no name registration is needed.
- Resolve @usernames with r/sys/users (ResolveName) at order creation and store the address too, so later name changes cannot redirect payments.
- Token paths: GNS is gno.land/r/gnoswap/gns, and wrapped GNOT is gno.land/r/gnoland/wugnot (as used in GnoSwap’s own configuration).
- Use gnomcp for building and for its audit skill, and read the Gno security guide for realm authors.

## 15. Testing

- Unit tests for the accounting package: each invariant in section 6, rounding at small amounts, accumulator overflow, many owners.
- Scenario tests in the realm: shortfall and catch-up, capital cap, reserve floor, exit then claim, Guard on each rule with mocked settings.
- An Onyx integration script: deposit, wait, Harvest, Tick, verify balances and events.
- A demo script with short periods.
- A security pass with the gno-audit skill before submitting.

## 16. Risks and honest limits

- Yield may be small or zero on testnet, because it depends on swap volume. We cannot see live volume from documentation.
- Yield is paid in several tokens, not GNS.
- Principal is protected in GNS units, not dollar value. A falling GNS price is not addressed.
- GnoSwap’s admin or governance can change lockup, fee splits and halt levels. That is exactly what Guard watches, and also a dependency risk.
- GnoSwap is audited (OpenZeppelin’s core audit December 2025 and an extended audit that reports all 24 findings resolved, plus a Prune audit). Those reports describe code from about a year ago, and the code has changed since.
- Ecosystem size is small: a DefiLlama submission showed roughly $0.84M in pools and $0.2M of staked GNS.
- Checks run about every 15 minutes. Guard cannot beat a halt or an exploit.
- If our keeper is down, payments are delayed. Anyone can call Tick, but no alert fires for those.
- Onyx is a testnet. It can be upgraded or reset.
- Capital-funded payouts reduce principal. The reserve earns nothing.

## 17. Schedule and gates

Today is December 7. The deadline is December 18, 01:00 UTC, so aim to submit on December 17.

- Dec 7–8: live checks (section 19). Gates: G1 yield exists on Onyx, G2 settings are readable from a contract, G3 the lockup is workable for a demo.
- Dec 9–11: accounting package and vault, one owner first.
- Dec 12: multi-owner, funding modes, arrears.
- Dec 13: mandate and Guard.
- Dec 14: keeper and Telegram. Decide on break-glass.
- Dec 14–15: front end.
- Dec 16: deploy to Onyx, run real transactions, finish README.
- Dec 17: demo video and submission.

If G1 fails, generate real fee volume by swapping through GnoSwap’s router on Onyx. The fees are real, the volume is ours, and we say so. We do not fake yield.

## 18. Scope

In: GNS deposits, gov/staker staking, fee-token yield ledgers, standing orders with two funding modes, mandate with rules R1–R3, keeper, Telegram alerts, Render() page, thin front end.

Out for v1: privacy features, quantum-proof claims, Rust, our own token, AMM or oracle, LP farming, AI that makes decisions, early-warning governance watching, session keys, per-user Telegram messages, auto-unstake refills.

## 19. Live checks to run first

Run against Onyx (adjust package paths if a call fails):

```
gnokey query vm/qeval -remote 'https://rpc.onyx.testnets.gno.land:443' -data 'gno.land/r/gnoswap/emission.GetAllDistributionBpsPct()'
gnokey query vm/qeval -remote 'https://rpc.onyx.testnets.gno.land:443' -data 'gno.land/r/gnoswap/gov/staker.GetUnDelegationLockupPeriod()'
gnokey query vm/qeval -remote 'https://rpc.onyx.testnets.gno.land:443' -data 'gno.land/r/gnoswap/halt/v1.IsHaltedWithdraw()'
```

Then:

- Swap a small amount through GnoSwap’s router on Onyx, and check that protocol fees appear for a governance staker.
- Delegate a small amount of GNS from a wallet and read GetClaimableRewardByAddress after some blocks.
- Write a throwaway realm that calls the three getters above, to prove another realm can read them.

## 20. Submission checklist

- Deployed and working on the Onyx testnet, with the deployment link.
- Public repository.
- A genuine Gno component (realm and p/ package).
- README covering what it does, how to use it, and the honest limits.
- Demo video showing deposit, an order being paid, a failure alert and a Guard trigger.
- Short project description.
- Name does not start with “Gno”.

## 21. References

- GnoSwap gov/staker source: https://gno.land/r/gnoswap/gov/staker/$source
- GnoSwap emission README: https://gno.land/r/gnoswap/emission/$source&file=README.md
- GnoSwap protocol\_fee on Onyx: https://onyx.testnets.gno.land/r/gnoswap/protocol\_fee/v2
- GnoSwap halt realm: https://gno.land/r/gnoswap/halt/v1$source
- Gno networks: https://docs.gno.land/resources/gnoland-networks
- tx-indexer: https://github.com/onbloc/tx-indexer
- Awesome Gno: https://github.com/gnoverse/awesome-gno
- Vercel cron limits: https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing
- Vercel Schedules limits: https://vercel.com/docs/schedules/limits
- GnoSwap audit: https://www.openzeppelin.com/news/gnoswap-audit
- GnoSwap extended audit: https://www.openzeppelin.com/news/gnoswap-extended-audit
- DefiLlama GnoSwap adapter: https://github.com/DefiLlama/DefiLlama-Adapters/pull/21739
- Community post on keys and quantum: https://gno.land/r/nym-nobody777/blog:p/quantum-ai-keys
