#!/usr/bin/env node
/**
 * Builds Gibol v3.0 ("Floodlight Arena") 16:9 showcase cards (1600x900),
 * syncs the official 512x512 brand icon, and compiles the animated WebP/GIF
 * hover teaser for `kas-studio-web` (`https://kasstudio.id` & `/gibol`).
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const GIBOL_ROOT = resolve(__dirname, '..');
const WEB_ROOT = resolve(GIBOL_ROOT, '..', 'kas-studio-web');
const GAMES_OUT = resolve(WEB_ROOT, 'public', 'assets', 'games');
const GIFS_OUT = resolve(WEB_ROOT, 'public', 'assets', 'gifs');
const FONTS_DIR = resolve(GIBOL_ROOT, 'public', 'fonts');
const SHOTS_DIR = resolve(GIBOL_ROOT, 'store-listing', 'screenshots', 'google', 'en');

mkdirSync(GAMES_OUT, { recursive: true });
mkdirSync(GIFS_OUT, { recursive: true });

const h = React.createElement;

const ICON_URI = `data:image/png;base64,${readFileSync(
  resolve(GIBOL_ROOT, 'public', 'icons', 'icon-512.png')
).toString('base64')}`;

function shotUri(file) {
  return `data:image/png;base64,${readFileSync(resolve(SHOTS_DIR, file)).toString('base64')}`;
}

const SHOT_ARENA = shotUri('1-arena.png');
const SHOT_BRACKET = shotUri('2-bracket.png');
const SHOT_STANDINGS = shotUri('3-standings.png');
const SHOT_GRUP = shotUri('4-grup.png');

const FONTS = [
  { name: 'Space Grotesk', data: readFileSync(resolve(FONTS_DIR, 'space-grotesk-700.ttf')), weight: 700, style: 'normal' },
  { name: 'Instrument Sans', data: readFileSync(resolve(FONTS_DIR, 'instrument-sans-400.ttf')), weight: 400, style: 'normal' },
  { name: 'Instrument Sans', data: readFileSync(resolve(FONTS_DIR, 'instrument-sans-600.ttf')), weight: 600, style: 'normal' },
  { name: 'Instrument Sans', data: readFileSync(resolve(FONTS_DIR, 'instrument-sans-700.ttf')), weight: 700, style: 'normal' },
  { name: 'JetBrains Mono', data: readFileSync(resolve(FONTS_DIR, 'jetbrains-mono-700.ttf')), weight: 700, style: 'normal' },
];

function StageShell({ kicker, titleTop, titleAccent, subtitle, pills, primaryShot, secondaryShot, statLabel, statTitle, statRight }) {
  return h(
    'div',
    {
      style: {
        width: '1600px',
        height: '900px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '68px 84px',
        backgroundColor: '#07090E',
        backgroundImage:
          'radial-gradient(circle at 18% 12%, rgba(255, 82, 56, 0.24) 0%, rgba(7, 9, 14, 0) 52%), radial-gradient(circle at 86% 84%, rgba(56, 189, 248, 0.14) 0%, rgba(7, 9, 14, 0) 48%)',
        color: '#F8FAFC',
        fontFamily: 'Instrument Sans',
      },
    },
    // Left Editorial Column
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          width: '740px',
        },
      },
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', marginBottom: '30px' } },
        h('img', {
          src: ICON_URI,
          width: 68,
          height: 68,
          style: { borderRadius: '16px', border: '2px solid rgba(255,82,56,0.45)', marginRight: '18px' },
        }),
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column' } },
          h(
            'div',
            { style: { fontFamily: 'Space Grotesk', fontSize: '34px', fontWeight: 700, letterSpacing: '-0.02em', color: '#F8FAFC' } },
            'Gibol'
          ),
          h(
            'div',
            { style: { fontFamily: 'JetBrains Mono', fontSize: '14px', fontWeight: 700, letterSpacing: '0.1em', color: '#FF5238' } },
            kicker
          )
        )
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            fontFamily: 'Space Grotesk',
            fontSize: '64px',
            fontWeight: 700,
            lineHeight: 1.04,
            letterSpacing: '-0.03em',
            marginBottom: '22px',
          },
        },
        h('span', { style: { color: '#F8FAFC' } }, titleTop),
        h('span', { style: { color: '#FF5238' } }, titleAccent)
      ),
      h(
        'div',
        {
          style: {
            fontSize: '23px',
            lineHeight: 1.45,
            color: '#94A3B8',
            marginBottom: '30px',
          },
        },
        subtitle
      ),
      // Stat Callout Card
      h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '22px 26px',
            borderRadius: '20px',
            backgroundColor: '#101522',
            border: '1px solid #232D42',
            marginBottom: '28px',
          },
        },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column' } },
          h(
            'span',
            { style: { fontFamily: 'JetBrains Mono', fontSize: '13px', fontWeight: 700, letterSpacing: '0.08em', color: '#FACC15', marginBottom: '6px' } },
            statLabel
          ),
          h('span', { style: { fontSize: '24px', fontWeight: 700, color: '#F8FAFC' } }, statTitle)
        ),
        h(
          'div',
          {
            style: {
              fontFamily: 'Space Grotesk',
              fontSize: '30px',
              fontWeight: 700,
              color: '#10B981',
              padding: '8px 18px',
              borderRadius: '12px',
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
            },
          },
          statRight
        )
      ),
      // Pills Row
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'row', flexWrap: 'wrap' } },
        ...pills.map((pill, idx) =>
          h(
            'div',
            {
              key: String(idx),
              style: {
                padding: '10px 18px',
                borderRadius: '999px',
                backgroundColor: idx === 0 ? '#FF5238' : '#121826',
                border: idx === 0 ? '1px solid #FF5238' : '1px solid #263147',
                color: idx === 0 ? '#FFFFFF' : '#CBD5E1',
                fontFamily: 'JetBrains Mono',
                fontSize: '13px',
                fontWeight: 700,
                letterSpacing: '0.06em',
                marginRight: '10px',
              },
            },
            pill
          )
        )
      )
    ),
    // Right Dual-Phone Stage
    h(
      'div',
      {
        style: {
          position: 'relative',
          width: '650px',
          height: '764px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        },
      },
      h('img', {
        src: secondaryShot,
        width: 340,
        height: 604,
        style: {
          position: 'absolute',
          right: '0px',
          top: '96px',
          borderRadius: '28px',
          border: '3px solid #253047',
          opacity: 0.86,
        },
      }),
      h('img', {
        src: primaryShot,
        width: 392,
        height: 697,
        style: {
          position: 'absolute',
          left: '16px',
          top: '32px',
          borderRadius: '34px',
          border: '4px solid #FF5238',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.72)',
        },
      })
    )
  );
}

async function renderCard(element, outPath) {
  const svg = await satori(element, { width: 1600, height: 900, fonts: FONTS });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1600 } }).render().asPng();
  writeFileSync(outPath, png);
  return png;
}

// 1. Copy byte-locked official 512x512 icon
copyFileSync(resolve(GIBOL_ROOT, 'public', 'icons', 'icon-512.png'), resolve(GAMES_OUT, 'gibol-icon.png'));

// 2. Render 3 Floodlight v4.0 1600x900 showcase cards
const heroBuf = await renderCard(
  StageShell({
    kicker: 'GIBOL v4.0  |  CLANS & STREAK  |  KAS-11',
    titleTop: 'LOCK DAILY TRIO.',
    titleAccent: 'RALLY YOUR CLAN.',
    subtitle: 'Trio Hari Ini & Gibol 6 slates with inline 5-match form, 12 Supporter Clans, 5-day Streak Shields & 6 Career Tiers.',
    statLabel: 'TRIO HARI INI + JAGOAN X2 + BONUS +2',
    statTitle: 'PSB 2 - 1 PSJ  |  5-Day Streak Shield',
    statRight: '+12 PTS',
    pills: ['PLAY ON GIBOL.CO', '12 SUPPORTER CLANS', 'SUPER LEAGUE & EPL', 'UCL & NBA'],
    primaryShot: SHOT_ARENA,
    secondaryShot: SHOT_GRUP,
  }),
  resolve(GAMES_OUT, 'gibol-hero.png')
);

const bracketBuf = await renderCard(
  StageShell({
    kicker: 'UNIFIED BRACKET STUDIO  |  5 FORMATS',
    titleTop: '30s PLAYOFF',
    titleAccent: 'BRACKET STUDIO.',
    subtitle: 'Map M8 MLBB Double-Elimination, Champions League, NBA Best-of-7, BWF Istora & Asian Cup in one unified studio.',
    statLabel: '1-TAP PRESETS + 9:16 STORY EXPORT',
    statTitle: 'Unggulan  |  2 Kejutan  |  Acak Chaos',
    statRight: 'ZERO LOGIN',
    pills: ['GIBOL.CO/BAGAN', 'DOUBLE-ELIM M8', '2-LEG UCL', 'BEST-OF-7 NBA'],
    primaryShot: SHOT_BRACKET,
    secondaryShot: SHOT_ARENA,
  }),
  resolve(GAMES_OUT, 'gibol-bracket-screen.png')
);

const standingsBuf = await renderCard(
  StageShell({
    kicker: 'LIVE NOBAR DELTA & SEASON LADDERS',
    titleTop: 'RANK TABLES.',
    titleAccent: 'LIVE GRUP BANTER.',
    subtitle: 'Rank full-season club tables, drop Quick Banter chips, and watch live virtual rank swings as goals go in.',
    statLabel: 'POST-KICKOFF MATRIX & WEEKLY RECAP',
    statTitle: 'Super League  |  Premier League  |  SPL  |  AFL',
    statRight: '100% FREE',
    pills: ['GIBOL.CO/ARENA', '12 SUPPORTER CLANS', 'LIVE NOBAR (/SKOR)', 'WEB + iOS + ANDROID'],
    primaryShot: SHOT_STANDINGS,
    secondaryShot: SHOT_GRUP,
  }),
  resolve(GAMES_OUT, 'gibol-standings-screen.png')
);

// 3. Compile animated WebP (1280x720) & GIF (960x540) hover teaser for kasstudio.id
const rawFrames = [heroBuf, heroBuf, bracketBuf, bracketBuf, standingsBuf, standingsBuf];
const durations = [1150, 1150, 1200, 1200, 1200, 1200];

const webpFrames = await Promise.all(
  rawFrames.map((buf) =>
    sharp(buf).resize(1280, 720, { fit: 'cover' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  )
);
await sharp(Buffer.concat(webpFrames.map((f) => f.data)), {
  raw: { width: 1280, height: 720 * webpFrames.length, channels: 4 },
})
  .webp({ quality: 86, effort: 4, pageHeight: 720, delay: durations, loop: 0 })
  .toFile(resolve(GIFS_OUT, 'gibol-play.webp'));

const gifFrames = await Promise.all(
  rawFrames.map((buf) =>
    sharp(buf).resize(960, 540, { fit: 'cover' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  )
);
await sharp(Buffer.concat(gifFrames.map((f) => f.data)), {
  raw: { width: 960, height: 540 * gifFrames.length, channels: 4 },
})
  .gif({ effort: 6, dither: 0.7, pageHeight: 540, delay: durations, loop: 0 })
  .toFile(resolve(GIFS_OUT, 'gibol-play.gif'));

console.log('[studio-hub] ✓ Synced gibol-icon.png, 3 Floodlight v4.0 1600x900 cards & gibol-play.{webp,gif} into kas-studio-web.');
