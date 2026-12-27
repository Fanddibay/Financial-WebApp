# Fanplanner · Audit sebelum revamp

[Hasil implementasi fase 1 dan panduan rilis](phase-1.md) memuat hasil pengujian terbaru. Temuan di bawah mendokumentasikan kondisi sebelum perbaikan.

Versi 4.2.1 · Cabang `Finance-WebApp` · Commit `a11d105` · [Acuan desain dan motion](../../design.md)

**Rekomendasi utama — mulai dari alur catat → simpan → periksa saldo.** Satu catatan rutin bisa tercatat tiga kali. Mencoba ulang penyimpanan yang gagal bisa menggandakan pemasukan. Keduanya memengaruhi semua laporan dan fitur anggaran yang akan dibangun.

Pertahankan Vue, Pinia, Tailwind dan penyimpanan lokal untuk tahap pertama. Ada peluang besar memperbaiki kecepatan dan keandalan dengan perubahan terbatas di layanan transaksi, ekspor dan konfigurasi build. Semua perubahan di bawah masih berupa usulan.

[Kasus uji](#1-temuan-yang-bisa-diulang) · [Arsitektur](#2-peta-aplikasi) · [Backend](#3-backend-dan-privasi-sebelum-rilis) · [Performa dan UX](#4-performa-dan-pengalaman-pengguna) · [Roadmap fitur](#5-urutan-pengerjaan-yang-disarankan) · [Hasil tes](#6-verifikasi-teknis)

## 1. Temuan yang bisa diulang

Pengujian memakai data sintetis pada build lokal di Chrome, zona waktu Asia/Jakarta. Uji layanan memanggil kode proyek di browser terisolasi. P0 berarti perlu dibereskan sebelum memperluas fitur yang bergantung padanya.

| Prioritas | Cara mengulang dan hasil saat ini | Kriteria lulus setelah perbaikan |
| --- | --- | --- |
| P0 · Catatan rutin | Atur satu pengeluaran harian Rp10.000 yang dimulai kemarin. Buka Beranda tiga kali pada pukul 12.00 WIB di tanggal yang sama. [Tercatat Rp30.000](rutin.png). Pukul 01.30 WIB, form manual juga memakai tanggal kemarin. | Satu transaksi per jadwal dan tanggal lokal, termasuk saat membuka tab kedua, kembali dari latar belakang, atau memuat ulang. Uji pergantian hari dan akhir bulan. |
| P0 · Simpan semua | Dari saldo nol, antrekan pemasukan Rp100.000 dan pengeluaran Rp150.000. Simpan semua. Baris pertama sudah tersimpan saat baris kedua ditolak. Tutup peringatan dan coba lagi. Pemasukan tercatat dua kali dan saldo menjadi Rp50.000. | Validasi seluruh antrean terhadap saldo hasil perhitungan. Bila satu baris gagal, saldo, kuota dan seluruh transaksi tetap seperti semula. Draf tetap tersedia. |
| P0 · Edit saldo | Masukkan Rp100.000, belanjakan Rp25.000, lalu ubah pengeluaran itu menjadi Rp125.000. Hasilnya [saldo minus Rp25.000](saldo.png) meski pembuatan transaksi melarangnya. | Terapkan aturan saldo yang sama saat buat, edit, pindah kantong, patungan dan transaksi rutin. Saat edit, kembalikan dampak transaksi lama sebelum menghitung nilai baru. |
| P0 · Cadangan besar | Uji ekspor JSON terenkripsi dengan 100, 1.000 dan 5.000 transaksi contoh. Hanya 100 yang berhasil. Dua uji lain gagal dengan `Maximum call stack size exceeded`. Ukuran setiap baris dan browser memengaruhi batasnya. | Ekspor dan pulihkan 5.000 baris contoh. Cocokkan jumlah, relasi dan saldo. Uji kondisi penyimpanan penuh tanpa merusak data lama. |
| P0 · Pemulihan | Ekspor 3 transaksi, 1 target, 1 patungan dan 1 jadwal. Impor ke profil browser baru. Transaksi dan target kembali, patungan dan jadwal menjadi 0. Impor file yang sama lagi menghasilkan 6 transaksi dan 2 target. | Bedakan “Gabungkan” dan “Pulihkan”. Tampilkan pratinjau jumlah, duplikat dan relasi hilang. Sertakan patungan, jadwal serta aktivitas simulasi. Pertahankan pembaca file lama. |
| P1 · Hapus target | Alokasikan Rp25.000 ke target lalu hapus target melalui layanan. Satu transfer tetap menunjuk target yang hilang. [Teks konfirmasi](../../src/i18n/id.ts) menyatakan riwayat ikut terhapus. | Sepakati opsi arsip atau pengembalian dana, lalu samakan perilaku, ringkasan dan teks konfirmasi. Uji juga penghapusan kantong yang pernah mendanai target. |
| P1 · Kategori | Ubah jenis bawaan dari pengeluaran ke pemasukan, isi nominal dan simpan tanpa memilih ulang kategori. [Gaji contoh masuk kategori Makanan](riwayat.png). | Pilihan kategori harus cocok dengan jenis transaksi. Simpan ID stabil dan terjemahkan saat ditampilkan. Uji ganti bahasa setelah menyimpan. |

**Titik perbaikan terkecil**

- [Jadwal](../../src/services/recurringService.ts) mencampur tengah malam lokal dengan tanggal UTC dari `toISOString()`. [App.vue](../../src/App.vue) memproses jadwal saat aplikasi dibuka dan kembali aktif. Bedakan tanggal buku lokal dari waktu pencatatan UTC. Periksa pasangan ID jadwal dan tanggal sebelum menulis. Untuk jadwal yang terlewat, tampilkan daftar yang perlu ditinjau pengguna.
- [Store transaksi](../../src/stores/transaction.ts) mengecek saldo saat membuat pengeluaran. [Patungan](../../src/services/splitService.ts) dan jadwal memanggil [layanan transaksi](../../src/services/transactionService.ts) langsung. Pusatkan validasi di layanan itu. Gunakan satu kali penulisan daftar untuk penyimpanan banyak transaksi pada [form](../../src/views/TransactionFormView.vue) dan [hasil pindai](../../src/components/transactions/AddTransactionModal.vue).
- [Konversi berkas](../../src/utils/encryption.ts) menyebarkan seluruh buffer menjadi argumen fungsi sekaligus. Kerjakan konversi per bagian dan pertahankan format file. [Ekspor dan impor](../../src/utils/dataExport.ts) saat ini menambahkan entitas dengan ID baru. Pisahkan versi format cadangan dari versi aplikasi dan petakan ulang referensi terkait sebelum menyimpan.
- Jangan menghapus otomatis transaksi lama yang mirip. Tampilkan kandidat duplikat dan dampaknya ke saldo agar pengguna dapat meninjaunya.

## 2. Peta aplikasi

[Bootstrap](../../src/main.ts) memeriksa salinan data PWA, menyiapkan Pinia, router, bahasa, tema, identitas perangkat dan kantong utama. [Router](../../src/router/index.ts) berisi 22 entri termasuk pengalihan dan halaman yang tidak ditemukan. Repositori memuat 20 view, 62 komponen Vue, 13 store dan 11 modul layanan, termasuk berkas yang tidak masuk build.

| Area | Perilaku dan sumber data |
| --- | --- |
| Pencatatan | Tombol tambah membuka [pilihan metode](../../src/components/transactions/AddTransactionModal.vue). Form manual, teks dan pindai memakai [umpan balik setelah simpan](../../src/composables/useAddTransactionFlow.ts). Transaksi pengguna tersimpan di `localStorage`. |
| Saldo dan laporan | [Beranda](../../src/views/HomeView.vue) dan [Kantong](../../src/views/PocketsView.vue) menjumlahkan saldo kantong dan nilai target, termasuk simulasi. [Dashboard](../../src/views/DashboardView.vue) menghitung pemasukan dikurangi pengeluaran. Transfer internal dikecualikan dari arus kas. Gunakan nama metrik yang berbeda. |
| Target | [Store target](../../src/stores/goal.ts) menghitung setoran, alokasi dan penarikan. [Simulasi investasi](../../src/services/investmentGoalService.ts) menyimpan aktivitas terpisah. Pisahkan pokok dari simulasi saat menampilkan nilai yang bisa ditarik. |
| Patungan | [Pembagian per item](../../src/components/split/SplitBillSheet.vue) menghitung pajak, layanan dan porsi pengguna. Porsi sendiri menjadi pengeluaran terkait. [Riwayat patungan](../../src/views/SplitHistoryView.vue) diakses dari Profil dan dapat diekspor. |
| Teks dan OCR | [Parser lokal](../../src/utils/textParser.ts) mengenali “kopi 25rb kemarin” dan “gaji 5 juta” pada uji contoh. [Pemindai transaksi](../../src/components/transactions/ReceiptScanner.vue) dan [OCR patungan](../../src/services/receiptOcrService.ts) punya jalur Tesseract tersendiri. Keduanya mencoba `eng+ind`, tetapi aset bahasa lokal hanya memuat `eng`. |
| Minfan | [Chat](../../src/services/chatService.ts) memakai [analisis lokal](../../src/services/financialAI.ts) secara default. Bila kunci OpenAI disetel, pesan dan konteks ringkasan dapat dikirim ke layanan eksternal. Riwayat chat disimpan lokal. |
| Paket dan pembayaran | [Kuota Basic](../../src/stores/token.ts) menetapkan 10 input manual, masing-masing 3 pindai, teks dan chat per hari, serta 1 patungan per 3 hari. [Batas lain](../../src/composables/usePocketLimits.ts) mencakup 2 kantong termasuk utama dan 1 target. [Pembayaran](../../src/stores/paymentModal.ts) melalui Lemon Squeezy atau instruksi manual. |
| PWA | [Sinkronisasi lokal](../../src/utils/pwaDataSync.ts) menyalin data ke Cache Storage dan mencoba memulihkannya saat mode mandiri. Tidak ada sinkronisasi transaksi lintas perangkat lewat Supabase. Saat hanya lisensi lokal yang kosong, fungsi pemulihan bisa menyalin seluruh isi cache tanpa membandingkan waktu penyimpanan. Uji kasus ini di iOS dengan transaksi lokal yang lebih baru. |
| Admin dan backend | Supabase Auth, pengelolaan lisensi, [audit aktivitas](../../src/composables/useAdminAuditLogs.ts) serta [empat Edge Function](../../supabase/functions) untuk aktivasi, pengecekan, penonaktifan dan webhook. Admin mengambil daftar lisensi lalu menyaring dan membagi halaman di browser. |

## 3. Backend dan privasi sebelum rilis

Temuan ini berasal dari kode dan SQL di repositori. Konfigurasi, izin efektif dan data produksi belum diverifikasi.

| Prioritas | Bukti di repositori | Rekomendasi |
| --- | --- | --- |
| P0 · Hak akses | [SQL awal](../../supabase-setup.sql) memuat kebijakan baca dan ubah yang luas. [SQL admin](../../supabase/fix-admin-rls.sql) dan [migrasi audit](../../supabase/migrations/create_audit_logs_table.sql) belum membedakan admin dari pengguna terautentikasi biasa pada kebijakan terkait. [Pemeriksaan UI](../../src/utils/adminAuth.ts) menerima `user_metadata.role`. | Verifikasi izin efektif di lingkungan uji. Putuskan peran di server, batasi akses tabel dan uji peran tamu, pengguna dan admin secara terpisah. Ikuti [panduan RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security). |
| P0 · Lisensi | [Klien](../../src/services/licenseService.ts) dapat beralih ke operasi tabel langsung. [Aktivasi](../../supabase/functions/activate-license/index.ts) dapat melanjutkan saat validasi eksternal gagal. Sejumlah log mencetak nilai lisensi. | Wajibkan bukti pembelian atau penerbitan admin untuk aktivasi baru. Pertahankan status “menunggu verifikasi” ketika penyedia tidak tersedia. Samarkan token di log. |
| P0 · Kontrak data | [Webhook](../../supabase/functions/lemon-webhook/index.ts) menulis `created_at` dan tidak memeriksa hasil tulis sebelum merespons sukses. [Kode admin](../../src/composables/useAdminLicenses.ts) mengenal `disabled`. Skema awal tidak memuat kolom dan status itu. | Satukan definisi dalam migrasi yang bisa dijalankan dari database kosong. Uji peristiwa pertama, kiriman ulang, kegagalan tulis dan pengembalian dana. |
| P0 bila AI eksternal aktif | Jalur OpenAI membaca kunci dari variabel frontend atau penyimpanan lokal. Salinan PWA juga menyertakan kunci bila tersedia. Pengujian memakai mode lokal. | Simpan kunci milik aplikasi di server, batasi konteks dan minta persetujuan sebelum mengirim data. Lihat [panduan kunci API OpenAI](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety). |

## 4. Performa dan pengalaman pengguna

**Eksperimen terisolasi.** Konfigurasi proyek belum diubah. Angka JavaScript adalah penjumlahan ukuran gzip setiap modul hasil build yang dimuat untuk membuka Beranda, tanpa gambar, font dan unduhan service worker. Ukuran precache berasal dari laporan Workbox.

| Ukuran atau skenario | Build saat ini | Build percobaan |
| --- | --- | --- |
| JavaScript awal Beranda | 664.891 byte | 320.684 byte, turun 51,8% |
| Precache saat instalasi | 45 berkas, 5.377 KiB | 55 berkas, 7.407 KiB |
| Muat ulang offline setelah service worker aktif | Halaman kosong setelah 1 maupun 2 kunjungan online | Beranda terbuka setelah 1 kunjungan online. Transaksi tersimpan saat offline dan tetap muncul di Riwayat setelah muat ulang. |

Di [konfigurasi Vite](../../vite.config.ts), `id.includes('vue')` juga cocok dengan nama direktori `my-vue-app`. Hasil build lokal memasukkan XLSX, jsPDF dan html2canvas ke `vue-vendor`. Percobaan membatasi pencocokan ke nama paket Vue, Pinia, Vue Router, i18n dan Font Awesome setelah `node_modules/`. Dampaknya bergantung pada path build.

Untuk uji offline, percobaan juga menghapus pengecualian `index*.js`, `vue-vendor*.js` dan `fontawesome*.js` dari precache. Langkah berikutnya adalah menyimpan berkas yang dibutuhkan saat aplikasi dibuka, menunda pustaka ekspor sampai diminta, lalu mengukur ulang biaya instalasi dan pembaruan. Logo Beranda sendiri berukuran sekitar 974 kB gzip untuk lebar tampil 96 px.

**Riwayat panjang.** Dengan 20 baris terdapat 378 elemen di dalam `main`. Dengan 1.000 baris, [Riwayat](../../src/views/TransactionsView.vue) merender 16.121 elemen dan satu tugas di thread utama memakan 171 ms pada pengujian lokal. Mulai dengan 50 baris dan tombol “Muat lagi”. Pencarian, total dan ekspor tetap harus mencakup semua hasil filter.

**Navigasi dan aksesibilitas.** [Beranda](beranda.png) mengulang ajakan membuat target. [Form](form.png) bertabrakan dengan chat dan navigasi. Pada [desktop](desktop.png), kolom tetap 430 px. Tombol tambah belum bernama untuk pembaca layar, fokus Tab keluar dari lembar tambah, dan viewport membatasi zoom. Pemeriksaan kamus menemukan 45 kunci Indonesia yang belum ada dalam bahasa Inggris serta 4 sebaliknya.

Rute `/dashboard`, `/recurring` dan `/receipt-scan` bisa dibuka langsung. Tidak ditemukan penghubung yang jelas dari navigasi utama. Pemindai transaksi dari tombol tambah berbeda dari pemindai untuk patungan. Profil menandai notifikasi sebagai fitur mendatang. Salinan beberapa view di `components/notifications`, `FinancialInsightCard` dan `SplitBillChoiceSheet` tidak masuk hasil build yang diukur. Tinjau sebelum memutuskan pemakaian ulang atau penghapusan.

## 5. Urutan pengerjaan yang disarankan

| Tahap | Hasil yang dituju | Bukti selesai |
| --- | --- | --- |
| 1 · Data dan rilis | Tes regresi untuk kasus bagian 1, aturan transaksi terpusat, tanggal lokal, cadangan lengkap, verifikasi akses admin dan kontrak lisensi. | Tidak ada penulisan sebagian atau duplikasi saat mencoba ulang. Pulihkan cadangan lama dan baru. Uji skema serta izin di lingkungan uji. |
| 2 · Alur harian | Beranda, tambah transaksi dan Riwayat memakai [acuan desain](../../design.md). Perbaiki fokus, kontras, visibilitas saldo, cache dan ukuran JS. | Catat transaksi dari layar kecil dengan keyboard terbuka. Muat ulang offline dan periksa saldo. Uji daftar panjang di ponsel nyata. |
| 3 · Fitur bernilai tinggi | **Templat transaksi** untuk catatan berulang yang nominalnya berubah. **Kalender tagihan** memakai jadwal yang sudah ada. **Anggaran per kategori** memakai kategori stabil dan transaksi tanpa transfer internal. | Templat membuat draf yang bisa dikoreksi. Tagihan menampilkan status jatuh tempo tanpa mendebit dua kali. Total pemakaian anggaran cocok dengan Riwayat terfilter. |
| 4 · Perluasan | **Status pelunasan patungan** per peserta dan **laporan bulanan** yang dapat ditelusuri. Pertimbangkan sinkronisasi cloud opsional setelah ada kebutuhan lintas perangkat. | Pembayaran teman tidak menggandakan pengeluaran. Setiap angka laporan dapat dibuka ke transaksi sumber. Sebelum cloud, sepakati kepemilikan data, konflik dan pemulihan. |

## 6. Verifikasi teknis

| Pemeriksaan | Hasil |
| --- | --- |
| Build Vite dan ESLint `src` | Build berhasil. ESLint tanpa error atau peringatan. [Vercel](../../vercel.json) dan [Netlify](../../netlify.toml) memanggil `build-only` yang tidak ada di [package.json](../../package.json). Selaraskan keduanya dengan `npm run build`. |
| Vitest | 9/9 lulus pada Node 20.19.0 sesuai [.nvmrc](../../.nvmrc). Pada Node 26.7.0, 3 tes gagal karena `localStorage` tidak tersedia di setup tes. [Cypress](../../cypress/e2e/example.cy.ts) masih mencari teks contoh “You did it!”. |
| TypeScript frontend | 91 error pada 25 berkas. Terbanyak di parser struk, validasi gambar dan simulasi investasi. Dua blok `catch` di [store lisensi](../../src/stores/token.ts) menggunakan variabel `error` yang tidak dideklarasikan. Build Vite belum menjalankan pemeriksaan tipe. |
| Edge Functions | Empat berkas lulus pemeriksaan tipe Deno 2.9.8 dengan resolusi dependensi terpisah. Lint menemukan 13 masalah, termasuk 12 terkait deklarasi impor. |
| Browser | Playwright dan axe-core pada Chrome lokal. Uji mencakup lebar 320, 390 dan 1440 px, kondisi kosong dan berisi, tema gelap, bahasa Inggris, formulir, patungan, filter, rute langsung, pengalihan tamu admin dan offline. |

Perintah yang bisa diulang dari root proyek dengan dependensi terpasang dan konfigurasi Supabase untuk pengujian lokal

```sh
npm run build
npx --no-install vitest run
npx --no-install eslint src
npx --no-install vue-tsc --noEmit -p tsconfig.app.json
deno check --no-lock --node-modules-dir=none supabase/functions/*/index.ts
deno lint supabase/functions
```

**Batas audit.** Belum ada pengujian autentikasi admin dengan akun nyata, transaksi pembayaran, webhook langsung, konfigurasi Supabase produksi, OCR dari kamera fisik, OpenAI eksternal atau instalasi perangkat iOS dan Android. Semua data uji dibuat terpisah dari data pengguna. Angka performa lokal perlu divalidasi ulang pada perangkat sasaran.
