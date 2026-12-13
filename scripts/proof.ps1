# Runs every payment scenario against the live vault and records each
# transaction hash in docs/PROOF-LOG.md.
#
#   .\scripts\proof.ps1
#
# Takes about five minutes (it waits for orders to fall due). It uses small
# amounts, pays only your own address, and cancels the test orders at the end.
# gnokey asks for your key password on each step; nothing is stored.

param(
    [string]$Key = "burner-gno",
    [string]$Addr = "g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax",
    [string]$Remote = "https://rpc.onyx.testnets.gno.land:443",
    [string]$ChainId = "onyx-1",
    [string]$Unaccepted = "g1ka8p0yf39ec7zpndalekvfgx4w5yxhc00hyuad"
)

$Vault = "gno.land/r/$Addr/hearth_vault2"
$Gns = "gno.land/r/gnoswap/gns.GNS"
$Log = Join-Path $PSScriptRoot "..\docs\PROOF-LOG.md"

if (-not (Test-Path $Log)) {
    "# Proof log`n`nEvery row is a real transaction on Onyx (chain onyx-1), sent by scripts/proof.ps1.`n`n| Time (UTC) | Scenario | Result | Transaction hash |`n| --- | --- | --- | --- |" | Set-Content $Log
}

function Step([string]$Label, [string]$Func, [string[]]$FnArgs, [bool]$ExpectReject = $false) {
    $cmd = @("maketx", "call", "-pkgpath", $Vault, "-func", $Func)
    foreach ($a in $FnArgs) { $cmd += @("-args", $a) }
    $cmd += @("-gas-fee", "1000000ugnot", "-gas-wanted", "200000000", "-broadcast", "-chainid", $ChainId, "-remote", $Remote, $Key)
    $out = ""
    for ($try = 1; $try -le 3; $try++) {
        $out = ((& gnokey @cmd 2>&1 | ForEach-Object { Write-Host "$_" -ForegroundColor DarkGray; "$_" }) -join "`n")
        if ($out -notmatch "no such host|deadline exceeded|timed out|connection reset") { break }
        Write-Host "    network hiccup, retrying..." -ForegroundColor DarkYellow
        Start-Sleep -Seconds 5
    }
    $time = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd HH:mm:ss")
    $hash = ""
    if ($out -match "TX HASH:\s*(\S+)") { $hash = $Matches[1] }
    $ok = $out -match "OK!"
    if ($ok) { $res = "Accepted" } else {
        $line = ($out -split "`n" | Where-Object { $_ -match "panic|rror|Data:|unable|invalid|insufficient" -and $_ -notmatch "FullyQualifiedErrorId|CategoryInfo" } | Select-Object -First 1)
        if (-not $line) { $line = "rejected" }
        $res = "Rejected: " + $line.Trim().Substring(0, [Math]::Min(110, $line.Trim().Length))
    }
    $tag = if ($ExpectReject) { "$Label (expected to be blocked)" } else { $Label }
    "| $time | $tag | $res | $hash |" | Add-Content $Log
    Write-Host ("{0,-52} {1}" -f $Label, $res)
    if (-not $ok -and -not $ExpectReject) { Write-Host ("    full reply: " + (($out -split "`n" | Select-Object -First 6) -join " | ")) -ForegroundColor DarkYellow }
    $id = $null
    if ($out -match "\((\d+) int\)") { $id = $Matches[1] }
    return $id
}

Write-Host "Scenario run started. Results go to docs/PROOF-LOG.md`n"
Step "Harvest GnoSwap fees" "Harvest" @() | Out-Null
$a = Step "Add fixed order (0.000001 GNS every 60s)" "AddOrder" @($Addr, $Gns, "0", "1", "60", "0", "0", "0")
$b = Step "Add percent order (50% of new yield every 60s)" "AddOrder" @($Addr, $Gns, "1", "5000", "60", "0", "0", "0")
Step "Add order to a payee who has not accepted" "AddOrder" @($Unaccepted, $Gns, "0", "1", "60", "0", "0", "0") $true | Out-Null
Step "Add percent order above 100%" "AddOrder" @($Addr, $Gns, "1", "10001", "60", "0", "0", "0") $true | Out-Null

Write-Host "`nWaiting 70 seconds for the orders to fall due..."
Start-Sleep -Seconds 70
Step "Harvest before the run" "Harvest" @() | Out-Null
Step "Run payouts (Tick)" "Tick" @($Addr) | Out-Null
Step "Run payouts again at once" "Tick" @($Addr) $true | Out-Null

if ($a) {
    Step "Pause order $a" "PauseOrder" @($a) | Out-Null
    Write-Host "`nWaiting 65 seconds with the order paused..."
    Start-Sleep -Seconds 65
    Step "Run payouts with the order paused" "Tick" @($Addr) | Out-Null
    Step "Resume order $a" "ResumeOrder" @($a) | Out-Null
    Step "Cancel order $a" "CancelOrder" @($a) | Out-Null
}
if ($b) { Step "Cancel order $b" "CancelOrder" @($b) | Out-Null }

Write-Host "`nDone. Open docs\PROOF-LOG.md and send it to me."
