(() => {
  'use strict';

  const DB_NAME = 'roller-temp-db';
  const DB_VERSION = 1;
  const STORE = 'measurements';

  /* ---------- IndexedDB helpers ---------- */

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
          store.createIndex('timestamp', 'timestamp');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function addMeasurement(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).add(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getAllMeasurements() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result.sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteMeasurement(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /* ---------- UI state ---------- */

  const state = { conveyor: null, position: null, photoDataUrl: null };

  const els = {
    form: document.getElementById('entryForm'),
    frameInput: document.getElementById('frameInput'),
    frameUp: document.getElementById('frameUp'),
    frameDown: document.getElementById('frameDown'),
    tempEdge: document.getElementById('tempEdge'),
    tempMantle: document.getElementById('tempMantle'),
    tempEnv: document.getElementById('tempEnv'),
    comment: document.getElementById('comment'),
    photoInput: document.getElementById('photoInput'),
    photoPreview: document.getElementById('photoPreview'),
    clearPhoto: document.getElementById('clearPhoto'),
    entryList: document.getElementById('entryList'),
    countBadge: document.getElementById('countBadge'),
    exportBtn: document.getElementById('exportBtn'),
    toast: document.getElementById('toast'),
    statusPill: document.getElementById('statusPill'),
  };

  /* Segmented controls */
  document.querySelectorAll('.segmented').forEach((group) => {
    const key = group.dataset.group;
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      group.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state[key] = btn.dataset.value;
    });
  });

  /* Frame stepper */
  function clampFrame(n) {
    if (Number.isNaN(n)) return null;
    return Math.min(100, Math.max(1, n));
  }
  els.frameUp.addEventListener('click', () => {
    const cur = clampFrame(parseInt(els.frameInput.value, 10)) || 0;
    els.frameInput.value = clampFrame(cur + 1);
  });
  els.frameDown.addEventListener('click', () => {
    const cur = clampFrame(parseInt(els.frameInput.value, 10)) || 2;
    els.frameInput.value = clampFrame(cur - 1);
  });

  /* Photo handling */
  els.photoInput.addEventListener('change', () => {
    const file = els.photoInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.photoDataUrl = reader.result;
      els.photoPreview.src = state.photoDataUrl;
      els.photoPreview.hidden = false;
      els.clearPhoto.hidden = false;
    };
    reader.readAsDataURL(file);
  });
  els.clearPhoto.addEventListener('click', () => {
    state.photoDataUrl = null;
    els.photoInput.value = '';
    els.photoPreview.hidden = true;
    els.clearPhoto.hidden = true;
  });

  /* Toast */
  let toastTimer;
  function showToast(msg, type) {
    els.toast.textContent = msg;
    els.toast.className = 'toast' + (type ? ' ' + type : '');
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { els.toast.hidden = true; }, 2200);
  }

  /* Format helpers */
  function pad4(n) { return String(n).padStart(4, '0'); }
  function fmtTemp(v) { return (v === null || v === undefined) ? '—' : `${v}°C`; }
  function fmtTime(iso) {
    const d = new Date(iso);
    return d.toLocaleString(undefined, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  /* Render list */
  async function renderList() {
    const items = await getAllMeasurements();
    els.countBadge.textContent = items.length;
    if (!items.length) {
      els.entryList.innerHTML = '<p class="empty-state">No measurements yet. Fill the form above and save one.</p>';
      return;
    }
    els.entryList.innerHTML = '';
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'entry-card';
      card.innerHTML = `
        <div class="entry-top">
          <span class="entry-id">${item.conveyor || '—'} · Frame ${item.frame || '—'} · ${item.position || '—'}</span>
          <span class="entry-time">${fmtTime(item.timestamp)}</span>
        </div>
        <div class="entry-temps">
          <div><span class="t-label">Edge</span>${fmtTemp(item.edgeTemp)}</div>
          <div><span class="t-label">Mantle</span>${fmtTemp(item.mantleTemp)}</div>
          <div><span class="t-label">Environment</span>${fmtTemp(item.envTemp)}</div>
        </div>
        ${item.comment ? `<div class="entry-comment">${escapeHtml(item.comment)}</div>` : ''}
        ${item.photo ? `<img class="entry-photo" src="${item.photo}" alt="Roller photo">` : ''}
        <div class="entry-actions">
          <button type="button" class="delete-btn" data-id="${item.id}">Delete</button>
        </div>
      `;
      els.entryList.appendChild(card);
    }
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  els.entryList.addEventListener('click', async (e) => {
    const btn = e.target.closest('.delete-btn');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    await deleteMeasurement(id);
    renderList();
    showToast('Measurement deleted', null);
  });

  /* Form submit */
  els.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const frameNum = clampFrame(parseInt(els.frameInput.value, 10));

    const record = {
      conveyor: state.conveyor || null,
      frame: frameNum ? pad4(frameNum) : null,
      position: state.position || null,
      timestamp: new Date().toISOString(),
      edgeTemp: els.tempEdge.value === '' ? null : parseFloat(els.tempEdge.value),
      mantleTemp: els.tempMantle.value === '' ? null : parseFloat(els.tempMantle.value),
      envTemp: els.tempEnv.value === '' ? null : parseFloat(els.tempEnv.value),
      comment: els.comment.value.trim() || null,
      photo: state.photoDataUrl || null,
    };

    try {
      await addMeasurement(record);
      showToast('Measurement saved', 'success');
      resetForm();
      renderList();
    } catch (err) {
      showToast('Save failed — try again', 'error');
      console.error(err);
    }
  });

  function resetForm() {
    els.form.reset();
    document.querySelectorAll('.seg-btn.active').forEach((b) => b.classList.remove('active'));
    state.conveyor = null;
    state.position = null;
    state.photoDataUrl = null;
    els.photoPreview.hidden = true;
    els.clearPhoto.hidden = true;
  }

  /* Export */
  els.exportBtn.addEventListener('click', async () => {
    const items = await getAllMeasurements();
    if (!items.length) {
      showToast('Nothing to export yet', null);
      return;
    }
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    a.href = url;
    a.download = `roller-temp-export-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${items.length} record(s)`, 'success');
  });

  /* Online/offline status pill */
  function updateStatus() {
    if (navigator.onLine) {
      els.statusPill.textContent = 'offline-ready';
      els.statusPill.classList.remove('offline');
    } else {
      els.statusPill.textContent = 'offline';
      els.statusPill.classList.add('offline');
    }
  }
  window.addEventListener('online', updateStatus);
  window.addEventListener('offline', updateStatus);
  updateStatus();

  /* Service worker registration */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((err) => console.error('SW registration failed', err));
    });
  }

  /* Init */
  renderList();
})();
