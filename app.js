// =========================================================================
// 3. STATE & DOM HELPERS
// =========================================================================
let activeEmailId = null;
let activeSourceLabel = 'Gmail';
let currentAttachmentName = 'pending.pdf';
let submittedJobs = [];
let forceSubmitConfirm = false;
let simulatedAdded = false;
let activeFlags = new Set();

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
  const labels = { gmail: 'Gmail Auto-Watch', pdf: 'PDF / File Dropzone', paste: 'WhatsApp / Raw Text' };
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

  // Clicking any <mark> focuses the corresponding form field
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
  em.unread = false;
  activeSourceLabel = `Gmail (${em.fromName})`;
  currentAttachmentName = em.attachmentName || `${(em.extracted.blNumber?.val || 'email')}.pdf`;
  renderEmailList();
  renderEmailViewer(em);
  runAnimatedFill(em.extracted, em.waAlert);
}

// =========================================================================
// 5. ANIMATED EXTRACTION & FORM POPULATION
// =========================================================================
function clearFormState() {
  forceSubmitConfirm = false;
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
  let reviewCount = 0;
  let filledCount = 0;

  FIELD_IDS.forEach(fid => {
    const item = data[fid] || { val: '', conf: 0 };
    const el = $('f-' + fid);
    const wrap = document.querySelector(`.field[data-field="${fid}"]`);
    const confEl = $('conf-' + fid);
    if (!el || !wrap) return;

    el.value = item.val || '';
    wrap.classList.remove('autofilled', 'needs-review');

    if (item.val) filledCount++;

    const isReview = Boolean(item.review) || (item.conf > 0 && item.conf < 80);
    if (isReview) {
      wrap.classList.add('needs-review');
      reviewCount++;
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

  // Special hints
  if (data.timeSlot && data.timeSlot.note) {
    $('hint-timeSlot').textContent = '⚠ ' + data.timeSlot.note;
    $('hint-timeSlot').className = 'field-hint hint-warn';
  } else {
    $('hint-timeSlot').textContent = '';
  }

  // Flags
  activeFlags = new Set(data.flags || []);
  renderFlags();

  // Run live validators (ISO container + postal)
  runLiveValidators();

  // Archive path preview
  const bl = ($('f-blNumber').value || 'JOB').replace(/[^A-Za-z0-9_-]/g, '');
  const cleanAtt = currentAttachmentName.endsWith('.pdf') ? currentAttachmentName : `${bl}.pdf`;
  $('driveArchivePath').textContent = `/Drive/DO-Archive/2026-12/${cleanAtt}`;

  updateFormStatusBanner();
  $('tmsPanel').classList.remove('flash-ring');
  void $('tmsPanel').offsetWidth;
  $('tmsPanel').classList.add('flash-ring');
}

function runLiveValidators() {
  // 1. ISO 6346 check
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

  // 2. SG Postal Code check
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

  // 3. Time slot cleared if user fills it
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

// Live validation & bidirectional hover highlighting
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

// Generate & Download a real valid sample SG DO PDF on the fly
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

// Paste Email / WhatsApp Tab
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
  if (activeEmailId) selectEmail(activeEmailId);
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
  const savedSec = submittedJobs.length * 195; // 3m 15s saved per job (3.5 min manual vs 15s review)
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

$('btnSubmitJob').addEventListener('click', () => {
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

  const job = {
    jobId: `LP-${2601 + submittedJobs.length}`,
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

  submittedJobs.unshift(job);
  if (activeEmailId) {
    const em = EMAIL_SCENARIOS.find(e => e.id === activeEmailId);
    if (em) em.processed = true;
    renderEmailList();
  }

  setPipelineStep(4);
  updateMetricsAndQueue();
  forceSubmitConfirm = false;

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
// 8. INIT: LOAD EMAIL 1 AUTOMATICALLY FOR INSTANT DEMO IMPACT
// =========================================================================
renderEmailList();
selectEmail('email-1');
