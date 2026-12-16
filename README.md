# UangKos

Proyek Android untuk pengelolaan keuangan mahasiswa: transaksi, anggaran bulanan, tagihan, perencana dana harian, deteksi notifikasi opsional, kurs publik, dan asisten AI dengan persetujuan.

## Coba langsung

Buka **[preview.html](preview.html)** dengan Chrome. Antarmuka, pencatatan, anggaran, perencana, dan simulasi notifikasi dapat dicoba tanpa instalasi atau server. Pilih **Coba data contoh** untuk memuat data fiktif. Data disimpan di browser tersebut. Preview HTML tidak membaca notifikasi aplikasi lain. Kurs baru dan AI memerlukan mode server berikut.

Untuk pratinjau dengan layanan kurs dan AI:

```sh
cd /Users/zelda/Projects/UangKos
nvm use 22
npm start
```

Buka **http://127.0.0.1:8787**. Tidak perlu `npm install` untuk menjalankan server atau pengujian domain. Memerlukan Node 22; Node bawaan shell komputer ini sebelumnya versi 10.

## Isi proyek

```text
app/             APK UangKos: Kotlin, SQLite privat, listener, antarmuka lokal
bankdemo/        APK simulator terpisah untuk notifikasi fiktif
server/          server preview + proxy Frankfurter/Gemini, tanpa dependensi runtime
fixtures/        contoh notifikasi yang dipakai parser JS dan tes Kotlin
tests/           pengujian domain, penyimpanan, handler layanan dan alur DOM
scripts/         bootstrap Gradle, ekspor HTML, dan browser smoke test
docs/            spesifikasi, rencana kerja, status pengujian
preview.html     antarmuka terbundel untuk dibuka langsung
```

Implementasi memakai **Kotlin + WebView lokal + SQLite**, menggantikan saran Compose/Room pada proposal. Semua HTML, CSS, ikon SVG dan JavaScript dibundel dalam APK. WebView hanya memuat aset milik aplikasi dan memblokir navigasi/resource eksternal. Pembacaan notifikasi dan database di Android benar-benar native; pratinjau browser memakai localStorage dan simulator.

## Build APK Android

Prasyarat: Android Studio yang mendukung AGP 8.7.3, **JDK 17**, Android SDK platform **35**, build tools **34.0.0**, internet untuk mengunduh Gradle/dependensi, dan Android System WebView **100+** pada perangkat. Minimum OS Android 8/API 26. Aplikasi menampilkan petunjuk pembaruan bila WebView terlalu lama.

1. Buka folder proyek ini di Android Studio.
2. Gunakan Embedded JDK 17 atau JDK 17 lain sebagai Gradle JDK. Pilih SDK dari SDK Manager.
3. Bila diperlukan, salin `local.properties.example` menjadi `local.properties`; Android Studio menulis `sdk.dir` sesuai instalasinya.
4. Jalankan bootstrap dari terminal dengan JDK 17 aktif sebelum sync pertama:

```sh
./gradlew --version
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :bankdemo:assembleDebug
```

Windows: gunakan `gradlew.bat` dengan JDK 17 aktif.

Bootstrap mengunduh Gradle 8.9, memeriksa SHA-256 yang dipin, dan mengekstrak wrapper JAR resmi dari distribusi yang sudah diverifikasi. JAR tersebut belum dibundel karena lingkungan pengembangan ini tidak dapat mengunduhnya. Android Studio dapat memakai wrapper setelah bootstrap. Alternatif bila Gradle 8.9 telah terpasang: jalankan perintah build yang sama melalui `gradle`.

APK keluaran:

- `app/build/outputs/apk/debug/app-debug.apk`
- `bankdemo/build/outputs/apk/debug/bankdemo-debug.apk`

Workflow `.github/workflows/android.yml` menjalankan pengujian Node, DOM, unit Kotlin, lint dan build kedua APK ketika repositori di-push/diaktifkan di GitHub. **Workflow sudah disiapkan, belum dijalankan pada sesi ini.**

## Demo deteksi notifikasi

1. Pasang kedua APK pada perangkat/emulator sendiri.
2. Di UangKos: Pengaturan → Deteksi notifikasi → baca penjelasan dan setujui pemrosesan lokal.
3. Berikan akses notifikasi melalui pengaturan Android, kembali ke UangKos, pilih **Bank Demo**, lalu aktifkan deteksi.
4. Buka Bank Demo; berikan izin mengirim notifikasi jika diminta pada Android 13+.
5. Tekan **Kirim pembayaran Rp25.000**. Di UangKos buka **Draf terdeteksi**.
6. Periksa nominal/tanggal/kategori, lalu simpan. Saldo baru berubah setelah konfirmasi.
7. Uji pengulangan event, transaksi gagal, format transfer, OTP dummy dan kondisi nonaktif.

Deteksi default **nonaktif**. Mematikan tombol menghentikan pemrosesan baru; mencabut akses sistem Android merupakan pilihan terpisah. Disconnect/revokasi akses menonaktifkan deteksi hingga pengguna mengaktifkannya kembali. Hanya satu format pembayaran Bank Demo yang didukung; dukungan bank nyata dan kelengkapan mutasi rekening **belum diklaim**. Seluruh pengujian UTS memakai data fiktif.

Teks notifikasi mentah tidak disimpan. SQLite menyimpan nominal, waktu, sumber dan hash identitas event. Konfirmasi transaksi dan perubahan status draf berada dalam satu transaksi database. Penanda event dipertahankan agar transaksi tidak otomatis terimpor ulang setelah dihapus.

## Mengaktifkan AI

Server tetap dapat dijalankan tanpa kunci AI; ia mengembalikan status belum dikonfigurasi saat analisis diminta. Tidak ada respons generatif palsu.

1. Salin `.env.example` menjadi `.env` pada root proyek.
2. Isi `GEMINI_API_KEY` dengan kunci milik kelompok dan `GEMINI_MODEL` dengan ID model teks yang masih aktif pada akun Google AI Studio.
3. Jalankan ulang `npm start`. Jangan commit `.env`; sudah diabaikan Git.

Untuk APK debug, isi `LOCAL_AI_TOKEN` pada `.env` dan nilai yang sama pada `ai.clientToken` di `local.properties`, lalu rebuild. `ai.debugBaseUrl` default `http://10.0.2.2:8787` untuk emulator. Untuk perangkat USB gunakan `adb reverse tcp:8787 tcp:8787` dan atur `ai.debugBaseUrl=http://127.0.0.1:8787`.

**Kunci Gemini berada di server, bukan APK.** Token klien adalah pengaman demo lokal, bukan pengganti autentikasi untuk layanan publik. Server bind ke loopback saja. Penggunaan produksi memerlukan autentikasi/otorisasi dan HTTPS yang sesuai; proyek ini tidak melakukan deploy layanan publik.

Sebelum setiap analisis, pengguna melihat agregat dan memberikan persetujuan satu permintaan. Tidak ada nama, catatan transaksi, judul tagihan atau teks notifikasi yang dikirim. Parser notifikasi tidak memakai AI. Server memvalidasi skema, konsistensi angka, panjang keluaran, maksimal tiga saran, serta beberapa pola yang dilarang. Prompt dan filter tidak menjamin AI selalu benar; hasil diberi label dan tidak mengubah catatan keuangan. Retensi penyedia perlu diperiksa sebelum memakai data nyata.

## Aturan keuangan

- Saldo = saldo awal + pemasukan aktual − pengeluaran aktual.
- Dana tersedia = saldo − tagihan belum dibayar sebelum pemasukan berikutnya − cadangan.
- Batas harian = pembulatan ke bawah dana tersedia ÷ hari menuju pemasukan. Hari pemasukan tidak termasuk.
- Dana negatif ditampilkan sebagai kekurangan. Tanggal berikutnya yang belum ada/sudah lewat tidak menghasilkan estimasi harian.
- Bila tanggal pemasukan belum valid, seluruh tagihan belum dibayar ditampilkan sebagai alokasi sementara agar kewajiban tidak tersembunyi.
- Anggaran adalah batas pemantauan, tidak mengurangi saldo lagi.
- Pembayaran tagihan membuat tepat satu pengeluaran. Menghapus pembayarannya membuka kembali tagihan.
- Draf belum dikonfirmasi tidak dihitung. Semua nominal rupiah berupa integer; konversi USD menggunakan aritmetika desimal/integer dan pembulatan setengah ke atas.

## Pengujian

```sh
npm test                         # domain, parser, storage, handler layanan
npm install --ignore-scripts      # jsdom untuk uji interaksi DOM
npm run test:ui                   # alur antarmuka dan HTML standalone
npm run preview:export            # perbarui preview.html dari kode yang sama
npm run test:browser              # Chrome sungguhan; perlu lingkungan yang mengizinkan
./gradlew :app:testDebugUnitTest :app:lintDebug
./gradlew :app:connectedDebugAndroidTest  # perangkat/emulator terhubung
```

Catatan status aktual berada di [docs/testing.md](docs/testing.md). Tes DOM memeriksa interaksi dan penyimpanan, **bukan bukti tampilan dirender benar di WebView/perangkat**. Pengujian Gemini menggunakan stub respons untuk memeriksa integrasi handler, bukan evaluasi sepuluh respons model aktual.

## Sumber

- Soal UTS Pemrograman Bergerak IF701–IF704 Ganjil 2026/2027 dan rancangan UangKos v1.1 dari percakapan.
- [NotificationListenerService](https://developer.android.com/reference/android/service/notification/NotificationListenerService)
- [Akses notifikasi Android](https://developer.android.com/reference/android/provider/Settings#ACTION_NOTIFICATION_LISTENER_SETTINGS)
- [Proteksi notifikasi sensitif](https://source.android.com/docs/compatibility/15/android-15-cdd#3_8_3_4_sensitive_notification_protection)
- [WebView native bridge security](https://developer.android.com/privacy-and-security/risks/insecure-webview-native-bridges)
- [AGP 8.7 compatibility](https://developer.android.com/build/releases/agp-8-7-0-release-notes)
- [Frankfurter API v2](https://frankfurter.dev/)
- [Gemini generateContent](https://ai.google.dev/api/generate-content)

Kode disusun dengan bantuan ChatGPT/Codex. Untuk laporan UTS, nyatakan penggunaan AI ini dan pastikan setiap anggota memahami kode serta mengisi hasil pengujian pengguna yang sebenarnya.
