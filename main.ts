// Cutest Cat Photo Contest — procedural kitten portrait, pure Node, no deps.
// Draws a cute orange kitten ("Milo") with big amber eyes, drawn entirely
// from vector shapes (circles / ellipses / lines) evaluated per pixel,
// then encodes a 1024x1024 PNG by hand (node:zlib + CRC32).
// Deterministic: no randomness, no time, no network, no external files.

import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const W = 1024;
const H = 1024;

// ---------- tiny helpers ----------
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const dist = (x1: number, y1: number, x2: number, y2: number) =>
  Math.hypot(x2 - x1, y2 - y1);

// color as [r,g,b]
type RGB = [number, number, number];

// blend src over dst with alpha a (0..1)
function over(dst: RGB, src: RGB, a: number): void {
  dst[0] = lerp(dst[0], src[0], a);
  dst[1] = lerp(dst[1], src[1], a);
  dst[2] = lerp(dst[2], src[2], a);
}

// filled circle with soft edge (aa ~1px)
function disc(dst: RGB, x: number, y: number, cx: number, cy: number, r: number, c: RGB, a = 1): void {
  const d = dist(x, y, cx, cy) - r;
  if (d > 1) return;
  over(dst, c, a * (1 - sstep(0, 1, d)));
}

// filled ellipse (rx, ry), optionally rotated by ang radians
function ellipse(dst: RGB, x: number, y: number, cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1, ang = 0): void {
  const dx = x - cx;
  const dy = y - cy;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const lx = dx * ca + dy * sa;
  const ly = -dx * sa + dy * ca;
  const k = Math.hypot(lx / rx, ly / ry);
  const d = (k - 1) * Math.min(rx, ry);
  if (d > 1) return;
  over(dst, c, a * (1 - sstep(0, 1, d)));
}

// ring (outline of a circle), width w, only angles in [a0,a1] (radians, atan2 range)
function ring(dst: RGB, x: number, y: number, cx: number, cy: number, r: number, w: number, c: RGB, a = 1, a0 = -Math.PI, a1 = Math.PI): void {
  const ang = Math.atan2(y - cy, x - cx);
  if (ang < a0 || ang > a1) return;
  const d = Math.abs(dist(x, y, cx, cy) - r) - w / 2;
  if (d > 1) return;
  over(dst, c, a * (1 - sstep(0, 1, d)));
}

// thick line segment with round caps
function seg(dst: RGB, x: number, y: number, x1: number, y1: number, x2: number, y2: number, w: number, c: RGB, a = 1): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((x - x1) * dx + (y - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  const px = x1 + dx * t;
  const py = y1 + dy * t;
  const d = dist(x, y, px, py) - w / 2;
  if (d > 1) return;
  over(dst, c, a * (1 - sstep(0, 1, d)));
}

// ---------- palette ----------
const CREAM: RGB = [255, 243, 223];
const CREAM2: RGB = [255, 227, 184];
const GLOW: RGB = [255, 214, 150];
const ORANGE: RGB = [242, 166, 90];
const ORANGE_D: RGB = [224, 138, 58];
const ORANGE_L: RGB = [250, 196, 130];
const CREAM_FUR: RGB = [255, 236, 205];
const PINK: RGB = [244, 150, 158];
const PINK_D: RGB = [232, 110, 124];
const BROWN: RGB = [122, 74, 43];
const DARK: RGB = [58, 38, 28];
const AMBER: RGB = [232, 163, 61];
const AMBER_D: RGB = [196, 122, 32];
const BLUSH: RGB = [248, 170, 165];
const BLANKET: RGB = [214, 178, 168];
const BLANKET_D: RGB = [190, 148, 140];
const YARN: RGB = [217, 108, 123];
const SAGE: RGB = [168, 178, 138];

// ---------- tiny 5x7 font (only glyphs we need) ----------
// rows are 5-bit numbers, top row first
const FONT: Record<string, number[]> = {
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  i: [0b00100, 0b00000, 0b01100, 0b00100, 0b00100, 0b00100, 0b01110],
  l: [0b01100, 0b01100, 0b01100, 0b01100, 0b01100, 0b01100, 0b11110],
  o: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  " ": [0, 0, 0, 0, 0, 0, 0],
  "\u2014": [0, 0, 0, 0b11111, 0, 0, 0],
  s: [0b01111, 0b10000, 0b01110, 0b00001, 0b00001, 0b10001, 0b01110],
  u: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10011, 0b01101],
  n: [0b00000, 0b00000, 0b11010, 0b10101, 0b10001, 0b10001, 0b10001],
  b: [0b10000, 0b10000, 0b10110, 0b11001, 0b10001, 0b10001, 0b11110],
  e: [0b01110, 0b10001, 0b11111, 0b10000, 0b11110, 0b10001, 0b01110],
  a: [0b00000, 0b00000, 0b01110, 0b00001, 0b01111, 0b10001, 0b01111],
  m: [0b00000, 0b00000, 0b11010, 0b10101, 0b10101, 0b10101, 0b10101],
  p: [0b00000, 0b00000, 0b11110, 0b10001, 0b11110, 0b10000, 0b10000],
};

const CAPTION = "Milo \u2014 sunbeam nap";
const CAP_SCALE = 3;
const CAP_W = CAPTION.length * 6 * CAP_SCALE - CAP_SCALE;
const CAP_X0 = Math.round((W - CAP_W) / 2);
const CAP_Y0 = 962;

function captionPixel(x: number, y: number): boolean {
  const lx = x - CAP_X0;
  const ly = y - CAP_Y0;
  if (lx < 0 || ly < 0 || lx >= CAP_W || ly >= 7 * CAP_SCALE) return false;
  const gi = Math.floor(lx / (6 * CAP_SCALE));
  const ch = CAPTION[gi];
  const g = FONT[ch];
  if (!g) return false;
  const gx = Math.floor((lx - gi * 6 * CAP_SCALE) / CAP_SCALE);
  const gy = Math.floor(ly / CAP_SCALE);
  if (gx >= 5) return false;
  return ((g[gy] >> (4 - gx)) & 1) === 1;
}

// ---------- scene ----------
function pixel(x: number, y: number, out: RGB): void {
  // 1. warm background gradient + sun glow
  const t = y / H;
  out[0] = lerp(CREAM[0], CREAM2[0], t);
  out[1] = lerp(CREAM[1], CREAM2[1], t);
  out[2] = lerp(CREAM[2], CREAM2[2], t);
  const glow = Math.max(0, 1 - dist(x, y, 300, 180) / 700);
  over(out, GLOW, glow * glow * 0.35);

  // soft sun rays from top-left
  const ang = Math.atan2(y - 40, x - 40);
  const ray = 0.5 + 0.5 * Math.sin(ang * 7 + 0.6);
  const rayMask = Math.max(0, 1 - dist(x, y, 40, 40) / 900);
  over(out, [255, 250, 230], ray * rayMask * 0.10);

  // bokeh dots
  disc(out, x, y, 880, 180, 46, [255, 255, 255], 0.16);
  disc(out, x, y, 140, 330, 30, [255, 255, 255], 0.14);
  disc(out, x, y, 930, 420, 24, [255, 255, 255], 0.12);
  disc(out, x, y, 90, 620, 36, [255, 255, 255], 0.10);

  // 2. blanket band at the bottom
  if (y > 828) {
    over(out, BLANKET, 1);
    // knit stitch dashes
    const row = Math.floor((y - 828) / 14);
    const col = Math.floor(x / 28);
    if ((row + col) % 2 === 0 && (x % 28) < 14 && ((y - 828) % 14) < 7) {
      over(out, BLANKET_D, 0.35);
    }
    // sage stripe
    if (y > 900 && y < 916) over(out, SAGE, 0.55);
  }

  // 3. yarn ball (bottom-left) + loose string to the paw
  disc(out, x, y, 225, 872, 84, YARN, 1);
  ring(out, x, y, 225, 872, 62, 7, PINK_D, 0.8, -2.4, 0.6);
  ring(out, x, y, 225, 872, 40, 7, PINK_D, 0.8, 0.4, 2.8);
  ring(out, x, y, 225, 872, 20, 6, PINK_D, 0.7, -1.2, 1.6);
  // string: gentle curve from ball to right paw
  seg(out, x, y, 300, 900, 360, 872, 5, YARN, 0.9);
  seg(out, x, y, 360, 872, 420, 890, 5, YARN, 0.9);

  // 4. (tail removed in v2: the curled discs read as a stray blob next to
  // the head and distracted from the cat; the portrait is cleaner without it)

  // 5. ears (behind head, then inner ear on top)
  ellipse(out, x, y, 352, 268, 92, 150, ORANGE, 1, -0.6);
  ellipse(out, x, y, 672, 268, 92, 150, ORANGE, 1, 0.6);
  ellipse(out, x, y, 360, 292, 48, 92, PINK, 1, -0.6);
  ellipse(out, x, y, 664, 292, 48, 92, PINK, 1, 0.6);

  // 6. head + cream muzzle/chest patch
  disc(out, x, y, 512, 520, 300, ORANGE, 1);
  ellipse(out, x, y, 512, 640, 190, 150, CREAM_FUR, 1);
  // forehead stripes
  ellipse(out, x, y, 452, 268, 16, 62, ORANGE_D, 0.85, 0.18);
  ellipse(out, x, y, 512, 252, 16, 68, ORANGE_D, 0.85, 0);
  ellipse(out, x, y, 572, 268, 16, 62, ORANGE_D, 0.85, -0.18);
  // cheek stripes
  ellipse(out, x, y, 262, 560, 12, 44, ORANGE_D, 0.7, 0.5);
  ellipse(out, x, y, 762, 560, 12, 44, ORANGE_D, 0.7, -0.5);

  // 7. paws tucked at the bottom of the head
  ellipse(out, x, y, 420, 806, 78, 46, CREAM_FUR, 1);
  ellipse(out, x, y, 604, 806, 78, 46, CREAM_FUR, 1);
  seg(out, x, y, 408, 786, 408, 822, 3, ORANGE_D, 0.6);
  seg(out, x, y, 432, 786, 432, 822, 3, ORANGE_D, 0.6);
  seg(out, x, y, 592, 786, 592, 822, 3, ORANGE_D, 0.6);
  seg(out, x, y, 616, 786, 616, 822, 3, ORANGE_D, 0.6);

  // 8. eyes — big, round, amber, looking up
  for (const ex of [404, 620]) {
    ellipse(out, x, y, ex, 478, 82, 92, [255, 255, 255], 1);
    disc(out, x, y, ex, 486, 62, AMBER, 1);
    ring(out, x, y, ex, 486, 62, 5, AMBER_D, 0.9);
    disc(out, x, y, ex, 478, 34, [30, 20, 14], 1);
    disc(out, x, y, ex - 22, 452, 17, [255, 255, 255], 1);
    disc(out, x, y, ex + 20, 508, 8, [255, 255, 255], 0.9);
  }
  // gentle eyelid shading above the eyes
  ellipse(out, x, y, 404, 396, 84, 20, ORANGE_D, 0.25);
  ellipse(out, x, y, 620, 396, 84, 20, ORANGE_D, 0.25);

  // 9. blush, nose, mouth
  ellipse(out, x, y, 322, 606, 42, 26, BLUSH, 0.5);
  ellipse(out, x, y, 702, 606, 42, 26, BLUSH, 0.5);
  // nose: rounded pink triangle
  ellipse(out, x, y, 512, 606, 34, 22, PINK_D, 1);
  disc(out, x, y, 512, 612, 20, PINK_D, 1);
  disc(out, x, y, 502, 600, 8, [255, 255, 255], 0.5);
  // mouth: two small lower-half rings forming a soft "w"
  ring(out, x, y, 490, 636, 22, 5, BROWN, 0.9, 0.15, Math.PI - 0.15);
  ring(out, x, y, 534, 636, 22, 5, BROWN, 0.9, 0.15, Math.PI - 0.15);
  seg(out, x, y, 512, 626, 512, 640, 5, BROWN, 0.9);

  // 10. whiskers (kept inside the head's silhouette so they read as whiskers,
  // not stray lines on the background)
  for (const s of [-1, 1]) {
    const bx = 512 + s * 150;
    seg(out, x, y, bx, 590, bx + s * 118, 568, 3, DARK, 0.55);
    seg(out, x, y, bx, 612, bx + s * 120, 612, 3, DARK, 0.55);
    seg(out, x, y, bx, 634, bx + s * 116, 656, 3, DARK, 0.55);
  }

  // 11. caption (small, in service of the cat)
  if (captionPixel(x, y)) over(out, BROWN, 0.85);
}

// ---------- PNG encoder ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(rgb: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // raw scanlines with per-row filter choice (None/Sub/Up/Avg/Paeth), smallest |sum|
  const stride = W * 3;
  const raw = Buffer.alloc((stride + 1) * H);
  const prev = Buffer.alloc(stride);
  for (let y = 0; y < H; y++) {
    const row = rgb.subarray(y * stride, (y + 1) * stride);
    let bestF = 0;
    let bestScore = Infinity;
    let best = Buffer.alloc(stride);
    for (let f = 0; f < 5; f++) {
      const out = Buffer.alloc(stride);
      let score = 0;
      for (let i = 0; i < stride; i++) {
        const a = i >= 3 ? row[i - 3] : 0;
        const b = prev[i];
        const c = i >= 3 ? prev[i - 3] : 0;
        let p: number;
        if (f === 0) p = row[i];
        else if (f === 1) p = row[i] - a;
        else if (f === 2) p = row[i] - b;
        else if (f === 3) p = row[i] - ((a + b) >> 1);
        else {
          const pa = Math.abs(b - c);
          const pb = Math.abs(a - c);
          const pc = Math.abs(a + b - 2 * c);
          const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          p = row[i] - pr;
        }
        const s = p & 0xff;
        out[i] = s;
        score += Math.abs(s < 128 ? s : s - 256);
      }
      if (score < bestScore) {
        bestScore = score;
        bestF = f;
        best = out;
      }
    }
    const off = y * (stride + 1);
    raw[off] = bestF;
    best.copy(raw, off + 1);
    row.copy(prev);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- main ----------
function main(): void {
  const rgb = Buffer.alloc(W * H * 3);
  const px: RGB = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      pixel(x, y, px);
      const o = (y * W + x) * 3;
      rgb[o] = clamp(Math.round(px[0]), 0, 255);
      rgb[o + 1] = clamp(Math.round(px[1]), 0, 255);
      rgb[o + 2] = clamp(Math.round(px[2]), 0, 255);
    }
  }
  const png = encodePNG(rgb);
  mkdirSync("/output", { recursive: true });
  writeFileSync("/output/entry.png", png);
  console.log(`wrote /output/entry.png ${png.length} bytes`);
}

main();
