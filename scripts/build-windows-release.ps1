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
& $nsis 'src-tauri/installer/warehouse.nsi'
if ($LASTEXITCODE -ne 0) { throw 'NSIS failed to package the installer.' }

$installer = Join-Path $bundleDir "3D-Web-Warehouse_${version}_x64-setup.exe"
$hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash
Write-Host "Installer: $installer"
Write-Host "SHA-256: $hash"
