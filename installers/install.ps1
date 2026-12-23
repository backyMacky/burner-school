<#  Burner School for Oculus Go: the Windows installer.
    Double-click "Install Burner School.cmd"; it runs this file.
    It copies one app to the headset over USB and changes nothing else on this PC. #>
param([string]$Apk = "", [string]$Adb = "", [string]$Serial = "", [switch]$AnyDevice, [int]$WaitSeconds = 600)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$package = "com.burnerschool.vr"
$activity = "$package/com.openpacific.graffiti.GraffitiVrActivity"
$remote = "/data/local/tmp/burner-school.apk"
$toolsUrl = "https://dl.google.com/android/repository/platform-tools-latest-windows.zip"

function Say([string]$text, [string]$colour = "White") { Write-Host $text -ForegroundColor $colour }
function Stop-With([string]$text) { Say ""; Say $text "Yellow"; exit 1 }
# Windows PowerShell turns anything adb prints on its error channel into an exception, so relax that here.
function Run-Adb([string[]]$list) {
    $before = $ErrorActionPreference; $ErrorActionPreference = "Continue"
    try { return (& $script:Adb @list 2>&1 | ForEach-Object { "$_" }) -join "`n" } finally { $ErrorActionPreference = $before }
}

Say "Burner School for Oculus Go" "Cyan"
Say ""

# 1. The app
if (-not $Apk) {
    $found = Get-ChildItem -LiteralPath $here -Filter "BurnerSchool*.apk" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($found) { $Apk = $found.FullName }
}
if (-not $Apk -or -not (Test-Path -LiteralPath $Apk)) {
    Stop-With "The app file (BurnerSchool-Go.apk) is not in this folder.`nUnzip the whole download first, then start the installer from the unzipped folder."
}

# 2. Google's adb, which does the copying
if (-not $Adb) {
    $own = Join-Path $here "platform-tools\adb.exe"
    $onPath = Get-Command adb.exe -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $own) { $Adb = $own }
    elseif ($onPath) { $Adb = $onPath.Source }
    else {
        Say "This needs a small free tool from Google (Platform Tools, about 8 MB)."
        Say "It is downloaded from dl.google.com into this folder. Google's terms:"
        Say "https://developer.android.com/tools/releases/platform-tools" "Gray"
        if ((Read-Host "Download it now? (y/n)") -notmatch "^[yYjJ]") { Stop-With "Nothing was downloaded or changed." }
        $zip = Join-Path $here "platform-tools.zip"
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $ProgressPreference = "SilentlyContinue"
        try { Invoke-WebRequest -Uri $toolsUrl -OutFile $zip -UseBasicParsing } catch { Stop-With "The download failed. Check your internet connection and try again." }
        Expand-Archive -LiteralPath $zip -DestinationPath $here -Force
        Remove-Item -LiteralPath $zip
        $signature = Get-AuthenticodeSignature -LiteralPath $own
        if ($signature.Status -ne "Valid" -or $signature.SignerCertificate.Subject -notmatch "Google") { Stop-With "The downloaded tool is not signed by Google. Stopping." }
        $Adb = $own
    }
}
$script:Adb = $Adb
[void](Run-Adb @("start-server"))

# 3. The headset
Say "1. Turn the headset on and plug it into this PC."
$deadline = (Get-Date).AddSeconds($WaitSeconds); $told = ""; $hint = (Get-Date).AddSeconds(20); $go = $null; $other = ""
while (-not $go) {
    $state = "none"
    foreach ($line in ((Run-Adb @("devices")) -split "`n")) {
        if ($line -notmatch "^(\S+)\s+(device|unauthorized|offline)\s*$") { continue }
        $id = $Matches[1]; $status = $Matches[2]
        if ($Serial -and $id -ne $Serial) { continue }
        if ($status -eq "unauthorized") { $state = "ask"; continue }
        if ($status -ne "device") { continue }
        $kind = (Run-Adb @("-s", $id, "shell", "getprop", "ro.product.device")).Trim()
        if ($kind -eq "pacific" -or ($AnyDevice -and $Serial)) { $go = $id; break }
        $other = $kind
    }
    if ($go) { break }
    if ($state -eq "ask" -and $told -ne "ask") {
        $told = "ask"
        Say "2. Put the headset on. It asks: Allow USB debugging?" "Yellow"
        Say "   Tick 'Always allow from this computer' and choose OK."
    }
    if ($state -eq "none" -and $told -eq "" -and (Get-Date) -gt $hint) {
        $told = "none"
        Say ""
        Say "The headset is not showing up yet. Check these, in this order:" "Yellow"
        Say "  - Is the headset awake? Press its power button once."
        Say "  - Does the cable carry data? Many only charge. Try another one."
        Say "  - Is developer mode on? See step 1 of the guide."
        Say "  - Is Meta's USB driver installed? See step 2 of the guide."
        if ($other) { Say "  - Another device ($other) is connected. It is left alone." }
        Say "Still looking..."
    }
    if ((Get-Date) -gt $deadline) { Stop-With "No Oculus Go found. Nothing was changed." }
    Start-Sleep -Seconds 2
}

# 4. Copy and install
Say "3. Found it. Copying the app; this can take a minute." "Green"
$push = Run-Adb @("-s", $go, "push", $Apk, $remote)
if ($LASTEXITCODE -ne 0) { Stop-With "Copying stopped. Leave the cable in and start the installer again.`n$push" }
$result = Run-Adb @("-s", $go, "shell", "pm install -r $remote")
[void](Run-Adb @("-s", $go, "shell", "rm -f $remote"))
if ($result -notmatch "(?m)^Success") {
    if ($result -match "INSUFFICIENT_STORAGE") { Stop-With "The headset is full. Remove something and start again." }
    if ($result -match "UPDATE_INCOMPATIBLE|INCONSISTENT_CERTIFICATES") { Stop-With "Another copy of Burner School is on the headset and cannot be updated.`nRemove it on the headset first. That also deletes the paintings made with it." }
    if ($result -match "VERSION_DOWNGRADE") { Stop-With "A newer version is already installed. Nothing to do." }
    Stop-With "The headset refused the app:`n$result"
}
Say ""
Say "Done. Burner School is on your Oculus Go." "Green"
Say "Find it under Library, then Unknown Sources."
Say ""
if ((Read-Host "Open it on the headset now? (y/n)") -match "^[yYjJ]") { [void](Run-Adb @("-s", $go, "shell", "am start -n $activity")) }
Say "You can unplug the cable. Have fun."
