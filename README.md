# BatchEcho

**Team Hustlers · Pune · INCURSION 2027 · Track 03 Final Hour · FH-2**

A pack is on shelf B2 in May. A June report flags its batch. Can a pharmacist find it without scanning the entire shelf again?

[Open BatchEcho](https://batchecho-hustlers.vercel.app/) · [Watch the 3:21 walkthrough](https://batchecho-hustlers.vercel.app/video.html) · [Print the training labels](https://batchecho-hustlers.vercel.app/training.pdf) · [Project details](SUBMISSION.md)

![BatchEcho on a phone, with synthetic training pack](public/poster.jpg)

**Training prototype only.** This is a small historical sample of Indian quality alerts. A missing entry cannot establish safety, authenticity, approval or current recall status. Check the original source with a pharmacist. Never use this prototype to make dispensing or treatment decisions. Use the synthetic packs and fictitious shelf IDs only.

## Try it in two minutes

1. Use Safari or Chrome to open the app. Wait for **Offline ready**. Reload once while online. Switch on airplane mode, turn Wi-Fi off as well, and reload. A private browser or a webview may restrict storage. On iOS, launch the installed home-screen version online once before disconnecting.
2. Tap **Run five scans**. Five images with clean, glare, blur and simulated dot printing pass through the same QR and OCR pipeline as a photo. The app shows each verdict, time and median. The first and fourth are listed.
3. For the camera path, print [the sheet](public/training.pdf) or display [the labels](https://batchecho-hustlers.vercel.app/labels.html) on another screen. Photograph one label at a time, filling the frame evenly. Allow camera access on HTTPS or localhost. Use **Open photo** when direct capture is unavailable.
4. Tap **Type batch → Try unclear digit → Check batch**. The last digit of TLL-50? could be 3 or 4. The app keeps both possibilities for a human to check. Try **GS1 QR**, choose Marathi or Hindi in the top right, and tap **Listen**.
5. In **Stock**, try **Test altered file**, then **Apply June update**. Watch B2 change. This isolated replay uses signed historical packets. It does not roll back your real local list. **Log B2 → Save record → Export log** creates a CSV with a source row and action. **Alerts** groups repeated entries by manufacturer and links every batch to its source.
6. In **Tests**, use **Scan ten** for a local timing run and **Time PDF search** for the human comparison. Open the June report first. Search each displayed code with Find, return to the app and tap Listed or Absent. The timer stops after ten answers. Record the score, elapsed time and phone model. These are local measurements.

## Run locally

Use Node.js 22 or 24 and npm. No API keys, server database or Python installation are needed for the app.

```sh
npm ci
npm run build
npm test
npm start
```

Visit [localhost on port 4173](http://127.0.0.1:4173/). Use a fresh origin or clear the previous service worker when comparing builds. The first build copies locked npm assets, generates the project summary, then hashes the offline file list. Serve the **public** directory at the root of an HTTPS origin. The included Vercel configuration covers a static deployment. The public walkthrough and ZIP are hosted separately from the core offline cache. The video page references the published MP4. Internet is needed to watch it.

## How it works

| Step | Implementation |
| --- | --- |
| Ingest | Python and pdfplumber extract ruled tables, merge split cells, handle named months and split multi-batch cells. Each record retains its PDF, page, row, product, maker, code, dates, lab and reported issue. |
| Distribute | Node signs monthly JSON using Ed25519. The browser verifies the embedded demonstration public key, signature and next month before using a packet. Only public verification material ships. |
| Read | Canvas captures camera or file pixels. jsQR tries supported GS1 fields for batch and expiry. If absent, a local Tesseract.js worker uses an English WebAssembly model. Local contrast correction and a second pass on the detected batch line reduce ambiguous reads. |
| Decide | Normalised codes within one edit are ranked using product, manufacturer and expiry. An exact code plus conflicting details, two tied candidates or disagreeing OCR reads trigger review. Insufficient information can return RETRY. No lookup grants approval. |
| Recheck | Stock and audit events are device-local. An accepted packet rechecks saved entries. The user can export a quoted CSV or erase local data. Files and camera frames stay in memory, outside the audit log. |

The mobile web app replaces the proposed native client, ML Kit and SQLite with a browser worker, local OCR, signed JSON and device storage. This makes the prototype testable on iPhone and Android from one link. The parser and signer run at preparation time. Large-scale use would need an indexed ledger, an authorised publisher, key rotation, corrections and withdrawals, full multilingual review, and evaluation on physical packs and phones. The current signed demo chain is additive and month-by-month within 2025. A signature establishes who packaged the local data. CDSCO has not signed these extracted records or endorsed this app.

## Evidence

[Machine-readable summary](public/data/report.json) · [Development records](evaluation/results.json) · [Repeat records](evaluation/repeat.json) · [PDF search trace](evaluation/pdf-find.json)

| Evaluation | Outcome |
| --- | --- |
| April central NSQ, extraction holdout | **180/180** checked fields from 60 rows, covering batch, manufacturing month and expiry month only |
| Development images, threshold 73 | **91/100** listed alerted, **0/200** non-listed alerted. Eight listed retries and one listed code returned NOT LISTED. There were 74 total retries. |
| Regenerated images at the fixed threshold | **87/100** listed alerted, **0/200** non-listed alerted. Twelve listed retries and one listed code returned NOT LISTED. There were 82 total retries. |
| First-read batch-only baseline at the same 1% ceiling | 74/100 in development and 71/100 on repeat, with zero false alerts observed in either set |
| First five warm browser scans, development run | **0.956 s** median. All 300 images had a median of **1.062 s**. |
| Ten pre-positioned images | **8.217 s** summed recognition and lookup. All ten codes read exactly. |
| Ten individual PDF finds | **27.92 s** for an AI agent using PyMuPDF one code at a time, including interaction and tool latency. The human stopwatch comparison is outstanding. No human speedup claim. |

The 1% ceiling allows up to two false alerts per 200 non-listed images. The score sweep maximises recall under that ceiling, then prefers fewer false alerts. The selected cutoff was 73. Zero observed false alerts does not imply zero underlying risk. MATCH and NEAR MATCH both count as alerts. A RETRY on a listed batch counts as a miss. The app preserves uncertain cases for review. Scores are ranks, not probabilities.

The development run was used to refine the reader. After observing a truncated three-character read, we added a short-read retry guard before the second run. The repeat uses a different seed with the same template and source pool. It is a reproducibility check with overlapping products, not an independent clinical study. A truncated four-character read still slipped through in the repeat. Short or partial codes need human confirmation. The video presents the development benchmark and a separate, edited offline Chromium session with a simulated video input. The visible camera-path times in that session were 2.00, 1.51, 1.26, 1.25 and 1.09 seconds, median 1.26 seconds. Compute times exclude model startup, camera positioning and user decisions. A physical airplane-mode run and human timing remain to be recorded.

## Data and generation

The five [public CDSCO sources and SHA-256 checksums](public/data/sources.json) cover central NSQ reports for April, May and June 2025, plus May and June spurious reports. The PDFs are in [public/docs](public/docs). NSQ means Not of Standard Quality. Spurious report entries are subject to investigation. The maker can be unknown. Review the original report and any firm response.

The five tables have 179 source rows. Three entries without batch numbers are kept in [the review file](evaluation/review.json). Two extra batch identifiers from multi-batch rows bring the searchable count to 178. [April reference values](evaluation/gold.txt) were checked separately against the source. The parser is specific to these layouts. Product and maker fields are outside the 180-field accuracy claim.

No organiser dataset was supplied. Each run generates 100 synthetic labels with listed batch strings and 200 with non-listed strings. Negative examples change one character for 50 labels, two for 50, and all characters for 100. We check generated strings against the whole ledger. Half the negatives get a different expiry. Each print condition contains 25 positives and 50 negatives. The deterministic Canvas renderer uses a fixed layout, abbreviated context fields, glare, blur and a dot-grid effect. Camera skew, crumpled foil, handwriting, look-alike packaging and real lighting are underrepresented. No real personal information or payments are used.

## Reproduce the optional checks

With Python 3.12 in a virtual environment, run these commands from the project folder after the Node build. Python is needed only for data preparation and browser tests. Chromium 138.0.7204.0 produced the recorded results. The default Playwright browser may differ. Set CHROME to the path of an alternative Chromium executable to override it.

```sh
python -m pip install -r requirements.txt
python -m playwright install chromium
python tools/check-browser.py
python tools/bench.py --smoke
python tools/bench.py
python tools/bench.py --repeat
node tools/report.mjs
npm run build
npm test
```

The two full runs overwrite the local measurement files. Performance and observed OCR can vary by device and browser. The benchmark browser fulfils requests from local files. The separate smoke test reloads the app from a service worker with network access disabled, checks the five verdicts, QR, ambiguity, update rejection, source PDF, CSV export, timer and language switches.

To re-extract the included source PDFs in a disposable copy, run `python tools/ledger.py`, then `node tools/sign.mjs` and `npm run build`. Signing creates a fresh demonstration key unless BATCHECHO_PRIVATE_KEY_FILE names a local Ed25519 private key. The fresh key is discarded after signing. This replaces the local demo trust root and all three packets. Never commit a private key. Clear old site storage before switching roots.

## Credits and scope

The team used AI assistance for implementation, testing, documentation and the narrated walkthrough. Audio prompts were generated locally with eSpeak NG. Optional regeneration with `python tools/audio.py` uses espeakng-loader 0.2.4 and FFmpeg. Narration uses Piper with the Lessac English voice. The browser dependencies and bundled assets include Tesseract.js, English trained data, jsQR, @noble/ed25519, Lucide, DM Sans, Newsreader and Roboto Mono. The build copies dependency notices to public/licenses. Public PDFs and third-party assets remain attributable to their publishers.
