#!/bin/bash
# Membangun ekoffice.apk. Butuh paket Ubuntu: aapt zipalign apksigner dalvik-exchange android-sdk-platform-23 openjdk-8-jdk-headless, dan Node.js
# Pakai: KUNCI=/letak/ekoffice.jks SANDI=/letak/sandi.txt ./bangun.sh
# Kunci yang sama harus dipakai untuk setiap versi, kalau tidak HP menolak memperbarui aplikasi.
set -e
cd "$(dirname "$0")"; SINI=$PWD; APP=$(cd ../..; pwd); K=$(mktemp -d); trap 'rm -rf "$K"' EXIT
node "$APP/alat-build/versi.mjs" # nomor versi dan sidik berkas untuk pembaruan di komputer
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
mkdir -p "$K/aset/www" "$K/kelas" "$K/stub" "$K/gen"
tar -C "$APP" --exclude='*.gz' --exclude='./alat-build' --exclude='./data' --exclude='*.php' --exclude='*.apk' --exclude='./sw.js' --exclude='.htaccess' --exclude='./README.md' --exclude='./versi.json' -cf - . | tar -C "$K/aset/www" -xf -
# editor tidak ikut: diunduh saat pertama dibuka menurut editor/unduhan.json (Editor.java)
python3 -I -c "import json,os,sys; [os.remove(os.path.join(sys.argv[1], f[0])) for l in json.load(open(sys.argv[1] + '/editor/unduhan.json')).values() for f in l]" "$K/aset/www"
# halaman donasi dibuka di layar sendiri (Laman.java), jadi tidak ada situs lain yang boleh dibingkai
sed -i "s# https://duit.andrieko.my.id##" "$K/aset/www/index.html"
aapt package -f -m -J "$K/gen" -M AndroidManifest.xml -S res -I "$JAR"
J8=$(ls -d /usr/lib/jvm/java-8-openjdk-*/bin | head -1)
"$J8/javac" -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d "$K/stub" $(find stub -name '*.java')
"$J8/javac" -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath "$JAR" -classpath "$K/stub" -d "$K/kelas" $(find src "$K/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$K/classes.dex" "$K/kelas"
aapt package -f -M AndroidManifest.xml -S res -A "$K/aset" -I "$JAR" --ignore-assets '!.git' -F "$K/a.apk"
# Android 10 perlu requestLegacyExternalStorage, yang belum dikenal platform 23. Atribut supportsLaunchVoiceAssistFromKeyguard dipakai sebagai tempatnya, lalu nomornya diganti.
python3 -I - "$K/a.apk" "$K/AndroidManifest.xml" <<'E'
import sys, zipfile, struct
b = zipfile.ZipFile(sys.argv[1]).read('AndroidManifest.xml'); a = struct.pack('<I', 0x010104f1)
assert b.count(a) == 1; open(sys.argv[2], 'wb').write(b.replace(a, struct.pack('<I', 0x01010603)))
E
(cd "$K" && zip -qd a.apk AndroidManifest.xml && zip -qj a.apk AndroidManifest.xml classes.dex)
zipalign -f -p 4 "$K/a.apk" "$K/b.apk"
apksigner sign --ks "$KUNCI" --ks-pass "file:$SANDI" --min-sdk-version 24 --out "$APP/ekoffice.apk" "$K/b.apk"
rm -f "$APP/ekoffice.apk.idsig"; ls -l "$APP/ekoffice.apk"
# Keterangan untuk pembaruan otomatis di HP. Harus diunggah bersama ekoffice.apk.
V() { sed -n "s/.*android:$1=\"\([^\"]*\)\".*/\1/p" AndroidManifest.xml | head -1; }
printf '{"code":%s,"name":"%s","size":%s,"sha256":"%s"}\n' "$(V versionCode)" "$(V versionName)" "$(stat -c %s "$APP/ekoffice.apk")" "$(sha256sum "$APP/ekoffice.apk" | cut -d' ' -f1)" > "$APP/versi.json"; cat "$APP/versi.json"
