# LionPort Haulage AI — SG Container Trucking Auto-Fill Mockup

An interactive, zero-backend prototype demonstrating automated job order extraction for a **Singapore short-haul container trucking (haulage)** operation.

## Live Demo

- **Cloudflare Live Web:** https://sg-haulage-autofill-mockup.poinapot.workers.dev

## What It Demonstrates

- **Recommended SG Intake Workflow:** Watch shared **Ops Gmail** directly → extract email & PDF fields → alert ops via **WhatsApp** when review is needed → push verified jobs to **TMS Dispatch Queue** + auto-archive source PDFs to **Google Drive**.
- **3 Realistic SG Trucking Scenarios (Ops Gmail Tab):**
  1. **Clean Import DO (`40HC` `MSCU4829104`)** — PSA Tuas Mega Port → 15 Tuas South Ave 3 (`S637363`), empty return to Cogent Depot.
  2. **Messy Forwarded Chain (`20GP` `OOLU7391028`)** — Export stuffing at **Jurong Island (Banyan Ave)** with a revised date and auto-flagged **Jurong Island Pass** + **Live Stuffing**.
  3. **Safety Catch (`20GP` `HLXU5540219`, DG Class 3)** — Catches a 1-digit container typo via a real **ISO 6346 check-digit validator** (suggests `HLXU5540214`), flags missing time slot, pauses auto-submit, and fires a simulated **WhatsApp Ops Bot alert**.
- **Live Drag-and-Drop PDF / File Parser:** Drop [`sample-delivery-order.pdf`](./sample-delivery-order.pdf) (or any text-selectable `.pdf`, `.txt`, or `.eml`) to extract container numbers, B/L, vessel/voyage, PSA terminals, 6-digit SG postal codes, depots, weights, and operational flags right in the browser.
- **Paste Email / WhatsApp Mode:** Paste messy forwarder emails or Singlish WhatsApp booking messages for live extraction.
- **Dispatch Queue & ROI Counter:** Tracks approved jobs, shows auto-archived Google Drive paths, and estimates time saved vs. manual entry.

## Local Usage

Open `index.html` directly in any modern browser — no build step or API keys required.
