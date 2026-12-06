// =========================================================================
// 2. PRE-LOADED REALISTIC SINGAPORE TRUCKING EMAIL SCENARIOS
// =========================================================================
const EMAIL_SCENARIOS = [
  {
    id: 'email-1',
    fromName: 'Pacific Freight SG',
    fromEmail: 'ops@pacificfreight.com.sg',
    toEmail: 'ops@lionporthaulage.sg',
    time: '18:04',
    unread: true,
    processed: false,
    tag: 'Clean Import DO',
    tagClass: 'badge-green',
    subject: 'DO Attached — Import 1x40HC MSCU4829104 (Tuas Port -> Tuas South)',
    attachmentName: 'DO_MEDUSG849201_MSCU4829104.pdf',
    bodyHtml: `Hi LionPort Ops Team,

Please arrange import haulage for the following laden container as per attached Delivery Order:

Job Type: <mark data-field="jobType">Import Laden</mark>
B/L No: <mark data-field="blNumber">MEDUSG849201</mark> | DO Ref: <mark data-field="doRef">DO-PF-2026-9914</mark>
Vessel / Voyage: <mark data-field="vesselVoyage">MSC GULSUN / 412E</mark>
Container: <mark data-field="containerNo">MSCU4829104</mark> (<mark data-field="sizeType">40HC</mark>) | Seal: <mark data-field="sealNo">SL882104</mark>
Gross Weight: <mark data-field="weightKg">22,400</mark> kg

Collection: <mark data-field="pickupLocation">PSA Tuas Mega Port (T1)</mark>
Delivery: <mark data-field="deliveryAddress">15 Tuas South Ave 3, #01-02</mark>, Singapore <mark data-field="postalCode">637363</mark>
Delivery Date & Slot: <mark data-field="requestedDate">07 Dec 2026</mark>, <mark data-field="timeSlot">09:00 - 11:00</mark>
Empty Return: <mark data-field="depot">Cogent Container Depot (Jurong)</mark>

Remarks: <mark data-field="remarks">Live unstuffing (2 hrs free time). Please call Warehouse Supervisor Ah Boy at 9621 3308 upon arrival at gate.</mark>

Best regards,
Sharon Lim | Import Operations
<mark data-field="customer">Pacific Freight SG Pte Ltd</mark>`,
    pdfPreview: [
      'DELIVERY ORDER (IMPORT FCL)              REF: DO-PF-2026-9914',
      'Carrier: MSC Mediterranean Shipping      B/L: MEDUSG849201',
      'Container: MSCU4829104  | 40HC  | Seal: SL882104 | 22,400 KG',
      'Terminal: PSA Tuas Mega Port (T1) -> 15 Tuas South Ave 3 S637363',
      'Empty Return Depot: Cogent Container Depot (Jurong)'
    ],
    extracted: {
      jobType: { val: 'Import Laden', conf: 99 },
      customer: { val: 'Pacific Freight SG Pte Ltd', conf: 99 },
      blNumber: { val: 'MEDUSG849201', conf: 99 },
      doRef: { val: 'DO-PF-2026-9914', conf: 98 },
      vesselVoyage: { val: 'MSC GULSUN / 412E', conf: 99 },
      containerNo: { val: 'MSCU4829104', conf: 99 },
      sizeType: { val: '40HC', conf: 99 },
      sealNo: { val: 'SL882104', conf: 98 },
      weightKg: { val: '22400', conf: 98 },
      pickupLocation: { val: 'PSA Tuas Mega Port (T1)', conf: 99 },
      deliveryAddress: { val: '15 Tuas South Ave 3, #01-02', conf: 98 },
      postalCode: { val: '637363', conf: 99 },
      depot: { val: 'Cogent Container Depot (Jurong)', conf: 97 },
      requestedDate: { val: '07 Dec 2026', conf: 99 },
      timeSlot: { val: '09:00 - 11:00', conf: 98 },
      remarks: { val: 'Live unstuffing (2 hrs free time). Call Warehouse Supervisor Ah Boy at 9621 3308 upon arrival.', conf: 97 },
      flags: ['liveUnstuff']
    },
    waAlert: {
      title: '✅ Ready for 1-Click Approve (99% Conf)',
      text: 'Import 40HC MSCU4829104 (Pacific Freight SG)\nPSA Tuas Port → 15 Tuas South Ave 3 (S637363)\n07 Dec, 09:00–11:00 · Live Unstuffing\nAll ISO & postal checks passed.',
      focusField: null
    }
  },
  {
    id: 'email-2',
    fromName: 'ChemLink Logistics',
    fromEmail: 'export@chemlink.sg',
    toEmail: 'ops@lionporthaulage.sg',
    time: '17:42',
    unread: true,
    processed: false,
    tag: 'Messy Thread + JI Pass',
    tagClass: 'badge-blue',
    subject: 'FW: RE: Urgent Export Stuffing - OOLU7391028 Jurong Island (REVISED DATE)',
    attachmentName: 'CRO_OOLU7391028_Rev2.pdf',
    bodyHtml: `Hi Team, please take note factory pushed stuffing by 1 day!
Updated date is now <mark data-field="requestedDate">08 Dec 2026</mark>, stuffing slot <mark data-field="timeSlot">13:30 - 16:00</mark> (PSA vessel cutoff 08 Dec 22:00). Ignore the 07 Dec date below.

Also reminder: <mark data-field="remarks">Driver MUST hold valid Jurong Island Pass &amp; safety orientation. Live stuffing on chassis at Bay 4.</mark>

Thanks, Kelvin (<mark data-field="customer">ChemLink Logistics</mark>)

---------- Forwarded message ----------
From: Plant Shipping <plant@banyan-chem.sg>
Date: 06 Dec 2026, 14:15

Hi Kelvin,
Confirming <mark data-field="jobType">Export Stuffing</mark> booking <mark data-field="blNumber">OOLU26890412</mark> (CRO <mark data-field="doRef">CRO-88401</mark>) on <mark data-field="vesselVoyage">OOCL SINGAPORE / 109E</mark>.
Collect empty <mark data-field="sizeType">20GP</mark> (<mark data-field="containerNo">OOLU7391028</mark>, Seal <mark data-field="sealNo">OOCL44192</mark>) from <mark data-field="depot">Allied Container Depot (Tuas)</mark>.
Stuffing site: <mark data-field="deliveryAddress">28 Banyan Avenue, Jurong Island</mark>, Singapore <mark data-field="postalCode">627816</mark>.
Est gross weight: <mark data-field="weightKg">18,600</mark> kg. Return laden to <mark data-field="pickupLocation">PSA Pasir Panjang Terminal (PPT)</mark>.
Original Date: 07 Dec 2026 (SUPERSEDED)`,
    pdfPreview: [
      'CONTAINER RELEASE ORDER (EXPORT)         CRO: CRO-88401',
      'Booking: OOLU26890412  | Vessel: OOCL SINGAPORE / 109E',
      'Unit: 1x20GP OOLU7391028 | Empty Pickup: Allied Depot (Tuas)',
      'Stuffing: 28 Banyan Ave, Jurong Island S627816 (JI Pass Req)'
    ],
    extracted: {
      jobType: { val: 'Export Stuffing', conf: 98 },
      customer: { val: 'ChemLink Logistics', conf: 97 },
      blNumber: { val: 'OOLU26890412', conf: 99 },
      doRef: { val: 'CRO-88401', conf: 98 },
      vesselVoyage: { val: 'OOCL SINGAPORE / 109E', conf: 99 },
      containerNo: { val: 'OOLU7391028', conf: 99 },
      sizeType: { val: '20GP', conf: 99 },
      sealNo: { val: 'OOCL44192', conf: 96 },
      weightKg: { val: '18600', conf: 96 },
      pickupLocation: { val: 'PSA Pasir Panjang Terminal (PPT)', conf: 95 },
      deliveryAddress: { val: '28 Banyan Avenue, Jurong Island', conf: 99 },
      postalCode: { val: '627816', conf: 99 },
      depot: { val: 'Allied Container Depot (Tuas)', conf: 98 },
      requestedDate: { val: '08 Dec 2026', conf: 94, note: 'Picked latest revised date (ignored superseded 07 Dec)' },
      timeSlot: { val: '13:30 - 16:00 (Cutoff 22:00)', conf: 96 },
      remarks: { val: 'Driver MUST hold valid Jurong Island Pass & safety orientation. Live stuffing on chassis at Bay 4.', conf: 98 },
      flags: ['jiPass', 'liveUnstuff']
    },
    waAlert: {
      title: '🛂 JI Pass Auto-Flagged + Revised Date',
      text: 'Export 20GP OOLU7391028 (ChemLink)\nDate updated from thread: 08 Dec, 13:30–16:00\nLocation: 28 Banyan Ave (Jurong Island)\n⚠️ Assign prime mover driver with valid JI Pass.',
      focusField: 'requestedDate'
    }
  },
  {
    id: 'email-3',
    fromName: 'Apex Marine Forwarding',
    fromEmail: 'cs@apexmarine.com.sg',
    toEmail: 'ops@lionporthaulage.sg',
    time: '17:15',
    unread: true,
    processed: false,
    tag: '⚠️ Needs Check (Typo + DG)',
    tagClass: 'badge-amber',
    subject: 'URGENT Import 20GP - Pasir Panjang -> Penjuru (DG Class 3)',
    attachmentName: null,
    bodyHtml: `Hi Ops, urgent clearance for tomorrow please!

<mark data-field="jobType">Import Laden</mark> 1x<mark data-field="sizeType">20GP</mark>
Container No: <mark class="warn-mark" data-field="containerNo">HLXU5540219</mark>  (pls double check last digit, customer typed in chat)
B/L: <mark data-field="blNumber">HLCUSIN2611904</mark> | Vessel: <mark data-field="vesselVoyage">HAPAG EXPRESS / 214W</mark>
Weight: <mark data-field="weightKg">16,200</mark> kg | Seal: <mark data-field="sealNo">HL770291</mark>

Pickup: <mark data-field="pickupLocation">PSA Pasir Panjang Terminal 4</mark>
Deliver to: <mark data-field="deliveryAddress">32 Penjuru Lane, #01-08</mark>, Singapore <mark data-field="postalCode">609199</mark>
Empty return: <mark data-field="depot">Wing Seng Container Depot</mark>
Date: <mark data-field="requestedDate">07 Dec 2026</mark> — <mark class="warn-mark" data-field="timeSlot">TBC with warehouse (morning preferred?)</mark>

<mark data-field="remarks">DG Class 3 Flammable Liquid (UN 1263) — placards &amp; SCDF licensed prime mover required!</mark>

Regards,
Darren | <mark data-field="customer">Apex Marine Forwarding</mark>`,
    pdfPreview: null,
    extracted: {
      jobType: { val: 'Import Laden', conf: 98 },
      customer: { val: 'Apex Marine Forwarding', conf: 98 },
      blNumber: { val: 'HLCUSIN2611904', conf: 99 },
      doRef: { val: '', conf: 50, review: true },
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
      timeSlot: { val: '', conf: 35, review: true, note: 'Warehouse slot TBC in email — confirm before booking Portnet' },
      remarks: { val: 'DG Class 3 Flammable Liquid (UN 1263) — placards & SCDF licensed prime mover required!', conf: 99 },
      flags: ['dgCargo']
    },
    waAlert: {
      title: '⚠️ Action Required: 2 Issues Caught!',
      text: 'Apex Marine Import 20GP (DG Class 3)\n1) Container HLXU5540219 failed ISO 6346 check (expected last digit 4 → HLXU5540214)\n2) Delivery Time Slot is TBC\nAuto-submit paused for ops review.',
      focusField: 'containerNo'
    }
  }
];

const SIMULATED_INCOMING_EMAIL = {
  id: 'email-4',
  fromName: 'ColdChain Asia SG',
  fromEmail: 'dispatch@coldchainasia.sg',
  toEmail: 'ops@lionporthaulage.sg',
  time: 'Just now',
  unread: true,
  processed: false,
  tag: 'NEW · Reefer -18°C',
  tagClass: 'badge-teal',
  subject: 'NEW JOB: 40RF Reefer Import CMAU8192049 — Tuas Port to Fishery Port Rd',
  attachmentName: 'DO_CMASG773120_Reefer.pdf',
  bodyHtml: `Hi LionPort Ops,

Fresh booking just cleared customs. Please assign prime mover WITH GENSET:

Job Type: <mark data-field="jobType">Import Laden</mark>
Customer: <mark data-field="customer">ColdChain Asia Pte Ltd</mark>
B/L No: <mark data-field="blNumber">CMASG773120</mark> | DO Ref: <mark data-field="doRef">DO-CC-5519</mark>
Vessel / Voyage: <mark data-field="vesselVoyage">CMA CGM MARCO POLO / 088E</mark>
Container: <mark data-field="containerNo">CMAU8192049</mark> (<mark data-field="sizeType">40RF</mark>) | Seal: <mark data-field="sealNo">CM449021</mark>
Gross Weight: <mark data-field="weightKg">24,800</mark> kg

Pickup: <mark data-field="pickupLocation">PSA Tuas Mega Port (Reefer Yard)</mark>
Deliver to: <mark data-field="deliveryAddress">12 Fishery Port Road, Coldroom Bay 3</mark>, Singapore <mark data-field="postalCode">619733</mark>
Date & Window: <mark data-field="requestedDate">07 Dec 2026</mark>, <mark data-field="timeSlot">07:30 - 09:30</mark>
Empty Return: <mark data-field="depot">Eng Kong Container Depot (Tuas)</mark>

Remarks: <mark data-field="remarks">Maintain -18°C continuously with clip-on genset. Live unstuffing at coldroom dock.</mark>`,
  pdfPreview: [
    'REEFER DELIVERY ORDER                    REF: DO-CC-5519',
    'Container: CMAU8192049 | 40RF | Temp: -18°C | Genset Req',
    'Route: PSA Tuas Reefer Yard -> 12 Fishery Port Rd S619733'
  ],
  extracted: {
    jobType: { val: 'Import Laden', conf: 99 },
    customer: { val: 'ColdChain Asia Pte Ltd', conf: 99 },
    blNumber: { val: 'CMASG773120', conf: 99 },
    doRef: { val: 'DO-CC-5519', conf: 99 },
    vesselVoyage: { val: 'CMA CGM MARCO POLO / 088E', conf: 99 },
    containerNo: { val: 'CMAU8192049', conf: 99 },
    sizeType: { val: '40RF', conf: 99 },
    sealNo: { val: 'CM449021', conf: 98 },
    weightKg: { val: '24800', conf: 98 },
    pickupLocation: { val: 'PSA Tuas Mega Port (Reefer Yard)', conf: 99 },
    deliveryAddress: { val: '12 Fishery Port Road, Coldroom Bay 3', conf: 98 },
    postalCode: { val: '619733', conf: 99 },
    depot: { val: 'Eng Kong Container Depot (Tuas)', conf: 98 },
    requestedDate: { val: '07 Dec 2026', conf: 99 },
    timeSlot: { val: '07:30 - 09:30', conf: 99 },
    remarks: { val: 'Maintain -18°C continuously with clip-on genset. Live unstuffing at coldroom dock.', conf: 99 },
    flags: ['reefer', 'liveUnstuff']
  },
  waAlert: {
    title: '❄️ New Reefer Job Auto-Drafted',
    text: 'Import 40RF CMAU8192049 (ColdChain Asia)\nTuas Reefer Yard → 12 Fishery Port Rd (S619733)\n07 Dec, 07:30–09:30 · Genset -18°C required.',
    focusField: null
  }
};
