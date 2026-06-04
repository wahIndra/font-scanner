"use strict";

/**
 * licenseKnowledgeBase.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Central font license knowledge base used by the risk scorer and classifier.
 *
 * Structure:
 *   KNOWN_OPEN_SOURCE  – families confirmed OFL/Apache/MIT
 *   KNOWN_COMMERCIAL   – families known to be commercial/proprietary
 *   SYSTEM_FONTS       – per-platform OS-provided fonts (never "embedded")
 *   CDN_SERVICES       – maps hostname pattern → service metadata
 *   LICENSE_URL_RULES  – maps URL pattern → license classification
 *   LICENSE_TEXT_RULES – maps copyright/license text pattern → classification
 */

// ── Open-source font catalog ──────────────────────────────────────────────────
// Source: Google Fonts, Font Squirrel, GitHub OFL releases
const KNOWN_OPEN_SOURCE = [
  // Google Fonts – OFL
  {
    family: "Roboto",
    license: "Apache 2.0",
    url: "https://fonts.google.com/specimen/Roboto",
  },
  {
    family: "Open Sans",
    license: "Apache 2.0",
    url: "https://fonts.google.com/specimen/Open+Sans",
  },
  {
    family: "Lato",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Lato",
  },
  {
    family: "Montserrat",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Montserrat",
  },
  {
    family: "Oswald",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Oswald",
  },
  {
    family: "Raleway",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Raleway",
  },
  {
    family: "Poppins",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Poppins",
  },
  {
    family: "Nunito",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Nunito",
  },
  {
    family: "Inter",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Inter",
  },
  {
    family: "Playfair Display",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Playfair+Display",
  },
  {
    family: "Merriweather",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Merriweather",
  },
  {
    family: "Source Sans Pro",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Source+Sans+3",
  },
  {
    family: "Source Sans 3",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Source+Sans+3",
  },
  {
    family: "Source Serif Pro",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Source+Serif+4",
  },
  {
    family: "Source Serif 4",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Source+Serif+4",
  },
  {
    family: "Source Code Pro",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Source+Code+Pro",
  },
  {
    family: "Noto Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/noto",
  },
  {
    family: "Noto Serif",
    license: "OFL 1.1",
    url: "https://fonts.google.com/noto",
  },
  {
    family: "Noto Color Emoji",
    license: "OFL 1.1",
    url: "https://fonts.google.com/noto",
  },
  {
    family: "PT Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/PT+Sans",
  },
  {
    family: "PT Serif",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/PT+Serif",
  },
  {
    family: "Ubuntu",
    license: "Ubuntu Font Licence",
    url: "https://ubuntu.com/legal/font-licence",
  },
  {
    family: "Fira Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Fira+Sans",
  },
  {
    family: "Fira Code",
    license: "OFL 1.1",
    url: "https://github.com/tonsky/FiraCode",
  },
  {
    family: "Fira Mono",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Fira+Mono",
  },
  {
    family: "Inconsolata",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Inconsolata",
  },
  {
    family: "Droid Sans",
    license: "Apache 2.0",
    url: "https://fonts.google.com",
  },
  {
    family: "Droid Serif",
    license: "Apache 2.0",
    url: "https://fonts.google.com",
  },
  {
    family: "Work Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Work+Sans",
  },
  {
    family: "Rubik",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Rubik",
  },
  {
    family: "Quicksand",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Quicksand",
  },
  {
    family: "Josefin Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Josefin+Sans",
  },
  {
    family: "Cabin",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Cabin",
  },
  {
    family: "Exo",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Exo",
  },
  {
    family: "Exo 2",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Exo+2",
  },
  {
    family: "Bitter",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Bitter",
  },
  {
    family: "Libre Franklin",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Libre+Franklin",
  },
  {
    family: "Libre Baskerville",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Libre+Baskerville",
  },
  {
    family: "Crimson Text",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Crimson+Text",
  },
  {
    family: "EB Garamond",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/EB+Garamond",
  },
  {
    family: "Barlow",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Barlow",
  },
  {
    family: "Barlow Condensed",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Barlow+Condensed",
  },
  {
    family: "Mulish",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Mulish",
  },
  {
    family: "DM Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/DM+Sans",
  },
  {
    family: "DM Serif Display",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/DM+Serif+Display",
  },
  {
    family: "Manrope",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Manrope",
  },
  {
    family: "Space Grotesk",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Space+Grotesk",
  },
  {
    family: "Space Mono",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Space+Mono",
  },
  {
    family: "JetBrains Mono",
    license: "OFL 1.1",
    url: "https://www.jetbrains.com/lp/mono/",
  },
  {
    family: "Hack",
    license: "MIT",
    url: "https://github.com/source-foundry/Hack",
  },
  {
    family: "IBM Plex Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/IBM+Plex+Sans",
  },
  {
    family: "IBM Plex Mono",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/IBM+Plex+Mono",
  },
  {
    family: "IBM Plex Serif",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/IBM+Plex+Serif",
  },
  {
    family: "Lexend",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Lexend",
  },
  {
    family: "Outfit",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Outfit",
  },
  {
    family: "Plus Jakarta Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Plus+Jakarta+Sans",
  },
  {
    family: "Be Vietnam Pro",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Be+Vietnam+Pro",
  },
  {
    family: "Nunito Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Nunito+Sans",
  },
  {
    family: "Hind",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Hind",
  },
  {
    family: "Karla",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Karla",
  },
  {
    family: "Catamaran",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Catamaran",
  },
  {
    family: "Titillium Web",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Titillium+Web",
  },
  {
    family: "Lora",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Lora",
  },
  {
    family: "Arvo",
    license: "Apache 2.0",
    url: "https://fonts.google.com/specimen/Arvo",
  },
  {
    family: "Zilla Slab",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Zilla+Slab",
  },
  {
    family: "Alegreya",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Alegreya",
  },
  {
    family: "Spectral",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Spectral",
  },
  {
    family: "Cardo",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Cardo",
  },
  {
    family: "Cormorant Garamond",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Cormorant+Garamond",
  },
  {
    family: "Anton",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Anton",
  },
  {
    family: "Bebas Neue",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Bebas+Neue",
  },
  {
    family: "Righteous",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Righteous",
  },
  {
    family: "Pacifico",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Pacifico",
  },
  {
    family: "Dancing Script",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Dancing+Script",
  },
  {
    family: "Great Vibes",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Great+Vibes",
  },
  {
    family: "Lobster",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Lobster",
  },
  {
    family: "Permanent Marker",
    license: "Apache 2.0",
    url: "https://fonts.google.com/specimen/Permanent+Marker",
  },
  {
    family: "Shadows Into Light",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Shadows+Into+Light",
  },
  {
    family: "Caveat",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Caveat",
  },
  {
    family: "Kaushan Script",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Kaushan+Script",
  },
  {
    family: "Comfortaa",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Comfortaa",
  },
  {
    family: "Varela Round",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Varela+Round",
  },
  {
    family: "Oxygen",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Oxygen",
  },
  {
    family: "Asap",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Asap",
  },
  {
    family: "Rokkitt",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Rokkitt",
  },
  {
    family: "Neuton",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Neuton",
  },
  {
    family: "Vollkorn",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Vollkorn",
  },
  {
    family: "Domine",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Domine",
  },
  {
    family: "Cinzel",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Cinzel",
  },
  {
    family: "Philosopher",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Philosopher",
  },
  {
    family: "Archivo",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Archivo",
  },
  {
    family: "Archivo Narrow",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Archivo+Narrow",
  },
  {
    family: "Jost",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Jost",
  },
  {
    family: "Epilogue",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Epilogue",
  },
  {
    family: "Sora",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Sora",
  },
  {
    family: "Urbanist",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Urbanist",
  },
  {
    family: "Kumbh Sans",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Kumbh+Sans",
  },
  {
    family: "Nanum Gothic",
    license: "OFL 1.1",
    url: "https://fonts.google.com/specimen/Nanum+Gothic",
  },
  {
    family: "Roboto Condensed",
    license: "Apache 2.0",
    url: "https://fonts.google.com/specimen/Roboto+Condensed",
  },
  {
    family: "Roboto Mono",
    license: "Apache 2.0",
    url: "https://fonts.google.com/specimen/Roboto+Mono",
  },
  {
    family: "Roboto Slab",
    license: "Apache 2.0",
    url: "https://fonts.google.com/specimen/Roboto+Slab",
  },
  {
    family: "Roboto Flex",
    license: "Apache 2.0",
    url: "https://fonts.google.com/specimen/Roboto+Flex",
  },
  {
    family: "Material Icons",
    license: "Apache 2.0",
    url: "https://fonts.google.com/icons",
  },
  {
    family: "Material Symbols",
    license: "Apache 2.0",
    url: "https://fonts.google.com/icons",
  },
  {
    family: "Font Awesome",
    license: "OFL 1.1 / MIT",
    url: "https://fontawesome.com/license",
  },
  {
    family: "Ionicons",
    license: "MIT",
    url: "https://github.com/ionic-team/ionicons",
  },
  {
    family: "Bootstrap Icons",
    license: "MIT",
    url: "https://github.com/twbs/icons",
  },
  // DejaVu / Liberation (common in Linux apps)
  {
    family: "DejaVu Sans",
    license: "Bitstream Vera / Arev Fonts",
    url: "https://dejavu-fonts.github.io/",
  },
  {
    family: "DejaVu Serif",
    license: "Bitstream Vera / Arev Fonts",
    url: "https://dejavu-fonts.github.io/",
  },
  {
    family: "DejaVu Sans Mono",
    license: "Bitstream Vera / Arev Fonts",
    url: "https://dejavu-fonts.github.io/",
  },
  {
    family: "Liberation Sans",
    license: "OFL 1.1",
    url: "https://github.com/liberationfonts/liberation-fonts",
  },
  {
    family: "Liberation Serif",
    license: "OFL 1.1",
    url: "https://github.com/liberationfonts/liberation-fonts",
  },
  {
    family: "Liberation Mono",
    license: "OFL 1.1",
    url: "https://github.com/liberationfonts/liberation-fonts",
  },
];

// ── Commercial/proprietary font catalog ──────────────────────────────────────
const KNOWN_COMMERCIAL = [
  // Hoefler & Co
  {
    family: "Gotham",
    vendor: "Hoefler & Co",
    url: "https://www.typography.com/fonts/gotham",
  },
  {
    family: "Proxima Nova",
    vendor: "Mark Simonson",
    url: "https://www.marksimonson.com/fonts/view/proxima-nova",
  },
  {
    family: "Proxima Soft",
    vendor: "Mark Simonson",
    url: "https://www.marksimonson.com",
  },
  {
    family: "Futura",
    vendor: "Bauer/Linotype",
    url: "https://www.linotype.com",
  },
  { family: "Helvetica", vendor: "Monotype", url: "https://www.monotype.com" },
  {
    family: "Helvetica Neue",
    vendor: "Monotype",
    url: "https://www.monotype.com",
  },
  {
    family: "Arial",
    vendor: "Monotype",
    url: "https://www.monotype.com",
    note: "System font on Windows/macOS — safe if OS-provided, risky if embedded",
  },
  { family: "Avenir", vendor: "Monotype", url: "https://www.monotype.com" },
  {
    family: "Avenir Next",
    vendor: "Monotype",
    url: "https://www.monotype.com",
  },
  { family: "Gill Sans", vendor: "Monotype", url: "https://www.monotype.com" },
  {
    family: "Garamond",
    vendor: "Various",
    url: "https://www.monotype.com",
    note: "Many variants; confirm which version",
  },
  {
    family: "ITC Garamond",
    vendor: "Monotype",
    url: "https://www.monotype.com",
  },
  {
    family: "Brandon Grotesque",
    vendor: "HVD Fonts",
    url: "https://www.hvdfonts.com",
  },
  {
    family: "Aktiv Grotesk",
    vendor: "Dalton Maag",
    url: "https://www.daltonmaag.com",
  },
  { family: "Circular", vendor: "Lineto", url: "https://lineto.com" },
  { family: "TT Norms", vendor: "TypeType", url: "https://typetype.org" },
  { family: "FF DIN", vendor: "FontFont", url: "https://www.fontfont.com" },
  { family: "DIN Pro", vendor: "Linotype", url: "https://www.linotype.com" },
  {
    family: "Neue Haas Grotesk",
    vendor: "Monotype",
    url: "https://www.monotype.com",
  },
  { family: "Akkurat", vendor: "Lineto", url: "https://lineto.com" },
  {
    family: "Graphik",
    vendor: "Commercial Type",
    url: "https://commercialtype.com",
  },
  {
    family: "Canela",
    vendor: "Commercial Type",
    url: "https://commercialtype.com",
  },
  { family: "Tiempos", vendor: "Klim", url: "https://klim.co.nz" },
  { family: "National", vendor: "Klim", url: "https://klim.co.nz" },
  { family: "Financier", vendor: "Klim", url: "https://klim.co.nz" },
  {
    family: "Apercu",
    vendor: "Colophon",
    url: "https://www.colophon-foundry.org",
  },
  {
    family: "Maison Neue",
    vendor: "Milieu Grotesque",
    url: "https://www.milieugrotesque.com",
  },
  { family: "F37 Bolton", vendor: "F37", url: "https://www.f37foundry.com" },
  { family: "Soehne", vendor: "Klim", url: "https://klim.co.nz" },
  { family: "ABC Diatype", vendor: "ABC Dinamo", url: "https://abcdinamo.com" },
  {
    family: "GT Walsheim",
    vendor: "Grilli Type",
    url: "https://www.grillitype.com",
  },
  {
    family: "GT America",
    vendor: "Grilli Type",
    url: "https://www.grillitype.com",
  },
  {
    family: "GT Flexa",
    vendor: "Grilli Type",
    url: "https://www.grillitype.com",
  },
  { family: "Calibre", vendor: "Klim", url: "https://klim.co.nz" },
  { family: "Replica", vendor: "Lineto", url: "https://lineto.com" },
  {
    family: "Neue Montreal",
    vendor: "Pangram Pangram",
    url: "https://pangrampangram.com",
  },
  {
    family: "Editorial New",
    vendor: "Pangram Pangram",
    url: "https://pangrampangram.com",
  },
  {
    family: "Euclid Circular",
    vendor: "Swiss Typefaces",
    url: "https://www.swisstypefaces.com",
  },
];

// ── System fonts by platform ──────────────────────────────────────────────────
const SYSTEM_FONTS = {
  web: new Set([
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
    "emoji",
    "math",
    "fangsong",
    "-apple-system",
    "BlinkMacSystemFont",
  ]),
  windows: new Set([
    "Arial",
    "Arial Black",
    "Calibri",
    "Cambria",
    "Candara",
    "Comic Sans MS",
    "Consolas",
    "Constantia",
    "Corbel",
    "Courier New",
    "Franklin Gothic Medium",
    "Georgia",
    "Impact",
    "Lucida Console",
    "Lucida Sans Unicode",
    "Microsoft Sans Serif",
    "Palatino Linotype",
    "Segoe UI",
    "Segoe UI Emoji",
    "Segoe UI Historic",
    "Segoe UI Symbol",
    "Symbol",
    "Tahoma",
    "Times New Roman",
    "Trebuchet MS",
    "Verdana",
    "Webdings",
    "Wingdings",
  ]),
  macos: new Set([
    "American Typewriter",
    "Andale Mono",
    "Apple Braille",
    "Apple Chancery",
    "Apple Color Emoji",
    "Apple SD Gothic Neo",
    "Apple Symbols",
    "Arial",
    "Arial Black",
    "Arial Narrow",
    "Arial Rounded MT Bold",
    "Arial Unicode MS",
    "Avenir",
    "Avenir Next",
    "Avenir Next Condensed",
    "Baskerville",
    "Big Caslon",
    "Bodoni 72",
    "Brush Script MT",
    "Chalkboard SE",
    "Chalkduster",
    "Charter",
    "Cochin",
    "Comic Sans MS",
    "Copperplate",
    "Courier",
    "Courier New",
    "Didot",
    "Futura",
    "Geneva",
    "Georgia",
    "Gill Sans",
    "Helvetica",
    "Helvetica Neue",
    "Herculanum",
    "Hoefler Text",
    "Impact",
    "Lucida Grande",
    "Luminari",
    "Marker Felt",
    "Menlo",
    "Monaco",
    "New York",
    "Noteworthy",
    "Optima",
    "Palatino",
    "Papyrus",
    "Party LET",
    "Phosphate",
    "Rockwell",
    "San Francisco",
    "SF Pro",
    "SF Pro Display",
    "SF Pro Text",
    "SF Compact",
    "SF Mono",
    "Skia",
    "Snell Roundhand",
    "Symbol",
    "Tahoma",
    "Times",
    "Times New Roman",
    "Trebuchet MS",
    "Verdana",
    "Zapf Dingbats",
    "Zapfino",
  ]),
  android: new Set([
    "Roboto",
    "Noto Sans",
    "Noto Serif",
    "Noto Mono",
    "Noto Color Emoji",
    "Droid Sans",
    "Droid Serif",
    "Droid Sans Mono",
    "sans-serif",
    "sans-serif-light",
    "sans-serif-thin",
    "sans-serif-condensed",
    "sans-serif-medium",
    "sans-serif-black",
    "serif",
    "monospace",
    "serif-monospace",
    "casual",
    "cursive",
    "Google Sans",
    "Google Sans Display",
    "Google Sans Text",
    "GoogsSans",
    "GoogsSansDisplay",
  ]),
  ios: new Set([
    "San Francisco",
    "SF Pro",
    "SF Pro Display",
    "SF Pro Text",
    "SF Pro Rounded",
    "SF Compact",
    "SF Mono",
    "New York",
    "Helvetica",
    "Helvetica Neue",
    "Arial",
    "Arial Rounded MT Bold",
    "Apple Color Emoji",
    "Apple SD Gothic Neo",
    "Menlo",
    "Courier",
    "Courier New",
    "Times New Roman",
    "Georgia",
    "Verdana",
    "Trebuchet MS",
    "Palatino",
    "American Typewriter",
    "Avenir",
    "Avenir Next",
    "Avenir Next Condensed",
    "Baskerville",
    "Bodoni 72",
    "Chalkboard SE",
    "Cochin",
    "Copperplate",
    "Didot",
    "Futura",
    "Gill Sans",
    "Hoefler Text",
    "Marker Felt",
    "Optima",
    "Rockwell",
    "Snell Roundhand",
    "Academy Engraved LET",
    "Noteworthy",
    "Papyrus",
    "Chalkduster",
  ]),
};

// ── Font CDN / service registry ───────────────────────────────────────────────
const CDN_SERVICES = [
  {
    name: "Google Fonts",
    hostPattern: /fonts\.googleapis\.com|fonts\.gstatic\.com/i,
    licenseType: "open-source",
    description: "Google-hosted fonts, majority are OFL or Apache licensed",
    evidence:
      "https://fonts.google.com — all fonts listed with license details",
    confidence: "medium", // WOFF2 subsets lack name table metadata
  },
  {
    name: "Adobe Fonts (Typekit)",
    hostPattern: /use\.typekit\.net|p\.typekit\.net|typekit\.com/i,
    licenseType: "commercial",
    description: "Requires active Adobe Creative Cloud subscription",
    evidence: "https://helpx.adobe.com/fonts/using/font-licensing.html",
    confidence: "high",
  },
  {
    name: "Font Awesome",
    hostPattern:
      /use\.fontawesome\.com|kit\.fontawesome\.com|fontawesome\.com/i,
    licenseType: "mixed",
    description: "Free tier: OFL + MIT. Pro tier: commercial license required",
    evidence: "https://fontawesome.com/license",
    confidence: "medium",
  },
  {
    name: "Bunny Fonts",
    hostPattern: /fonts\.bunny\.net/i,
    licenseType: "open-source",
    description:
      "Privacy-friendly Google Fonts mirror; same OFL/Apache licenses",
    evidence: "https://fonts.bunny.net/about",
    confidence: "high",
  },
  {
    name: "jsDelivr",
    hostPattern: /cdn\.jsdelivr\.net/i,
    licenseType: "unknown",
    description: "CDN — license depends on the hosted package",
    evidence: "",
    confidence: "low",
  },
  {
    name: "cdnjs",
    hostPattern: /cdnjs\.cloudflare\.com/i,
    licenseType: "unknown",
    description: "CDN — license depends on the hosted package",
    evidence: "",
    confidence: "low",
  },
  {
    name: "Fonts.com",
    hostPattern: /fast\.fonts\.net/i,
    licenseType: "commercial",
    description:
      "Monotype/Fonts.com web font service; requires active subscription",
    evidence: "https://www.fonts.com/info/legal",
    confidence: "high",
  },
  {
    name: "Cloud.typography",
    hostPattern: /cloud\.typography\.com/i,
    licenseType: "commercial",
    description: "Hoefler & Co web fonts; requires active subscription",
    evidence: "https://www.typography.com",
    confidence: "high",
  },
  {
    name: "Font Squirrel",
    hostPattern: /fontsquirrel\.com/i,
    licenseType: "open-source",
    description: "Curates 100% free for commercial use fonts",
    evidence: "https://www.fontsquirrel.com/about",
    confidence: "high",
  },
];

// ── License text classification patterns ──────────────────────────────────────
const LICENSE_TEXT_RULES = [
  {
    pattern: /SIL Open Font License|OFL/i,
    licenseType: "open-source",
    license: "OFL 1.1",
    confidence: "high",
  },
  {
    pattern: /Apache\s+(?:Software\s+)?License/i,
    licenseType: "open-source",
    license: "Apache 2.0",
    confidence: "high",
  },
  {
    pattern: /MIT License/i,
    licenseType: "open-source",
    license: "MIT",
    confidence: "high",
  },
  {
    pattern: /GNU General Public|GPL/i,
    licenseType: "open-source",
    license: "GPL",
    confidence: "high",
  },
  {
    pattern: /Creative Commons/i,
    licenseType: "open-source",
    license: "CC",
    confidence: "medium",
  },
  {
    pattern: /Ubuntu Font Licence/i,
    licenseType: "open-source",
    license: "UFL",
    confidence: "high",
  },
  {
    pattern: /Bitstream Vera/i,
    licenseType: "open-source",
    license: "Bitstream Vera",
    confidence: "high",
  },
  {
    pattern: /(?:All rights reserved|proprietary|commercial use prohibited)/i,
    licenseType: "commercial",
    license: "Proprietary",
    confidence: "high",
  },
  {
    pattern: /Monotype|Linotype|FontFont|Hoefler|Emigre/i,
    licenseType: "commercial",
    license: "Commercial",
    confidence: "medium",
  },
];

// ── License URL classification patterns ──────────────────────────────────────
const LICENSE_URL_RULES = [
  {
    pattern: /scripts\.sil\.org|openfontlicense\.org/i,
    licenseType: "open-source",
    license: "OFL 1.1",
    confidence: "high",
  },
  {
    pattern: /apache\.org\/licenses/i,
    licenseType: "open-source",
    license: "Apache 2.0",
    confidence: "high",
  },
  {
    pattern: /opensource\.org\/licenses\/mit/i,
    licenseType: "open-source",
    license: "MIT",
    confidence: "high",
  },
  {
    pattern: /opensource\.org\/licenses/i,
    licenseType: "open-source",
    license: "OSI",
    confidence: "high",
  },
  {
    pattern: /creativecommons\.org\/licenses/i,
    licenseType: "open-source",
    license: "CC",
    confidence: "medium",
  },
  {
    pattern: /ubuntu\.com\/legal\/font/i,
    licenseType: "open-source",
    license: "UFL",
    confidence: "high",
  },
  {
    pattern: /github\.com/i,
    licenseType: "open-source",
    license: "GitHub OSS",
    confidence: "medium",
  },
  {
    pattern: /fonts\.google\.com/i,
    licenseType: "open-source",
    license: "Google Fonts (OFL/Apache)",
    confidence: "medium",
  },
  {
    pattern: /typography\.com|hoefler/i,
    licenseType: "commercial",
    license: "Commercial",
    confidence: "high",
  },
  {
    pattern: /myfonts\.com/i,
    licenseType: "commercial",
    license: "Commercial",
    confidence: "high",
  },
  {
    pattern: /monotype\.com/i,
    licenseType: "commercial",
    license: "Commercial",
    confidence: "high",
  },
  {
    pattern: /linotype\.com/i,
    licenseType: "commercial",
    license: "Commercial",
    confidence: "high",
  },
  {
    pattern: /fontspring\.com/i,
    licenseType: "commercial",
    license: "Commercial",
    confidence: "high",
  },
  {
    pattern: /fonts\.com|monotype\.com/i,
    licenseType: "commercial",
    license: "Commercial",
    confidence: "high",
  },
  {
    pattern: /klim\.co\.nz|commercialtype\.com|lineto\.com/i,
    licenseType: "commercial",
    license: "Commercial",
    confidence: "high",
  },
];

// ── Build lookup maps for fast O(1) family matching ──────────────────────────
const _openSourceMap = new Map();
for (const entry of KNOWN_OPEN_SOURCE) {
  _openSourceMap.set(entry.family.toLowerCase().replace(/[\s\-_]/g, ""), entry);
}

const _commercialMap = new Map();
for (const entry of KNOWN_COMMERCIAL) {
  _commercialMap.set(entry.family.toLowerCase().replace(/[\s\-_]/g, ""), entry);
}

const _allSystemFonts = new Set(
  [
    ...SYSTEM_FONTS.web,
    ...SYSTEM_FONTS.windows,
    ...SYSTEM_FONTS.macos,
    ...SYSTEM_FONTS.android,
    ...SYSTEM_FONTS.ios,
  ].map((f) => f.toLowerCase()),
);

/**
 * The 14 standard PDF Type1 fonts defined in ISO 32000.
 * PDF viewers are required to supply these — document creators do not
 * need a license for them when they appear as referenced (not embedded) fonts.
 */
const PDF_STANDARD_14 = new Set([
  "helvetica",
  "helvetica-bold",
  "helvetica-oblique",
  "helvetica-boldoblique",
  "times-roman",
  "times-bold",
  "times-italic",
  "times-bolditalic",
  "courier",
  "courier-bold",
  "courier-oblique",
  "courier-boldoblique",
  "symbol",
  "zapfdingbats",
]);

/**
 * Returns true when the family name is one of the 14 standard PDF Type1 fonts
 * (ISO 32000-1:2008 §9.6.2.2). These are viewer-provided and do not require
 * a license from the document creator.
 */
function isPdfStandardFont(familyName) {
  if (!familyName) return false;
  return PDF_STANDARD_14.has(familyName.toLowerCase().replace(/[\s_]/g, "-"));
}

/**
 * Look up a font family name in all knowledge bases.
 * Returns { category, entry } or null.
 */
function lookupFamily(familyName) {
  if (!familyName) return null;
  const norm = familyName.toLowerCase().replace(/[\s\-_]/g, "");

  const osEntry = _openSourceMap.get(norm);
  if (osEntry) return { category: "open-source", entry: osEntry };

  const comEntry = _commercialMap.get(norm);
  if (comEntry) return { category: "commercial", entry: comEntry };

  if (_allSystemFonts.has(familyName.toLowerCase())) {
    return {
      category: "system",
      entry: { family: familyName, note: "OS system font" },
    };
  }

  // Partial prefix match for things like "Roboto Condensed" → "Roboto"
  for (const [key, entry] of _openSourceMap) {
    if (norm.startsWith(key) && norm.length - key.length <= 12) {
      return { category: "open-source", entry };
    }
  }
  for (const [key, entry] of _commercialMap) {
    if (norm.startsWith(key) && norm.length - key.length <= 12) {
      return { category: "commercial", entry };
    }
  }

  return null;
}

/**
 * Identify which CDN service a URL comes from.
 */
function lookupCdnService(url) {
  if (!url) return null;
  for (const svc of CDN_SERVICES) {
    if (svc.hostPattern.test(url)) return svc;
  }
  return null;
}

/**
 * Classify a license URL string.
 */
function classifyLicenseUrl(url) {
  if (!url) return null;
  for (const rule of LICENSE_URL_RULES) {
    if (rule.pattern.test(url)) return rule;
  }
  return null;
}

/**
 * Classify a copyright/license text string.
 */
function classifyLicenseText(text) {
  if (!text) return null;
  for (const rule of LICENSE_TEXT_RULES) {
    if (rule.pattern.test(text)) return rule;
  }
  return null;
}

/**
 * Check whether a font family is a known system font for a given platform.
 * @param {string} familyName
 * @param {"web"|"windows"|"macos"|"android"|"ios"|"all"} platform
 */
function isSystemFont(familyName, platform = "all") {
  if (!familyName) return false;
  const lower = familyName.toLowerCase();
  if (platform === "all") return _allSystemFonts.has(lower);
  const set = SYSTEM_FONTS[platform];
  return set
    ? [...set].some((s) => s.toLowerCase() === lower)
    : _allSystemFonts.has(lower);
}

module.exports = {
  KNOWN_OPEN_SOURCE,
  KNOWN_COMMERCIAL,
  SYSTEM_FONTS,
  CDN_SERVICES,
  LICENSE_TEXT_RULES,
  LICENSE_URL_RULES,
  PDF_STANDARD_14,
  lookupFamily,
  lookupCdnService,
  classifyLicenseUrl,
  classifyLicenseText,
  isSystemFont,
  isPdfStandardFont,
};
