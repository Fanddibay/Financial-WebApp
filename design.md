# Fanplanner · Acuan desain

**Versi yang diamati** 4.2.1 · `a11d105` · [Audit dan prioritas revamp](docs/revamp/README.md)

## Arah visual aktif

Referensi [Worthful](https://worthful.app/) memandu hierarki nominal, kartu bertumpuk dan navigasi ringkas. Fanplanner memakai ilustrasi orisinal, warna kopi susu dan label Bahasa Indonesia atau Inggris. Pertahankan struktur komponen kecuali Fandi menyetujui perubahannya.

| Token | Keputusan |
| --- | --- |
| Tinta | `#1C1A18` untuk teks dan tombol utama, putih hangat saat gelap |
| Kertas | `#F8F7F5` untuk latar dan `#FFFFFF` untuk panel. Mode gelap memakai `#171614` dan `#22211F`. |
| Aksen | `#EBD5BD` untuk kartu dan `#79553C` untuk tautan. Pertahankan warna kategori pilihan pengguna. |
| Tipe | Plus Jakarta Sans untuk judul dan nominal, Inter untuk isi. Font lokal ikut cache offline. |
| Layout | Beranda dua kolom untuk saldo, aktivitas, riwayat dan target. Satu kolom pada layar kecil. Form menjaga lebar baca. Navigasi pindah ke atas di desktop. |
| Gerak | Respons tekan 120 ms, halaman 290 ms, indikator tab dan lembar ponsel 320 ms. Kurva `cubic-bezier(.2,.7,.2,1)`. Hormati preferensi kurangi gerakan. |
| Akses | Fokus keyboard terlihat, sasaran sentuh 44 px, tanda +/− selain warna, label aksi berikon. |

### Pratinjau implementasi

**Navigasi dan MinFan** · [Demo ponsel](docs/revamp/navigasi/demo.mp4) · [Basic](docs/revamp/navigasi/basic.png) · [Akhir halaman](docs/revamp/navigasi/last.png) · [Perbandingan paket](docs/revamp/navigasi/upgrade.png) · [Premium](docs/revamp/navigasi/premium.png) · [MinFan](docs/revamp/navigasi/minfan.png) · [Warna aplikasi](docs/revamp/navigasi/themes.png) · [Tema MinFan](docs/revamp/navigasi/chat-theme.png) · [Dua warna](docs/revamp/navigasi/both.png) · [Desktop](docs/revamp/navigasi/desktop.png)

**Fanplanner Premium** · [Demo ponsel](docs/revamp/premium/demo.mp4) · [Onyx](docs/revamp/premium/onyx.png) · [Jade](docs/revamp/premium/jade.png) · [Merlot gelap](docs/revamp/premium/merlot.png) · [Pilihan tema](docs/revamp/premium/themes.png) · [Kartu anggota](docs/revamp/premium/card.png) · [Rimba](docs/revamp/premium/rimba.png) · [Laut](docs/revamp/premium/laut.png) · [Langit](docs/revamp/premium/langit.png) · [Pratinjau Basic](docs/revamp/premium/locked.png)

**Perencanaan** · [Demo ponsel](docs/revamp/perencanaan/demo.mp4) · [Beranda](docs/revamp/perencanaan/home.png) · [Anggaran](docs/revamp/perencanaan/budget.png) · [Utang dan piutang](docs/revamp/perencanaan/debts.png) · [Cicilan](docs/revamp/perencanaan/debt.png) · [Kalender](docs/revamp/perencanaan/calendar.png) · [Agenda](docs/revamp/perencanaan/agenda.png)

**Kantong dan profil** · [Demo ponsel](docs/revamp/kantong/demo.mp4) · [Kantong](docs/revamp/kantong/kantong.png) · [Buat kantong](docs/revamp/kantong/previewName.png) · [Pindah uang](docs/revamp/kantong/transfer.png) · [Toast](docs/revamp/kantong/toast.png) · [Avatar](docs/revamp/kantong/pilih.png)

**Riwayat dan Laporan** · [Demo ponsel](docs/revamp/arus-kas/demo.mp4) · [Riwayat](docs/revamp/arus-kas/riwayat.png) · [Laporan](docs/revamp/arus-kas/laporan.png) · [Kategori](docs/revamp/arus-kas/kategori.png) · [Mode gelap](docs/revamp/arus-kas/gelap.png) · [Desktop](docs/revamp/arus-kas/desktop.png)

**Aksesibilitas** · [Audit WCAG 2.2](docs/revamp/akses/README.md) · [Demo](docs/revamp/akses/demo.mp4) · [Profil tanpa tab](docs/revamp/akses/profil.png) · [Ketik transaksi](docs/revamp/akses/nominal.png) · [Pindai](docs/revamp/akses/pindai.png) · [Tinjauan per item](docs/revamp/akses/hasil.png)

**Patungan** · [Demo](docs/revamp/patungan/demo.mp4) · [Bagi rata](docs/revamp/patungan/bagi-rata.png) · [Cara membagi](docs/revamp/patungan/cara.png) · [Per item](docs/revamp/patungan/per-item.png) · [Pindai struk](docs/revamp/patungan/pesanan.png) · [Tinjauan](docs/revamp/patungan/tinjauan.png) · [Pembayaran](docs/revamp/patungan/status.png) · [Pengingat](docs/revamp/patungan/pengingat.png) · [Riwayat](docs/revamp/patungan/riwayat.png) · [Perilaku dan pengujian](docs/revamp/patungan/README.md)

**Ponsel dan admin** · [Demo interaksi](docs/revamp/mobile/demo.mp4) · [Beranda](docs/revamp/mobile/beranda.png) · [Mode gelap](docs/revamp/mobile/gelap.png) · [Admin](docs/revamp/mobile/admin.png) · [Keputusan dan pengujian](docs/revamp/mobile/README.md)

**Input transaksi** · [Demo ponsel](docs/revamp/input/demo.mp4) · [Formulir](docs/revamp/input/formulir.png) · [Kategori](docs/revamp/input/kategori.png) · [Tinjauan struk](docs/revamp/input/struk.png) · [Perilaku dan hasil pengujian](docs/revamp/input/README.md)

**Pembaruan ponsel** · [Video interaksi](docs/revamp/motion/fanplanner.mp4) · [Notifikasi](docs/revamp/motion/notifikasi.png) · [Jawaban MinFan](docs/revamp/motion/minfan.png) · [Hasil uji PWA](docs/revamp/motion/README.md)

Tangkapan layar build lokal memakai data contoh. Lihat [desktop](docs/revamp/ui/desktop.png), [ponsel](docs/revamp/ui/ponsel.png), [mode gelap](docs/revamp/ui/gelap.png) dan [akun kosong](docs/revamp/ui/kosong.png).

Alur utama meliputi [pilihan transaksi](docs/revamp/ui/pilihan.png), [formulir](docs/revamp/input/formulir.png), [riwayat](docs/revamp/ui/riwayat.png), [kantong](docs/revamp/kantong/kantong.png) dan [laporan](docs/revamp/ui/laporan.png).

### Keputusan interaksi

- **Premium** memakai Onyx (`#191818`), Jade (`#071E20`) atau Merlot (`#2A1321`) dan detail emas (`#FFDDA2`). Motif pegunungan berada di sisi kanan kartu agar nominal tetap terbaca. Tema mengubah aksen di navigasi, Kantong dan ringkasan perencanaan. Warna kategori dan kantong milik pengguna tetap berlaku.
- **Tema Kustom** menambahkan pilihan warna sendiri melalui pipet di panel Premium. Warna pilihan dipadukan dengan warna gelap di permukaan kartu dan navigasi agar tulisan putih dan emas tetap terbaca. Pilihan warna tersimpan di perangkat. Saat Premium nonaktif, aplikasi kembali ke tampilan Basic dan menyimpan pilihan sebelumnya.
- **Perbandingan paket** tampil sebelum pilihan tema untuk akun Basic. Tujuh baris membandingkan batas pemakaian dengan Premium. Angka mengikuti aturan di aplikasi agar penjelasan tetap akurat. Anggota Premium bisa membuka perbandingan dari bagian bawah kartu tanpa mengganggu pilihan tema.
- **Kartu anggota** dapat dibuka dari mahkota atau Profil. Panel yang sama terbuka setelah aktivasi berhasil. Warna dicoba di kartu dan disimpan ke perangkat setelah pengguna memilih **Terapkan tema**. Kilau kartu berjalan sekali saat panel muncul. Gerak dinonaktifkan bila pengguna memilih kurangi gerakan.
- **Avatar** menyediakan delapan Teman untuk semua akun. Rimba, Laut dan Langit menambahkan 24 karakter dengan enam warna latar untuk Premium. Basic boleh mencoba warna dan melihat pratinjau dengan ikon kunci. Jika lisensi dinonaktifkan, inisial menggantikan karakter eksklusif tanpa menghapus pilihannya. Preset manusia lama disembunyikan. Foto pribadi tetap tersedia. Avatar tidak ikut dalam berkas cadangan.

- **Anggaran** menampilkan sisa per hari sebelum rincian kategori agar pengguna bisa menilai ruang belanja hari ini. Batas bulanan dan batas kategori dihitung terpisah. Menyalin dari bulan lalu hanya mengisi batas yang belum ada.
- **Utang dan piutang** menampilkan sisa pelunasan setelah setiap cicilan. **Kalender** memisahkan transaksi tercatat dari agenda, termasuk jatuh tempo dan jadwal rutin. Menandai agenda selesai atau mencatat cicilan tidak mengubah saldo. Pengguna mencatat uang yang benar-benar berpindah melalui Transaksi agar pengeluaran tidak tercatat dua kali.
- **Navigasi kalender** menyatukan bulan dan ringkasan di bagian atas kalender. Ketuk judul bulan untuk memilih tahun dan salah satu dari 12 bulan. Tahun baru berlaku setelah bulan dipilih. Geser mendatar pada tanggal atau tekan Page Up dan Page Down untuk berpindah sebulan. **Hari ini** kembali ke rincian hari berjalan. Saat bulan berganti, hanya kisi tanggal yang bertransisi selama 210 ms. Preferensi pengurangan gerakan tetap berlaku.
- **Beranda** memberi akses ke ketiga fitur tanpa menambah tombol di navigasi bawah. Nominal mengikuti pengaturan privasi. Animasi progres dan panel mengikuti preferensi kurangi gerakan.

- **Riwayat** mengelompokkan transaksi per hari. Garis putus-putus menghubungkan tanggal dengan selisih hari itu, termasuk transaksi yang belum digulir ke layar. Ketuk total pemasukan atau pengeluaran untuk menyaring daftar. Filter tambahan bisa ditinjau dulu, lalu diterapkan sekaligus.
- **Laporan** memakai kartu latte untuk selisih dan grafik. Ketuk salah satu jenis transaksi untuk menyesuaikan skala agar pengeluaran kecil tetap terbaca. Maksimal tujuh kolom menjaga jarak antartanggal. Dari rincian kategori, tombol kembali memulihkan periode dan pilihan grafik. Animasi batang 320 ms mengikuti pengaturan kurangi gerakan.

- **Patungan** langsung dibuka dalam mode bagi rata. Tiket latte menempatkan nominal di atas tombol **Ubah**. Ilustrasi teman memberi ruang untuk angka panjang. Garis progres bergerak selama 300 ms dan mengikuti preferensi kurangi gerakan. Tampilan berikutnya hanya meminta rincian per orang jika diperlukan. Pada struk, setiap pesanan menunjukkan pemiliknya. Pajak dan diskon dapat dibuka saat diperlukan. Tinjauan membedakan total dari teman dan pengeluaran pribadi. Pengingat hanya menampilkan bagian satu teman untuk menjaga privasi.
- **Saldo minus patungan** ditampilkan di dekat kantong yang dipilih agar dampaknya terlihat sebelum disimpan. Nominal mengikuti pengaturan privasi saldo. Pesan muncul dalam 160 ms dan langsung terlihat saat gerakan dikurangi. Pemasukan ke kantong yang sama menampilkan sisa minus atau saldo setelah minus tertutup.
- **Rentang waktu** di Beranda dan Laporan mengikuti tanggal lokal dan mencakup hari ini. Tombol periode hanya mengubah rincian arus kas. Transfer antarkantong dan setoran dari kantong ke target tidak dihitung sebagai pemasukan atau pengeluaran.
- **Kontrol pilihan** memakai indikator yang bergeser 280 ms dan status pilihan untuk pembaca layar. Riwayat menaruh filter lanjutan di panel bawah. Tarik pegangan ke bawah lebih dari 80 px untuk menutup panel. Menggulir isi panel tetap aman.
- **Kantong dan target** memakai motif garis yang sama dengan nominal transaksi. Pindah uang menampilkan saldo kedua kantong setelah transfer agar kesalahan tujuan atau jumlah mudah terlihat sebelum menyimpan. Pilihan persentase mempercepat pembagian saldo.
- **Panel dan toast** menjaga tombol yang sedang dipakai tetap terjangkau. Toast muncul di atas navigasi atau panel aktif. Pesan yang sama digabung dan waktu baca berhenti saat pengguna berinteraksi. Di Profil, ketuk **avatar** untuk memilih ilustrasi atau menyesuaikan posisi dan ukuran foto sebelum menyimpan.
- **Profil dan admin** memisahkan pengaturan umum, akun, data dan bantuan. Admin memakai navigasi empat tujuan di area aman. Pada lebar di bawah 880 px, label kolom ditampilkan di samping isi tiap kartu agar token, status dan tindakan mudah dibaca.

- **Saldo** menggunakan angka besar, ilustrasi kartu dan rincian hari ini. Di ponsel, rincian harian punya bidang sendiri agar angka tidak bertabrakan dengan ilustrasi. Tombol mata menyamarkan nominal di seluruh Beranda, termasuk riwayat terbaru.
- **Navigasi** berada di atas pada lebar mulai 1.051 px. Laporan mendapat tempat di navigasi desktop dan avatar membuka Profil. Di layar yang lebih kecil Profil tetap di navigasi bawah dan Laporan tersedia dari pintasan Beranda atau grafik mingguan.
- **Tombol tambah** menonjol dari lekukan di tengah navigasi ponsel. Permukaan espresso pada Basic dan emas pada Premium turun saat ditekan lalu kembali dalam 280 ms. Area sentuh tetap di tempat. Saat pengguna mengurangi gerakan, perubahan kecerahan menggantikan animasi tekan.
- **Transaksi** mempertahankan tiga cara mencatat. Dialog dibatasi hingga 520 px pada desktop. Di ponsel, navigasi mengambang disembunyikan selama pengisian formulir dan pemindaian struk agar aksi utama tetap terjangkau.
- **Input transaksi** memakai bidang latte dengan motif garis uang kertas di ponsel. Nominal besar, dua tombol berpanah dan tanda centang pada kategori tetap terbaca dalam kedua tema. Pada lebar hingga 639 px, papan angka memiliki tombol tiga nol untuk mempercepat input rupiah. Keyboard sistem menggantikannya saat pengguna mengetik. Tombol simpan melekat hanya di area daftar sementara agar baris angka terakhir tetap bisa disentuh. Di layar yang sangat pendek, pengguna bisa menggulir halaman. Desktop dan tinjauan struk menggunakan input angka biasa dengan tepi kartu seperti struk.
- **Gerak input** memberi respons tekan 120 ms, penegasan nominal 150 ms, pergantian jenis 280 ms dan kemunculan papan angka 320 ms. Nilai berubah langsung. Preferensi pengurangan gerak tetap berlaku.
- **Gerak dan fokus** mengikuti urutan tab dengan perpindahan 16 px. Formulir masuk dari bawah agar pengguna mengenali pergantian konteks. Kartu berikutnya muncul berselang 45 ms. Escape menutup dialog teratas dan mengembalikan fokus. Saat pengurangan gerakan aktif, konten tampil langsung.
- **Area aman** menyisakan baris khusus bagi navigasi bawah. Saat keyboard menyusutkan layar, kolom aktif dan dialog mengikuti ruang yang masih terlihat. Zoom tetap tersedia.
- **Notifikasi** memakai lingkaran berwarna latte dan jumlah yang belum dibaca. Ringkasan per tanggal mengurangi jumlah pesan. Pengingat perangkat hanya aktif setelah pengguna mengizinkannya. Status aktif disertai jam lokal. Perubahan luring ditandai “Menunggu sinkronisasi” agar pengguna tahu jadwal sebelumnya masih mungkin berlaku. Pesan status masuk selama 160 ms dan mengikuti preferensi pengurangan gerakan.
- **Tombol chat** hanya menampilkan ikon percakapan dengan aksen bintang di kanan bawah. Tidak ada tulisan, kapsul, garis pemisah, atau baris latar khusus. Konten bergulir hingga tepi atas navigasi. Ikon dapat bergeser dan mengecil setelah guliran berhenti untuk menghindari nominal dan aksi. Area sentuh tetap minimal 44 × 44 px dan pembaca layar tetap mengenali “Tanya MinFan”. Transisi mengikuti preferensi pengurangan gerakan. Saat mengisi transaksi atau memindai struk di ponsel, navigasi dan tombol chat disembunyikan.
- **Panel MinFan** muncul selama 280 ms dari kanan bawah, dengan tinggi sekitar 63% layar ponsel dan maksimum 548 px dalam posisi tegak. Riwayat bergulir sendiri agar kolom ketik tetap terlihat. Tarik pegangan ke bawah, ketuk di luar panel atau tekan Escape untuk menutupnya. Draf tetap tersedia selama sesi. Tombol Upgrade membuka perbandingan paket tanpa mengakhiri percakapan.
- **Tema MinFan** mengikuti tema aplikasi secara default. Di Premium, ikon palet membuka pratinjau warna untuk tombol, header, pesan dan grafik chat. Pilih **Ikuti tema aplikasi** lalu **Terapkan tema** untuk menautkan kembali warnanya. Menutup pratinjau tanpa konfirmasi mempertahankan pilihan lama.
- **Identitas** memakai monogram F untuk antarmuka dan ikon instalasi PWA. Pilihan warna khusus pada kantong tetap berlaku. Warna bawaan kantong ditampilkan dalam palet baru tanpa menulis ulang data.

## Arsip audit sebelum revamp

### Tampilan awal

[Beranda](docs/revamp/beranda.png) · [Tambah transaksi](docs/revamp/form.png) · [Riwayat](docs/revamp/riwayat.png) · [Desktop](docs/revamp/desktop.png)

Sumber implementasi utama ada di [Tailwind](tailwind.config.js), [CSS dasar](src/assets/main.css), [font dan viewport](index.html), [komponen UI](src/components/ui) dan [layout aplikasi](src/App.vue).

| Elemen | Implementasi 4.2.1 |
| --- | --- |
| Warna merek | `brand` #42B883, `brand-dark` #1F6F5E, `brand-light` #74D8A6 |
| Permukaan | Terang memakai `slate-50` dan putih. Gelap memakai `slate-900` dan `slate-800` melalui kelas `.dark`. |
| Tipografi | Urutan font TT Commons, Outfit, Inter, sans-serif sistem. HTML memuat Outfit. Saldo memakai `tabular-nums`. |
| Tata letak | Banyak halaman memakai `max-w-[430px]`, `px-4`, jarak vertikal 16–24 px. Area gulir utama berada di `main`. |
| Bentuk | Input `rounded-lg`, tombol `rounded-xl`, kartu `rounded-2xl`, lembar bawah dengan sudut atas membulat. |
| Navigasi | Beranda, Kantong, tombol tambah, Riwayat, Profil. [Navigasi bawah](src/components/navigation/BottomNav.vue) selebar maksimal 400 px dan [chat](src/components/chat/ChatButton.vue) mengambang di atas konten. |
| Interaksi | [BottomSheet](src/components/ui/BottomSheet.vue) untuk pilihan dan alur bertahap, [BaseModal](src/components/ui/BaseModal.vue) untuk dialog, [Toast](src/components/ui/Toast.vue) untuk hasil tindakan. CSS global menetapkan target sentuh minimal 44 × 44 px pada lebar hingga 640 px. |

### Usulan saat audit

**Tujuan utama** — Pengguna bisa mengetahui uang yang tersedia, mencatat pengeluaran, lalu memeriksa dampaknya tanpa kehilangan konteks.

### Urutan informasi

1. **Beranda.** Tampilkan saldo kantong yang tersedia, lalu pemasukan dan pengeluaran dengan periode yang eksplisit. Tampilkan dana target dan simulasi investasi secara terpisah. Saat ini [total Beranda](src/views/HomeView.vue) ikut menghitung nilai target, sehingga angka utama bisa terbaca sebagai uang siap pakai.
2. **Penggunaan pertama.** Saat saldo kosong, tawarkan “Catat saldo awal” dan arahkan ke alur pemasukan. Hindari menghitung saldo awal sebagai pendapatan periode jika nanti dibuat sebagai jenis transaksi tersendiri. Tampilkan ajakan membuat target sekali saja.
3. **Pencatatan.** Pertahankan tiga metode pada tombol tambah. Untuk cara manual, dahulukan nominal dan jenis transaksi, lalu kantong, kategori, tanggal dan catatan. Setelah ketik atau pindai, sorot kolom yang masih perlu dikonfirmasi. Pertahankan draf saat validasi gagal.
4. **Riwayat.** Tampilkan pencarian, rentang waktu, jumlah filter aktif dan ringkasan hasil. Sediakan akses ke laporan dari sini agar pengguna bisa menelusuri angka sampai ke transaksi. Pertahankan filter dan posisi gulir saat kembali dari detail.
5. **Kantong dan target.** Untuk transfer, tampilkan asal, tujuan dan kedua saldo setelah transfer. Sebelum menghapus, jelaskan nasib sisa dana dan riwayat. Prioritaskan opsi arsip saat masih ada relasi transaksi.

### Warna dan keterbacaan

| Peran | Pasangan yang diusulkan | Alasan |
| --- | --- | --- |
| Tombol utama terang | Putih di `brand-dark` | Kontras 6,01:1. Putih di `brand` saat ini sekitar 2,5:1. |
| Panel saldo hijau | `slate-900` di `brand` | Kontras 7,15:1 dengan karakter hijau yang sudah dikenal pengguna. |
| Aksen pada mode gelap | `brand-light` di `slate-900` | Kontras 10,30:1. Uji ulang di atas kartu, gradien dan lapisan transparan. |
| Nominal | Rata kanan di daftar, angka tabular, tanda + atau − dan teks jenis transaksi | Memudahkan perbandingan tanpa mengandalkan warna. Transfer punya penanda asal dan tujuan. |

Gunakan [WCAG 2.2 tentang kontras](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) sebagai patokan, minimal 4,5:1 untuk teks biasa dan 3:1 untuk teks besar. Pertahankan Outfit sebagai pilihan awal karena sudah dimuat. Uji 14–16 px untuk isi, 16 px untuk input, 20 px untuk judul halaman dan 28–32 px untuk saldo. Uji nominal panjang dalam kedua bahasa.

### Responsivitas dan akses

- **Ponsel.** Sisakan ruang untuk tombol simpan, papan ketik dan area aman layar. Sembunyikan chat dan navigasi saat mengisi formulir jika menutupi aksi. Di [form 390 × 844](docs/revamp/form.png), chat memotong area Simpan dan navigasi menutupi aksi kedua.
- **Layar lebar.** Uji dua kolom mulai 1024 px untuk ringkasan dan aktivitas. Pertahankan formulir satu kolom yang ringkas. Pada [1440 px](docs/revamp/desktop.png), konten Beranda masih dibatasi 430 px.
- **Keyboard dan pembaca layar.** Izinkan zoom. Beri nama “Tambah transaksi” pada tombol plus, hubungkan label, bantuan dan error ke input, serta sediakan ringkasan teks grafik. Ikuti [pola dialog WAI-ARIA](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Fokus masuk ke dialog aktif, Tab tetap di dalamnya, Escape menutup lapisan teratas dan fokus kembali ke pemicu.
- **Bahasa.** Gunakan “Pemasukan”, “Pengeluaran”, “Kantong”, “Target”, “Patungan”, “Pindai struk” dan “Riwayat” untuk bahasa Indonesia. Gunakan format tanggal lokal dan pemisah ribuan yang sama saat mengetik dan membaca. Simpan ID kategori stabil agar terjemahan tidak memecah laporan.

### Gerak dan umpan balik

| Kejadian | Usulan | Tujuan |
| --- | --- | --- |
| Tekan tombol | Skala 0,98 selama 100–120 ms | Konfirmasi sentuhan tanpa menggeser konten. |
| Buka lembar bawah | Geser dan munculkan dalam 220–260 ms, tutup 160–200 ms | Menunjukkan hubungan dengan pemicu tanpa memperlambat input berulang. |
| Simpan berhasil | Sorot baris baru 180 ms dan tampilkan toast dengan aksi “Lihat” | Pengguna bisa memeriksa hasil setelah data tersimpan. |
| Error atau saldo kurang | Pesan di dekat input dan fokus ke kolom terkait | Tindakan koreksi jelas tanpa menghapus nilai yang sudah diisi. |

Gunakan CSS dan Vue Transition yang sudah tersedia. Kelas `duration-250` dan `duration-350` pada lembar bawah belum muncul di CSS hasil build. Pilih token Tailwind yang tersedia atau durasi eksplisit. Saat `prefers-reduced-motion: reduce`, hilangkan geseran, skala dan animasi grafik. Tetap tampilkan hasil tindakan.

### Pemeriksaan sebelum rilis UI

- [ ] Uji 320, 390, 768 dan 1440 px, mode terang dan gelap, bahasa Indonesia dan Inggris, serta navigasi keyboard.
- [ ] Uji data kosong, data banyak, memuat, gagal, tanpa koneksi, kuota Basic habis dan lisensi sedang diperiksa.
- [ ] Pastikan mode sembunyikan saldo konsisten di Beranda, detail, chat dan toast. Tinjau apakah nominal aktivitas juga perlu disamarkan.
- [ ] Pastikan pengguna dapat menyimpan, membatalkan dan memperbaiki nilai tanpa aksi tertutup atau transaksi ganda.
