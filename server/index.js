require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
// Token rahasia bersama antara bridge (laptop) <-> server <-> website.
// GANTI di file .env sebelum deploy!
const API_TOKEN = process.env.API_TOKEN || 'ganti-token-ini';

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

// Bridge dianggap OFFLINE kalau tidak ping > 20 detik (data terakhir tetap tersimpan & tetap ditampilkan)
const OFFLINE_THRESHOLD_MS = 20 * 1000;

function checkToken(req, res, next) {
  const token = req.headers['x-api-key'] || req.query.token;
  if (token !== API_TOKEN) {
    return res.status(401).json({ error: 'Token tidak valid' });
  }
  next();
}

// ---------- storage foto ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${req.body.target || 'foto'}-${Date.now()}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Hanya file gambar yang diizinkan'));
    cb(null, true);
  }
});

// ================== ENDPOINT UNTUK BRIDGE (dari laptop) ==================

// Bridge mengirim snapshot telemetry setiap beberapa detik
app.post('/api/telemetry', checkToken, (req, res) => {
  const payload = req.body;
  const now = Date.now();

  db.prepare(
    'UPDATE state SET payload = ?, updated_at = ?, bridge_online = 1, last_ping_at = ? WHERE id = 1'
  ).run(JSON.stringify(payload), now, now);

  // catat histori job kalau ada job aktif baru / job selesai
  try {
    handleJobHistory(payload);
  } catch (e) {
    console.error('Gagal update histori job:', e.message);
  }

  res.json({ ok: true, receivedAt: now });
});

// Bridge mengirim heartbeat kosong kalau game tidak jalan tapi laptop masih nyala
app.post('/api/heartbeat', checkToken, (req, res) => {
  db.prepare('UPDATE state SET last_ping_at = ?, bridge_online = 1 WHERE id = 1').run(Date.now());
  res.json({ ok: true });
});

function handleJobHistory(payload) {
  const job = payload.job;
  if (!job) return;

  const last = db.prepare('SELECT * FROM job_history ORDER BY id DESC LIMIT 1').get();

  if (job.onJob) {
    const isNew =
      !last ||
      last.status !== 'active' ||
      last.cargo !== job.cargo ||
      last.dest_city !== job.destinationCity;

    if (isNew) {
      db.prepare(
        `INSERT INTO job_history (cargo, source_city, dest_city, company_src, company_dst, income, distance_km, started_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`
      ).run(
        job.cargo || null,
        job.sourceCity || null,
        job.destinationCity || null,
        job.sourceCompany || null,
        job.destinationCompany || null,
        job.income || 0,
        job.distanceKm || 0,
        Date.now()
      );
    }
  } else if (last && last.status === 'active') {
    db.prepare(`UPDATE job_history SET status = 'selesai', finished_at = ? WHERE id = ?`).run(
      Date.now(),
      last.id
    );
  }
}

// ================== ENDPOINT UNTUK WEBSITE (dari HP/browser) ==================

app.get('/api/state', checkToken, (req, res) => {
  const row = db.prepare('SELECT * FROM state WHERE id = 1').get();
  const bridgeOnline = row.last_ping_at && Date.now() - row.last_ping_at < OFFLINE_THRESHOLD_MS;
  res.json({
    data: JSON.parse(row.payload || '{}'),
    updatedAt: row.updated_at,
    bridgeOnline: !!bridgeOnline
  });
});

app.get('/api/jobs/history', checkToken, (req, res) => {
  const rows = db.prepare('SELECT * FROM job_history ORDER BY id DESC LIMIT 50').all();
  res.json(rows);
});

app.get('/api/photos', checkToken, (req, res) => {
  const target = req.query.target;
  const rows = target
    ? db.prepare('SELECT * FROM photos WHERE target = ? ORDER BY id DESC').all(target)
    : db.prepare('SELECT * FROM photos ORDER BY id DESC').all();
  res.json(rows.map(r => ({ ...r, url: `/uploads/${r.filename}` })));
});

app.post('/api/photos', checkToken, upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File tidak ditemukan' });
  const { target, label } = req.body;
  const info = db
    .prepare('INSERT INTO photos (target, filename, label, uploaded_at) VALUES (?, ?, ?, ?)')
    .run(target || 'truck', req.file.filename, label || '', Date.now());
  res.json({ id: info.lastInsertRowid, url: `/uploads/${req.file.filename}` });
});

app.delete('/api/photos/:id', checkToken, (req, res) => {
  const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(req.params.id);
  if (photo) {
    const filePath = path.join(uploadsDir, photo.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    db.prepare('DELETE FROM photos WHERE id = ?').run(req.params.id);
  }
  res.json({ ok: true });
});

// halaman utama (dashboard)
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`ETS2 Tracker server jalan di port ${PORT}`);
});
