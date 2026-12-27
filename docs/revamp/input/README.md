# Input transaksi

Semua pratinjau memakai data contoh. Tampilan ponsel terang dan gelap diambil dari URL produksi di browser dengan emulasi ponsel. Demo dan pratinjau lainnya memakai build lokal.

[Demo ponsel](demo.mp4) · [Formulir ponsel](formulir.png) · [Saran deskripsi](saran.png) · [Desktop](desktop.png) · [Mode gelap](gelap.png) · [Kategori](kategori.png) · [Daftar](daftar.png) · [Konfirmasi duplikat](duplikat.png) · [Teks](teks.png) · [Struk](struk.png)

## Perilaku yang perlu dipertahankan

- **Papan angka** muncul pada lebar hingga 639 px saat nominal bisa diubah. Ketuk 2, 5, lalu 000 untuk Rp25.000. Tombol hapus mengoreksi satu digit. Ketuk nominal untuk memakai keyboard bawaan atau menempel angka. Ketika layar pendek, gulir untuk mencapai baris bawah dan tombol simpan.
- **Saran deskripsi** mengambil satu contoh dengan kategori yang sama dari delapan deskripsi terakhir untuk jenis dan tujuan yang dipilih. Saran hanya tampil saat saldo terlihat, nominal sudah terisi dan deskripsi kosong. Mengetuk saran hanya mengisi deskripsi.
- **Nominal** menerima angka rupiah bulat. Ketuk jumlah cepat beberapa kali untuk menjumlahkan, atau tempel nominal seperti `Rp 25.000,00`, `25rb` dan `1,5 jt`. Tanda silang mengosongkan nominal.
- **Ulangi** muncul di isian kosong untuk transaksi sejenis di kantong atau target yang dipilih. Hanya nominal, kategori dan deskripsi yang disalin. Tanggal tetap mengikuti pilihan di formulir. Transfer, patungan dan catatan rutin dikecualikan.
- **Tambah lagi** menaruh isian di daftar sementara. Di ponsel, ketuk ikon daftar di kanan atas untuk meninjau atau mengeditnya. Simpan semua menyertakan baris terakhir yang sudah diisi. Jika baris itu belum lengkap, aplikasi menunjukkan kolom yang perlu diperbaiki. Daftar tetap di memori halaman sampai disimpan atau dibuang. Konfirmasi keluar membantu mencegah kehilangan isian. Penutupan paksa oleh sistem tetap dapat menghapus isian yang belum disimpan.
- **Saldo akhir** memperhitungkan baris yang menunggu dan mengembalikan dampak nilai lama saat edit. Pemasukan ke target tidak menambah saldo kantong. Pengaturan privasi berlaku saat membuka formulir.
- **Duplikat** diperiksa saat penyimpanan terhadap data terkini dan baris lain dalam daftar. Kecocokan jenis, tanggal, tujuan, deskripsi, kategori dan nominal meminta konfirmasi. Gunakan Tetap simpan hanya bila transaksi memang berulang.
- **Ketik transaksi** menerima satu transaksi per tinjauan. Ubah teks mempertahankan kalimat asal. Edit memindahkan hasil ke formulir tanpa menaruh nominal atau deskripsi di URL.
- **Pindai struk** menampilkan teks asli hasil OCR. Rincian otomatis hanya dipisah saat jumlahnya tepat sama dengan total bayar. Periksa angka, tanggal dan jenis transaksi sebelum menyimpan. Pemindaian pertama perlu koneksi untuk memuat mesin OCR.

## Verifikasi lokal

| Area | Hasil |
| --- | --- |
| Vitest, Cypress, TypeScript, ESLint, build PWA | 97 tes unit dan 5 skenario Cypress lulus. Pemeriksaan tipe, lint dan build berhasil. |
| WebKit dan Chrome | Input dari formulir, teks dan gambar struk contoh, tanggal, kategori kustom, edit, hapus dari daftar, klik ganda, konflik antartab, target, privasi, batas Basic dan pemuatan ulang offline. |
| Pembaruan PWA | Simulasi pergantian build lama ke build baru di WebKit dan Chrome mempertahankan 15 transaksi contoh. Papan angka bisa digunakan offline setelah pembaruan. |
| Layar | Lebar 320–1440 px, bahasa Indonesia dan Inggris, tema terang dan gelap, simulasi keyboard serta pengurangan gerak. |
| Struk contoh | OCR lokal membaca total 24000. Dua item tersimpan masing-masing Rp20.000 dan Rp4.000. Kuota pemindaian berkurang sekali. |
| Riwayat besar | Uji singkat Chrome desktop dengan 5.000 catatan sintetis. Dua belas pembaruan nominal melalui event input dan pengukuran layout memerlukan 0,5–9,3 ms per pembaruan pada mesin uji. Pengukuran ini tidak mencakup waktu tampilan fisik layar. |

Uji browser memakai profil lokal terpisah, tanpa menyentuh data pengguna. Emulasi belum mencakup kamera, keyboard bawaan atau penghentian aplikasi oleh sistem operasi di perangkat fisik.

## Rilis frontend 26 Desember 2026

[Tambah transaksi di Vercel](https://fanplanner.vercel.app/transactions/new) menggunakan build yang telah dicocokkan dengan 79 berkas hasil build produksi. Tidak ada perbedaan berkas. Pengujian di profil browser terisolasi menggunakan WebKit dan Chrome dengan emulasi ponsel. Dalam setiap profil, input 25.000 dengan saran “Kopi susu” disimpan saat offline. Dua klik simpan beruntun menambah satu transaksi yang masih ada setelah halaman dimuat ulang. Rilis tidak melibatkan migrasi database.
