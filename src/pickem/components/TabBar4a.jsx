/**
 * TabBar4a — Unified 5-Destination Gibol v4 Navigation (1:1 Mobile & Desktop Parity).
 *
 *   1. Hari Ini / Today   (`/`)       — Trio Hari Ini, Gibol 6 & Matchday Picks
 *   2. Live               (`/skor`)   — 25s Live Scoreboard & Nobar Virtual Grup Table
 *   3. Turnamen / Studio  (`/arena`)  — Unified Playoff Bracket Studio & Club Table Predictors
 *   4. Grup               (`/grup`)   — Private WhatsApp Grups & Public Supporter Clans
 *   5. Peringkat / Rank   (`/papan`)  — Leaderboards, Streaks, Career Tiers & Rapor Pekan
 *
 * Also exports `<WebMasthead4a />` and `<CareerStatusChip4a />` for live header streak & XP display.
 */

import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Logo4a from './Logo4a.jsx';
import {
  IconMain,
  IconGrup,
  IconSkor,
  IconBracket,
  IconTrophy,
  IconShield,
  IconMoon,
  IconSun,
} from './icons4a.jsx';
import { listClans } from '../api.js';
import { getGuestCareer } from '../guestStore.js';
import { computeCareerTier } from '../career4a.js';
import { useApp } from '../../lib/AppContext.jsx';
import { useOptionalAuth } from '../../lib/AuthContext.jsx';
import { resolveTheme, toggleTheme } from '../../lib/theme4a.js';

function FlameGlyph({ size = 13 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M12.9 2.2c.4 3.1-1.2 5.2-2.8 6.9-1.8 1.9-3.1 3.7-3.1 6.1 0 3.5 2.7 6.3 6.2 6.3s6.3-2.8 6.3-6.5c0-3.5-2.1-6.5-4.3-8.6-.4 1.7-1.3 2.8-2.4 3.4.5-2.5.7-5.1.1-7.6z" />
    </svg>
  );
}

export function useCareerSnapshot(user) {
  const [career, setCareer] = useState(() => getGuestCareer());

  useEffect(() => {
    let cancelled = false;
    setCareer((prev) => ({ ...getGuestCareer(), ...(user ? prev : {}) }));
    if (user) {
      listClans().then((res) => {
        if (cancelled || !res?.my_career) return;
        setCareer((prev) => ({
          ...prev,
          daily_streak: res.my_career.daily_streak ?? prev.daily_streak ?? 0,
          streak_shields: res.my_career.streak_shields ?? prev.streak_shields ?? 0,
          career_xp: res.my_career.career_xp ?? prev.career_xp ?? 0,
          clan_slug: res.my_career.clan_slug ?? prev.clan_slug ?? null,
        }));
      });
    }
    const onCareerUpdate = (ev) => {
      if (!ev?.detail) return;
      setCareer((prev) => ({ ...prev, ...ev.detail }));
    };
    window.addEventListener('gibol:career-updated', onCareerUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener('gibol:career-updated', onCareerUpdate);
    };
  }, [user]);

  return career;
}

export function CareerStatusChip4a({ compact = false }) {
  const navigate = useNavigate();
  const { lang } = useApp();
  const auth = useOptionalAuth();
  const user = auth?.user || null;
  const career = useCareerSnapshot(user);
  const tier = computeCareerTier(career?.career_xp || 0);
  const streak = Number(career?.daily_streak) || 0;
  const shields = Number(career?.streak_shields) || 0;
  const tx = (en, id) => (lang === 'id' ? id : en);

  return (
    <button
      type="button"
      onClick={() => navigate('/papan')}
      title={tx(
        `Daily streak: ${streak}d · Shields: ${shields} · Rank: ${tier.current.label.en} (${tier.xp} XP)`,
        `Streak harian: ${streak} hari · Perisai: ${shields} · Kasta: ${tier.current.label.id} (${tier.xp} XP)`
      )}
      style={{
        appearance: 'none',
        border: '1px solid var(--g4-border)',
        background: 'var(--g4-surface)',
        color: 'var(--g4-text)',
        borderRadius: 999,
        padding: compact ? '5px 8px' : '6px 10px',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        cursor: 'pointer',
        font: '700 11px/1 var(--g4-font-mono)',
        whiteSpace: 'nowrap',
      }}
    >
      <span
        style={{
          color: streak > 0 ? 'var(--g4-scarlet-soft)' : 'var(--g4-muted)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 3,
        }}
      >
        <FlameGlyph size={12} />
        <span>{streak}</span>
      </span>
      {shields > 0 && (
        <span
          style={{
            color: '#10B981',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <IconShield size={11} />
          <span>{shields}</span>
        </span>
      )}
      {!compact && (
        <span
          style={{
            color: tier.current.color,
            borderLeft: '1px solid var(--g4-border)',
            paddingLeft: 6,
            fontFamily: 'var(--g4-font-ui)',
            fontWeight: 700,
          }}
        >
          {tier.current.label[lang] || tier.current.label.id}
        </span>
      )}
    </button>
  );
}

function buildNavItems(tx, grupTarget) {
  return [
    {
      key: 'main',
      Icon: IconMain,
      label: tx('Today', 'Hari Ini'),
      webLabel: tx('Today & Picks', 'Hari Ini'),
      to: '/',
      match: (p) => p === '/' || p === '/main' || p.startsWith('/pick/'),
    },
    {
      key: 'skor',
      Icon: IconSkor,
      label: tx('Live', 'Live'),
      webLabel: tx('Live Center', 'Skor Live'),
      to: '/skor',
      match: (p) => p.startsWith('/skor'),
    },
    {
      key: 'arena',
      Icon: IconBracket,
      label: tx('Brackets', 'Turnamen'),
      webLabel: tx('Brackets & Tables', 'Turnamen'),
      to: '/arena',
      match: (p) =>
        p.startsWith('/arena') ||
        p.startsWith('/bagan') ||
        p.startsWith('/simulasi') ||
        p.startsWith('/tools'),
    },
    {
      key: 'grup',
      Icon: IconGrup,
      label: tx('Grups', 'Grup'),
      webLabel: tx('Grups & Clans', 'Grup & Klub'),
      to: grupTarget,
      match: (p) =>
        p === '/grup' ||
        p.startsWith('/grup/') ||
        p.startsWith('/g/') ||
        p.startsWith('/p/') ||
        p.startsWith('/gugur/'),
    },
    {
      key: 'papan',
      Icon: IconTrophy,
      label: tx('Rank', 'Peringkat'),
      webLabel: tx('Leaderboards', 'Peringkat'),
      to: '/papan',
      match: (p) => p.startsWith('/papan') || p.startsWith('/profil'),
    },
  ];
}

export function WebMasthead4a({ grupCode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { lang, toggleLang, tzLabel, tzPref, cycleTzPref } = useApp();
  const auth = useOptionalAuth();
  const user = auth?.user || null;
  const tx = (en, id) => (lang === 'id' ? id : en);

  const [theme4a, setTheme4aState] = useState(() => resolveTheme());
  useEffect(() => {
    setTheme4aState(resolveTheme());
  }, [location?.pathname]);

  const isNight = theme4a === 'dark';
  const handleToggleTheme = () => {
    const next = toggleTheme();
    setTheme4aState(next);
  };

  const path = location?.pathname || '/';
  const grupTarget = grupCode ? `/grup/${grupCode}` : '/grup';
  const navItems = buildNavItems(tx, grupTarget);

  return (
    <div className="g4-web-masthead" role="banner">
      <div style={S.webInner}>
        <div style={S.webLeft}>
          <button
            type="button"
            onClick={() => navigate('/')}
            style={S.brandBtn}
            aria-label={tx('Gibol Home', 'Beranda Gibol')}
          >
            <Logo4a size={14} />
          </button>

          <nav aria-label={tx('Primary web navigation', 'Navigasi utama web')} style={S.webNav}>
            {navItems.map((item) => {
              const active = item.match(path);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.to)}
                  aria-current={active ? 'page' : undefined}
                  className="g4-nav-pill"
                  style={{
                    ...S.webNavLink,
                    ...(active ? S.webNavLinkActive : null),
                  }}
                >
                  {item.webLabel}
                </button>
              );
            })}
          </nav>
        </div>

        <div style={S.webRight}>
          <CareerStatusChip4a />
          <button
            type="button"
            onClick={cycleTzPref}
            title={tx(
              `Kickoff timezone: ${tzLabel} (${tzPref === 'auto' ? 'Auto' : tzPref})`,
              `Zona waktu: ${tzLabel} (${tzPref === 'auto' ? 'Otomatis' : tzPref})`
            )}
            style={S.monoPill}
          >
            {tzLabel}
          </button>
          <button
            type="button"
            onClick={toggleLang}
            aria-label={tx('Switch language', 'Ganti bahasa')}
            style={S.monoPill}
          >
            {lang === 'id' ? 'ID' : 'EN'}
          </button>
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={tx('Toggle theme', 'Ganti tema gelap/terang')}
            style={S.iconBtn}
          >
            {isNight ? <IconSun size={15} /> : <IconMoon size={15} />}
          </button>
          <button
            type="button"
            onClick={() => navigate('/grup/baru')}
            style={S.newGrupBtn}
          >
            + {tx('New Grup', 'Buat Grup')}
          </button>
          {user ? (
            <button
              type="button"
              onClick={() => navigate('/profil')}
              aria-label={tx('Your profile', 'Profilmu')}
              style={S.avatarBtn}
            >
              {(user.email || 'G').charAt(0).toUpperCase()}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate(`/masuk?next=${encodeURIComponent(path)}`)}
              style={S.signInBtn}
            >
              {tx('Sign in', 'Masuk')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TabBar4a({ active = '', grupCode, lang: propLang }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { lang: ctxLang } = useApp();
  const lang = propLang || ctxLang || 'id';
  const tx = (en, id) => (lang === 'id' ? id : en);
  const path = location?.pathname || '/';
  const grupTarget = grupCode ? `/grup/${grupCode}` : '/grup';
  const items = buildNavItems(tx, grupTarget);

  return (
    <>
      <WebMasthead4a grupCode={grupCode} />

      <nav
        className="g4-tabbar g4-mobile-bar"
        style={S.mobileBar}
        aria-label={tx('Mobile navigation', 'Navigasi utama')}
      >
        {items.map(({ key, Icon, label, to, match }) => {
          const on = active === key || match(path);
          return (
            <button
              key={key}
              type="button"
              aria-current={on ? 'page' : undefined}
              onClick={() => navigate(to)}
              style={{
                ...S.mobileTab,
                color: on ? 'var(--g4-accent)' : 'var(--g4-muted)',
              }}
            >
              {on && <span aria-hidden="true" style={S.activeTopIndicator} />}
              <Icon size={19} />
              <span style={{ ...S.mobileLabel, fontWeight: on ? 700 : 500 }}>{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}

const S = {
  webInner: {
    maxWidth: 1320,
    height: 62,
    margin: '0 auto',
    padding: '0 32px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    boxSizing: 'border-box',
  },
  webLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 18,
    minWidth: 0,
  },
  brandBtn: {
    appearance: 'none',
    border: 'none',
    background: 'transparent',
    padding: 0,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    flexShrink: 0,
  },
  webNav: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    overflowX: 'auto',
    scrollbarWidth: 'none',
  },
  webNavLink: {
    appearance: 'none',
    border: '1px solid transparent',
    background: 'transparent',
    color: 'var(--g4-text-muted)',
    font: '600 13px/1 var(--g4-font-ui)',
    padding: '8px 11px',
    borderRadius: 8,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  webNavLinkActive: {
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    fontWeight: 700,
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.06)',
    border: '1px solid var(--g4-border)',
  },
  webRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    flexShrink: 0,
  },
  monoPill: {
    appearance: 'none',
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    borderRadius: 8,
    padding: '6px 9px',
    font: '600 11px/1 var(--g4-font-mono)',
    letterSpacing: '0.03em',
    cursor: 'pointer',
  },
  iconBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    borderRadius: 8,
    width: 32,
    height: 32,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  newGrupBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    borderRadius: 9,
    padding: '8px 12px',
    font: '700 12px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  signInBtn: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-accent)',
    color: '#FFFFFF',
    borderRadius: 9,
    padding: '8px 13px',
    font: '700 12px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  avatarBtn: {
    appearance: 'none',
    border: '1.5px solid var(--g4-accent)',
    background: 'var(--g4-ink-block)',
    color: 'var(--g4-on-ink)',
    width: 32,
    height: 32,
    borderRadius: '50%',
    font: '700 12.5px/1 var(--g4-font-ui)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  mobileBar: {
    position: 'fixed',
    left: 0,
    right: 0,
    bottom: 0,
    margin: '0 auto',
    zIndex: 50,
    background: 'var(--g4-tabbar-bg)',
    backdropFilter: 'blur(18px) saturate(160%)',
    WebkitBackdropFilter: 'blur(18px) saturate(160%)',
    borderTop: '1px solid var(--g4-border)',
    display: 'flex',
    justifyContent: 'space-around',
    paddingTop: 6,
    paddingBottom: 'calc(7px + env(safe-area-inset-bottom, 0px))',
  },
  mobileTab: {
    position: 'relative',
    flex: 1,
    appearance: 'none',
    border: 'none',
    background: 'transparent',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 46,
    padding: '2px 2px',
    cursor: 'pointer',
  },
  activeTopIndicator: {
    position: 'absolute',
    top: -6,
    width: 22,
    height: 2.5,
    borderRadius: 2,
    background: 'var(--g4-accent)',
  },
  mobileLabel: {
    font: '500 10px/1.1 var(--g4-font-ui)',
    letterSpacing: '-0.01em',
    whiteSpace: 'nowrap',
  },
};
