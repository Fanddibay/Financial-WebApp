# Fanplanner di ponsel

[Demo interaksi 19 detik](demo.mp4) · [Beranda](beranda.png) · [Tema gelap](gelap.png) · [Profil](profil.png) · [Admin](admin.png)

## Cakupan

Pembaruan meliputi seluruh halaman pengguna dan admin yang terdaftar di router Vue 3. Tampilan memakai komponen Vue, Tailwind, CSS, ikon Lucide dan Font Awesome, serta token dari [design.md](../../../design.md). Pedoman kerja mengikuti AGENTS.md yang diberikan pemilik proyek. Tidak ada migrasi database. Dokumentasi visual menggunakan data contoh.

| Bidang | Bukti yang diperiksa | Hasil perbaikan |
| --- | --- | --- |
| Aksesibilitas | BaseInput, sakelar tema dan pajak, dialog bertumpuk, tombol kata sandi | 2 temuan diperbaiki |
| Tata letak | [Filter](filter.png), [kantong](kantong.png), tabel lisensi dan aktivitas, layar 320–1366 px | 3 temuan diperbaiki |
| Bahasa | Riwayat, Patungan dan Laporan, pilihan bahasa Indonesia dan Inggris | 1 temuan diperbaiki |
| Tipografi | Nominal rupiah, target, tombol jadwal di WebKit 320 px | 1 temuan diperbaiki |
| Warna | [Notifikasi](notifikasi.png) di tema gelap dan pilihan aktif di tema terang | 1 temuan diperbaiki |
| Interaksi | [Pindah uang](pindah.png), [struk](struk.png), [MinFan](minfan.png), tombol kembali dan aksi transaksi | 4 temuan diperbaiki |

## Temuan dan keputusan

Lokasi mengacu pada sumber sesudah perubahan. Semua temuan di bawah sudah ditangani.

| Dampak | Bidang | Lokasi | Sebelum | Sesudah | Alasan |
| --- | --- | --- | --- | --- | --- |
| HIGH | Interaksi | `src/services/receiptOcrService.ts:94` | Harga satuan dibagi lagi dengan jumlah barang | Baca harga satuan dan kalikan sekali. Tampilkan peringatan jika subtotal berbeda dari struk | Dua porsi seharga Rp10.000 harus berjumlah Rp20.000 |
| HIGH | Interaksi | `src/views/ReceiptScanView.vue:337` | Pembagian bergantung pada nama yang sedang diketik | Pakai ID selama pengeditan dan cek nama ganda sebelum lanjut | Mengubah nama tetap mempertahankan pembagian |
| HIGH | Interaksi | `src/views/ReceiptScanView.vue:468` | Header memakai event yang tidak dipancarkan | Teruskan fungsi melalui `:on-back` | Pengguna bisa kembali satu langkah di pemindaian |
| HIGH | Tata letak | `src/views/admin/AdminDashboardView.vue:270`, `src/views/admin/AdminAuditLogsView.vue:244` | Kolom aksi berada di luar layar | Baris berlabel di bawah 880 px, tabel di layar besar | Status, token dan tindakan terbaca bersama |
| MEDIUM | Aksesibilitas | `src/views/ProfileView.vue:446`, `src/components/split/SplitBillSheet.vue:577` | Kontrol tanpa nama | Beri label dan status sakelar | Pembaca layar mengenali fungsi dan nilai |
| MEDIUM | Aksesibilitas | `src/components/ui/BaseInput.vue:39`, `src/components/settings/ExportModal.vue:93` | Tombol mata menutupi petunjuk, atribut input masuk ke pembungkus | Sisakan ruang di kanan, hubungkan tombol ke input dan teruskan atribut | Kata sandi bisa diperiksa dengan sentuhan dan keyboard |
| MEDIUM | Tata letak | `src/views/TransactionsView.vue:423` | Empat dropdown memenuhi bagian atas | Pisahkan pencarian dan tipe dari filter di panel bawah | Transaksi pertama lebih cepat terlihat |
| MEDIUM | Tata letak | `src/views/PocketDetailView.vue:404` | Ringkasan 30 hari sempat masuk area tombol mata | Letakkan di baris sendiri dan sembunyikan bersama saldo | Nominal dan kontrol privasi tetap terpisah |
| MEDIUM | Warna | `src/assets/main.css:438` | Gaya tombol tutup menimpa tab terakhir | Batasi aturan ke tombol tutup | Pilihan belum dibaca tetap terlihat dalam tema gelap |
| MEDIUM | Tipografi | `src/assets/main.css:485` | Kata Mingguan terpotong pada 320 px | Pakai dua kolom untuk frekuensi | Tiap label tetap utuh |
| MEDIUM | Interaksi | `src/views/SplitHistoryView.vue:230` | Riwayat kosong mengarahkan pengguna ke Profil | Buka formulir Patungan langsung | Tindakan pertama bisa diselesaikan di halaman yang sama |
| LOW | Bahasa | `src/i18n/id.ts:971` | Label filter dan grafik bercampur bahasa | Gunakan Hapus filter, Batang, Garis dan Donat | Istilah lebih pendek di layar sempit |

## Hasil pemeriksaan

- `npm run lint`, `npm run type-check`, `npm run build` dan `git diff --check` lulus. `npm run test:unit` lulus untuk 102 uji di 18 berkas.
- `node_modules/.bin/cypress run --headless --spec cypress/e2e/example.cy.ts` dijalankan terhadap Vite preview dengan baseUrl lokal. Delapan skenario lulus. Peringatan utilitas terminal macOS dan pembersihan tangkapan layar lama tidak memengaruhi hasil.
- Playwright dengan WebKit dan Chrome memeriksa ukuran ponsel, inset area aman, mode gelap, bahasa Inggris dan Indonesia, akun kosong serta akun berisi data contoh. Simulasi desktop memakai lebar 1280 dan 1366 px.
- Beranda → 7 hari → Riwayat → filter. Tarikan pendek mengembalikan panel, tarikan panjang menutupnya. Laporan → Pengeluaran → Makanan membuka tiga transaksi contoh yang sesuai tanpa menyertakan nama kategori dalam URL.
- Pindah 50% dari Rp5.560.000 ke target menghasilkan saldo kantong Rp2.780.000 dan saldo target Rp9.280.000. Uji terpisah membuat kantong, target dan jadwal rutin, menjeda jadwal, membuka ekspor cadangan, menyaring notifikasi dan memeriksa grafik MinFan.
- Pemindaian gambar berisi dua porsi seharga Rp10.000 dan satu minuman Rp4.000 menghasilkan Rp24.000. Mengubah nama peserta mempertahankan pembagian. Dengan pajak dan layanan nol, hanya bagian pemilik Rp20.000 yang masuk sebagai pengeluaran. Filter nama di rincian menampilkan minuman peserta lain.
- Login, lisensi, pembuatan kunci, aktivitas dan profil admin diperiksa memakai respons Supabase simulasi lokal. Tidak ada tindakan penerbitan atau penonaktifan lisensi nyata.
- Simulasi pembaruan PWA dari build sebelumnya mempertahankan isi penyimpanan transaksi secara identik di kedua browser. Setelah pembaruan, papan angka bisa dibuka offline.
- Di [produksi](https://fanplanner.vercel.app), 86 dari 86 berkas cocok dengan build `index-CGa5y06e.js`. WebKit dan Chrome memuat kotak masuk dari tautan notifikasi dan membuka ulang aplikasi offline. Dua aksi simpan beruntun menghasilkan satu transaksi Rp25.000 dalam profil browser uji. Navigasi, filter, rincian transaksi, target, laporan dan menu cadangan tetap dapat dibuka offline.

**Belum diverifikasi** pada iPhone dan Android fisik, termasuk penerimaan push saat layar terkunci. Pengujian admin memakai simulasi dan tidak menilai otorisasi server produksi. Hasil OCR tetap bergantung pada kualitas foto dan format struk.

**Approve** untuk perubahan antarmuka dalam cakupan pengujian di atas.
