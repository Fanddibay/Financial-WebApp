# Patungan di Fanplanner

[Buka riwayat](https://fanplanner.vercel.app/split-history) · [Tonton demo ponsel](demo.mp4) · [Acuan desain](../../../design.md)

Dari Beranda, ketuk **Patungan**. Masukkan total akhir atau gunakan foto struk. Nama tempat boleh kosong. Ikon jam membuka riwayat. Nama teman terakhir diambil dari patungan di perangkat ini tanpa meminta akses kontak.

| Cara membagi | Kapan dipakai | Perilaku |
| --- | --- | --- |
| [Bagi rata](bagi-rata.png) | Semua orang ikut menanggung tagihan | Rp100.000 dibagi tiga menjadi Rp33.333, Rp33.334, dan Rp33.333. |
| Atur nominal | Setiap orang sudah tahu bagiannya | **Isi sisa** menambahkan selisih ke bagian yang dipilih. Total harus cocok untuk lanjut. |
| [Per item](per-item.png) | Pesanan berbeda atau ada makanan bersama | Atur harga dan jumlah. **Bagi ke semua** membagi nilai satu baris ke seluruh peserta sekali saja. |
| Foto struk atau galeri | Memasukkan banyak pesanan | Periksa hasil pembacaan, pilih peserta, lalu alokasikan jumlah atau bagikan satu baris ke semua orang. |

## Nilai tagihan

Pajak dan layanan untuk rincian item dimulai dari 0 agar biaya yang sudah termasuk di harga tidak ditambahkan lagi. Bila diisi, keduanya dihitung dari subtotal. Biaya dibagi sesuai porsi atau sama rata, dengan pilihan mengecualikan diri dari biaya layanan. Diskon dalam rupiah mengurangi total setelah biaya dan dibagi menurut porsi saat itu. Pembulatan kumulatif menjaga jumlah bagian sama dengan total akhir.

Hanya bagian pribadi yang dibukukan ke kantong terpilih. Saat patungan diedit, transaksi yang tertaut tetap memakai ID dan tanggal awal. Penyimpanan ditolak bila saldo tidak cukup. Batas penggunaan akun Basic tetap berlaku.

## Setelah menyimpan

- [Pantau pembayaran](status.png) untuk menandai teman yang sudah melunasi tagihan. Batalkan tanda lunas sebelum mengubah rincian agar nilai tagihan yang sudah dikonfirmasi tidak bergeser. Status ini tidak membuat transaksi baru.
- [Ingatkan](pengingat.png) menampilkan nama, judul patungan dan nominal satu teman. Pengguna sendiri memilih tujuan dan mengirim pesan. Pilihan berbagi bergantung pada dukungan browser. Ringkasan seluruh grup dapat disalin atau disimpan sebagai gambar. PDF dan Excel tersedia di detail.
- [Riwayat](riwayat.png) dapat dicari berdasarkan nama teman dan judul. Nilai **Belum terkumpul** hanya menjumlahkan porsi teman yang sedang dipantau. Patungan lama dapat diaktifkan lewat **Mulai pantau**.
- Status tersimpan di perangkat dan ikut backup aplikasi. Tidak ada sinkronisasi pembayaran bank, transfer dana, atau pengingat otomatis. Penerima tidak perlu memiliki akun Fanplanner.

## Pengujian

- TypeScript, ESLint, build produksi, 106 tes unit dalam 18 berkas dan 9 skenario Cypress lulus.
- Playwright menguji Chrome dan WebKit pada ukuran ponsel 320–430 px serta Chrome desktop 1.280 px. Skenario mencakup tema terang dan gelap, bahasa Indonesia dan Inggris, pengurangan gerak, nama ganda, konfirmasi keluar, pembagian tidak pas, diskon berlebih, saldo kurang, dan penyimpanan ganda.
- Struk contoh berisi dua pesanan Rp10.000 dan satu Rp4.000. Pengujian memeriksa jumlah, perubahan nama, alokasi, pengeluaran pribadi Rp20.000, dan filter peserta. Hasil foto nyata tetap perlu dicek sebelum disimpan.
- Pembaruan PWA dari versi sebelumnya diuji dengan data contoh terisolasi di kedua mesin browser. Catatan lama tetap sama hingga pelacakan diaktifkan secara manual. Status bayar bertahan setelah memuat ulang dalam keadaan offline. Ekspor PNG, PDF, dan Excel diuji di Chrome.
- Pengujian menggunakan simulasi browser. Kamera fisik, tampilan keyboard sistem, dan pengiriman ke penerima WhatsApp sungguhan belum diuji. Prioritas berikutnya adalah mencoba foto struk panjang dan keyboard numerik langsung di iPhone dan Android.

## Verifikasi rilis

Build `index-CUVAZcmf.js` aktif di [Fanplanner](https://fanplanner.vercel.app). Seluruh 89 berkas publik cocok dengan build produksi yang diuji. Uji ulang di domain produksi mencakup pemindaian struk contoh, simpan ganda, pengingat, pembayaran, edit, filter riwayat dan pemuatan offline di Chrome dan WebKit. Tidak ada migrasi database.

Referensi interaksi mencakup [pilihan input GoPay](https://gopay.co.id/blog/patungan-pakai-fitur-split-bill-ai) dan [riwayat serta pengingat GoPay](https://gopay.co.id/blog/split-bill-aplikasi-gopay).
