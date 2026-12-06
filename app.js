// =========================================================================
// 3. STATE & DOM HELPERS
// =========================================================================
let activeEmailId = null;
let activeLiveJobId = null;
let activeSourceLabel = 'Gmail';
let currentAttachmentName = 'pending.pdf';
let submittedJobs = [];
let liveJobs = [];
let seenLiveVersions = new Map();
let livePollInitialized = false;
let forceSubmitConfirm = false;
let simulatedAdded = false;
let activeFlags = new Set();

const API_BASE = (location.protocol === 'http:' || location.protocol === 'https:')
  ? ''
  : 'https://sg-haulage-autofill-mockup.poinapot.workers.dev';

const FIELD_IDS = [
  'jobType', 'customer', 'blNumber', 'doRef', 'vesselVoyage',
  'containerNo', 'sizeType', 'sealNo', 'weightKg',
  'pickupLocation', 'deliveryAddress', 'postalCode', 'depot',
  'requestedDate', 'timeSlot', 'remarks'
];

const $ = (id) => document.getElementById(id);

function setPipelineStep(stepNum) {
  for (let i = 1; i <= 4; i++) {
    const el = $('step' + i);
    el.classList.remove('active', 'done');
    if (i < stepNum) el.classList.add('done');
    else if (i === stepNum) el.classList.add('active');
  }
}

// =========================================================================
// 4. TABS & EMAIL RENDERING
// =========================================================================
function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + tabName));
  const labels = {
    live: 'Live Zoho Webhook',
    gmail: 'Demo Gmail Inbox',
    pdf: 'PDF / File Dropzone',
    paste: 'WhatsApp / Raw Text'
  };
  $('sourceModeBadge').textContent = labels[tabName] || 'Intake';
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});
$('btnJumpDrop').addEventListener('click', () => switchTab('pdf'));

function renderEmailList() {
  const list = $('emailList');
  $('inboxCount').textContent = EMAIL_SCENARIOS.length;
  list.innerHTML = EMAIL_SCENARIOS.map(em => `
    <div class="email-item ${em.id === activeEmailId ? 'active' : ''}" data-id="${em.id}">
      <div class="email-from">
        ${em.unread ? '<span class="unread-dot"></span>' : ''}
        <span>${em.fromName}</span>
        ${em.processed ? '<span class="badge badge-green">✓ Dispatched</span>' : `<span class="badge ${em.tagClass}">${em.tag}</span>`}
      </div>
      <div class="email-time">${em.time}</div>
      <div class="email-subject">${em.subject}</div>
      <div class="email-meta">
        <span>${em.fromEmail}</span>
        ${em.attachmentName ? `<span>· 📎 ${em.attachmentName}</span>` : '<span>· No attachment</span>'}
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.email-item').forEach(el => {
    el.addEventListener('click', () => selectEmail(el.dataset.id));
  });
}

function renderEmailViewer(em) {
  const viewer = $('emailViewer');
  const attHtml = em.attachmentName ? `
    <div class="attachment-box">
      <div class="attachment-bar">
        <span>📎 <strong>${em.attachmentName}</strong> <span style="color:var(--text-subtle)">(Parsed via PDF Extractor)</span></span>
        <span class="badge badge-teal">Auto-parsed</span>
      </div>
      <div class="pdf-mini-preview">
        <div class="pdf-title"><span>PDF DOCUMENT PREVIEW</span><span>PAGE 1 / 1</span></div>
        ${(em.pdfPreview || []).map(l => `<div>${l}</div>`).join('')}
      </div>
    </div>
  ` : '';

  viewer.innerHTML = `
    <div class="email-header-box">
      <h3>${em.subject}</h3>
      <div class="email-kv"><strong>From:</strong> ${em.fromName} &lt;${em.fromEmail}&gt;</div>
      <div class="email-kv"><strong>To:</strong> ${em.toEmail} &nbsp;·&nbsp; <strong>Received:</strong> Today, ${em.time}</div>
    </div>
    <div class="email-body" id="emailBodyContent">${em.bodyHtml}</div>
    ${attHtml}
  `;

  viewer.querySelectorAll('mark[data-field]').forEach(mk => {
    mk.addEventListener('click', () => {
      const f = $('f-' + mk.dataset.field);
      if (f) {
        f.focus();
        f.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  });
}

function selectEmail(id) {
  const em = EMAIL_SCENARIOS.find(e => e.id === id);
  if (!em) return;
  activeEmailId = id;
  activeLiveJobId = null;
  em.unread = false;
  activeSourceLabel = `Gmail (${em.fromName})`;
  currentAttachmentName = em.attachmentName || `${(em.extracted.blNumber?.val || 'email')}.pdf`;
  clearFieldDiffs();
  renderEmailList();
  renderEmailViewer(em);
  runAnimatedFill(em.extracted, em.waAlert);
}

// =========================================================================
// 5. ANIMATED EXTRACTION & FORM POPULATION
// =========================================================================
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
    pill.textContent = `↻ Updated (${d.time || 'now'}): ${d.oldVal || '(empty)'} → ${d.newVal}`;
    wrap.appendChild(pill);
  });
}

function clearFormState() {
  forceSubmitConfirm = false;
  activeLiveJobId = null;
  clearFieldDiffs();
  FIELD_IDS.forEach(fid => {
    const el = $('f-' + fid);
    if (el) el.value = '';
    const wrap = document.querySelector(`.field[data-field="${fid}"]`);
    if (wrap) wrap.classList.remove('autofilled', 'needs-review');
    const conf = $('conf-' + fid);
    if (conf) { conf.textContent = ''; conf.className = 'conf-tag'; }
  });
  ['hint-containerNo', 'hint-postalCode', 'hint-timeSlot'].forEach(id => {
    const h = $(id);
    if (h) { h.textContent = ''; h.className = 'field-hint'; }
  });
  activeFlags.clear();
  renderFlags();
  $('draftBadge').textContent = 'Empty';
  $('draftBadge').className = 'badge badge-slate';
  $('formStatusBanner').className = 'status-banner idle';
  $('formStatusText').textContent = 'Form cleared. Select an email, drop a PDF, or paste a booking on the left.';
  $('formConfidenceSummary').textContent = '';
  $('driveArchivePath').textContent = '/Drive/DO-Archive/2026-12/pending.pdf';
}

function renderFlags() {
  document.querySelectorAll('.flag-pill').forEach(pill => {
    pill.classList.toggle('active', activeFlags.has(pill.dataset.flag));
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

function runAnimatedFill(data, waAlert) {
  forceSubmitConfirm = false;
  setPipelineStep(2);
  const prog = $('extractProgress');
  const progText = $('extractProgressText');
  prog.classList.add('show');
  progText.textContent = 'Parsing email body & PDF attachment...';

  setTimeout(() => {
    progText.textContent = 'Running ISO 6346 container check-digit & SG 6-digit postal validation...';
  }, 320);

  setTimeout(() => {
    prog.classList.remove('show');
    populateForm(data);
    setPipelineStep(3);
    if (waAlert) showWhatsAppToast(waAlert);
  }, 720);
}

function populateForm(data) {
  FIELD_IDS.forEach(fid => {
    const item = data[fid] || { val: '', conf: 0 };
    const el = $('f-' + fid);
    const wrap = document.querySelector(`.field[data-field="${fid}"]`);
    const confEl = $('conf-' + fid);
    if (!el || !wrap) return;

    el.value = item.val || '';
    wrap.classList.remove('autofilled', 'needs-review');

    const isReview = Boolean(item.review) || (item.conf > 0 && item.conf < 80);
    if (isReview) {
      wrap.classList.add('needs-review');
      if (confEl) {
        confEl.textContent = item.val ? `${item.conf}% Check` : 'Missing';
        confEl.className = 'conf-tag conf-low';
      }
    } else if (item.val) {
      wrap.classList.add('autofilled');
      if (confEl) {
        confEl.textContent = `${item.conf || 95}%`;
        confEl.className = item.conf >= 95 ? 'conf-tag conf-high' : 'conf-tag conf-med';
      }
    } else if (confEl) {
      confEl.textContent = '';
      confEl.className = 'conf-tag';
    }
  });

  if (data.timeSlot && data.timeSlot.note) {
    $('hint-timeSlot').textContent = '⚠ ' + data.timeSlot.note;
    $('hint-timeSlot').className = 'field-hint hint-warn';
  } else {
    $('hint-timeSlot').textContent = '';
  }

  activeFlags = new Set(data.flags || []);
  renderFlags();
  runLiveValidators();

  const bl = ($('f-blNumber').value || 'JOB').replace(/[^A-Za-z0-9_-]/g, '');
  const cleanAtt = currentAttachmentName.endsWith('.pdf') ? currentAttachmentName : `${bl}.pdf`;
  $('driveArchivePath').textContent = `/Drive/DO-Archive/2026-12/${cleanAtt}`;

  updateFormStatusBanner();
  $('tmsPanel').classList.remove('flash-ring');
  void $('tmsPanel').offsetWidth;
  $('tmsPanel').classList.add('flash-ring');
}

function runLiveValidators() {
  const cVal = $('f-containerNo').value.trim().toUpperCase();
  const cRes = validateContainerNo(cVal);
  const cWrap = document.querySelector('.field[data-field="containerNo"]');
  const cHint = $('hint-containerNo');
  const cConf = $('conf-containerNo');

  if (cRes.state === 'valid') {
    cHint.innerHTML = cRes.msg;
    cHint.className = 'field-hint hint-ok';
    cWrap.classList.remove('needs-review');
    cWrap.classList.add('autofilled');
    cConf.textContent = 'ISO OK';
    cConf.className = 'conf-tag conf-high';
  } else if (cRes.state === 'mismatch') {
    cHint.innerHTML = `${cRes.msg} <button type="button" id="btnAutoFixIso" style="margin-left:4px;padding:1px 6px;font-size:10.5px;border-radius:4px;border:1px solid #d97706;background:#fef3c7;color:#92400e;cursor:pointer;font-weight:700;">Fix → ${cRes.fixedCode}</button>`;
    cHint.className = 'field-hint hint-err';
    cWrap.classList.remove('autofilled');
    cWrap.classList.add('needs-review');
    cConf.textContent = 'ISO Fail';
    cConf.className = 'conf-tag conf-low';
    const fixBtn = $('btnAutoFixIso');
    if (fixBtn) {
      fixBtn.addEventListener('click', () => {
        $('f-containerNo').value = cRes.fixedCode;
        runLiveValidators();
        updateFormStatusBanner();
      });
    }
  } else if (cRes.state === 'invalid') {
    cHint.textContent = cRes.msg;
    cHint.className = 'field-hint hint-err';
    cWrap.classList.add('needs-review');
  } else {
    cHint.textContent = '';
  }

  const pVal = $('f-postalCode').value.trim();
  const pHint = $('hint-postalCode');
  const pWrap = document.querySelector('.field[data-field="postalCode"]');
  if (!pVal) {
    pHint.textContent = '';
  } else if (/^\d{6}$/.test(pVal)) {
    pHint.textContent = '✓ Valid SG 6-digit postal';
    pHint.className = 'field-hint hint-ok';
    pWrap.classList.remove('needs-review');
  } else {
    pHint.textContent = '⚠ SG postal should be 6 digits';
    pHint.className = 'field-hint hint-warn';
    pWrap.classList.add('needs-review');
  }

  const tVal = $('f-timeSlot').value.trim();
  const tWrap = document.querySelector('.field[data-field="timeSlot"]');
  if (tVal && tWrap.classList.contains('needs-review')) {
    tWrap.classList.remove('needs-review');
    tWrap.classList.add('autofilled');
    $('conf-timeSlot').textContent = 'Verified';
    $('conf-timeSlot').className = 'conf-tag conf-high';
    $('hint-timeSlot').textContent = '✓ Confirmed by ops';
    $('hint-timeSlot').className = 'field-hint hint-ok';
  }
}

function updateFormStatusBanner() {
  const flagged = document.querySelectorAll('#jobForm .field.needs-review');
  const banner = $('formStatusBanner');
  const badge = $('draftBadge');
  const hasAnyValue = FIELD_IDS.some(id => $('f-' + id).value.trim() !== '');

  if (!hasAnyValue) {
    banner.className = 'status-banner idle';
    $('formStatusText').textContent = 'Select an email, drop a PDF, or paste a booking message on the left to auto-fill.';
    $('formConfidenceSummary').textContent = '';
    badge.textContent = 'Ready';
    badge.className = 'badge badge-slate';
    return;
  }

  if (flagged.length > 0) {
    banner.className = 'status-banner warn';
    $('formStatusText').innerHTML = `<strong>⚠️ ${flagged.length} field(s) need ops verification</strong> (highlighted in amber). Auto-submit paused for safety.`;
    $('formConfidenceSummary').innerHTML = `<span class="badge badge-amber">Review Needed</span>`;
    badge.textContent = 'Draft · Check Amber';
    badge.className = 'badge badge-amber';
  } else {
    banner.className = 'status-banner ok';
    $('formStatusText').innerHTML = `<strong>✅ High-confidence extraction</strong> — ISO check-digit &amp; SG postal verified. Ready for 1-click approve.`;
    $('formConfidenceSummary').innerHTML = `<span class="badge badge-green">All Clear</span>`;
    badge.textContent = 'Draft · Ready';
    badge.className = 'badge badge-green';
  }
}

FIELD_IDS.forEach(fid => {
  const el = $('f-' + fid);
  const wrap = document.querySelector(`.field[data-field="${fid}"]`);
  if (!el || !wrap) return;

  el.addEventListener('input', () => {
    forceSubmitConfirm = false;
    if (el.value.trim() && wrap.classList.contains('needs-review') && fid !== 'containerNo' && fid !== 'postalCode') {
      wrap.classList.remove('needs-review');
      wrap.classList.add('autofilled');
      const c = $('conf-' + fid);
      if (c) { c.textContent = 'Edited'; c.className = 'conf-tag conf-high'; }
    }
    runLiveValidators();
    updateFormStatusBanner();
  });

  wrap.addEventListener('mouseenter', () => {
    document.querySelectorAll(`#emailViewer mark[data-field="${fid}"]`).forEach(m => {
      m.classList.add('pulse-highlight');
    });
  });
  wrap.addEventListener('mouseleave', () => {
    document.querySelectorAll(`#emailViewer mark[data-field="${fid}"]`).forEach(m => {
      m.classList.remove('pulse-highlight');
    });
  });
});

async function handleUploadedFile(file) {
  if (!file) return;
  const statusArea = $('pdfStatusArea');
  statusArea.innerHTML = '';
  activeLiveJobId = null;
  clearFieldDiffs();
  currentAttachmentName = file.name;
  activeSourceLabel = `Uploaded File (${file.name})`;

  let extractedText = '';
  let method = 'Plain Text Reader';

  if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
    const res = await extractTextFromPdfFile(file);
    extractedText = res.text;
    method = res.method;
  } else {
    extractedText = await file.text();
  }

  if (!extractedText || extractedText.length < 15) {
    $('pdfRawPreviewWrap').style.display = 'none';
    statusArea.innerHTML = `
      <div class="ocr-fallback-banner">
        <strong>📷 Scanned / Image-Only PDF Detected (${file.name})</strong><br/>
        This PDF has no selectable text layer. In production, <strong>Vision OCR (Gemini / Document AI)</strong> reads scanned Delivery Orders and WhatsApp photos directly.
        <div style="margin-top:8px;">
          <button class="btn btn-amber btn-sm" id="btnSimOcr" type="button">✨ Simulate Vision OCR Extraction</button>
        </div>
      </div>
    `;
    $('btnSimOcr').addEventListener('click', () => {
      const simText = getSamplePdfText();
      $('pdfFileName').textContent = file.name + ' (Simulated Vision OCR)';
      $('pdfMethodBadge').textContent = 'Vision OCR Sim';
      $('pdfRawPreview').textContent = simText;
      $('pdfRawPreviewWrap').style.display = 'block';
      const parsed = parseSgTruckingText(simText);
      runAnimatedFill(parsed, {
        title: '📷 Vision OCR Extraction Complete',
        text: `Scanned PDF "${file.name}" parsed.\nContainer ${parsed.containerNo.val} (${parsed.sizeType.val}) → S${parsed.postalCode.val}`,
        focusField: null
      });
    });
    return;
  }

  $('pdfFileName').textContent = file.name;
  $('pdfMethodBadge').textContent = method;
  $('pdfRawPreview').textContent = extractedText;
  $('pdfRawPreviewWrap').style.display = 'block';

  const parsed = parseSgTruckingText(extractedText);
  const reviewNeeded = Object.values(parsed).some(v => v && v.review);
  runAnimatedFill(parsed, {
    title: reviewNeeded ? '⚠️ PDF Parsed — Quick Check Needed' : '📄 PDF Extracted & Auto-Filled',
    text: `File: ${file.name}\nContainer: ${parsed.containerNo.val || 'Not found'} (${parsed.sizeType.val || '?'})\nPostal: ${parsed.postalCode.val || 'Check'} · Depot: ${parsed.depot.val || 'Check'}`,
    focusField: reviewNeeded ? 'containerNo' : null
  });
}

// Drag & Drop Listeners
const dz = $('dropzone');
const fi = $('fileInput');
$('btnBrowseFile').addEventListener('click', (e) => { e.stopPropagation(); fi.click(); });
dz.addEventListener('click', () => fi.click());
fi.addEventListener('change', (e) => { if (e.target.files[0]) handleUploadedFile(e.target.files[0]); });

['dragenter', 'dragover'].forEach(ev => {
  dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('dragover'); });
});
['dragleave', 'drop'].forEach(ev => {
  dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('dragover'); });
});
dz.addEventListener('drop', (e) => {
  const f = e.dataTransfer.files[0];
  if (f) handleUploadedFile(f);
});

function getSamplePdfText() {
  return `EVERBRIGHT FREIGHT LOGISTICS PTE LTD
CONTAINER DELIVERY ORDER / HAULAGE INSTRUCTION
DO Reference: DO-SG-2026-88412        Date: 06 Dec 2026
Job Type: Import Laden (FCL)
Customer / Forwarder: Everbright Freight Logistics Pte Ltd
B/L No: EGLV1426904812
Vessel / Voyage: EVER APEX / 0418W
Container No: EMCU6120989
Size / Type: 40HC
Seal No: EM8829410
Gross Weight: 21,450 kg
Pickup Terminal: PSA Tuas Mega Port (T1)
Delivery Address: 22 Pioneer Crescent, #02-05 West Park BizCentral, Singapore 628556
Requested Delivery Date: 08 Dec 2026
Requested Time Slot: 10:00 - 12:00
Empty Return Depot: Eng Kong Container Depot (Tuas)
Remarks: Live unstuffing (2 hrs free time). Call Warehouse PIC Mr Tan (+65 9812 4430) 30 mins prior.`;
}

function buildMinimalPdfBlob(lines) {
  const esc = s => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  let y = 770;
  const cmds = ['BT'];
  lines.forEach((line, idx) => {
    const font = idx < 2 ? 'F2' : 'F1';
    const size = idx === 0 ? 14 : (idx === 1 ? 12 : 10);
    cmds.push(`/${font} ${size} Tf`);
    cmds.push(`1 0 0 1 50 ${y} Tm`);
    cmds.push(`(${esc(line)}) Tj`);
    y -= (idx < 2 ? 22 : 18);
  });
  cmds.push('ET');
  const stream = cmds.join('\n') + '\n';
  const objs = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach(o => { offsets.push(pdf.length); pdf += o; });
  const xref = pdf.length;
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([pdf], { type: 'application/pdf' });
}

$('btnDownloadSamplePdf').addEventListener('click', (e) => {
  e.stopPropagation();
  const blob = buildMinimalPdfBlob(getSamplePdfText().split('\n'));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sample-sg-delivery-order.pdf';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('btnLoadSampleWA').addEventListener('click', () => {
  $('pasteInput').value = `Boss tmr 09:00 - 11:00 urgent 1x40HC CMAU8192049 import from PSA Pasir Panjang Terminal to 8 Benoi Sector Singapore 629843.
Customer: Straits Hardware Trading Pte Ltd
B/L: CMASG992014 | Vessel: CMA CGM THALASSA / 044E | Seal: CM77102
Gross weight 19,800 kg. Empty return Wing Seng Container Depot.
Remarks: Live unstuffing, driver call Ah Seng 9123 4567 at security post.`;
});
$('btnClearPaste').addEventListener('click', () => { $('pasteInput').value = ''; });
$('btnParsePaste').addEventListener('click', () => {
  const txt = $('pasteInput').value.trim();
  if (!txt) return;
  activeLiveJobId = null;
  clearFieldDiffs();
  activeSourceLabel = 'WhatsApp / Pasted Text';
  currentAttachmentName = 'whatsapp-booking-extract.pdf';
  const parsed = parseSgTruckingText(txt);
  runAnimatedFill(parsed, {
    title: '💬 WhatsApp Message Parsed',
    text: `Extracted ${parsed.containerNo.val || 'container'} (${parsed.sizeType.val || '?'}) → S${parsed.postalCode.val || '------'}\nReview draft in TMS form and click Approve.`,
    focusField: null
  });
});

// =========================================================================
// 7. SIMULATE INCOMING EMAIL, WHATSAPP TOAST & DISPATCH SUBMISSION
// =========================================================================
let waTimer = null;
function showWhatsAppToast(alert) {
  const toast = $('waToast');
  $('waTitle').textContent = alert.title;
  $('waMessage').innerHTML = alert.text.replace(/\n/g, '<br/>');
  const now = new Date();
  $('waTime').textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} ✓✓`;
  const actions = $('waActions');
  actions.innerHTML = '';
  if (alert.focusField) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-amber btn-sm';
    btn.textContent = '🔎 Jump to Flagged Field';
    btn.onclick = () => {
      const target = $('f-' + alert.focusField);
      if (target) {
        target.focus();
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      toast.classList.remove('show');
    };
    actions.appendChild(btn);
  }
  toast.classList.add('show');
  clearTimeout(waTimer);
  waTimer = setTimeout(() => toast.classList.remove('show'), 9500);
}

$('waClose').addEventListener('click', () => $('waToast').classList.remove('show'));

$('btnSimulateEmail').addEventListener('click', () => {
  switchTab('gmail');
  if (!simulatedAdded) {
    EMAIL_SCENARIOS.unshift(SIMULATED_INCOMING_EMAIL);
    simulatedAdded = true;
  }
  selectEmail('email-4');
});

$('btnClearForm').addEventListener('click', clearFormState);
$('btnReRun').addEventListener('click', () => {
  if (activeLiveJobId) selectLiveJob(activeLiveJobId, false);
  else if (activeEmailId) selectEmail(activeEmailId);
});
$('btnSaveDraft').addEventListener('click', () => {
  $('draftBadge').textContent = 'Draft Saved';
  $('draftBadge').className = 'badge badge-blue';
  showWhatsAppToast({
    title: '💾 Draft Saved in TMS',
    text: `Draft for ${$('f-containerNo').value || 'job'} saved. Ready for supervisor review.`,
    focusField: null
  });
});

function updateMetricsAndQueue() {
  $('statJobs').textContent = submittedJobs.length;
  const savedSec = submittedJobs.length * 195;
  const mins = Math.floor(savedSec / 60);
  const secs = savedSec % 60;
  $('statTime').textContent = `${mins}m ${String(secs).padStart(2, '0')}s`;
  $('queueCountBadge').textContent = `${submittedJobs.length} Job${submittedJobs.length === 1 ? '' : 's'} Ready`;

  const tbody = $('queueBody');
  if (submittedJobs.length === 0) return;
  const flagLabels = {
    jiPass: '<span class="badge badge-amber">JI Pass</span>',
    dgCargo: '<span class="badge badge-red">DG</span>',
    reefer: '<span class="badge badge-blue">Reefer</span>',
    liveUnstuff: '<span class="badge badge-teal">Live</span>',
    overweight: '<span class="badge badge-amber">OOG/OW</span>'
  };
  tbody.innerHTML = submittedJobs.map(j => `
    <tr>
      <td class="mono-cell">${j.jobId}</td>
      <td>${j.jobType}</td>
      <td class="mono-cell">${j.containerNo} <span class="badge badge-slate">${j.sizeType}</span></td>
      <td><strong>${j.pickupLocation}</strong><br/><span style="color:var(--text-muted)">→ ${j.deliveryAddress} (S${j.postalCode})</span></td>
      <td>${j.requestedDate}<br/><span style="color:var(--text-subtle);font-size:11.5px;">${j.timeSlot}</span></td>
      <td>${j.flags.length ? j.flags.map(f => flagLabels[f] || '').join(' ') : '<span style="color:#94a3b8;">Standard</span>'}</td>
      <td style="font-size:11.5px;">
        <div>${j.source}</div>
        <div style="color:var(--brand-dark);font-family:var(--mono);font-size:10.5px;">📁 ${j.drivePath}</div>
      </td>
      <td><span class="badge badge-green">Ready for Prime Mover</span></td>
    </tr>
  `).join('');
}

$('btnSubmitJob').addEventListener('click', async () => {
  const cont = $('f-containerNo').value.trim().toUpperCase();
  if (!cont) {
    alert('Please load or enter a job first before approving.');
    return;
  }

  const flagged = document.querySelectorAll('#jobForm .field.needs-review');
  if (flagged.length > 0 && !forceSubmitConfirm) {
    forceSubmitConfirm = true;
    flagged[0].querySelector('input,select,textarea')?.focus();
    $('formStatusBanner').className = 'status-banner warn';
    $('formStatusText').innerHTML = `<strong>⚠️ Safety Check:</strong> ${flagged.length} amber field(s) still unresolved. Fix them above, or click <strong>Approve</strong> again to override.`;
    return;
  }

  let assignedJobCode = `LP-${2601 + submittedJobs.length}`;

  if (activeLiveJobId) {
    try {
      const fieldsPayload = {};
      FIELD_IDS.forEach(fid => {
        fieldsPayload[fid] = { val: $('f-' + fid).value.trim(), conf: 100 };
      });
      fieldsPayload.flags = Array.from(activeFlags);
      const res = await fetch(`${API_BASE}/api/live-jobs/${encodeURIComponent(activeLiveJobId)}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: fieldsPayload })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.job?.jobCode) assignedJobCode = data.job.jobCode;
        await pollLiveJobs(false);
      }
    } catch (err) {
      console.warn('Live dispatch sync error:', err);
    }
  }

  const job = {
    jobId: assignedJobCode,
    jobType: $('f-jobType').value || 'Import Laden',
    containerNo: cont,
    sizeType: $('f-sizeType').value || '40HC',
    pickupLocation: $('f-pickupLocation').value || 'PSA Port',
    deliveryAddress: $('f-deliveryAddress').value || 'SG Warehouse',
    postalCode: $('f-postalCode').value || '------',
    requestedDate: $('f-requestedDate').value || 'TBC',
    timeSlot: $('f-timeSlot').value || 'TBC',
    flags: Array.from(activeFlags),
    source: activeSourceLabel,
    drivePath: $('driveArchivePath').textContent
  };

  submittedJobs = submittedJobs.filter(j => j.jobId !== job.jobId);
  submittedJobs.unshift(job);
  if (activeEmailId) {
    const em = EMAIL_SCENARIOS.find(e => e.id === activeEmailId);
    if (em) em.processed = true;
    renderEmailList();
  }

  setPipelineStep(4);
  updateMetricsAndQueue();
  forceSubmitConfirm = false;
  clearFieldDiffs();

  $('draftBadge').textContent = `Dispatched · ${job.jobId}`;
  $('draftBadge').className = 'badge badge-green';
  $('formStatusBanner').className = 'status-banner ok';
  $('formStatusText').innerHTML = `<strong>🚀 Job ${job.jobId} pushed to Dispatch Queue!</strong> Source PDF auto-archived to Google Drive.`;

  showWhatsAppToast({
    title: `🚀 Dispatched: ${job.jobId}`,
    text: `${job.containerNo} (${job.sizeType}) queued for prime mover assignment.\nPDF archived to ${job.drivePath}`,
    focusField: null
  });
});

// =========================================================================
// 8. LIVE ZOHO MAIL POLLING, THREAD VIEWER, REPLY COMPOSER & SETUP MODAL
// =========================================================================
function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderLiveJobList() {
  const list = $('liveJobList');
  $('liveCount').textContent = liveJobs.length;
  if (liveJobs.length === 0) {
    list.innerHTML = '';
    return;
  }
  list.innerHTML = liveJobs.map(j => {
    const msgCount = (j.messages || []).length;
    const diffCount = Object.keys(j.diffs || {}).length;
    return `
      <div class="email-item ${j.id === activeLiveJobId ? 'active' : ''}" data-live-id="${j.id}">
        <div class="email-from">
          <span class="unread-dot" style="background:${j.status === 'dispatched' ? '#16a34a' : '#10b981'}"></span>
          <span>${escapeHtml(j.fromName)}</span>
          ${j.status === 'dispatched'
            ? `<span class="badge badge-green">✓ ${escapeHtml(j.jobCode || 'Dispatched')}</span>`
            : (diffCount > 0
                ? `<span class="badge badge-teal">↻ v${j.version} (${diffCount} updated)</span>`
                : `<span class="badge badge-blue">Live · ${msgCount} msg${msgCount === 1 ? '' : 's'}</span>`)}
        </div>
        <div class="email-time">${escapeHtml(j.timeDisplay)}</div>
        <div class="email-subject">${escapeHtml(j.subject)}</div>
        <div class="email-meta">
          <span>${escapeHtml(j.fromEmail)}</span>
          ${j.containerNo ? `<span>· <code>${escapeHtml(j.containerNo)}</code></span>` : ''}
        </div>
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
      <div class="live-empty-box">
        <div style="font-size:26px; margin-bottom:6px;">📡</div>
        <h4>Listening for Live Zoho Mail Webhooks…</h4>
        <p>Send a real email to your Zoho Mail (or reply to an existing thread) and this form will auto-fill and patch changed fields live with zero refresh.</p>
        <button class="btn btn-primary btn-sm" id="btnOpenZohoEmpty" type="button">⚡ Connect Zoho Mail (2-min setup)</button>
      </div>
    `;
    const b = $('btnOpenZohoEmpty');
    if (b) b.addEventListener('click', openZohoModal);
    return;
  }

  const msgs = job.messages || [];
  const logs = job.changeLog || [];

  viewer.innerHTML = `
    <div class="email-header-box" style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
      <div>
        <h3>${escapeHtml(job.subject)}</h3>
        <div class="email-kv"><strong>From:</strong> ${escapeHtml(job.fromName)} &lt;${escapeHtml(job.fromEmail)}&gt; · <strong>Version:</strong> v${job.version}</div>
      </div>
      <button class="btn btn-ghost btn-sm" id="btnDeleteLiveJob" type="button" title="Delete this test job from D1">🗑</button>
    </div>

    <div>
      ${msgs.map((m, idx) => `
        <div class="thread-msg ${idx === msgs.length - 1 ? 'latest' : ''}">
          <div class="thread-msg-head">
            <span><strong>#${idx + 1} ${escapeHtml(m.fromName)}</strong> <span class="badge badge-slate">${escapeHtml(m.channel || 'Zoho Mail')}</span></span>
            <span class="email-time">${escapeHtml(m.time)}</span>
          </div>
          <div class="thread-msg-body">${escapeHtml(m.body)}</div>
          ${(m.updatedFields && m.updatedFields.length) ? `
            <div class="thread-msg-tags">
              ${m.updatedFields.map(f => `<span class="badge badge-teal">${idx === 0 ? '+' : '↻'} ${escapeHtml(f)}</span>`).join('')}
            </div>
          ` : ''}
        </div>
      `).join('')}
    </div>

    <div class="reply-composer">
      <div style="font-size:11.5px; font-weight:700; color:var(--brand-dark); margin-bottom:5px;">
        💬 Test Live Follow-Up Reply (or reply directly in Zoho Mail)
      </div>
      <textarea id="liveReplyInput" placeholder="e.g. Sorry vessel delayed, push delivery to 09 Dec 14:00-16:00, seal SL994120, driver must have JI pass"></textarea>
      <div class="reply-composer-actions">
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
          <button class="btn btn-ghost btn-sm quick-reply-chip" type="button" data-text="Vessel delayed, push delivery to 09 Dec 2026, time slot 14:00 - 16:00">↻ Push Date/Slot</button>
          <button class="btn btn-ghost btn-sm quick-reply-chip" type="button" data-text="Confirmed Seal No: SL994120. Driver must have valid Jurong Island Pass & live unstuffing.">+ Seal &amp; JI Pass</button>
          <button class="btn btn-ghost btn-sm quick-reply-chip" type="button" data-text="Change empty return depot to Eng Kong Container Depot (Tuas).">↻ Change Depot</button>
        </div>
        <button class="btn btn-primary btn-sm" id="btnSendLiveReply" type="button">Send Reply → Patch Form</button>
      </div>
    </div>

    ${logs.length ? `
      <div class="changelog-box">
        <div style="font-weight:700; color:var(--navy); margin-bottom:4px;">🕒 Live Change Audit Log (${logs.length})</div>
        ${logs.slice(0, 8).map(l => `
          <div class="changelog-item">
            <span class="email-time">${escapeHtml(l.time)}</span> · <strong>${escapeHtml(l.sender)}</strong> (${escapeHtml(l.channel || 'Zoho')}): ${escapeHtml(l.summary)}
          </div>
        `).join('')}
      </div>
    ` : ''}
  `;

  viewer.querySelectorAll('.quick-reply-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      $('liveReplyInput').value = chip.dataset.text;
    });
  });

  const sendBtn = $('btnSendLiveReply');
  if (sendBtn) {
    sendBtn.addEventListener('click', async () => {
      const txt = $('liveReplyInput').value.trim();
      if (!txt) return;
      sendBtn.disabled = true;
      sendBtn.textContent = 'Patching…';
      try {
        const res = await fetch(`${API_BASE}/api/live-jobs/${encodeURIComponent(job.id)}/reply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ body: txt, channel: 'Live Follow-up' })
        });
        const data = await res.json();
        if (data.ok && data.job) {
          seenLiveVersions.set(data.job.id, data.job.version);
          await pollLiveJobs(false);
          selectLiveJob(data.job.id, true, data.changedFields);
        }
      } catch (e) {
        alert('Reply failed: ' + e.message);
      } finally {
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send Reply → Patch Form';
      }
    });
  }

  const delBtn = $('btnDeleteLiveJob');
  if (delBtn) {
    delBtn.addEventListener('click', async () => {
      if (!confirm('Delete this live job from D1?')) return;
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
}

function selectLiveJob(jobId, isLivePatch = false, changedFieldsOverride = null) {
  const job = liveJobs.find(j => j.id === jobId);
  if (!job) return;
  activeLiveJobId = job.id;
  activeEmailId = null;
  activeSourceLabel = `Live Zoho (${job.fromName})`;
  currentAttachmentName = `${(job.blNumber || job.containerNo || job.id)}.pdf`;

  renderLiveJobList();
  renderLiveThreadViewer(job);
  populateForm(job.fields || {});
  applyFieldDiffs(job.diffs || {});
  setPipelineStep(job.status === 'dispatched' ? 4 : 3);

  const changed = changedFieldsOverride || Object.keys(job.diffs || {});
  if (isLivePatch && changed.length > 0) {
    $('formStatusBanner').className = 'status-banner ok';
    $('formStatusText').innerHTML = `<strong>⚡ Live Thread Update (v${job.version})</strong> — patched ${changed.length} field(s): <code>${escapeHtml(changed.join(', '))}</code>`;
    showWhatsAppToast({
      title: `⚡ Live Update (v${job.version}): ${job.containerNo || job.subject}`,
      text: `Updated fields: ${changed.join(', ')}\n${Object.entries(job.diffs || {}).slice(0, 3).map(([k, d]) => `• ${k}: ${d.oldVal} → ${d.newVal}`).join('\n')}`,
      focusField: changed[0] === 'flags' ? null : changed[0]
    });
  } else if (isLivePatch) {
    showWhatsAppToast({
      title: `📩 Live Zoho Email Received`,
      text: `${job.fromName}: ${job.subject}\nAuto-filled into TMS form automatically.`,
      focusField: null
    });
  }
}

async function pollLiveJobs(triggerAutoSwitch = true) {
  try {
    const res = await fetch(`${API_BASE}/api/live-jobs`, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const incoming = data.jobs || [];

    const pill = $('liveSyncPill');
    pill.classList.remove('offline');
    $('liveSyncText').textContent = `Live Zoho Sync (${incoming.length})`;

    let freshlyChangedJob = null;
    let isBrandNew = false;

    for (const j of incoming) {
      const prevVer = seenLiveVersions.get(j.id);
      if (livePollInitialized && (prevVer === undefined || j.version > prevVer)) {
        freshlyChangedJob = j;
        isBrandNew = prevVer === undefined;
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
          containerNo: f.containerNo?.val || j.containerNo || 'TBC',
          sizeType: f.sizeType?.val || '40HC',
          pickupLocation: f.pickupLocation?.val || 'PSA Port',
          deliveryAddress: f.deliveryAddress?.val || 'SG Warehouse',
          postalCode: f.postalCode?.val || '------',
          requestedDate: f.requestedDate?.val || 'TBC',
          timeSlot: f.timeSlot?.val || 'TBC',
          flags: f.flags || [],
          source: `Live Zoho (${j.fromName})`,
          drivePath: `/Drive/DO-Archive/2026-12/${j.blNumber || j.id}.pdf`
        });
      }
    }
    updateMetricsAndQueue();

    if (!livePollInitialized) {
      livePollInitialized = true;
      if (liveJobs.length > 0) {
        renderLiveThreadViewer(liveJobs[0]);
      }
      return;
    }

    if (triggerAutoSwitch && freshlyChangedJob) {
      switchTab('live');
      selectLiveJob(freshlyChangedJob.id, true);
      if (isBrandNew) {
        $('formStatusBanner').className = 'status-banner ok';
        $('formStatusText').innerHTML = `<strong>🟢 Live Zoho Email Arrived!</strong> Auto-filled directly from <strong>${escapeHtml(freshlyChangedJob.fromName)}</strong>.`;
      }
    } else if (activeLiveJobId) {
      const active = liveJobs.find(j => j.id === activeLiveJobId);
      if (active) renderLiveThreadViewer(active);
    }
  } catch (err) {
    const pill = $('liveSyncPill');
    pill.classList.add('offline');
    $('liveSyncText').textContent = 'Live Sync Offline';
  }
}

function openZohoModal() { $('zohoModal').classList.add('open'); }
function closeZohoModal() { $('zohoModal').classList.remove('open'); }

['btnOpenZohoModal', 'btnOpenZohoModal2', 'btnOpenZohoModal3'].forEach(id => {
  const b = $(id);
  if (b) b.addEventListener('click', openZohoModal);
});
$('btnCloseZohoModal').addEventListener('click', closeZohoModal);
$('zohoModal').addEventListener('click', (e) => { if (e.target === $('zohoModal')) closeZohoModal(); });
$('btnRefreshLive').addEventListener('click', () => pollLiveJobs(true));

$('zohoTokenInput').addEventListener('input', () => {
  const tok = $('zohoTokenInput').value.trim() || 'YOUR_TOKEN';
  const fullUrl = `https://sg-haulage-autofill-mockup.poinapot.workers.dev/api/zoho-webhook?token=${tok}`;
  $('webhookEndpointDisplay').textContent = fullUrl;
  $('delugeSnippet').textContent = `if (subject.containsIgnoreCase("TMS-NEW-JO"))
{
  response = invokeurl
  [
    url: "${fullUrl}"
    type: POST
    parameters: {
      "from": fromAddress,
      "subject": subject,
      "body": content,
      "threadId": messageId
    }
  ];
}`;
});

$('btnCopyWebhook').addEventListener('click', () => {
  navigator.clipboard?.writeText($('webhookEndpointDisplay').textContent);
  $('btnCopyWebhook').textContent = 'Copied ✓';
  setTimeout(() => { $('btnCopyWebhook').textContent = 'Copy'; }, 1500);
});

$('btnTestWebhookPush').addEventListener('click', async () => {
  const tok = $('zohoTokenInput').value.trim();
  const statusEl = $('testPushStatus');
  if (!tok) {
    statusEl.innerHTML = '<span style="color:var(--amber);">Paste your webhook token above first.</span>';
    return;
  }
  statusEl.textContent = 'Sending real webhook POST to Cloudflare Worker + D1…';
  try {
    const res = await fetch(`${API_BASE}/api/zoho-webhook?token=${encodeURIComponent(tok)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Pacific Freight SG <ops@pacificfreight.com.sg>',
        subject: '[TMS-NEW-JO] Import 40HC MSCU4829104 Tuas Port',
        body: 'Hi Ops, Import Laden 1x40HC MSCU4829104, B/L MEDUSG998811, Vessel MSC GULSUN / 418E, Gross Weight 21,500 kg. Pickup PSA Tuas Mega Port (T1), Deliver to 15 Tuas South Ave 3, Singapore 637363. Date: 08 Dec 2026. Time Slot: TBC. Empty return Cogent Depot.',
        channel: 'Zoho Mail'
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
    statusEl.innerHTML = `<span style="color:var(--green); font-weight:600;">✅ Webhook accepted (${data.mode}, ${data.job.id})! Switching to Live Zoho tab…</span>`;
    setTimeout(() => {
      closeZohoModal();
      pollLiveJobs(true);
    }, 500);
  } catch (err) {
    statusEl.innerHTML = `<span style="color:var(--red);">❌ ${escapeHtml(err.message)}</span>`;
  }
});

// =========================================================================
// 9. INIT: LOAD DEMO EMAIL 1 + START LIVE ZOHO POLLING
// =========================================================================
renderEmailList();
selectEmail('email-1');
pollLiveJobs(false);
setInterval(() => pollLiveJobs(true), 2500);
