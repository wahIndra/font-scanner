"use strict";

/**
 * fontExtractor.js
 * Core logic: launches Puppeteer, walks the DOM, and collects font data.
 *
 * Real-name detection:
 *   Every font file served to the browser is intercepted via page.on('response').
 *   Each buffer is passed through fontMetaReader to extract the PostScript name
 *   and family name embedded in the font binary — these cannot be changed by
 *   renaming the file or aliasing the font in CSS. The result is cross-
 *   referenced against the @font-face declared name so mismatches are flagged.
 */

const puppeteer = require("puppeteer");
const https = require("https");
const http = require("http");
const { URL } = require("url");
const { readFontMeta, detectMismatch } = require("./fontMetaReader");
const { scoreScanResult } = require("./riskScorer");

/**
 * Fetch a font file directly via http/https and return its Buffer.
 * Times out after 10 s. Returns null on any error.
 */
function fetchFontBuffer(fontUrl) {
  return new Promise((resolve) => {
    const lib = fontUrl.startsWith("https") ? https : http;
    const req = lib.get(
      fontUrl,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; FontScanner/1.0)",
          Accept: "*/*",
        },
        timeout: 10000,
      },
      (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          // Follow one redirect
          return fetchFontBuffer(res.headers.location).then(resolve);
        }
        if (res.statusCode !== 200) return resolve(null);
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks)));
        res.on("error", () => resolve(null));
      },
    );
    req.on("error", () => resolve(null));
    req.on("timeout", () => {
      req.destroy();
      resolve(null);
    });
  });
}

/**
 * Fetch text content (e.g. CSS) directly via http/https.
 * Returns null on any error.
 */
function fetchTextContent(url, userAgent = "Mozilla/5.0") {
  return new Promise((resolve) => {
    const lib = url.startsWith("https") ? https : http;
    const req = lib.get(
      url,
      {
        headers: {
          "User-Agent": userAgent,
          Accept: "text/css,text/plain,*/*",
        },
        timeout: 10000,
      },
      (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          return fetchTextContent(res.headers.location, userAgent).then(
            resolve,
          );
        }
        if (res.statusCode !== 200) return resolve(null);
        let text = "";
        res.on("data", (c) => (text += c.toString()));
        res.on("end", () => resolve(text));
        res.on("error", () => resolve(null));
      },
    );
    req.on("error", () => resolve(null));
    req.on("timeout", () => {
      req.destroy();
      resolve(null);
    });
  });
}

const FONT_SERVICES = [
  {
    name: "Google Fonts",
    pattern: /fonts\.googleapis\.com|fonts\.gstatic\.com/i,
  },
  {
    name: "Adobe Fonts (Typekit)",
    pattern: /use\.typekit\.net|p\.typekit\.net/i,
  },
  { name: "Font Awesome", pattern: /fontawesome\.com|font-awesome/i },
  { name: "Bunny Fonts", pattern: /fonts\.bunny\.net/i },
  { name: "Font Squirrel", pattern: /fontsquirrel\.com/i },
  { name: "Cloud.typography", pattern: /cloud\.typography/i },
  { name: "Fonts.com", pattern: /fast\.fonts\.net/i },
];

/**
 * Detect which font services are loaded based on network requests.
 * @param {string[]} urls
 * @returns {{ name: string, urls: string[] }[]}
 */
function detectFontServices(urls) {
  const found = {};
  for (const url of urls) {
    for (const svc of FONT_SERVICES) {
      if (svc.pattern.test(url)) {
        if (!found[svc.name]) found[svc.name] = [];
        if (!found[svc.name].includes(url)) found[svc.name].push(url);
      }
    }
  }
  return Object.entries(found).map(([name, urls]) => ({ name, urls }));
}

/**
 * Main scanner function.
 * @param {string} targetUrl
 * @param {{ timeout: number, waitUntil: string, screenshot: boolean }} options
 * @returns {Promise<ScanResult>}
 */
async function scanFonts(targetUrl, options = {}) {
  const {
    timeout = 30000,
    waitUntil = "networkidle2",
    screenshot = false,
    screenshotPath = "screenshot.png",
  } = options;

  const launchOptions = {
    headless: "new",
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  };
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    launchOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
  }
  const browser = await puppeteer.launch(launchOptions);

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  const networkUrls = new Set();
  const fontBuffers = new Map(); // url → Buffer (raw font bytes)
  const cssTextBodies = []; // raw CSS text from intercepted stylesheets

  page.on("request", (req) => networkUrls.add(req.url()));

  // Intercept every font file AND stylesheet response.
  // NOTE: page.on("response") callbacks are fire-and-forget — we must collect
  // the buffer() promises and await them AFTER goto, not inside the handler.
  const bufferPromises = [];
  page.on("response", (response) => {
    const url = response.url();
    const ct = response.headers()["content-type"] || "";

    // Capture font binaries — extension-based AND CDN pattern (Google Fonts /l/font?kit=)
    const isFontResponse =
      /\.(woff2?|ttf|otf)(\?.*)?$/i.test(url) ||
      /fonts\.gstatic\.com\/(l\/font|s\/)/i.test(url) ||
      /typekit\.net\/af\//i.test(url);
    if (isFontResponse) {
      bufferPromises.push(
        response
          .buffer()
          .then((buf) => {
            if (buf && buf.length > 0) fontBuffers.set(url, buf);
          })
          .catch(() => {}),
      );
    }

    // Capture CSS text (including cross-origin like Google Fonts)
    if (ct.includes("text/css") || /\.css(\?|$)/i.test(url)) {
      bufferPromises.push(
        response
          .text()
          .then((text) => {
            if (text) cssTextBodies.push(text);
          })
          .catch(() => {}),
      );
    }
  });

  try {
    await page.goto(targetUrl, { waitUntil, timeout });
  } catch (err) {
    await browser.close();
    throw new Error(`Failed to load page: ${err.message}`);
  }

  // Wait for all buffered font downloads to complete
  await Promise.allSettled(bufferPromises);

  if (screenshot) {
    await page.screenshot({ path: screenshotPath, fullPage: false });
  }

  // ── 1. Computed font families from all visible elements ──────────────────
  const computedFonts = await page.evaluate(() => {
    const fonts = new Set();
    const elements = document.querySelectorAll("*");
    for (const el of elements) {
      const style = window.getComputedStyle(el);
      const ff = style.fontFamily;
      if (ff) {
        // Split comma-separated families and clean quotes/whitespace
        ff.split(",").forEach((f) => {
          const clean = f.trim().replace(/^["']|["']$/g, "");
          if (clean) fonts.add(clean);
        });
      }
    }
    return [...fonts].sort();
  });

  // ── 2. @font-face declarations from all stylesheets ──────────────────────
  const fontFaces = await page.evaluate(() => {
    const faces = [];
    for (const sheet of document.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue; // cross-origin sheet — can't read rules
      }
      if (!rules) continue;
      for (const rule of rules) {
        if (rule.constructor.name === "CSSFontFaceRule") {
          const family = rule.style
            .getPropertyValue("font-family")
            .replace(/["']/g, "")
            .trim();
          const src = rule.style.getPropertyValue("src");
          const weight = rule.style.getPropertyValue("font-weight") || "normal";
          const style = rule.style.getPropertyValue("font-style") || "normal";
          if (family) faces.push({ family, weight, style, src });
        }
      }
    }
    return faces;
  });

  // ── 3. <link> and <style> references to font files ───────────────────────
  const fontLinks = await page.evaluate(() => {
    const links = [];
    // <link rel="stylesheet"> pointing to font services
    document
      .querySelectorAll('link[rel="stylesheet"], link[rel="preload"]')
      .forEach((el) => {
        if (el.href) links.push(el.href);
      });
    return links.filter((l) =>
      /font|typeface|typekit|googleapis|gstatic|bunny/i.test(l),
    );
  });

  // ── 4. Page title & meta ─────────────────────────────────────────────────
  const pageTitle = await page.title();

  // ── 5. Real name table from intercepted font files ───────────────────────
  // Build a map: url → { realFamily, realSubfamily, postScriptName, ... }
  const fontFileMeta = {};
  for (const [url, buf] of fontBuffers) {
    const meta = await readFontMeta(buf, url);
    fontFileMeta[url] = { ...meta, fileSize: buf.length };
  }

  await browser.close();

  // ── 6. Directly fetch any font files not captured by the browser ─────────
  // Also merge @font-face rules parsed from intercepted CSS bodies —
  // cross-origin stylesheets (Google Fonts) can't be read via sheet.cssRules
  // but we can parse the raw CSS text we intercepted.
  //
  // Additionally: re-fetch Google Fonts CSS with an old User-Agent so Google
  // returns TTF/OTF format URLs instead of WOFF2 subsets. Full TTF files
  // retain version and copyright in their name tables.
  const GF_OLD_UA = "Mozilla/4.0 (compatible; MSIE 6.0; Windows NT 5.1; SV1)";
  const googleFontsCssUrls = [...networkUrls].filter((u) =>
    /fonts\.googleapis\.com\/css/i.test(u),
  );
  for (const cssUrl of googleFontsCssUrls) {
    const ttfCss = await fetchTextContent(cssUrl, GF_OLD_UA);
    if (ttfCss) cssTextBodies.push(ttfCss);
  }

  const cssExtraFaces = parseFontFacesFromCss(cssTextBodies);
  const allFontFaces = [...fontFaces, ...cssExtraFaces];

  const allSrcUrls = new Set();
  const dedupedFaces = deduplicateFontFaces(allFontFaces);
  for (const face of dedupedFaces) {
    const urls = [...face.src.matchAll(/url\(["']?([^"')]+)["']?\)/gi)].map(
      ([, u]) => u.trim(),
    );
    // Prefer WOFF2 > WOFF > TTF/OTF — pick first font-format src per face.
    // Also accept extensionless CDN URLs (Google Fonts /l/font?kit=, gstatic, typekit).
    const isFontCdn = (u) =>
      /fonts\.gstatic\.com|fonts\.googleapis\.com|typekit\.net|bunny\.net|fastly\.net/i.test(
        u,
      );
    const best =
      urls.find((u) => /\.woff2(\?|$)/i.test(u) || isFontCdn(u)) ||
      urls.find((u) => /\.woff(\?|$)/i.test(u)) ||
      urls.find((u) => /\.(ttf|otf)(\?|$)/i.test(u));
    if (best) allSrcUrls.add(best);
  }

  const fetchPromises = [];
  for (const srcUrl of allSrcUrls) {
    // Resolve relative URLs against the page origin
    let absUrl;
    try {
      absUrl = new URL(srcUrl, targetUrl).href;
    } catch {
      continue;
    }
    // Skip if already captured by Puppeteer (check all 3 match strategies)
    const already =
      fontFileMeta[absUrl] ||
      fontFileMeta[srcUrl] ||
      Object.keys(fontFileMeta).some(
        (k) =>
          k.split("?")[0].split("/").pop() ===
          absUrl.split("?")[0].split("/").pop(),
      );
    if (already) continue;

    fetchPromises.push(
      fetchFontBuffer(absUrl).then(async (buf) => {
        if (buf && buf.length > 0) {
          const meta = await readFontMeta(buf, absUrl);
          fontFileMeta[absUrl] = { ...meta, fileSize: buf.length };
        }
      }),
    );
  }
  await Promise.allSettled(fetchPromises);

  const allNetworkUrls = [...networkUrls];
  const fontNetworkUrls = allNetworkUrls.filter((u) =>
    /\.(woff2?|ttf|otf|eot)(\?|$)|fonts\.googleapis|fonts\.gstatic|typekit\.net|bunny\.net/i.test(
      u,
    ),
  );

  // ── Cross-reference @font-face declared names vs real embedded names ──────
  const enrichedFontFaces = deduplicateFontFaces(allFontFaces).map((face) => {
    // Extract src URLs from the @font-face src descriptor
    const srcUrls = [...face.src.matchAll(/url\(["']?([^"')]+)["']?\)/gi)].map(
      ([, u]) => u.trim(),
    );

    // Find a matching buffered font file for this face
    let realMeta = null;
    for (const srcUrl of srcUrls) {
      // 1. Exact match (srcUrl as-is)
      if (fontFileMeta[srcUrl]) {
        realMeta = fontFileMeta[srcUrl];
        break;
      }

      // 1b. Resolve relative srcUrl to absolute and try again
      let absUrl = srcUrl;
      try {
        absUrl = new URL(srcUrl, targetUrl).href;
      } catch {}
      if (absUrl !== srcUrl && fontFileMeta[absUrl]) {
        realMeta = fontFileMeta[absUrl];
        break;
      }

      // 2. Strip query string from both sides and compare
      const srcPath = absUrl.split("?")[0];
      const directMatch = Object.entries(fontFileMeta).find(
        ([k]) => k.split("?")[0] === srcPath,
      );
      if (directMatch) {
        realMeta = directMatch[1];
        break;
      }

      // 3. Match by filename only (handles any remaining relative/absolute mismatch)
      const srcFilename = srcPath.split("/").pop();
      if (srcFilename) {
        const filenameMatch = Object.entries(fontFileMeta).find(
          ([k]) => k.split("?")[0].split("/").pop() === srcFilename,
        );
        if (filenameMatch) {
          realMeta = filenameMatch[1];
          break;
        }
      }
    }

    // 4. Family-name fallback: find any fetched font (e.g. TTF from old-UA
    //    Google Fonts CSS) whose embedded family name matches this face AND
    //    actually has version/copyright data.
    if (!realMeta) {
      const famNorm = (s) => s.toLowerCase().replace(/[\s\-_]/g, "");
      const norm = famNorm(face.family);
      const famMatch = Object.values(fontFileMeta).find(
        (m) =>
          m.family && famNorm(m.family) === norm && (m.version || m.copyright),
      );
      if (famMatch) realMeta = famMatch;
    }

    const realFamily = realMeta?.family || null;
    const mismatch = realFamily
      ? detectMismatch(face.family, realFamily)
      : false;

    return {
      ...face,
      srcUrls,
      realFamily,
      realSubfamily: realMeta?.subfamily || null,
      postScriptName: realMeta?.postScriptName || null,
      fullName: realMeta?.fullName || null,
      designer: realMeta?.designer || null,
      format: realMeta?.format || null,
      glyphCount: realMeta?.glyphCount || 0,
      mismatch, // true → CSS name differs from font binary name
      metaError: realMeta?.error || null,
      copyright: realMeta?.copyright || null,
      licenseURL: realMeta?.licenseURL || null,
      trademark: realMeta?.trademark || null,
      version: realMeta?.version || null,
      fileSize: realMeta?.fileSize || 0,
    };
  });

  const mismatches = enrichedFontFaces.filter((f) => f.mismatch);

  const rawResult = {
    url: targetUrl,
    pageTitle,
    computedFonts,
    fontFaces: enrichedFontFaces,
    fontLinks,
    fontNetworkUrls,
    fontFileMeta,
    fontServices: detectFontServices(allNetworkUrls),
    mismatches,
    scannedAt: new Date().toISOString(),
  };

  // Attach risk scores and audit summary to every font face
  return scoreScanResult(rawResult, "web");
}

/**
 * Remove duplicate @font-face entries.
 * Key includes src so that unicode-range splits of the same weight/style
 * are kept (each has a distinct src URL pointing to a different font file).
 */
function deduplicateFontFaces(faces) {
  const seen = new Set();
  return faces.filter(({ family, weight, style, src }) => {
    const key = `${family}|${weight}|${style}|${src}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Parse @font-face blocks from raw CSS text (e.g., intercepted cross-origin
 * stylesheets like Google Fonts that can't be read via sheet.cssRules).
 * @param {string[]} cssTexts
 * @returns {{ family, weight, style, src }[]}
 */
function parseFontFacesFromCss(cssTexts) {
  const faces = [];
  const fontFaceRe = /@font-face\s*\{([^}]+)\}/gi;
  const propRe = /(font-family|src|font-weight|font-style)\s*:\s*([^;]+)/gi;

  for (const text of cssTexts) {
    let match;
    while ((match = fontFaceRe.exec(text)) !== null) {
      const block = match[1];
      const props = {};
      let pm;
      propRe.lastIndex = 0;
      while ((pm = propRe.exec(block)) !== null) {
        props[pm[1].trim().toLowerCase()] = pm[2].trim();
      }
      const family = (props["font-family"] || "").replace(/["']/g, "").trim();
      const src = props["src"] || "";
      if (family && src) {
        faces.push({
          family,
          weight: props["font-weight"] || "normal",
          style: props["font-style"] || "normal",
          src,
        });
      }
    }
  }
  return faces;
}

module.exports = { scanFonts };
