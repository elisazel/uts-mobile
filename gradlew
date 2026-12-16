#!/bin/sh
# Source-only bootstrap: verified Gradle 8.9 distribution, no unverified wrapper JAR.
set -eu
task_root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
task_java=java
if [ -n "${JAVA_HOME:-}" ]; then task_java="$JAVA_HOME/bin/java"; fi
task_version=$("$task_java" -version 2>&1 | sed -n 's/.*version "\([^"]*\)".*/\1/p' | head -1)
task_major=$(printf '%s' "$task_version" | cut -d. -f1)
case "$task_major" in ''|*[!0-9]*) task_major=0;; esac
if [ "$task_major" -lt 17 ]; then
  echo "UangKos membutuhkan JDK 17+. Java terdeteksi: ${task_version:-tidak ada}. Pilih Embedded JDK Android Studio atau atur JAVA_HOME." >&2
  exit 1
fi
task_cache="${GRADLE_USER_HOME:-$HOME/.gradle}/uangkos-bootstrap"
task_dist="$task_cache/gradle-8.9"
task_sha=d725d707bfabd4dfdc958c624003b3c80accc03f7037b5122c4b1d0ef15cecab
if [ ! -x "$task_dist/bin/gradle" ]; then
  mkdir -p "$task_cache"
  task_zip="$task_cache/gradle-8.9-bin.zip"
  if [ ! -f "$task_zip" ]; then curl --fail --location --proto '=https' --proto-redir '=https' --connect-timeout 15 --retry 2 -o "$task_zip.part" https://services.gradle.org/distributions/gradle-8.9-bin.zip; mv "$task_zip.part" "$task_zip"; fi
  if command -v sha256sum >/dev/null 2>&1; then task_actual=$(sha256sum "$task_zip" | cut -d' ' -f1); else task_actual=$(shasum -a 256 "$task_zip" | cut -d' ' -f1); fi
  if [ "$task_actual" != "$task_sha" ]; then echo "Checksum Gradle tidak sesuai. Hapus arsip cache lalu unduh ulang." >&2; exit 1; fi
  unzip -q -o "$task_zip" -d "$task_cache"
fi
# Restore the official nested wrapper JAR for Android Studio after the distribution is verified.
if [ ! -f "$task_root/gradle/wrapper/gradle-wrapper.jar" ]; then
  unzip -p "$task_dist/lib/plugins/gradle-wrapper-main-8.9.jar" gradle-wrapper.jar > "$task_root/gradle/wrapper/gradle-wrapper.jar.part"
  test -s "$task_root/gradle/wrapper/gradle-wrapper.jar.part"
  mv "$task_root/gradle/wrapper/gradle-wrapper.jar.part" "$task_root/gradle/wrapper/gradle-wrapper.jar"
fi
cd "$task_root"
exec "$task_dist/bin/gradle" "$@"
