import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyScorePositionPreset,
  applyTemplatePreset,
  buildDefaultLayersForFormat,
  buildGraphicsStateFromMatch,
  clampLayerCoord,
  clampLayerScale,
  extractMatchScorersForGraphic,
  GRAPHICS_FONTS,
  GRAPHICS_FORMATS,
  GRAPHICS_TEMPLATES,
} from './graphicsStudioEngine.ts';
import { computeHeadToHead } from './headToHeadEngine.ts';
import { computeTeamRosterReadiness } from './rosterReadinessEngine.ts';
import type { Match, Player, Team } from '../types/tournament.ts';

function makeTeam(overrides: Partial<Team> & { id: string; nombre: string }): Team {
  return {
    disciplineId: 'f7-h-1',
    carrera: overrides.nombre,
    facultad: 'Ingeniería y Ciencias',
    sigla: overrides.nombre.slice(0, 3).toUpperCase(),
    groupName: 'Grupo A',
    ...overrides,
  };
}

function makePlayer(overrides: Partial<Player> & { id: string; teamId: string }): Player {
  return {
    disciplineId: 'f7-h-1',
    nombre: 'Camila',
    apellidoPaterno: 'Soto',
    apellidoMaterno: 'Rojas',
    rut: '20.123.456-7',
    numeroMatricula: '20123456721',
    fechaNacimiento: '2003-05-12',
    correoInstitucional: 'c.soto01@ufromail.cl',
    nivelAcademico: 'Pregrado',
    dorsal: 10,
    posicion: 'Mediocampista',
    carrera: 'Ingeniería Civil',
    facultad: 'Ingeniería y Ciencias',
    fotografia: 'https://example.com/photo.jpg',
    esSeleccionadoUfro: false,
    stats: {
      partidosJugados: 2,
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
    ...overrides,
  };
}

function makeMatch(overrides: Partial<Match> & { id: string }): Match {
  return {
    disciplineId: 'f7-h-1',
    groupName: 'Grupo A',
    fase: 'Semifinal',
    jornada: 1,
    fecha: '2027-06-15',
    hora: '18:00',
    cancha: 'Cancha 1',
    homeTeamId: 'h1',
    awayTeamId: 'a1',
    homeScore: 0,
    awayScore: 0,
    status: 'PROGRAMADO',
    periodLabel: '1T',
    clock: '00:00',
    periods: [],
    fouls: { home: 0, away: 0 },
    timeouts: { home: 0, away: 0 },
    refereeId: '',
    events: [],
    ...overrides,
  };
}

describe('rosterReadinessEngine (Semáforo pre-torneo)', () => {
  it('flags missing RUT, duplicate dorsals, missing photo, and UFRO seleccionado quota', () => {
    const team = makeTeam({ id: 't1', nombre: 'Ing. Civil', disciplineId: 'f7-h-1' });
    const players: Player[] = [
      makePlayer({ id: 'p1', teamId: 't1', dorsal: 9, esSeleccionadoUfro: true }),
      makePlayer({
        id: 'p2',
        teamId: 't1',
        dorsal: 10,
        fotografia: '',
        esSeleccionadoUfro: true,
      }),
      makePlayer({
        id: 'p3',
        teamId: 't1',
        dorsal: 10, // duplicate with p2
        rut: '',
        correoInstitucional: 'personal@gmail.com',
        esSeleccionadoUfro: true, // exceeds maxSeleccionadosPorEquipo = 2
      }),
      makePlayer({ id: 'p4', teamId: 't1', dorsal: 7 }),
      makePlayer({ id: 'p5', teamId: 't1', dorsal: 1 }),
      makePlayer({ id: 'p6', teamId: 't1', dorsal: 2 }),
      makePlayer({ id: 'p7', teamId: 't1', dorsal: 3 }),
    ];

    const report = computeTeamRosterReadiness({
      team,
      teamPlayers: players,
      seasonMatches: [],
    });

    assert.equal(report.totalPlayers, 7);
    assert.equal(report.overallStatus, 'red');
    assert.equal(report.seleccionadosCount, 3);
    assert.ok(report.teamBlockers.some((b) => b.includes('Seleccionados UFRO')));
    const p2Item = report.players.find((p) => p.playerId === 'p2');
    const p3Item = report.players.find((p) => p.playerId === 'p3');
    const p5Item = report.players.find((p) => p.playerId === 'p5');
    assert.equal(p2Item?.status, 'red'); // duplicate dorsal #10
    assert.equal(p3Item?.status, 'red');
    assert.ok(p3Item?.blockers.includes('Falta RUT'));
    assert.equal(p5Item?.status, 'green');
  });

  it('marks a fully compliant roster as green 100%', () => {
    const team = makeTeam({ id: 't2', nombre: 'Medicina', disciplineId: 'f7-h-1' });
    const players: Player[] = [1, 2, 3, 4, 5, 6, 7].map((d) =>
      makePlayer({ id: `ok_${d}`, teamId: 't2', dorsal: d })
    );
    const report = computeTeamRosterReadiness({
      team,
      teamPlayers: players,
      seasonMatches: [],
    });
    assert.equal(report.overallStatus, 'green');
    assert.equal(report.readinessPct, 100);
    assert.equal(report.readyCount, 7);
    assert.equal(report.teamBlockers.length, 0);
  });
});

describe('headToHeadEngine (Streak & Multi-discipline Career Rivalry)', () => {
  it('computes active win streak and cross-discipline career rivalry', () => {
    const tHomeF = makeTeam({
      id: 'civil_f',
      nombre: 'Ing. Civil',
      carrera: 'Ingeniería Civil',
      disciplineId: 'f7-h-1',
    });
    const tAwayF = makeTeam({
      id: 'med_f',
      nombre: 'Medicina',
      carrera: 'Medicina',
      disciplineId: 'f7-h-1',
    });
    const tHomeB = makeTeam({
      id: 'civil_b',
      nombre: 'Ing. Civil Basket',
      carrera: 'Ingeniería Civil',
      disciplineId: 'basquet-h',
    });
    const tAwayB = makeTeam({
      id: 'med_b',
      nombre: 'Medicina Basket',
      carrera: 'Medicina',
      disciplineId: 'basquet-h',
    });

    const targetMatch = makeMatch({
      id: 'm_target',
      disciplineId: 'f7-h-1',
      homeTeamId: 'civil_f',
      awayTeamId: 'med_f',
    });

    const history: Match[] = [
      makeMatch({
        id: 'm1',
        disciplineId: 'f7-h-1',
        status: 'FINALIZADO',
        fecha: '2026-05-10',
        homeTeamId: 'civil_f',
        awayTeamId: 'med_f',
        homeScore: 2,
        awayScore: 1,
      }),
      makeMatch({
        id: 'm2',
        disciplineId: 'f7-h-1',
        status: 'FINALIZADO',
        fecha: '2026-10-12',
        homeTeamId: 'med_f',
        awayTeamId: 'civil_f',
        homeScore: 0,
        awayScore: 3,
      }),
      makeMatch({
        id: 'm3_basket',
        disciplineId: 'basquet-h',
        status: 'FINALIZADO',
        fecha: '2026-09-01',
        homeTeamId: 'civil_b',
        awayTeamId: 'med_b',
        homeScore: 54,
        awayScore: 61,
      }),
    ];

    const summary = computeHeadToHead({
      targetMatch,
      allMatches: [targetMatch, ...history],
      allTeams: [tHomeF, tAwayF, tHomeB, tAwayB],
    });

    assert.equal(summary.totalMatches, 2);
    assert.equal(summary.homeWins, 2);
    assert.equal(summary.awayWins, 0);
    assert.ok(summary.streakLabel?.includes('2 victorias al hilo'));
    assert.ok(summary.careerRivalry);
    assert.equal(summary.careerRivalry?.totalMatches, 3);
    assert.equal(summary.careerRivalry?.disciplinesCount, 2);
    assert.equal(summary.careerRivalry?.homeCareerWins, 2);
    assert.equal(summary.careerRivalry?.awayCareerWins, 1);
  });
});

describe('graphicsStudioEngine (Minimalist Editorial 9:16 & 3:4 Editor)', () => {
  it('defines exact 9:16 and 3:4 HD dimensions, 6 minimalist templates, 6 fonts, and split positioning presets', () => {
    assert.equal(GRAPHICS_FORMATS.story_9_16.width, 1080);
    assert.equal(GRAPHICS_FORMATS.story_9_16.height, 1920);
    assert.equal(GRAPHICS_FORMATS.post_3_4.width, 1080);
    assert.equal(GRAPHICS_FORMATS.post_3_4.height, 1440);
    assert.equal(Object.keys(GRAPHICS_TEMPLATES).length, 6);
    assert.equal(Object.keys(GRAPHICS_FONTS).length, 6);
    assert.equal(clampLayerCoord(-20), 8);
    assert.equal(clampLayerCoord(150), 92);
    assert.equal(clampLayerScale(0.1), 0.6);
    assert.equal(clampLayerScale(5), 1.5);

    const layers = buildDefaultLayersForFormat('post_3_4', 'esquinas_libres');
    assert.equal(layers.homeScore.visible, true);
    assert.equal(layers.awayScore.visible, true);
    assert.ok(layers.homeScore.x < 35 && layers.awayScore.x > 65);
  });

  it('extracts grouped football scorers, builds studio state, and switches templates/presets cleanly', () => {
    const home = makeTeam({ id: 'h1', nombre: 'Derecho', sigla: 'DER' });
    const away = makeTeam({ id: 'a1', nombre: 'Kinesiología', sigla: 'KIN' });
    const match = makeMatch({
      id: 'mg1',
      disciplineId: 'f7-h-1',
      fase: 'Final',
      homeTeamId: 'h1',
      awayTeamId: 'a1',
      homeScore: 2,
      awayScore: 1,
      status: 'FINALIZADO',
      fecha: '2026-11-20',
      hora: '19:00',
      cancha: 'Estadio UFRO',
      events: [
        {
          id: 'e1',
          type: 'GOL',
          teamId: 'h1',
          playerId: 'p1',
          playerName: 'M. Pérez',
          minuteOrPeriod: "14'",
          detail: 'Gol',
        },
        {
          id: 'e2',
          type: 'GOL',
          teamId: 'h1',
          playerId: 'p1',
          playerName: 'M. Pérez',
          minuteOrPeriod: "62'",
          detail: 'Gol',
        },
        {
          id: 'e3',
          type: 'GOL',
          teamId: 'a1',
          playerId: 'p2',
          playerName: 'D. Lagos',
          minuteOrPeriod: "40'",
          detail: 'Gol',
        },
      ],
    });

    const scorers = extractMatchScorersForGraphic(match);
    assert.deepEqual(scorers.homeScorers, ["M. Pérez 14', 62'"]);
    assert.deepEqual(scorers.awayScorers, ["D. Lagos 40'"]);

    const state = buildGraphicsStateFromMatch({
      match,
      homeTeam: home,
      awayTeam: away,
      temporada: '2027',
    });
    assert.equal(state.homeTeamName, 'Derecho');
    assert.equal(state.awayTeamName, 'Kinesiología');
    assert.equal(state.homeSigla, 'DER');
    assert.equal(state.awaySigla, 'KIN');
    assert.equal(state.homeScore, '2');
    assert.equal(state.awayScore, '1');
    assert.equal(state.headline, 'FINAL');

    const diagonal = applyTemplatePreset(state, 'diagonal_monaco');
    assert.equal(diagonal.scoreMode, 'split');
    assert.equal(diagonal.fontId, 'cormorant');

    const corners = applyScorePositionPreset(state, 'corners');
    assert.equal(corners.scoreMode, 'split');
    assert.ok(corners.layers.homeScore.y < 30 && corners.layers.awayScore.y > 65);
  });
});
