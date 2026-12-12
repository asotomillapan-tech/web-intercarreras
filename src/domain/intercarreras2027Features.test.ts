import assert from 'node:assert/strict';
import test from 'node:test';
import { generateConflictFreeFixture } from './fixtureGeneratorEngine.ts';
import { computeHeadToHead } from './headToHeadEngine.ts';
import {
  buildPickEmBracketSpecs,
  computePlayoffCalculatorSimulation,
  PICKEM_SCORING_RULES,
  scorePickEmEntry,
} from './pickemEngine.ts';
import {
  decodePlayerCheckInPayload,
  encodePlayerCheckInPayload,
  resolveScannedPlayerForMatch,
} from './qrCheckInEngine.ts';
import { resolveRouteFromPath } from './navigationRoutes.ts';
import type {
  DisciplineFormatConfig,
  Match,
  PickEmEntry,
  Player,
  Team,
} from '../types/tournament.ts';

function makeTeam(id: string, nombre: string, carrera: string, groupName = 'Grupo A', temporada = '2027'): Team {
  return {
    id,
    temporada,
    disciplineId: 'f7-h-1',
    nombre,
    sigla: nombre.slice(0, 3).toUpperCase(),
    carrera,
    facultad: 'FICA',
    groupName,
    escudo: '',
  };
}

function makePlayer(id: string, teamId: string, nombre: string): Player {
  return {
    id,
    temporada: '2027',
    teamId,
    disciplineId: 'f7-h-1',
    nombre,
    apellidoPaterno: 'UFRO',
    apellidoMaterno: 'Test',
    rut: '20.111.222-3',
    numeroMatricula: '2024001',
    fechaNacimiento: '2003-05-10',
    carrera: 'Ingeniería Informática',
    facultad: 'FICA',
    correoInstitucional: `${id}@ufromail.cl`,
    nivelAcademico: 'Pregrado',
    fotografia: '',
    esSeleccionadoUfro: false,
    posicion: 'Delantero',
    dorsal: 10,
    stats: {
      partidosJugados: 1,
      goles: 1,
      asistencias: 0,
      puntos: 0,
      rebotes: 0,
      triples: 0,
      faltas: 0,
      aces: 0,
      bloqueos: 0,
      tarjetasAmarillas: 0,
      tarjetasRojas: 0,
    },
  };
}

function makeMatch(partial: Partial<Match> & Pick<Match, 'id' | 'homeTeamId' | 'awayTeamId'>): Match {
  return {
    temporada: '2027',
    disciplineId: 'f7-h-1',
    groupName: 'Grupo A',
    fase: 'Grupos',
    jornada: 1,
    fecha: '2027-04-10',
    hora: '18:00',
    cancha: 'Cancha 1 UFRO',
    homeScore: 0,
    awayScore: 0,
    status: 'PROGRAMADO',
    periodLabel: '1T',
    clock: '00:00',
    periods: [],
    fouls: { home: 0, away: 0 },
    timeouts: { home: 0, away: 0 },
    events: [],
    refereeId: '',
    ...partial,
  };
}

const DEFAULT_CONFIG: DisciplineFormatConfig = {
  disciplineId: 'f7-h-1',
  temporada: '2027',
  maxCupos: 8,
  numGrupos: 2,
  clasificadosPorGrupo: 2,
  formatoPlayoff: 4,
  incluyeTercerLugar: true,
  inscripcionesAbiertas: false,
  transferenciasAbiertas: false,
  maxTransferenciasPorEquipo: 2,
  faseActual: 'FASE_GRUPOS',
};

test('qrCheckInEngine encodes/decodes payloads and resolves home/away match players', () => {
  const payload = encodePlayerCheckInPayload('pl_inf_10');
  assert.deepEqual(decodePlayerCheckInPayload(payload), { playerId: 'pl_inf_10' });
  assert.deepEqual(decodePlayerCheckInPayload(JSON.stringify({ playerId: 'pl_inf_10' })), {
    playerId: 'pl_inf_10',
  });
  assert.equal(decodePlayerCheckInPayload('   '), null);

  const homeRoster = [makePlayer('pl_inf_10', 't_inf', 'Matías')];
  const awayRoster = [makePlayer('pl_med_7', 't_med', 'Diego')];

  const homeRes = resolveScannedPlayerForMatch({
    rawPayload: payload,
    homeRoster,
    awayRoster,
  });
  assert.equal(homeRes.ok, true);
  if (homeRes.ok) {
    assert.equal(homeRes.side, 'home');
    assert.equal(homeRes.player.id, 'pl_inf_10');
  }

  const awayRes = resolveScannedPlayerForMatch({
    rawPayload: encodePlayerCheckInPayload('pl_med_7'),
    homeRoster,
    awayRoster,
  });
  assert.equal(awayRes.ok, true);
  if (awayRes.ok) {
    assert.equal(awayRes.side, 'away');
  }

  const wrongRes = resolveScannedPlayerForMatch({
    rawPayload: encodePlayerCheckInPayload('pl_other_99'),
    homeRoster,
    awayRoster,
  });
  assert.equal(wrongRes.ok, false);
  if (!wrongRes.ok) {
    assert.equal(wrongRes.reason, 'not_in_match');
  }
});

test('pickemEngine simulates pending match scores and updates position deltas', () => {
  const teams = [
    makeTeam('t1', 'Informática', 'Ingeniería Informática', 'Grupo A'),
    makeTeam('t2', 'Medicina', 'Medicina', 'Grupo A'),
    makeTeam('t3', 'Derecho', 'Derecho', 'Grupo B'),
    makeTeam('t4', 'Kinesiología', 'Kinesiología', 'Grupo B'),
  ];
  const matches = [
    makeMatch({ id: 'm1', homeTeamId: 't1', awayTeamId: 't2', status: 'PROGRAMADO', groupName: 'Grupo A' }),
  ];

  const sim = computePlayoffCalculatorSimulation({
    disciplineId: 'f7-h-1',
    config: DEFAULT_CONFIG,
    teams,
    matches,
    overrides: {
      m1: { homeScore: 0, awayScore: 3 },
    },
  });

  assert.equal(sim.simulatedCount, 1);
  const groupA = sim.standingsByGroup['Grupo A'];
  assert.equal(groupA[0].teamId, 't2');
  assert.equal(groupA[0].puntos, 3);
  assert.equal(groupA[0].positionDelta, 1);
});

test('pickemEngine scores groups, playoffs, and chain bonuses accurately', () => {
  const teams = [
    makeTeam('t1', 'Informática', 'Ingeniería Informática', 'Grupo A'),
    makeTeam('t2', 'Medicina', 'Medicina', 'Grupo A'),
    makeTeam('t3', 'Derecho', 'Derecho', 'Grupo B'),
    makeTeam('t4', 'Kinesiología', 'Kinesiología', 'Grupo B'),
  ];

  const specs = buildPickEmBracketSpecs({
    groups: ['Grupo A', 'Grupo B'],
    clasificadosPorGrupo: 2,
    formatoPlayoff: 4,
  });
  assert.equal(specs.length, 3);

  const matches: Match[] = [
    makeMatch({
      id: 'gA1',
      groupName: 'Grupo A',
      fase: 'Grupos',
      homeTeamId: 't1',
      awayTeamId: 't2',
      homeScore: 2,
      awayScore: 0,
      status: 'FINALIZADO',
    }),
    makeMatch({
      id: 'gB1',
      groupName: 'Grupo B',
      fase: 'Grupos',
      homeTeamId: 't3',
      awayTeamId: 't4',
      homeScore: 3,
      awayScore: 1,
      status: 'FINALIZADO',
    }),
    makeMatch({
      id: 'sf1',
      groupName: 'Playoffs',
      fase: 'Semifinal',
      homeTeamId: 't1',
      awayTeamId: 't4',
      homeScore: 2,
      awayScore: 1,
      status: 'FINALIZADO',
    }),
    makeMatch({
      id: 'sf2',
      groupName: 'Playoffs',
      fase: 'Semifinal',
      homeTeamId: 't3',
      awayTeamId: 't2',
      homeScore: 1,
      awayScore: 0,
      status: 'FINALIZADO',
    }),
    makeMatch({
      id: 'fin',
      groupName: 'Playoffs',
      fase: 'Final',
      homeTeamId: 't1',
      awayTeamId: 't3',
      homeScore: 2,
      awayScore: 1,
      status: 'FINALIZADO',
    }),
  ];

  const perfectEntry: PickEmEntry = {
    id: '2027_f7-h-1_user1',
    temporada: '2027',
    disciplineId: 'f7-h-1',
    userUid: 'user1',
    displayName: 'Hincha UFRO',
    groupRankings: {
      'Grupo A': ['t1', 't2'],
      'Grupo B': ['t3', 't4'],
    },
    playoffWinners: {
      'SF-1': 't1',
      'SF-2': 't3',
      FINAL: 't1',
    },
    championTeamId: 't1',
    createdAt: '2027-03-20T12:00:00Z',
    updatedAt: '2027-03-20T12:00:00Z',
  };

  const score = scorePickEmEntry({
    entry: perfectEntry,
    disciplineId: 'f7-h-1',
    config: DEFAULT_CONFIG,
    teams,
    matches,
  });

  assert.equal(score.perfectGroupsCount, 2);
  assert.equal(score.perfectGroupsBonus, 2 * PICKEM_SCORING_RULES.perfectGroupBonus);
  assert.equal(score.semifinalistChainBonus, PICKEM_SCORING_RULES.allFourSemifinalistsBonus);
  assert.equal(score.finalistsChainBonus, PICKEM_SCORING_RULES.bothFinalistsBonus);
  assert.equal(score.perfectPlayoffChainBonus, PICKEM_SCORING_RULES.perfectPlayoffsChainBonus);
  assert.equal(score.championPoints, PICKEM_SCORING_RULES.championExact);
  assert.ok(score.badges.includes('Racha Perfecta Playoffs'));
});

test('headToHeadEngine matches careers across 2026 and 2027 seasons and handles flipped home/away', () => {
  const teams: Team[] = [
    makeTeam('t26_inf', 'Informática FC', 'Ingeniería Informática', 'Grupo A', '2026'),
    makeTeam('t26_med', 'Medicina SC', 'Medicina', 'Grupo A', '2026'),
    makeTeam('t27_inf', 'Informática 2027', 'Ingeniería Informática', 'Grupo A', '2027'),
    makeTeam('t27_med', 'Medicina 2027', 'Medicina', 'Grupo A', '2027'),
  ];

  const targetMatch = makeMatch({
    id: 'm27_next',
    temporada: '2027',
    homeTeamId: 't27_inf',
    awayTeamId: 't27_med',
    status: 'PROGRAMADO',
    fecha: '2027-05-01',
  });

  const historicalMatch = makeMatch({
    id: 'm26_prev',
    temporada: '2026',
    // Flipped home/away in 2026!
    homeTeamId: 't26_med',
    awayTeamId: 't26_inf',
    homeScore: 1,
    awayScore: 3,
    status: 'FINALIZADO',
    fecha: '2026-09-12',
    events: [
      {
        id: 'ev1',
        minuteOrPeriod: "12' 1T",
        teamId: 't26_inf',
        playerName: 'Sebastián Lagos',
        type: 'GOL',
        detail: 'Gol',
      },
      {
        id: 'ev2',
        minuteOrPeriod: "34' 2T",
        teamId: 't26_inf',
        playerName: 'Sebastián Lagos',
        type: 'GOL',
        detail: 'Gol',
      },
    ],
  });

  const h2h = computeHeadToHead({
    targetMatch,
    allMatches: [targetMatch, historicalMatch],
    allTeams: teams,
  });

  assert.equal(h2h.totalMatches, 1);
  assert.equal(h2h.homeWins, 1); // Informática won 3-1 as away in 2026
  assert.equal(h2h.awayWins, 0);
  assert.equal(h2h.homeScored, 3);
  assert.equal(h2h.awayScored, 1);
  assert.equal(h2h.recentMeetings[0].season, '2026');
  assert.equal(h2h.topScorers[0].playerName, 'Sebastián Lagos');
  assert.equal(h2h.topScorers[0].teamSide, 'home');
  assert.equal(h2h.topScorers[0].value, 2);
});

test('fixtureGeneratorEngine builds conflict-free multi-leg fixtures across format modes', () => {
  const teams = [
    makeTeam('t1', 'Informática', 'Ingeniería Informática', 'Grupo A'),
    makeTeam('t2', 'Medicina', 'Medicina', 'Grupo A'),
    makeTeam('t3', 'Derecho', 'Derecho', 'Grupo B'),
    makeTeam('t4', 'Kinesiología', 'Kinesiología', 'Grupo B'),
  ];

  // Existing match from another discipline occupies Cancha 1 UFRO on 2027-04-12 18:00
  const busyOtherDisciplineMatch = makeMatch({
    id: 'other_1',
    disciplineId: 'f7-m',
    homeTeamId: 'x1',
    awayTeamId: 'x2',
    fecha: '2027-04-12',
    hora: '18:00',
    cancha: 'Cancha 1 UFRO',
    status: 'PROGRAMADO',
  });

  const result = generateConflictFreeFixture({
    disciplineId: 'f7-h-1',
    temporada: '2027',
    teams,
    existingMatches: [busyOtherDisciplineMatch],
    groupMode: 'single_league',
    numGroups: 1,
    legs: 2,
    startDate: '2027-04-12', // Monday
    allowedWeekdays: [1, 2, 3, 4, 5],
    timeSlots: ['18:00', '19:00'],
    courts: ['Cancha 1 UFRO'],
    minDaysBetweenTeamMatches: 2,
  });

  // 4 teams in single league * 2 legs = 4 * 3 = 12 matches
  assert.equal(result.matches.length, 12);
  assert.equal(result.conflictsCount, 0);
  assert.equal(result.unscheduledCount, 0);

  // None of the generated matches collide with the existing 2027-04-12 18:00 Cancha 1 slot
  const slotKeys = new Set<string>(['2027-04-12|18:00|cancha 1 ufro']);
  for (const m of result.matches) {
    const key = `${m.fecha}|${m.hora}|${m.cancha.toLowerCase()}`;
    assert.equal(slotKeys.has(key), false, `Slot collision detected on ${key}`);
    slotKeys.add(key);
  }
});

test('navigationRoutes resolves delegado and kiosco routes and friendly aliases', () => {
  assert.equal(resolveRouteFromPath('/delegado').section, 'delegado');
  assert.equal(resolveRouteFromPath('/mi-equipo').section, 'delegado');
  assert.equal(resolveRouteFromPath('/pantalla').section, 'kiosco');
  assert.equal(resolveRouteFromPath('/kiosco').section, 'kiosco');
  assert.equal(resolveRouteFromPath('/pickem').section, 'posiciones');
});
