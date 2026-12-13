import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computePlayerAchievements,
  computeUserCommunityAchievements,
} from './achievementsEngine.ts';
import {
  enqueueOfflineMatchUpdate,
  flushOfflineMatchQueue,
  isNetworkLikeSyncError,
  loadOfflineMatchQueue,
} from './offlineMatchQueue.ts';
import {
  buildMatchSheetCsv,
  buildRosterCsv,
  buildRosterPrintableHtml,
  escapeCsvCell,
  escapeHtml,
  UTF8_BOM,
} from './officialExportEngine.ts';
import { canActorEditPlayer, canActorReadPlayerPii } from './tursoHelpers.ts';
import type { AppUserProfile, Match, Player, Team } from '../types/tournament.ts';

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p1',
    teamId: 't1',
    disciplineId: 'f7-h-1',
    dorsal: 10,
    posicion: 'Delantero',
    nombre: 'Matías',
    apellidoPaterno: 'Soto',
    apellidoMaterno: 'Vega',
    carrera: 'Ingeniería Civil Informática',
    facultad: 'Ingeniería y Ciencias',
    rut: '20.111.222-3',
    numeroMatricula: '2024001',
    correoInstitucional: 'm.soto@ufromail.cl',
    nivelAcademico: 'Pregrado',
    fechaNacimiento: '2003-04-12',
    fotografia: 'https://example.com/foto.jpg',
    esSeleccionadoUfro: false,
    stats: {
      partidosJugados: 5,
      goles: 6,
      asistencias: 2,
      tarjetasAmarillas: 1,
      tarjetasRojas: 0,
      puntos: 0,
      rebotes: 0,
      triples: 0,
      faltas: 0,
      aces: 0,
      bloqueos: 0,
    },
    ...overrides,
  };
}

function makeTeam(overrides: Partial<Team> = {}): Team {
  return {
    id: 't1',
    disciplineId: 'f7-h-1',
    nombre: 'Ingeniería FC',
    sigla: 'ING',
    carrera: 'Ingeniería',
    facultad: 'Ingeniería y Ciencias',
    groupName: 'A',
    escudo: '',
    ...overrides,
  };
}

function makeMatch(overrides: Partial<Match> = {}): Match {
  return {
    id: 'm1',
    disciplineId: 'f7-h-1',
    groupName: 'A',
    fase: 'Grupos',
    jornada: 1,
    fecha: '2026-05-10',
    hora: '18:00',
    cancha: 'Cancha 1 UFRO',
    homeTeamId: 't1',
    awayTeamId: 't2',
    homeScore: 2,
    awayScore: 0,
    status: 'FINALIZADO',
    periodLabel: 'FIN',
    clock: '00:00',
    periods: [],
    fouls: { home: 0, away: 0 },
    timeouts: { home: 0, away: 0 },
    events: [],
    refereeId: 'ref-1',
    attendance: {
      status: 'REGISTRADA',
      homePresentIds: ['p1'],
      awayPresentIds: ['p2'],
      matchDorsals: {},
      recordedAt: '2026-05-10T19:00:00Z',
    },
    ...overrides,
  };
}

describe('achievementsEngine', () => {
  it('detects champion, perfect attendance, top scorer, undefeated groups, MVP, and verified credential', () => {
    const p1 = makePlayer({ esSeleccionadoUfro: true });
    const p2 = makePlayer({ id: 'p2', teamId: 't2', stats: { ...p1.stats, goles: 1 } });
    const p1Basket = makePlayer({
      id: 'p1-b',
      teamId: 'tb1',
      disciplineId: 'basquet-h',
      stats: { ...p1.stats, goles: 0, puntos: 30 },
    });

    const matches: Match[] = [
      makeMatch({ id: 'g1', fase: 'Grupos', homeScore: 2, awayScore: 0 }),
      makeMatch({ id: 'g2', fase: 'Grupos', homeScore: 1, awayScore: 1 }),
      makeMatch({ id: 'f1', fase: 'Final', homeScore: 3, awayScore: 1 }),
    ];

    const badges = computePlayerAchievements({
      player: p1,
      participations: [
        { player: p1, disciplineId: 'f7-h-1', team: makeTeam() },
        { player: p1Basket, disciplineId: 'basquet-h', team: makeTeam({ id: 'tb1', disciplineId: 'basquet-h' }) },
      ],
      allMatches: matches,
      allPlayers: [p1, p2],
      mvpVotes: [
        {
          id: 'v1',
          matchId: 'f1',
          disciplineId: 'f7-h-1',
          playerId: 'p1',
          playerName: 'Matías Soto',
          teamId: 't1',
          voterUid: 'u1',
          voterName: 'Hincha UFRO',
          createdAt: '2026-05-20T00:00:00Z',
        },
      ],
    });

    const ids = new Set(badges.map((b) => b.id));
    assert.ok(ids.has('campeon'));
    assert.ok(ids.has('asistencia-perfecta'));
    assert.ok(ids.has('anotador-destacado'));
    assert.ok(ids.has('invicto-grupos'));
    assert.ok(ids.has('figura-mvp'));
    assert.ok(ids.has('multidisciplina'));
    assert.ok(ids.has('seleccionado-ufro'));
    assert.ok(ids.has('credencial-lista'));
  });

  it('computes community account achievements cleanly', () => {
    const user: AppUserProfile = {
      uid: 'u1',
      email: 'fan@ufromail.cl',
      displayName: 'Hincha UFRO',
      role: 'jugador',
      authSource: 'google',
      favoriteTeamIds: ['t1', 't2'],
      notificationsEnabled: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const badges = computeUserCommunityAchievements({
      user,
      mvpVotes: [
        {
          id: 'v1',
          matchId: 'm1',
          disciplineId: 'f7-h-1',
          playerId: 'p1',
          playerName: 'Matías Soto',
          teamId: 't1',
          voterUid: 'u1',
          voterName: 'Hincha UFRO',
          createdAt: '2026-05-10T00:00:00Z',
        },
      ],
      totyBallots: [],
      championshipMvpVotes: [],
      hasLinkedPlayer: true,
    });
    const ids = new Set(badges.map((b) => b.id));
    assert.ok(ids.has('perfil-vinculado'));
    assert.ok(ids.has('hincha-votante'));
    assert.ok(ids.has('hincha-activo'));
  });
});

describe('offlineMatchQueue', () => {
  it('coalesces repeated match updates and merges player stat snapshots', () => {
    const storage = makeMemoryStorage();
    const m1 = makeMatch({ id: 'm-live', homeScore: 1, awayScore: 0 });
    const m1Updated = makeMatch({ id: 'm-live', homeScore: 2, awayScore: 0 });
    const stats1 = makePlayer().stats;
    const stats2 = { ...stats1, goles: 7 };

    enqueueOfflineMatchUpdate(
      { match: m1, playerStatUpdate: { playerId: 'p1', stats: stats1 } },
      storage
    );
    const queue = enqueueOfflineMatchUpdate(
      { match: m1Updated, playerStatUpdate: { playerId: 'p1', stats: stats2 } },
      storage
    );

    assert.equal(queue.length, 1);
    assert.equal(queue[0].match.homeScore, 2);
    assert.equal(queue[0].playerStatUpdates.length, 1);
    assert.equal(queue[0].playerStatUpdates[0].stats.goles, 7);
    assert.equal(queue[0].attempts, 2);
  });

  it('flushes successful items and keeps failed ones for retry', async () => {
    const storage = makeMemoryStorage();
    enqueueOfflineMatchUpdate({ match: makeMatch({ id: 'm-ok' }) }, storage);
    enqueueOfflineMatchUpdate({ match: makeMatch({ id: 'm-fail' }) }, storage);

    const res = await flushOfflineMatchQueue(async (item) => {
      if (item.matchId === 'm-fail') {
        throw new Error('Failed to fetch');
      }
    }, storage);

    assert.equal(res.syncedCount, 1);
    assert.equal(res.remainingCount, 1);
    assert.deepEqual(res.failedIds, ['m-fail']);
    assert.equal(loadOfflineMatchQueue(storage).length, 1);
    assert.equal(loadOfflineMatchQueue(storage)[0].matchId, 'm-fail');
  });

  it('distinguishes network errors from 403/permission errors', () => {
    assert.equal(isNetworkLikeSyncError(new TypeError('Failed to fetch')), true);
    assert.equal(isNetworkLikeSyncError(new Error('403 No tienes permisos')), false);
  });
});

describe('officialExportEngine', () => {
  it('generates UTF-8 BOM CSV with proper quoting and escaped printable HTML', () => {
    const team = makeTeam({ nombre: 'Equipo "Alpha", UFRO' });
    const player = makePlayer({
      nombre: '<script>alert(1)</script>',
      fotografia: '',
    });

    assert.equal(escapeCsvCell('a,b'), '"a,b"');
    assert.equal(escapeHtml('<b>"test"</b>'), '&lt;b&gt;&quot;test&quot;&lt;/b&gt;');

    const rosterCsv = buildRosterCsv({
      team,
      players: [player],
      disciplineName: 'Fútbol 7',
      temporada: '2026',
    });
    assert.ok(rosterCsv.startsWith(UTF8_BOM));
    assert.ok(rosterCsv.includes('"Equipo ""Alpha"", UFRO"'));

    const matchCsv = buildMatchSheetCsv({
      match: makeMatch(),
      homeTeam: team,
      awayTeam: makeTeam({ id: 't2', nombre: 'Medicina' }),
      homePlayers: [player],
      awayPlayers: [],
      disciplineName: 'Fútbol 7',
    });
    assert.ok(matchCsv.startsWith(UTF8_BOM));
    assert.ok(matchCsv.includes('Presente'));

    const html = buildRosterPrintableHtml({
      team,
      players: [player],
      disciplineName: 'Fútbol 7',
      temporada: '2026',
    });
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(html.includes('<svg')); // Embedded one-ink portrait fallback
  });
});

describe('tursoHelpers linked-player self-access RBAC', () => {
  it('allows any role with matching linkedPlayerId to view own PII and edit safely with restricted stats/team', () => {
    const delegateWhoPlays = {
      role: 'delegado' as const,
      delegatedTeamId: 'other-team',
      linkedPlayerId: 'p1',
    };
    assert.equal(canActorReadPlayerPii(delegateWhoPlays, 'p1', 't1'), true);
    assert.deepEqual(
      canActorEditPlayer(delegateWhoPlays, { id: 'p1', teamId: 't1' }, false, false),
      { allowed: true, restrictStatsAndTeam: true }
    );
    // Still blocked from editing another player on a different team
    assert.deepEqual(
      canActorEditPlayer(delegateWhoPlays, { id: 'p2', teamId: 't1' }, false, false),
      { allowed: false, restrictStatsAndTeam: true }
    );
  });
});
