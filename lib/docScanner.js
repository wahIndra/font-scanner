"use strict";

/**
 * docScanner.js
 * Scans document files for embedded and referenced fonts.
 *
 * Supported formats:
 *   PDF  — regex-based font dictionary extraction from raw bytes
 *   DOCX — OOXML (ZIP); parses word/fontTable.xml + run-level rFonts
 *   PPTX — OOXML (ZIP); parses theme XML + slide typeface attributes
 *
 * Each font entry in the result carries:
 *   sourceType: "embedded"   — font binary is inside the document
 *              "referenced"  — font name is referenced but not embedded
 *                              (requires installation on viewer machine)
 */

const path = require("path");
const fs = require("fs");
const AdmZip = require("adm-zip");
const { readFontMeta } = require("./fontMetaReader");
const { scoreScanResult } = require("./riskScorer");

const FONT_EXTENSIONS = new Set([".ttf", ".otf", ".woff", ".woff2"]);

// PDF /Subtype → human-readable format label
const PDF_FORMAT_MAP = {
  TrueType: "TrueType (TTF)",
  Type1: "PostScript Type 1",
  Type0: "OpenType / CID",
  CIDFontType2: "CID TrueType",
  MMType1: "Multiple Master",
  Type3: "Type 3",
};

// ── Main entry ────────────────────────────────────────────────────────────────

/**
 * Scan a document file for font usage.
 *
 * @param {string} filePath  Absolute path to .pdf, .docx, or .pptx
 * @returns {Promise<ScoredDocResult>}
 */
async function scanDoc(filePath) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) throw new Error(`File not found: ${resolved}`);

  const ext = path.extname(resolved).toLowerCase();
  const stat = fs.statSync(resolved);
  const buf = fs.readFileSync(resolved);

  let rawResult;
  if (ext === ".pdf") {
    rawResult = _scanPdf(resolved, buf, stat);
  } else if ([".docx", ".pptx", ".xlsx"].includes(ext)) {
    rawResult = await _scanOoxml(resolved, buf, stat, ext.slice(1));
  } else {
    throw new Error(
      `Unsupported document format: ${ext}. Supported: .pdf, .docx, .pptx`,
    );
  }

  return scoreScanResult(rawResult, "doc");
}

// ── PDF scanner ───────────────────────────────────────────────────────────────

function _scanPdf(filePath, buf, stat) {
  // Decode as latin1 so binary bytes survive as-is while ASCII structure
  // remains readable.
  const text = buf.toString("latin1");
  const fontMap = new Map(); // cleanName → { embedded: bool, subtype: string }

  // ── Pass 1: collect all /BaseFont names ──────────────────────────────────
  // Subset-embedded fonts use the pattern /ABCDEF+ActualName
  const bfRe = /\/BaseFont\s*\/([A-Za-z0-9+\-_.]+)/g;
  let m;
  while ((m = bfRe.exec(text)) !== null) {
    const rawName = m[1];
    // Reject pathological names (very long, likely binary garbage)
    if (rawName.length > 128) continue;
    const isSubset = /^[A-Z]{6}\+/.test(rawName);
    const cleanName = rawName.replace(/^[A-Z]{6}\+/, "");
    if (!cleanName) continue;
    if (!fontMap.has(cleanName)) {
      fontMap.set(cleanName, { embedded: false, subtype: "" });
    }
    // Subset prefix means the font binary is embedded in the PDF
    if (isSubset) fontMap.get(cleanName).embedded = true;
  }

  // ── Pass 2: also detect fully-embedded (non-subset) fonts ────────────────
  // Look for FontFile2/FontFile3 in FontDescriptor objects and cross-ref
  // with nearby BaseFont to mark embedding. Use a loose window search.
  const descRe = /\/Type\s*\/FontDescriptor([\s\S]{0,600})/g;
  while ((m = descRe.exec(text)) !== null) {
    const block = m[1];
    if (!/\/FontFile[23]?/.test(block)) continue;
    const nameMatch = block.match(/\/FontName\s*\/([A-Za-z0-9+\-_.]+)/);
    if (nameMatch) {
      const cleanName = nameMatch[1].replace(/^[A-Z]{6}\+/, "");
      if (fontMap.has(cleanName)) fontMap.get(cleanName).embedded = true;
    }
  }

  // ── Pass 3: get subtype from /Type /Font context windows ─────────────────
  const blockRe = /\/Type\s*\/Font\b([\s\S]{0,400})/g;
  while ((m = blockRe.exec(text)) !== null) {
    const block = m[1];
    const stm = block.match(/\/Subtype\s*\/(\w+)/);
    const bfm = block.match(/\/BaseFont\s*\/([A-Za-z0-9+\-_.]+)/);
    if (stm && bfm) {
      const cleanName = bfm[1].replace(/^[A-Z]{6}\+/, "");
      if (fontMap.has(cleanName) && !fontMap.get(cleanName).subtype) {
        fontMap.get(cleanName).subtype = stm[1];
      }
    }
  }

  // ── Build font objects ────────────────────────────────────────────────────
  const fonts = [];
  for (const [cleanName, info] of fontMap) {
    const format = PDF_FORMAT_MAP[info.subtype] || info.subtype || "Unknown";
    fonts.push({
      family: cleanName,
      realFamily: cleanName,
      postScriptName: cleanName,
      fullName: "",
      format,
      version: "",
      copyright: "",
      licenseURL: "",
      designer: "",
      mismatch: false,
      sourceType: info.embedded ? "embedded" : "referenced",
      fileSize: 0,
      glyphCount: 0,
      location: info.embedded ? "pdf-embedded" : "pdf-referenced",
    });
  }

  return {
    type: "doc",
    docPath: filePath,
    docType: "pdf",
    docSize: stat.size,
    fileName: path.basename(filePath),
    fonts,
    uniqueFamilies: [...new Set(fonts.map((f) => f.family))].sort(),
    mismatches: [],
    totalFontFiles: fonts.filter((f) => f.sourceType === "embedded").length,
    scannedAt: new Date().toISOString(),
  };
}

// ── OOXML scanner (DOCX / PPTX / XLSX) ───────────────────────────────────────

async function _scanOoxml(filePath, buf, stat, docType) {
  let zip;
  try {
    zip = new AdmZip(buf);
  } catch (err) {
    throw new Error(`Failed to open ${docType.toUpperCase()}: ${err.message}`);
  }

  const entries = zip.getEntries();
  const refFonts = new Map(); // fontName → { sources: string[] }
  const embeddedFontEntries = []; // zip entries that are font binaries

  // Classify each entry by whether it is a content file for its doc type.
  // "Content" = an XML that carries actual author-chosen fonts, not theme
  // defaults or font-substitution registries.
  const _isDocxContent = (n) =>
    /^word\/(document|styles|header\d*|footer\d*|footnotes|endnotes|comments)\d*\.xml$/.test(
      n,
    );
  const _isPptxContent = (n) =>
    /^ppt\/(slides\/slide|notesSlides\/notesSlide|slideLayouts\/slideLayout|slideMasters\/slideMaster)\d+\.xml$/.test(
      n,
    );
  const _isThemeXml = (n) => /\/theme\/theme\d*\.xml$/.test(n);
  const _isFontTable = (n) => n === "word/fontTable.xml";

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const name = entry.entryName.replace(/\\/g, "/");
    const ext = path.extname(name).toLowerCase();

    // Actual font binaries
    if (FONT_EXTENSIONS.has(ext)) {
      embeddedFontEntries.push(entry);
      continue;
    }
    // OOXML obfuscated embedded fonts (.odttf = XOR-obfuscated TTF)
    if (ext === ".odttf" || ext === ".fntdata") {
      embeddedFontEntries.push(entry);
      continue;
    }

    if (!name.endsWith(".xml")) continue;

    // Skip theme XMLs — they define template defaults, not authored content
    if (_isThemeXml(name)) continue;
    // Skip fontTable.xml — it is a font-substitution registry, not content
    if (_isFontTable(name)) continue;

    let xmlText;
    try {
      xmlText = entry.getData().toString("utf8");
    } catch {
      continue;
    }

    let mm;

    const isDocxContent = _isDocxContent(name);
    const isPptxContent = _isPptxContent(name);

    // DOCX run-level font attributes from content files only.
    // <w:rFonts w:ascii="FontName" w:hAnsi="FontName" ...>
    if (isDocxContent) {
      const wRFontsRe = /w:(?:ascii|hAnsi|cs|eastAsia)="([^"]+)"/g;
      while ((mm = wRFontsRe.exec(xmlText)) !== null) {
        _addRef(refFonts, mm[1].trim(), name);
      }
    }

    // PPTX / DrawingML: <a:latin typeface="FontName"/> in slide content only.
    // Excludes theme placeholders (+mj-lt / +mn-lt) via the character class.
    if (isPptxContent) {
      const aTypefaceRe = /<a:(?:latin|ea|cs)\s[^>]*typeface="([^"+][^"]*)"/g;
      while ((mm = aTypefaceRe.exec(xmlText)) !== null) {
        const fname = mm[1].trim();
        if (fname) _addRef(refFonts, fname, name);
      }
    }
  }

  // ── Process embedded font binaries ────────────────────────────────────────
  const fonts = [];
  const seenEmbedded = new Set();

  for (const entry of embeddedFontEntries) {
    const name = entry.entryName.replace(/\\/g, "/");
    const ext = path.extname(name).toLowerCase();
    const filename = path.basename(name, ext);
    const isObfuscated = ext === ".odttf" || ext === ".fntdata";

    let family = filename;
    let meta = {};

    if (!isObfuscated && FONT_EXTENSIONS.has(ext)) {
      try {
        const data = entry.getData();
        meta = await readFontMeta(data, name);
        family = meta.family || filename;
      } catch {
        /* ignore read errors */
      }
    }

    seenEmbedded.add(family.toLowerCase());
    seenEmbedded.add(filename.toLowerCase());

    fonts.push({
      family,
      realFamily: family,
      postScriptName: meta.postScriptName || "",
      fullName: meta.fullName || "",
      format: isObfuscated
        ? "Embedded (OOXML)"
        : meta.format || ext.slice(1).toUpperCase(),
      version: meta.version || "",
      copyright: meta.copyright || "",
      licenseURL: meta.licenseURL || "",
      designer: meta.designer || "",
      mismatch: false,
      sourceType: "embedded",
      fileSize: entry.header.size,
      glyphCount: meta.glyphCount || 0,
      location: name,
    });
  }

  // ── Process referenced (not embedded) fonts ───────────────────────────────
  for (const [fname, info] of refFonts) {
    // Skip OOXML internal theme placeholder names like "+mj-lt"
    if (/^[\+\-]/.test(fname) || fname === "") continue;
    // Skip fonts already captured as embedded binaries
    if (seenEmbedded.has(fname.toLowerCase())) continue;

    fonts.push({
      family: fname,
      realFamily: fname,
      postScriptName: "",
      fullName: "",
      format: "Referenced",
      version: "",
      copyright: "",
      licenseURL: "",
      designer: "",
      mismatch: false,
      sourceType: "referenced",
      fileSize: 0,
      glyphCount: 0,
      location: info.sources[0] || "",
    });
  }

  return {
    type: "doc",
    docPath: filePath,
    docType,
    docSize: stat.size,
    fileName: path.basename(filePath),
    fonts,
    uniqueFamilies: [...new Set(fonts.map((f) => f.family))].sort(),
    mismatches: [],
    totalFontFiles: embeddedFontEntries.length,
    scannedAt: new Date().toISOString(),
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function _addRef(map, name, source) {
  if (!name || name.length > 128) return;
  if (!map.has(name)) map.set(name, { sources: [] });
  if (!map.get(name).sources.includes(source)) {
    map.get(name).sources.push(source);
  }
}

module.exports = { scanDoc };
