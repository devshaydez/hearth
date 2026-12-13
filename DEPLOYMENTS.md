# Deployments

Network: Gno.land Onyx testnet, chain id `onyx-1`
RPC: `https://rpc.onyx.testnets.gno.land:443`
Deployer: `g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax`
Explorer: https://onyx.testnets.gno.land

## Current set (v2)

| Package | Path | Deploy gas | Deploy tx |
| --- | --- | --- | --- |
| Payees | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_payees2` | 7.72M | `wFuo8waSTrKgfAxZpVGLmNhseVec/TFxkr+HyFmXmPs=` |
| Vault | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2` | 41.07M | `wPwxU+7YHsquDqoLF0kP57Pw9qWn4R7axz7iZ6ZVfRE=` |
| Status | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_status2` | 4.12M | `NmlPelT288bkinbga9nqY5nJYswU35mPvvO45W72ZNg=` |
| Usernames | `gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_names` | 3.79M | `WNs1Hzp9RugzJtxDJK1K2y2ZcEKUL92hBXC3fwbIxH8=` |

Shared with v1: `p/hearthacct`, `p/hearthrules`, `r/hearth_guard` under the same deployer path.

Vault address: `g13p5u78lrgu09m9g5p66rhv0r3y2skar63nhpc9`

## Measured gas

| Action | Gas used |
| --- | --- |
| Approve GNS | 8.5M |
| Deposit (stake + reserve) | 71.7M |
| Harvest, fees collected (GNS and wugnot) | 116.6M |
| Harvest, nothing new | 42.7M |
| Tick, three orders processed | 37.4M |
| Add order | 7.7M to 8.0M |
| Pause, resume or cancel an order | 8.3M to 9.1M |

The first deposit into the v2 vault: tx `DMmZg8TYOemV4bNkANn5rBVnptdM/xY83LQ0IDxDyCE=` (6 GNS, 1 GNS kept as reserve).

## Check the vault

```
gnokey query vm/qeval -remote https://rpc.onyx.testnets.gno.land:443 \
  -data 'gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2.Info()'
gnokey query vm/qeval -remote https://rpc.onyx.testnets.gno.land:443 \
  -data 'gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2.Audit()'
```
