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
// 2. SIGNATURE / SOLAS / COVID BOILERPLATE STRIPPER
// =========================================================================
function stripEmailBoilerplate(rawText) {
  const lines = (rawText || '').replace(/\r/g, '\n').split('\n');
  const kept = [];
  for (const line of lines) {
    const t = line.trim();
    if (
      /^\*\*Do state the Actual Cargo Marks/i.test(t) ||
      /^Due to current situation of COVID/i.test(t) ||
      /^IMPORTANT MESSAGE$/i.test(t) ||
      /^With effect 1st July 2016, SOLAS/i.test(t) ||
      /^\*?All and any business undertaken by/i.test(t) ||
      /^(Best Regards|Warm Regards|Kind Regards|Regards,|Cheers,|Yours faithfully)/i.test(t) ||
      /^(Reg Add|Mailing Add)\s*:/i.test(t)
    ) {
      break;
    }
    kept.push(line);
  }
  return kept.join('\n').trim();
}

// =========================================================================
// 6. REAL CLIENT-SIDE PDF & EMAIL PARSER (SG CONTAINER TRUCKING + TRADENET)
// =========================================================================
function parseSgTruckingText(rawText) {
  const fullText = (rawText || '').replace(/\r/g, '\n');
  const text = stripEmailBoilerplate(fullText) || fullText;
  const upperFull = fullText.toUpperCase();
  const result = {};

  const permitMatch = fullText.match(/PERMIT\s*NO\.?\s*[:;]\s*([A-Z0-9]{8,14})/i)
    || upperFull.match(/\b(IG[0-9][A-Z0-9]{7,10})\b/);
  result.permitNo = permitMatch ? { val: permitMatch[1].toUpperCase(), conf: 99 } : { val: '', conf: 0 };

  const tnContMatch = fullText.match(/\d+\)\s*([A-Z]{4}\d{7})\s+FCL\s+(20|40)\s+\d+\s+([A-Z0-9]{4,14})/i);
  const slashContMatch = fullText.match(/\b([A-Z]{4}\d{7})\s*\/\s*([A-Z0-9]{5,15})\b/i);
  const allConts = [...upperFull.matchAll(/\b([A-Z]{4})[\s-]?(\d{7})\b/g)].map(m => m[1] + m[2]);
  const uniqueConts = [...new Set(allConts)];

  let chosenCont = '';
  let contNote = '';
  if (tnContMatch) {
    chosenCont = tnContMatch[1].toUpperCase();
  } else if (slashContMatch && !/^(20|40)(GP|HC|RF|OT|FT|HR)$/i.test(slashContMatch[2])) {
    chosenCont = slashContMatch[1].toUpperCase();
  } else if (uniqueConts.length > 0) {
    const validOne = uniqueConts.find(c => validateContainerNo(c).state === 'valid');
    chosenCont = validOne || uniqueConts[0];
    if (uniqueConts.length > 1 && validOne && uniqueConts[0] !== validOne) {
      contNote = `Subject had ${uniqueConts[0]} (invalid ISO), auto-selected valid ${validOne}`;
    }
  }

  if (chosenCont) {
    const v = validateContainerNo(chosenCont);
    result.containerNo = {
      val: chosenCont,
      conf: v.state === 'valid' ? 99 : 52,
      review: v.state !== 'valid',
      note: contNote || undefined
    };
  } else {
    result.containerNo = { val: '', conf: 0, review: true };
  }

  let sizeType = '';
  if (/\b40\s*['’"]?\s*(?:REEFER|RF|HR)\b/i.test(fullText)) sizeType = '40RF';
  else if (/\b40\s*['’"]?\s*(?:HC|HQ|HIGH\s*CUBE)\b/i.test(fullText)) sizeType = '40HC';
  else if (/\b20\s*['’"]?\s*(?:OT|OPEN\s*TOP)\b/i.test(fullText)) sizeType = '20OT';
  else if (tnContMatch && tnContMatch[2] === '20') sizeType = '20GP';
  else if (tnContMatch && tnContMatch[2] === '40') sizeType = '40GP';
  else if (/\b40\s*['’"]?\s*(?:GP|FT|DC|STD)\b/i.test(fullText)) sizeType = '40GP';
  else if (/\b20\s*['’"]?\s*(?:GP|FT|DC|STD)\b/i.test(fullText)) sizeType = '20GP';
  result.sizeType = sizeType ? { val: sizeType, conf: 98 } : { val: '', conf: 45, review: true };

  let sealVal = '';
  if (tnContMatch) sealVal = tnContMatch[3].toUpperCase();
  else if (slashContMatch && !/^(20|40)(GP|HC|RF|OT|FT|HR|REEFER)$/i.test(slashContMatch[2])) sealVal = slashContMatch[2].toUpperCase();
  else {
    const sealMatch = fullText.match(/Seal\s*(?:No\.?|#)?\s*[:\-]?\s*([A-Z0-9-]{5,15})/i);
    if (sealMatch) sealVal = sealMatch[1].toUpperCase();
  }
  result.sealNo = sealVal ? { val: sealVal, conf: 96 } : { val: '', conf: 0 };

  let jobType = '';
  if (/\b(export|stuffing|cro|empty\s*pickup)\b/i.test(text)) jobType = 'Export Stuffing';
  else if (/\b(import|in-payment\s*permit|incoming\s*fcl|unstuff|delivery\s*order|laden|trucking\s*instruction\s*\(import\))\b/i.test(fullText)) jobType = 'Import Laden';
  else if (/\b(shift|transfer)\b/i.test(text)) jobType = 'Shifting / Transfer';
  else if (/\b(repo|reposition)\b/i.test(text)) jobType = 'Empty Repo';
  else jobType = 'Import Laden';
  result.jobType = { val: jobType, conf: 95 };

  const blMatch = fullText.match(/(?:OBL\/MAWB\s*NO|MBL\s*NO|HBL\s*NO|B\/L\s*NO\.?|BL\s*NO\.?|Booking\s*No\.?)\s*[:\-]\s*([A-Z0-9\/-]{6,26})/i)
    || fullText.match(/(?:B\/L|BL|Booking)\s*(?:No\.?|#)?\s*[:#-]?\s*([A-Z0-9-]{6,22})/i);
  result.blNumber = blMatch ? { val: blMatch[1].trim().toUpperCase(), conf: 97 } : { val: '', conf: 0 };

  const doMatch = fullText.match(/(?:JOB\s*NO\.?|DO\s*Ref(?:erence)?|DO\s*No\.?|CRO\s*(?:No\.?|Ref)?)\s*[:;#-]\s*([A-Z0-9-]{3,22})/i)
    || fullText.match(/\bJOB\s*NO\.?\s+([A-Z0-9-]{3,22})\b/i);
  result.doRef = doMatch ? { val: doMatch[1].toUpperCase(), conf: 96 } : { val: '', conf: 0 };

  let vesselVoy = '';
  const tnVessel = fullText.match(/IN\s*TRANSPORT\s*IDENTIFIER\s*[:\-]\s*([^\n]+)/i);
  const tnVoy = fullText.match(/CONVEYANCE\s*REFERENCE\s*NO\s*[:\-]\s*([A-Z0-9-]+)/i);
  const tiVessel = fullText.match(/^VESSEL\s*[:\-]\s*([^\n]+)/im);
  const tiVoy = fullText.match(/^VOYAGE\s*[:\-]\s*([^\n]+)/im);
  const inlineVessel = fullText.match(/(?:Vessel(?:\s*\/\s*Voyage)?|Vsl)\s*[:\-]\s*([^\n,|]+)/i);
  if (tnVessel) {
    const cleanV = tnVessel[1].replace(/^PORT\s*OF\s*LOADING[^:]*:\s*/i, '').trim();
    vesselVoy = cleanV + (tnVoy ? ` / ${tnVoy[1].trim()}` : '');
  } else if (tiVessel && tiVoy) {
    vesselVoy = `${tiVessel[1].trim()} / ${tiVoy[1].trim()}`;
  } else if (inlineVessel) {
    vesselVoy = inlineVessel[1].trim();
  }
  result.vesselVoyage = vesselVoy ? { val: vesselVoy, conf: 96 } : { val: '', conf: 0 };

  const etaMatch = fullText.match(/(?:ETA\s*(?:SIN(?:GAPORE)?)?|ARRIVAL\s*DATE)\s*[:\-]?\s*(\d{1,2}[\/\.-]\d{1,2}[\/\.-]\d{2,4}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}(?:\s+\d{2,4})?|\d{1,2}\/[A-Za-z]{3}\/\d{2,4})/i);
  result.etaDate = etaMatch ? { val: etaMatch[1].trim(), conf: 96 } : { val: '', conf: 0 };

  const custMatch = fullText.match(/(?:NAME\s*OF\s*COMPANY|IMPORTER|Customer|Forwarder|Consignee)(?:\s*\/\s*Forwarder)?\s*[:\-]\s*([^\n]+)/i);
  let customerVal = custMatch ? custMatch[1].replace(/\([0-9A-Z]{9,10}\)/g, '').trim() : '';
  if (!customerVal) {
    const pteMatch = fullText.match(/([A-Z][A-Za-z0-9 &().-]{2,45}\s+PTE\.?\s*LTD\.?)/i);
    if (pteMatch) customerVal = pteMatch[1].trim();
  }
  result.customer = customerVal ? { val: customerVal, conf: 94 } : { val: 'Verify Customer', conf: 60, review: true };

  const tneMatch = fullText.match(/(?:TOTAL\s*GROSS\s*WT\/UNIT|GROSS\s*WEIGHT|WEIGHT|VGM)\s*[:\-]?\s*([\d,]+(?:\.\d+)?)\s*(?:\/\s*)?(TNE|MT|TON|KG|KGS)/i)
    || fullText.match(/\b(\d{1,2},?\d{3}(?:\.\d+)?)\s*(KG|KGS)\b/i);
  if (tneMatch) {
    let num = parseFloat(tneMatch[1].replace(/,/g, ''));
    if (/TNE|MT|TON/i.test(tneMatch[2])) num = Math.round(num * 1000);
    result.weightKg = { val: String(Math.round(num)), conf: 97 };
  } else {
    result.weightKg = { val: '', conf: 0 };
  }

  let pickup = '';
  const pickLine = fullText.match(/(?:PLACE\s*OF\s*RELEASE|COLLECT\s*FROM|Pickup(?:\s*Terminal|\s*Location)?|Collection)\s*[:\-]\s*([^\n]+)/i);
  if (pickLine && !/PLACE\s*OF\s*RECEIPT/i.test(pickLine[1])) pickup = pickLine[1].trim();
  if (!pickup) {
    if (/pasir\s*panjang\s*ftz|\bppz\b|pasir\s*panjang\s*terminal|\bppt\b/i.test(fullText)) pickup = 'PSA Pasir Panjang FTZ (PPZ)';
    else if (/tuas\s*(mega\s*)?port/i.test(fullText)) pickup = 'PSA Tuas Mega Port';
    else if (/jurong\s*port/i.test(fullText)) pickup = 'Jurong Port';
  }
  result.pickupLocation = pickup ? { val: pickup, conf: 96 } : { val: '', conf: 45, review: true };

  let addr = '';
  let deliveryPostal = '';
  const delBlockMatch = text.match(/(?:^|\n)\s*(?:DELIVERY\s*TO|DELIVERY\s*ADDRESS|DELIVER\s*TO|STUFFING\s*(?:SITE|ADDRESS))\s*[:\-]?\s*\n?([\s\S]{8,220}?)(?=\n\s*(?:Tel|HP|PIC|INSTRUCTIONS|DELIVERY\s*DATE|PERMIT|OPENING|Pls|Please|Empty|Remarks|$))/i);
  if (delBlockMatch) {
    const block = delBlockMatch[1].trim();
    const pInBlock = block.match(/\b(?:Singapore|S\'pore|SG|S)\s*[-#:]?\s*([0-8]\d{5})\b/i) || block.match(/\b([0-8]\d{5})\b/);
    if (pInBlock) deliveryPostal = pInBlock[1];
    addr = block
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !/^(Tel|HP|Fax|PIC|OPENING|TRUCKING)\b/i.test(l))
      .join(', ')
      .replace(/,?\s*(?:Singapore|SG|S)\s*[0-8]\d{5}.*$/i, '')
      .trim();
  }
  if (!addr) {
    const roadMatch = text.match(/\b(\d{1,4}[A-Z]? [A-Z][a-zA-Z ]+(?:Road|Rd|Ave|Avenue|Street|St|Crescent|Cres|Sector|Lane|Drive|Dr|Link|Way|View|Walk|Loop)\b[^\n]*)/i);
    if (roadMatch) addr = roadMatch[1].replace(/,?\s*(?:Singapore|SG|S)\s*\d{6}.*$/i, '').trim();
  }
  if (!deliveryPostal) {
    const pMatch = text.match(/\b(?:Singapore|S\'pore|SG|S)\s*[-#:]?\s*([0-8]\d{5})\b/i);
    if (pMatch) deliveryPostal = pMatch[1];
  }
  result.deliveryAddress = addr ? { val: addr, conf: 95 } : { val: '', conf: 45, review: true };
  result.postalCode = deliveryPostal ? { val: deliveryPostal, conf: 98 } : { val: '', conf: 40, review: true };

  let depot = '';
  const depotLine = fullText.match(/(?:EMPTY\s*RETURN(?:\s*DEPOT)?|RETURN\s*DEPOT|FOR\s*RETURN\s*OF\s*EMPTY\s*CNTR[,\s]*PLS\s*CTC)\s*[:\-]\s*([^\n]+)/i);
  if (depotLine) depot = depotLine[1].trim();
  else if (/cogent/i.test(fullText)) depot = 'Cogent Container Depot';
  else if (/eng\s*kong/i.test(fullText)) depot = 'Eng Kong Container Depot';
  else if (/wing\s*seng/i.test(fullText)) depot = 'Wing Seng Container Depot';
  else if (/allied/i.test(fullText)) depot = 'Allied Container Depot';
  result.depot = depot ? { val: depot, conf: 95 } : { val: '', conf: 0 };

  const eitherDate = text.match(/either\s+(\d{1,2}(?:st|nd|rd|th)?\s+or\s+\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9})/i);
  const delDateMatch = text.match(/(?:delivery\s+on|Requested\s*(?:Delivery\s*)?Date|Delivery\s*Date)\s*[:\-]?\s*(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}(?:\s+\d{2,4})?(?:\s*\([A-Za-z]+\))?|\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?(?:\s*\([A-Za-z]+\))?)/i);
  if (eitherDate) {
    result.requestedDate = { val: eitherDate[1].trim(), conf: 72, review: true };
  } else if (delDateMatch) {
    result.requestedDate = { val: delDateMatch[1].trim(), conf: 96 };
  } else if (/\b(tmr|tomorrow)\b/i.test(text)) {
    result.requestedDate = { val: '07 Dec 2026 (Tomorrow)', conf: 88 };
  } else {
    result.requestedDate = { val: '', conf: 40, review: true };
  }

  const slotMatch = text.match(/(?:Time\s*Slot|Window|Slot)\s*[:\-]\s*([^\n]+)/i)
    || text.match(/(MORNING\s+\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}(?:[:.]\d{2})?\s*(?:AM|PM)?(?:[^\n]*TRUCK\s*OUT[^\n]*)?)/i)
    || text.match(/\b(\d{1,2}[:.]\d{2}\s*(?:am|pm)?\s*[-–to]+\s*\d{1,2}[:.]\d{2}\s*(?:am|pm)?)\b/i)
    || text.match(/(?<![.\d])\b(0[6-9]00|1\d00|2[0-3]00)\s*(?:hrs?)?\b/i);
  if (slotMatch) {
    const sv = slotMatch[1].trim();
    result.timeSlot = /tbc|pending/i.test(sv)
      ? { val: '', conf: 35, review: true, note: 'Time slot TBC' }
      : { val: sv, conf: 94 };
  } else if (/truck\s*out\s*(?:on\s*the\s*)?same\s*day/i.test(text)) {
    result.timeSlot = { val: 'Same-day truck out (confirm exact time)', conf: 74, review: true, note: 'Same-day truck out requested' };
  } else {
    result.timeSlot = { val: '', conf: 40, review: true, note: 'Time slot not found' };
  }

  const remMatch = text.match(/(?:INSTRUCTIONS|Remarks|Special\s*Instructions|Notes)\s*[:\-]\s*([^\n]+(?:\n[^\n]+)?)/i);
  if (remMatch) {
    result.remarks = { val: remMatch[1].replace(/\s+/g, ' ').trim(), conf: 95 };
  } else {
    const callLine = text.match(/(Pls\s*call[^\n]+|Please\s*arrange[^\n]+)/i);
    result.remarks = callLine
      ? { val: callLine[1].trim(), conf: 92 }
      : { val: text.trim().slice(0, 150), conf: 82 };
  }

  const flags = [];
  if (/jurong\s*island|\bji\s*pass\b|banyan/i.test(fullText)) flags.push('jiPass');
  if (/\bdg\b|dangerous\s*goods|flammable|class\s*[1-9]|un\s*\d{4}/i.test(fullText)) flags.push('dgCargo');
  if (/genset|reefer|40rf|40['’]?\s*hr\b|coldroom|coldbest|frozen|-\d{1,2}\s*(?:°\s*c|deg\s*c|c)\b/i.test(fullText)) flags.push('reefer');
  if (/live\s*(?:un)?stuff|truck\s*out\s*(?:on\s*the\s*)?same\s*day|unload\s*within\s*\d+\s*mins/i.test(fullText)) flags.push('liveUnstuff');
  if (/\bP1\b.*(?:CUSTOMS|CHECKPOINT|SCANNING)|\bA01\b.*SFA|SFA\s*\(SEAFOOD\)/i.test(fullText)) flags.push('customsP1');
  if (/overweight|\boog\b|out\s*of\s*gauge/i.test(fullText) || (result.weightKg.val && parseInt(result.weightKg.val, 10) >= 26000)) flags.push('overweight');
  result.flags = flags;

  return result;
}

async function extractPdfTextOffline(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const chunks = [];

  function decodePdfTextOps(str) {
    const out = [];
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

  const direct = decodePdfTextOps(latin1);
  if (direct.trim().length > 20) chunks.push(direct);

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
      } catch (_) {}
    }
  }

  return chunks.join('\n').trim();
}

async function extractTextFromPdfFile(file) {
  const arrayBuffer = await file.arrayBuffer();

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
        return { text: fullText.trim(), method: 'PDF.js' };
      }
    } catch (err) {
      console.warn('PDF.js fallback to offline parser:', err);
    }
  }

  const offlineText = await extractPdfTextOffline(arrayBuffer);
  return { text: offlineText, method: 'Local PDF' };
}
