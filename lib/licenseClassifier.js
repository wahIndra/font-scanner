"use strict";

/**
 * licenseClassifier.js  (v2)
 * ─────────────────────────────────────────────────────────────────────────────
 * Thin façade that bridges the old classifyLicense() API and the new
 * licenseKnowledgeBase + riskScorer pipeline.
 *
 * The canonical classification logic now lives in:
 *   lib/licenseKnowledgeBase.js  (data)
 *   lib/riskScorer.js            (scoring + badges + recommendations)
 *
 * This module keeps the legacy { type: 'FREE'|'PAID'|'UNKNOWN', label, detail }
 * shape so existing call-sites in reporter.js continue to work unchanged.
 */

const kb = require("./licenseKnowledgeBase");

/**
 * Classify a font's license.
 *
 * @param {{ licenseURL?: string, copyright?: string, family?: string, trademark?: string }} opts
 * @returns {{ type: 'FREE'|'PAID'|'UNKNOWN', label: string, detail: string }}
 */
function classifyLicense({
  licenseURL = "",
  copyright = "",
  trademark = "",
  family = "",
} = {}) {
  const url = licenseURL || "";
  const copy = (copyright + " " + trademark).trim();
  const fam = (family || "").trim();

  // ── 1. licenseURL ─────────────────────────────────────────────────────────
  if (url) {
    const urlMatch = kb.classifyLicenseUrl(url);
    if (urlMatch) {
      return {
        type: urlMatch.licenseType === "open-source" ? "FREE" : "PAID",
        label: urlMatch.license,
        detail: url,
      };
    }
  }

  // ── 2. Copyright / license text in binary ──────────────────────────────────
  if (copy) {
    const textMatch = kb.classifyLicenseText(copy);
    if (textMatch) {
      return {
        type: textMatch.licenseType === "open-source" ? "FREE" : "PAID",
        label: textMatch.license,
        detail: copy.slice(0, 80),
      };
    }
  }

  // ── 3. Known font family catalog ──────────────────────────────────────────
  const kbResult = kb.lookupFamily(fam);
  if (kbResult) {
    if (kbResult.category === "system") {
      return { type: "FREE", label: "System Font", detail: "" };
    }
    if (kbResult.category === "open-source") {
      return {
        type: "FREE",
        label: kbResult.entry.license || "Open-Source Font",
        detail: kbResult.entry.url || "",
      };
    }
    if (kbResult.category === "commercial") {
      return {
        type: "PAID",
        label: `${kbResult.entry.vendor || "Commercial Font"}`,
        detail: kbResult.entry.url || "",
      };
    }
  }

  // ── 4. Fallback heuristics on raw copyright text ──────────────────────────
  if (copy) {
    if (/google\s+(llc|inc)/i.test(copy)) {
      return {
        type: "FREE",
        label: "Google (Free)",
        detail: copy.slice(0, 80),
      };
    }
    if (/\bpublic\s+domain\b/i.test(copy)) {
      return {
        type: "FREE",
        label: "Public Domain",
        detail: copy.slice(0, 80),
      };
    }
    if (
      /\bfreeware\b|\bfree\s+for\s+(personal|commercial)\s+use\b/i.test(copy)
    ) {
      return { type: "FREE", label: "Freeware", detail: copy.slice(0, 80) };
    }
    if (/\ball rights reserved\b/i.test(copy)) {
      return {
        type: "PAID",
        label: "Commercial (All Rights Reserved)",
        detail: copy.slice(0, 80),
      };
    }
  }

  return { type: "UNKNOWN", label: "Unknown", detail: "" };
}

module.exports = { classifyLicense };

/* ─── Legacy dead code below — preserved for reference only ────────────────── */
/* eslint-disable */
/*

// ── Patterns matched against licenseURL ──────────────────────────────────────
const FREE_URL_RULES = [
  {
    p: /scripts\.sil\.org|sil\.org\/licenses\/ofl/i,
    label: "SIL Open Font License",
  },
  { p: /opensource\.org\/licenses/i, label: "OSI Open Source" },
  { p: /apache\.org\/licenses/i, label: "Apache License" },
  { p: /opensource\.org\/licenses\/mit/i, label: "MIT License" },
  { p: /creativecommons\.org\/licenses/i, label: "Creative Commons" },
  { p: /fonts\.google\.com/i, label: "Google Fonts (Free)" },
  { p: /ubuntu\.com\/legal\/font-licence/i, label: "Ubuntu Font Licence" },
  { p: /github\.com/i, label: "Open Source (GitHub)" },
];

const PAID_URL_RULES = [
  { p: /typography\.com/i, label: "Hoefler & Co" },
  { p: /myfonts\.com/i, label: "MyFonts" },
  { p: /fontshop\.com/i, label: "FontShop" },
  { p: /fonts\.com\/license/i, label: "Fonts.com" },
  { p: /monotype\.com/i, label: "Monotype" },
  { p: /linotype\.com/i, label: "Linotype" },
  { p: /adobe\.com/i, label: "Adobe" },
  { p: /emigre\.com/i, label: "Emigre" },
  { p: /commercialtype\.com/i, label: "Commercial Type" },
  { p: /klim\.co\.nz/i, label: "Klim Type Foundry" },
  { p: /typotheque\.com/i, label: "Typotheque" },
  { p: /fontspring\.com/i, label: "Fontspring" },
  { p: /underware\.nl/i, label: "Underware" },
  { p: /vllg\.com/i, label: "Village" },
];

// ── Known free font families (lowercase, partial-match aware) ─────────────────
const KNOWN_FREE = [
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
  "pt sans",
  "pt serif",
  "noto sans",
  "noto serif",
  "source sans",
  "source serif",
  "source code pro",
  "fira sans",
  "fira code",
  "fira mono",
  "inconsolata",
  "droid sans",
  "droid serif",
  "work sans",
  "rubik",
  "quicksand",
  "josefin sans",
  "exo",
  "merriweather",
  "playfair display",
  "bitter",
  "cabin",
  "libre franklin",
  "libre baskerville",
  "crimson text",
  "eb garamond",
  "dm sans",
  "dm serif",
  "plus jakarta sans",
  "geist",
  "space grotesk",
  "space mono",
  "outfit",
  "manrope",
  "syne",
  "be vietnam pro",
  "figtree",
  "onest",
  "instrument sans",
  "lexend",
  "bricolage grotesque",
  "font awesome",
  "material icons",
  "material symbols",
  "bootstrap icons",
  "zk85icons", // ZK framework icon font (often OFL)
];

// ── Known paid/commercial font families (lowercase) ───────────────────────────
const KNOWN_PAID = [
  "helvetica neue",
  "helvetica",
  "futura",
  "gill sans",
  "gotham",
  "proxima nova",
  "brandon grotesque",
  "circular",
  "freight display",
  "freight text",
  "chronicle",
  "acta",
  "domaine",
  "canela",
  "ff din",
  "din next",
  "dinot",
  "avenir",
  "myriad pro",
  "trade gothic",
  "museo",
  "museo sans",
  "neutraface",
  "bureau grotesque",
  "national",
  "tiempos",
  "graphik",
  "calibre",
  "atlas grotesk",
  "sentinel",
  "vitesse",
  "tungsten",
  "archer",
  "operator",
  "action text",
  "druk",
  "sabon",
  "new baskerville",
  "linotype didot",
  "neue helvetica",
];

/**
 * Classify a font's license.
 *
 * @param {{ licenseURL?: string, copyright?: string, family?: string }} opts
 * @returns {{ type: 'FREE'|'PAID'|'UNKNOWN', label: string, detail: string }}
 */
function classifyLicense({
  licenseURL = "",
  copyright = "",
  family = "",
} = {}) {
  const url = licenseURL || "";
  const copy = copyright || "";
  const fam = (family || "").toLowerCase();

  // ── 1. licenseURL → free ──────────────────────────────────────────────────
  for (const { p, label } of FREE_URL_RULES) {
    if (p.test(url)) return { type: "FREE", label, detail: url };
  }

  // ── 2. licenseURL → paid ──────────────────────────────────────────────────
  for (const { p, label } of PAID_URL_RULES) {
    if (p.test(url)) return { type: "PAID", label, detail: url };
  }

  // ── 3. copyright text analysis ────────────────────────────────────────────
  if (/\bopen font licen[sc]e\b|\bofl\b/i.test(copy)) {
    return {
      type: "FREE",
      label: "SIL Open Font License",
      detail: copy.slice(0, 80),
    };
  }
  if (/\bapache\b.{0,20}\blicen[sc]e\b/i.test(copy)) {
    return { type: "FREE", label: "Apache License", detail: copy.slice(0, 80) };
  }
  if (/\bmit\b.{0,20}\blicen[sc]e\b/i.test(copy)) {
    return { type: "FREE", label: "MIT License", detail: copy.slice(0, 80) };
  }
  if (/google\s+(llc|inc)/i.test(copy)) {
    return { type: "FREE", label: "Google (Free)", detail: copy.slice(0, 80) };
  }
  if (/\bfreeware\b|\bfree\s+for\s+(personal|commercial)\s+use\b/i.test(copy)) {
    return { type: "FREE", label: "Freeware", detail: copy.slice(0, 80) };
  }
  if (/\bpublic\s+domain\b/i.test(copy)) {
    return { type: "FREE", label: "Public Domain", detail: copy.slice(0, 80) };
  }

  // Paid: "all rights reserved" without any free-license qualifier
  if (/\ball rights reserved\b/i.test(copy)) {
    if (!/ofl|open font|apache|mit\b|creative commons/i.test(copy)) {
      const vendor = _extractVendor(copy);
      return {
        type: "PAID",
        label: vendor ? `${vendor} (Paid)` : "Commercial (All Rights Reserved)",
        detail: copy.slice(0, 80),
      };
    }
  }
  if (/\bmonotype\b|\blinotype\b|\badobe systems\b|\burw\b/i.test(copy)) {
    return {
      type: "PAID",
      label: "Commercial Foundry (Paid)",
      detail: copy.slice(0, 80),
    };
  }

  // ── 4. Font family name heuristics ───────────────────────────────────────
  for (const f of KNOWN_FREE) {
    if (fam === f || fam.startsWith(f) || fam.includes(f)) {
      return { type: "FREE", label: "Known Free Font", detail: "" };
    }
  }
  for (const f of KNOWN_PAID) {
    if (fam === f || fam.startsWith(f) || fam.includes(f)) {
      return { type: "PAID", label: "Known Commercial Font", detail: "" };
    }
  }

  return { type: "UNKNOWN", label: "Unknown", detail: "" };
}

*/
/* eslint-enable */
