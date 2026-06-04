"use strict";

/**
 * reporter.js
 * Formats and prints scan results to the terminal.
 */

const chalk = require("chalk");
const Table = require("cli-table3");
const { classifyLicense } = require("./licenseClassifier");

const SYSTEM_FONTS = new Set([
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
  "Arial",
  "Arial Black",
  "Helvetica",
  "Helvetica Neue",
  "Times New Roman",
  "Times",
  "Courier New",
  "Courier",
  "Verdana",
  "Georgia",
  "Palatino",
  "Garamond",
  "Bookman",
  "Trebuchet MS",
  "Comic Sans MS",
  "Impact",
  "Tahoma",
  "Lucida Sans Unicode",
  "Lucida Console",
  "Symbol",
  "Webdings",
  "Wingdings",
  "-apple-system",
  "BlinkMacSystemFont",
  "Segoe UI",
  "Roboto",
  "Oxygen",
  "Ubuntu",
  "Cantarell",
  "Fira Sans",
  "Droid Sans",
  "Open Sans",
]);

// Pre-build a lowercase version for case-insensitive matching.
// Browsers often return computed font names in lowercase (e.g. "arial", "tahoma")
// even though the canonical names are title-cased.
const SYSTEM_FONTS_LOWER = new Set(
  [...SYSTEM_FONTS].map((f) => f.toLowerCase()),
);

function isSystemFont(name) {
  return SYSTEM_FONTS.has(name) || SYSTEM_FONTS_LOWER.has(name.toLowerCase());
}

function printBanner() {
  console.log("");
  console.log(chalk.bold.cyan("╔══════════════════════════════════════╗"));
  console.log(
    chalk.bold.cyan("║") +
      chalk.bold.white("        🔍  FONT SCANNER v1.0         ") +
      chalk.bold.cyan("║"),
  );
  console.log(chalk.bold.cyan("╚══════════════════════════════════════╝"));
  console.log("");
}

function printResult(result, { json = false, showSystem = false } = {}) {
  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const {
    url,
    pageTitle,
    computedFonts,
    fontFaces,
    fontLinks,
    fontNetworkUrls,
    fontServices,
    scannedAt,
  } = result;

  console.log(chalk.bold("  URL     : ") + chalk.underline.blue(url));
  console.log(
    chalk.bold("  Title   : ") + chalk.white(pageTitle || "(no title)"),
  );
  console.log(chalk.bold("  Scanned : ") + chalk.gray(scannedAt));
  console.log("");

  // ── Font Services ──────────────────────────────────────────────────────
  if (fontServices.length > 0) {
    console.log(chalk.bold.yellow("  ★ Font Services Detected"));
    for (const svc of fontServices) {
      console.log(`    ${chalk.green("✔")} ${chalk.bold(svc.name)}`);
      for (const u of svc.urls.slice(0, 3)) {
        console.log(
          `       ${chalk.gray("↳")} ${chalk.dim(u.length > 100 ? u.slice(0, 100) + "…" : u)}`,
        );
      }
    }
    console.log("");
  }

  // ── @font-face declarations (with real-name cross-reference) ──────────────
  if (fontFaces.length > 0) {
    const hasMeta = fontFaces.some((f) => f.realFamily);
    console.log(
      chalk.bold.magenta(`  @font-face Declarations  (${fontFaces.length})`),
    );

    if (hasMeta) {
      // Extended table: show declared vs real
      const tbl = new Table({
        head: [
          chalk.bold("CSS Declared Name"),
          chalk.bold("Real Embedded Name"),
          chalk.bold("PostScript Name"),
          chalk.bold("Weight"),
          chalk.bold("Style"),
          chalk.bold("⚠"),
        ],
        colWidths: [24, 24, 24, 10, 9, 4],
        style: { head: [], border: ["gray"] },
      });
      for (const f of fontFaces) {
        const flag = f.mismatch
          ? chalk.red("!")
          : f.realFamily
            ? chalk.green("✔")
            : chalk.dim("?");
        const realLabel = f.mismatch
          ? chalk.red(f.realFamily || "—")
          : f.realFamily
            ? chalk.green(f.realFamily)
            : chalk.dim("(pending)");
        tbl.push([
          chalk.cyan(f.family),
          realLabel,
          chalk.dim(f.postScriptName || "—"),
          f.weight,
          f.style,
          flag,
        ]);
      }
      console.log(tbl.toString());

      // Source URLs — where each font file was actually loaded from
      console.log(chalk.bold.blue("  Font File Locations"));
      for (const f of fontFaces) {
        const urls = (f.srcUrls || []).filter(Boolean);
        if (urls.length === 0) continue;
        console.log(
          `    ${chalk.cyan(f.family)} ${chalk.dim("(" + f.weight + " " + f.style + ")")}`,
        );
        for (const u of urls.slice(0, 2)) {
          const short = u.length > 100 ? u.slice(0, 100) + "…" : u;
          console.log(`       ${chalk.gray("↳")} ${chalk.dim(short)}`);
        }
      }
      console.log("");

      // Mismatch summary
      const mismatches = fontFaces.filter((f) => f.mismatch);
      if (mismatches.length > 0) {
        console.log(
          chalk.bold.red(
            `  ⚠  ${mismatches.length} name mismatch(es) detected:`,
          ),
        );
        for (const f of mismatches) {
          console.log(
            `    ${chalk.red("✖")} CSS declares ${chalk.bold.yellow('"' + f.family + '"')}` +
              `  but font binary embeds ${chalk.bold.red('"' + f.realFamily + '"')}`,
          );
        }
      }
    } else {
      // Simple table (no font files intercepted yet)
      const tbl = new Table({
        head: [chalk.bold("Family"), chalk.bold("Weight"), chalk.bold("Style")],
        colWidths: [36, 14, 12],
        style: { head: [], border: ["gray"] },
      });
      for (const f of fontFaces) {
        tbl.push([chalk.cyan(f.family), f.weight, f.style]);
      }
      console.log(tbl.toString());
    }
    console.log("");
  }

  // ── Font license classification ────────────────────────────────────────
  if (fontFaces.length > 0) {
    _printLicenseTable(fontFaces);
  }

  // ── Computed font families ─────────────────────────────────────────────
  const webFonts = computedFonts.filter((f) => !isSystemFont(f));
  const sysFonts = computedFonts.filter((f) => isSystemFont(f));

  if (webFonts.length > 0) {
    console.log(chalk.bold.green(`  Web / Custom Fonts  (${webFonts.length})`));
    // Build a lookup: family name → first matching @font-face src URL
    const faceByFamily = {};
    for (const f of fontFaces || []) {
      if (!faceByFamily[f.family] && f.srcUrls && f.srcUrls.length > 0) {
        faceByFamily[f.family] = f.srcUrls[0];
      }
    }
    const tbl = new Table({
      head: [chalk.bold("Font Family"), chalk.bold("Source URL")],
      colWidths: [30, 60],
      style: { head: [], border: ["gray"] },
    });
    webFonts.forEach((f) => {
      const src = faceByFamily[f] || "";
      const shortSrc = src.length > 57 ? src.slice(0, 57) + "…" : src;
      tbl.push([chalk.cyan(f), chalk.dim(shortSrc || "—")]);
    });
    console.log(tbl.toString());
    console.log("");
  }

  if (showSystem && sysFonts.length > 0) {
    console.log(
      chalk.bold.gray(`  System / Fallback Fonts  (${sysFonts.length})`),
    );
    const tbl = new Table({
      head: [chalk.bold("Font Family")],
      colWidths: [50],
      style: { head: [], border: ["gray"] },
    });
    sysFonts.forEach((f) => tbl.push([chalk.gray(f)]));
    console.log(tbl.toString());
    console.log("");
  } else if (sysFonts.length > 0) {
    console.log(
      chalk.dim(
        `  (${sysFonts.length} system/fallback font(s) hidden — use --show-system to display)`,
      ),
    );
    console.log("");
  }

  // ── Font file URLs ─────────────────────────────────────────────────────
  if (fontNetworkUrls.length > 0) {
    console.log(
      chalk.bold.blue(`  Font File Requests  (${fontNetworkUrls.length})`),
    );
    fontNetworkUrls.forEach((u) => {
      const short = u.length > 110 ? u.slice(0, 110) + "…" : u;
      console.log(`    ${chalk.dim("•")} ${chalk.dim(short)}`);
    });
    console.log("");
  }

  // ── Summary ────────────────────────────────────────────────────────────
  const total = computedFonts.length;
  console.log(
    chalk.bold("  Summary: ") +
      chalk.green(`${webFonts.length} web font(s)`) +
      chalk.gray(`, ${sysFonts.length} system font(s)`) +
      chalk.gray(`, ${fontFaces.length} @font-face rule(s)`) +
      chalk.gray(`, ${fontServices.length} font service(s)`),
  );
  console.log("");
}

// ── APK result printer ─────────────────────────────────────────────────────────
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function printApkResult(result, { json = false } = {}) {
  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const {
    apkPath,
    apkSize,
    fonts,
    fontFamilyXmls,
    uniqueFamilies,
    mismatches = [],
    scannedAt,
  } = result;

  console.log(chalk.bold("  APK     : ") + chalk.white(apkPath));
  console.log(chalk.bold("  Size    : ") + chalk.gray(formatBytes(apkSize)));
  console.log(chalk.bold("  Scanned : ") + chalk.gray(scannedAt));
  console.log("");

  if (fonts.length === 0) {
    console.log(chalk.yellow("  No bundled font files found in this APK."));
    console.log("");
    return;
  }

  _printFontFileTable("Bundled Font Files", fonts);
  _printMismatches(mismatches);
  _printUniqueFamilies(uniqueFamilies);
  _printFontMetaTable(fonts);
  _printLicenseTable(fonts);

  if (fontFamilyXmls && fontFamilyXmls.length > 0) {
    console.log(
      chalk.bold.yellow(
        `  res/font XML Definitions  (${fontFamilyXmls.length})`,
      ),
    );
    for (const xml of fontFamilyXmls) {
      console.log(`    ${chalk.dim("•")} ${chalk.white(xml.file)}`);
      for (const s of xml.strings.slice(0, 8)) {
        console.log(`       ${chalk.gray("↳")} ${chalk.dim(s)}`);
      }
    }
    console.log("");
  }

  _printSummary(fonts, uniqueFamilies, mismatches);
}

// ── IPA result printer ─────────────────────────────────────────────────────────
function printIpaResult(result, { json = false } = {}) {
  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const {
    ipaPath,
    ipaSize,
    appMeta = {},
    fonts,
    uniqueFamilies,
    mismatches = [],
    scannedAt,
  } = result;

  console.log(chalk.bold("  IPA     : ") + chalk.white(ipaPath));
  console.log(chalk.bold("  Size    : ") + chalk.gray(formatBytes(ipaSize)));
  if (appMeta.displayName)
    console.log(chalk.bold("  App     : ") + chalk.white(appMeta.displayName));
  if (appMeta.bundleVersion)
    console.log(chalk.bold("  Version : ") + chalk.gray(appMeta.bundleVersion));
  if (appMeta.minOS)
    console.log(chalk.bold("  Min iOS : ") + chalk.gray(appMeta.minOS));
  console.log(chalk.bold("  Scanned : ") + chalk.gray(scannedAt));
  console.log("");

  if (fonts.length === 0) {
    console.log(chalk.yellow("  No bundled font files found in this IPA."));
    console.log("");
    return;
  }

  _printFontFileTable("Bundled Font Files", fonts);
  _printMismatches(mismatches);
  _printUniqueFamilies(uniqueFamilies);
  _printFontMetaTable(fonts);
  _printLicenseTable(fonts);
  _printSummary(fonts, uniqueFamilies, mismatches);
}

// ── Shared table helpers ───────────────────────────────────────────────────────

function _printFontFileTable(title, fonts) {
  console.log(chalk.bold.green(`  ${title}  (${fonts.length})`));
  const tbl = new Table({
    head: [
      chalk.bold("Filename (Declared)"),
      chalk.bold("Real Family (Embedded)"),
      chalk.bold("Subfamily"),
      chalk.bold("Fmt"),
      chalk.bold("Size"),
      chalk.bold("✔"),
    ],
    colWidths: [28, 28, 14, 6, 10, 4],
    style: { head: [], border: ["gray"] },
  });
  for (const f of fonts) {
    const flag = f.mismatch
      ? chalk.red("!")
      : f.metaError
        ? chalk.dim("?")
        : chalk.green("✔");
    const realLabel = f.mismatch
      ? chalk.red(f.realFamily || "—")
      : chalk.cyan(f.realFamily || "—");
    const nameLabel = f.mismatch
      ? chalk.yellow(f.filename || (f.file || "").split("/").pop())
      : chalk.white(f.filename || (f.file || "").split("/").pop());
    tbl.push([
      nameLabel,
      realLabel,
      chalk.dim(f.realSubfamily || "—"),
      chalk.yellow(f.ext || f.format || "?"),
      chalk.dim(formatBytes(f.size)),
      flag,
    ]);
  }
  console.log(tbl.toString());

  // Full archive paths — one line per font
  console.log(chalk.bold.blue("  Archive Paths"));
  for (const f of fonts) {
    const label = f.mismatch
      ? chalk.yellow(f.realFamily || "?")
      : chalk.cyan(f.realFamily || "?");
    const loc = f.location ? chalk.dim(`[${f.location}]`) + " " : "";
    console.log(`    ${label}  ${loc}${chalk.dim(f.file || "—")}`);
  }
  console.log("");
}

function _printMismatches(mismatches) {
  if (!mismatches || mismatches.length === 0) return;
  console.log(
    chalk.bold.red(`  ⚠  ${mismatches.length} name mismatch(es) detected`),
  );
  console.log(
    chalk.dim(
      "     Filename/declared name differs from the real name embedded in the font binary.",
    ),
  );
  for (const f of mismatches) {
    const name = f.filename || (f.file || "").split("/").pop();
    console.log(
      `    ${chalk.red("✖")} Declared ${chalk.bold.yellow('"' + name + '"')}` +
        `  but font binary embeds ${chalk.bold.red('"' + f.realFamily + '"')}` +
        (f.postScriptName ? chalk.dim(` (${f.postScriptName})`) : ""),
    );
  }
  console.log("");
}

function _printUniqueFamilies(uniqueFamilies) {
  if (!uniqueFamilies || uniqueFamilies.length === 0) return;
  console.log(
    chalk.bold.magenta(
      `  Unique Real Font Families  (${uniqueFamilies.length})`,
    ),
  );
  const tbl = new Table({
    head: [chalk.bold("Font Family (from binary name table)")],
    colWidths: [54],
    style: { head: [], border: ["gray"] },
  });
  uniqueFamilies.forEach((f) => tbl.push([chalk.cyan(f)]));
  console.log(tbl.toString());
  console.log("");
}

function _printFontMetaTable(fonts) {
  const withMeta = fonts.filter((f) => f.glyphCount > 0);
  if (withMeta.length === 0) return;
  console.log(chalk.bold.blue("  Font Metadata  (TTF/OTF)"));
  const metaTbl = new Table({
    head: [
      chalk.bold("Real Family"),
      chalk.bold("PostScript Name"),
      chalk.bold("Designer"),
      chalk.bold("Glyphs"),
      chalk.bold("UPM"),
    ],
    colWidths: [26, 26, 18, 9, 7],
    style: { head: [], border: ["gray"] },
  });
  for (const f of withMeta) {
    metaTbl.push([
      chalk.cyan(f.realFamily || f.family || "—"),
      chalk.dim(f.postScriptName || "—"),
      chalk.dim(f.designer || "—"),
      String(f.glyphCount),
      String(f.unitsPerEm),
    ]);
  }
  console.log(metaTbl.toString());
  console.log("");
}

/**
 * Print a font license/copyright table.
 * Accepts either @font-face objects (web) or APK/IPA font objects.
 */
function _printLicenseTable(fonts) {
  // Filter to entries that have at least copyright or licenseURL data,
  // or for which we can attempt a family-name heuristic.
  const rows = fonts.map((f) => {
    const family = f.realFamily || f.family || "";
    const copyright = f.copyright || "";
    const licenseURL = f.licenseURL || "";
    const lic = classifyLicense({ licenseURL, copyright, family });
    return { family, copyright, licenseURL, lic };
  });

  if (rows.length === 0) return;

  console.log(chalk.bold.yellow("  Font Licenses"));

  const tbl = new Table({
    head: [
      chalk.bold("Font Family"),
      chalk.bold("License"),
      chalk.bold("Copyright"),
      chalk.bold("License URL"),
    ],
    colWidths: [28, 30, 36, 38],
    style: { head: [], border: ["gray"] },
  });

  for (const { family, copyright, licenseURL, lic } of rows) {
    // Colour-code the license type
    let licLabel;
    if (lic.type === "FREE")
      licLabel = chalk.green(`FREE  \u2014 ${lic.label}`);
    else if (lic.type === "PAID")
      licLabel = chalk.red(`PAID  \u2014 ${lic.label}`);
    else licLabel = chalk.dim(`?     \u2014 ${lic.label}`);

    const copyShort =
      copyright.length > 33 ? copyright.slice(0, 33) + "…" : copyright;
    const urlShort =
      licenseURL.length > 35 ? licenseURL.slice(0, 35) + "…" : licenseURL;

    tbl.push([
      chalk.cyan(family || "—"),
      licLabel,
      chalk.dim(copyShort || "—"),
      chalk.dim(urlShort || "—"),
    ]);
  }

  console.log(tbl.toString());
  console.log("");
}

function _printSummary(fonts, uniqueFamilies, mismatches) {
  const byExt = {};
  for (const f of fonts) {
    const key = f.ext || f.format || "?";
    byExt[key] = (byExt[key] || 0) + 1;
  }
  const extSummary = Object.entries(byExt)
    .map(([e, c]) => chalk.yellow(`${c} ${e}`))
    .join(chalk.gray(", "));
  const mismatchNote =
    mismatches && mismatches.length > 0
      ? chalk.red(` ⚠ ${mismatches.length} mismatch(es)`)
      : chalk.green(" ✔ all names verified");
  console.log(
    chalk.bold("  Summary: ") +
      chalk.green(`${fonts.length} font file(s)`) +
      chalk.gray(" — ") +
      extSummary +
      chalk.gray(
        `, ${(uniqueFamilies || []).length} unique real family name(s)`,
      ) +
      mismatchNote,
  );
  console.log("");
}

module.exports = { printBanner, printResult, printApkResult, printIpaResult };
