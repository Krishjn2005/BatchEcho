# BatchEcho | INCURSION 2027

Team Hustlers · Pune · Round 2

**Track 03** — Final Hour (Open Innovation)  
**FH-2** — Last-Mile Recall: Offline Batch Check for Substandard Medicines

## Project title

BatchEcho — Offline medicine batch checks and automatic shelf rechecks

## Description

A batch can reach a pharmacy before it appears in a quality alert. BatchEcho lets a pharmacist or ASHA worker check a printed code against locally saved CDSCO reports, then records the shelf if the user chooses. When a new signed list arrives, the app rechecks saved stock and identifies shelves that need a second look. In our replay, one June alert points straight to shelf B2 without a new scan. When the print is clear, users can review the batch, manufacturer and dates. The prototype opens in Offline batch. Users can type the printed batch or use the camera to check 4,370 records from selected historical CDSCO reports. A missing entry cannot establish medicine safety.

## Features

An optional online reader transcribes names from one or two sides before a batch is needed. Offline camera, photos, GS1 QR, Data Matrix and manual entry support batch lookup. The offline reader can isolate sideways blue or violet stamps. Users can also select a batch line with two taps and verify the enlarged print before lookup. Rotate, correct or rescan unclear labels. While you type a correction, the photo stays on screen and can be zoomed. Conflicting or uncertain reads prompt review. Matches cite a PDF page and row or a monthly CDSCO table. English, Hindi and Marathi voice prompts run locally. Signed monthly updates recheck saved stock. A shelf replay, manufacturer groups, CSV quarantine log, five-pack trial and ten-code comparison let judges inspect the workflow.

## Camera demonstration

Tests includes a five-pack camera trial and a separate ten-pack timer. The capture window uses the camera stream. The ten-pack timer runs from opening the viewfinder to the final verdict, including retakes. The video demonstrates simulated camera input and an iPhone offline reload with built-in synthetic labels. The five-pack physical camera recording and end-to-end camera time are pending.

## Technology stack

JavaScript, CSS, Canvas, Web Workers, WebAssembly, Tesseract.js, jsQR, service workers, Cache Storage and localStorage. Node.js builds the app and signs monthly data with Ed25519. Python and pdfplumber extract PDF tables. Playwright and Chromium run the synthetic image benchmark. Vercel hosts the app and an optional Node function with Sharp, PP-OCRv4 and ONNX Runtime. ZXing WASM reads Data Matrix locally. No paid API key is required.

## Architecture

The extraction script normalises dates, joins split cells and retains PDF page and row references. Node signs the PDF packets and a separate index of monthly CDSCO tables. The browser verifies it before adding records to the local ledger. Offline photos use GS1 decoding or local OCR. For online identification, the browser sends resized photos to a server that returns text and coordinates. The user can review and correct the details before the local check. A candidate search compares the batch, product, maker and expiry. Each update reruns the same decision rules over saved shelves. Staff can record actions and export a CSV. The app does not save photos.

## Data source and evaluation

The app combines 4,192 records from 23 public NSQ tables (Jan 2025–Nov 2026) with 178 records from five CDSCO PDFs. We used our own synthetic benchmark because no common dataset was provided. At a cutoff of 73 tuned on separate images, the full ledger flagged 89/100 listed batches with 0/200 false alerts, within the 1% ceiling. MATCH and NEAR MATCH count as alerts. Ten listed labels returned RETRY and one returned NOT LISTED. Among non-listed labels, 52 required a retry. Exact first-read lookup found 74/100 with no false alerts. Allowing one edit found 96/100 with 37 false alerts. The 300 held-out synthetic labels use clean, blurred, glare and dot-matrix print. Median OCR and lookup time was 1.07 s, excluding capture. The April 2025 extraction check matched 180/180 reference fields for batch, manufacture month and expiry month across 60 rows. These controlled results do not predict retail foil performance. An earlier whole-photo test produced 15 retries in 15 attempts. We retired that set because its reuse terms were unclear. The new offline check uses 15 Commons photos with credits, licences and hashes in evaluation/foil-check.csv. Of two legible examples, one blue stamp was read automatically and one dark code required manual line selection. Both suggestions require confirmation. The 13 controls have no verified reference batch and produced no blue-ink suggestions. Real-world accuracy remains unmeasured. For unclear print, zoom the photo, type the batch or retry. NOT LISTED cannot establish safety. Check the original report with a pharmacist. At 3:07 the iPhone reloads offline and runs five built-in synthetic labels (two matches, three unlisted, 0.77 s median). A separate typed TLL-504 lookup cites page 4, row 39. Applying the saved June update flags shelf B2. The camera sequence uses simulated input. In one team phone test, finding ten codes in the June PDF and recording the answers took 204.41 s with 10/10 correct. Local OCR and lookup took 3.49 s on synthetic labels with the same codes, reading all ten exactly. This excludes photo capture and review. The 8.22 s reference comes from a separate browser benchmark.

## Links

- [Working prototype](https://batchecho-hustlers.vercel.app/)
- [Camera trial](https://batchecho-hustlers.vercel.app/#camera5)
- [Held-out results](https://batchecho-hustlers.vercel.app/#lab)
- [Video with captions](https://batchecho-hustlers.vercel.app/video.html)
- [Training labels](https://batchecho-hustlers.vercel.app/labels.html)
- [GitHub repository](https://github.com/Krishjn2005/BatchEcho)
- [Downloadable source](https://batchecho-hustlers.vercel.app/source.zip)

## Opening pitch

A pharmacist puts a pack on shelf B2 in May. In June, a report flags its batch. How do you find the pack that is already on the shelf? Watch what happens when we apply the update.
