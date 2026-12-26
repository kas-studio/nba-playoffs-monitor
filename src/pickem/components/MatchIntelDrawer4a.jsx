/**
 * MatchIntelDrawer4a.jsx — Inline Pre-Match Intel, Post-Pick Consensus Reveal,
 * 1-Tap Bonus Micro-Calls & Non-Toxic Match Banter Drawer (Gibol v4.0).
 *
 * Keeps fans inside Gibol instead of bouncing to external score apps:
 *   1. Last-5 Form Pills (W/D/L), Standings Rank (#1 vs #4), and H2H record.
 *   2. Instant Post-Pick Community Consensus Bar (highlights Underdog x1.5).
 *   3. Sport-Native 1-Tap Bonus Micro-Calls & Gibol 6 Golden Goal Tiebreaker.
 *   4. Structured Quick Banter Chips & short 120c match reactions.
 */

import { useEffect, useState } from 'react';
import {
  getFixtureIntel,
  upsertMicroCall,
  postMatchBanter,
} from '../api.js';
import {
  getGuestMicroCalls,
  saveGuestMicroCall,
  getGuestCareer,
} from '../guestStore.js';
import {
  BANTER_CHIPS,
  BANTER_CHIP_MAP,
  buildMicroPropsForFixture,
} from '../career4a.js';
import { IconCheck, IconSpark } from './icons4a.jsx';

const FORM_COLORS = {
  W: { bg: 'rgba(16, 185, 129, 0.18)', fg: '#10B981', border: 'rgba(16, 185, 129, 0.4)' },
  D: { bg: 'rgba(148, 163, 184, 0.16)', fg: '#94A3B8', border: 'rgba(148, 163, 184, 0.35)' },
  L: { bg: 'rgba(248, 113, 113, 0.16)', fg: '#F87171', border: 'rgba(248, 113, 113, 0.35)' },
};

function FormDots({ items = [] }) {
  if (!items.length) {
    return <span style={{ font: '500 11px/1 var(--g4-font-mono)', color: 'var(--g4-muted)' }}>-</span>;
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      {items.map((it, idx) => {
        const tone = FORM_COLORS[it.res] || FORM_COLORS.D;
        return (
          <span
            key={`${it.opp}-${idx}`}
            title={`${it.res} vs ${it.opp} (${it.score})`}
            style={{
              width: 19,
              height: 19,
              borderRadius: 5,
              background: tone.bg,
              color: tone.fg,
              border: `1px solid ${tone.border}`,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              font: '800 10px/1 var(--g4-font-mono)',
            }}
          >
            {it.res}
          </span>
        );
      })}
    </span>
  );
}

export default function MatchIntelDrawer4a({
  fixture,
  skinKey = 'bola',
  user,
  lang = 'id',
  viewerPicked = false,
  pickedOutcome = null,
}) {
  const tx = (en, id) => (lang === 'id' ? id : en);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [myProps, setMyProps] = useState(() => getGuestMicroCalls(fixture?.id));
  const [propSaving, setPropSaving] = useState('');
  const [banterItems, setBanterItems] = useState([]);
  const [noteDraft, setNoteDraft] = useState('');
  const [selectedChip, setSelectedChip] = useState('yakin_tembus');
  const [postingBanter, setPostingBanter] = useState(false);
  const [banterFeedback, setBanterFeedback] = useState('');

  useEffect(() => {
    if (!fixture?.id) return undefined;
    let cancelled = false;
    setLoading(true);
    getFixtureIntel({ fixture_id: fixture.id, viewer_picked: viewerPicked }).then((res) => {
      if (cancelled) return;
      if (res?.ok) {
        setData(res);
        setBanterItems(res.banter || []);
        setMyProps((prev) => ({
          ...getGuestMicroCalls(fixture.id),
          ...prev,
          ...(res.my_micro_calls || {}),
        }));
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fixture?.id, viewerPicked, user?.id]);

  const microProps = buildMicroPropsForFixture(fixture, skinKey, lang);
  const homeLabel = fixture?.home?.name || fixture?.home_team || 'HOME';
  const awayLabel = fixture?.away?.name || fixture?.away_team || 'AWAY';

  async function handleSelectMicro(propKey, val) {
    if (!fixture?.id || propSaving) return;
    setPropSaving(`${propKey}:${val}`);
    setMyProps((prev) => ({ ...prev, [propKey]: val }));
    if (user) {
      await upsertMicroCall({
        fixture_id: fixture.id,
        prop_key: propKey,
        picked_value: val,
      });
    } else {
      saveGuestMicroCall({
        fixture_id: fixture.id,
        prop_key: propKey,
        picked_value: val,
      });
    }
    setPropSaving('');
  }

  async function handlePostBanter(chipOverride) {
    if (!fixture?.id || postingBanter) return;
    const code = chipOverride || selectedChip;
    setPostingBanter(true);
    setBanterFeedback('');
    const guestCareer = getGuestCareer();
    const res = await postMatchBanter({
      scope_type: 'fixture',
      scope_id: fixture.id,
      chip_code: code,
      note: chipOverride ? '' : noteDraft.trim(),
      clan_slug: guestCareer?.clan_slug || undefined,
    });
    setPostingBanter(false);
    if (res?.ok && res.item) {
      setBanterItems((prev) => [res.item, ...prev].slice(0, 12));
      if (!chipOverride) setNoteDraft('');
      setBanterFeedback(tx('Reaction posted!', 'Komentar tayang!'));
      setTimeout(() => setBanterFeedback(''), 2000);
    }
  }

  const intel = data?.intel;
  const consensus = data?.consensus;
  const outcomes = consensus?.outcomes || null;

  return (
    <div style={S.drawer}>
      {/* 1. PRE-MATCH INTEL: Rank, Form (Last 5) & H2H */}
      <div style={S.intelGrid}>
        <div style={S.teamFormBox}>
          <div style={S.teamFormHead}>
            <span style={S.teamCode}>{fixture?.home_team}</span>
            {intel?.home?.rank && (
              <span style={S.rankBadge}>#{intel.home.rank}</span>
            )}
            {intel?.home?.played > 0 && (
              <span style={S.recordMeta}>
                {intel.home.wins}W-{intel.home.draws}D-{intel.home.losses}L
              </span>
            )}
          </div>
          <FormDots items={intel?.home?.last5 || []} />
        </div>

        <div style={S.h2hCenterBox}>
          <span style={S.h2hEyebrow}>H2H</span>
          {loading ? (
            <span style={S.recordMeta}>...</span>
          ) : intel?.h2h?.meetings > 0 ? (
            <span style={S.h2hNumbers}>
              {intel.h2h.home_wins}W · {intel.h2h.draws}D · {intel.h2h.away_wins}W
            </span>
          ) : (
            <span style={S.recordMeta}>{tx('First meeting', 'Pertemuan baru')}</span>
          )}
        </div>

        <div style={{ ...S.teamFormBox, alignItems: 'flex-end', textAlign: 'right' }}>
          <div style={S.teamFormHead}>
            {intel?.away?.played > 0 && (
              <span style={S.recordMeta}>
                {intel.away.wins}W-{intel.away.draws}D-{intel.away.losses}L
              </span>
            )}
            {intel?.away?.rank && (
              <span style={S.rankBadge}>#{intel.away.rank}</span>
            )}
            <span style={S.teamCode}>{fixture?.away_team}</span>
          </div>
          <FormDots items={intel?.away?.last5 || []} />
        </div>
      </div>

      {/* 2. COMMUNITY CONSENSUS REVEAL (Unlocks immediately after player picks!) */}
      <div style={S.consensusBox}>
        <div style={S.subRowHead}>
          <span style={S.subTitle}>
            {tx('COMMUNITY CONSENSUS', 'SUARA PUBLIK GIBOL')}
          </span>
          {consensus?.total_picks > 0 && (
            <span style={S.recordMeta}>
              {tx(`${consensus.total_picks} picks locked`, `${consensus.total_picks} prediksi masuk`)}
            </span>
          )}
        </div>

        {!viewerPicked && !data?.locked ? (
          <div style={S.teaseBar}>
            <IconSpark size={13} style={{ color: 'var(--g4-scarlet-soft)' }} />
            <span>
              {tx(
                'Pick a score above to reveal the community split & Underdog x1.5 opportunities.',
                'Pilih skor di atas untuk membuka persentase publik & peluang Underdog x1.5.'
              )}
            </span>
          </div>
        ) : outcomes && consensus?.total_picks > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={S.splitBarTrack}>
              {outcomes.H && outcomes.H.pct > 0 && (
                <div style={{ width: `${Math.max(8, outcomes.H.pct)}%`, background: 'var(--g4-scarlet-soft)', height: '100%' }} />
              )}
              {outcomes.D && outcomes.D.pct > 0 && (
                <div style={{ width: `${Math.max(8, outcomes.D.pct)}%`, background: '#64748B', height: '100%' }} />
              )}
              {outcomes.A && outcomes.A.pct > 0 && (
                <div style={{ width: `${Math.max(8, outcomes.A.pct)}%`, background: '#38BDF8', height: '100%' }} />
              )}
            </div>
            <div style={S.splitLegendRow}>
              <span style={{ color: pickedOutcome === 'H' ? 'var(--g4-scarlet-soft)' : 'var(--g4-text)', fontWeight: 700 }}>
                {fixture?.home_team} {outcomes.H?.pct ?? 0}%
                {outcomes.H?.is_underdog ? ' ⚡x1.5' : ''}
              </span>
              {outcomes.D && (
                <span style={{ color: pickedOutcome === 'D' ? '#FACC15' : 'var(--g4-text-muted)', fontWeight: 600 }}>
                  {tx('Draw', 'Seri')} {outcomes.D?.pct ?? 0}%
                  {outcomes.D?.is_underdog ? ' ⚡x1.5' : ''}
                </span>
              )}
              <span style={{ color: pickedOutcome === 'A' ? '#38BDF8' : 'var(--g4-text)', fontWeight: 700 }}>
                {fixture?.away_team} {outcomes.A?.pct ?? 0}%
                {outcomes.A?.is_underdog ? ' ⚡x1.5' : ''}
              </span>
            </div>
          </div>
        ) : (
          <div style={S.teaseBar}>
            <IconCheck size={13} style={{ color: '#10B981' }} />
            <span>
              {tx(
                `You are among the first callers on ${homeLabel} vs ${awayLabel}!`,
                `Kamu termasuk penebak pertama di laga ${homeLabel} vs ${awayLabel}!`
              )}
            </span>
          </div>
        )}
      </div>

      {/* 3. 1-TAP BONUS MICRO-CALLS & GIBOL 6 GOLDEN GOAL */}
      {fixture?.status !== 'final' && microProps.length > 0 && (
        <div style={S.propsStack}>
          {microProps.map((prop) => {
            const chosen = myProps?.[prop.key] || null;
            const tallies = data?.micro_summary?.[prop.key] || {};
            return (
              <div key={prop.key} style={S.propBox}>
                <div style={S.subRowHead}>
                  <span style={S.propTitle}>{prop.title}</span>
                  <span style={S.propBadge}>{prop.badge}</span>
                </div>
                <div style={S.propOptionsRow}>
                  {prop.options.map((opt) => {
                    const active = chosen === opt.value;
                    const count = tallies[opt.value] || 0;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSelectMicro(prop.key, opt.value)}
                        style={{
                          ...S.propBtn,
                          ...(active ? S.propBtnActive : null),
                        }}
                      >
                        <span>{opt.label}</span>
                        {count > 0 && (
                          <span style={{ opacity: 0.72, fontSize: 10 }}>({count})</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. QUICK SUPPORTER BANTER CHIPS & REACTIONS */}
      <div style={S.banterBox}>
        <div style={S.subRowHead}>
          <span style={S.subTitle}>{tx('MATCHDAY BANTER & REACTIONS', 'REAKSI & KOMENTAR LAGA')}</span>
          {banterFeedback && <span style={{ color: '#10B981', font: '700 11px/1 var(--g4-font-ui)' }}>{banterFeedback}</span>}
        </div>

        <div style={S.chipScrollRow}>
          {BANTER_CHIPS.slice(0, 5).map((chip) => (
            <button
              key={chip.code}
              type="button"
              disabled={postingBanter}
              onClick={() => {
                setSelectedChip(chip.code);
                handlePostBanter(chip.code);
              }}
              style={{
                ...S.banterChipBtn,
                ...(selectedChip === chip.code ? S.banterChipActive : null),
              }}
            >
              <span>{chip.tag}</span>
              <span>{chip.label[lang] || chip.label.id}</span>
            </button>
          ))}
        </div>

        <div style={S.noteInputRow}>
          <input
            type="text"
            value={noteDraft}
            maxLength={110}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder={tx('Drop a quick 1-line football take...', 'Tulis komentar singkat prediksi laga ini...')}
            style={S.noteInput}
          />
          <button
            type="button"
            disabled={!noteDraft.trim() || postingBanter}
            onClick={() => handlePostBanter(null)}
            style={{
              ...S.sendBtn,
              opacity: noteDraft.trim() ? 1 : 0.45,
            }}
          >
            {tx('Post', 'Kirim')}
          </button>
        </div>

        {banterItems.length > 0 && (
          <div style={S.banterFeed}>
            {banterItems.slice(0, 4).map((item) => {
              const chipMeta = BANTER_CHIP_MAP[item.chip_code] || BANTER_CHIPS[0];
              return (
                <div key={item.id} style={S.banterRow}>
                  <span style={S.banterAuthor}>{item.author_name}</span>
                  <span style={S.banterTagPill}>
                    {chipMeta.tag} {chipMeta.label[lang] || chipMeta.label.id}
                  </span>
                  {item.note && <span style={S.banterNote}>{item.note}</span>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const S = {
  drawer: {
    marginTop: 10,
    paddingTop: 11,
    borderTop: '1px dashed var(--g4-border)',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  intelGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
    alignItems: 'center',
    gap: 8,
    background: 'var(--g4-bg)',
    border: '1px solid var(--g4-border)',
    borderRadius: 10,
    padding: '9px 11px',
  },
  teamFormBox: {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    minWidth: 0,
  },
  teamFormHead: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  teamCode: {
    font: '800 11.5px/1 var(--g4-font-mono)',
    color: 'var(--g4-text)',
  },
  rankBadge: {
    font: '700 10px/1 var(--g4-font-mono)',
    padding: '2px 5px',
    borderRadius: 4,
    background: 'rgba(56, 189, 248, 0.15)',
    color: 'var(--g4-cyan)',
  },
  recordMeta: {
    font: '600 10.5px/1.2 var(--g4-font-mono)',
    color: 'var(--g4-muted)',
  },
  h2hCenterBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
    padding: '0 8px',
    borderLeft: '1px solid var(--g4-border)',
    borderRight: '1px solid var(--g4-border)',
  },
  h2hEyebrow: {
    font: '800 9.5px/1 var(--g4-font-mono)',
    letterSpacing: '0.08em',
    color: 'var(--g4-muted)',
  },
  h2hNumbers: {
    font: '700 10.5px/1 var(--g4-font-mono)',
    color: 'var(--g4-text)',
    whiteSpace: 'nowrap',
  },
  consensusBox: {
    background: 'var(--g4-bg)',
    border: '1px solid var(--g4-border)',
    borderRadius: 10,
    padding: '9px 11px',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  subRowHead: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  subTitle: {
    font: '800 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.07em',
    color: 'var(--g4-text-muted)',
  },
  teaseBar: {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    font: '500 12px/1.35 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
  },
  splitBarTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
    display: 'flex',
    gap: 2,
    background: 'var(--g4-surface-2)',
  },
  splitLegendRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    font: '600 11px/1 var(--g4-font-mono)',
  },
  propsStack: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: 8,
  },
  propBox: {
    background: 'var(--g4-bg)',
    border: '1px solid var(--g4-border)',
    borderRadius: 10,
    padding: '9px 11px',
    display: 'flex',
    flexDirection: 'column',
    gap: 7,
  },
  propTitle: {
    font: '700 12px/1.25 var(--g4-font-ui)',
    color: 'var(--g4-text)',
  },
  propBadge: {
    font: '800 9.5px/1 var(--g4-font-mono)',
    padding: '3px 6px',
    borderRadius: 999,
    background: 'rgba(250, 204, 21, 0.16)',
    color: 'var(--g4-gold)',
    whiteSpace: 'nowrap',
  },
  propOptionsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  propBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    borderRadius: 8,
    padding: '6px 10px',
    font: '700 11.5px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
  },
  propBtnActive: {
    background: 'var(--g4-accent)',
    borderColor: 'var(--g4-accent)',
    color: '#FFFFFF',
  },
  banterBox: {
    background: 'var(--g4-bg)',
    border: '1px solid var(--g4-border)',
    borderRadius: 10,
    padding: '9px 11px',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  chipScrollRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  banterChipBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text-muted)',
    borderRadius: 999,
    padding: '5px 9px',
    font: '600 11px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
  },
  banterChipActive: {
    borderColor: 'var(--g4-accent)',
    color: 'var(--g4-text)',
  },
  noteInputRow: {
    display: 'flex',
    gap: 6,
  },
  noteInput: {
    flex: 1,
    minWidth: 0,
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text)',
    borderRadius: 8,
    padding: '7px 10px',
    font: '500 12px/1.2 var(--g4-font-ui)',
  },
  sendBtn: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-accent)',
    color: '#FFFFFF',
    borderRadius: 8,
    padding: '7px 12px',
    font: '700 11.5px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  banterFeed: {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    paddingTop: 4,
    borderTop: '1px solid var(--g4-border-soft)',
  },
  banterRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    font: '500 11.5px/1.35 var(--g4-font-ui)',
  },
  banterAuthor: {
    fontWeight: 700,
    color: 'var(--g4-text)',
  },
  banterTagPill: {
    font: '600 10.5px/1 var(--g4-font-ui)',
    padding: '2px 7px',
    borderRadius: 999,
    background: 'var(--g4-surface-2)',
    color: 'var(--g4-text-muted)',
  },
  banterNote: {
    color: 'var(--g4-text)',
  },
};
