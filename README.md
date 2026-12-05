# SIM-K3

SIM-K3 mengelola data personel, foto, dokumen asli, dan QR melalui dashboard yang dapat dijalankan secara lokal atau online. Halaman `/p/:id` menampilkan profil SIM-K3 dengan kartu QR dan akses ke dokumen asli. Halaman `/p/contoh` memperlihatkan susunan halaman hasil scan.

Dashboard memakai Supabase bila `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` tersedia. Tanpa konfigurasi tersebut, aplikasi otomatis memakai SQLite dan penyimpanan berkas lokal.

## Jalankan secara lokal

Gunakan Node.js 24 atau lebih baru.

```sh
npm ci
npm run dev
```

Buka [dashboard lokal](http://127.0.0.1:5173/dashboard). Pada mode lokal, data tersimpan di `data/sim-k3.sqlite` dan file asli di `data/files/`. Instalasi baru menampilkan enam data contoh. Gunakan `SIM_K3_SEED=0` sebelum peluncuran pertama untuk memulai dengan database kosong, atau arsipkan/hapus contoh melalui Data Personel. Bila `.env.local` berisi konfigurasi Supabase, dashboard lokal langsung memakai data cloud yang sama dengan deployment.

Gunakan **Impor Excel** untuk memasukkan data dari lembar pertama `.xlsx` atau dari `.csv`. Nama lengkap dan nomor registrasi wajib diisi. Masukkan nomor registrasi sebagai teks di Excel agar nol di depan tetap dipertahankan. Tanggal menerima format `yyyy-mm-dd`, `dd/mm/yyyy`, atau sel tanggal Excel.

Pilih **Generate Card** di Detail Personel atau QR Generator untuk membuat kartu dari master template `src/assets/card-template.jpg`. Nomor registrasi, nama lengkap, tempat dan tanggal lahir, perusahaan, golongan darah, masa berlaku, foto, dan QR dirender di atas template menggunakan Canvas pada resolusi 2528 × 1692, lalu dapat diunduh sebagai PNG atau PDF resolusi tinggi. Pilihan **Kartu QR** juga tersedia pada halaman hasil pemindaian.

Untuk menjalankan hasil build dari Express, gunakan `npm run build` kemudian `npm start` dan buka [port 4310](http://127.0.0.1:4310). Untuk memindai dari HP di jaringan yang sama, tetapkan `LAN_PORT` sebelum `npm start` dan isi alamat IP perangkat serta port itu di **Pengaturan → Domain Pemindaian**. Contoh `http://192.168.1.10:4311`. Listener LAN hanya melayani halaman scan, aset, dan API scan. Siapa pun di jaringan yang memiliki tautan personel aktif dapat membuka halaman scan LAN tersebut.

## Supabase dan Vercel

```sh
npm run setup:supabase
```

Perintah membaca `Access_token` dan `Secret_keys` dari `Kredensial.md`, menemukan proyek, menerapkan seluruh migrasi di `supabase/migrations/`, dan menyimpan konfigurasi server di `.env.local`. Jika ada beberapa proyek di akun, tetapkan `SUPABASE_PROJECT_REF` terlebih dahulu. Simpan `Kredensial.md`, `.env.local`, dan `data/` hanya di perangkat lokal.

Untuk memindahkan data SQLite yang sudah ada ke Supabase, jalankan:

```sh
npm run migrate:supabase
```

Vercel dan dashboard lokal memakai satu hasil build yang sama, yaitu `dist/` dari `npm run build`. Build tunggal ini memuat dashboard dan halaman scan. Dashboard dilindungi kata sandi melalui `ADMIN_PASSWORD`; sesi disimpan dalam cookie bertanda tangan `SESSION_SECRET`. Pada `localhost` dan `127.0.0.1`, dashboard tetap dapat dibuka tanpa login untuk pengembangan.

Atur variabel berikut pada environment Production di Vercel:

- `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` — database dan penyimpanan berkas.
- `ADMIN_PASSWORD` — kata sandi dashboard online.
- `SESSION_SECRET` — kunci acak untuk menandatangani cookie sesi.
- `PUBLIC_BASE_URL` — opsional, alamat dasar QR.

Tambahkan domain produksi pada **Pengaturan → Domain Pemindaian**. Gunakan **Publikasikan profil** di halaman Detail Personel untuk menerbitkan profil dan semua lampiran aslinya. Tautan QR publik dapat dibuka oleh siapa pun yang memilikinya. Perubahan data untuk profil yang sudah diterbitkan otomatis disinkronkan saat Supabase tersedia. Pilih **Sinkronkan profil** untuk mengulang sinkronisasi jika sebelumnya gagal atau untuk menerapkan perubahan template.

QR menggunakan ID tetap dan domain yang dikonfigurasi. Arsip menarik publikasi profil. Halaman publik memakai URL file Supabase yang ditandatangani dengan masa berlaku lima menit.

## Backup dan restore

**Backup & Restore** mengekspor data, pengaturan, foto, dan dokumen ke ZIP. Pada mode lokal, cadangan dibuat tanpa internet. Pada mode cloud, cadangan diunduh dari Supabase. Restore memperbarui ID yang sama dan mempertahankan personel lain. Nomor registrasi yang sudah dipakai oleh ID lain akan membatalkan restore. Karena Vercel membatasi ukuran unggahan, cadangan yang sangat besar sebaiknya dipulihkan melalui dashboard Supabase. Profil yang dipulihkan pada perangkat baru dapat diterbitkan kembali dengan ID yang sama.
