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
    photoBtnText: document.getElementById('photoBtnText'),
    clearPhoto: document.getElementById('clearPhoto'),
    entryList: document.getElementById('entryList'),
    countBadge: document.getElementById('countBadge'),
    exportBtn: document.getElementById('exportBtn'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    toast: document.getElementById('toast'),
    statusPill: document.getElementById('statusPill'),
    themeToggle: document.getElementById('themeToggle'),
    themeIcon: document.getElementById('themeIcon'),
    themeColor: document.querySelector('meta[name="theme-color"]'),
  };

  /* ---------- Theme ---------- */

  const THEME_KEY = 'roller-temp-theme';
  const THEME_BG = { dark: '#1C1E22', light: '#FFFFFF' };

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    els.themeIcon.textContent = theme === 'dark' ? '☀' : '☾';
    els.themeToggle.setAttribute(
      'aria-label',
      theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
    );
    if (els.themeColor) els.themeColor.setAttribute('content', THEME_BG[theme]);
  }

  els.themeToggle.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* storage blocked */ }
    applyTheme(next);
  });

  applyTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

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
  function currentFrame() {
    return clampFrame(parseInt(els.frameInput.value, 10));
  }
  function setFrame(n) {
    els.frameInput.value = n === null ? '' : pad4(clampFrame(n));
  }
  els.frameUp.addEventListener('click', () => setFrame((currentFrame() ?? 0) + 1));
  els.frameDown.addEventListener('click', () => setFrame((currentFrame() ?? 2) - 1));

  els.frameInput.addEventListener('input', () => {
    const digits = els.frameInput.value.replace(/\D/g, '');
    if (digits !== els.frameInput.value) els.frameInput.value = digits;
  });
  els.frameInput.addEventListener('blur', () => setFrame(currentFrame()));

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
      els.photoBtnText.textContent = 'Change photo';
    };
    reader.readAsDataURL(file);
  });

  function clearPhoto() {
    state.photoDataUrl = null;
    els.photoInput.value = '';
    els.photoPreview.removeAttribute('src');
    els.photoPreview.hidden = true;
    els.clearPhoto.hidden = true;
    els.photoBtnText.textContent = 'Add photo';
  }
  els.clearPhoto.addEventListener('click', clearPhoto);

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

  /* Conveyor and frame survive a save: an operator works one frame at a time, logging A, B,
     then C. Everything measurement-specific is cleared. */
  function resetForm() {
    els.tempEdge.value = '';
    els.tempMantle.value = '';
    els.tempEnv.value = '';
    els.comment.value = '';

    state.position = null;
    document
      .querySelectorAll('.segmented[data-group="position"] .seg-btn.active')
      .forEach((b) => b.classList.remove('active'));

    clearPhoto();
  }

  /* Export */

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function fileStamp() {
    return new Date().toISOString().replace(/[:.]/g, '-');
  }

  const CSV_COLUMNS = [
    'id', 'conveyor', 'frame', 'position', 'timestamp',
    'edgeTemp', 'mantleTemp', 'envTemp', 'comment', 'hasPhoto',
  ];

  function csvCell(value) {
    if (value === null || value === undefined) return '';
    const s = String(value);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  // Photos are omitted: a base64 data URL blows past the ~32k character cell limit in Excel.
  // Use the JSON export when the images matter.
  function toCsv(items) {
    const rows = items.map((item) => {
      const row = { ...item, hasPhoto: item.photo ? 'yes' : 'no' };
      return CSV_COLUMNS.map((col) => csvCell(row[col])).join(',');
    });
    return [CSV_COLUMNS.join(','), ...rows].join('\r\n');
  }

  async function exportRecords(build) {
    const items = await getAllMeasurements();
    if (!items.length) {
      showToast('Nothing to export yet', null);
      return;
    }
    const { blob, ext } = build(items);
    downloadBlob(blob, `roller-temp-export-${fileStamp()}.${ext}`);
    showToast(`Exported ${items.length} record(s)`, 'success');
  }

  els.exportBtn.addEventListener('click', () =>
    exportRecords((items) => ({
      blob: new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' }),
      ext: 'json',
    }))
  );

  els.exportCsvBtn.addEventListener('click', () =>
    exportRecords((items) => ({
      // Leading BOM so Excel reads the file as UTF-8 rather than mangling accents and °.
      blob: new Blob(['\uFEFF' + toCsv(items)], { type: 'text/csv;charset=utf-8;' }),
      ext: 'csv',
    }))
  );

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
