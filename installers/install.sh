#!/bin/sh
# Burner School for Oculus Go: installer for Mac and Linux.
# Run it with:  sh install.sh
# It copies one app to the headset over USB and changes nothing else on this computer.
set -u
here=$(cd "$(dirname "$0")" && pwd)
package=com.burnerschool.vr
remote=/data/local/tmp/burner-school.apk
apk=${APK:-$here/BurnerSchool-Go.apk}
serial=${SERIAL:-}
any=${ANY_DEVICE:-}

stop() { printf '\n%s\n' "$1"; exit 1; }
yes_to() { printf '%s (y/n) ' "$1"; read -r answer || answer=n; case $answer in [yYjJ]*) return 0 ;; *) return 1 ;; esac; }

echo "Burner School for Oculus Go"
echo
[ -f "$apk" ] || stop "The app file (BurnerSchool-Go.apk) is not in this folder."

adb=${ADB:-$(command -v adb || true)}
[ -n "$adb" ] || { [ -x "$here/platform-tools/adb" ] && adb=$here/platform-tools/adb; }
if [ -z "$adb" ]; then
    case $(uname -s) in Darwin) os=darwin ;; Linux) os=linux ;; *) stop "This script is for Mac and Linux. On Windows use the Windows download." ;; esac
    echo "This needs a small free tool from Google (Platform Tools)."
    echo "Terms: https://developer.android.com/tools/releases/platform-tools"
    yes_to "Download it from dl.google.com into this folder?" || stop "Nothing was downloaded or changed."
    curl -fL -o "$here/platform-tools.zip" "https://dl.google.com/android/repository/platform-tools-latest-$os.zip" || stop "The download failed."
    unzip -q -o "$here/platform-tools.zip" -d "$here" && rm "$here/platform-tools.zip" || stop "Could not unpack the tool."
    adb=$here/platform-tools/adb
fi
"$adb" start-server >/dev/null 2>&1

echo "1. Turn the headset on and plug it into this computer."
go='' told='' tries=0
while [ -z "$go" ]; do
    list=$("$adb" devices | tr -d '\r')
    for id in $(printf '%s\n' "$list" | awk '$2 == "device" { print $1 }'); do
        [ -z "$serial" ] || [ "$id" = "$serial" ] || continue
        kind=$("$adb" -s "$id" shell getprop ro.product.device </dev/null | tr -d '\r')
        if [ "$kind" = pacific ] || { [ -n "$any" ] && [ -n "$serial" ]; }; then go=$id; break; fi
    done
    [ -z "$go" ] || break
    if printf '%s\n' "$list" | grep -q unauthorized && [ "$told" != ask ]; then
        told=ask
        echo "2. Put the headset on. It asks: Allow USB debugging?"
        echo "   Tick 'Always allow from this computer' and choose OK."
    fi
    tries=$((tries + 1))
    if [ "$tries" -eq 10 ] && [ -z "$told" ]; then
        echo
        echo "The headset is not showing up yet. Check these, in this order:"
        echo "  - Is the headset awake? Press its power button once."
        echo "  - Does the cable carry data? Many only charge. Try another one."
        echo "  - Is developer mode on? See step 1 of the guide."
        [ "$(uname -s)" != Linux ] || echo "  - On Linux, your user may need USB access: install the android-udev rules."
        echo "Still looking..."
    fi
    [ "$tries" -lt 300 ] || stop "No Oculus Go found. Nothing was changed."
    sleep 2
done

echo "3. Found it. Copying the app; this can take a minute."
"$adb" -s "$go" push "$apk" "$remote" >/dev/null 2>&1 || stop "Copying stopped. Leave the cable in and run this again."
result=$("$adb" -s "$go" shell "pm install -r $remote" </dev/null 2>&1 | tr -d '\r')
"$adb" -s "$go" shell "rm -f $remote" </dev/null >/dev/null 2>&1
case $result in
    *Success*) ;;
    *INSUFFICIENT_STORAGE*) stop "The headset is full. Remove something and run this again." ;;
    *UPDATE_INCOMPATIBLE*|*INCONSISTENT_CERTIFICATES*) stop "Another copy of Burner School is on the headset and cannot be updated. Remove it on the headset first. That also deletes the paintings made with it." ;;
    *VERSION_DOWNGRADE*) stop "A newer version is already installed. Nothing to do." ;;
    *) stop "The headset refused the app: $result" ;;
esac
echo
echo "Done. Burner School is on your Oculus Go."
echo "Find it under Library, then Unknown Sources."
if yes_to "Open it on the headset now?"; then
    "$adb" -s "$go" shell am start -n "$package/com.openpacific.graffiti.GraffitiVrActivity" </dev/null >/dev/null 2>&1
fi
echo "You can unplug the cable. Have fun."
