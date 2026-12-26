import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCampusTrophyCabinet,
  computeHeadToHead,
  computeMarketOpportunity,
  estimateFairMarketValue,
} from './campusHistory';
import { decodeTacticalCode, encodeTacticalCode } from './tacticsCatalog';
import type { DtCareerState, DtMatch, DtPlayer } from './types';

test('encodeTacticalCode / decodeTacticalCode round-trips and validates checksum', () => {
  const code = encodeTacticalCode('ING', {
    formation: '1-2-3-1',
    buildUpStyle: 'SHORT_PASSING',
    defensiveApproach: 'HIGH_BLOCK',
    mentality: 'Ofensiva',
    playStyleId: 'TIKI_TAKA',
  });
  assert.match(code, /^NFC1-ING-1-2-3-1-SP-HB-O-TT-[0-9A-Z]{2}$/);

  const decoded = decodeTacticalCode(code, ['1-2-3-1', '1-3-2-1']);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.data.formation, '1-2-3-1');
    assert.equal(decoded.data.buildUpStyle, 'SHORT_PASSING');
    assert.equal(decoded.data.defensiveApproach, 'HIGH_BLOCK');
    assert.equal(decoded.data.mentality, 'Ofensiva');
    assert.equal(decoded.data.playStyleId, 'TIKI_TAKA');
  }

  // Tampered checksum should fail
  const tampered = `${code.slice(0, -1)}${code.endsWith('0') ? '1' : '0'}`;
  const bad = decodeTacticalCode(tampered, ['1-2-3-1']);
  assert.equal(bad.ok, false);

  // Wrong discipline formation should fail
  const wrongDisc = decodeTacticalCode(code, ['2-1-2 Zona']);
  assert.equal(wrongDisc.ok, false);
});

test('computeHeadToHead summarizes wins, draws, penalties, streak, and biggest win', () => {
  const matches: DtMatch[] = [
    {
      id: 'm1',
      homeClubId: 'A',
      awayClubId: 'B',
      homeScore: 4,
      awayScore: 1,
      played: true,
      dateISO: '2026-04-10',
      roundLabel: 'Fecha 1',
      competition: 'LIGA',
      isClassic: true,
      isUserMatch: true,
    } as DtMatch,
    {
      id: 'm2',
      homeClubId: 'B',
      awayClubId: 'A',
      homeScore: 2,
      awayScore: 2,
      played: true,
      dateISO: '2026-05-10',
      roundLabel: 'Fecha 5',
      competition: 'LIGA',
      isClassic: false,
      isUserMatch: true,
    } as DtMatch,
    {
      id: 'm3',
      homeClubId: 'B',
      awayClubId: 'A',
      homeScore: 1,
      awayScore: 1,
      played: true,
      dateISO: '2026-06-10',
      roundLabel: 'Copa Semi',
      competition: 'COPA_FACULTAD',
      isClassic: false,
      isUserMatch: true,
      penaltyShootout: {
        winnerSide: 'away',
        homePens: 3,
        awayPens: 4,
      },
    } as unknown as DtMatch,
  ];

  const h2h = computeHeadToHead('A', 'B', matches);
  assert.equal(h2h.played, 3);
  assert.equal(h2h.winsA, 2);
  assert.equal(h2h.draws, 1);
  assert.equal(h2h.winsB, 0);
  assert.equal(h2h.goalsA, 7);
  assert.equal(h2h.goalsB, 4);
  assert.equal(h2h.classicsPlayed, 1);
  assert.equal(h2h.biggestWin?.scoreText, '4-1');
  assert.equal(h2h.streakText, '1 victoria(s) seguida(s)');
});

test('computeCampusTrophyCabinet aggregates titles and TOTY honors', () => {
  const state = {
    clubs: [
      { id: 'c1', nombre: 'Ingeniería', sigla: 'ING' },
      { id: 'c2', nombre: 'Medicina', sigla: 'MED' },
    ],
    manager: {
      titles: [
        { id: 't1', seasonYear: 2026, clubName: 'Ingeniería', competition: 'Liga 1ª', title: 'Campeón' },
        { id: 't2', seasonYear: 2026, clubName: 'Ingeniería', competition: 'Copa de Facultad', title: 'Campeón Copa' },
      ],
    },
    awardsHistory: [
      {
        seasonYear: 2026,
        toty: [
          { clubId: 'c1', clubSigla: 'ING', playerName: 'P1', slotLabel: 'DEL' },
          { clubId: 'c2', clubSigla: 'MED', playerName: 'P2', slotLabel: 'POR' },
        ],
      },
    ],
  } as unknown as DtCareerState;

  const cabinet = computeCampusTrophyCabinet(state);
  assert.equal(cabinet[0].clubId, 'c1');
  assert.equal(cabinet[0].leagueTitles, 1);
  assert.equal(cabinet[0].cupTitles, 1);
  assert.equal(cabinet[0].totyCount, 1);
  assert.equal(cabinet[0].totalTrophies, 2);
  assert.equal(cabinet[1].totyCount, 1);
});

test('computeMarketOpportunity detects expiring, bargain, and cantera eligible players', () => {
  const fair = estimateFairMarketValue(76, 20);
  const p = {
    id: 'p1',
    teamId: 'other',
    ovr: 76,
    age: 20,
    contractYearsLeft: 1,
    marketValue: Math.round(fair * 0.7),
    role: 'Promesa',
  } as DtPlayer;

  const opp = computeMarketOpportunity(p);
  assert.equal(opp.isExpiring, true);
  assert.equal(opp.isBargain, true);
  assert.equal(opp.isCanteraEligible, true);

  const free = computeMarketOpportunity({ ...p, teamId: 'FREE_AGENT' });
  assert.equal(free.isExpiring, false);
  assert.equal(free.isBargain, false);
});
