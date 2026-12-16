#!/bin/sh
# Fabrique foot.apk, sans Gradle ni dépendance.
set -e; cd "$(dirname "$0")"; B=/opt/android-sdk/build-tools/34.0.0; J=/opt/android-sdk/platforms/android-34/android.jar; K=/root/.secrets/apk-foot
rm -rf bati; mkdir -p bati/cls bati/gen
$B/aapt2 compile --dir res -o bati/res.zip; $B/aapt2 link bati/res.zip -I $J --manifest AndroidManifest.xml --java bati/gen -o bati/a.apk
javac -nowarn -encoding UTF-8 --release 11 -cp $J -d bati/cls $(find src bati/gen -name '*.java')
$B/d8 --release --min-api 26 --lib $J --output bati $(find bati/cls -name '*.class'); (cd bati; zip -qj a.apk classes.dex)
$B/zipalign -f 4 bati/a.apk bati/b.apk; $B/apksigner sign --ks $K/cle.p12 --ks-pass file:$K/passe --out foot.apk bati/b.apk; $B/apksigner verify foot.apk; ls -l foot.apk
