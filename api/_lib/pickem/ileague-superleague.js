/**
 * api/_lib/pickem/ileague-superleague.js — Official BRI Super League 2026/27 (`ileague.id`)
 * Live Score, Final Settlement & Rolling Pekan Auto-Seeder.
 *
 * Parses PT Liga Indonesia Baru's official server-rendered fixture & result tables:
 *   https://ileague.id/fixtures/index/BRI_SUPER_LEAGUE_2026-27/{pekan}/0
 *
 * Shared across:
 *   - `api/_lib/pickem/live-autosync.js` (serverless edge lazy sync + `?_action=sync-live`)
 *   - `scripts/backfill-fixtures-football.mjs` (30-min GitHub Actions `football-backfill.yml` cron)
 */

// Ordered from most-specific to least-specific so "PERSIJAP" matches before "PERSIJA"
// and "PSS SLEMAN" matches before "PERSEBAYA". Covers all 18 BRI Super League 2026/27 clubs.
const CLUB_PATTERNS = [
  [/PERSIJAP/i, 'PJP'],
  [/PERSIJA/i, 'PSJ'],
  [/PERSIB\b/i, 'PSB'],
  [/PERSIK\b/i, 'KED'],
  [/PERSITA/i, 'PST'],
  [/PERSEBAYA/i, 'PSS'],
  [/PSS[\s_]+SLEMAN|^PSS$/i, 'SLM'],
  [/PSIM\b/i, 'PSI'],
  [/PSM\b/i, 'PSM'],
  [/BALI[\s_]+UNITED/i, 'BLU'],
  [/BORNEO/i, 'BOR'],
  [/DEWA[\s_]+UNITED/i, 'DEW'],
  [/JAVA[\s_]+UNITED/i, 'JAV'],
  [/GARUDAYAKSA/i, 'GYK'],
  [/ISEN\s*MULANG/i, 'IKF'],
  [/BHAYANGKARA/i, 'BHY'],
  [/AREMA/i, 'ARC'],
  [/MADURA[\s_]+UNITED/i, 'MDR'],
];

export function resolveIleagueTricode(rawNameOrSlug = '') {
  const cleaned = String(rawNameOrSlug || '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  for (const [re, tri] of CLUB_PATTERNS) {
    if (re.test(cleaned)) return tri;
  }
  return null;
}

function stripTags(html = '') {
  return String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses a single `<span class="badge...">...</span>` status/score text from ileague.id.
 * Examples:
 *   - "15:30" / "19:00"          -> scheduled at WIB HH:MM (`hasExactTime: true`)
 *   - "FT 2:2" / "AET 3:1"       -> final (`homeScore: 2, awayScore: 2`)
 *   - "HT 1:0" / "64' 2:1" / "LIVE 0:1" -> live (`homeScore, awayScore`)
 */
export function parseIleagueBadge(rawBadgeText, wibDate) {
  const text = stripTags(rawBadgeText);
  if (!text || /tunda|postponed|cancel|tbd/i.test(text)) {
    return { skip: `postponed_or_tbd:${text || 'empty'}` };
  }

  // 1. Completed match: "FT 2:2", "FT 1 : 0", "AET 2:1"
  const ftMatch = text.match(/^(?:FT|AET|FIN|FULL\s*TIME)\s*(\d{1,2})\s*[:\-]\s*(\d{1,2})$/i);
  if (ftMatch) {
    const hs = Number.parseInt(ftMatch[1], 10);
    const as = Number.parseInt(ftMatch[2], 10);
    return {
      status: 'final',
      home_score: hs,
      away_score: as,
      outcome: hs > as ? 'H' : hs < as ? 'A' : 'D',
      kickoff_at: new Date(`${wibDate}T19:00:00+07:00`).toISOString(),
      hasExactTime: false,
    };
  }

  // 2. Live match with explicit live prefix: "HT 1:0", "LIVE 2:1", "45' 0:0", "90+2' 1:1"
  const livePrefixMatch = text.match(/^(?:LIVE|HT|HALF\s*TIME|\d{1,3}(?:\+\d{1,2})?')\s*(\d{1,2})\s*[:\-]\s*(\d{1,2})$/i);
  if (livePrefixMatch) {
    return {
      status: 'live',
      home_score: Number.parseInt(livePrefixMatch[1], 10),
      away_score: Number.parseInt(livePrefixMatch[2], 10),
      outcome: null,
      kickoff_at: new Date(`${wibDate}T19:00:00+07:00`).toISOString(),
      hasExactTime: false,
    };
  }

  // 3. Scheduled WIB kickoff clock: "15:30", "19:00", "20:30" (always HH:MM with 2-digit minute 00/15/30/45 and HH >= 10)
  const clockMatch = text.match(/^([12]\d):([0-5]\d)$/);
  if (clockMatch) {
    const hh = clockMatch[1];
    const mm = clockMatch[2];
    return {
      status: 'scheduled',
      home_score: null,
      away_score: null,
      outcome: null,
      kickoff_at: new Date(`${wibDate}T${hh}:${mm}:00+07:00`).toISOString(),
      hasExactTime: true,
    };
  }

  // 4. Bare single-digit score without prefix during live play: e.g. "1:0" or "2:2"
  const bareScore = text.match(/^(\d)\s*[:\-]\s*(\d)$/);
  if (bareScore) {
    return {
      status: 'live',
      home_score: Number.parseInt(bareScore[1], 10),
      away_score: Number.parseInt(bareScore[2], 10),
      outcome: null,
      kickoff_at: new Date(`${wibDate}T19:00:00+07:00`).toISOString(),
      hasExactTime: false,
    };
  }

  return { skip: `unrecognized_badge:${text}` };
}

/**
 * Parses full HTML of `https://ileague.id/fixtures/index/BRI_SUPER_LEAGUE_2026-27/{pekan}/0`
 * into normalized fixture records for `matchday = pekan`.
 */
export function parseIleaguePekanHtml(html, pekan) {
  const results = [];
  const anchorRe =
    /<a\s+class=["']table-row["'][^>]*href=["'][^"']*\/result\/detail\/[^/"']+\/(\d{4}-\d{2}-\d{2})\/([^/"']+)\/([^/"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let m;
  while ((m = anchorRe.exec(html)) !== null) {
    const [, wibDate, homeSlug, awaySlug, innerHtml] = m;
    const bolds = [...innerHtml.matchAll(/<b>([\s\S]*?)<\/b>/gi)].map((b) => stripTags(b[1]));
    const homeTri = resolveIleagueTricode(bolds[0] || homeSlug) || resolveIleagueTricode(homeSlug);
    const awayTri = resolveIleagueTricode(bolds[1] || awaySlug) || resolveIleagueTricode(awaySlug);

    if (!homeTri || !awayTri) {
      results.push({
        skip: `unmapped_ileague_club:${bolds[0] || homeSlug} vs ${bolds[1] || awaySlug}`,
      });
      continue;
    }

    const badgeMatch = innerHtml.match(/<span\s+class=["'][^"']*badge[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    if (!badgeMatch) {
      results.push({ skip: `missing_badge:${homeTri}-${awayTri}` });
      continue;
    }
    // Grab up to the outer closing </span> (handles nested <span style="...">FT</span> 2:2)
    const badgeStart = innerHtml.indexOf(badgeMatch[0]);
    const tdEnd = innerHtml.indexOf('</td>', badgeStart);
    const badgeCellHtml = tdEnd !== -1 ? innerHtml.slice(badgeStart, tdEnd) : badgeMatch[0];

    const parsed = parseIleagueBadge(badgeCellHtml, wibDate);
    if (parsed.skip) {
      results.push(parsed);
      continue;
    }

    results.push({
      stage: 'regular',
      matchday: Number(pekan),
      wibDate,
      home_team: homeTri,
      away_team: awayTri,
      kickoff_at: parsed.kickoff_at,
      status: parsed.status,
      home_score: parsed.home_score,
      away_score: parsed.away_score,
      outcome: parsed.outcome,
      _hasExactTime: parsed.hasExactTime,
    });
  }

  return results;
}

/**
 * Selects the compact set of Pekans (2..5 pages) to fetch based on current DB fixture state:
 *   - Any Pekan with past or near-term (`<= 7d`) non-final fixtures (for live score & settlement)
 *   - Next 1..2 Pekans ahead when upcoming scheduled fixtures drop below 18 (rolling auto-seed)
 */
export function chooseIleaguePekansToSync(dbFixtures = [], nowMs = Date.now(), maxRound = 34) {
  const pekans = new Set();

  if (!dbFixtures || dbFixtures.length === 0) {
    return [16, 17, 18, 19];
  }

  let highestMd = 1;
  let upcomingCount = 0;
  const nearHorizonMs = nowMs + 7 * 86_400_000;

  for (const f of dbFixtures) {
    const md = Number(f.matchday) || 1;
    if (md > highestMd) highestMd = md;
    const koMs = Date.parse(f.kickoff_at);
    if (f.status !== 'final' && Number.isFinite(koMs)) {
      if (koMs > nowMs) upcomingCount += 1;
      if (koMs <= nearHorizonMs) pekans.add(md);
    }
  }

  if (pekans.size === 0) {
    pekans.add(Math.min(maxRound, highestMd));
  }

  // Rolling lookahead: keep at least 2 full Pekans (18 matches) seeded ahead
  if (upcomingCount < 18) {
    if (highestMd + 1 <= maxRound) pekans.add(highestMd + 1);
    if (upcomingCount < 9 && highestMd + 2 <= maxRound) pekans.add(highestMd + 2);
  }

  return [...pekans].sort((a, b) => a - b).slice(0, 5);
}

export async function fetchIleagueFixturesWindow({
  competitionCode = 'BRI_SUPER_LEAGUE_2026-27',
  dbFixtures = [],
  pekans = null,
  maxRound = 34,
} = {}) {
  const targets = Array.isArray(pekans) && pekans.length > 0
    ? pekans
    : chooseIleaguePekansToSync(dbFixtures, Date.now(), maxRound);

  const pages = await Promise.all(
    targets.map(async (pekan) => {
      const url = `https://ileague.id/fixtures/index/${competitionCode}/${pekan}/0`;
      const res = await fetch(url, {
        headers: {
          'user-agent': 'GibolLiveSync/4.0 (https://www.gibol.co; halo@gibol.co)',
          accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!res.ok) throw new Error(`ileague pekan ${pekan}: HTTP ${res.status}`);
      const html = await res.text();
      return parseIleaguePekanHtml(html, pekan);
    })
  );

  return {
    pekans: targets,
    records: pages.flat(),
  };
}
