"use strict";

/**
 * fontMetaReader.js
 * Unified font binary parser — reads the real embedded name table from any
 * font buffer regardless of what the file is named or what the developer
 * declared in CSS / Android XML / iOS plist.
 *
 * Supported formats:
 *   TTF / OTF  — opentype.js (native)
 *   WOFF       — opentype.js (native; WOFF1 wraps TTF tables with zlib)
 *   WOFF2      — wawoff2 (WASM Brotli) → opentype.js; graceful fallback
 *
 * Key insight: nameID 6 (PostScript name) and nameID 4 (Full name) are
 * mandated by the OpenType spec and CANNOT be changed by renaming a file or
 * aliasing the font in CSS / XML. They always reflect the designer's original
 * name, making them the authoritative source of truth.
 */

const opentype = require("opentype.js");

// Magic bytes (first 4 bytes, big-endian)
const MAGIC = {
  WOFF: 0x774f4646, // 'wOFF'
  WOFF2: 0x774f4632, // 'wOF2'
  TTF: 0x00010000, // TrueType
  OTF: 0x4f54544f, // 'OTTO' (CFF-based OpenType)
  TTC: 0x74746366, // 'ttcf' (TrueType Collection)
};

function detectFormat(buf) {
  if (!buf || buf.length < 4) return "UNKNOWN";
  const m = buf.readUInt32BE(0);
  if (m === MAGIC.WOFF2) return "WOFF2";
  if (m === MAGIC.WOFF) return "WOFF";
  if (m === MAGIC.OTF) return "OTF";
  if (m === MAGIC.TTC) return "TTC";
  // TTF has versions: 0x00010000 or 0x00020000
  return "TTF";
}

/**
 * Try to load wawoff2 (optional WASM dep). Returns null if not installed.
 */
let _wawoff2 = undefined;
function getWawoff2() {
  if (_wawoff2 !== undefined) return _wawoff2;
  try {
    _wawoff2 = require("wawoff2");
  } catch {
    _wawoff2 = null;
  }
  return _wawoff2;
}

/**
 * Extract every localised string variant from a name record,
 * preferring English, then the first available language.
 */
function pickName(nameRecord) {
  if (!nameRecord) return null;
  return nameRecord.en || Object.values(nameRecord).find(Boolean) || null;
}

/**
 * Parse a font buffer and return the real embedded metadata.
 *
 * @param {Buffer} buf   Raw font file bytes.
 * @param {string} [hint] Optional filename/URL hint used when parsing fails.
 * @returns {Promise<FontMeta>}
 */
async function readFontMeta(buf, hint = "") {
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf);

  const format = detectFormat(buf);
  let parseBuf = buf;

  // ── WOFF2: decompress with wawoff2 ──────────────────────────────────────
  if (format === "WOFF2") {
    const wawoff2 = getWawoff2();
    if (wawoff2) {
      try {
        const ttfUint8 = await wawoff2.decompress(buf);
        parseBuf = Buffer.from(ttfUint8);
      } catch (e) {
        return _metaError(
          format,
          hint,
          `WOFF2 decompression failed: ${e.message}`,
        );
      }
    } else {
      // wawoff2 not installed — return partial result with URL/filename hint
      return _metaError(
        format,
        hint,
        "Install wawoff2 for WOFF2 metadata support",
      );
    }
  }

  // ── TTC: read the first font in the collection ──────────────────────────
  // opentype.js handles TTC via parseBuffer; no special pre-processing needed.

  // ── opentype.js parse ────────────────────────────────────────────────────
  try {
    // opentype.js needs an ArrayBuffer view
    const ab = parseBuf.buffer.slice(
      parseBuf.byteOffset,
      parseBuf.byteOffset + parseBuf.byteLength,
    );
    const font = opentype.parse(ab, { lowMemory: false });
    const n = font.names;

    const family =
      pickName(n.preferredFamily) ||
      pickName(n.fontFamily) ||
      _hintFamily(hint);
    const subfamily =
      pickName(n.preferredSubfamily) || pickName(n.fontSubfamily) || "Regular";
    const postScriptName = pickName(n.postScriptName) || "";
    const fullName = pickName(n.fullName) || "";
    const version = pickName(n.version) || "";
    const designer = pickName(n.designer) || "";
    const copyright = pickName(n.copyright) || "";
    const trademark = pickName(n.trademark) || "";
    const licenseURL = pickName(n.licenseURL) || pickName(n.license) || "";
    const manufacturer = pickName(n.manufacturer) || "";
    const description = pickName(n.description) || "";
    const manufacturerURL = pickName(n.manufacturerURL) || "";
    const designerURL = pickName(n.designerURL) || "";
    const uniqueID = pickName(n.uniqueID) || "";

    // OS/2 vendor ID — 4-char foundry code; survives most name-table obfuscation
    const vendorID = (font.tables?.os2?.achVendID || "").trim();

    return {
      format,
      family,
      subfamily,
      postScriptName,
      fullName,
      version,
      designer,
      designerURL,
      copyright,
      trademark,
      licenseURL,
      manufacturer,
      manufacturerURL,
      description,
      uniqueID,
      vendorID,
      glyphCount: font.glyphs?.length || 0,
      unitsPerEm: font.unitsPerEm || 0,
      error: null,
    };
  } catch (err) {
    return _metaError(format, hint, err.message);
  }
}

/** Compare the CSS/XML declared name against the real embedded name. */
function detectMismatch(declaredName, realFamily) {
  if (!declaredName || !realFamily) return false;
  // Normalise: lowercase, remove spaces/hyphens
  const norm = (s) => s.toLowerCase().replace(/[\s\-_]/g, "");
  return norm(declaredName) !== norm(realFamily);
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function _metaError(format, hint, errorMsg) {
  return {
    format,
    family: _hintFamily(hint),
    subfamily: null,
    postScriptName: null,
    fullName: null,
    version: null,
    designer: null,
    designerURL: null,
    copyright: null,
    trademark: null,
    licenseURL: null,
    manufacturer: null,
    manufacturerURL: null,
    description: null,
    uniqueID: null,
    vendorID: null,
    glyphCount: 0,
    unitsPerEm: 0,
    error: errorMsg,
  };
}

/** Extract a best-guess family name from a filename or URL. */
function _hintFamily(hint) {
  if (!hint) return null;
  // Strip query string and path
  const base = hint.split("?")[0].split("/").pop() || "";
  // Remove extension and common suffixes like -Bold, _Regular, etc.
  return (
    base
      .replace(/\.(ttf|otf|woff2?|eot)$/i, "")
      .replace(
        /[-_](bold|italic|regular|light|thin|medium|condensed|semibold|extrabold|black|heavy|narrow)$/i,
        "",
      ) || null
  );
}

module.exports = { readFontMeta, detectMismatch, detectFormat };
