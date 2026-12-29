# BatchEcho | INCURSION 2027

Team Hustlers · Pune · Round 2

**Track 03** — Final Hour (Open Innovation)  
**FH-2** — Last-Mile Recall: Offline Batch Check for Substandard Medicines

## Project title

BatchEcho — Offline medicine batch checks and automatic shelf rechecks

## Description

A batch can reach a pharmacy before it appears in a quality alert. BatchEcho lets a pharmacist or ASHA worker check a printed code against locally saved CDSCO reports, then records the shelf if the user chooses. When a new signed list arrives, the app rechecks saved stock and identifies shelves that need a second look. In our replay, one June alert points straight to shelf B2 without a new scan. When the print is clear, users can review the batch, manufacturer and dates. The prototype opens in Offline batch. Users can type the printed batch or use the camera to check 4,370 records from selected historical CDSCO reports. A missing entry cannot establish medicine safety.

## Features

An optional online reader transcribes names from one or two sides before a batch is needed. Offline camera, photos, GS1 QR, Data Matrix and manual entry support batch lookup. A second photo pass reads small print. Rotate, correct or rescan unclear labels. Conflicting or uncertain reads prompt review. Matches cite a PDF page and row or a monthly CDSCO table. English, Hindi and Marathi voice prompts run locally. Signed monthly updates recheck saved stock. A shelf replay, manufacturer groups, CSV quarantine log, five-pack trial and ten-code comparison let judges inspect the workflow.

## Technology stack

JavaScript, CSS, Canvas, Web Workers, WebAssembly, Tesseract.js, jsQR, service workers, Cache Storage and localStorage. Node.js builds the app and signs monthly data with Ed25519. Python and pdfplumber extract PDF tables. Playwright and Chromium run the synthetic image benchmark. Vercel hosts the app and an optional Node function with Sharp, PP-OCRv4 and ONNX Runtime. ZXing WASM reads Data Matrix locally. No paid API key is required.

## Architecture

The extraction script normalises dates, joins split cells and retains PDF page and row references. Node signs the PDF packets and a separate index of monthly CDSCO tables. The browser verifies it before adding records to the local ledger. Offline photos use GS1 decoding or local OCR. For online identification, the browser sends resized photos to a server that returns text and coordinates. The user can review and correct the details before the local check. A candidate search compares the batch, product, maker and expiry. Each update reruns the same decision rules over saved shelves. Staff can record actions and export a CSV. The app does not save photos.

## Data source and evaluation

The app combines 4,192 records from 23 public NSQ tables (Jan 2025–Nov 2026) with 178 records from five CDSCO PDFs. The original PDF-only benchmark used 100 listed and 200 generated non-listed images. At a score of 73, 91 of 100 listed examples triggered review and 0 of 200 negatives triggered an alert. Retries count as misses on listed packs. Results describe a controlled browser test with a fixed label template. On a second set with the threshold fixed, 87 of 100 triggered review and 0 of 200 negatives triggered an alert. In both synthetic runs one listed code returned NOT LISTED. Foil reading remains weak. We inspected 15 public images of medicine strips and recorded one result per image in an offline browser. All 15 returned RETRY. Some batch stamps are missing or hard to read. The log in evaluation/foil-check.csv measures completion only. On RETRY, choose Enter batch (or Edit & check), copy the code from the physical strip and tap Check batch. If the print is illegible, leave it unresolved. NOT LISTED cannot establish safety. Check the original report with a pharmacist. At 3:07 the iPhone recording shows BatchEcho open in airplane mode. The edited batch UBT20027 from a public strip photo returns NOT LISTED. A separate typed code, TLL-504, matches the June alert on page 4, row 39. The saved June update flags B2 in a simulated inventory. The offline reload was recorded separately in Chromium with a mobile viewport. In one team phone test, finding ten codes in the June PDF and recording the answers took 204.41 s with 10/10 correct. Local OCR and lookup took 3.49 s on synthetic labels with the same codes, reading all ten exactly. This excludes photo capture and review. The 8.22 s reference comes from a separate browser benchmark.

## Links

- [Working prototype](https://batchecho-hustlers.vercel.app/)
- [Video with captions](https://batchecho-hustlers.vercel.app/video.html)
- [Training labels](https://batchecho-hustlers.vercel.app/labels.html)
- [GitHub repository](https://github.com/Krishjn2005/BatchEcho)
- [Downloadable source](https://batchecho-hustlers.vercel.app/source.zip)

## Opening pitch

A pharmacist puts a pack on shelf B2 in May. In June, a report flags its batch. How do you find the pack that is already on the shelf? Watch what happens when we apply the update.
