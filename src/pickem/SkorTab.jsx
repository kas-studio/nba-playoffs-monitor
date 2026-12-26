/**
 * /skor — Gibol v4 Nobar Live Second-Screen Match Center.
 *
 * Transforms passive score-checking into an active 15-minute live companion:
 *   1. Live Provisional Points & Virtual Grup Rank Delta Banner (`▲ +1 if scores hold!`).
 *   2. Exact-Score "What You Need" Micro-Hints (`1 more goal for +5 Exact!`).
 *   3. Expandable Nobar Live Pulse Polls (+1 XP) & Match Banter inside every live/upcoming card.
 *   4. Sport & Window filters (`All / Live & Upcoming / Results`) with 25s edge overlay.
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listFixtures, listPredictions, listMyGrups, leagueDetail } from './api.js';
import { computeProvisional } from './useProvisionalPoints.js';
import { listGuestPredictions } from './guestStore.js';
import { COMPETITIONS } from './competitions.js';
import { skinForCompetition } from './sportSkins.js';
import useLiveScoreboard from './useLiveScoreboard.js';
import { LiveTile } from './components/primitives4a.jsx';
import TabBar4a from './components/TabBar4a.jsx';
import KasFooter4a from './components/KasFooter4a.jsx';
import ClubShield4a from './components/ClubShield4a.jsx';
import MatchIntelDrawer4a from './components/MatchIntelDrawer4a.jsx';
import { IconLiveDot, IconSpark, IconTrophy } from './components/icons4a.jsx';
import { AuthProvider, useAuth } from '../lib/AuthContext.jsx';
import { useApp } from '../lib/AppContext.jsx';
import { formatMatchDayTime } from '../lib/timezone.js';
import SEO from '../components/SEO.jsx';

const POLL_MS = 45_000;

function boardCompetitions(nowMs = Date.now()) {
  const GRACE = 10 * 86400 * 1000;
  const keys = Object.keys(COMPETITIONS).filter((k) => {
    const c = COMPETITIONS[k];
    if (c.feed?.status === 'done') return false;
    const opens = c.openAt ? new Date(c.openAt).getTime() : -Infinity;
    const closes = c.closeAt ? new Date(c.closeAt).getTime() : Infinity;
    return nowMs >= opens && nowMs <= closes + GRACE;
  });
  return keys.length ? keys : ['LIGA1-2026-27', 'EPL-2026-27', 'NBA-2026-27', 'UCL-LEAGUE-2026-27'];
}

function buildWhatYouNeedHint(f, pred, tx) {
  if (!pred || f.home_score == null || f.away_score == null) return null;
  const hs = Number(f.home_score);
  const as = Number(f.away_score);
  const ph = pred.picked_home;
  const pa = pred.picked_away;
  if (ph != null && pa != null && ph < 50 && pa < 50) {
    if (hs === ph && as === pa) {
      return {
        tone: 'exact',
        text: tx(
          `EXACT SCORE ${ph}-${pa} ACTIVE! Hold the whistle for +5${pred.is_jagoan ? ' (x2 = +10!)' : ' pts!'}`,
          `SKOR TEPAT ${ph}-${pa} AKTIF! Bertahan sampai peluit akhir untuk +5${pred.is_jagoan ? ' (x2 = +10!)' : ' poin!'}`
        ),
      };
    }
    if (hs === ph - 1 && as === pa) {
      return {
        tone: 'near',
        text: tx(
          `1 more ${f.home_team} goal locks your ${ph}-${pa} Exact Score (+5)!`,
          `1 gol ${f.home_team} lagi tembus Skor Tepat ${ph}-${pa} (+5 poin)!`
        ),
      };
    }
    if (hs === ph && as === pa - 1) {
      return {
        tone: 'near',
        text: tx(
          `1 more ${f.away_team} goal locks your ${ph}-${pa} Exact Score (+5)!`,
          `1 gol ${f.away_team} lagi tembus Skor Tepat ${ph}-${pa} (+5 poin)!`
        ),
      };
    }
  }
  return null;
}

export default function SkorTab() {
  return (
    <AuthProvider>
      <SkorTabInner />
    </AuthProvider>
  );
}

function SkorTabInner() {
  const navigate = useNavigate();
  const { lang, effectiveTimeZone } = useApp();
  const { user } = useAuth();
  const tx = (en, id) => (lang === 'id' ? id : en);

  const [rows, setRows] = useState([]);
  const [predictions, setPredictions] = useState(new Map());
  const [filter, setFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [grupVirtual, setGrupVirtual] = useState(null);
  const { overlayByMatchKey } = useLiveScoreboard({ enabled: true });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const results = await Promise.all(
          boardCompetitions().map((key) => listFixtures({ league: key, limit: 260 }))
        );
        if (cancelled) return;
        setRows(results.flatMap((r) => r?.fixtures || []));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    const tick = () => {
      if (typeof document === 'undefined' || !document.hidden) load();
    };
    const id = setInterval(tick, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const map = new Map();
      if (user) {
        const results = await Promise.all(
          boardCompetitions().map((key) => listPredictions({ competition: key, limit: 300 }))
        );
        if (cancelled) return;
        for (const res of results) {
          for (const p of res?.predictions || []) map.set(p.fixture_id, p);
        }
      } else {
        for (const p of listGuestPredictions()) map.set(p.fixture_id, p);
      }
      if (!cancelled) setPredictions(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const enrichedRows = useMemo(() => {
    if (!overlayByMatchKey || overlayByMatchKey.size === 0) return rows;
    return rows.map((f) => {
      const day = String(f.kickoff_at || '').slice(0, 10);
      const ov = overlayByMatchKey.get(`${f.home_team}:${f.away_team}:${day}`);
      if (!ov) return f;
      if (ov.state === 'live') {
        return {
          ...f,
          status: 'live',
          home_score: ov.homeScore ?? f.home_score,
          away_score: ov.awayScore ?? f.away_score,
          liveClock: ov.clockLabel,
        };
      }
      if (ov.state === 'final' && f.status !== 'final' && ov.homeScore != null && ov.awayScore != null) {
        const outcome = ov.homeScore > ov.awayScore ? 'H' : ov.awayScore > ov.homeScore ? 'A' : 'D';
        return {
          ...f,
          status: 'final',
          home_score: ov.homeScore,
          away_score: ov.awayScore,
          outcome: f.outcome || outcome,
        };
      }
      return f;
    });
  }, [rows, overlayByMatchKey]);

  const filtered = useMemo(() => {
    if (filter === 'all') return enrichedRows;
    return enrichedRows.filter((f) => {
      const comp = COMPETITIONS[f.league];
      return skinForCompetition(f.league, comp).key === filter;
    });
  }, [enrichedRows, filter]);

  const live = useMemo(() => filtered.filter((f) => f.status === 'live'), [filtered]);
  const finished = useMemo(
    () =>
      filtered
        .filter((f) => f.status === 'final')
        .sort((a, b) => new Date(b.kickoff_at) - new Date(a.kickoff_at))
        .slice(0, 12),
    [filtered]
  );
  const upcoming = useMemo(
    () =>
      filtered
        .filter((f) => f.status === 'scheduled' && new Date(f.kickoff_at).getTime() > Date.now())
        .sort((a, b) => new Date(a.kickoff_at) - new Date(b.kickoff_at))
        .slice(0, 10),
    [filtered]
  );

  // Total live provisional points across currently live games
  const liveProvisionalPts = useMemo(() => {
    if (!live.length) return 0;
    const preds = live.map((f) => predictions.get(f.id)).filter(Boolean);
    if (!preds.length) return 0;
    const res = computeProvisional(live, preds, null, null);
    return res?.total ?? 0;
  }, [live, predictions]);

  // Compute Virtual Grup Rank Delta when signed in
  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    (async () => {
      const gRes = await listMyGrups();
      const first = gRes?.grups?.[0];
      if (!first?.invite_code || cancelled) return;
      const dRes = await leagueDetail({ code: first.invite_code });
      if (cancelled || !dRes?.ok || !Array.isArray(dRes.members)) return;
      const members = dRes.members;
      const meIdx = members.findIndex((m) => m.user_id === user.id);
      if (meIdx < 0) return;
      const baseRank = meIdx + 1;
      const basePts = Number(members[meIdx].total_points ?? members[meIdx].points_cache ?? 0);
      const virtualPts = basePts + liveProvisionalPts;
      const virtualRank =
        1 +
        members.filter((m, idx) => {
          if (idx === meIdx) return false;
          const pts = Number(m.total_points ?? m.points_cache ?? 0);
          return pts > virtualPts;
        }).length;
      setGrupVirtual({
        name: first.name,
        code: first.invite_code,
        baseRank,
        virtualRank,
        delta: baseRank - virtualRank,
        virtualPts,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [user, liveProvisionalPts]);

  const sportsPresent = useMemo(() => {
    const set = new Map();
    for (const f of rows) {
      const s = skinForCompetition(f.league, COMPETITIONS[f.league]);
      set.set(s.key, s);
    }
    return [...set.values()];
  }, [rows]);

  return (
    <div className="g4-shell g4-web-wide" style={S.shell}>
      <SEO
        title={tx(
          'Nobar Live Center & Provisional Points | Gibol',
          'Pusat Skor Live, Poin Sementara & Nobar | Gibol'
        )}
        description={tx(
          'Real-time multi-sport scores with live provisional points, virtual WhatsApp grup rank deltas, and halftime pulse polls.',
          'Skor pertandingan live 25 detik lengkap dengan poin sementara tebakanmu, simulasi peringkat grup WhatsApp real-time, dan reaksi nobar.'
        )}
      />

      <header style={S.header}>
        <div>
          <div style={S.eyebrow}>{tx('NOBAR SECOND-SCREEN CENTER', 'PUSAT SKOR & NOBAR LIVE 25 DETIK')}</div>
          <h1 style={S.title}>{tx('Live Match Center', 'Skor & Nobar Live')}</h1>
        </div>
        {live.length > 0 && (
          <span style={S.liveCount}>
            <IconLiveDot size={7} /> {live.length} {tx('LIVE NOW', 'SEDANG MAIN')}
          </span>
        )}
      </header>

      {sportsPresent.length > 1 && (
        <div className="g4-pills-bar" style={S.pills}>
          <Pill active={filter === 'all'} onClick={() => setFilter('all')}>
            {tx('All Sports', 'Semua Cabang')}
          </Pill>
          {sportsPresent.map((s) => (
            <Pill key={s.key} active={filter === s.key} onClick={() => setFilter(s.key)}>
              {s.label}
            </Pill>
          ))}
        </div>
      )}

      <div className="g4-body" style={S.body}>
        {/* NOBAR VIRTUAL STANDINGS & LIVE PROVISIONAL POINTS STRIP */}
        {(live.length > 0 || grupVirtual) && (
          <div style={S.virtualBanner}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={S.virtualIconBox}>
                <IconTrophy size={16} />
              </span>
              <div>
                <div style={S.virtualEyebrow}>
                  {tx('LIVE PROVISIONAL IMPACT', 'SIMULASI KLASEMEN REAL-TIME')}
                </div>
                <div style={S.virtualHeadline}>
                  {liveProvisionalPts > 0
                    ? tx(
                        `+${liveProvisionalPts} provisional pts active across live games!`,
                        `+${liveProvisionalPts} poin sementara sedang aktif di laga live!`
                      )
                    : live.length > 0
                    ? tx(
                        `${live.length} game(s) in play: tap any match below for Live Pulse Poll & reactions.`,
                        `${live.length} laga sedang berlangsung: ketuk kartu laga untuk voting Nobar Live & reaksi.`
                      )
                    : tx('Your live grup rank updates on every goal.', 'Peringkat grupmu bergerak otomatis setiap ada gol.')}
                </div>
              </div>
            </div>

            {grupVirtual && (
              <button
                type="button"
                onClick={() => navigate(`/grup/${grupVirtual.code}`)}
                style={S.virtualGrupPill}
              >
                <span>{grupVirtual.name}: #{grupVirtual.virtualRank}</span>
                {grupVirtual.delta > 0 && (
                  <span style={{ color: '#10B981', fontWeight: 800 }}>▲{grupVirtual.delta}</span>
                )}
                {grupVirtual.delta < 0 && (
                  <span style={{ color: '#F87171', fontWeight: 800 }}>▼{Math.abs(grupVirtual.delta)}</span>
                )}
              </button>
            )}
          </div>
        )}

        {loading && <p style={S.muted}>{tx('Loading scores…', 'Memuat skor…')}</p>}

        {!loading && live.length === 0 && finished.length === 0 && upcoming.length === 0 && (
          <p style={S.muted}>{tx('Nothing on the board right now.', 'Belum ada yang tayang sekarang.')}</p>
        )}

        {(live.length > 0 || upcoming.length > 0 || finished.length > 0) && (
          <div className="g4-split-scoreboard">
            {/* LEFT COLUMN: LIVE NOW + UPCOMING */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {live.length > 0 && (
                <>
                  <SectionLabel accent>{tx('LIVE NOW · TAP FOR NOBAR PULSE & BANTER', 'LIVE SEKARANG · KETUK UNTUK VOTING & REAKSI')}</SectionLabel>
                  {live.map((f) => {
                    const pred = predictions.get(f.id);
                    const hint = buildWhatYouNeedHint(f, pred, tx);
                    const open = expandedId === f.id;
                    const fSkin = skinForCompetition(f.league, COMPETITIONS[f.league]);
                    return (
                      <div key={f.id} style={S.liveCardWrap}>
                        <div onClick={() => setExpandedId(open ? null : f.id)} style={{ cursor: 'pointer' }}>
                          <ScoreTile fixture={f} prediction={pred} lang={lang} live />
                        </div>
                        {hint && (
                          <div
                            style={{
                              ...S.needHintBar,
                              background: hint.tone === 'exact' ? 'rgba(16, 185, 129, 0.16)' : 'rgba(250, 204, 21, 0.14)',
                              color: hint.tone === 'exact' ? '#10B981' : 'var(--g4-gold)',
                            }}
                          >
                            <IconSpark size={12} />
                            <span>{hint.text}</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedId(open ? null : f.id)}
                          style={S.pulseToggleBtn}
                        >
                          {open
                            ? tx('Hide Nobar Live Pulse & Reactions ▴', 'Tutup Nobar Live & Komentar ▴')
                            : tx('Open Live Pulse Poll (+1 XP) & Supporter Chat ▾', 'Buka Voting Nobar Live (+1 XP) & Reaksi Suporter ▾')}
                        </button>
                        {open && (
                          <div style={{ padding: '0 12px 12px' }}>
                            <MatchIntelDrawer4a
                              fixture={f}
                              skinKey={fSkin?.key}
                              user={user}
                              lang={lang}
                              viewerPicked={true}
                              pickedOutcome={pred?.picked_outcome || null}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}

              {upcoming.length > 0 && (
                <>
                  <SectionLabel>{tx('UPCOMING KICKOFFS', 'JADWAL BERIKUTNYA')}</SectionLabel>
                  {upcoming.map((f) => {
                    const picked = predictions.has(f.id);
                    const homeName = f.home?.name || f.home_team;
                    const awayName = f.away?.name || f.away_team;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => navigate(`/pick/${f.id}?league=${encodeURIComponent(f.league)}`)}
                        style={S.upcomingRow}
                      >
                        <span style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
                          <span style={S.finishedMeta}>
                            {COMPETITIONS[f.league]?.label || f.league} ·{' '}
                            {formatMatchDayTime(f.kickoff_at, lang, effectiveTimeZone)}
                          </span>
                          <span style={{ ...S.finishedScore, display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                            <ClubShield4a name={homeName} code={f.home_team} size={19} />
                            <span>{homeName}</span>
                            <span style={{ color: 'var(--g4-text-muted)', fontSize: 11 }}>vs</span>
                            <span>{awayName}</span>
                            <ClubShield4a name={awayName} code={f.away_team} size={19} />
                          </span>
                        </span>
                        <span style={{ ...S.linkPill, color: picked ? 'var(--g4-win)' : 'var(--g4-accent)' }}>
                          {picked ? tx('Locked ✓', 'Tersimpan ✓') : tx('Pick →', 'Tebak →')}
                        </span>
                      </button>
                    );
                  })}
                </>
              )}
            </div>

            {/* RIGHT COLUMN: FINISHED & PICK RESULTS */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {finished.length > 0 && (
                <>
                  <SectionLabel>{tx('RECENT RESULTS & POINTS EARNED', 'HASIL AKHIR & POIN TEBAKAN')}</SectionLabel>
                  {finished.map((f) => {
                    const p = predictions.get(f.id);
                    const correct = p && f.outcome && p.picked_outcome === f.outcome;
                    const exact =
                      correct &&
                      p?.picked_home != null &&
                      p?.picked_away != null &&
                      p.picked_home === f.home_score &&
                      p.picked_away === f.away_score;
                    const homeName = f.home?.name || f.home_team;
                    const awayName = f.away?.name || f.away_team;
                    return (
                      <div key={f.id} style={S.finishedRow}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={S.finishedMeta}>
                            {COMPETITIONS[f.league]?.label || f.league} · FT
                            {exact ? ` · ${tx('EXACT HIT!', 'SKOR TEPAT!')}` : ''}
                          </div>
                          <div className="g4-tabular" style={{ ...S.finishedScore, display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                            <ClubShield4a name={homeName} code={f.home_team} size={19} />
                            <span>{f.home_team}</span>
                            <strong style={{ color: 'var(--g4-accent)' }}>{f.home_score}–{f.away_score}</strong>
                            <span>{f.away_team}</span>
                            <ClubShield4a name={awayName} code={f.away_team} size={19} />
                          </div>
                        </div>
                        {p ? (
                          <span
                            className="g4-tabular"
                            style={{
                              ...S.ptsPill,
                              background: exact ? 'var(--g4-gold-bg)' : correct ? 'var(--g4-win)' : 'var(--g4-lose-bg)',
                              color: exact ? 'var(--g4-gold)' : correct ? '#fff' : 'var(--g4-lose)',
                            }}
                          >
                            {p.awarded_points != null
                              ? p.awarded_points > 0
                                ? `+${p.awarded_points}`
                                : '0'
                              : correct
                              ? '✓'
                              : '0'}
                          </span>
                        ) : (
                          <span style={S.noPick}>{tx('no pick', 'lewat')}</span>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}

        <button type="button" onClick={() => navigate('/kabar')} style={S.hubLink}>
          {tx('Read Matchday Previews, Recaps & H2H Digest (Kabar Gibol) →', 'Baca Analisis Pra-Laga, Rekap & H2H di Kabar Gibol →')}
        </button>

        <KasFooter4a lang={lang} />
      </div>

      <TabBar4a active="skor" lang={lang} />
    </div>
  );
}

function ScoreTile({ fixture: f, prediction, lang, live }) {
  const tx = (en, id) => (lang === 'id' ? id : en);
  const skin = skinForCompetition(f.league, COMPETITIONS[f.league]);

  let pickStatus = null;
  let pickStatusLabel = null;
  if (prediction && f.home_score != null && f.away_score != null) {
    const leading = f.home_score > f.away_score ? 'H' : f.home_score < f.away_score ? 'A' : 'D';
    const winning = prediction.picked_outcome === leading;
    pickStatus = winning ? 'ahead' : 'behind';
    const prov = live ? computeProvisional([f], [prediction], null, null) : null;
    const pts = prov?.perFixture?.[0]?.awarded ?? 0;
    const provLabel = live && pts > 0 ? tx(` · +${pts} provisional`, ` · +${pts} poin sementara`) : '';
    pickStatusLabel =
      (winning
        ? tx('your pick leads ✓', 'tebakanmu unggul ✓')
        : tx('your pick trails', 'tebakanmu tertinggal')) + provLabel;
  }

  return (
    <LiveTile
      skin={skin}
      live={live}
      statusLabel={`${COMPETITIONS[f.league]?.label || f.league} · ${
        f.liveClock ? f.liveClock : f.stage === 'regular' ? `MD${f.matchday}` : f.stage
      }`}
      homeTeam={f.home?.name || f.home_team}
      awayTeam={f.away?.name || f.away_team}
      homeScore={f.home_score ?? 0}
      awayScore={f.away_score ?? 0}
      pickStatus={pickStatus}
      pickStatusLabel={pickStatusLabel}
    />
  );
}

function SectionLabel({ children, accent }) {
  return (
    <div
      style={{
        font: '700 10px/1 var(--g4-font-mono)',
        letterSpacing: '0.07em',
        color: accent ? 'var(--g4-accent)' : 'var(--g4-text-muted)',
        margin: '6px 0 2px',
      }}
    >
      {children}
    </div>
  );
}

function Pill({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        appearance: 'none',
        border: active ? '1px solid transparent' : '1px solid var(--g4-border-strong)',
        background: active ? 'var(--g4-ink-block)' : 'var(--g4-surface)',
        color: active ? 'var(--g4-on-ink)' : 'var(--g4-text)',
        font: '600 12px/1 var(--g4-font-ui)',
        padding: '7px 13px',
        borderRadius: 'var(--g4-radius-pill)',
        cursor: 'pointer',
        flex: 'none',
      }}
    >
      {children}
    </button>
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
    padding: '18px 0 12px',
    borderBottom: '1px solid var(--g4-border)',
    margin: '0 var(--g4-gutter)',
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
  liveCount: {
    font: '800 10.5px/1 var(--g4-font-mono)',
    color: '#10B981',
    background: 'rgba(16, 185, 129, 0.14)',
    padding: '5px 9px',
    borderRadius: 999,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
  },
  pills: {
    display: 'flex',
    gap: 6,
    padding: '12px var(--g4-gutter)',
    overflowX: 'auto',
  },
  body: {
    padding: '0 var(--g4-gutter)',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  virtualBanner: {
    background: 'var(--g4-obsidian-card)',
    border: '1px solid var(--g4-obsidian-line)',
    color: 'var(--g4-obsidian-ink)',
    borderRadius: 14,
    padding: '12px 15px',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  virtualIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    background: 'rgba(16, 185, 129, 0.16)',
    color: '#10B981',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  virtualEyebrow: {
    font: '800 9.5px/1 var(--g4-font-mono)',
    letterSpacing: '0.08em',
    color: '#10B981',
    marginBottom: 3,
  },
  virtualHeadline: {
    font: '700 13px/1.3 var(--g4-font-ui)',
  },
  virtualGrupPill: {
    appearance: 'none',
    border: '1px solid rgba(255,255,255,0.18)',
    background: 'rgba(255,255,255,0.06)',
    color: '#FFFFFF',
    borderRadius: 999,
    padding: '6px 12px',
    font: '700 11.5px/1 var(--g4-font-mono)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    cursor: 'pointer',
  },
  liveCardWrap: {
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border-strong)',
    borderRadius: 14,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
  needHintBar: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '7px 12px',
    font: '700 11.5px/1.3 var(--g4-font-ui)',
  },
  pulseToggleBtn: {
    appearance: 'none',
    border: 'none',
    borderTop: '1px solid var(--g4-border-soft)',
    background: 'transparent',
    color: 'var(--g4-text-muted)',
    padding: '8px 12px',
    font: '700 11.5px/1.2 var(--g4-font-ui)',
    cursor: 'pointer',
    textAlign: 'left',
  },
  finishedRow: {
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 'var(--g4-radius-card-sm)',
    padding: '11px var(--g4-pad-card)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  upcomingRow: {
    appearance: 'none',
    width: '100%',
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 'var(--g4-radius-card-sm)',
    padding: '11px var(--g4-pad-card)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    cursor: 'pointer',
    boxSizing: 'border-box',
    color: 'var(--g4-text)',
  },
  finishedMeta: {
    display: 'block',
    font: '600 10px/1.2 var(--g4-font-mono)',
    color: 'var(--g4-text-muted)',
  },
  finishedScore: {
    display: 'block',
    font: '700 13px/1.3 var(--g4-font-ui)',
    marginTop: 2,
  },
  ptsPill: {
    font: '800 11.5px/1 var(--g4-font-mono)',
    padding: '5px 10px',
    borderRadius: 'var(--g4-radius-pill)',
    flex: 'none',
  },
  noPick: {
    font: '600 10.5px/1 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    flex: 'none',
  },
  linkPill: { font: '700 11.5px/1 var(--g4-font-ui)', flex: 'none' },
  hubLink: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    boxShadow: 'var(--g4-shadow-card)',
    font: '700 13px/1.2 var(--g4-font-ui)',
    padding: '14px 18px',
    borderRadius: 'var(--g4-radius-card)',
    cursor: 'pointer',
    width: '100%',
    marginTop: 6,
    boxSizing: 'border-box',
  },
  muted: {
    font: '500 13px/1.5 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    padding: '30px 0',
    textAlign: 'center',
  },
};
