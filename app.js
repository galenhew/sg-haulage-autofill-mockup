// Minimalist TMS — Live Inbound Email + Workers AI + Human-in-the-Loop Updates

let activeLiveJobId = null;
let lastRenderedThreadKey = '';
let lastRenderedArchiveKey = '';
let activeSourceLabel = '';
let submittedJobs = [];
let liveJobs = [];
let seenLiveVersions = new Map();
let livePollInitialized = false;
let forceSubmitConfirm = false;
let activeFlags = new Set();
let pendingLocalDiffs = {};

const API_BASE = (location.protocol === 'http:' || location.protocol === 'https:')
  ? ''
  : 'https://sg-haulage-autofill-mockup.poinapot.workers.dev';

const FIELD_IDS = [
  'jobType', 'customer', 'blNumber', 'doRef', 'permitNo', 'etaDate', 'vesselVoyage',
  'containerNo', 'sizeType', 'sealNo', 'weightKg',
  'pickupLocation', 'deliveryAddress', 'postalCode', 'depot',
  'requestedDate', 'timeSlot', 'remarks'
];

const $ = (id) => document.getElementById(id);

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// =========================================================================
// TABS
// =========================================================================
function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
}
document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

// =========================================================================
// FORM STATE, PENDING PER-FIELD UPDATES & VALIDATION
// =========================================================================
function clearFieldDiffs() {
  pendingLocalDiffs = {};
  document.querySelectorAll('#jobForm .field').forEach(f => f.classList.remove('field-updated'));
  document.querySelectorAll('#jobForm .diff-pill').forEach(el => el.remove());
  updatePendingActionsBar();
}

function updatePendingActionsBar() {
  const count = Object.keys(pendingLocalDiffs || {}).length;
  const bar = $('pendingActionsBar');
  if (!bar) return;
  if (count > 0) {
    bar.style.display = 'inline-flex';
    $('btnApplyAllDiffs').textContent = count > 1 ? `Apply All (${count})` : 'Apply Update';
  } else {
    bar.style.display = 'none';
  }
}

async function resolvePendingDiff(action, field = '') {
  if (activeLiveJobId) {
    const res = await fetch(`${API_BASE}/api/live-jobs/${encodeURIComponent(activeLiveJobId)}/apply-updates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, field })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.job) {
        seenLiveVersions.set(data.job.id, data.job.version);
        await pollLiveJobs(false);
        selectLiveJob(data.job.id, false);
        $('formStatusText').textContent = action.startsWith('apply') ? 'Updated' : 'Dismissed';
      }
    }
    return;
  }

  // Local-only mode (Drop PDF merge onto a non-live form)
  const applyLocalOne = (fid) => {
    const d = pendingLocalDiffs[fid];
    if (!d) return;
    if (fid === 'flags') {
      (d.addedFlags || []).forEach(f => activeFlags.add(f));
      renderFlags();
    } else {
      const el = $('f-' + fid);
      if (el) el.value = d.newVal;
    }
    delete pendingLocalDiffs[fid];
  };

  if (action === 'apply' && field) applyLocalOne(field);
  else if (action === 'dismiss' && field) delete pendingLocalDiffs[field];
  else if (action === 'apply_all') Object.keys(pendingLocalDiffs).forEach(applyLocalOne);
  else if (action === 'dismiss_all') pendingLocalDiffs = {};

  applyFieldDiffs({ ...pendingLocalDiffs });
  runLiveValidators();
  updateStatusHeader();
}

function applyFieldDiffs(diffs) {
  document.querySelectorAll('#jobForm .field').forEach(f => f.classList.remove('field-updated'));
  document.querySelectorAll('#jobForm .diff-pill').forEach(el => el.remove());
  pendingLocalDiffs = (diffs && typeof diffs === 'object') ? { ...diffs } : {};

  Object.entries(pendingLocalDiffs).forEach(([fid, d]) => {
    const wrap = document.querySelector(`#jobForm .field[data-field="${fid}"]`);
    if (!wrap || !d) return;
    wrap.classList.add('field-updated');
    const pill = document.createElement('div');
    pill.className = 'diff-pill';

    const txt = document.createElement('span');
    txt.className = 'diff-pill-text';
    txt.textContent = `Proposed: ${d.newVal}`;

    const btns = document.createElement('span');
    btns.className = 'diff-pill-btns';

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'diff-btn';
    applyBtn.textContent = 'Apply';
    applyBtn.addEventListener('click', () => resolvePendingDiff('apply', fid));

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'diff-btn-dismiss';
    dismissBtn.textContent = '✕';
    dismissBtn.title = 'Dismiss suggestion';
    dismissBtn.addEventListener('click', () => resolvePendingDiff('dismiss', fid));

    btns.appendChild(applyBtn);
    btns.appendChild(dismissBtn);
    pill.appendChild(txt);
    pill.appendChild(btns);
    wrap.appendChild(pill);
  });

  updatePendingActionsBar();
  updateStatusHeader();
}

$('btnApplyAllDiffs')?.addEventListener('click', () => resolvePendingDiff('apply_all'));
$('btnDismissAllDiffs')?.addEventListener('click', () => resolvePendingDiff('dismiss_all'));

function renderFlags() {
  document.querySelectorAll('.flag-pill').forEach(p => {
    p.classList.toggle('active', activeFlags.has(p.dataset.flag));
  });
}

document.querySelectorAll('.flag-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    const f = pill.dataset.flag;
    if (activeFlags.has(f)) activeFlags.delete(f);
    else activeFlags.add(f);
    renderFlags();
  });
});

function clearFormState() {
  forceSubmitConfirm = false;
  activeLiveJobId = null;
  lastRenderedThreadKey = '';
  activeSourceLabel = '';
  clearFieldDiffs();
  FIELD_IDS.forEach(fid => {
    const el = $('f-' + fid);
    if (el) el.value = '';
    const wrap = document.querySelector(`.field[data-field="${fid}"]`);
    if (wrap) wrap.classList.remove('needs-review', 'field-updated');
  });
  ['hint-containerNo', 'hint-postalCode', 'hint-timeSlot'].forEach(id => {
    const h = $(id);
    if (h) { h.textContent = ''; h.className = 'field-hint'; }
  });
  if ($('conf-containerNo')) $('conf-containerNo').textContent = '';
  activeFlags.clear();
  renderFlags();
  $('draftBadge').textContent = 'Empty';
  $('draftBadge').className = 'tag';
  $('formStatusText').textContent = '';
  $('activeSourceText').textContent = '';
  renderLiveJobList();
}

function populateForm(data, { merge = false } = {}) {
  const mergeDiffs = {};
  FIELD_IDS.forEach(fid => {
    const item = data[fid];
    const el = $('f-' + fid);
    const wrap = document.querySelector(`.field[data-field="${fid}"]`);
    if (!el || !wrap) return;

    if (merge) {
      if (!item || !item.val) return;
      const prev = el.value.trim();
      if (prev !== item.val) {
        // Stage as per-field suggestion instead of overwriting silently
        mergeDiffs[fid] = { oldVal: prev || '', newVal: item.val };
      }
    } else {
      el.value = item?.val || '';
      wrap.classList.remove('needs-review');
      if (item && (item.review || (item.conf > 0 && item.conf < 80))) {
        wrap.classList.add('needs-review');
      }
    }
  });

  if (data.timeSlot?.note && !$('f-timeSlot').value.trim()) {
    $('hint-timeSlot').textContent = data.timeSlot.note;
    $('hint-timeSlot').className = 'field-hint hint-warn';
  } else {
    $('hint-timeSlot').textContent = '';
  }

  if (merge) {
    const newFlags = (data.flags || []).filter(f => !activeFlags.has(f));
    if (newFlags.length) {
      mergeDiffs.flags = { oldVal: '', newVal: `+ ${newFlags.join(', ')}`, addedFlags: newFlags };
    }
    if (Object.keys(mergeDiffs).length) applyFieldDiffs({ ...pendingLocalDiffs, ...mergeDiffs });
  } else {
    activeFlags = new Set(data.flags || []);
  }
  renderFlags();
  runLiveValidators();
  updateStatusHeader();
}

function runLiveValidators() {
  const cVal = $('f-containerNo').value.trim().toUpperCase();
  const cRes = validateContainerNo(cVal);
  const cWrap = document.querySelector('.field[data-field="containerNo"]');
  const cHint = $('hint-containerNo');
  const cMeta = $('conf-containerNo');

  if (cRes.state === 'valid') {
    cHint.textContent = '';
    cWrap.classList.remove('needs-review');
    cMeta.textContent = 'ISO OK';
    cMeta.style.color = 'var(--green)';
  } else if (cRes.state === 'mismatch') {
    cHint.innerHTML = `Invalid check digit (expected ${cRes.expected}) <button type="button" id="btnAutoFixIso" class="btn btn-ghost btn-sm" style="padding:1px 6px;font-size:10.5px;margin-left:4px;">Fix → ${cRes.fixedCode}</button>`;
    cHint.className = 'field-hint hint-err';
    cWrap.classList.add('needs-review');
    cMeta.textContent = 'ISO Fail';
    cMeta.style.color = 'var(--red)';
    const fixBtn = $('btnAutoFixIso');
    if (fixBtn) {
      fixBtn.addEventListener('click', () => {
        $('f-containerNo').value = cRes.fixedCode;
        runLiveValidators();
        updateStatusHeader();
      });
    }
  } else if (cRes.state === 'invalid') {
    cHint.textContent = 'Format: 4 letters + 7 digits';
    cHint.className = 'field-hint hint-err';
    cWrap.classList.add('needs-review');
    cMeta.textContent = '';
  } else {
    cHint.textContent = '';
    cMeta.textContent = '';
  }

  const pVal = $('f-postalCode').value.trim();
  const pHint = $('hint-postalCode');
  const pWrap = document.querySelector('.field[data-field="postalCode"]');
  if (!pVal) {
    pHint.textContent = '';
  } else if (/^\d{6}$/.test(pVal)) {
    pHint.textContent = '';
    pWrap.classList.remove('needs-review');
  } else {
    pHint.textContent = '6 digits';
    pHint.className = 'field-hint hint-warn';
    pWrap.classList.add('needs-review');
  }
}

function updateStatusHeader() {
  const flagged = document.querySelectorAll('#jobForm .field.needs-review').length;
  const pendingCount = Object.keys(pendingLocalDiffs || {}).length;
  const hasAny = FIELD_IDS.some(id => $('f-' + id).value.trim() !== '');
  const badge = $('draftBadge');
  if (!hasAny && pendingCount === 0) {
    badge.textContent = 'Empty';
    badge.className = 'tag';
    $('formStatusText').textContent = '';
    return;
  }
  if (pendingCount > 0) {
    badge.textContent = `${pendingCount} update${pendingCount > 1 ? 's' : ''}`;
    badge.className = 'tag tag-info';
  } else if (flagged > 0) {
    badge.textContent = `${flagged} to check`;
    badge.className = 'tag tag-warn';
  } else {
    badge.textContent = 'Ready';
    badge.className = 'tag tag-ok';
  }
}

FIELD_IDS.forEach(fid => {
  const el = $('f-' + fid);
  const wrap = document.querySelector(`.field[data-field="${fid}"]`);
  if (!el || !wrap) return;
  el.addEventListener('input', () => {
    forceSubmitConfirm = false;
    if (el.value.trim() && fid !== 'containerNo' && fid !== 'postalCode') {
      wrap.classList.remove('needs-review');
    }
    runLiveValidators();
    updateStatusHeader();
  });
});

let lastDroppedPdfUrl = null;
let lastDroppedPdfName = '';

function openPdfPreview(url, filename) {
  if (!url) return;
  $('pdfModalTitle').textContent = filename || 'PDF Preview';
  $('pdfModalOpenTab').href = url;
  $('pdfModalFrame').src = url;
  $('pdfPreviewModal').classList.add('open');
}

function closePdfPreview() {
  $('pdfPreviewModal').classList.remove('open');
  $('pdfModalFrame').src = 'about:blank';
}

$('btnClosePdfModal')?.addEventListener('click', closePdfPreview);
$('pdfPreviewModal')?.addEventListener('click', (e) => {
  if (e.target === $('pdfPreviewModal')) closePdfPreview();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('pdfPreviewModal')?.classList.contains('open')) closePdfPreview();
});

async function extractTextViaApiOrFallback(text, subject = '') {
  try {
    const res = await fetch(`${API_BASE}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, subject })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.fields) {
        return { fields: data.fields, engine: data.engine || 'workers-ai' };
      }
    }
  } catch (_) {}
  return { fields: parseSgTruckingText(text), engine: 'local-regex' };
}

// =========================================================================
// DROP PDF & PASTE
// =========================================================================
async function handleUploadedFile(file) {
  if (!file) return;
  const statusArea = $('pdfStatusArea');
  statusArea.innerHTML = '';

  if (lastDroppedPdfUrl) {
    URL.revokeObjectURL(lastDroppedPdfUrl);
    lastDroppedPdfUrl = null;
  }
  const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
  const prevBtn = $('btnPreviewDroppedPdf');
  if (isPdf) {
    lastDroppedPdfUrl = URL.createObjectURL(file);
    lastDroppedPdfName = file.name;
    if (prevBtn) prevBtn.style.display = 'inline-flex';
  } else {
    if (prevBtn) prevBtn.style.display = 'none';
  }

  let extractedText = '';
  let method = 'Text';
  if (isPdf) {
    const res = await extractTextFromPdfFile(file);
    extractedText = res.text;
    method = res.method;
  } else {
    extractedText = await file.text();
  }

  if (!extractedText || extractedText.length < 15) {
    $('pdfRawPreviewWrap').style.display = 'none';
    statusArea.innerHTML = `<div class="ocr-notice">Scanned image-only PDF (${escapeHtml(file.name)}) has no selectable text layer. ${isPdf ? '<button type="button" class="btn btn-ghost btn-sm" id="btnPreviewScannedPdf" style="margin-left:8px;">Preview PDF</button>' : ''}</div>`;
    $('btnPreviewScannedPdf')?.addEventListener('click', () => openPdfPreview(lastDroppedPdfUrl, lastDroppedPdfName));
    return;
  }

  $('pdfFileName').textContent = file.name;
  $('pdfMethodBadge').textContent = 'Extracting...';
  $('pdfRawPreview').textContent = extractedText;
  $('pdfRawPreviewWrap').style.display = 'block';
  $('formStatusText').textContent = `Extracting ${file.name} with AI...`;

  const { fields: parsed, engine } = await extractTextViaApiOrFallback(extractedText, file.name);
  $('pdfMethodBadge').textContent = engine === 'workers-ai' ? `${method} · AI` : method;

  const shouldMerge = $('chkMergePdf').checked && FIELD_IDS.some(id => $('f-' + id).value.trim() !== '');
  if (!shouldMerge) {
    activeLiveJobId = null;
    clearFieldDiffs();
    activeSourceLabel = file.name;
  } else {
    activeSourceLabel = activeSourceLabel ? `${activeSourceLabel} + ${file.name}` : file.name;
  }
  $('activeSourceText').textContent = activeSourceLabel;
  populateForm(parsed, { merge: shouldMerge });
  $('formStatusText').textContent = shouldMerge ? `Proposed updates from ${file.name}` : `Parsed ${file.name} (${engine === 'workers-ai' ? 'AI' : 'Regex'})`;
}

$('btnPreviewDroppedPdf')?.addEventListener('click', () => {
  if (lastDroppedPdfUrl) openPdfPreview(lastDroppedPdfUrl, lastDroppedPdfName);
});

const dz = $('dropzone');
const fi = $('fileInput');
$('btnBrowseFile').addEventListener('click', (e) => { e.stopPropagation(); fi.click(); });
dz.addEventListener('click', () => fi.click());
fi.addEventListener('change', (e) => { if (e.target.files[0]) handleUploadedFile(e.target.files[0]); });
['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('dragover'); }));
['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('dragover'); }));
dz.addEventListener('drop', (e) => { if (e.dataTransfer.files[0]) handleUploadedFile(e.dataTransfer.files[0]); });

$('btnClearPaste').addEventListener('click', () => { $('pasteInput').value = ''; });
$('btnParsePaste').addEventListener('click', async () => {
  const txt = $('pasteInput').value.trim();
  if (!txt) return;
  const btn = $('btnParsePaste');
  btn.disabled = true;
  btn.textContent = 'Extracting...';
  $('formStatusText').textContent = 'Extracting with AI...';
  try {
    activeLiveJobId = null;
    clearFieldDiffs();
    activeSourceLabel = 'Pasted text';
    $('activeSourceText').textContent = activeSourceLabel;
    const { fields, engine } = await extractTextViaApiOrFallback(txt);
    populateForm(fields);
    $('formStatusText').textContent = `Extracted (${engine === 'workers-ai' ? 'AI' : 'Regex'})`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Extract';
  }
});

// =========================================================================
// DISPATCH QUEUE
// =========================================================================
function updateQueueTable() {
  $('queueCountBadge').textContent = submittedJobs.length;
  const tbody = $('queueBody');
  if (submittedJobs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-row">No dispatched jobs.</td></tr>';
    return;
  }
  const flagMap = {
    jiPass: '<span class="tag tag-warn">JI</span>',
    dgCargo: '<span class="tag tag-red">DG</span>',
    reefer: '<span class="tag tag-info">RF</span>',
    liveUnstuff: '<span class="tag">Live</span>',
    customsP1: '<span class="tag tag-warn">P1</span>',
    overweight: '<span class="tag tag-warn">OOG</span>'
  };
  tbody.innerHTML = submittedJobs.map(j => `
    <tr>
      <td class="mono-cell">${escapeHtml(j.jobId)}</td>
      <td>${escapeHtml(j.jobType)}</td>
      <td class="mono-cell">${escapeHtml(j.containerNo)} <span class="tag">${escapeHtml(j.sizeType)}</span></td>
      <td class="mono-cell">${escapeHtml(j.permitNo || '—')}</td>
      <td>${escapeHtml(j.pickupLocation)} → ${escapeHtml(j.deliveryAddress)} ${j.postalCode ? `(${escapeHtml(j.postalCode)})` : ''}</td>
      <td>${escapeHtml(j.requestedDate)}<br/><span style="color:var(--muted);font-size:11px;">${escapeHtml(j.timeSlot)}</span></td>
      <td>${j.flags.map(f => flagMap[f] || '').join(' ') || '—'}</td>
      <td><span class="tag tag-ok">Dispatched</span></td>
    </tr>
  `).join('');
}

$('btnSubmitJob').addEventListener('click', async () => {
  const cont = $('f-containerNo').value.trim().toUpperCase();
  if (!cont) return;

  const flagged = document.querySelectorAll('#jobForm .field.needs-review');
  const pendingCount = Object.keys(pendingLocalDiffs || {}).length;
  if ((flagged.length > 0 || pendingCount > 0) && !forceSubmitConfirm) {
    forceSubmitConfirm = true;
    if (flagged.length > 0) flagged[0].querySelector('input,select,textarea')?.focus();
    $('formStatusText').textContent = pendingCount > 0
      ? 'Apply or dismiss pending updates, or click Approve again.'
      : 'Review highlighted fields, or click Approve again to confirm.';
    return;
  }

  let jobCode = `JO-${2601 + submittedJobs.length}`;
  if (activeLiveJobId) {
    try {
      const fieldsPayload = {};
      FIELD_IDS.forEach(fid => { fieldsPayload[fid] = { val: $('f-' + fid).value.trim(), conf: 100 }; });
      fieldsPayload.flags = Array.from(activeFlags);
      const res = await fetch(`${API_BASE}/api/live-jobs/${encodeURIComponent(activeLiveJobId)}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: fieldsPayload })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.job?.jobCode) jobCode = data.job.jobCode;
        await pollLiveJobs(false);
      }
    } catch (_) {}
  }

  const job = {
    jobId: jobCode,
    jobType: $('f-jobType').value || 'Import Laden',
    containerNo: cont,
    sizeType: $('f-sizeType').value || '',
    permitNo: $('f-permitNo').value.trim(),
    pickupLocation: $('f-pickupLocation').value.trim() || 'PSA',
    deliveryAddress: $('f-deliveryAddress').value.trim(),
    postalCode: $('f-postalCode').value.trim(),
    requestedDate: $('f-requestedDate').value.trim(),
    timeSlot: $('f-timeSlot').value.trim(),
    flags: Array.from(activeFlags)
  };
  submittedJobs = submittedJobs.filter(j => j.jobId !== job.jobId);
  submittedJobs.unshift(job);
  updateQueueTable();
  forceSubmitConfirm = false;
  clearFieldDiffs();
  $('draftBadge').textContent = jobCode;
  $('draftBadge').className = 'tag tag-ok';
  $('formStatusText').textContent = `Dispatched ${jobCode}`;
});

$('btnClearForm').addEventListener('click', clearFormState);

// =========================================================================
// LIVE INBOX + ARCHIVE + POLLING
// =========================================================================
function getActiveInboxJobs() {
  return liveJobs.filter(j => !j.archived);
}

function getArchivedJobs() {
  return liveJobs.filter(j => j.archived);
}

function renderLiveJobList() {
  const list = $('liveJobList');
  const active = getActiveInboxJobs();
  $('liveCount').textContent = active.length;
  if (active.length === 0) {
    list.innerHTML = '';
    return;
  }
  list.innerHTML = active.map(j => {
    const diffs = Object.keys(j.diffs || {}).length;
    return `
      <div class="email-item ${j.id === activeLiveJobId ? 'active' : ''}" data-live-id="${j.id}">
        <div class="email-from">
          <span>${escapeHtml(j.fromName)}</span>
          ${diffs > 0
            ? `<span class="tag tag-warn">${diffs} update${diffs > 1 ? 's' : ''}</span>`
            : (j.status === 'dispatched'
              ? `<span class="tag tag-ok">${escapeHtml(j.jobCode || 'Dispatched')}</span>`
              : `<span class="tag">${(j.messages || []).length} msg</span>`)}
        </div>
        <div class="email-time">${escapeHtml(j.timeDisplay)}</div>
        <div class="email-subject">${escapeHtml(j.subject)}</div>
        <div class="email-meta">${escapeHtml(j.containerNo || j.fromEmail)}</div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('.email-item[data-live-id]').forEach(el => {
    el.addEventListener('click', () => selectLiveJob(el.dataset.liveId, false));
  });
}

function renderArchiveTable(force = false) {
  const archived = getArchivedJobs();
  $('archiveCountBadge').textContent = archived.length;
  const tbody = $('archiveBody');
  if (!tbody) return;
  const archiveKey = archived.map(j => `${j.id}:${j.version}`).join(',');
  if (!force && archiveKey === lastRenderedArchiveKey) return;
  lastRenderedArchiveKey = archiveKey;
  if (archived.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-row">No archived emails.</td></tr>';
    return;
  }
  tbody.innerHTML = archived.map(j => {
    const f = j.fields || {};
    const cont = f.containerNo?.val || j.containerNo || '—';
    const sz = f.sizeType?.val || '';
    const permit = f.permitNo?.val || '—';
    const addr = f.deliveryAddress?.val || '—';
    const postal = f.postalCode?.val ? ` (${f.postalCode.val})` : '';
    return `
      <tr>
        <td>
          <div style="font-weight:600;">${escapeHtml(j.subject)}</div>
          <div style="font-size:11px; color:var(--muted);">${escapeHtml(j.fromName)} &lt;${escapeHtml(j.fromEmail)}&gt;</div>
        </td>
        <td class="mono-cell">${escapeHtml(cont)} ${sz ? `<span class="tag">${escapeHtml(sz)}</span>` : ''}</td>
        <td class="mono-cell">${escapeHtml(permit)}</td>
        <td>${escapeHtml(addr)}${escapeHtml(postal)}</td>
        <td class="mono-cell" style="color:var(--muted); font-weight:400;">${escapeHtml(j.timeDisplay)}</td>
        <td style="text-align:right; white-space:nowrap;">
          <div class="action-group">
            <button type="button" class="btn btn-ghost btn-sm" data-restore-id="${j.id}">Restore</button>
            <button type="button" class="btn btn-danger-ghost btn-sm" data-perma-del-id="${j.id}">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('[data-restore-id]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.restoreId;
      btn.disabled = true;
      await fetch(`${API_BASE}/api/live-jobs/${encodeURIComponent(id)}/unarchive`, { method: 'POST' });
      await pollLiveJobs(false);
      switchTab('live');
      selectLiveJob(id, false);
    });
  });

  tbody.querySelectorAll('[data-perma-del-id]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.permaDelId;
      if (btn.dataset.armed !== '1') {
        btn.dataset.armed = '1';
        btn.textContent = 'Confirm Delete';
        btn.className = 'btn btn-danger-solid btn-sm';
        setTimeout(() => {
          if (btn.isConnected && btn.dataset.armed === '1') {
            btn.dataset.armed = '0';
            btn.textContent = 'Delete';
            btn.className = 'btn btn-danger-ghost btn-sm';
          }
        }, 3500);
        return;
      }
      btn.disabled = true;
      await fetch(`${API_BASE}/api/live-jobs/${encodeURIComponent(id)}`, { method: 'DELETE' });
      seenLiveVersions.delete(id);
      if (activeLiveJobId === id) {
        activeLiveJobId = null;
        clearFormState();
      }
      await pollLiveJobs(false);
    });
  });
}

function renderLiveThreadViewer(job) {
  const viewer = $('liveThreadViewer');
  if (!job) {
    lastRenderedThreadKey = '';
    viewer.innerHTML = `
      <div class="empty-state">
        <p>Waiting for incoming emails.</p>
        <span>Send an email with <code>TMS-NEW-JO</code> in the subject.</span>
      </div>
    `;
    return;
  }

  lastRenderedThreadKey = `${job.id}:v${job.version}:${(job.messages || []).length}`;
  const msgs = job.messages || [];
  const logs = job.changeLog || [];

  viewer.innerHTML = `
    <div class="thread-head">
      <div>
        <h3>${escapeHtml(job.subject)}</h3>
        <div class="thread-sub">${escapeHtml(job.fromName)} &lt;${escapeHtml(job.fromEmail)}&gt; · v${job.version}</div>
      </div>
      <button class="btn btn-ghost btn-sm" id="btnArchiveLiveJob" type="button">Archive</button>
    </div>

    ${msgs.map((m, idx) => {
      const atts = m.attachments || [];
      const fallbackNames = (!atts.length && m.attachmentNames && m.attachmentNames.length) ? m.attachmentNames : [];
      return `
      <div class="thread-msg ${idx === msgs.length - 1 ? 'latest' : ''}">
        <div class="thread-msg-head">
          <strong>${escapeHtml(m.fromName)} ${m.engine === 'workers-ai' ? '<span class="tag tag-ok" style="margin-left:4px;">AI</span>' : ''}</strong>
          <span>${escapeHtml(m.time)}</span>
        </div>
        <div class="thread-msg-body">${escapeHtml(m.body)}</div>
        ${atts.length ? `
          <div class="thread-att-row">
            ${atts.map(a => `
              <button type="button" class="att-chip" data-att-url="${escapeHtml(API_BASE + a.url)}" data-att-name="${escapeHtml(a.filename)}">
                <span>PDF · ${escapeHtml(a.filename)}</span>
                <span class="att-chip-meta">Preview</span>
              </button>
            `).join('')}
          </div>
        ` : (fallbackNames.length ? `
          <div class="thread-att-row">
            ${fallbackNames.map(n => `<span class="tag">PDF: ${escapeHtml(n)}</span>`).join('')}
          </div>
        ` : '')}
        ${(m.updatedFields && m.updatedFields.length) ? `
          <div class="thread-msg-tags">
            ${m.updatedFields.map(f => `<span class="tag tag-info">${idx === 0 ? '+' : '↻'} ${escapeHtml(f)}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
    }).join('')}

    <div class="reply-box">
      <textarea id="liveReplyInput" placeholder="Send follow-up reply to propose updates..."></textarea>
      <div class="row-end" style="margin-top:6px;">
        <button class="btn btn-primary btn-sm" id="btnSendLiveReply" type="button">Send Reply</button>
      </div>
    </div>

    ${logs.length ? `
      <div class="changelog">
        ${logs.slice(0, 6).map(l => `<div class="changelog-row">${escapeHtml(l.time)} · ${escapeHtml(l.summary)}</div>`).join('')}
      </div>
    ` : ''}
  `;

  viewer.querySelectorAll('.att-chip[data-att-url]').forEach(btn => {
    btn.addEventListener('click', () => openPdfPreview(btn.dataset.attUrl, btn.dataset.attName));
  });

  $('btnSendLiveReply')?.addEventListener('click', async () => {
    const txt = $('liveReplyInput').value.trim();
    if (!txt) return;
    const btn = $('btnSendLiveReply');
    btn.disabled = true;
    try {
      const res = await fetch(`${API_BASE}/api/live-jobs/${encodeURIComponent(job.id)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: txt, channel: 'Reply' })
      });
      const data = await res.json();
      if (data.ok && data.job) {
        seenLiveVersions.set(data.job.id, data.job.version);
        await pollLiveJobs(false);
        selectLiveJob(data.job.id, true, data.changedFields);
      }
    } finally {
      btn.disabled = false;
    }
  });

  $('btnArchiveLiveJob')?.addEventListener('click', async () => {
    const btn = $('btnArchiveLiveJob');
    btn.disabled = true;
    await fetch(`${API_BASE}/api/live-jobs/${encodeURIComponent(job.id)}/archive`, { method: 'POST' });
    activeLiveJobId = null;
    await pollLiveJobs(false);
    const active = getActiveInboxJobs();
    if (active.length > 0) selectLiveJob(active[0].id, false);
    else {
      renderLiveThreadViewer(null);
      clearFormState();
    }
  });
}

function selectLiveJob(jobId, isPatch = false, changedOverride = null) {
  const job = liveJobs.find(j => j.id === jobId);
  if (!job) return;
  activeLiveJobId = job.id;
  activeSourceLabel = `Email (${job.fromName})`;
  $('activeSourceText').textContent = activeSourceLabel;

  renderLiveJobList();
  renderLiveThreadViewer(job);
  populateForm(job.fields || {});
  applyFieldDiffs(job.diffs || {});

  const changed = changedOverride || Object.keys(job.diffs || {});
  if (isPatch && changed.length > 0) {
    $('formStatusText').textContent = `${changed.length} proposed update${changed.length > 1 ? 's' : ''}`;
  } else if (isPatch) {
    $('formStatusText').textContent = `Received from ${job.fromName}`;
  } else {
    $('formStatusText').textContent = `v${job.version}`;
  }
}

async function pollLiveJobs(autoSwitch = true) {
  try {
    const res = await fetch(`${API_BASE}/api/live-jobs`, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const incoming = data.jobs || [];

    const activeIncoming = incoming.filter(j => !j.archived);
    $('liveSyncPill').classList.remove('offline');
    $('liveSyncText').textContent = `Live · ${activeIncoming.length}`;

    let updatedJob = null;
    for (const j of incoming) {
      const prev = seenLiveVersions.get(j.id);
      if (livePollInitialized && !j.archived && (prev === undefined || j.version > prev)) {
        updatedJob = j;
      }
      seenLiveVersions.set(j.id, j.version);
    }

    liveJobs = incoming;
    renderLiveJobList();
    renderArchiveTable();

    for (const j of incoming) {
      if (j.status === 'dispatched' && !submittedJobs.some(s => s.jobId === j.jobCode)) {
        const f = j.fields || {};
        submittedJobs.unshift({
          jobId: j.jobCode || j.id,
          jobType: f.jobType?.val || 'Import Laden',
          containerNo: f.containerNo?.val || j.containerNo || '',
          sizeType: f.sizeType?.val || '',
          permitNo: f.permitNo?.val || '',
          pickupLocation: f.pickupLocation?.val || '',
          deliveryAddress: f.deliveryAddress?.val || '',
          postalCode: f.postalCode?.val || '',
          requestedDate: f.requestedDate?.val || '',
          timeSlot: f.timeSlot?.val || '',
          flags: f.flags || []
        });
      }
    }
    updateQueueTable();

    if (!livePollInitialized) {
      livePollInitialized = true;
      const active = getActiveInboxJobs();
      if (active.length > 0) selectLiveJob(active[0].id, false);
      else renderLiveThreadViewer(null);
      return;
    }

    if (autoSwitch && updatedJob) {
      switchTab('live');
      selectLiveJob(updatedJob.id, true);
    } else if (activeLiveJobId) {
      const active = getActiveInboxJobs().find(j => j.id === activeLiveJobId);
      if (active) {
        const key = `${active.id}:v${active.version}:${(active.messages || []).length}`;
        if (key !== lastRenderedThreadKey) renderLiveThreadViewer(active);
      }
    }
  } catch (_) {
    $('liveSyncPill').classList.add('offline');
    $('liveSyncText').textContent = 'Offline';
  }
}

// =========================================================================
// ADJUSTABLE SPLITTERS (MAIN COLUMNS + INBOX LIST HEIGHT)
// =========================================================================
(function initSplitters() {
  const grid = $('workspaceGrid');
  const vHandle = $('workspaceResizer');
  const hHandle = $('inboxListResizer');
  const listEl = $('liveJobList');

  try {
    const savedLeft = localStorage.getItem('tms_left_pane_pct');
    if (savedLeft && grid) grid.style.setProperty('--left-pane', `${savedLeft}%`);
    const savedListH = localStorage.getItem('tms_inbox_list_h');
    if (savedListH && listEl) listEl.style.height = `${savedListH}px`;
  } catch (_) {}

  if (vHandle && grid) {
    vHandle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      vHandle.classList.add('dragging');
      document.body.classList.add('resizing-col');
      const rect = grid.getBoundingClientRect();
      const pad = 20;
      const usableW = Math.max(1, rect.width - pad * 2);

      const onMove = (ev) => {
        const x = ev.clientX - rect.left - pad;
        const pct = Math.min(72, Math.max(24, (x / usableW) * 100));
        grid.style.setProperty('--left-pane', `${pct.toFixed(1)}%`);
        try { localStorage.setItem('tms_left_pane_pct', pct.toFixed(1)); } catch (_) {}
      };
      const onUp = () => {
        vHandle.classList.remove('dragging');
        document.body.classList.remove('resizing-col');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    vHandle.addEventListener('dblclick', () => {
      grid.style.setProperty('--left-pane', '42%');
      try { localStorage.removeItem('tms_left_pane_pct'); } catch (_) {}
    });
  }

  if (hHandle && listEl) {
    hHandle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hHandle.classList.add('dragging');
      document.body.classList.add('resizing-row');
      const startY = e.clientY;
      const startH = listEl.getBoundingClientRect().height;

      const onMove = (ev) => {
        const nextH = Math.min(Math.round(window.innerHeight * 0.55), Math.max(76, Math.round(startH + (ev.clientY - startY))));
        listEl.style.height = `${nextH}px`;
        try { localStorage.setItem('tms_inbox_list_h', String(nextH)); } catch (_) {}
      };
      const onUp = () => {
        hHandle.classList.remove('dragging');
        document.body.classList.remove('resizing-row');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    hHandle.addEventListener('dblclick', () => {
      listEl.style.height = '190px';
      try { localStorage.removeItem('tms_inbox_list_h'); } catch (_) {}
    });
  }
})();

// Set browser favicon from the cat logo
if ($('brandLogo')?.src) {
  const link = document.createElement('link');
  link.rel = 'icon';
  link.type = 'image/jpeg';
  link.href = $('brandLogo').src;
  document.head.appendChild(link);
}

// INIT: Start clean, poll live D1 inbox
pollLiveJobs(false);
setInterval(() => pollLiveJobs(true), 2500);
