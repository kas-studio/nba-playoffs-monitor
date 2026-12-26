#!/usr/bin/env node
/**
 * Deterministic Bilingual App Store & Google Play Screenshot Generator (v3.0.0 Floodlight Arena).
 *
 * Renders 21 store-ready PNG assets via Satori + Resvg using static TTF font instances
 * (`public/fonts/*-{400,600,700}.ttf`) and the byte-locked official `public/icons/icon-512.png`
 * brand icon (never redrawn):
 *   - `store-listing/screenshots/apple/{id,en}/{1-arena,2-bracket,3-standings,4-grup,5-scores}.png` (1290x2796)
 *   - `store-listing/screenshots/google/{id,en}/{1-arena,2-bracket,3-standings,4-grup,5-scores}.png` (1080x1920)
 *   - `store-listing/screenshots/google/feature-graphic.png` (1024x500)
 *
 * Pure ASCII text + inline vector `<svg>` icons guarantee zero missing-glyph tofu boxes.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const FONTS_DIR = resolve(ROOT, 'public', 'fonts');
const OUT_ROOT = resolve(ROOT, 'store-listing', 'screenshots');

const h = React.createElement;

const ICON_DATA_URI = `data:image/png;base64,${readFileSync(
  resolve(ROOT, 'public', 'icons', 'icon-512.png')
).toString('base64')}`;

const FONTS = [
  {
    name: 'Space Grotesk',
    data: readFileSync(resolve(FONTS_DIR, 'space-grotesk-700.ttf')),
    weight: 700,
    style: 'normal',
  },
  {
    name: 'Space Grotesk',
    data: readFileSync(resolve(FONTS_DIR, 'space-grotesk-400.ttf')),
    weight: 400,
    style: 'normal',
  },
  {
    name: 'Instrument Sans',
    data: readFileSync(resolve(FONTS_DIR, 'instrument-sans-400.ttf')),
    weight: 400,
    style: 'normal',
  },
  {
    name: 'Instrument Sans',
    data: readFileSync(resolve(FONTS_DIR, 'instrument-sans-600.ttf')),
    weight: 600,
    style: 'normal',
  },
  {
    name: 'Instrument Sans',
    data: readFileSync(resolve(FONTS_DIR, 'instrument-sans-700.ttf')),
    weight: 700,
    style: 'normal',
  },
  {
    name: 'JetBrains Mono',
    data: readFileSync(resolve(FONTS_DIR, 'jetbrains-mono-400.ttf')),
    weight: 400,
    style: 'normal',
  },
  {
    name: 'JetBrains Mono',
    data: readFileSync(resolve(FONTS_DIR, 'jetbrains-mono-700.ttf')),
    weight: 700,
    style: 'normal',
  },
];

function ShieldSvg({ primary, secondary, size = 44 }) {
  return h(
    'svg',
    { width: size, height: size, viewBox: '0 0 32 32', style: { flexShrink: 0 } },
    h('path', {
      d: 'M16 2.5L27.5 6.6v8.6c0 7.3-4.8 12.2-11.5 14.7C9.3 27.4 4.5 22.5 4.5 15.2V6.6L16 2.5z',
      fill: primary,
      stroke: 'rgba(255,255,255,0.38)',
      strokeWidth: '1.4',
    }),
    h('path', {
      d: 'M16 3.4L26.6 7.2v8c0 6.6-4.3 11.1-10.6 13.5V3.4z',
      fill: secondary,
      fillOpacity: '0.88',
    })
  );
}

function StarSvg({ size = 22, color = '#FACC15' }) {
  return h(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', style: { flexShrink: 0 } },
    h('path', {
      d: 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.6z',
      fill: color,
    })
  );
}

function CheckSvg({ size = 20, color = '#10B981' }) {
  return h(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', style: { flexShrink: 0 } },
    h('path', {
      d: 'M5 12.5l4.5 4.5L19 7.5',
      stroke: color,
      strokeWidth: '3',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    })
  );
}

const COPY = {
  id: {
    s1: {
      eyebrow: 'TRIO HARI INI  |  GIBOL 6  |  JAGOAN X2',
      title: 'Kunci Tebak Skor Harian dalam 15 Detik',
      sub: 'Isi 3 laga pilihan harian, intip performa 5 laga terakhir, dan aktifkan Jagoan x2.',
      tabA: 'Trio Hari Ini',
      tabB: 'Gibol 6 Pekan',
      cta: 'Kunci 3 Prediksi (+30 XP)',
      jagoan: 'JAGOAN X2',
      underdog: 'BONUS +2',
    },
    s2: {
      eyebrow: 'STUDIO BAGAN PLAYOFF TERPADU',
      title: 'Petakan Jalur Juara 5 Bentuk Bagan',
      sub: 'Uji preset Unggulan, 2 Kejutan, atau Acak Chaos lintas M8, UCL, NBA, BWF & AFL.',
      preset1: 'Unggulan',
      preset2: '2 Kejutan',
      preset3: 'Layar Penuh',
      champLabel: 'PREDIKSI JUARA M8 KNOCKOUT',
      shareBtn: 'Unduh Kartu Cerita 9:16',
    },
    s3: {
      eyebrow: '12 KLUB SUPORTER & KLASEMEN MUSIM',
      title: 'Bela Klub Kebanggaan & Susun Klasemen',
      sub: 'Urutkan Super League, Liga Inggris, SPL, AFL & F1 serta daki 6 Kasta Karier.',
      zoneTop: 'ZONA JUARA & KLUB SUPORTER',
      exactPill: 'TEPAT +15',
      closePill: 'DEKAT +8',
      footerStat: 'Kasta Maestro  |  Perisai Streak Aktif (5 Hari)',
    },
    s4: {
      eyebrow: 'MARKAS GRUP WA, SORAKAN & MATRIX',
      title: 'Adu Gengsi Satu Tongkrongan Tanpa Ribet',
      sub: 'Kode grup 6 karakter, Sorakan Cepat, Matrix Laga usai kickoff, dan mode Gugur.',
      codeTag: 'KODE GRUP: FGD88A',
      matrixTitle: 'MATRIX LAGA & SORAKAN GRUP (USAI KICKOFF)',
      waCta: 'Kirim Rapor Pekan ke Grup WhatsApp',
    },
    s5: {
      eyebrow: 'NOBAR LIVE & KARTU CERITA 9:16',
      title: 'Pantau Lonjakan Peringkat Live & Pamer WA',
      sub: 'Peringkat virtual real-time saat gol tercipta dan poster vertikal 1080x1350.',
      liveTag: 'LIVE 78\'  |  NAIK #1 (+10 POIN)',
      ftTag: 'FT  |  SKOR TEPAT +5 & BONUS +2',
      storyHead: 'TIKET & RAPOR PEKAN 9:16',
      storySub: 'Siap kirim ke WA Status & IG Story',
    },
  },
  en: {
    s1: {
      eyebrow: 'TRIO HARI INI  |  GIBOL 6  |  JAGOAN X2',
      title: 'Lock Daily Match Scores in 15 Seconds',
      sub: 'Play the 3-match daily slate with inline 5-match form, +2 Bonus Calls, and Jagoan x2.',
      tabA: 'Daily Trio',
      tabB: 'Gibol 6 Slate',
      cta: 'Lock 3 Picks (+30 XP)',
      jagoan: 'JAGOAN X2',
      underdog: 'BONUS +2',
    },
    s2: {
      eyebrow: 'UNIFIED 5-SHAPE BRACKET STUDIO',
      title: 'Map Your Champion Across Every Format',
      sub: 'Test Favorites, 2 Upsets, or Chaos presets across M8, UCL, NBA, BWF & AFL.',
      preset1: 'Favorites',
      preset2: '2 Upsets',
      preset3: 'Full View',
      champLabel: 'M8 KNOCKOUT CHAMPION PICK',
      shareBtn: 'Export 9:16 Story Card',
    },
    s3: {
      eyebrow: '12 SUPPORTER CLANS & SEASON TABLES',
      title: 'Rally Your Clan & Rank League Tables',
      sub: 'Back your club across 6 Career Tiers and rank Super League, EPL, SPL, AFL & F1.',
      zoneTop: 'CHAMPIONSHIP & CLAN LEADERBOARD',
      exactPill: 'EXACT +15',
      closePill: 'NEAR +8',
      footerStat: 'Maestro Tier  |  5-Day Streak Shield Active',
    },
    s4: {
      eyebrow: 'WHATSAPP GRUP HUB, BANTER & MATRIX',
      title: 'Built for Friendly Rivalry With Friends',
      sub: '6-character join code, Quick Banter chips, post-kickoff Match Matrix, and Gugur.',
      codeTag: 'GRUP CODE: FGD88A',
      matrixTitle: 'LIVE MATCH MATRIX & BANTER (AT KICKOFF)',
      waCta: 'Share Weekly Recap to WhatsApp Grup',
    },
    s5: {
      eyebrow: 'LIVE NOBAR DELTA & 9:16 STORY CARDS',
      title: 'Watch Live Rank Swings & Share Tickets',
      sub: 'Real-time virtual rank deltas as goals go in plus crisp 1080x1350 Story cards.',
      liveTag: 'LIVE 78\'  |  UP TO #1 (+10 PTS)',
      ftTag: 'FT  |  EXACT SCORE +5 & BONUS +2',
      storyHead: '9:16 WEEKLY STORY TICKET',
      storySub: 'Ready for WA Status & IG Stories',
    },
  },
};

function renderArenaBody(c, s) {
  const rows = [
    { home: 'PSB', homeName: 'Persib', hC: ['#005BAC', '#FACC15'], hS: '2', aS: '1', away: 'PSJ', awayName: 'Persija', aC: ['#E2231A', '#F97316'], star: true, tag: c.jagoan },
    { home: 'LIV', homeName: 'Liverpool', hC: ['#C8102E', '#F6EB61'], hS: '2', aS: '2', away: 'ARS', awayName: 'Arsenal', aC: ['#EF0107', '#FFFFFF'], star: false, tag: null },
    { home: 'BOR', homeName: 'Borneo FC', hC: ['#F97316', '#7C2D12'], hS: '1', aS: '2', away: 'PBY', awayName: 'Persebaya', aC: ['#0E7A3E', '#FACC15'], star: false, tag: c.underdog },
  ];

  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', gap: 22 * s } },
    h(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
      h(
        'div',
        { style: { display: 'flex', gap: 10 * s } },
        h('div', {
          style: {
            padding: `${10 * s}px ${20 * s}px`,
            borderRadius: 999,
            background: '#FF5238',
            color: '#FFFFFF',
            fontFamily: 'Space Grotesk',
            fontWeight: 700,
            fontSize: 22 * s,
          },
        }, c.tabA),
        h('div', {
          style: {
            padding: `${10 * s}px ${20 * s}px`,
            borderRadius: 999,
            background: '#182032',
            color: '#94A3B8',
            border: '1px solid rgba(255,255,255,0.12)',
            fontFamily: 'Space Grotesk',
            fontWeight: 700,
            fontSize: 22 * s,
          },
        }, c.tabB)
      ),
      h('div', {
        style: {
          padding: `${8 * s}px ${16 * s}px`,
          borderRadius: 999,
          background: 'rgba(16,185,129,0.16)',
          color: '#10B981',
          fontFamily: 'JetBrains Mono',
          fontWeight: 700,
          fontSize: 19 * s,
        },
      }, '3/3 READY')
    ),
    ...rows.map((r) =>
      h(
        'div',
        {
          key: r.home,
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: 14 * s,
            padding: `${22 * s}px ${24 * s}px`,
            borderRadius: 24 * s,
            background: '#182032',
            border: r.star ? '2px solid rgba(250,204,21,0.65)' : '1px solid rgba(255,255,255,0.10)',
          },
        },
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
          h('span', {
            style: { fontFamily: 'JetBrains Mono', fontSize: 18 * s, color: '#94A3B8', fontWeight: 700 },
          }, 'MATCHDAY 28  |  19:00 WIB'),
          r.tag
            ? h(
                'div',
                {
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8 * s,
                    padding: `${6 * s}px ${14 * s}px`,
                    borderRadius: 999,
                    background: r.star ? 'rgba(250,204,21,0.16)' : 'rgba(56,189,248,0.16)',
                    color: r.star ? '#FACC15' : '#38BDF8',
                    fontFamily: 'JetBrains Mono',
                    fontWeight: 700,
                    fontSize: 17 * s,
                  },
                },
                r.star ? StarSvg({ size: 18 * s, color: '#FACC15' }) : null,
                h('span', null, r.tag)
              )
            : h('span', { style: { fontFamily: 'JetBrains Mono', fontSize: 17 * s, color: '#64748B' } }, 'OPEN')
        ),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 14 * s, width: 250 * s } },
            ShieldSvg({ primary: r.hC[0], secondary: r.hC[1], size: 48 * s }),
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column' } },
              h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 28 * s, color: '#F8FAFC' } }, r.home),
              h('span', { style: { fontFamily: 'Instrument Sans', fontSize: 19 * s, color: '#94A3B8' } }, r.homeName)
            )
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: 12 * s,
                padding: `${10 * s}px ${18 * s}px`,
                borderRadius: 18 * s,
                background: '#07090E',
                border: '1px solid rgba(255,255,255,0.16)',
              },
            },
            h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 34 * s, color: '#F8FAFC' } }, r.hS),
            h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 26 * s, color: '#FF5238' } }, ':'),
            h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 34 * s, color: '#F8FAFC' } }, r.aS)
          ),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 14 * s, width: 250 * s } },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end' } },
              h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 28 * s, color: '#F8FAFC' } }, r.away),
              h('span', { style: { fontFamily: 'Instrument Sans', fontSize: 19 * s, color: '#94A3B8' } }, r.awayName)
            ),
            ShieldSvg({ primary: r.aC[0], secondary: r.aC[1], size: 48 * s })
          )
        )
      )
    ),
    h(
      'div',
      {
        style: {
          marginTop: 6 * s,
          padding: `${22 * s}px`,
          borderRadius: 20 * s,
          background: '#FF5238',
          color: '#FFFFFF',
          fontFamily: 'Space Grotesk',
          fontWeight: 700,
          fontSize: 26 * s,
          display: 'flex',
          justifyContent: 'center',
        },
      },
      c.cta
    )
  );
}

function renderBracketBody(c, s) {
  const matchBox = (label, t1, c1, s1, t2, c2, s2, winIdx) =>
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: 10 * s,
          padding: `${18 * s}px ${20 * s}px`,
          borderRadius: 20 * s,
          background: '#182032',
          border: '1px solid rgba(255,255,255,0.14)',
        },
      },
      h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 16 * s, color: '#FF5238' } }, label),
      ...[
        { t: t1, col: c1, sc: s1, win: winIdx === 0 },
        { t: t2, col: c2, sc: s2, win: winIdx === 1 },
      ].map((row) =>
        h(
          'div',
          {
            key: row.t,
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: `${10 * s}px ${14 * s}px`,
              borderRadius: 12 * s,
              background: row.win ? 'rgba(16,185,129,0.16)' : '#07090E',
              border: row.win ? '1.5px solid #10B981' : '1px solid rgba(255,255,255,0.08)',
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 12 * s } },
            ShieldSvg({ primary: row.col[0], secondary: row.col[1], size: 34 * s }),
            h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 23 * s, color: '#F8FAFC' } }, row.t)
          ),
          h('span', {
            style: {
              fontFamily: 'JetBrains Mono',
              fontWeight: 700,
              fontSize: 23 * s,
              color: row.win ? '#10B981' : '#94A3B8',
            },
          }, row.sc)
        )
      )
    );

  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', gap: 22 * s } },
    h(
      'div',
      { style: { display: 'flex', gap: 12 * s } },
      [c.preset1, c.preset2, c.preset3].map((p, i) =>
        h(
          'div',
          {
            key: p,
            style: {
              padding: `${10 * s}px ${18 * s}px`,
              borderRadius: 999,
              background: i === 1 ? '#FF5238' : '#182032',
              color: i === 1 ? '#FFFFFF' : '#CBD5E1',
              border: '1px solid rgba(255,255,255,0.14)',
              fontFamily: 'Space Grotesk',
              fontWeight: 700,
              fontSize: 20 * s,
            },
          },
          p
        )
      )
    ),
    h(
      'div',
      { style: { display: 'flex', gap: 20 * s, alignItems: 'center' } },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 18 * s, flex: 1 } },
        matchBox('UPPER FINAL  |  BO5', 'ONC', ['#FACC15', '#111827'], '3', 'TLI', ['#0EA5E9', '#1E3A8A'], '1', 0),
        matchBox('LOWER FINAL  |  BO5', 'RRQ', ['#F59E0B', '#1F2937'], '3', 'SRG', ['#DC2626', '#FACC15'], '2', 0)
      ),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 18 * s, flex: 1 } },
        matchBox('GRAND FINAL  |  BO7', 'ONC', ['#FACC15', '#111827'], '4', 'RRQ', ['#F59E0B', '#1F2937'], '2', 0),
        h(
          'div',
          {
            style: {
              padding: `${22 * s}px`,
              borderRadius: 20 * s,
              background: 'rgba(250,204,21,0.14)',
              border: '2px solid rgba(250,204,21,0.55)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8 * s,
            },
          },
          h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 16 * s, color: '#FACC15' } }, c.champLabel),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 12 * s } },
            StarSvg({ size: 28 * s, color: '#FACC15' }),
            h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 30 * s, color: '#F8FAFC' } }, 'ONIC ID (4-2)')
          )
        )
      )
    ),
    h(
      'div',
      {
        style: {
          padding: `${20 * s}px`,
          borderRadius: 18 * s,
          background: '#10B981',
          color: '#07090E',
          fontFamily: 'Space Grotesk',
          fontWeight: 700,
          fontSize: 24 * s,
          display: 'flex',
          justifyContent: 'center',
        },
      },
      c.shareBtn
    )
  );
}

function renderStandingsBody(c, s) {
  const clubs = [
    { pos: '01', code: 'PSB', name: 'Persib Bandung', col: ['#005BAC', '#FACC15'], badge: c.exactPill, ok: true },
    { pos: '02', code: 'BOR', name: 'Borneo FC Samarinda', col: ['#F97316', '#7C2D12'], badge: c.exactPill, ok: true },
    { pos: '03', code: 'PSJ', name: 'Persija Jakarta', col: ['#E2231A', '#F97316'], badge: c.closePill, ok: false },
    { pos: '04', code: 'PBY', name: 'Persebaya Surabaya', col: ['#0E7A3E', '#FACC15'], badge: c.exactPill, ok: true },
    { pos: '05', code: 'DEW', name: 'Dewa United FC', col: ['#CA8A04', '#1F2937'], badge: c.exactPill, ok: true },
  ];

  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', gap: 16 * s } },
    h(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
      h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 18 * s, color: '#38BDF8' } }, c.zoneTop),
      h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 18 * s, color: '#94A3B8' } }, 'SUPER LEAGUE 2026/27')
    ),
    ...clubs.map((cl) =>
      h(
        'div',
        {
          key: cl.pos,
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: `${18 * s}px ${22 * s}px`,
            borderRadius: 18 * s,
            background: '#182032',
            borderLeft: cl.pos === '01' ? `${6 * s}px solid #FACC15` : `${6 * s}px solid #10B981`,
            borderTop: '1px solid rgba(255,255,255,0.09)',
            borderRight: '1px solid rgba(255,255,255,0.09)',
            borderBottom: '1px solid rgba(255,255,255,0.09)',
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 16 * s } },
          h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 26 * s, color: '#94A3B8', width: 42 * s } }, cl.pos),
          ShieldSvg({ primary: cl.col[0], secondary: cl.col[1], size: 42 * s }),
          h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 25 * s, color: '#F8FAFC' } }, cl.name)
        ),
        h('div', {
          style: {
            padding: `${8 * s}px ${16 * s}px`,
            borderRadius: 999,
            background: cl.ok ? 'rgba(16,185,129,0.18)' : 'rgba(56,189,248,0.16)',
            color: cl.ok ? '#10B981' : '#38BDF8',
            fontFamily: 'JetBrains Mono',
            fontWeight: 700,
            fontSize: 18 * s,
          },
        }, cl.badge)
      )
    ),
    h(
      'div',
      {
        style: {
          marginTop: 6 * s,
          padding: `${18 * s}px ${22 * s}px`,
          borderRadius: 16 * s,
          background: '#07090E',
          border: '1px solid rgba(255,255,255,0.14)',
          fontFamily: 'JetBrains Mono',
          fontWeight: 700,
          fontSize: 20 * s,
          color: '#FACC15',
          display: 'flex',
          justifyContent: 'center',
        },
      },
      c.footerStat
    )
  );
}

function renderGrupBody(c, s) {
  const members = [
    { rank: '1', name: 'Raka', pts: '64', c1: '2-1 X2', c2: '2-2', c3: 'ONC', hit1: true, hit2: true },
    { rank: '2', name: 'Nadia', pts: '58', c1: '1-0', c2: '2-1', c3: 'ONC', hit1: true, hit2: false },
    { rank: '3', name: 'Dito', pts: '51', c1: '1-1', c2: '2-2 X2', c3: 'RRQ', hit1: false, hit2: true },
    { rank: '4', name: 'Bima', pts: '47', c1: '0-2', c2: '1-3', c3: 'ONC', hit1: false, hit2: false },
  ];

  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', gap: 18 * s } },
    h(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
      h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 28 * s, color: '#F8FAFC' } }, 'Tongkrongan Stadion'),
      h('span', {
        style: {
          padding: `${8 * s}px ${16 * s}px`,
          borderRadius: 999,
          background: 'rgba(255,82,56,0.18)',
          color: '#FF5238',
          fontFamily: 'JetBrains Mono',
          fontWeight: 700,
          fontSize: 18 * s,
        },
      }, c.codeTag)
    ),
    h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 17 * s, color: '#94A3B8' } }, c.matrixTitle),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 20 * s,
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.14)',
          background: '#182032',
        },
      },
      h(
        'div',
        {
          style: {
            display: 'flex',
            padding: `${14 * s}px ${20 * s}px`,
            background: '#07090E',
            fontFamily: 'JetBrains Mono',
            fontWeight: 700,
            fontSize: 17 * s,
            color: '#94A3B8',
          },
        },
        h('span', { style: { width: 220 * s } }, 'MEMBER'),
        h('span', { style: { width: 175 * s, textAlign: 'center' } }, 'PSB-PSJ'),
        h('span', { style: { width: 175 * s, textAlign: 'center' } }, 'LIV-ARS'),
        h('span', { style: { flex: 1, textAlign: 'right' } }, 'PTS')
      ),
      ...members.map((m) =>
        h(
          'div',
          {
            key: m.name,
            style: {
              display: 'flex',
              alignItems: 'center',
              padding: `${18 * s}px ${20 * s}px`,
              borderTop: '1px solid rgba(255,255,255,0.08)',
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 12 * s, width: 220 * s } },
            h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 22 * s, color: m.rank === '1' ? '#FACC15' : '#94A3B8' } }, `#${m.rank}`),
            h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 24 * s, color: '#F8FAFC' } }, m.name)
          ),
          h(
            'div',
            { style: { width: 175 * s, display: 'flex', justifyContent: 'center' } },
            h('span', {
              style: {
                padding: `${6 * s}px ${14 * s}px`,
                borderRadius: 10 * s,
                background: m.hit1 ? 'rgba(16,185,129,0.20)' : '#07090E',
                color: m.hit1 ? '#10B981' : '#94A3B8',
                fontFamily: 'JetBrains Mono',
                fontWeight: 700,
                fontSize: 19 * s,
              },
            }, m.c1)
          ),
          h(
            'div',
            { style: { width: 175 * s, display: 'flex', justifyContent: 'center' } },
            h('span', {
              style: {
                padding: `${6 * s}px ${14 * s}px`,
                borderRadius: 10 * s,
                background: m.hit2 ? 'rgba(16,185,129,0.20)' : '#07090E',
                color: m.hit2 ? '#10B981' : '#94A3B8',
                fontFamily: 'JetBrains Mono',
                fontWeight: 700,
                fontSize: 19 * s,
              },
            }, m.c2)
          ),
          h('span', {
            style: { flex: 1, textAlign: 'right', fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 26 * s, color: '#F8FAFC' },
          }, m.pts)
        )
      )
    ),
    h(
      'div',
      {
        style: {
          padding: `${20 * s}px`,
          borderRadius: 18 * s,
          background: '#10B981',
          color: '#07090E',
          fontFamily: 'Space Grotesk',
          fontWeight: 700,
          fontSize: 24 * s,
          display: 'flex',
          justifyContent: 'center',
        },
      },
      c.waCta
    )
  );
}

function renderScoresBody(c, s) {
  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', gap: 20 * s } },
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: 14 * s,
          padding: `${22 * s}px ${24 * s}px`,
          borderRadius: 22 * s,
          background: '#182032',
          border: '2px solid rgba(255,82,56,0.55)',
        },
      },
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 18 * s, color: '#FF5238' } }, c.liveTag),
        CheckSvg({ size: 26 * s, color: '#10B981' })
      ),
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 14 * s } },
          ShieldSvg({ primary: '#005BAC', secondary: '#FACC15', size: 46 * s }),
          h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 30 * s, color: '#F8FAFC' } }, 'Persib')
        ),
        h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 40 * s, color: '#F8FAFC' } }, '2 : 1'),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 14 * s } },
          h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 30 * s, color: '#F8FAFC' } }, 'Persija'),
          ShieldSvg({ primary: '#E2231A', secondary: '#F97316', size: 46 * s })
        )
      )
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: 14 * s,
          padding: `${20 * s}px ${24 * s}px`,
          borderRadius: 22 * s,
          background: '#182032',
          border: '1px solid rgba(16,185,129,0.45)',
        },
      },
      h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 18 * s, color: '#10B981' } }, c.ftTag),
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 14 * s } },
          ShieldSvg({ primary: '#C8102E', secondary: '#F6EB61', size: 44 * s }),
          h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 28 * s, color: '#F8FAFC' } }, 'Liverpool')
        ),
        h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 36 * s, color: '#10B981' } }, '2 : 2'),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 14 * s } },
          h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 28 * s, color: '#F8FAFC' } }, 'Arsenal'),
          ShieldSvg({ primary: '#EF0107', secondary: '#FFFFFF', size: 44 * s })
        )
      )
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: `${24 * s}px ${26 * s}px`,
          borderRadius: 22 * s,
          background: 'linear-gradient(135deg, rgba(255,82,56,0.22), rgba(56,189,248,0.18))',
          border: '1.5px solid rgba(255,255,255,0.20)',
        },
      },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 6 * s } },
        h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 18 * s, color: '#FACC15' } }, c.storyHead),
        h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 26 * s, color: '#F8FAFC' } }, c.storySub)
      ),
      h('div', {
        style: {
          padding: `${12 * s}px ${20 * s}px`,
          borderRadius: 14 * s,
          background: '#FF5238',
          color: '#FFFFFF',
          fontFamily: 'JetBrains Mono',
          fontWeight: 700,
          fontSize: 20 * s,
        },
      }, '1080x1350 PNG')
    )
  );
}

function buildPosterFrame({ width, height, copy, bodyNode }) {
  const s = Math.min(width / 1080, height / 1920);
  const isTall = height / width > 2.0;
  const isTablet = height / width < 1.5;

  return h(
    'div',
    {
      style: {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: `${(isTall ? 110 : isTablet ? 86 : 72) * s}px ${(isTablet ? 112 : 64) * s}px ${(isTall ? 96 : isTablet ? 76 : 64) * s}px`,
        backgroundColor: '#07090E',
        backgroundImage:
          'radial-gradient(circle at 15% 8%, rgba(255,82,56,0.26) 0%, rgba(7,9,14,0) 48%), radial-gradient(circle at 88% 12%, rgba(56,189,248,0.20) 0%, rgba(7,9,14,0) 45%)',
        color: '#F8FAFC',
        boxSizing: 'border-box',
      },
    },
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: (isTall ? 26 : 18) * s } },
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 18 * s } },
          h('img', {
            src: ICON_DATA_URI,
            width: Math.round(68 * s),
            height: Math.round(68 * s),
            style: { borderRadius: 16 * s },
          }),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: 4 * s } },
            h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 32 * s, color: '#F8FAFC', letterSpacing: '-0.02em' } }, 'gibol.co'),
            h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 16 * s, color: '#FF5238' } }, copy.eyebrow)
          )
        ),
        h('div', {
          style: {
            padding: `${8 * s}px ${16 * s}px`,
            borderRadius: 999,
            background: 'rgba(255,255,255,0.07)',
            border: '1px solid rgba(255,255,255,0.14)',
            fontFamily: 'JetBrains Mono',
            fontWeight: 700,
            fontSize: 16 * s,
            color: '#10B981',
          },
        }, '100% FREE')
      ),
      h('div', {
        style: {
          fontFamily: 'Space Grotesk',
          fontWeight: 700,
          fontSize: (isTall ? 64 : 54) * s,
          lineHeight: 1.08,
          letterSpacing: '-0.03em',
          color: '#F8FAFC',
        },
      }, copy.title),
      h('div', {
        style: {
          fontFamily: 'Instrument Sans',
          fontWeight: 600,
          fontSize: (isTall ? 30 : 26) * s,
          lineHeight: 1.38,
          color: '#94A3B8',
        },
      }, copy.sub)
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          width: isTablet ? `${Math.round(1040 * s)}px` : '100%',
          alignSelf: 'center',
          padding: `${34 * s}px`,
          borderRadius: 34 * s,
          background: '#101520',
          border: '2px solid rgba(255,255,255,0.14)',
          boxShadow: '0 30px 80px rgba(0,0,0,0.55)',
        },
      },
      bodyNode
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontFamily: 'JetBrains Mono',
          fontWeight: 700,
          fontSize: 18 * s,
          color: '#64748B',
        },
      },
      h('span', null, 'GIBOL v4.0 FLOODLIGHT ARENA'),
      h('span', { style: { color: '#10B981' } }, '100% FREE SOCIAL PLAY')
    )
  );
}

function buildFeatureGraphic() {
  return h(
    'div',
    {
      style: {
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '44px 52px',
        backgroundColor: '#07090E',
        backgroundImage:
          'radial-gradient(circle at 18% 20%, rgba(255,82,56,0.32) 0%, rgba(7,9,14,0) 52%), radial-gradient(circle at 86% 80%, rgba(16,185,129,0.22) 0%, rgba(7,9,14,0) 50%)',
        color: '#F8FAFC',
        boxSizing: 'border-box',
      },
    },
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: 16, width: 520 } },
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 16 } },
        h('img', { src: ICON_DATA_URI, width: 68, height: 68, style: { borderRadius: 16 } }),
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
          h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 32, color: '#F8FAFC' } }, 'Gibol'),
          h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 13, color: '#FF5238' } }, 'TRIO HARI INI  |  KLUB SUPORTER  |  GRUP WA')
        )
      ),
      h('div', {
        style: {
          fontFamily: 'Space Grotesk',
          fontWeight: 700,
          fontSize: 42,
          lineHeight: 1.1,
          letterSpacing: '-0.03em',
        },
      }, 'Tebak Skor, Klub Suporter & Bagan Grup WA'),
      h('div', {
        style: {
          fontFamily: 'Instrument Sans',
          fontWeight: 600,
          fontSize: 19,
          lineHeight: 1.4,
          color: '#94A3B8',
        },
      }, 'Trio Hari Ini 15 detik, 12 Klub Suporter, Perisai Streak, Studio Bagan & Kartu 9:16.'),
      h(
        'div',
        { style: { display: 'flex', gap: 10, marginTop: 4 } },
        ['SUPER LEAGUE', 'UCL & EPL', 'M8 & BWF', 'NBA & AFL'].map((chip) =>
          h('span', {
            key: chip,
            style: {
              padding: '6px 12px',
              borderRadius: 999,
              background: '#182032',
              border: '1px solid rgba(255,255,255,0.14)',
              fontFamily: 'JetBrains Mono',
              fontWeight: 700,
              fontSize: 12,
              color: '#CBD5E1',
            },
          }, chip)
        )
      )
    ),
    h(
      'div',
      {
        style: {
          width: 372,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 20,
          borderRadius: 24,
          background: '#101520',
          border: '1.5px solid rgba(255,255,255,0.16)',
        },
      },
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 12, color: '#FACC15' } }, 'JAGOAN X2  |  MODE CEPAT'),
        h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 12, color: '#10B981' } }, '+10 PTS')
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 16px',
            borderRadius: 16,
            background: '#182032',
          },
        },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
          ShieldSvg({ primary: '#005BAC', secondary: '#FACC15', size: 32 }),
          h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 20 } }, 'PSB')
        ),
        h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 24, color: '#F8FAFC' } }, '2 : 1'),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
          h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 20 } }, 'PSJ'),
          ShieldSvg({ primary: '#E2231A', secondary: '#F97316', size: 32 })
        )
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderRadius: 16,
            background: '#182032',
          },
        },
        h('span', { style: { fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 16, color: '#CBD5E1' } }, 'M8 Grand Final'),
        h('span', { style: { fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 15, color: '#10B981' } }, 'ONIC 4 - 2 RRQ')
      ),
      h(
        'div',
        {
          style: {
            padding: '12px',
            borderRadius: 14,
            background: '#FF5238',
            color: '#FFFFFF',
            fontFamily: 'Space Grotesk',
            fontWeight: 700,
            fontSize: 16,
            display: 'flex',
            justifyContent: 'center',
          },
        },
        'gibol.co  |  Grup Kode: FGD88A'
      )
    )
  );
}

async function renderPng(element, width, height, outPath) {
  const svg = await satori(element, { width, height, fonts: FONTS });
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: width } });
  const png = resvg.render().asPng();
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, png);
  return png.byteLength;
}

const TARGETS = [
  { store: 'apple', width: 1290, height: 2796 },
  { store: 'apple-ipad', width: 2048, height: 2732 },
  { store: 'google', width: 1080, height: 1920 },
];

const SLOTS = [
  { slug: '1-arena', key: 's1', render: renderArenaBody },
  { slug: '2-bracket', key: 's2', render: renderBracketBody },
  { slug: '3-standings', key: 's3', render: renderStandingsBody },
  { slug: '4-grup', key: 's4', render: renderGrupBody },
  { slug: '5-scores', key: 's5', render: renderScoresBody },
];

async function main() {
  let written = 0;
  for (const target of TARGETS) {
    const s = Math.min(target.width / 1080, target.height / 1920);
    for (const lang of ['id', 'en']) {
      for (const slot of SLOTS) {
        const copy = COPY[lang][slot.key];
        const frame = buildPosterFrame({
          width: target.width,
          height: target.height,
          copy,
          bodyNode: slot.render(copy, s),
        });
        const outPath = resolve(OUT_ROOT, target.store, lang, `${slot.slug}.png`);
        await renderPng(frame, target.width, target.height, outPath);
        written += 1;
      }
    }
  }

  const fgPath = resolve(OUT_ROOT, 'google', 'feature-graphic.png');
  await renderPng(buildFeatureGraphic(), 1024, 500, fgPath);
  written += 1;

  console.log(`✓ Rendered ${written} store screenshot & feature graphic PNGs in ${OUT_ROOT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
