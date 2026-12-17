param([Parameter(Mandatory)][string]$File)
$ErrorActionPreference = 'Stop'
$public = [Security.Cryptography.X509Certificates.X509Certificate2]::new((Resolve-Path "$PSScriptRoot/../WarehouseLauncher/electron/publisher.cer").Path)
$tool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" | Sort-Object FullName -Descending | Select-Object -First 1
if (!$tool) { throw 'Windows SDK SignTool is required.' }
& $tool.FullName sign /fd SHA256 /sha1 $public.Thumbprint $File
if ($LASTEXITCODE) { throw 'Windows signing failed.' }
$signature = Get-AuthenticodeSignature -LiteralPath $File
$untrustedRoot = $signature.StatusMessage -match 'terminated in a root certificate which is not trusted'
if ($signature.SignerCertificate.Thumbprint -ne $public.Thumbprint -or ($signature.Status -ne 'Valid' -and !$untrustedRoot)) {
    throw "Unexpected Authenticode signature: $($signature.Status)"
}
