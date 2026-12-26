/**
 * RapidPickDeck4a.jsx — Gibol v4 Smart Match Card Deck.
 *
 * Supports both single-competition matchdays AND cross-sport curated slates
 * ("Trio Hari Ini" & "Gibol 6"):
 *   - Full club names + shields + competition tags
 *   - 1-tap Quick Outcome Starter pills (1 / X / 2) + tactile [−] [score] [+] drums
 *   - Per-fixture sport skin resolution (Football drums alongside NBA margin bands)
 *   - Inline expandable `<MatchIntelDrawer4a />` (Form, H2H, Consensus, Bonus Props, Banter)
 *   - Floating sticky Save Dock when unsaved edits exist + 3-Pick Guest Streak Save Card
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { upsertPrediction, listPredictions } from '../api.js';
import {
  saveGuestPrediction,
  listGuestPredictions,
  shouldShowGuestSavePrompt,
  dismissGuestSavePrompt,
} from '../guestStore.js';
import { COMPETITIONS } from '../competitions.js';
import { skinForCompetition } from '../sportSkins.js';
import ClubShield4a, { dualClubMeshStyle } from './ClubShield4a.jsx';
import MatchIntelDrawer4a from './MatchIntelDrawer4a.jsx';
import { IconStar, IconCheck, IconChevronRight, IconSpark, SportIcon } from './icons4a.jsx';
import { formatMatchDayTime } from '../../lib/timezone.js';
import { promptPush, setPushTag } from '../../lib/push.js';

function maxDrumForSkin(skinKey, fixture) {
  const stage = String(fixture?.stage || '').toLowerCase();
  const comp = String(fixture?.league || '');
  if (skinKey === 'mlbb') return stage === 'final' || stage.includes('grand') ? 4 : 3;
  if (skinKey === 'badminton') return comp.includes('SUDIRMAN') ? 3 : 2;
  if (skinKey === 'voli') return 3;
  return 9;
}

function marginBandsForSkin(skinKey, fixture, tx) {
  const comp = String(fixture?.league || '');
  if (skinKey === 'footy') {
    if (comp.includes('NRL')) {
      return [
        { diff: 4, label: tx('1-6p', '1-6p') },
        { diff: 10, label: tx('7-12p', '7-12p') },
        { diff: 16, label: tx('13-18p', '13-18p') },
        { diff: 24, label: tx('19+p', '19+p') },
      ];
    }
    return [
      { diff: 6, label: tx('1-12p', '1-12p') },
      { diff: 18, label: tx('13-24p', '13-24p') },
      { diff: 32, label: tx('25-39p', '25-39p') },
      { diff: 48, label: tx('40+p', '40+p') },
    ];
  }
  return [
    { diff: 3, label: tx('1-5p', '1-5p') },
    { diff: 8, label: tx('6-10p', '6-10p') },
    { diff: 13, label: tx('11-15p', '11-15p') },
    { diff: 20, label: tx('16+p', '16+p') },
  ];
}

function deriveOutcome(h, a, allowDraw) {
  if (h == null || a == null) return null;
  if (h > a) return 'H';
  if (a > h) return 'A';
  return allowDraw ? 'D' : 'H';
}

export default function RapidPickDeck4a({
  fixtures = [],
  competitionKey,
  skin: defaultSkin,
  user,
  lang = 'id',
  effectiveTimeZone,
  showLeagueBadge = false,
  autoExpandFirst = false,
  onOpenDetail,
  onSaved,
}) {
  const navigate = useNavigate();
  const tx = (en, id) => (lang === 'id' ? id : en);

  const [drafts, setDrafts] = useState({});
  const [starByLeague, setStarByLeague] = useState({});
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [saving, setSaving] = useState(false);
  const [justSavedCount, setJustSavedCount] = useState(0);
  const [err, setErr] = useState('');
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [showPushPrompt, setShowPushPrompt] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const distinctLeagues = useMemo(() => {
    const s = new Set();
    for (const f of fixtures) {
      if (f?.league) s.add(f.league);
    }
    if (!s.size && competitionKey) s.add(competitionKey);
    return [...s];
  }, [fixtures, competitionKey]);

  useEffect(() => {
    if (autoExpandFirst && fixtures[0]?.id) {
      setExpandedIds(new Set([fixtures[0].id]));
    }
  }, [autoExpandFirst, fixtures]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let existing = [];
      if (user) {
        const responses = await Promise.all(
          distinctLeagues.map((lg) => listPredictions({ competition: lg, limit: 300 }))
        );
        if (cancelled) return;
        existing = responses.flatMap((r) => r?.predictions || []);
      } else {
        existing = listGuestPredictions();
      }
      const next = {};
      const nextStars = {};
      const fixSet = new Set(fixtures.map((f) => f.id));
      for (const p of existing) {
        if (!fixSet.has(p.fixture_id)) continue;
        next[p.fixture_id] = {
          outcome: p.picked_outcome || null,
          home: p.picked_home ?? null,
          away: p.picked_away ?? null,
          saved: true,
          dirty: false,
        };
        if (p.is_jagoan && p.league) {
          nextStars[p.league] = p.fixture_id;
        }
      }
      setDrafts(next);
      setStarByLeague(nextStars);
    })();
    return () => {
      cancelled = true;
    };
  }, [distinctLeagues, user, fixtures]);

  function resolveFixtureSkin(f) {
    const lg = f?.league || competitionKey;
    const comp = COMPETITIONS[lg];
    return skinForCompetition(lg, comp) || defaultSkin;
  }

  function applyQuickOutcome(fixture, targetOutcome) {
    const fSkin = resolveFixtureSkin(fixture);
    const isMargin = fSkin?.key === 'basket' || fSkin?.key === 'footy';
    if (isMargin) {
      pickMarginOutcome(fixture, targetOutcome === 'A' ? 'A' : 'H');
      return;
    }
    const scores =
      targetOutcome === 'H' ? [2, 1] : targetOutcome === 'A' ? [0, 1] : [1, 1];
    setJustSavedCount(0);
    setDrafts((prev) => ({
      ...prev,
      [fixture.id]: {
        home: scores[0],
        away: scores[1],
        outcome: targetOutcome,
        saved: prev[fixture.id]?.saved,
        dirty: true,
      },
    }));
  }

  function adjustDrum(fixture, side, delta) {
    const fSkin = resolveFixtureSkin(fixture);
    const allowDraw = (fSkin?.primaryLabels || []).some((o) => o.value === 'D');
    const maxVal = maxDrumForSkin(fSkin?.key, fixture);
    setJustSavedCount(0);
    setDrafts((prev) => {
      const cur = prev[fixture.id] || { home: null, away: null, outcome: null };
      let h = cur.home ?? 0;
      let a = cur.away ?? 0;
      if (cur.home == null && cur.away == null) {
        h = side === 'home' && delta > 0 ? 1 : 0;
        a = side === 'away' && delta > 0 ? 1 : 0;
      } else if (side === 'home') {
        h = Math.max(0, Math.min(maxVal, h + delta));
      } else {
        a = Math.max(0, Math.min(maxVal, a + delta));
      }
      if (!allowDraw && h === a) {
        if (side === 'home') h = Math.min(maxVal, h + 1);
        else a = Math.min(maxVal, a + 1);
      }
      return {
        ...prev,
        [fixture.id]: {
          home: h,
          away: a,
          outcome: deriveOutcome(h, a, allowDraw),
          saved: cur.saved,
          dirty: true,
        },
      };
    });
  }

  function pickMarginOutcome(fixture, nextOut, diffOverride = null) {
    const fSkin = resolveFixtureSkin(fixture);
    const bands = marginBandsForSkin(fSkin?.key, fixture, tx);
    setJustSavedCount(0);
    setDrafts((prev) => {
      const cur = prev[fixture.id] || {};
      const curDiff =
        cur.home != null && cur.away != null
          ? Math.abs(cur.home - cur.away)
          : bands[1].diff;
      const diff = diffOverride ?? curDiff;
      const [h, a] = nextOut === 'A' ? [100, 100 + diff] : [100 + diff, 100];
      return {
        ...prev,
        [fixture.id]: {
          outcome: nextOut,
          home: h,
          away: a,
          saved: cur.saved,
          dirty: true,
        },
      };
    });
  }

  function toggleStar(fixture) {
    const lg = fixture.league || competitionKey;
    const fSkin = resolveFixtureSkin(fixture);
    const isMargin = fSkin?.key === 'basket' || fSkin?.key === 'footy';
    setJustSavedCount(0);
    setStarByLeague((prev) => {
      const curStar = prev[lg];
      const nextStar = curStar === fixture.id ? null : fixture.id;
      setDrafts((d) => {
        const copy = { ...d };
        if (curStar && copy[curStar]) {
          copy[curStar] = { ...copy[curStar], dirty: true };
        }
        const cur = copy[fixture.id];
        if (!cur) {
          copy[fixture.id] = {
            outcome: 'H',
            home: isMargin ? 108 : 2,
            away: isMargin ? 100 : 1,
            dirty: true,
          };
        } else {
          copy[fixture.id] = { ...cur, dirty: true };
        }
        return copy;
      });
      return { ...prev, [lg]: nextStar };
    });
  }

  function toggleIntel(fixtureId) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(fixtureId)) next.delete(fixtureId);
      else next.add(fixtureId);
      return next;
    });
  }

  const readyRows = useMemo(
    () => fixtures.filter((f) => Boolean(drafts[f.id]?.outcome)),
    [fixtures, drafts]
  );

  const dirtyRows = useMemo(
    () => fixtures.filter((f) => Boolean(drafts[f.id]?.outcome && drafts[f.id]?.dirty)),
    [fixtures, drafts]
  );

  async function handleSaveAll() {
    const toSave = dirtyRows.length > 0 ? dirtyRows : readyRows;
    if (!toSave.length || saving) return;
    setSaving(true);
    setErr('');
    let okCount = 0;

    for (const f of toSave) {
      const d = drafts[f.id];
      if (!d?.outcome) continue;
      const lg = f.league || competitionKey;
      const payload = {
        fixture_id: f.id,
        league: lg,
        matchday: f.matchday,
        picked_outcome: d.outcome,
        is_jagoan: starByLeague[lg] === f.id,
        ...(d.home != null && d.away != null
          ? { picked_home: d.home, picked_away: d.away }
          : {}),
      };
      if (user) {
        const res = await upsertPrediction(payload);
        if (res?.ok) okCount += 1;
        else setErr(String(res?.error || tx('Failed to save a pick', 'Gagal menyimpan salah satu tebakan')));
      } else {
        saveGuestPrediction(payload);
        okCount += 1;
      }
    }

    setDrafts((prev) => {
      const copy = { ...prev };
      for (const f of toSave) {
        if (copy[f.id]) copy[f.id] = { ...copy[f.id], saved: true, dirty: false };
      }
      return copy;
    });
    setSaving(false);
    setJustSavedCount(okCount);
    if (!user && shouldShowGuestSavePrompt()) {
      setShowGuestPrompt(true);
    }
    const savedJagoan = toSave.some((f) => starByLeague[f.league || competitionKey] === f.id);
    if (savedJagoan && okCount > 0) {
      try {
        const alreadyOn = localStorage.getItem('gibol:push:playoff_lock') === 'on';
        const dismissed = sessionStorage.getItem('gibol:push:jagoan_dismissed') === '1';
        if (!alreadyOn && !dismissed) {
          setShowPushPrompt(true);
        }
      } catch {
        // storage unavailable
      }
    }
    if (toSave[0]?.id) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(toSave[0].id);
        return next;
      });
    }
    onSaved?.(toSave.map((f) => f.id));
  }

  if (!fixtures.length) return null;

  return (
    <div style={S.wrap}>
      <div className="g4-cards-grid">
        {fixtures.map((f) => {
          const d = drafts[f.id] || {};
          const lg = f.league || competitionKey;
          const comp = COMPETITIONS[lg];
          const fSkin = resolveFixtureSkin(f);
          const isMargin = fSkin?.key === 'basket' || fSkin?.key === 'footy';
          const allowDraw = (fSkin?.primaryLabels || []).some((o) => o.value === 'D');
          const isStar = starByLeague[lg] === f.id;
          const isExpanded = expandedIds.has(f.id);
          const timeStr = formatMatchDayTime(f.kickoff_at, lang, effectiveTimeZone);
          const bands = isMargin ? marginBandsForSkin(fSkin?.key, f, tx) : [];
          const curDiff =
            d.home != null && d.away != null ? Math.abs(d.home - d.away) : null;
          const homeDisplay = f.home?.name || f.home_team;
          const awayDisplay = f.away?.name || f.away_team;
          const compShort = lang === 'id' ? comp?.labelShort?.id || comp?.labelI18n?.id : comp?.labelShort?.en || comp?.labelI18n?.en;

          return (
            <div
              key={f.id}
              style={{
                ...S.card,
                ...dualClubMeshStyle(f.home_team, f.away_team, { alpha: 0.13 }),
                ...(d.outcome ? S.cardPicked : null),
              }}
            >
              <div style={S.cardTop}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: fSkin?.accentHex || 'var(--g4-accent)' }}>
                  <SportIcon sport={fSkin?.key} size={13} />
                  {showLeagueBadge && compShort ? `${compShort} · ` : ''}
                  R{f.matchday ?? 1} · {timeStr}
                </span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {d.saved && !d.dirty && (
                    <span style={S.lockedMiniBadge}>
                      <IconCheck size={11} /> {tx('Locked', 'Tersimpan')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleStar(f)}
                    aria-pressed={isStar}
                    title={tx('Star Jagoan x2 (double points)', 'Bintang Jagoan x2 (poin ganda)')}
                    style={{
                      ...S.starBtn,
                      ...(isStar ? S.starBtnOn : null),
                    }}
                  >
                    <IconStar size={12} filled={isStar} />
                    <span>x2</span>
                  </button>
                  {onOpenDetail && (
                    <button
                      type="button"
                      onClick={() => onOpenDetail(f)}
                      aria-label={tx('Open full pick sheet', 'Buka lembar tebakan lengkap')}
                      style={S.detailBtn}
                    >
                      <IconChevronRight size={14} />
                    </button>
                  )}
                </div>
              </div>

              {isMargin ? (
                <div style={S.marginBlock}>
                  <div style={S.winnerRow}>
                    {[
                      { val: 'H', code: f.home_team, label: homeDisplay },
                      { val: 'A', code: f.away_team, label: awayDisplay },
                    ].map((side) => {
                      const active = d.outcome === side.val;
                      return (
                        <button
                          key={side.val}
                          type="button"
                          onClick={() => pickMarginOutcome(f, side.val)}
                          style={{
                            ...S.teamSelectBtn,
                            ...(active ? S.teamSelectBtnOn : null),
                          }}
                        >
                          <ClubShield4a name={side.label} code={side.code} size={22} />
                          <span style={S.teamNameTrunc}>{side.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={S.bandRow}>
                    {bands.map((b) => {
                      const active = Boolean(d.outcome && curDiff === b.diff);
                      return (
                        <button
                          key={b.diff}
                          type="button"
                          onClick={() => pickMarginOutcome(f, d.outcome || 'H', b.diff)}
                          style={{
                            ...S.bandChip,
                            ...(active ? S.bandChipOn : null),
                          }}
                        >
                          {b.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <>
                  <div style={S.drumRows}>
                    {[
                      { key: 'home', code: f.home_team, label: homeDisplay, val: d.home },
                      { key: 'away', code: f.away_team, label: awayDisplay, val: d.away },
                    ].map((row) => (
                      <div key={row.key} style={S.drumRow}>
                        <div style={S.clubCell}>
                          <ClubShield4a name={row.label} code={row.code} size={24} />
                          <div style={{ minWidth: 0 }}>
                            <div style={S.clubLabel}>{row.label}</div>
                            {row.label !== row.code && (
                              <div style={S.clubSubCode}>{row.code}</div>
                            )}
                          </div>
                        </div>
                        <div style={S.stepper}>
                          <button
                            type="button"
                            className="g4-drum-btn"
                            aria-label={tx(`Decrease ${row.label} score`, `Kurangi skor ${row.label}`)}
                            onClick={() => adjustDrum(f, row.key, -1)}
                          >
                            −
                          </button>
                          <span className="g4-tabular" style={S.scoreReadout}>
                            {row.val == null ? '–' : row.val}
                          </span>
                          <button
                            type="button"
                            className="g4-drum-btn"
                            aria-label={tx(`Increase ${row.label} score`, `Tambah skor ${row.label}`)}
                            onClick={() => adjustDrum(f, row.key, 1)}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 1-Tap Quick Outcome Starter Strip */}
                  <div style={S.quickOutcomeRow}>
                    <button
                      type="button"
                      onClick={() => applyQuickOutcome(f, 'H')}
                      style={{
                        ...S.quickPill,
                        ...(d.outcome === 'H' ? S.quickPillActive : null),
                      }}
                    >
                      {f.home_team} {tx('Win', 'Menang')}
                    </button>
                    {allowDraw && (
                      <button
                        type="button"
                        onClick={() => applyQuickOutcome(f, 'D')}
                        style={{
                          ...S.quickPill,
                          ...(d.outcome === 'D' ? S.quickPillActive : null),
                        }}
                      >
                        {tx('Draw', 'Seri')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => applyQuickOutcome(f, 'A')}
                      style={{
                        ...S.quickPill,
                        ...(d.outcome === 'A' ? S.quickPillActive : null),
                      }}
                    >
                      {f.away_team} {tx('Win', 'Menang')}
                    </button>
                  </div>
                </>
              )}

              {/* Inline Match Intel, Consensus, Bonus Props & Banter Trigger */}
              <div style={S.cardFooterRow}>
                <button
                  type="button"
                  onClick={() => toggleIntel(f.id)}
                  style={S.intelToggleBtn}
                >
                  <IconSpark size={12} style={{ color: 'var(--g4-scarlet-soft)' }} />
                  <span>
                    {isExpanded
                      ? tx('Hide Form, Consensus & Bonus ▴', 'Tutup Statistik, Bonus & Reaksi ▴')
                      : d.outcome
                      ? tx('View Public Split, Form & Bonus +2 ▾', 'Lihat Suara Publik, Performa & Bonus +2 ▾')
                      : tx('Form, H2H, Bonus Call & Reactions ▾', 'Performa, H2H, Tebakan Bonus & Reaksi ▾')}
                  </span>
                </button>
              </div>

              {isExpanded && (
                <MatchIntelDrawer4a
                  fixture={f}
                  skinKey={fSkin?.key}
                  user={user}
                  lang={lang}
                  viewerPicked={Boolean(d.outcome)}
                  pickedOutcome={d.outcome}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Contextual 1-Tap Jagoan x2 Alert Opt-In (Zero Cold-Load SDK Footprint) */}
      {showPushPrompt && (
        <div style={S.pushPromptCard}>
          <div style={{ flex: 1, minWidth: 210 }}>
            <div style={S.pushEyebrow}>
              {tx('JAGOAN X2 KICKOFF & SCORE ALERT', 'PENGINGAT JAGOAN X2')}
            </div>
            <div style={S.guestTitle}>
              {tx(
                'Get a quick alert when your Jagoan x2 match kicks off and settles?',
                'Aktifkan pengingat saat laga Jagoan x2 pilihanmu mulai dan skor resmi keluar?'
              )}
            </div>
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              disabled={pushBusy}
              onClick={async () => {
                setPushBusy(true);
                try {
                  const perm = await promptPush();
                  if (perm) {
                    await setPushTag('playoff_lock', 'on');
                    localStorage.setItem('gibol:push:playoff_lock', 'on');
                  } else {
                    sessionStorage.setItem('gibol:push:jagoan_dismissed', '1');
                  }
                } catch {
                  // ignore unsupported browser environments
                }
                setPushBusy(false);
                setShowPushPrompt(false);
              }}
              style={S.saveBtn}
            >
              {pushBusy
                ? tx('Enabling…', 'Mengaktifkan…')
                : tx('Enable Alert', 'Nyalakan Pengingat')}
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.setItem('gibol:push:jagoan_dismissed', '1');
                } catch {}
                setShowPushPrompt(false);
              }}
              style={S.dismissBtn}
            >
              {tx('Later', 'Nanti')}
            </button>
          </div>
        </div>
      )}

      {/* 3-Pick Guest Streak & Clan Conversion Slide-Up (Zero Hard Wall) */}
      {!user && showGuestPrompt && (
        <div style={S.guestSaveCard}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={S.guestEyebrow}>
              {tx('STREAK ACTIVE · SAVE ACROSS DEVICES', 'STREAK AKTIF · SIMPAN PERMANEN')}
            </div>
            <div style={S.guestTitle}>
              {tx(
                'Your picks & daily streak are live! Save them to an account & join a Supporter Clan in 1 tap.',
                'Tebakan & streak harianmu sudah aktif! Simpan permanen & bela Klub Suporter favoritmu dalam 1 ketuk.'
              )}
            </div>
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => navigate('/masuk?next=/')}
              style={S.saveBtn}
            >
              {tx('Save Streak Free →', 'Simpan Streak Gratis →')}
            </button>
            <button
              type="button"
              onClick={() => {
                dismissGuestSavePrompt();
                setShowGuestPrompt(false);
              }}
              style={S.dismissBtn}
            >
              {tx('Later', 'Nanti')}
            </button>
          </div>
        </div>
      )}

      {/* Batch Lock Action Bar (Pins dynamically when dirty edits exist) */}
      <div
        style={{
          ...S.batchBar,
          ...(dirtyRows.length > 0 ? S.batchBarFloating : null),
        }}
      >
        <div style={S.batchMeta}>
          <span className="g4-tabular" style={S.batchCount}>
            {tx(
              `${readyRows.length} / ${fixtures.length} ready`,
              `${readyRows.length} / ${fixtures.length} laga terisi`
            )}
          </span>
          {justSavedCount > 0 && dirtyRows.length === 0 && (
            <span style={S.savedBadge}>
              <IconCheck size={13} />
              {tx(`Locked (${justSavedCount}) · +${justSavedCount * 10} XP`, `Terkunci (${justSavedCount}) · +${justSavedCount * 10} XP`)}
            </span>
          )}
          {err && <span style={S.errBadge}>{err}</span>}
        </div>
        <button
          type="button"
          disabled={readyRows.length === 0 || saving}
          onClick={handleSaveAll}
          style={{
            ...S.saveBtn,
            opacity: readyRows.length === 0 || saving ? 0.48 : 1,
            cursor: readyRows.length === 0 || saving ? 'default' : 'pointer',
          }}
        >
          <IconCheck size={15} />
          <span>
            {saving
              ? tx('Locking picks…', 'Mengunci prediksi…')
              : dirtyRows.length > 0
              ? tx(`Lock ${dirtyRows.length} Picks (+${dirtyRows.length * 10} XP)`, `Kunci ${dirtyRows.length} Prediksi (+${dirtyRows.length * 10} XP)`)
              : tx('Update Saved Picks', 'Perbarui Semua Prediksi')}
          </span>
        </button>
      </div>
    </div>
  );
}

const S = {
  wrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  card: {
    backgroundColor: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 'var(--g4-radius-card)',
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 9,
    boxShadow: 'var(--g4-shadow-card)',
  },
  cardPicked: {
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  cardTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    font: '700 10.5px/1 var(--g4-font-mono)',
    letterSpacing: '0.03em',
  },
  lockedMiniBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 3,
    padding: '3px 7px',
    borderRadius: 999,
    background: 'var(--g4-win-bg)',
    color: 'var(--g4-win)',
    font: '700 10px/1 var(--g4-font-ui)',
  },
  starBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface-2)',
    color: 'var(--g4-text-muted)',
    borderRadius: 999,
    padding: '4px 8px',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    font: '700 10.5px/1 var(--g4-font-mono)',
    cursor: 'pointer',
  },
  starBtnOn: {
    background: 'var(--g4-accent)',
    borderColor: 'var(--g4-accent)',
    color: '#FFFFFF',
  },
  detailBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-surface-2)',
    color: 'var(--g4-text-muted)',
    borderRadius: 7,
    width: 24,
    height: 24,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    cursor: 'pointer',
  },
  drumRows: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  drumRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  clubCell: {
    display: 'flex',
    alignItems: 'center',
    gap: 9,
    minWidth: 0,
    flex: 1,
  },
  clubLabel: {
    font: '700 14px/1.2 var(--g4-font-ui)',
    color: 'var(--g4-text)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  clubSubCode: {
    font: '600 10px/1.1 var(--g4-font-mono)',
    color: 'var(--g4-muted)',
    marginTop: 1,
  },
  stepper: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  scoreReadout: {
    width: 26,
    textAlign: 'center',
    font: '800 18px/1 var(--g4-font-display)',
    color: 'var(--g4-text)',
  },
  quickOutcomeRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(76px, 1fr))',
    gap: 6,
    marginTop: 2,
  },
  quickPill: {
    appearance: 'none',
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-bg)',
    color: 'var(--g4-text-muted)',
    borderRadius: 8,
    padding: '5px 8px',
    font: '700 11px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    textAlign: 'center',
  },
  quickPillActive: {
    borderColor: 'var(--g4-win)',
    background: 'var(--g4-win-bg)',
    color: 'var(--g4-win)',
  },
  cardFooterRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    borderTop: '1px solid var(--g4-border-soft)',
  },
  intelToggleBtn: {
    appearance: 'none',
    border: 'none',
    background: 'transparent',
    color: 'var(--g4-text-muted)',
    padding: '3px 0',
    font: '700 11.5px/1.2 var(--g4-font-ui)',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
  },
  marginBlock: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  winnerRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: 8,
  },
  teamSelectBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-bg)',
    color: 'var(--g4-text)',
    borderRadius: 10,
    padding: '8px 10px',
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    font: '700 13px/1.15 var(--g4-font-ui)',
    cursor: 'pointer',
    minWidth: 0,
  },
  teamSelectBtnOn: {
    background: 'var(--g4-accent)',
    borderColor: 'var(--g4-accent)',
    color: '#FFFFFF',
  },
  teamNameTrunc: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  bandRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: 6,
  },
  bandChip: {
    appearance: 'none',
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-surface-2)',
    color: 'var(--g4-text-muted)',
    borderRadius: 8,
    padding: '6px 4px',
    font: '700 11px/1 var(--g4-font-mono)',
    cursor: 'pointer',
    textAlign: 'center',
  },
  bandChipOn: {
    background: 'var(--g4-win-bg)',
    borderColor: 'var(--g4-win)',
    color: 'var(--g4-win)',
  },
  guestSaveCard: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: '13px 16px',
    borderRadius: 14,
    background: 'var(--g4-obsidian-card)',
    border: '1.5px solid var(--g4-scarlet-soft)',
    color: 'var(--g4-obsidian-ink)',
  },
  pushPromptCard: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: '12px 15px',
    borderRadius: 14,
    background: 'var(--g4-obsidian-card)',
    border: '1.5px solid rgba(250, 204, 21, 0.55)',
    color: 'var(--g4-obsidian-ink)',
  },
  pushEyebrow: {
    font: '800 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.08em',
    color: '#FACC15',
    marginBottom: 4,
  },
  guestEyebrow: {
    font: '800 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.08em',
    color: 'var(--g4-scarlet-soft)',
    marginBottom: 4,
  },
  guestTitle: {
    font: '700 13.5px/1.35 var(--g4-font-ui)',
  },
  dismissBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-obsidian-line)',
    background: 'transparent',
    color: 'var(--g4-obsidian-muted)',
    borderRadius: 10,
    padding: '10px 12px',
    font: '600 12px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  batchBar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border-strong)',
    borderRadius: 12,
    padding: '11px 15px',
  },
  batchBarFloating: {
    position: 'sticky',
    bottom: 70,
    zIndex: 35,
    boxShadow: 'var(--g4-shadow-elev)',
    borderColor: 'var(--g4-accent)',
  },
  batchMeta: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  batchCount: {
    font: '700 12.5px/1.2 var(--g4-font-mono)',
    color: 'var(--g4-text)',
  },
  savedBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    font: '700 11.5px/1 var(--g4-font-ui)',
    color: 'var(--g4-win)',
    background: 'var(--g4-win-bg)',
    padding: '4px 8px',
    borderRadius: 999,
  },
  errBadge: {
    font: '600 11.5px/1.2 var(--g4-font-ui)',
    color: 'var(--g4-lose)',
  },
  saveBtn: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-accent)',
    color: '#FFFFFF',
    borderRadius: 10,
    padding: '10px 16px',
    font: '700 13px/1 var(--g4-font-ui)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    cursor: 'pointer',
  },
};
