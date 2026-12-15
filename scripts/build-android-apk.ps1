param([switch]$Release)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$toolsRoot = Join-Path $env:TEMP 'warehouse-android-tools'
if (-not $env:JAVA_HOME -and (Test-Path "$toolsRoot\java")) {
    $env:JAVA_HOME = (Get-ChildItem "$toolsRoot\java" -Directory | Select-Object -First 1).FullName
}
if (-not $env:ANDROID_HOME -and (Test-Path "$toolsRoot\sdk")) {
    $env:ANDROID_HOME = "$toolsRoot\sdk"
}
if (-not $env:NDK_HOME -and (Test-Path "$env:ANDROID_HOME\ndk")) {
    $env:NDK_HOME = (Get-ChildItem "$env:ANDROID_HOME\ndk" -Directory | Sort-Object Name -Descending | Select-Object -First 1).FullName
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
$buildArguments = @('tauri', 'android', 'build', '--apk', '--target', 'aarch64')
if (-not $Release) { $buildArguments += '--debug' }
npm exec -- @buildArguments
if ($LASTEXITCODE -ne 0) { throw 'Android APK build failed.' }
$destination = New-Item -ItemType Directory -Force 'release/android'
Get-ChildItem 'src-tauri/gen/android/app/build/outputs/apk' -Filter '*.apk' -Recurse |
    Copy-Item -Destination $destination.FullName
