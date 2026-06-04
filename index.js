#!/usr/bin/env node
"use strict";

/**
 * index.js — Font Scanner CLI
 *
 * Auto-detects input type:
 *   • Path ending in .apk  → APK / Android font scanner
 *   • Path ending in .ipa  → IPA / Apple iOS font scanner
 *   • URL or domain name   → Web font scanner (Puppeteer)
 *
 * Usage:
 *   node index.js https://fonts.google.com
 *   node index.js vercel.com --show-system
 *   node index.js MyApp.apk
 *   node index.js MyApp.ipa
 *   node index.js MyApp.apk --json > fonts.json
 */

const yargs = require("yargs/yargs");
const { hideBin } = require("yargs/helpers");
const chalk = require("chalk");
const path = require("path");
const fs = require("fs");

const { scanFonts } = require("./lib/fontExtractor");
const { scanApk } = require("./lib/apkScanner");
const { scanIpa } = require("./lib/ipaScanner");
const { scanDoc } = require("./lib/docScanner");
const {
  printBanner,
  printResult,
  printApkResult,
  printIpaResult,
} = require("./lib/reporter");

const argv = yargs(hideBin(process.argv))
  .usage("Usage: $0 <target> [options]")
  .command(
    "$0 <target>",
    "Scan a website (URL) or Android app (.apk) for fonts",
    (y) => {
      y.positional("target", {
        describe: "URL to scan  OR  path to an .apk / .ipa file",
        type: "string",
      });
    },
  )
  // ── Web options ────────────────────────────────────────────────────────
  .option("timeout", {
    alias: "t",
    type: "number",
    default: 30000,
    describe: "[web] Page load timeout in milliseconds",
  })
  .option("wait", {
    alias: "w",
    type: "string",
    default: "networkidle2",
    choices: ["load", "domcontentloaded", "networkidle0", "networkidle2"],
    describe: "[web] Puppeteer waitUntil strategy",
  })
  .option("show-system", {
    alias: "s",
    type: "boolean",
    default: false,
    describe: "[web] Include system/fallback fonts in output",
  })
  .option("screenshot", {
    type: "boolean",
    default: false,
    describe: "[web] Save a screenshot of the page",
  })
  .option("screenshot-path", {
    type: "string",
    default: "screenshot.png",
    describe: "[web] Path for the screenshot file",
  })
  // ── Shared options ─────────────────────────────────────────────────────
  .option("json", {
    alias: "j",
    type: "boolean",
    default: false,
    describe: "Output raw JSON instead of formatted tables",
  })
  .option("fail-on", {
    alias: "f",
    type: "string",
    default: "none",
    choices: ["none", "review", "medium", "high", "any"],
    describe:
      "Exit with code 2 if fonts at this risk level or above are found (for CI/CD)",
  })
  .example("$0 https://fonts.google.com", "Scan Google Fonts homepage")
  .example("$0 vercel.com --show-system", "Scan Vercel, include system fonts")
  .example("$0 MyApp.apk", "Scan an Android APK for fonts")
  .example("$0 MyApp.ipa", "Scan an iOS / macOS IPA for fonts")
  .example("$0 MyApp.apk --json > fonts.json", "Export APK scan to JSON")
  .help()
  .alias("h", "help")
  .version("1.0.0").argv;

// ── Determine scan mode ──────────────────────────────────────────────────────
function resolveTarget(raw) {
  if (/\.apk$/i.test(raw)) return { mode: "apk", value: raw };
  if (/\.ipa$/i.test(raw)) return { mode: "ipa", value: raw };
  if (/\.(pdf|docx|pptx)$/i.test(raw)) return { mode: "doc", value: raw };
  if (/^https?:\/\//i.test(raw)) return { mode: "web", value: raw };
  if (fs.existsSync(path.resolve(raw))) {
    const ext = path.extname(raw).toLowerCase();
    if (ext === ".apk") return { mode: "apk", value: raw };
    if (ext === ".ipa") return { mode: "ipa", value: raw };
    if ([".pdf", ".docx", ".pptx"].includes(ext))
      return { mode: "doc", value: raw };
    throw new Error(`File "${raw}" must be .apk, .ipa, .pdf, .docx, or .pptx`);
  }
  return { mode: "web", value: "https://" + raw };
}

// ── Entry point ──────────────────────────────────────────────────────────────
async function main() {
  const { target } = argv;

  let resolved;
  try {
    resolved = resolveTarget(target);
  } catch (err) {
    console.error(chalk.red("  ✖ " + err.message));
    process.exit(1);
  }

  if (!argv.json) {
    printBanner();
    if (resolved.mode === "apk") {
      console.log(
        chalk.bold.white("  Mode    : ") + chalk.yellow("Android APK"),
      );
      console.log(
        chalk.bold.white("  File    : ") +
          chalk.white(path.resolve(resolved.value)),
      );
      console.log(
        chalk.dim("  Extracting APK and reading font name tables\u2026\n"),
      );
    } else if (resolved.mode === "ipa") {
      console.log(
        chalk.bold.white("  Mode    : ") + chalk.green("Apple iOS / macOS IPA"),
      );
      console.log(
        chalk.bold.white("  File    : ") +
          chalk.white(path.resolve(resolved.value)),
      );
      console.log(
        chalk.dim("  Extracting IPA and reading font name tables\u2026\n"),
      );
    } else if (resolved.mode === "doc") {
      console.log(
        chalk.bold.white("  Mode    : ") +
          chalk.magenta("Document (PDF/DOCX/PPTX)"),
      );
      console.log(
        chalk.bold.white("  File    : ") +
          chalk.white(path.resolve(resolved.value)),
      );
      console.log(chalk.dim("  Scanning document for embedded fonts\u2026\n"));
    } else {
      console.log(
        chalk.bold.white("  Mode    : ") + chalk.cyan("Web / Browser"),
      );
      console.log(
        chalk.bold.white("  URL     : ") + chalk.underline.blue(resolved.value),
      );
      console.log(
        chalk.dim(
          "  Please wait \u2014 loading page in headless browser\u2026\n",
        ),
      );
    }
  }

  let result;
  try {
    if (resolved.mode === "apk") {
      result = await scanApk(resolved.value);
    } else if (resolved.mode === "ipa") {
      result = await scanIpa(resolved.value);
    } else if (resolved.mode === "doc") {
      result = await scanDoc(resolved.value);
    } else {
      result = await scanFonts(resolved.value, {
        timeout: argv.timeout,
        waitUntil: argv.wait,
        screenshot: argv.screenshot,
        screenshotPath: path.resolve(argv["screenshot-path"]),
      });
    }
  } catch (err) {
    console.error(chalk.red("\n  ✖ Error: ") + err.message);
    process.exit(1);
  }

  if (resolved.mode === "apk") {
    printApkResult(result, { json: argv.json });
  } else if (resolved.mode === "ipa") {
    printIpaResult(result, { json: argv.json });
  } else {
    if (argv.screenshot && !argv.json) {
      console.log(
        chalk.dim(
          `  Screenshot saved to: ${path.resolve(argv["screenshot-path"])}\n`,
        ),
      );
    }
    printResult(result, { json: argv.json, showSystem: argv["show-system"] });
  }

  // ── CI/CD: exit with code 2 if risk threshold is exceeded ─────────────────
  const failOn = argv["fail-on"];
  if (failOn && failOn !== "none") {
    const s = result.auditSummary || {};
    const triggered =
      (failOn === "high" && s.riskHigh > 0) ||
      (failOn === "medium" && s.riskHigh + s.riskMedium > 0) ||
      (failOn === "review" && s.riskHigh + s.riskMedium + s.riskReview > 0) ||
      (failOn === "any" && s.riskHigh + s.riskMedium + s.riskReview > 0);

    if (triggered) {
      if (!argv.json) {
        console.error(
          chalk.red.bold(
            `\n  ✖ --fail-on ${failOn}: ` +
              `${s.riskHigh || 0} high, ${s.riskMedium || 0} medium, ${s.riskReview || 0} review font(s) found.`,
          ),
        );
      }
      process.exit(2);
    } else if (!argv.json) {
      console.log(
        chalk.green(`\n  ✔ --fail-on ${failOn}: no violations found.`),
      );
    }
  }
}

main();
