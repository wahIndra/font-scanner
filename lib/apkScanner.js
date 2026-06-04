"use strict";

/**
 * apkScanner.js
 * Scans an Android APK for bundled fonts.
 *
 * Strategy:
 *  1. Open APK as ZIP (APKs are standard ZIP archives).
 *  2. Collect every font file by extension (TTF, OTF, WOFF, WOFF2).
 *  3. For TTF/OTF: use opentype.js to read the name table (family, subfamily,
 *     PostScript name, version, designer, etc.).
 *  4. For res/font/*.xml: Android stores these as Binary XML in compiled APKs.
 *     We extract all strings from the Binary XML string pool to surface
 *     font family names and file references without requiring Java/apktool.
 *  5. Summarise paths, sizes, and unique family names.
 */

const AdmZip = require("adm-zip");
const path = require("path");
const fs = require("fs");
const { readFontMeta, detectMismatch } = require("./fontMetaReader");
const { scoreScanResult } = require("./riskScorer");

const FONT_EXTENSIONS = new Set([".ttf", ".otf", ".woff", ".woff2"]);

// ── Binary XML string-pool extractor ──────────────────────────────────────────
// Android Binary XML is the compiled form of layout/font XML files.
// The string pool chunk (type 0x0001) holds every attribute name and value.
// We extract that pool to recover font family names and @font references.
function extractBinaryXmlStrings(buf) {
  const strings = [];

  // Minimum: XML header (8 bytes)
  if (!buf || buf.length < 8) return strings;

  // Verify XML magic: chunk type = 0x0003 (RES_XML_TYPE)
  const chunkType = buf.readUInt16LE(0);
  if (chunkType !== 0x0003) return strings;

  let offset = 8; // skip the root XML header

  while (offset + 8 <= buf.length) {
    const type = buf.readUInt16LE(offset);
    const headerSize = buf.readUInt16LE(offset + 2);
    const chunkSize = buf.readUInt32LE(offset + 4);

    if (chunkSize === 0 || offset + chunkSize > buf.length) break;

    // RES_STRING_POOL_TYPE = 0x0001
    if (type === 0x0001 && headerSize >= 28) {
      const stringCount = buf.readUInt32LE(offset + 8);
      const flags = buf.readUInt32LE(offset + 16);
      const stringsStart = buf.readUInt32LE(offset + 20);
      const isUtf8 = (flags & 0x100) !== 0;

      const offsetTableBase = offset + headerSize;
      const strDataBase = offset + stringsStart;

      for (let i = 0; i < stringCount; i++) {
        if (offsetTableBase + i * 4 + 4 > buf.length) break;
        const strOffset = buf.readUInt32LE(offsetTableBase + i * 4);
        const pos0 = strDataBase + strOffset;
        if (pos0 >= buf.length) continue;

        try {
          let str;
          if (isUtf8) {
            // Skip UTF-16 char count (1-2 bytes)
            let p = pos0;
            if (buf[p] & 0x80) p += 2;
            else p += 1;
            // Read UTF-8 byte length (1-2 bytes)
            let byteLen = buf[p];
            if (byteLen & 0x80) {
              byteLen = ((byteLen & 0x7f) << 8) | buf[p + 1];
              p += 2;
            } else {
              p += 1;
            }
            str = buf.slice(p, p + byteLen).toString("utf8");
          } else {
            // UTF-16LE: 2-byte length prefix
            let len = buf.readUInt16LE(pos0);
            if (len & 0x8000) {
              len = ((len & 0x7fff) << 16) | buf.readUInt16LE(pos0 + 2);
            }
            const dataStart = pos0 + (len & 0x8000 ? 4 : 2);
            str = buf.slice(dataStart, dataStart + len * 2).toString("utf16le");
          }
          if (str && str.trim().length > 0) strings.push(str.trim());
        } catch {
          // Malformed entry — skip
        }
      }
      break; // string pool always comes first; done
    }

    offset += chunkSize;
  }

  return strings;
}

// Filter strings that look like font-related values
function filterFontStrings(strings) {
  return strings.filter(
    (s) =>
      /\.(ttf|otf|woff2?)$/i.test(s) || // font file ref
      /font/i.test(s) || // "font" in value
      /typeface/i.test(s) || // Android typeface attr
      /\b(bold|italic|condensed|light|thin|medium|regular|black|semibold|extrabold|extralight)\b/i.test(
        s,
      ),
  );
}

// ── Main APK scan function ────────────────────────────────────────────────────
/**
 * @param {string} apkPath  Absolute or relative path to the .apk file
 * @returns {Promise<ApkScanResult>}
 */
async function scanApk(apkPath) {
  const resolved = path.resolve(apkPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }

  let zip;
  try {
    zip = new AdmZip(resolved);
  } catch (err) {
    throw new Error(`Failed to open APK: ${err.message}`);
  }

  const entries = zip.getEntries();

  // Classify entries
  const fontEntries = []; // entries with font extensions
  const fontXmlEntries = []; // res/font/*.xml

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const name = entry.entryName.replace(/\\/g, "/");
    const ext = path.extname(name).toLowerCase();

    if (FONT_EXTENSIONS.has(ext)) {
      fontEntries.push(entry);
    } else if (/^res\/font\/.+\.xml$/i.test(name)) {
      fontXmlEntries.push(entry);
    }
  }

  // ── Parse font files ───────────────────────────────────────────────────
  const fonts = [];
  for (const entry of fontEntries) {
    const name = entry.entryName.replace(/\\/g, "/");
    const ext = path.extname(name).toLowerCase();
    const filename = path.basename(name, ext);
    const size = entry.header.size;

    const buf = entry.getData();
    const meta = await readFontMeta(buf, name);

    // Detect likely directory category
    let location = "other";
    if (name.startsWith("assets/")) location = "assets";
    else if (name.startsWith("res/font/")) location = "res/font";
    else if (name.startsWith("res/raw/")) location = "res/raw";

    const declaredName = filename; // what dev named the file
    const realFamily = meta.family || null; // null when metadata is stripped/unreadable
    const mismatch = realFamily
      ? detectMismatch(declaredName, realFamily)
      : false;

    fonts.push({
      family: filename, // declared name used for grouping/display
      file: name,
      filename,
      ext: ext.slice(1).toUpperCase(),
      size,
      location,
      // ── Real names from the font binary ──────────────
      realFamily,
      realSubfamily: meta.subfamily || "Unknown",
      postScriptName: meta.postScriptName || "",
      fullName: meta.fullName || "",
      version: meta.version || "",
      designer: meta.designer || "",
      format: meta.format,
      glyphCount: meta.glyphCount,
      unitsPerEm: meta.unitsPerEm,
      // ── Cross-reference ──────────────────────────────
      declaredName,
      mismatch, // true → filename ≠ real embedded family
      metaError: meta.error || null,
      // ── License ───────────────────────────────────
      copyright: meta.copyright || "",
      licenseURL: meta.licenseURL || "",
      trademark: meta.trademark || "",
      // ── Additional identity clues ─────────────────
      manufacturer: meta.manufacturer || "",
      manufacturerURL: meta.manufacturerURL || "",
      description: meta.description || "",
      designerURL: meta.designerURL || "",
      uniqueID: meta.uniqueID || "",
      vendorID: meta.vendorID || "",
    });
  }

  // ── Parse font-family XML files ────────────────────────────────────────
  const fontFamilyXmls = [];
  for (const entry of fontXmlEntries) {
    const name = entry.entryName.replace(/\\/g, "/");
    const buf = entry.getData();
    const raw = extractBinaryXmlStrings(buf);
    const relevant = filterFontStrings(raw);
    fontFamilyXmls.push({ file: name, strings: relevant });
  }

  // ── Build unique family list & mismatches ────────────────────────────
  const familySet = new Set(fonts.map((f) => f.realFamily).filter(Boolean));
  for (const xml of fontFamilyXmls) {
    for (const s of xml.strings) {
      if (!/[/\\.]/.test(s) && s.length < 80) familySet.add(s);
    }
  }

  const mismatches = fonts.filter((f) => f.mismatch);
  const stat = fs.statSync(resolved);

  const rawResult = {
    type: "apk",
    apkPath: resolved,
    apkSize: stat.size,
    fonts,
    fontFamilyXmls,
    uniqueFamilies: [...familySet].sort(),
    mismatches,
    totalFontFiles: fonts.length,
    scannedAt: new Date().toISOString(),
  };
  return scoreScanResult(rawResult, "apk");
}

module.exports = { scanApk };
