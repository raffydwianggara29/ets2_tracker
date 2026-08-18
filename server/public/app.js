const gate = document.getElementById('gate');
const app = document.getElementById('app');
let TOKEN = localStorage.getItem('ets2_token') || '';

function apiUrl(path) {
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}token=${encodeURIComponent(TOKEN)}`;
}

document.getElementById('tokenSubmit').addEventListener('click', async () => {
  const val = document.getElementById('tokenInput').value.trim();
  if (!val) return;
  TOKEN = val;
  const ok = await testToken();
  if (ok) {
    localStorage.setItem('ets2_token', TOKEN);
    startApp();
  } else {
    alert('Token salah. Coba lagi.');
  }
});

async function testToken() {
  try {
    const res = await fetch(apiUrl('/api/state'));
    return res.ok;
  } catch {
    return false;
  }
}

async function init() {
  if (TOKEN) {
    const ok = await testToken();
    if (ok) return startApp();
  }
  gate.classList.remove('hidden');
  app.classList.add('hidden');
}

function startApp() {
  gate.classList.add('hidden');
  app.classList.remove('hidden');
  refresh();
  loadPhotos();
  loadHistory();
  setInterval(refresh, 4000);
  setInterval(loadHistory, 20000);
}

function fmt(n, d = 0) {
  if (n === null || n === undefined) return '—';
  return Number(n).toLocaleString('id-ID', { maximumFractionDigits: d });
}

function damageClass(pct) {
  if (pct >= 50) return 'crit';
  if (pct >= 20) return 'warn';
  return '';
}

function renderDamageBars(el, items) {
  el.innerHTML = items
    .map(({ label, val }) => {
      const cls = damageClass(val);
      return `
      <div class="dbar-row">
        <span class="dbar-label">${label}</span>
        <div class="dbar-track"><div class="dbar-fill ${cls}" style="width:${val}%"></div></div>
        <span class="dbar-val">${val}%</span>
      </div>`;
    })
    .join('');
}

async function refresh() {
  try {
    const res = await fetch(apiUrl('/api/state'));
    if (!res.ok) return;
    const { data, updatedAt, bridgeOnline } = await res.json();

    const pill = document.getElementById('statusPill');
    pill.classList.toggle('online', bridgeOnline);
    document.getElementById('statusText').textContent = bridgeOnline
      ? 'Bridge tersambung — data live'
      : `Terakhir online: ${updatedAt ? new Date(updatedAt).toLocaleString('id-ID') : '—'}`;

    if (!data || !data.truck) return;

    renderJob(data.job, updatedAt);
    renderTruck(data.truck);
    renderTrailer(data.trailer);
  } catch (e) {
    console.error(e);
  }
}

function renderJob(job, updatedAt) {
  const body = document.getElementById('jobBody');
  document.getElementById('jobUpdated').textContent = updatedAt
    ? new Date(updatedAt).toLocaleTimeString('id-ID')
    : '';

  if (!job || !job.onJob) {
    body.innerHTML = `<p class="empty">Tidak sedang mengambil job.</p>`;
    return;
  }

  body.innerHTML = `
    <div>
      <div class="job-route">
        <span class="city">${job.sourceCity || '?'}</span>
        <span class="arrow">→</span>
        <span class="city">${job.destinationCity || '?'}</span>
      </div>
      <div class="job-sub">${job.cargo || '-'} • ${job.sourceCompany || '-'} ke ${job.destinationCompany || '-'}</div>
    </div>
    <div class="job-stats">
      <div class="stat"><span class="stat-value">${fmt(job.distanceKm)}</span><span class="stat-label">km tersisa</span></div>
      <div class="stat"><span class="stat-value">${job.etaMinutes ? fmt(job.etaMinutes) + ' mnt' : '—'}</span><span class="stat-label">ETA</span></div>
      <div class="stat"><span class="stat-value">€${fmt(job.income)}</span><span class="stat-label">pendapatan</span></div>
    </div>
  `;
}

function renderTruck(truck) {
  document.getElementById('truckName').textContent = `${truck.make || ''} ${truck.model || ''}`.trim() || 'Truk';
  document.getElementById('odometer').textContent = fmt(truck.odometerKm);
  document.getElementById('speed').textContent = fmt(truck.speedKmh);

  const chip = document.getElementById('engineChip');
  chip.textContent = truck.engineOn ? 'MESIN NYALA' : 'MESIN MATI';
  chip.classList.toggle('on', !!truck.engineOn);

  const fuel = truck.fuel || {};
  const pct = fuel.capacity ? Math.round((fuel.liters / fuel.capacity) * 100) : 0;
  const ring = document.getElementById('fuelRing');
  ring.style.setProperty('--pct', pct);
  document.getElementById('fuelLiters').textContent = fmt(fuel.liters);
  document.getElementById('fuelRange').textContent = fuel.rangeKm
    ? `Estimasi jarak: ${fmt(fuel.rangeKm)} km`
    : 'Estimasi jarak: —';

  const d = truck.damage || {};
  renderDamageBars(document.getElementById('truckDamage'), [
    { label: 'Mesin', val: d.engine || 0 },
    { label: 'Transmisi', val: d.transmission || 0 },
    { label: 'Kabin', val: d.cabin || 0 },
    { label: 'Chassis', val: d.chassis || 0 },
    { label: 'Roda/Ban', val: d.wheels || 0 }
  ]);
}

function renderTrailer(trailer) {
  const body = document.getElementById('trailerBody');
  const dmgWrap = document.getElementById('trailerDamage');

  if (!trailer || !trailer.attached) {
    body.innerHTML = `<p class="empty">Trailer tidak terpasang.</p>`;
    dmgWrap.innerHTML = '';
    return;
  }

  body.innerHTML = `
    <div class="trailer-name">${trailer.name || 'Trailer'}</div>
    <div class="trailer-sub">Muatan: ${trailer.cargo || '-'}</div>
    <div class="trailer-mass">${fmt(trailer.massKg)} kg</div>
  `;

  const d = trailer.damage || {};
  renderDamageBars(dmgWrap, [
    { label: 'Badan', val: d.body || 0 },
    { label: 'Chassis', val: d.chassis || 0 },
    { label: 'Roda/Ban', val: d.wheels || 0 }
  ]);
}

async function loadHistory() {
  try {
    const res = await fetch(apiUrl('/api/jobs/history'));
    if (!res.ok) return;
    const rows = await res.json();
    const el = document.getElementById('historyList');
    if (!rows.length) {
      el.innerHTML = `<p class="empty">Belum ada riwayat job.</p>`;
      return;
    }
    el.innerHTML = rows
      .map(
        r => `
      <div class="hist-row">
        <div>
          <div class="hist-route">${r.source_city || '?'} → ${r.dest_city || '?'}</div>
          <div class="job-sub">${r.cargo || '-'} • €${fmt(r.income)}</div>
        </div>
        <span class="hist-status ${r.status}">${r.status === 'active' ? 'AKTIF' : 'SELESAI'}</span>
      </div>`
      )
      .join('');
  } catch (e) {
    console.error(e);
  }
}

async function loadPhotos() {
  await loadPhotoGrid('truck', 'truckPhotos');
  await loadPhotoGrid('trailer', 'trailerPhotos');
}

async function loadPhotoGrid(target, elId) {
  try {
    const res = await fetch(apiUrl(`/api/photos?target=${target}`));
    if (!res.ok) return;
    const rows = await res.json();
    const el = document.getElementById(elId);
    el.innerHTML = rows
      .map(p => `<img src="${p.url}" data-id="${p.id}" title="Tap untuk hapus">`)
      .join('');
    el.querySelectorAll('img').forEach(img => {
      img.addEventListener('click', async () => {
        if (!confirm('Hapus foto ini?')) return;
        await fetch(apiUrl(`/api/photos/${img.dataset.id}`), { method: 'DELETE' });
        loadPhotoGrid(target, elId);
      });
    });
  } catch (e) {
    console.error(e);
  }
}

document.querySelectorAll('.photo-input').forEach(input => {
  input.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    const target = input.dataset.target;
    const form = new FormData();
    form.append('photo', file);
    form.append('target', target);
    await fetch(apiUrl('/api/photos'), { method: 'POST', body: form });
    input.value = '';
    loadPhotoGrid(target, target === 'truck' ? 'truckPhotos' : 'trailerPhotos');
  });
});

init();
