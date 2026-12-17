param(
    [Parameter(Mandatory)][string]$Apk,
    [Parameter(Mandatory)][string]$Signer,
    [switch]$Release
)
$ErrorActionPreference = 'Stop'
# Update only after an authorized signing key rotation.
$expected = '5798ef8472fc07441874312b71e67400be163f4fc5683029b79eb6e725c624bf'
$report = & $Signer verify --print-certs $Apk
if ($LASTEXITCODE) { throw 'APK signature verification failed.' }
$digests = @($report | Select-String '^Signer #\d+ certificate SHA-256 digest: ([0-9a-f]{64})$')
if ($digests.Count -ne 1) { throw 'Expected exactly one APK signing certificate.' }
$actual = $digests[0].Matches[0].Groups[1].Value
if ($Release -and $actual -ne $expected) {
    throw "Unexpected release certificate SHA-256: $actual. APK export blocked."
}
Write-Output "Verified APK certificate SHA-256: $actual"
