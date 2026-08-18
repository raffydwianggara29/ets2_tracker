# RIG LOG — ETS2 Truck Tracker

Website untuk melacak job, truk, dan trailer di Euro Truck Simulator 2, bisa dibuka dari HP,
dan tetap menampilkan data terakhir walau laptop/game sedang mati.

## Struktur proyek

```
ets2-tracker/
├── server/      -> server cloud (Node.js + Express + SQLite). Ini yang di-deploy 24/7.
│   └── public/  -> file website (HTML/CSS/JS) yang dibuka dari HP
└── bridge/      -> script kecil yang jalan DI LAPTOP kamu selama main ETS2
```

## Cara kerja (penting dibaca)

1. **bridge** jalan di laptop kamu, membaca data ETS2 secara lokal, lalu mengirim ke **server**.
2. **server** di-deploy ke layanan cloud gratis/murah (Render, Railway, dll) supaya nyala 24/7,
   terpisah dari laptop kamu.
3. **website** (bagian dari server) dibuka dari HP kapan saja, mengambil data dari server cloud.

⚠️ **Batasan yang tidak bisa dihindari secara teknis:** data *live* (posisi, bensin real-time, dst)
hanya ada selama ETS2 benar-benar dimainkan dan laptop menyala — karena datanya memang cuma ada
di memori game saat berjalan. Yang bisa dan sudah dibuat di proyek ini: **data terakhir tetap
tersimpan di server cloud**, jadi begitu laptop/game dimatikan, kamu tetap bisa buka dari HP dan
lihat kondisi truk/job terakhir sebelum dimatikan — bukan live, tapi persisten.

Proyek ini memakai basis **[ets2-telemetry-server](https://github.com/Funbit/ets2-telemetry-server)**
(open-source, MIT License, oleh Funbit) sebagai pembaca resmi SDK telemetry SCS di sisi laptop.
Bridge saya hanyalah "penerjemah" yang mengambil data JSON dari situ dan mengirimkannya ke server
cloud kamu sendiri.

## Langkah setup

### 1. Pasang pembaca telemetry ETS2 di laptop

- Download **ets2-telemetry-server** dari: https://github.com/Funbit/ets2-telemetry-server/releases
- Jalankan installer-nya, ini akan otomatis memasang plugin SDK resmi ke folder game ETS2 kamu.
- Jalankan ETS2, lalu buka `http://localhost:25555/api/ets2/telemetry` di browser laptop —
  kalau muncul data JSON, berarti sudah berhasil.

### 2. Deploy server cloud (agar bisa diakses dari HP & tetap hidup walau laptop mati)

Paling gampang pakai **Render.com** (ada free tier):

1. Push folder `server/` ini ke sebuah repo GitHub.
2. Di Render: **New → Web Service** → hubungkan ke repo tersebut, root directory `server`.
3. Build command: `npm install`
4. Start command: `npm start`
5. Tambahkan Environment Variable `API_TOKEN` = token rahasia buatan kamu sendiri (bebas, contoh: `truk-rahasia-123`).
6. Deploy. Setelah selesai kamu akan dapat URL publik, contoh: `https://rig-log.onrender.com`

(Alternatif lain: Railway.app, Fly.io, atau VPS murah — caranya mirip: `npm install && npm start`.)

> Catatan: free tier Render bisa "tidur" kalau tidak diakses lama. Kalau butuh benar-benar 24/7
> tanpa jeda, pakai paket berbayar kecil (~$5-7/bulan) atau VPS murah (misal Contabo/Vultr).

### 3. Jalankan bridge di laptop

```
cd bridge
npm install
cp .env.example .env
```

Edit `.env`:
```
LOCAL_TELEMETRY_URL=http://localhost:25555/api/ets2/telemetry
CLOUD_SERVER_URL=https://rig-log.onrender.com     <-- ganti dengan URL server kamu
API_TOKEN=truk-rahasia-123                        <-- harus SAMA dengan API_TOKEN di server
```

Jalankan:
```
npm start
```

Biarkan berjalan di background (minimize saja) selama main ETS2. Kalau mau otomatis jalan tiap
laptop nyala, bisa ditambahkan ke Task Scheduler (Windows) sebagai startup task.

### 4. Buka dari HP

Buka `https://rig-log.onrender.com` dari browser HP kamu, masukkan token yang sama
(`truk-rahasia-123`), dan dashboard akan muncul — bisa juga di-"Add to Home Screen" biar
terasa seperti aplikasi.

## Menjalankan server secara lokal (untuk uji coba dulu)

```
cd server
npm install
cp .env.example .env
npm start
```
Buka `http://localhost:3000` dari browser.

## Fitur yang tersedia

- Detail job aktif: rute, cargo, perusahaan asal/tujuan, jarak sisa, ETA, pendapatan
- Info truk: merek/model, odometer, kecepatan, level & kapasitas bensin + estimasi jarak tempuh, kerusakan (mesin/transmisi/kabin/chassis/roda)
- Info trailer: nama, muatan, massa, kerusakan (badan/chassis/roda)
- Upload foto truk & trailer agar mudah dikenali
- Riwayat job (aktif & selesai)
- Status koneksi bridge (online/offline) + waktu update terakhir
- Tampilan responsif, nyaman dibuka dari HP
- Data terakhir tetap tersimpan & bisa dibuka walau laptop/game mati

## Keamanan

Dashboard dan semua API dilindungi token sederhana (`API_TOKEN`). Ganti token default sebelum
deploy ke publik, dan jangan bagikan URL + token ke orang lain kalau tidak mau data kamu dilihat.
