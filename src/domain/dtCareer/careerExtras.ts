import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtChatThread,
  type DtChemistryLink,
  type DtClub,
  type DtFundraiserType,
  type DtLineupChemistrySummary,
  type DtMatch,
  type DtMechonCandidate,
  type DtMechonesTrial,
  type DtNewsPost,
  type DtPerformanceClause,
  type DtPlayer,
  type DtSeasonAwards,
  type DtSponsorDeal,
  type DtSponsorGoalType,
  type DtTotyEntry,
} from './types';
import {
  formatClp,
  generateFreshmanPlayer,
  getClubAverageOvr,
  getDivisionLabel,
  getSportPositions,
  reconcileClubLineup,
  validateSquadAddition,
} from './clubValuation';
import { MAX_CANTERA_SIZE, playerToYouthProspect } from './transfersAndAcademy';

function diffDays(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

// ---------------------------------------------------------------------------
// 1. GALA DE PREMIOS & TOTY (TEAM OF THE YEAR)
// ---------------------------------------------------------------------------

function normalizePosKey(pos: string): string {
  return (pos || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

function makeFanHandle(fanClubName?: string, fallbackSigla?: string): string {
  const clean = (fanClubName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  if (clean.length >= 3) return `@${clean.slice(0, 22)}`;
  return `@barra.${(fallbackSigla ?? 'ufro').toLowerCase()}`;
}

interface ClubCampaignContext {
  clubId: string;
  wins: number;
  draws: number;
  losses: number;
  played: number;
  gf: number;
  gc: number;
  points: number;
  rank: number;
  stageRank: number;
  highlight: string;
  seasonBonus: number;
}

function buildClubCampaignContexts(state: DtCareerState): Map<string, ClubCampaignContext> {
  const byClub = new Map<string, ClubCampaignContext>();
  for (const club of state.clubs) {
    byClub.set(club.id, {
      clubId: club.id,
      wins: 0,
      draws: 0,
      losses: 0,
      played: 0,
      gf: 0,
      gc: 0,
      points: 0,
      rank: 99,
      stageRank: 0,
      highlight: `División ${club.divisionLevel}`,
      seasonBonus: 0,
    });
  }

  for (const m of state.matches) {
    if (!m.played) continue;
    const h = byClub.get(m.homeClubId);
    const a = byClub.get(m.awayClubId);
    if (!h || !a) continue;

    h.played += 1;
    a.played += 1;
    h.gf += m.homeScore;
    h.gc += m.awayScore;
    a.gf += m.awayScore;
    a.gc += m.homeScore;

    const penWin = m.penaltyShootout?.winnerSide;
    const homeWon = m.homeScore > m.awayScore || (m.homeScore === m.awayScore && penWin === 'home');
    const awayWon = m.awayScore > m.homeScore || (m.homeScore === m.awayScore && penWin === 'away');

    if (homeWon) {
      h.wins += 1;
      a.losses += 1;
      if (m.competition === 'LIGA') h.points += 3;
    } else if (awayWon) {
      a.wins += 1;
      h.losses += 1;
      if (m.competition === 'LIGA') a.points += 3;
    } else {
      h.draws += 1;
      a.draws += 1;
      if (m.competition === 'LIGA') {
        h.points += 1;
        a.points += 1;
      }
    }

    if (
      m.competition === 'PLAYOFFS' ||
      m.competition === 'FINAL_FOUR' ||
      m.competition === 'COPA_FACULTAD' ||
      m.competition === 'INTERFACULTAD'
    ) {
      const round = (m.roundLabel || '').toLowerCase();
      if (round.includes('final') && !round.includes('semi')) {
        h.stageRank = Math.max(h.stageRank, homeWon ? 5 : 4);
        a.stageRank = Math.max(a.stageRank, awayWon ? 5 : 4);
      } else if (round.includes('tercer')) {
        h.stageRank = Math.max(h.stageRank, homeWon ? 3 : 2);
        a.stageRank = Math.max(a.stageRank, awayWon ? 3 : 2);
      } else if (round.includes('semi')) {
        h.stageRank = Math.max(h.stageRank, 2);
        a.stageRank = Math.max(a.stageRank, 2);
      } else if (round.includes('cuarto')) {
        h.stageRank = Math.max(h.stageRank, 1);
        a.stageRank = Math.max(a.stageRank, 1);
      }
    }
  }

  // Rank clubs within each division
  const byDiv = new Map<number, DtClub[]>();
  for (const club of state.clubs) {
    const arr = byDiv.get(club.divisionLevel) ?? [];
    arr.push(club);
    byDiv.set(club.divisionLevel, arr);
  }
  for (const [divLevel, clubsInDiv] of byDiv.entries()) {
    const ordered = [...clubsInDiv].sort((c1, c2) => {
      const a = byClub.get(c1.id)!;
      const b = byClub.get(c2.id)!;
      return b.points - a.points || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf;
    });
    ordered.forEach((club, idx) => {
      const ctx = byClub.get(club.id)!;
      ctx.rank = idx + 1;
      const winRate = ctx.played > 0 ? ctx.wins / ctx.played : 0.45;
      const divWeight = divLevel === 1 ? 14 : divLevel === 2 ? 6 : 0;
      const stageWeight =
        ctx.stageRank >= 5
          ? 20
          : ctx.stageRank === 4
            ? 14
            : ctx.stageRank === 3
              ? 10
              : ctx.stageRank === 2
                ? 7
                : ctx.stageRank === 1
                  ? 4
                  : 0;
      ctx.seasonBonus = divWeight + stageWeight + winRate * 18 + Math.max(0, 6 - ctx.rank) * 2.2;

      if (ctx.stageRank >= 5) {
        ctx.highlight = `Campeón ${state.seasonYear}`;
      } else if (ctx.stageRank === 4) {
        ctx.highlight = `Subcampeón ${state.seasonYear}`;
      } else if (ctx.stageRank === 3) {
        ctx.highlight = `3er Lugar ${state.seasonYear}`;
      } else if (ctx.stageRank === 2) {
        ctx.highlight = `Semifinalista ${state.seasonYear}`;
      } else if (ctx.rank <= 3 && ctx.played > 0) {
        ctx.highlight = `${ctx.rank}° en ${divLevel === 1 ? 'Primera' : divLevel === 2 ? 'Segunda' : 'Tercera'}`;
      } else {
        ctx.highlight = ctx.played > 0 ? `${ctx.rank}° lugar (${ctx.wins}G-${ctx.draws}E-${ctx.losses}P)` : `Plantel ${state.seasonYear}`;
      }
    });
  }

  return byClub;
}

function toTotyEntry(
  player: DtPlayer,
  slotLabel: string,
  clubMap: Map<string, DtClub>,
  clubContexts: Map<string, ClubCampaignContext>,
  userClubId: string
): DtTotyEntry {
  const club = clubMap.get(player.teamId);
  const ctx = clubContexts.get(player.teamId);
  const avgRating =
    player.stats.pj > 0
      ? Number((player.stats.ratingSum / player.stats.pj).toFixed(2))
      : Number((6.2 + (player.ovr - 55) * 0.045).toFixed(2));
  return {
    slotLabel,
    playerId: player.id,
    playerName: player.name,
    position: player.position,
    dorsal: player.dorsal,
    clubId: club?.id ?? player.teamId,
    clubName: club?.nombre ?? 'Club UFRO',
    clubSigla: club?.sigla ?? 'UFRO',
    clubEscudo: club?.escudo,
    clubColor: club?.primaryColor,
    ovr: player.ovr,
    pj: player.stats.pj,
    goalsOrPoints: player.stats.goalsOrPoints,
    assistsOrRebounds: player.stats.assistsOrRebounds,
    cleanSheets: player.stats.cleanSheets,
    avgRating,
    isUserClub: player.teamId === userClubId,
    teamHighlight: ctx?.highlight ?? (club?.stage2026Label || 'Intercarreras UFRO'),
  };
}

function playerSeasonScore(
  p: DtPlayer,
  clubContexts: Map<string, ClubCampaignContext>
): number {
  const avgRating = p.stats.pj > 0 ? p.stats.ratingSum / p.stats.pj : 6.0;
  const ctx = clubContexts.get(p.teamId);
  const posKey = normalizePosKey(p.position);
  const isDefRole =
    posKey === 'POR' || posKey === 'DEF' || posKey === 'LIBERO' || posKey === 'CENTRAL';
  const defensiveBonus = isDefRole
    ? p.stats.cleanSheets * 7.5 +
      (ctx && ctx.played > 0 ? Math.max(0, 2.2 - ctx.gc / ctx.played) * 6.5 : 0)
    : p.stats.cleanSheets * 2.0;

  return (
    avgRating * 19 +
    p.stats.goalsOrPoints * (isDefRole ? 5.2 : 4.6) +
    p.stats.assistsOrRebounds * 2.8 +
    p.stats.blocksOrAces * 2.4 +
    defensiveBonus +
    p.ovr * 0.65 +
    Math.min(p.stats.pj, 16) * 1.45 +
    (ctx?.seasonBonus ?? 0)
  );
}

/**
 * Computes annual Awards Gala & TOTY (Team of the Year) for the current discipline.
 * Can be called live mid-season for a projected TOTY or at the annual TOTY Gala.
 */
export function computeSeasonAwards(state: DtCareerState): DtSeasonAwards {
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const clubContexts = buildClubCampaignContexts(state);
  const activePlayers = state.players.filter(
    (p) => p.teamId !== 'FREE_AGENT' && clubMap.has(p.teamId)
  );

  const ranked = [...activePlayers].sort(
    (a, b) => playerSeasonScore(b, clubContexts) - playerSeasonScore(a, clubContexts)
  );
  const mvpPlayer = ranked[0] ?? null;

  const scorerRanked = [...activePlayers].sort((a, b) => {
    if (b.stats.goalsOrPoints !== a.stats.goalsOrPoints) {
      return b.stats.goalsOrPoints - a.stats.goalsOrPoints;
    }
    return playerSeasonScore(b, clubContexts) - playerSeasonScore(a, clubContexts);
  });
  const topScorerPlayer = scorerRanked[0] ?? null;

  const defPositions =
    meta.sportType === 'futbol7'
      ? new Set(['POR', 'DEF'])
      : meta.sportType === 'voleibol'
        ? new Set(['LIBERO', 'CENTRAL'])
        : new Set(['PIVOT', 'ALA-PIVOT', 'ALA-PIV']);
  const defPool = ranked.filter((p) => defPositions.has(normalizePosKey(p.position)));
  const bestDefPlayer =
    [...(defPool.length > 0 ? defPool : ranked)].sort(
      (a, b) =>
        b.stats.cleanSheets * 7 +
        b.stats.blocksOrAces * 3.5 +
        playerSeasonScore(b, clubContexts) -
        (a.stats.cleanSheets * 7 +
          a.stats.blocksOrAces * 3.5 +
          playerSeasonScore(a, clubContexts))
    )[0] ?? null;

  const youthPool = ranked.filter((p) => p.age <= 20);
  const bestYoungPlayer = (youthPool.length > 0 ? youthPool : ranked)[0] ?? null;

  // Build authentic sport-specific TOTY lineup (accent-insensitive matching)
  const totySlots: Array<{ label: string; preferredPositions: string[] }> =
    meta.sportType === 'futbol7'
      ? [
          { label: 'POR', preferredPositions: ['POR'] },
          { label: 'DEF', preferredPositions: ['DEF'] },
          { label: 'DEF', preferredPositions: ['DEF'] },
          { label: 'MED', preferredPositions: ['MED'] },
          { label: 'MED', preferredPositions: ['MED'] },
          { label: 'DEL', preferredPositions: ['DEL'] },
          { label: 'DEL', preferredPositions: ['DEL'] },
        ]
      : meta.sportType === 'voleibol'
        ? [
            { label: 'ARMADOR', preferredPositions: ['ARMADOR'] },
            { label: 'OPUESTO', preferredPositions: ['OPUESTO'] },
            { label: 'PUNTA', preferredPositions: ['PUNTA'] },
            { label: 'PUNTA', preferredPositions: ['PUNTA'] },
            { label: 'CENTRAL', preferredPositions: ['CENTRAL'] },
            { label: 'LÍBERO', preferredPositions: ['LIBERO'] },
          ]
        : meta.sportType === 'basquetbol'
          ? [
              { label: 'BASE', preferredPositions: ['BASE'] },
              { label: 'ESCOLTA', preferredPositions: ['ESCOLTA'] },
              { label: 'ALERO', preferredPositions: ['ALERO'] },
              { label: 'ALA-PÍVOT', preferredPositions: ['ALA-PIVOT', 'ALA-PIV'] },
              { label: 'PÍVOT', preferredPositions: ['PIVOT'] },
            ]
          : [
              { label: 'BASE', preferredPositions: ['BASE'] },
              { label: 'ALERO', preferredPositions: ['ALERO'] },
              { label: 'PÍVOT', preferredPositions: ['PIVOT'] },
            ];

  const pickedIds = new Set<string>();
  const toty: DtTotyEntry[] = [];
  for (const slot of totySlots) {
    const match =
      ranked.find(
        (p) =>
          !pickedIds.has(p.id) &&
          slot.preferredPositions.includes(normalizePosKey(p.position))
      ) ?? ranked.find((p) => !pickedIds.has(p.id));
    if (match) {
      pickedIds.add(match.id);
      toty.push(toTotyEntry(match, slot.label, clubMap, clubContexts, state.userClubId));
    }
  }

  // Best manager determination
  const userClub = clubMap.get(state.userClubId);
  const topDivClub = [...state.clubs]
    .filter((c) => c.divisionLevel === 1)
    .sort((a, b) => {
      const ca = clubContexts.get(a.id);
      const cb = clubContexts.get(b.id);
      return (cb?.seasonBonus ?? 0) - (ca?.seasonBonus ?? 0) || b.strengthOvr - a.strengthOvr;
    })[0];
  const userWonTitleThisYear = state.manager.titles.some(
    (t) => t.seasonYear === state.seasonYear
  );
  const userCtx = userClub ? clubContexts.get(userClub.id) : undefined;
  const userIsBestManager =
    userWonTitleThisYear ||
    (userCtx ? userCtx.rank === 1 && userCtx.played >= 3 : false) ||
    (userClub ? userClub.boardSatisfaction >= 80 : false);

  const bestManagerName = userIsBestManager
    ? state.manager.name
    : `DT de ${topDivClub?.sigla ?? 'UFRO'}`;
  const bestManagerClub = userIsBestManager
    ? userClub?.nombre ?? 'Club UFRO'
    : topDivClub?.nombre ?? 'Primera División UFRO';

  // Bonus leaderboard points earned by user's club this season
  const userTotyCount = toty.filter((t) => t.isUserClub).length;
  let userAwardBonusPoints = userTotyCount * 180;
  if (mvpPlayer?.teamId === state.userClubId) userAwardBonusPoints += 300;
  if (topScorerPlayer?.teamId === state.userClubId) userAwardBonusPoints += 220;
  if (bestDefPlayer?.teamId === state.userClubId) userAwardBonusPoints += 160;
  if (bestYoungPlayer?.teamId === state.userClubId) userAwardBonusPoints += 140;
  if (userIsBestManager) userAwardBonusPoints += 250;

  return {
    seasonYear: state.seasonYear,
    mvp: mvpPlayer ? toTotyEntry(mvpPlayer, 'MVP', clubMap, clubContexts, state.userClubId) : null,
    topScorer: topScorerPlayer
      ? toTotyEntry(topScorerPlayer, 'GOLEADOR', clubMap, clubContexts, state.userClubId)
      : null,
    bestDefender: bestDefPlayer
      ? toTotyEntry(bestDefPlayer, 'DEFENSA', clubMap, clubContexts, state.userClubId)
      : null,
    bestYoungster: bestYoungPlayer
      ? toTotyEntry(bestYoungPlayer, 'REVELACIÓN', clubMap, clubContexts, state.userClubId)
      : null,
    bestManagerName,
    bestManagerClub,
    toty,
    userAwardBonusPoints,
  };
}

// ---------------------------------------------------------------------------
// 2. PRUEBAS DE MECHONES (FRESHMAN SCOUTING TRIALS)
// ---------------------------------------------------------------------------

const SCOUT_NOTES = [
  'Llegó con todo el entusiasmo a las pruebas de marzo: mucha velocidad y proyección.',
  'Destacó en los partidos de prueba por su lectura táctica y buena pegada.',
  'Ex seleccionado escolar de La Araucanía; techo altísimo si suma minutos.',
  'Muy disciplinado en la marca y con físico privilegiado para el ritmo universitario.',
  'Talento crudo de primer año: puede explotar con entrenamiento específico.',
];

export function generateMechonesTrial(state: DtCareerState): DtMechonesTrial {
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const isFemale =
    state.disciplineGroup === 'f7-m' ||
    state.disciplineGroup === 'voley-m' ||
    state.disciplineGroup === 'basquet-3x3-m';
  const positions = getSportPositions(meta.sportType);
  const usedDorsals = new Set(
    state.players.filter((p) => p.teamId === state.userClubId).map((p) => p.dorsal)
  );

  const candidates: DtMechonCandidate[] = [];
  for (let i = 0; i < 5; i += 1) {
    const pos = positions[i % positions.length];
    const p = generateFreshmanPlayer({
      id: `dtp-mechon-${state.seasonYear}-${userClub?.id ?? 'u'}-${i}`,
      teamId: 'FREE_AGENT',
      career: userClub?.carrera ?? state.manager.career,
      facultad: userClub?.facultad ?? state.manager.facultad,
      sportType: meta.sportType,
      isFemale,
      divisionLevel: userClub?.divisionLevel ?? 1,
      usedDorsals,
      position: pos,
      seedKey: `mechon-${state.seasonYear}-${userClub?.id ?? 'u'}-${i}`,
      isExternal: false,
      isSeleccionadoUfro: false,
    });
    p.age = i % 2 === 0 ? 18 : 19;
    p.yearsToGraduate = 5;
    p.role = 'Promesa';
    p.contractYearsLeft = 3;
    p.salary = 15_000;
    p.potential = Math.min(91, Math.max(p.ovr + 6, p.potential + (i === 2 ? 5 : 2)));

    const lowHint = Math.max(p.ovr + 2, p.potential - 4);
    const highHint = Math.min(93, p.potential + 3);

    candidates.push({
      id: `cand-${state.seasonYear}-${i}`,
      player: p,
      potentialHint: `${lowHint}–${highHint}`,
      scoutNote: SCOUT_NOTES[i % SCOUT_NOTES.length],
      signed: false,
    });
  }

  return {
    seasonYear: state.seasonYear,
    candidates,
    signedCount: 0,
    maxSignings: 2,
  };
}

export function signMechonCandidate(
  state: DtCareerState,
  candidateId: string,
  destination: 'FIRST_TEAM' | 'CANTERA' = 'FIRST_TEAM'
): { state: DtCareerState; error?: string } {
  const trial = state.mechonesTrial;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!trial || !userClub) {
    return { state, error: 'Prueba de mechones no disponible.' };
  }
  if (trial.signedCount >= trial.maxSignings) {
    return {
      state,
      error: `Ya incorporaste el máximo de ${trial.maxSignings} mechones esta temporada.`,
    };
  }
  const cand = trial.candidates.find((c) => c.id === candidateId);
  if (!cand || cand.signed) {
    return { state, error: 'Este mechón ya fue incorporado.' };
  }

  if (destination === 'CANTERA') {
    const currentAcademy = state.youthAcademy ?? [];
    if (currentAcademy.length >= MAX_CANTERA_SIZE) {
      return {
        state,
        error: `Cantera llena (máx. ${MAX_CANTERA_SIZE} jugadores). Promueve o libera un cupo primero.`,
      };
    }
    const prospect = playerToYouthProspect(
      { ...cand.player, teamId: userClub.id, morale: 86, fitness: 95 },
      userClub,
      state.currentDateISO,
      3
    );
    const newsItem: DtNewsPost = {
      id: `news-mechon-cantera-${cand.player.id}`,
      type: 'INSTAGRAM',
      handle: `@${userClub.sigla.toLowerCase()}.ufro`,
      authorLabel: `${userClub.nombre} · Cantera Mechona`,
      title: `¡Nuevo talento para la Cantera! ${cand.player.name} llega ${prospect.competingInReserve ? 'al Filial B' : 'a juveniles'}`,
      body: `Tras brillar en las pruebas mechonas de ${userClub.carrera}, ${cand.player.name} (${cand.player.position}, ${cand.player.age} años) fue inscrito en ${prospect.competingInReserve ? 'el Filial B de Tercera División' : 'la Cantera del club'} para foguearse antes de subir al primer equipo.`,
      dateISO: state.currentDateISO,
      likes: 118,
      commentsCount: 16,
      tag: 'CANTERA',
      archetype: 'YOUTH_ACADEMY',
      sentiment: 'SUPPORT',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        statHighlight: `POTENCIAL ${cand.potentialHint} · ${prospect.competingInReserve ? 'FILIAL B' : 'CANTERA'}`,
      },
      comments: [
        {
          handle: '@mechones.ufro27',
          text: `¡Buena apuesta ${cand.player.name.split(' ')[0]}! A romperla en la Cantera 🔥`,
          likes: 14,
        },
      ],
    };

    return {
      state: {
        ...state,
        youthAcademy: [prospect, ...currentAcademy],
        newsFeed: [newsItem, ...state.newsFeed].slice(0, 42),
        mechonesTrial: {
          ...trial,
          signedCount: trial.signedCount + 1,
          candidates: trial.candidates.map((c) =>
            c.id === candidateId ? { ...c, signed: true } : c
          ),
        },
      },
    };
  }

  const userSquad = state.players.filter((p) => p.teamId === userClub.id);
  const check = validateSquadAddition(
    state.disciplineGroup,
    userClub,
    userSquad,
    cand.player
  );
  if (!check.valid) {
    return { state, error: check.reason ?? 'Sin cupo disponible en la plantilla.' };
  }

  const usedDorsals = new Set(userSquad.map((p) => p.dorsal));
  let dorsal = cand.player.dorsal;
  while (usedDorsals.has(dorsal)) dorsal = (dorsal % 99) + 1;

  const signedPlayer: DtPlayer = {
    ...cand.player,
    teamId: userClub.id,
    dorsal,
    morale: 86,
    fitness: 95,
  };

  const nextPlayers = [...state.players, signedPlayer];
  const nextClubs = state.clubs.map((c) =>
    c.id === userClub.id
      ? {
          ...c,
          strengthOvr: getClubAverageOvr(nextPlayers, c.id),
          tactics: {
            ...c.tactics,
            benchIds: [...c.tactics.benchIds, signedPlayer.id],
          },
        }
      : c
  );

  const newsItem: DtNewsPost = {
    id: `news-mechon-${signedPlayer.id}`,
    type: 'INSTAGRAM',
    handle: `@${userClub.sigla.toLowerCase()}.ufro`,
    authorLabel: `${userClub.nombre} · Cantera Mechona`,
    title: `¡Bienvenido mechón! ${signedPlayer.name} se suma al plantel`,
    body: `Tras brillar en las pruebas de ingreso de ${userClub.carrera}, ${signedPlayer.name} (${signedPlayer.position}, ${signedPlayer.age} años, OVR ${signedPlayer.ovr}) firmó su primer registro oficial sin costo de traspaso.`,
    dateISO: state.currentDateISO,
    likes: 138,
    commentsCount: 22,
    tag: 'MECHÓN',
    archetype: 'YOUTH_ACADEMY',
    sentiment: 'SUPPORT',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      statHighlight: `POTENCIAL ${cand.potentialHint} · $0 TRASPASO`,
    },
    comments: [
      {
        handle: '@mechones.ufro27',
        text: `¡Grande ${signedPlayer.name.split(' ')[0]}! A dejar bien parada a la generación 🔥`,
        likes: 19,
      },
    ],
  };

  return {
    state: {
      ...state,
      players: nextPlayers,
      clubs: nextClubs,
      newsFeed: [newsItem, ...state.newsFeed].slice(0, 42),
      mechonesTrial: {
        ...trial,
        signedCount: trial.signedCount + 1,
        candidates: trial.candidates.map((c) =>
          c.id === candidateId ? { ...c, signed: true } : c
        ),
      },
    },
  };
}

// ---------------------------------------------------------------------------
// 3. INGRESOS UNIVERSITARIOS (COMPLETADAS, RIFAS Y AUSPICIOS)
// ---------------------------------------------------------------------------

export interface FundraiserMeta {
  type: DtFundraiserType;
  title: string;
  subtitle: string;
  cooldownDays: number;
  rangeLabel: string;
  tradeoff: string;
}

export const FUNDRAISER_CATALOG: FundraiserMeta[] = [
  {
    type: 'COMPLETADA',
    title: 'Completada en el Campus',
    subtitle: 'Venta de completos con la barra afuera de las facultades',
    cooldownDays: 21,
    rangeLabel: '$65.000 – $110.000',
    tradeoff: '+4% Hinchada · -3% físico al plantel por logística',
  },
  {
    type: 'RIFA',
    title: 'Rifa de Carrera UFRO',
    subtitle: 'Talonarios entre compañeros, exalumnos y familiares',
    cooldownDays: 35,
    rangeLabel: '$95.000 – $160.000',
    tradeoff: 'Escala según apoyo de la hinchada · +3% Hinchada',
  },
  {
    type: 'AUSPICIO',
    title: 'Auspicio Local Temuco',
    subtitle: 'Alianza con pyme/cafetería cercana a Avenida Francisco Salazar',
    cooldownDays: 60,
    rangeLabel: '$140.000 – $250.000',
    tradeoff: 'Escala con división y reputación · +4% Directiva',
  },
];

export function getFundraiserDaysRemaining(
  state: DtCareerState,
  type: DtFundraiserType
): number {
  const meta = FUNDRAISER_CATALOG.find((f) => f.type === type);
  const last = state.fundraisers?.lastUsedByType?.[type];
  if (!meta || !last) return 0;
  const elapsed = diffDays(last, state.currentDateISO);
  return Math.max(0, meta.cooldownDays - elapsed);
}

export function runClubFundraiser(
  state: DtCareerState,
  type: DtFundraiserType,
  rng: () => number = Math.random
): { state: DtCareerState; amountRaised: number; message: string; error?: string } {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) {
    return { state, amountRaised: 0, message: '', error: 'Club no encontrado.' };
  }
  const waitDays = getFundraiserDaysRemaining(state, type);
  if (waitDays > 0) {
    return {
      state,
      amountRaised: 0,
      message: '',
      error: `Disponible nuevamente en ${waitDays} día(s).`,
    };
  }

  let rawAmount = 80_000;
  let fanDelta = 0;
  let boardDelta = 0;
  let fitnessDelta = 0;
  let title = '';
  let body = '';

  if (type === 'COMPLETADA') {
    rawAmount = 65_000 + Math.round(rng() * 45_000);
    fanDelta = 4;
    fitnessDelta = -3;
    title = `¡Éxito total! ${userClub.sigla} agotó stock en su completada pro-fondos`;
    body = `Entre pan, palta y mayo casera, la ${userClub.fanClubName} y el plantel recaudaron fondos clave para la campaña ${state.seasonYear} en el campus Andrés Bello.`;
  } else if (type === 'RIFA') {
    const fanBonus = Math.round((userClub.fanSatisfaction / 100) * 40_000);
    rawAmount = 85_000 + fanBonus + Math.round(rng() * 35_000);
    fanDelta = 3;
    title = `Rifa de ${userClub.carrera} impulsa las arcas de ${userClub.nombre}`;
    body = `La comunidad estudiantil respondió con todo: los talonarios vendidos permiten reforzar el presupuesto para el próximo mercado de pases.`;
  } else {
    const divBonus = userClub.divisionLevel === 1 ? 55_000 : userClub.divisionLevel === 2 ? 25_000 : 0;
    const repBonus = Math.round((state.manager.reputation / 100) * 45_000);
    rawAmount = 120_000 + divBonus + repBonus + Math.round(rng() * 35_000);
    boardDelta = 4;
    title = `Nuevo auspicio local se suma a la camiseta de ${userClub.nombre}`;
    body = `Gracias a la visibilidad del proyecto dirigido por ${state.manager.name}, un comercio local de Temuco aportará financiamiento directo al plantel.`;
  }

  const amountRaised = Math.round(rawAmount / 5_000) * 5_000;
  const nextClubs = state.clubs.map((c) =>
    c.id === userClub.id
      ? {
          ...c,
          budget: c.budget + amountRaised,
          fanSatisfaction: Math.min(100, c.fanSatisfaction + fanDelta),
          boardSatisfaction: Math.min(100, c.boardSatisfaction + boardDelta),
        }
      : c
  );

  const nextPlayers =
    fitnessDelta !== 0
      ? state.players.map((p) =>
          p.teamId === userClub.id
            ? { ...p, fitness: Math.max(40, p.fitness + fitnessDelta) }
            : p
        )
      : state.players;

  const newsPost: DtNewsPost = {
    id: `news-fund-${type}-${state.currentDateISO}`,
    type: 'INSTAGRAM',
    handle: `@${userClub.sigla.toLowerCase()}.ufro`,
    authorLabel: `${userClub.nombre} · Autogestión`,
    title,
    body: `${body} Recaudación neta: ${formatClp(amountRaised)}.`,
    dateISO: state.currentDateISO,
    likes: 152 + Math.floor(rng() * 60),
    commentsCount: 24,
    tag: 'AUTOGESTIÓN',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      statHighlight: `+${formatClp(amountRaised)} EN CAJA`,
    },
    comments: [
      {
        handle: makeFanHandle(userClub.fanClubName, userClub.sigla),
        text: `¡Presentes desde el minuto uno! ${userClub.fanClubName} siempre respaldando a ${userClub.sigla}. ${userClub.fanChant}`,
        likes: 34,
      },
      {
        handle: '@campus.andresbello',
        text: `Tremenda organización de ${userClub.fanClubName} y el plantel, así se sostiene el deporte UFRO 🙌`,
        likes: 21,
      },
    ],
  };

  const prevFund = state.fundraisers ?? { lastUsedByType: {}, totalRaised: 0 };
  return {
    amountRaised,
    message: `¡Recaudaste ${formatClp(amountRaised)} para ${userClub.nombre}!`,
    state: {
      ...state,
      clubs: nextClubs,
      players: nextPlayers,
      newsFeed: [newsPost, ...state.newsFeed].slice(0, 42),
      fundraisers: {
        lastUsedByType: {
          ...prevFund.lastUsedByType,
          [type]: state.currentDateISO,
        },
        totalRaised: prevFund.totalRaised + amountRaised,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// 4. DECLARACIONES POST-PARTIDO A @notintercarreras
// ---------------------------------------------------------------------------

export type PressTone = 'humble' | 'confident' | 'praise-fans';

export function applyPostMatchPressReply(
  state: DtCareerState,
  matchId: string,
  tone: PressTone
): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const match = state.matches.find((m) => m.id === matchId);
  if (!userClub || !match) return state;

  const isHome = match.homeClubId === userClub.id;
  const rival = state.clubs.find(
    (c) => c.id === (isHome ? match.awayClubId : match.homeClubId)
  );
  const ownScore = isHome ? match.homeScore : match.awayScore;
  const oppScore = isHome ? match.awayScore : match.homeScore;
  const penWinner = match.penaltyShootout?.winnerSide;
  const won =
    ownScore > oppScore ||
    (ownScore === oppScore &&
      Boolean(penWinner) &&
      ((isHome && penWinner === 'home') || (!isHome && penWinner === 'away')));
  const scoreSummary = match.penaltyShootout
    ? `${ownScore}-${oppScore} (${isHome ? match.penaltyShootout.homeScore : match.penaltyShootout.awayScore}-${isHome ? match.penaltyShootout.awayScore : match.penaltyShootout.homeScore} pen.)`
    : `${ownScore}-${oppScore}`;

  let moraleDelta = 0;
  let fanDelta = 0;
  let boardDelta = 0;
  let repDelta = 0;
  let quote = '';
  let headline = '';

  if (tone === 'humble') {
    moraleDelta = 4;
    boardDelta = 3;
    fanDelta = 1;
    quote = won
      ? `"Contento por el triunfo ante ${rival?.sigla ?? 'el rival'}, pero con los pies en la tierra: todavía tenemos detalles tácticos que pulir en los entrenamientos."`
      : `"Asumo toda la responsabilidad. No estuvimos finos hoy y debemos trabajar el doble esta semana para darle la vuelta."`;
    headline = `${state.manager.name} tras el ${scoreSummary}: autocrítica y mesura en ${userClub.sigla}`;
  } else if (tone === 'confident') {
    moraleDelta = won ? 7 : -3;
    fanDelta = won ? 5 : -4;
    repDelta = won ? 2 : 0;
    quote = won
      ? `"Cuando ${userClub.nombre} sale enchufado así, nadie en esta división nos sigue el ritmo. Vamos por el título y que se preparen."`
      : `"El marcador no refleja lo que pasó en cancha. En la revancha vamos a demostrar quién manda en la UFRO."`;
    headline = `¡Declaración picante! ${state.manager.name} calienta el torneo en micrófonos de @notintercarreras`;
  } else {
    moraleDelta = 5;
    fanDelta = 7;
    quote = `"Esto es para la ${userClub.fanClubName}, que se quedó alentando con lluvia y frío. Mis jugadores dejaron la vida por esta camiseta."`;
    headline = `${state.manager.name} dedica el partido a la ${userClub.fanClubName}`;
  }

  const nextClubs = state.clubs.map((c) =>
    c.id === userClub.id
      ? {
          ...c,
          fanSatisfaction: Math.max(5, Math.min(100, c.fanSatisfaction + fanDelta)),
          boardSatisfaction: Math.max(5, Math.min(100, c.boardSatisfaction + boardDelta)),
        }
      : c
  );

  const nextPlayers = state.players.map((p) =>
    p.teamId === userClub.id
      ? { ...p, morale: Math.max(15, Math.min(99, p.morale + moraleDelta)) }
      : p
  );

  const pressPost: DtNewsPost = {
    id: `news-press-${match.id}-${tone}`,
    type: 'NOTICIA',
    handle: '@notintercarreras',
    authorLabel: 'Zona Mixta · @notintercarreras',
    title: headline,
    body: quote,
    dateISO: state.currentDateISO,
    likes: 184 + (tone === 'confident' ? 75 : 25),
    commentsCount: 38 + (tone === 'confident' ? 24 : 8),
    tag: 'ZONA MIXTA',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      rivalSigla: rival?.sigla,
      rivalEscudo: rival?.escudo,
      scoreLabel: `${match.homeScore} - ${match.awayScore}`,
      statHighlight: `DT ${state.manager.name.toUpperCase()}`,
    },
    comments: [
      {
        handle: makeFanHandle(userClub.fanClubName, userClub.sigla),
        text:
          tone === 'confident'
            ? `${userClub.fanClubName} banca a muerte al profe 🔥 ${userClub.fanChant}`
            : tone === 'praise-fans'
              ? `¡A muerte con el equipo! ${userClub.fanClubName} jamás abandona en ${userClub.stadiumName} 🙌`
              : `Con cabeza fría y trabajo, ${userClub.fanClubName} va a copar ${userClub.stadiumName} la próxima fecha.`,
        likes: 36,
      },
      {
        handle: '@notintercarreras.fans',
        text:
          tone === 'confident'
            ? `Se calentó la previa entre ${userClub.fanClubName} y la barra de ${rival?.sigla ?? 'la visita'} 👀`
            : `Gran sintonía entre ${state.manager.name} y ${userClub.fanClubName}.`,
        likes: 24,
      },
    ],
  };

  return {
    ...state,
    clubs: nextClubs,
    players: nextPlayers,
    manager: {
      ...state.manager,
      reputation: Math.max(10, Math.min(100, state.manager.reputation + repDelta)),
    },
    newsFeed: [pressPost, ...state.newsFeed].slice(0, 42),
  };
}

// ---------------------------------------------------------------------------
// 5. EVENTOS UNIVERSITARIOS REALES (CERTÁMENES Y SEMANAS CRÍTICAS)
// ---------------------------------------------------------------------------

interface UfroCareerCurriculum {
  /** Lowercased, accent-free substrings; first entry where every token matches wins (ordered most-specific first). */
  matchTokens: string[];
  subjects: string[];
  tasks: string[];
}

function normalizeCareerText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const UFRO_CAREER_CURRICULA: UfroCareerCurriculum[] = [
  // --- Salud & Ciencias Biológicas (specific before general) ---
  {
    matchTokens: ['medicina', 'veterinaria'],
    subjects: [
      'Anatomía Veterinaria Comparada',
      'Patología Clínica Veterinaria',
      'Medicina de Pequeños Animales',
      'Producción y Sanidad Bovina',
      'Farmacología Veterinaria',
      'Parasitología Animal',
    ],
    tasks: [
      'paso práctico clínico veterinario',
      'salida a terreno en Campo Experimental Maquehue',
      'entrega de informe de patología',
    ],
  },
  {
    matchTokens: ['medicina'],
    subjects: [
      'Anatomía Humana',
      'Fisiopatología Clínica',
      'Semiología Médica',
      'Medicina Interna',
      'Farmacología Clínica',
      'Patología General',
    ],
    tasks: [
      'paso práctico clínico',
      'rotación en campo clínico',
      'entrega de análisis de caso clínico',
    ],
  },
  {
    matchTokens: ['odontologia'],
    subjects: [
      'Anatomía de Cabeza y Cuello',
      'Operatoria Dental',
      'Endodoncia Preclínica',
      'Periodoncia Clínica',
      'Patología Oral y Maxilofacial',
      'Prótesis Fija y Removible',
    ],
    tasks: [
      'paso práctico preclínico',
      'atención evaluada en Clínica Odontológica UFRO',
      'entrega de ficha clínica',
    ],
  },
  {
    matchTokens: ['enfermeria'],
    subjects: [
      'Enfermería Médico-Quirúrgica',
      'Fisiopatología Clínica',
      'Farmacología para Enfermería',
      'Salud Familiar y Comunitaria',
      'Cuidados de Enfermería en Urgencias',
      'Anatomía y Fisiología Humana',
    ],
    tasks: [
      'paso práctico clínico',
      'entrega de proceso de atención de enfermería',
      'simulación clínica evaluada',
    ],
  },
  {
    matchTokens: ['kinesiologia'],
    subjects: [
      'Biomecánica y Kinesiología del Movimiento',
      'Evaluación Kinésica Musculoesquelética',
      'Neurorrehabilitación',
      'Fisioterapia y Agentes Físicos',
      'Kinesiología Cardiorrespiratoria',
      'Anatomía Funcional',
    ],
    tasks: [
      'paso práctico clínico',
      'evaluación de caso kinésico',
      'laboratorio de biomecánica',
    ],
  },
  {
    matchTokens: ['nutricion'],
    subjects: [
      'Dietoterapia del Adulto',
      'Bioquímica de la Nutrición',
      'Evaluación del Estado Nutricional',
      'Bromatología y Tecnología de Alimentos',
      'Nutrición Materno-Infantil',
      'Fisiopatología Nutricional',
    ],
    tasks: [
      'entrega de minuta dietoterapéutica',
      'laboratorio de bromatología',
      'evaluación de caso nutricional',
    ],
  },
  {
    matchTokens: ['obstetricia'],
    subjects: [
      'Obstetricia Fisiológica',
      'Ginecología Clínica',
      'Neonatología y Cuidados del Recién Nacido',
      'Salud Sexual y Reproductiva',
      'Farmacología Obstétrica',
      'Atención Primaria Materno-Infantil',
    ],
    tasks: [
      'paso práctico en sala de simulación',
      'turno clínico evaluado',
      'entrega de caso obstétrico',
    ],
  },
  {
    matchTokens: ['fonoaudiologia'],
    subjects: [
      'Audiología Clínica',
      'Trastornos del Lenguaje Infantil',
      'Motricidad Orofacial',
      'Neurología Aplicada a la Fonoaudiología',
      'Evaluación y Terapia de la Voz',
      'Fonética y Fonología Clínica',
    ],
    tasks: [
      'paso práctico clínico',
      'informe de evaluación fonoaudiológica',
      'análisis de caso clínico',
    ],
  },
  {
    matchTokens: ['tecnologia', 'medica'],
    subjects: [
      'Hematología Clínica',
      'Microbiología y Parasitología Clínica',
      'Bioquímica Clínica',
      'Inmunología Diagnóstica',
      'Imagenología y Física Médica',
      'Gestión de Calidad en Laboratorio Clínico',
    ],
    tasks: [
      'paso práctico de laboratorio clínico',
      'informe de diagnóstico hematológico',
      'control práctico de microscopía',
    ],
  },
  {
    matchTokens: ['terapia', 'ocupacional'],
    subjects: [
      'Ciencia de la Ocupación',
      'Evaluación e Intervención en Terapia Ocupacional',
      'Ortesis y Ayudas Técnicas',
      'Salud Mental y Rehabilitación Psicosocial',
      'Terapia Ocupacional Infanto-Juvenil',
      'Ergonomía e Inclusión Laboral',
    ],
    tasks: [
      'paso práctico clínico',
      'entrega de plan de intervención ocupacional',
      'taller de confección de ortesis',
    ],
  },
  {
    matchTokens: ['quimica', 'farmacia'],
    subjects: [
      'Farmacología General y Clínica',
      'Química Farmacéutica',
      'Tecnología Farmacéutica',
      'Biofarmacia y Farmacocinética',
      'Química Analítica Instrumental',
      'Toxicología Clínica',
    ],
    tasks: [
      'entrega de laboratorio galénico',
      'informe de análisis químico instrumental',
      'paso práctico de farmacología',
    ],
  },
  {
    matchTokens: ['bioquimica'],
    subjects: [
      'Bioquímica Metabólica',
      'Biología Molecular',
      'Enzimología y Cinética',
      'Química Orgánica Avanzada',
      'Inmunología Celular',
      'Genética Molecular',
    ],
    tasks: [
      'entrega de laboratorio de biología molecular',
      'informe experimental de enzimología',
      'seminario de investigación bioquímica',
    ],
  },

  // --- Pedagogías (specific before Ingeniería/Ciencias) ---
  {
    matchTokens: ['educacion', 'fisica'],
    subjects: [
      'Fisiología del Ejercicio',
      'Biomecánica del Movimiento Humano',
      'Anatomía Funcional Aplicada',
      'Teoría y Metodología del Entrenamiento Deportivo',
      'Didáctica de los Deportes Colectivos',
      'Evaluación de la Condición Física y Salud',
    ],
    tasks: [
      'evaluación práctica en gimnasio',
      'entrega de planificación de entrenamiento',
      'control teórico-práctico de fisiología',
    ],
  },
  {
    matchTokens: ['pedagogia', 'castellano'],
    subjects: [
      'Gramática Española',
      'Literatura Hispanoamericana',
      'Teoría Literaria',
      'Lingüística Aplicada',
      'Didáctica de la Lengua y la Literatura',
      'Análisis del Discurso',
    ],
    tasks: [
      'control de lectura',
      'entrega de planificación didáctica',
      'ensayo de análisis literario',
    ],
  },
  {
    matchTokens: ['pedagogia', 'ciencias'],
    subjects: [
      'Didáctica de las Ciencias Naturales',
      'Biología Celular y Evolución',
      'Química General e Inorgánica',
      'Física Experimental Escolar',
      'Currículum y Evaluación Educativa',
      'Laboratorio de Enseñanza Científica',
    ],
    tasks: [
      'entrega de laboratorio docente',
      'planificación de unidad didáctica',
      'informe de práctica pedagógica',
    ],
  },
  {
    matchTokens: ['educacion', 'diferencial'],
    subjects: [
      'Evaluación Psicopedagógica',
      'Necesidades Educativas Especiales',
      'Didáctica de la Lectoescritura Inclusiva',
      'Neurociencia Aplicada a la Educación',
      'Diseño Universal para el Aprendizaje (DUA)',
      'Inclusión Escolar y Diversidad',
    ],
    tasks: [
      'entrega de informe psicopedagógico',
      'planificación de aula inclusiva',
      'análisis de caso educativo',
    ],
  },
  {
    matchTokens: ['pedagogia', 'historia'],
    subjects: [
      'Historia de Chile Contemporáneo',
      'Geografía Humana y Territorial',
      'Historiografía y Teoría de la Historia',
      'Historia de América Latina',
      'Formación Ciudadana y Educación Cívica',
      'Didáctica de la Historia y Geografía',
    ],
    tasks: [
      'control de lectura',
      'entrega de ensayo historiográfico',
      'planificación de práctica pedagógica',
    ],
  },
  {
    matchTokens: ['pedagogia', 'ingles'],
    subjects: [
      'English Grammar and Morphosyntax',
      'Phonetics and Phonology',
      'Applied Linguistics',
      'Literature in English',
      'Teaching English as a Foreign Language (TEFL)',
      'Academic Writing and Discourse',
    ],
    tasks: [
      'presentación oral evaluada',
      'entrega de ensayo académico en inglés',
      'planificación de clase práctica',
    ],
  },
  {
    matchTokens: ['pedagogia', 'matematica'],
    subjects: [
      'Álgebra Lineal y Estructuras',
      'Cálculo Diferencial e Integral',
      'Geometría Euclidiana y Analítica',
      'Didáctica de la Matemática',
      'Probabilidad y Estadística Escolar',
      'Teoría de Números',
    ],
    tasks: [
      'entrega de guía de demostraciones',
      'planificación didáctica de práctica',
      'taller evaluado de resolución de problemas',
    ],
  },
  {
    matchTokens: ['pedagogia'],
    subjects: [
      'Currículum y Evaluación Educacional',
      'Psicología del Aprendizaje',
      'Didáctica General',
      'Políticas Educativas en Chile',
      'Taller de Práctica Pedagógica',
    ],
    tasks: [
      'entrega de planificación de práctica',
      'control de lectura',
      'informe de reflexión pedagógica',
    ],
  },

  // --- Facultad de Ciencias Jurídicas y Empresariales ---
  {
    matchTokens: ['derecho'],
    subjects: [
      'Derecho Procesal Civil',
      'Derecho Civil (Obligaciones y Contratos)',
      'Derecho Constitucional',
      'Derecho Penal Parte General',
      'Derecho Administrativo',
      'Litigación Oral y Clínica Jurídica',
    ],
    tasks: [
      'interrogación oral',
      'entrega de informe jurídico',
      'control de lectura y jurisprudencia',
    ],
  },
  {
    matchTokens: ['contador'],
    subjects: [
      'Contabilidad Financiera Avanzada',
      'Auditoría de Estados Financieros',
      'Derecho Tributario',
      'Costos y Presupuestos',
      'Normas Internacionales de Información Financiera (NIIF)',
      'Control Interno y Gestión',
    ],
    tasks: [
      'entrega de informe de auditoría',
      'caso práctico tributario',
      'taller de estados financieros',
    ],
  },
  {
    matchTokens: ['comercial'],
    subjects: [
      'Macroeconomía II',
      'Finanzas Corporativas',
      'Econometría Aplicada',
      'Marketing Estratégico',
      'Dirección Estratégica',
      'Microeconomía Intermedia',
    ],
    tasks: [
      'entrega de caso financiero',
      'presentación de plan estratégico',
      'control de taller aplicado',
    ],
  },

  // --- Facultad de Ciencias Agropecuarias y Medioambiente ---
  {
    matchTokens: ['agronomia'],
    subjects: [
      'Edafología y Fertilidad de Suelos',
      'Fisiología Vegetal',
      'Fitopatología',
      'Producción Animal y Praderas',
      'Fruticultura Templada',
      'Entomología Agrícola',
    ],
    tasks: [
      'salida a terreno en Campo Experimental Maquehue',
      'entrega de laboratorio de suelos',
      'informe técnico de cultivo',
    ],
  },
  {
    matchTokens: ['recursos', 'naturales'],
    subjects: [
      'Ecología de Ecosistemas',
      'Sistemas de Información Geográfica (SIG)',
      'Manejo de Cuencas Hidrográficas',
      'Evaluación de Impacto Ambiental',
      'Conservación de la Biodiversidad',
      'Ordenamiento Territorial',
    ],
    tasks: [
      'salida a terreno',
      'entrega de cartografía SIG',
      'informe de evaluación ambiental',
    ],
  },

  // --- Facultad de Ingeniería y Ciencias (specific specialties first) ---
  {
    matchTokens: ['ingenieria', 'biotecnologia'],
    subjects: [
      'Ingeniería de Bioprocesos',
      'Microbiología Aplicada',
      'Cinética Enzimática y Biorreactores',
      'Biología Molecular',
      'Bioseparaciones',
      'Fenómenos de Transporte en Biosistemas',
    ],
    tasks: [
      'entrega de laboratorio de bioprocesos',
      'informe técnico de biorreactores',
      'control de laboratorio',
    ],
  },
  {
    matchTokens: ['biotecnologia'],
    subjects: [
      'Ingeniería Genética',
      'Bioprocesos Microbianos',
      'Biología Celular y Molecular',
      'Bioinformática Aplicada',
      'Cultivo de Tejidos Vegetales',
      'Microbiología Industrial',
    ],
    tasks: [
      'entrega de laboratorio de biología molecular',
      'informe de bioprocesos',
      'control experimental',
    ],
  },
  {
    matchTokens: ['informatica'],
    subjects: [
      'Estructuras de Datos y Algoritmos',
      'Ingeniería de Software',
      'Bases de Datos Relacionales',
      'Sistemas Operativos',
      'Redes de Computadores',
      'Arquitectura de Software',
    ],
    tasks: [
      'entrega de laboratorio de programación',
      'cierre de sprint de proyecto de software',
      'control práctico de algoritmos',
    ],
  },
  {
    matchTokens: ['telematica'],
    subjects: [
      'Redes de Datos y Enrutamiento',
      'Seguridad Informática y Criptografía',
      'Comunicaciones Inalámbricas',
      'Arquitectura de Sistemas Distribuidos',
      'Protocolos TCP/IP',
      'Señales y Sistemas',
    ],
    tasks: [
      'entrega de laboratorio de redes',
      'configuración evaluada de servidores',
      'informe técnico de telecomunicaciones',
    ],
  },
  {
    matchTokens: ['electronica'],
    subjects: [
      'Circuitos Electrónicos Analógicos',
      'Sistemas Digitales y Microcontroladores',
      'Procesamiento Digital de Señales',
      'Teoría de Control Automático',
      'Telecomunicaciones',
      'Electromagnetismo Aplicado',
    ],
    tasks: [
      'entrega de laboratorio de circuitos',
      'montaje práctico en placa',
      'informe técnico de instrumentación',
    ],
  },
  {
    matchTokens: ['electrica'],
    subjects: [
      'Máquinas Eléctricas',
      'Sistemas Eléctricos de Potencia',
      'Análisis de Redes Eléctricas',
      'Electrónica de Potencia',
      'Protecciones Eléctricas',
      'Control Automático',
    ],
    tasks: [
      'entrega de laboratorio eléctrico',
      'informe de simulación de redes',
      'taller evaluado de potencia',
    ],
  },
  {
    matchTokens: ['mecanica'],
    subjects: [
      'Resistencia de Materiales',
      'Termodinámica Aplicada',
      'Mecánica de Fluidos',
      'Transferencia de Calor',
      'Diseño de Elementos de Máquinas',
      'Dinámica de Sistemas Mecánicos',
    ],
    tasks: [
      'entrega de laboratorio de materiales',
      'informe de diseño mecánico CAD',
      'taller de termodinámica',
    ],
  },
  {
    matchTokens: ['construccion'],
    subjects: [
      'Hormigón Armado y Tecnología del Hormigón',
      'Mecánica de Suelos',
      'Topografía y Geomensura',
      'Presupuestos y Programación de Obras',
      'Edificación y Normativa Constructiva',
      'Resistencia de Materiales',
    ],
    tasks: [
      'entrega de laboratorio de mecánica de suelos',
      'entrega de cubicación y presupuesto de obra',
      'levantamiento práctico de topografía',
    ],
  },
  {
    matchTokens: ['ambiental'],
    subjects: [
      'Hidrología e Hidráulica Ambiental',
      'Tratamiento de Aguas Residuales',
      'Evaluación de Impacto Ambiental',
      'Química Ambiental',
      'Gestión de Residuos Sólidos',
      'Mecánica de Fluidos',
    ],
    tasks: [
      'entrega de laboratorio de aguas',
      'informe de evaluación de impacto ambiental',
      'taller de modelación hidrológica',
    ],
  },
  {
    matchTokens: ['industrial'],
    subjects: [
      'Investigación de Operaciones',
      'Gestión de Operaciones y Logística',
      'Evaluación de Proyectos',
      'Probabilidades y Estadística Aplicada',
      'Microeconomía y Finanzas',
      'Simulación de Procesos',
    ],
    tasks: [
      'entrega de proyecto de taller industrial',
      'caso práctico de optimización',
      'informe de evaluación económica',
    ],
  },
  {
    matchTokens: ['quimica'],
    subjects: [
      'Operaciones Unitarias',
      'Fenómenos de Transporte',
      'Termodinámica Química',
      'Diseño de Reactores Químicos',
      'Balance de Materia y Energía',
      'Control de Procesos Químicos',
    ],
    tasks: [
      'entrega de laboratorio de procesos',
      'informe de balance de materia',
      'taller de diseño de reactores',
    ],
  },
  {
    matchTokens: ['matematica'],
    subjects: [
      'Análisis Real',
      'Ecuaciones Diferenciales Parciales',
      'Optimización Lineal y No Lineal',
      'Álgebra Abstracta',
      'Análisis Numérico',
      'Teoría de Probabilidades',
    ],
    tasks: [
      'entrega de taller matemático',
      'control de demostraciones',
      'informe de modelamiento numérico',
    ],
  },
  {
    matchTokens: ['fisica'],
    subjects: [
      'Mecánica Clásica Avanzada',
      'Física Cuántica',
      'Electrodinámica',
      'Termodinámica y Mecánica Estadística',
      'Óptica y Fotónica',
      'Métodos Matemáticos de la Física',
    ],
    tasks: [
      'entrega de laboratorio de física experimental',
      'informe de mediciones ópticas',
      'ayudantía evaluada',
    ],
  },
  {
    matchTokens: ['plan', 'comun'],
    subjects: [
      'Cálculo Multivariable',
      'Álgebra Lineal',
      'Física Mecánica',
      'Ecuaciones Diferenciales',
      'Fundamentos de Programación',
      'Electromagnetismo',
    ],
    tasks: [
      'entrega de laboratorio de física',
      'ayudantía evaluada de cálculo',
      'control práctico de programación',
    ],
  },
  {
    matchTokens: ['ingenieria'],
    subjects: [
      'Cálculo Multivariable',
      'Álgebra Lineal',
      'Física Mecánica',
      'Ecuaciones Diferenciales',
      'Estadística para Ingeniería',
      'Formulación y Evaluación de Proyectos',
    ],
    tasks: [
      'entrega de laboratorio',
      'entrega de proyecto de taller',
      'control de ayudantía',
    ],
  },

  // --- Facultad de Educación, Ciencias Sociales y Humanidades ---
  {
    matchTokens: ['psicologia'],
    subjects: [
      'Psicopatología Clínica',
      'Psicología del Desarrollo',
      'Neuropsicología',
      'Evaluación Psicológica y Psicometría',
      'Psicología Social y Comunitaria',
      'Teorías de la Personalidad',
    ],
    tasks: [
      'informe de evaluación psicológica',
      'control de lectura clínica',
      'análisis de caso',
    ],
  },
  {
    matchTokens: ['periodismo'],
    subjects: [
      'Redacción Periodística y Crónica',
      'Periodismo de Investigación',
      'Comunicación Audiovisual y Radio',
      'Ética y Legislación de Medios',
      'Teoría de la Comunicación Social',
      'Periodismo Digital y Datos',
    ],
    tasks: [
      'cierre de reportaje audiovisual',
      'entrega de crónica de taller',
      'control de actualidad',
    ],
  },
  {
    matchTokens: ['sociologia'],
    subjects: [
      'Teoría Sociológica Contemporánea',
      'Metodología Cuantitativa y Estadística Social',
      'Sociología Política',
      'Sociología de la Cultura y Territorio',
      'Metodología Cualitativa e Investigación',
      'Estructura Social de Chile',
    ],
    tasks: [
      'informe de investigación social',
      'control de lectura',
      'entrega de análisis cuantitativo',
    ],
  },
  {
    matchTokens: ['trabajo', 'social'],
    subjects: [
      'Intervención Social con Familias',
      'Políticas Públicas y Protección Social',
      'Metodología de Trabajo Social Comunitario',
      'Diagnóstico Social Participativo',
      'Derechos Humanos y Justicia Social',
      'Gestión de Proyectos Sociales',
    ],
    tasks: [
      'entrega de diagnóstico social',
      'informe de práctica comunitaria',
      'control de lectura',
    ],
  },
  {
    matchTokens: ['bachillerato'],
    subjects: [
      'Teoría Social Clásica',
      'Metodología de la Investigación Social',
      'Historia Contemporánea de Chile',
      'Epistemología de las Ciencias Sociales',
      'Introducción a la Economía Política',
    ],
    tasks: [
      'control de lectura',
      'entrega de ensayo académico',
      'seminario evaluado',
    ],
  },
];

const UFRO_GENERAL_FALLBACK_CURRICULUM = {
  subjects: [
    'Metodología de la Investigación',
    'Estadística Aplicada',
    'Ética Profesional',
    'Taller de Comunicación Efectiva',
    'Seminario de Especialidad',
  ],
  tasks: [
    'entrega de informe académico',
    'control de lectura',
    'presentación de taller evaluado',
  ],
};

export function getUfroExamContextForCareer(
  careerName: string,
  rng: () => number = Math.random
): { subjectName: string; taskPhrase: string } {
  const norm = normalizeCareerText(careerName || '');
  const matched = UFRO_CAREER_CURRICULA.find((entry) =>
    entry.matchTokens.every((token) => norm.includes(token))
  );
  const pool = matched ?? UFRO_GENERAL_FALLBACK_CURRICULUM;
  const subjIdx = Math.min(pool.subjects.length - 1, Math.floor(rng() * pool.subjects.length));
  const taskIdx = Math.min(pool.tasks.length - 1, Math.floor(rng() * pool.tasks.length));
  return {
    subjectName: pool.subjects[subjIdx],
    taskPhrase: pool.tasks[taskIdx],
  };
}

export function maybeGenerateExamEventThread(
  state: DtCareerState,
  rng: () => number = Math.random,
  forceTrigger = false
): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  // Avoid spamming unresolved exam threads
  const hasOpenExam = state.threads.some(
    (t) => t.id.startsWith('thr-exam-') && !t.resolved
  );
  if (hasOpenExam) return state;

  if (!forceTrigger && rng() > 0.085) return state;

  const starters = state.players.filter(
    (p) =>
      p.teamId === userClub.id &&
      p.injuredDaysRemaining === 0 &&
      userClub.tactics.starterIds.includes(p.id)
  );
  const candidate = starters[Math.floor(rng() * starters.length)];
  if (!candidate) return state;

  const careerLabel = candidate.career?.trim() || userClub.carrera;
  const { subjectName, taskPhrase } = getUfroExamContextForCareer(careerLabel, rng);

  const examThread: DtChatThread = {
    id: `thr-exam-${candidate.id}-${state.currentDateISO}`,
    senderRole: 'JUGADOR',
    senderName: `${candidate.name} (${candidate.position})`,
    subject: `Semana de certámenes: ${subjectName}`,
    relatedPlayerId: candidate.id,
    unread: true,
    resolved: false,
    messages: [
      {
        id: `m-exam-${candidate.id}-${state.currentDateISO}`,
        sender: 'THEM',
        dateISO: state.currentDateISO,
        text: `Profe, disculpe la hora: esta semana tengo certamen pesado de ${subjectName} y ${taskPhrase} en ${careerLabel}. ¿Me da permiso para faltar al entrenamiento de esta semana y descansar para el estudio?`,
      },
    ],
    replyOptions: [
      {
        id: 'exam-allow',
        label: 'Dar permiso completo para estudiar',
        tone: 'exam-allow',
        previewText:
          'Primero los estudios en la UFRO. Tómate estos días tranquilo para tu certamen y vuelve con las pilas cargadas.',
      },
      {
        id: 'exam-hybrid',
        label: 'Plan flexible: solo activación liviana',
        tone: 'exam-hybrid',
        previewText:
          'Estudia fuerte, pero pásate 20 minutos a soltar piernas y repasar la pelota parada para no perder ritmo.',
      },
      {
        id: 'exam-demand',
        label: 'Exigir asistencia normal al entrenamiento',
        tone: 'exam-demand',
        previewText:
          'Todos tienen pruebas esta semana y nos jugamos puntos clave. Te necesito entrenando a la par del grupo.',
      },
    ],
  };

  return {
    ...state,
    threads: [examThread, ...state.threads].slice(0, 45),
  };
}

// ---------------------------------------------------------------------------
// 6. INFORME DE SCOUTING PREVIO AL PARTIDO (RIVAL SCOUTING REPORT)
// ---------------------------------------------------------------------------

export interface RivalScoutingReport {
  rivalClub: DtClub;
  probableFormation: string;
  mentality: DtClub['tactics']['mentality'];
  last5Form: Array<'G' | 'E' | 'P'>;
  starPlayer: DtPlayer | null;
  isTotyThreat: boolean;
  h2h: { wins: number; draws: number; losses: number };
  keyTip: string;
}

export function buildRivalScoutingReport(
  state: DtCareerState,
  match: DtMatch
): RivalScoutingReport | null {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const rivalId =
    match.homeClubId === state.userClubId ? match.awayClubId : match.homeClubId;
  const rivalClub = state.clubs.find((c) => c.id === rivalId);
  if (!userClub || !rivalClub) return null;

  const rivalMatches = state.matches
    .filter(
      (m) => m.played && (m.homeClubId === rivalClub.id || m.awayClubId === rivalClub.id)
    )
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO))
    .slice(-5);

  const last5Form: Array<'G' | 'E' | 'P'> = rivalMatches.map((m) => {
    const rHome = m.homeClubId === rivalClub.id;
    const own = rHome ? m.homeScore : m.awayScore;
    const opp = rHome ? m.awayScore : m.homeScore;
    if (own > opp) return 'G';
    if (own < opp) return 'P';
    return 'E';
  });

  const h2hMatches = state.matches.filter(
    (m) =>
      m.played &&
      ((m.homeClubId === userClub.id && m.awayClubId === rivalClub.id) ||
        (m.homeClubId === rivalClub.id && m.awayClubId === userClub.id))
  );
  const h2h = { wins: 0, draws: 0, losses: 0 };
  for (const m of h2hMatches) {
    const uHome = m.homeClubId === userClub.id;
    const own = uHome ? m.homeScore : m.awayScore;
    const opp = uHome ? m.awayScore : m.homeScore;
    if (own > opp) h2h.wins += 1;
    else if (own < opp) h2h.losses += 1;
    else h2h.draws += 1;
  }

  const rivalSquad = state.players.filter(
    (p) => p.teamId === rivalClub.id && p.injuredDaysRemaining === 0
  );
  const starPlayer =
    [...rivalSquad].sort(
      (a, b) =>
        b.ovr * 2 + b.stats.goalsOrPoints * 3 - (a.ovr * 2 + a.stats.goalsOrPoints * 3)
    )[0] ?? null;

  const totyIds = new Set(
    (state.awardsHistory ?? []).flatMap((a) => a.toty.map((t) => t.playerId))
  );
  const isTotyThreat = Boolean(
    starPlayer && (totyIds.has(starPlayer.id) || starPlayer.ovr >= 78)
  );

  let keyTip = `Mantén el orden defensivo frente a su esquema ${rivalClub.tactics.formation}.`;
  if (rivalClub.tactics.mentality === 'Ofensiva') {
    keyTip = `Salen con mentalidad ${rivalClub.tactics.mentality}: deja espacios a su espalda para castigar con transiciones rápidas.`;
  } else if (rivalClub.tactics.mentality === 'Defensiva') {
    keyTip = `Plantean bloque bajo (${rivalClub.tactics.mentality}): usa el grito "Buscar bandas" y suma tiros de media distancia.`;
  } else if (starPlayer) {
    keyTip = `Vigila de cerca a ${starPlayer.name} (${starPlayer.position} · OVR ${starPlayer.ovr}); marca personal y presión alta sobre su recepción.`;
  }

  return {
    rivalClub,
    probableFormation: rivalClub.tactics.formation,
    mentality: rivalClub.tactics.mentality,
    last5Form,
    starPlayer,
    isTotyThreat,
    h2h,
    keyTip,
  };
}

// ---------------------------------------------------------------------------
// 7. LÍDERES DE LA DIVISIÓN (GOLEADORES, ASISTIDORES, VALLAS INVICTAS, RATING)
// ---------------------------------------------------------------------------

export interface DivisionLeaderRow {
  playerId: string;
  playerName: string;
  position: string;
  dorsal: number;
  clubId: string;
  clubSigla: string;
  clubName: string;
  clubEscudo?: string;
  ovr: number;
  pj: number;
  value: number;
  avgRating: number;
  isUserClub: boolean;
}

export interface DivisionLeadersBoard {
  topScorers: DivisionLeaderRow[];
  topAssisters: DivisionLeaderRow[];
  topCleanSheets: DivisionLeaderRow[];
  topRated: DivisionLeaderRow[];
}

export function computeDivisionLeaders(
  state: DtCareerState,
  divisionLevel: 1 | 2 | 3 | 'ALL' = 'ALL'
): DivisionLeadersBoard {
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const eligible = state.players.filter((p) => {
    const club = clubMap.get(p.teamId);
    if (!club) return false;
    if (divisionLevel !== 'ALL' && club.divisionLevel !== divisionLevel) return false;
    return p.stats.pj > 0;
  });

  const toRow = (p: DtPlayer, value: number): DivisionLeaderRow => {
    const club = clubMap.get(p.teamId)!;
    const avgRating =
      p.stats.pj > 0 ? Number((p.stats.ratingSum / p.stats.pj).toFixed(2)) : 6.0;
    return {
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      dorsal: p.dorsal,
      clubId: club.id,
      clubSigla: club.sigla,
      clubName: club.nombre,
      clubEscudo: club.escudo,
      ovr: p.ovr,
      pj: p.stats.pj,
      value,
      avgRating,
      isUserClub: club.id === state.userClubId,
    };
  };

  const topScorers = [...eligible]
    .sort((a, b) => b.stats.goalsOrPoints - a.stats.goalsOrPoints || b.ovr - a.ovr)
    .slice(0, 6)
    .map((p) => toRow(p, p.stats.goalsOrPoints));

  const topAssisters = [...eligible]
    .sort((a, b) => b.stats.assistsOrRebounds - a.stats.assistsOrRebounds || b.ovr - a.ovr)
    .slice(0, 6)
    .map((p) => toRow(p, p.stats.assistsOrRebounds));

  const topCleanSheets = [...eligible]
    .filter((p) => {
      const pos = normalizePosKey(p.position);
      return pos === 'POR' || pos === 'DEF' || pos === 'LIBERO' || pos === 'CENTRAL' || p.stats.cleanSheets > 0;
    })
    .sort((a, b) => b.stats.cleanSheets - a.stats.cleanSheets || b.ovr - a.ovr)
    .slice(0, 6)
    .map((p) => toRow(p, p.stats.cleanSheets));

  const topRated = [...eligible]
    .filter((p) => p.stats.pj >= 1)
    .sort((a, b) => {
      const ra = a.stats.ratingSum / Math.max(1, a.stats.pj);
      const rb = b.stats.ratingSum / Math.max(1, b.stats.pj);
      return rb - ra || b.stats.pj - a.stats.pj;
    })
    .slice(0, 6)
    .map((p) => toRow(p, Number((p.stats.ratingSum / Math.max(1, p.stats.pj)).toFixed(2))));

  return { topScorers, topAssisters, topCleanSheets, topRated };
}

// ---------------------------------------------------------------------------
// 8. AUSPICIADORES ESTUDIANTILES CON BONOS POR OBJETIVOS EN CLP
// ---------------------------------------------------------------------------

export interface SponsorCatalogItem {
  id: string;
  name: string;
  tagline: string;
  goalType: DtSponsorGoalType;
  goalLabel: string;
  targetValue: number;
  bonusClp: number;
}

export const SPONSOR_CATALOG: SponsorCatalogItem[] = [
  {
    id: 'sp-cafeteria',
    name: 'Cafetería Campus Andrés Bello',
    tagline: 'Café recién pasado para la barra y el camarín',
    goalType: 'CLEAN_SHEETS',
    goalLabel: 'Mantener 3 vallas invictas en la temporada',
    targetValue: 3,
    bonusClp: 110_000,
  },
  {
    id: 'sp-ce',
    name: 'Centro de Estudiantes UFRO',
    tagline: 'Respaldo estudiantil a campañas competitivas',
    goalType: 'PLAYOFFS',
    goalLabel: 'Clasificar y disputar Playoffs / Final Four',
    targetValue: 1,
    bonusClp: 145_000,
  },
  {
    id: 'sp-deportes',
    name: 'Deportes Temuco Store',
    tagline: 'Indumentaria y balones oficiales para clubes protagonistas',
    goalType: 'GOALS_SCORED',
    goalLabel: 'Anotar 14 o más goles/puntos a favor en partidos oficiales',
    targetValue: 14,
    bonusClp: 125_000,
  },
  {
    id: 'sp-copisteria',
    name: 'Copistería Universitaria Salazar',
    tagline: 'Impulsando a los mechones y promesas Sub-20',
    goalType: 'MECHON_DEBUTS',
    goalLabel: 'Sumar 3 apariciones en cancha de jugadores Sub-20 / Promesa',
    targetValue: 3,
    bonusClp: 95_000,
  },
];

export function selectSeasonSponsor(
  state: DtCareerState,
  sponsorId: string
): { state: DtCareerState; error?: string } {
  if (state.activeSponsor && state.activeSponsor.seasonYear === state.seasonYear) {
    return { state, error: 'Ya tienes un auspiciador oficial activo esta temporada.' };
  }
  const tpl = SPONSOR_CATALOG.find((s) => s.id === sponsorId);
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!tpl || !userClub) {
    return { state, error: 'Auspiciador no encontrado.' };
  }

  const deal: DtSponsorDeal = {
    id: tpl.id,
    name: tpl.name,
    tagline: tpl.tagline,
    goalType: tpl.goalType,
    goalLabel: tpl.goalLabel,
    targetValue: tpl.targetValue,
    progress: 0,
    bonusClp: tpl.bonusClp,
    paid: false,
    seasonYear: state.seasonYear,
  };

  const newsPost: DtNewsPost = {
    id: `news-sponsor-${tpl.id}-${state.seasonYear}`,
    type: 'INSTAGRAM',
    handle: `@${userClub.sigla.toLowerCase()}.ufro`,
    authorLabel: `${userClub.nombre} · Alianza Oficial`,
    title: `¡Nuevo auspiciador! ${tpl.name} se suma a ${userClub.sigla}`,
    body: `${userClub.nombre} firmó convenio con ${tpl.name} para la temporada ${state.seasonYear}. Objetivo pactado: "${tpl.goalLabel}" por un bono de ${formatClp(tpl.bonusClp)}.`,
    dateISO: state.currentDateISO,
    likes: 168,
    commentsCount: 23,
    tag: 'AUSPICIO',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      statHighlight: `BONO ${formatClp(tpl.bonusClp)}`,
    },
  };

  return {
    state: evaluateSponsorProgress({
      ...state,
      activeSponsor: deal,
      newsFeed: [newsPost, ...state.newsFeed].slice(0, 42),
    }),
  };
}

export function evaluateSponsorProgress(state: DtCareerState): DtCareerState {
  const sponsor = state.activeSponsor;
  if (!sponsor || sponsor.seasonYear !== state.seasonYear) return state;

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const userPlayed = state.matches.filter(
    (m) => m.played && m.isUserMatch && m.competition !== 'DESPEDIDA'
  );

  let currentValue = 0;
  if (sponsor.goalType === 'CLEAN_SHEETS') {
    currentValue = userPlayed.filter((m) => {
      const oppScore = m.homeClubId === userClub.id ? m.awayScore : m.homeScore;
      return oppScore === 0;
    }).length;
  } else if (sponsor.goalType === 'PLAYOFFS') {
    currentValue = state.matches.some(
      (m) =>
        m.isUserMatch &&
        (m.competition === 'PLAYOFFS' || m.competition === 'FINAL_FOUR')
    )
      ? 1
      : 0;
  } else if (sponsor.goalType === 'GOALS_SCORED') {
    currentValue = userPlayed.reduce(
      (acc, m) => acc + (m.homeClubId === userClub.id ? m.homeScore : m.awayScore),
      0
    );
  } else if (sponsor.goalType === 'MECHON_DEBUTS') {
    currentValue = state.players
      .filter((p) => p.teamId === userClub.id && (p.age <= 20 || p.role === 'Promesa'))
      .reduce((acc, p) => acc + p.stats.pj, 0);
  }

  const justCompleted = !sponsor.paid && currentValue >= sponsor.targetValue;
  const nextSponsor: DtSponsorDeal = {
    ...sponsor,
    progress: currentValue,
    paid: sponsor.paid || justCompleted,
  };

  if (!justCompleted) {
    return {
      ...state,
      activeSponsor: nextSponsor,
    };
  }

  const payoutNews: DtNewsPost = {
    id: `news-sponsor-paid-${sponsor.id}-${state.seasonYear}`,
    type: 'NOTICIA',
    handle: '@notintercarreras',
    authorLabel: 'Finanzas Intercarreras · Bono Cumplido',
    title: `¡Bono desbloqueado! ${sponsor.name} paga ${formatClp(sponsor.bonusClp)} a ${userClub.sigla}`,
    body: `${userClub.nombre} cumplió el objetivo "${sponsor.goalLabel}" y recibió inmediatamente ${formatClp(sponsor.bonusClp)} en caja para reforzar el proyecto deportivo.`,
    dateISO: state.currentDateISO,
    likes: 210,
    commentsCount: 29,
    tag: 'BONO CLP',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      statHighlight: `+${formatClp(sponsor.bonusClp)} ACREDITADOS`,
    },
  };

  return {
    ...state,
    activeSponsor: nextSponsor,
    clubs: state.clubs.map((c) =>
      c.id === userClub.id
        ? {
            ...c,
            budget: c.budget + sponsor.bonusClp,
            boardSatisfaction: Math.min(100, c.boardSatisfaction + 4),
          }
        : c
    ),
    newsFeed: [payoutNews, ...state.newsFeed].slice(0, 42),
  };
}

// ---------------------------------------------------------------------------
// 9. PRÉSTAMOS DE JUVENILES A DIVISIONES INFERIORES
// ---------------------------------------------------------------------------

export function loanPlayerToLowerDivision(
  state: DtCareerState,
  playerId: string
): { state: DtCareerState; destinationClubName?: string; error?: string } {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const player = state.players.find(
    (p) => p.id === playerId && p.teamId === state.userClubId
  );
  if (!userClub || !player) {
    return { state, error: 'Jugador no disponible en tu plantel.' };
  }
  if (player.loanOriginClubId) {
    return { state, error: 'Este jugador ya se encuentra en condición de préstamo.' };
  }
  const hasPendingTransfer = state.pendingTransfers.some(
    (tr) => !tr.completed && (tr.playerId === player.id || tr.swapPlayerId === player.id)
  );
  if (hasPendingTransfer) {
    return { state, error: 'Este jugador ya tiene un traspaso acordado para la próxima ventana.' };
  }

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userSquad = state.players.filter((p) => p.teamId === userClub.id);
  if (userSquad.length <= meta.startersCount + 1) {
    return {
      state,
      error: `Necesitas al menos ${meta.startersCount + 2} jugadores en plantel para enviar a alguien a préstamo.`,
    };
  }

  // Pick a lower-division club (or lower-OVR club in single-division sports) with room
  const lowerDivClubs = state.clubs
    .filter(
      (c) =>
        c.id !== userClub.id &&
        c.divisionLevel > userClub.divisionLevel &&
        state.players.filter((p) => p.teamId === c.id).length < meta.maxSquadSize
    )
    .sort((a, b) => a.strengthOvr - b.strengthOvr);

  const fallbackClubs = state.clubs
    .filter(
      (c) =>
        c.id !== userClub.id &&
        state.players.filter((p) => p.teamId === c.id).length < meta.maxSquadSize
    )
    .sort((a, b) => a.strengthOvr - b.strengthOvr);

  const destClub = lowerDivClubs[0] ?? fallbackClubs[0];
  if (!destClub) {
    return { state, error: 'No hay clubes con cupo disponible para recibir el préstamo.' };
  }

  const destDorsals = new Set(
    state.players.filter((p) => p.teamId === destClub.id).map((p) => p.dorsal)
  );
  let nextDorsal = player.dorsal;
  while (destDorsals.has(nextDorsal)) nextDorsal = (nextDorsal % 99) + 1;

  const nextPlayers = state.players.map((p) =>
    p.id === player.id
      ? {
          ...p,
          teamId: destClub.id,
          dorsal: nextDorsal,
          loanOriginClubId: userClub.id,
          loanedToClubId: destClub.id,
          loanSeasonsLeft: 1,
          transferListed: false,
          morale: Math.min(96, p.morale + 8),
        }
      : p
  );

  const nextClubs = state.clubs.map((c) => {
    if (c.id === userClub.id || c.id === destClub.id) {
      const updatedSquad = nextPlayers.filter((p) => p.teamId === c.id);
      return {
        ...c,
        strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
        tactics: reconcileClubLineup(c.tactics, updatedSquad, state.disciplineGroup),
      };
    }
    return c;
  });

  const loanNews: DtNewsPost = {
    id: `news-loan-${player.id}-${state.seasonYear}`,
    type: 'NOTICIA',
    handle: '@mercado.intercarreras',
    authorLabel: 'Mercado UFRO · Préstamos',
    title: `${player.name} parte a préstamo a ${destClub.sigla} para sumar rodaje`,
    body: `${userClub.nombre} cedió por 1 temporada a ${player.name} (${player.position}, OVR ${player.ovr}) hacia ${destClub.nombre} (${getDivisionLabel(destClub.divisionLevel, meta.hasDivisions)}). Volverá el próximo año con progreso asegurado.`,
    dateISO: state.currentDateISO,
    likes: 112,
    commentsCount: 16,
    tag: 'PRÉSTAMO',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: destClub.primaryColor,
      rivalSigla: destClub.sigla,
      rivalEscudo: destClub.escudo,
      statHighlight: `PRÉSTAMO 1 TEMP · REGRESA EN ${state.seasonYear + 1}`,
    },
  };

  return {
    destinationClubName: destClub.nombre,
    state: {
      ...state,
      players: nextPlayers,
      clubs: nextClubs,
      newsFeed: [loanNews, ...state.newsFeed].slice(0, 42),
    },
  };
}

// ---------------------------------------------------------------------------
// 10. QUÍMICA ENTRE COMPAÑEROS Y DUPLA TITULAR
// ---------------------------------------------------------------------------

export function makePairChemistryKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

export function computeLineupChemistry(
  club: Pick<DtClub, 'pairChemistry' | 'carrera'>,
  starters: DtPlayer[]
): DtLineupChemistrySummary {
  if (starters.length < 2) {
    return {
      score: 40,
      ovrBonus: 0,
      passBonus: 0,
      ufroPairsCount: 0,
      veteranPairsCount: 0,
      topLinks: [],
    };
  }

  const pairMap = club.pairChemistry ?? {};
  const links: DtChemistryLink[] = [];
  let ufroPairsCount = 0;
  let veteranPairsCount = 0;
  let totalStrength = 0;
  let totalPairs = 0;

  for (let i = 0; i < starters.length; i += 1) {
    for (let j = i + 1; j < starters.length; j += 1) {
      const a = starters[i];
      const b = starters[j];
      totalPairs += 1;
      const matchesTogether = pairMap[makePairChemistryKey(a.id, b.id)] ?? 0;
      const sameUfro = Boolean(a.isSeleccionadoUfro && b.isSeleccionadoUfro);
      const sameCareer = Boolean(a.career && b.career && a.career === b.career);

      const matchPts =
        matchesTogether >= 7
          ? 12
          : matchesTogether >= 4
            ? 8
            : matchesTogether >= 2
              ? 4
              : matchesTogether === 1
                ? 1.5
                : 0;
      const ufroPts = sameUfro ? 10 : 0;
      const careerPts = sameCareer ? 2.5 : 0;
      const strength = matchPts + ufroPts + careerPts;
      totalStrength += strength;

      if (sameUfro) ufroPairsCount += 1;
      if (matchesTogether >= 3) veteranPairsCount += 1;

      if (sameUfro || matchesTogether >= 2) {
        const parts: string[] = [];
        if (sameUfro) parts.push('Selección UFRO');
        if (matchesTogether >= 2) parts.push(`${matchesTogether} PJ juntos`);
        if (sameCareer && parts.length < 2) parts.push('Misma carrera');
        links.push({
          playerAId: a.id,
          playerBId: b.id,
          playerAName: a.name,
          playerBName: b.name,
          matchesTogether,
          sameUfro,
          sameCareer,
          strength,
          label: parts.join(' · '),
        });
      }
    }
  }

  // Normalized 0..100 score: baseline ~38 for a brand-new mixed lineup, rises to 92+ with veteran duos + UFRO links
  const avgPairStrength = totalPairs > 0 ? totalStrength / totalPairs : 0;
  const rawScore = 36 + avgPairStrength * 4.6 + Math.min(12, ufroPairsCount * 3.5);
  const score = Math.max(30, Math.min(99, Math.round(rawScore)));
  const effectiveLift = Math.max(0, score - 42);
  const ovrBonus = Number(Math.min(3.0, effectiveLift * 0.052).toFixed(2));
  const passBonus = Number(Math.min(0.035, effectiveLift * 0.00062).toFixed(4));

  const topLinks = links
    .sort((a, b) => b.strength - a.strength || b.matchesTogether - a.matchesTogether)
    .slice(0, 4);

  return {
    score,
    ovrBonus,
    passBonus,
    ufroPairsCount,
    veteranPairsCount,
    topLinks,
  };
}

export function recordMatchPairChemistry(
  club: DtClub,
  starterIds: string[]
): DtClub {
  const uniqueIds = Array.from(new Set(starterIds)).filter(Boolean);
  if (uniqueIds.length < 2) return club;
  const nextMap: Record<string, number> = { ...(club.pairChemistry ?? {}) };
  for (let i = 0; i < uniqueIds.length; i += 1) {
    for (let j = i + 1; j < uniqueIds.length; j += 1) {
      const key = makePairChemistryKey(uniqueIds[i], uniqueIds[j]);
      nextMap[key] = Math.min(25, (nextMap[key] ?? 0) + 1);
    }
  }
  return {
    ...club,
    pairChemistry: nextMap,
  };
}

// ---------------------------------------------------------------------------
// 11. CLÁUSULAS POR RENDIMIENTO (BONO PLAYOFFS / TÍTULO)
// ---------------------------------------------------------------------------

export function evaluatePerformanceClauses(state: DtCareerState): DtCareerState {
  const clauses = state.performanceClauses ?? [];
  if (clauses.length === 0) return state;

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const qualifiedForPlayoffs = state.matches.some(
    (m) =>
      m.isUserMatch &&
      (m.competition === 'PLAYOFFS' || m.competition === 'FINAL_FOUR')
  );
  const wonSeasonTitle = state.manager.titles.some(
    (t) =>
      t.seasonYear === state.seasonYear &&
      (t.competition === 'Intercarreras UFRO' || t.title.includes('Campeón Intercarreras'))
  );

  if (!qualifiedForPlayoffs && !wonSeasonTitle) return state;

  const userSquadIds = new Set(
    state.players.filter((p) => p.teamId === userClub.id).map((p) => p.id)
  );

  let totalPayout = 0;
  const paidDescriptions: string[] = [];
  const boostedPlayerIds = new Set<string>();

  const nextClauses: DtPerformanceClause[] = clauses.map((cl) => {
    if (cl.seasonYear > state.seasonYear || !userSquadIds.has(cl.playerId)) {
      return cl;
    }
    let next = { ...cl };
    if (qualifiedForPlayoffs && cl.playoffsBonus > 0 && !cl.playoffsPaid) {
      totalPayout += cl.playoffsBonus;
      paidDescriptions.push(
        `${cl.playerName}: ${formatClp(cl.playoffsBonus)} (Clasificación a Playoffs)`
      );
      boostedPlayerIds.add(cl.playerId);
      next.playoffsPaid = true;
    }
    if (wonSeasonTitle && cl.titleBonus > 0 && !cl.titlePaid) {
      totalPayout += cl.titleBonus;
      paidDescriptions.push(
        `${cl.playerName}: ${formatClp(cl.titleBonus)} (Bono por Título)`
      );
      boostedPlayerIds.add(cl.playerId);
      next.titlePaid = true;
    }
    return next;
  });

  if (totalPayout <= 0) return state;

  const clauseThread: DtChatThread = {
    id: `thr-clause-${state.seasonYear}-${state.currentDateISO}-${totalPayout}`,
    senderRole: 'DIRECTIVA',
    senderName: 'Tesorería del Club',
    subject: `Pago de cláusulas por objetivos (${formatClp(totalPayout)})`,
    unread: true,
    resolved: true,
    messages: [
      {
        id: `m-clause-${state.currentDateISO}`,
        sender: 'THEM',
        dateISO: state.currentDateISO,
        text: `¡Objetivo cumplido! Se acreditaron los bonos por rendimiento pactados en contrato por un total de ${formatClp(totalPayout)}: ${paidDescriptions.join(' · ')}. La moral de los jugadores involucrados subió con fuerza.`,
      },
    ],
  };

  return {
    ...state,
    performanceClauses: nextClauses,
    clubs: state.clubs.map((c) =>
      c.id === userClub.id
        ? { ...c, budget: Math.max(0, c.budget - totalPayout) }
        : c
    ),
    players: state.players.map((p) =>
      boostedPlayerIds.has(p.id)
        ? { ...p, morale: Math.min(99, p.morale + 8) }
        : p
    ),
    threads: [clauseThread, ...state.threads].slice(0, 45),
  };
}

// ---------------------------------------------------------------------------
// 12. AVISOS ANTICIPADOS DE EGRESO UNIVERSITARIO
// ---------------------------------------------------------------------------

export function getGraduatingPlayers(players: DtPlayer[], clubId: string): DtPlayer[] {
  return players
    .filter(
      (p) =>
        p.teamId === clubId && (p.yearsToGraduate <= 1 || p.age >= 26)
    )
    .sort((a, b) => b.ovr - a.ovr);
}

export function maybeSendGraduationWarningThread(state: DtCareerState): DtCareerState {
  const sentYears = state.graduationWarningSentYears ?? [];
  if (sentYears.includes(state.seasonYear)) return state;
  if (state.currentDateISO < `${state.seasonYear}-08-15`) return state;

  const graduating = getGraduatingPlayers(state.players, state.userClubId);
  if (graduating.length === 0) {
    return {
      ...state,
      graduationWarningSentYears: [...sentYears, state.seasonYear],
    };
  }

  const listText = graduating
    .slice(0, 6)
    .map((p) => `${p.name} (${p.position} · OVR ${p.ovr}, ${p.age} años)`)
    .join(', ');
  const extraCount = graduating.length > 6 ? ` y ${graduating.length - 6} más` : '';

  const gradThread: DtChatThread = {
    id: `thr-grad-warn-${state.seasonYear}`,
    senderRole: 'DIRECTIVA',
    senderName: 'Secretaría Académica · Directiva',
    subject: `Aviso anticipado: ${graduating.length} jugador(es) egresan a fin de año`,
    unread: true,
    resolved: true,
    messages: [
      {
        id: `m-grad-${state.seasonYear}`,
        sender: 'THEM',
        dateISO: state.currentDateISO,
        text: `Profe, te avisamos con anticipación que al cerrar la temporada ${state.seasonYear} completarán su etapa universitaria y egresarán del club: ${listText}${extraCount}. Te sugerimos ir buscando reemplazos en Traspasos (puedes firmar pre-contratos a $0) o proyectar a los mechones.`,
      },
    ],
  };

  return {
    ...state,
    graduationWarningSentYears: [...sentYears, state.seasonYear],
    threads: [gradThread, ...state.threads].slice(0, 45),
  };
}


