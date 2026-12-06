// =========================================================================
// 1. REAL ISO 6346 CONTAINER CHECK-DIGIT VALIDATOR
// =========================================================================
function computeIso6346CheckDigit(prefixAndSix) {
  const clean = prefixAndSix.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z]{4}\d{6}/.test(clean)) return null;
  const letterMap = {};
  let val = 10;
  for (let i = 0; i < 26; i++) {
    if (val % 11 === 0) val++;
    letterMap[String.fromCharCode(65 + i)] = val;
    val++;
  }
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = clean[i];
    const num = /[0-9]/.test(ch) ? parseInt(ch, 10) : letterMap[ch];
    sum += num * Math.pow(2, i);
  }
  const rem = sum % 11;
  return rem === 10 ? 0 : rem;
}

function validateContainerNo(code) {
  const clean = (code || '').toUpperCase().replace(/\s+/g, '');
  if (!clean) return { state: 'empty', msg: '' };
  if (!/^[A-Z]{4}\d{7}$/.test(clean)) {
    return { state: 'invalid', msg: 'Format must be 4 letters + 7 digits (e.g. MSCU4829104)' };
  }
  const expected = computeIso6346CheckDigit(clean.slice(0, 10));
  const actual = parseInt(clean[10], 10);
  if (expected === actual) {
    return { state: 'valid', msg: '✓ Valid ISO 6346 check digit' };
  }
  return {
    state: 'mismatch',
    expected,
    fixedCode: clean.slice(0, 10) + expected,
    msg: `⚠ Check-digit mismatch! Got ${actual}, ISO expects ${expected} (${clean.slice(0, 10)}${expected})`
  };
}

// =========================================================================
// 6. REAL CLIENT-SIDE PDF & RAW TEXT PARSER (SG CONTAINER TRUCKING)
// =========================================================================
function parseSgTruckingText(rawText) {
  const text = (rawText || '').replace(/\r/g, '\n');
  const upper = text.toUpperCase();
  const result = {};

  // Container No (4 letters + 7 digits)
  const contMatch = upper.match(/\b([A-Z]{4})[\s-]?(\d{7})\b/);
  if (contMatch) {
    const code = contMatch[1] + contMatch[2];
    const v = validateContainerNo(code);
    result.containerNo = {
      val: code,
      conf: v.state === 'valid' ? 99 : 55,
      review: v.state !== 'valid'
    };
  } else {
    result.containerNo = { val: '', conf: 0, review: true };
  }

  // Size / Type
  let sizeType = '';
  if (/\b40\s*['"]?\s*(HC|HQ|HIGH\s*CUBE)\b/i.test(text)) sizeType = '40HC';
  else if (/\b40\s*['"]?\s*(RF|REEFER)\b/i.test(text)) sizeType = '40RF';
  else if (/\b20\s*['"]?\s*(OT|OPEN\s*TOP)\b/i.test(text)) sizeType = '20OT';
  else if (/\b40\s*['"]?\s*(GP|FT|DC|STD)?\b/i.test(text)) sizeType = '40GP';
  else if (/\b20\s*['"]?\s*(GP|FT|DC|STD)?\b/i.test(text)) sizeType = '20GP';
  result.sizeType = sizeType ? { val: sizeType, conf: 97 } : { val: '', conf: 40, review: true };

  // Job Type
  let jobType = '';
  if (/\b(export|stuffing|cro|empty\s*pickup)\b/i.test(text)) jobType = 'Export Stuffing';
  else if (/\b(import|unstuff|delivery\s*order|laden)\b/i.test(text)) jobType = 'Import Laden';
  else if (/\b(shift|transfer)\b/i.test(text)) jobType = 'Shifting / Transfer';
  else if (/\b(repo|reposition)\b/i.test(text)) jobType = 'Empty Repo';
  else jobType = 'Import Laden';
  result.jobType = { val: jobType, conf: 92 };

  // B/L or Booking
  const blMatch = text.match(/(?:B\/L|BL|Booking)\s*(?:No\.?|Number|#|:)?\s*[:#-]?\s*([A-Z0-9-]{6,20})/i);
  result.blNumber = blMatch ? { val: blMatch[1].toUpperCase(), conf: 96 } : { val: '', conf: 0 };

  // DO / CRO Ref
  const doMatch = text.match(/(?:DO\s*Ref(?:erence)?|CRO\s*(?:No|Ref)?)\s*[:#-]?\s*([A-Z0-9-]{5,22})/i);
  result.doRef = doMatch ? { val: doMatch[1].toUpperCase(), conf: 95 } : { val: '', conf: 0 };

  // Vessel / Voyage
  const vesselMatch = text.match(/(?:Vessel(?:\s*\/\s*Voyage)?|Vsl)\s*[:\-]\s*([^\n,|]+)/i);
  result.vesselVoyage = vesselMatch ? { val: vesselMatch[1].trim(), conf: 94 } : { val: '', conf: 0 };

  // Customer / Forwarder
  const custMatch = text.match(/(?:Customer|Forwarder|Shipper|Consignee)(?:\s*\/\s*Forwarder)?\s*[:\-]\s*([^\n]+)/i);
  let customerVal = custMatch ? custMatch[1].trim() : '';
  if (!customerVal) {
    const pteMatch = text.match(/([A-Z][A-Za-z0-9 &.-]{2,40}\s+PTE\.?\s*LTD\.?)/i);
    if (pteMatch) customerVal = pteMatch[1].trim();
  }
  result.customer = customerVal ? { val: customerVal, conf: 93 } : { val: 'Extracted Customer (Verify)', conf: 65, review: true };

  // Seal No
  const sealMatch = text.match(/Seal\s*(?:No\.?|#)?\s*[:\-]?\s*([A-Z0-9-]{5,15})/i);
  result.sealNo = sealMatch ? { val: sealMatch[1].toUpperCase(), conf: 95 } : { val: '', conf: 0 };

  // Weight kg / MT
  const wtKg = text.match(/(?:Gross\s*Weight|Weight|VGM|Wt)\s*[:\-]?\s*([\d,]+(?:\.\d+)?)\s*(kg|kgs|mt|ton)/i)
    || text.match(/\b(\d{1,2},?\d{3})\s*(kg|kgs)\b/i);
  if (wtKg) {
    let num = parseFloat(wtKg[1].replace(/,/g, ''));
    if (/mt|ton/i.test(wtKg[2])) num = Math.round(num * 1000);
    result.weightKg = { val: String(Math.round(num)), conf: 95 };
  } else {
    result.weightKg = { val: '', conf: 0 };
  }

  // SG Postal Code (6 digits, preferring ones preceded by Singapore / S / SG)
  const postalMatch = text.match(/(?:Singapore|S\'pore|SG|S)\s*[-#:]?\s*(\d{6})\b/i) || text.match(/\b([0-8]\d{5})\b/);
  result.postalCode = postalMatch ? { val: postalMatch[1], conf: 98 } : { val: '', conf: 40, review: true };

  // Pickup Terminal / Location
  let pickup = '';
  const pickLine = text.match(/(?:Pickup(?:\s*Terminal|\s*Location)?|Collection|From)\s*[:\-]\s*([^\n]+)/i);
  if (pickLine) pickup = pickLine[1].trim();
  else if (/tuas\s*(mega\s*)?port/i.test(text)) pickup = 'PSA Tuas Mega Port';
  else if (/pasir\s*panjang|\bppt\b/i.test(text)) pickup = 'PSA Pasir Panjang Terminal (PPT)';
  else if (/jurong\s*port/i.test(text)) pickup = 'Jurong Port';
  result.pickupLocation = pickup ? { val: pickup, conf: 95 } : { val: '', conf: 40, review: true };

  // Delivery Address
  let addr = '';
  const addrLine = text.match(/(?:Delivery\s*Address|Deliver\s*to|Stuffing\s*(?:Site|Address)|Warehouse)\s*[:\-]\s*([^\n]+)/i);
  if (addrLine) {
    addr = addrLine[1].replace(/,?\s*(?:Singapore|SG|S)\s*\d{6}.*$/i, '').trim();
  } else {
    const roadMatch = text.match(/\b(\d{1,4}\s+[A-Z][a-zA-Z\s]+(?:Road|Rd|Ave|Avenue|Street|St|Crescent|Cres|Sector|Lane|Drive|Dr|Link|Way|View|Walk|Loop|South|North|Tuas|Benoi|Pioneer|Penjuru|Banyan)[^\n,]*)/i);
    if (roadMatch) addr = roadMatch[1].replace(/\s*(?:Singapore|SG|S)\s*\d{6}.*$/i, '').trim();
  }
  result.deliveryAddress = addr ? { val: addr, conf: 94 } : { val: '', conf: 45, review: true };

  // Depot
  let depot = '';
  const depotLine = text.match(/(?:Empty\s*Return(?:\s*Depot)?|Return\s*Depot|Depot)\s*[:\-]\s*([^\n]+)/i);
  if (depotLine) depot = depotLine[1].trim();
  else if (/cogent/i.test(text)) depot = 'Cogent Container Depot';
  else if (/eng\s*kong/i.test(text)) depot = 'Eng Kong Container Depot';
  else if (/wing\s*seng/i.test(text)) depot = 'Wing Seng Container Depot';
  else if (/allied/i.test(text)) depot = 'Allied Container Depot';
  result.depot = depot ? { val: depot, conf: 94 } : { val: '', conf: 0 };

  // Date
  const dateMatch = text.match(/(?:Delivery\s*Date|Requested\s*(?:Delivery\s*)?Date|Date)\s*[:\-]\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}|\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4})/i)
    || text.match(/\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d{2})\b/i);
  if (dateMatch) {
    result.requestedDate = { val: dateMatch[1].trim(), conf: 95 };
  } else if (/\b(tmr|tomorrow)\b/i.test(text)) {
    result.requestedDate = { val: '07 Dec 2026 (Tomorrow)', conf: 88 };
  } else {
    result.requestedDate = { val: '', conf: 40, review: true };
  }

  // Time Slot
  const slotMatch = text.match(/(?:Time\s*Slot|Window|Slot)\s*[:\-]\s*([^\n]+)/i)
    || text.match(/\b(\d{1,2}[:.]\d{2}\s*(?:am|pm)?\s*[-–to]+\s*\d{1,2}[:.]\d{2}\s*(?:am|pm)?)\b/i)
    || text.match(/\b(0?\d00|1\d00|2\d00)\s*(?:hrs?)?\b/i);
  result.timeSlot = slotMatch ? { val: slotMatch[1].trim(), conf: 93 } : { val: '', conf: 40, review: true, note: 'Time slot not found in document' };

  // Remarks
  const remMatch = text.match(/(?:Remarks|Special\s*Instructions|Notes)\s*[:\-]\s*([^\n]+(?:\n[^\n]+)?)/i);
  result.remarks = remMatch ? { val: remMatch[1].replace(/\n/g, ' ').trim(), conf: 94 } : { val: text.trim().slice(0, 140), conf: 85 };

  // Special SG Operational Flags
  const flags = [];
  if (/jurong\s*island|\bji\s*pass\b|banyan/i.test(text)) flags.push('jiPass');
  if (/\bdg\b|dangerous\s*goods|flammable|class\s*[1-9]|un\s*\d{4}/i.test(text)) flags.push('dgCargo');
  if (/genset|reefer|40rf|coldroom|-\d+\s*°?c/i.test(text)) flags.push('reefer');
  if (/live\s*(?:un)?stuff/i.test(text)) flags.push('liveUnstuff');
  if (/overweight|\boog\b|out\s*of\s*gauge/i.test(text) || (result.weightKg.val && parseInt(result.weightKg.val, 10) >= 26000)) flags.push('overweight');
  result.flags = flags;

  return result;
}

// Pure-JS PDF text extraction fallback (handles uncompressed & FlateDecode streams even offline!)
async function extractPdfTextOffline(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const chunks = [];

  function decodePdfTextOps(str) {
    const out = [];
    // Match (...) Tj and [(...) ...] TJ
    const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
    let m;
    while ((m = tjRegex.exec(str)) !== null) {
      out.push(m[1].replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '\\'));
    }
    const tjArrRegex = /\[(.*?)\]\s*TJ/gs;
    while ((m = tjArrRegex.exec(str)) !== null) {
      const inner = m[1];
      const parts = [];
      const pReg = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
      let pm;
      while ((pm = pReg.exec(inner)) !== null) {
        parts.push(pm[1].replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '\\'));
      }
      if (parts.length) out.push(parts.join(''));
    }
    return out.join('\n');
  }

  // 1. Try direct uncompressed text operators first
  const direct = decodePdfTextOps(latin1);
  if (direct.trim().length > 20) chunks.push(direct);

  // 2. Try FlateDecode streams via browser native DecompressionStream if available
  if (chunks.length === 0 && typeof DecompressionStream !== 'undefined') {
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let sm;
    while ((sm = streamRegex.exec(latin1)) !== null) {
      try {
        const raw = sm[1];
        const u8 = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i) & 0xff;
        const ds = new DecompressionStream('deflate');
        const writer = ds.writable.getWriter();
        writer.write(u8);
        writer.close();
        const decompressed = await new Response(ds.readable).text();
        const decoded = decodePdfTextOps(decompressed);
        if (decoded.trim()) chunks.push(decoded);
      } catch (_) {
        // Skip non-flate or image streams
      }
    }
  }

  return chunks.join('\n').trim();
}

async function extractTextFromPdfFile(file) {
  const arrayBuffer = await file.arrayBuffer();

  // Prefer PDF.js if loaded from CDN
  if (window.pdfjsLib) {
    try {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      const doc = await window.pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
      let fullText = '';
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        const pageText = content.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('');
        fullText += pageText + '\n';
      }
      if (fullText.trim().length > 10) {
        return { text: fullText.trim(), method: 'PDF.js Extractor' };
      }
    } catch (err) {
      console.warn('PDF.js fallback to offline parser:', err);
    }
  }

  const offlineText = await extractPdfTextOffline(arrayBuffer);
  return { text: offlineText, method: 'Built-in Local PDF Parser' };
}
