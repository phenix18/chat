#!/usr/bin/env node
/**
 * Génère les icônes PNG de l'extension (l'œil d'Argus) sans dépendance externe.
 * Encodeur PNG minimal : RGBA 8 bits, filtre 0, compression zlib.
 *
 * Usage : node scripts/gen-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'icons');
const SIZES = [16, 32, 48, 128];

/* ------------------------------------------------------------------ PNG --- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/** @param {Uint8Array} rgba pixels RGBA, longueur = w*h*4 */
function encodePng(rgba, w, h) {
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0; // filtre "None"
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------------------------------------------------------------- dessin --- */

const SS = 4; // super-échantillonnage (anti-aliasing)

const PALETTE = {
  bgTop: [12, 20, 33],
  bgBottom: [23, 42, 66],
  sclera: [233, 242, 252],
  iris: [56, 189, 248],
  irisDeep: [14, 116, 190],
  pupil: [7, 12, 20],
  glint: [255, 255, 255],
};

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** Silhouette d'œil : intersection de deux arcs (lentille). */
function insideEye(x, y, r) {
  const k = 1.35 * r;
  const cy = Math.sqrt(Math.max(k * k - r * r, 0.0001));
  return x * x + (y + cy) * (y + cy) < k * k && x * x + (y - cy) * (y - cy) < k * k;
}

function renderIcon(size) {
  const dim = size * SS;
  const px = new Uint8Array(dim * dim * 4);
  const c = dim / 2;
  const radius = dim * 0.5;
  const eyeR = dim * 0.40;
  const irisR = dim * 0.185;
  const pupilR = dim * 0.082;

  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      const dx = x - c + 0.5;
      const dy = y - c + 0.5;
      const dist = Math.hypot(dx, dy);
      const i = (y * dim + x) * 4;

      if (dist > radius - 0.5) continue; // hors du disque -> transparent

      let color = mix(PALETTE.bgTop, PALETTE.bgBottom, y / dim);

      if (insideEye(dx, dy, eyeR)) {
        color = PALETTE.sclera;
        const irisDist = Math.hypot(dx, dy);
        if (irisDist < irisR) {
          color = mix(PALETTE.iris, PALETTE.irisDeep, irisDist / irisR);
          // stries de l'iris
          const angle = Math.atan2(dy, dx);
          if (Math.sin(angle * 12) > 0.45) color = mix(color, PALETTE.sclera, 0.18);
        }
        if (irisDist < pupilR) color = PALETTE.pupil;
        const gx = dx + irisR * 0.45;
        const gy = dy + irisR * 0.45;
        if (Math.hypot(gx, gy) < irisR * 0.28) color = PALETTE.glint;
      }

      px[i] = color[0];
      px[i + 1] = color[1];
      px[i + 2] = color[2];
      px[i + 3] = 255;
    }
  }

  // réduction (moyenne des blocs SS x SS) -> anti-aliasing
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = ((y * SS + sy) * dim + (x * SS + sx)) * 4;
          const alpha = px[i + 3] / 255;
          r += px[i] * alpha;
          g += px[i + 1] * alpha;
          b += px[i + 2] * alpha;
          a += px[i + 3];
        }
      }
      const n = SS * SS;
      const aAvg = a / n;
      const cover = aAvg / 255 || 1;
      const o = (y * size + x) * 4;
      out[o] = Math.round(r / n / cover);
      out[o + 1] = Math.round(g / n / cover);
      out[o + 2] = Math.round(b / n / cover);
      out[o + 3] = Math.round(aAvg);
    }
  }
  return encodePng(out, size, size);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const file = join(OUT_DIR, `icon-${size}.png`);
  writeFileSync(file, renderIcon(size));
  console.log(`✓ ${file}`);
}
