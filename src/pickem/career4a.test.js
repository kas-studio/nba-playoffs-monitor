import { describe, it, expect } from 'vitest';
import {
  CAREER_TIERS,
  computeCareerTier,
  advanceDailyStreakState,
  BANTER_CHIPS,
  buildMicroPropsForFixture,
  evaluateMicroCallOutcome,
} from './career4a.js';

describe('Gibol v4 retention, streak shields, career tiers & micro-calls', () => {
  it('computes career tier progression across all 6 ranks', () => {
    expect(CAREER_TIERS.length).toBe(6);
    expect(computeCareerTier(0).current.key).toBe('tarkam');
    expect(computeCareerTier(120).current.key).toBe('kapten');
    expect(computeCareerTier(420).current.key).toBe('pelatih');
    expect(computeCareerTier(800).current.key).toBe('dirtek');
    expect(computeCareerTier(1800).current.key).toBe('maestro');
    const top = computeCareerTier(3500);
    expect(top.current.key).toBe('legenda');
    expect(top.next).toBeNull();
    expect(top.progressPct).toBe(100);
  });

  it('increments daily streaks, awards Perisai Streak at 5 days, and protects a 1-day miss', () => {
    let s = advanceDailyStreakState({}, '2026-12-21', 10);
    expect(s.daily_streak).toBe(1);
    expect(s.career_xp).toBe(10);

    // Same day pick adds XP without double-incrementing streak
    s = advanceDailyStreakState(s, '2026-12-21', 10);
    expect(s.daily_streak).toBe(1);
    expect(s.career_xp).toBe(20);

    // Days 2, 3, 4, 5 -> earns 1 Streak Shield at day 5
    s = advanceDailyStreakState(s, '2026-12-22', 10);
    s = advanceDailyStreakState(s, '2026-12-23', 10);
    s = advanceDailyStreakState(s, '2026-12-24', 10);
    s = advanceDailyStreakState(s, '2026-12-25', 10);
    expect(s.daily_streak).toBe(5);
    expect(s.streak_shields).toBe(1);
    expect(s.shield_earned).toBe(true);

    // Skip Dec 26, play Dec 27 -> consumes shield and advances streak to 6!
    const protectedDay = advanceDailyStreakState(s, '2026-12-27', 10);
    expect(protectedDay.shield_used).toBe(true);
    expect(protectedDay.streak_shields).toBe(0);
    expect(protectedDay.daily_streak).toBe(6);

    // Skip 2+ days with 0 shields -> resets daily_streak to 1 while preserving best_daily_streak
    const reset = advanceDailyStreakState(protectedDay, '2026-12-30', 10);
    expect(reset.daily_streak).toBe(1);
    expect(reset.best_daily_streak).toBe(6);
  });

  it('provides sport-native micro-calls and safe non-toxic banter chips', () => {
    expect(BANTER_CHIPS.length).toBe(8);
    const bolaProps = buildMicroPropsForFixture({ home_team: 'PSB', away_team: 'PSJ', status: 'scheduled' }, 'bola', 'id');
    expect(bolaProps.map((p) => p.key)).toEqual(['first_to_score', 'golden_goal_min']);

    const liveProps = buildMicroPropsForFixture({ home_team: 'ARS', away_team: 'LIV', status: 'live' }, 'bola', 'en');
    expect(liveProps[0].key).toBe('halftime_pulse');
  });

  it('settles deterministic Bonus Micro-Calls accurately when fixtures finalize', () => {
    expect(
      evaluateMicroCallOutcome('total_band', 'tight', { status: 'final', home_score: 112, away_score: 108 })
    ).toEqual({ settled: true, hit: true, points: 2 });
    expect(
      evaluateMicroCallOutcome('total_band', 'blowout', { status: 'final', home_score: 112, away_score: 108 })
    ).toEqual({ settled: true, hit: false, points: 0 });
    expect(
      evaluateMicroCallOutcome('series_length', 'decider', { status: 'final', home_score: 3, away_score: 2 })
    ).toEqual({ settled: true, hit: true, points: 2 });
    expect(
      evaluateMicroCallOutcome('first_to_score', 'H', { status: 'final', home_score: 2, away_score: 0 })
    ).toEqual({ settled: true, hit: true, points: 2 });
    expect(
      evaluateMicroCallOutcome('first_to_score', 'NONE', { status: 'final', home_score: 0, away_score: 0 })
    ).toEqual({ settled: true, hit: true, points: 2 });
    // Both sides scored without play-by-play feed: NONE is settled miss, H/A stays unsettled
    expect(
      evaluateMicroCallOutcome('first_to_score', 'NONE', { status: 'final', home_score: 2, away_score: 1 })
    ).toEqual({ settled: true, hit: false, points: 0 });
    expect(
      evaluateMicroCallOutcome('first_to_score', 'H', { status: 'final', home_score: 2, away_score: 1 })
    ).toEqual({ settled: false, hit: false, points: 0 });
  });
});
