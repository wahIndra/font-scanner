"use strict";
/* ═══════════════════════════════════════════════════════════
   Font Scanner Dashboard — app.js
═══════════════════════════════════════════════════════════ */

// ── Theme ─────────────────────────────────────────────────────────────────────
const themeToggle = document.getElementById("themeToggle");
const themeIcon = themeToggle.querySelector(".theme-icon");

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  themeIcon.textContent = theme === "dark" ? "🌙" : "☀️";
  localStorage.setItem("fs-theme", theme);
}

themeToggle.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  applyTheme(current === "dark" ? "light" : "dark");
});

// Apply saved theme on load
applyTheme(localStorage.getItem("fs-theme") || "dark");

// ── Guide modal ───────────────────────────────────────────────────────────────
(function initGuide() {
  const overlay = document.getElementById("guideOverlay");
  const closeBtn = document.getElementById("guideClose");
  const openBtn = document.getElementById("guideBtn");
  const tabs = overlay.querySelectorAll(".guide-tab");
  const panels = overlay.querySelectorAll(".guide-panel");

  function openGuide(tabKey) {
    overlay.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    if (tabKey) switchTab(tabKey);
  }

  function closeGuide() {
    overlay.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function switchTab(key) {
    tabs.forEach((t) =>
      t.classList.toggle("active", t.dataset.guideTab === key),
    );
    panels.forEach((p) =>
      p.classList.toggle("active", p.dataset.guidePanel === key),
    );
  }

  openBtn.addEventListener("click", () => openGuide());
  closeBtn.addEventListener("click", closeGuide);

  // Close on backdrop click
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeGuide();
  });

  // Close on Escape
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !overlay.classList.contains("hidden"))
      closeGuide();
  });

  // Tab switching
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => switchTab(tab.dataset.guideTab));
  });
})();

// ── Mode tabs ─────────────────────────────────────────────────────────────────
const modeTabs = document.querySelectorAll(".mode-tab");
const webForm = document.getElementById("webForm");
const apkForm = document.getElementById("apkForm");
const ipaForm = document.getElementById("ipaForm");
const docForm = document.getElementById("docForm");

const forms = { web: webForm, apk: apkForm, ipa: ipaForm, doc: docForm };
let currentMode = "web";

// ── Export state ──────────────────────────────────────────────────────────────
let lastScanResult = null;
let lastScanType = null;

modeTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const mode = tab.dataset.mode;
    currentMode = mode;
    modeTabs.forEach((t) => {
      t.classList.toggle("active", t.dataset.mode === mode);
      t.setAttribute("aria-selected", t.dataset.mode === mode);
    });
    Object.entries(forms).forEach(([key, form]) => {
      form.classList.toggle("active-form", key === mode);
    });
  });
});

// ── Drop zones ────────────────────────────────────────────────────────────────
function initDropZone(dropZoneId, fileInputId, fileNameId, acceptExts) {
  const zone = document.getElementById(dropZoneId);
  const fileInput = document.getElementById(fileInputId);
  const label = document.getElementById(fileNameId);

  function setFile(file) {
    const ext = file.name.split(".").pop().toLowerCase();
    if (!acceptExts.includes(ext)) {
      showError(
        `Only ${acceptExts.map((e) => "." + e).join(", ")} files are accepted.`,
      );
      return false;
    }
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;
    label.textContent = file.name;
    zone.classList.add("has-file");
    return true;
  }

  zone.addEventListener("click", (e) => {
    if (e.target === fileInput) return; // input overlay handles its own click
    fileInput.click();
  });
  zone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") fileInput.click();
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files[0]) {
      label.textContent = fileInput.files[0].name;
      zone.classList.add("has-file");
    } else {
      label.textContent = "No file chosen";
      zone.classList.remove("has-file");
    }
  });

  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("drag-over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("drag-over");
    const file = e.dataTransfer.files[0];
    if (file) setFile(file);
  });
}

initDropZone("apkDropZone", "apkFileInput", "apkFileName", ["apk"]);
initDropZone("ipaDropZone", "ipaFileInput", "ipaFileName", ["ipa"]);
initDropZone("docDropZone", "docFileInput", "docFileName", [
  "pdf",
  "docx",
  "pptx",
]);

// ── UI helpers ────────────────────────────────────────────────────────────────
const scanConsole = document.getElementById("scanConsole");
const scanConsoleBody = document.getElementById("scanConsoleBody");
const errorBanner = document.getElementById("errorBanner");
const errorMessage = document.getElementById("errorMessage");
const results = document.getElementById("results");

document.getElementById("errorClose").addEventListener("click", () => {
  errorBanner.classList.add("hidden");
});

function showError(msg) {
  errorMessage.textContent = msg;
  errorBanner.classList.remove("hidden");
  results.classList.add("hidden");
}

function hideError() {
  errorBanner.classList.add("hidden");
}

// ── Console log definitions per scan type ────────────────────────────────
const CONSOLE_MSGS = {
  web: [
    ["INFO", "Launching headless Chromium…"],
    ["FETCH", "Navigating to target URL…"],
    ["WAIT", "Waiting for network idle…"],
    ["PARSE", "Extracting computed font stacks…"],
    ["PARSE", "Reading @font-face declarations…"],
    ["SCAN", "Fetching font file metadata (name tables)…"],
    ["CHECK", "Cross-referencing CSS names vs binary…"],
  ],
  apk: [
    ["INFO", "Opening APK archive…"],
    ["EXTRACT", "Unzipping font assets from /res/ and /assets/…"],
    ["READ", "Parsing OpenType/TrueType name tables…"],
    ["CHECK", "Cross-referencing declared vs embedded names…"],
    ["PARSE", "Reading res/font XML definitions…"],
  ],
  ipa: [
    ["INFO", "Opening IPA archive…"],
    ["EXTRACT", "Locating .app bundle inside the IPA…"],
    ["READ", "Parsing font binary name tables…"],
    ["CHECK", "Cross-referencing font family names…"],
    ["PARSE", "Collecting app metadata (Info.plist)…"],
  ],
  doc: [
    ["INFO", "Opening document file…"],
    ["PARSE", "Extracting font references from document structure…"],
    ["SCAN", "Reading embedded font binaries…"],
    ["CHECK", "Cross-referencing names vs license knowledge base…"],
  ],
};

let _consoleTimer = null;
let _consoleMsgIdx = 0;
let _cursEl = null;
let _scanFailed = false;

function addLog(level, msg) {
  const now = new Date();
  const ts = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
  if (_cursEl) {
    _cursEl.remove();
    _cursEl = null;
  }
  const line = document.createElement("div");
  line.className = "log-line";
  const timeEl = document.createElement("span");
  timeEl.className = "log-time";
  timeEl.textContent = ts;
  const lvlEl = document.createElement("span");
  lvlEl.className = `log-level log-level-${level.toLowerCase()}`;
  lvlEl.textContent = `[${level}]`;
  const msgEl = document.createElement("span");
  msgEl.className = "log-msg";
  msgEl.textContent = msg;
  line.append(timeEl, lvlEl, msgEl);
  if (level !== "DONE" && level !== "ERROR") {
    _cursEl = document.createElement("span");
    _cursEl.className = "log-cursor";
    msgEl.appendChild(_cursEl);
  }
  scanConsoleBody.appendChild(line);
  scanConsoleBody.scrollTop = scanConsoleBody.scrollHeight;
}

function setScanning() {
  _scanFailed = false;
  _consoleMsgIdx = 0;
  _cursEl = null;
  scanConsoleBody.innerHTML = "";
  scanConsole.classList.remove("hidden");
  results.classList.add("hidden");
  const msgs = CONSOLE_MSGS[currentMode] || CONSOLE_MSGS.web;
  function fire() {
    if (_consoleMsgIdx < msgs.length) {
      addLog(msgs[_consoleMsgIdx][0], msgs[_consoleMsgIdx][1]);
      _consoleMsgIdx++;
    }
  }
  fire();
  _consoleTimer = setInterval(fire, 1400);
  document.querySelectorAll(".btn-primary").forEach((b) => (b.disabled = true));
}

function stopScanning() {
  if (_consoleTimer) {
    clearInterval(_consoleTimer);
    _consoleTimer = null;
  }
  addLog(
    _scanFailed ? "ERROR" : "DONE",
    _scanFailed ? "Scan failed." : "Scan complete ✓",
  );
  document
    .querySelectorAll(".btn-primary")
    .forEach((b) => (b.disabled = false));
  setTimeout(() => {
    scanConsole.classList.add("hidden");
    scanConsoleBody.innerHTML = "";
  }, 2500);
}

// ── Form submissions ──────────────────────────────────────────────────────────
webForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideError();
  const url = document.getElementById("urlInput").value.trim();
  if (!url) return showError("Please enter a URL.");

  setScanning();
  try {
    const res = await fetch("/api/scan/web", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        timeout: Number(document.getElementById("webTimeout").value),
        waitUntil: document.getElementById("webWaitUntil").value,
        showSystem: document.getElementById("webShowSystem").checked,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || "Scan failed.");
      return;
    }
    renderAuditResults(data.result, "web", data.id);
  } catch (err) {
    _scanFailed = true;
    showError("Network error: " + err.message);
  } finally {
    stopScanning();
  }
});

apkForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideError();
  const fileInput = document.getElementById("apkFileInput");
  if (!fileInput.files.length) return showError("Please select an APK file.");

  setScanning();
  try {
    const fd = new FormData(apkForm);
    const res = await fetch("/api/scan/apk", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || "Scan failed.");
      return;
    }
    renderAuditResults(data.result, "apk", data.id);
  } catch (err) {
    _scanFailed = true;
    showError("Network error: " + err.message);
  } finally {
    stopScanning();
  }
});

ipaForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideError();
  const fileInput = document.getElementById("ipaFileInput");
  if (!fileInput.files.length) return showError("Please select an IPA file.");

  setScanning();
  try {
    const fd = new FormData(ipaForm);
    const res = await fetch("/api/scan/ipa", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || "Scan failed.");
      return;
    }
    renderAuditResults(data.result, "ipa", data.id);
  } catch (err) {
    _scanFailed = true;
    showError("Network error: " + err.message);
  } finally {
    stopScanning();
  }
});

docForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideError();
  const fileInput = document.getElementById("docFileInput");
  if (!fileInput.files.length)
    return showError("Please select a document file.");

  setScanning();
  try {
    const fd = new FormData(docForm);
    const res = await fetch("/api/scan/doc", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || "Scan failed.");
      return;
    }
    renderAuditResults(data.result, "doc", data.id);
  } catch (err) {
    _scanFailed = true;
    showError("Network error: " + err.message);
  } finally {
    stopScanning();
  }
});

// ── Clear results ─────────────────────────────────────────────────────────────
document.getElementById("clearResults").addEventListener("click", () => {
  results.classList.add("hidden");
  const scanPanel = document.querySelector(".scan-panel");
  if (scanPanel) scanPanel.classList.remove("scan-panel--collapsed");
});

// ── New Scan button (in results nav) ─────────────────────────────────────────
document.getElementById("newScanBtn").addEventListener("click", () => {
  const scanPanel = document.querySelector(".scan-panel");
  if (scanPanel) {
    scanPanel.classList.remove("scan-panel--collapsed");
    scanPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

// ── Sticky nav active-link observer ──────────────────────────────────────────
let _rnavObserver = null;
function _initResultsNavObserver() {
  if (_rnavObserver) _rnavObserver.disconnect();
  const sections = [
    { id: "sec-summary", href: "#sec-summary" },
    { id: "sec-families", href: "#sec-families" },
    { id: "sec-inventory", href: "#sec-inventory" },
    { id: "sec-details", href: "#sec-details" },
  ];
  const links = document.querySelectorAll(".rnav-link");
  _rnavObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          const id = e.target.id;
          links.forEach((l) =>
            l.classList.toggle("active", l.getAttribute("href") === "#" + id),
          );
        }
      });
    },
    { rootMargin: "-50% 0px -45% 0px" },
  );
  sections.forEach(({ id }) => {
    const el = document.getElementById(id);
    if (el) _rnavObserver.observe(el);
  });
}

// ── License classifier (client-side mirror) ───────────────────────────────────
function classifyLicenseLabel(font) {
  const license = font.licenseURL || "";
  const copyright = font.copyright || "";
  const family = (font.realFamily || font.family || "").toLowerCase();

  const FREE_PATTERNS = [
    /scripts\.sil\.org|sil\.org\/licenses\/ofl/i,
    /opensource\.org\/licenses/i,
    /apache\.org\/licenses/i,
    /creativecommons\.org\/licenses/i,
    /fonts\.google\.com/i,
    /ubuntu\.com\/legal\/font-licence/i,
    /github\.com/i,
  ];
  const PAID_PATTERNS = [
    /typography\.com/i,
    /myfonts\.com/i,
    /fontshop\.com/i,
    /fonts\.com\/license/i,
    /monotype\.com/i,
    /linotype\.com/i,
    /adobe\.com/i,
    /emigre\.com/i,
    /commercialtype\.com/i,
    /klim\.co\.nz/i,
    /typotheque\.com/i,
    /fontspring\.com/i,
  ];
  const FREE_FAMILIES = [
    "roboto",
    "inter",
    "open sans",
    "lato",
    "montserrat",
    "oswald",
    "raleway",
    "poppins",
    "nunito",
    "ubuntu",
    "noto sans",
    "noto serif",
    "source sans",
    "source serif",
    "fira sans",
    "fira code",
    "inconsolata",
    "work sans",
    "rubik",
    "quicksand",
    "merriweather",
    "playfair display",
    "bitter",
    "cabin",
    "libre franklin",
    "libre baskerville",
    "crimson text",
    "eb garamond",
    "pt sans",
    "pt serif",
    "josefin sans",
    "exo",
    "droid sans",
    "droid serif",
    "source code pro",
  ];
  const PAID_FAMILIES = [
    "helvetica",
    "futura",
    "gill sans",
    "gotham",
    "proxima nova",
    "brandon grotesque",
    "avenir",
    "din",
    "myriad pro",
    "frutiger",
    "univers",
    "bodoni",
    "caslon",
    "minion",
    "garamond pro",
    "trade gothic",
    "neutraface",
    "museo",
    "houschka",
    "ff din",
    "ff meta",
    "ff scala",
  ];

  if (license) {
    if (FREE_PATTERNS.some((p) => p.test(license))) return "free";
    if (PAID_PATTERNS.some((p) => p.test(license))) return "paid";
  }
  if (/open font license|ofl|apache|mit license/i.test(copyright))
    return "free";
  if (/all rights reserved/i.test(copyright)) return "paid";
  if (FREE_FAMILIES.some((f) => family.includes(f))) return "free";
  if (PAID_FAMILIES.some((f) => family.includes(f))) return "paid";
  return "unknown";
}

function licenseBadge(font) {
  const status = classifyLicenseLabel(font);
  if (status === "free") return `<span class="badge badge-free">✔ Free</span>`;
  if (status === "paid") return `<span class="badge badge-paid">$ Paid</span>`;
  return `<span class="badge badge-unknown">? Unknown</span>`;
}

// ── System font check ─────────────────────────────────────────────────────────
const SYS_FONTS = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "arial",
  "arial black",
  "helvetica",
  "helvetica neue",
  "times new roman",
  "times",
  "courier new",
  "courier",
  "verdana",
  "georgia",
  "palatino",
  "garamond",
  "bookman",
  "trebuchet ms",
  "comic sans ms",
  "impact",
  "tahoma",
  "lucida sans unicode",
  "lucida console",
  "symbol",
  "webdings",
  "wingdings",
  "-apple-system",
  "blinkmacsystemfont",
  "segoe ui",
  "roboto",
  "oxygen",
  "ubuntu",
  "cantarell",
  "fira sans",
  "droid sans",
  "open sans",
]);
function isSystemFont(name) {
  return SYS_FONTS.has(name.toLowerCase());
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function esc(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatBytes(bytes) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

function timeAgo(iso) {
  try {
    const diff = (Date.now() - new Date(iso)) / 1000;
    if (diff < 60) return "just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  } catch {
    return "";
  }
}
// ── Render: family-grouped font table ────────────────────────────────
function buildFamilyGroups(fontFaces) {
  const groups = new Map();
  for (const f of fontFaces) {
    // Group by the CSS-declared family name (what the developer intended).
    // realFamily is used for mismatch detection, not for grouping.
    const key = (f.family || f.realFamily || "—").trim();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return groups;
}

function buildBinaryGroups(fonts) {
  const groups = new Map();
  for (const f of fonts) {
    // For binaries, prefer realFamily (the embedded name) over the raw filename
    const key = (f.realFamily || f.family || f.filename || "—").trim();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return groups;
}

function renderFamilyTable(tbodyId, groups, lastColKey) {
  const rows = [];
  for (const [family, items] of groups) {
    const version = items.find((f) => f.version)?.version || null;
    const copyright = items.find((f) => f.copyright)?.copyright || null;
    const mismatch = items.some((f) => f.mismatch);
    // Show realFamily in the cell if it differs from the CSS family (mismatch)
    const realFamilyName = mismatch
      ? items.find((f) => f.realFamily && f.realFamily !== f.family)
          ?.realFamily || null
      : null;

    // FILES column — deduplicate by src URL / archive path
    const seenFiles = new Set();
    const fileRows = [];
    for (const f of items) {
      const sources =
        lastColKey === "srcUrls" ? f.srcUrls || [] : [f.file || f.path || ""];
      for (const src of sources) {
        if (!src || seenFiles.has(src)) continue;
        seenFiles.add(src);
        const filename = decodeURIComponent(src.split("/").pop().split("?")[0]);
        const ext =
          (filename.split(".").pop() || "").toUpperCase() ||
          (f.format || "").toUpperCase();
        const size = f.fileSize || f.size || 0;
        fileRows.push(
          `<div class="ft-file-row">` +
            `<span class="ft-filename" title="${esc(src)}">${esc(filename)}</span>` +
            (ext ? `<span class="ft-format-badge">${esc(ext)}</span>` : "") +
            (size ? `<span class="ft-size">${formatBytes(size)}</span>` : "") +
            `</div>`,
        );
      }
    }

    // Variant count = unique source files
    const count = seenFiles.size || items.length;

    // LAST column — detected URLs (web) or archive paths (binary)
    const allPaths =
      lastColKey === "srcUrls"
        ? [...new Set(items.flatMap((f) => f.srcUrls || []))]
        : [
            ...new Set(
              items.map((f) => f.file || f.path || "").filter(Boolean),
            ),
          ];
    const pathsHtml = allPaths.length
      ? allPaths
          .map((u) => `<div class="ft-url" title="${esc(u)}">${esc(u)}</div>`)
          .join("")
      : `<span class="cell-dim">—</span>`;

    rows.push(`
      <tr class="${mismatch ? "tr-mismatch" : ""}">
        <td class="ft-family-cell">
          <span class="ft-family-name">${esc(family)}</span>
          <span class="ft-variant-badge">${count} variant${count !== 1 ? "s" : ""}</span>
          ${mismatch ? `<span class="badge badge-mismatch" style="margin-top:3px">⚠ Mismatch</span>` : ""}
          ${realFamilyName ? `<span class="ft-embedded-name" title="Embedded font name">↳ ${esc(realFamilyName)}</span>` : ""}
        </td>
        <td class="ft-files-cell">${fileRows.join("") || `<span class="cell-dim">—</span>`}</td>
        <td class="ft-version-cell">${version ? esc(version) : `<span class="cell-dim">—</span>`}</td>
        <td class="ft-copyright-cell">${copyright ? esc(copyright) : `<span class="cell-dim">—</span>`}</td>
        <td class="ft-urls-cell">${pathsHtml}</td>
      </tr>`);
  }
  document.getElementById(tbodyId).innerHTML = rows.join("");
}
// ══════════════════════════════════════════════════════════
// AUDITOR UI — v1 render pipeline
// ══════════════════════════════════════════════════════════

// Known OS/2 vendor IDs → foundry/company name
const KNOWN_VENDOR_IDS = {
  ADBE: "Adobe",
  ADB: "Adobe",
  goog: "Google",
  GOOG: "Google",
  MSFT: "Microsoft",
  MONO: "Monotype",
  LINO: "Linotype",
  BITS: "Bitstream",
  "B&H ": "Bitstream/B&H",
  APPL: "Apple",
  URW: "URW++",
  PARS: "Paratype",
  ITC: "ITC",
  FSI: "FSI FontShop International",
  RKND: "RK Fonts",
  DYNA: "DynaComware",
  TIPR: "TypeRight",
  LTCG: "Letraset",
};
function _vendorName(id) {
  return KNOWN_VENDOR_IDS[(id || "").trim()] || "";
}
function _isObfuscatedName(name) {
  if (!name) return false;
  return name.length <= 4 && /^[A-Za-z0-9]+$/.test(name);
}

let currentScanId = null;
let currentInventory = [];
let currentSourceFilter = ""; // badge id: "embedded-font" | "remote-font" | "" (set by stat cards)

// ── Build flat inventory ─────────────────────────────────────────────────────
function buildInventory(result, type) {
  const fonts = type === "web" ? result.fontFaces || [] : result.fonts || [];
  return fonts.map((f) => ({
    family: f.family || "",
    realFamily: f.realFamily || "",
    postScriptName: f.postScriptName || "",
    fullName: f.fullName || "",
    format: f.format || "",
    version: f.version || "",
    copyright: f.copyright || "",
    licenseURL: f.licenseURL || "",
    mismatch: !!f.mismatch,
    risk: f.risk || "review",
    licenseType: f.licenseType || "unknown",
    license: f.license || "",
    confidence: f.confidence || "low",
    fontService: f.fontService || "",
    sourceType: f.sourceType || "",
    badges: f.badges || [],
    recommendation: f.recommendation || "",
    whyFlagged: f.whyFlagged || "",
    notes: f.notes || [],
    fileSize: f.fileSize || f.size || 0,
    glyphCount: f.glyphCount || 0,
    srcUrls: f.srcUrls || [],
    location: f.file || f.path || "",
    weight: f.weight || "",
    style: f.style || "",
    manufacturer: f.manufacturer || "",
    manufacturerURL: f.manufacturerURL || "",
    description: f.description || "",
    designerURL: f.designerURL || "",
    uniqueID: f.uniqueID || "",
    vendorID: f.vendorID || "",
  }));
}

// ── Badge HTML ───────────────────────────────────────────────────────────────
function renderBadges(badges) {
  if (!badges || !badges.length) return "";
  return badges
    .map(
      (b) => `<span class="badge badge-${esc(b.color)}">${esc(b.label)}</span>`,
    )
    .join(" ");
}

// ── Risk pill HTML ───────────────────────────────────────────────────────────
function riskPill(risk) {
  const labels = {
    high: "High",
    review: "Review",
    medium: "Medium",
    low: "Low",
  };
  return `<span class="risk-pill ${esc(risk)}">${labels[risk] || esc(risk)}</span>`;
}

// ── Confidence class ─────────────────────────────────────────────────────────
function confClass(c) {
  if (c === "high") return "conf-high";
  if (c === "medium") return "conf-medium";
  return "conf-low";
}

// ── Render audit table ───────────────────────────────────────────────────────
function renderAuditTable(fonts) {
  const tbody = document.getElementById("auditTbody");
  const empty = document.getElementById("auditEmpty");
  if (!fonts.length) {
    tbody.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  const rows = [];
  fonts.forEach((f, i) => {
    const idx = i;
    const name = esc(f.family || f.realFamily || "—");
    const binary = esc(
      f.realFamily && f.realFamily !== f.family
        ? f.realFamily
        : f.realFamily || "—",
    );
    const format = esc((f.format || "").toUpperCase() || "—");
    const source = esc(f.fontService || f.sourceType || "—");
    const licenseLabel = esc(f.license || f.licenseType || "—");
    const mismatchCls = f.mismatch ? " is-mismatch" : "";

    rows.push(`
      <tr class="audit-row risk-row-${esc(f.risk)}${mismatchCls}" data-idx="${idx}" data-risk="${esc(f.risk)}" data-licensetype="${esc(f.licenseType)}" data-service="${esc(f.fontService)}">
        <td class="col-actions"><button class="btn-evidence" data-idx="${idx}">▶ Show</button></td>
        <td class="col-risk">${riskPill(f.risk)}</td>
        <td class="col-family"><strong>${name}</strong></td>
        <td class="col-format">${format}</td>
        <td class="col-source">${source}</td>
        <td class="col-license">
          <div>${licenseLabel}</div>
          <div class="${confClass(f.confidence)}" style="font-size:10px">${esc(f.confidence)} confidence</div>
        </td>
        <td class="col-confidence"></td>
        <td class="col-badges">${renderBadges(f.badges)}</td>
        <td class="col-binary">${binary !== name ? binary : `<span style="color:var(--text-muted)">—</span>`}</td>
      </tr>
      <tr class="evidence-row hidden" id="ev-${idx}">
        <td colspan="9">
          <div class="evidence-panel">
            ${_isObfuscatedName(f.family || f.realFamily) ? `<div class="evidence-warn">⚠ Font name appears obfuscated (short hash). Inspect Vendor ID, Copyright, and Unique ID below for identity clues.</div>` : ""}
            ${f.copyright ? `<div class="evidence-field"><div class="evidence-key">Copyright</div><div class="evidence-val">${esc(f.copyright)}</div></div>` : ""}
            ${f.licenseURL ? `<div class="evidence-field"><div class="evidence-key">License URL</div><div class="evidence-val"><a href="${esc(f.licenseURL)}" target="_blank" rel="noopener">${esc(f.licenseURL)}</a></div></div>` : ""}
            ${f.vendorID ? `<div class="evidence-field"><div class="evidence-key">Vendor ID (OS/2)</div><div class="evidence-val">${esc(f.vendorID)}${_vendorName(f.vendorID) ? ` — ${esc(_vendorName(f.vendorID))}` : ""}</div></div>` : ""}
            ${f.manufacturer ? `<div class="evidence-field"><div class="evidence-key">Manufacturer</div><div class="evidence-val">${esc(f.manufacturer)}</div></div>` : ""}
            ${f.manufacturerURL ? `<div class="evidence-field"><div class="evidence-key">Manufacturer URL</div><div class="evidence-val"><a href="${esc(f.manufacturerURL)}" target="_blank" rel="noopener">${esc(f.manufacturerURL)}</a></div></div>` : ""}
            ${f.description ? `<div class="evidence-field"><div class="evidence-key">Description</div><div class="evidence-val">${esc(f.description)}</div></div>` : ""}
            ${f.uniqueID ? `<div class="evidence-field"><div class="evidence-key">Unique ID</div><div class="evidence-val">${esc(f.uniqueID)}</div></div>` : ""}
            ${f.version ? `<div class="evidence-field"><div class="evidence-key">Version</div><div class="evidence-val">${esc(f.version)}</div></div>` : ""}
            ${f.postScriptName ? `<div class="evidence-field"><div class="evidence-key">PostScript Name</div><div class="evidence-val">${esc(f.postScriptName)}</div></div>` : ""}
            ${f.fullName ? `<div class="evidence-field"><div class="evidence-key">Full Name</div><div class="evidence-val">${esc(f.fullName)}</div></div>` : ""}
            ${f.fileSize ? `<div class="evidence-field"><div class="evidence-key">File Size</div><div class="evidence-val">${formatBytes(f.fileSize)}</div></div>` : ""}
            ${f.glyphCount ? `<div class="evidence-field"><div class="evidence-key">Glyphs</div><div class="evidence-val">${f.glyphCount}</div></div>` : ""}
            ${f.location ? `<div class="evidence-field"><div class="evidence-key">Location</div><div class="evidence-val">${esc(f.location)}</div></div>` : ""}
            ${f.srcUrls && f.srcUrls.length ? `<div class="evidence-field"><div class="evidence-key">Source URLs</div><div class="evidence-val">${f.srcUrls.map((u) => `<div><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a></div>`).join("")}</div></div>` : ""}
            ${f.whyFlagged ? `<div class="evidence-warn">${esc(f.whyFlagged)}</div>` : ""}
            ${f.recommendation ? `<div class="evidence-rec">💡 ${esc(f.recommendation)}</div>` : ""}
            ${f.notes && f.notes.length ? `<div class="evidence-field"><div class="evidence-key">Notes</div><div class="evidence-val">${f.notes.map((n) => `<div>${esc(n)}</div>`).join("")}</div></div>` : ""}
          </div>
        </td>
      </tr>`);
  });

  tbody.innerHTML = rows.join("");

  // Evidence toggle
  tbody.querySelectorAll(".btn-evidence").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = btn.dataset.idx;
      const ev = document.getElementById(`ev-${idx}`);
      const visible = !ev.classList.contains("hidden");
      ev.classList.toggle("hidden", visible);
      btn.textContent = visible ? "▶ Show" : "▼ Hide";
    });
  });
}

// ── Render risk summary ───────────────────────────────────────────────────────
function renderRiskSummary(summary) {
  if (!summary) return;
  document.getElementById("riskHighCount").textContent = summary.riskHigh || 0;
  document.getElementById("riskReviewCount").textContent =
    summary.riskReview || 0;
  document.getElementById("riskMediumCount").textContent =
    summary.riskMedium || 0;
  document.getElementById("riskLowCount").textContent = summary.riskLow || 0;
}

// Risk card click-to-filter
(function () {
  const cards = [
    { id: "riskCardHigh", value: "high" },
    { id: "riskCardReview", value: "review" },
    { id: "riskCardMedium", value: "medium" },
    { id: "riskCardLow", value: "low" },
  ];
  cards.forEach(({ id, value }) => {
    document.getElementById(id).addEventListener("click", () => {
      const sel = document.getElementById("filterRisk");
      const isActive = sel.value === value;
      sel.value = isActive ? "" : value; // toggle off if already selected
      cards.forEach((c) =>
        document.getElementById(c.id).classList.remove("active"),
      );
      if (!isActive) document.getElementById(id).classList.add("active");
      applyFilters();
    });
  });
  // Clear active state when the dropdown is changed manually
  document.getElementById("filterRisk").addEventListener("change", () => {
    cards.forEach((c) =>
      document.getElementById(c.id).classList.remove("active"),
    );
  });
  // Clear active state on filter reset
  document.getElementById("filterReset").addEventListener(
    "click",
    () => {
      cards.forEach((c) =>
        document.getElementById(c.id).classList.remove("active"),
      );
    },
    true,
  );
})();

// ── Render stat cards (auditor version) ─────────────────────────────────────
function renderStats(summary, type) {
  const row = document.getElementById("statRow");
  if (!summary) {
    row.innerHTML = "";
    return;
  }

  // action: null = clear all | { field, value } | { source, value } | { mismatch }
  const cards = [
    {
      label: "Total Fonts",
      value: summary.total || 0,
      hint: "Show all",
      action: null,
    },
    {
      label: "Embedded",
      value: summary.embedded || 0,
      hint: "Filter embedded",
      action: { badge: "embedded-font" },
    },
    {
      label: "Remote / CDN",
      value: summary.remote || 0,
      hint: "Filter remote",
      action: { badge: "remote-font" },
      color: "",
    },
    {
      label: "System",
      value: summary.system || 0,
      hint: "Filter system fonts",
      action: { field: "filterLicenseType", value: "system" },
    },
    {
      label: "Open Source",
      value: summary.openSource || 0,
      hint: "Filter open-source",
      action: { field: "filterLicenseType", value: "open-source" },
      color: "green",
    },
    {
      label: "Commercial",
      value: summary.commercial || 0,
      hint: "Filter commercial",
      action: { field: "filterLicenseType", value: "commercial" },
      color: "yellow",
    },
    {
      label: "Unknown",
      value: summary.unknown || 0,
      hint: "Filter unknown",
      action: { field: "filterLicenseType", value: "unknown" },
    },
    {
      label: "Mismatches",
      value: summary.mismatches || 0,
      hint: "Filter mismatches",
      action: { mismatch: true },
      color: summary.mismatches > 0 ? "red" : "",
    },
  ];

  row.innerHTML = cards
    .map(({ label, value, color, hint, action }, idx) => {
      const clickable = "stat-card--clickable";
      const disabled =
        value === 0 && action !== null ? "stat-card--disabled" : "";
      return `<div class="stat-card ${clickable} ${disabled}" data-idx="${idx}">
        <div class="stat-value ${color || ""}">${value}</div>
        <div class="stat-label">${esc(label)}</div>
        ${hint ? `<div class="stat-hint">${esc(hint)}</div>` : ""}
      </div>`;
    })
    .join("");

  // Attach click handlers — use data-idx so disabled cards don't skew the index
  row
    .querySelectorAll(".stat-card--clickable:not(.stat-card--disabled)")
    .forEach((el) => {
      const card = cards[parseInt(el.dataset.idx, 10)];
      if (!card) return;
      el.addEventListener("click", () => {
        const isActive = el.classList.contains("stat-card--active");

        // Clear all active states and filter state
        row
          .querySelectorAll(".stat-card--active")
          .forEach((c) => c.classList.remove("stat-card--active"));
        document.getElementById("filterLicenseType").value = "";
        document.getElementById("filterMismatch").checked = false;
        currentSourceFilter = "";

        if (!isActive && card.action !== null) {
          el.classList.add("stat-card--active");
          if (card.action.badge) currentSourceFilter = card.action.badge;
          if (card.action.field)
            document.getElementById(card.action.field).value =
              card.action.value;
          if (card.action.mismatch)
            document.getElementById("filterMismatch").checked = true;
        }
        applyFilters();
      });
    });
}

// Clear stat-card active state when filter panel dropdowns/checkbox change manually
document.getElementById("filterLicenseType").addEventListener("change", () => {
  document
    .getElementById("statRow")
    .querySelectorAll(".stat-card--active")
    .forEach((c) => c.classList.remove("stat-card--active"));
  currentSourceFilter = "";
});
document.getElementById("filterMismatch").addEventListener(
  "change",
  () => {
    document
      .getElementById("statRow")
      .querySelectorAll(".stat-card--active")
      .forEach((c) => c.classList.remove("stat-card--active"));
    currentSourceFilter = "";
  },
  true,
);

// ── Mismatch alert ───────────────────────────────────────────────────────────
function renderMismatchAlert(mismatches) {
  const el = document.getElementById("mismatchAlert");
  if (!mismatches || mismatches.length === 0) {
    el.classList.add("hidden");
    return;
  }
  document.getElementById("mismatchText").textContent =
    `${mismatches.length} name mismatch${mismatches.length > 1 ? "es" : ""} detected — CSS declared name differs from embedded font binary.`;
  el.classList.remove("hidden");
}

// ── Filter logic ─────────────────────────────────────────────────────────────
function applyFilters() {
  const q = (document.getElementById("filterSearch").value || "").toLowerCase();
  const risk = document.getElementById("filterRisk").value;
  const ltype = document.getElementById("filterLicenseType").value;
  const svc = document.getElementById("filterService").value;
  const mmOnly = document.getElementById("filterMismatch").checked;

  const filtered = currentInventory.filter((f) => {
    if (risk && f.risk !== risk) return false;
    if (ltype && f.licenseType !== ltype) return false;
    if (svc && f.fontService !== svc) return false;
    if (mmOnly && !f.mismatch) return false;
    if (
      currentSourceFilter &&
      !f.badges?.some((b) => b.id === currentSourceFilter)
    )
      return false;
    if (q) {
      const haystack = [
        f.family,
        f.realFamily,
        f.postScriptName,
        f.fullName,
        f.copyright,
        f.licenseURL,
        f.fontService,
        f.license,
      ]
        .map((s) => (s || "").toLowerCase())
        .join(" ");
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  renderAuditTable(filtered);
}

["filterSearch", "filterRisk", "filterLicenseType", "filterService"].forEach(
  (id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", applyFilters);
  },
);
document
  .getElementById("filterMismatch")
  .addEventListener("change", applyFilters);
document.getElementById("filterReset").addEventListener("click", () => {
  document.getElementById("filterSearch").value = "";
  document.getElementById("filterRisk").value = "";
  document.getElementById("filterLicenseType").value = "";
  document.getElementById("filterService").value = "";
  document.getElementById("filterMismatch").checked = false;
  currentSourceFilter = "";
  document
    .getElementById("statRow")
    .querySelectorAll(".stat-card--active")
    .forEach((c) => c.classList.remove("stat-card--active"));
  document
    .getElementById("familyTagsRow")
    .querySelectorAll(".family-tag--active")
    .forEach((t) => t.classList.remove("family-tag--active"));
  applyFilters();
});

// ── Font services section (web) ───────────────────────────────────────────────
function renderFontServices(services) {
  const sec = document.getElementById("fontServicesSection");
  const cards = document.getElementById("serviceCards");
  if (!services || !services.length) {
    sec.classList.add("hidden");
    return;
  }
  cards.innerHTML = services
    .map(
      (s) =>
        `<div class="service-card">
      <div class="service-name">${esc(s.name)}</div>
      <div class="service-urls">${(s.urls || [])
        .slice(0, 3)
        .map(
          (u) => `<div class="service-url" title="${esc(u)}">${esc(u)}</div>`,
        )
        .join("")}</div>
    </div>`,
    )
    .join("");
  sec.classList.remove("hidden");
  sec.open = true;
}

// ── App meta section (IPA) ────────────────────────────────────────────────────
function renderAppMeta(meta) {
  const sec = document.getElementById("appMetaSection");
  const grid = document.getElementById("appMetaGrid");
  if (!meta || !Object.keys(meta).length) {
    sec.classList.add("hidden");
    return;
  }
  const items = [
    meta.displayName && { k: "App Name", v: meta.displayName },
    meta.bundleVersion && { k: "Version", v: meta.bundleVersion },
    meta.minOS && { k: "Min iOS", v: meta.minOS },
    meta.sdkName && { k: "SDK", v: meta.sdkName },
  ].filter(Boolean);
  grid.innerHTML = items
    .map(
      ({ k, v }) =>
        `<div class="meta-item"><div class="meta-key">${esc(k)}</div><div class="meta-val">${esc(v)}</div></div>`,
    )
    .join("");
  sec.classList.remove("hidden");
  sec.open = true;
}

// ── Font XML section (APK) ────────────────────────────────────────────────────
function renderFontXmls(xmls) {
  const sec = document.getElementById("fontXmlSection");
  const list = document.getElementById("fontXmlList");
  if (!xmls || !xmls.length) {
    sec.classList.add("hidden");
    return;
  }
  list.innerHTML = xmls
    .map((xml) => {
      const strings = (xml.strings || [])
        .slice(0, 10)
        .map((s) => `<span class="xml-string">${esc(s)}</span>`)
        .join("");
      return `<li class="xml-item"><div class="xml-file">📄 ${esc(xml.file)}</div><div class="xml-strings">${strings}</div></li>`;
    })
    .join("");
  sec.classList.remove("hidden");
  sec.open = true;
}

// ── Main render entry point ───────────────────────────────────────────────────
// ── Font Family Summary section ──────────────────────────────────────────────
function renderFamilySummary(inventory) {
  const sec = document.getElementById("familySummarySection");
  const grid = document.getElementById("familyGrid");
  const badge = document.getElementById("familyTotalBadge");

  if (!inventory.length) {
    sec.classList.add("hidden");
    return;
  }

  // Group by CSS family name (what the document/page declares)
  const groups = new Map();
  for (const f of inventory) {
    const cssKey = (f.family || f.realFamily || "—").trim();
    if (!groups.has(cssKey))
      groups.set(cssKey, { embedded: [], referenced: [] });
    const bucket =
      f.sourceType === "embedded" || f.fileSize > 0 ? "embedded" : "referenced";
    groups.get(cssKey)[bucket].push(f);
  }

  const RISK_ORDER = { high: 0, review: 1, medium: 2, low: 3 };

  const topRiskOf = (items) =>
    items.reduce(
      (best, f) =>
        (RISK_ORDER[f.risk] ?? 99) < (RISK_ORDER[best] ?? 99) ? f.risk : best,
      "low",
    );

  badge.textContent = `${groups.size} CSS ${groups.size === 1 ? "family" : "families"}`;

  const cards = [];
  for (const [cssFamily, { embedded, referenced }] of groups) {
    const allItems = [...embedded, ...referenced];
    const topRisk = topRiskOf(allItems);
    const hasMismatch = allItems.some((f) => f.mismatch);

    // License info from embedded first, then referenced
    const licenseType =
      allItems.find((f) => f.licenseType && f.licenseType !== "unknown")
        ?.licenseType || "";
    const copyright = allItems.find((f) => f.copyright)?.copyright || "";

    // Build embedded sub-rows
    const embeddedRows = embedded
      .map((f) => {
        const realName =
          f.realFamily && f.realFamily !== cssFamily
            ? `<span class="fg-real-name" title="Binary name">${esc(f.realFamily)}</span>`
            : "";
        const fmt = f.format
          ? `<span class="fg-format">${esc(f.format)}</span>`
          : "";
        const mismatch = f.mismatch
          ? `<span class="fg-mismatch" title="Name mismatch">⚠</span>`
          : "";
        return `<div class="fg-row fg-row--embedded">
        <span class="fg-src-dot fg-dot-embedded" title="Embedded binary"></span>
        ${realName || `<span class="fg-real-name fg-real-name--same">${esc(f.realFamily || cssFamily)}</span>`}
        ${fmt}${mismatch}
        ${riskPill(f.risk)}
      </div>`;
      })
      .join("");

    // Build referenced sub-rows
    const referencedRows = referenced
      .map((f) => {
        const fmt = f.format
          ? `<span class="fg-format">${esc(f.format)}</span>`
          : "";
        return `<div class="fg-row fg-row--referenced">
        <span class="fg-src-dot fg-dot-referenced" title="Referenced (viewer-provided)"></span>
        <span class="fg-real-name fg-real-name--ref">viewer-provided</span>
        ${fmt}
        ${riskPill(f.risk)}
      </div>`;
      })
      .join("");

    const embeddedSection = embedded.length
      ? `<div class="fg-group">
          <div class="fg-group-label">Embedded (${embedded.length})</div>
          ${embeddedRows}
        </div>`
      : "";
    const referencedSection = referenced.length
      ? `<div class="fg-group">
          <div class="fg-group-label">Referenced (${referenced.length})</div>
          ${referencedRows}
        </div>`
      : "";

    cards.push(`
      <div class="family-card risk-border-${esc(topRisk)}" data-family="${esc(cssFamily)}" role="button" tabindex="0" title="Click to filter by this family">
        <div class="family-card-header">
          <span class="family-card-name">${esc(cssFamily)}</span>
          ${riskPill(topRisk)}
        </div>
        ${licenseType && licenseType !== "unknown" ? `<div class="family-card-license">${esc(licenseType)}</div>` : ""}
        ${embeddedSection}
        ${referencedSection}
        ${copyright ? `<div class="family-card-copyright" title="${esc(copyright)}">${esc(copyright.length > 80 ? copyright.slice(0, 80) + "…" : copyright)}</div>` : ""}
        ${hasMismatch ? `<div class="family-card-mismatch">⚠ Name mismatch detected</div>` : ""}
      </div>`);
  }

  grid.innerHTML = cards.join("");
  // <details> element: remove hidden to show, keep open state as-is
  sec.classList.remove("hidden");

  // Click card → filter audit table to that CSS family
  grid.querySelectorAll(".family-card").forEach((card) => {
    const handler = () => {
      const name = card.dataset.family;
      const search = document.getElementById("filterSearch");
      const isActive = card.classList.contains("family-card--active");
      grid
        .querySelectorAll(".family-card--active")
        .forEach((c) => c.classList.remove("family-card--active"));
      if (isActive) {
        search.value = "";
      } else {
        card.classList.add("family-card--active");
        search.value = name;
      }
      applyFilters();
    };
    card.addEventListener("click", handler);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handler();
      }
    });
  });
}

// ── CSS family tag cloud in summary ─────────────────────────────────────────
function renderFamilyTags(inventory) {
  const row = document.getElementById("familyTagsRow");
  if (!inventory.length) {
    row.classList.add("hidden");
    return;
  }

  const RISK_ORDER = { high: 0, review: 1, medium: 2, low: 3 };
  // Group by CSS family, pick worst risk per family
  const families = new Map();
  for (const f of inventory) {
    const key = (f.family || f.realFamily || "—").trim();
    if (
      !families.has(key) ||
      (RISK_ORDER[f.risk] ?? 99) < (RISK_ORDER[families.get(key)] ?? 99)
    ) {
      families.set(key, f.risk);
    }
  }

  row.innerHTML = [...families.entries()]
    .sort((a, b) => (RISK_ORDER[a[1]] ?? 99) - (RISK_ORDER[b[1]] ?? 99))
    .map(
      ([name, risk]) =>
        `<button class="family-tag family-tag--${esc(risk)}" data-family="${esc(name)}" title="Filter by ${esc(name)}">${esc(name)}</button>`,
    )
    .join("");

  row.classList.remove("hidden");

  row.querySelectorAll(".family-tag").forEach((tag) => {
    tag.addEventListener("click", () => {
      const isActive = tag.classList.contains("family-tag--active");
      row
        .querySelectorAll(".family-tag--active")
        .forEach((t) => t.classList.remove("family-tag--active"));
      const search = document.getElementById("filterSearch");
      if (isActive) {
        search.value = "";
      } else {
        tag.classList.add("family-tag--active");
        search.value = tag.dataset.family;
      }
      applyFilters();
    });
  });
}

function renderAuditResults(result, type, scanId) {
  currentScanId = scanId || null;
  currentInventory = buildInventory(result, type);
  const summary = result.auditSummary || {};
  const mismatches = result.mismatches || [];

  // Header
  let title = "Scan Results";
  let meta = "";
  if (type === "web") {
    title = result.pageTitle
      ? `"${result.pageTitle}"`
      : result.url || "Web Scan";
    meta = `${result.url || ""} · ${new Date(result.scannedAt).toLocaleString()}`;
  } else if (type === "doc") {
    title =
      result.fileName ||
      result.docPath?.split(/[\\/]/).pop() ||
      "Document Scan";
    meta = `${(result.docType || "doc").toUpperCase()} · ${formatBytes(result.docSize)} · ${new Date(result.scannedAt).toLocaleString()}`;
  } else {
    const p = result.apkPath || result.ipaPath || "";
    title = p.split(/[\\/]/).pop() || `${type.toUpperCase()} Scan`;
    meta = `${type.toUpperCase()} · ${formatBytes(result.apkSize || result.ipaSize)} · ${new Date(result.scannedAt).toLocaleString()}`;
  }
  document.getElementById("resultTitle").textContent = title;
  document.getElementById("resultMeta").textContent = meta;

  renderRiskSummary(summary);
  renderStats(summary, type);
  renderMismatchAlert(mismatches);
  renderFamilyTags(currentInventory);
  renderFamilySummary(currentInventory);
  renderAuditTable(currentInventory);

  // Type-specific sections — reset then render
  ["fontServicesSection", "appMetaSection", "fontXmlSection"].forEach((id) => {
    const el = document.getElementById(id);
    el.classList.add("hidden");
    el.open = false;
  });
  if (type === "web") renderFontServices(result.fontServices);
  if (type === "ipa") renderAppMeta(result.appMeta);
  if (type === "apk") renderFontXmls(result.fontFamilyXmls);

  // Collapse the scan panel to reclaim vertical space
  const scanPanel = document.querySelector(".scan-panel");
  if (scanPanel) scanPanel.classList.add("scan-panel--collapsed");

  const results = document.getElementById("results");
  results.classList.remove("hidden");
  // Scroll to results nav, not top of results
  document
    .getElementById("resultsNav")
    ?.scrollIntoView({ behavior: "smooth", block: "start" });

  // Init sticky nav active-link highlight
  _initResultsNavObserver();
}

// ── Export: CSV / JSON (server-side) ─────────────────────────────────────────
document.getElementById("exportCsv").addEventListener("click", () => {
  if (!currentScanId) return;
  window.location = `/api/export/csv?id=${encodeURIComponent(currentScanId)}`;
});
document.getElementById("exportJson").addEventListener("click", () => {
  if (!currentScanId) return;
  window.location = `/api/export/json?id=${encodeURIComponent(currentScanId)}`;
});

// ── Export: Excel (client-side via SheetJS) ───────────────────────────────────
function exportToExcel() {
  if (!currentInventory.length || !window.XLSX) return;
  const XLSX = window.XLSX;
  const wb = XLSX.utils.book_new();
  const rows = currentInventory.map((f) => ({
    "Family (CSS)": f.family,
    "Binary Family": f.realFamily,
    "PostScript Name": f.postScriptName,
    "Full Name": f.fullName,
    Format: f.format,
    Version: f.version,
    Copyright: f.copyright,
    "License URL": f.licenseURL,
    "Risk Level": f.risk,
    "License Type": f.licenseType,
    License: f.license,
    Confidence: f.confidence,
    "Source Type": f.sourceType,
    "Font Service": f.fontService,
    Mismatch: f.mismatch ? "Yes" : "No",
    "File Size": f.fileSize,
    "Glyph Count": f.glyphCount,
    Recommendation: f.recommendation,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(rows),
    "Font Audit",
  );
  XLSX.writeFile(wb, `font-audit_${Date.now()}.xlsx`);
}
document.getElementById("exportExcel").addEventListener("click", exportToExcel);

// ── Export: PDF (client-side via jsPDF) ───────────────────────────────────────
// Roboto — Apache 2.0 license (Google Fonts). Cache after first load.
let _pdfFontCache = null;

async function _loadPdfFonts() {
  if (_pdfFontCache) return _pdfFontCache;
  async function toBase64(url) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Font load failed: ${url}`);
    const bytes = new Uint8Array(await resp.arrayBuffer());
    let binary = "";
    const chunk = 8192;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(
        ...bytes.subarray(i, Math.min(i + chunk, bytes.length)),
      );
    }
    return btoa(binary);
  }
  const [regular, bold] = await Promise.all([
    toBase64("/fonts/Roboto-Regular.ttf"),
    toBase64("/fonts/Roboto-Bold.ttf"),
  ]);
  _pdfFontCache = { regular, bold };
  return _pdfFontCache;
}

async function exportToPdf() {
  if (!currentInventory.length || !window.jspdf) return;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  // Embed Roboto (Apache 2.0) so the PDF contains no proprietary font
  const fonts = await _loadPdfFonts();
  doc.addFileToVFS("Roboto-Regular.ttf", fonts.regular);
  doc.addFont("Roboto-Regular.ttf", "Roboto", "normal");
  doc.addFileToVFS("Roboto-Bold.ttf", fonts.bold);
  doc.addFont("Roboto-Bold.ttf", "Roboto", "bold");
  doc.setFont("Roboto", "normal");

  doc.setFontSize(16);
  doc.setTextColor(40, 40, 40);
  doc.text("Font Audit Report", 14, 16);
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text(
    "DISCLAIMER: This is a technical audit only and does not constitute legal advice.",
    14,
    22,
  );
  doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 27);

  doc.autoTable({
    startY: 32,
    head: [
      [
        "Risk",
        "Family (CSS)",
        "Binary Name",
        "Format",
        "Service",
        "License Type",
        "License",
        "Conf.",
        "Mismatch",
        "Recommendation",
      ],
    ],
    body: currentInventory.map((f) => [
      f.risk,
      f.family,
      f.realFamily || "—",
      f.format || "—",
      f.fontService || "—",
      f.licenseType || "—",
      f.license || "—",
      f.confidence || "—",
      f.mismatch ? "Yes" : "No",
      f.recommendation || "",
    ]),
    styles: {
      fontSize: 7,
      cellPadding: 2,
      overflow: "linebreak",
      font: "Roboto",
    },
    headStyles: {
      fillColor: [108, 99, 255],
      font: "Roboto",
      fontStyle: "bold",
    },
    columnStyles: { 9: { cellWidth: 45 } },
    alternateRowStyles: { fillColor: [245, 245, 250] },
  });

  doc.save(`font-audit_${Date.now()}.pdf`);
}
document.getElementById("exportPdf").addEventListener("click", () => {
  exportToPdf().catch((err) => showError("PDF export failed: " + err.message));
});
