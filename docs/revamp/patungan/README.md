# Patungan tanpa tab

[Demo ponsel](demo.mp4) · [Cara membagi](cara.png) · [Tinjauan](tinjauan.png) · [Acuan desain](../../../design.md)

Buka **Beranda → Patungan**. Masukkan total dan nama teman. Bagian tiap orang langsung terlihat. Ketuk **Cek pembagian**, periksa kantong yang dipakai, lalu pilih **Simpan patungan**. Nama patungan boleh dikosongkan. Saran teman berasal dari riwayat di perangkat ini.

| Situasi | Cara tercepat |
| --- | --- |
| Semua bayar sama rata | Biarkan [Bagi rata](bagi-rata.png) aktif. Rp120.000 dibagi tiga menjadi Rp40.000 per orang. Rp100.000 dibagi tiga menjadi Rp33.333, Rp33.334 dan Rp33.333. |
| Bagian tiap orang berbeda | Ketuk **Ubah → Atur nominal**. Isi bagian yang sudah diketahui. **Isi sisa** menambahkan selisih ke orang yang dipilih. |
| Pesanan berbeda | Ketuk **Ubah → [Per item](per-item.png)**. Isi nama dan harga tiap pesanan. Pesanan yang selesai bisa dibuka lagi lewat ikon pensil. **Bagi ke semua** membagi nilai satu baris sekali saja. |
| Ada struk | Pilih **Foto** atau **Galeri**, cek hasil pemindaian, lalu masukkan nama teman. Untuk [tiap pesanan](pesanan.png), pilih satu nama, **Bagi ke semua**, atau **Atur per porsi** bila jumlahnya lebih dari satu. |

## Nominal dan pembayaran

- Pajak dan layanan mulai dari nol. Buka **Pajak, layanan & diskon** bila diperlukan. Pajak dan layanan dihitung dari subtotal lalu dibagi sesuai porsi atau sama rata. Biaya layanan bisa dikecualikan untuk diri sendiri. Diskon mengurangi total setelah biaya.
- Hanya bagian pribadi yang masuk ke pengeluaran. Edit memperbarui transaksi yang tertaut. Nama ganda dan pembagian yang belum pas menghalangi penyimpanan. Kuota akun Basic tetap berlaku.
- Jika saldo kurang, patungan tetap bisa disimpan. Tinjauan menunjukkan [saldo setelah disimpan](saldo-minus.png). Misalnya, bagian Rp50.000 dari kantong kosong membuat saldo menjadi −Rp50.000. Pemasukan Rp20.000 ke kantong yang sama menyisakan [minus Rp30.000](sisa-minus.png). Pemasukan berikutnya sebesar Rp45.000 [menutup minus dan menyisakan Rp15.000](minus-tertutup.png). Riwayat hanya berisi satu pengeluaran dan dua pemasukan.
- [Pantau pembayaran](status.png) setelah menerima uang. Tanda lunas tidak mengubah saldo. Batalkan tanda lunas sebelum mengedit rincian. [Pengingat](pengingat.png) memuat satu tagihan. Pengguna memilih tujuan dan mengirim pesan sendiri.
- [Riwayat](riwayat.png) dapat dicari dengan nama teman atau judul. Pilih status untuk menyaring hasil. **Belum terkumpul** hanya menjumlahkan bagian teman yang dipantau. Patungan lama dapat diaktifkan melalui **Mulai pantau**. Status disimpan di perangkat dan ikut cadangan aplikasi.

## Tinjauan antarmuka

Lingkup mencakup pembuatan manual, pembagian dari struk, tinjauan, pembayaran, riwayat dan detail. Aplikasi memakai Vue 3, TypeScript, Pinia, Vue I18n, Tailwind, CSS komponen dan ikon Lucide. Keputusan mengikuti instruksi AGENTS.md dan [design.md](../../../design.md). Tidak ada perubahan format catatan, layanan perhitungan, atau skema basis data.

| Domain | Evidence inspected | Result |
| --- | --- | --- |
| Accessibility | Nama tombol, fokus, sentuhan, gerakan dan audit axe pada tema terang serta gelap | 1 diperbaiki |
| Layout | Panel ponsel, daftar pesanan, layar kecil dan desktop | 1 diperbaiki |
| Writing | Nama metode, instruksi, kuota, hasil pembagian dalam dua bahasa | 1 diperbaiki |
| Typography | Inter, Plus Jakarta Sans, angka tabular, nama dan nominal panjang | Clear |
| Colors | Tiket latte, teks sekunder, status dan dua tema | Clear |
| UI | Membuat, mengubah, membagi, menyimpan dan memantau patungan | 3 diperbaiki |

Baris acuan berasal dari versi sebelum perubahan e978b57, kecuali temuan pengujian tombol baru.

| Severity | Domain | Location | Before | After | Why |
| --- | --- | --- | --- | --- | --- |
| HIGH | UI | src/components/split/SplitBillSheet.vue:409 | Metode, judul, total, peserta dan pesanan bersaing dalam satu panel | Bagi rata langsung tersedia. Ubah membuka pilihan berpenjelasan. Kantong dan judul ada di tinjauan | Pengguna bisa langsung mengisi total dan nama tanpa mempelajari tiga metode |
| HIGH | UI | src/views/ReceiptScanView.vue:749 | Pengguna harus berganti peserta untuk melihat alokasi item | Pilihan nama ada di setiap baris. Pengatur porsi hanya muncul bila diminta | Semua pemilik pesanan bisa diperiksa dalam satu daftar |
| MEDIUM | Layout | src/components/split/SplitBillSheet.vue:507 | Setiap pesanan memakan ruang satu formulir penuh | Pesanan yang selesai diringkas saat beralih ke pesanan lain | Pengguna dapat menemukan pesanan dan biayanya lebih cepat |
| MEDIUM | UI | src/views/SplitHistoryView.vue:252 dan src/views/SplitHistoryDetailView.vue:346 | Filter berbentuk deretan tombol | Status dan nama memakai pemilih bawaan perangkat | Lebar layar tetap cukup saat peserta banyak |
| MEDIUM | Accessibility | Patungan, tombol Ubah pada prototipe | Tanda pemisah pada nama aksesibel mengganggu pencocokan teks | Nama berasal dari isi tombol dengan konteks tambahan untuk pembaca layar | Nama yang diucapkan mengikuti teks yang terlihat |
| LOW | Writing | src/components/split/SplitBillSheet.vue:363 | Angka pemakaian tanpa label tampak seperti nomor langkah | Tombol Kuota menjelaskan batas akun di layar tinjauan | Pengguna dapat membedakan batas pemakaian dan progres |

## Verifikasi

### Lulus

- Jalankan `npm run type-check`, `npm run lint`, `npm run test:unit` dan `npm run build`. Sebanyak 106 tes unit dalam 18 berkas lulus. Hasil build produksi juga diperiksa untuk target layanan dan jenis kunci publik.
- Pada server pratinjau jalankan `node_modules/.bin/cypress run --headless --config baseUrl=http://127.0.0.1:43876 --spec "cypress/e2e/example.cy.ts,cypress/e2e/accessible-entry.cy.ts"`. Sebanyak 14 skenario lulus, termasuk tombol simpan ditekan dua kali, ganti metode, kalkulator, pajak dan diskon.
- Dengan Playwright, buka data contoh di Chrome dan WebKit pada lebar 320, 360, 390 dan 1280 px sesuai skenario. Masukkan tiga peserta, simpan, tandai lunas, muat ulang, batalkan lunas, lalu edit. ID transaksi bertahan dan jumlah catatan pengeluaran tidak bertambah setelah edit. Ekspor gambar, PDF dan Excel diuji di Chrome.
- Pindai contoh berisi dua nasi goreng masing-masing Rp10.000 dan satu es teh Rp4.000. Coba pembagian per porsi dan berbagi, ubah nama teman lalu simpan. Total Rp24.000 dan bagian pribadi Rp20.000 sesuai alokasi akhir. Filter nama hanya menampilkan item terkait.
- Uji pembaruan PWA lokal dari build sebelumnya di kedua mesin browser. Bandingkan catatan sebelum dan sesudah pembaruan, putuskan jaringan, aktifkan pelacakan patungan lama lalu muat ulang. Isi lama tetap sama sebelum pengguna mengubah status. Patungan baru juga bisa disimpan offline.
- Jalankan axe-core dengan tag WCAG A dan AA 2.0, 2.1 dan AA 2.2 pada 18 keadaan untuk masing-masing tema. Di 36 pemeriksaan tidak ada pelanggaran otomatis atau luapan horizontal yang terdeteksi. Butir yang perlu tinjauan manual mencakup kontras latar berpola dan nama tombol tambah atau kurang. Kontras teks sekunder pada latar lembut mencapai 4,89∶1 dalam tema terang dan 6,75∶1 dalam tema gelap. Tombol plus dan minus memuat nama tindakan. Dengan Tab dan Escape, fokus tetap di dialog aktif dan kembali ke pemicu. Mode pengurangan gerak diuji di Chrome.

### Not verified

Kamera, keyboard sistem, VoiceOver dan TalkBack di ponsel fisik serta pengiriman ke penerima WhatsApp sungguhan belum diuji. Pemeriksaan otomatis tidak membuktikan kepatuhan penuh terhadap WCAG. Uji berikutnya yang disarankan adalah struk panjang dengan keyboard terbuka di perangkat fisik.

## Verdict

Approve untuk alur dan lingkungan yang diuji. Seluruh temuan HIGH telah diperbaiki.
