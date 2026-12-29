#!/usr/bin/env bash
# Offline Android build with the installed Android SDK and a JDK. No Gradle,
# dependencies or network access required. Signs with the existing debug key.
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
tools="$sdk/build-tools/36.0.0"
platform="$sdk/platforms/android-36/android.jar"
if [[ ! -x "$tools/aapt2" || ! -f "$platform" ]]; then
    echo "Install Android SDK Platform 36 and Build Tools 36.0.0, then set ANDROID_HOME." >&2
    exit 1
fi
if [[ -z "${JAVA_HOME:-}" && -d "/Applications/Android Studio.app/Contents/jbr/Contents/Home" ]]; then
    export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
fi
if [[ -n "${JAVA_HOME:-}" ]]; then export PATH="$JAVA_HOME/bin:$PATH"; fi
src=app/src/main
out=build
mkdir -p "$out"
tmp="$(mktemp -d "$out/android.XXXXXXXX")"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/classes" "$tmp/dex" "$tmp/tests"

javac --release 11 -encoding UTF-8 -d "$tmp/tests" "$src/java/ru/vitok/fpv/HeadPose.java" \
    app/src/test/java/ru/vitok/fpv/HeadPoseTest.java
java -cp "$tmp/tests" ru.vitok.fpv.HeadPoseTest

game=../Dronsk.html
dest="$out/Dronsk.apk"
assets="$src/assets"
if [[ "${1:-}" = --smoke ]]; then
    dest="$out/smoke.apk"
    game="$tmp/smoke.html"
    assets="$tmp/smoke-assets"
    echo '<!doctype html><meta charset="UTF-8"><title>Дронск · проверка сборки</title>Проверка сборки' > "$game"
elif [[ ! -s "$game" ]]; then
    echo "Missing $game. Build the offline HTML first." >&2; exit 1
fi
mkdir -p "$assets"
cp "$game" "$assets/index.html"
# aapt2 needs a package name normally provided by the Gradle Android plugin.
sed 's/<manifest /<manifest package="ru.vitok.fpv" /' "$src/AndroidManifest.xml" >"$tmp/AndroidManifest.xml"
"$tools/aapt2" compile --dir "$src/res" -o "$tmp/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$tmp/AndroidManifest.xml" \
    --min-sdk-version 26 --target-sdk-version 36 --version-code 89 --version-name 0.60.10 \
    -A "$assets" "$tmp/res.zip" -o "$tmp/game.apk"
javac --release 11 -encoding UTF-8 -classpath "$platform" -d "$tmp/classes" "$src"/java/ru/vitok/fpv/*.java
jar cf "$tmp/game.jar" -C "$tmp/classes" .
"$tools/d8" --min-api 26 --lib "$platform" --output "$tmp/dex" "$tmp/game.jar"
zip -qj "$tmp/game.apk" "$tmp/dex/classes.dex"
"$tools/zipalign" -f -p 4 "$tmp/game.apk" "$tmp/aligned.apk"

# Local debug builds use a stable, machine-local development certificate.
# Keep the keystore private and out of any source archives.
key="$HOME/.android/debug.keystore"
if [[ ! -f "$key" ]]; then
    echo "The existing debug keystore is required for an in-place update." >&2; exit 1
fi
"$tools/apksigner" sign --ks "$key" --ks-key-alias androiddebugkey \
    --ks-pass pass:android --key-pass pass:android --v4-signing-enabled false \
    --out "$tmp/signed.apk" "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$tmp/signed.apk" > "$tmp/signature.txt"
cat "$tmp/signature.txt"
# Public signing certificate of the previous release, versionCode 19.
grep -Fq 'certificate SHA-256 digest: d1f4ea182b4e867c05ebeccd2e702987256937fcf0d4c31ff3f194d2b7909e6c' "$tmp/signature.txt"
"$tools/zipalign" -c 4 "$tmp/signed.apk"
"$tools/aapt2" dump badging "$tmp/signed.apk" > "$tmp/badging.txt"
grep -F "package: name='ru.vitok.fpv' versionCode='89' versionName='0.60.10'" "$tmp/badging.txt"
grep -F "application-label:'Дронск'" "$tmp/badging.txt"
unzip -p "$tmp/signed.apk" assets/index.html | cmp - "$game"
test "$(unzip -Z1 "$tmp/signed.apk" | grep '^assets/')" = 'assets/index.html'
mv "$tmp/signed.apk" "$dest"
echo "Built $dest"
