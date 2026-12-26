#!/usr/bin/env node
/**
 * sync-v3-brand-icons.mjs — Gibol v4.0 Athletic Ribbon Vector Brand Icon Pipeline.
 *
 * Deterministically renders every web, PWA, favicon, ICO, and studio-hub PNG icon
 * from the authoritative SVG vector masters:
 *   - `public/brand/gibol-mark.svg` (full-bleed square canvas, zero baked border ->
 *     clean OS squircle masks across iOS, Android, PWA, and `kasstudio.id`)
 *   - `public/brand/gibol-favicon.svg` (self-contained rounded squircle badge ->
 *     crisp `16x16`, `32x32`, `64x64`, and `favicon.ico` browser tab icons)
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const FULL_BLEED_SVG = readFileSync(resolve(ROOT, 'public/brand/gibol-mark.svg'), 'utf8');
const FAVICON_SVG = readFileSync(resolve(ROOT, 'public/brand/gibol-favicon.svg'), 'utf8');

// W3C maskable PWA safe-zone variant (insets monogram inside central 76% circle so Android/Chrome masks never clip)
const MASKABLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="mBg" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#111827"/>
      <stop offset="100%" stop-color="#06080E"/>
    </linearGradient>
    <radialGradient id="mWarm" cx="80%" cy="20%" r="58%">
      <stop offset="0%" stop-color="#FF5238" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#FF5238" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="128" height="128" fill="url(#mBg)"/>
  <rect width="128" height="128" fill="url(#mWarm)"/>
  <g transform="translate(15.36, 15.36) scale(0.76)">
    <path d="M81 25 L73.5 41 H50 C40.8 41 35 47.2 35 56.8 V71.2 C35 80.8 40.8 87 50 87 H67 L59.5 103 H48.5 C30.2 103 19 90.4 19 71.5 V56.5 C19 37.6 30.2 25 48.5 25 H81 Z" fill="#F8FAFC"/>
    <path d="M60.5 57 H108 V76.5 C108 92.4 97 103 80.5 103 H67.5 L75 87 H80 C87.4 87 92 82.6 92 75.2 V72 H53.5 L60.5 57 Z" fill="#FF5238"/>
    <path d="M96 20 L99.8 29.2 L109 33 L99.8 36.8 L96 46 L92.2 36.8 L83 33 L92.2 29.2 Z" fill="#FACC15"/>
  </g>
</svg>`;

function renderPng(svgMarkup, size) {
  return new Resvg(svgMarkup, { fitTo: { mode: 'width', value: size } }).render().asPng();
}

function encodeIcoFromPng32(pngBuf) {
  // Standard Windows/Browser PNG-in-ICO container (6-byte ICONDIR + 16-byte ICONDIRENTRY + PNG payload)
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(1, 4); // 1 image
  header.writeUInt8(32, 6);   // width 32
  header.writeUInt8(32, 7);   // height 32
  header.writeUInt8(0, 8);    // palette 0
  header.writeUInt8(0, 9);    // reserved
  header.writeUInt16LE(1, 10); // color planes
  header.writeUInt16LE(32, 12); // bpp
  header.writeUInt32LE(pngBuf.length, 14);
  header.writeUInt32LE(22, 18); // offset
  return Buffer.concat([header, pngBuf]);
}

const TARGETS = [
  { rel: 'public/gibol-logo-1024.png', svg: FULL_BLEED_SVG, size: 1024 },
  { rel: 'public/gibol-logo-512.png', svg: FULL_BLEED_SVG, size: 512 },
  { rel: 'public/icons/icon-512.png', svg: FULL_BLEED_SVG, size: 512 },
  { rel: 'public/icons/icon-192.png', svg: FULL_BLEED_SVG, size: 192 },
  { rel: 'public/icons/icon-maskable-512.png', svg: MASKABLE_SVG, size: 512 },
  { rel: 'public/icons/icon-maskable-192.png', svg: MASKABLE_SVG, size: 192 },
  { rel: 'public/apple-touch-icon.png', svg: FULL_BLEED_SVG, size: 180 },
  { rel: 'public/icons/apple-touch-icon.png', svg: FULL_BLEED_SVG, size: 180 },
  { rel: 'public/favicon-64.png', svg: FAVICON_SVG, size: 64 },
  { rel: 'public/favicon-32.png', svg: FAVICON_SVG, size: 32 },
  { rel: 'public/favicon-16.png', svg: FAVICON_SVG, size: 16 },
];

for (const t of TARGETS) {
  const out = resolve(ROOT, t.rel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, renderPng(t.svg, t.size));
}

const fav32 = readFileSync(resolve(ROOT, 'public/favicon-32.png'));
writeFileSync(resolve(ROOT, 'public/favicon.ico'), encodeIcoFromPng32(fav32));

const studioWebIconsDir = resolve(ROOT, '..', 'kas-studio-web', 'public', 'assets', 'games');
if (existsSync(studioWebIconsDir)) {
  writeFileSync(resolve(studioWebIconsDir, 'gibol-icon.png'), readFileSync(resolve(ROOT, 'public/icons/icon-512.png')));
}

console.log(`✓ Rendered ${TARGETS.length} PNG icons + favicon.ico (+ synced kas-studio-web gibol-icon.png) from Athletic Ribbon SVG masters.`);
