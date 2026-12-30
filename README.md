# ekoffice

Ruang kerja kantor di browser: file, dokumen, spreadsheet, presentasi, editor PDF, papan tulis, ebook, dan asisten AI. Tanpa login. Data tersimpan di browser tiap perangkat dan bisa dipindahkan ke komputer atau HP lain.

## Memasang

1. Taruh folder ini di `C:\xampp\htdocs\office`.
2. Jalankan **Apache** di XAMPP Control Panel. MySQL tidak diperlukan.
3. Buka <http://localhost/office/>.
4. Klik ikon HP di bilah atas untuk mendapatkan kode QR yang dibuka dari HP (WiFi yang sama).

## Asisten AI di editor

Asisten di Dokumen, Spreadsheet, Presentasi, dan Papan tulis mengubah file yang sedang dibuka sesuai permintaan, dengan AI pilihan pengguna (Pengaturan > AI).

- Dokumen: perubahan ditandai sebagai Lacak Perubahan atas nama "Asisten AI", lalu bisa diterima atau diurungkan sekaligus. Penghapusan besar ditanyakan dulu.
- **Tambah file** di atas kotak pesan: AI membaca Word, Excel, PowerPoint, PDF (termasuk hasil pindai), teks, dan CSV. File dibaca di perangkat (`assets/js/berkas-teks.js`), hanya bagian yang diperlukan dikirim ke AI, dan file itu tidak diubah.
- Asisten bisa membuat presentasi, dokumen, atau spreadsheet baru setelah kerangkanya disetujui (`assets/js/ai-berkas.js`).
- Papan tulis menerima perintah bebas (catatan, bagan alur, peta pikiran, tabel, ubah warna, atur letak). Satu permintaan bisa diurungkan sekaligus.
- **AI cadangan**: bila AI utama gagal, kuotanya habis, atau tidak mampu, permintaan diteruskan ke AI lain yang key-nya sudah diisi, dan jawabannya menyebut AI yang mengerjakan.
- **Membuat gambar** (`assets/js/ai-gambar.js`): AI utama menulis, AI yang bisa menggambar (Cloudflare Workers AI, Google Gemini, OpenAI, OpenRouter, xAI) membuat gambarnya.
- **Biaya**: AI gratis didahulukan. AI berbayar baru dianjurkan bila yang gratis tidak bisa, dan dipakai setelah pengguna menyetujuinya, sekali atau seterusnya. Izinnya bisa dibatalkan di Pengaturan > AI > Biaya dan izin. ekoffice tidak bisa memeriksa apakah penagihan aktif di sebuah key, jadi layanan yang punya paket gratis dianggap gratis kecuali ditandai berbayar.
- **Mencari gambar** (`assets/js/ai-cari.js`): saat diminta gambar, pengguna bisa memilih gambar berlisensi bebas dari Wikimedia Commons dan Flickr (lewat Openverse, 10 pencarian per hari), dari Pexels, Pixabay, atau Unsplash dengan key gratis milik pengguna (disimpan di browser), menyeret atau menyalin gambar dari Google Gambar, Burst, Pixnio, atau Free-Images, atau membuatnya dengan AI. Pencarian dikirim langsung dari browser ke layanan yang dipilih.
- `assets/js/ai-alat.js` menjalankan perintah AI dengan dua cara: fitur tools bila didukung, atau perintah tertulis di jawaban untuk Expert, model kecil, dan Mode Chat.

## Memasang di hosting (Hostinger atau lainnya)

1. Di hPanel buka **File Manager**, lalu masuk ke `public_html` (atau buat folder di dalamnya, misalnya `public_html/office`).
2. Unggah `ekoffice-4.11-hosting.zip`, klik kanan, pilih **Extract** ke folder itu. Pastikan `index.html` dan `.htaccess` langsung ada di folder tersebut.
3. Aktifkan SSL di hPanel, lalu buka alamatnya dengan `https://`. Tanpa https, ekoffice tidak bisa dipasang sebagai aplikasi dan tidak bisa dibuka saat offline.

### Bersambung dengan GitHub

Isi repo langsung bisa dijalankan, tanpa proses build di server.

1. Siapkan domain atau subdomain yang masih kosong untuk ekoffice. **File yang tidak ada di repo akan dihapus dari folder tujuan**, jadi jangan arahkan ke folder yang berisi situs lain.
2. Di hPanel buka situs itu, lalu **Advanced > Git**, klik **Connect with GitHub**, dan izinkan repo ekoffice.
3. Pilih cabang `main`, source directory `./`, dan root directory folder situs tadi. Klik **Deploy**, lalu aktifkan SSL.
4. Setelah itu setiap perubahan di cabang `main` terpasang otomatis (Auto-deployment).

Data pengguna aman saat diperbarui, karena tersimpan di perangkat masing-masing. Hanya kiriman Pindah data yang sedang berjalan yang bisa terputus. Kunci tanda tangan Android dan token tidak boleh masuk repo.

Semua alamat di dalam aplikasi relatif, jadi folder ini bisa dipindah ke domain atau subfolder mana pun tanpa mengubah apa-apa.

**Ganti alamat web:** data tersimpan per alamat. Pilihan "Pindah ke alamat web baru" di jendela Pindah data hanya tampil bagi pengelola yang sedang masuk di `kelola.php`. Saat benar-benar pindah, nyalakan "Tampilkan untuk semua pengguna" di `kelola.php` pada alamat lama, lalu setiap pengguna membuka alamat lama > Pindah data > Pindah ke alamat web baru. Lakukan di setiap perangkat, sebelum alamat lama dimatikan.

## Folder asli komputer dan HP

Ikon File membuka folder sungguhan di perangkat (`assets/js/folder.js`). File dibuka dan disimpan di tempat aslinya, tanpa ditambahkan dulu ke ekoffice.

- **Komputer**: Chrome atau Edge. Folder dipilih sekali lewat **Pilih folder**, lalu diingat. Browser menolak folder Dokumen, Unduhan, Desktop, folder sistem, dan juga drive (C:, D:) yang memuat salah satunya; pilih folder di dalam drive itu.
- **HP**: lewat aplikasi Android 4.7 ke atas, setelah **Izinkan akses folder** (izin "Akses semua file").
- **Sampah** di desktop terbuka dengan satu klik dan menampilkan jumlah isinya. Setiap file menyebut tempat asalnya. **Pulihkan** mengembalikan file ke tempat itu, termasuk ke folder komputer atau HP (`pulihkan()` di `folder.js`); bila foldernya tidak bisa ditulis, file dikembalikan ke Beranda.
- **Hapus** selalu menyebut akibatnya. "Hapus dari komputer/HP" menghapus file asli, tetapi salinannya disimpan dulu di Sampah ekoffice. "Hapus dari daftar" tidak menyentuh file asli. Folder yang masih ada isinya tidak bisa dihapus.

## Personalisasi

Tiap pengguna bisa mengganti warna tema, nama aplikasi, dan ikon di perangkatnya lewat ikon **Personalisasi** (`assets/js/gaya.js`). Bawaannya tema Melayu, nama ekoffice, dan ikon bunga. Pengguna baru diberi tahu lewat kartu di layar utama.

- **Komputer dan browser HP**: nama dan ikon pilihan ikut dipakai saat aplikasi dipasang. Yang sudah terpasang perlu dicopot lalu dipasang lagi.
- **Aplikasi Android**: nama dan ikon di daftar aplikasi dikunci Android. Tombol **Taruh di layar utama** membuat pintasan dengan nama dan ikon pilihan (Android 8 ke atas).

## Iklan dan sponsor

Pemilik situs bisa memasang empat jenis iklan di semua perangkat, diatur di `https://alamat-anda/kelola.php`. Tiap jenis berdiri sendiri: punya pengiklan, tautan, tanggal mulai dan selesai, dan laporan sendiri.

- **Logo aplikasi** dan **nama aplikasi** diganti sementara, lalu kembali sendiri.
- **Tulisan berjalan** di bilah atas (di HP: di beranda, di bawah nama aplikasi). Berhenti bergerak selama pengguna mengetik, dan tidak bergerak bila perangkat diatur untuk mengurangi gerakan.
- **Kartu iklan** di layar utama, berisi gambar, GIF, WebP bergerak (paling besar 3 MB), atau video MP4/WebM (paling lama 30 detik dan 5 MB). Video diputar tanpa suara paling banyak tiga kali, dan berhenti saat tidak terlihat. Saat perangkat memakai data seluler, yang tampil gambar diam sampai tombol putar ditekan. Berkasnya ada di `data/kampanye/media` di server.

Mengaktifkan, sekali saja: di File Manager hPanel, buka folder `data`, buat file `kelola.config.php` dengan isi seperti `kelola.config.contoh.php`, lalu isi kata sandi (paling sedikit 12 huruf). Folder `data` tidak bisa dibuka dari browser dan tidak ikut ke GitHub.

- Jadwal dibaca dari `kampanye.php` dan disimpan di perangkat, jadi mulai dan selesai sesuai tanggal walaupun tanpa internet (`assets/js/kampanye.js`). Aplikasi HP dan localhost membaca dari `SITUS`.
- Nama dan logo sementara menutupi pilihan pengguna di Personalisasi. Setelah selesai, pilihan pengguna dipakai lagi.
- Yang berganti adalah tampilan di dalam ekoffice. Nama dan ikon di daftar aplikasi HP dikunci Android. Di komputer, Chrome dan Edge meminta persetujuan tiap pengguna untuk mengganti nama atau ikon aplikasi terpasang, jadi logo dan nama sementara sengaja tidak menyentuhnya supaya tidak tertinggal setelah masanya habis.
- Statistik: jumlah tayang, klik, dan perangkat per hari ada di tombol **Laporan** pada tiap iklan, bisa dicetak atau diunduh sebagai CSV. Perangkat hanya mengirim angka, tanpa identitas. Server membatasi hitungan per kiriman dan per alamat internet, dan tidak menyimpan alamat internet aslinya. Catatannya ada di `data/kampanye/statistik` di server, tidak ikut ke GitHub.
- Jumlah pengguna: `kelola.php` menampilkan perangkat aktif per hari dan per bulan, menurut jenisnya (`data/kampanye/statistik/pakai.json`). Yang dihitung perangkat, bukan orang. Perangkat sendiri yang tahu apakah ini pertama kalinya di hari atau bulan itu, jadi tidak ada nomor pengenal yang dikirim. Pengguna bisa mematikannya di Pengaturan > Tentang; perangkat itu lalu mengirim satu angka terakhir ("ada satu yang mematikan") dan berhenti dihitung.
- Iklan hanya berisi gambar, teks, dan tautan https. Tidak ada skrip dari pengiklan. Letaknya di layar utama, tidak menutupi dokumen. Pengguna bisa menutup satu iklan sampai besok.

## Kerja bersama

Dokumen, spreadsheet, dan papan tulis bisa diubah beberapa orang sekaligus lewat tombol **Bersama**. Presentasi, PDF, dan file lain dikerjakan bergantian. Menu **Kerja bersama** juga menghubungkan laptop dan HP milik sendiri, supaya file di satu perangkat bisa dibuka dari perangkat lain.

- Semua perangkat berada di WiFi yang sama dan ekoffice terbuka di semuanya. Isi file dikirim langsung antar perangkat (WebRTC), dan pemilik file menyimpan hasilnya.
- `temu.php` di situs hanya mempertemukan perangkat: pesan terenkripsi dengan kode undangan, dihapus setelah 2 menit, tanpa isi dokumen. Karena itu internet diperlukan saat menyambung.
- WiFi tamu atau kantor yang memisahkan perangkat (client isolation) akan menggagalkan sambungan.
- Kode: `sambung.js` (sambungan), `ruang.js` (layanan ruang di Web Worker), `bersama.js` (tampilan).

## Aplikasi default

- **Windows (Chrome atau Edge):** klik **Pasang di komputer** di bilah atas atau di menu utama. Lalu klik kanan sebuah file > Buka dengan > ekoffice > Selalu. Pengaturan > Aplikasi memeriksa tiap jenis file lewat file contoh, karena halaman web tidak bisa membaca atau mengganti aplikasi default Windows. Jenis file yang didaftarkan ada di `file_handlers` pada `manifest.webmanifest`. Hanya berjalan dari `localhost` atau `https`.
- **Android:** pasang `ekoffice.apk`, ketuk file dari pengelola file atau WhatsApp, pilih ekoffice, lalu Selalu. Aplikasi ini berisi seluruh ekoffice dan jalan tanpa internet. Datanya terpisah dari data di browser HP.
- File yang dibuka dari luar disimpan kembali ke file aslinya bila perangkat mengizinkan. Bila file asli sudah berubah di tempat lain, file itu tidak ditimpa.

## File dari Google Drive, OneDrive, dan Dropbox

Tanpa pendaftaran dan tanpa kunci API. Pengiriman ke cloud dikerjakan aplikasi cloud milik pengguna sendiri.

- **Komputer (Chrome atau Edge, lewat localhost atau https):** pasang Google Drive untuk desktop, OneDrive, atau Dropbox. Lalu pilih **Buka dari cloud** dan cari file di folder itu. Setiap simpanan ditulis ke file yang sama.
- **Android:** pilih **Buka dari cloud**, lalu Drive di menu pemilih file; atau dari aplikasi Drive pilih Buka dengan > ekoffice. Simpan kembali bergantung pada izin dari aplikasi cloud.
- **Simpan ke cloud** ada di menu klik kanan file.
- File `.gdoc`, `.gsheet`, dan `.gslides` di komputer hanya tautan, jadi harus diunduh dulu sebagai file Office.
- Bila file asli sudah diubah dari tempat lain, ekoffice tidak menimpanya.

### Membangun ekoffice.apk

`alat-build/android/bangun.sh` (Ubuntu, paket yang dibutuhkan tertulis di dalamnya). Naikkan `versionCode` di `AndroidManifest.xml` setiap versi. Kunci tanda tangan **tidak** ada di folder ini dan tidak boleh ikut ke GitHub. Simpan baik-baik: tanpa kunci yang sama, HP menolak pembaruan aplikasi.

### Pembaruan otomatis di HP

Aplikasi Android memeriksa `versi.json` di alamat web ekoffice (bawaan: `SITUS` di `assets/js/core.js`, bisa diganti pengguna di Pengaturan > Aplikasi). Bila `code` di sana lebih besar, `ekoffice.apk` dari alamat yang sama diunduh, dicocokkan dengan `sha256`, lalu dipasang. `versi.json` dibuat oleh `bangun.sh`, jadi **selalu unggah `ekoffice.apk` dan `versi.json` bersamaan**.

Di komputer (browser atau aplikasi yang dipasang dari Chrome/Edge), `sw.js` memeriksa versi baru saat dibuka, saat kembali ke jendela, dan tiap 30 menit. Semua berkas diunduh dan dicocokkan sidiknya dulu, lalu dipakai sekaligus: otomatis bila tidak ada jendela terbuka, atau lewat tombol **Perbarui** (dokumen disimpan dan dibuka lagi). Tidak perlu copot-pasang.

**Penting:** setelah mengubah berkas apa pun, jalankan `node alat-build/versi.mjs` (sudah termasuk di `bangun.sh`). Tanpa itu, komputer yang sudah memakai ekoffice tidak melihat perubahannya.

Pindah alamat web: di alamat lama, biarkan `versi.json` berisi `{"pindah":"https://alamat-baru/"}` supaya HP yang sudah terpasang mengikuti ke alamat baru.

## Lokasi penyimpanan

Pengaturan > Penyimpanan: file baru disimpan di Beranda ekoffice (bawaan) atau di satu folder pilihan di komputer (Chrome/Edge) atau HP (aplikasi Android). File selalu tersimpan di ekoffice dulu, baru ditulis ke folder. Bila izin folder lepas atau folder hilang, file menunggu di Beranda dan disusulkan setelah diizinkan. Ganti nama di ekoffice juga mengganti nama file aslinya. File yang dibuka dari folder lain tetap disimpan di tempat asalnya.

## Editor teks

`assets/js/text.js` membuka file teks dan kode (`.txt`, `.md`, `.php`, `.js`, `.css`, `.json`, `.sql`, `.ini`, `.log`, `.bat`, dan lain-lain) dalam satu jendela bertab. Fiturnya mencontoh editor seperti Notepad++, tetapi kodenya ditulis sendiri di atas [CodeMirror 6](https://codemirror.net/) (MIT), karena Notepad++ adalah program Windows.

- Nomor baris, warna kode untuk 40 lebih bahasa, lipat kode, penanda baris, banyak kursor (Alt + seret).
- Cari dan ganti dengan regex, cari di semua tab, ke baris tertentu.
- Encoding UTF-8, UTF-8 dengan BOM, UTF-16, dan ANSI, serta akhir baris Windows/Unix/Mac. File disimpan kembali dengan encoding dan akhir baris aslinya. File yang bukan teks hanya bisa dilihat.
- Alat baris (urutkan, hapus yang kembar, rapikan), JSON, Base64, dan hitung kata.
- Daftar akhiran dan bahasa ada di `assets/js/teks-jenis.js`. Pustaka `assets/vendor/kode.js` dibuat dari `alat-build/kode.entry.js`.

## Catatan bacaan

Saat membaca ebook, komik, DjVu, atau PDF, pengguna bisa menandai teks dan menulis catatan (`assets/js/catatan.js`).

- **Ebook dan DjVu**: pilih teks, lalu klik salah satu dari lima warna atau **Catat**. Catatan untuk satu halaman dibuat lewat ikon buku catatan, **Catat halaman ini**.
- **PDF**: ikon buku catatan di judul jendela (`assets/js/catatan-pdf.js`), lalu **Kutip teks** (seret di teks) atau **Catat halaman ini**. Nomor halaman mengikuti urutan halaman saat catatan dibuat. Alat Komentar di editor berbeda: komentarnya masuk ke dalam file PDF.
- **Komik**: catatan per halaman.
- **Unduh** sebagai Word, PDF (lewat jendela cetak), atau teks biasa, untuk satu buku atau semua buku. Daftar semua catatan ada di aplikasi Ebook, **Catatan bacaan**.
- Catatan disimpan di perangkat, terpisah dari bukunya, jadi file asli tidak berubah. Catatan ikut terbawa oleh **Pindah data** dan file .aep, dan digabung per catatan. Catatan ikut terhapus bila bukunya dihapus permanen dari Sampah.

## Pindai & OCR

Memotret atau membuka gambar dokumen, meluruskannya, lalu menyimpannya sebagai PDF atau mengambil teksnya. Semua diolah di perangkat; gambar tidak dikirim ke server.

- `assets/js/pindai.js` (tampilan), `pindai-olah.js` (Web Worker: mencari tepi kertas, meluruskan, memperjelas; tanpa pustaka luar), `pindai-teks.js` (OCR), `pindai-simpan.js` (PDF, Word).
- Sumber gambar: kamera langsung (tepi kertas ditandai di layar), foto atau tangkapan layar, PDF hasil pindai. Klik kanan gambar atau PDF di daftar file: **Pindai / ambil teks**.
- Ukuran A4, F4, Letter, dan KTP dikenali dari perbandingan sisinya. Halaman hitam putih disimpan satu bit per titik. Halaman PDF yang tidak diubah disalin apa adanya.
- OCR memakai Tesseract (`assets/vendor/tesseract.js`, mesin dan data bahasa di `editor/pdf/ocr/`), bahasa Indonesia dan Inggris. Editor PDF memakai mesin dan data yang sama. Pada situs, data (sekitar 11 MB) diunduh saat pertama kali dipakai; di aplikasi Android sudah ikut.
- Kamera butuh alamat https atau localhost. Di Android izin kamera diminta saat kamera pertama kali dibuka.
- Pemindai USB tidak bisa dikendalikan dari halaman web. Pindai dengan aplikasi Windows, lalu buka hasilnya.
- Tulisan tangan umumnya tidak terbaca. Tata letak (tabel, kolom, huruf tebal) tidak ikut ke Word, hanya teksnya.

## Ebook

| Format | Baca | Edit | Ubah menjadi |
|---|---|---|---|
| EPUB | ya | ya, langsung | Word, PDF (cetak), HTML, teks |
| MOBI, AZW, AZW3 (KF8) | ya | lewat salinan EPUB | EPUB, Word, PDF (cetak), HTML, teks |
| DJVU | ya, bisa dicari bila ada lapisan teks | tidak | PDF; EPUB, Word, dan teks bila ada lapisan teks |
| CBZ | ya | atur, tambah, hapus halaman | PDF, EPUB |
| CBR, CB7, CBT | ya | lewat salinan CBZ | CBZ, PDF, EPUB |
| TXT, HTML, CSV | ya (Buka dengan > Baca sebagai ebook) | ya, di Catatan, Dokumen, atau Spreadsheet | EPUB |

Pindah halaman: geser ke samping, ketuk tepi layar, atau tombol panah. Di HP buku tampil per halaman, di komputer digulir; ubah lewat Aa (Tampilan bacaan) > Pindah halaman. Tombol Bacakan hanya muncul bila browser punya suara; aplikasi Android belum.

File tanpa akhiran nama (atau akhirannya tidak dikenal) dikenali dari isinya oleh `kenali.js`.

- Word, PDF, PowerPoint, Excel, dan Markdown juga bisa dijadikan EPUB.
- Format yang tidak bisa ditulis dibuka hanya untuk dibaca. File aslinya tidak pernah diubah.
- Buku berpengaman (DRM), format KFX dan Topaz milik Kindle, dan arsip berkata sandi tidak bisa dibuka. DjVu yang halamannya terpisah di banyak file juga belum bisa.
- PDF dan DJVU hasil pindaian tanpa teks perlu dibaca dulu dengan Pindai & OCR.
- Pustaka: `alat-build/mobi.js` (foliate-js, MIT), `alat-build/djvu` (DjVu.js, GPL-2.0 atau lebih baru, berjalan sebagai worker terpisah), libarchive.js (MIT) dengan libarchive (BSD).

## Donasi

Menu Donasi menampilkan halaman tentang ekoffice; isinya ada di `assets/js/donasi.js`. Tombol **Donasi sekarang** menampilkan QRIS dan rekening langsung di ekoffice (`assets/js/bayar.js`), lewat `payhub.php` di server.

Mengaktifkan pembayaran langsung, sekali saja:

1. Di panel PayHub, buka **Website** lalu tambah website `ekoffice`. Isi Callback URL dengan `https://alamat-anda/payhub-callback.php`.
2. Di File Manager hPanel, salin `payhub.config.contoh.php` menjadi `payhub.config.php` di folder yang sama, lalu isi key dan secret dari panel itu.
3. Tekan **Uji callback** di panel PayHub.

`payhub.config.php` hanya boleh ada di server. File itu ada di `.gitignore`, dan tidak ikut ke browser maupun APK. Tanpa file itu, tombol donasi membuka halaman PayHub seperti biasa (alamatnya di `donasi.js`, `frame-src` pada `index.html`, dan `sed` di `alat-build/android/bangun.sh`). Aplikasi HP dan localhost memakai server di `SITUS` (`assets/js/core.js`).

## Data

- File ada di IndexedDB browser, bukan di folder ini. Memperbarui atau menghapus folder ini tidak menghapus file pengguna.
- Tiap browser dan tiap alamat punya data sendiri. `http://localhost/office/` dan `http://192.168.x.x/office/` dianggap berbeda.
- Menghapus data situs di browser menghapus filenya. Buat cadangan `.aep` lewat Pindah data.

## Pindah data

- **Kirim langsung**: pengirim mendapat kode 12 karakter dan QR. Paket dititipkan sementara di folder `data` server, dihapus setelah diterima atau setelah satu jam (saat ada pengiriman berikutnya).
- **File .aep**: bisa dipindahkan lewat flashdisk atau pesan, tanpa server. File `.meja` dari versi lama tetap bisa diterima. Ekstensi `.aep` juga dipakai Adobe After Effects; bila keduanya terpasang, Windows memakai aplikasi yang dipilih sebagai default.
- Data digabung, tidak menimpa. Bila satu file berubah di dua perangkat, yang terbaru dipakai dan yang lain masuk Riwayat versi.

Lewat http biasa, isi kiriman tidak dienkripsi di jaringan. Pakai HTTPS bila aplikasi dibuka lewat internet.

## AI

- Diatur di Pengaturan > AI: token Expert AI, penyedia lain, atau AI lokal (LM Studio, Ollama). Token hanya disimpan di browser dan tidak ikut file `.aep`.
- Isi file yang ditanyakan dikirim ke penyedia yang dipilih. `ai.php` meneruskan permintaan ke Expert AI dan tidak menyimpan apa pun.

## Editor dokumen, spreadsheet, presentasi, papan tulis, dan PDF

- Berasal dari proyek sumber terbuka [Everything](https://github.com/HeyPuter/everything) buatan Puter Technologies Inc. (Documents berlisensi MIT, lainnya AGPL-3.0). Letaknya di `editor/`. Sumber, perubahan, dan cara membangun ulang ada di `editor/SUMBER.html`.
- `editor/sdk.js` menggantikan layanan Puter: file disimpan di browser ini dan AI memakai pengaturan AI ekoffice. Tidak ada akun Puter.
- File baru berformat `.docx`, `.xlsx`, `.pptx`, `.pdf`, dan `.papan`. File versi lama (`.mdoc`, `.msheet`, `.mslide`, `.mboard`) tetap terbuka di editor lama dan bisa diubah lewat klik kanan.
- Terjemahan menu ada di `editor/kamus.txt`; jalankan `node alat-build/kamus.mjs` setelah mengubahnya.
- Papan tulis: warna latar disimpan di file `.papan` (kolom `background`), ikut diekspor dan dibagikan saat kerja bersama. Semua perangkat yang bekerja bersama sebaiknya memakai versi 4.18 ke atas. Editor ini dibangun dengan `npm run build:worker && npx vite build --base ./`, lalu `node alat-build/editor.mjs <folder everything> whiteboard`.

## Font

- Font yang terpasang di Windows langsung bisa dipakai. Font Google diunduh saat dipilih lalu disimpan di browser.
- Bila font sebuah file tidak ada, muncul pilihan: unduh, pakai pengganti yang gratis, atau pasang dari file. Font Windows berlisensi Microsoft, jadi tidak disertakan dan tidak ditawarkan untuk diunduh.

## Editor PDF lama

- Sunting teks menutup tulisan lama lalu menulis yang baru di atasnya. Tulisan lama masih ada di dalam file.
- Untuk benar-benar menghapus isi rahasia, pakai Sensor permanen.

## Susunan kode

- `index.html` halaman utama, `api.php` titipan sementara untuk Kirim langsung dan `ai.php` penerus Expert AI (hanya dua ini yang butuh PHP), `sw.js` agar tetap terbuka saat server mati (hanya di localhost atau https)
- `assets/js/` tampilan, tanpa proses build: `store.js` penyimpanan lokal dan paket pindahan, `transfer.js` pindah data, `main.js` desktop dan beranda HP, `wm.js` jendela, `files.js` pengelola file, `session.js` simpan otomatis, `doc.js`, `slide.js`, `pdf-edit.js`, `board.js`, `templates.js`, `ribbon.js` pita alat, `fonts.js` font, `ai.js` dan `ai-panel.js` asisten AI
- `epub.js`, `ebook.js`, `ebook-ubah.js` ebook; `asal.js` file yang dibuka dari perangkat dan disimpan kembali; `awan.js` folder cloud; `hp.js` penghubung ke aplikasi Android; `perbarui.js` pembaruan aplikasi Android; `baru.js` pembaruan di komputer
- Nama lama "meja" sengaja dipertahankan pada basis data, header, dan beberapa nama berkas supaya data pengguna versi 2 tetap terbaca
- `assets/vendor/` pustaka pihak ketiga (lihat `LISENSI.txt`), dibuat dari `alat-build/`

## Berbagi kode sumber

Sebagian editor berlisensi AGPL-3.0. Bila ekoffice dipakai orang lain lewat internet, kode sumbernya harus bisa mereka dapatkan. Tautan ada di `editor/SUMBER.html`; tambahkan alamat GitHub Anda di sana setelah repo dibuat.
