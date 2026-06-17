# FontSMART — Scan, Metadata, Audit, Risk-rate & Track

A **web-based font audit dashboard** that scans websites, Android APKs, iOS IPAs, and documents (PDF, DOCX, PPTX) to detect every font in use — including fonts that have been renamed, aliased, or obfuscated — and classifies each one by license risk.

---

## Features

- **Web scan** — intercepts all `@font-face` declarations via headless Chromium, reads real binary name tables
- **APK scan** — opens the APK as a ZIP, parses every TTF/OTF/WOFF/WOFF2 inside
- **IPA scan** — same approach for iOS `.ipa` archives
- **Document scan** — extracts fonts from `.pdf`, `.docx`, and `.pptx` files (content-only; theme defaults excluded)
- **Obfuscated font detection** — extracts Vendor ID (OS/2), manufacturer, description, and unique ID to identify fonts even when the name table has been deliberately stripped or hashed
- **License risk scoring** — classifies every font as `low / medium / high / review` based on embedded metadata, known catalog, and CDN origin
- **CSS family tag cloud** — clickable family name pills in the summary, colour-coded by risk, for one-click filtering
- **Font family accordion** — groups results by CSS family name with embedded vs referenced sub-sections
- **Export** — download the full audit as **CSV**, **JSON**, **Excel**, or **PDF** (Roboto embedded, Apache 2.0 licensed)
- **Scan history** — last 20 scans stored in-session; one-click re-open
- **Dark / light theme**

---

## How It Works

Every TTF, OTF, WOFF, and WOFF2 file contains a mandatory **`name` table** (OpenType spec) that stores the font's real identity — family name, PostScript name, copyright, license URL, designer — independent of:

- The filename (`brand-font.ttf` could secretly be `Roboto-Bold.ttf`)
- The CSS `font-family` alias (`"MyFont"` could alias `Inter`)
- The Android `res/font` XML declaration

Font Scanner reads these embedded name tables and runs each font through a multi-step classifier:

1. CDN / service detection (Google Fonts, Typekit, Bunny Fonts, …)
2. License URL classification from font binary metadata
3. Copyright text pattern matching
4. Known open-source / commercial catalog lookup
5. OS system font detection per platform
6. Mismatch / stripped-metadata flagging

### Obfuscated Fonts

Some APKs and IPAs deliberately rename font files and overwrite `name` table entries with short hash strings (e.g. `1K`, `41`, `7e`) to obscure the real font identity. Font Scanner detects this pattern and surfaces additional identity clues from fields that survive obfuscation:

| Field            | OpenType location | Notes                                                                      |
| ---------------- | ----------------- | -------------------------------------------------------------------------- |
| **Vendor ID**    | OS/2 `achVendID`  | 4-char foundry code — almost never touched by obfuscation tools            |
| **Manufacturer** | name table ID 8   | Set by foundry at creation time                                            |
| **Description**  | name table ID 10  | Sometimes contains the original font name or project description           |
| **Unique ID**    | name table ID 3   | Often `"Monotype: Arial Regular: 1993"` — directly names the original font |

When an obfuscated name is detected the evidence panel shows a warning and all available identity clues.

---

## Requirements

- **Node.js** >= 16.0.0
- npm

> Puppeteer downloads a bundled Chromium on first install (~170 MB). Required for web scanning only.

---

## Installation

```bash
git clone <repo-url>
cd FontScanner
npm install
```

---

## Running the Dashboard

```bash
node server.js
```

Open **http://localhost:3000** in your browser.

---

## Scanning

### Website

Enter a URL (e.g. `https://stripe.com`) in the **Website** tab and click **Scan Website**. The scanner uses headless Chromium to intercept every font file the page loads, then reads the binary name table from each one.

### Android APK

Drag-and-drop or select an `.apk` file (up to 150 MB) in the **Android APK** tab.

- No Java / apktool required — the APK is opened as a ZIP
- Finds fonts in `assets/`, `res/font/`, `res/raw/`, and anywhere else in the archive
- Parses `res/font/*.xml` (Android Binary XML) for font-family declarations
- Detects obfuscated name tables and surfaces Vendor ID, manufacturer, and description as identity clues

### iOS / macOS IPA

Drag-and-drop an `.ipa` file (up to 150 MB) in the **iOS / macOS IPA** tab.

- Scans `Payload/*.app/`, `Payload/*.app/Frameworks/`, and nested paths
- Reads `Info.plist` (binary and XML) for app metadata
- Same obfuscation detection as APK

### Document (PDF / DOCX / PPTX)

Drag-and-drop a `.pdf`, `.docx`, or `.pptx` file (up to 100 MB) in the **Document** tab.

- **PDF** — three-pass regex scan over raw bytes: `/BaseFont`, `/FontDescriptor`/`FontFile`, `/Type /Font`; distinguishes embedded (binary present) vs referenced (viewer-provided) fonts
- **DOCX / PPTX** — extracts embedded TTF/OTF/WOFF/WOFF2 binaries from the OOXML ZIP; detects referenced fonts from run-level `w:rFonts` attributes in content files (`document.xml`, `styles.xml`, `header*.xml`, `footer*.xml`, etc.) and from `<a:latin typeface>` in slide content XMLs — **theme defaults and font substitution registries are excluded** to avoid false positives

> **Note on PDF Standard 14 fonts** (Helvetica, Times-Roman, Courier, Symbol, ZapfDingbats and their variants): these appear as _referenced_ fonts in every PDF. They are defined in ISO 32000 and supplied by the viewer — document creators do not need a license. Font Scanner scores them as **LOW RISK / PDF Standard Font**.

---

## Dashboard UI

After a scan completes the results section is structured into three parts to minimise scrolling:

### 1 — Summary bar

Stat cards (Total fonts, Embedded, Open Source, Commercial, Unknown, Mismatches) and risk counters (High / Review / Medium / Low) in one compact row. Click any card to instantly filter the inventory table.

### 2 — CSS family tag cloud

One clickable pill per CSS font family, sorted by worst risk and colour-coded by risk level. Click a tag to filter the table; click again to clear. Sits immediately below the summary so the most important facts are visible above the fold.

### 3 — Font Families accordion (collapsed by default)

Expands to show a card grid grouped by CSS family name. Each card splits the variants into:

- **Embedded** — font binary is physically inside the file (green dot)
- **Referenced** — font is declared but not embedded; relies on the viewer/OS (grey dot)

### 4 — Inventory table

Column order: **Details · Risk · Family (CSS) · Format · Source · License · Badges · Binary Name**

- **Details** is in the first column so users can expand evidence without scrolling right.
- **Binary Name** is last — it is supplementary context, not a primary audit field.

---

## Risk Levels

| Level    | Meaning                                                                         |
| -------- | ------------------------------------------------------------------------------- |
| `low`    | Open-source, system, or PDF-standard font — clear evidence of free/open license |
| `medium` | Partial evidence; manual confirmation recommended                               |
| `high`   | Known commercial / proprietary font embedded without clear license              |
| `review` | Unknown origin, stripped/obfuscated metadata, or name mismatch                  |

---

## Evidence Panel

Click **▶ Show** on any font row to expand the evidence panel. Fields shown:

| Field            | Description                                                    |
| ---------------- | -------------------------------------------------------------- |
| Copyright        | Verbatim copyright string from the name table                  |
| License URL      | Embedded license URL (OFL, Apache, commercial, etc.)           |
| Vendor ID (OS/2) | 4-char foundry code — resolved to foundry name when recognised |
| Manufacturer     | Foundry name from name table ID 8                              |
| Description      | Free-text description from name table ID 10                    |
| Unique ID        | Unique font identifier from name table ID 3                    |
| Version          | Font version string                                            |
| PostScript Name  | Canonical PostScript name (e.g. `Roboto-Bold`)                 |
| Full Name        | Human-readable full name (e.g. `Roboto Bold`)                  |
| File Size        | Size of the font binary                                        |
| Glyphs           | Total glyph count                                              |
| Location         | Path inside the archive or URL                                 |

---

## Audit Export

From the results panel, click **Export Excel** or **Export PDF**.

- **Excel** — full font inventory with all audit fields (SheetJS, client-side)
- **PDF** — landscape A4 table; the exported file embeds **Roboto** (Apache 2.0, Google Fonts) so the PDF itself is free from any proprietary font binary

---

## UI Fonts

The dashboard UI uses only free, open-source fonts loaded from Google Fonts:

| Font           | License | Use              |
| -------------- | ------- | ---------------- |
| Inter          | OFL 1.1 | UI / body text   |
| JetBrains Mono | OFL 1.1 | Monospace / code |

---

## Project Structure

```
FontScanner/
├── server.js                   ← Express HTTP server + REST API
├── index.js                    ← CLI entry point (legacy; web/APK/IPA)
├── package.json
├── public/
│   ├── index.html              ← Dashboard UI
│   ├── app.js                  ← Frontend logic (scan, render, export)
│   ├── style.css               ← Dark/light theme
│   └── fonts/
│       ├── Roboto-Regular.ttf  ← Embedded in PDF exports (Apache 2.0)
│       └── Roboto-Bold.ttf
└── lib/
    ├── fontMetaReader.js       ← Unified font binary parser (TTF/OTF/WOFF/WOFF2)
    ├── fontExtractor.js        ← Web scanner (Puppeteer + real-name interception)
    ├── apkScanner.js           ← Android APK scanner
    ├── ipaScanner.js           ← iOS / macOS IPA scanner
    ├── docScanner.js           ← Document scanner (PDF / DOCX / PPTX)
    ├── licenseKnowledgeBase.js ← Font license catalog + CDN registry
    ├── licenseClassifier.js    ← License text/URL classifier
    ├── riskScorer.js           ← Per-font risk scoring + audit summary
    └── reporter.js             ← CLI terminal output formatter
```

---

## API

| Method | Endpoint        | Body              | Description          |
| ------ | --------------- | ----------------- | -------------------- |
| `GET`  | `/`             | —                 | Dashboard HTML       |
| `POST` | `/api/scan/web` | `{ url }`         | Web scan             |
| `POST` | `/api/scan/apk` | `multipart: file` | APK scan             |
| `POST` | `/api/scan/ipa` | `multipart: file` | IPA scan             |
| `POST` | `/api/scan/doc` | `multipart: file` | Document scan        |
| `GET`  | `/api/history`  | —                 | Last 20 scan results |

---

## Dependencies

| Package                     | Purpose                            |
| --------------------------- | ---------------------------------- |
| `express`                   | HTTP server                        |
| `multer`                    | File upload handling               |
| `puppeteer`                 | Headless Chromium for web scanning |
| `opentype.js`               | Parse TTF / OTF / WOFF name tables |
| `adm-zip`                   | Open APK / IPA / OOXML as ZIP      |
| `jspdf` + `jspdf-autotable` | Client-side PDF export             |
| `xlsx` (SheetJS)            | Client-side Excel export           |
| `chalk`                     | Terminal colours (CLI)             |
| `cli-table3`                | Terminal table rendering (CLI)     |
| `yargs`                     | CLI argument parsing               |

---

## Supported Font Formats

| Format          | Parsed           | Notes                                    |
| --------------- | ---------------- | ---------------------------------------- |
| TTF             | ✅ Full metadata | OpenType name table + OS/2 vendor ID     |
| OTF             | ✅ Full metadata | CFF-based OpenType                       |
| WOFF            | ✅ Full metadata | Parsed via `opentype.js`                 |
| WOFF2           | ✅ Full metadata | Brotli-decompressed via `wawoff2`        |
| ODTTF / FNTDATA | ⚠ Name only      | Obfuscated OOXML font (ECMA-376 §17.8.1) |
| EOT             | —                | Legacy IE format, not parsed             |

---

## Detected Font Services (Web)

The web scanner automatically identifies which font CDN is in use:

- Google Fonts
- Adobe Fonts (Typekit)
- Font Awesome
- Bunny Fonts
- Font Squirrel
- Cloud.typography
- Fonts.com

---

## CI/CD Integration

FontScanner's CLI can gate a build pipeline on font licence risk. Pass `--fail-on <level>` and the process exits with code **2** when fonts at or above that risk level are found. Exit 0 means clean; exit 1 means an unrecoverable error.

### Exit codes

| Code | Meaning                                              |
| ---- | ---------------------------------------------------- |
| `0`  | Scan complete — no violations at threshold           |
| `1`  | Fatal error (file not found, parse failure)          |
| `2`  | Violation: fonts at or above `--fail-on` level found |

### `--fail-on` levels

| Level    | Fails when…                                           |
| -------- | ----------------------------------------------------- |
| `none`   | Never fails (default — informational only)            |
| `high`   | Any **high**-risk font is found                       |
| `medium` | Any **medium** or **high**-risk font is found         |
| `review` | Any **review**, **medium**, or **high** font is found |
| `any`    | Same as `review`                                      |

### Example: GitHub Actions

```yaml
name: Font Audit

on: [push, pull_request]

jobs:
  font-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "20"

      - name: Install FontScanner
        run: npm ci

      - name: Audit APK fonts (fail on high risk)
        run: node index.js app/build/outputs/apk/release/app-release.apk --fail-on high --json > font-audit.json

      - name: Upload font audit report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: font-audit
          path: font-audit.json
```

### Example: Shell script / Makefile

```bash
# Fail the build if any high-risk fonts are found
node index.js MyApp.apk --fail-on high
if [ $? -eq 2 ]; then
  echo "Font compliance check FAILED"
  exit 1
fi

# Produce a JSON report alongside your build artifacts
node index.js MyApp.apk --json > dist/font-audit.json
```

### Scanning documents in CI

```bash
node index.js report.pdf --fail-on review --json
node index.js presentation.pptx --fail-on high
```

The `auditSummary` object in the JSON output contains `riskHigh`, `riskMedium`, `riskLow`, `riskReview`, and `total` counts that you can parse with `jq` or any JSON tool:

```bash
node index.js MyApp.apk --json | jq '.auditSummary'
```

---

## CLI Usage (Legacy)

`index.js` is the original command-line interface. The web dashboard (`node server.js`) is the recommended interface.

```bash
node index.js <target> [options]
```

`<target>` is auto-detected:

| Input                                  | Mode                     |
| -------------------------------------- | ------------------------ |
| `https://example.com` or `example.com` | Web scan (Puppeteer)     |
| `path/to/app.apk`                      | Android APK scan         |
| `path/to/app.ipa`                      | iOS / macOS IPA scan     |
| `path/to/file.pdf`                     | PDF document scan        |
| `path/to/file.docx`                    | Word document scan       |
| `path/to/file.pptx`                    | PowerPoint document scan |

### CLI Options

| Flag                | Alias | Default          | Description                                           |
| ------------------- | ----- | ---------------- | ----------------------------------------------------- |
| `--fail-on`         | `-f`  | `none`           | CI/CD gate: `none`, `high`, `medium`, `review`, `any` |
| `--timeout`         | `-t`  | `30000`          | [web] Page load timeout in ms                         |
| `--wait`            | `-w`  | `networkidle2`   | [web] Puppeteer `waitUntil` strategy                  |
| `--show-system`     | `-s`  | `false`          | [web] Include system/fallback fonts                   |
| `--screenshot`      |       | `false`          | [web] Save a screenshot of the page                   |
| `--screenshot-path` |       | `screenshot.png` | [web] Screenshot output path                          |
| `--json`            | `-j`  | `false`          | Output raw JSON instead of tables                     |
| `--help`            | `-h`  |                  | Show help                                             |
| `--version`         |       |                  | Show version                                          |

`--wait` choices: `load`, `domcontentloaded`, `networkidle0`, `networkidle2`

---

## License

FontScanner is released under the [MIT License](LICENSE).

The bundled **Roboto** font files in `public/fonts/` are licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) by Google.
