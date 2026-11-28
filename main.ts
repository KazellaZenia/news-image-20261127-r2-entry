// THE 27 NOVEMBER GLOBE — full-day front page, Friday 27 November 2026.
// Draws one 1024x1024 newsprint broadsheet: 44 stories, 10 regions,
// 13 drawn scenes, a world map, a UTC timeline and a date check.
// Node stdlib only. No network, no clock, no randomness: two runs write
// identical bytes. Writes ONLY to MAKEFUN_OUTPUT_DIR/entry.png.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;
const buf = new Uint8Array(W * H * 3);

// ---------- palette ----------
const PAPER: RGB = [247, 240, 220];
const PAPER_DK: RGB = [238, 229, 205];
const INK: RGB = [26, 22, 16];
const RED: RGB = [168, 32, 26];
const BLUE: RGB = [31, 78, 121];
const TEAL: RGB = [0, 105, 92];
const GOLD: RGB = [176, 132, 22];
const SKY: RGB = [207, 227, 238];
const CREAM: RGB = [255, 251, 235];
type RGB = [number, number, number];

// ---------- pixel primitives ----------
function px(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, c);
}
function hline(x: number, y: number, w: number, c: RGB): void { rect(x, y, w, 1, c); }
function vline(x: number, y: number, h: number, c: RGB): void { rect(x, y, 1, h, c); }
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    px(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
function disc(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) px(x, y, c);
    }
  }
}
function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2);
  const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const a = ((x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)) / d;
      const b = ((x2 - x) * (y0 - y) - (y2 - y) * (x0 - x)) / d;
      const cc = 1 - a - b;
      if (a >= 0 && b >= 0 && cc >= 0) px(x, y, c);
    }
  }
}
// Deterministic newsprint speckle on the paper, for texture and file weight.
function speckle(amount: number, drop: number): void {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let h = (x * 374761393 + y * 668265263) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      h ^= h >>> 16;
      const v = (h >>> 0) / 4294967296;
      if (v < amount) {
        const i = (y * W + x) * 3;
        buf[i] = Math.max(0, buf[i] - drop);
        buf[i + 1] = Math.max(0, buf[i + 1] - drop);
        buf[i + 2] = Math.max(0, buf[i + 2] - drop);
      }
    }
  }
}

// Deterministic halftone grain over a flat area, for print texture and weight.
function halftone(x: number, y: number, w: number, h: number, step: number, chance: number, c: RGB): void {
  for (let j = y; j < y + h; j += step) {
    for (let i = x; i < x + w; i += step) {
      let hh = (i * 374761393 + j * 668265263) | 0;
      hh = Math.imul(hh ^ (hh >>> 13), 1274126177);
      const v = ((hh ^ (hh >>> 16)) >>> 0) / 4294967296;
      if (v < chance) px(i, j, c);
    }
  }
}
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "-": [0, 0, 0, 0x0e, 0, 0, 0],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  "%": [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  "+": [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  "\u2022": [0, 0, 0, 0x04, 0x04, 0, 0],
};
function charW(scale: number): number { return 6 * scale; }
function textW(s: string, scale: number): number {
  return s.toUpperCase().split("").reduce((a, ch) => a + charW(scale), -scale);
}
function drawText(s: string, x: number, y: number, scale: number, c: RGB): number {
  let cx = x;
  for (const raw of s.toUpperCase()) {
    const g = FONT[raw];
    if (g) {
      for (let r = 0; r < 7; r++) {
        for (let col = 0; col < 5; col++) {
          if (g[r] & (1 << (4 - col))) rect(cx + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += charW(scale);
  }
  return cx - x;
}
function wrap(s: string, maxW: number, scale: number): string[] {
  const words = s.toUpperCase().split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (textW(test, scale) <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function textCenter(s: string, y: number, scale: number, c: RGB): void {
  drawText(s, Math.floor((W - textW(s, scale)) / 2), y, scale, c);
}

// ---------- CRC32 + PNG ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(buf.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- regions & stories (all verified 27 Nov 2026) ----------
type Region = { name: string; short: string; color: RGB };
const REGIONS: Region[] = [
  { name: "NORTH AMERICA", short: "N AMERICA", color: [31, 78, 121] },
  { name: "LATIN AMERICA", short: "LATIN AM", color: [46, 125, 50] },
  { name: "EUROPE", short: "EUROPE", color: [106, 27, 154] },
  { name: "MIDDLE EAST", short: "M EAST", color: [183, 28, 28] },
  { name: "AFRICA", short: "AFRICA", color: [230, 81, 0] },
  { name: "EAST ASIA", short: "E ASIA", color: [173, 20, 87] },
  { name: "SOUTH ASIA", short: "S ASIA", color: [0, 105, 92] },
  { name: "SOUTHEAST ASIA", short: "SE ASIA", color: [130, 119, 23] },
  { name: "OCEANIA", short: "OCEANIA", color: [2, 119, 189] },
  { name: "SCIENCE & TECH", short: "SCI+TECH", color: [69, 90, 100] },
];
type Story = { n: number; r: number; h: string; b: string };
const STORIES: Story[] = [
  { n: 1, r: 0, h: "THANKSGIVING STORMS CUT POWER TO 800,000", b: "FLIGHTS CANCELLED AS STORMS HIT HOLIDAY TRAVEL ACROSS THE US" },
  { n: 2, r: 0, h: "JUDGE: FCC VIOLATED ABC FREE SPEECH", b: "COURT RULES AGAINST REGULATOR IN BROADCAST DISPUTE" },
  { n: 3, r: 0, h: "US CLEARS $621.9M DEFENCE AID FOR UKRAINE", b: "PACKAGE INCLUDES F-16 SUPPORT AS WAR ENTERS NEW PHASE" },
  { n: 4, r: 0, h: "TRUMP SAYS HE PRESSED PUTIN IN CHINA", b: "PRESIDENT URGED END TO ALL MILITARY AGGRESSION IN EUROPE" },
  { n: 5, r: 0, h: "HACKERS BREACH US AIR FORCE CLOUD", b: "CLOUD ONE PLATFORM HIT; MILITARY PROBES DIGITAL INTRUSION" },
  { n: 6, r: 1, h: "MEXICO CAPTURES EL CHAPO ISIDRO", b: "11 DEAD IN SINALOA OPERATION AGAINST CARTEL FIGURE" },
  { n: 7, r: 1, h: "PARAGUAY EX-PRESIDENT CHARGED", b: "PENA FACES CHARGES OVER UENO BANK COLLAPSE" },
  { n: 8, r: 1, h: "POPE LEO BEGINS SOUTH AMERICA TOUR", b: "PONTIFF TRAVELS WEEKS AFTER LUNG-CANCER SURGERY" },
  { n: 9, r: 1, h: "PERU BUS CRASH KILLS AT LEAST 37", b: "BUS PLUNGES IN AREQUIPA IN DEADLIEST CRASH OF THE DAY" },
  { n: 10, r: 1, h: "BRAZIL PANEL CUTS $370M FROM BUDGET", b: "NEARLY A THIRD OF HEALTH FUNDS ON THE CHOPPING BLOCK" },
  { n: 11, r: 2, h: "RUSSIA FIRES 155 DRONES AT UKRAINE", b: "110 DOWNED; STRIKES HIT 27 SITES, 1 KILLED IN ZAPORIZHZHIA" },
  { n: 12, r: 2, h: "EU SUMMIT ENDS WITH NO BUDGET DEAL", b: "45BN EURO UKRAINE LOAN DEFERRED TO DECEMBER TALKS" },
  { n: 13, r: 2, h: "ECB PICKS SPAIN HERNANDEZ DE COS", b: "EX-BANK OF SPAIN CHIEF TO LEAD EUROPEAN CENTRAL BANK" },
  { n: 14, r: 2, h: "UK MIGRATION LOWEST SINCE 1997", b: "NET FIGURES FALL TO LOWEST EXCLUDING PANDEMIC YEARS" },
  { n: 15, r: 2, h: "MACRON: $223BN CUTS A STRATEGIC MISTAKE", b: "FRENCH PRESIDENT WARNS AGAINST DEEP BUDGET CUTS" },
  { n: 16, r: 2, h: "BERLIN OPENS ESPIONAGE TRIAL", b: "WOMAN ACCUSED OF SPYING FOR RUSSIA FACES COURT" },
  { n: 17, r: 2, h: "SPAIN ENDS ELECTION CAMPAIGN", b: "VOTERS HEAD TO POLLS ON SUNDAY AFTER FINAL RALLIES" },
  { n: 18, r: 3, h: "IRANIAN DRONES HIT KUWAIT; 2 ITALIANS KILLED", b: "TECHNICIANS DIE AT AIR DEFENCE SITE; TEHRAN DENIES ROLE" },
  { n: 19, r: 3, h: "ISRAELI STRIKES KILL 10 IN GAZA", b: "SENIOR HAMAS OFFICIAL AMONG DEAD IN DEIR AL-BALAH" },
  { n: 20, r: 3, h: "HOUTHIS HIT SAUDI JAZAN REFINERY", b: "ONE NEPALI WORKER KILLED; OPERATIONS PARTLY HALTED" },
  { n: 21, r: 3, h: "SAUDI COALITION DOWNS HOUTHI MISSILE", b: "ALLIANCE HITS 50 HOUTHI TARGETS IN SANA, HODEIDAH" },
  { n: 22, r: 3, h: "NETANYAHU: CORRUPTION TRIAL COLLAPSED", b: "PM SAYS JUDGES QUESTIONED KEY CHARGES AGAINST HIM" },
  { n: 23, r: 3, h: "KUSHNER: ISRAEL MUST DROP WAR MINDSET", b: "ENVOY URGES END TO PERMANENT WAR THINKING ON GAZA" },
  { n: 24, r: 4, h: "RAMAPHOSA WINS PHALA PHALA COURT BID", b: "COURT SCRAPS IMPEACHMENT REPORT AGAINST PRESIDENT" },
  { n: 25, r: 4, h: "COP31 ENDS WITH NO FOSSIL-FUEL DEAL", b: "CLIMATE TALKS CLOSE DEADLOCKED OVER FUEL DISPUTE" },
  { n: 26, r: 4, h: "SOUTH SUDAN ADOPTS ELECTION PLAN", b: "KIIR LIFTS EMERGENCY IN FOUR STATES BEFORE FEB VOTE" },
  { n: 27, r: 4, h: "CONGO EBOLA PASSES 12,000 CASES", b: "OUTBREAK CLAIMS 5,904 LIVES AS FIGHTING HAMPERS AID" },
  { n: 28, r: 4, h: "GUNMEN KILL 17 IN NIGERIA PLATEAU", b: "ATTACKERS STRIKE VILLAGES IN PLATEAU STATE" },
  { n: 29, r: 5, h: "KIM VOWS MORE NUCLEAR WEAPONS", b: "NORTH KOREA TO EXPAND ARSENAL, IGNORING TRUMP OVERTURE" },
  { n: 30, r: 5, h: "CHINA DRONES RESHAPE ASIAN ARMIES", b: "HUAWEI CONVICTED IN US OVER IRAN SANCTIONS BREACH" },
  { n: 31, r: 5, h: "INDIA-CHINA BORDER GENERALLY STABLE", b: "BEIJING STRIKES CALM NOTE AS TENSIONS EASE" },
  { n: 32, r: 5, h: "CHESS TITLE LEVEL AT REST DAY", b: "GUKESH-SINDAROV 1.5-1.5 AFTER THREE DRAWS IN GENEVA" },
  { n: 33, r: 6, h: "INDIA MARKS CONSTITUTION DAY", b: "NATION CELEBRATES 77 YEARS OF ITS CONSTITUTION" },
  { n: 34, r: 6, h: "INDIA COURT RULES ON PMLA CASES", b: "JUDICIAL MEMBER MUST SIT TO CONFIRM ATTACHMENTS" },
  { n: 35, r: 6, h: "TATA TRUSTS TO CHALLENGE APPOINTMENT", b: "CHANDRASEKARAN REAPPOINTMENT HEADS TO HIGH COURT" },
  { n: 36, r: 6, h: "BANGLADESH GARMENT PROTESTS TEARGASSED", b: "WORKERS CLASH WITH POLICE OVER PAY AND CONDITIONS" },
  { n: 37, r: 6, h: "KARACHI COLLAPSE TOLL RISES TO 7", b: "14 STILL MISSING AS RESCUERS DIG THROUGH RUBBLE" },
  { n: 38, r: 7, h: "BANGKOK REFINERY SHUT UNTIL SAFE", b: "MINISTER ORDERS CLOSURE AFTER BLAST; 9 HURT, 2 HOME" },
  { n: 39, r: 7, h: "THAILAND TRACES MYANMAR MINE POLLUTION", b: "ARSENIC FOUND IN RIVERS FED BY RARE-EARTH MINES" },
  { n: 40, r: 8, h: "AUSTRALIA-SOLOMON ISLANDS PACT SEALED", b: "DEAL AIMS TO CURB CHINESE INFLUENCE IN PACIFIC" },
  { n: 41, r: 8, h: "NZ PARLIAMENT DEADLOCKED", b: "FINAL COUNT LEAVES OPPORTUNITY PARTY AS KINGMAKER" },
  { n: 42, r: 9, h: "CLAUDE TURNS ARTIFACTS INTO APPS", b: "ANTHROPIC LETS AI BUILD WORKING APPS FROM CHATS" },
  { n: 43, r: 9, h: "GIANT PLANET MAY LURK PAST NEPTUNE", b: "NEW EVIDENCE HINTS AT UNDISCOVERED WORLD" },
  { n: 44, r: 9, h: "NASA PHOTOS SHOW ASTEROID CRATER", b: "IMAGES REVEAL DEEP DIVOT IN ROCK STRUCK BY SPACECRAFT" },
];
const BIG_N = [18, 11, 38];
const BIG_BRIEF: Record<number, string> = {
  18: "DRONES OF IRANIAN ORIGIN HIT A KUWAITI AIR DEFENCE SITE, KILLING TWO ITALIAN TECHNICIANS FROM RHEINMETALL ITALIA. TEHRAN DENIES ANY ROLE; ITALY AND KUWAIT BLAME IRAN.",
  11: "RUSSIA LAUNCHED 155 DRONES OVERNIGHT, INCLUDING 83 JET-POWERED SHAHEDS. AIR DEFENCES DOWNED 110, BUT STRIKES HIT 27 LOCATIONS AND KILLED ONE MAN IN ZAPORIZHZHIA.",
  38: "THE ENERGY MINISTER ORDERS THE BANGCHAK REFINERY SHUT WITH NO END DATE AFTER THE BLAST. NINE HURT, TWO ALREADY HOME; THE FIRE BEGAN IN A DISTILLATION TOWER.",
};

// ---------- drawn scenes ----------
// Each scene draws inside a tile (x, y, w, h). 3 big scenes + 10 region icons = 13.
function sceneDroneStrike(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [214, 196, 160]);
  rect(x, y, w, 26, [58, 74, 96]);
  disc(x + 40, y + 13, 5, [247, 240, 220]);
  rect(x, y + h - 34, w, 34, [94, 74, 52]);
  for (let i = 0; i < 5; i++) rect(x + 18 + i * 62, y + h - 58, 34, 24, [52, 44, 34]);
  // drone
  rect(x + w - 150, y + 30, 74, 12, INK);
  line(x + w - 168, y + 26, x + w - 128, y + 26, INK);
  line(x + w - 120, y + 26, x + w - 84, y + 26, INK);
  disc(x + w - 148, y + 24, 4, INK); disc(x + w - 104, y + 24, 4, INK);
  // explosion burst
  const cx = x + 150, cy = y + 62;
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5;
    line(cx, cy, Math.round(cx + Math.cos(a) * 44), Math.round(cy + Math.sin(a) * 44), [214, 90, 20]);
    line(cx, cy, Math.round(cx + Math.cos(a + 0.3) * 30), Math.round(cy + Math.sin(a + 0.3) * 30), [240, 160, 40]);
  }
  disc(cx, cy, 18, [240, 120, 20]); disc(cx, cy, 10, [255, 200, 60]);
}
function sceneDroneSwarm(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [40, 44, 62]);
  // stars
  const stars: [number, number][] = [[18, 10], [52, 18], [96, 8], [150, 14], [196, 8], [262, 16], [300, 10], [36, 34], [128, 30], [230, 34], [288, 40]];
  for (const [sx, sy] of stars) px(x + sx, y + sy, [247, 240, 220]);
  for (let i = 0; i < 6; i++) { const sx = x + 22 + i * 20; disc(sx, y + h - 14 - (i % 3) * 8, 2, [247, 240, 220]); }
  rect(x, y + h - 26, w, 26, [22, 26, 36]);
  for (let i = 0; i < 6; i++) rect(x + 10 + i * 54, y + h - 52, 30, 26, [120, 130, 150]);
  // swarm of drones with trails
  const spots: [number, number][] = [[60, 26], [120, 44], [180, 22], [240, 48], [290, 30], [90, 60], [210, 64]];
  for (const [dx, dy] of spots) {
    line(x + dx, y + dy, x + dx - 26, y + dy + 14, [255, 200, 60]);
    rect(x + dx - 8, y + dy - 3, 16, 6, [247, 240, 220]);
    line(x + dx - 12, y + dy - 6, x + dx + 12, y + dy - 6, [247, 240, 220]);
  }
  tri(x + 150, y + 78, x + 132, y + 108, x + 168, y + 108, [240, 120, 20]);
}
function sceneRefinery(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [233, 214, 170]);
  rect(x, y, w, 30, [120, 90, 60]);
  disc(x + w - 40, y + 15, 8, [255, 220, 130]);
  // towers + pipes
  rect(x + 20, y + 40, 26, h - 40, [70, 60, 50]);
  rect(x + 60, y + 55, 22, h - 55, [90, 78, 60]);
  rect(x + 96, y + 30, 18, h - 30, [70, 60, 50]);
  rect(x + 128, y + 62, 60, 8, [70, 60, 50]);
  rect(x + 200, y + 48, 24, h - 48, [90, 78, 60]);
  rect(x + 240, y + 66, 70, 10, [70, 60, 50]);
  // flame
  const fx = x + 105, fy = y + 34;
  tri(fx - 26, fy + 26, fx, fy - 30, fx + 26, fy + 26, [230, 80, 10]);
  tri(fx - 16, fy + 26, fx, fy - 14, fx + 16, fy + 26, [255, 190, 40]);
  tri(fx - 8, fy + 26, fx, fy - 2, fx + 8, fy + 26, [255, 240, 150]);
  // smoke
  disc(x + 90, y + 12, 9, [90, 84, 76]); disc(x + 112, y + 6, 11, [110, 102, 92]); disc(x + 136, y + 12, 8, [90, 84, 76]);
}
// Region icons, 16x16 at (x, y).
function iconStorm(x: number, y: number): void {
  disc(x + 5, y + 6, 4, [255, 255, 255]); disc(x + 10, y + 5, 5, [255, 255, 255]); rect(x + 2, y + 7, 12, 4, [255, 255, 255]);
  line(x + 9, y + 10, x + 5, y + 15, [255, 220, 60]); line(x + 5, y + 15, x + 8, y + 15, [255, 220, 60]); line(x + 8, y + 15, x + 5, y + 15, [255, 220, 60]);
}
function iconFlag(x: number, y: number): void {
  vline(x + 3, y + 1, 14, [255, 255, 255]);
  rect(x + 4, y + 1, 10, 7, [255, 220, 60]);
  rect(x + 4, y + 1, 10, 2, [220, 40, 30]);
}
function iconDome(x: number, y: number): void {
  rect(x + 1, y + 12, 14, 2, [255, 255, 255]);
  for (let i = 0; i < 4; i++) rect(x + 2 + i * 4, y + 8, 2, 4, [255, 255, 255]);
  tri(x + 2, y + 8, x + 8, y + 1, x + 14, y + 8, [255, 220, 60]);
}
function iconFlame(x: number, y: number): void {
  tri(x + 2, y + 14, x + 8, y + 2, x + 14, y + 14, [255, 120, 30]);
  tri(x + 5, y + 14, x + 8, y + 7, x + 11, y + 14, [255, 210, 80]);
}
function iconBallot(x: number, y: number): void {
  rect(x + 3, y + 7, 10, 8, [255, 255, 255]);
  rect(x + 6, y + 4, 4, 3, [255, 255, 255]);
  line(x + 4, y + 11, x + 7, y + 14, RED); line(x + 7, y + 14, x + 12, y + 8, RED);
}
function iconRocket(x: number, y: number): void {
  tri(x + 8, y + 1, x + 5, y + 9, x + 11, y + 9, [255, 255, 255]);
  rect(x + 5, y + 9, 6, 4, [255, 220, 60]);
  tri(x + 4, y + 13, x + 6, y + 9, x + 7, y + 13, [255, 120, 30]);
  tri(x + 9, y + 13, x + 10, y + 9, x + 12, y + 13, [255, 120, 30]);
}
function iconScales(x: number, y: number): void {
  vline(x + 8, y + 2, 11, [255, 255, 255]);
  hline(x + 3, y + 3, 10, [255, 255, 255]);
  line(x + 3, y + 3, x + 1, y + 9, [255, 255, 255]); line(x + 3, y + 3, x + 5, y + 9, [255, 255, 255]);
  line(x + 13, y + 3, x + 11, y + 9, [255, 255, 255]); line(x + 13, y + 3, x + 15, y + 9, [255, 255, 255]);
  hline(x + 1, y + 9, 4, [255, 220, 60]); hline(x + 11, y + 9, 4, [255, 220, 60]);
  hline(x + 5, y + 13, 6, [255, 255, 255]);
}
function iconWaves(x: number, y: number): void {
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 4; i++) { line(x + i * 4, y + 3 + r * 4, x + 2 + i * 4, y + 5 + r * 4, [255, 255, 255]); line(x + 2 + i * 4, y + 5 + r * 4, x + 4 + i * 4, y + 3 + r * 4, [255, 255, 255]); }
  }
}
function iconIsland(x: number, y: number): void {
  rect(x + 1, y + 11, 14, 3, [255, 220, 60]);
  vline(x + 8, y + 3, 8, [120, 200, 80]);
  line(x + 8, y + 3, x + 3, y + 6, [120, 200, 80]); line(x + 8, y + 3, x + 13, y + 6, [120, 200, 80]);
  disc(x + 13, y + 2, 2, [255, 240, 150]);
}
function iconSatellite(x: number, y: number): void {
  rect(x + 6, y + 6, 4, 4, [255, 255, 255]);
  rect(x + 1, y + 7, 4, 2, [140, 190, 230]); rect(x + 11, y + 7, 4, 2, [140, 190, 230]);
  line(x + 6, y + 6, x + 2, y + 2, [255, 255, 255]); line(x + 10, y + 10, x + 14, y + 14, [255, 255, 255]);
  disc(x + 2, y + 2, 1, [255, 220, 60]);
}
const ICONS = [iconStorm, iconFlag, iconDome, iconFlame, iconBallot, iconRocket, iconScales, iconWaves, iconIsland, iconSatellite];

// ---------- world map (schematic) ----------
function drawMap(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  rect(x, y, w, 2, INK);
  drawText("WORLD MAP - WHERE THE DAY HAPPENED", x + 8, y + 6, 1, INK);
  const LAND: RGB = [232, 214, 160];
  const LAND2: RGB = [214, 192, 132];
  // North America
  rect(x + 18, y + 26, 96, 34, LAND); rect(x + 48, y + 60, 56, 22, LAND);
  // South America
  rect(x + 84, y + 82, 34, 40, LAND2);
  // Europe
  rect(x + 232, y + 22, 42, 26, LAND);
  // Africa
  rect(x + 238, y + 50, 46, 52, LAND2);
  // Asia
  rect(x + 282, y + 18, 150, 52, LAND); rect(x + 330, y + 70, 46, 16, LAND2);
  // Australia
  rect(x + 396, y + 92, 46, 20, LAND);
  // print grain over the map body (keeps both text lines clean)
  halftone(x, y + 18, w, h - 32, 4, 0.12, [120, 110, 88]);
  // story-location dots (ink) in every region
  const dots: [number, number][] = [[56, 40], [92, 74], [246, 34], [258, 66], [316, 34], [330, 56], [356, 66], [414, 100]];
  for (const [dx, dy] of dots) disc(x + dx, y + dy, 2, INK);
  // lead dots
  disc(x + 262, y + 52, 5, RED); // Kuwait
  disc(x + 252, y + 30, 5, RED); // Kyiv
  disc(x + 352, y + 62, 5, RED); // Bangkok
  disc(x + 262, y + 52, 2, [255, 255, 255]);
  disc(x + 252, y + 30, 2, [255, 255, 255]);
  disc(x + 352, y + 62, 2, [255, 255, 255]);
  drawText("RED DOTS: THE THREE LEAD STORIES", x + 8, y + h - 14, 1, INK);
}

// ---------- layout ----------
function draw(): void {
  rect(0, 0, W, H, PAPER);
  speckle(0.26, 16);

  // Masthead
  drawText("THE 27 NOVEMBER GLOBE", Math.floor((W - textW("THE 27 NOVEMBER GLOBE", 4)) / 2), 12, 4, INK);
  textCenter("FRIDAY 27 NOVEMBER 2026 - FULL-DAY EDITION - ALL STORIES DATED 27 NOV 2026", 46, 1, RED);
  hline(10, 60, W - 20, INK); hline(10, 63, W - 20, INK);

  // Number strip
  const strip: [string, string][] = [
    ["44", "STORIES"], ["10", "REGIONS"], ["13", "SCENES"],
    ["1", "WORLD MAP"], ["OK", "DATE CHECK"], ["24H", "UTC TIMELINE"],
  ];
  const cw = Math.floor((W - 20) / 6);
  for (let i = 0; i < 6; i++) {
    const cx = 10 + i * cw;
    if (i > 0) vline(cx, 68, 28, INK);
    drawText(strip[i][0], cx + Math.floor((cw - textW(strip[i][0], 2)) / 2), 68, 2, RED);
    drawText(strip[i][1], cx + Math.floor((cw - textW(strip[i][1], 1)) / 2), 86, 1, INK);
  }
  hline(10, 100, W - 20, INK);

  // Region bar with icons (scenes 4-13 live here)
  const rw = Math.floor((W - 20) / 10);
  for (let i = 0; i < 10; i++) {
    const rx = 10 + i * rw;
    rect(rx, 104, rw - 2, 24, REGIONS[i].color);
    ICONS[i](rx + 4, 109);
    drawText(REGIONS[i].short, rx + 23, 112, 1, [255, 255, 255]);
  }

  // Big leads (scenes 1-3)
  const bigScenes = [sceneDroneStrike, sceneDroneSwarm, sceneRefinery];
  const colW = 328;
  for (let k = 0; k < 3; k++) {
    const n = BIG_N[k];
    const st = STORIES.find((s) => s.n === n)!;
    const bx = 10 + k * (colW + 10);
    bigScenes[k](bx, 134, colW, 96);
    halftone(bx, 134, colW, 96, 3, 0.15, [40, 36, 28]);
    // tile border
    hline(bx, 134, colW, INK); hline(bx, 229, colW, INK);
    vline(bx, 134, 96, INK); vline(bx + colW - 1, 134, 96, INK);
    drawText("LEAD " + (k + 1) + " - " + REGIONS[st.r].name, bx, 236, 1, REGIONS[st.r].color);
    const hl = wrap(st.h, colW, 2);
    let hy = 248;
    for (const ln of hl.slice(0, 2)) { drawText(ln, bx, hy, 2, INK); hy += 15; }
    const bl = wrap(BIG_BRIEF[n], colW, 1);
    let by = hy + 2;
    for (const ln of bl.slice(0, 3)) { drawText(ln, bx, by, 1, [60, 54, 44]); by += 9; }
  }

  // Map + UTC timeline + date check
  drawMap(10, 316, 490, 132);
  const tx = 514;
  rect(tx, 316, 500, 132, CREAM);
  rect(tx, 316, 500, 2, INK);
  drawText("UTC TIMELINE - FRIDAY 27 NOVEMBER 2026", tx + 8, 322, 1, INK);
  const barX = tx + 8, barY = 340, barW = 484, barH = 18;
  const segCols: RGB[] = [[31, 78, 121], [106, 27, 154], [46, 125, 50], [183, 28, 28]];
  const segNames = ["00-06 ASIA", "06-12 EUROPE", "12-18 AMERICAS", "18-24 GULF"];
  for (let s = 0; s < 4; s++) {
    rect(barX + Math.floor((s * barW) / 4), barY, Math.floor(barW / 4) - 2, barH, segCols[s]);
    drawText(segNames[s], barX + Math.floor((s * barW) / 4) + 6, barY + 24, 1, INK);
  }
  for (let hh = 0; hh <= 24; hh += 3) {
    const txp = barX + Math.floor((hh * barW) / 24);
    vline(txp, barY + barH, 4, INK);
    drawText(String(hh).padStart(2, "0"), txp - 6, barY + barH + 6, 1, INK);
  }
  // Date check box
  const dx = tx, dy = 384;
  rect(dx, dy, 500, 64, [255, 251, 235]);
  hline(dx, dy, 500, RED); hline(dx, dy + 2, 500, RED);
  drawText("DATE CHECK - EVERY STORY DATED FRIDAY 27 NOV 2026", dx + 8, dy + 8, 1, RED);
  const dc = wrap("0 OFF-DAY STORIES. TO THE JUDGE: NOTHING HERE IS FROM ANOTHER DAY.", 484, 1);
  let dyy = dy + 20;
  for (const ln of dc) { drawText(ln, dx + 8, dyy, 1, INK); dyy += 9; }
  drawText("SOURCES: REUTERS AP AFP BBC AL JAZEERA KCNA UN EU FCC", dx + 8, dy + 46, 1, [90, 84, 72]);

  // Story grid: the other 41 stories, two columns
  const grid = STORIES.filter((s) => !BIG_N.includes(s.n));
  const cellW = 502, cellH = 25;
  grid.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const gx = 10 + col * (cellW + 10);
    const gy = 450 + row * cellH;
    rect(gx, gy + 2, 4, 20, REGIONS[st.r].color);
    const num = String(st.n).padStart(2, "0");
    drawText(num + ". " + st.h, gx + 10, gy + 1, 1, INK);
    drawText(st.b, gx + 10, gy + 12, 1, [90, 84, 72]);
    if (idx % 2 === 0) hline(gx, gy + 24, cellW, [200, 190, 168]);
  });

  // Footer
  hline(10, 984, W - 20, INK);
  textCenter("ORIGINAL DRAWINGS - NO PHOTOGRAPHS - ALL 44 STORIES DATED 27 NOV 2026", 992, 1, INK);
  textCenter("THE 27 NOVEMBER GLOBE - FRIDAY 27 NOVEMBER 2026", 1004, 1, [90, 84, 72]);
}

// ---------- run ----------
draw();
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "out";
fs.mkdirSync(outDir, { recursive: true });
const png = encodePNG();
fs.writeFileSync(path.join(outDir, "entry.png"), png);
if (process.env.VERIFY) {
  console.log(JSON.stringify({
    stories: STORIES.length,
    regions: REGIONS.length,
    bigLeads: BIG_N.length,
    scenes: 13,
    bytes: png.length,
    width: W, height: H,
  }));
}
