#!/bin/bash
set -euo pipefail

SDK_ROOT="${ANDROID_SDK_ROOT:-/opt/homebrew/share/android-commandlinetools}"
BUILD_TOOLS="$SDK_ROOT/build-tools/34.0.0"
ANDROID_JAR="$SDK_ROOT/platforms/android-34/android.jar"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
JAVA_BIN="$JAVA_HOME/bin"
export PATH="$JAVA_BIN:$PATH"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APK_DIR="$SCRIPT_DIR"
BUILD_DIR="$APK_DIR/build"
OUT_APK="$PROJECT_ROOT/MONO-FocusDiary.apk"
KEYSTORE_PATH="${KEYSTORE_PATH:-$APK_DIR/local-signing.keystore}"
KEY_ALIAS="${KEY_ALIAS:-mono}"
KEYSTORE_PASS="${KEYSTORE_PASS:-}"
KEY_PASS="${KEY_PASS:-$KEYSTORE_PASS}"

if [ -z "$KEYSTORE_PASS" ]; then
  echo "Error: KEYSTORE_PASS environment variable must be set to sign the APK." >&2
  echo "Example: KEYSTORE_PASS='your-pass' bash android-apk/build-apk.sh" >&2
  exit 1
fi

echo "==> 1. Preparing build directories & syncing web assets..."
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/obj" "$BUILD_DIR/res_flat" "$BUILD_DIR/dex"
mkdir -p "$APK_DIR/assets/www"
cp "$PROJECT_ROOT/web-app/index.html" "$APK_DIR/assets/www/"
cp "$PROJECT_ROOT/web-app/styles.css" "$APK_DIR/assets/www/"
cp "$PROJECT_ROOT/web-app/i18n.js" "$APK_DIR/assets/www/"
cp "$PROJECT_ROOT/web-app/app.js" "$APK_DIR/assets/www/"
cp "$PROJECT_ROOT/web-app/manifest.json" "$APK_DIR/assets/www/"

echo "==> 2. Compiling Android resources with aapt2..."
"$BUILD_TOOLS/aapt2" compile --dir "$APK_DIR/res" -o "$BUILD_DIR/res_flat/resources.zip"

echo "==> 3. Linking resources, manifest, and assets..."
"$BUILD_TOOLS/aapt2" link \
  -I "$ANDROID_JAR" \
  --manifest "$APK_DIR/AndroidManifest.xml" \
  --java "$BUILD_DIR/gen" \
  -A "$APK_DIR/assets" \
  -o "$BUILD_DIR/unaligned.apk" \
  "$BUILD_DIR/res_flat/resources.zip"

echo "==> 4. Compiling Java sources..."
JAVA_SOURCES=$(find "$APK_DIR/src" "$BUILD_DIR/gen" -name "*.java")
"$JAVA_BIN/javac" -encoding UTF-8 -source 11 -target 11 -classpath "$ANDROID_JAR" -d "$BUILD_DIR/obj" $JAVA_SOURCES

echo "==> 5. Converting bytecode to classes.dex with d8..."
CLASS_FILES=$(find "$BUILD_DIR/obj" -name "*.class")
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD_DIR/dex" $CLASS_FILES

echo "==> 6. Bundling classes.dex into APK..."
(cd "$BUILD_DIR/dex" && zip -q -u "$BUILD_DIR/unaligned.apk" classes.dex)

echo "==> 7. Aligning APK with zipalign..."
"$BUILD_TOOLS/zipalign" -f -p 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

echo "==> 8. Signing APK..."
if [ ! -f "$KEYSTORE_PATH" ]; then
  "$JAVA_BIN/keytool" -genkeypair -noprompt \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KEYSTORE_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=MONO, OU=App, O=MonoFocusDiary, L=Local, ST=Local, C=CN"
fi

"$BUILD_TOOLS/apksigner" sign \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --ks "$KEYSTORE_PATH" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEYSTORE_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

echo "==> 9. Verifying APK signature & metadata..."
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT_APK"
"$BUILD_TOOLS/aapt2" dump badging "$OUT_APK" | head -n 10
ls -lh "$OUT_APK"
