// =========================================================================
// 2. PRE-LOADED REALISTIC SINGAPORE TRUCKING EMAIL SCENARIOS (ANONYMIZED)
// =========================================================================
const EMAIL_SCENARIOS = [
  {
    id: 'email-1',
    fromName: 'Harbourway Freight & Trade',
    fromEmail: 'suresh@harbourwayfnt.com',
    toEmail: 'ops@lionporthaulage.sg',
    time: '14:41',
    unread: true,
    processed: false,
    tag: '2-Stage + TradeNet Permit',
    tagClass: 'badge-teal',
    subject: 'RE: JOB NO 4088 - DFSU3184923 - ONE HORIZON 012E',
    attachmentName: 'Permit_IG6C048912T_Job4088.pdf',
    bodyHtml: `Hi Philip,

Attached permit copy (<mark data-field="permitNo">IG6C048912T</mark>).
Let me know if you need any more documents.

---------- Earlier Email (Fri, 04 Dec 2026 4:50 PM) ----------
Subject: JOB NO <mark data-field="doRef">4088</mark> - <mark data-field="containerNo">DFSU3184923</mark> - <mark data-field="vesselVoyage">ONE HORIZON / 012E</mark>

Hi Philip,
We have one <mark data-field="jobType">incoming FCL</mark>, current ETA <mark data-field="etaDate">08/12/2026</mark>. Attached documents.
Will forward permit copy once ready.
Arrange delivery to my customer place <mark class="warn-mark" data-field="requestedDate">either 19th or 20th Dec</mark> and <mark data-field="timeSlot">truck out on the same day</mark>.
<mark data-field="remarks">Pls call my customer at least 1 hr before reaching, they will unload within 15 mins once we reach there. (Tel: 6370 1122 / HP: 8120 4499)</mark>

Delivery to:
<mark data-field="deliveryAddress">Veralink (S) Pte Ltd, 108G Pasir Panjang Road, #03-14 Citilink Warehouse Complex</mark>
Singapore <mark data-field="postalCode">118535</mark>

<span style="color:#94a3b8; font-size:11px;">[SOLAS VGM &amp; COVID-19 disclaimer auto-stripped · Sender office postals 409050 / 530812 ignored]</span>
Best Regards,
Suresh Nair | <mark data-field="customer">Harbourway Freight &amp; Trade Pte Ltd</mark>`,
    pdfPreview: [
      'CARGO CLEARANCE PERMIT (IN-PAYMENT)      PERMIT NO: IG6C048912T',
      'OBL/MAWB NO: ONEYHAMF08124400  |  GROSS WT: 3.420/TNE (3,420 KG)',
      'PLACE OF RELEASE: PASIR PANJANG FTZ (PPZ)  |  ARRIVAL: 08/12/2026',
      'CONTAINER: 01) DFSU3184923  FCL  20  003  048291 (Seal: 048291)',
      'CONDITION P1: Produce container at Customs checkpoint unless Green Lane'
    ],
    extracted: {
      jobType: { val: 'Import Laden', conf: 99 },
      customer: { val: 'Harbourway Freight & Trade Pte Ltd', conf: 98 },
      blNumber: { val: 'ONEYHAMF08124400', conf: 99 },
      doRef: { val: '4088', conf: 99 },
      permitNo: { val: 'IG6C048912T', conf: 99 },
      etaDate: { val: '08/12/2026', conf: 99 },
      vesselVoyage: { val: 'ONE HORIZON / 012E', conf: 99 },
      containerNo: { val: 'DFSU3184923', conf: 99 },
      sizeType: { val: '20GP', conf: 99 },
      sealNo: { val: '048291', conf: 98 },
      weightKg: { val: '3420', conf: 99 },
      pickupLocation: { val: 'PSA Pasir Panjang FTZ (PPZ)', conf: 99 },
      deliveryAddress: { val: 'Veralink (S) Pte Ltd, 108G Pasir Panjang Road, #03-14 Citilink Warehouse Complex', conf: 98 },
      postalCode: { val: '118535', conf: 99 },
      depot: { val: 'ONE Empty Return Depot (Confirm on DO)', conf: 75 },
      requestedDate: { val: '19th or 20th Dec', conf: 72, review: true },
      timeSlot: { val: 'Same-day truck out (unload 15 mins)', conf: 88 },
      remarks: { val: 'Call customer 1 hr before reaching (Tel: 6370 1122 / HP: 8120 4499). Unloads within 15 mins. P1 Customs checkpoint unless Green Lane.', conf: 97 },
      flags: ['liveUnstuff', 'customsP1']
    },
    waAlert: {
      title: '📄 TradeNet Permit Merged (Job 4088)',
      text: '20GP DFSU3184923 (Harbourway / Veralink)\nPermit IG6C048912T · 3,420 kg · PPZ → Citilink S118535\n⚠️ Confirm exact delivery date: 19th or 20th Dec?',
      focusField: 'requestedDate'
    }
  },
  {
    id: 'email-2',
    fromName: 'Brightwell Global Forwarding',
    fromEmail: 'meiling@bgf-sg.com',
    toEmail: 'ops@lionporthaulage.sg',
    time: '18:04',
    unread: true,
    processed: false,
    tag: '⚠️ Subject Typo + 40RF Reefer',
    tagClass: 'badge-amber',
    subject: 'Fwd: Import trucking for HSL SEAFOOD GLOBAL @ COLDBEST TUAS LINK 2 (TRITON MAERSK/ 648S) ETA SIN: 08.12.26 - MWCU4182993',
    attachmentName: 'TI_NOA_Permit_SI26120418-00.pdf',
    bodyHtml: `Hi Mr Goh,

Job no. <mark data-field="doRef">SI26120418-00</mark>
Permit attached (<mark data-field="permitNo">IG6G284190K</mark> — SFA Seafood A01 / Customs P1)
Vessel : <mark data-field="vesselVoyage">TRITON MAERSK / 648S</mark>
ETA SIN: <mark data-field="etaDate">08.12.26</mark>
Cntr no.: <mark data-field="containerNo">MNBU4182993</mark> / <mark data-field="sizeType">40' REEFER</mark> (Seal: <mark data-field="sealNo">MLVN4091822</mark>)
<span style="color:#b45309; font-size:11.5px; font-weight:600;">⚠ Note: Subject had typo "MWCU4182993" (fails ISO 6346) — auto-verified against Trucking Instruction &amp; Permit → MNBU4182993</span>

Please arrange container delivery on: <mark data-field="requestedDate">09 DEC (WED)</mark> <mark data-field="timeSlot">MORNING 8.30-9.00 AM &amp; TRUCK OUT SAME DAY @2PM</mark>
<mark data-field="deliveryAddress">HSL Seafood Global @ Coldbest Tuas Link, 21 Tuas Link 2</mark>, Singapore <mark data-field="postalCode">638562</mark>
OPENING HOUR: 8.30 - 6.00 PM
<mark data-field="remarks">Frozen Shrimp (20,950 kg). PIC: Kenneth Ho (6260 1188 Ext 102). Pls advise if Portnet released to you &amp; confirm receipt.</mark>

Cheers,
Mei Ling, Chua | <mark data-field="customer">Brightwell Global Forwarding Pte Ltd</mark>`,
    pdfPreview: [
      'TRUCKING INSTRUCTION (IMPORT) + NOA + PERMIT   JOB: SI26120418-00',
      'B/L: HA26SIN0814A/0814B (MBL: MCD084219)  |  PERMIT: IG6G284190K',
      'CNTR: MNBU4182993 / MLVN4091822 | 1x40 REEFER | 20,950.00 KG',
      'RELEASE: PASIR PANJANG FTZ (PPZ) -> 21 TUAS LINK 2 S638562',
      'EMPTY RETURN: MCC TRANSPORT DEPOT (TEL: 6221 2800) | SFA A01 + P1'
    ],
    extracted: {
      jobType: { val: 'Import Laden', conf: 99 },
      customer: { val: 'Brightwell Global Forwarding Pte Ltd', conf: 99 },
      blNumber: { val: 'HA26SIN0814A/0814B', conf: 99 },
      doRef: { val: 'SI26120418-00', conf: 99 },
      permitNo: { val: 'IG6G284190K', conf: 99 },
      etaDate: { val: '08/Dec/2026', conf: 99 },
      vesselVoyage: { val: 'TRITON MAERSK / 648S', conf: 99 },
      containerNo: { val: 'MNBU4182993', conf: 99 },
      sizeType: { val: '40RF', conf: 99 },
      sealNo: { val: 'MLVN4091822', conf: 99 },
      weightKg: { val: '20950', conf: 99 },
      pickupLocation: { val: 'PSA Pasir Panjang FTZ (PPZ)', conf: 99 },
      deliveryAddress: { val: 'HSL Seafood Global @ Coldbest Tuas Link, 21 Tuas Link 2', conf: 98 },
      postalCode: { val: '638562', conf: 99 },
      depot: { val: 'MCC Transport Depot (Tel: 6221 2800)', conf: 97 },
      requestedDate: { val: '09 Dec 2026 (Wed)', conf: 99 },
      timeSlot: { val: '08:30 - 09:00 AM (Truck out 2PM same day)', conf: 98 },
      remarks: { val: 'Frozen Shrimp (SFA A01 + Customs P1). PIC Kenneth Ho (6260 1188 Ext 102). Confirm Portnet release with Mei Ling.', conf: 98 },
      flags: ['reefer', 'liveUnstuff', 'customsP1']
    },
    waAlert: {
      title: '❄️ Caught Subject Typo + 40RF Ready!',
      text: 'Subject had MWCU4182993 (ISO Fail) → matched valid MNBU4182993 from Trucking Instruction & Permit IG6G284190K.\n09 Dec 08:30–09:00 AM, truck out 2PM @ Coldbest Tuas Link.',
      focusField: 'containerNo'
    }
  },
  {
    id: 'email-3',
    fromName: 'ChemLink Logistics',
    fromEmail: 'export@chemlink.sg',
    toEmail: 'ops@lionporthaulage.sg',
    time: '17:15',
    unread: true,
    processed: false,
    tag: 'Export + JI Pass + DG',
    tagClass: 'badge-blue',
    subject: 'FW: RE: Urgent Export Stuffing - OOLU7391028 Jurong Island (REVISED DATE)',
    attachmentName: 'CRO_OOLU7391028_Rev2.pdf',
    bodyHtml: `Hi Team, please take note factory pushed stuffing by 1 day!
Updated date is now <mark data-field="requestedDate">08 Dec 2026</mark>, stuffing slot <mark data-field="timeSlot">13:30 - 16:00</mark> (PSA vessel cutoff 08 Dec 22:00). Ignore the 07 Dec date below.

Also reminder: <mark data-field="remarks">Driver MUST hold valid Jurong Island Pass &amp; DG Class 3 placards. Live stuffing on chassis at Bay 4.</mark>

Thanks, Kelvin (<mark data-field="customer">ChemLink Logistics</mark>)

---------- Forwarded message ----------
Confirming <mark data-field="jobType">Export Stuffing</mark> booking <mark data-field="blNumber">OOLU26890412</mark> (CRO <mark data-field="doRef">CRO-88401</mark>) on <mark data-field="vesselVoyage">OOCL SINGAPORE / 109E</mark>.
Collect empty <mark data-field="sizeType">20GP</mark> (<mark data-field="containerNo">OOLU7391028</mark>, Seal <mark data-field="sealNo">OOCL44192</mark>) from <mark data-field="depot">Allied Container Depot (Tuas)</mark>.
Stuffing site: <mark data-field="deliveryAddress">28 Banyan Avenue, Jurong Island</mark>, Singapore <mark data-field="postalCode">627816</mark>.
Est gross weight: <mark data-field="weightKg">18,600</mark> kg. Return laden to <mark data-field="pickupLocation">PSA Pasir Panjang Terminal (PPT)</mark>.`,
    pdfPreview: [
      'CONTAINER RELEASE ORDER (EXPORT)         CRO: CRO-88401',
      'Booking: OOLU26890412  | Vessel: OOCL SINGAPORE / 109E',
      'Unit: 1x20GP OOLU7391028 | Empty Pickup: Allied Depot (Tuas)',
      'Stuffing: 28 Banyan Ave, Jurong Island S627816 (JI Pass + DG3)'
    ],
    extracted: {
      jobType: { val: 'Export Stuffing', conf: 98 },
      customer: { val: 'ChemLink Logistics', conf: 97 },
      blNumber: { val: 'OOLU26890412', conf: 99 },
      doRef: { val: 'CRO-88401', conf: 98 },
      permitNo: { val: '', conf: 50, review: true },
      etaDate: { val: '08/12/2026', conf: 95 },
      vesselVoyage: { val: 'OOCL SINGAPORE / 109E', conf: 99 },
      containerNo: { val: 'OOLU7391028', conf: 99 },
      sizeType: { val: '20GP', conf: 99 },
      sealNo: { val: 'OOCL44192', conf: 96 },
      weightKg: { val: '18600', conf: 96 },
      pickupLocation: { val: 'PSA Pasir Panjang Terminal (PPT)', conf: 95 },
      deliveryAddress: { val: '28 Banyan Avenue, Jurong Island', conf: 99 },
      postalCode: { val: '627816', conf: 99 },
      depot: { val: 'Allied Container Depot (Tuas)', conf: 98 },
      requestedDate: { val: '08 Dec 2026', conf: 94 },
      timeSlot: { val: '13:30 - 16:00 (Cutoff 22:00)', conf: 96 },
      remarks: { val: 'Driver MUST hold valid Jurong Island Pass & DG Class 3 placards. Live stuffing on chassis at Bay 4.', conf: 98 },
      flags: ['jiPass', 'dgCargo', 'liveUnstuff']
    },
    waAlert: {
      title: '🛂 JI Pass + DG3 Flagged (Export)',
      text: 'Export 20GP OOLU7391028 (ChemLink)\nDate revised to 08 Dec, 13:30–16:00\nLocation: 28 Banyan Ave (Jurong Island)\n⚠️ Export permit pending — check before gate-in.',
      focusField: 'permitNo'
    }
  }
];

const SIMULATED_INCOMING_EMAIL = {
  id: 'email-4',
  fromName: 'Apex Marine Forwarding',
  fromEmail: 'cs@apexmarine.com.sg',
  toEmail: 'ops@lionporthaulage.sg',
  time: 'Just now',
  unread: true,
  processed: false,
  tag: 'NEW · ISO Typo Catch',
  tagClass: 'badge-amber',
  subject: 'URGENT Import 20GP - Pasir Panjang -> Penjuru (DG Class 3)',
  attachmentName: null,
  bodyHtml: `Hi Ops, urgent clearance for tomorrow please!

<mark data-field="jobType">Import Laden</mark> 1x<mark data-field="sizeType">20GP</mark>
Container No: <mark class="warn-mark" data-field="containerNo">HLXU5540219</mark>  (pls double check last digit, customer typed in chat)
B/L: <mark data-field="blNumber">HLCUSIN2611904</mark> | Permit: <mark data-field="permitNo">IG6A901422P</mark>
Vessel: <mark data-field="vesselVoyage">HAPAG EXPRESS / 214W</mark> | ETA: <mark data-field="etaDate">07/12/2026</mark>
Weight: <mark data-field="weightKg">16,200</mark> kg | Seal: <mark data-field="sealNo">HL770291</mark>

Pickup: <mark data-field="pickupLocation">PSA Pasir Panjang Terminal 4</mark>
Deliver to: <mark data-field="deliveryAddress">32 Penjuru Lane, #01-08</mark>, Singapore <mark data-field="postalCode">609199</mark>
Empty return: <mark data-field="depot">Wing Seng Container Depot</mark>
Date: <mark data-field="requestedDate">07 Dec 2026</mark> — <mark class="warn-mark" data-field="timeSlot">TBC with warehouse</mark>

<mark data-field="remarks">DG Class 3 Flammable Liquid (UN 1263) — placards &amp; SCDF licensed prime mover required!</mark>

Regards, Darren | <mark data-field="customer">Apex Marine Forwarding</mark>`,
  pdfPreview: null,
  extracted: {
    jobType: { val: 'Import Laden', conf: 98 },
    customer: { val: 'Apex Marine Forwarding', conf: 98 },
    blNumber: { val: 'HLCUSIN2611904', conf: 99 },
    doRef: { val: '', conf: 50 },
    permitNo: { val: 'IG6A901422P', conf: 99 },
    etaDate: { val: '07/12/2026', conf: 98 },
    vesselVoyage: { val: 'HAPAG EXPRESS / 214W', conf: 98 },
    containerNo: { val: 'HLXU5540219', conf: 48, review: true },
    sizeType: { val: '20GP', conf: 99 },
    sealNo: { val: 'HL770291', conf: 96 },
    weightKg: { val: '16200', conf: 97 },
    pickupLocation: { val: 'PSA Pasir Panjang Terminal 4', conf: 98 },
    deliveryAddress: { val: '32 Penjuru Lane, #01-08', conf: 97 },
    postalCode: { val: '609199', conf: 99 },
    depot: { val: 'Wing Seng Container Depot', conf: 97 },
    requestedDate: { val: '07 Dec 2026', conf: 95 },
    timeSlot: { val: '', conf: 35, review: true, note: 'Warehouse slot TBC — confirm before Portnet booking' },
    remarks: { val: 'DG Class 3 Flammable Liquid (UN 1263) — placards & SCDF licensed prime mover required!', conf: 99 },
    flags: ['dgCargo']
  },
  waAlert: {
    title: '⚠️ 2 Issues Caught on Incoming Email!',
    text: 'Apex Marine Import 20GP (DG Class 3)\n1) HLXU5540219 failed ISO 6346 check (expects 4 → HLXU5540214)\n2) Delivery Time Slot is TBC\nAuto-submit paused for ops review.',
    focusField: 'containerNo'
  }
};
