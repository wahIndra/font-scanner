"use strict";

/**
 * server.js — Font Scanner Web Dashboard
 *
 * Starts an Express HTTP server that exposes the CLI scanners as a REST API
 * and serves the frontend dashboard from ./public/.
 *
 * Endpoints:
 *   POST /api/scan/web          { url, timeout?, waitUntil?, showSystem? }
 *   POST /api/scan/apk          multipart: file=<apk>
 *   POST /api/scan/ipa          multipart: file=<ipa>
 *   GET  /api/history           returns last 50 scans (in-memory)
 *   GET  /api/health            liveness check
 */

const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const os = require("os");

const { scanFonts } = require("./lib/fontExtractor");
const { scanApk } = require("./lib/apkScanner");
const { scanIpa } = require("./lib/ipaScanner");
const { scanDoc } = require("./lib/docScanner");

const app = express();
const PORT = process.env.PORT || 8080;

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Multer: store uploaded APK/IPA in OS temp dir, 150 MB size limit
const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 150 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === ".apk" || ext === ".ipa") return cb(null, true);
    cb(new Error("Only .apk and .ipa files are accepted."));
  },
});

// Multer: document uploads (.pdf, .docx, .pptx), 100 MB limit
const uploadDoc = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if ([".pdf", ".docx", ".pptx"].includes(ext)) return cb(null, true);
    cb(new Error("Only .pdf, .docx, and .pptx files are accepted."));
  },
});

// ── In-memory scan history (last 50) ─────────────────────────────────────────
const history = [];
const scanResults = new Map(); // id → full result object
let scanIdCounter = 0;

function addHistory(entry, fullResult) {
  const id = String(++scanIdCounter);
  entry.id = id;
  history.unshift(entry);
  if (history.length > 50) {
    const removed = history.pop();
    scanResults.delete(removed.id);
  }
  scanResults.set(id, fullResult);
  return id;
}

// ── Helper: normalise URL ─────────────────────────────────────────────────────
function normaliseUrl(raw) {
  if (!raw) throw new Error("url is required");
  raw = raw.trim();
  if (!/^https?:\/\//i.test(raw)) raw = "https://" + raw;
  return raw;
}

// ── Routes ────────────────────────────────────────────────────────────────────

// Health check
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

// Scan history
app.get("/api/history", (_req, res) => res.json(history));

// Web scan
app.post("/api/scan/web", async (req, res) => {
  let url;
  try {
    url = normaliseUrl(req.body.url);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  const timeout = Math.min(Number(req.body.timeout) || 30000, 120000);
  const waitUntil = [
    "load",
    "domcontentloaded",
    "networkidle0",
    "networkidle2",
  ].includes(req.body.waitUntil)
    ? req.body.waitUntil
    : "networkidle2";
  const showSystem =
    req.body.showSystem === true || req.body.showSystem === "true";

  try {
    const result = await scanFonts(url, { timeout, waitUntil, showSystem });
    const entry = {
      type: "web",
      target: url,
      scannedAt: result.scannedAt,
      summary: buildWebSummary(result),
    };
    const id = addHistory(entry, result);
    res.json({ ok: true, type: "web", id, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// APK scan
app.post("/api/scan/apk", upload.single("file"), async (req, res) => {
  if (!req.file)
    return res.status(400).json({ error: "No APK file uploaded." });
  const tmpPath = req.file.path;
  // Rename so scanApk sees the .apk extension
  const apkPath = tmpPath + ".apk";
  try {
    fs.renameSync(tmpPath, apkPath);
    const result = await scanApk(apkPath);
    const entry = {
      type: "apk",
      target: req.file.originalname,
      scannedAt: result.scannedAt,
      summary: buildApkSummary(result),
    };
    const id = addHistory(entry, result);
    res.json({ ok: true, type: "apk", id, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    // Clean up temp file silently
    try {
      fs.unlinkSync(apkPath);
    } catch {
      /* ignore */
    }
  }
});

// IPA scan
app.post("/api/scan/ipa", upload.single("file"), async (req, res) => {
  if (!req.file)
    return res.status(400).json({ error: "No IPA file uploaded." });
  const tmpPath = req.file.path;
  const ipaPath = tmpPath + ".ipa";
  try {
    fs.renameSync(tmpPath, ipaPath);
    const result = await scanIpa(ipaPath);
    const entry = {
      type: "ipa",
      target: req.file.originalname,
      scannedAt: result.scannedAt,
      summary: buildIpaSummary(result),
    };
    const id = addHistory(entry, result);
    res.json({ ok: true, type: "ipa", id, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    try {
      fs.unlinkSync(ipaPath);
    } catch {
      /* ignore */
    }
  }
});

// Document scan
app.post("/api/scan/doc", uploadDoc.single("file"), async (req, res) => {
  if (!req.file)
    return res.status(400).json({ error: "No document file uploaded." });
  const tmpPath = req.file.path;
  const ext = path.extname(req.file.originalname).toLowerCase();
  const docPath = tmpPath + ext;
  try {
    fs.renameSync(tmpPath, docPath);
    const result = await scanDoc(docPath);
    const entry = {
      type: "doc",
      target: req.file.originalname,
      scannedAt: result.scannedAt,
      summary: buildDocSummary(result),
    };
    const id = addHistory(entry, result);
    res.json({ ok: true, type: "doc", id, result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    try {
      fs.unlinkSync(docPath);
    } catch {
      /* ignore */
    }
  }
});

// ── Summary builders ──────────────────────────────────────────────────────────
function buildWebSummary(r) {
  return {
    webFonts: (r.computedFonts || []).length,
    fontFaces: (r.fontFaces || []).length,
    fontServices: (r.fontServices || []).length,
    mismatches: (r.mismatches || []).length,
  };
}
function buildApkSummary(r) {
  return {
    fontFiles: (r.fonts || []).length,
    uniqueFamilies: (r.uniqueFamilies || []).length,
    mismatches: (r.mismatches || []).length,
  };
}
function buildIpaSummary(r) {
  return {
    fontFiles: (r.fonts || []).length,
    uniqueFamilies: (r.uniqueFamilies || []).length,
    mismatches: (r.mismatches || []).length,
  };
}
function buildDocSummary(r) {
  return {
    fonts: (r.fonts || []).length,
    embedded: (r.fonts || []).filter((f) => f.sourceType === "embedded").length,
    referenced: (r.fonts || []).filter((f) => f.sourceType === "referenced")
      .length,
    uniqueFamilies: (r.uniqueFamilies || []).length,
    docType: r.docType || "doc",
  };
}

// ── Export endpoints ──────────────────────────────────────────────────────────

// JSON export
app.get("/api/export/json", (req, res) => {
  const id = req.query.id;
  if (!id) return res.status(400).json({ error: "id query param required" });
  const result = scanResults.get(id);
  if (!result) return res.status(404).json({ error: "Scan not found" });
  res.setHeader("Content-Type", "application/json");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="font-audit-${id}.json"`,
  );
  res.json({
    disclaimer: "This is a technical audit only, not legal advice.",
    ...result,
  });
});

// CSV export
app.get("/api/export/csv", (req, res) => {
  const id = req.query.id;
  if (!id) return res.status(400).json({ error: "id query param required" });
  const result = scanResults.get(id);
  if (!result) return res.status(404).json({ error: "Scan not found" });

  const fonts = result.fontFaces || result.fonts || [];
  const rows = [
    [
      "Family (CSS)",
      "Binary Family",
      "PostScript",
      "Full Name",
      "Format",
      "Version",
      "Copyright",
      "License URL",
      "Risk Level",
      "License Type",
      "License",
      "Confidence",
      "Source",
      "Font Service",
      "Mismatch",
      "File Size",
      "Glyph Count",
      "Recommendation",
    ].join(","),
    ...fonts.map((f) =>
      [
        _csvCell(f.family),
        _csvCell(f.realFamily),
        _csvCell(f.postScriptName),
        _csvCell(f.fullName),
        _csvCell(f.format),
        _csvCell(f.version),
        _csvCell(f.copyright),
        _csvCell(f.licenseURL),
        _csvCell(f.risk),
        _csvCell(f.licenseType),
        _csvCell(f.license),
        _csvCell(f.confidence),
        _csvCell(f.sourceType),
        _csvCell(f.fontService),
        f.mismatch ? "YES" : "no",
        f.fileSize || 0,
        f.glyphCount || 0,
        _csvCell(f.recommendation),
      ].join(","),
    ),
  ].join("\r\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="font-audit-${id}.csv"`,
  );
  res.send(rows);
});

function _csvCell(v) {
  if (v == null || v === "") return "";
  return `"${String(v).replace(/"/g, '""')}"`;
}

// ── SPA fallback ──────────────────────────────────────────────────────────────
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({ error: err.message || "Internal server error" });
});

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n  🔍  Font Scanner Dashboard`);
  console.log(`  ─────────────────────────────────────`);
  console.log(`  Open → http://localhost:${PORT}\n`);
});
