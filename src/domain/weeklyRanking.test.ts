import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDtCareerSummaryText,
  buildDtScoreBreakdown,
  buildLeyendasCareerSummaryText,
  buildLeyendasScoreBreakdown,
  computeCareerIndexFromScore,
  formatWeeklyCountdown,
  getChileWeekInfo,
} from './weeklyRanking.ts';
import {
  buildDtLeaderboardRecord,
  getIsoWeekKey,
} from './dtCareer/narrativeEngine.ts';
import type { DtCareerState } from './dtCareer/types.ts';

describe('weeklyRanking (Monday 00:00 America/Santiago)', () => {
  it('rolls over strictly at Monday 00:00 Chile time (UTC-3 summer)', () => {
    // Sunday 2026-12-27 23:59:30 CLT (UTC-3) === 2026-12-28T02:59:30Z
    const justBefore = new Date('2026-12-28T02:59:30.000Z');
    // Monday 2026-12-28 00:00:00 CLT (UTC-3) === 2026-12-28T03:00:00Z
    const rightAtReset = new Date('2026-12-28T03:00:00.000Z');

    const beforeInfo = getChileWeekInfo(justBefore);
    const afterInfo = getChileWeekInfo(rightAtReset);

    assert.notEqual(beforeInfo.weekKey, afterInfo.weekKey);
    assert.equal(beforeInfo.msRemaining, 30_000);
    assert.equal(beforeInfo.resetsAtISO, rightAtReset.toISOString());
    assert.ok(afterInfo.msRemaining >= 6 * 86400 * 1000);
    assert.match(formatWeeklyCountdown(beforeInfo.msRemaining), /^0d 00h 00m 30s$/);
    assert.match(beforeInfo.dateRangeLabel, /\d+ \w+ – \d+ \w+/);
  });

  it('keeps DT getIsoWeekKey synced with America/Santiago Monday 00:00', () => {
    // Sunday 23:30 CLT is already Monday 02:30 UTC, so local/UTC would falsely flip early
    const sundayNightChile = new Date('2026-12-28T02:30:00.000Z');
    assert.equal(getIsoWeekKey(sundayNightChile), getChileWeekInfo(sundayNightChile).weekKey);
    assert.equal(getIsoWeekKey(sundayNightChile), '2026-W52');
  });

  it('computes bounded, monotonic Career Index and exact breakdown sums for DT', () => {
    const rookie = buildDtScoreBreakdown({
      titlesCount: 0,
      wins: 6,
      draws: 3,
      losses: 5,
      winRate: 43,
      reputation: 38,
      seasonsCompleted: 1,
      boardSatisfaction: 62,
      awardsBonusPoints: 0,
    });

    const legend = buildDtScoreBreakdown({
      titlesCount: 4,
      wins: 65,
      draws: 12,
      losses: 8,
      winRate: 76,
      reputation: 94,
      seasonsCompleted: 5,
      boardSatisfaction: 92,
      awardsBonusPoints: 700,
      awardsCount: 5,
    });

    assert.equal(
      rookie.breakdown.reduce((s, i) => s + i.points, 0),
      rookie.score
    );
    assert.equal(
      legend.breakdown.reduce((s, i) => s + i.points, 0),
      legend.score
    );
    assert.ok(legend.score > rookie.score);
    assert.ok(legend.careerIndex > rookie.careerIndex);
    assert.ok(rookie.careerIndex >= 0 && rookie.careerIndex <= 1000);
    assert.ok(legend.careerIndex >= 0 && legend.careerIndex <= 1000);
    assert.equal(legend.indexTier, 'Leyenda UFRO');
  });

  it('computes exact breakdown sums and narrative summaries for Leyendas', () => {
    const res = buildLeyendasScoreBreakdown({
      maxOvr: 92,
      titlesCount: 3,
      awardsCount: 4,
      totyCount: 2,
      caps: 12,
      semestersPlayed: 10,
      uniqueClubs: 1,
      stats: { g: 48, a: 21, m: 60, pts: 0, reb: 0, ast: 0, blk: 0, ace: 0 },
      climbedFromThirdToFirst: true,
      hasScholarship: true,
      postgradStage: 'MAGISTER',
      sportKey: 'futbol',
    });

    assert.equal(
      res.breakdown.reduce((s, i) => s + i.points, 0),
      res.score
    );
    assert.ok(res.careerIndex >= 700 && res.careerIndex <= 1000);

    const idx = computeCareerIndexFromScore(0, 7500);
    assert.equal(idx.careerIndex, 0);
    assert.equal(idx.indexTier, 'Promesa');

    const dtText = buildDtCareerSummaryText({
      managerName: 'Sofía Rojas',
      clubName: 'Industrial FC',
      disciplineLabel: 'Fútbol 7 Mujeres',
      seasonsCompleted: 3,
      titlesCount: 2,
      wins: 30,
      draws: 6,
      losses: 4,
      winRate: 75,
      reputation: 88,
      clubsCount: 1,
    });
    assert.ok(dtText.includes('Sofía Rojas'));
    assert.ok(dtText.includes('Industrial FC'));

    const leyText = buildLeyendasCareerSummaryText({
      playerName: 'Mateo Díaz',
      finalTeam: 'Medicina FC',
      career: 'Medicina',
      sportLabel: 'Fútbol 7',
      semestersPlayed: 10,
      uniqueClubs: 2,
      titlesCount: 2,
      awardsCount: 3,
      maxOvr: 89,
      statsSummary: '35G · 18A',
    });
    assert.ok(leyText.includes('Mateo Díaz'));
    assert.ok(leyText.includes('Medicina FC'));
  });

  it('builds a full DT leaderboard record with index, breakdown, trophies, and history', () => {
    const fakeState = {
      id: 'dt_test_1',
      disciplineGroup: 'f7-h',
      userClubId: 'club-ind',
      clubs: [
        {
          id: 'club-ind',
          nombre: 'Ingeniería Civil Industrial',
          sigla: 'ICI',
          escudo: '',
          boardSatisfaction: 86,
        },
      ],
      manager: {
        name: 'Camila Torres',
        gender: 'Femenino',
        career: 'Ingeniería Civil Industrial',
        reputation: 82,
        seasonsCompleted: 2,
        totalWins: 24,
        totalDraws: 5,
        totalLosses: 3,
        titles: [
          {
            id: 't1',
            title: 'Campeonato Intercarreras 1ª Div',
            seasonYear: 2028,
            clubName: 'Ingeniería Civil Industrial',
            competition: '1ª División',
          },
        ],
        clubsManaged: ['Ingeniería Civil Industrial'],
      },
      awardsHistory: [
        {
          seasonYear: 2028,
          mvp: { playerName: 'Lucas Pino', isUserClub: true },
          bestManagerName: 'Camila Torres',
          toty: [{ playerName: 'Lucas Pino', isUserClub: true }],
          userAwardBonusPoints: 300,
        },
      ],
      seasonHistory: [
        {
          seasonYear: 2027,
          clubName: 'Ingeniería Civil Industrial',
          clubSigla: 'ICI',
          divisionLevel: 1,
          leaguePosition: 3,
          wins: 10,
          draws: 3,
          losses: 3,
          goalsFor: 32,
          goalsAgainst: 18,
          titlesWon: [],
          promoted: false,
          relegated: false,
        },
        {
          seasonYear: 2028,
          clubName: 'Ingeniería Civil Industrial',
          clubSigla: 'ICI',
          divisionLevel: 1,
          leaguePosition: 1,
          wins: 14,
          draws: 2,
          losses: 0,
          goalsFor: 44,
          goalsAgainst: 12,
          titlesWon: ['Campeonato Intercarreras 1ª Div'],
          promoted: false,
          relegated: false,
        },
      ],
      scenarioId: 'glory',
    } as unknown as DtCareerState;

    const record = buildDtLeaderboardRecord(fakeState, 'uid-abc', new Date('2026-12-23T18:00:00Z'));
    assert.equal(record.managerName, 'Camila Torres');
    assert.equal(record.weekKey, getChileWeekInfo(new Date('2026-12-23T18:00:00Z')).weekKey);
    assert.ok(typeof record.careerIndex === 'number' && record.careerIndex > 0);
    assert.ok(record.scoreBreakdown && record.scoreBreakdown.length >= 4);
    assert.ok(record.summaryText && record.summaryText.includes('Camila Torres'));
    assert.equal(record.titles?.length, 1);
    assert.equal(record.awardsWon?.length, 3);
    assert.equal(record.seasonHistory?.length, 2);
    assert.equal(record.goalsFor, 76);
    assert.equal(record.goalsAgainst, 30);
  });
});
