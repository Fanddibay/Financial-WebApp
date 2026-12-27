# Fanplanner di ponsel

[Rekaman navigasi, notifikasi dan MinFan](fanplanner.mp4) berdurasi 17 detik. Rekaman dan gambar memakai transaksi contoh di sesi lokal terisolasi.

[Beranda](beranda.png) · [Notifikasi](notifikasi.png) · [MinFan](minfan.png) · [Mode gelap](gelap.png) · [Desktop](desktop.png)

## Perilaku yang bisa dicoba

- Ketuk tab di bawah untuk pindah halaman. Ketuk tab aktif untuk kembali ke atas. Gunakan Kembali atau Maju untuk kembali ke posisi baca.
- Buka lonceng untuk melihat aktivitas tujuh hari terakhir. Ketuk tanggal untuk meninjau pemasukan, pengeluaran, kategori terbesar dan transaksi. Tombol silang hanya menyembunyikan ringkasan. Pilih **Urungkan** untuk mengembalikannya.
- Buka **Profil → Notifikasi** atau **Lonceng → Pengingat aktivitas**. Pilih frekuensi dan waktu lokal, lalu simpan untuk meminta izin. Izin perangkat bersifat opsional. Ringkasan di aplikasi tetap tersedia ketika izin ditolak.
- Buka MinFan dari ikon percakapan. Pertanyaan tentang pengeluaran hari ini, minggu ini, atau bulan ini menghasilkan rincian lokal. Transfer internal dikecualikan. Gunakan Shift+Enter untuk baris baru dan ikon salin untuk mengambil jawaban.

## Pengingat terjadwal

[Web Push melalui Supabase](../push.md) mendukung pengiriman saat aplikasi ditutup. Simpan pengaturan sekali pada tiap perangkat untuk beralih dari pengingat lokal. Pengingat tidak memuat nominal atau isi transaksi. Jika perubahan belum tersinkron, jadwal sebelumnya mungkin masih berlaku.

## Verifikasi lokal

| Pemeriksaan | Cakupan |
| --- | --- |
| WebKit | 375×667, 390×844, 430×932, 844×390 |
| Chrome | 320×568, 360×740, 412×915, 915×412 |
| 96 kombinasi | Beranda, Riwayat, formulir, Kantong, Target, detail kantong, detail target, Profil, catatan rutin, laporan, riwayat patungan, pemindai struk. Pemeriksaan mencakup lebar konten dan posisi kontrol utama. |
| Gerakan | Arah perpindahan tab, dialog, posisi gulir dan preferensi mengurangi gerakan. |
| Luring | Setelah service worker aktif, server lokal dimatikan. Formulir terbuka di tab baru. Transaksi contoh Rp 23.000 tersimpan dan saldo berubah dari Rp 12.060.000 menjadi Rp 12.037.000 setelah muat ulang di kedua mesin browser. |
| Notifikasi | Akun kosong, status dibaca, sembunyikan dan urungkan, pengaturan, tautan pembuka, izin ditolak, serta panggilan pengiriman dengan API tiruan. |
| MinFan | Percakapan luring, ringkasan periode, saldo kantong, riwayat setelah muat ulang, baris baru, pembatalan dan konfirmasi hapus. |

Uji menggunakan Playwright dengan profil seluler, simulasi mode mandiri, area aman dan perubahan tinggi layar akibat keyboard. Pengujian belum mencakup instalasi di perangkat fisik, izin sistem operasi, notifikasi di layar kunci, kamera, atau pengiriman ke penyedia AI eksternal.

## Pemeriksaan sebelum rilis

1. Ekspor cadangan JSON dari browser lama. Instal dari [Safari di iPhone](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27) atau [Chrome di Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en). Bandingkan saldo dan jumlah transaksi sebelum mulai mencatat di aplikasi terpasang. Beberapa perangkat memisahkan penyimpanan browser dan aplikasi.
2. Buka dari ikon layar utama, izinkan notifikasi melalui pengaturan aplikasi, lalu cek pengingat dan ketuk notifikasi sistem. Di iPhone, uji dari [aplikasi di Layar Utama](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
3. Gunakan akun uji untuk memeriksa keyboard asli, rotasi layar, gestur kembali, transaksi saat mode pesawat dan pembukaan ulang.
