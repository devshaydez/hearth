# Deploys every Hearth package and realm to the Onyx testnet, in dependency
# order, and stops at the first failure so you can paste the error.
#
# Usage (PowerShell, from the repo root):
#   .\scripts\deploy.ps1                      # deploy everything
#   .\scripts\deploy.ps1 -Only hearth_vault   # redeploy one piece (see note)
#   .\scripts\deploy.ps1 -V2                   # deploy version 2 (docs/V2.md)
#
# Note: a deployed package cannot be overwritten. To fix a bug you deploy a
# new version under a new path (see docs/DEPLOY.md).

param(
    [string]$Key = "burner-gno",
    [string]$Addr = "g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax",
    [string]$Remote = "https://rpc.onyx.testnets.gno.land:443",
    [string]$ChainId = "onyx-1",
    [string]$GasWanted = "200000000",
    [string]$Only = "",
    [string]$GasFee = "250000ugnot",  # was 1 GNOT per transaction; 200M gas needs about 0.2 GNOT
    [switch]$V2,
    [switch]$Mainnet,   # deploy the full current set to gnoland-1
    [switch]$Estimate   # simulate only: show gas and storage cost, send nothing
)

if ($Mainnet) {
    $Remote = "https://rpc.gno.land:443"
    $ChainId = "gnoland-1"
}

# Version 2 (pause, resume, edit, move reserve, activity log, usernames). The
# packages and the guard from version 1 are reused. Run with -V2.
$v1 = @(
    @{ Name = "hearthacct";   Path = "gno.land/p/$Addr/hearthacct";   Dir = "p/hearthacct" },
    @{ Name = "hearthrules";  Path = "gno.land/p/$Addr/hearthrules";  Dir = "p/hearthrules" },
    @{ Name = "hearth_payees";Path = "gno.land/r/$Addr/hearth_payees";Dir = "r/hearth_payees" },
    @{ Name = "hearth_guard"; Path = "gno.land/r/$Addr/hearth_guard"; Dir = "r/hearth_guard" },
    @{ Name = "hearth_vault"; Path = "gno.land/r/$Addr/hearth_vault"; Dir = "r/hearth_vault" },
    @{ Name = "hearth_status";Path = "gno.land/r/$Addr/hearth_status";Dir = "r/hearth_status" }
)
$stepsV2 = @(
    @{ Name = "hearth_payees2"; Path = "gno.land/r/$Addr/hearth_payees2"; Dir = "r/hearth_payees2" },
    @{ Name = "hearth_vault2";  Path = "gno.land/r/$Addr/hearth_vault2";  Dir = "r/hearth_vault2" },
    @{ Name = "hearth_status2"; Path = "gno.land/r/$Addr/hearth_status2"; Dir = "r/hearth_status2" },
    @{ Name = "hearth_names";   Path = "gno.land/r/$Addr/hearth_names";   Dir = "r/hearth_names" }
)
# Mainnet has nothing deployed yet, so it gets everything the current version
# needs, in dependency order.
$stepsMain = @(
    @{ Name = "hearthacct";      Path = "gno.land/p/$Addr/hearthacct";      Dir = "p/hearthacct" },
    @{ Name = "hearthrules";     Path = "gno.land/p/$Addr/hearthrules";     Dir = "p/hearthrules" },
    @{ Name = "hearth_guard";    Path = "gno.land/r/$Addr/hearth_guard";    Dir = "r/hearth_guard" },
    @{ Name = "hearth_payees2";  Path = "gno.land/r/$Addr/hearth_payees2";  Dir = "r/hearth_payees2" },
    @{ Name = "hearth_vault2";   Path = "gno.land/r/$Addr/hearth_vault2";   Dir = "r/hearth_vault2" },
    @{ Name = "hearth_status2";  Path = "gno.land/r/$Addr/hearth_status2";  Dir = "r/hearth_status2" },
    @{ Name = "hearth_names";    Path = "gno.land/r/$Addr/hearth_names";    Dir = "r/hearth_names" }
)
$steps = if ($Mainnet) { $stepsMain } elseif ($V2) { $stepsV2 } else { $v1 }
$extra = @()
if ($Estimate) { $extra = @("-simulate", "only") } else { $extra = @("-broadcast") }

foreach ($s in $steps) {
    if ($Only -ne "" -and $s.Name -ne $Only) { continue }
    Write-Host ""
    Write-Host "=== Deploying $($s.Name) -> $($s.Path)" -ForegroundColor Cyan
    gnokey maketx addpkg `
        -pkgpath $s.Path `
        -pkgdir $s.Dir `
        -gas-fee $GasFee `
        -gas-wanted $GasWanted `
        @extra `
        -chainid $ChainId `
        -remote $Remote `
        $Key
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAILED at $($s.Name). Copy everything above and send it to Claude." -ForegroundColor Red
        exit 1
    }
}
Write-Host ""
Write-Host "All done." -ForegroundColor Green
