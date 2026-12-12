import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSeasonSummaryCounts,
  filterTournamentStateForSeason,
  getAvailableSeasons,
  LEGACY_DATA_SEASON,
  resolveRecordSeason,
} from './seasonArchiveEngine.ts';
import { createInitialTournamentState } from '../data/ufroSeed.ts';
import type { Match, NewsArticle, Player, Team, TournamentState } from '../types/tournament.ts';

function buildFixtureState(): TournamentState {
  const base = createInitialTournamentState();

  const team2026: Team = {
    id: 'team-2026-a',
    disciplineId: 'f7-h-1',
    nombre: 'Ingeniería Civil 2026',
    sigla: 'IC26',
    carrera: 'Ingeniería Civil Informática',
    facultad: 'FICA',
    groupName: 'Grupo A',
    // intentionally untagged (legacy 2026 record)
  };

  const team2027: Team = {
    id: 'team-2027-a',
    disciplineId: 'f7-h-1',
    nombre: 'Derecho FC 2027',
    sigla: 'DER27',
    carrera: 'Derecho',
    facultad: 'FCJE',
    groupName: 'Grupo A',
    temporada: '2027',
  };

  const emptyStats = {
    partidosJugados: 1,
    goles: 2,
    asistencias: 1,
    tarjetasAmarillas: 0,
    tarjetasRojas: 0,
    puntos: 0,
    rebotes: 0,
    triples: 0,
    faltas: 0,
    aces: 0,
    bloqueos: 0,
  };

  const player2026: Player = {
    id: 'p-2026',
    teamId: 'team-2026-a',
    disciplineId: 'f7-h-1',
    dorsal: 10,
    posicion: 'Mediocampista',
    nombre: 'Tomás',
    apellidoPaterno: 'Soto',
    apellidoMaterno: 'Reyes',
    carrera: 'Ingeniería Civil Informática',
    facultad: 'FICA',
    rut: '20.111.222-3',
    numeroMatricula: '20260001',
    correoInstitucional: 't.soto@ufromail.cl',
    nivelAcademico: 'Pregrado',
    fechaNacimiento: '2004-05-10',
    fotografia: '',
    esSeleccionadoUfro: false,
    stats: emptyStats,
  };

  const player2027: Player = {
    id: 'p-2027',
    teamId: 'team-2027-a',
    disciplineId: 'f7-h-1',
    dorsal: 9,
    posicion: 'Delantero',
    nombre: 'Matías',
    apellidoPaterno: 'Paredes',
    apellidoMaterno: 'Díaz',
    carrera: 'Derecho',
    facultad: 'FCJE',
    rut: '21.333.444-5',
    numeroMatricula: '20270001',
    correoInstitucional: 'm.paredes@ufromail.cl',
    nivelAcademico: 'Pregrado',
    fechaNacimiento: '2006-08-19',
    fotografia: '',
    esSeleccionadoUfro: false,
    temporada: '2027',
    stats: emptyStats,
  };

  const match2026: Match = {
    id: 'm-2026',
    disciplineId: 'f7-h-1',
    groupName: 'Grupo A',
    fase: 'Grupos',
    jornada: 1,
    fecha: '2026-04-12',
    hora: '18:00',
    cancha: 'Cancha 1 UFRO',
    homeTeamId: 'team-2026-a',
    awayTeamId: 'team-2026-a',
    homeScore: 2,
    awayScore: 1,
    status: 'FINALIZADO',
    periodLabel: 'Final',
    clock: '50:00',
    periods: [],
    fouls: { home: 0, away: 0 },
    timeouts: { home: 0, away: 0 },
    events: [],
    refereeId: 'ref-1',
  };

  const match2027: Match = {
    id: 'm-2027',
    disciplineId: 'f7-h-1',
    groupName: 'Grupo A',
    fase: 'Grupos',
    jornada: 1,
    fecha: '2027-04-05',
    hora: '19:00',
    cancha: 'Cancha 1 UFRO',
    homeTeamId: 'team-2027-a',
    awayTeamId: 'team-2027-a',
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
    temporada: '2027',
  };

  const news2026: NewsArticle = {
    id: 'n-2026',
    title: 'Resumen Final 2026',
    summary: 'Cierre oficial 2026',
    content: 'Crónica de 2026',
    category: 'RESULTADOS',
    disciplineId: 'general',
    featured: false,
    published: true,
    authorUid: 'prensa-1',
    authorName: 'Prensa UFRO',
    authorRole: 'prensa',
    createdAt: '2026-11-20T12:00:00Z',
    updatedAt: '2026-11-20T12:00:00Z',
  };

  const news2027: NewsArticle = {
    id: 'n-2027',
    title: 'Lanzamiento Intercarreras 2027',
    summary: 'Bases e inscripciones 2027',
    content: 'Arranca la temporada 2027',
    category: 'ANUNCIO',
    disciplineId: 'general',
    featured: true,
    published: true,
    authorUid: 'prensa-1',
    authorName: 'Prensa UFRO',
    authorRole: 'prensa',
    temporada: '2027',
    createdAt: '2027-03-01T12:00:00Z',
    updatedAt: '2027-03-01T12:00:00Z',
  };

  return {
    ...base,
    temporada: '2027',
    teams: [team2026, team2027],
    players: [player2026, player2027],
    matches: [match2026, match2027],
    news: [news2026, news2027],
    transfers: [],
    mvpVotes: [
      {
        id: 'mv-2026',
        matchId: 'm-2026',
        disciplineId: 'f7-h-1',
        playerId: 'p-2026',
        playerName: 'Tomás Soto',
        teamId: 'team-2026-a',
        voterUid: 'u1',
        voterName: 'Usuario 1',
        createdAt: '2026-04-12T20:00:00Z',
      },
      {
        id: 'mv-2027',
        matchId: 'm-2027',
        disciplineId: 'f7-h-1',
        playerId: 'p-2027',
        playerName: 'Matías Paredes',
        teamId: 'team-2027-a',
        voterUid: 'u2',
        voterName: 'Usuario 2',
        temporada: '2027',
        createdAt: '2027-04-05T20:00:00Z',
      },
    ],
    photos: [],
  };
}

test('resolveRecordSeason falls back to 2026 for untagged legacy records and respects explicit temporada', () => {
  assert.equal(resolveRecordSeason({}), LEGACY_DATA_SEASON);
  assert.equal(resolveRecordSeason({ temporada: '2027' }), '2027');
  assert.equal(resolveRecordSeason({ season: '2027' }), '2027');
  assert.equal(resolveRecordSeason({ fecha: '2027-04-10' }), '2027');
  assert.equal(resolveRecordSeason({ fecha: '2026-08-15' }), '2026');
});

test('getAvailableSeasons lists active 2027 first and preserves 2026 historical archive', () => {
  const state = buildFixtureState();
  const seasons = getAvailableSeasons(state);
  assert.deepEqual(seasons, ['2027', '2026']);
});

test('filterTournamentStateForSeason cleanly isolates 2027 data from 2026 historical archive', () => {
  const state = buildFixtureState();

  const view2027 = filterTournamentStateForSeason(state, '2027');
  assert.equal(view2027.temporada, '2027');
  assert.deepEqual(
    view2027.teams.map((t) => t.id),
    ['team-2027-a']
  );
  assert.deepEqual(
    view2027.players.map((p) => p.id),
    ['p-2027']
  );
  assert.deepEqual(
    view2027.matches.map((m) => m.id),
    ['m-2027']
  );
  assert.deepEqual(
    view2027.news.map((n) => n.id),
    ['n-2027']
  );
  assert.deepEqual(
    view2027.mvpVotes.map((v) => v.id),
    ['mv-2027']
  );

  const archive2026 = filterTournamentStateForSeason(state, '2026');
  assert.equal(archive2026.temporada, '2026');
  assert.deepEqual(
    archive2026.teams.map((t) => t.id),
    ['team-2026-a']
  );
  assert.deepEqual(
    archive2026.players.map((p) => p.id),
    ['p-2026']
  );
  assert.deepEqual(
    archive2026.matches.map((m) => m.id),
    ['m-2026']
  );
  assert.deepEqual(
    archive2026.news.map((n) => n.id),
    ['n-2026']
  );
  assert.deepEqual(
    archive2026.mvpVotes.map((v) => v.id),
    ['mv-2026']
  );
});

test('computeSeasonSummaryCounts counts finished matches per season accurately', () => {
  const state = buildFixtureState();
  const summary2026 = computeSeasonSummaryCounts(state, '2026');
  assert.equal(summary2026.teams, 1);
  assert.equal(summary2026.matches, 1);
  assert.equal(summary2026.finishedMatches, 1);

  const summary2027 = computeSeasonSummaryCounts(state, '2027');
  assert.equal(summary2027.teams, 1);
  assert.equal(summary2027.matches, 1);
  assert.equal(summary2027.finishedMatches, 0);
});
