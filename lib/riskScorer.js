"use strict";

/**
 * riskScorer.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Assigns a risk level, license classification, confidence score, badges,
 * and recommended action to every font entry.
 *
 * Risk levels:
 *   low    – clear evidence the font is open-source or OS-provided
 *   medium – partial evidence; requires manual confirmation
 *   high   – commercial/proprietary or strong suspicion of unlicensed use
 *   review – metadata stripped / mismatch / unknown origin
 *
 * Confidence levels:
 *   high   – multiple matching signals (URL + text + known catalog)
 *   medium – one strong signal
 *   low    – heuristic / name-only guess
 */

const kb = require("./licenseKnowledgeBase");

// ── Badge catalog ─────────────────────────────────────────────────────────────
const BADGE = {
  OPEN_SOURCE: { id: "open-source", label: "Open Source", color: "green" },
  GOOGLE_FONTS: { id: "google-fonts", label: "Google Fonts", color: "blue" },
  SYSTEM_FONT: { id: "system-font", label: "System Font", color: "gray" },
  COMMERCIAL: { id: "commercial", label: "Commercial", color: "orange" },
  UNKNOWN_LICENSE: {
    id: "unknown-license",
    label: "Unknown License",
    color: "yellow",
  },
  METADATA_MISMATCH: {
    id: "metadata-mismatch",
    label: "Metadata Mismatch",
    color: "red",
  },
  EMBEDDED_FONT: {
    id: "embedded-font",
    label: "Embedded Font",
    color: "purple",
  },
  REMOTE_FONT: { id: "remote-font", label: "Remote Font", color: "teal" },
  NEEDS_REVIEW: { id: "needs-review", label: "Needs Review", color: "red" },
  STRIPPED_METADATA: {
    id: "stripped-metadata",
    label: "Stripped Metadata",
    color: "orange",
  },
  PROPRIETARY: { id: "proprietary", label: "Proprietary", color: "red" },
};

// ── Recommendations ───────────────────────────────────────────────────────────
const REC = {
  low: "Font appears to be open-source or system-provided. Keep license notice where required.",
  medium:
    "License evidence is incomplete. Confirm usage rights with the original source.",
  high: "Embedded font appears commercial or has unknown origin. Request license proof or replace with an open-source alternative.",
  review:
    "CSS/app-declared name differs from the embedded binary name, or metadata is missing. Review for renamed or incorrectly declared fonts.",
  system:
    "System-provided font — no embedding license required. Ensure the target OS version includes this font.",
  gfonts:
    "Google Fonts font. All fonts on Google Fonts carry either OFL 1.1 or Apache 2.0. Preserve license notices in documentation.",
};

/**
 * Score a single font entry.
 *
 * @param {object} font  — Normalised font descriptor (see schema below)
 * @param {string} platform  — "web" | "apk" | "ipa"
 * @returns {ScoredFont}
 *
 * Font descriptor fields used:
 *   family, realFamily, postScriptName, fullName,
 *   version, copyright, licenseURL, designer,
 *   mismatch, format, fileSize,
 *   srcUrls / location,            — URL or file path
 *   sourceType,                    — "embedded"|"remote"|"system"|"css-import"
 *   fontService,                   — pre-detected service name
 */
function scoreFont(font, platform = "web") {
  const badges = [];
  let licenseType = "unknown";
  let license = "Unknown";
  let licenseEvidence = "";
  let confidence = "low";
  let risk = "review";
  let notes = [];
  let whyFlagged = [];
  let recommendation = REC.review;
  let sourceType = font.sourceType || "unknown";
  let fontService = font.fontService || "unknown";

  const family = (font.realFamily || font.family || "").trim();
  const cssName = (font.family || "").trim();
  const normFamily = family.toLowerCase().replace(/[\s\-_]/g, "");

  // ── Step 1: Source type badges ──────────────────────────────────────────────
  const srcUrl = (font.srcUrls && font.srcUrls[0]) || font.location || "";
  // Respect explicit sourceType (set by docScanner) rather than deriving from URL alone
  let isRemote, isEmbedded;
  if (font.sourceType === "embedded") {
    isRemote = false;
    isEmbedded = true;
  } else if (font.sourceType === "referenced") {
    isRemote = false;
    isEmbedded = false;
  } else if (font.sourceType === "remote" || font.sourceType === "remote-cdn") {
    isRemote = true;
    isEmbedded = false;
  } else {
    isRemote = /^https?:\/\//i.test(srcUrl);
    isEmbedded = !isRemote && srcUrl.length > 0;
  }

  if (isRemote) badges.push(BADGE.REMOTE_FONT);
  if (isEmbedded) badges.push(BADGE.EMBEDDED_FONT);

  // ── Step 2: CDN service lookup ──────────────────────────────────────────────
  const cdnSvc =
    kb.lookupCdnService(srcUrl) ||
    (font.fontService && CDN_SERVICES_BY_NAME[font.fontService]);

  if (cdnSvc) {
    fontService = cdnSvc.name;
    if (cdnSvc.name === "Google Fonts") {
      badges.push(BADGE.GOOGLE_FONTS);
    }
    if (cdnSvc.licenseType === "open-source") {
      licenseType = "open-source";
      license = cdnSvc.description;
      licenseEvidence = cdnSvc.evidence;
      confidence = cdnSvc.confidence;
    } else if (cdnSvc.licenseType === "commercial") {
      licenseType = "commercial";
      license = cdnSvc.description;
      licenseEvidence = cdnSvc.evidence;
      confidence = cdnSvc.confidence;
      whyFlagged.push(
        `Loaded from ${cdnSvc.name} — commercial web font service requiring active subscription.`,
      );
    }
  }

  // ── Step 3: License URL from font binary ───────────────────────────────────
  if (font.licenseURL) {
    const urlMatch = kb.classifyLicenseUrl(font.licenseURL);
    if (urlMatch) {
      // URL evidence overrides CDN guess if confidence is higher
      if (_confRank(urlMatch.confidence) >= _confRank(confidence)) {
        licenseType = urlMatch.licenseType;
        license = urlMatch.license;
        licenseEvidence = font.licenseURL;
        confidence = urlMatch.confidence;
      }
    }
  }

  // ── Step 4: Copyright / license text in font binary ────────────────────────
  const copyrightText = (font.copyright || "") + " " + (font.trademark || "");
  if (copyrightText.trim()) {
    const textMatch = kb.classifyLicenseText(copyrightText);
    if (textMatch && _confRank(textMatch.confidence) >= _confRank(confidence)) {
      licenseType = textMatch.licenseType;
      license = textMatch.license;
      licenseEvidence =
        licenseEvidence ||
        `Font metadata: "${copyrightText.trim().substring(0, 120)}"`;
      confidence = textMatch.confidence;
    }
  }

  // ── Step 5: Family name lookup in knowledge base ───────────────────────────
  const kbResult = kb.lookupFamily(family) || kb.lookupFamily(cssName);
  if (kbResult) {
    if (kbResult.category === "system") {
      licenseType = "system";
      license = "System Font";
      licenseEvidence = licenseEvidence || `Known ${platform} system font`;
      confidence = confidence === "low" ? "medium" : confidence;
      badges.push(BADGE.SYSTEM_FONT);
    } else if (kbResult.category === "open-source") {
      if (_confRank(confidence) <= _confRank("medium")) {
        licenseType = "open-source";
        license = kbResult.entry.license;
        licenseEvidence = licenseEvidence || kbResult.entry.url;
        confidence = confidence === "low" ? "medium" : confidence;
      }
      badges.push(BADGE.OPEN_SOURCE);
    } else if (kbResult.category === "commercial") {
      // PDF standard 14 Type1 fonts appear as referenced (viewer-provided) fonts
      // in every jsPDF document — they are part of the PDF spec (ISO 32000) and
      // require no license from the document creator when not embedded.
      if (font.sourceType === "referenced" && kb.isPdfStandardFont(family)) {
        licenseType = "standard";
        license = "PDF Standard Font (ISO 32000)";
        licenseEvidence =
          "PDF specification — viewer-provided, no embedding required";
        confidence = "high";
      } else {
        licenseType = "commercial";
        license = "Commercial — " + (kbResult.entry.vendor || "");
        licenseEvidence = licenseEvidence || kbResult.entry.url;
        confidence = "high";
        badges.push(BADGE.COMMERCIAL);
        whyFlagged.push(
          `"${family}" is a known commercial font by ${kbResult.entry.vendor}. ` +
            `Embedding requires a valid desktop/app license. ` +
            (kbResult.entry.note ? kbResult.entry.note : ""),
        );
      }
    }
  }

  // ── Step 6: System font check ──────────────────────────────────────────────
  if (licenseType === "unknown") {
    const platMap = { web: "web", apk: "android", ipa: "ios" };
    if (
      kb.isSystemFont(family, platMap[platform] || "all") ||
      kb.isSystemFont(cssName, platMap[platform] || "all")
    ) {
      licenseType = "system";
      license = "System Font";
      licenseEvidence = licenseEvidence || `Known ${platform} system font`;
      confidence = confidence === "low" ? "medium" : confidence;
      badges.push(BADGE.SYSTEM_FONT);
    }
  }

  // ── Step 7: Metadata mismatch flag ────────────────────────────────────────
  if (font.mismatch) {
    badges.push(BADGE.METADATA_MISMATCH);
    whyFlagged.push(
      `CSS/app declares "${cssName}" but the font binary contains family name "${font.realFamily}". ` +
        `This could indicate a renamed font, incorrect @font-face declaration, or deliberate obfuscation.`,
    );
  }

  // ── Step 8: Stripped metadata flag ────────────────────────────────────────
  const hasMetadata = !!(font.version || font.copyright || font.licenseURL);
  if (!hasMetadata && (isEmbedded || (isRemote && !cdnSvc))) {
    badges.push(BADGE.STRIPPED_METADATA);
    notes.push(
      "Font binary has no embedded version, copyright, or license URL.",
    );
    whyFlagged.push(
      "Font metadata appears stripped. This is common with CDN-served subset WOFF2 files (expected) but is a concern for self-hosted or embedded fonts.",
    );
  }

  // ── Step 9: Determine final risk level ────────────────────────────────────
  if (licenseType === "system") {
    risk = "low";
    recommendation = REC.system;
  } else if (licenseType === "standard") {
    // PDF standard 14 fonts — viewer-provided per ISO 32000, no licensing concern
    risk = "low";
    recommendation =
      "Font is part of the PDF standard (ISO 32000). No license required from document creators — provided by the PDF viewer.";
  } else if (licenseType === "open-source") {
    risk = "low";
    recommendation = cdnSvc?.name === "Google Fonts" ? REC.gfonts : REC.low;
  } else if (licenseType === "commercial") {
    risk = "high";
    recommendation = REC.high;
    badges.push(BADGE.PROPRIETARY);
  } else {
    // unknown
    risk = "review";
    recommendation = REC.review;
    badges.push(BADGE.UNKNOWN_LICENSE);
  }

  // Mismatch on a commercial font stays high; otherwise escalate to review only
  if (font.mismatch && risk === "low") risk = "medium";

  // Downgrade risk for pure CSS generic names (serif, sans-serif etc.)
  if (
    !family ||
    /^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(family)
  ) {
    licenseType = "system";
    license = "CSS Generic Family";
    risk = "low";
    confidence = "high";
    recommendation = REC.system;
  }

  // ── Step 10: Confidence badge fallback ────────────────────────────────────
  if (confidence === "low" && licenseType === "unknown") {
    notes.push(
      "No license evidence found in metadata, URL, or known databases.",
    );
  }

  // Deduplicate badges
  const seenBadgeIds = new Set();
  const uniqueBadges = badges.filter((b) => {
    if (seenBadgeIds.has(b.id)) return false;
    seenBadgeIds.add(b.id);
    return true;
  });

  return {
    ...font,
    // Audit fields
    licenseType,
    license,
    licenseEvidence,
    confidence,
    risk,
    fontService,
    sourceType,
    badges: uniqueBadges,
    recommendation,
    whyFlagged: whyFlagged.length ? whyFlagged : null,
    notes: notes.length ? notes : null,
  };
}

/**
 * Score all fonts in a scan result and attach audit fields.
 * Works for web (fontFaces), APK (fonts), and IPA (fonts).
 *
 * @param {object} scanResult
 * @param {"web"|"apk"|"ipa"} platform
 * @returns {object}  — mutates result.fontFaces / result.fonts in place; returns result
 */
function scoreScanResult(scanResult, platform = "web") {
  if (platform === "web") {
    if (Array.isArray(scanResult.fontFaces)) {
      scanResult.fontFaces = scanResult.fontFaces.map((f) => {
        const sourceType = _webSourceType(f);
        const fontService = _detectFontService(f.srcUrls || []);
        return scoreFont({ ...f, sourceType, fontService }, platform);
      });
    }
  } else {
    if (Array.isArray(scanResult.fonts)) {
      scanResult.fonts = scanResult.fonts.map((f) => {
        const sourceType = f.sourceType || "embedded";
        return scoreFont({ ...f, sourceType }, platform);
      });
    }
  }

  // Attach aggregated audit summary
  scanResult.auditSummary = buildAuditSummary(
    platform === "web" ? scanResult.fontFaces || [] : scanResult.fonts || [],
    platform,
  );

  return scanResult;
}

/**
 * Build the aggregated audit summary card data.
 */
function buildAuditSummary(fonts, platform) {
  const summary = {
    total: fonts.length,
    embedded: 0,
    remote: 0,
    system: 0,
    openSource: 0,
    commercial: 0,
    unknown: 0,
    mismatches: 0,
    riskHigh: 0,
    riskMedium: 0,
    riskLow: 0,
    riskReview: 0,
    needsReview: 0,
    platform,
  };

  for (const f of fonts) {
    if (f.badges?.some((b) => b.id === "embedded-font")) summary.embedded++;
    if (f.badges?.some((b) => b.id === "remote-font")) summary.remote++;
    if (f.licenseType === "system") summary.system++;
    if (f.licenseType === "standard") summary.system++; // PDF standard 14 → count as system
    if (f.licenseType === "open-source") summary.openSource++;
    if (f.licenseType === "commercial") summary.commercial++;
    if (f.licenseType === "unknown") summary.unknown++;
    if (f.mismatch) summary.mismatches++;
    if (f.risk === "high") summary.riskHigh++;
    if (f.risk === "medium") summary.riskMedium++;
    if (f.risk === "low") summary.riskLow++;
    if (f.risk === "review") summary.riskReview++;
    if (f.risk === "high" || f.risk === "review") summary.needsReview++;
  }

  return summary;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function _confRank(conf) {
  return { high: 3, medium: 2, low: 1 }[conf] || 0;
}

function _webSourceType(face) {
  const src = (face.srcUrls || []).join(" ") + " " + (face.src || "");
  if (/fonts\.googleapis|fonts\.gstatic|typekit|bunny\.net/i.test(src))
    return "remote-cdn";
  if (/^https?:\/\//i.test(src)) return "remote";
  if (src.includes("data:")) return "inline-data";
  if (src.length > 0) return "local";
  return "css-declared";
}

function _detectFontService(srcUrls) {
  for (const url of srcUrls) {
    const svc = kb.lookupCdnService(url);
    if (svc) return svc.name;
  }
  return "unknown";
}

// Build a name-keyed index for CDN services
const CDN_SERVICES_BY_NAME = {};
for (const svc of kb.CDN_SERVICES) {
  CDN_SERVICES_BY_NAME[svc.name] = svc;
}

module.exports = { scoreFont, scoreScanResult, buildAuditSummary, BADGE };
