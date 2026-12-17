$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $projectRoot

$tauriConfig = Get-Content 'src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
$installerScript = Get-Content 'src-tauri/installer/warehouse.nsi' -Raw
$version = $tauriConfig.version
if ($installerScript -notmatch [regex]::Escape("!define APP_VERSION `"$version`"")) {
    throw 'The NSIS version does not match the Tauri version.'
}

& npx.cmd tauri build --no-bundle
if ($LASTEXITCODE -ne 0) { throw 'The Tauri production build failed.' }

$binaryPath = Join-Path $projectRoot 'src-tauri/target/release/3D-Web-Warehouse.exe'
$frontendPath = Join-Path $projectRoot 'dist/index.html'
$html = Get-Content $frontendPath -Raw
$assetName = [regex]::Match($html, '/assets/(index-[^"/]+\.js)').Groups[1].Value
if (-not $assetName) { throw 'Could not find the built frontend asset in dist/index.html.' }
$binaryText = [System.Text.Encoding]::GetEncoding(28591).GetString([System.IO.File]::ReadAllBytes($binaryPath))
if (-not $binaryText.Contains($assetName)) {
    throw "The Warehouse executable does not contain $assetName. Refusing to create a development-only installer."
}

$nsis = @('C:\Program Files (x86)\NSIS\makensis.exe', 'C:\Program Files\NSIS\makensis.exe') |
    Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $nsis) { throw 'NSIS is not installed. Install NSIS on the build PC.' }

$bundleDir = Join-Path $projectRoot 'src-tauri/target/release/bundle/nsis'
New-Item -ItemType Directory -Path $bundleDir -Force | Out-Null
& "$PSScriptRoot/sign-windows.ps1" -File $binaryPath
& $nsis 'src-tauri/installer/warehouse.nsi'
if ($LASTEXITCODE -ne 0) { throw 'NSIS failed to package the installer.' }

$installer = Join-Path $bundleDir "3D-Web-Warehouse_${version}_x64-setup.exe"
& "$PSScriptRoot/sign-windows.ps1" -File $installer
$hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash
$fileName = Split-Path $installer -Leaf
$url = "https://github.com/crosser800/3D-Warehouse-Software/releases/download/v$version/$fileName"
$notes = 'Updated warehouse interface, draft protection, role controls, stock history retention and on-demand 3D rendering.'
$cert = (Get-AuthenticodeSignature -LiteralPath $installer).SignerCertificate
$private = Get-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)"
$rsa = [Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($private)
try {
    $message = [Text.Encoding]::UTF8.GetBytes((@($version,$url,$hash,$notes) -join "`n"))
    $signature = $rsa.SignData($message, [Security.Cryptography.HashAlgorithmName]::SHA256, [Security.Cryptography.RSASignaturePadding]::Pkcs1)
} finally { $rsa.Dispose() }
$manifest = [ordered]@{version=$version;installerUrl=$url;sha256=$hash;releaseNotes=$notes;signature=[Convert]::ToBase64String($signature)}
$outDir = New-Item -ItemType Directory -Force 'release/3D-Web-Warehouse'
Copy-Item -LiteralPath $installer -Destination $outDir.FullName
[IO.File]::WriteAllText("$projectRoot/latest.json", ($manifest | ConvertTo-Json) + "`n")
Write-Host "Installer: $installer"
Write-Host "SHA-256: $hash"
