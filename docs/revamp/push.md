# Pengingat Fanplanner saat aplikasi ditutup

Buka **Profil → Notifikasi** atau **Lonceng → Pengingat aktivitas**, aktifkan notifikasi perangkat, pilih jam dan simpan. Pengguna pengingat lokal perlu menyimpan sekali untuk ikut Web Push. Di [iPhone mulai iOS 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), tambahkan Fanplanner ke Layar Utama dan buka lewat ikonnya. Di Android gunakan Chrome yang mengizinkan notifikasi. Izin diberikan per instalasi.

## Jadwal dan privasi

- Jam mengikuti zona waktu IANA perangkat saat sinkronisasi terakhir. Setelah pindah zona, buka aplikasi saat terhubung. Harian mengikuti jam pilihan, mingguan setiap Senin, bulanan tanggal 1 dan kustom setiap 1–365 hari kalender sejak jadwal pertama. Pergantian jam musim panas mengikuti aturan PostgreSQL.
- Perangkat yang berbeda mempunyai langganan terpisah. Data transaksi, profil, lisensi dan isi percakapan tetap di luar permintaan push. Karena server tidak membaca transaksi, pengingat tetap dikirim meski belum ada transaksi. Ketuk pesan untuk membuka ringkasan lokal.
- Perubahan luring pada langganan yang sudah ada menunggu sinkronisasi saat aplikasi kembali aktif dan terhubung. Saat dinonaktifkan, aplikasi mencoba membatalkan langganan di browser dan menghapus endpoint serta kunci pengiriman di server. Hash instalasi dan nomor revisi mencegah permintaan lama menghidupkan kembali jadwal. Rahasia instalasi tidak ikut cadangan.
- Satu jadwal per instalasi dan satu baris per endpoint. Pengiriman lokal berhenti saat pendaftaran Web Push dimulai. Dua tab diserialkan melalui Web Locks jika tersedia. Service worker memeriksa waktu jadwal terakhir dalam Cache Storage sebelum menampilkan pesan.
- [Supabase Cron](https://supabase.com/docs/guides/functions/schedule-functions) memeriksa jadwal setiap menit. Jika ada yang jatuh tempo, paling banyak empat worker masing-masing mengambil 32 baris dengan FOR UPDATE SKIP LOCKED. Transaksi memajukan jadwal sebelum menghubungi penyedia. Hasil ambigu tidak dikirim ulang demi mencegah duplikasi. Konsekuensinya, kegagalan jaringan dapat melewatkan satu pengingat. Jadwal lebih dari 30 menit terlambat dilewati dan TTL penyedia 15 menit. Status 404 atau 410 membatalkan endpoint yang kedaluwarsa.
- Pengiriman dipengaruhi izin sistem, koneksi, Focus dan penghematan baterai. [Project Free bisa dijeda karena aktivitas rendah](https://supabase.com/docs/guides/platform/free-project-pausing). Pantau status project dan riwayat Cron.

## Rilis khusus push

1. Pastikan URL project cocok dengan VITE_SUPABASE_URL. Untuk instalasi baru, terapkan hanya [migrasi push](../../supabase/migrations/20261226072640_push_reminders.sql). Hindari menerapkan migrasi lain saat merilis fitur ini. Migrasi memerlukan pg_cron, pg_net dan Supabase Vault.
2. Deploy hanya dua fungsi dengan perintah di bawah. Server memeriksa rahasia instalasi untuk perubahan jadwal dan token Vault untuk dispatch. Aplikasi lokal ini tidak membutuhkan akun Supabase Auth.
3. POST JSON `{"action":"config"}` ke `/functions/v1/push-subscription` dengan apikey publik. Fungsi menginisialisasi VAPID, URL project dan token dispatch di Vault satu kali. Pastikan respons hanya berisi publicKey yang stabil. Pertahankan pasangan kunci untuk semua langganan lama. Jangan taruh secret di VITE_*.
4. Rilis build PWA beserta sw.js dan notification-events.js melalui HTTPS. Jangan cache permanen kedua berkas ini. Tunggu service worker baru aktif lalu lakukan pengujian perangkat.

~~~sh
supabase functions deploy push-subscription --no-verify-jwt --use-api
supabase functions deploy push-dispatch --no-verify-jwt --use-api
~~~

Periksa riwayat eksekusi dan status agregat di SQL Editor tanpa menampilkan endpoint, kunci atau isi Vault.

~~~sql
select d.start_time, d.status, d.return_message
from cron.job_run_details d join cron.job j using (jobid)
where j.jobname = 'fanplanner-reminders-v1'
order by d.start_time desc limit 5;

select result, count(*) as devices, min(next_at) as next_send
from fanplanner_push.devices where endpoint is not null group by result;
~~~

Untuk menjeda hanya pengiriman, jalankan `select cron.alter_job(jobid, active := false) from cron.job where jobname='fanplanner-reminders-v1';` di SQL Editor. Gunakan true untuk melanjutkan. Jadwal dan data aplikasi tetap tersimpan.

## Pengujian

- Jalankan `npm run test:unit`, `npm run type-check`, `npm run lint`, `npm run build` dan `deno test --allow-env --node-modules-dir=none --no-lock supabase/tests/*_test.ts`.
- Jalankan [uji SQL](../../supabase/tests/push.sql) pada basis data uji terisolasi setelah migrasi. Uji ini mengambil jadwal jatuh tempo di dalam transaksi yang dibatalkan.
- Untuk tiap perangkat uji, pilih jam 2–3 menit ke depan, simpan, tutup seluruh tab dan kunci layar. Pastikan hanya satu pemberitahuan, buka dari notifikasi dan periksa ringkasan. Ulangi saat aplikasi terbuka dan saat ada dua tab. Ubah jam setelah pesan diterima, lalu periksa bahwa hari yang sama tidak menerima pesan kedua.
- Uji izin diblokir, perubahan saat luring, sinkronisasi kembali, pindah zona waktu, serta penghentian pengingat. Jangan memakai endpoint atau data pengguna lain dalam pengujian.

## Verifikasi 26 Desember 2026

[Fanplanner di Vercel](https://fanplanner.vercel.app) memakai [rilis produksi ini](https://vercel.com/fanddibays-projects/fanplanner/84wLvzaiVacZqQKzbmw6x2s6xSYH). Rilis diunggah dari hasil build Vite lokal. Project Vercel terhubung melalui CLI dan belum memakai deploy otomatis GitHub.

| Lingkungan | Hasil |
| --- | --- |
| Supabase Free | Versi migrasi lokal dan cloud sama. Kedua fungsi aktif, satu Cron per menit, RLS aktif dan akses anonim ke RPC privat ditolak. Dua permintaan konfigurasi serentak mengembalikan kunci publik yang sama. |
| Chrome terisolasi dengan FCM sungguhan | Tab Fanplanner ditutup. Pada jadwal 14.29 WIB, service worker menyimpan waktu pengiriman sesudah panggilan tampilan selesai sekitar 14.29.02. Pada jadwal 14.32 WIB, pencatat di build uji merekam satu panggilan showNotification yang berhasil, dengan selisih 2,54 detik. Kedua langganan uji dinonaktifkan. |
| Paket rilis lokal, Chrome di Mac dan FCM | Jadwal 18.53 WIB disimpan dua kali. Kedua respons Supabase menetapkan 11.53 UTC. Setelah semua tab Fanplanner ditutup, satu panggilan showNotification berhasil pada 18.53.02,135 WIB. Ketika jam diubah ke 18.56, Supabase menjadwalkan pengiriman berikutnya pada 27 Desember, sehari kemudian. Penonaktifan langganan uji berhasil. |
| Domain produksi, Chrome di Mac dan FCM | Pada instalasi pertama, Simpan ditekan ketika service worker masih memasang cache. Aplikasi menunggu hingga pendaftaran siap. Dua kali simpan menghasilkan jadwal 19.03 WIB yang sama. Semua tab Fanplanner ditutup. Satu panggilan showNotification berhasil pada 19.03.01,892 WIB. Saat jam diubah menjadi 19.06, jadwal berikutnya jatuh pada 27 Desember. Langganan uji dinonaktifkan. |
| Domain produksi, service worker dihentikan | Profil Chrome terisolasi kedua menyimpan jadwal 19.06 WIB dua kali. Semua tab Fanplanner ditutup dan service worker dihentikan sekitar 100 detik sebelum jadwal. Chrome mencatat proses berjalan kembali 1,33 detik setelah jadwal. Cache mengonfirmasi showNotification selesai untuk waktu yang tepat. Langganan uji dinonaktifkan. |
| Integritas rilis | Semua 76 berkas publik dari domain produksi memberi respons HTTP 200 dengan hash SHA-256 identik dengan hasil build lokal. |
| Domain produksi, simulasi ponsel | WebKit 390×844 dan Chrome 360×740 berhasil mengaktifkan service worker, membuka ringkasan lewat tautan notifikasi dan memuat ulang aplikasi tanpa jaringan. WebKit desktop dalam mode ponsel menampilkan petunjuk instalasi karena Web Push iOS tidak tersedia pada simulator ini. |
| PostgreSQL 17 lokal | Dua transaksi bersamaan hanya mendapat satu tugas untuk slot yang sama. Uji 128 jadwal menghasilkan empat batch dengan 128 ID unik. Skenario juga mencakup tiga zona waktu Indonesia, perubahan musim, bulan baru, revisi lama dan endpoint kedaluwarsa. Ekstensi cloud disimulasikan di pengujian lokal. |
| WebKit dan Chrome mode ponsel | Dengan API izin dan langganan tiruan, alur pendaftaran, muat ulang, perubahan jadwal dan penonaktifan luring berhasil. Injeksi event di Chrome menguji pengiriman ulang, pesan terlambat dan pembukaan ringkasan dari keadaan tertutup. |

Chrome berjalan tanpa antarmuka. Hasil ini memverifikasi pemanggilan API browser. Tampilan layar kunci, izin sistem, perilaku hemat daya dan penerimaan APNs di iPhone masih memerlukan pengujian di ponsel fisik.
