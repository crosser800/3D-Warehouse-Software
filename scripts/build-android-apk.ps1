param([switch]$Release, [switch]$Unsigned)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$toolsRoot = Join-Path $env:TEMP 'warehouse-android-tools'
if (-not $env:JAVA_HOME -and (Test-Path "$toolsRoot\java")) {
    $env:JAVA_HOME = (Get-ChildItem "$toolsRoot\java" -Directory | Select-Object -First 1).FullName
}
if (-not $env:ANDROID_HOME -and (Test-Path "$toolsRoot\sdk")) {
    $env:ANDROID_HOME = "$toolsRoot\sdk"
}
if (-not $env:ANDROID_HOME -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) {
    $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
}
if (-not $env:NDK_HOME -and (Test-Path "$env:ANDROID_HOME\ndk")) {
    $env:NDK_HOME = (Get-ChildItem "$env:ANDROID_HOME\ndk" -Directory | Sort-Object Name -Descending | Select-Object -First 1).FullName
}
if (-not $env:NDK_HOME -and (Test-Path "$toolsRoot\android-ndk-r27d")) {
    $env:NDK_HOME = "$toolsRoot\android-ndk-r27d"
}
if ($Unsigned -and !$Release) { throw '-Unsigned requires -Release.' }
$signingRoot = Join-Path $env:LOCALAPPDATA '3D-Warehouse\signing'
if ($Release -and !$Unsigned) {
    $keystore = $env:WAREHOUSE_KEYSTORE
    $aliasName = $env:WAREHOUSE_KEY_ALIAS
    if (!$keystore -and !$aliasName -and !$env:WAREHOUSE_STORE_PASSWORD) {
        $keystore = Join-Path $signingRoot 'warehouse-release.p12'
        $aliasName = 'warehouse-release'
        $protectedFile = Join-Path $signingRoot 'password.dpapi'
    }
    if (!$keystore -or !$aliasName -or (!$env:WAREHOUSE_STORE_PASSWORD -and !(Test-Path -LiteralPath "$protectedFile" -PathType Leaf))) {
        throw 'Set WAREHOUSE_KEYSTORE, WAREHOUSE_KEY_ALIAS and WAREHOUSE_STORE_PASSWORD, or use -Release -Unsigned.'
    }
    if (!(Test-Path -LiteralPath $keystore -PathType Leaf)) { throw 'Release keystore missing.' }
    $storePassword = $env:WAREHOUSE_STORE_PASSWORD
    $keyPassword = $env:WAREHOUSE_KEY_PASSWORD
    $env:WAREHOUSE_STORE_PASSWORD = $null
    $env:WAREHOUSE_KEY_PASSWORD = $null
}
foreach ($required in @('JAVA_HOME', 'ANDROID_HOME', 'NDK_HOME')) {
    $toolPath = [Environment]::GetEnvironmentVariable($required)
    if (-not $toolPath -or -not (Test-Path $toolPath)) { throw "Set $required to the installed Android build tool directory." }
}
if (-not (Test-Path 'src-tauri/gen/android')) {
    npm run android:init
    if ($LASTEXITCODE -ne 0) { throw 'Android initialization failed.' }
}
$env:TAURI_ENV_PLATFORM = 'android'
Remove-Item Env:TAURI_DEV_HOST -ErrorAction SilentlyContinue
$buildArguments = @('tauri', 'android', 'build', '--apk', '--target', 'aarch64')
if (-not $Release) { $buildArguments += '--debug' }
npm exec -- @buildArguments
if ($LASTEXITCODE -ne 0) { throw 'Android APK build failed.' }
$variant = if ($Release) { 'release' } else { 'debug' }
$folder = "src-tauri/gen/android/app/build/outputs/apk/universal/$variant"
$metadata = Get-Content "$folder/output-metadata.json" -Raw | ConvertFrom-Json
$config = Get-Content 'src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
if ($metadata.applicationId -ne $config.identifier -or $metadata.variantName -ne "universal$variant" -or
    $metadata.elements.Count -ne 1 -or $metadata.elements[0].versionName -ne $config.version) {
    throw 'Unexpected APK variant, identifier or version.'
}
$apk = Join-Path $folder ([IO.Path]::GetFileName($metadata.elements[0].outputFile))
$tools = (Get-ChildItem "$env:ANDROID_HOME/build-tools" -Directory |
    Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1).FullName
$info = & "$tools/aapt.exe" dump badging $apk
if ($LASTEXITCODE -or !($info -match "^native-code: 'arm64-v8a'\s*$")) { throw 'Expected an ARM64 APK.' }
$manifest = & "$tools/aapt.exe" dump xmltree $apk AndroidManifest.xml
if ($LASTEXITCODE -or !($manifest -match 'android:allowBackup.*\)0x0$') -or !($manifest -match 'android:usesCleartextTraffic.*\)0x0$') -or
    ($Release -and ($manifest -match 'android:debuggable.*0xffffffff'))) { throw 'Unsafe Android build flags.' }
$destination = New-Item -ItemType Directory -Force 'release/android'
$suffix = if ($Unsigned) { 'release-unsigned' } else { $variant }
$output = Join-Path $destination.FullName "3D-Warehouse-$($config.version)-arm64-$suffix.apk"
if ($Release -and !$Unsigned) {
    $signed = Join-Path $env:TEMP ("warehouse-" + [guid]::NewGuid() + ".apk")
    try {
        if ($protectedFile) {
            $secret = Get-Content $protectedFile -Raw | ConvertTo-SecureString
            $storePassword = [System.Net.NetworkCredential]::new('', $secret).Password
        }
        $env:WAREHOUSE_STORE_PASSWORD = $storePassword
        $env:WAREHOUSE_KEY_PASSWORD = if ($keyPassword) { $keyPassword } else { $storePassword }
        & "$tools/apksigner.bat" sign --ks $keystore --ks-key-alias $aliasName --ks-pass env:WAREHOUSE_STORE_PASSWORD --key-pass env:WAREHOUSE_KEY_PASSWORD --v4-signing-enabled false --out $signed $apk
        if ($LASTEXITCODE) { throw 'Release signing failed.' }
    } finally {
        $env:WAREHOUSE_STORE_PASSWORD = $null
        $env:WAREHOUSE_KEY_PASSWORD = $null
    }
    $apk = $signed
}
try {
    if (!$Unsigned) {
        & "$PSScriptRoot/verify-android-signer.ps1" -Apk $apk -Signer "$tools/apksigner.bat" -Release:$Release
    }
    Copy-Item -LiteralPath $apk -Destination $output
} finally {
    if ($signed) { Remove-Item -LiteralPath $signed }
}
Get-FileHash -LiteralPath $output
