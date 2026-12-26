/**
 * `/` & `/main` — Gibol v4.0 Play-First Home Arena.
 *
 * Designed for <3s time-to-first-pick, 6-12 min session depth, and daily retention:
 *   1. Compact Above-the-Fold Status Bar (Live Daily Streak, Streak Shield, Career Tier,
 *      Trio Quest progress, and Grup WA / Supporter Clan quick jump).
 *   2. Real-Time 25s Live Scoreboard Strip.
 *   3. Focused Slate Switcher:
 *      - `Trio Hari Ini` (3 cross-sport daily spotlight matches)
 *      - `Gibol 6` (6 marquee weekly matches + Golden Goal tiebreaker)
 *      - Active In-Season Competitions (`BRI Super League`, `Premier League`, `NBA`, `Champions League`)
 *      - Soonest upcoming Playoff Tentpole (`M8 Knockout`) + `All Brackets ->` (`/arena`)
 *   4. Smart Match Card Deck (`RapidPickDeck4a` + inline `MatchIntelDrawer4a`).
 *   5. Unified Bracket Studio, Club Table Predictors & Supporter Clan Rivalry cards.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listFixtures, listPredictions, listMyGrups, listClans } from './api.js';
import { listGuestPredictions, getGuestBracket } from './guestStore.js';
import {
  COMPETITIONS,
  getHomeCompetitions,
} from './competitions.js';
import {
  TABLE_PREDICTOR_ORDER,
  TABLE_PREDICTORS,
  loadGuestTableOrder,
} from './tablePredictor.js';
import { computeCareerTier } from './career4a.js';
import { skinForCompetition } from './sportSkins.js';
import { getTopology } from './playoffTopology.js';
import useLiveScoreboard from './useLiveScoreboard.js';
import Countdown4a from './components/Countdown4a.jsx';
import TabBar4a, { CareerStatusChip4a, useCareerSnapshot } from './components/TabBar4a.jsx';
import Logo4a from './components/Logo4a.jsx';
import KasFooter4a from './components/KasFooter4a.jsx';
import NicknameNudge4a from './components/NicknameNudge4a.jsx';
import RapidPickDeck4a from './components/RapidPickDeck4a.jsx';
import ClubShield4a, { dualClubMeshStyle } from './components/ClubShield4a.jsx';
import WhatsNewModal4a, { useWhatsNewAutoTrigger } from './components/WhatsNewModal4a.jsx';
import {
  IconChevronRight,
  IconMoon,
  IconSun,
  IconSpark,
  IconBracket,
  IconTrophy,
  IconCheck,
  IconShield,
  IconLiveDot,
  SportIcon,
} from './components/icons4a.jsx';
import { AuthProvider, useAuth } from '../lib/AuthContext.jsx';
import { useApp } from '../lib/AppContext.jsx';
import { resolveTheme, toggleTheme } from '../lib/theme4a.js';
import { formatMatchTime, formatShortDate } from '../lib/timezone.js';
import SEO from '../components/SEO.jsx';
import { avatarColor } from './avatar.js';

const SPOTLIGHT_BRACKETS = [
  'M8-KO-2027',
  'UCL-KO-2026-27',
  'ID-Masters-2027',
  'NBA-Playoffs-2027',
];

const MARQUEE_CLUBS = new Set([
  'PSB', 'PSJ', 'PSS', 'BOR', 'BLU', 'ARC',
  'ARS', 'LIV', 'MNC', 'MAN', 'CHE', 'TOT',
  'LAL', 'GSW', 'BOS', 'NYK', 'OKC', 'DEN',
  'RMA', 'BAR', 'PSG', 'MUN', 'INT',
]);

function scoreFixtureAppeal(f) {
  let score = 0;
  if (MARQUEE_CLUBS.has(f.home_team)) score += 3;
  if (MARQUEE_CLUBS.has(f.away_team)) score += 3;
  if (f.league === 'LIGA1-2026-27') score += 2;
  const hrsAway = (new Date(f.kickoff_at).getTime() - Date.now()) / 3_600_000;
  if (hrsAway > 0 && hrsAway <= 36) score += 4;
  else if (hrsAway > 36 && hrsAway <= 96) score += 2;
  return score;
}

export default function MainShell() {
  return (
    <AuthProvider>
      <MainShellInner />
    </AuthProvider>
  );
}

function MainShellInner() {
  const navigate = useNavigate();
  const arenaRef = useRef(null);
  const { lang, toggleLang, effectiveTimeZone, tzLabel, tzPref, cycleTzPref } = useApp();
  const { user } = useAuth();
  const tx = (en, id) => (lang === 'id' ? id : en);

  const [theme4a, setTheme4aState] = useState(() => resolveTheme());
  const isNight = theme4a === 'dark';
  const handleToggleTheme = () => setTheme4aState(toggleTheme());

  const career = useCareerSnapshot(user);
  const tier = useMemo(() => computeCareerTier(career?.career_xp || 0), [career?.career_xp]);

  const homeComps = useMemo(() => getHomeCompetitions(), []);
  const liveNowKeys = homeComps.liveNowKeys;
  const soonestTentpole = homeComps.upcomingKeys[0] || 'M8-KO-2027';

  // Default to 'TRIO' (Daily 3-Match Cross-Sport Quest) for instant daily variety above the fold!
  const [slateKey, setSlateKey] = useState('TRIO');
  const { games: liveGames, liveCount } = useLiveScoreboard({ enabled: true });

  const [poolByLeague, setPoolByLeague] = useState({});
  const [loadingPool, setLoadingPool] = useState(true);
  const [compFixtures, setCompFixtures] = useState([]);
  const [loadingComp, setLoadingComp] = useState(false);
  const [pickedIds, setPickedIds] = useState(() => new Set());
  const [grups, setGrups] = useState([]);
  const [topClans, setTopClans] = useState([]);

  const { open: whatsNewOpen, dismiss: dismissWhatsNew } = useWhatsNewAutoTrigger({
    hasSession: Boolean(user),
  });

  // Load active in-season upcoming fixtures in parallel so Trio Hari Ini & Gibol 6 render instantly
  useEffect(() => {
    let cancelled = false;
    setLoadingPool(true);
    const activeKeys = liveNowKeys.length
      ? liveNowKeys.slice(0, 4)
      : ['LIGA1-2026-27', 'EPL-2026-27', 'NBA-2026-27'];

    (async () => {
      const nowMs = Date.now();
      const responses = await Promise.all(
        activeKeys.map((lg) => listFixtures({ league: lg, status: 'scheduled', limit: 80 }))
      );
      if (cancelled) return;
      const nextPool = {};
      activeKeys.forEach((lg, idx) => {
        const open = (responses[idx]?.fixtures || [])
          .filter((f) => new Date(f.lock_at || f.kickoff_at).getTime() > nowMs)
          .sort((a, b) => new Date(a.kickoff_at) - new Date(b.kickoff_at));
        nextPool[lg] = open;
      });
      setPoolByLeague(nextPool);
      setLoadingPool(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [liveNowKeys]);

  // When a specific competition tab is selected (outside TRIO / GIBOL6), load its fixtures if not already in pool
  useEffect(() => {
    if (slateKey === 'TRIO' || slateKey === 'GIBOL6') return undefined;
    if (poolByLeague[slateKey]) {
      setCompFixtures(poolByLeague[slateKey]);
      return undefined;
    }
    let cancelled = false;
    setLoadingComp(true);
    (async () => {
      const nowMs = Date.now();
      const res = await listFixtures({ league: slateKey, status: 'scheduled', limit: 120 });
      if (cancelled) return;
      const open = (res?.fixtures || [])
        .filter((f) => new Date(f.lock_at || f.kickoff_at).getTime() > nowMs)
        .sort((a, b) => new Date(a.kickoff_at) - new Date(b.kickoff_at));
      setCompFixtures(open);
      setLoadingComp(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [slateKey, poolByLeague]);

  // Load picked IDs across active leagues for progress rings
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (user) {
        const activeKeys = liveNowKeys.length
          ? liveNowKeys.slice(0, 4)
          : ['LIGA1-2026-27', 'EPL-2026-27', 'NBA-2026-27'];
        const responses = await Promise.all(
          activeKeys.map((lg) => listPredictions({ competition: lg, limit: 250 }))
        );
        if (cancelled) return;
        setPickedIds(new Set(responses.flatMap((r) => (r?.predictions || []).map((p) => p.fixture_id))));
      } else {
        setPickedIds(new Set(listGuestPredictions().map((p) => p.fixture_id)));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, liveNowKeys]);

  // Load user's Grups + Top Supporter Clans
  useEffect(() => {
    let cancelled = false;
    listClans().then((res) => {
      if (!cancelled && res?.ok) setTopClans((res.clans || []).slice(0, 4));
    });
    if (user) {
      listMyGrups().then((res) => {
        if (!cancelled && res?.ok) setGrups(res.grups || []);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Build Trio Hari Ini (1 top match from up to 3 distinct active competitions, topped up to 3)
  const trioFixtures = useMemo(() => {
    const out = [];
    const usedIds = new Set();
    const order = ['LIGA1-2026-27', 'EPL-2026-27', 'NBA-2026-27', 'UCL-LEAGUE-2026-27'];
    for (const lg of order) {
      const list = poolByLeague[lg] || [];
      if (!list.length) continue;
      const best = [...list.slice(0, 8)].sort((a, b) => scoreFixtureAppeal(b) - scoreFixtureAppeal(a))[0];
      if (best && !usedIds.has(best.id)) {
        out.push(best);
        usedIds.add(best.id);
      }
      if (out.length === 3) break;
    }
    if (out.length < 3) {
      const all = Object.values(poolByLeague)
        .flat()
        .filter((f) => !usedIds.has(f.id))
        .sort((a, b) => scoreFixtureAppeal(b) - scoreFixtureAppeal(a));
      for (const f of all) {
        out.push(f);
        if (out.length === 3) break;
      }
    }
    return out.sort((a, b) => new Date(a.kickoff_at) - new Date(b.kickoff_at));
  }, [poolByLeague]);

  // Build Gibol 6 (6 marquee matches of the week across football & basketball)
  const gibol6Fixtures = useMemo(() => {
    const candidates = [];
    for (const lg of ['LIGA1-2026-27', 'EPL-2026-27', 'UCL-LEAGUE-2026-27', 'NBA-2026-27']) {
      candidates.push(...(poolByLeague[lg] || []).slice(0, 6));
    }
    return candidates
      .sort((a, b) => scoreFixtureAppeal(b) - scoreFixtureAppeal(a))
      .slice(0, 6)
      .sort((a, b) => new Date(a.kickoff_at) - new Date(b.kickoff_at));
  }, [poolByLeague]);

  const trioDoneCount = useMemo(
    () => trioFixtures.filter((f) => pickedIds.has(f.id)).length,
    [trioFixtures, pickedIds]
  );

  const gibol6DoneCount = useMemo(
    () => gibol6Fixtures.filter((f) => pickedIds.has(f.id)).length,
    [gibol6Fixtures, pickedIds]
  );

  const activeCompetition = slateKey !== 'TRIO' && slateKey !== 'GIBOL6' ? COMPETITIONS[slateKey] : null;
  const activeTopology = slateKey !== 'TRIO' && slateKey !== 'GIBOL6' ? getTopology(slateKey) : null;
  const activeSkin = useMemo(
    () =>
      activeCompetition
        ? skinForCompetition(slateKey, activeCompetition)
        : skinForCompetition('LIGA1-2026-27', COMPETITIONS['LIGA1-2026-27']),
    [slateKey, activeCompetition]
  );

  const activeDeckFixtures = useMemo(() => {
    if (slateKey === 'TRIO') return trioFixtures;
    if (slateKey === 'GIBOL6') return gibol6Fixtures;
    const list = poolByLeague[slateKey] || compFixtures || [];
    const nextMd = list[0]?.matchday;
    const sameRound = nextMd != null ? list.filter((f) => f.matchday === nextMd) : list;
    return (sameRound.length ? sameRound : list).slice(0, 10);
  }, [slateKey, trioFixtures, gibol6Fixtures, poolByLeague, compFixtures]);

  const isDeckLoading =
    slateKey === 'TRIO' || slateKey === 'GIBOL6'
      ? loadingPool
      : poolByLeague[slateKey]
      ? false
      : loadingComp;

  const primaryGrup = grups[0] || null;
  const myClan = useMemo(
    () => topClans.find((c) => c.slug === career?.clan_slug) || null,
    [topClans, career?.clan_slug]
  );
  const tickerGames = useMemo(() => liveGames.slice(0, 8), [liveGames]);
  const isReturningPlayer = Boolean(user || pickedIds.size > 0 || (career?.daily_streak || 0) > 0);

  function goPick(f) {
    navigate(`/pick/${f.id}?league=${encodeURIComponent(f.league || slateKey)}`);
  }

  return (
    <div className="g4-shell g4-web-wide" style={S.shell}>
      <SEO
        title={tx(
          'Gibol: Social Sports Predictions, Brackets & Supporter Clans',
          'Gibol: Tebak Skor Hari Ini, Studio Bagan & Klub Suporter'
        )}
        description={tx(
          'Play Trio Hari Ini and Gibol 6 in 15 seconds, check inline form & consensus, build playoff brackets, and compete with your WhatsApp grup or Supporter Clan. 100% free.',
          'Mainkan Trio Hari Ini dan Gibol 6 dalam 15 detik, intip statistik & suara publik, rakit bagan playoff, dan adu akurasi bareng Grup WA atau Klub Suporter. 100% gratis.'
        )}
      />

      {/* Mobile-only sticky header with Live Streak Chip */}
      <header className="g4-mobile-only-header" style={S.mobileHeader}>
        <Logo4a size={13} />
        <div style={S.headerRight}>
          <CareerStatusChip4a compact />
          <button
            type="button"
            onClick={cycleTzPref}
            title={tx(
              `Kickoff timezone: ${tzLabel} (${tzPref === 'auto' ? 'Auto' : tzPref})`,
              `Zona waktu: ${tzLabel} (${tzPref === 'auto' ? 'Otomatis' : tzPref})`
            )}
            style={S.ctrlPill}
          >
            {tzLabel}
          </button>
          <button type="button" onClick={toggleLang} style={S.ctrlPill}>
            {lang === 'id' ? 'ID' : 'EN'}
          </button>
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={tx('Toggle dark mode', 'Ganti mode gelap/terang')}
            style={S.iconPill}
          >
            {isNight ? <IconSun size={14} /> : <IconMoon size={14} />}
          </button>
          {user ? (
            <button
              type="button"
              onClick={() => navigate('/profil')}
              aria-label={tx('Your profile', 'Profilmu')}
              style={S.avatar}
            >
              {(user.email || 'G').charAt(0).toUpperCase()}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/masuk?next=/')}
              style={S.loginPill}
            >
              {tx('Sign in', 'Masuk')}
            </button>
          )}
        </div>
      </header>

      <div className="g4-body" style={S.body}>
        {/* 1. COMPACT PLAY-FIRST COMMAND STRIP (Keeps Match #1 Above the Fold!) */}
        <section style={S.commandStrip} aria-label={tx('Player command bar', 'Status arena kamu')}>
          <div style={S.commandLeft}>
            {isReturningPlayer ? (
              <>
                <div style={S.statusRow}>
                  <span style={{ ...S.tierBadge, color: tier.current.color, borderColor: `${tier.current.color}55` }}>
                    {tier.current.label[lang] || tier.current.label.id} · {tier.xp} XP
                  </span>
                  <span style={S.questBadge}>
                    <IconCheck size={12} style={{ color: trioDoneCount >= 3 ? '#10B981' : 'var(--g4-scarlet-soft)' }} />
                    {tx(`Daily Trio: ${trioDoneCount}/3`, `Trio Hari Ini: ${trioDoneCount}/3`)}
                  </span>
                  {(career?.streak_shields || 0) > 0 && (
                    <span style={S.shieldBadge}>
                      <IconShield size={12} />
                      {tx(`${career.streak_shields} Streak Shield`, `${career.streak_shields} Perisai Streak`)}
                    </span>
                  )}
                </div>
                <div style={S.commandHeadline}>
                  {trioDoneCount >= 3
                    ? tx('Daily Trio complete! Try Gibol 6 or drop a matchday hot take below.', 'Trio Hari Ini tuntas! Lanjut kunci Gibol 6 atau intip Suara Publik di bawah.')
                    : tx('Lock your Daily Trio below to advance your streak & earn a Streak Shield at 5 days.', 'Kunci 3 laga pilihan hari ini di bawah untuk jaga streak & raih Perisai Streak tiap 5 hari.')}
                </div>
              </>
            ) : (
              <>
                <div style={S.brandKicker}>
                  <IconLiveDot size={7} style={{ color: 'var(--g4-scarlet-soft)' }} />
                  <span>
                    {tx('FREE SOCIAL SPORTS PICK’EM · ZERO ACCOUNT WALL', 'TEBAK SKOR & BAGAN OLAHRAGA GRATIS · LANGSUNG MAIN')}
                  </span>
                </div>
                <h1 style={S.compactWelcomeTitle}>
                  {tx('Call Today’s Scores in 15 Seconds. Rule Your Grup.', 'Tebak Skor Hari Ini 15 Detik. Rajai Grup WA & Suporter.')}
                </h1>
              </>
            )}
          </div>

          <div style={S.commandRight}>
            {primaryGrup ? (
              <button
                type="button"
                onClick={() => navigate(`/grup/${primaryGrup.invite_code}`)}
                style={S.grupQuickPill}
              >
                <span style={{ ...S.miniAvatar, background: avatarColor(primaryGrup.id || primaryGrup.name) }}>
                  {(primaryGrup.name || 'G').charAt(0).toUpperCase()}
                </span>
                <span style={{ textAlign: 'left', minWidth: 0 }}>
                  <span style={S.quickPillLabel}>{primaryGrup.name}</span>
                  <span style={S.quickPillSub}>
                    {primaryGrup.my_rank ? `#${primaryGrup.my_rank}` : tx('Open Grup', 'Buka Grup')}
                  </span>
                </span>
                <IconChevronRight size={14} />
              </button>
            ) : (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => navigate('/grup')}
                  style={S.clanQuickBtn}
                >
                  <IconShield size={13} style={{ color: '#38BDF8' }} />
                  <span>
                    {myClan
                      ? myClan.name
                      : tx('Join Supporter Clan', 'Pilih Klub Suporter')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/grup/baru')}
                  style={S.newGrupQuickBtn}
                >
                  + {tx('WA Grup', 'Grup WA')}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 2. REAL-TIME 25s LIVE & TODAY SCOREBOARD STRIP */}
        {tickerGames.length > 0 && (
          <section aria-label={tx('Live scoreboard', 'Papan skor live')}>
            <div style={S.ribbonBar}>
              <span style={S.monoEyebrow}>
                <IconLiveDot size={7} style={{ color: liveCount > 0 ? '#10B981' : 'var(--g4-scarlet-soft)' }} />
                {liveCount > 0
                  ? tx(`LIVE NOW · ${liveCount} IN PLAY (25s AUTO-SYNC)`, `SEDANG BERMAIN · ${liveCount} LAGA LIVE (25d)`)
                  : tx('LIVE FEED & TODAY SCHEDULE', 'UMPAN SKOR & JADWAL HARI INI')}
              </span>
              <Link to="/skor" style={S.subtleLink}>
                {tx('Nobar Live Center →', 'Pusat Skor & Nobar Live →')}
              </Link>
            </div>

            <div style={S.tickerStrip}>
              {tickerGames.map((g) => {
                const isLive = g.state === 'live';
                const isFinal = g.state === 'final';
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => navigate('/skor')}
                    style={{
                      ...S.tickerCard,
                      borderLeft: isLive ? '3px solid #10B981' : '1px solid var(--g4-border)',
                    }}
                  >
                    <div style={S.tickerMeta}>
                      <span style={S.tickerComp}>{g.leagueShort}</span>
                      <span
                        style={{
                          ...S.tickerStatus,
                          color: isLive ? '#10B981' : isFinal ? 'var(--g4-muted)' : 'var(--g4-scarlet-soft)',
                        }}
                      >
                        {isLive
                          ? `● ${g.clockLabel}`
                          : isFinal
                          ? 'FT'
                          : formatMatchTime(g.kickoffAt, lang, effectiveTimeZone)}
                      </span>
                    </div>
                    <div style={S.tickerTeamsRow}>
                      <div style={S.tickerTeamLine}>
                        <ClubShield4a name={g.homeName} code={g.homeCode} size={16} />
                        <span style={S.tickerTeamCode}>{g.homeCode}</span>
                        <span style={S.tickerScore}>{g.homeScore ?? '–'}</span>
                      </div>
                      <div style={S.tickerTeamLine}>
                        <ClubShield4a name={g.awayName} code={g.awayCode} size={16} />
                        <span style={S.tickerTeamCode}>{g.awayCode}</span>
                        <span style={S.tickerScore}>{g.awayScore ?? '–'}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {user && (
          <NicknameNudge4a user={user} competitionKey={liveNowKeys[0] || 'LIGA1-2026-27'} lang={lang} />
        )}

        {/* 3. FOCUSED SLATE & IN-SEASON COMPETITION ARENA */}
        <section ref={arenaRef} id="matchday-arena" aria-label={tx('Today matchday slates', 'Arena tebak skor hari ini')}>
          <div style={S.tentpoleRibbon} role="tablist">
            {/* Tab A: Trio Hari Ini (Daily 3-Match Habit Loop) */}
            <button
              type="button"
              role="tab"
              aria-selected={slateKey === 'TRIO'}
              onClick={() => setSlateKey('TRIO')}
              style={{
                ...S.tentpoleTab,
                ...(slateKey === 'TRIO' ? S.tentpoleTabOn : null),
              }}
            >
              <IconSpark size={14} style={{ color: 'var(--g4-scarlet-soft)' }} />
              <span>{tx('Daily Trio', 'Trio Hari Ini')}</span>
              <span style={S.countChip}>{trioDoneCount}/3</span>
            </button>

            {/* Tab B: Gibol 6 (Weekly 6-Match Headline Slate + Golden Goal) */}
            <button
              type="button"
              role="tab"
              aria-selected={slateKey === 'GIBOL6'}
              onClick={() => setSlateKey('GIBOL6')}
              style={{
                ...S.tentpoleTab,
                ...(slateKey === 'GIBOL6' ? S.tentpoleTabOn : null),
              }}
            >
              <IconTrophy size={14} style={{ color: 'var(--g4-gold)' }} />
              <span>Gibol 6</span>
              <span style={S.goldChip}>{gibol6DoneCount}/6</span>
            </button>

            {/* Active In-Season Competitions Only (Max 4, zero 9-month clutter!) */}
            {liveNowKeys.slice(0, 4).map((k) => {
              const c = COMPETITIONS[k];
              if (!c) return null;
              const active = slateKey === k;
              const cSkin = skinForCompetition(k, c);
              return (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSlateKey(k)}
                  style={{
                    ...S.tentpoleTab,
                    ...(active ? S.tentpoleTabOn : null),
                  }}
                >
                  <span style={{ color: active ? 'var(--g4-scarlet-soft)' : cSkin.accentHex, display: 'inline-flex' }}>
                    <SportIcon sport={cSkin.key} size={14} />
                  </span>
                  <span>{lang === 'id' ? c.labelI18n.id : c.labelI18n.en}</span>
                </button>
              );
            })}

            {/* Soonest Upcoming Playoff Tentpole */}
            {COMPETITIONS[soonestTentpole] && (
              <button
                type="button"
                role="tab"
                aria-selected={slateKey === soonestTentpole}
                onClick={() => setSlateKey(soonestTentpole)}
                style={{
                  ...S.tentpoleTab,
                  ...(slateKey === soonestTentpole ? S.tentpoleTabOn : null),
                }}
              >
                <IconBracket size={13} style={{ color: '#38BDF8' }} />
                <span>
                  {lang === 'id'
                    ? COMPETITIONS[soonestTentpole].labelI18n.id
                    : COMPETITIONS[soonestTentpole].labelI18n.en}
                </span>
                <span style={S.tentpoleDate}>
                  {formatShortDate(COMPETITIONS[soonestTentpole].openAt, lang, { day: 'numeric', month: 'short' }, effectiveTimeZone)}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/arena')}
              style={S.moreTournamentsBtn}
            >
              {tx('All Brackets & Tables →', 'Semua Turnamen →')}
            </button>
          </div>

          {/* Interactive Match Deck or Upcoming Bracket Card */}
          <div style={{ marginTop: 12 }}>
            {isDeckLoading ? (
              <div style={S.heroStage}>
                <p style={S.muted}>{tx('Loading matchday slate…', 'Memuat daftar pertandingan…')}</p>
              </div>
            ) : activeDeckFixtures.length > 0 ? (
              <div style={S.liveDeckContainer}>
                <div style={S.deckHeaderRow}>
                  <div>
                    <div style={S.deckEyebrowRow}>
                      <span style={{ ...S.stageTag, color: slateKey === 'GIBOL6' ? 'var(--g4-gold)' : '#10B981' }}>
                        {slateKey === 'TRIO'
                          ? tx('DAILY QUEST · 3 SPOTLIGHT MATCHES', 'MISI HARIAN · 3 LAGA PILIHAN LINTAS CABANG')
                          : slateKey === 'GIBOL6'
                          ? tx('WEEKLY HEADLINE SLATE · GOLDEN GOAL TIEBREAKER', '6 LAGA UTAMA PEKAN INI · PEMBEDA MENIT GOL PERTAMA')
                          : `${tx('ACTIVE MATCHDAY', 'PEKAN AKTIF')} · ${(lang === 'id' ? activeCompetition?.labelI18n?.id : activeCompetition?.labelI18n?.en || slateKey).toUpperCase()}`}
                      </span>
                      {activeDeckFixtures[0]?.lock_at && (
                        <Countdown4a lockAt={activeDeckFixtures[0].lock_at} style={S.countdownChip} lang={lang} />
                      )}
                    </div>
                    <h2 style={S.deckTitle}>
                      {slateKey === 'TRIO'
                        ? tx('Trio Hari Ini: Lock 3 Quick Calls & Extend Your Streak', 'Trio Hari Ini: Kunci 3 Laga Utama & Jaga Api Streak')
                        : slateKey === 'GIBOL6'
                        ? tx('Gibol 6: Call All 6 Big Clashes + Golden Goal Minute', 'Gibol 6: Tebak 6 Partai Besar + Menit Gol Pembuka')
                        : tx(
                            `${lang === 'id' ? activeCompetition?.labelI18n?.id : activeCompetition?.labelI18n?.en} Matchday Picks`,
                            `Tebak Skor ${lang === 'id' ? activeCompetition?.labelI18n?.id : activeCompetition?.labelI18n?.en}`
                          )}
                    </h2>
                  </div>

                  <Link to="/aturan" style={S.rulesMiniLink}>
                    {tx('Exact +5 · Star x2 · Upset x1.5 →', 'Tepat +5 · Jagoan x2 · Kejutan x1.5 →')}
                  </Link>
                </div>

                <RapidPickDeck4a
                  fixtures={activeDeckFixtures}
                  competitionKey={slateKey === 'TRIO' || slateKey === 'GIBOL6' ? activeDeckFixtures[0]?.league : slateKey}
                  skin={activeSkin}
                  user={user}
                  lang={lang}
                  effectiveTimeZone={effectiveTimeZone}
                  showLeagueBadge={slateKey === 'TRIO' || slateKey === 'GIBOL6'}
                  autoExpandFirst={slateKey === 'TRIO' || slateKey === 'GIBOL6'}
                  onOpenDetail={goPick}
                  onSaved={(ids) => {
                    setPickedIds((prev) => {
                      const next = new Set(prev);
                      for (const id of ids || []) next.add(id);
                      return next;
                    });
                  }}
                />
              </div>
            ) : activeTopology ? (
              <div style={S.heroStage}>
                <div style={S.deckEyebrowRow}>
                  <span style={{ ...S.stageTag, color: activeSkin.accentHex }}>
                    <SportIcon sport={activeSkin.key} size={14} />
                    {tx('PLAYOFF BRACKET STUDIO OPEN', 'STUDIO BAGAN PLAYOFF DIBUKA')}
                  </span>
                  {activeTopology.lockAt && (
                    <Countdown4a lockAt={activeTopology.lockAt} style={S.countdownChip} lang={lang} />
                  )}
                </div>
                <h2 style={S.heroHeadline}>
                  {lang === 'id' ? activeCompetition?.labelLongI18n?.id : activeCompetition?.labelLongI18n?.en}
                </h2>
                <p style={S.heroSub}>
                  {tx(
                    'Draft your full knockout path in 30 seconds, test upset scenarios, and lock your official entry on one screen.',
                    'Rakit jalur juara dalam 30 detik, uji skenario kejutan, dan kunci resmi di satu halaman Studio Bagan.'
                  )}
                </p>
                <div style={S.heroActions}>
                  <button
                    type="button"
                    onClick={() => navigate(`/bagan/${encodeURIComponent(slateKey)}`)}
                    style={S.primaryBtn}
                  >
                    <IconBracket size={15} />
                    <span>{tx('Open Unified Bracket Studio →', 'Buka Studio Bagan →')}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* 4. SUPPORTER CLAN WARS ("PERANG SUPORTER") — Instant Solo-Player Community */}
        {topClans.length > 0 && (
          <section aria-label={tx('Supporter Clan Rivalry', 'Perang Klub Suporter')}>
            <div style={S.sectionHead}>
              <div>
                <h2 style={S.sectionTitle}>
                  {tx('Supporter Clan Standings (Perang Suporter)', 'Klasemen Klub Suporter Pekan Ini')}
                </h2>
                <p style={S.sectionSub}>
                  {tx(
                    'Every exact score powers your fanbase. Pick your club crest and climb even before inviting a private WA grup.',
                    'Setiap tebakan tepat menyumbang poin untuk basis suportermu. Bela klub kebanggaanmu sejak hari pertama!'
                  )}
                </p>
              </div>
              <button type="button" onClick={() => navigate('/grup')} style={S.sectionLinkBtn}>
                {tx('All 12 Clans & WA Grups →', 'Semua 12 Klub & Grup WA →')}
              </button>
            </div>

            <div className="g4-bento-4">
              {topClans.map((clan, idx) => {
                const isMine = career?.clan_slug === clan.slug;
                return (
                  <button
                    key={clan.slug}
                    type="button"
                    onClick={() => navigate('/grup')}
                    className="g4-interactive-card"
                    style={{
                      ...S.clanCard,
                      borderTop: `3px solid ${clan.accent_color}`,
                      ...(isMine ? { borderColor: clan.accent_color } : null),
                    }}
                  >
                    <div style={S.bentoTopMeta}>
                      <span style={{ ...S.monoRegion, color: clan.accent_color }}>
                        #{idx + 1} · {clan.region}
                      </span>
                      <span style={S.monoClubs}>
                        {clan.weekly_points} {tx('PTS', 'POIN')}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <ClubShield4a name={clan.name} code={clan.club_code} accent={clan.accent_color} size={26} />
                      <div style={{ minWidth: 0, textAlign: 'left' }}>
                        <div style={S.bentoTitle}>{clan.name}</div>
                        <div style={S.clanMotto}>{lang === 'id' ? clan.motto_id : clan.motto_en}</div>
                      </div>
                    </div>
                    <div style={S.bentoFooter}>
                      <span style={S.bentoMutedHint}>
                        {clan.member_count} {tx('supporters', 'suporter')}
                      </span>
                      <span style={{ ...S.bentoAction, color: isMine ? '#10B981' : 'var(--g4-accent)' }}>
                        {isMine ? tx('Your Clan ✓', 'Klubmu ✓') : tx('Represent →', 'Bela Klub →')}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. TOURNAMENT BRACKET STUDIO & CLUB TABLE PREDICTORS */}
        <section aria-label={tx('Tournament brackets and club tables', 'Studio bagan dan prediksi klasemen')}>
          <div style={S.sectionHead}>
            <div>
              <h2 style={S.sectionTitle}>
                {tx('Playoff Bracket Studio & Season Club Tables', 'Studio Bagan Playoff & Prediksi Klasemen Musim')}
              </h2>
              <p style={S.sectionSub}>
                {tx(
                  'Map knockout trees in 30 seconds or drag clubs from #1 champion to relegation with 9:16 Story export.',
                  'Rakit pohon bagan gugur 30 detik atau urutkan klub #1 juara sampai zona bawah lengkap dengan kartu Story 9:16.'
                )}
              </p>
            </div>
            <button type="button" onClick={() => navigate('/arena')} style={S.sectionLinkBtn}>
              {tx('Open full studio →', 'Buka studio lengkap →')}
            </button>
          </div>

          <div className="g4-bento-4">
            {SPOTLIGHT_BRACKETS.map((compKey) => {
              const c = COMPETITIONS[compKey];
              const topo = getTopology(compKey);
              if (!c || !topo) return null;
              const cSkin = skinForCompetition(compKey, c);
              const hasDraft = Boolean(getGuestBracket(compKey, 'full')?.slots?.length);
              return (
                <button
                  key={compKey}
                  type="button"
                  onClick={() => navigate(`/bagan/${encodeURIComponent(compKey)}`)}
                  className="g4-interactive-card"
                  style={S.bentoSimCard}
                >
                  <div style={S.simIconRow}>
                    <span
                      style={{
                        ...S.sportBadgeBox,
                        color: cSkin.accentHex,
                        background: `${cSkin.accentHex}16`,
                      }}
                    >
                      <SportIcon sport={cSkin.key} size={17} />
                    </span>
                    <span style={S.monoClubs}>
                      {formatShortDate(c.openAt, lang, { day: 'numeric', month: 'short' }, effectiveTimeZone)}
                    </span>
                  </div>
                  <div style={S.bentoSimTitle}>
                    {lang === 'id' ? c.labelLongI18n?.id || c.labelI18n.id : c.labelLongI18n?.en || c.labelI18n.en}
                  </div>
                  <div style={S.bentoFooter}>
                    <span style={S.bentoMutedHint}>
                      {hasDraft ? tx('Draft saved', 'Draf tersimpan') : cSkin.label}
                    </span>
                    <span style={S.bentoAction}>{tx('Open Bracket →', 'Rakit Bagan →')}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="g4-bento-4" style={{ marginTop: 12 }}>
            {TABLE_PREDICTOR_ORDER.map((slug) => {
              const p = TABLE_PREDICTORS[slug];
              const saved = loadGuestTableOrder(slug);
              const clubsByCode = Object.fromEntries(p.clubs.map((c) => [c.code, c]));
              const previewCodes = (saved && saved.length >= 3 ? saved : p.clubs.map((c) => c.code)).slice(0, 3);
              return (
                <button
                  key={slug}
                  type="button"
                  onClick={() => navigate(`/arena/${slug}`)}
                  className="g4-interactive-card"
                  style={{ ...S.bentoTableCard, borderTop: `3px solid ${p.accent}` }}
                >
                  <div style={S.bentoTopMeta}>
                    <span style={{ ...S.monoRegion, color: isNight && p.slug === 'premier-league' ? '#C084FC' : p.accent }}>
                      {p.region} · {p.season}
                    </span>
                    <span style={S.monoClubs}>
                      {tx(`${p.clubs.length} CLUBS`, `${p.clubs.length} KLUB`)}
                    </span>
                  </div>
                  <div style={S.bentoTitle}>{p.title[lang] || p.title.id}</div>
                  <div style={S.miniTable}>
                    {previewCodes.map((code, idx) => {
                      const club = clubsByCode[code];
                      return (
                        <div key={code} style={S.miniTableRow}>
                          <span style={{ ...S.miniRank, ...(idx === 0 ? { color: 'var(--g4-win)', fontWeight: 700 } : null) }}>
                            0{idx + 1}
                          </span>
                          <ClubShield4a name={club?.name || code} code={code} accent={club?.accent} size={17} />
                          <span style={S.miniClubName}>{club?.name || code}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div style={S.bentoFooter}>
                    <span style={S.bentoMutedHint}>
                      {saved?.length ? tx('Draft saved', 'Tersimpan') : tx('Zero login', 'Tanpa daftar')}
                    </span>
                    <span style={S.bentoAction}>{tx('Rank clubs →', 'Susun →')}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <KasFooter4a lang={lang} />
      </div>

      <WhatsNewModal4a open={whatsNewOpen} onClose={dismissWhatsNew} lang={lang} />
      <TabBar4a active="main" grupCode={primaryGrup?.invite_code} lang={lang} />
    </div>
  );
}

const S = {
  shell: {
    minHeight: '100dvh',
    background: 'var(--g4-bg)',
    color: 'var(--g4-text)',
    fontFamily: 'var(--g4-font-ui)',
    maxWidth: 480,
    margin: '0 auto',
    paddingBottom: 92,
    boxSizing: 'border-box',
  },
  mobileHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: '10px var(--g4-gutter)',
    borderBottom: '1px solid var(--g4-border)',
    background: 'var(--g4-header-glass)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
    position: 'sticky',
    top: 0,
    zIndex: 45,
  },
  headerRight: { display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 },
  ctrlPill: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    borderRadius: 7,
    padding: '5px 7px',
    font: '600 10px/1 var(--g4-font-mono)',
    cursor: 'pointer',
  },
  iconPill: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    borderRadius: 7,
    width: 27,
    height: 27,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    cursor: 'pointer',
  },
  loginPill: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-scarlet)',
    color: '#FFFFFF',
    borderRadius: 7,
    padding: '6px 10px',
    font: '700 11px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  avatar: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    width: 28,
    height: 28,
    borderRadius: '50%',
    background: 'var(--g4-ink-block)',
    color: 'var(--g4-on-ink)',
    font: '700 11px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  body: {
    padding: '12px var(--g4-gutter) 0',
    display: 'flex',
    flexDirection: 'column',
    gap: 22,
  },
  commandStrip: {
    background: 'radial-gradient(circle at 8% 0%, rgba(255, 82, 56, 0.13), transparent 55%), var(--g4-surface)',
    border: '1px solid var(--g4-border-strong)',
    borderRadius: 14,
    padding: '13px 16px',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    boxShadow: 'var(--g4-shadow-card)',
  },
  commandLeft: {
    flex: '1 1 360px',
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
  },
  statusRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  tierBadge: {
    font: '800 10.5px/1 var(--g4-font-mono)',
    padding: '4px 8px',
    borderRadius: 999,
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-bg)',
  },
  questBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    font: '700 10.5px/1 var(--g4-font-mono)',
    padding: '4px 8px',
    borderRadius: 999,
    background: 'var(--g4-bg)',
    border: '1px solid var(--g4-border)',
    color: 'var(--g4-text)',
  },
  shieldBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    font: '700 10.5px/1 var(--g4-font-mono)',
    padding: '4px 8px',
    borderRadius: 999,
    background: 'rgba(16, 185, 129, 0.14)',
    color: '#10B981',
  },
  commandHeadline: {
    font: '600 13px/1.35 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
  },
  brandKicker: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    font: '700 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.08em',
    color: 'var(--g4-scarlet-soft)',
  },
  compactWelcomeTitle: {
    font: '800 clamp(18px, 2.3vw, 24px)/1.15 var(--g4-font-display)',
    letterSpacing: '-0.03em',
    margin: 0,
    color: 'var(--g4-text)',
  },
  commandRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  grupQuickPill: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-bg)',
    color: 'var(--g4-text)',
    borderRadius: 11,
    padding: '7px 11px',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    cursor: 'pointer',
  },
  miniAvatar: {
    width: 24,
    height: 24,
    borderRadius: 7,
    color: '#FFFFFF',
    font: '800 11px/1 var(--g4-font-display)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  quickPillLabel: {
    display: 'block',
    font: '700 12px/1.15 var(--g4-font-ui)',
    maxWidth: 130,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  quickPillSub: {
    display: 'block',
    font: '600 10px/1.15 var(--g4-font-mono)',
    color: 'var(--g4-muted)',
  },
  clanQuickBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-bg)',
    color: 'var(--g4-text)',
    borderRadius: 9,
    padding: '8px 11px',
    font: '700 12px/1 var(--g4-font-ui)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    cursor: 'pointer',
  },
  newGrupQuickBtn: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-accent)',
    color: '#FFFFFF',
    borderRadius: 9,
    padding: '8px 12px',
    font: '700 12px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  ribbonBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 8,
  },
  monoEyebrow: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    font: '700 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.08em',
    color: 'var(--g4-text-muted)',
  },
  subtleLink: {
    font: '700 11.5px/1 var(--g4-font-ui)',
    color: 'var(--g4-accent)',
    textDecoration: 'none',
  },
  tickerStrip: {
    display: 'flex',
    gap: 8,
    overflowX: 'auto',
    paddingBottom: 3,
    scrollbarWidth: 'none',
  },
  tickerCard: {
    appearance: 'none',
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 11,
    padding: '8px 11px',
    minWidth: 146,
    flexShrink: 0,
    cursor: 'pointer',
    textAlign: 'left',
    color: 'var(--g4-text)',
  },
  tickerMeta: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 6,
    font: '700 9.5px/1 var(--g4-font-mono)',
  },
  tickerComp: { color: 'var(--g4-muted)' },
  tickerStatus: { fontWeight: 800 },
  tickerTeamsRow: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  tickerTeamLine: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  tickerTeamCode: {
    flex: 1,
    font: '700 12px/1 var(--g4-font-ui)',
  },
  tickerScore: {
    font: '800 12.5px/1 var(--g4-font-mono)',
  },
  tentpoleRibbon: {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    overflowX: 'auto',
    paddingBottom: 4,
    scrollbarWidth: 'none',
  },
  tentpoleTab: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    borderRadius: 999,
    padding: '8px 13px',
    font: '700 12px/1 var(--g4-font-ui)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    flexShrink: 0,
  },
  tentpoleTabOn: {
    background: 'var(--g4-ink-block)',
    color: 'var(--g4-on-ink)',
    borderColor: 'var(--g4-scarlet-soft)',
  },
  countChip: {
    font: '800 10px/1 var(--g4-font-mono)',
    padding: '2px 6px',
    borderRadius: 999,
    background: 'rgba(255, 82, 56, 0.18)',
    color: 'var(--g4-scarlet-soft)',
  },
  goldChip: {
    font: '800 10px/1 var(--g4-font-mono)',
    padding: '2px 6px',
    borderRadius: 999,
    background: 'rgba(250, 204, 21, 0.18)',
    color: 'var(--g4-gold)',
  },
  tentpoleDate: {
    font: '600 10px/1 var(--g4-font-mono)',
    color: 'var(--g4-muted)',
  },
  moreTournamentsBtn: {
    appearance: 'none',
    border: '1px dashed var(--g4-border-strong)',
    background: 'transparent',
    color: 'var(--g4-text-muted)',
    borderRadius: 999,
    padding: '8px 12px',
    font: '700 11.5px/1 var(--g4-font-ui)',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    flexShrink: 0,
  },
  liveDeckContainer: {
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 16,
    padding: '15px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  deckHeaderRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  deckEyebrowRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  stageTag: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    font: '800 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.07em',
  },
  countdownChip: {
    font: '700 10.5px/1 var(--g4-font-mono)',
    padding: '3px 7px',
    borderRadius: 6,
    background: 'var(--g4-bg)',
    border: '1px solid var(--g4-border)',
  },
  deckTitle: {
    font: '800 clamp(17px, 2vw, 21px)/1.2 var(--g4-font-display)',
    letterSpacing: '-0.025em',
    margin: 0,
    color: 'var(--g4-text)',
  },
  rulesMiniLink: {
    font: '700 11px/1 var(--g4-font-mono)',
    color: 'var(--g4-text-muted)',
    textDecoration: 'none',
  },
  heroStage: {
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 16,
    padding: '22px 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  heroHeadline: {
    font: '800 22px/1.15 var(--g4-font-display)',
    margin: 0,
  },
  heroSub: {
    font: '500 13.5px/1.5 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    margin: 0,
  },
  heroActions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-accent)',
    color: '#FFFFFF',
    borderRadius: 10,
    padding: '11px 16px',
    font: '700 13px/1 var(--g4-font-ui)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 7,
    cursor: 'pointer',
  },
  sectionHead: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  sectionTitle: {
    font: '800 19px/1.2 var(--g4-font-display)',
    letterSpacing: '-0.025em',
    margin: 0,
  },
  sectionSub: {
    font: '400 13px/1.45 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    margin: '4px 0 0',
  },
  sectionLinkBtn: {
    appearance: 'none',
    border: 'none',
    background: 'transparent',
    color: 'var(--g4-accent)',
    font: '700 12.5px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    padding: 0,
  },
  clanCard: {
    appearance: 'none',
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 14,
    padding: '13px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    cursor: 'pointer',
    color: 'var(--g4-text)',
  },
  clanMotto: {
    font: '500 11.5px/1.3 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    marginTop: 2,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  bentoTableCard: {
    appearance: 'none',
    textAlign: 'left',
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 14,
    padding: '14px 15px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    cursor: 'pointer',
    color: 'var(--g4-text)',
  },
  bentoTopMeta: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  monoRegion: {
    font: '800 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.07em',
  },
  monoClubs: {
    font: '700 10px/1 var(--g4-font-mono)',
    color: 'var(--g4-muted)',
  },
  bentoTitle: {
    font: '800 15.5px/1.2 var(--g4-font-display)',
    letterSpacing: '-0.02em',
  },
  miniTable: {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    background: 'var(--g4-bg)',
    borderRadius: 10,
    padding: '8px 10px',
  },
  miniTableRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
  },
  miniRank: {
    font: '700 10.5px/1 var(--g4-font-mono)',
    color: 'var(--g4-muted)',
    width: 18,
  },
  miniClubName: {
    flex: 1,
    font: '600 12px/1.2 var(--g4-font-ui)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  bentoFooter: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 'auto',
    paddingTop: 4,
  },
  bentoMutedHint: {
    font: '600 11px/1 var(--g4-font-ui)',
    color: 'var(--g4-muted)',
  },
  bentoAction: {
    font: '700 12px/1 var(--g4-font-ui)',
    color: 'var(--g4-accent)',
  },
  bentoSimCard: {
    appearance: 'none',
    textAlign: 'left',
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 14,
    padding: '14px 15px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    cursor: 'pointer',
    color: 'var(--g4-text)',
  },
  simIconRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sportBadgeBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoSimTitle: {
    font: '800 15px/1.25 var(--g4-font-display)',
    letterSpacing: '-0.02em',
  },
  muted: {
    font: '500 13px/1.4 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    margin: 0,
  },
};
