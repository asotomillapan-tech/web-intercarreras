import { computePlayerPlayStyleFit } from './playStyles';
import { getDefaultRoleForPlayer, getStaffStars } from './fc27Features';
import { generatePlayerAttributes } from './clubValuation';
import type {
  DtCareerState,
  DtChatThread,
  DtClub,
  DtPlayer,
  DtReserveLeagueRow,
  DtReserveMatchRecord,
  DtScoutInstructions,
  DtYouthProspect,
} from './types';

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const REGEN_FIRST_M = [
  'Mateo',
  'Gaspar',
  'Emilio',
  'Maximiliano',
  'Renato',
  'Facundo',
  'Bruno',
  'Simón',
  'Amaro',
  'Tomás',
  'Damián',
  'León',
  'Julián',
  'Agustín',
  'Cristian',
  'Fabián',
];
const REGEN_FIRST_F = [
  'Amanda',
  'Maite',
  'Colomba',
  'Julieta',
  'Pascal',
  'Leonor',
  'Antonella',
  'Isabella',
  'Renata',
  'Aylin',
  'Emilia',
  'Rafaela',
  'Agustina',
  'Magdalena',
  'Belén',
  'Francisca',
];
const REGEN_LAST = [
  'Aguilera',
  'Bustos',
  'Cárdenas',
  'Delgado',
  'Escobar',
  'Figueroa',
  'Gajardo',
  'Herrera',
  'Inostroza',
  'Jara',
  'Lagos',
  'Méndez',
  'Navarrete',
  'Oyarzún',
  'Pizarro',
  'Quezada',
  'Rivas',
  'Saavedra',
  'Toloza',
  'Valdebenito',
];

export const DEFAULT_SCOUT_INSTRUCTIONS: DtScoutInstructions = {
  position: 'ALL',
  minAge: 17,
  maxAge: 26,
  career: 'ALL',
  facultad: 'ALL',
  clubId: 'ALL',
  onlyFreeAgents: false,
  onlyExpiring: false,
  onlyUfroSelected: false,
  matchPlayStyle: true,
};

/**
 * Generates an automatic scouting report list tailored to the user's scout stars,
 * active play style, and custom instructions.
 */
export function computeAutoScoutRecommendations(
  state: Pick<
    DtCareerState,
    'players' | 'clubs' | 'userClubId' | 'staff' | 'scoutInstructions' | 'disciplineGroup'
  >,
  overrideInstructions?: Partial<DtScoutInstructions>
): DtPlayer[] {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return [];
  const instr: DtScoutInstructions = {
    ...DEFAULT_SCOUT_INSTRUCTIONS,
    ...(state.scoutInstructions ?? {}),
    ...overrideInstructions,
  };
  const scoutStars = getStaffStars(state, 'OJEADOR');
  const maxReports = Math.min(18, 4 + scoutStars * 3); // 7..18 automatic scout reports
  const styleId = userClub.tactics.playStyleId;

  const pool = state.players.filter((p) => {
    if (p.teamId === state.userClubId) return false;
    if (p.age < instr.minAge || p.age > instr.maxAge) return false;
    if (instr.position !== 'ALL' && p.position !== instr.position) return false;
    if (instr.career !== 'ALL' && p.career !== instr.career) return false;
    if (instr.facultad !== 'ALL' && p.facultad !== instr.facultad) return false;
    if (instr.clubId !== 'ALL' && p.teamId !== instr.clubId) return false;
    if (instr.onlyFreeAgents && p.teamId !== 'FREE_AGENT') return false;
    if (instr.onlyExpiring && (p.teamId === 'FREE_AGENT' || p.contractYearsLeft > 1)) return false;
    if (instr.onlyUfroSelected && !p.isSeleccionadoUfro) return false;
    return true;
  });

  // Identify thin positions in the user's squad to boost complementary scouting
  const posCounts = new Map<string, number>();
  for (const p of state.players) {
    if (p.teamId !== state.userClubId) continue;
    posCounts.set(p.position, (posCounts.get(p.position) ?? 0) + 1);
  }

  return [...pool]
    .sort((a, b) => {
      const score = (p: DtPlayer) => {
        const fit = instr.matchPlayStyle ? computePlayerPlayStyleFit(p, styleId).score : 60;
        const needBonus = (posCounts.get(p.position) ?? 0) <= 1 ? 14 : (posCounts.get(p.position) ?? 0) <= 2 ? 7 : 0;
        const affordableBonus = p.marketValue <= Math.max(userClub.budget * 1.4, 200_000) ? 10 : 0;
        const freeBonus = p.teamId === 'FREE_AGENT' ? 6 : 0;
        const potBonus = p.age <= 21 ? Math.max(0, p.potential - p.ovr) * 0.9 : 0;
        const scoutNoise = (hashStr(`${userClub.id}-${p.id}`) % (8 - Math.min(5, scoutStars)));
        return fit * 0.7 + p.ovr * 0.5 + needBonus + affordableBonus + freeBonus + potBonus + scoutNoise;
      };
      return score(b) - score(a);
    })
    .slice(0, maxReports);
}

/**
 * Generates a free-agent Regen replacement for a graduated player.
 * Preserves position, career, faculty, and similar potential, with a fresh name.
 */
export function buildRegenFreeAgentForGraduate(params: {
  graduated: DtPlayer;
  nextYear: number;
  isFemale: boolean;
  index: number;
}): DtPlayer {
  const { graduated, nextYear, isFemale, index } = params;
  const seed = hashStr(`regen-${nextYear}-${graduated.id}-${index}-${graduated.name}`);
  const firstList = isFemale ? REGEN_FIRST_F : REGEN_FIRST_M;
  let first = firstList[seed % firstList.length];
  let last = REGEN_LAST[(seed >> 5) % REGEN_LAST.length];
  const last2 = REGEN_LAST[(seed >> 9) % REGEN_LAST.length];
  let candidateName = `${first} ${last}`;
  if (candidateName.toLowerCase() === graduated.name.trim().toLowerCase()) {
    first = firstList[(seed + 3) % firstList.length];
    last = last2;
    candidateName = `${first} ${last}`;
  }

  // Similar potential (±2 around graduated player's potential), starting as young university freshman
  const potVariance = (seed % 5) - 2; // -2..+2
  const potential = Math.max(68, Math.min(95, graduated.potential + potVariance));
  const ovr = Math.max(58, Math.min(potential - 6, Math.round(potential - (12 + (seed % 7)))));
  const age = 18 + (seed % 2);
  const attrs = generatePlayerAttributes('futbol7', graduated.position, ovr, seed);
  const dorsal = 1 + (seed % 39);

  return {
    id: `dtp-regen-${nextYear}-${graduated.id}-${index}`,
    name: candidateName,
    teamId: 'FREE_AGENT',
    disciplineGroup: graduated.disciplineGroup,
    position: graduated.position,
    dorsal,
    age,
    career: graduated.career,
    facultad: graduated.facultad,
    ovr,
    potential,
    attributes: attrs,
    recentRatings: [],
    marketValue: Math.max(30_000, Math.round((ovr * 1_900 + Math.max(0, potential - ovr) * 1_400) / 5_000) * 5_000),
    salary: Math.max(12_000, Math.round((ovr * 320) / 2_500) * 2_500),
    contractYearsLeft: 1,
    role: 'Promesa',
    morale: 78,
    fitness: 95,
    sharpness: 65,
    yellowCardsSeason: 0,
    suspendedMatchesRemaining: 0,
    isSeleccionadoUfro: false,
    isExternal: false,
    transferListed: false,
    wantToLeave: false,
    injuredDaysRemaining: 0,
    yearsToGraduate: Math.max(4, 24 - age),
    assignedRole: getDefaultRoleForPlayer({ position: graduated.position, attributes: attrs }),
    scoutedLevel: 0,
    training: { focus: 'NINGUNO', weeksRemaining: 0, totalWeeks: 0 },
    stats: {
      pj: 0,
      goalsOrPoints: 0,
      assistsOrRebounds: 0,
      blocksOrAces: 0,
      cleanSheets: 0,
      ratingSum: 0,
      minutesPlayed: 0,
    },
  };
}

/**
 * Initializes the parallel Filial B (3rd Division) reserve standings for 1st & 2nd Division clubs.
 */
export function buildInitialReserveLeague(clubs: DtClub[]): DtReserveLeagueRow[] {
  const eligible = clubs.filter((c) => c.divisionLevel === 1 || c.divisionLevel === 2);
  return eligible.map((c) => ({
    clubId: c.id,
    clubName: `${c.nombre} B`,
    sigla: `${c.sigla}B`,
    parentDivision: c.divisionLevel as 1 | 2,
    pj: 0,
    pg: 0,
    pe: 0,
    pp: 0,
    gf: 0,
    gc: 0,
    pts: 0,
  }));
}

/**
 * Advances the parallel Filial B reserve competition (1 round) for 1st/2nd Division clubs,
 * and progresses youth players in 3rd Division clubs in training-only mode.
 */
export function advanceReserveLeagueAndAcademy(params: {
  state: DtCareerState;
  roundLabel: string;
}): {
  reserveLeagueRows: DtReserveLeagueRow[];
  reserveLeagueMatches: DtReserveMatchRecord[];
  youthAcademy: DtYouthProspect[];
} {
  const { state, roundLabel } = params;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const competesInReserve = Boolean(userClub && (userClub.divisionLevel === 1 || userClub.divisionLevel === 2));

  let rows: DtReserveLeagueRow[] =
    state.reserveLeagueRows && state.reserveLeagueRows.length > 0
      ? state.reserveLeagueRows.map((r) => ({ ...r }))
      : buildInitialReserveLeague(state.clubs);

  const nextMatches: DtReserveMatchRecord[] = [...(state.reserveLeagueMatches ?? [])];
  const scoutStars = getStaffStars(state, 'OJEADOR');
  let userWon = false;
  let userDrew = false;
  const userScorerNames: string[] = [];

  if (rows.length >= 2) {
    // Deterministic round pairing across eligible Filial B squads
    const seed = hashStr(`${state.seasonYear}-${state.currentDateISO}-${roundLabel}`);
    const shuffled = [...rows].sort(
      (a, b) => hashStr(`${seed}-${a.clubId}`) - hashStr(`${seed}-${b.clubId}`)
    );
    const byId = new Map(rows.map((r) => [r.clubId, r]));

    for (let i = 0; i + 1 < shuffled.length; i += 2) {
      const home = byId.get(shuffled[i].clubId)!;
      const away = byId.get(shuffled[i + 1].clubId)!;
      const mSeed = hashStr(`${seed}-${home.clubId}-${away.clubId}`);
      const hBonus = home.parentDivision === 1 ? 0.45 : 0;
      const aBonus = away.parentDivision === 1 ? 0.45 : 0;
      const hGoals = Math.max(0, Math.min(5, Math.round(((mSeed % 4) + hBonus) * 0.85)));
      const aGoals = Math.max(0, Math.min(5, Math.round((((mSeed >> 3) % 4) + aBonus) * 0.8)));

      home.pj += 1;
      away.pj += 1;
      home.gf += hGoals;
      home.gc += aGoals;
      away.gf += aGoals;
      away.gc += hGoals;
      if (hGoals > aGoals) {
        home.pg += 1;
        home.pts += 3;
        away.pp += 1;
      } else if (aGoals > hGoals) {
        away.pg += 1;
        away.pts += 3;
        home.pp += 1;
      } else {
        home.pe += 1;
        away.pe += 1;
        home.pts += 1;
        away.pts += 1;
      }

      const involvesUser = home.clubId === state.userClubId || away.clubId === state.userClubId;
      if (involvesUser && competesInReserve) {
        const userGoals = home.clubId === state.userClubId ? hGoals : aGoals;
        const oppGoals = home.clubId === state.userClubId ? aGoals : hGoals;
        userWon = userGoals > oppGoals;
        userDrew = userGoals === oppGoals;
        const academyPool = (state.youthAcademy ?? []).filter((y) => y.position !== 'Arquero');
        for (let g = 0; g < userGoals && academyPool.length > 0; g += 1) {
          userScorerNames.push(academyPool[(mSeed + g) % academyPool.length].name);
        }
        nextMatches.unshift({
          id: `res-${state.seasonYear}-${state.currentDateISO}-${home.clubId}-${away.clubId}`,
          dateISO: state.currentDateISO,
          roundLabel,
          homeClubId: home.clubId,
          awayClubId: away.clubId,
          homeScore: hGoals,
          awayScore: aGoals,
          userScorerNames: userScorerNames.length > 0 ? userScorerNames : undefined,
        });
      }
    }

    rows = Array.from(byId.values()).sort(
      (a, b) => b.pts - a.pts || b.gf - b.gc - (a.gf - a.gc) || b.gf - a.gf
    );
  }

  // Update youth prospect stats & growth (competitive Filial B vs training-only 3rd Div)
  const nextYouth = (state.youthAcademy ?? []).map((y, idx) => {
    const scoredCount = userScorerNames.filter((n) => n === y.name).length;
    const baseGain = competesInReserve
      ? 24 + scoutStars * 4 + (userWon ? 12 : userDrew ? 6 : 0) + scoredCount * 8
      : 16 + scoutStars * 3;
    const rawProgress = (y.trainingProgress ?? 0) + baseGain;
    const ovrBump = rawProgress >= 100 && y.trueOvr < y.truePotential ? 1 : 0;
    const nextTrueOvr = Math.min(y.truePotential, y.trueOvr + ovrBump);
    const nextSpread = Math.max(0, y.ovrMax - y.trueOvr);
    const prevStats = y.reserveStats ?? { pj: 0, goals: 0, assists: 0, avgRating: 6.4 };
    const nextPj = competesInReserve ? prevStats.pj + 1 : prevStats.pj;
    const matchRating = competesInReserve
      ? Math.min(9.2, Math.max(5.8, 6.4 + scoredCount * 0.8 + (userWon ? 0.5 : 0) + (idx % 3) * 0.15))
      : prevStats.avgRating;
    const nextAvg =
      nextPj > 0
        ? Math.round(((prevStats.avgRating * prevStats.pj + matchRating) / nextPj) * 10) / 10
        : prevStats.avgRating;

    return {
      ...y,
      competingInReserve: competesInReserve,
      trueOvr: nextTrueOvr,
      ovrMin: Math.max(40, nextTrueOvr - nextSpread),
      ovrMax: Math.min(96, nextTrueOvr + nextSpread),
      trainingProgress: rawProgress % 100,
      reserveStats: {
        pj: nextPj,
        goals: prevStats.goals + scoredCount,
        assists: prevStats.assists + (competesInReserve && idx % 3 === 1 ? 1 : 0),
        avgRating: nextAvg,
      },
      attributes: (() => {
        const baseAttrs =
          y.attributes ??
          generatePlayerAttributes('futbol7', y.position, nextTrueOvr, hashStr(y.id));
        if (ovrBump <= 0) return baseAttrs;
        return {
          pace: Math.min(95, baseAttrs.pace + 1),
          shooting: Math.min(95, baseAttrs.shooting + 1),
          passing: Math.min(95, baseAttrs.passing + 1),
          dribbling: Math.min(95, baseAttrs.dribbling + 1),
          defending: Math.min(95, baseAttrs.defending + 1),
          physical: Math.min(95, baseAttrs.physical + 1),
        };
      })(),
    };
  });

  return {
    reserveLeagueRows: rows,
    reserveLeagueMatches: nextMatches.slice(0, 20),
    youthAcademy: nextYouth,
  };
}

/**
 * Generates an incoming loan request chat thread from a young or low-minute squad player
 * asking to leave on loan for regular playing time.
 */
export function maybeGenerateLoanRequestThread(state: DtCareerState): DtChatThread | null {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;
  const userPlayedMatches = state.matches.filter((m) => m.isUserMatch && m.played).length;
  if (userPlayedMatches < 2) return null;

  // Avoid spamming duplicate active loan requests
  const hasOpenLoanReq = state.threads.some(
    (t) => Boolean(t.loanRequestClubId) && !t.resolved
  );
  if (hasOpenLoanReq) return null;

  const starterSet = new Set(userClub.tactics.starterIds);
  const candidates = state.players.filter(
    (p) =>
      p.teamId === userClub.id &&
      !p.loanedToClubId &&
      !starterSet.has(p.id) &&
      p.age <= 22 &&
      p.stats.pj <= Math.max(1, Math.floor(userPlayedMatches / 3)) &&
      !state.threads.some((t) => t.relatedPlayerId === p.id && Boolean(t.loanRequestClubId))
  );
  if (candidates.length === 0) return null;

  const destClubs = state.clubs.filter(
    (c) =>
      c.id !== userClub.id &&
      (c.divisionLevel >= userClub.divisionLevel || c.strengthOvr <= userClub.strengthOvr - 2)
  );
  if (destClubs.length === 0) return null;

  const seed = hashStr(`loan-req-${state.seasonYear}-${state.currentDateISO}-${userClub.id}`);
  if (seed % 3 !== 0) return null;

  const player = candidates[seed % candidates.length];
  const dest = destClubs[(seed >> 3) % destClubs.length];
  const divLabel =
    dest.disciplineId === 'f7-m' ? 'Fútbol 7 Mujeres' : `${dest.divisionLevel}ª División`;

  return {
    id: `thr-loan-req-${player.id}-${state.seasonYear}`,
    senderRole: 'JUGADOR',
    senderName: `${player.name} (${player.position} · ${player.age} años)`,
    subject: 'Solicitud de cesión para buscar minutos',
    relatedPlayerId: player.id,
    loanRequestClubId: dest.id,
    loanRequestSeasons: 1,
    unread: true,
    resolved: false,
    messages: [
      {
        id: `m-lr-${player.id}-${state.currentDateISO}`,
        sender: 'THEM',
        dateISO: state.currentDateISO,
        text: `Profe, quiero seguir creciendo y necesito minutos reales en cancha. ${dest.nombre} (${divLabel}) me quiere a préstamo por 1 temporada y promete darme rodaje. ¿Me autoriza salir cedido y volver más maduro?`,
      },
    ],
    replyOptions: [
      {
        id: 'approve-loan',
        label: `Aprobar cesión a ${dest.sigla}`,
        tone: 'accept-offer',
        previewText: `Perfecto, ve a sumar minutos a ${dest.nombre} y vuelve más fuerte el próximo año.`,
        effectHint: 'Sale cedido 1 año (+crecimiento)',
      },
      {
        id: 'deny-loan-minutes',
        label: 'Rechazar y prometer minutos',
        tone: 'keep',
        previewText: 'Te necesito en el plantel este semestre. Tendrás tu oportunidad muy pronto.',
        effectHint: 'Se queda · requiere minutos',
      },
      {
        id: 'deny-loan-firm',
        label: 'Rechazar con firmeza',
        tone: 'firm',
        previewText: 'No saldrás cedido ahora. Sigue entrenando para ganarte el puesto.',
        effectHint: '-10 moral',
      },
    ],
  };
}
