// Minimalist LionPort TMS — Live Zoho Webhook + PDF Merge + ISO 6346 Validation

let activeLiveJobId = null;
let activeSourceLabel = '';
let submittedJobs = [];
let liveJobs = [];
let seenLiveVersions = new Map();
let livePollInitialized = false;
let forceSubmitConfirm = false;
let activeFlags = new Set();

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

function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
}
document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

function clearFieldDiffs() {
  document.querySelectorAll('#jobForm .field').forEach(f => f.classList.remove('field-updated'));
  document.querySelectorAll('#jobForm .diff-pill').forEach(el => el.remove());
}

function applyFieldDiffs(diffs) {
  clearFieldDiffs();
  if (!diffs || typeof diffs !== 'object') return;
  Object.entries(diffs).forEach(([fid, d]) => {
    const wrap = document.querySelector(`#jobForm .field[data-field="${fid}"]`);
    if (!wrap || !d) return;
    wrap.classList.add('field-updated');
    const pill = document.createElement('div');
    pill.className = 'diff-pill';
    pill.textContent = `${d.oldVal || '—'} → ${d.newVal}`;
    wrap.appendChild(pill);
  });
}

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
        el.value = item.val;
        mergeDiffs[fid] = { oldVal: prev || '—', newVal: item.val };
      }
      wrap.classList.remove('needs-review');
      if (item.review) wrap.classList.add('needs-review');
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
    (data.flags || []).forEach(f => activeFlags.add(f));
    if (Object.keys(mergeDiffs).length) applyFieldDiffs(mergeDiffs);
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
  const hasAny = FIELD_IDS.some(id => $('f-' + id).value.trim() !== '');
  const badge = $('draftBadge');
  if (!hasAny) {
    badge.textContent = 'Empty';
    badge.className = 'tag';
    $('formStatusText').textContent = '';
    return;
  }
  if (flagged > 0) {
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

async function handleUploadedFile(file) {
  if (!file) return;
  const statusArea = $('pdfStatusArea');
  statusArea.innerHTML = '';

  let extractedText = '';
  let method = 'Text';
  if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
    const res = await extractTextFromPdfFile(file);
    extractedText = res.text;
    method = res.method;
  } else {
    extractedText = await file.text();
  }

  if (!extractedText || extractedText.length < 15) {
    $('pdfRawPreviewWrap').style.display = 'none';
    statusArea.innerHTML = `<div class="ocr-notice">Scanned image-only PDF (${escapeHtml(file.name)}). Requires Vision OCR (Gemini API) in production.</div>`;
    return;
  }

  $('pdfFileName').textContent = file.name;
  $('pdfMethodBadge').textContent = method;
  $('pdfRawPreview').textContent = extractedText;
  $('pdfRawPreviewWrap').style.display = 'block';

  const parsed = parseSgTruckingText(extractedText);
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
  $('formStatusText').textContent = shouldMerge ? `Merged ${file.name}` : `Parsed ${file.name}`;
}

const dz = $('dropzone');
const fi = $('fileInput');
$('btnBrowseFile').addEventListener('click', (e) => { e.stopPropagation(); fi.click(); });
dz.addEventListener('click', () => fi.click());
fi.addEventListener('change', (e) => { if (e.target.files[0]) handleUploadedFile(e.target.files[0]); });
['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('dragover'); }));
['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('dragover'); }));
dz.addEventListener('drop', (e) => { if (e.dataTransfer.files[0]) handleUploadedFile(e.dataTransfer.files[0]); });

$('btnClearPaste').addEventListener('click', () => { $('pasteInput').value = ''; });
$('btnParsePaste').addEventListener('click', () => {
  const txt = $('pasteInput').value.trim();
  if (!txt) return;
  activeLiveJobId = null;
  clearFieldDiffs();
  activeSourceLabel = 'Pasted text';
  $('activeSourceText').textContent = activeSourceLabel;
  populateForm(parseSgTruckingText(txt));
  $('formStatusText').textContent = 'Extracted from pasted text';
});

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
  if (flagged.length > 0 && !forceSubmitConfirm) {
    forceSubmitConfirm = true;
    flagged[0].querySelector('input,select,textarea')?.focus();
    $('formStatusText').textContent = 'Review highlighted fields, or click Approve again to confirm.';
    return;
  }

  let jobCode = `LP-${2601 + submittedJobs.length}`;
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

function renderLiveJobList() {
  const list = $('liveJobList');
  $('liveCount').textContent = liveJobs.length;
  if (liveJobs.length === 0) {
    list.innerHTML = '';
    return;
  }
  list.innerHTML = liveJobs.map(j => {
    const diffs = Object.keys(j.diffs || {}).length;
    return `
      <div class="email-item ${j.id === activeLiveJobId ? 'active' : ''}" data-live-id="${j.id}">
        <div class="email-from">
          <span>${escapeHtml(j.fromName)}</span>
          ${j.status === 'dispatched'
            ? `<span class="tag tag-ok">${escapeHtml(j.jobCode || 'Dispatched')}</span>`
            : (diffs > 0 ? `<span class="tag tag-info">v${j.version}</span>` : `<span class="tag">${(j.messages || []).length} msg</span>`)}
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

function renderLiveThreadViewer(job) {
  const viewer = $('liveThreadViewer');
  if (!job) {
    viewer.innerHTML = `
      <div class="empty-state">
        <p>Waiting for incoming emails.</p>
        <span>Send an email with <code>TMS-NEW-JO</code> in the subject.</span>
      </div>
    `;
    return;
  }

  const msgs = job.messages || [];
  const logs = job.changeLog || [];

  viewer.innerHTML = `
    <div class="thread-head">
      <div>
        <h3>${escapeHtml(job.subject)}</h3>
        <div class="thread-sub">${escapeHtml(job.fromName)} &lt;${escapeHtml(job.fromEmail)}&gt; · v${job.version}</div>
      </div>
      <button class="btn btn-ghost btn-sm" id="btnDeleteLiveJob" type="button">Delete</button>
    </div>

    ${msgs.map((m, idx) => `
      <div class="thread-msg ${idx === msgs.length - 1 ? 'latest' : ''}">
        <div class="thread-msg-head">
          <strong>${escapeHtml(m.fromName)}</strong>
          <span>${escapeHtml(m.time)}</span>
        </div>
        <div class="thread-msg-body">${escapeHtml(m.body)}</div>
        ${(m.updatedFields && m.updatedFields.length) ? `
          <div class="thread-msg-tags">
            ${m.updatedFields.map(f => `<span class="tag tag-info">${idx === 0 ? '+' : '↻'} ${escapeHtml(f)}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    `).join('')}

    <div class="reply-box">
      <textarea id="liveReplyInput" placeholder="Send follow-up reply to patch this job..."></textarea>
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

  $('btnDeleteLiveJob')?.addEventListener('click', async () => {
    await fetch(`${API_BASE}/api/live-jobs/${encodeURIComponent(job.id)}`, { method: 'DELETE' });
    activeLiveJobId = null;
    seenLiveVersions.delete(job.id);
    await pollLiveJobs(false);
    if (liveJobs.length > 0) selectLiveJob(liveJobs[0].id, false);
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
  activeSourceLabel = `Zoho (${job.fromName})`;
  $('activeSourceText').textContent = activeSourceLabel;

  renderLiveJobList();
  renderLiveThreadViewer(job);
  populateForm(job.fields || {});
  applyFieldDiffs(job.diffs || {});

  const changed = changedOverride || Object.keys(job.diffs || {});
  if (isPatch && changed.length > 0) {
    $('formStatusText').textContent = `Updated: ${changed.join(', ')}`;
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

    $('liveSyncPill').classList.remove('offline');
    $('liveSyncText').textContent = `Live · ${incoming.length}`;

    let updatedJob = null;
    for (const j of incoming) {
      const prev = seenLiveVersions.get(j.id);
      if (livePollInitialized && (prev === undefined || j.version > prev)) {
        updatedJob = j;
      }
      seenLiveVersions.set(j.id, j.version);
    }

    liveJobs = incoming;
    renderLiveJobList();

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
      if (liveJobs.length > 0) selectLiveJob(liveJobs[0].id, false);
      else renderLiveThreadViewer(null);
      return;
    }

    if (autoSwitch && updatedJob) {
      switchTab('live');
      selectLiveJob(updatedJob.id, true);
    } else if (activeLiveJobId) {
      const active = liveJobs.find(j => j.id === activeLiveJobId);
      if (active) renderLiveThreadViewer(active);
    }
  } catch (_) {
    $('liveSyncPill').classList.add('offline');
    $('liveSyncText').textContent = 'Offline';
  }
}

$('btnOpenZohoModal').addEventListener('click', () => $('zohoModal').classList.add('open'));
$('btnCloseZohoModal').addEventListener('click', () => $('zohoModal').classList.remove('open'));
$('zohoModal').addEventListener('click', (e) => { if (e.target === $('zohoModal')) $('zohoModal').classList.remove('open'); });

$('zohoTokenInput').addEventListener('input', () => {
  const tok = $('zohoTokenInput').value.trim() || 'YOUR_TOKEN';
  $('webhookEndpointDisplay').textContent = `https://sg-haulage-autofill-mockup.poinapot.workers.dev/api/zoho-webhook?token=${tok}`;
});

$('btnCopyWebhook').addEventListener('click', () => {
  navigator.clipboard?.writeText($('webhookEndpointDisplay').textContent);
  $('btnCopyWebhook').textContent = 'Copied';
  setTimeout(() => { $('btnCopyWebhook').textContent = 'Copy'; }, 1200);
});

$('btnTestWebhookPush').addEventListener('click', async () => {
  const tok = $('zohoTokenInput').value.trim();
  const st = $('testPushStatus');
  if (!tok) { st.textContent = 'Enter token first.'; return; }
  st.textContent = 'Sending...';
  try {
    const res = await fetch(`${API_BASE}/api/zoho-webhook?token=${encodeURIComponent(tok)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromAddress: 'suresh@harbourwayfnt.com',
        sender: 'Harbourway Freight & Trade',
        subject: '[TMS-NEW-JO] JOB NO 4088 - DFSU3184923 - ONE HORIZON 012E',
        html: '<p>Hi Philip, We have one incoming FCL, current ETA 18th March. Job No: 4088. Arrange delivery to my customer place either 19th or 20th March and truck out on the same day. Pls call customer 1 hr before reaching, unload within 15 mins.</p><p>Delivery to<br>Veralink (S) Pte Ltd<br>108G PASIR PANJANG ROAD<br>#03-14 CITILINK WAREHOUSE COMPLEX<br>SINGAPORE 118535</p>'
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
    st.textContent = `Sent (${data.mode})`;
    $('zohoModal').classList.remove('open');
    await pollLiveJobs(true);
  } catch (err) {
    st.textContent = err.message;
  }
});

pollLiveJobs(false);
setInterval(() => pollLiveJobs(true), 2500);
