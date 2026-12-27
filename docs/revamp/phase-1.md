# Fase 1 Fanplanner · data dan rilis

Status implementasi lokal setelah [audit](README.md). Pengujian memakai data sintetis, build Vite dan PostgreSQL terisolasi. Belum ada deploy, perubahan akun atau migrasi database produksi.

## Perubahan yang memengaruhi pengguna

| Alur | Keputusan dan alasan |
| --- | --- |
| Pencatatan | [Layanan transaksi](../../src/services/transactionService.ts) menghitung dampak operasi terhadap saldo kantong dan pokok target. Saldo negatif historis tidak diperburuk. Jika satu baris gagal, antrean form dan kuota tetap utuh. Data lama yang mirip tidak dihapus. |
| Jadwal | Satu transaksi per ID jadwal dan hari lokal. Jadwal tanggal 31 mengikuti akhir bulan yang lebih pendek. Pemasukan diproses dahulu. Pengeluaran tanpa saldo cukup menunggu pemeriksaan berikutnya pada hari yang sama. Tidak ada penagihan susulan otomatis untuk hari yang terlewat. |
| Target dan patungan | Arsip mengembalikan sisa pokok ke kantong utama dan menjaga riwayat. Simulasi tidak dicairkan. Kantong yang masih terhubung dilindungi. Pembagian rupiah mempertahankan total. Menghapus pengeluaran patungan juga menghapus rinciannya setelah konfirmasi. |
| Cadangan | [Backup v2](../../src/utils/dataExport.ts) mencakup transaksi, kantong, target, patungan, jadwal, aktivitas investasi dan preferensi. Avatar, riwayat chat, kuota, lisensi dan kredensial tidak ikut. File v1 tetap bisa dibaca. Relasi yang memang tidak ada di v1 tidak dapat direkonstruksi. |
| Impor | Data keuangan kosong memakai **Pulihkan** untuk file lengkap. Selain itu, **Gabungkan** mempertahankan ID lokal. Pratinjau menampilkan jumlah masuk, duplikat dan relasi tidak lengkap. Data yang berubah setelah pratinjau membatalkan impor. File satu target tidak mendebit atau mengkredit kantong penerima. |
| Offline | Tunggu service worker aktif saat kunjungan awal. Beranda, formulir, riwayat, font dan modul ekspor tersedia offline. Mesin OCR diunduh saat pemakaian pertama agar instalasi awal tetap kecil. Pemindaian membutuhkan satu pemakaian online yang berhasil dan cache yang masih tersedia. Video panduan tetap memerlukan jaringan. |
| Performa | Riwayat menampilkan 50 baris awal dan menambah 50 saat mendekati akhir. Filter, jumlah dan ekspor menghitung semua hasil. Excel, PDF, Supabase dan analisis chat dimuat ketika diperlukan. Struktur komponen dipertahankan sesuai [design.md](../../design.md). |

Data keuangan tetap di perangkat. [Penyimpanan](../../src/services/storage.ts) memakai Web Locks bila tersedia dan membatalkan penulisan sebelumnya jika suatu operasi gagal menulis. Browser tanpa Web Locks tidak menjamin isolasi lintas tab. localStorage tidak menjamin transaksi lintas kunci saat proses browser berhenti mendadak. Cache PWA hanya membantu instalasi kosong bila browser berbagi cache. Simpan cadangan terenkripsi di luar browser dan simpan passphrase secara terpisah.

## Hasil verifikasi lokal

Chrome headless, lebar 390 px dan zona waktu Asia/Jakarta. Pengukuran JS menjumlahkan gzip tiap modul di assets yang dimuat saat membuka Beranda. Precache adalah estimasi Workbox sebelum kompresi jaringan.

| Pemeriksaan | Audit awal | Setelah fase 1 |
| --- | ---: | ---: |
| JavaScript awal Beranda | 664.891 byte | 267.983 byte |
| Precache | 5.377 KiB | 2.900 KiB |
| Elemen dalam main pada 1.000 transaksi | 16.121 | 857 |
| Muat ulang offline setelah satu kunjungan | Halaman kosong | Bisa menyimpan dan membaca ulang transaksi |
| File terenkripsi 5.000 transaksi | Ekspor gagal | Pulih 5.000, impor ulang tetap 5.000 |

- Chrome menguji antrean gagal dua kali, dua tab dengan jadwal yang sama, pencarian baris ke-1.000, terjemahan Gaji ke Salary, ekspor Excel 1.001 transaksi, pembuatan PDF dan OCR online lalu offline. Pengujian Profil memakai dua konteks browser terpisah.
- Vitest menguji layanan, store dan komponen. Tes Deno memakai respons tiruan untuk kegagalan penyedia, pembelian produk lain, verifikasi webhook, refund dan pembatasan konteks chat.
- PostgreSQL lokal melalui PGlite menguji instalasi baru, peningkatan skema lama, pengulangan migrasi, akses per peran, perangkat lama, penerbitan, pengiriman ulang dan pencabutan lisensi. Fungsi auth.jwt dan peran Supabase disimulasikan. Pengujian belum mencakup gateway Supabase nyata, pembayaran langsung atau perangkat iOS fisik.

Jalankan pemeriksaan dari root proyek.

```sh
npm run type-check
npm run lint
npm run test:unit
npm run build
deno check --node-modules-dir=none --no-lock supabase/functions/*/index.ts
deno test --node-modules-dir=none --no-lock --allow-env supabase/tests/edge_test.ts
```

## Urutan rilis aman

1. Cadangkan database Supabase, kebijakan, fungsi dan konfigurasi. Uji pemulihan pada salinan terisolasi. Bandingkan jumlah lisensi per status, pasangan perangkat aktif dan riwayat audit. Simpan hasil sensitif di lokasi terbatas. Backup database tidak menyertakan buku transaksi lokal milik pengguna. Uji juga ekspor dari aplikasi lama ke profil browser terpisah.
2. Tetapkan akun admin yang telah diverifikasi dengan `app_metadata.role = admin` melalui kanal administrasi tepercaya, lalu perbarui sesi. Email dan metadata yang dapat diedit pengguna tidak memberikan hak admin. Tinjau [panduan RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).
3. Periksa status yang tidak dikenali dan duplikasi kunci setelah menghapus tanda hubung dan menyamakan kapitalisasi. Selesaikan konflik secara manual dengan bukti penerbitan. Hentikan sementara penulisan lisensi lama selama pergantian backend. Jangan jalankan skrip seed lama.
4. Terapkan [migrasi tunggal](../../supabase/migrations/20261225000000_secure_licenses.sql) ke staging terlebih dahulu. Migrasi mempertahankan token, perangkat dan audit lama. Jalankan [uji SQL](../../supabase/tests/licenses.sql) di database pengujian. Uji ini memakai transaksi yang diakhiri rollback. Pastikan anon tidak mempunyai izin tabel, pengguna biasa tidak dapat membaca atau menulis lisensi, dan hanya admin dapat mengelola lisensi. Periksa juga fungsi lama atau grant kustom yang dibuat di luar repo.
5. Rekonsiliasi lisensi berlabel `legacy`. Binding aktif pada perangkat yang sama tetap dikenali. Tandai hanya lisensi manual yang terbukti sah sebagai `issuer = 'manual'`. Untuk pembelian terverifikasi, cocokkan `issuer = 'lemon'` dan `lemon_order_id` dengan riwayat pesanan, termasuk refund lama. Lakukan sebelum pengguna pindah perangkat. Kunci lama tanpa bukti penerbitan memerlukan verifikasi ulang. Tinjau kunci contoh lama dan log historis yang mungkin berisi token penuh. Migrasi tidak menghapusnya.
6. Konfigurasikan secret dan deploy fungsi dari versi yang sama. Uji aktivasi, pemeriksaan, penggunaan perangkat kedua, pelepasan, retry dan refund pada staging. Pastikan kunci produksi tidak terpakai untuk pengujian. Peristiwa bertanda test mode diabaikan. Uji ulang menggunakan fixture bertanda tangan. Ikuti [verifikasi pembelian](https://docs.lemonsqueezy.com/api/license-api/validate-license-key) dan [tanda tangan webhook](https://docs.lemonsqueezy.com/help/webhooks/signing-requests).
7. Rilis frontend bertahap setelah kontrak backend lolos. Uji pembaruan dari PWA versi lama pada origin yang sama, bandingkan saldo, hitungan, relasi dan status lisensi. Pantau kode kegagalan tanpa mencatat token atau isi pesan. Periksa tampilan pada Android dan iOS aktual sebelum rilis luas. Jangan meminta pengguna menghapus data situs untuk memperbarui aplikasi.

### Konfigurasi berdasarkan lingkungan

| Lokasi | Nilai |
| --- | --- |
| Frontend | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` berupa kunci publik. `VITE_EXTERNAL_CHAT` mati secara default. |
| Edge Functions | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LEMON_STORE_ID`, `LEMON_PRODUCT_ID`, `LEMON_WEBHOOK_SECRET`. Deploy activate-license, check-license, deactivate-license dan lemon-webhook. Daftarkan license_key_created, license_key_updated, order_refunded dan subscription_expired. |
| Minfan opsional | Deploy minfan dengan `OPENAI_API_KEY` dan `OPENAI_MODEL` di server. Terapkan batas permintaan dan anggaran penyedia sebelum mengaktifkan `VITE_EXTERNAL_CHAT=true`. Jika pernah membundel kunci klien, rotasi kunci lama mengikuti [panduan OpenAI](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety). |

Endpoint perangkat memakai lisensi dan ID perangkat, bukan login pengguna. RPC penerbitan hanya dapat dipanggil service role. RLS mengatur akses panel admin. Flag dan kuota lokal dapat diubah pemilik browser sehingga operasi server berbayar memeriksa binding sendiri. Chat eksternal hanya untuk lisensi aktif dan meminta persetujuan setiap pesan. Selain pesan dan bahasa, data yang diteruskan ke OpenAI dibatasi pada total pemasukan, pengeluaran dan saldo. Jika ditolak atau layanan gagal, chat lokal tetap tersedia.

### Pemulihan saat gangguan

Hentikan perluasan rilis jika jumlah data berubah tanpa penjelasan. Pertahankan RLS ketat, hentikan penerbitan baru yang bermasalah dan nonaktifkan chat eksternal. Gunakan build kompatibel yang telah diuji. Hindari mengaktifkan lagi fallback tabel langsung atau klien lama yang mengabaikan arsip. Simpan bukti dan ekspor lokal sebelum perbaikan. Pulihkan snapshot database ke instance terpisah, rekonsiliasi perubahan sah sejak backup, lalu terapkan perbaikan terverifikasi. Jangan menimpa data produksi dengan snapshot lama.

### Tindak lanjut pembayaran

[Lemon Squeezy mengumumkan penghentian pemrosesan pembayaran pada 31 Maret 2027](https://www.lemonsqueezy.com/blog/saying-goodbye-to-lemon-squeezy). Jadwalkan ekspor dan rekonsiliasi pesanan, pemetaan hak akses ke penyedia berikutnya, serta uji refund dan perpindahan perangkat sebelum tanggal tersebut. Checkout saat ini tetap dipertahankan.
