// bridge.js
// Tugas file ini: baca data telemetry ETS2 langsung dari plugin RenCloud
// (scs-sdk-plugin) lewat library trucksim-telemetry, lalu kirim (push)
// ke server cloud kamu di Back4app.
//
// Beda dari versi lama:
// - Versi lama: bridge.js nembak GET http://localhost:25555/api/ets2/telemetry
//   (butuh Funbit/dakar2008 ets2-telemetry-server jalan di tengah)
// - Versi baru: bridge.js langsung baca shared memory plugin lewat native
//   addon trucksim-telemetry. Gak butuh server perantara sama sekali.

import { truckSimTelemetry } from 'trucksim-telemetry';
import 'dotenv/config';

// ==== KONFIGURASI ====
// Isi di file .env (bukan di sini), contoh:
// SERVER_URL=https://ets2tracker1-1q8vbmq2.b4a.run/api/telemetry
// PUSH_INTERVAL_MS=2000
const SERVER_URL = process.env.SERVER_URL;
const PUSH_INTERVAL_MS = Number(process.env.PUSH_INTERVAL_MS || 2000);

if (!SERVER_URL) {
  console.error('[bridge] SERVER_URL belum diisi di file .env. Berhenti.');
  process.exit(1);
}

const telemetry = trucksimTelemetrySafeInit();

function trucksimTelemetrySafeInit() {
  try {
    return truckSimTelemetry();
  } catch (err) {
    console.error('[bridge] Gagal inisialisasi trucksim-telemetry:', err.message);
    console.error('[bridge] Pastikan scs-sdk-plugin v1.12.1 sudah terpasang di folder plugins ETS2.');
    process.exit(1);
  }
}

// Simpan snapshot data terbaru di memory. Event-event di bawah ini akan
// terus update objek ini setiap kali ada perubahan dari game.
let latestSnapshot = null;

telemetry.on('connected', () => {
  console.log('[bridge] Terhubung ke SDK plugin ETS2. Mulai baca data...');
});

telemetry.on('disconnected', () => {
  console.warn('[bridge] Terputus dari SDK plugin (game ditutup / SDK gak aktif).');
});

// 'data' event umumnya nembak tiap kali ada perubahan data telemetry.
// Kalau nama event beda di versi library kamu, cek dokumentasi resmi:
// https://kniffen.dev/TruckSim-Telemetry
telemetry.on('data', (data) => {
  latestSnapshot = data;
});

// ==== KIRIM DATA SECARA BERKALA ====
// Alih-alih kirim tiap kali event nembak (bisa kebanyakan/flooding),
// kita kirim snapshot terbaru tiap PUSH_INTERVAL_MS.
setInterval(async () => {
  if (!latestSnapshot) return; // belum ada data masuk sama sekali

  try {
    const res = await fetch(SERVER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(latestSnapshot),
    });

    if (!res.ok) {
      console.error(`[bridge] Server balas status ${res.status}`);
    } else {
      console.log(`[bridge] Data terkirim (${new Date().toLocaleTimeString()})`);
    }
  } catch (err) {
    console.error('[bridge] Gagal kirim data ke server:', err.message);
  }
}, PUSH_INTERVAL_MS);

console.log('[bridge] Bridge dijalankan. Menunggu data dari game...');
