# Fanplanner · Audit aksesibilitas dan input transaksi

[Demo ponsel](demo.mp4) · [Profil](profil.png) · [Ketik transaksi](tulis.png) · [Nominal saat mengetik](nominal.png) · [Tinjauan](ringkas.png) · [Pindai struk](pindai.png) · [Per item](hasil.png)

## Cakupan

Audit ini memakai [WCAG 2.2 tingkat A dan AA](https://www.w3.org/TR/WCAG22/) serta [acuan desain Fanplanner](../../../design.md). Ukuran tombol utama mengikuti target produk 44 px. [SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) menetapkan minimum 24 × 24 CSS px dengan pengecualian. [SC 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) menetapkan rasio 4,5∶1 untuk teks biasa dan 3∶1 untuk teks besar.

Profil menyatukan pengaturan dalam satu halaman. Preferensi harian tampil lebih dulu. Lisensi dan petunjuk pemasangan bisa dibuka saat diperlukan. Tombol kamera dan galeri memakai ilustrasi struk yang sama dengan Patungan, agar pemilihan sumber foto konsisten. Animasi garis pindai dan transisi mengikuti preferensi pengurangan gerak. Progres juga tersedia sebagai angka.

Ketik transaksi menampilkan jenis dan nominal sebelum pengguna membuka tinjauan. Kalimat awal tetap tersedia untuk koreksi. Per item hanya muncul jika jumlah harga dikali kuantitas cocok dengan total yang terbaca. Masing-masing mode mempertahankan isian sendiri selama tinjauan terbuka. Jika isian diubah, selisih nominal muncul sebelum penyimpanan. Angka yang cocok tidak menjamin OCR membaca foto dengan benar.

## Temuan dan tindakan

Tingkat keparahan menggambarkan dampak awal. Nomor baris menunjuk ke berkas setelah perbaikan, relatif terhadap akar proyek.

### Dapat dipersepsi

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| High | `src/components/ui/BaseButton.vue:27` | Teks putih di atas latte pada Dapatkan Token hanya 1,42∶1. | Tinta #332318 di atas #EBD5BD mencapai 10,60∶1. | 1.4.3, label aksi perlu terbaca. |
| Medium | `src/assets/main.css:571` | Teks pilihan target 3,95∶1. | Tinta pada latar terang mencapai 13,80∶1. | 1.4.3, opsi lain perlu terbaca. |
| Medium | `src/components/settings/ImportModal.vue:134` | Pilih File di tema gelap 4,15∶1. | Warna tinta dan kertas mencapai 15,18∶1. | 1.4.3, kontras teks biasa. |
| High | `src/components/charts/IncomeExpenseComparisonChart.vue:196`, `src/components/charts/CategoryBreakdownChart.vue:172`, `src/components/charts/ExpenseChart.vue:187` | Grafik kanvas tidak menjelaskan nilai. | Nama aksesibel memuat label dan angka per seri atau kategori. | 1.1.1, data grafik tersedia sebagai teks. |
| Medium | `src/components/settings/ExportModal.vue:79` | Margin negatif menumpuk peringatan dengan kolom sandi. | Blok peringatan memiliki jarak sendiri. | 1.4.10, pesan dan kolom dapat dibaca pada layar sempit. |
| Medium | `src/components/layout/AppHeader.vue:76`, `src/assets/main.css:128` | Posisi chat terpisah dari kelompok aksi. Saat teks diperbesar, ikon menimpa lonceng. | Keempat aksi berada di baris yang sama dan urutan Tab mengikuti tampilan. | 1.4.4, 1.4.12, 2.4.3. |
| Medium | `src/components/settings/ImportExportGuideSheet.vue:45` | Video diputar otomatis, petunjuk ringkas hanya menjelaskan hasil. | Putar atas permintaan dan tiga langkah tertulis untuk ekspor serta pemulihan. | 1.2.1, 2.2.2, pengguna dapat membaca dan menentukan waktu pemutaran. |

### Dapat dioperasikan

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| High | `src/components/transactions/ReceiptScanner.vue:449,717` | Foto yang diperbesar bergantung pada gerakan seret. | Tab menjangkau area foto. Tombol arah, panah keyboard, gulir sentuh dan seret tersedia. | 2.1.1 dan 2.5.7, alternatif tanpa seret. |
| High | `src/components/settings/ImportModal.vue:127` | Kontrol file tersembunyi hanya dipicu label. | Tombol dapat menerima fokus, membuka pemilih file dengan Enter dan terhubung ke pesan kesalahan. | 2.1.1, 3.3.1. |
| High | `src/composables/useDialogFocus.ts:10` | Latar dan lembar di bawah dialog dapat ikut terbaca. | Latar menjadi inert. Tab dan Shift+Tab tetap di panel aktif. Escape mengembalikan fokus ke pemicu yang tersedia. | 2.4.3, 2.4.7, 2.4.11. |
| Medium | `src/App.vue:78` | Tindakan header dilalui berulang dengan keyboard. | Tautan pertama memindahkan fokus langsung ke isi. | 2.4.1, lewati navigasi berulang. |
| Medium | `src/components/transactions/EntryAmount.vue:159`, `src/components/transactions/TransactionForm.vue:338`, `src/components/layout/AppHeader.vue:88`, `src/components/transactions/TextInputModal.vue:202` | Nama aksesibel menggantikan singkatan, inisial atau angka yang terlihat. | Nama memuat teks visual dan keterangan aksi. | 2.5.3, pengguna kontrol suara dapat mengucapkan label di layar. |
| Low | `src/components/ui/BaseButton.vue:31`, `src/assets/main.css:573` | Varian kecil hanya 40 px. | Tombol dasar setinggi minimal 44 px dan footer lembar 48 px. | Sasaran internal untuk kenyamanan sentuh. Tinggi 40 px sendiri tidak melanggar SC 2.5.8. |

### Dapat dipahami

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| Medium | `src/App.vue:26` | Bahasa dokumen tidak selalu mengikuti panel di luar aplikasi utama. | Bahasa pada html mengikuti bahasa aplikasi. | 3.1.1, pembaca layar dapat memilih pengucapan. |
| Medium | `src/components/transactions/TextInputModal.vue:218`, `src/components/transactions/ReceiptScanner.vue:616` | Koreksi nominal dan penelusuran isian tidak lengkap memerlukan beberapa langkah. | Pesan terkait kolom, fokus kembali ke kalimat atau item pertama yang salah. | 3.3.1, 3.3.3, perbaikan bisa langsung dilakukan. |

### Andal

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| Medium | `src/views/ProfileView.vue:441,462` | Preferensi tersebar di tab. | Satu halaman, sakelar dengan status, pilihan bahasa bawaan dan rincian yang bisa dibuka. | 4.1.2, nama, peran, dan nilai kontrol tersedia. |
| Medium | `src/components/transactions/ReceiptGuide.vue:48`, `src/components/transactions/TextInputModal.vue:232`, `src/components/transactions/ReceiptScanner.vue:648` | Pengguna harus memeriksa hasil baca secara visual. | Progres, nominal dan selisih tersedia melalui status aksesibel. | 4.1.3, perubahan bisa disampaikan tanpa memindah fokus saat mengetik. |

## Hasil pengujian

[Unduh hasil per keadaan dan tema](audit.csv)

- Sebelum perbaikan, axe-core 4.14.1 mencatat 108 kemunculan pada 48 kombinasi layar dan tema. Ada 102 ketidaksesuaian label, empat masalah kontras dan dua grafik tanpa nama. Komponen yang sama dapat terhitung beberapa kali.
- Setelah perbaikan, tidak ada pelanggaran otomatis pada 66 kombinasi, yaitu 33 keadaan antarmuka dalam dua tema di Chromium 390 × 844. Aturan yang diaktifkan adalah wcag2a, wcag2aa, wcag21a, wcag21aa dan wcag22aa. Set pemeriksaan berubah karena tab lama dihapus dan beberapa keadaan baru ditambahkan.
- Pemeriksaan meliputi Profil, lisensi, petunjuk instalasi, ekspor, impor dan kesalahan impor, panduan, paket, edit nama, beranda, pemilih cara input, teks kosong, gagal, terisi dan tinjauan teks, pindai, hasil, foto, perbesaran, edit item, satu transaksi, riwayat, formulir manual, laporan, kantong, detail target, jadwal, riwayat patungan, pindai patungan, login admin, Patungan, notifikasi dan chat.
- Audit manual tambahan memeriksa urutan Tab dan Shift+Tab, Enter, Escape, Space, pemilih file, fokus kembali, tema kontras tinggi, nama peran dan pohon aksesibilitas Chrome. Saat foto dibuka, hanya dialog Foto struk yang terekspos di pohon tersebut. Fokus keyboard 3 px tetap terlihat pada jalur Profil yang diuji.
- Pengujian tata letak mencakup 320 × 568, 320 × 640, 390 × 844, 812 × 375 dan 1280 × 820. Pengujian terpisah memakai ukuran font dasar 200%, spasi teks SC 1.4.12, pengurangan gerak, dua bahasa, tema terang dan gelap. Tidak ditemukan gulir horizontal pada panel yang diukur.
- Playwright dengan Chrome dan WebKit menguji OCR lokal pada gambar contoh. Nasi goreng 2 × Rp10.000 dan es teh Rp4.000 menghasilkan total Rp24.000. Percobaan mencakup pembatalan, HEIC, koreksi selisih, kolom kosong, perpindahan mode, penyimpanan satu atau dua transaksi dan klik ganda. Dalam kedua mode, penggunaan pemindai bertambah satu kali. Pemasukan “Gaji masuk 1,5 juta” tersimpan satu kali sebesar Rp1.500.000.
- Build, lint, pemeriksaan tipe, 106 tes unit dan 12 tes Cypress lulus. [Tiga tes regresi](../../../cypress/e2e/accessible-entry.cy.ts) mencakup Profil, input teks dan berkas yang ditolak.

### Yang perlu diperiksa manusia

Axe juga memberi 314 penanda kontras yang tidak bisa disimpulkan otomatis, termasuk elemen yang berulang di atas pola, gradasi atau lapisan lain. Dua penanda tambahan terkait takarir pada panduan backup yang sama di dua tema. Sampel warna dasar diperiksa terpisah. Angka di bawah tidak memperhitungkan setiap piksel motif.

| Pasangan warna | Rasio |
| --- | --- |
| Teks sekunder #6F6962 di #F5F3EF | 4,89∶1 |
| Aksi kopi #79553C di #F5F3EF | 5,96∶1 |
| Aksi di tema gelap #E6C4A6 di #302E2B | 8,26∶1 |
| Contoh teks #755E4E di #F6EADD | 5,11∶1 |
| Nominal #382516 di #EBD5BD | 10,24∶1 |

**Not verified** · Pembacaan langsung dengan VoiceOver dan TalkBack, pengambilan foto dengan kamera fisik, semua kombinasi latar dinamis, kebutuhan takarir untuk setiap bunyi pada video lama, dan halaman admin di balik autentikasi. Audit ini belum membuktikan kepatuhan penuh terhadap WCAG. Prioritas berikutnya adalah mengecek pengumuman nominal, perpindahan fokus dan pembesaran foto memakai kedua pembaca layar di perangkat fisik.

## Verifikasi rilis

[Fanplanner produksi](https://fanplanner.vercel.app/profile) menjalankan build `index-YY9DeGHF.js` pada saat pengujian. Seluruh 91 berkas publik cocok dengan hasil build. Chrome dan WebKit dengan profil ponsel dapat memuat ulang beranda secara offline setelah service worker aktif. Navigasi ke pengaturan notifikasi juga berhasil. Permintaan push lokal sempat gagal karena lingkungan pengujian memakai alamat backend tiruan. Pemeriksaan pengaturan pada URL produksi lulus. Pengiriman push ke ponsel terkunci tidak diuji dalam audit ini.

Pada URL yang sama, dua sesi browser terisolasi berisi data contoh berhasil menguji edit dan batal di Profil, bahasa, tema, fokus keyboard, input teks, OCR, pembesaran, peralihan mode serta pencegahan simpan ganda. Rilis frontend ini tidak membutuhkan migrasi basis data.

**Approve** untuk alur dan kondisi yang diuji.
