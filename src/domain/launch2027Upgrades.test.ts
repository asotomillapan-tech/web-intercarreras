import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendRegulationRevision,
  computeRegulationSectionDiff,
} from './regulationsEngine.ts';
import {
  computeCareerMultiSeasonComparison,
  computeHistoricalScorers,
  computeSeasonHonors,
} from './palmaresEngine.ts';
import { computeMatchDisciplineAlerts } from './disciplineAlertsEngine.ts';
import {
  buildIcsCalendarContent,
  computeUpcomingReminderItems,
} from './remindersEngine.ts';
import type {
  DisciplineFormatConfig,
  DisciplineId,
  Match,
  Player,
  PlayerStats,
  RegulationDocument,
  Team,
  TournamentState,
} from '../types/tournament.ts';

function makeConfig(
  disciplineId: DisciplineId,
  overrides: Partial<DisciplineFormatConfig> = {}
): DisciplineFormatConfig {
  return {
    disciplineId,
    temporada: '2027',
    maxCupos: 16,
    numGrupos: 2,
    clasificadosPorGrupo: 2,
    formatoPlayoff: 4,
    inscripcionesAbiertas: false,
    transferenciasAbiertas: false,
    maxTransferenciasPorEquipo: 3,
    faseActual: 'FASE_GRUPOS',
    ...overrides,
  };
}

function makeStats(overrides: Partial<PlayerStats> = {}): PlayerStats {
  return {
    partidosJugados: 0,
    goles: 0,
    asistencias: 0,
    tarjetasAmarillas: 0,
    tarjetasRojas: 0,
    puntos: 0,
    rebotes: 0,
    triples: 0,
    faltas: 0,
    aces: 0,
    bloqueos: 0,
    ...overrides,
  };
}

function makePlayer(
  overrides: Partial<Player> & Pick<Player, 'id' | 'teamId' | 'disciplineId' | 'dorsal' | 'nombre' | 'apellidoPaterno'>
): Player {
  return {
    apellidoMaterno: '',
    carrera: 'Ingeniería Civil Informática',
    facultad: 'FICA',
    posicion: 'DEL',
    rut: '20.000.000-0',
    numeroMatricula: '20240001',
    correoInstitucional: 'demo@ufromail.cl',
    nivelAcademico: 'Pregrado',
    fechaNacimiento: '2003-05-10',
    fotografia: '',
    esSeleccionadoUfro: false,
    stats: makeStats(),
    ...overrides,
  };
}

function makeMatch(
  overrides: Partial<Match> & Pick<Match, 'id' | 'disciplineId' | 'homeTeamId' | 'awayTeamId'>
): Match {
  return {
    groupName: 'A',
    fase: 'Grupos',
    jornada: 1,
    fecha: '2027-04-01',
    hora: '18:00',
    cancha: 'Cancha 1',
    homeScore: 0,
    awayScore: 0,
    status: 'PROGRAMADO',
    periodLabel: '1T',
    clock: '00:00',
    periods: [],
    fouls: { home: 0, away: 0 },
    timeouts: { home: 0, away: 0 },
    events: [],
    refereeId: 'ref-1',
    ...overrides,
  };
}

function makeBaseState(overrides: Partial<TournamentState> = {}): TournamentState {
  return {
    temporada: '2027',
    configs: {
      'f7-h-1': makeConfig('f7-h-1', { inscripcionesAbiertas: true }),
      'f7-h-2': makeConfig('f7-h-2'),
      'f7-h-3': makeConfig('f7-h-3'),
      'f7-m': makeConfig('f7-m', { numGrupos: 1 }),
      'basquet-h': makeConfig('basquet-h', { numGrupos: 1 }),
      'basquet-3x3-m': makeConfig('basquet-3x3-m', { numGrupos: 1 }),
      'voley-m': makeConfig('voley-m', { numGrupos: 1 }),
      'voley-h': makeConfig('voley-h', { numGrupos: 1 }),
    },
    teams: [],
    players: [],
    matches: [],
    transfers: [],
    referees: [],
    users: [],
    mvpVotes: [],
    awardNominees: {},
    championshipMvpVotes: [],
    positionAwardVotes: [],
    totyBallots: [],
    totyConfigs: {},
    photos: [],
    news: [],
    leyendasLeaderboard: [],
    masterSheets: {},
    ...overrides,
  };
}

test('computeRegulationSectionDiff detects added, modified, removed, and unchanged sections', () => {
  const prev = `## Capítulo I · Puntualidad
### Artículo 1 · Espera
Se otorgan 15 minutos de espera.
### Artículo 2 · Uniforme
Camiseta numerada obligatoria.`;

  const next = `## Capítulo I · Puntualidad
### Artículo 1 · Espera
Se otorgan 10 minutos de espera.
### Artículo 3 · Reclamos
Plazo de 24 horas hábiles.`;

  const diff = computeRegulationSectionDiff(prev, next);
  const byHeading = new Map(diff.map((d) => [d.heading, d.status]));
  assert.equal(byHeading.get('Artículo 1 · Espera'), 'modified');
  assert.equal(byHeading.get('Artículo 2 · Uniforme'), 'removed');
  assert.equal(byHeading.get('Artículo 3 · Reclamos'), 'added');
});

test('appendRegulationRevision archives previous content snapshot only when modified', () => {
  const existing: RegulationDocument = {
    id: 'reg-2027-general',
    temporada: '2027',
    title: 'Bases Generales 2027',
    scope: 'general',
    version: 'v1.0',
    summary: 'Inicial',
    content: '### Artículo 1\nTexto original.',
    published: true,
    createdAt: '2027-01-01T00:00:00Z',
    updatedAt: '2027-01-02T00:00:00Z',
  };

  const unchanged = appendRegulationRevision(existing, existing.content, 'v1.0');
  assert.equal(unchanged.length, 0);

  const updated = appendRegulationRevision(existing, '### Artículo 1\nTexto actualizado.', 'v1.1');
  assert.equal(updated.length, 1);
  assert.equal(updated[0].version, 'v1.0');
  assert.match(updated[0].content, /Texto original/);
});

test('computeSeasonHonors, computeHistoricalScorers, and computeCareerMultiSeasonComparison aggregate multi-season history', () => {
  const teams: Team[] = [
    {
      id: 't-ing-26',
      temporada: '2026',
      disciplineId: 'f7-h-1',
      nombre: 'Ingeniería FC',
      sigla: 'ING',
      carrera: 'Ingeniería Civil Informática',
      facultad: 'FICA',
      groupName: 'A',
      escudo: '',
    },
    {
      id: 't-med-26',
      temporada: '2026',
      disciplineId: 'f7-h-1',
      nombre: 'Medicina UFRO',
      sigla: 'MED',
      carrera: 'Medicina',
      facultad: 'Medicina',
      groupName: 'A',
      escudo: '',
    },
  ];
  const players: Player[] = [
    makePlayer({
      id: 'p1',
      temporada: '2026',
      teamId: 't-ing-26',
      disciplineId: 'f7-h-1',
      dorsal: 9,
      nombre: 'Matías',
      apellidoPaterno: 'Rojas',
      apellidoMaterno: 'Soto',
      carrera: 'Ingeniería Civil Informática',
      stats: makeStats({
        partidosJugados: 6,
        goles: 11,
        asistencias: 3,
        tarjetasAmarillas: 1,
      }),
    }),
  ];
  const matches: Match[] = [
    makeMatch({
      id: 'm-final-26',
      temporada: '2026',
      disciplineId: 'f7-h-1',
      fase: 'Final',
      homeTeamId: 't-ing-26',
      awayTeamId: 't-med-26',
      homeScore: 3,
      awayScore: 1,
      status: 'FINALIZADO',
      fecha: '2026-11-20',
      hora: '19:00',
    }),
  ];

  const state = makeBaseState({ teams, players, matches });
  const honors = computeSeasonHonors(state, '2026');
  assert.equal(honors.length, 1);
  assert.equal(honors[0].champion?.id, 't-ing-26');
  assert.equal(honors[0].runnerUp?.id, 't-med-26');
  assert.equal(honors[0].isOfficialFinal, true);
  assert.equal(honors[0].topScorer?.value, 11);

  const scorers = computeHistoricalScorers(state, ['2027', '2026'], 'futbol7');
  assert.equal(scorers.length, 1);
  assert.equal(scorers[0].playerName, 'Matías Rojas');

  const careers = computeCareerMultiSeasonComparison(state, ['2027', '2026']);
  const ing = careers.find((c) => c.carrera === 'Ingeniería Civil Informática');
  assert.ok(ing);
  assert.equal(ing.totalTitles, 1);
  assert.equal(ing.totalWins, 1);
});

test('computeMatchDisciplineAlerts flags red card suspension, 3-yellow suspension, and 2-yellow warning', () => {
  const matchPlayers: Player[] = [
    makePlayer({
      id: 'p-red',
      teamId: 't1',
      disciplineId: 'f7-h-1',
      dorsal: 4,
      nombre: 'Lucas',
      apellidoPaterno: 'Mora',
      carrera: 'Derecho',
      posicion: 'DEF',
      stats: makeStats({ partidosJugados: 2, tarjetasRojas: 1 }),
    }),
    makePlayer({
      id: 'p-3y',
      teamId: 't1',
      disciplineId: 'f7-h-1',
      dorsal: 8,
      nombre: 'Diego',
      apellidoPaterno: 'Vera',
      carrera: 'Derecho',
      posicion: 'MED',
      stats: makeStats({ partidosJugados: 3, tarjetasAmarillas: 3 }),
    }),
    makePlayer({
      id: 'p-2y',
      teamId: 't2',
      disciplineId: 'f7-h-1',
      dorsal: 10,
      nombre: 'Tomás',
      apellidoPaterno: 'Ríos',
      carrera: 'Medicina',
      posicion: 'DEL',
      stats: makeStats({ partidosJugados: 3, goles: 2, asistencias: 1, tarjetasAmarillas: 2 }),
    }),
  ];

  const prevMatch: Match = makeMatch({
    id: 'm1',
    disciplineId: 'f7-h-1',
    fase: 'Grupos',
    homeTeamId: 't1',
    awayTeamId: 't2',
    homeScore: 1,
    awayScore: 1,
    status: 'FINALIZADO',
    fecha: '2027-04-01',
    hora: '18:00',
    events: [
      {
        id: 'e1',
        minuteOrPeriod: "12'",
        type: 'ROJA',
        teamId: 't1',
        playerId: 'p-red',
        playerName: 'Lucas Mora',
        detail: 'Roja directa',
      },
      {
        id: 'e2',
        minuteOrPeriod: "20'",
        type: 'AMARILLA',
        teamId: 't1',
        playerId: 'p-3y',
        playerName: 'Diego Vera',
        detail: 'Amarilla',
      },
    ],
  });

  const nextMatch: Match = makeMatch({
    id: 'm2',
    disciplineId: 'f7-h-1',
    fase: 'Grupos',
    homeTeamId: 't1',
    awayTeamId: 't2',
    status: 'PROGRAMADO',
    fecha: '2027-04-08',
    hora: '18:00',
  });

  const { byPlayerId } = computeMatchDisciplineAlerts({
    targetMatch: nextMatch,
    seasonMatches: [prevMatch, nextMatch],
    matchPlayers,
  });

  assert.equal(byPlayerId['p-red']?.severity, 'suspended');
  assert.equal(byPlayerId['p-3y']?.severity, 'suspended');
  assert.equal(byPlayerId['p-2y']?.severity, 'warning');
});

test('computeUpcomingReminderItems and buildIcsCalendarContent schedule 30-min alerts and valid .ics files', () => {
  const nowMs = Date.parse('2027-04-10T17:40:00');
  const state = makeBaseState({
    seasonLaunchDateISO: '2027-04-20T12:00:00Z',
    teams: [
      {
        id: 't1',
        disciplineId: 'f7-h-1',
        nombre: 'Informática',
        sigla: 'INF',
        carrera: 'ICI',
        facultad: 'FICA',
        groupName: 'A',
        escudo: '',
      },
      {
        id: 't2',
        disciplineId: 'f7-h-1',
        nombre: 'Derecho',
        sigla: 'DER',
        carrera: 'DER',
        facultad: 'FCJE',
        groupName: 'A',
        escudo: '',
      },
    ],
    matches: [
      makeMatch({
        id: 'm-soon',
        disciplineId: 'f7-h-1',
        fase: 'Grupos',
        homeTeamId: 't1',
        awayTeamId: 't2',
        status: 'PROGRAMADO',
        fecha: '2027-04-10',
        hora: '18:00',
        cancha: 'Cancha 2',
      }),
    ],
  });

  const items = computeUpcomingReminderItems({
    state,
    favoriteTeamIds: ['t1'],
    minutesBefore: 30,
    notifyRegistrationWindows: true,
    nowMs,
  });

  const matchItem = items.find((i) => i.kind === 'match');
  assert.ok(matchItem);
  assert.equal(matchItem.isDueNow, true);

  const ics = buildIcsCalendarContent({
    uid: matchItem.key,
    title: matchItem.title,
    description: matchItem.detail,
    location: matchItem.location,
    startsAtMs: matchItem.startsAtMs,
    alarmMinutesBefore: 30,
  });
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /TRIGGER:-PT30M/);
  assert.match(ics, /Informática vs Derecho/);
});
