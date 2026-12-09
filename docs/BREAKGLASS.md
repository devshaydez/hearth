# Break-glass exit

Purpose: get your money out if the wallet key that controls your vault account
can no longer be trusted (stolen, leaked, or about to be broken).

This is an application-level second factor. It does not change the chain's
signature scheme and it is not quantum-proof. It is additive to whatever the
chain itself does.

## How it works

1. **Setup (once, before you need it).** Generate a secret with
   `New-BreakGlassSecret` (see `scripts/breakglass.ps1`). Keep the SECRET on
   paper or in a password manager, never on the wallet that holds the account.
   Store its hash on-chain: `SetBreakGlass(secretHash)`.
2. **Emergency.** From a fresh, safe wallet:
   1. Pick a destination address you control and a random nonce.
   2. Compute `h = sha256(secret|destination|nonce)` with `Get-PanicCommitHash`.
   3. Send `PanicCommit(owner, h)`.
   4. Wait at least 10 seconds, then send
      `PanicReveal(owner, secret, destination, nonce)`.
3. **Effect of the reveal.** The account is frozen: the old key can no longer
   deposit, withdraw, add orders or change the mandate. All orders are
   cancelled. The liquid reserve and any credited yield are sent to the
   destination at once. The staked principal starts unstaking; after GnoSwap's
   lockup, `ClaimBreakGlass(owner)` (anyone can call it) pays it to the
   destination and nowhere else.

## Why it is built this way

- Commits are keyed by (owner, sender). A thief holding the owner's key cannot
  overwrite a commit sent from another wallet.
- The commit binds the destination, so someone who sees the reveal in the
  mempool cannot redirect the money.
- The secret is only ever on-chain as a hash until the reveal.

## Honest limits

- It cannot stop a thief who acts first. Before the reveal, a thief with the
  owner key can still call `ReserveWithdraw` and start their own withdrawal.
  Break-glass protects the staked principal and later actions, not funds the
  thief has already moved.
- The staked principal still waits out GnoSwap's lockup (7 days at present).
- If you lose the secret, there is no recovery through this path.
- After the reveal the secret is public, so the account is frozen for good.
