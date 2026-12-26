import { describe, expect, it } from 'vitest';
import {
  chooseIleaguePekansToSync,
  parseIleagueBadge,
  parseIleaguePekanHtml,
  resolveIleagueTricode,
} from './ileague-superleague.js';

const ALL_18_ILEAGUE_NAMES = [
  ['AREMA FC', 'ARC'],
  ['BALI UNITED FC', 'BLU'],
  ['BHAYANGKARA LAMPUNG FC', 'BHY'],
  ['BORNEO FC SAMARINDA', 'BOR'],
  ['DEWA UNITED BANTEN FC', 'DEW'],
  ['GARUDAYAKSA FC', 'GYK'],
  ['ISENMULANG KALTENG FC', 'IKF'],
  ['JAVA UNITED FC', 'JAV'],
  ['MADURA UNITED FC', 'MDR'],
  ['PSIM YOGYAKARTA', 'PSI'],
  ['PSM MAKASSAR', 'PSM'],
  ['PSS SLEMAN', 'SLM'],
  ['PERSEBAYA SURABAYA', 'PSS'],
  ['PERSIB BANDUNG', 'PSB'],
  ['PERSIJA JAKARTA', 'PSJ'],
  ['PERSIJAP JEPARA', 'PJP'],
  ['PERSIK KEDIRI', 'KED'],
  ['PERSITA', 'PST'],
];

describe('BRI Super League 2026/27 official ileague.id parser', () => {
  it('maps all 18 official ileague.id clubs to unique 3-letter tricodes', () => {
    const seen = new Set();
    for (const [raw, expected] of ALL_18_ILEAGUE_NAMES) {
      expect(resolveIleagueTricode(raw), raw).toBe(expected);
      expect(resolveIleagueTricode(raw.replace(/\s+/g, '_')), `${raw} slug`).toBe(expected);
      seen.add(expected);
    }
    expect(seen.size).toBe(18);
  });

  it('parses scheduled WIB kickoffs, live score badges, and FT final scorelines', () => {
    const sched = parseIleagueBadge('15:30', '2026-12-26');
    expect(sched.status).toBe('scheduled');
    expect(sched.kickoff_at).toBe('2026-12-26T08:30:00.000Z');
    expect(sched.hasExactTime).toBe(true);

    const live = parseIleagueBadge("67' 2:1", '2026-12-26');
    expect(live.status).toBe('live');
    expect(live.home_score).toBe(2);
    expect(live.away_score).toBe(1);

    const finalDraw = parseIleagueBadge('<span style="color:#efff00;">FT</span> 2:2', '2026-12-21');
    expect(finalDraw.status).toBe('final');
    expect(finalDraw.home_score).toBe(2);
    expect(finalDraw.away_score).toBe(2);
    expect(finalDraw.outcome).toBe('D');
    expect(finalDraw.hasExactTime).toBe(false);
  });

  it('extracts full Pekan rows from ileague.id table markup and chooses rolling Pekans', () => {
    const sampleHtml = `
      <a class="table-row" href="https://ileague.id/result/detail/BRI_SUPER_LEAGUE_2026-27/2026-12-21/ISENMULANG_KALTENG_FC/PSM_MAKASSAR">
        <table><tr>
          <td><b>ISENMULANG KALTENG FC</b></td>
          <td><span class="badge badge-secondary"><span>FT</span> 2:2</span></td>
          <td><b>PSM MAKASSAR</b></td>
        </tr></table>
      </a>
      <a class="table-row" href="https://ileague.id/result/detail/BRI_SUPER_LEAGUE_2026-27/2026-12-26/PSS_SLEMAN_/PERSIJA_JAKARTA">
        <table><tr>
          <td><b>PSS SLEMAN</b></td>
          <td><span class="badge badge-secondary">19:00</span></td>
          <td><b>PERSIJA JAKARTA</b></td>
        </tr></table>
      </a>
    `;
    const rows = parseIleaguePekanHtml(sampleHtml, 17);
    expect(rows.length).toBe(2);
    expect(rows[0]).toMatchObject({
      matchday: 17,
      home_team: 'IKF',
      away_team: 'PSM',
      status: 'final',
      home_score: 2,
      away_score: 2,
      outcome: 'D',
    });
    expect(rows[1]).toMatchObject({
      matchday: 17,
      home_team: 'SLM',
      away_team: 'PSJ',
      status: 'scheduled',
      kickoff_at: '2026-12-26T12:00:00.000Z',
    });

    const nowMs = Date.parse('2026-12-26T04:00:00Z');
    const chosen = chooseIleaguePekansToSync(
      [
        { matchday: 16, status: 'final', kickoff_at: '2026-12-21T12:00:00Z' },
        { matchday: 17, status: 'scheduled', kickoff_at: '2026-12-26T08:30:00Z' },
      ],
      nowMs,
      34
    );
    expect(chosen).toEqual([17, 18, 19]);
  });
});
