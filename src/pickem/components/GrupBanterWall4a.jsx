/**
 * GrupBanterWall4a.jsx — Live In-App Grup Banter & Supporter Reaction Feed (Gibol v4.0).
 */

import { useEffect, useState } from 'react';
import { listMatchBanter, postMatchBanter } from '../api.js';
import { BANTER_CHIPS, BANTER_CHIP_MAP } from '../career4a.js';

export default function GrupBanterWall4a({ grupCode, lang = 'id' }) {
  const tx = (en, id) => (lang === 'id' ? id : en);
  const [items, setItems] = useState([]);
  const [selectedChip, setSelectedChip] = useState('yakin_tembus');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!grupCode) return undefined;
    let cancelled = false;
    listMatchBanter({ scope_type: 'grup', scope_id: grupCode }).then((res) => {
      if (!cancelled && res?.ok) setItems(res.items || []);
    });
    return () => {
      cancelled = true;
    };
  }, [grupCode]);

  async function send(chipOverride) {
    if (!grupCode || busy) return;
    setBusy(true);
    const res = await postMatchBanter({
      scope_type: 'grup',
      scope_id: grupCode,
      chip_code: chipOverride || selectedChip,
      note: chipOverride ? '' : note.trim(),
    });
    setBusy(false);
    if (res?.ok && res.item) {
      setItems((prev) => [res.item, ...prev].slice(0, 16));
      if (!chipOverride) setNote('');
    }
  }

  return (
    <div style={S.box}>
      <div style={S.eyebrow}>
        {tx('IN-APP GRUP LOCKER ROOM · LIVE REACTIONS', 'RUANG GANTI GRUP · KOMENTAR & REAKSI')}
      </div>
      <div style={S.chipRow}>
        {BANTER_CHIPS.slice(0, 6).map((c) => (
          <button
            key={c.code}
            type="button"
            disabled={busy}
            onClick={() => {
              setSelectedChip(c.code);
              send(c.code);
            }}
            style={{
              ...S.chipBtn,
              ...(selectedChip === c.code ? S.chipBtnOn : null),
            }}
          >
            <span>{c.tag}</span>
            <span>{c.label[lang] || c.label.id}</span>
          </button>
        ))}
      </div>
      <div style={S.formRow}>
        <input
          type="text"
          value={note}
          maxLength={110}
          onChange={(e) => setNote(e.target.value)}
          placeholder={tx('Post a note to your grup...', 'Tulis pesan singkat buat anak grup...')}
          style={S.input}
        />
        <button
          type="button"
          disabled={!note.trim() || busy}
          onClick={() => send(null)}
          style={{ ...S.postBtn, opacity: note.trim() ? 1 : 0.45 }}
        >
          {tx('Send', 'Kirim')}
        </button>
      </div>
      {items.length > 0 && (
        <div style={S.feed}>
          {items.slice(0, 6).map((it) => {
            const meta = BANTER_CHIP_MAP[it.chip_code] || BANTER_CHIPS[0];
            return (
              <div key={it.id} style={S.feedRow}>
                <strong style={{ color: 'var(--g4-text)' }}>{it.author_name}</strong>
                <span style={S.tagPill}>
                  {meta.tag} {meta.label[lang] || meta.label.id}
                </span>
                {it.note && <span>{it.note}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const S = {
  box: {
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 14,
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 9,
  },
  eyebrow: {
    font: '800 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.07em',
    color: 'var(--g4-text-muted)',
  },
  chipRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  chipBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-bg)',
    color: 'var(--g4-text-muted)',
    borderRadius: 999,
    padding: '5px 9px',
    font: '600 11px/1 var(--g4-font-ui)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    cursor: 'pointer',
  },
  chipBtnOn: {
    borderColor: 'var(--g4-accent)',
    color: 'var(--g4-text)',
  },
  formRow: {
    display: 'flex',
    gap: 6,
  },
  input: {
    flex: 1,
    minWidth: 0,
    border: '1px solid var(--g4-border)',
    background: 'var(--g4-bg)',
    color: 'var(--g4-text)',
    borderRadius: 9,
    padding: '8px 10px',
    font: '500 12.5px/1.2 var(--g4-font-ui)',
  },
  postBtn: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-accent)',
    color: '#FFFFFF',
    borderRadius: 9,
    padding: '8px 13px',
    font: '700 12px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  feed: {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    paddingTop: 4,
    borderTop: '1px solid var(--g4-border-soft)',
  },
  feedRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    font: '500 12px/1.35 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
  },
  tagPill: {
    font: '600 10.5px/1 var(--g4-font-ui)',
    padding: '2px 7px',
    borderRadius: 999,
    background: 'var(--g4-surface-2)',
    color: 'var(--g4-text)',
  },
};
