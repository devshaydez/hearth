# Walkthrough: try Hearth by hand on Onyx

Amounts have 6 decimals: 1 GNS = 1000000. Run each command in PowerShell
(`--%` after `gnokey` keeps quotes intact). Use the burner key only.

Vault address: `g1ka8p0yf39ec7zpndalekvfgx4w5yxhc00hyuad`
(only valid if deployed at `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault`).

## 1. Let the vault pull your GNS, then deposit

```
gnokey --% maketx call -pkgpath "gno.land/r/gnoswap/gns" -func "Approve" -args "g1ka8p0yf39ec7zpndalekvfgx4w5yxhc00hyuad" -args "20000000" -gas-fee "1000000ugnot" -gas-wanted "150000000" -broadcast -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" burner-gno

gnokey --% maketx call -pkgpath "gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault" -func "Deposit" -args "20000000" -args "5000000" -gas-fee "1000000ugnot" -gas-wanted "200000000" -broadcast -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" burner-gno
```

That deposits 20 GNS, keeps 5 GNS as a liquid reserve and stakes 15 GNS.

## 2. Set the mandate (lockup limit 7 days, exit if broken; stall window 1 day)

```
gnokey --% maketx call -pkgpath "gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault" -func "SetMandate" -args "604800" -args "true" -args "86400" -args "false" -gas-fee "1000000ugnot" -gas-wanted "150000000" -broadcast -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" burner-gno
```

## 3. Add a standing order (pay yourself 1 GNS every 120 seconds, yield only)

Paying your own address needs no acceptance. For another payee, they must
first call `hearth_payees.Accept` after you call `Propose`.

```
gnokey --% maketx call -pkgpath "gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault" -func "AddOrder" -args "g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax" -args "gno.land/r/gnoswap/gns.GNS" -args "0" -args "1000000" -args "120" -args "0" -args "0" -args "0" -gas-fee "1000000ugnot" -gas-wanted "150000000" -broadcast -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" burner-gno
```

Arguments: payee, token, kind (0 fixed, 1 percent), amount (or basis points),
period in seconds, funding (0 yield only, 1 yield then capital), capital cap,
reserve floor.

## 4. Run the vault: harvest, then tick

```
gnokey --% maketx call -pkgpath "gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault" -func "Harvest" -gas-fee "1000000ugnot" -gas-wanted "200000000" -broadcast -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" burner-gno

gnokey --% maketx call -pkgpath "gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault" -func "Tick" -args "g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax" -gas-fee "1000000ugnot" -gas-wanted "200000000" -broadcast -chainid "onyx-1" -remote "https://rpc.onyx.testnets.gno.land:443" burner-gno
```

If there is no yield yet, `Tick` records the order as failed with
`INSUFFICIENT_YIELD` and the amount stays owed. That is the intended behaviour.

## 5. Look at it

Open in a browser: `/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_status`
and `/hearth_vault`, `/hearth_guard`, `/hearth_payees` on the Onyx gnoweb.
