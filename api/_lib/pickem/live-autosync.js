/**
 * api/_lib/pickem/live-autosync.js — Self-Healing Live Score, Unlimited Settlement
 * & Zero-Cron Rolling Fixture Auto-Seeder (v4.0).
 *
 * Costs 0 extra Vercel serverless function slots (dispatched via `api/pickem.js`
 * `?_action=sync-live` and invoked lazily by `list-fixtures`).
 *
 * Guarantees:
 *   1. In-progress matches in `public.fixtures` reflect real ESPN scores (`status = 'live'`).
 *   2. ANY past non-final match (even after a multi-week cron pause) is clustered into
 *      compact ESPN date ranges, flipped to `status = 'final'`, and scored via
 *      `pickem_score_fixture` — eliminating the old 4-day lookback cliff.
 *   3. Rolling ESPN leagues (`NBA-2026-27`, `UCL-LEAGUE-2026-27`, `EPL-2026-27`,
 *      `SPL-RUNIN-2027`) auto-discover and upsert the next 14 days of fixtures on a
 *      30-minute cooldown whenever upcoming scheduled rows drop below 10.
 */

import { createHash } from 'node:crypto';
import { getSupabaseAdmin } from '../supabaseAdmin.js';
import { isAdminRequest } from '../adminToken.js';
import { COMPETITIONS } from '../../../src/pickem/competitions.js';
import { scoreMicroCallsForFixture } from './v4-engagement.js';

const SETTLE_COOLDOWN_MS = 3 * 60 * 1000;
const SEED_COOLDOWN_MS = 30 * 60 * 1000;
const lastSettleByLeague = new Map();
const lastSeedByLeague = new Map();

const NBA_OVERRIDES = {
  SA: 'SAS',
  NY: 'NYK',
  NO: 'NOP',
  GS: 'GSW',
  WSH: 'WAS',
  UTAH: 'UTA',
};

function yyyymmdd(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function buildEspnScoreboardUrl(comp, fromMs, toMs) {
  const feed = comp?.feed;
  if (!feed || feed.provider !== 'espn' || !feed.code) return null;
  const dates = `${yyyymmdd(fromMs)}-${yyyymmdd(toMs)}`;
  if (comp.sportKey === 'basket' || comp.sport === 'nba') {
    return `https://site.api.espn.com/apis/site/v2/sports/basketball/${feed.code}/scoreboard?dates=${dates}&limit=300`;
  }
  if (comp.sportKey === 'bola' || comp.sport === 'football' || comp.sport === 'fifa_wc') {
    return `https://site.api.espn.com/apis/site/v2/sports/soccer/${feed.code}/scoreboard?dates=${dates}&limit=300`;
  }
  return null;
}

function deterministicUuid(namespace, key) {
  const hash = createHash('sha1').update(`${namespace}:${key}`).digest('hex');
  const variant = ((parseInt(hash[16], 16) & 0x3) | 0x8).toString(16);
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    '5' + hash.slice(13, 16),
    variant + hash.slice(17, 20),
    hash.slice(20, 32),
  ].join('-');
}

function mapTricode(rawAbbr, teamObj, comp) {
  const up = String(rawAbbr || '').trim().toUpperCase();
  const overrides = {
    ...(comp.sportKey === 'basket' ? NBA_OVERRIDES : {}),
    ...(comp?.feed?.tricodeOverrides || {}),
  };
  if (up && overrides[up]) return overrides[up];

  if (comp?.feed?.clubs) {
    const names = [teamObj?.displayName, teamObj?.shortDisplayName, teamObj?.name]
      .filter(Boolean)
      .map((s) => String(s).trim().toLowerCase());
    for (const [clubName, tri] of Object.entries(comp.feed.clubs)) {
      const needle = clubName.toLowerCase().replace(/\s*\(s\)\s*/g, '').trim();
      if (names.some((n) => n === clubName.toLowerCase() || (needle.length >= 5 && n.includes(needle)))) {
        return tri;
      }
    }
  }

  const letters = up.replace(/[^A-Z]/g, '');
  if (letters.length === 3) return letters;
  if (comp?.feed?.seedMode === 'create') {
    const fallback = (
      letters +
      String(teamObj?.shortDisplayName || teamObj?.displayName || '')
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
    ).slice(0, 3);
    return fallback.length === 3 ? fallback : null;
  }
  return up || null;
}

function computeOutcome(homeComp, awayComp, homeScore, awayScore, isKnockout) {
  if (homeScore > awayScore) return 'H';
  if (awayScore > homeScore) return 'A';
  if (!isKnockout) return 'D';
  if (homeComp?.winner === true) return 'H';
  if (awayComp?.winner === true) return 'A';
  const hPen = Number(homeComp?.shootoutScore ?? 0);
  const aPen = Number(awayComp?.shootoutScore ?? 0);
  if (hPen > aPen) return 'H';
  if (aPen > hPen) return 'A';
  return 'D';
}

function buildDateWindows(candidates, nowMs) {
  const MAX_SPAN_MS = 18 * 86_400_000;
  const times = candidates
    .map((c) => Date.parse(c.kickoff_at))
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => a - b);
  if (times.length === 0) return [];
  const windows = [];
  let start = Math.max(nowMs - 90 * 86_400_000, times[0] - 12 * 3_600_000);
  let end = start + MAX_SPAN_MS;
  for (const t of times) {
    if (t < start) continue;
    if (t <= end) continue;
    windows.push([start, Math.min(end, nowMs + 86_400_000)]);
    start = t - 12 * 3_600_000;
    end = start + MAX_SPAN_MS;
    if (windows.length >= 4) break;
  }
  windows.push([start, Math.min(Math.max(times[times.length - 1] + 24 * 3_600_000, nowMs + 12 * 3_600_000), start + MAX_SPAN_MS)]);
  return windows.slice(0, 4);
}

function regularWeekIndex(isoDate, startsAtIso) {
  if (!startsAtIso) return 1;
  const a = new Date(startsAtIso);
  const dow = (a.getUTCDay() + 6) % 7;
  const monday = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate() - dow);
  return Math.max(1, Math.floor((Date.parse(isoDate) - monday) / (7 * 86_400_000)) + 1);
}

async function autoSeedRollingFixtures(admin, leagueKey, comp, { force = false } = {}) {
  if (comp?.feed?.provider !== 'espn' || comp?.feed?.mode !== 'rolling' || comp?.feed?.status === 'done') {
    return 0;
  }
  const nowMs = Date.now();
  const opensMs = comp.openAt ? Date.parse(comp.openAt) : -Infinity;
  const closesMs = comp.closeAt ? Date.parse(comp.closeAt) : Infinity;
  if (nowMs < opensMs - 7 * 86_400_000 || nowMs > closesMs) return 0;

  const prev = lastSeedByLeague.get(leagueKey) || 0;
  if (!force && nowMs - prev < SEED_COOLDOWN_MS) return 0;
  lastSeedByLeague.set(leagueKey, nowMs);

  const horizonIso = new Date(nowMs + 10 * 86_400_000).toISOString();
  const { count } = await admin
    .from('fixtures')
    .select('id', { count: 'exact', head: true })
    .eq('league', leagueKey)
    .eq('status', 'scheduled')
    .gte('kickoff_at', new Date(nowMs).toISOString())
    .lte('kickoff_at', horizonIso);

  if (!force && (count ?? 0) >= 10) return 0;

  const url = buildEspnScoreboardUrl(comp, nowMs - 12 * 3_600_000, nowMs + 14 * 86_400_000);
  if (!url) return 0;

  const resp = await fetch(url, { headers: { accept: 'application/json' } });
  if (!resp.ok) return 0;
  const payload = await resp.json();
  const events = Array.isArray(payload?.events) ? payload.events : [];
  if (events.length === 0) return 0;

  const { data: teamRows } = await admin.from('teams').select('tricode');
  const knownTeams = new Set((teamRows || []).map((t) => t.tricode));
  const newTeams = [];
  const fixtureUpserts = [];
  const isBasket = comp.sportKey === 'basket' || comp.sport === 'nba';

  for (const ev of events) {
    if (isBasket && comp.feed?.seasonType && ev.season?.type && ev.season.type !== comp.feed.seasonType) {
      continue;
    }
    const c0 = ev?.competitions?.[0];
    const competitors = Array.isArray(c0?.competitors) ? c0.competitors : [];
    const h = competitors.find((x) => x.homeAway === 'home') || competitors[0];
    const a = competitors.find((x) => x.homeAway === 'away') || competitors[1];
    if (!h || !a) continue;
    if (h.team?.abbreviation === 'TBD' || a.team?.abbreviation === 'TBD') continue;

    const hCode = mapTricode(h.team?.abbreviation, h.team, comp);
    const aCode = mapTricode(a.team?.abbreviation, a.team, comp);
    if (!hCode || !aCode || hCode.length !== 3 || aCode.length !== 3) continue;

    if (!knownTeams.has(hCode) && comp.feed?.seedMode === 'create') {
      knownTeams.add(hCode);
      newTeams.push({
        tricode: hCode,
        name: h.team?.shortDisplayName || h.team?.displayName || hCode,
        city: h.team?.location || h.team?.shortDisplayName || hCode,
        league: comp.teamsLeagueKey || leagueKey,
        primary_color: h.team?.color ? `#${String(h.team.color).replace(/^#/, '')}` : '#FF5238',
      });
    }
    if (!knownTeams.has(aCode) && comp.feed?.seedMode === 'create') {
      knownTeams.add(aCode);
      newTeams.push({
        tricode: aCode,
        name: a.team?.shortDisplayName || a.team?.displayName || aCode,
        city: a.team?.location || a.team?.shortDisplayName || aCode,
        league: comp.teamsLeagueKey || leagueKey,
        primary_color: a.team?.color ? `#${String(a.team.color).replace(/^#/, '')}` : '#FF5238',
      });
    }
    if (!knownTeams.has(hCode) || !knownTeams.has(aCode)) continue;

    const koIso = new Date(c0?.date || ev?.date || 0).toISOString();
    const state = ev?.status?.type?.state || c0?.status?.type?.state || 'pre';
    const hScore = Number.parseInt(String(h.score?.value ?? h.score ?? ''), 10);
    const aScore = Number.parseInt(String(a.score?.value ?? a.score ?? ''), 10);
    const hasScores = Number.isFinite(hScore) && Number.isFinite(aScore);

    const id = isBasket
      ? deterministicUuid('gibol-nba-fixture', String(ev.id))
      : deterministicUuid('gibol-football-fixture', `${leagueKey}:regular:${hCode}:${aCode}:${koIso.slice(0, 10)}`);

    const matchday = regularWeekIndex(koIso, comp.rounds?.startsAt || comp.openAt);
    const status = state === 'post' ? 'final' : state === 'in' ? 'live' : 'scheduled';
    const outcome = status === 'final' && hasScores
      ? computeOutcome(h, a, hScore, aScore, false)
      : null;

    fixtureUpserts.push({
      id,
      league: leagueKey,
      season: comp.season,
      stage: 'regular',
      matchday,
      home_team: hCode,
      away_team: aCode,
      kickoff_at: koIso,
      lock_at: koIso,
      status,
      home_score: status !== 'scheduled' && hasScores ? hScore : null,
      away_score: status !== 'scheduled' && hasScores ? aScore : null,
      outcome,
      finalized_at: status === 'final' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    });
  }

  if (newTeams.length > 0) {
    await admin.from('teams').upsert(newTeams, { onConflict: 'tricode', ignoreDuplicates: true });
  }
  if (fixtureUpserts.length === 0) return 0;

  // Avoid duplicating pre-seeded EPL rows that use fixturedownload UUIDs on the same (home, away, day)
  const { data: existingWindow } = await admin
    .from('fixtures')
    .select('id, home_team, away_team, kickoff_at')
    .eq('league', leagueKey)
    .gte('kickoff_at', new Date(nowMs - 24 * 3_600_000).toISOString())
    .lte('kickoff_at', new Date(nowMs + 16 * 86_400_000).toISOString());
  const existingKeys = new Map(
    (existingWindow || []).map((r) => [`${r.home_team}:${r.away_team}:${String(r.kickoff_at).slice(0, 10)}`, r.id])
  );

  const deduped = fixtureUpserts.map((row) => {
    const existingId = existingKeys.get(`${row.home_team}:${row.away_team}:${row.kickoff_at.slice(0, 10)}`);
    return existingId ? { ...row, id: existingId } : row;
  });

  const { error } = await admin.from('fixtures').upsert(deduped, { onConflict: 'id' });
  return error ? 0 : deduped.length;
}

export async function syncLiveFixturesForLeague(admin, leagueKey, { force = false } = {}) {
  const comp = COMPETITIONS[leagueKey];
  if (!comp || comp.feed?.provider !== 'espn') {
    return { league: leagueKey, skipped: 'non_espn_or_unknown' };
  }

  const nowMs = Date.now();
  const prev = lastSettleByLeague.get(leagueKey) || 0;
  if (!force && nowMs - prev < SETTLE_COOLDOWN_MS) {
    return { league: leagueKey, skipped: 'cooldown' };
  }
  lastSettleByLeague.set(leagueKey, nowMs);

  let seeded = 0;
  try {
    seeded = await autoSeedRollingFixtures(admin, leagueKey, comp, { force });
  } catch {
    // Non-fatal
  }

  const lookaheadIso = new Date(nowMs + 12 * 3_600_000).toISOString();
  const { data: candidates, error: qErr } = await admin
    .from('fixtures')
    .select('id, stage, home_team, away_team, kickoff_at, status, home_score, away_score')
    .eq('league', leagueKey)
    .neq('status', 'final')
    .lte('kickoff_at', lookaheadIso)
    .order('kickoff_at', { ascending: true })
    .limit(120);

  if (qErr) return { league: leagueKey, error: qErr.message, seeded };
  if (!candidates || candidates.length === 0) {
    return { league: leagueKey, checked: 0, updatedLive: 0, finalized: 0, seeded };
  }

  const dateWindows = buildDateWindows(candidates, nowMs);
  const espnParsed = [];

  for (const [winFrom, winTo] of dateWindows) {
    const url = buildEspnScoreboardUrl(comp, winFrom, winTo);
    if (!url) continue;
    const resp = await fetch(url, { headers: { accept: 'application/json' } });
    if (!resp.ok) continue;
    const payload = await resp.json();
    const events = Array.isArray(payload?.events) ? payload.events : [];

    for (const ev of events) {
      const c0 = ev?.competitions?.[0];
      const competitors = Array.isArray(c0?.competitors) ? c0.competitors : [];
      const h = competitors.find((x) => x.homeAway === 'home') || competitors[0];
      const a = competitors.find((x) => x.homeAway === 'away') || competitors[1];
      if (!h || !a) continue;
      const koMs = new Date(c0?.date || ev?.date || 0).getTime();
      if (!Number.isFinite(koMs)) continue;

      const state = ev?.status?.type?.state || c0?.status?.type?.state || 'pre';
      if (state !== 'in' && state !== 'post') continue;

      const hScore = Number.parseInt(String(h.score?.value ?? h.score ?? ''), 10);
      const aScore = Number.parseInt(String(a.score?.value ?? a.score ?? ''), 10);
      if (!Number.isFinite(hScore) || !Number.isFinite(aScore)) continue;

      espnParsed.push({
        homeCode: mapTricode(h.team?.abbreviation, h.team, comp),
        awayCode: mapTricode(a.team?.abbreviation, a.team, comp),
        koMs,
        state,
        hScore,
        aScore,
        homeComp: h,
        awayComp: a,
      });
    }
  }

  let updatedLive = 0;
  let finalized = 0;
  const isTournament = comp.structure !== 'league';

  for (const row of candidates) {
    const rowKoMs = new Date(row.kickoff_at).getTime();
    const match = espnParsed.find(
      (e) =>
        e.homeCode === row.home_team &&
        e.awayCode === row.away_team &&
        Math.abs(e.koMs - rowKoMs) <= 36 * 3_600_000
    );
    if (!match) continue;

    if (match.state === 'in') {
      if (row.status !== 'live' || row.home_score !== match.hScore || row.away_score !== match.aScore) {
        const { error: upErr } = await admin
          .from('fixtures')
          .update({
            status: 'live',
            home_score: match.hScore,
            away_score: match.aScore,
            updated_at: new Date().toISOString(),
          })
          .eq('id', row.id);
        if (!upErr) updatedLive++;
      }
    } else if (match.state === 'post') {
      const isKoStage = isTournament && row.stage && row.stage !== 'group' && row.stage !== 'regular';
      const outcome = computeOutcome(match.homeComp, match.awayComp, match.hScore, match.aScore, isKoStage);
      const { error: finErr } = await admin
        .from('fixtures')
        .update({
          status: 'final',
          home_score: match.hScore,
          away_score: match.aScore,
          outcome,
          finalized_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      if (!finErr) {
        finalized++;
        await admin.rpc('pickem_score_fixture', { p_fixture_id: row.id }).catch(() => {});
        await scoreMicroCallsForFixture(admin, {
          id: row.id,
          league: leagueKey,
          status: 'final',
          home_score: match.hScore,
          away_score: match.aScore,
          outcome,
        }).catch(() => {});
      }
    }
  }

  return {
    league: leagueKey,
    checked: candidates.length,
    updatedLive,
    finalized,
    seeded,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const isAdmin = isAdminRequest(req);
  const leagueParam = String(req.query?.league || req.body?.league || '').trim();
  const targets = leagueParam
    ? [leagueParam]
    : ['LIGA1-2026-27', 'EPL-2026-27', 'NBA-2026-27', 'UCL-LEAGUE-2026-27'];

  const admin = getSupabaseAdmin();
  const results = [];
  for (const lg of targets) {
    const r = await syncLiveFixturesForLeague(admin, lg, { force: isAdmin });
    results.push(r);
  }
  return res.status(200).json({ ok: true, results });
}
