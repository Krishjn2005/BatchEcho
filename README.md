# BatchEcho

**Team Hustlers · Pune · INCURSION 2027 · Track 03 Final Hour · FH-2**

A pack is on shelf B2 in May. A June report flags its batch. Can a pharmacist find it without scanning the entire shelf again?

[Open BatchEcho](https://batchecho-hustlers.vercel.app/) · [Watch the walkthrough](https://batchecho-hustlers.vercel.app/video.html) · [Print the training labels](https://batchecho-hustlers.vercel.app/training.pdf) · [Project details](SUBMISSION.md)

![Mobile browser showing Offline batch and a synthetic training label](public/poster.jpg)

**Training prototype only.** This tool checks selected historical Indian quality alerts. A missing entry cannot establish safety, authenticity, approval or current recall status. Check the original source with a pharmacist. Never use this prototype to make dispensing or treatment decisions. Use synthetic packs and fictitious shelf IDs for evaluation. Keep patient and prescription information outside the camera frame.

## Read a strip offline

BatchEcho opens on **Offline batch**, even with a connection. Choose **Type batch**, enter the printed code and tap **Check batch**. Try `TLL-504` as a training example to open June page 4, row 39.

For an image, use **Camera** or **Open photo**. Fill the frame with the printed side of a single strip and avoid reflections. English or Latin lettering works best. **Scan sample** also shows the new details without a camera.

- The app attempts to read a label name, printed amounts, batch, manufacture and expiry months, manufacturer and MRP. These are unverified readings. Amounts are text on the pack and cannot be interpreted as a dose.
- The second section checks the batch against **4,370 records** saved on the device. No brand catalogue is needed to display the text. A missed alert is possible even with a readable photo. A product name or pack design cannot verify a batch.
- If the print is unclear, try **Rotate & read**, **Retake** or **Edit & check**. A partial read can still show the text. RETRY means there is no conclusive result. Date warnings use the device clock. Check all fields against the package before interpreting a match.
- The new camera path uses an additional higher-resolution read on the device. Conflicting batch codes or expiry readings require a user check. A code without supporting detail can trigger review. No photographs or queries are uploaded. The external CDSCO link opens the portal without a search term.

## Identify a medicine online

Open [Identify medicine](https://batchecho-hustlers.vercel.app/#identify). Select **Camera** or **Photos** under either side. One side works. For two photos, use the same pack. Keep private details outside the frame and the lettering upright. Tap **Read medicine name**. Review the suggested name, any visible amounts or composition, and the expandable text from each side.

Choose **Check batch & expiry** when you want to continue. Compare the editable fields with the actual pack. Add a close-up of the stamped batch or type missing details. The app can compare the expiry month alone, but requires a batch to search alerts. A date in the future gives no assurance about quality. If the sides disagree, start again with one pack.

- **Online reading** sends one resized JPEG per side to the same site's `POST /api/identify`. The browser strips file metadata by redrawing the photo. The Vercel function runs Sharp and [PP-OCRv4](https://github.com/PaddlePaddle/PaddleOCR) via ONNX Runtime, with a second pass for coloured ink. The handler returns text and locations, sets no-store, and does not write photos or transcripts to a database, file or log. No third-party recognition API is called. Do not send patient labels, prescriptions or personal information.
- **Limits** include stylised logos, ambiguous letters, glare, tiny print and unsupported scripts. Name selection favours prominent Latin text. A suggested name is a transcription to verify. The system does not look up a drug in a medicine catalogue or infer doses from a brand. Two sides with no common visible identifiers cannot be proven to belong together.
- **Offline batch** uses the separate [on-device workflow](https://batchecho-hustlers.vercel.app/#check). The 4,370 saved records support batch lookup in both modes. A name can appear even if there is no record.

## What to tell judges

**Can a listed batch slip through?** Yes. Each synthetic run had one listed batch labelled NOT LISTED. Glare shortened CG23-0372F to CG2 in the first run and GTL1299 to GTL1 in the repeat. The new rule sends unmatched photo reads of four characters or fewer to RETRY. The original benchmark counts remain unchanged. A longer misread or an alert outside the saved period can still be missed. Check the printed code and the original CDSCO source with a pharmacist.

**How well does it read foil?** In an earlier whole-photo trial all 15 attempts returned RETRY. We retired that set because we could not document reuse rights for every photo. The [replacement log](evaluation/foil-check.csv) covers 15 different Wikimedia Commons photos. Only two have a batch we could transcribe confidently. In offline Chromium, the blue/violet detector read `XFA20002` from a sideways stamp. For the other strip, the first pass made no suggestion. Selecting the black batch line by hand recovered `07E184`. The other 13 control images have no verified reference code and produced no blue-ink suggestion. These development examples do not establish a real-world accuracy rate or a before/after improvement on the same images.

**Try the [offline foil reader](https://batchecho-hustlers.vercel.app/#foil).** Choose **Try real foil** and tap **Find blue or violet print**. Compare the enlarged print against the suggestion, then tick the box and check the batch. For dark ink, tap just before the first character and just after the last, following the direction of the text. The app straightens the line and compares OCR passes locally. If they disagree, type the printed code or retake the photo. A suggested code requires your confirmation before lookup.

**Show manual entry.** On RETRY, tap **Enter batch** or **Edit & check**. Tap the photo to zoom and drag to move it. Copy the visible batch, compare it with the strip and tap **Check batch**. If the print is illegible, leave it unresolved. For a reproducible demo, open **Offline batch → Type batch**, enter `TLL-504` from the June training example, then open the matching source row. Never use the sample code for a different pack. NOT LISTED cannot rule out a missed alert. Check the original report with a pharmacist.

**Phone evidence.** [At 2:54](https://batchecho-hustlers.vercel.app/demo.mp4#t=174) the iPhone shows the manual PDF and local OCR timers. [At 3:07](https://batchecho-hustlers.vercel.app/demo.mp4#t=187) we disable connectivity, reload the cached app in Safari and run five built-in synthetic labels. Two matched and three were unlisted, with a median of 0.77 s. [At 3:33](https://batchecho-hustlers.vercel.app/demo.mp4#t=213) we type `TLL-504`, check the June 2025 citation (page 4, row 39) and apply the saved update that flags shelf B2 in simulated stock. The phone sample timer excludes camera capture.

1. To repeat the phone check, wait for **Offline ready**, enable airplane mode and turn Wi-Fi off. Use **Offline batch → Type batch** to check the printed code. Run the separate training example above, then open **Stock → Apply June update**. Online identification needs a connection.
2. To repeat the timing comparison, open [Tests](https://batchecho-hustlers.vercel.app/#lab) → **Time PDF search** → **Open the June PDF**. Return and tap **Start clock**. Search each code with Find and answer Listed or Absent. Save the final screen with elapsed seconds and score out of ten. The timer includes tab switching.

## Try it in two minutes

1. Use Safari or Chrome to open the app. Wait for **Offline ready**. Reload once while online. Switch on airplane mode, turn Wi-Fi off as well, and reload. A private browser or a webview may restrict storage. On iOS, launch the installed home-screen version online once before disconnecting.
2. Tap **Run five samples**. This uses built-in labels and does not open the camera. Five images with clean, glare, blur and simulated dot printing use the original QR and OCR pass. The app shows each verdict, time and median. The first and fourth are listed.
3. For the camera path, print [the sheet](public/training.pdf) or display [the labels](https://batchecho-hustlers.vercel.app/labels.html) on another screen. Photograph one label at a time, filling the frame evenly. Allow camera access on HTTPS or localhost. Use **Open photo** when direct capture is unavailable.
4. Tap **Type batch → Try unclear digit → Check batch**. The last digit of TLL-50? has several possible matches. Check the printed code before choosing one. Try **GS1 QR**, choose Marathi or Hindi in the top right, and tap **Listen**.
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

Visit [localhost on port 4173](http://127.0.0.1:4173/). Use a fresh origin or clear the previous service worker when comparing builds. The first build copies locked npm assets, generates the project summary, then hashes the offline file list. Deploy the repository root using the included Vercel configuration. It serves **public** and the Node function in **api**. Static-only hosting supports the offline checker only. The local development server handles both modes. The repository includes the demo video. The build generates public/source.zip from tools/source-files.txt, including the video. When adding a new source file, include it in that manifest. The video and ZIP stay outside the offline cache.

## How it works

| Step | Implementation |
| --- | --- |
| Ingest | Python and pdfplumber extract ruled tables, merge split cells, handle named months and split multi-batch cells. Each record retains its PDF, page, row, product, maker, code, dates, lab and reported issue. |
| Distribute | Node signs monthly JSON using Ed25519. The browser verifies the embedded demonstration public key, signature and next month before using a packet. Only public verification material ships. |
| Read | Canvas captures camera or file pixels. The browser reads supported GS1 QR and Data Matrix codes via jsQR and ZXing WASM. If absent, a local Tesseract.js worker uses an English WebAssembly model. Local contrast correction and a second pass on the detected batch line reduce ambiguous reads. |
| Decide | Normalised codes within one edit are ranked using product, manufacturer and expiry. An exact code plus conflicting details, two tied candidates or disagreeing OCR reads trigger review. Insufficient information can return RETRY. No lookup grants approval. |
| Recheck | Stock and audit events are device-local. An accepted packet rechecks saved entries. The user can export a quoted CSV or erase local data. No photos are added to the audit log. |

The mobile web app replaces the proposed native client, ML Kit and SQLite with a browser worker, local OCR, signed JSON and device storage. This makes the prototype testable on iPhone and Android from one link. The parser and signer run at preparation time. Large-scale use would need an indexed ledger, an authorised publisher, key rotation, corrections and withdrawals, full multilingual review, and evaluation on physical packs and phones. The current signed demo chain is additive and month-by-month within 2025. A signature establishes who packaged the local data. CDSCO has not signed these extracted records or endorsed this app.

## Evidence

The walkthrough uses the 4,370-record app. The browser camera sequence uses simulated input and synthetic labels. The iPhone screen recordings show offline use. The stock replay uses historical data and synthetic shelves. The video is edited for time and uses generated narration.

**Film and app photo credit.** [Favipill 800, Howrah, 15 May 2023, 9871](https://commons.wikimedia.org/wiki/File:Favipill_800_-_Favipiravir_Tablets_800_mg_-_Howrah_2023-05-15_9871.jpg) by Biswarup Ganguly, Wikimedia Commons, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The app includes a scaled JPEG. The reader and film also crop, rotate and isolate the ink. Only this example is distributed. The full photo credits, licences, links and checksums are in [foil-check.csv](evaluation/foil-check.csv).

The PDF extraction check covers 180 fields. The synthetic label benchmarks below used the original 178 PDF records. Neither measures accuracy on retail foil.

[Machine-readable summary](public/data/report.json) · [Development records](evaluation/results.json) · [Repeat records](evaluation/repeat.json)

| Evaluation | Outcome |
| --- | --- |
| April central NSQ, extraction holdout | **180/180** checked fields from 60 rows, covering batch, manufacturing month and expiry month only |
| Synthetic development labels, threshold 73 | **91/100** listed alerted, **0/200** non-listed alerted. Eight listed retries and one listed code returned NOT LISTED. There were 74 total retries. |
| Regenerated synthetic labels at the fixed threshold | **87/100** listed alerted, **0/200** non-listed alerted. Twelve listed retries and one listed code returned NOT LISTED. There were 82 total retries. |
| First-read batch-only baseline at the same 1% ceiling | 74/100 in development and 71/100 on repeat, with zero false alerts observed in either set |
| First five warm browser scans, development run | **0.956 s** median. All 300 images had a median of **1.062 s**. |
| Manual search of the June PDF, one team run | **204.41 s** on the in-app timer, including switching tabs and recording responses. **10/10** answers correct. |
| Local phone scan of the same ten codes | **3.49 s** for OCR and lookup on synthetic labels. **10/10** codes read exactly. |
| Previously recorded browser benchmark | **8.217 s** (displayed as 8.22 s). **10/10** codes read exactly. The app shows this reference until a local scan runs. |

The [timing record](evaluation/pdf-find.json) covers one manual test. Both screenshots show that same result. The displayed 58.5× ratio compares the manual task with processing time alone. The scanner timer excludes photo capture, label generation, OCR startup and operator review. This comparison cannot predict how fast a person can check ten physical strips.

The 1% ceiling allows up to two false alerts per 200 non-listed images. The score sweep maximises recall under that ceiling, then prefers fewer false alerts. The selected cutoff was 73. Zero observed false alerts does not imply zero underlying risk. MATCH and NEAR MATCH both count as alerts. A RETRY on a listed batch counts as a miss. The app preserves uncertain cases for review. Scores are ranks, not probabilities.

The development run was used to refine the reader. After observing a truncated three-character read, we added a short-read retry guard before the second run. The repeat uses a different seed with the same template and source pool. It is a reproducibility check with overlapping products, not an independent clinical study. A truncated four-character read still slipped through in the repeat. Short or partial codes need human confirmation. The video presents the development benchmark and a separate, edited offline Chromium session with a simulated video input. The visible camera-path times in that session were 2.00, 1.51, 1.26, 1.25 and 1.09 seconds, median 1.26 seconds. Compute times exclude model startup, camera positioning and user decisions.

## Data and generation

### Additional monthly tables

The [CDSCO NSQ Drugs portal](https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug) supplied 23 public monthly tables from January 2025 through November 2026. We use the All sources filter. This frozen sample contains **4,416 source rows**. We skip **58** rows with unusable or ambiguous identifiers and **166** central lab rows sharing a normalised code with the same month's central PDF. This leaves **4,192** additional records alongside the original **178**. Separate reports can mention the same batch. A record count is not a count of unique packs, brands or recalls. The index does not cover every report. The regulator can issue corrections or add entries later.

The [signed manifest](public/data/nsq.json) contains each source URL and checksum, source row counts, exclusions and checksums for four static data files. The browser checks the project signature and the file digests before activating this snapshot. The project signature does not imply regulator endorsement. Original table order is recorded using one-based row numbers. When checking online, choose the indicated month and search by batch since rows can move. NSQ denotes a reported quality issue. The index cannot determine whether a specific strip is authentic, currently recalled or suitable for use.

To reproduce the additional import in a disposable copy, run <code>node tools/expand.mjs .cache/nsq --download</code> and <code>npm run build</code>. The script only fetches missing responses. It validates each reporting month, trims fields and normalises batch spacing and month formats. It then generates a new demonstration key pair, signs the manifest, saves the public key and discards the private key. Live source rows and ordering may change. Inspect those changes before publishing a new snapshot. No download is needed to run the supplied app.

### Original PDF sample and image benchmark

The five [public CDSCO sources and SHA-256 checksums](public/data/sources.json) cover central NSQ reports for April, May and June 2025, plus May and June spurious reports. The PDFs are in [public/docs](public/docs). NSQ means Not of Standard Quality. Spurious report entries are subject to investigation. The maker can be unknown. Review the original report and any firm response.

The five tables have 179 source rows. Three entries without batch numbers are kept in [the review file](evaluation/review.json). Two extra batch identifiers from multi-batch rows bring the searchable count to 178. [April reference values](evaluation/gold.txt) were checked separately against the source. The parser is specific to these layouts. Product and maker fields are outside the 180-field accuracy claim.

No organiser dataset was supplied. Each run generates 100 synthetic labels with listed batch strings and 200 with non-listed strings. Negative examples change one character for 50 labels, two for 50, and all characters for 100. We check generated strings against the 178-record PDF ledger. Half the negatives get a different expiry. Each print condition contains 25 positives and 50 negatives. The deterministic Canvas renderer uses a fixed layout, abbreviated context fields, glare, blur and a dot-grid effect. Camera skew, crumpled foil, handwriting, look-alike packaging and real lighting are underrepresented. No real personal information or payments are used.

## Reproduce the optional checks

With Python 3.12 in a virtual environment, run these commands from the project folder after the Node build. Python is needed only for data preparation and browser tests. Chromium 138.0.7204.0 produced the recorded results. The default Playwright browser may differ. Set CHROME to the path of an alternative Chromium executable to override it.

```sh
python -m pip install -r requirements.txt
python -m playwright install chromium
python tools/check-browser.py
python tools/check-photos.py
python tools/bench.py --smoke
python tools/bench.py
python tools/bench.py --repeat
node tools/report.mjs
npm run build
npm test
```

**Replay the foil test.** After setup, run `python tools/check-foils.py` to check the bundled real photo offline, including the confirmation step. For all 15 run `python tools/check-foils.py --download` or use `--local DIR` with `foil-01.jpg` through `foil-15.jpg`. Downloads require an internet connection. A changed hash or unavailable image fails the replay. The browser goes offline after caching the app.

The replay checks the blue/violet suggestion for each file. For the second photo it also replays the recorded selection (two endpoints and line height in pixels). The assisted read depends on a person identifying the right line. Blank expected codes denote controls. The other 14 files are referenced at their sources and are excluded from the app, film and source ZIP.

The photo test imports six synthetic PNGs through the mobile file input offline, checks read-back, manual correction and the new portal lookup, and makes no claim of physical-device validation. The two full runs overwrite the local measurement files. Performance and observed OCR can vary by device and browser. The benchmark browser fulfils requests from local files. The separate smoke test reloads the app from a service worker with network access disabled, checks the five verdicts, QR, ambiguity, update rejection, source PDF, CSV export, timer and language switches.

To re-extract the included source PDFs in a disposable copy, run `python tools/ledger.py`, then `node tools/sign.mjs` and `npm run build`. Signing creates a fresh demonstration key unless BATCHECHO_PRIVATE_KEY_FILE names a local Ed25519 private key. The fresh key is discarded after signing. This replaces the local demo trust root and all three packets. Never commit a private key. Clear old site storage before switching roots.

## Credits and scope

The team used AI assistance for implementation, testing, documentation and the narrated walkthrough. Audio prompts were generated locally with eSpeak NG. Optional regeneration with `python tools/audio.py` uses espeakng-loader 0.2.4 and FFmpeg. Narration uses Piper with the Lessac English voice. The server uses Sharp, onnxruntime-web and the PP-OCRv4 models from @gutenye/ocr-models. The browser dependencies and bundled assets include Tesseract.js, English trained data, jsQR, zxing-wasm, @noble/ed25519, Lucide, DM Sans, Newsreader and Roboto Mono. The build copies dependency notices to public/licenses. Public PDFs and third-party assets remain attributable to their publishers.
