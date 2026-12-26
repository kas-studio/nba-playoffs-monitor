/**
 * api/_lib/pickem/v4-engagement.js — Gibol v4 Engagement, Retention & Social Endpoints.
 *
 * Consolidated inside `api/pickem.js` (0 extra Vercel function slots):
 *   - `list-clans`        GET  -> Public Supporter Clans leaderboard + viewer's clan
 *   - `join-clan`         POST -> Join or switch Supporter Clan allegiance
 *   - `fixture-intel`     GET  -> Inline Form (last 5), Standings summary, H2H, post-pick Consensus,
 *                                 Bonus Micro-Calls, and Match Banter in one fast roundtrip
 *   - `upsert-micro-call` POST -> Save 1-tap Bonus Prop / Golden Goal / Halftime Pulse (+5 XP)
 *   - `match-banter`      GET/POST -> Structured non-toxic Quick Banter Chips & 120c reactions
 */

import { getSupabaseAdmin, getUserFromAuthHeader } from '../supabaseAdmin.js';
import { COMPETITIONS } from '../../../src/pickem/competitions.js';
import {
  advanceDailyStreakState,
  wibDateString,
  BANTER_CHIP_MAP,
  evaluateMicroCallOutcome,
} from '../../../src/pickem/career4a.js';
import { computeFixtureConsensus, isFixtureLocked } from './fixture-consensus.js';
import { parseBody, BANNED_VOCAB } from './league-config.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_PROPS = new Set(['first_to_score', 'total_band', 'golden_goal_min', 'halftime_pulse', 'series_length']);

/**
 * Updates a signed-in user's daily streak, Streak Shield, Career XP, and Supporter Clan score.
 * Safe best-effort helper called on predictions, bracket locks, and micro-calls.
 */
export async function touchServerDailyStreak(admin, userId, xpGain = 10, clanPointsGain = 3) {
  if (!admin || !userId) return null;
  try {
    const { data: prof } = await admin
      .from('profiles')
      .select('id, daily_streak, best_daily_streak, streak_shields, last_active_day, career_xp, clan_slug')
      .eq('id', userId)
      .maybeSingle();

    const next = advanceDailyStreakState(prof || {}, wibDateString(), xpGain);
    const { data: updated } = await admin
      .from('profiles')
      .upsert(
        {
          id: userId,
          daily_streak: next.daily_streak,
          best_daily_streak: next.best_daily_streak,
          streak_shields: next.streak_shields,
          last_active_day: next.last_active_day,
          career_xp: next.career_xp,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select('daily_streak, best_daily_streak, streak_shields, last_active_day, career_xp, clan_slug')
      .maybeSingle();

    const clanSlug = updated?.clan_slug || prof?.clan_slug;
    if (clanSlug && clanPointsGain > 0) {
      const { data: clan } = await admin
        .from('supporter_clans')
        .select('slug, total_xp, weekly_points')
        .eq('slug', clanSlug)
        .maybeSingle();
      if (clan) {
        await admin
          .from('supporter_clans')
          .update({
            total_xp: (clan.total_xp || 0) + xpGain,
            weekly_points: (clan.weekly_points || 0) + clanPointsGain,
          })
          .eq('slug', clanSlug);
      }
    }

    return {
      ...(updated || next),
      shield_used: next.shield_used,
      shield_earned: next.shield_earned,
    };
  } catch {
    return null;
  }
}

export async function listClansHandler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const admin = getSupabaseAdmin();
  const user = await getUserFromAuthHeader(req.headers.authorization || req.headers.Authorization);

  const [{ data: clans, error }, myProfRes] = await Promise.all([
    admin
      .from('supporter_clans')
      .select('slug, name, club_code, sport, region, accent_color, motto_id, motto_en, member_count, total_xp, weekly_points, exact_hits')
      .order('weekly_points', { ascending: false }),
    user
      ? admin.from('profiles').select('clan_slug, favorite_team, daily_streak, streak_shields, career_xp').eq('id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  if (error) return res.status(500).json({ error: error.message });

  res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30');
  return res.status(200).json({
    ok: true,
    clans: clans || [],
    my_clan_slug: myProfRes?.data?.clan_slug || null,
    my_career: myProfRes?.data || null,
  });
}

export async function joinClanHandler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const user = await getUserFromAuthHeader(req.headers.authorization || req.headers.Authorization);
  if (!user) return res.status(401).json({ error: 'Not authenticated' });

  const body = parseBody(req);
  const slug = String(body?.clan_slug || '').trim().toLowerCase();
  if (!slug) return res.status(400).json({ error: 'clan_slug required' });

  const admin = getSupabaseAdmin();
  const { data: clan } = await admin
    .from('supporter_clans')
    .select('slug, name, club_code, member_count, total_xp')
    .eq('slug', slug)
    .maybeSingle();
  if (!clan) return res.status(404).json({ error: 'clan not found' });

  const { data: prevProf } = await admin
    .from('profiles')
    .select('clan_slug, career_xp')
    .eq('id', user.id)
    .maybeSingle();
  const prevSlug = prevProf?.clan_slug || null;

  if (prevSlug !== slug) {
    if (prevSlug) {
      const { data: oldClan } = await admin
        .from('supporter_clans')
        .select('member_count')
        .eq('slug', prevSlug)
        .maybeSingle();
      if (oldClan) {
        await admin
          .from('supporter_clans')
          .update({ member_count: Math.max(0, (oldClan.member_count || 1) - 1) })
          .eq('slug', prevSlug);
      }
    }
    await admin
      .from('supporter_clans')
      .update({
        member_count: (clan.member_count || 0) + 1,
        total_xp: (clan.total_xp || 0) + 15,
      })
      .eq('slug', slug);
  }

  const nextXp = (prevProf?.career_xp || 0) + (prevSlug ? 0 : 15);
  const { data: updated, error: upErr } = await admin
    .from('profiles')
    .upsert(
      {
        id: user.id,
        clan_slug: slug,
        favorite_team: clan.club_code,
        career_xp: nextXp,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    .select('id, clan_slug, favorite_team, career_xp')
    .maybeSingle();

  if (upErr) return res.status(500).json({ error: upErr.message });
  return res.status(200).json({ ok: true, clan_slug: slug, clan, profile: updated });
}

function summarizeTeamForm(finals, teamCode, isBasketball) {
  const teamGames = finals
    .filter((g) => g.home_team === teamCode || g.away_team === teamCode)
    .sort((a, b) => new Date(b.kickoff_at) - new Date(a.kickoff_at));

  const last5 = teamGames.slice(0, 5).map((g) => {
    const isHome = g.home_team === teamCode;
    const myScore = isHome ? g.home_score : g.away_score;
    const oppScore = isHome ? g.away_score : g.home_score;
    const opp = isHome ? g.away_team : g.home_team;
    let res = 'D';
    if (myScore > oppScore) res = 'W';
    else if (myScore < oppScore) res = 'L';
    return { res, opp, score: `${myScore ?? 0}-${oppScore ?? 0}` };
  });

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let gf = 0;
  let ga = 0;
  for (const g of teamGames) {
    const isHome = g.home_team === teamCode;
    const ms = Number(isHome ? g.home_score : g.away_score) || 0;
    const os = Number(isHome ? g.away_score : g.home_score) || 0;
    gf += ms;
    ga += os;
    if (ms > os) wins += 1;
    else if (ms < os) losses += 1;
    else draws += 1;
  }

  const pts = isBasketball ? wins * 2 : wins * 3 + draws;
  return {
    played: teamGames.length,
    wins,
    draws,
    losses,
    pts,
    gd: gf - ga,
    last5: last5.reverse(), // chronological left->right (most recent on right)
  };
}

export async function fixtureIntelHandler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const fixtureId = String(req.query?.fixture_id || req.query?.id || '').trim();
  if (!UUID.test(fixtureId)) {
    return res.status(400).json({ error: 'fixture_id must be uuid' });
  }

  const admin = getSupabaseAdmin();
  const user = await getUserFromAuthHeader(req.headers.authorization || req.headers.Authorization);
  const viewerPicked = req.query?.viewer_picked === '1';

  const { data: fx, error: fxErr } = await admin
    .from('fixtures')
    .select('id, league, season, stage, matchday, home_team, away_team, kickoff_at, lock_at, status, home_score, away_score')
    .eq('id', fixtureId)
    .maybeSingle();
  if (fxErr) return res.status(500).json({ error: fxErr.message });
  if (!fx) return res.status(404).json({ error: 'fixture not found' });

  const comp = COMPETITIONS[fx.league];
  const isBasket = comp?.sportKey === 'basket' || comp?.sport === 'nba';
  const allowDraw = !isBasket && comp?.sportKey !== 'mlbb' && comp?.sportKey !== 'badminton' && comp?.sportKey !== 'voli' && comp?.sportKey !== 'footy';

  const [finalsRes, predsRes, microRes, banterRes] = await Promise.all([
    admin
      .from('fixtures')
      .select('home_team, away_team, home_score, away_score, kickoff_at')
      .eq('league', fx.league)
      .eq('status', 'final')
      .order('kickoff_at', { ascending: false })
      .limit(240),
    admin
      .from('predictions')
      .select('user_id, picked_outcome, picked_home, picked_away, is_jagoan')
      .eq('fixture_id', fixtureId)
      .limit(3000),
    admin
      .from('fixture_micro_calls')
      .select('user_id, prop_key, picked_value')
      .eq('fixture_id', fixtureId)
      .limit(2000),
    admin
      .from('match_banter')
      .select('id, author_name, clan_slug, chip_code, note, created_at')
      .eq('scope_type', 'fixture')
      .eq('scope_id', fixtureId)
      .order('created_at', { ascending: false })
      .limit(16),
  ]);

  const finals = finalsRes.data || [];
  const homeForm = summarizeTeamForm(finals, fx.home_team, isBasket);
  const awayForm = summarizeTeamForm(finals, fx.away_team, isBasket);

  // Compute standings ranks within the league's completed fixtures
  const clubTable = new Map();
  for (const g of finals) {
    for (const side of ['home', 'away']) {
      const code = side === 'home' ? g.home_team : g.away_team;
      const ms = Number(side === 'home' ? g.home_score : g.away_score) || 0;
      const os = Number(side === 'home' ? g.away_score : g.home_score) || 0;
      const cur = clubTable.get(code) || { code, pts: 0, gd: 0, w: 0 };
      cur.gd += ms - os;
      if (ms > os) {
        cur.w += 1;
        cur.pts += isBasket ? 2 : 3;
      } else if (ms === os && !isBasket) {
        cur.pts += 1;
      }
      clubTable.set(code, cur);
    }
  }
  const sortedClubs = [...clubTable.values()].sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.w - a.w);
  const rankOf = (code) => {
    const i = sortedClubs.findIndex((c) => c.code === code);
    return i >= 0 ? i + 1 : null;
  };

  // Head-to-head in this competition
  const h2hGames = finals.filter(
    (g) =>
      (g.home_team === fx.home_team && g.away_team === fx.away_team) ||
      (g.home_team === fx.away_team && g.away_team === fx.home_team)
  );
  let homeH2hWins = 0;
  let awayH2hWins = 0;
  let h2hDraws = 0;
  for (const g of h2hGames) {
    const hs = Number(g.home_score) || 0;
    const as = Number(g.away_score) || 0;
    if (hs === as) h2hDraws += 1;
    else if ((g.home_team === fx.home_team && hs > as) || (g.away_team === fx.home_team && as > hs)) homeH2hWins += 1;
    else awayH2hWins += 1;
  }

  const allPreds = predsRes.data || [];
  const userHasServerPick = Boolean(user && allPreds.some((p) => p.user_id === user.id));
  const locked = isFixtureLocked(fx);
  const revealConsensus = locked || viewerPicked || userHasServerPick;
  const consensus = revealConsensus ? computeFixtureConsensus(allPreds, { allowDraw }) : null;

  // Micro-call tallies + viewer's own calls
  const microSummary = {};
  const myMicroCalls = {};
  for (const m of microRes.data || []) {
    if (!microSummary[m.prop_key]) microSummary[m.prop_key] = {};
    microSummary[m.prop_key][m.picked_value] = (microSummary[m.prop_key][m.picked_value] || 0) + 1;
    if (user && m.user_id === user.id) {
      myMicroCalls[m.prop_key] = m.picked_value;
    }
  }

  res.setHeader('Cache-Control', user ? 'private, max-age=12' : 'public, max-age=20, s-maxage=30');
  return res.status(200).json({
    ok: true,
    fixture_id: fixtureId,
    locked,
    consensus_revealed: revealConsensus,
    consensus,
    intel: {
      home: { ...homeForm, rank: rankOf(fx.home_team) },
      away: { ...awayForm, rank: rankOf(fx.away_team) },
      total_clubs: sortedClubs.length,
      h2h: {
        meetings: h2hGames.length,
        home_wins: homeH2hWins,
        draws: h2hDraws,
        away_wins: awayH2hWins,
      },
    },
    micro_summary: microSummary,
    my_micro_calls: myMicroCalls,
    banter: banterRes.data || [],
  });
}

export async function upsertMicroCallHandler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const user = await getUserFromAuthHeader(req.headers.authorization || req.headers.Authorization);
  if (!user) return res.status(401).json({ error: 'Not authenticated' });

  const body = parseBody(req);
  const fixtureId = String(body?.fixture_id || '').trim();
  const propKey = String(body?.prop_key || '').trim();
  const pickedValue = String(body?.picked_value || '').trim().slice(0, 32);

  if (!UUID.test(fixtureId)) return res.status(400).json({ error: 'fixture_id must be uuid' });
  if (!VALID_PROPS.has(propKey)) return res.status(400).json({ error: 'invalid prop_key' });
  if (!pickedValue) return res.status(400).json({ error: 'picked_value required' });

  const admin = getSupabaseAdmin();
  const { data: fx } = await admin
    .from('fixtures')
    .select('id, status, lock_at')
    .eq('id', fixtureId)
    .maybeSingle();
  if (!fx) return res.status(404).json({ error: 'fixture not found' });
  if (fx.status === 'final') return res.status(409).json({ error: 'fixture already final' });
  if (propKey !== 'halftime_pulse' && new Date(fx.lock_at).getTime() <= Date.now()) {
    return res.status(409).json({ error: 'fixture locked' });
  }

  const { data, error } = await admin
    .from('fixture_micro_calls')
    .upsert(
      {
        user_id: user.id,
        fixture_id: fixtureId,
        prop_key: propKey,
        picked_value: pickedValue,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,fixture_id,prop_key' }
    )
    .select('id, fixture_id, prop_key, picked_value, updated_at')
    .maybeSingle();

  if (error) return res.status(500).json({ error: error.message });

  const streak = await touchServerDailyStreak(admin, user.id, 5, 1);
  return res.status(200).json({ ok: true, micro_call: data, streak });
}

export async function matchBanterHandler(req, res) {
  const admin = getSupabaseAdmin();

  if (req.method === 'GET') {
    const scopeType = req.query?.scope_type === 'grup' ? 'grup' : 'fixture';
    const scopeId = String(req.query?.scope_id || '').trim();
    if (!scopeId) return res.status(400).json({ error: 'scope_id required' });

    const { data, error } = await admin
      .from('match_banter')
      .select('id, scope_type, scope_id, author_name, clan_slug, chip_code, note, created_at')
      .eq('scope_type', scopeType)
      .eq('scope_id', scopeId)
      .order('created_at', { ascending: false })
      .limit(24);

    if (error) return res.status(500).json({ error: error.message });

    const chipCounts = {};
    for (const r of data || []) {
      chipCounts[r.chip_code] = (chipCounts[r.chip_code] || 0) + 1;
    }

    res.setHeader('Cache-Control', 'public, max-age=10, s-maxage=15');
    return res.status(200).json({ ok: true, items: data || [], chip_counts: chipCounts });
  }

  if (req.method === 'POST') {
    const user = await getUserFromAuthHeader(req.headers.authorization || req.headers.Authorization);
    const body = parseBody(req);
    const scopeType = body?.scope_type === 'grup' ? 'grup' : 'fixture';
    const scopeId = String(body?.scope_id || '').trim().slice(0, 64);
    const chipCode = String(body?.chip_code || '').trim();
    const rawNote = body?.note ? String(body.note).trim().slice(0, 120) : null;

    if (!scopeId) return res.status(400).json({ error: 'scope_id required' });
    if (!BANTER_CHIP_MAP[chipCode]) return res.status(400).json({ error: 'invalid chip_code' });
    if (rawNote && BANNED_VOCAB.test(rawNote)) {
      return res.status(400).json({ error: 'Keep banter clean and sports-only' });
    }

    let authorName = String(body?.author_name || '').trim().slice(0, 24);
    let clanSlug = body?.clan_slug ? String(body.clan_slug).trim().slice(0, 36) : null;

    if (user) {
      const { data: prof } = await admin
        .from('profiles')
        .select('nickname, clan_slug')
        .eq('id', user.id)
        .maybeSingle();
      authorName = prof?.nickname || authorName || (user.email ? user.email.split('@')[0] : 'Suporter');
      clanSlug = prof?.clan_slug || clanSlug;
    } else if (!authorName || BANNED_VOCAB.test(authorName)) {
      authorName = 'Suporter Gibol';
    }
    if (authorName.length < 2) authorName = 'Suporter';

    const { data, error } = await admin
      .from('match_banter')
      .insert({
        scope_type: scopeType,
        scope_id: scopeId,
        user_id: user?.id || null,
        author_name: authorName,
        clan_slug: clanSlug,
        chip_code: chipCode,
        note: rawNote || null,
      })
      .select('id, scope_type, scope_id, author_name, clan_slug, chip_code, note, created_at')
      .maybeSingle();

    if (error) return res.status(500).json({ error: error.message });
    if (user) await touchServerDailyStreak(admin, user.id, 3, 1);
    return res.status(200).json({ ok: true, item: data });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
}

/**
 * Best-effort settlement for `public.fixture_micro_calls` when a fixture transitions to `final`.
 * Idempotent: awards Career XP + Clan points only on the first transition from `bonus_points IS NULL`.
 */
export async function scoreMicroCallsForFixture(admin, fx) {
  if (!admin || !fx?.id || fx.status !== 'final') {
    return { settled: 0, hits: 0 };
  }
  try {
    const { data: calls, error } = await admin
      .from('fixture_micro_calls')
      .select('id, user_id, prop_key, picked_value, bonus_points')
      .eq('fixture_id', fx.id)
      .limit(2000);
    if (error || !calls || calls.length === 0) {
      return { settled: 0, hits: 0 };
    }

    let settled = 0;
    let hits = 0;
    const nowIso = new Date().toISOString();

    for (const row of calls) {
      const res = evaluateMicroCallOutcome(row.prop_key, row.picked_value, fx);
      if (!res.settled) continue;
      settled += 1;
      if (res.hit) hits += 1;

      if (row.bonus_points !== res.points) {
        const wasUnscored = row.bonus_points == null;
        const { error: upErr } = await admin
          .from('fixture_micro_calls')
          .update({
            bonus_points: res.points,
            updated_at: nowIso,
          })
          .eq('id', row.id);
        if (!upErr && wasUnscored && res.points > 0 && row.user_id) {
          await touchServerDailyStreak(admin, row.user_id, res.points * 5, res.points);
        }
      }
    }

    return { settled, hits };
  } catch {
    return { settled: 0, hits: 0 };
  }
}
