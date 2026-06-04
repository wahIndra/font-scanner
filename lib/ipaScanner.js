"use strict";

/**
 * ipaScanner.js
 * Scans an iOS / macOS .ipa (or .app zipped) for bundled fonts.
 *
 * IPA structure (it's a ZIP):
 *   Payload/
 *     AppName.app/
 *       Info.plist            ← app metadata (binary or XML plist)
 *       AppName               ← main binary (not scanned here)
 *       Frameworks/
 *         SomeLib.framework/
 *           *.ttf / *.otf
 *       *.ttf / *.otf         ← fonts at app root
 *
 * We use fontMetaReader to extract the REAL embedded name from every font
 * file, then compare it to the filename the developer used — surfacing any
 * deliberate or accidental name obfuscation.
 */

const AdmZip = require("adm-zip");
const path = require("path");
const fs = require("fs");
const { readFontMeta, detectMismatch } = require("./fontMetaReader");
const { scoreScanResult } = require("./riskScorer");

const FONT_EXTENSIONS = new Set([".ttf", ".otf", ".woff", ".woff2"]);

// ── Info.plist helpers ────────────────────────────────────────────────────────

/**
 * Very lightweight binary/XML plist reader that extracts only the string
 * values we care about (CFBundleDisplayName, CFBundleName, CFBundleVersion,
 * MinimumOSVersion, UIDeviceFamily) without pulling in a full plist library.
 */
function parsePlist(buf) {
  const meta = {};
  if (!buf || buf.length < 8) return meta;

  const str = buf.toString("utf8", 0, Math.min(buf.length, 32));

  // ── XML plist ──────────────────────────────────────────────────────────────
  if (str.includes("<?xml") || str.includes("<plist")) {
    const text = buf.toString("utf8");
    const pairs = [
      ...text.matchAll(
        /<key>([^<]+)<\/key>\s*<(?:string|integer|real)>([^<]*)<\/(?:string|integer|real)>/gs,
      ),
    ];
    for (const [, key, val] of pairs) meta[key.trim()] = val.trim();
    return meta;
  }

  // ── Binary plist (bplist00) — extract printable strings only ──────────────
  if (
    buf.readUInt32BE(0) === 0x62706c69 &&
    buf.readUInt32BE(4) === 0x73743030
  ) {
    // 'bplist00'
    // We do a simple pass: find UTF-8 runs of printable ASCII >= 3 chars
    // and heuristically match them to known keys.
    const text = buf.toString("binary");
    const KEYS = [
      "CFBundleDisplayName",
      "CFBundleName",
      "CFBundleVersion",
      "MinimumOSVersion",
      "DTSDKName",
    ];
    for (const key of KEYS) {
      const idx = text.indexOf(key);
      if (idx === -1) continue;
      // The value follows the key in the binary stream; scan forward for
      // a printable UTF-8 string (length-prefixed in bplist).
      let p = idx + key.length;
      while (p < buf.length && (buf[p] < 0x20 || buf[p] > 0x7e)) p++;
      const end = text.indexOf("\x00", p);
      const val = text
        .slice(p, end > p ? end : p + 64)
        .replace(/[^\x20-\x7e]/g, "")
        .trim();
      if (val) meta[key] = val;
    }
  }

  return meta;
}

// ── App name from Payload path ────────────────────────────────────────────────
function appNameFromPath(entryName) {
  // e.g. "Payload/MyApp.app/Info.plist" → "MyApp"
  const m = entryName.match(/^Payload\/([^/]+)\.app\//i);
  return m ? m[1] : null;
}

// ── Main IPA scan function ────────────────────────────────────────────────────
/**
 * @param {string} ipaPath  Path to the .ipa file.
 * @returns {Promise<IpaScanResult>}
 */
async function scanIpa(ipaPath) {
  const resolved = path.resolve(ipaPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }

  let zip;
  try {
    zip = new AdmZip(resolved);
  } catch (err) {
    throw new Error(`Failed to open IPA: ${err.message}`);
  }

  const entries = zip.getEntries();

  const fontEntries = [];
  const plistEntries = [];

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const name = entry.entryName.replace(/\\/g, "/");

    // Only process files inside Payload/
    if (!name.startsWith("Payload/")) continue;

    const ext = path.extname(name).toLowerCase();
    if (FONT_EXTENSIONS.has(ext)) {
      fontEntries.push(entry);
    } else if (path.basename(name) === "Info.plist") {
      plistEntries.push(entry);
    }
  }

  // ── Read app metadata from Info.plist ─────────────────────────────────────
  const appMeta = {};
  for (const entry of plistEntries) {
    const name = entry.entryName.replace(/\\/g, "/");
    const appName = appNameFromPath(name);
    if (!appName) continue;
    // Only read the top-level app plist (not framework plists)
    if (name.split("/").length !== 3) continue;
    const plist = parsePlist(entry.getData());
    appMeta.displayName =
      plist.CFBundleDisplayName || plist.CFBundleName || appName;
    appMeta.bundleVersion = plist.CFBundleVersion || "";
    appMeta.minOS = plist.MinimumOSVersion || "";
    appMeta.sdkName = plist.DTSDKName || "";
    break;
  }

  // ── Parse each font file ───────────────────────────────────────────────────
  const fonts = [];
  for (const entry of fontEntries) {
    const name = entry.entryName.replace(/\\/g, "/");
    const ext = path.extname(name).toLowerCase();
    const filename = path.basename(name, ext);
    const size = entry.header.size;

    // Derive location category
    let location = "app root";
    if (/\/Frameworks\//i.test(name)) location = "Frameworks";
    else if (/\/Plugins\//i.test(name)) location = "Plugins";

    const buf = entry.getData();
    const meta = await readFontMeta(buf, name);

    const declaredName = filename; // what the developer named the file
    const realFamily = meta.family || null; // null when metadata is stripped/unreadable
    const mismatch = realFamily
      ? detectMismatch(declaredName, realFamily)
      : false;

    fonts.push({
      family: filename, // declared name used for grouping/display
      file: name,
      filename: filename,
      ext: ext.slice(1).toUpperCase(),
      size,
      location,
      // ── Real names from font binary ──────────────────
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
      mismatch, // true → filename ≠ real embedded family name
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

  const uniqueFamilies = [
    ...new Set(fonts.map((f) => f.realFamily).filter(Boolean)),
  ].sort();
  const mismatches = fonts.filter((f) => f.mismatch);
  const stat = fs.statSync(resolved);

  const rawResult = {
    type: "ipa",
    ipaPath: resolved,
    ipaSize: stat.size,
    appMeta,
    fonts,
    uniqueFamilies,
    mismatches,
    totalFontFiles: fonts.length,
    scannedAt: new Date().toISOString(),
  };
  return scoreScanResult(rawResult, "ipa");
}

module.exports = { scanIpa };
