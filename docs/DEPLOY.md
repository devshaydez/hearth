# Deploying Hearth to Onyx

Everything deploys from the repo root with one script:

```
.\scripts\deploy.ps1
```

It deploys, in order: `hearthacct`, `hearthrules`, `hearth_payees`,
`hearth_guard`, `hearth_vault`, `hearth_status`. It asks for the key password
each time and stops at the first error.

## Fixing a bug after deploying

A deployed package cannot be overwritten. To ship a fix, change the package
path (for example `hearth_vault` -> `hearth_vault2`), update the imports and
the `VaultAddr` constant in `r/hearth_vault`, and deploy again. Early on, expect
to do this a few times. Only the final version's addresses go in the README.

## After deploying

- Open the realm pages in a browser (`/r/<addr>/hearth_status`).
- Run the walkthrough in `docs/WALKTHROUGH.md` to deposit, add an order, harvest
  and tick.

Use a burner key only. Never commit mnemonics, keys or `.env` files.
