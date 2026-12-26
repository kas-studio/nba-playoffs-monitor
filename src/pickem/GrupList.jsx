/**
 * /grup — Gibol v4 Social Rivalry Hub: Private WhatsApp Grups + Public Supporter Clans.
 *
 * Solves the solo-player cold start while making private WhatsApp grups effortless:
 *   1. Your Private WhatsApp Grups + 1-tap Create Grup & Invite Code launcher.
 *   2. Public Supporter Clans (Klub Suporter): 12 regional & global fanbases where
 *      every player (even Day-1 guests!) can represent their club in 1 tap.
 *   3. Verified Cafe & Creator Watch-Party (Nobar) showcase.
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listMyGrups, listClans, joinClan } from './api.js';
import { getGuestCareer, saveGuestClan } from './guestStore.js';
import TabBar4a from './components/TabBar4a.jsx';
import KasFooter4a from './components/KasFooter4a.jsx';
import Logo4a from './components/Logo4a.jsx';
import ClubShield4a from './components/ClubShield4a.jsx';
import {
  IconChevronRight,
  IconShield,
  IconGrup,
  IconTrophy,
  IconCheck,
} from './components/icons4a.jsx';
import { AuthProvider, useAuth } from '../lib/AuthContext.jsx';
import { useApp } from '../lib/AppContext.jsx';
import SEO from '../components/SEO.jsx';
import { avatarColor } from './avatar.js';

export default function GrupList() {
  return (
    <AuthProvider>
      <GrupListInner />
    </AuthProvider>
  );
}

function GrupListInner() {
  const navigate = useNavigate();
  const { lang } = useApp();
  const { user } = useAuth();
  const tx = (en, id) => (lang === 'id' ? id : en);

  const [grups, setGrups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState('');

  const [clans, setClans] = useState([]);
  const [myClanSlug, setMyClanSlug] = useState(() => getGuestCareer()?.clan_slug || null);
  const [clanFilter, setClanFilter] = useState('all');
  const [joiningClan, setJoiningClan] = useState('');
  const [clanToast, setClanToast] = useState('');

  useEffect(() => {
    let cancelled = false;
    listClans().then((res) => {
      if (cancelled || !res?.ok) return;
      setClans(res.clans || []);
      if (res.my_clan_slug) setMyClanSlug(res.my_clan_slug);
    });
    if (!user) {
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }
    listMyGrups().then((res) => {
      if (cancelled) return;
      if (res?.ok) setGrups(res.grups || []);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const filteredClans = useMemo(() => {
    if (clanFilter === 'all') return clans;
    if (clanFilter === 'id') return clans.filter((c) => c.region === 'ID');
    if (clanFilter === 'esports') return clans.filter((c) => c.sport === 'mlbb');
    return clans.filter((c) => c.region === 'GLOBAL');
  }, [clans, clanFilter]);

  const handleOpenCode = (e) => {
    e.preventDefault();
    const clean = joinCode.trim().replace(/^.*\/(g|grup)\//i, '').trim();
    if (!clean) return;
    navigate(`/g/${encodeURIComponent(clean)}`);
  };

  async function handleRepresentClan(clan) {
    if (!clan?.slug || joiningClan) return;
    setJoiningClan(clan.slug);
    saveGuestClan(clan.slug);
    const prevSlug = myClanSlug;
    setMyClanSlug(clan.slug);

    if (user) {
      const res = await joinClan({ clan_slug: clan.slug });
      if (res?.ok) {
        setClans((prev) =>
          prev.map((c) => {
            if (c.slug === clan.slug && prevSlug !== clan.slug) {
              return { ...c, member_count: (c.member_count || 0) + 1 };
            }
            if (c.slug === prevSlug && prevSlug !== clan.slug) {
              return { ...c, member_count: Math.max(0, (c.member_count || 1) - 1) };
            }
            return c;
          })
        );
      }
    }
    setJoiningClan('');
    setClanToast(
      tx(
        `Now representing ${clan.name}! Every exact call powers your clan.`,
        `Resmi membela ${clan.name}! Setiap tebakanmu menambah poin klub.`
      )
    );
    setTimeout(() => setClanToast(''), 3200);
  }

  return (
    <div className="g4-shell g4-web-wide" style={S.shell}>
      <SEO
        title={tx('WhatsApp Grups & Supporter Clans | Gibol', 'Grup WhatsApp & Klub Suporter | Gibol')}
        description={tx(
          'Create a private WhatsApp prediction grup, enter an invite code, or join an official Supporter Clan rivalry.',
          'Buat grup tebak skor WhatsApp privat, masukkan kode undangan, atau bela Klub Suporter favoritmu di Perang Suporter.'
        )}
      />

      <header style={S.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="g4-mobile-only" style={{ display: 'inline-flex' }}>
            <Logo4a size={12} />
          </span>
          <div>
            <div style={S.eyebrow}>{tx('PRIVATE POOLS & SUPPORTER CLANS', 'GRUP WHATSAPP & KLUB SUPORTER')}</div>
            <h1 style={S.title}>{tx('Grups & Clans', 'Grup & Klub Suporter')}</h1>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(user ? '/grup/baru' : '/masuk?next=/grup/baru')}
          style={S.newBtn}
        >
          + {tx('New WA Grup', 'Grup WA Baru')}
        </button>
      </header>

      <div className="g4-body" style={S.body}>
        {/* 1. YOUR PRIVATE WHATSAPP GRUPS */}
        {loading && <p style={S.muted}>{tx('Loading your grups…', 'Memuat daftar grupmu…')}</p>}

        {!loading && grups.length > 0 && (
          <div style={S.listStack}>
            <div style={S.subEyebrow}>{tx('YOUR ACTIVE WHATSAPP GRUPS', 'GRUP WHATSAPP AKTIFMU')}</div>
            <div className="g4-cards-grid">
              {grups.map((g) => (
                <button
                  key={g.id || g.invite_code}
                  type="button"
                  onClick={() => navigate(`/grup/${g.invite_code}`)}
                  className="g4-interactive-card"
                  style={S.row}
                >
                  <span style={{ ...S.avatar, background: avatarColor(g.id || g.name) }}>
                    {(g.name || '?').charAt(0).toUpperCase()}
                  </span>
                  <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <span style={S.name}>{g.name}</span>
                    <span style={S.meta}>
                      {g.my_rank ? tx(`Rank #${g.my_rank}`, `Peringkat #${g.my_rank}`) : tx('Open standings', 'Lihat klasemen')}
                      {g.member_count ? tx(` · ${g.member_count} members`, ` · ${g.member_count} anggota`) : ''}
                    </span>
                  </span>
                  <IconChevronRight size={18} />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 2. CREATE / JOIN WA GRUP + PARTNER WATCH-PARTY */}
        <div className="g4-cards-grid">
          <section style={S.card}>
            <div style={S.cardIconBadge}>
              <IconGrup size={16} />
            </div>
            <h2 style={S.cardTitle}>
              {tx('Private WhatsApp Grup With Friends', 'Adu Prediksi Bareng Grup WhatsApp')}
            </h2>
            <p style={S.cardDesc}>
              {tx(
                'Sealed anti-peek picks until kickoff, live virtual standings, and a weekly Topi Pekan crown. 100% free.',
                'Tebakan terkunci rapat anti-contek sampai kick-off, klasemen live real-time, dan mahkota Topi Pekan. 100% gratis.'
              )}
            </p>
            <button
              type="button"
              style={S.primaryCta}
              onClick={() => navigate(user ? '/grup/baru' : '/masuk?next=/grup/baru')}
            >
              {user ? tx('Create New WhatsApp Grup →', 'Buat Grup WhatsApp Baru →') : tx('Sign In & Create Grup →', 'Masuk & Buat Grup WA →')}
            </button>

            <form onSubmit={handleOpenCode} style={S.codeForm}>
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder={tx('Have an invite code? e.g. FgdGibol', 'Punya kode undangan? mis. FgdGibol')}
                aria-label={tx('Invite code', 'Kode undangan')}
                style={S.codeInput}
              />
              <button
                type="submit"
                disabled={!joinCode.trim()}
                style={{ ...S.codeBtn, opacity: joinCode.trim() ? 1 : 0.45 }}
              >
                {tx('Join', 'Buka')}
              </button>
            </form>
          </section>

          <section style={S.partnerCard}>
            <div style={S.partnerBadgeRow}>
              <span style={S.partnerPill}>
                <IconShield size={12} />
                <span>{tx('VERIFIED NOBAR POOL', 'GRUP NOBAR RESMI')}</span>
              </span>
              <span style={S.freeMono}>{tx('LIVE DEMO', 'CONTOH LIVE')}</span>
            </div>
            <h2 style={S.partnerTitle}>
              {tx('Cafe & Creator Watch-Party Rooms', 'Ruang Nobar Kafe & Kreator Olahraga')}
            </h2>
            <p style={S.partnerDesc}>
              {tx(
                'Scan a QR code at matchnight cafes or creator streams, lock halftime pulse calls, and climb the live venue screen.',
                'Pindai QR di meja kafe atau live stream kreator, ikuti voting babak kedua, dan panjat klasemen layar nobar.'
              )}
            </p>
            <div style={S.partnerMetaRow}>
              <IconTrophy size={14} style={{ color: 'var(--g4-gold)' }} />
              <span>{tx('100% Free Venue & Community Bragging Rights', '100% Gratis · Adu Gengsi Tongkrongan Nobar')}</span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/p/demo-nobar')}
              style={S.partnerCta}
            >
              {tx('Open Live Nobar Room →', 'Buka Contoh Ruang Nobar →')}
            </button>
          </section>
        </div>

        {/* 3. PUBLIC SUPPORTER CLANS ("KLUB SUPORTER" — Instant Day-1 Community) */}
        <section style={S.clanSection} aria-label={tx('Public Supporter Clans', 'Klub Suporter Publik')}>
          <div style={S.clanHeader}>
            <div>
              <div style={S.subEyebrow}>{tx('SOLO OR WITH FRIENDS · PERANG SUPORTER', 'KOMUNITAS TERBUKA · PERANG KLUB SUPORTER')}</div>
              <h2 style={S.sectionTitle}>
                {tx('Pick Your Supporter Clan (1-Tap Join)', 'Pilih Klub Suporter Kebanggaanmu (1-Ketuk)')}
              </h2>
              <p style={S.sectionSub}>
                {tx(
                  'Playing solo today? Join an open fanbase clan right away. Every accurate score boosts your club on the national clan podium.',
                  'Belum sempat undang teman WA? Gabung langsung ke basis suporter terbuka. Setiap skor tepatmu mendongkrak peringkat klubmu!'
                )}
              </p>
            </div>

            <div style={S.filterRow}>
              {[
                { key: 'all', label: tx('All (12)', 'Semua (12)') },
                { key: 'id', label: tx('Indonesia', 'Indonesia') },
                { key: 'esports', label: 'Esports M8' },
                { key: 'global', label: tx('Europe & NBA', 'Eropa & NBA') },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setClanFilter(tab.key)}
                  style={{
                    ...S.filterPill,
                    ...(clanFilter === tab.key ? S.filterPillOn : null),
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {clanToast && (
            <div style={S.toastBanner}>
              <IconCheck size={15} />
              <span>{clanToast}</span>
            </div>
          )}

          <div className="g4-bento-4">
            {filteredClans.map((clan, idx) => {
              const active = myClanSlug === clan.slug;
              return (
                <div
                  key={clan.slug}
                  style={{
                    ...S.clanCard,
                    borderTop: `3px solid ${clan.accent_color}`,
                    ...(active ? { borderColor: '#10B981' } : null),
                  }}
                >
                  <div style={S.clanTopMeta}>
                    <span style={{ color: clan.accent_color, fontWeight: 800 }}>
                      #{idx + 1} · {clan.region}
                    </span>
                    <span>{clan.weekly_points} {tx('weekly pts', 'poin pekan')}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <ClubShield4a name={clan.name} code={clan.club_code} accent={clan.accent_color} size={30} />
                    <div style={{ minWidth: 0 }}>
                      <div style={S.clanName}>{clan.name}</div>
                      <div style={S.clanMotto}>{lang === 'id' ? clan.motto_id : clan.motto_en}</div>
                    </div>
                  </div>

                  <div style={S.clanStatsStrip}>
                    <span>{clan.member_count} {tx('members', 'suporter')}</span>
                    <span>·</span>
                    <span>{clan.exact_hits} {tx('exact hits', 'skor tepat')}</span>
                  </div>

                  <button
                    type="button"
                    disabled={joiningClan === clan.slug}
                    onClick={() => handleRepresentClan(clan)}
                    style={{
                      ...S.representBtn,
                      ...(active ? S.representBtnOn : null),
                    }}
                  >
                    {active ? (
                      <>
                        <IconCheck size={13} />
                        <span>{tx('Active Clan', 'Klub Aktifmu')}</span>
                      </>
                    ) : (
                      <span>{tx('Represent This Clan →', 'Bela Klub Ini →')}</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <KasFooter4a lang={lang} />
      </div>

      <TabBar4a active="grup" grupCode={grups[0]?.invite_code} lang={lang} />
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
    gap: 12,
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
  subEyebrow: {
    font: '800 10px/1 var(--g4-font-mono)',
    letterSpacing: '0.08em',
    color: 'var(--g4-scarlet-soft)',
    marginBottom: 6,
  },
  title: {
    font: '800 22px/1.12 var(--g4-font-display)',
    letterSpacing: 'var(--g4-track-display)',
    margin: 0,
  },
  newBtn: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-scarlet)',
    color: '#FFFFFF',
    borderRadius: 'var(--g4-radius-pill)',
    padding: '8px 14px',
    font: '700 12px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  body: {
    padding: '16px var(--g4-gutter) 0',
    display: 'flex',
    flexDirection: 'column',
    gap: 22,
  },
  muted: {
    font: '500 13px/1.4 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    margin: 0,
  },
  listStack: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  row: {
    appearance: 'none',
    width: '100%',
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 13,
    padding: '12px 14px',
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    color: 'var(--g4-text)',
    cursor: 'pointer',
    boxSizing: 'border-box',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    color: '#FFFFFF',
    font: '800 15px/1 var(--g4-font-display)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  name: {
    display: 'block',
    font: '700 14.5px/1.2 var(--g4-font-ui)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  meta: {
    display: 'block',
    font: '500 11.5px/1.3 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    marginTop: 2,
  },
  card: {
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 16,
    padding: '18px 18px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  cardIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    background: 'rgba(255, 82, 56, 0.14)',
    color: 'var(--g4-scarlet-soft)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    font: '800 18px/1.2 var(--g4-font-display)',
    margin: 0,
  },
  cardDesc: {
    font: '400 13px/1.5 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    margin: 0,
  },
  primaryCta: {
    appearance: 'none',
    border: 'none',
    background: 'var(--g4-accent)',
    color: '#FFFFFF',
    borderRadius: 10,
    padding: '11px 16px',
    font: '700 13px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  codeForm: {
    display: 'flex',
    gap: 8,
    marginTop: 4,
  },
  codeInput: {
    flex: 1,
    minWidth: 0,
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-bg)',
    color: 'var(--g4-text)',
    borderRadius: 9,
    padding: '9px 11px',
    font: '600 12.5px/1 var(--g4-font-mono)',
  },
  codeBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface-2)',
    color: 'var(--g4-text)',
    borderRadius: 9,
    padding: '9px 14px',
    font: '700 12.5px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  partnerCard: {
    background: 'var(--g4-obsidian-card)',
    border: '1px solid var(--g4-obsidian-line)',
    color: 'var(--g4-obsidian-ink)',
    borderRadius: 16,
    padding: '18px 18px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  partnerBadgeRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  partnerPill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    font: '700 10px/1 var(--g4-font-mono)',
    color: '#10B981',
    background: 'rgba(16, 185, 129, 0.14)',
    padding: '4px 8px',
    borderRadius: 999,
  },
  freeMono: {
    font: '700 10px/1 var(--g4-font-mono)',
    color: 'var(--g4-obsidian-muted)',
  },
  partnerTitle: {
    font: '800 18px/1.2 var(--g4-font-display)',
    margin: 0,
  },
  partnerDesc: {
    font: '400 13px/1.5 var(--g4-font-ui)',
    color: 'var(--g4-obsidian-muted)',
    margin: 0,
  },
  partnerMetaRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    font: '600 12px/1.3 var(--g4-font-ui)',
  },
  partnerCta: {
    appearance: 'none',
    border: '1px solid rgba(255,255,255,0.2)',
    background: 'rgba(255,255,255,0.08)',
    color: '#FFFFFF',
    borderRadius: 10,
    padding: '11px 16px',
    font: '700 13px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    marginTop: 'auto',
  },
  clanSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  clanHeader: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: {
    font: '800 20px/1.2 var(--g4-font-display)',
    margin: 0,
  },
  sectionSub: {
    font: '400 13px/1.45 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    margin: '4px 0 0',
    maxWidth: 680,
  },
  filterRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterPill: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-surface)',
    color: 'var(--g4-text-muted)',
    borderRadius: 999,
    padding: '6px 12px',
    font: '700 11.5px/1 var(--g4-font-ui)',
    cursor: 'pointer',
  },
  filterPillOn: {
    background: 'var(--g4-ink-block)',
    color: 'var(--g4-on-ink)',
    borderColor: 'var(--g4-scarlet-soft)',
  },
  toastBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '10px 14px',
    borderRadius: 11,
    background: 'rgba(16, 185, 129, 0.14)',
    border: '1px solid rgba(16, 185, 129, 0.4)',
    color: '#10B981',
    font: '700 12.5px/1.3 var(--g4-font-ui)',
  },
  clanCard: {
    background: 'var(--g4-surface)',
    border: '1px solid var(--g4-border)',
    borderRadius: 14,
    padding: '14px 15px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  clanTopMeta: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    font: '700 10px/1 var(--g4-font-mono)',
    color: 'var(--g4-muted)',
  },
  clanName: {
    font: '800 15.5px/1.2 var(--g4-font-display)',
    color: 'var(--g4-text)',
  },
  clanMotto: {
    font: '400 11.5px/1.35 var(--g4-font-ui)',
    color: 'var(--g4-text-muted)',
    marginTop: 2,
  },
  clanStatsStrip: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    font: '600 11px/1 var(--g4-font-mono)',
    color: 'var(--g4-muted)',
  },
  representBtn: {
    appearance: 'none',
    border: '1px solid var(--g4-border-strong)',
    background: 'var(--g4-bg)',
    color: 'var(--g4-text)',
    borderRadius: 9,
    padding: '9px 12px',
    font: '700 12px/1 var(--g4-font-ui)',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 'auto',
  },
  representBtnOn: {
    background: 'rgba(16, 185, 129, 0.16)',
    borderColor: '#10B981',
    color: '#10B981',
  },
};
