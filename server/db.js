const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'ets2tracker.db'));
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  bridge_online INTEGER NOT NULL DEFAULT 0,
  last_ping_at INTEGER
);

CREATE TABLE IF NOT EXISTS job_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cargo TEXT,
  source_city TEXT,
  dest_city TEXT,
  company_src TEXT,
  company_dst TEXT,
  income INTEGER,
  distance_km REAL,
  started_at INTEGER,
  finished_at INTEGER,
  status TEXT
);

CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target TEXT NOT NULL,          -- 'truck' or 'trailer'
  filename TEXT NOT NULL,
  label TEXT,
  uploaded_at INTEGER NOT NULL
);
`);

// pastikan selalu ada 1 baris state
const row = db.prepare('SELECT id FROM state WHERE id = 1').get();
if (!row) {
  db.prepare(
    'INSERT INTO state (id, payload, updated_at, bridge_online) VALUES (1, ?, ?, 0)'
  ).run(JSON.stringify({}), Date.now());
}

module.exports = db;
