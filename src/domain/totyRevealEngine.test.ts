import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlayerRevealStats,
  buildTotyPlayerCardApiUrl,
  buildTotyRevealCardApiUrl,
  buildTotyRevealLineupForDiscipline,
  canAccessTotyRevealPreview,
  canViewTotyReveal,
  computeTeamTournamentAchievement,
  DEFAULT_TOTY_REVEAL_CONFIG,
  getCleanTotySurnames,
  getTotyCardDisplayName,
  isTotyPlayerCardProxyUrl,
  isTotyRevealCardProxyUrl,
  isTotyRevealPublic,
  normalizeTotyRevealConfig,
  parseTotyPlayerCardDataUrl,
  resolveTotyRevealConfigOnSave,
  toPublicTotyRevealConfig,
} from './totyRevealEngine';
import type {
  AppUserProfile,
  Match,
  Player,
  Team,
  TotyBallotRecord,
} from '../types/tournament';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function makeUser(role: AppUserProfile['role']): AppUserProfile {
  return {
    uid: `u-${role}`,
    displayName: 'Test User',
    email: 'test@ufromail.cl',
    role,
    favoriteTeamIds: [],
    notificationsEnabled: true,
    authSource: 'google',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeTeam(id: string, nombre: string, groupName = 'Grupo A'): Team {
  return {
    id,
    nombre,
    sigla: nombre.slice(0, 3).toUpperCase(),
    disciplineId: 'f7-h-1',
    carrera: 'Ingeniería',
    facultad: 'FICA',
    groupName,
  };
}

function makePlayer(id: string, teamId: string, nombre: string, posicion: string, goles = 0): Player {
  return {
    id,
    teamId,
    disciplineId: 'f7-h-1',
    dorsal: 10,
    posicion,
    nombre,
    apellidoPaterno: 'UFRO',
    apellidoMaterno: 'Test',
    carrera: 'Ingeniería',
    facultad: 'FICA',
    rut: '',
    numeroMatricula: '',
    correoInstitucional: '',
    nivelAcademico: 'Pregrado',
    fechaNacimiento: '',
    fotografia: '',
    esSeleccionadoUfro: false,
    stats: {
      partidosJugados: 5,
      goles,
      asistencias: 3,
      tarjetasAmarillas: 0,
      tarjetasRojas: 0,
      puntos: 42,
      rebotes: 18,
      triples: 6,
      faltas: 2,
      aces: 9,
      bloqueos: 7,
    },
  };
}

describe('totyRevealEngine', () => {
  it('restricts /toty preview strictly to admin and moderator roles', () => {
    assert.equal(canAccessTotyRevealPreview(null), false);
    assert.equal(canAccessTotyRevealPreview(makeUser('tradicional')), false);
    assert.equal(canAccessTotyRevealPreview(makeUser('jugador')), false);
    assert.equal(canAccessTotyRevealPreview(makeUser('delegado')), false);
    assert.equal(canAccessTotyRevealPreview(makeUser('arbitro')), false);
    assert.equal(canAccessTotyRevealPreview(makeUser('prensa')), false);
    assert.equal(canAccessTotyRevealPreview(makeUser('moderador')), true);
    assert.equal(canAccessTotyRevealPreview(makeUser('admin')), true);
  });

  it('grants /toty access to everyone when isPublic is true while restricting private mode to admins/moderators', () => {
    assert.equal(isTotyRevealPublic(undefined), false);
    assert.equal(isTotyRevealPublic({ isPublic: false }), false);
    assert.equal(isTotyRevealPublic({ isPublic: true }), true);

    // Private mode: strictly admin/moderator
    assert.equal(canViewTotyReveal(null, { isPublic: false }), false);
    assert.equal(canViewTotyReveal(makeUser('tradicional'), { isPublic: false }), false);
    assert.equal(canViewTotyReveal(makeUser('admin'), { isPublic: false }), true);
    assert.equal(canViewTotyReveal(makeUser('moderador'), { isPublic: false }), true);

    // Public mode: everyone can view
    assert.equal(canViewTotyReveal(null, { isPublic: true }), true);
    assert.equal(canViewTotyReveal(makeUser('tradicional'), { isPublic: true }), true);
    assert.equal(canViewTotyReveal(makeUser('admin'), { isPublic: true }), true);
  });

  it('normalizes missing configs to default curated blank cards and preserves isPublic on save', () => {
    const normalized = normalizeTotyRevealConfig(undefined);
    assert.equal(normalized.isPublic, false);
    assert.equal(normalized.introEnabled, true);
    assert.equal(normalized.ctaLabel, 'REVELAR');
    assert.equal(normalized.blankCards.length, DEFAULT_TOTY_REVEAL_CONFIG.blankCards.length);

    const published = resolveTotyRevealConfigOnSave(
      { ...normalized, isPublic: true },
      normalized
    );
    assert.equal(published.ok, true);
    if (published.ok) {
      assert.equal(published.config.isPublic, true);
      // Saving blank cards without re-specifying isPublic preserves existing public state
      const withoutFlag = resolveTotyRevealConfigOnSave(
        {
          introEnabled: true,
          headline: 'Actualizado',
          ctaLabel: 'REVELAR',
          blankCards: published.config.blankCards,
        },
        published.config
      );
      assert.equal(withoutFlag.ok, true);
      if (withoutFlag.ok) {
        assert.equal(withoutFlag.config.isPublic, true);
      }
    }
  });

  it('rewrites inline data URIs to proxy URLs and preserves stored image when proxy URL is echoed back', () => {
    const savedRes = resolveTotyRevealConfigOnSave(
      {
        introEnabled: true,
        headline: 'Gala TOTY 2026',
        ctaLabel: 'REVELAR',
        blankCards: [
          {
            id: 'card-custom-1',
            label: 'ARQ · 2026',
            subtitle: 'Mejor Portero',
            positionTag: 'ARQ',
            accentTone: 'ice',
            customImageUrl: TINY_PNG_DATA_URL,
          },
        ],
      },
      null
    );
    assert.equal(savedRes.ok, true);
    if (!savedRes.ok) return;
    assert.equal(savedRes.config.blankCards[0].customImageUrl, TINY_PNG_DATA_URL);

    // Public representation converts data URL to proxy URL
    const pub = toPublicTotyRevealConfig(savedRes.config);
    const proxyUrl = pub.blankCards[0].customImageUrl;
    assert.ok(proxyUrl && isTotyRevealCardProxyUrl(proxyUrl));
    assert.equal(proxyUrl, buildTotyRevealCardApiUrl('card-custom-1', TINY_PNG_DATA_URL));

    // Re-saving with echoed proxy URL preserves the underlying stored data URI
    const resaved = resolveTotyRevealConfigOnSave(
      {
        ...pub,
        headline: 'Gala TOTY 2026 Editada',
      },
      savedRes.config
    );
    assert.equal(resaved.ok, true);
    if (!resaved.ok) return;
    assert.equal(resaved.config.blankCards[0].customImageUrl, TINY_PNG_DATA_URL);
    assert.equal(resaved.config.headline, 'Gala TOTY 2026 Editada');
  });

  it('rejects invalid blank card counts or disallowed image URIs', () => {
    const emptyRes = resolveTotyRevealConfigOnSave({ blankCards: [] }, null);
    assert.equal(emptyRes.ok, false);

    const badImg = resolveTotyRevealConfigOnSave(
      {
        blankCards: [
          {
            id: 'bad-1',
            label: 'Bad',
            subtitle: 'Bad',
            positionTag: 'ARQ',
            accentTone: 'ice',
            customImageUrl: 'javascript:alert(1)',
          },
        ],
      },
      null
    );
    assert.equal(badImg.ok, false);
  });

  it('builds sport-specific player stats cleanly for futbol7, basquetbol, and voleibol', () => {
    const p = makePlayer('p1', 't1', 'Juanito', 'Delantero', 8);

    const f7 = buildPlayerRevealStats(p, 'futbol7');
    assert.deepEqual(
      f7.map((s) => [s.key, s.value]),
      [
        ['pj', '5'],
        ['goles', '8'],
        ['asistencias', '3'],
        ['ga', '11'],
      ]
    );

    const bsk = buildPlayerRevealStats(p, 'basquetbol');
    assert.equal(bsk.find((s) => s.key === 'puntos')?.value, '42');
    assert.equal(bsk.find((s) => s.key === 'ppg')?.value, '8.4');

    const vol = buildPlayerRevealStats(p, 'voleibol');
    assert.equal(vol.find((s) => s.key === 'aces')?.value, '9');
    assert.equal(vol.find((s) => s.key === 'bloqueos')?.value, '7');
  });

  it('aggregates consolidated TOTY lineup along with live team standing rank in group', () => {
    const t1 = makeTeam('t1', 'Ingeniería FC', 'Grupo A');
    const t2 = makeTeam('t2', 'Medicina FC', 'Grupo A');
    const p1 = makePlayer('p1', 't1', 'Juanito', 'Defensa', 4);
    const p2 = makePlayer('p2', 't2', 'Pedro', 'Portero', 0);

    const matches: Match[] = [
      {
        id: 'm1',
        disciplineId: 'f7-h-1',
        groupName: 'Grupo A',
        fase: 'Grupos',
        jornada: 1,
        fecha: '2026-05-01',
        hora: '18:00',
        cancha: 'Cancha 1',
        homeTeamId: 't1',
        awayTeamId: 't2',
        homeScore: 3,
        awayScore: 1,
        status: 'FINALIZADO',
        periodLabel: 'Final',
        clock: '00:00',
        periods: [],
        fouls: { home: 0, away: 0 },
        timeouts: { home: 0, away: 0 },
        refereeId: 'ref-1',
        events: [],
      },
    ];

    const ballots: TotyBallotRecord[] = [
      {
        id: 'f7-h-1__v1',
        disciplineId: 'f7-h-1',
        temporada: '2026',
        voterUid: 'v1',
        selections: { arquero: 'p2', defensa_1: 'p1' },
        updatedAt: '2026-05-02T00:00:00Z',
      },
      {
        id: 'f7-h-1__v2',
        disciplineId: 'f7-h-1',
        temporada: '2026',
        voterUid: 'v2',
        selections: { arquero: 'p2', mediocampista_1: 'p1' }, // Out-of-position vote consolidated to Defensa!
        updatedAt: '2026-05-02T00:00:00Z',
      },
    ];

    const lineup = buildTotyRevealLineupForDiscipline({
      disciplineId: 'f7-h-1',
      sportType: 'futbol7',
      ballots,
      players: [p1, p2],
      teams: [t1, t2],
      matches,
    });

    assert.equal(lineup.totalBallots, 2);
    const defCard = lineup.cards.find((c) => c.slotKey === 'defensa_1');
    assert.ok(defCard);
    assert.equal(defCard.player?.id, 'p1');
    assert.equal(defCard.votes, 2);
    assert.equal(defCard.crossPositionVotes, 1);
    assert.equal(defCard.teamStanding?.rank, 1);
    assert.equal(defCard.teamStanding?.totalInGroup, 2);
    assert.equal(defCard.teamStanding?.puntos, 3);
    assert.equal(defCard.teamStanding?.groupName, 'Grupo A');

    const gkCard = lineup.cards.find((c) => c.slotKey === 'arquero');
    assert.ok(gkCard);
    assert.equal(gkCard.player?.id, 'p2');
    assert.equal(gkCard.teamStanding?.rank, 2);
  });

  it('parses transparent per-player custom card data URLs and attaches customCardUrl to winners', () => {
    const parsed = parseTotyPlayerCardDataUrl(TINY_PNG_DATA_URL);
    assert.ok(parsed);
    assert.equal(parsed.mimeType, 'image/png');
    assert.ok(parsed.bytes.length > 0);
    assert.equal(parseTotyPlayerCardDataUrl('javascript:alert(1)'), null);

    const apiUrl = buildTotyPlayerCardApiUrl('p1', 'abc123');
    assert.equal(isTotyPlayerCardProxyUrl(apiUrl), true);

    const t1 = makeTeam('t1', 'Efiorentina', 'Grupo A');
    const p1 = makePlayer('p1', 't1', 'Luciano', 'Delantero', 6);
    const ballots: TotyBallotRecord[] = [
      {
        id: 'f7-h-1__v1',
        disciplineId: 'f7-h-1',
        temporada: '2026',
        voterUid: 'v1',
        selections: { delantero_1: 'p1' },
        updatedAt: '2026-05-02T00:00:00Z',
      },
    ];

    const lineup = buildTotyRevealLineupForDiscipline({
      disciplineId: 'f7-h-1',
      sportType: 'futbol7',
      ballots,
      players: [p1],
      teams: [t1],
      matches: [],
      playerCardImages: { p1: apiUrl },
    });

    const delCard = lineup.cards.find((c) => c.slotKey === 'delantero_1');
    assert.ok(delCard);
    assert.equal(delCard.customCardUrl, apiUrl);
  });

  it('computes team tournament achievement across Final (including penalties), 3er Lugar, Semifinal, Cuartos, and Grupo', () => {
    const t1 = makeTeam('t1', 'Efiorentina', 'Grupo A');
    const t2 = makeTeam('t2', 'Medicina FC', 'Grupo A');
    const t3 = makeTeam('t3', 'Derecho FC', 'Grupo B');
    const t4 = makeTeam('t4', 'Kinesio FC', 'Grupo B');
    const t5 = makeTeam('t5', 'Agronomía FC', 'Grupo B');

    const baseMatch: Omit<Match, 'id' | 'fase' | 'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore'> = {
      disciplineId: 'f7-h-1',
      groupName: 'Playoffs',
      jornada: 6,
      fecha: '2026-06-15',
      hora: '19:00',
      cancha: 'Cancha 1',
      status: 'FINALIZADO',
      periodLabel: 'Finalizado',
      clock: '00:00',
      periods: [],
      fouls: { home: 0, away: 0 },
      timeouts: { home: 0, away: 0 },
      refereeId: 'ref-1',
      events: [],
    };

    const matches: Match[] = [
      // Final decided on penalties: t1 wins 4-3 on penalties after 2-2 draw
      {
        ...baseMatch,
        id: 'm-final',
        fase: 'Final',
        homeTeamId: 't1',
        awayTeamId: 't2',
        homeScore: 2,
        awayScore: 2,
        penaltyScore: { home: 4, away: 3 },
      },
      // Third place match: t3 defeats t4
      {
        ...baseMatch,
        id: 'm-third',
        fase: 'Tercer Lugar',
        homeTeamId: 't3',
        awayTeamId: 't4',
        homeScore: 3,
        awayScore: 1,
      },
      // Quarterfinal loss for t5
      {
        ...baseMatch,
        id: 'm-qf',
        fase: 'Cuartos',
        homeTeamId: 't1',
        awayTeamId: 't5',
        homeScore: 4,
        awayScore: 0,
      },
    ];

    const allTeams = [t1, t2, t3, t4, t5];

    const achT1 = computeTeamTournamentAchievement(t1, allTeams, matches, 'futbol7');
    assert.equal(achT1?.stageLabel, 'Campeón');
    assert.equal(achT1?.stageCategory, 'champion');

    const achT2 = computeTeamTournamentAchievement(t2, allTeams, matches, 'futbol7');
    assert.equal(achT2?.stageLabel, 'Subcampeón');
    assert.equal(achT2?.stageCategory, 'finalist');

    const achT3 = computeTeamTournamentAchievement(t3, allTeams, matches, 'futbol7');
    assert.equal(achT3?.stageLabel, '3° Lugar');
    assert.equal(achT3?.stageCategory, 'podium');

    const achT4 = computeTeamTournamentAchievement(t4, allTeams, matches, 'futbol7');
    assert.equal(achT4?.stageLabel, '4° Lugar');
    assert.equal(achT4?.stageCategory, 'playoff');

    const achT5 = computeTeamTournamentAchievement(t5, allTeams, matches, 'futbol7');
    assert.equal(achT5?.stageLabel, 'Cuartos de Final');
    assert.equal(achT5?.stageCategory, 'playoff');
  });

  it('displays first given name on TOTY Gala cards so imported middle names never appear alone', () => {
    // 3-word Chilean name imported where middle name landed in apellidoPaterno
    assert.equal(
      getTotyCardDisplayName({
        nombre: 'Rayén',
        apellidoPaterno: 'Macarena',
        apellidoMaterno: 'Garrido',
      }),
      'RAYÉN'
    );
    // Compound nombre with two given names
    assert.equal(
      getTotyCardDisplayName({
        nombre: 'Martina Ignacia',
        apellidoPaterno: 'Palma',
        apellidoMaterno: '-',
      }),
      'MARTINA'
    );
    // Fallback when nombre is blank or placeholder
    assert.equal(
      getTotyCardDisplayName({
        nombre: '-',
        apellidoPaterno: 'Macarena',
        apellidoMaterno: 'Garrido',
      }),
      'GARRIDO'
    );
    assert.equal(
      getCleanTotySurnames({
        apellidoPaterno: 'Palma',
        apellidoMaterno: '-',
      }),
      'Palma'
    );
    assert.equal(
      getCleanTotySurnames({
        apellidoPaterno: '-',
        apellidoMaterno: 'N/A',
      }),
      ''
    );
  });
});
