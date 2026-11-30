import type { Match, Player, Team } from '../../types/tournament';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type ClubExpectations,
  type DtCalendarEvent,
  type DtCareerState,
  type DtChatThread,
  type DtClub,
  type DtDisciplineGroup,
  type DtJobOffer,
  type DtManagerProfile,
  type DtMatch,
  type DtNewsPost,
  type DtPendingTransfer,
  type DtPlayer,
  type DtPlayerRole,
  type DtSeasonSummary,
  type DtStandingsRow,
  type DtTrainingFocus,
} from './types';
import {
  buildDefaultTactics,
  buildDisciplineUniverse,
  generateFreshmanPlayer,
  getCareerYearsTotal,
  getClubAverageOvr,
  validateSquadAddition,
} from './clubValuation';
import {
  buildInitialNewsFeed,
  buildInitialThreads,
  buildPostMatchNews,
} from './narrativeEngine';
import { quickSimMatch, type LiveMatchSimState } from './matchSimEngine';

const SPANISH_DAYS = [
  'DOMINGO',
  'LUNES',
  'MARTES',
  'MIÉRCOLES',
  'JUEVES',
  'VIERNES',
  'SÁBADO',
];

const SPANISH_MONTHS = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
];

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || 2027, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function toISODate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toISODate(d);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO).getTime();
  const b = parseISODate(toISO).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function formatCareerDateSpanish(iso: string): string {
  const d = parseISODate(iso);
  const dayName = SPANISH_DAYS[d.getUTCDay()];
  const dayNum = d.getUTCDate();
  const monthName = SPANISH_MONTHS[d.getUTCMonth()];
  return `${dayName}, ${dayNum} DE ${monthName}`;
}

/**
 * Generates a balanced Tiered Swiss-style league schedule:
 * Splits clubs into 3 tiers by strength and guarantees every club plays
 * 6 matches (2 vs Tier 1, 2 vs Tier 2, 2 vs Tier 3) in Semester 1 (Mar–Jul).
 * For Básquetbol 3x3 Damas, builds a clean round-robin league phase.
 */
export function generateTieredLeagueFixtures(params: {
  clubs: DtClub[];
  seasonYear: number;
  disciplineGroup: DtDisciplineGroup;
  userClubId: string;
}): DtMatch[] {
  const { clubs, seasonYear, disciplineGroup, userClubId } = params;
  const matches: DtMatch[] = [];
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];

  const divisions: Array<1 | 2 | 3> = meta.hasDivisions ? [1, 2, 3] : [1];
  const baseDates = [
    `${seasonYear}-03-14`,
    `${seasonYear}-04-04`,
    `${seasonYear}-04-25`,
    `${seasonYear}-05-16`,
    `${seasonYear}-06-06`,
    `${seasonYear}-06-27`,
  ];

  for (const div of divisions) {
    const divClubs = clubs
      .filter((c) => c.divisionLevel === div)
      .sort((a, b) => b.strengthOvr - a.strengthOvr);
    if (divClubs.length < 2) continue;

    if (disciplineGroup === 'basquet-3x3-m') {
      // Round-robin (up to 6 rounds)
      const list = [...divClubs];
      if (list.length % 2 !== 0) {
        // bye handled by skipping self
      }
      const rounds = Math.min(6, Math.max(3, list.length - 1));
      const n = list.length;
      const padded = n % 2 === 0 ? list : [...list, null];
      const total = padded.length;

      for (let r = 0; r < rounds; r += 1) {
        const dateISO = baseDates[r % baseDates.length];
        for (let i = 0; i < total / 2; i += 1) {
          const a = padded[i];
          const b = padded[total - 1 - i];
          if (!a || !b) continue;
          const home = (r + i) % 2 === 0 ? a : b;
          const away = (r + i) % 2 === 0 ? b : a;
          matches.push({
            id: `m-${seasonYear}-d${div}-r${r + 1}-${home.id}-${away.id}`,
            seasonYear,
            dateISO,
            time: `${14 + (i % 5)}:00`,
            competition: 'LIGA',
            roundLabel: `Fecha ${r + 1} · Liga 3x3`,
            divisionLevel: div,
            homeClubId: home.id,
            awayClubId: away.id,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: 85 + ((i * 37 + r * 19) % 140),
            highlights: [],
            isUserMatch: home.id === userClubId || away.id === userClubId,
          });
        }
        // Rotate all except index 0
        const last = padded.pop()!;
        padded.splice(1, 0, last);
      }
      continue;
    }

    // Partition into 3 tiers (Tier 1 top third, Tier 2 mid third, Tier 3 bottom third)
    const n = divClubs.length;
    const t1End = Math.max(1, Math.ceil(n / 3));
    const t2End = Math.max(t1End + 1, Math.ceil((2 * n) / 3));
    const tierOf = new Map<string, 1 | 2 | 3>();
    divClubs.forEach((c, idx) => {
      tierOf.set(c.id, idx < t1End ? 1 : idx < t2End ? 2 : 3);
    });

    // Track per-club opponents & tier counts to ensure 2x T1, 2x T2, 2x T3 (=6 matches)
    const playedPairs = new Set<string>();
    const tierCount = new Map<string, Record<1 | 2 | 3, number>>();
    const totalCount = new Map<string, number>();
    for (const c of divClubs) {
      tierCount.set(c.id, { 1: 0, 2: 0, 3: 0 });
      totalCount.set(c.id, 0);
    }

    const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

    for (let r = 0; r < 6; r += 1) {
      const dateISO = baseDates[r];
      const usedThisRound = new Set<string>();
      const roundOrder = [...divClubs].sort((a, b) => {
        // Prioritize user club first so user always gets clean 2xT1, 2xT2, 2xT3
        if (a.id === userClubId) return -1;
        if (b.id === userClubId) return 1;
        return (totalCount.get(a.id) ?? 0) - (totalCount.get(b.id) ?? 0);
      });

      // Desired opponent tier for this round rotates across tiers: [1, 2, 3, 1, 2, 3]
      const preferredTier = ((r % 3) + 1) as 1 | 2 | 3;

      for (let i = 0; i < roundOrder.length; i += 1) {
        const clubA = roundOrder[i];
        if (usedThisRound.has(clubA.id)) continue;
        if ((totalCount.get(clubA.id) ?? 0) >= 6) continue;

        const aTiers = tierCount.get(clubA.id)!;
        const aOwnTier = tierOf.get(clubA.id)!;

        // Find best available opponent prioritizing needed tier (<2) and not yet played
        const candidates = roundOrder.filter(
          (clubB) =>
            clubB.id !== clubA.id &&
            !usedThisRound.has(clubB.id) &&
            (totalCount.get(clubB.id) ?? 0) < 6
        );
        if (candidates.length === 0) continue;

        candidates.sort((b1, b2) => {
          const scoreCandidate = (b: DtClub) => {
            const bTier = tierOf.get(b.id)!;
            const bTiers = tierCount.get(b.id)!;
            let s = 0;
            if (!playedPairs.has(pairKey(clubA.id, b.id))) s += 100;
            if (aTiers[bTier] < 2) s += 50;
            if (bTiers[aOwnTier] < 2) s += 40;
            if (bTier === preferredTier) s += 20;
            return s;
          };
          return scoreCandidate(b2) - scoreCandidate(b1);
        });

        const clubB = candidates[0];
        usedThisRound.add(clubA.id);
        usedThisRound.add(clubB.id);
        playedPairs.add(pairKey(clubA.id, clubB.id));
        aTiers[tierOf.get(clubB.id)!] += 1;
        tierCount.get(clubB.id)![aOwnTier] += 1;
        totalCount.set(clubA.id, (totalCount.get(clubA.id) ?? 0) + 1);
        totalCount.set(clubB.id, (totalCount.get(clubB.id) ?? 0) + 1);

        const home = (r + i) % 2 === 0 ? clubA : clubB;
        const away = (r + i) % 2 === 0 ? clubB : clubA;

        matches.push({
          id: `m-${seasonYear}-d${div}-r${r + 1}-${home.id}-${away.id}`,
          seasonYear,
          dateISO,
          time: `${12 + ((i + r) % 7)}:30`,
          competition: 'LIGA',
          roundLabel: `Fecha ${r + 1} · Fase Liga`,
          divisionLevel: div,
          homeClubId: home.id,
          awayClubId: away.id,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 120 + ((i * 43 + r * 29) % 260),
          highlights: [],
          isUserMatch: home.id === userClubId || away.id === userClubId,
        });
      }
    }
  }

  return matches;
}

export function generateCopaFacultadMatches(params: {
  clubs: DtClub[];
  userClub: DtClub;
  seasonYear: number;
}): DtMatch[] {
  const { clubs, userClub, seasonYear } = params;
  const sameFaculty = clubs.filter(
    (c) => c.facultad === userClub.facultad && c.id !== userClub.id
  );
  const pool = [userClub, ...sameFaculty.slice(0, 3)];
  if (pool.length < 2) {
    // fallback: take closest club if faculty has only 1 team
    const fallback = clubs.find((c) => c.id !== userClub.id);
    if (fallback) pool.push(fallback);
  }
  if (pool.length < 2) return [];

  const semiDate = `${seasonYear}-05-05`;
  const matches: DtMatch[] = [
    {
      id: `m-${seasonYear}-cf-sf1-${pool[0].id}-${pool[1].id}`,
      seasonYear,
      dateISO: semiDate,
      time: '18:00',
      competition: 'COPA_FACULTAD',
      roundLabel: `Copa de Facultad · Semifinal`,
      homeClubId: pool[0].id,
      awayClubId: pool[1].id,
      played: false,
      homeScore: 0,
      awayScore: 0,
      periodScores: [],
      attendance: 210,
      highlights: [],
      isUserMatch: pool[0].id === userClub.id || pool[1].id === userClub.id,
    },
  ];
  if (pool.length >= 4) {
    matches.push({
      id: `m-${seasonYear}-cf-sf2-${pool[2].id}-${pool[3].id}`,
      seasonYear,
      dateISO: semiDate,
      time: '19:30',
      competition: 'COPA_FACULTAD',
      roundLabel: `Copa de Facultad · Semifinal`,
      homeClubId: pool[2].id,
      awayClubId: pool[3].id,
      played: false,
      homeScore: 0,
      awayScore: 0,
      periodScores: [],
      attendance: 180,
      highlights: [],
      isUserMatch: false,
    });
  }
  return matches;
}

export function buildSeasonCalendarEvents(
  seasonYear: number,
  matches: DtMatch[],
  userClubId: string,
  clubs: DtClub[]
): DtCalendarEvent[] {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const events: DtCalendarEvent[] = [
    {
      id: `ev-fenaude-clas-${seasonYear}`,
      dateISO: `${seasonYear}-04-15`,
      title: 'Selección UFRO · Clasificatorio FENAUDE',
      type: 'UFRO_SELECTION',
      detail: 'Participación oficial de seleccionados UFRO en fase clasificatoria regional.',
    },
    {
      id: `ev-ldes-liga-${seasonYear}`,
      dateISO: `${seasonYear}-05-28`,
      title: 'Selección UFRO · Fase de Liga LDES',
      type: 'UFRO_SELECTION',
      detail: 'Fecha oficial de la Liga Deportiva de Educación Superior.',
    },
    {
      id: `ev-tw-open-${seasonYear}`,
      dateISO: `${seasonYear}-07-20`,
      title: 'Apertura Ventana de Traspasos (1 semana)',
      type: 'TRANSFER_WINDOW',
      detail: 'Llegan los fichajes pactados y puedes inscribir refuerzos inmediatos antes de Playoffs.',
    },
    {
      id: `ev-tw-close-${seasonYear}`,
      dateISO: `${seasonYear}-07-27`,
      title: 'Cierre Ventana de Traspasos',
      type: 'TRANSFER_WINDOW',
      detail: 'Último día para reforzar planteles de cara al segundo semestre.',
    },
    {
      id: `ev-ldes-final-${seasonYear}`,
      dateISO: `${seasonYear}-09-12`,
      title: 'Selección UFRO · Final LDES',
      type: 'UFRO_SELECTION',
      detail: 'Definición de la Liga Deportiva de Educación Superior con presencia UFRO.',
    },
    {
      id: `ev-univerciudad-${seasonYear}`,
      dateISO: `${seasonYear}-10-08`,
      title: 'Selección UFRO · Torneo Univerciudad',
      type: 'UFRO_SELECTION',
      detail: 'Clásico universitario regional en Temuco.',
    },
    {
      id: `ev-fenaude-nac-${seasonYear}`,
      dateISO: `${seasonYear}-11-05`,
      title: 'Selección UFRO · Nacional FENAUDE',
      type: 'UFRO_SELECTION',
      detail: 'Campeonato Nacional Universitario con los mejores planteles del país.',
    },
    {
      id: `ev-season-end-${seasonYear}`,
      dateISO: `${seasonYear}-11-26`,
      title: 'Cierre de Temporada y Evaluación Directiva',
      type: 'SEASON_END',
      detail: 'Balance anual, ascensos/descensos, egresos universitarios y ofertas de clubes.',
    },
  ];

  for (const m of matches) {
    if (!m.isUserMatch) continue;
    const home = clubMap.get(m.homeClubId);
    const away = clubMap.get(m.awayClubId);
    events.push({
      id: `ev-m-${m.id}`,
      dateISO: m.dateISO,
      title: `${home?.sigla ?? 'LOC'} vs ${away?.sigla ?? 'VIS'} · ${m.roundLabel}`,
      type: m.competition === 'COPA_FACULTAD' || m.competition === 'INTERFACULTAD' ? 'CUP' : 'MATCH',
      detail: `${home?.nombre ?? ''} vs ${away?.nombre ?? ''} (${m.time})`,
      matchId: m.id,
    });
  }

  return events.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
}

export function computeStandings(
  clubs: DtClub[],
  matches: DtMatch[],
  divisionLevel: 1 | 2 | 3
): DtStandingsRow[] {
  const divClubs = clubs.filter((c) => c.divisionLevel === divisionLevel);
  const map = new Map<string, DtStandingsRow>();
  for (const c of divClubs) {
    map.set(c.id, {
      clubId: c.id,
      clubName: c.nombre,
      sigla: c.sigla,
      divisionLevel: c.divisionLevel,
      pj: 0,
      pg: 0,
      pe: 0,
      pp: 0,
      gf: 0,
      gc: 0,
      dg: 0,
      pts: 0,
      form: [],
    });
  }

  const leagueMatches = matches
    .filter(
      (m) =>
        m.played &&
        m.competition === 'LIGA' &&
        (m.divisionLevel ?? 1) === divisionLevel
    )
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO));

  for (const m of leagueMatches) {
    const home = map.get(m.homeClubId);
    const away = map.get(m.awayClubId);
    if (!home || !away) continue;

    home.pj += 1;
    away.pj += 1;
    home.gf += m.homeScore;
    home.gc += m.awayScore;
    away.gf += m.awayScore;
    away.gc += m.homeScore;

    if (m.homeScore > m.awayScore) {
      home.pg += 1;
      home.pts += 3;
      home.form.push('G');
      away.pp += 1;
      away.form.push('P');
    } else if (m.awayScore > m.homeScore) {
      away.pg += 1;
      away.pts += 3;
      away.form.push('G');
      home.pp += 1;
      home.form.push('P');
    } else {
      home.pe += 1;
      away.pe += 1;
      home.pts += 1;
      away.pts += 1;
      home.form.push('E');
      away.form.push('E');
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    dg: r.gf - r.gc,
    form: r.form.slice(-5),
  }));

  rows.sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.dg !== a.dg) return b.dg - a.dg;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.clubName.localeCompare(b.clubName);
  });

  return rows;
}

export function createNewCareerState(params: {
  managerName: string;
  gender: DtManagerProfile['gender'];
  career: string;
  facultad: string;
  disciplineGroup: DtDisciplineGroup;
  clubs: DtClub[];
  players: DtPlayer[];
  selectedClubId: string;
  customBudget?: number;
  customExpectations?: ClubExpectations;
}): DtCareerState {
  const {
    managerName,
    gender,
    career,
    facultad,
    disciplineGroup,
    selectedClubId,
    customBudget,
    customExpectations,
  } = params;

  const seasonYear = 2027;
  const startDateISO = `${seasonYear}-03-08`;
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];

  const clubs = params.clubs.map((c) => {
    if (c.id !== selectedClubId) return c;
    const budget = customBudget !== undefined ? Math.max(0, customBudget) : c.budget;
    const expectations = customExpectations ?? c.expectations;
    return {
      ...c,
      budget,
      initialBudget: budget,
      expectations,
    };
  });

  const userClub = clubs.find((c) => c.id === selectedClubId) ?? clubs[0];
  const userSquad = params.players.filter((p) => p.teamId === userClub.id);

  const manager: DtManagerProfile = {
    name: managerName.trim() || 'DT UFRO',
    gender,
    career,
    facultad,
    careerYearsTotal: getCareerYearsTotal(career),
    currentYearIndex: 1,
    postgradoUsed: false,
    reputation: 52,
    seasonsCompleted: 0,
    totalWins: 0,
    totalDraws: 0,
    totalLosses: 0,
    titles: [],
    clubsManaged: [userClub.nombre],
    coachedPlayersHistory: userSquad.slice(0, 6).map((p) => ({
      id: p.id,
      name: p.name,
      position: p.position,
      ovr: p.ovr,
      dorsal: p.dorsal,
      clubName: userClub.nombre,
      goalsOrPoints: 0,
    })),
  };

  const leagueMatches = generateTieredLeagueFixtures({
    clubs,
    seasonYear,
    disciplineGroup,
    userClubId: userClub.id,
  });
  const copaMatches = generateCopaFacultadMatches({
    clubs,
    userClub,
    seasonYear,
  });
  const matches = [...leagueMatches, ...copaMatches].sort((a, b) =>
    a.dateISO.localeCompare(b.dateISO)
  );

  const threads = buildInitialThreads(manager, userClub, userSquad, startDateISO);
  const newsFeed = buildInitialNewsFeed(manager, userClub, clubs, startDateISO);
  const calendarEvents = buildSeasonCalendarEvents(seasonYear, matches, userClub.id, clubs);

  return {
    id: `dt-career-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    version: 1,
    phase: 'signing',
    activeTab: 'central',
    disciplineGroup,
    seasonYear,
    currentDateISO: startDateISO,
    transferWindowStartISO: `${seasonYear}-07-20`,
    transferWindowEndISO: `${seasonYear}-07-27`,
    manager,
    userClubId: userClub.id,
    clubs,
    players: params.players,
    matches,
    threads,
    newsFeed,
    pendingTransfers: [],
    calendarEvents,
    settings: {
      primaryColor: userClub.primaryColor,
      fanClubName: userClub.fanClubName,
      periodDurationSeconds: meta.defaultPeriodSeconds,
    },
    activeMatchId: null,
    seasonStage: 'SEMESTRE_1',
    seasonSummary: null,
    farewellMatchId: null,
    farewellMatchPlayed: false,
    savedToLeaderboard: false,
  };
}

export function getNextUserMatch(state: DtCareerState): DtMatch | null {
  const upcoming = state.matches
    .filter((m) => m.isUserMatch && !m.played && m.dateISO >= state.currentDateISO)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  return upcoming[0] ?? null;
}

export function isInTransferWindow(state: DtCareerState): boolean {
  return (
    state.currentDateISO >= state.transferWindowStartISO &&
    state.currentDateISO <= state.transferWindowEndISO
  );
}

function getClubStarters(club: DtClub, players: DtPlayer[], count: number): DtPlayer[] {
  const squad = players.filter(
    (p) => p.teamId === club.id && p.injuredDaysRemaining === 0
  );
  const starters: DtPlayer[] = [];
  for (const id of club.tactics.starterIds) {
    const found = squad.find((p) => p.id === id);
    if (found && starters.length < count) starters.push(found);
  }
  const rest = squad
    .filter((p) => !starters.some((s) => s.id === p.id))
    .sort((a, b) => b.ovr - a.ovr);
  for (const p of rest) {
    if (starters.length >= count) break;
    starters.push(p);
  }
  if (starters.length < count) {
    const anySquad = players.filter((p) => p.teamId === club.id);
    for (const p of anySquad) {
      if (starters.length >= count) break;
      if (!starters.some((s) => s.id === p.id)) starters.push(p);
    }
  }
  return starters;
}

export function applyMatchResultToState(
  state: DtCareerState,
  matchId: string,
  simResult: LiveMatchSimState
): DtCareerState {
  const match = state.matches.find((m) => m.id === matchId);
  if (!match || match.played) return state;

  const homeClub = state.clubs.find((c) => c.id === match.homeClubId);
  const awayClub = state.clubs.find((c) => c.id === match.awayClubId);
  if (!homeClub || !awayClub) return state;

  const bestEntity = [...simResult.entities].sort((a, b) => b.rating - a.rating)[0];
  const updatedMatch: DtMatch = {
    ...match,
    played: true,
    homeScore: simResult.homeScore,
    awayScore: simResult.awayScore,
    periodScores: simResult.periodScores,
    highlights: simResult.highlights,
    mvpPlayerName: bestEntity?.name,
  };

  const entityMap = new Map(simResult.entities.map((e) => [e.playerId, e]));
  const nextPlayers = state.players.map((p) => {
    const ent = entityMap.get(p.id);
    if (!ent) return p;
    const conceded = ent.side === 'home' ? simResult.awayScore : simResult.homeScore;
    return {
      ...p,
      fitness: Math.max(40, Math.round(ent.fitness)),
      stats: {
        pj: p.stats.pj + 1,
        goalsOrPoints: p.stats.goalsOrPoints + ent.goalsOrPoints,
        assistsOrRebounds: p.stats.assistsOrRebounds + ent.assistsOrRebounds,
        blocksOrAces: p.stats.blocksOrAces + ent.blocksOrAces,
        cleanSheets: p.stats.cleanSheets + (conceded === 0 ? 1 : 0),
        ratingSum: Number((p.stats.ratingSum + ent.rating).toFixed(2)),
        minutesPlayed: p.stats.minutesPlayed + 40,
      },
    };
  });

  let nextMatches = state.matches.map((m) => (m.id === matchId ? updatedMatch : m));
  let nextClubs = [...state.clubs];
  let nextManager = { ...state.manager };
  let nextThreads = [...state.threads];
  let nextNews = [...state.newsFeed];
  let copaFacultadChampionId = state.copaFacultadChampionId;
  let farewellMatchPlayed = state.farewellMatchPlayed;

  // Update manager record & satisfaction if user match
  if (match.isUserMatch && match.competition !== 'DESPEDIDA') {
    const isHome = match.homeClubId === state.userClubId;
    const own = isHome ? updatedMatch.homeScore : updatedMatch.awayScore;
    const opp = isHome ? updatedMatch.awayScore : updatedMatch.homeScore;
    const won = own > opp;
    const draw = own === opp;

    nextManager = {
      ...nextManager,
      totalWins: nextManager.totalWins + (won ? 1 : 0),
      totalDraws: nextManager.totalDraws + (draw ? 1 : 0),
      totalLosses: nextManager.totalLosses + (!won && !draw ? 1 : 0),
      reputation: Math.max(
        10,
        Math.min(100, nextManager.reputation + (won ? 2 : draw ? 0 : -1))
      ),
    };

    // Update coached players snapshot for Farewell Match
    const userSquadNow = nextPlayers.filter((p) => p.teamId === state.userClubId);
    const userClubNow = nextClubs.find((c) => c.id === state.userClubId);
    const mergedHistory = new Map(
      nextManager.coachedPlayersHistory.map((h) => [h.id, h])
    );
    for (const p of userSquadNow) {
      mergedHistory.set(p.id, {
        id: p.id,
        name: p.name,
        position: p.position,
        ovr: p.ovr,
        dorsal: p.dorsal,
        clubName: userClubNow?.nombre ?? 'UFRO',
        goalsOrPoints: p.stats.goalsOrPoints,
      });
    }
    nextManager.coachedPlayersHistory = Array.from(mergedHistory.values())
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 18);

    const userClub = nextClubs.find((c) => c.id === state.userClubId);
    if (userClub) {
      const expFactor = 1 + userClub.expectations.sporting * 0.25;
      const fanFactor = 1 + userClub.expectations.fans * 0.25;
      const boardDelta = won ? 5 : draw ? 0 : Math.round(-5 * expFactor);
      const fanDelta = won ? 6 : draw ? -1 : Math.round(-5 * fanFactor);
      const prizeMoney = won ? 25_000 : draw ? 10_000 : 0;

      nextClubs = nextClubs.map((c) =>
        c.id === userClub.id
          ? {
              ...c,
              budget: c.budget + prizeMoney,
              boardSatisfaction: Math.max(5, Math.min(100, c.boardSatisfaction + boardDelta)),
              fanSatisfaction: Math.max(5, Math.min(100, c.fanSatisfaction + fanDelta)),
            }
          : c
      );

      // Dynamic post-match news
      const pmNews = buildPostMatchNews(updatedMatch, homeClub, awayClub, state.userClubId);
      nextNews = [...pmNews, ...nextNews].slice(0, 32);

      // Post-match interactive notifications (Barra angry on loss, or benched player asking minutes)
      if (!won && !draw && Math.random() < 0.55) {
        const fanFav = userSquadNow.sort((a, b) => b.ovr - a.ovr)[0];
        nextThreads.unshift({
          id: `thr-barra-${match.id}`,
          senderRole: 'BARRA',
          senderName: `Jefe de ${userClub.fanClubName}`,
          subject: 'La hinchada exige reacción inmediata',
          unread: true,
          resolved: false,
          messages: [
            {
              id: `m-b-${match.id}`,
              sender: 'THEM',
              dateISO: state.currentDateISO,
              text: `Profe, hoy no nos gustó nada el resultado. La galería se rompió la garganta igual, pero para el próximo partido exigimos actitud y que ${fanFav?.name ?? 'nuestras figuras'} lideren desde el arranque.`,
            },
          ],
          replyOptions: [
            {
              id: 'barra-calm',
              label: 'Agradecer el aguante y prometer entrega',
              tone: 'friendly',
              previewText:
                'Valoro muchísimo el apoyo de la barra. Vamos a trabajar fuerte esta semana para darles una alegría.',
            },
            {
              id: 'barra-firm',
              label: 'Mantener postura profesional',
              tone: 'firm',
              previewText:
                'Entiendo la frustración, pero las decisiones técnicas y alineaciones las defino yo en el entrenamiento.',
            },
            {
              id: 'barra-angry',
              label: 'Responder molesto a la presión',
              tone: 'angry',
              previewText:
                'Nadie desde la tribuna me va a armar el equipo. Si quieren dirigir, saquen el curso.',
            },
          ],
        });
      }

      // Small chance of an injury notification from Cuerpo Médico
      if (Math.random() < 0.18 && userSquadNow.length > 0) {
        const unlucky = userSquadNow[Math.floor(Math.random() * userSquadNow.length)];
        const daysOut = 7 + Math.floor(Math.random() * 14);
        const idxP = nextPlayers.findIndex((p) => p.id === unlucky.id);
        if (idxP >= 0) {
          nextPlayers[idxP] = {
            ...nextPlayers[idxP],
            injuredDaysRemaining: daysOut,
            fitness: 45,
          };
          nextThreads.unshift({
            id: `thr-med-${match.id}-${unlucky.id}`,
            senderRole: 'MEDICO',
            senderName: 'Cuerpo Médico · Kinesiología UFRO',
            subject: `Parte médico: ${unlucky.name}`,
            relatedPlayerId: unlucky.id,
            unread: true,
            resolved: true,
            messages: [
              {
                id: `m-med-${match.id}`,
                sender: 'THEM',
                dateISO: state.currentDateISO,
                text: `Hola profe: tras el partido evaluamos a ${unlucky.name}. Presenta una sobrecarga muscular y estará aproximadamente ${daysOut} días de baja.`,
              },
            ],
          });
        }
      }

      // Check trophy award for Copa de Facultad Final / Playoffs Final / Final Four / Interfacultad
      if (won) {
        if (match.competition === 'COPA_FACULTAD' && match.roundLabel.includes('Final')) {
          copaFacultadChampionId = state.userClubId;
          nextManager.titles = [
            ...nextManager.titles,
            {
              id: `tr-cf-${state.seasonYear}`,
              seasonYear: state.seasonYear,
              title: `Campeón Copa de Facultad ${state.seasonYear}`,
              clubName: userClub.nombre,
              competition: 'Copa de Facultad',
            },
          ];
        } else if (
          (match.competition === 'PLAYOFFS' || match.competition === 'FINAL_FOUR') &&
          match.roundLabel.includes('Final')
        ) {
          nextManager.titles = [
            ...nextManager.titles,
            {
              id: `tr-po-${state.seasonYear}`,
              seasonYear: state.seasonYear,
              title: `Campeón Intercarreras ${state.seasonYear}`,
              clubName: userClub.nombre,
              competition: 'Intercarreras UFRO',
            },
          ];
        } else if (
          match.competition === 'INTERFACULTAD' &&
          match.roundLabel.includes('Vuelta')
        ) {
          nextManager.titles = [
            ...nextManager.titles,
            {
              id: `tr-if-${state.seasonYear}`,
              seasonYear: state.seasonYear,
              title: `Campeón Interfacultad ${state.seasonYear}`,
              clubName: userClub.nombre,
              competition: 'Interfacultad UFRO',
            },
          ];
        }
      }
    }
  }

  if (match.competition === 'DESPEDIDA') {
    farewellMatchPlayed = true;
  }

  // Advance Copa de Facultad Final if user won Semifinal
  if (
    match.competition === 'COPA_FACULTAD' &&
    match.roundLabel.includes('Semifinal') &&
    match.isUserMatch
  ) {
    const isHome = match.homeClubId === state.userClubId;
    const userWonSemi = isHome
      ? updatedMatch.homeScore >= updatedMatch.awayScore
      : updatedMatch.awayScore >= updatedMatch.homeScore;
    if (userWonSemi) {
      const otherSf = nextMatches.find(
        (m) =>
          m.competition === 'COPA_FACULTAD' &&
          m.roundLabel.includes('Semifinal') &&
          m.id !== match.id
      );
      const rivalClub =
        otherSf && otherSf.played
          ? otherSf.homeScore >= otherSf.awayScore
            ? otherSf.homeClubId
            : otherSf.awayClubId
          : state.clubs.find(
              (c) => c.id !== state.userClubId && c.facultad === homeClub.facultad
            )?.id ??
            state.clubs.find((c) => c.id !== state.userClubId)?.id;

      if (rivalClub && !nextMatches.some((m) => m.id === `m-${state.seasonYear}-cf-final`)) {
        nextMatches.push({
          id: `m-${state.seasonYear}-cf-final`,
          seasonYear: state.seasonYear,
          dateISO: `${state.seasonYear}-06-18`,
          time: '19:00',
          competition: 'COPA_FACULTAD',
          roundLabel: 'Copa de Facultad · Final',
          homeClubId: state.userClubId,
          awayClubId: rivalClub,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 390,
          highlights: [],
          isUserMatch: true,
        });
      }
    }
  }

  // Advance Playoffs bracket rounds when user wins
  if (match.competition === 'PLAYOFFS' && match.isUserMatch) {
    const isHome = match.homeClubId === state.userClubId;
    const userWon = isHome
      ? updatedMatch.homeScore >= updatedMatch.awayScore
      : updatedMatch.awayScore >= updatedMatch.homeScore;

    if (userWon) {
      const userClub = nextClubs.find((c) => c.id === state.userClubId);
      const div = userClub?.divisionLevel ?? 1;
      const standings = computeStandings(nextClubs, nextMatches, div);
      const pickRival = (seedIdx: number) =>
        standings.find((s, idx) => idx >= seedIdx && s.clubId !== state.userClubId)?.clubId ??
        standings.find((s) => s.clubId !== state.userClubId)?.clubId;

      if (match.roundLabel.includes('Repechaje')) {
        const rival = pickRival(0);
        if (rival) {
          nextMatches.push({
            id: `m-${state.seasonYear}-po-qf`,
            seasonYear: state.seasonYear,
            dateISO: `${state.seasonYear}-09-05`,
            time: '17:00',
            competition: 'PLAYOFFS',
            roundLabel: 'Playoffs · Cuartos de Final',
            divisionLevel: div,
            homeClubId: state.userClubId,
            awayClubId: rival,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: 320,
            highlights: [],
            isUserMatch: true,
          });
        }
      } else if (match.roundLabel.includes('Cuartos')) {
        const rival = pickRival(1);
        if (rival) {
          nextMatches.push({
            id: `m-${state.seasonYear}-po-sf`,
            seasonYear: state.seasonYear,
            dateISO: `${state.seasonYear}-10-03`,
            time: '18:00',
            competition: 'PLAYOFFS',
            roundLabel: 'Playoffs · Semifinal',
            divisionLevel: div,
            homeClubId: state.userClubId,
            awayClubId: rival,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: 460,
            highlights: [],
            isUserMatch: true,
          });
        }
      } else if (match.roundLabel.includes('Semifinal')) {
        const rival = pickRival(0);
        if (rival) {
          nextMatches.push({
            id: `m-${state.seasonYear}-po-final`,
            seasonYear: state.seasonYear,
            dateISO: `${state.seasonYear}-11-14`,
            time: '19:30',
            competition: 'PLAYOFFS',
            roundLabel: 'Playoffs · Gran Final',
            divisionLevel: div,
            homeClubId: state.userClubId,
            awayClubId: rival,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: 780,
            highlights: [],
            isUserMatch: true,
          });
        }
      }
    }
  }

  // Advance Final Four (Básquetbol 3x3)
  if (
    match.competition === 'FINAL_FOUR' &&
    match.roundLabel.includes('Semifinal') &&
    match.isUserMatch
  ) {
    const isHome = match.homeClubId === state.userClubId;
    const userWon = isHome
      ? updatedMatch.homeScore >= updatedMatch.awayScore
      : updatedMatch.awayScore >= updatedMatch.homeScore;
    if (userWon) {
      const rival = nextClubs.find((c) => c.id !== state.userClubId)?.id;
      if (rival) {
        nextMatches.push({
          id: `m-${state.seasonYear}-ff-final`,
          seasonYear: state.seasonYear,
          dateISO: `${state.seasonYear}-10-25`,
          time: '18:30',
          competition: 'FINAL_FOUR',
          roundLabel: 'Final Four 3x3 · Gran Final',
          divisionLevel: 1,
          homeClubId: state.userClubId,
          awayClubId: rival,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 360,
          highlights: [],
          isUserMatch: true,
        });
      }
    }
  }

  nextMatches.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const calendarEvents = buildSeasonCalendarEvents(
    state.seasonYear,
    nextMatches,
    state.userClubId,
    nextClubs
  );

  return {
    ...state,
    clubs: nextClubs,
    players: nextPlayers,
    matches: nextMatches,
    manager: nextManager,
    threads: nextThreads.slice(0, 40),
    newsFeed: nextNews,
    calendarEvents,
    copaFacultadChampionId,
    farewellMatchPlayed,
    activeMatchId: null,
  };
}

function scheduleSecondSemesterForUser(state: DtCareerState): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const standings = computeStandings(state.clubs, state.matches, userClub.divisionLevel);
  const rank = standings.findIndex((r) => r.clubId === userClub.id) + 1;
  const totalInDiv = standings.length;
  const nextMatches = [...state.matches];
  const news = [...state.newsFeed];

  if (state.disciplineGroup === 'basquet-3x3-m') {
    if (rank > 0 && rank <= 4 && totalInDiv >= 2) {
      const opp =
        standings[Math.max(0, Math.min(3, 4 - rank))]?.clubId ??
        standings.find((s) => s.clubId !== userClub.id)?.clubId;
      if (opp && opp !== userClub.id) {
        nextMatches.push({
          id: `m-${state.seasonYear}-ff-sf`,
          seasonYear: state.seasonYear,
          dateISO: `${state.seasonYear}-09-18`,
          time: '17:30',
          competition: 'FINAL_FOUR',
          roundLabel: 'Final Four 3x3 · Semifinal',
          divisionLevel: 1,
          homeClubId: userClub.id,
          awayClubId: opp,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 260,
          highlights: [],
          isUserMatch: true,
        });
      }
    }
  } else {
    // Playoffs: Top 4 bye to Quarterfinals; 5th-12th play Wildcard; bottom plays Liguilla
    if (rank >= 1 && rank <= 4) {
      const opp =
        standings[Math.min(standings.length - 1, 7)]?.clubId ??
        standings.find((s) => s.clubId !== userClub.id)?.clubId;
      if (opp) {
        nextMatches.push({
          id: `m-${state.seasonYear}-po-qf`,
          seasonYear: state.seasonYear,
          dateISO: `${state.seasonYear}-09-05`,
          time: '17:30',
          competition: 'PLAYOFFS',
          roundLabel: 'Playoffs · Cuartos de Final (Clasificado Top 4)',
          divisionLevel: userClub.divisionLevel,
          homeClubId: userClub.id,
          awayClubId: opp,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 350,
          highlights: [],
          isUserMatch: true,
        });
      }
    } else if (rank >= 5 && rank <= Math.min(12, totalInDiv)) {
      const oppIdx = Math.min(standings.length - 1, Math.max(4, 16 - rank));
      const opp =
        standings[oppIdx]?.clubId !== userClub.id
          ? standings[oppIdx]?.clubId
          : standings.find((s) => s.clubId !== userClub.id)?.clubId;
      if (opp) {
        nextMatches.push({
          id: `m-${state.seasonYear}-po-wc`,
          seasonYear: state.seasonYear,
          dateISO: `${state.seasonYear}-08-15`,
          time: '16:00',
          competition: 'PLAYOFFS',
          roundLabel: 'Playoffs · Repechaje (5° al 12°)',
          divisionLevel: userClub.divisionLevel,
          homeClubId: userClub.id,
          awayClubId: opp,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 290,
          highlights: [],
          isUserMatch: true,
        });
      }
    } else if (meta.hasDivisions && totalInDiv >= 4) {
      // Liguilla de Descenso / Ascenso
      const otherDiv = userClub.divisionLevel < 3 ? ((userClub.divisionLevel + 1) as 2 | 3) : 2;
      const otherStandings = computeStandings(state.clubs, state.matches, otherDiv);
      const liguillaRivals = otherStandings.slice(1, 4).map((r) => r.clubId);
      const fallbackRivals = standings
        .slice(-3)
        .map((r) => r.clubId)
        .filter((id) => id !== userClub.id);
      const rivals = (liguillaRivals.length >= 2 ? liguillaRivals : fallbackRivals).slice(0, 3);
      const ligDates = [
        `${state.seasonYear}-08-22`,
        `${state.seasonYear}-09-19`,
        `${state.seasonYear}-10-17`,
      ];
      rivals.forEach((rid, idx) => {
        nextMatches.push({
          id: `m-${state.seasonYear}-lig-${idx + 1}`,
          seasonYear: state.seasonYear,
          dateISO: ligDates[idx],
          time: '15:00',
          competition: 'LIGUILLA',
          roundLabel: `Liguilla Ascenso/Descenso · Fecha ${idx + 1}`,
          divisionLevel: userClub.divisionLevel,
          homeClubId: idx % 2 === 0 ? userClub.id : rid,
          awayClubId: idx % 2 === 0 ? rid : userClub.id,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 240,
          highlights: [],
          isUserMatch: true,
        });
      });
    }
  }

  // If user won Copa de Facultad, schedule two-legged Interfacultad
  if (state.copaFacultadChampionId === userClub.id) {
    const rivalFacClub =
      state.clubs.find((c) => c.facultad !== userClub.facultad && c.divisionLevel === 1) ??
      state.clubs.find((c) => c.id !== userClub.id);
    if (rivalFacClub) {
      nextMatches.push(
        {
          id: `m-${state.seasonYear}-if-ida`,
          seasonYear: state.seasonYear,
          dateISO: `${state.seasonYear}-09-26`,
          time: '18:00',
          competition: 'INTERFACULTAD',
          roundLabel: 'Interfacultad · Ida',
          homeClubId: userClub.id,
          awayClubId: rivalFacClub.id,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 330,
          highlights: [],
          isUserMatch: true,
        },
        {
          id: `m-${state.seasonYear}-if-vuelta`,
          seasonYear: state.seasonYear,
          dateISO: `${state.seasonYear}-10-10`,
          time: '18:00',
          competition: 'INTERFACULTAD',
          roundLabel: 'Interfacultad · Vuelta',
          homeClubId: rivalFacClub.id,
          awayClubId: userClub.id,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 370,
          highlights: [],
          isUserMatch: true,
        }
      );
    }
  }

  news.unshift({
    id: `news-s2-${state.seasonYear}`,
    type: 'NOTICIA',
    handle: '@notintercarreras',
    authorLabel: 'NotiIntercarreras · Oficial',
    title: `Arranca el Segundo Semestre ${state.seasonYear}: Playoffs y Liguilla`,
    body: `${userClub.nombre} cerró la Fase Liga en el puesto #${rank || 1}. ¡Se definen los títulos y la permanencia en el campus!`,
    dateISO: state.currentDateISO,
    likes: 218,
    commentsCount: 38,
    tag: 'PLAYOFFS',
  });

  nextMatches.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  return {
    ...state,
    seasonStage: 'SEMESTRE_2',
    matches: nextMatches,
    newsFeed: news.slice(0, 32),
    calendarEvents: buildSeasonCalendarEvents(
      state.seasonYear,
      nextMatches,
      state.userClubId,
      state.clubs
    ),
  };
}

function executeDueTransfers(state: DtCareerState): DtCareerState {
  const due = state.pendingTransfers.filter(
    (t) => !t.completed && t.joinsOnDateISO <= state.currentDateISO
  );
  if (due.length === 0) return state;

  let nextPlayers = [...state.players];
  let nextClubs = [...state.clubs];
  const nextNews = [...state.newsFeed];
  const nextThreads = [...state.threads];

  const completedIds = new Set<string>();
  for (const tr of due) {
    completedIds.add(tr.id);
    const targetClub = nextClubs.find((c) => c.id === tr.toClubId);
    const existingDorsals = new Set(
      nextPlayers.filter((p) => p.teamId === tr.toClubId).map((p) => p.dorsal)
    );
    nextPlayers = nextPlayers.map((p) => {
      if (p.id !== tr.playerId) return p;
      let dorsal = p.dorsal;
      while (existingDorsals.has(dorsal)) dorsal = (dorsal % 99) + 1;
      return {
        ...p,
        teamId: tr.toClubId,
        dorsal,
        salary: tr.salary,
        role: tr.role,
        contractYearsLeft: 2,
        isExternal: targetClub ? p.career !== targetClub.carrera : p.isExternal,
        transferListed: false,
        wantToLeave: false,
        morale: 84,
      };
    });

    // Update target & origin club benches/starters cleanly
    nextClubs = nextClubs.map((c) => {
      if (c.id === tr.fromClubId) {
        return {
          ...c,
          tactics: {
            ...c.tactics,
            starterIds: c.tactics.starterIds.filter((id) => id !== tr.playerId),
            benchIds: c.tactics.benchIds.filter((id) => id !== tr.playerId),
          },
        };
      }
      if (c.id === tr.toClubId) {
        const alreadyIn =
          c.tactics.starterIds.includes(tr.playerId) ||
          c.tactics.benchIds.includes(tr.playerId);
        return {
          ...c,
          tactics: {
            ...c.tactics,
            benchIds: alreadyIn ? c.tactics.benchIds : [...c.tactics.benchIds, tr.playerId],
          },
        };
      }
      return c;
    });

    nextNews.unshift({
      id: `news-tr-${tr.id}`,
      type: 'INSTAGRAM',
      handle: '@notintercarreras',
      authorLabel: 'Mercado de Pases UFRO',
      title: `¡OFICIAL! ${tr.playerName} ya entrena en ${tr.toClubName}`,
      body: `Con la apertura de la ventana de traspasos, ${tr.playerName} se suma oficialmente al plantel de ${tr.toClubName} proveniente de ${tr.fromClubName}.`,
      dateISO: state.currentDateISO,
      likes: 164,
      commentsCount: 27,
      tag: 'FICHAJE',
    });

    if (tr.toClubId === state.userClubId) {
      nextThreads.unshift({
        id: `thr-tr-arr-${tr.id}`,
        senderRole: 'DIRECTIVA',
        senderName: 'Directiva del Club',
        subject: `Incorporación oficial: ${tr.playerName}`,
        unread: true,
        resolved: true,
        messages: [
          {
            id: `m-tra-${tr.id}`,
            sender: 'THEM',
            dateISO: state.currentDateISO,
            text: `${tr.playerName} ya quedó habilitado en planilla y está disponible en tu Plantilla y Táctica.`,
          },
        ],
      });
    }
  }

  return {
    ...state,
    clubs: nextClubs,
    players: nextPlayers,
    pendingTransfers: state.pendingTransfers.map((t) =>
      completedIds.has(t.id) ? { ...t, completed: true } : t
    ),
    newsFeed: nextNews.slice(0, 32),
    threads: nextThreads.slice(0, 40),
  };
}

function buildSeasonEndSummary(state: DtCareerState): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const standings = computeStandings(state.clubs, state.matches, userClub.divisionLevel);
  const leaguePosition = Math.max(1, standings.findIndex((r) => r.clubId === userClub.id) + 1);
  const playoffsChampion = state.manager.titles.some(
    (t) => t.seasonYear === state.seasonYear && t.competition === 'Intercarreras UFRO'
  );
  const copaFacultadWon = state.copaFacultadChampionId === userClub.id;
  const promoted = meta.hasDivisions && userClub.divisionLevel > 1 && (playoffsChampion || leaguePosition <= 2);
  const relegated = meta.hasDivisions && userClub.divisionLevel < 3 && leaguePosition === standings.length;

  const isFinalUniversityYear =
    state.manager.currentYearIndex >= state.manager.careerYearsTotal;

  let boardVerdict: DtSeasonSummary['boardVerdict'] = 'RENOVADO';
  let verdictMessage = `La directiva de ${userClub.nombre} aprueba tu gestión (${userClub.boardSatisfaction}% satisfacción) y te ofrece renovar para la temporada ${state.seasonYear + 1}.`;

  if (isFinalUniversityYear) {
    boardVerdict = 'FIN_CARRERA';
    verdictMessage = `Has completado los años de tu carrera universitaria (${state.manager.career}). Puedes cursar un Postgrado (+2 años) o cerrar tu ciclo con un Partido de Despedida.`;
  } else if (userClub.boardSatisfaction < 38 || relegated) {
    boardVerdict = 'DESPEDIDO';
    verdictMessage = `Tras una campaña difícil en ${userClub.nombre}, la directiva decidió finalizar tu contrato. Otros clubes del campeonato siguen de cerca tu perfil.`;
  }

  // Generate job offers from other clubs based on reputation
  const jobOffers: DtJobOffer[] = state.clubs
    .filter((c) => c.id !== userClub.id)
    .sort((a, b) => Math.abs(b.strengthOvr - state.manager.reputation) - Math.abs(a.strengthOvr - state.manager.reputation))
    .slice(0, 3)
    .map((c) => ({
      id: `job-${state.seasonYear}-${c.id}`,
      clubId: c.id,
      clubName: c.nombre,
      divisionLevel: c.divisionLevel,
      budget: c.budget,
      message: `Buscamos un proyecto serio para ${state.seasonYear + 1}. Tu trabajo en el campus nos convenció.`,
    }));

  const summary: DtSeasonSummary = {
    seasonYear: state.seasonYear,
    clubName: userClub.nombre,
    divisionLevel: userClub.divisionLevel,
    leaguePosition,
    copaFacultadWon,
    playoffsChampion,
    promoted,
    relegated,
    boardVerdict,
    verdictMessage,
    jobOffers,
  };

  return {
    ...state,
    seasonStage: 'FIN_TEMPORADA',
    seasonSummary: summary,
    manager: {
      ...state.manager,
      seasonsCompleted: state.manager.seasonsCompleted + 1,
    },
  };
}

export function advanceOneDay(state: DtCareerState, autoSimUserMatch = false): DtCareerState {
  if (state.seasonStage === 'FIN_TEMPORADA') return state;

  const nextDateISO = addDaysISO(state.currentDateISO, 1);
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const dayOfWeek = parseISODate(nextDateISO).getUTCDay();
  const monthNum = parseISODate(nextDateISO).getUTCMonth() + 1;

  // 1. Heal injuries, recover fitness, weekly training & late-semester academic dip
  let nextPlayers = state.players.map((p) => {
    let injuredDaysRemaining = Math.max(0, p.injuredDaysRemaining - 1);
    let fitness = Math.min(100, p.fitness + (injuredDaysRemaining === 0 ? 4 : 1));
    let ovr = p.ovr;
    let position = p.position;
    let training = p.training;

    // Academic load dip on Mondays in June / November
    if (dayOfWeek === 1 && (monthNum === 6 || monthNum === 11)) {
      fitness = Math.max(62, fitness - 4);
    }

    // Weekly training tick on Mondays
    if (dayOfWeek === 1 && training.focus !== 'NINGUNO' && training.weeksRemaining > 0) {
      const rem = training.weeksRemaining - 1;
      if (rem <= 0) {
        if (training.focus === 'CAMBIO_POSICION' && training.targetPosition) {
          position = training.targetPosition;
        } else {
          ovr = Math.min(p.potential, p.ovr + 1);
        }
        training = { focus: 'NINGUNO', weeksRemaining: 0, totalWeeks: 0 };
      } else {
        training = { ...training, weeksRemaining: rem };
      }
    }

    return {
      ...p,
      injuredDaysRemaining,
      fitness,
      ovr,
      position,
      training,
    };
  });

  let nextState: DtCareerState = {
    ...state,
    currentDateISO: nextDateISO,
    players: nextPlayers,
  };

  // 2. Execute any transfers due today
  nextState = executeDueTransfers(nextState);

  // 3. Stage transitions: Transfer Window & Semester 2
  if (
    nextState.seasonStage === 'SEMESTRE_1' &&
    nextDateISO >= nextState.transferWindowStartISO
  ) {
    const twThread: DtChatThread = {
      id: `thr-tw-${nextState.seasonYear}`,
      senderRole: 'COORDINACION',
      senderName: 'Coordinación de Deportes UFRO',
      subject: 'Ventana de Traspasos Abierta (1 semana)',
      unread: true,
      resolved: true,
      messages: [
        {
          id: `m-tw-${nextState.seasonYear}`,
          sender: 'THEM',
          dateISO: nextDateISO,
          text: 'La ventana de traspasos previa a Playoffs está abierta durante 7 días. Los refuerzos acordados ya se integraron y cualquier nuevo fichaje se incorporará de inmediato.',
        },
      ],
    };
    nextState = {
      ...nextState,
      seasonStage: 'VENTANA_TRASPASOS',
      threads: [twThread, ...nextState.threads].slice(0, 40),
    };
  }

  if (
    nextState.seasonStage === 'VENTANA_TRASPASOS' &&
    nextDateISO > nextState.transferWindowEndISO
  ) {
    nextState = scheduleSecondSemesterForUser(nextState);
  }

  // 4. UFRO National Selection events & >4 Seleccionados rule check
  const ufroEv = nextState.calendarEvents.find(
    (e) => e.dateISO === nextDateISO && e.type === 'UFRO_SELECTION'
  );
  if (ufroEv) {
    const userSquad = nextState.players.filter((p) => p.teamId === nextState.userClubId);
    const selected = userSquad.filter((p) => p.isSeleccionadoUfro);
    const newsItem: DtNewsPost = {
      id: `news-ufro-${ufroEv.id}`,
      type: 'NOTICIA',
      handle: '@deportesufro',
      authorLabel: 'Selección UFRO · Oficial',
      title: `${ufroEv.title}: triunfo clave para la universidad`,
      body: `La selección oficial de la UFRO representó a la casa de estudios en ${ufroEv.title}.${selected.length > 0 ? ` Jugadores de tu plantel (${selected.map((s) => s.name).join(', ')}) sumaron minutos internacionales universitarios.` : ''}`,
      dateISO: nextDateISO,
      likes: 274,
      commentsCount: 46,
      tag: 'SELECCIÓN UFRO',
    };
    const nextThreads = [...nextState.threads];

    // If club has 4 selected and a 5th rising player gets called up, trigger the >4 dilemma!
    if (selected.length >= 4) {
      const candidate = userSquad
        .filter((p) => !p.isSeleccionadoUfro)
        .sort((a, b) => b.ovr - a.ovr)[0];
      if (candidate) {
        nextState = {
          ...nextState,
          players: nextState.players.map((p) =>
            p.id === candidate.id
              ? { ...p, isSeleccionadoUfro: true, ufroCallupConflict: true }
              : p
          ),
        };
        nextThreads.unshift({
          id: `thr-ufro-cap-${candidate.id}-${nextDateISO}`,
          senderRole: 'JUGADOR',
          senderName: `${candidate.name} · Citado Selección UFRO`,
          subject: '¡Exceso de 4 Seleccionados UFRO en el plantel!',
          relatedPlayerId: candidate.id,
          unread: true,
          resolved: false,
          messages: [
            {
              id: `m-uc-${candidate.id}`,
              sender: 'THEM',
              dateISO: nextDateISO,
              text: `Profe, Coordinación me acaba de citar a la Selección UFRO para ${ufroEv.title}. Como ya tenemos 4 seleccionados en el equipo, debemos decidir: ¿me pides que rechace la citación para quedarme o me liberas para ir a la selección?`,
            },
          ],
          replyOptions: [
            {
              id: 'ufro-keep',
              label: 'Pedirle que se quede en el club (rechaza citación)',
              tone: 'keep',
              previewText:
                'Te necesitamos en el club este semestre. Te pido que te quedes con nosotros y postergues la citación.',
            },
            {
              id: 'ufro-release',
              label: 'Liberarlo como agente libre para que juegue en la UFRO',
              tone: 'release',
              previewText:
                'Es un orgullo que representes a la UFRO. Te damos la libertad de acción para cumplir el reglamento.',
            },
          ],
        });
      }
    }

    nextState = {
      ...nextState,
      newsFeed: [newsItem, ...nextState.newsFeed].slice(0, 32),
      threads: nextThreads.slice(0, 40),
    };
  }

  // 5. Periodic interactive player minutes concern or rival transfer offer for user's player
  if (dayOfWeek === 3 && Math.random() < 0.24) {
    const userClub = nextState.clubs.find((c) => c.id === nextState.userClubId);
    const userSquad = nextState.players.filter((p) => p.teamId === nextState.userClubId);
    const benchCandidate = userSquad.find(
      (p) =>
        userClub &&
        userClub.tactics.benchIds.includes(p.id) &&
        p.ovr >= 63 &&
        !nextState.threads.some((t) => t.relatedPlayerId === p.id && !t.resolved)
    );
    if (benchCandidate) {
      const minsThread: DtChatThread = {
        id: `thr-mins-${benchCandidate.id}-${nextDateISO}`,
        senderRole: 'JUGADOR',
        senderName: `${benchCandidate.name} (${benchCandidate.position})`,
        subject: 'Quiero hablar sobre mis minutos en cancha',
        relatedPlayerId: benchCandidate.id,
        unread: true,
        resolved: false,
        messages: [
          {
            id: `m-min-${nextDateISO}`,
            sender: 'THEM',
            dateISO: nextDateISO,
            text: `Hola profe, siento que vengo entrenando muy bien pero he tenido pocos minutos en los últimos partidos. ¿Voy a tener una oportunidad pronto?`,
          },
        ],
        replyOptions: [
          {
            id: 'mins-calm',
            label: 'Tranquilizar al jugador (prometer minutos)',
            tone: 'friendly',
            previewText:
              'Tranquilo, valoro tu esfuerzo en los entrenamientos. Muy pronto vas a tener tu oportunidad desde el arranque.',
          },
          {
            id: 'mins-angry',
            label: 'Responder molesto (yo tomo las decisiones)',
            tone: 'angry',
            previewText:
              'Aquí las decisiones técnicas las tomo yo, no los jugadores. Sigue entrenando en silencio si quieres jugar.',
          },
        ],
      };
      nextState = {
        ...nextState,
        threads: [minsThread, ...nextState.threads].slice(0, 40),
      };
    }
  }

  // 6. Simulate all AI matches scheduled for today (and user match only if autoSimUserMatch=true)
  const todayMatches = nextState.matches.filter(
    (m) => !m.played && m.dateISO === nextDateISO
  );
  for (const m of todayMatches) {
    if (m.isUserMatch && !autoSimUserMatch) continue;
    const homeClub = nextState.clubs.find((c) => c.id === m.homeClubId);
    const awayClub = nextState.clubs.find((c) => c.id === m.awayClubId);
    if (!homeClub || !awayClub) continue;
    const sim = quickSimMatch({
      match: m,
      sportType: meta.sportType,
      homeClub,
      awayClub,
      homeStarters: getClubStarters(homeClub, nextState.players, meta.startersCount),
      awayStarters: getClubStarters(awayClub, nextState.players, meta.startersCount),
      allowDraw: m.competition === 'LIGA' || m.competition === 'LIGUILLA',
    });
    nextState = applyMatchResultToState(nextState, m.id, sim);
  }

  // 7. End of season check (Nov 26)
  if (nextDateISO >= `${nextState.seasonYear}-11-26`) {
    nextState = buildSeasonEndSummary(nextState);
  }

  return nextState;
}

export function advanceToNextEvent(state: DtCareerState): DtCareerState {
  let cur = state;
  for (let i = 0; i < 45; i += 1) {
    const matchToday = cur.matches.find(
      (m) => m.isUserMatch && !m.played && m.dateISO === cur.currentDateISO
    );
    if (matchToday) return cur;
    if (cur.seasonStage === 'FIN_TEMPORADA') return cur;

    cur = advanceOneDay(cur, false);

    const nextMatchToday = cur.matches.find(
      (m) => m.isUserMatch && !m.played && m.dateISO === cur.currentDateISO
    );
    if (nextMatchToday || cur.seasonStage === 'FIN_TEMPORADA') return cur;
    if (cur.currentDateISO === cur.transferWindowStartISO) return cur;
  }
  return cur;
}

export function simulateUntilDate(state: DtCareerState, targetDateISO: string): DtCareerState {
  let cur = state;
  const maxDays = Math.min(270, Math.max(0, diffDaysISO(cur.currentDateISO, targetDateISO)));
  for (let i = 0; i < maxDays; i += 1) {
    if (cur.seasonStage === 'FIN_TEMPORADA') break;
    cur = advanceOneDay(cur, true);
  }
  return cur;
}

export function registerTransferDeal(params: {
  state: DtCareerState;
  playerId: string;
  fee: number;
  salary: number;
  role: DtPlayerRole;
}): { state: DtCareerState; error?: string; immediate: boolean } {
  const { state, playerId, fee, salary, role } = params;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const player = state.players.find((p) => p.id === playerId);
  if (!userClub || !player) {
    return { state, error: 'Jugador o club no encontrado.', immediate: false };
  }
  if (fee > userClub.budget) {
    return { state, error: 'Presupuesto insuficiente para cerrar el fichaje.', immediate: false };
  }

  const userSquad = state.players.filter((p) => p.teamId === userClub.id);
  const validation = validateSquadAddition(state.disciplineGroup, userClub, userSquad, player);
  if (!validation.valid) {
    return { state, error: validation.reason, immediate: false };
  }

  const fromClub = state.clubs.find((c) => c.id === player.teamId);
  const immediate = isInTransferWindow(state) || player.teamId === 'FREE_AGENT';
  const joinsOnDateISO = immediate
    ? state.currentDateISO
    : state.currentDateISO < state.transferWindowStartISO
      ? state.transferWindowStartISO
      : `${state.seasonYear + 1}-03-08`;

  const deal: DtPendingTransfer = {
    id: `tr-${Date.now()}-${player.id}`,
    playerId: player.id,
    playerName: player.name,
    fromClubId: player.teamId,
    fromClubName: fromClub?.nombre ?? 'Agente Libre',
    toClubId: userClub.id,
    toClubName: userClub.nombre,
    fee,
    salary,
    role,
    joinsOnDateISO,
    completed: false,
  };

  let nextState: DtCareerState = {
    ...state,
    clubs: state.clubs.map((c) => {
      if (c.id === userClub.id) return { ...c, budget: Math.max(0, c.budget - fee) };
      if (fromClub && c.id === fromClub.id) return { ...c, budget: c.budget + fee };
      return c;
    }),
    pendingTransfers: [...state.pendingTransfers, deal],
  };

  if (immediate) {
    nextState = executeDueTransfers(nextState);
  } else {
    const preTrNews: DtNewsPost = {
      id: `news-pretr-${deal.id}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: 'Mercado Intercarreras',
      title: `Preacuerdo cerrado: ${player.name} llegará a ${userClub.sigla}`,
      body: `${userClub.nombre} cerró el traspaso de ${player.name}. Se incorporará oficialmente al plantel en la ventana de traspasos (${joinsOnDateISO}).`,
      dateISO: state.currentDateISO,
      likes: 142,
      commentsCount: 24,
      tag: 'PREACUERDO',
    };
    nextState = {
      ...nextState,
      newsFeed: [preTrNews, ...nextState.newsFeed].slice(0, 32),
    };
  }

  return { state: nextState, immediate };
}

export function assignPlayerTraining(
  state: DtCareerState,
  playerId: string,
  focus: DtTrainingFocus,
  targetPosition?: string
): DtCareerState {
  const weeks =
    focus === 'NINGUNO'
      ? 0
      : focus === 'CAMBIO_POSICION'
        ? 6
        : focus === 'FISICO'
          ? 3
          : 4;
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            training: {
              focus,
              weeksRemaining: weeks,
              totalWeeks: weeks,
              targetPosition,
            },
          }
        : p
    ),
  };
}

export function startNextSeason(
  state: DtCareerState,
  targetClubId: string,
  enrollPostgrado = false
): DtCareerState {
  const nextYear = state.seasonYear + 1;
  const startDateISO = `${nextYear}-03-08`;
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const isFemale =
    state.disciplineGroup === 'f7-m' ||
    state.disciplineGroup === 'voley-m' ||
    state.disciplineGroup === 'basquet-3x3-m';

  const summary = state.seasonSummary;

  // 1. Apply promotions/relegations if F7 Varones
  let nextClubs = state.clubs.map((c) => {
    let div = c.divisionLevel;
    if (meta.hasDivisions && c.id === state.userClubId && summary) {
      if (summary.promoted && div > 1) div = (div - 1) as 1 | 2 | 3;
      if (summary.relegated && div < 3) div = (div + 1) as 1 | 2 | 3;
    }
    return {
      ...c,
      divisionLevel: div,
      budget: c.budget + (div === 1 ? 120_000 : div === 2 ? 80_000 : 50_000),
      boardSatisfaction: c.id === targetClubId ? 72 : c.boardSatisfaction,
      fanSatisfaction: c.id === targetClubId ? 70 : c.fanSatisfaction,
    };
  });

  // 2. Age players, graduate seniors, convert expired contracts to free agents, add freshmen
  let nextPlayers: DtPlayer[] = [];
  for (const p of state.players) {
    const nextAge = p.age + 1;
    const nextGrad = p.yearsToGraduate - 1;
    if (nextGrad <= 0 || nextAge >= 27) {
      // Graduated from UFRO
      continue;
    }
    const nextContract = Math.max(0, p.contractYearsLeft - 1);
    const nextTeamId = nextContract === 0 ? 'FREE_AGENT' : p.teamId;
    const growth = nextAge <= 21 && p.ovr < p.potential ? 1 : 0;
    nextPlayers.push({
      ...p,
      age: nextAge,
      yearsToGraduate: nextGrad,
      contractYearsLeft: nextContract,
      teamId: nextTeamId,
      ovr: Math.min(92, p.ovr + growth),
      fitness: 92,
      injuredDaysRemaining: 0,
      stats: {
        pj: 0,
        goalsOrPoints: 0,
        assistsOrRebounds: 0,
        blocksOrAces: 0,
        cleanSheets: 0,
        ratingSum: 0,
        minutesPlayed: 0,
      },
    });
  }

  // Replenish clubs with freshmen mechones so every club has a healthy squad
  for (const club of nextClubs) {
    const clubSquad = nextPlayers.filter((p) => p.teamId === club.id);
    const minNeeded = meta.sportType === 'basquetbol3x3' ? 4 : meta.sportType === 'futbol7' ? 11 : 9;
    const usedDorsals = new Set(clubSquad.map((p) => p.dorsal));
    let k = 0;
    while (clubSquad.length + k < minNeeded) {
      const freshman = generateFreshmanPlayer({
        id: `dtp-fr-${nextYear}-${club.id}-${k}`,
        teamId: club.id,
        career: club.carrera,
        facultad: club.facultad,
        sportType: meta.sportType,
        isFemale,
        divisionLevel: club.divisionLevel,
        usedDorsals,
        seedKey: `fr-${nextYear}-${club.id}-${k}`,
      });
      freshman.age = 18;
      freshman.yearsToGraduate = 5;
      nextPlayers.push(freshman);
      k += 1;
    }
  }

  // Rebuild tactics & average OVR for each club
  nextClubs = nextClubs.map((c) => {
    const squad = nextPlayers.filter((p) => p.teamId === c.id);
    return {
      ...c,
      strengthOvr: getClubAverageOvr(nextPlayers, c.id),
      tactics: buildDefaultTactics(squad, meta.sportType),
    };
  });

  const userClub = nextClubs.find((c) => c.id === targetClubId) ?? nextClubs[0];
  const clubsManaged = state.manager.clubsManaged.includes(userClub.nombre)
    ? state.manager.clubsManaged
    : [...state.manager.clubsManaged, userClub.nombre];

  const nextManager: DtManagerProfile = {
    ...state.manager,
    currentYearIndex: state.manager.currentYearIndex + 1,
    careerYearsTotal:
      state.manager.careerYearsTotal + (enrollPostgrado && !state.manager.postgradoUsed ? 2 : 0),
    postgradoUsed: state.manager.postgradoUsed || enrollPostgrado,
    clubsManaged,
  };

  const leagueMatches = generateTieredLeagueFixtures({
    clubs: nextClubs,
    seasonYear: nextYear,
    disciplineGroup: state.disciplineGroup,
    userClubId: userClub.id,
  });
  const copaMatches = generateCopaFacultadMatches({
    clubs: nextClubs,
    userClub,
    seasonYear: nextYear,
  });
  const matches = [...leagueMatches, ...copaMatches].sort((a, b) =>
    a.dateISO.localeCompare(b.dateISO)
  );

  const userSquad = nextPlayers.filter((p) => p.teamId === userClub.id);
  const threads = buildInitialThreads(nextManager, userClub, userSquad, startDateISO);
  const newsFeed = buildInitialNewsFeed(nextManager, userClub, nextClubs, startDateISO);
  const calendarEvents = buildSeasonCalendarEvents(nextYear, matches, userClub.id, nextClubs);

  return {
    ...state,
    phase: 'hub',
    activeTab: 'central',
    seasonYear: nextYear,
    currentDateISO: startDateISO,
    transferWindowStartISO: `${nextYear}-07-20`,
    transferWindowEndISO: `${nextYear}-07-27`,
    manager: nextManager,
    userClubId: userClub.id,
    clubs: nextClubs,
    players: nextPlayers,
    matches,
    threads,
    newsFeed,
    pendingTransfers: [],
    calendarEvents,
    seasonStage: 'SEMESTRE_1',
    copaFacultadChampionId: undefined,
    seasonSummary: null,
  };
}

export function prepareFarewellMatch(state: DtCareerState): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const farewellClubId = `farewell-fc-${state.id}`;
  const farewellClubName = `${state.manager.name} FC`;

  // Compose best players coached across career (or reserves/alumni)
  const history = [...state.manager.coachedPlayersHistory];
  const farewellPlayers: DtPlayer[] = history
    .slice(0, Math.max(meta.startersCount + 2, 9))
    .map((h, idx) => ({
      id: `fw-p-${idx}-${h.id}`,
      teamId: farewellClubId,
      dorsal: h.dorsal || idx + 1,
      position: h.position,
      name: h.name,
      age: 22,
      yearsToGraduate: 1,
      career: state.manager.career,
      facultad: state.manager.facultad,
      isExternal: false,
      isSeleccionadoUfro: idx < 2,
      ovr: Math.min(90, h.ovr + 2),
      potential: 90,
      role: 'Estrella',
      morale: 95,
      fitness: 100,
      contractYearsLeft: 1,
      marketValue: 150_000,
      salary: 40_000,
      transferListed: false,
      wantToLeave: false,
      injuredDaysRemaining: 0,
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
    }));

  // Ensure enough starters
  const usedDorsals = new Set(farewellPlayers.map((p) => p.dorsal));
  while (farewellPlayers.length < meta.startersCount) {
    farewellPlayers.push(
      generateFreshmanPlayer({
        id: `fw-fill-${farewellPlayers.length}`,
        teamId: farewellClubId,
        career: state.manager.career,
        facultad: state.manager.facultad,
        sportType: meta.sportType,
        isFemale:
          state.disciplineGroup === 'f7-m' ||
          state.disciplineGroup === 'voley-m' ||
          state.disciplineGroup === 'basquet-3x3-m',
        divisionLevel: 1,
        usedDorsals,
        seedKey: `fw-${farewellPlayers.length}`,
      })
    );
  }

  const farewellClub: DtClub = {
    id: farewellClubId,
    nombre: farewellClubName,
    sigla: state.manager.name.slice(0, 3).toUpperCase() || 'DTF',
    disciplineId: userClub.disciplineId,
    divisionLevel: 1,
    carrera: state.manager.career,
    facultad: state.manager.facultad,
    budget: 0,
    initialBudget: 0,
    clubValue: 0,
    expectations: { sporting: 2, fans: 4, financial: 0 },
    primaryColor: '#c8ceff',
    fanClubName: `Hinchada de ${state.manager.name}`,
    boardSatisfaction: 100,
    fanSatisfaction: 100,
    strengthOvr: getClubAverageOvr(farewellPlayers, farewellClubId),
    tactics: buildDefaultTactics(farewellPlayers, meta.sportType),
  };

  const farewellMatch: DtMatch = {
    id: `m-farewell-${state.seasonYear}`,
    seasonYear: state.seasonYear,
    dateISO: `${state.seasonYear}-11-29`,
    time: '19:30',
    competition: 'DESPEDIDA',
    roundLabel: 'Partido de Despedida · Homenaje UFRO',
    homeClubId: userClub.id,
    awayClubId: farewellClubId,
    played: false,
    homeScore: 0,
    awayScore: 0,
    periodScores: [],
    attendance: 1150,
    highlights: [],
    isUserMatch: true,
  };

  const clubsWithoutOldFw = state.clubs.filter((c) => c.id !== farewellClubId);
  const playersWithoutOldFw = state.players.filter((p) => p.teamId !== farewellClubId);
  const matchesWithoutOldFw = state.matches.filter((m) => m.id !== farewellMatch.id);

  return {
    ...state,
    phase: 'farewell',
    clubs: [...clubsWithoutOldFw, farewellClub],
    players: [...playersWithoutOldFw, ...farewellPlayers],
    matches: [...matchesWithoutOldFw, farewellMatch],
    farewellMatchId: farewellMatch.id,
    farewellMatchPlayed: false,
  };
}

export { buildDisciplineUniverse };
export type { Team, Player, Match };
