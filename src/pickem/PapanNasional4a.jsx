/**
 * /papan — Gibol v4 Leaderboards, Career Progression, Streak Shields & Rapor Pekan.
 *
 * Unifies National Podium, Hot Streak records, Supporter Clan Wars ("Perang Suporter"),
 * Career Tier progression (Tarkam -> Legenda), and the 1-tap 9:16 "Rapor Pekan" Story card.
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { leaderboardNational, listClans, listProfile, joinClan } from './api.js';
import { listGuestPredictions, saveGuestClan } from './guestStore.js';
import { COMPETITIONS, COMPETITION_ORDER, defaultCompetitionKey } from './competitions.js';
import { CAREER_TIERS, computeCareerTier } from './career4a.js';
import { LeaderboardRow } from './components/primitives4a.jsx';
import TabBar4a, { useCareerSnapshot } from './components/TabBar4a.jsx';
import KasFooter4a from './components/KasFooter4a.jsx';
import Logo4a from './components/Logo4a.jsx';
import ClubShield4a from './components/ClubShield4a.jsx';
import StoryTicketModal4a from './components/StoryTicketModal4a.jsx';
import { IconChevronLeft, IconTrophy, IconShield } from './components/icons4a.jsx';
import { IconCrownChamp, IconStoryCard } from './components/ArenaBadges4a.jsx';
import { AuthProvider, useAuth } from '../lib/AuthContext.jsx';
import { useApp } from '../lib/AppContext.jsx';
import SEO from '../components/SEO.jsx';
import { avatarColor } from './avatar.js';

export default function PapanNasional4a() {
  return (
    <AuthProvider>
      <PapanInner />
    </AuthProvider>
  );
}

function PapanInner() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { lang } = useApp();
  const { user } = useAuth();
  const tx = (en, id) => (lang === 'id' ? id : en);

  const career = useCareerSnapshot(user);
  const [profileData, setProfileData] = useState(null);
  const [clans, setClans] = useState([]);
  const [localClanOverride, setLocalClanOverride] = useState(null);
  const [clanToast, setClanToast] = useState('');
  const [raporOpen, setRaporOpen] = useState(false);

  const competitions = useMemo(() => {
    const priority = ['LIGA1-2026-27', 'EPL-2026-27', 'NBA-2026-27', 'UCL-LEAGUE-2026-27'];
    const orderedKeys = [...priority, ...COMPETITION_ORDER.filter((k) => !priority.includes(k))];
    const t = Date.now();
    return orderedKeys
      .map((k) => COMPETITIONS[k])
      .filter((c) => c && new Date(c.openAt).getTime() <= t && c.feed?.status !== 'done');
  }, []);

  const defaultLg = competitions[0]?.key || defaultCompetitionKey();
  const league =
    params.get('league') && COMPETITIONS[params.get('league')]
      ? params.get('league')
      : defaultLg;
  const rawBoard = params.get('board');
  const board = rawBoard === 'streak' ? 'streak' : rawBoard === 'clans' ? 'clans' : 'points';

  const [rows, setRows] = useState([]);
  const [me, setMe] = useState(null);
  const [total, setTotal] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    listClans().then((res) => {
      if (!cancelled && res?.ok) setClans(res.clans || []);
    });
    if (user) {
      listProfile({ competition: league, history_limit: 6 }).then((res) => {
        if (!cancelled && res?.ok) setProfileData(res.profile);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [user, league]);

  useEffect(() => {
    if (board === 'clans') {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      const res = await leaderboardNational({ league, board, limit: 100 });
      if (cancelled) return;
      if (res?.ok) {
        setRows(res.rows || []);
        setMe(res.me || null);
        setTotal(res.total ?? null);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [league, board, user]);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    next.set(k, v);
    setParams(next, { replace: true });
  };

  const effectiveXp = profileData?.career_xp ?? career?.career_xp ?? 0;
  const tier = useMemo(() => computeCareerTier(effectiveXp), [effectiveXp]);
  const dailyStreak = profileData?.streak?.daily_streak ?? career?.daily_streak ?? 0;
  const shields = profileData?.streak?.streak_shields ?? career?.streak_shields ?? 0;
  const activeClanSlug = localClanOverride || profileData?.clan_slug || career?.clan_slug || null;
  const myClan = useMemo(
    () => clans.find((c) => c.slug === activeClanSlug) || null,
    [clans, activeClanSlug]
  );

  async function handleQuickJoinClan(clan) {
    if (!clan?.slug) return;
    const prevSlug = activeClanSlug;
    setLocalClanOverride(clan.slug);
    saveGuestClan(clan.slug);
    if (user) {
      await joinClan({ clan_slug: clan.slug });
    }
    setClans((prev) =>
      prev.map((c) => {
        if (c.slug === clan.slug && prevSlug !== clan.slug) return { ...c, member_count: (c.member_count || 0) + 1 };
        if (c.slug === prevSlug && prevSlug !== clan.slug) return { ...c, member_count: Math.max(0, (c.member_count || 1) - 1) };
        return c;
      })
    );
    setClanToast(
      tx(`Representing ${clan.name}!`, `Resmi membela ${clan.name}!`)
    );
    setTimeout(() => setClanToast(''), 2600);
  }

  const guestPicksCount = useMemo(() => (user ? 0 : listGuestPredictions().length), [user]);
  const playerName =
    profileData?.username ||
    (user?.email ? user.email.split('@')[0] : tx('Gibol Contender', 'Penantang Gibol'));

  const comp = COMPETITIONS[league];
  const meOffPage = me && !rows.some((r) => r.user_id === me.user_id);

  return (
    <div className="g4-shell g4-web-wide" style={S.shell}>
      <SEO
        title={tx(
          `Leaderboards, Career & Supporter Clans | Gibol`,
          `Papan Peringkat, Karier & Klub Suporter | Gibol`
        )}
        description={tx(
          'National pick’em standings, Supporter Clan Wars, Career Rank tiers, Streak Shields, and weekly Rapor Pekan Story cards.',
          'Papan peringkat nasional, Perang Klub Suporter, kasta karier, Perisai Streak, dan kartu Rapor Pekan 9:16 di Gibol.'
        )}
      />

      <header style={S.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label={tx('Back', 'Kembali')}
            className="g4-mobile-only"
            style={S.back}
          >
            <IconChevronLeft size={20} />
          </button>
          <span className="g4-mobile-only" style={{ display: 'inline-flex' }}>
            <Logo4a size={12} />
          </span>
          <div>
            <div style={S.eyebrow}>{tx('RANKINGS, CAREER & CLAN WARS', 'PERINGKAT, KARIER & PERANG SUPORTER')}</div>
            <h1 style={S.title}>{tx('Rank & Career', 'Peringkat & Karier')}</h1>
          </div>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {user ? (
            <button type="button" onClick={() => navigate('/profil')} style={S.rulesPill}>
              {tx('Settings →', 'Pengaturan →')}
            </button>
          ) : (
            <button type="button" onClick={() => navigate('/aturan')} style={S.rulesPill}>
              {tx('Scoring & Tiers →', 'Aturan Poin →')}
            </button>
          )}
        </div>
      </header>

      <div className="g4-body" style={S.body}>
        {/* 1. PERSONAL CAREER, STREAK SHIELD & MONDAY RAPOR PEKAN COMMAND CARD */}
        <section style={S.careerCard} aria-label={tx('Your career and weekly recap', 'Karier dan rapor pekanmu')}>
          <div style={S.careerTop}>
            <div>
              <div style={S.careerEyebrow}>
                {tx('SEASON CAREER & STREAK SHIELD', 'KASTA KARIER & PERISAI STREAK')}
              </div>
              <div style={S.careerHeadlineRow}>
                <span style={{ ...S.tierPill, borderColor: tier.current.color, color: tier.current.color }}>
                  {tier.current.label[lang] || tier.current.label.id}
                </span>
                <span style={S.xpReadout}>{tier.xp} XP</span>
                {myClan && (
                  <span style={S.clanMiniPill}>
                    <ClubShield4a name={myClan.name} code={myClan.club_code} accent={myClan.accent_color} size={15} />
                    <span>{myClan.name}</span>
                  </span>
                )}
              </div>
              <p style={S.careerDesc}>
                {tier.next
                  ? tx(
                      `${tier.xpToNext} XP to promote to ${tier.next.label.en}. Earn 1 Streak Shield every 5 consecutive active days.`,
                      `${tier.xpToNext} XP lagi naik ke kasta ${tier.next.label.id}. Raih 1 Perisai Streak setiap 5 hari aktif beruntun.`
                    )
                  : tx('Maximum Legend rank achieved!', 'Kasta tertinggi Legenda Gibol tercapai!')}
              </p>
            </div>

            <div style={S.careerActions}>
              <button type="button" onClick={() => setRaporOpen(true)} style={S.raporBtn}>
                <IconStoryCard size={15} />
                <span>{tx('Weekly Rapor Card', 'Kartu Rapor Pekan')}</span>
              </button>
            </div>
          </div>

          {/* Progress Bar Across the 6 Ranks */}
          <div style={S.progressTrack}>
            <div
              style={{
                width: `${tier.progressPct}%`,
                height: '100%',
                background: tier.current.color,
                borderRadius: 999,
              }}
            />
          </div>

          <div style={S.metricsGrid}>
            <div style={S.metricTile}>
              <span style={S.metricValue}>{dailyStreak}d</span>
              <span style={S.metricLabel}>{tx('Daily Streak', 'Streak Harian')}</span>
            </div>
            <div style={S.metricTile}>
              <span style={{ ...S.metricValue, color: '#10B981', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <IconShield size={15} /> {shields}/2
              </span>
              <span style={S.metricLabel}>{tx('Streak Shields', 'Perisai Streak')}</span>
            </div>
            <div style={S.metricTile}>
              <span style={S.metricValue}>
                {user ? profileData?.points ?? 0 : guestPicksCount * 5}
              </span>
              <span style={S.metricLabel}>
                {user ? tx('Season Points', 'Poin Kompetisi') : tx('Potential Pts', 'Potensi Poin')}
              </span>
            </div>
            <div style={S.metricTile}>
              <span style={S.metricValue}>
                {profileData?.accuracy_pct != null ? `${profileData.accuracy_pct}%` : tx('6 Tiers', '6 Kasta')}
              </span>
              <span style={S.metricLabel}>
                {profileData?.accuracy_pct != null ? tx('Accuracy', 'Akurasi') : tx('Career Ladder', 'Tangga Karier')}
              </span>
            </div>
          </div>

          {/* Interactive 6-Tier Career Ladder Ribbon */}
          <div style={S.ladderRibbon}>
            {CAREER_TIERS.map((tItem, idx) => {
              const reached = tier.tierIndex >= idx;
              const current = tier.tierIndex === idx;
              return (
                <span
                  key={tItem.key}
                  style={{
                    ...S.ladderStep,
                    borderColor: current ? tItem.color : 'rgba(255,255,255,0.1)',
                    background: current ? 'rgba(255,255,255,0.1)' : 'transparent',
                    color: reached ? tItem.color : 'var(--g4-obsidian-muted)',
                    fontWeight: current ? 800 : 600,
                  }}
                >
                  {tItem.label[lang] || tItem.label.id} · {tItem.minXp}
                </span>
              );
            })}
          </div>
        </section>

        {/* 2. 3-MODE LEADERBOARD SWITCHER */}
        <div style={S.filterBar}>
          <div style={S.segmented}>
            <button
              type="button"
              onClick={() => setParam('board', 'points')}
              style={{ ...S.segBtn, ...(board === 'points' ? S.segBtnOn : null) }}
            >
              {tx('National Points', 'Total Poin')}
            </button>
            <button
              type="button"
              onClick={() => setParam('board', 'clans')}
              style={{ ...S.segBtn, ...(board === 'clans' ? S.segBtnOn : null) }}
            >
              {tx('Supporter Clans', 'Klub Suporter')}
            </button>
            <button
              type="button"
              onClick={() => setParam('board', 'streak')}
              style={{ ...S.segBtn, ...(board === 'streak' ? S.segBtnOn : null) }}
            >
              {tx('Hot Streak', 'Rekor Streak')}
            </button>
          </div>

          {board !== 'clans' && (
            <div style={S.pills}>
              {competitions.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setParam('league', c.key)}
                  style={{ ...S.pill, ...(league === c.key ? S.pillOn : null) }}
                >
                  {lang === 'id' ? c.labelI18n.id : c.labelI18n.en}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 3A. SUPPORTER CLANS LEADERBOARD ("PERANG SUPORTER") */}
        {clanToast && (
          <div style={S.clanToastBar}>
            <span>✓ {clanToast}</span>
          </div>
        )}
        {board === 'clans' ? (
          <div style={S.list}>
            {clans.map((clan, idx) => {
              const isMine = activeClanSlug === clan.slug;
              return (
                <div
                  key={clan.slug}
                  style={{
                    ...S.clanRow,
                    borderBottom: idx === clans.length - 1 ? 'none' : '1px solid var(--g4-border)',
                    ...(isMine ? { background: 'rgba(16, 185, 129, 0.08)' } : null),
                  }}
                >
                  <span style={{ ...S.rankNum, color: idx === 0 ? 'var(--g4-gold)' : 'var(--g4-muted)' }}>
                    #{idx + 1}
                  </span>
                  <ClubShield4a name={clan.name} code={clan.club_code} accent={clan.accent_color} size={28} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={S.clanRowName}>
                      {clan.name}
                      {isMine && <span style={S.yourClanBadge}>{tx('YOUR CLAN', 'KLUBMU')}</span>}
                    </div>
                    <div style={S.clanRowSub}>
                      {clan.member_count} {tx('supporters', 'suporter')} · {clan.exact_hits} {tx('exact hits', 'skor tepat')}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="g4-tabular" style={S.clanPts}>
                      {clan.weekly_points} {tx('pts', 'poin')}
                    </div>
                    <button
                      type="button"
                      onClick={() => (isMine ? navigate('/grup') : handleQuickJoinClan(clan))}
                      style={{
                        ...S.joinInlineLink,
                        color: isMine ? '#10B981' : 'var(--g4-accent)',
                      }}
                    >
                      {isMine ? tx('Active ✓', 'Aktif ✓') : tx('Represent →', 'Bela Klub →')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {/* 3B. NATIONAL POINTS / STREAK PODIUM & LIST */}
            {!loading && rows.length >= 3 && (
              <div className="g4-podium-3" aria-label={tx('Top 3 podium', 'Podium 3 teratas')}>
                {rows.slice(0, 3).map((r, idx) => {
                  const medalTone = idx === 0 ? 'var(--g4-gold)' : idx === 1 ? '#CBD5E1' : '#D97706';
                  const val = board === 'points' ? `${r.points ?? 0} pts` : `${r.current_streak ?? 0}x`;
                  return (
                    <div
                      key={r.user_id}
                      style={{
                        background: 'var(--g4-obsidian-card)',
                        border: idx === 0 ? '1.5px solid var(--g4-gold)' : '1px solid var(--g4-obsidian-line)',
                        borderRadius: 14,
                        padding: '14px 14px',
                        color: 'var(--g4-obsidian-ink)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ font: '700 11px/1 var(--g4-font-mono)', color: medalTone, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {idx === 0 && <IconCrownChamp size={13} />}
                          <span>#{r.rank ?? idx + 1}</span>
                        </span>
                        <span className="g4-tabular" style={{ font: '800 15px/1 var(--g4-font-display)', color: medalTone }}>
                          {val}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                        <span
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            background: avatarColor(r.user_id),
                            color: '#fff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            font: '700 11px/1 var(--g4-font-ui)',
                            flexShrink: 0,
                          }}
                        >
                          {(r.username || 'P').charAt(0).toUpperCase()}
                        </span>
                        <span style={{ font: '700 14px/1.2 var(--g4-font-ui)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.username || `Pemain ${String(r.user_id).slice(0, 4)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={S.list}>
              {loading && (
                <p style={{ ...S.muted, padding: 24, textAlign: 'center' }}>
                  {tx('Loading standings…', 'Memuat papan peringkat…')}
                </p>
              )}
              {!loading && rows.length === 0 && (
                <div style={S.emptyBox}>
                  <div style={S.emptyIcon}>
                    <IconTrophy size={18} />
                  </div>
                  <div style={S.emptyTitle}>
                    {tx('First Matchday Podium Is Open', 'Podium Pekan Ini Terbuka Untukmu')}
                  </div>
                  <p style={{ ...S.muted, maxWidth: 420, margin: '6px auto 14px' }}>
                    {tx(
                      'Lock your picks on Today’s Trio or Gibol 6 to claim the #1 national spot as soon as matches settle.',
                      'Kunci tebakanmu di Trio Hari Ini atau Gibol 6 untuk merebut kursi #1 segera setelah peluit akhir berbunyi.'
                    )}
                  </p>
                  <button type="button" onClick={() => navigate('/')} style={S.emptyCta}>
                    {tx('Play Today’s Matches →', 'Mainkan Laga Hari Ini →')}
                  </button>
                </div>
              )}
              {!loading &&
                rows.map((r, i) => (
                  <LeaderboardRow
                    key={r.user_id}
                    rank={r.rank ?? i + 1}
                    name={r.username || `Pemain ${String(r.user_id).slice(0, 4)}`}
                    avatarColor={avatarColor(r.user_id)}
                    points={board === 'points' ? r.points : r.current_streak}
                    streak={board === 'streak' ? r.longest_streak : undefined}
                    nyaris={board === 'points' ? r.nyaris_count : undefined}
                    isYou={!!user && r.user_id === user.id}
                    last={i === rows.length - 1 && !meOffPage}
                  />
                ))}
              {!loading && meOffPage && (
                <LeaderboardRow
                  rank={me.rank ?? '-'}
                  name={me.username || tx('You', 'Kamu')}
                  avatarColor={avatarColor(me.user_id)}
                  points={board === 'points' ? me.points : me.current_streak}
                  streak={board === 'streak' ? me.longest_streak : undefined}
                  nyaris={board === 'points' ? me.nyaris_count : undefined}
                  isYou
                  last
                />
              )}
            </div>
            {total != null && total > rows.length && (
              <p style={S.muted}>
                {tx(`Showing top ${rows.length} of ${total} players.`, `Menampilkan ${rows.length} teratas dari ${total} pemain.`)}
              </p>
            )}
          </>
        )}

        {/* MONDAY "RAPOR PEKAN" 9:16 WRAPPED STORY MODAL */}
        <StoryTicketModal4a
          open={raporOpen}
          onClose={() => setRaporOpen(false)}
          eyebrow={tx('WEEKLY GIBOL RAPOR CARD', 'RAPOR PEKAN GIBOL · 9:16 STORY')}
          competitionLabel={myClan ? myClan.name : (lang === 'id' ? comp?.labelI18n?.id : comp?.labelI18n?.en) || 'Gibol Arena'}
          headline={`${playerName} · ${tier.current.label[lang] || tier.current.label.id}`}
          subheadline={tx(
            `${dailyStreak}d Streak · ${shields} Shield(s) · ${tier.xp} Career XP`,
            `Streak ${dailyStreak} Hari · ${shields} Perisai · ${tier.xp} XP Karier`
          )}
          accentHex={myClan?.accent_color || tier.current.color}
          heroTeam={myClan?.name || playerName}
          rows={[
            {
              rank: 'RANK',
              label: tier.current.label[lang] || tier.current.label.id,
              meta: `${tier.xp} XP`,
              highlight: true,
            },
            {
              rank: 'STREAK',
              label: tx('Active Daily Streak', 'Api Streak Harian'),
              meta: `${dailyStreak} ${tx('days', 'hari')}`,
            },
            {
              rank: 'SHIELD',
              label: tx('Perisai Streak Protection', 'Perisai Pelindung Streak'),
              meta: `${shields} / 2`,
            },
            {
              rank: 'CLAN',
              label: myClan ? myClan.name : tx('Open Agent', 'Suporter Independen'),
              meta: myClan ? `${myClan.weekly_points} pts` : 'Gibol.co',
            },
          ]}
          shareUrl="https://www.gibol.co"
          shareText={tx(
            `My Gibol Weekly Rapor: ${tier.current.label.en} (${tier.xp} XP, ${dailyStreak}d streak)! Beat my calls on Gibol:`,
            `Rapor Pekan Gibol punyaku: Kasta ${tier.current.label.id} (${tier.xp} XP, streak ${dailyStreak} hari)! Adu akurasi di Gibol:`
          )}
          lang={lang}
        />

        <KasFooter4a lang={lang} />
      </div>

      <TabBar4a active="papan" lang={lang} />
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
    paddingBottom: 96,
    boxSizing: 'border-box',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '18px 0 12px',
    borderBottom: '1px solid var(--g4-border)',
    margin: '0 var(--g4-gutter)',
  },
  back: {
    appearance: 'none',
    border: 'none',
    background: 'transparent',
    color: 'var(--g4-text)',
    padding: 4,
    cursor: 'pointer',
    display: 'flex',
  },
  eyebrow: {
    font: '700 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.08em',
    color: 'var(--g4-text-muted)',
    marginBottom: 4,
  },
  title: {
    font: '800 22px/1.12 var(--g4-font-display)',
    letterSpacing: 'var(--g4-track-display)',
    margin: 0,
  },
  rulesPill: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    borderRadius: 999,
    padding: '7px 12px',
    font: '700 11.5px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  body: {
    padding: '16px var(--g4-gutter) 0',
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  careerCard: {
    background: 'radial-gradient(circle at 10% 0%, rgba(255, 82, 56, 0.14), transparent 55%), var(--g4-obsidian-card)',
    border: '1px solid var(--g4-obsidian-line)',
    color: 'var(--g4-obsidian-ink)',
    borderRadius: 16,
    padding: '16px 18px',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  careerTop: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  careerEyebrow: {
    font: '800 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.08em',
    color: 'var(--g4-scarlet-soft)',
    marginBottom: 6,
  },
  careerHeadlineRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  tierPill: {
    font: '800 13px/1 var(--g4-font-display)',
    padding: '5px 10px',
    borderRadius: 999,
    border: '1.5px solid currentColor',
    background: 'rgba(255,255,255,0.05)',
  },
  xpReadout: {
    font: '800 15px/1 var(--g4-font-mono)',
    color: '#FFFFFF',
  },
  clanMiniPill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '4px 9px',
    borderRadius: 999,
    background: 'rgba(255,255,255,0.08)',
    font: '700 11.5px/1 var(--g4-font-ui)',
  },
  careerDesc: {
    font: '400 12.5px/1.45 var(--g4-font-ui)',
    color: 'var(--g4-obsidian-muted)',
    margin: '6px 0 0',
  },
  careerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  raporBtn: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-scarlet-soft)',
    color: '#FFFFFF',
    borderRadius: 10,
    padding: '10px 14px',
    font: '700 12.5px/1 var(--g4-font-ui)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    background: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  metricsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: 8,
  },
  metricTile: {
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 11,
    padding: '9px 10px',
    display: 'flex',
    flexDirection: 'column',
    gap: 3,
  },
  metricValue: {
    font: '800 16px/1.1 var(--g4-font-display)',
    color: '#FFFFFF',
  },
  metricLabel: {
    font: '600 10px/1.2 var(--g4-font-ui)',
    color: 'var(--g4-obsidian-muted)',
  },
  ladderRibbon: {
    display: 'flex',
    gap: 6,
    overflowX: 'auto',
    paddingTop: 2,
    scrollbarWidth: 'none',
  },
  ladderStep: {
    font: '700 10px/1 var(--g4-font-mono)',
    padding: '4px 8px',
    borderRadius: 999,
    border: '1px solid rgba(255,255,255,0.1)',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  clanToastBar: {
    padding: '9px 14px',
    borderRadius: 11,
    background: 'rgba(16, 185, 129, 0.14)',
    border: '1px solid rgba(16, 185, 129, 0.35)',
    color: '#10B981',
    font: '700 12.5px/1.3 var(--g4-font-ui)',
  },
  filterBar: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  segmented: {
    display: 'inline-flex',
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 11,
    padding: 4,
    gap: 4,
    alignSelf: 'flex-start',
    flexWrap: 'wrap',
  },
  segBtn: {
    appearance: 'none',
    border: 'none',
    background: 'transparent',
    color: 'var(--g4-text-muted)',
    borderRadius: 8,
    padding: '7px 12px',
    font: '700 12px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  segBtnOn: {
    background: 'var(--g4-ink-block)',
    color: 'var(--g4-on-ink)',
  },
  pills: {
    display: 'flex',
    gap: 6,
    overflowX: 'auto',
    paddingBottom: 2,
    scrollbarWidth: 'none',
  },
  pill: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text-muted)',
    borderRadius: 999,
    padding: '6px 12px',
    font: '600 12px/1 var(--g4-font-ui)',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
  },
  pillOn: {
    background: 'var(--g4-accent)',
    borderColor: 'var(--g4-accent)',
    color: '#FFFFFF',
    fontWeight: 700,
  },
  list: {
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 14,
    overflow: 'hidden',
  },
  clanRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 11,
    padding: '12px 15px',
  },
  rankNum: {
    width: 28,
    font: '800 12.5px/1 var(--g4-font-mono)',
  },
  clanRowName: {
    font: '700 14px/1.2 var(--g4-font-ui)',
    color: 'var(--g4-text)',
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  yourClanBadge: {
    font: '800 9px/1 var(--g4-font-mono)',
    padding: '2px 6px',
    borderRadius: 999,
    background: 'rgba(16, 185, 129, 0.18)',
    color: '#10B981',
  },
  clanRowSub: {
    font: '500 11.5px/1.3 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    marginTop: 2,
  },
  clanPts: {
    font: '800 14px/1.1 var(--g4-font-display)',
    color: 'var(--g4-text)',
  },
  joinInlineLink: {
    appearance: 'none',
    border: 'none',
    background: 'transparent',
    color: 'var(--g4-accent)',
    font: '700 11px/1.2 var(--g4-font-ui)',
    padding: 0,
    cursor: 'pointer',
    marginTop: 2,
  },
  emptyBox: {
    padding: '32px 20px',
    textAlign: 'center',
  },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: '50%',
    background: 'rgba(255, 82, 56, 0.12)',
    color: 'var(--g4-scarlet-soft)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    font: '800 16px/1.25 var(--g4-font-display)',
  },
  emptyCta: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-accent)',
    color: '#FFFFFF',
    borderRadius: 10,
    padding: '10px 16px',
    font: '700 13px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  muted: {
    font: '500 12.5px/1.45 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    margin: 0,
  },
};
