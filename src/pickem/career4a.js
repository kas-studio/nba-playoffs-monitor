/**
 * career4a.js — Gibol v4.0 Retention, Streak Shield, Career Tiers, Micro-Calls & Banter Catalog.
 *
 * Shared across client (`src/pickem/*`) and serverless (`api/_lib/pickem/*`).
 * 100% free-to-play, skill & social fandom only (zero wagering, zero banned vocab).
 */

export const CAREER_TIERS = Object.freeze([
  {
    key: 'tarkam',
    minXp: 0,
    color: '#94A3B8',
    label: { id: 'Tarkam', en: 'Street Pitch' },
    desc: { id: 'Pendatang baru lapangan sore', en: 'Neighborhood pitch rookie' },
  },
  {
    key: 'kapten',
    minXp: 100,
    color: '#38BDF8',
    label: { id: 'Kapten', en: 'Club Captain' },
    desc: { id: 'Pemimpin ruang ganti tim', en: 'Trusted armband caller' },
  },
  {
    key: 'pelatih',
    minXp: 300,
    color: '#10B981',
    label: { id: 'Pelatih', en: 'Head Coach' },
    desc: { id: 'Pembaca taktik & momentum laga', en: 'Tactical matchday strategist' },
  },
  {
    key: 'dirtek',
    minXp: 700,
    color: '#A855F7',
    label: { id: 'Dirtek', en: 'Technical Director' },
    desc: { id: 'Arsitek prediksi lintas cabang', en: 'Multi-sport prediction architect' },
  },
  {
    key: 'maestro',
    minXp: 1500,
    color: '#FF5238',
    label: { id: 'Maestro', en: 'Arena Maestro' },
    desc: { id: 'Akurasi tajam di laga penentuan', en: 'Clutch big-match specialist' },
  },
  {
    key: 'legenda',
    minXp: 3000,
    color: '#FACC15',
    label: { id: 'Legenda', en: 'Gibol Legend' },
    desc: { id: 'Kasta tertinggi ruang trofi Gibol', en: 'Hall-of-fame Gibol predictor' },
  },
]);

export function computeCareerTier(rawXp = 0) {
  const xp = Math.max(0, Math.floor(Number(rawXp) || 0));
  let idx = 0;
  for (let i = 0; i < CAREER_TIERS.length; i += 1) {
    if (xp >= CAREER_TIERS[i].minXp) idx = i;
  }
  const current = CAREER_TIERS[idx];
  const next = CAREER_TIERS[idx + 1] || null;
  if (!next) {
    return {
      xp,
      tierIndex: idx,
      current,
      next: null,
      progressPct: 100,
      xpToNext: 0,
    };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  const gained = xp - current.minXp;
  return {
    xp,
    tierIndex: idx,
    current,
    next,
    progressPct: Math.min(100, Math.max(4, Math.round((gained / span) * 100))),
    xpToNext: Math.max(0, next.minXp - xp),
  };
}

/**
 * Formats a timestamp or Date into a YYYY-MM-DD calendar date in Asia/Jakarta (WIB).
 */
export function wibDateString(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const wibMs = d.getTime() + 7 * 3600 * 1000;
  return new Date(wibMs).toISOString().slice(0, 10);
}

function dayDiff(prevIsoDate, nextIsoDate) {
  if (!prevIsoDate || !nextIsoDate) return null;
  const a = Date.parse(`${String(prevIsoDate).slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${String(nextIsoDate).slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

/**
 * Pure daily streak + Perisai Streak (Streak Shield) + Career XP state reducer.
 * - Every 5th consecutive day awards +1 Streak Shield (max 2 stored).
 * - Missing exactly 1 calendar day (`diff === 2`) automatically consumes 1 shield
 *   to protect and increment the player's streak.
 */
export function advanceDailyStreakState(prev = {}, todayStr = wibDateString(), xpGain = 10) {
  const curStreak = Math.max(0, Number(prev.daily_streak) || 0);
  const bestStreak = Math.max(curStreak, Number(prev.best_daily_streak) || 0);
  const curShields = Math.min(2, Math.max(0, Number(prev.streak_shields) || 0));
  const curXp = Math.max(0, Number(prev.career_xp) || 0);
  const lastDay = prev.last_active_day ? String(prev.last_active_day).slice(0, 10) : null;

  const diff = dayDiff(lastDay, todayStr);
  const nextXp = curXp + Math.max(0, Number(xpGain) || 0);

  if (diff === 0 && curStreak > 0) {
    return {
      daily_streak: curStreak,
      best_daily_streak: bestStreak,
      streak_shields: curShields,
      last_active_day: todayStr,
      career_xp: nextXp,
      shield_used: false,
      shield_earned: false,
    };
  }

  let nextStreak = 1;
  let nextShields = curShields;
  let shieldUsed = false;
  let shieldEarned = false;

  if (diff === 1) {
    nextStreak = curStreak + 1;
  } else if (diff === 2 && curShields > 0 && curStreak > 0) {
    nextStreak = curStreak + 1;
    nextShields = curShields - 1;
    shieldUsed = true;
  } else {
    nextStreak = 1;
  }

  if (nextStreak > 0 && nextStreak % 5 === 0 && nextShields < 2) {
    nextShields = Math.min(2, nextShields + 1);
    shieldEarned = true;
  }

  return {
    daily_streak: nextStreak,
    best_daily_streak: Math.max(bestStreak, nextStreak),
    streak_shields: nextShields,
    last_active_day: todayStr,
    career_xp: nextXp,
    shield_used: shieldUsed,
    shield_earned: shieldEarned,
  };
}

export const BANTER_CHIPS = Object.freeze([
  {
    code: 'yakin_tembus',
    tag: '🎯',
    label: { id: 'Yakin Tembus +5!', en: 'Exact Score Lock!' },
  },
  {
    code: 'kejutan_underdog',
    tag: '⚡',
    label: { id: 'Awas Kejutan x1.5', en: 'Underdog Upset x1.5' },
  },
  {
    code: 'bintang_jagoan',
    tag: '★',
    label: { id: 'Bintang Jagoan x2', en: 'Captain Star x2' },
  },
  {
    code: 'parkir_bus',
    tag: '🛡️',
    label: { id: 'Skor Tipis / Ketat', en: 'Cagey Defensive Battle' },
  },
  {
    code: 'panas_derby',
    tag: '🔥',
    label: { id: 'Laga Panas Sarat Gengsi', en: 'High-Stakes Rivalry' },
  },
  {
    code: 'comeback_nyata',
    tag: '🚀',
    label: { id: 'Menit Akhir Membalikkan!', en: 'Late Comeback Incoming!' },
  },
  {
    code: 'king_indo',
    tag: '🦅',
    label: { id: 'Kebanggaan Tanah Air', en: 'Homegrown Pride' },
  },
  {
    code: 'nyaris_gol',
    tag: '😱',
    label: { id: '1 Gol Lagi Tembus!', en: 'One Goal From Exact!' },
  },
]);

export const BANTER_CHIP_MAP = Object.freeze(
  Object.fromEntries(BANTER_CHIPS.map((c) => [c.code, c]))
);

/**
 * Sport-native 1-tap Bonus Micro-Calls (+2 bonus / tiebreaker calls) rendered
 * inside Smart Match Cards & Live Nobar views.
 */
export function buildMicroPropsForFixture(fixture, skinKey = 'bola', lang = 'id') {
  const tx = (en, id) => (lang === 'id' ? id : en);
  const h = fixture?.home_team || 'HOME';
  const a = fixture?.away_team || 'AWAY';
  const isLive = fixture?.status === 'live';

  if (isLive) {
    return [
      {
        key: 'halftime_pulse',
        title: tx('Live Pulse: Who scores or wins next segment?', 'Nobar Live: Siapa unggul di paruh berikutnya?'),
        badge: '+1 XP',
        options: [
          { value: 'H', label: h },
          { value: 'D', label: tx('Even', 'Imbang') },
          { value: 'A', label: a },
        ],
      },
    ];
  }

  if (skinKey === 'basket' || skinKey === 'footy') {
    return [
      {
        key: 'first_to_score',
        title: tx('Fast start: Leads at Halftime?', 'Start cepat: Siapa unggul saat Halftime?'),
        badge: tx('Bonus +2', 'Bonus +2'),
        options: [
          { value: 'H', label: h },
          { value: 'A', label: a },
        ],
      },
      {
        key: 'total_band',
        title: tx('Game pace?', 'Tempo skor laga?'),
        badge: tx('Tiebreak', 'Pembeda'),
        options: [
          { value: 'tight', label: tx('Clutch <= 6p', 'Ketat <= 6p') },
          { value: 'mid', label: tx('7 to 14p', '7 s/d 14p') },
          { value: 'blowout', label: tx('15+ pts', 'Dominan 15+p') },
        ],
      },
    ];
  }

  if (skinKey === 'mlbb' || skinKey === 'badminton' || skinKey === 'voli') {
    return [
      {
        key: 'first_to_score',
        title: tx('Takes Game / Map 1?', 'Ambil Gim / Map Pertama?'),
        badge: tx('Bonus +2', 'Bonus +2'),
        options: [
          { value: 'H', label: h },
          { value: 'A', label: a },
        ],
      },
      {
        key: 'series_length',
        title: tx('Goes the full distance (Decider)?', 'Lanjut sampai gim penentuan?'),
        badge: tx('Tiebreak', 'Pembeda'),
        options: [
          { value: 'sweep', label: tx('Clean Sweep', 'Sapu Bersih') },
          { value: 'decider', label: tx('Full Decider!', 'Gim Penentuan!') },
        ],
      },
    ];
  }

  // Default: Football (BRI Super League, EPL, UCL, Timnas)
  return [
    {
      key: 'first_to_score',
      title: tx('First goal caller?', 'Siapa cetak gol pembuka?'),
      badge: tx('Bonus +2', 'Bonus +2'),
      options: [
        { value: 'H', label: h },
        { value: 'A', label: a },
        { value: 'NONE', label: '0-0' },
      ],
    },
      {
        key: 'golden_goal_min',
        title: tx('Golden Goal tiebreaker (1st goal window)?', 'Menit Gol Pertama (Pembeda Gibol 6)?'),
        badge: tx('Gibol 6', 'Gibol 6'),
        options: [
          { value: '1-15', label: "01'-15'" },
          { value: '16-30', label: "16'-30'" },
          { value: '31-45', label: "31'-45+'" },
          { value: '46-70', label: "46'-70'" },
          { value: '71-90', label: "71'-90+'" },
        ],
      },
    ];
}

/**
 * Pure deterministic evaluator for Bonus Micro-Calls once a fixture reaches `status = 'final'`.
 * Returns `{ settled: boolean, hit: boolean, points: number }`.
 */
export function evaluateMicroCallOutcome(propKey, pickedValue, fx) {
  if (!fx || fx.status !== 'final') {
    return { settled: false, hit: false, points: 0 };
  }
  const hs = Number(fx.home_score);
  const as = Number(fx.away_score);
  if (!Number.isFinite(hs) || !Number.isFinite(as)) {
    return { settled: false, hit: false, points: 0 };
  }
  const pick = String(pickedValue || '').trim();
  if (!pick) return { settled: false, hit: false, points: 0 };

  if (propKey === 'total_band') {
    const diff = Math.abs(hs - as);
    const actual = diff <= 6 ? 'tight' : diff <= 14 ? 'mid' : 'blowout';
    const hit = pick === actual;
    return { settled: true, hit, points: hit ? 2 : 0 };
  }

  if (propKey === 'series_length') {
    const lo = Math.min(hs, as);
    const hi = Math.max(hs, as);
    const actual = lo === 0 && hi > 0 ? 'sweep' : Math.abs(hs - as) === 1 && lo >= 1 ? 'decider' : 'mid';
    const hit = pick === actual;
    return { settled: true, hit, points: hit ? 2 : 0 };
  }

  if (propKey === 'halftime_pulse') {
    const actual = hs > as ? 'H' : as > hs ? 'A' : 'D';
    const hit = pick === actual;
    return { settled: true, hit, points: hit ? 1 : 0 };
  }

  if (propKey === 'first_to_score') {
    if (hs === 0 && as === 0) {
      const hit = pick === 'NONE';
      return { settled: true, hit, points: hit ? 2 : 0 };
    }
    if (hs > 0 && as === 0) {
      const hit = pick === 'H';
      return { settled: true, hit, points: hit ? 2 : 0 };
    }
    if (as > 0 && hs === 0) {
      const hit = pick === 'A';
      return { settled: true, hit, points: hit ? 2 : 0 };
    }
    if (fx.first_scorer_side === 'H' || fx.first_scorer_side === 'A') {
      const hit = pick === fx.first_scorer_side;
      return { settled: true, hit, points: hit ? 2 : 0 };
    }
    if (pick === 'NONE') {
      return { settled: true, hit: false, points: 0 };
    }
    return { settled: false, hit: false, points: 0 };
  }

  if (propKey === 'golden_goal_min') {
    if (hs === 0 && as === 0) {
      return { settled: true, hit: false, points: 0 };
    }
    const min = Number(fx.first_goal_minute);
    if (Number.isFinite(min) && min > 0) {
      const actual =
        min <= 15 ? '1-15' : min <= 30 ? '16-30' : min <= 45 ? '31-45' : min <= 70 ? '46-70' : '71-90';
      const hit = pick === actual;
      return { settled: true, hit, points: hit ? 2 : 0 };
    }
    return { settled: false, hit: false, points: 0 };
  }

  return { settled: false, hit: false, points: 0 };
}
