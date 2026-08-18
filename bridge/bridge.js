/**
 * ETS2 Tracker Bridge
 * ---------------------------------------------------------
 * Jalan DI LAPTOP kamu, di background, selama main ETS2.
 * Tugasnya cuma satu: ambil data dari "ets2-telemetry-server"
 * (project open-source milik Funbit, yang membaca SDK resmi SCS)
 * yang jalan lokal di http://localhost:25555, lalu kirim
 * ke server cloud kamu supaya bisa dibuka dari HP kapan saja.
 *
 * Data terakhir yang terkirim akan TETAP tersimpan di server
 * cloud walau laptop ini dimatikan / ETS2 ditutup.
 * ---------------------------------------------------------
 * SETUP (sekali saja):
 * 1. Download & jalankan "ets2-telemetry-server" dari:
 *    https://github.com/Funbit/ets2-telemetry-server/releases
 *    (ikuti instruksinya, akan otomatis pasang SDK plugin ke folder ETS2 kamu)
 * 2. Pastikan saat dibuka http://localhost:25555/api/ets2/telemetry
 *    muncul data JSON ketika ETS2 sedang dimainkan.
 * 3. Isi file .env di folder ini (lihat .env.example)
 * 4. Jalankan: npm install && npm start
 * ---------------------------------------------------------
 */
require('dotenv').config();
const fetch = require('node-fetch');

const LOCAL_TELEMETRY_URL =
  process.env.LOCAL_TELEMETRY_URL || 'http://localhost:25555/api/ets2/telemetry';
const CLOUD_SERVER_URL = process.env.CLOUD_SERVER_URL || 'http://localhost:3000';
const API_TOKEN = process.env.API_TOKEN || 'ganti-token-ini';
const INTERVAL_MS = Number(process.env.INTERVAL_MS || 3000);

function metersToLiters(l) {
  return Math.round((l || 0) * 10) / 10;
}

function estimateRangeKm(fuel, avgConsumptionLper100km) {
  // avgConsumption dari SDK biasanya liter per km, ubah ke per 100km jika perlu
  if (!avgConsumptionLper100km || avgConsumptionLper100km <= 0) return null;
  return Math.round((fuel / avgConsumptionLper100km) * 100);
}

function transform(raw) {
  const t = raw.truck || {};
  const tr = raw.trailer || {};
  const job = raw.job || {};
  const nav = raw.navigation || {};
  const game = raw.game || {};

  const consumptionPer100 = t.fuelAverageConsumption ? t.fuelAverageConsumption * 100 : null;

  return {
    game: {
      gameName: game.gameName || 'ETS2',
      paused: !!game.paused,
      connected: !!raw.game && raw.game.connected !== false
    },
    truck: {
      make: t.make || t.brandId || '-',
      model: t.model || t.name || '-',
      speedKmh: Math.round(t.speed || 0),
      odometerKm: Math.round(t.odometer || 0),
      fuel: {
        liters: metersToLiters(t.fuel),
        capacity: Math.round(t.fuelCapacity || 0),
        rangeKm: estimateRangeKm(t.fuel, consumptionPer100)
      },
      damage: {
        engine: Math.round((t.wearEngine || 0) * 100),
        transmission: Math.round((t.wearTransmission || 0) * 100),
        cabin: Math.round((t.wearCabin || 0) * 100),
        chassis: Math.round((t.wearChassis || 0) * 100),
        wheels: Math.round((t.wearWheels || 0) * 100)
      },
      cruiseControl: !!t.cruiseControlOn,
      engineOn: !!t.engineOn
    },
    trailer: tr.attached
      ? {
          attached: true,
          name: tr.name || '-',
          cargo: job.cargo || tr.cargo || '-',
          massKg: Math.round(tr.mass || 0),
          damage: {
            body: Math.round((tr.wearBody || tr.wear || 0) * 100),
            chassis: Math.round((tr.wearChassis || 0) * 100),
            wheels: Math.round((tr.wearWheels || 0) * 100)
          }
        }
      : { attached: false },
    job: {
      onJob: !!job.onJob,
      cargo: job.cargo || null,
      sourceCity: job.sourceCity || null,
      sourceCompany: job.sourceCompany || null,
      destinationCity: job.destinationCity || null,
      destinationCompany: job.destinationCompany || null,
      income: job.income || 0,
      distanceKm: nav.estimatedDistance ? Math.round(nav.estimatedDistance / 1000) : null,
      etaMinutes: nav.estimatedTime ? Math.round(nav.estimatedTime / 60) : null,
      deadlineTime: job.deadlineTime || null
    },
    updatedAtClient: Date.now()
  };
}

async function tick() {
  try {
    const res = await fetch(LOCAL_TELEMETRY_URL, { timeout: 5000 });
    if (!res.ok) throw new Error(`Telemetry lokal status ${res.status}`);
    const raw = await res.json();

    // Kalau game belum connect / belum load save, cukup kirim heartbeat saja
    if (!raw.game || raw.game.connected === false) {
      await sendHeartbeat();
      return;
    }

    const payload = transform(raw);
    const send = await fetch(`${CLOUD_SERVER_URL}/api/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-KEY': API_TOKEN },
      body: JSON.stringify(payload)
    });
    if (!send.ok) console.error('Gagal kirim ke server cloud:', send.status);
    else console.log(`[${new Date().toLocaleTimeString()}] Data terkirim.`);
  } catch (err) {
    // ETS2 belum jalan / telemetry server lokal belum jalan -> kirim heartbeat saja
    await sendHeartbeat();
    console.log(`[${new Date().toLocaleTimeString()}] Menunggu ETS2 jalan... (${err.message})`);
  }
}

async function sendHeartbeat() {
  try {
    await fetch(`${CLOUD_SERVER_URL}/api/heartbeat`, {
      method: 'POST',
      headers: { 'X-API-KEY': API_TOKEN }
    });
  } catch (e) {
    console.error('Server cloud tidak terjangkau:', e.message);
  }
}

console.log('ETS2 Tracker Bridge dimulai. Tekan Ctrl+C untuk berhenti.');
tick();
setInterval(tick, INTERVAL_MS);
