$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskJava = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin/java.exe' } else { 'java' }
$taskVersionOutput = & $taskJava -version 2>&1 | Out-String
if ($taskVersionOutput -notmatch 'version "(\d+)') { throw 'JDK 17+ diperlukan.' }
if ([int]$Matches[1] -lt 17) { throw 'UangKos membutuhkan JDK 17+. Pilih Embedded JDK Android Studio.' }
$taskGradleHome = if ($env:GRADLE_USER_HOME) { $env:GRADLE_USER_HOME } else { Join-Path $env:USERPROFILE '.gradle' }
$taskCache = Join-Path $taskGradleHome 'uangkos-bootstrap'
$taskDist = Join-Path $taskCache 'gradle-8.9'
if (-not (Test-Path "$taskDist/bin/gradle.bat")) {
    New-Item -ItemType Directory -Force -Path $taskCache | Out-Null
    $taskZip = Join-Path $taskCache 'gradle-8.9-bin.zip'
    if (-not (Test-Path $taskZip)) { Invoke-WebRequest 'https://services.gradle.org/distributions/gradle-8.9-bin.zip' -OutFile $taskZip }
    if ((Get-FileHash $taskZip -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'd725d707bfabd4dfdc958c624003b3c80accc03f7037b5122c4b1d0ef15cecab') { throw 'Checksum Gradle tidak sesuai.' }
    Expand-Archive -Path $taskZip -DestinationPath $taskCache -Force
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskWrapper = Join-Path $taskRoot 'gradle/wrapper/gradle-wrapper.jar'
if (-not (Test-Path $taskWrapper)) {
    $taskArchive = [IO.Compression.ZipFile]::OpenRead("$taskDist/lib/plugins/gradle-wrapper-main-8.9.jar")
    try { [IO.Compression.ZipFileExtensions]::ExtractToFile($taskArchive.GetEntry('gradle-wrapper.jar'), $taskWrapper, $true) } finally { $taskArchive.Dispose() }
}
Set-Location $taskRoot
& "$taskDist/bin/gradle.bat" @args
exit $LASTEXITCODE
