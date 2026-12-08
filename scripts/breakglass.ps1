# Helpers for Hearth's break-glass exit. Dot-source it, then call the functions:
#   . .\scripts\breakglass.ps1
#   New-BreakGlassSecret                       # once, at setup
#   Get-PanicCommitHash -Secret ... -Dest g1... -Nonce ...   # in an emergency
#
# The SECRET must live OFF the wallet that holds the vault account (paper, a
# password manager). Never commit it and never paste it anywhere public.

function Get-Sha256Hex([string]$Text) {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
    $hash = [System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes)
    return ([System.BitConverter]::ToString($hash) -replace '-', '').ToLower()
}

function New-BreakGlassSecret {
    $raw = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($raw)
    $secret = ([System.BitConverter]::ToString($raw) -replace '-', '').ToLower()
    Write-Host "SECRET (write it down, keep it off this wallet): $secret" -ForegroundColor Yellow
    Write-Host "HASH   (this is what you store on-chain with SetBreakGlass): $(Get-Sha256Hex $secret)"
}

function Get-PanicCommitHash([string]$Secret, [string]$Dest, [string]$Nonce) {
    # must match the contract: sha256(secret + "|" + destination + "|" + nonce)
    return Get-Sha256Hex "$Secret|$Dest|$Nonce"
}
