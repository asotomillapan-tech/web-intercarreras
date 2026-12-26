import type { DisciplineId, Match, Player, Team } from '../../types/tournament';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type ClubExpectations,
  type DtCalendarEvent,
  type DtCareerState,
  type DtChatThread,
  type DtClub,
  type DtDisciplineGroup,
  type DtDivisionMovement,
  type DtJobOffer,
  type DtManagerProfile,
  type DtMatch,
  type DtNewsPost,
  type DtPendingTransfer,
  type DtPerformanceClause,
  type DtPlayer,
  type DtPlayerRole,
  type DtSeasonHistoryEntry,
  type DtSeasonSummary,
  type DtStandingsRow,
  type DtTrainingFocus,
} from './types';
import {
  CURRENT_OVR_CALIBRATION_VERSION,
  buildDefaultTactics,
  buildDisciplineUniverse,
  ensurePlayerAttributes,
  formatClp,
  generateFreshmanPlayer,
  generatePlayerAttributes,
  getCareerYearsTotal,
  getClubAverageOvr,
  getDivisionLabel,
  pickRealisticDorsal,
  reconcileClubLineup,
  validateSquadAddition,
} from './clubValuation';
import {
  buildContinuityNewsFeed,
  buildContinuityThreads,
  buildDailyCampusPulsePost,
  buildInitialNewsFeed,
  buildInitialThreads,
  buildPostMatchNews,
} from './narrativeEngine';
import { PRESEASON_PLANS } from './campusHistory';
import {
  buildInitialRichCampusPosts,
  buildRichCampusPulsePosts,
  pushUsedTemplateIds,
} from './socialFeedCatalog';
import {
  MAX_CANTERA_SIZE,
  advanceReserveLeagueAndAcademy,
  buildRegenFreeAgentForGraduate,
  maybeGenerateLoanRequestThread,
  playerToYouthProspect,
} from './transfersAndAcademy';
import {
  getOpeningTransferWindowDates,
  getPreseasonFriendlyDates,
  getUfroRecessPeriods,
  snapToUfroMatchday,
} from './ufroCalendar';
import {
  advanceMonthlyYouthAcademy,
  advanceScoutingOneDay,
  applyPostMatchDisciplineAndSharpness,
  buildDefaultStaff,
  buildInitialYouthAcademy,
  evaluateBoardObjectives,
  getScenarioMeta,
  getStaffStars,
  shouldTriggerSacking,
} from './fc27Features';
import {
  INDIVIDUAL_HALFTIME_TALK_META,
  quickSimMatch,
  type LiveMatchSimState,
} from './matchSimEngine';
import {
  computeSeasonAwards,
  evaluatePerformanceClauses,
  evaluateSponsorProgress,
  generateMechonesTrial,
  maybeGenerateExamEventThread,
  maybeSendGraduationWarningThread,
  recordMatchPairChemistry,
} from './careerExtras';
import {
  WEEKLY_LOAD_META,
  evaluateExpiredPromisesOnDay,
  evaluatePromisesAfterMatch,
  maybeGenerateDynamicCampusEvent,
  maybeGenerateRivalDtPostMatchPost,
  maybeGenerateRivalDtPreMatchPost,
  triggerDeadlineDayEvent,
} from './interactionsEngine';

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

function disciplineIdForDivision(
  group: DtDisciplineGroup,
  divisionLevel: 1 | 2 | 3
): DisciplineId {
  if (group === 'f7-h') {
    return divisionLevel === 1 ? 'f7-h-1' : divisionLevel === 2 ? 'f7-h-2' : 'f7-h-3';
  }
  return DT_DISCIPLINE_GROUP_MAP[group].disciplineIds[0];
}

/**
 * Generates a balanced Tiered Swiss-style league schedule:
 * Splits clubs into 3 tiers by strength and guarantees every club in ALL divisions
 * plays 6 matches (2 vs Tier 1, 2 vs Tier 2, 2 vs Tier 3) in Semester 1 (Mar–Jul).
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
    snapToUfroMatchday(`${seasonYear}-03-15`, 1),
    snapToUfroMatchday(`${seasonYear}-04-05`, 1),
    snapToUfroMatchday(`${seasonYear}-04-26`, 1),
    snapToUfroMatchday(`${seasonYear}-05-17`, 1),
    snapToUfroMatchday(`${seasonYear}-06-07`, 1),
    snapToUfroMatchday(`${seasonYear}-06-28`, 1),
  ];

  for (const div of divisions) {
    const divClubs = clubs
      .filter((c) => c.divisionLevel === div)
      .sort((a, b) => b.strengthOvr - a.strengthOvr);
    if (divClubs.length < 2) continue;

    if (disciplineGroup === 'basquet-3x3-m') {
      const list = [...divClubs];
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
          const isClassic =
            home.rivalClubId === away.id || away.rivalClubId === home.id;
          const baseAtt = 85 + ((i * 37 + r * 19) % 140);
          matches.push({
            id: `m-${seasonYear}-d${div}-r${r + 1}-${home.id}-${away.id}`,
            seasonYear,
            dateISO,
            time: `${14 + (i % 5)}:00`,
            competition: 'LIGA',
            roundLabel: isClassic
              ? `Fecha ${r + 1} · Clásico 3x3`
              : `Fecha ${r + 1} · Liga 3x3`,
            divisionLevel: div,
            homeClubId: home.id,
            awayClubId: away.id,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: isClassic ? Math.round(baseAtt * 1.45) : baseAtt,
            highlights: [],
            isUserMatch: home.id === userClubId || away.id === userClubId,
            isClassic,
          });
        }
        const last = padded.pop()!;
        padded.splice(1, 0, last);
      }
      continue;
    }

    const n = divClubs.length;
    const t1End = Math.max(1, Math.ceil(n / 3));
    const t2End = Math.max(t1End + 1, Math.ceil((2 * n) / 3));
    const tierOf = new Map<string, 1 | 2 | 3>();
    divClubs.forEach((c, idx) => {
      tierOf.set(c.id, idx < t1End ? 1 : idx < t2End ? 2 : 3);
    });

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
        if (a.id === userClubId) return -1;
        if (b.id === userClubId) return 1;
        return (totalCount.get(a.id) ?? 0) - (totalCount.get(b.id) ?? 0);
      });

      const preferredTier = ((r % 3) + 1) as 1 | 2 | 3;

      for (let i = 0; i < roundOrder.length; i += 1) {
        const clubA = roundOrder[i];
        if (usedThisRound.has(clubA.id)) continue;
        if ((totalCount.get(clubA.id) ?? 0) >= 6) continue;

        const aTiers = tierCount.get(clubA.id)!;
        const aOwnTier = tierOf.get(clubA.id)!;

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

        const isClassic =
          home.rivalClubId === away.id || away.rivalClubId === home.id;
        const baseAtt = 120 + ((i * 43 + r * 29) % 260);
        matches.push({
          id: `m-${seasonYear}-d${div}-r${r + 1}-${home.id}-${away.id}`,
          seasonYear,
          dateISO,
          time: `${12 + ((i + r) % 7)}:30`,
          competition: 'LIGA',
          roundLabel: isClassic
            ? `Fecha ${r + 1} · Clásico de Facultad`
            : `Fecha ${r + 1} · Fase Liga`,
          divisionLevel: div,
          homeClubId: home.id,
          awayClubId: away.id,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: isClassic ? Math.round(baseAtt * 1.45) : baseAtt,
          highlights: [],
          isUserMatch: home.id === userClubId || away.id === userClubId,
          isClassic,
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
    const fallback = clubs.find((c) => c.id !== userClub.id);
    if (fallback) pool.push(fallback);
  }
  if (pool.length < 2) return [];

  const semiDate = snapToUfroMatchday(`${seasonYear}-05-05`, 1);
  const matches: DtMatch[] = [
    {
      id: `m-${seasonYear}-cf-sf1-${pool[0].id}-${pool[1].id}`,
      seasonYear,
      dateISO: semiDate,
      time: '18:00',
      competition: 'COPA_FACULTAD',
      roundLabel: 'Copa de Facultad · Semifinal',
      bracketRound: 'SEMIFINAL',
      bracketSlot: 1,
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
      roundLabel: 'Copa de Facultad · Semifinal',
      bracketRound: 'SEMIFINAL',
      bracketSlot: 2,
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
  _userClubId: string,
  clubs: DtClub[]
): DtCalendarEvent[] {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const recessEvents: DtCalendarEvent[] = getUfroRecessPeriods(seasonYear).map((r) => ({
    id: r.id,
    dateISO: r.startISO,
    endDateISO: r.endISO,
    title: r.label,
    type: 'RECESS',
    detail: r.detail,
  }));

  const openingWin = getOpeningTransferWindowDates(seasonYear);
  const events: DtCalendarEvent[] = [
    ...recessEvents,
    {
      id: `ev-tw-pre-open-${seasonYear}`,
      dateISO: openingWin.startISO,
      title: 'Apertura Ventana Inicio de Año (Pretemporada)',
      type: 'TRANSFER_WINDOW',
      detail: 'Mercado abierto durante la pretemporada hasta 1 semana antes del inicio del campeonato intercarreras.',
    },
    {
      id: `ev-tw-pre-close-${seasonYear}`,
      dateISO: openingWin.endISO,
      title: 'Cierre Ventana Inicio de Año',
      type: 'TRANSFER_WINDOW',
      detail: 'Último día para incorporar refuerzos antes de la Fecha 1 (1 semana previa al torneo).',
    },
    {
      id: `ev-fenaude-clas-${seasonYear}`,
      dateISO: snapToUfroMatchday(`${seasonYear}-04-15`, 1),
      title: 'Selección UFRO · Clasificatorio FENAUDE',
      type: 'UFRO_SELECTION',
      detail: 'Participación oficial de seleccionados UFRO en fase clasificatoria regional.',
    },
    {
      id: `ev-ldes-liga-${seasonYear}`,
      dateISO: snapToUfroMatchday(`${seasonYear}-05-28`, 1),
      title: 'Selección UFRO · Fase de Liga LDES',
      type: 'UFRO_SELECTION',
      detail: 'Fecha oficial de la Liga Deportiva de Educación Superior.',
    },
    {
      id: `ev-tw-open-${seasonYear}`,
      dateISO: snapToUfroMatchday(`${seasonYear}-07-20`, 1),
      title: 'Apertura Ventana de Mitad de Año (1 semana)',
      type: 'TRANSFER_WINDOW',
      detail: 'Llegan los fichajes pactados y puedes inscribir refuerzos inmediatos antes de Playoffs.',
    },
    {
      id: `ev-tw-close-${seasonYear}`,
      dateISO: snapToUfroMatchday(`${seasonYear}-07-27`, 1),
      title: 'Cierre Ventana de Mitad de Año',
      type: 'TRANSFER_WINDOW',
      detail: 'Último día para reforzar planteles de cara al segundo semestre.',
    },
    {
      id: `ev-ldes-final-${seasonYear}`,
      dateISO: snapToUfroMatchday(`${seasonYear}-09-12`, 1),
      title: 'Selección UFRO · Final LDES',
      type: 'UFRO_SELECTION',
      detail: 'Definición de la Liga Deportiva de Educación Superior con presencia UFRO.',
    },
    {
      id: `ev-univerciudad-${seasonYear}`,
      dateISO: snapToUfroMatchday(`${seasonYear}-10-08`, 1),
      title: 'Selección UFRO · Torneo Univerciudad',
      type: 'UFRO_SELECTION',
      detail: 'Clásico universitario regional en Temuco.',
    },
    {
      id: `ev-fenaude-nac-${seasonYear}`,
      dateISO: snapToUfroMatchday(`${seasonYear}-11-05`, 1),
      title: 'Selección UFRO · Nacional FENAUDE',
      type: 'UFRO_SELECTION',
      detail: 'Campeonato Nacional Universitario con los mejores planteles del país.',
    },
    {
      id: `ev-toty-gala-${seasonYear}`,
      dateISO: snapToUfroMatchday(`${seasonYear}-11-23`, 1),
      title: `Gala de los TOTY ${seasonYear}`,
      type: 'TOTY_GALA',
      detail: `Ceremonia oficial NOT F.C: revelación del Equipo del Año, MVP, Goleador, Mejor Defensa y Mejor DT ${seasonYear}.`,
    },
    {
      id: `ev-season-end-${seasonYear}`,
      dateISO: snapToUfroMatchday(`${seasonYear}-11-26`, 1),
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
      type:
        m.competition === 'COPA_FACULTAD' || m.competition === 'INTERFACULTAD'
          ? 'CUP'
          : 'MATCH',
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

export function computeLiguillaStandings(
  clubs: DtClub[],
  matches: DtMatch[],
  group: '1-2' | '2-3'
): DtStandingsRow[] {
  const ligMatches = matches.filter(
    (m) => m.competition === 'LIGUILLA' && m.liguillaGroup === group
  );
  const participantIds = new Set<string>();
  for (const m of ligMatches) {
    participantIds.add(m.homeClubId);
    participantIds.add(m.awayClubId);
  }
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const map = new Map<string, DtStandingsRow>();
  for (const id of participantIds) {
    const c = clubMap.get(id);
    if (!c) continue;
    map.set(id, {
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

  for (const m of ligMatches.filter((x) => x.played)) {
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

  return Array.from(map.values())
    .map((r) => ({ ...r, dg: r.gf - r.gc, form: r.form.slice(-5) }))
    .sort((a, b) => {
      if (b.pts !== a.pts) return b.pts - a.pts;
      if (b.dg !== a.dg) return b.dg - a.dg;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.divisionLevel - b.divisionLevel;
    });
}

export function getMatchWinnerId(m: DtMatch): string {
  if (m.homeScore !== m.awayScore) {
    return m.homeScore > m.awayScore ? m.homeClubId : m.awayClubId;
  }
  if (m.penaltyShootout?.winnerSide) {
    return m.penaltyShootout.winnerSide === 'home' ? m.homeClubId : m.awayClubId;
  }
  return m.homeClubId;
}

/**
 * Computes real promotions & relegations across ALL divisions in Fútbol 7 Varones
 * (and champions per division for every discipline).
 */
export function computeDivisionMovements(
  clubs: DtClub[],
  matches: DtMatch[],
  disciplineGroup: DtDisciplineGroup
): {
  movements: DtDivisionMovement[];
  championsByDivision: Array<{ divisionLevel: 1 | 2 | 3; clubName: string }>;
} {
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];
  const divisions: Array<1 | 2 | 3> = meta.hasDivisions ? [1, 2, 3] : [1];
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const championsByDivision: Array<{ divisionLevel: 1 | 2 | 3; clubName: string }> = [];
  const championIdByDiv = new Map<1 | 2 | 3, string>();

  for (const div of divisions) {
    const finalMatch = matches.find(
      (m) =>
        m.played &&
        (m.competition === 'PLAYOFFS' || m.competition === 'FINAL_FOUR') &&
        (m.divisionLevel ?? 1) === div &&
        m.bracketRound === 'FINAL'
    );
    const standings = computeStandings(clubs, matches, div);
    const champId = finalMatch ? getMatchWinnerId(finalMatch) : standings[0]?.clubId;
    if (champId) {
      championIdByDiv.set(div, champId);
      const c = clubMap.get(champId);
      if (c) {
        championsByDivision.push({ divisionLevel: div, clubName: c.nombre });
      }
    }
  }

  if (!meta.hasDivisions) {
    return { movements: [], championsByDivision };
  }

  const movements: DtDivisionMovement[] = [];
  const movedIds = new Set<string>();

  const registerMove = (clubId: string, fromDiv: 1 | 2 | 3, toDiv: 1 | 2 | 3, reason: string) => {
    if (movedIds.has(clubId)) return;
    const c = clubMap.get(clubId);
    if (!c) return;
    movedIds.add(clubId);
    movements.push({
      clubId,
      clubName: c.nombre,
      fromDiv,
      toDiv,
      reason,
    });
  };

  // Direct relegation & champion promotion between 1st & 2nd
  const st1 = computeStandings(clubs, matches, 1);
  const st2 = computeStandings(clubs, matches, 2);
  const st3 = computeStandings(clubs, matches, 3);

  const div1Last = st1[st1.length - 1];
  const div2ChampId = championIdByDiv.get(2) ?? st2[0]?.clubId;
  if (div1Last && div2ChampId) {
    registerMove(div1Last.clubId, 1, 2, 'Descenso directo (último de Primera)');
    registerMove(div2ChampId, 2, 1, 'Ascenso directo (Campeón de Segunda)');
  }

  // Direct relegation & champion promotion between 2nd & 3rd
  const div2Last = [...st2].reverse().find((r) => !movedIds.has(r.clubId));
  const div3ChampId = championIdByDiv.get(3) ?? st3[0]?.clubId;
  if (div2Last && div3ChampId) {
    registerMove(div2Last.clubId, 2, 3, 'Descenso directo (último de Segunda)');
    registerMove(div3ChampId, 3, 2, 'Ascenso directo (Campeón de Tercera)');
  }

  // Liguilla 1-2 balanced swaps
  const lig12 = computeLiguillaStandings(clubs, matches, '1-2').filter(
    (r) => !movedIds.has(r.clubId)
  );
  if (lig12.length >= 2) {
    const half = Math.ceil(lig12.length / 2);
    const promotingFrom2 = lig12.slice(0, half).filter((r) => r.divisionLevel === 2);
    const relegatingFrom1 = lig12.slice(half).filter((r) => r.divisionLevel === 1);
    const swapCount = Math.min(promotingFrom2.length, relegatingFrom1.length);
    for (let i = 0; i < swapCount; i += 1) {
      registerMove(promotingFrom2[i].clubId, 2, 1, 'Ascenso por Liguilla 1ª/2ª');
      registerMove(relegatingFrom1[i].clubId, 1, 2, 'Descenso por Liguilla 1ª/2ª');
    }
  }

  // Liguilla 2-3 balanced swaps
  const lig23 = computeLiguillaStandings(clubs, matches, '2-3').filter(
    (r) => !movedIds.has(r.clubId)
  );
  if (lig23.length >= 2) {
    const half = Math.ceil(lig23.length / 2);
    const promotingFrom3 = lig23.slice(0, half).filter((r) => r.divisionLevel === 3);
    const relegatingFrom2 = lig23.slice(half).filter((r) => r.divisionLevel === 2);
    const swapCount = Math.min(promotingFrom3.length, relegatingFrom2.length);
    for (let i = 0; i < swapCount; i += 1) {
      registerMove(promotingFrom3[i].clubId, 3, 2, 'Ascenso por Liguilla 2ª/3ª');
      registerMove(relegatingFrom2[i].clubId, 2, 3, 'Descenso por Liguilla 2ª/3ª');
    }
  }

  return { movements, championsByDivision };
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
  scenarioId?: DtCareerState['scenarioId'];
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
    scenarioId = 'STANDARD',
  } = params;

  const scenario = getScenarioMeta(scenarioId);
  const seasonYear = 2027;
  const startDateISO = snapToUfroMatchday(`${seasonYear}-03-01`, 1);
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];

  const clubs = params.clubs.map((c) => {
    if (c.id !== selectedClubId) return c;
    const baseBudget = customBudget !== undefined ? Math.max(0, customBudget) : c.budget;
    const budget = Math.round(baseBudget * scenario.budgetMult);
    const expectations = customExpectations ?? c.expectations;
    return {
      ...c,
      budget,
      initialBudget: budget,
      expectations,
      boardSatisfaction: Math.max(28, Math.min(95, c.boardSatisfaction + scenario.boardDelta)),
      fanSatisfaction: Math.max(25, Math.min(95, c.fanSatisfaction + scenario.fanDelta)),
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
  const friendlyDates = getPreseasonFriendlyDates(seasonYear);
  const friendlyRivals = clubs
    .filter((c) => c.id !== userClub.id)
    .slice(0, 3);
  const friendlyMatches: DtMatch[] = friendlyRivals.map((rival, idx) => ({
    id: `m-${seasonYear}-pre-${idx + 1}-${rival.id}`,
    seasonYear,
    dateISO: friendlyDates[idx] ?? snapToUfroMatchday(`${seasonYear}-03-05`, 1),
    time: `${16 + idx}:00`,
    competition: 'AMISTOSO',
    roundLabel: `Amistoso de Pretemporada ${idx + 1}`,
    divisionLevel: userClub.divisionLevel,
    homeClubId: idx % 2 === 0 ? userClub.id : rival.id,
    awayClubId: idx % 2 === 0 ? rival.id : userClub.id,
    played: false,
    homeScore: 0,
    awayScore: 0,
    periodScores: [],
    attendance: 95 + idx * 25,
    highlights: [],
    isUserMatch: true,
  }));
  const matches = [...friendlyMatches, ...leagueMatches, ...copaMatches].sort((a, b) =>
    a.dateISO.localeCompare(b.dateISO)
  );

  const threads = buildInitialThreads(manager, userClub, userSquad, startDateISO);
  const baseNewsFeed = buildInitialNewsFeed(manager, userClub, clubs, startDateISO);
  const richStarterPosts = buildInitialRichCampusPosts({
    manager,
    userClub,
    allClubs: clubs,
    players: params.players,
    startDateISO,
    seasonYear,
  });
  const newsFeed = [
    ...baseNewsFeed.slice(0, 2),
    ...richStarterPosts,
    ...baseNewsFeed.slice(2),
  ].slice(0, 65);
  const calendarEvents = buildSeasonCalendarEvents(seasonYear, matches, userClub.id, clubs);

  const draftState: DtCareerState = {
    id: `dt-career-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    version: 1,
    phase: 'signing',
    activeTab: 'central',
    disciplineGroup,
    seasonYear,
    currentDateISO: startDateISO,
    transferWindowStartISO: `${seasonYear}-07-20`,
    transferWindowEndISO: `${seasonYear}-07-27`,
    openingTransferWindowStartISO: getOpeningTransferWindowDates(seasonYear).startISO,
    openingTransferWindowEndISO: getOpeningTransferWindowDates(seasonYear).endISO,
    dorsalMigrationVersion: 1,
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
      awayColor: userClub.awayColor,
      kitPattern: userClub.kitPattern,
      fanClubName: userClub.fanClubName,
      fanChant: userClub.fanChant ?? `¡Vamos ${userClub.sigla}, deja el alma en la cancha!`,
      stadiumName: userClub.stadiumName ?? 'Complejo Deportivo UFRO',
      periodDurationSeconds: meta.defaultPeriodSeconds ?? 30,
      soundEnabled: true,
      defaultSimSpeed: 1,
    },
    activeMatchId: null,
    seasonStage: 'SEMESTRE_1',
    seasonSummary: null,
    farewellMatchId: null,
    farewellMatchPlayed: false,
    savedToLeaderboard: false,
    fundraisers: {
      lastUsedByType: {},
      totalRaised: 0,
    },
    awardsHistory: [],
    totyGalaPendingYear: null,
    totyGalaCompletedYears: [],
    ovrCalibrationVersion: CURRENT_OVR_CALIBRATION_VERSION,
    activeSponsor: null,
    performanceClauses: [],
    graduationWarningSentYears: [],
    seasonHistory: [],
    careerRecords: {
      totalWins: 0,
      totalDraws: 0,
      totalLosses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      rivalWins: 0,
      rivalDraws: 0,
      rivalLosses: 0,
      clubAllTimeScorers: {},
    },
    scenarioId,
    seasonsAtCurrentClub: 1,
    lastClubChangeDateISO: startDateISO,
    staff: buildDefaultStaff(userClub.divisionLevel),
    boardObjectives: [],
    scoutingAssignments: [],
    scoutedPlayerIds: [],
    shortlistPlayerIds: [],
    youthAcademy: buildInitialYouthAcademy(disciplineGroup, seasonYear, startDateISO, scenario.extraYouthProspects),
    youthLastReportMonth: startDateISO.slice(0, 7),
    midSeasonJobOffers: [],
    jobApplicationCooldowns: {},
    lastJobApplicationResult: null,
    isSacked: false,
    preseasonFriendliesPlayed: 0,
  };

  return {
    ...draftState,
    boardObjectives: evaluateBoardObjectives(draftState),
    mechonesTrial: generateMechonesTrial(draftState),
  };
}

export function getNextUserMatch(state: DtCareerState): DtMatch | null {
  const upcoming = state.matches
    .filter((m) => m.isUserMatch && !m.played && m.dateISO >= state.currentDateISO)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  return upcoming[0] ?? null;
}

export interface ActiveTransferWindowInfo {
  isOpen: boolean;
  kind: 'OPENING' | 'MID_YEAR' | null;
  startISO: string | null;
  endISO: string | null;
  nextOpenISO: string;
}

export function getActiveTransferWindowInfo(state: DtCareerState): ActiveTransferWindowInfo {
  const defaultOpening = getOpeningTransferWindowDates(state.seasonYear);
  const openingStart = state.openingTransferWindowStartISO ?? defaultOpening.startISO;
  const openingEnd = state.openingTransferWindowEndISO ?? defaultOpening.endISO;
  const midStart = state.transferWindowStartISO;
  const midEnd = state.transferWindowEndISO;
  const today = state.currentDateISO;

  if (today >= openingStart && today <= openingEnd) {
    return {
      isOpen: true,
      kind: 'OPENING',
      startISO: openingStart,
      endISO: openingEnd,
      nextOpenISO: midStart,
    };
  }
  if (today >= midStart && today <= midEnd) {
    return {
      isOpen: true,
      kind: 'MID_YEAR',
      startISO: midStart,
      endISO: midEnd,
      nextOpenISO: getOpeningTransferWindowDates(state.seasonYear + 1).startISO,
    };
  }

  const nextOpenISO =
    today < openingStart
      ? openingStart
      : today < midStart
        ? midStart
        : getOpeningTransferWindowDates(state.seasonYear + 1).startISO;

  return {
    isOpen: false,
    kind: null,
    startISO: null,
    endISO: null,
    nextOpenISO,
  };
}

export function isInTransferWindow(state: DtCareerState): boolean {
  return getActiveTransferWindowInfo(state).isOpen;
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

/**
 * Generates realistic incoming transfer offers from AI clubs for user players
 * marked as `transferListed` (driven by player OVR and marketValue).
 */
export function generateIncomingTransferOffer(
  state: DtCareerState,
  rng: () => number = Math.random,
  forceTrigger = false
): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userSquad = state.players.filter((p) => p.teamId === userClub.id);
  // Don't offer to buy if user would fall below minimum playable starters
  if (userSquad.length <= meta.startersCount) return state;

  const pendingPlayerIds = new Set(
    state.pendingTransfers
      .filter((tr) => !tr.completed)
      .flatMap((tr) => (tr.swapPlayerId ? [tr.playerId, tr.swapPlayerId] : [tr.playerId]))
  );

  // Candidates: transfer-listed players without an open offer thread or pending transfer
  const listed = userSquad.filter(
    (p) =>
      p.transferListed &&
      !pendingPlayerIds.has(p.id) &&
      !state.threads.some(
        (t) => t.relatedPlayerId === p.id && t.transferOfferClubId && !t.resolved
      )
  );

  // Also small organic interest for a hot high-OVR star during transfer window
  const hotStar =
    listed.length === 0 && isInTransferWindow(state)
      ? userSquad
          .filter(
            (p) =>
              p.ovr >= 72 &&
              !pendingPlayerIds.has(p.id) &&
              !state.threads.some(
                (t) => t.relatedPlayerId === p.id && t.transferOfferClubId && !t.resolved
              )
          )
          .sort((a, b) => b.ovr - a.ovr)[0]
      : undefined;

  const pool = listed.length > 0 ? listed : hotStar ? [hotStar] : [];
  if (pool.length === 0) return state;

  // Pick a listed player weighted by quality/value ratio
  const scoredPool = pool.map((p) => {
    const qualityScore = Math.max(0.25, (p.ovr - 48) / 35);
    const affordabilityScore = p.marketValue <= 180_000 ? 1.15 : p.marketValue <= 320_000 ? 0.9 : 0.65;
    const windowBoost = isInTransferWindow(state) ? 1.5 : 1.0;
    const dailyProb = Math.min(0.68, 0.28 * qualityScore * affordabilityScore * windowBoost);
    return { player: p, dailyProb };
  });

  const chosenEntry = scoredPool[Math.floor(rng() * scoredPool.length)];
  if (!chosenEntry) return state;
  if (!forceTrigger && rng() > chosenEntry.dailyProb) return state;

  const player = chosenEntry.player;

  // Pick an interested AI club (prefers higher/same division with sufficient budget)
  const potentialBuyers = state.clubs
    .filter((c) => c.id !== userClub.id)
    .map((c) => {
      const buyerSquad = state.players.filter((p) => p.teamId === c.id);
      const room = buyerSquad.length < meta.maxSquadSize;
      const divBonus = c.divisionLevel <= userClub.divisionLevel ? 25 : 8;
      const budgetFit = c.budget >= player.marketValue * 0.6 ? 30 : 5;
      const ovrNeed = player.ovr >= c.strengthOvr - 4 ? 25 : 10;
      return { club: c, weight: room ? divBonus + budgetFit + ovrNeed : 0 };
    })
    .filter((entry) => entry.weight > 0)
    .sort((a, b) => b.weight - a.weight);

  const buyer = potentialBuyers[Math.floor(rng() * Math.min(4, potentialBuyers.length))]?.club;
  if (!buyer) return state;

  // Compute realistic offer fee based on OVR, marketValue, and buyer division
  const mult = 0.86 + rng() * 0.28 + (buyer.divisionLevel < userClub.divisionLevel ? 0.08 : 0);
  const rawFee = Math.max(25_000, Math.round((player.marketValue * mult) / 5_000) * 5_000);
  const offerFee = Math.max(25_000, Math.min(Math.max(buyer.budget, rawFee), rawFee));
  const counterFee = Math.round((offerFee * 1.15) / 5_000) * 5_000;

  const offerThread: DtChatThread = {
    id: `thr-offer-${player.id}-${state.currentDateISO}-${Math.floor(rng() * 999)}`,
    senderRole: 'DIRECTIVA',
    senderName: `Oferta Oficial · ${buyer.sigla}`,
    subject: `Oferta por ${player.name}: ${formatClp(offerFee)}`,
    relatedPlayerId: player.id,
    transferOfferClubId: buyer.id,
    transferOfferFee: offerFee,
    unread: true,
    resolved: false,
    messages: [
      {
        id: `m-off-${Date.now()}-${Math.floor(rng() * 999)}`,
        sender: 'THEM',
        dateISO: state.currentDateISO,
        text: `Hola profe: la directiva de ${buyer.nombre} (${getDivisionLabel(buyer.divisionLevel, meta.hasDivisions)}) envió una oferta formal de ${formatClp(offerFee)} por el pase de ${player.name} (${player.position} · OVR ${player.ovr}, tasado en ${formatClp(player.marketValue)}). ¿Cómo deseas responder?`,
      },
    ],
    replyOptions: [
      {
        id: 'offer-accept',
        label: `Aceptar oferta (${formatClp(offerFee)})`,
        tone: 'accept-offer',
        previewText: `Aceptamos los ${formatClp(offerFee)} por ${player.name}. Agradecemos su entrega y cerramos la operación.`,
      },
      {
        id: 'offer-counter',
        label: `Contraofertar +15% (${formatClp(counterFee)})`,
        tone: 'counter-offer',
        previewText: `Valoramos a ${player.name} por encima de esa cifra. Si suben la propuesta a ${formatClp(counterFee)}, cerramos hoy mismo.`,
      },
      {
        id: 'offer-reject',
        label: 'Rechazar oferta (mantener en el plantel)',
        tone: 'reject-offer',
        previewText: `Gracias por el interés, pero rechazamos la oferta. ${player.name} continúa en ${userClub.nombre}.`,
      },
    ],
  };

  return {
    ...state,
    threads: [offerThread, ...state.threads].slice(0, 45),
  };
}

/**
 * Automatically advances ALL completed knockout rounds across ALL divisions
 * (Repechaje -> Cuartos -> Semifinal -> Gran Final, plus Final Four & Copa de Facultad).
 */
function advanceCompletedPlayoffRounds(state: DtCareerState): DtCareerState {
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const divisions: Array<1 | 2 | 3> = meta.hasDivisions ? [1, 2, 3] : [1];
  const nextMatches = [...state.matches];
  let addedAny = false;

  // 1. Copa de Facultad Semifinal -> Final (works even if AI won both semis)
  const cfSemis = nextMatches.filter(
    (m) => m.competition === 'COPA_FACULTAD' && m.bracketRound === 'SEMIFINAL'
  );
  const cfFinalId = `m-${state.seasonYear}-cf-final`;
  if (
    cfSemis.length >= 1 &&
    cfSemis.every((m) => m.played) &&
    !nextMatches.some((m) => m.id === cfFinalId)
  ) {
    const w1 = getMatchWinnerId(cfSemis[0]);
    const w2 =
      cfSemis[1]
        ? getMatchWinnerId(cfSemis[1])
        : state.clubs.find((c) => c.id !== w1)?.id;
    if (w2 && w1 !== w2) {
      nextMatches.push({
        id: cfFinalId,
        seasonYear: state.seasonYear,
        dateISO: snapToUfroMatchday(`${state.seasonYear}-06-18`, 1),
        time: '19:00',
        competition: 'COPA_FACULTAD',
        roundLabel: 'Copa de Facultad · Final',
        bracketRound: 'FINAL',
        bracketSlot: 1,
        homeClubId: w1,
        awayClubId: w2,
        played: false,
        homeScore: 0,
        awayScore: 0,
        periodScores: [],
        attendance: 390,
        highlights: [],
        isUserMatch: w1 === state.userClubId || w2 === state.userClubId,
      });
      addedAny = true;
    }
  }

  // 2. Final Four 3x3 Semifinals -> Final
  if (state.disciplineGroup === 'basquet-3x3-m') {
    const ffSemis = nextMatches
      .filter((m) => m.competition === 'FINAL_FOUR' && m.bracketRound === 'SEMIFINAL')
      .sort((a, b) => (a.bracketSlot ?? 0) - (b.bracketSlot ?? 0));
    const ffFinalId = `m-${state.seasonYear}-ff-final`;
    if (
      ffSemis.length === 2 &&
      ffSemis.every((m) => m.played) &&
      !nextMatches.some((m) => m.id === ffFinalId)
    ) {
      const w1 = getMatchWinnerId(ffSemis[0]);
      const w2 = getMatchWinnerId(ffSemis[1]);
      nextMatches.push({
        id: ffFinalId,
        seasonYear: state.seasonYear,
        dateISO: snapToUfroMatchday(`${state.seasonYear}-10-25`, 1),
        time: '18:30',
        competition: 'FINAL_FOUR',
        roundLabel: 'Final Four 3x3 · Gran Final',
        divisionLevel: 1,
        bracketRound: 'FINAL',
        bracketSlot: 1,
        homeClubId: w1,
        awayClubId: w2,
        played: false,
        homeScore: 0,
        awayScore: 0,
        periodScores: [],
        attendance: 360,
        highlights: [],
        isUserMatch: w1 === state.userClubId || w2 === state.userClubId,
      });
      addedAny = true;
    }
  } else {
    // 3. Full Playoffs Bracket Progression for EVERY Division (1, 2, 3)
    for (const div of divisions) {
      const divPo = nextMatches.filter(
        (m) => m.competition === 'PLAYOFFS' && (m.divisionLevel ?? 1) === div
      );
      if (divPo.length === 0) continue;

      const standings = computeStandings(state.clubs, nextMatches, div);
      const repMatches = divPo
        .filter((m) => m.bracketRound === 'REPECHAJE')
        .sort((a, b) => (a.bracketSlot ?? 0) - (b.bracketSlot ?? 0));
      const qfMatches = divPo
        .filter((m) => m.bracketRound === 'CUARTOS')
        .sort((a, b) => (a.bracketSlot ?? 0) - (b.bracketSlot ?? 0));
      const sfMatches = divPo
        .filter((m) => m.bracketRound === 'SEMIFINAL')
        .sort((a, b) => (a.bracketSlot ?? 0) - (b.bracketSlot ?? 0));
      const finalMatches = divPo.filter((m) => m.bracketRound === 'FINAL');

      // Case A: Full 8-team Cuartos (Top 4 bye + 4 Repechaje winners)
      if (
        repMatches.length === 4 &&
        repMatches.every((m) => m.played) &&
        qfMatches.length === 0
      ) {
        const repWinners = repMatches.map(getMatchWinnerId);
        // Seed 1 vs lowest rep winner (slot 4), 2 vs slot 3, 3 vs slot 2, 4 vs slot 1
        const pairings: Array<[string, string]> = [
          [standings[0]?.clubId, repWinners[3]],
          [standings[3]?.clubId, repWinners[0]],
          [standings[1]?.clubId, repWinners[2]],
          [standings[2]?.clubId, repWinners[1]],
        ].filter((pair): pair is [string, string] => Boolean(pair[0] && pair[1] && pair[0] !== pair[1]));

        pairings.forEach(([homeId, awayId], idx) => {
          nextMatches.push({
            id: `m-${state.seasonYear}-d${div}-po-qf-${idx + 1}`,
            seasonYear: state.seasonYear,
            dateISO: snapToUfroMatchday(`${state.seasonYear}-09-05`, 1),
            time: `${15 + idx}:30`,
            competition: 'PLAYOFFS',
            roundLabel: 'Playoffs · Cuartos de Final',
            divisionLevel: div,
            bracketRound: 'CUARTOS',
            bracketSlot: idx + 1,
            homeClubId: homeId,
            awayClubId: awayId,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: 320 + idx * 25,
            highlights: [],
            isUserMatch: homeId === state.userClubId || awayId === state.userClubId,
          });
          addedAny = true;
        });
      }

      // Case B: Compact 6-team division (Top 2 bye + 2 Repechaje winners -> directly to Semifinals)
      if (
        repMatches.length === 2 &&
        repMatches.every((m) => m.played) &&
        qfMatches.length === 0 &&
        sfMatches.length === 0
      ) {
        const repWinners = repMatches.map(getMatchWinnerId);
        const pairings: Array<[string, string]> = [
          [standings[0]?.clubId, repWinners[1]],
          [standings[1]?.clubId, repWinners[0]],
        ].filter((pair): pair is [string, string] => Boolean(pair[0] && pair[1] && pair[0] !== pair[1]));

        pairings.forEach(([homeId, awayId], idx) => {
          nextMatches.push({
            id: `m-${state.seasonYear}-d${div}-po-sf-${idx + 1}`,
            seasonYear: state.seasonYear,
            dateISO: snapToUfroMatchday(`${state.seasonYear}-10-03`, 1),
            time: `${17 + idx}:30`,
            competition: 'PLAYOFFS',
            roundLabel: 'Playoffs · Semifinal',
            divisionLevel: div,
            bracketRound: 'SEMIFINAL',
            bracketSlot: idx + 1,
            homeClubId: homeId,
            awayClubId: awayId,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: 420 + idx * 35,
            highlights: [],
            isUserMatch: homeId === state.userClubId || awayId === state.userClubId,
          });
          addedAny = true;
        });
      }

      // Cuartos -> Semifinales
      if (
        qfMatches.length >= 2 &&
        qfMatches.every((m) => m.played) &&
        sfMatches.length === 0
      ) {
        const qfWinners = qfMatches.map(getMatchWinnerId);
        for (let i = 0; i + 1 < qfWinners.length; i += 2) {
          const homeId = qfWinners[i];
          const awayId = qfWinners[i + 1];
          const slot = i / 2 + 1;
          nextMatches.push({
            id: `m-${state.seasonYear}-d${div}-po-sf-${slot}`,
            seasonYear: state.seasonYear,
            dateISO: snapToUfroMatchday(`${state.seasonYear}-10-03`, 1),
            time: `${17 + slot}:00`,
            competition: 'PLAYOFFS',
            roundLabel: 'Playoffs · Semifinal',
            divisionLevel: div,
            bracketRound: 'SEMIFINAL',
            bracketSlot: slot,
            homeClubId: homeId,
            awayClubId: awayId,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: 480,
            highlights: [],
            isUserMatch: homeId === state.userClubId || awayId === state.userClubId,
          });
          addedAny = true;
        }
      }

      // Semifinales -> Gran Final
      if (
        sfMatches.length === 2 &&
        sfMatches.every((m) => m.played) &&
        finalMatches.length === 0
      ) {
        const w1 = getMatchWinnerId(sfMatches[0]);
        const w2 = getMatchWinnerId(sfMatches[1]);
        nextMatches.push({
          id: `m-${state.seasonYear}-d${div}-po-final`,
          seasonYear: state.seasonYear,
          dateISO: snapToUfroMatchday(`${state.seasonYear}-11-14`, 1),
          time: '19:30',
          competition: 'PLAYOFFS',
          roundLabel: 'Playoffs · Gran Final',
          divisionLevel: div,
          bracketRound: 'FINAL',
          bracketSlot: 1,
          homeClubId: w1,
          awayClubId: w2,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 820,
          highlights: [],
          isUserMatch: w1 === state.userClubId || w2 === state.userClubId,
        });
        addedAny = true;
      }
    }
  }

  if (!addedAny) return state;

  nextMatches.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  return {
    ...state,
    matches: nextMatches,
    calendarEvents: buildSeasonCalendarEvents(
      state.seasonYear,
      nextMatches,
      state.userClubId,
      state.clubs
    ),
  };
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
    penaltyShootout: simResult.penaltyShootout?.winnerSide
      ? {
          homeScore: simResult.penaltyShootout.homeScore,
          awayScore: simResult.penaltyShootout.awayScore,
          winnerSide: simResult.penaltyShootout.winnerSide,
          kicks: simResult.penaltyShootout.kicks,
          suddenDeath: simResult.penaltyShootout.suddenDeath,
        }
      : undefined,
    periodScores: simResult.periodScores,
    highlights: simResult.highlights,
    mvpPlayerName: bestEntity?.name,
    weather: simResult.weather,
    boxScore: simResult.stats,
  };

  const entityMap = new Map(simResult.entities.map((e) => [e.playerId, e]));
  const isF7 = simResult.sportType === 'futbol7';
  const homeDiff = simResult.homeScore - simResult.awayScore;
  const awayDiff = simResult.awayScore - simResult.homeScore;

  // Deterministic bench rotation appearances (1-2 healthy subs per club) so full squads log realistic season stats
  const matchHash = Array.from(match.id).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const subMinuteBonus = new Map<string, { minutes: number; rating: number; assist: number }>();
  for (const [club, diff, sideSeed] of [
    [homeClub, homeDiff, 1] as const,
    [awayClub, awayDiff, 2] as const,
  ]) {
    const healthyBench = state.players
      .filter(
        (p) =>
          p.teamId === club.id &&
          !entityMap.has(p.id) &&
          p.injuredDaysRemaining === 0 &&
          p.fitness >= 55
      )
      .sort((a, b) => b.ovr - a.ovr);
    const subsCount = Math.min(healthyBench.length, isF7 ? 2 : 1);
    for (let s = 0; s < subsCount; s += 1) {
      const sub = healthyBench[(matchHash + s + sideSeed) % healthyBench.length];
      if (!sub || subMinuteBonus.has(sub.id)) continue;
      const teamBonus = diff > 0 ? 0.35 : diff < 0 ? -0.25 : 0.05;
      const ovrLift = (sub.ovr - 62) * 0.025;
      const subRating = Number(
        Math.max(5.6, Math.min(8.2, 6.3 + teamBonus + ovrLift)).toFixed(2)
      );
      subMinuteBonus.set(sub.id, {
        minutes: 14,
        rating: subRating,
        assist: diff > 1 && s === 0 && ((matchHash + sub.ovr) % 5 === 0) ? 1 : 0,
      });
    }
  }

  const nextPlayers = state.players.map((p) => {
    const ent = entityMap.get(p.id);
    if (ent) {
      const conceded = ent.side === 'home' ? simResult.awayScore : simResult.homeScore;
      const teamDiff = ent.side === 'home' ? homeDiff : awayDiff;
      const posUpper = p.position.toUpperCase();
      const eligibleCleanSheet = isF7 ? posUpper === 'POR' || posUpper === 'DEF' : true;
      // Correlate match rating gently with club dominance & result
      const correlatedRating = Number(
        Math.max(
          4.8,
          Math.min(
            9.9,
            ent.rating + (teamDiff > 0 ? 0.18 : teamDiff < 0 ? -0.15 : 0)
          )
        ).toFixed(2)
      );
      const prevRatings = p.recentRatings ?? [];
      return {
        ...p,
        fitness: Math.max(32, Math.round(ent.fitness)),
        injuredDaysRemaining: ent.injuredOut
          ? Math.max(p.injuredDaysRemaining, 7 + (matchHash % 8))
          : p.injuredDaysRemaining,
        recentRatings: [...prevRatings, correlatedRating].slice(-5),
        stats: {
          pj: p.stats.pj + 1,
          goalsOrPoints: p.stats.goalsOrPoints + ent.goalsOrPoints,
          assistsOrRebounds: p.stats.assistsOrRebounds + ent.assistsOrRebounds,
          blocksOrAces: p.stats.blocksOrAces + ent.blocksOrAces,
          cleanSheets: p.stats.cleanSheets + (conceded === 0 && eligibleCleanSheet ? 1 : 0),
          ratingSum: Number((p.stats.ratingSum + correlatedRating).toFixed(2)),
          minutesPlayed: p.stats.minutesPlayed + 40,
        },
      };
    }

    const subInfo = subMinuteBonus.get(p.id);
    if (subInfo) {
      const prevRatings = p.recentRatings ?? [];
      return {
        ...p,
        fitness: Math.max(44, Math.round(p.fitness - 5)),
        recentRatings: [...prevRatings, subInfo.rating].slice(-5),
        stats: {
          ...p.stats,
          pj: p.stats.pj + 1,
          assistsOrRebounds: p.stats.assistsOrRebounds + subInfo.assist,
          ratingSum: Number((p.stats.ratingSum + subInfo.rating).toFixed(2)),
          minutesPlayed: p.stats.minutesPlayed + subInfo.minutes,
        },
      };
    }

    return p;
  });

  const nextMatches = state.matches.map((m) => (m.id === matchId ? updatedMatch : m));
  const homeStarterIdsPlayed = simResult.entities
    .filter((e) => e.side === 'home')
    .map((e) => e.playerId);
  const awayStarterIdsPlayed = simResult.entities
    .filter((e) => e.side === 'away')
    .map((e) => e.playerId);

  let nextClubs = state.clubs.map((c) => {
    if (c.id === match.homeClubId) return recordMatchPairChemistry(c, homeStarterIdsPlayed);
    if (c.id === match.awayClubId) return recordMatchPairChemistry(c, awayStarterIdsPlayed);
    return c;
  });

  // Persist team + individual halftime talk morale impact for user squad after the match
  let adjustedPlayers = nextPlayers;
  if (match.isUserMatch) {
    const userSide: 'home' | 'away' = match.homeClubId === state.userClubId ? 'home' : 'away';
    const talkMoraleDelta = simResult.activeHalftimeEffect?.[userSide]?.moraleDelta ?? 0;
    const indTalks = simResult.activeIndividualTalks ?? {};
    if (talkMoraleDelta !== 0 || Object.keys(indTalks).length > 0) {
      adjustedPlayers = nextPlayers.map((p) => {
        if (p.teamId !== state.userClubId) return p;
        const indType = indTalks[p.id];
        const indDelta = indType ? INDIVIDUAL_HALFTIME_TALK_META[indType].moraleDelta : 0;
        const totalDelta = talkMoraleDelta + indDelta;
        if (totalDelta === 0) return p;
        return { ...p, morale: Math.max(15, Math.min(99, p.morale + totalDelta)) };
      });
    }
  }
  let nextManager = { ...state.manager };
  let nextThreads = [...state.threads];
  let nextNews = [...state.newsFeed];
  let copaFacultadChampionId = state.copaFacultadChampionId;
  let farewellMatchPlayed = state.farewellMatchPlayed;

  if (match.isUserMatch && match.competition !== 'DESPEDIDA') {
    const isHome = match.homeClubId === state.userClubId;
    const own = isHome ? updatedMatch.homeScore : updatedMatch.awayScore;
    const opp = isHome ? updatedMatch.awayScore : updatedMatch.homeScore;
    const penWinnerSide = updatedMatch.penaltyShootout?.winnerSide;
    const won =
      own > opp ||
      (own === opp &&
        Boolean(penWinnerSide) &&
        ((isHome && penWinnerSide === 'home') || (!isHome && penWinnerSide === 'away')));
    const draw = own === opp && !penWinnerSide;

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
      const classicMult = match.isClassic ? 2 : 1;
      const boardDelta = (won ? 5 : draw ? 0 : Math.round(-5 * expFactor)) * classicMult;
      const fanDelta = (won ? 6 : draw ? -1 : Math.round(-5 * fanFactor)) * classicMult;
      const prizeMoney = (won ? 25_000 : draw ? 10_000 : 0) + (match.isClassic && won ? 15_000 : 0);

      if (match.isClassic && won) {
        nextManager = {
          ...nextManager,
          reputation: Math.min(100, nextManager.reputation + 2),
        };
      }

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

      const pmNews = buildPostMatchNews(updatedMatch, homeClub, awayClub, state.userClubId);
      const rivalPostMatch = maybeGenerateRivalDtPostMatchPost(state, updatedMatch, won, draw);
      nextNews = [
        ...(rivalPostMatch ? [rivalPostMatch] : []),
        ...pmNews,
        ...nextNews,
      ].slice(0, 42);

      if (!won && !draw && Math.random() < 0.55) {
        const fanFav = [...userSquadNow].sort((a, b) => b.ovr - a.ovr)[0];
        const barraThread: DtChatThread = {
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
              text: `Profe, desde ${userClub.fanClubName} hoy no nos gustó nada el resultado en ${userClub.stadiumName}. La galería se rompió la garganta igual, pero para el próximo partido exigimos actitud y que ${fanFav?.name ?? 'nuestras figuras'} lideren desde el arranque.`,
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
        };
        nextThreads = [barraThread, ...nextThreads];
      }

      const userSideMatch: 'home' | 'away' =
        match.homeClubId === state.userClubId ? 'home' : 'away';
      const liveInjuredEntity = simResult.entities.find(
        (e) => e.side === userSideMatch && e.injuredOut
      );
      let injuredCandidate: DtPlayer | null = liveInjuredEntity
        ? adjustedPlayers.find(
            (p) => p.id === liveInjuredEntity.playerId && p.teamId === state.userClubId
          ) ?? null
        : null;
      const loadMeta = WEEKLY_LOAD_META[state.weeklyTrainingLoad ?? 'EQUILIBRADA'];
      const overloadProb = 0.16 * loadMeta.overloadRiskMultiplier;
      if (!injuredCandidate && Math.random() < overloadProb && userSquadNow.length > 0) {
        const picked = userSquadNow[Math.floor(Math.random() * userSquadNow.length)];
        injuredCandidate =
          adjustedPlayers.find((p) => p.id === picked.id) ?? null;
      }

      if (injuredCandidate) {
        const daysOut = liveInjuredEntity
          ? 5 + Math.floor(Math.random() * 7)
          : 7 + Math.floor(Math.random() * 14);
        const targetId = injuredCandidate.id;
        adjustedPlayers = adjustedPlayers.map((p) =>
          p.id === targetId
            ? {
                ...p,
                injuredDaysRemaining: Math.max(p.injuredDaysRemaining, daysOut),
                fitness: Math.min(p.fitness, 45),
              }
            : p
        );
        const medThread: DtChatThread = {
          id: `thr-med-${match.id}-${targetId}`,
          senderRole: 'MEDICO',
          senderName: 'Cuerpo Médico · Kinesiología UFRO',
          subject: `Parte médico: ${injuredCandidate.name}`,
          relatedPlayerId: targetId,
          unread: true,
          resolved: true,
          messages: [
            {
              id: `m-med-${match.id}`,
              sender: 'THEM',
              dateISO: state.currentDateISO,
              text: liveInjuredEntity
                ? `Hola profe: evaluamos la molestia que sufrió ${injuredCandidate.name} durante el partido. Presenta una distensión muscular y estará aproximadamente ${daysOut} días de baja.`
                : `Hola profe: tras el partido evaluamos a ${injuredCandidate.name}. Presenta una sobrecarga muscular y estará aproximadamente ${daysOut} días de baja.`,
            },
          ],
        };
        nextThreads = [medThread, ...nextThreads];
      }

      if (won) {
        if (match.competition === 'COPA_FACULTAD' && match.bracketRound === 'FINAL') {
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
          match.bracketRound === 'FINAL'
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

  // Update career Hall of Fame records for user club matches
  let nextRecords = state.careerRecords ?? {
    totalWins: 0,
    totalDraws: 0,
    totalLosses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    rivalWins: 0,
    rivalDraws: 0,
    rivalLosses: 0,
    clubAllTimeScorers: {},
  };
  if (match.isUserMatch && match.competition !== 'DESPEDIDA') {
    const isHome = match.homeClubId === state.userClubId;
    const own = isHome ? updatedMatch.homeScore : updatedMatch.awayScore;
    const opp = isHome ? updatedMatch.awayScore : updatedMatch.homeScore;
    const penWin = updatedMatch.penaltyShootout?.winnerSide;
    const won =
      own > opp ||
      (own === opp && Boolean(penWin) && ((isHome && penWin === 'home') || (!isHome && penWin === 'away')));
    const draw = own === opp && !penWin;
    const loss = !won && !draw;

    const scorersRecord: Record<string, { playerId: string; name: string; clubId: string; goalsOrPoints: number; assistsOrRebounds: number; matches: number }> = {};
    for (const [k, v] of Object.entries(nextRecords.clubAllTimeScorers ?? {})) {
      scorersRecord[k] = { ...v };
    }
    const userSide: 'home' | 'away' = isHome ? 'home' : 'away';
    for (const ent of simResult.entities) {
      if (ent.side !== userSide) continue;
      const existing = scorersRecord[ent.playerId];
      if (existing) {
        existing.goalsOrPoints += ent.goalsOrPoints;
        existing.assistsOrRebounds += ent.assistsOrRebounds;
        existing.matches += 1;
      } else {
        scorersRecord[ent.playerId] = {
          playerId: ent.playerId,
          name: ent.name,
          clubId: state.userClubId,
          goalsOrPoints: ent.goalsOrPoints,
          assistsOrRebounds: ent.assistsOrRebounds,
          matches: 1,
        };
      }
    }

    nextRecords = {
      totalWins: nextRecords.totalWins + (won ? 1 : 0),
      totalDraws: nextRecords.totalDraws + (draw ? 1 : 0),
      totalLosses: nextRecords.totalLosses + (loss ? 1 : 0),
      goalsFor: nextRecords.goalsFor + own,
      goalsAgainst: nextRecords.goalsAgainst + opp,
      rivalWins: nextRecords.rivalWins + (match.isClassic && won ? 1 : 0),
      rivalDraws: nextRecords.rivalDraws + (match.isClassic && draw ? 1 : 0),
      rivalLosses: nextRecords.rivalLosses + (match.isClassic && loss ? 1 : 0),
      clubAllTimeScorers: scorersRecord,
    };
  }

  nextMatches.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const baseUpdated: DtCareerState = {
    ...state,
    clubs: nextClubs,
    players: adjustedPlayers,
    matches: nextMatches,
    manager: nextManager,
    threads: nextThreads.slice(0, 45),
    newsFeed: nextNews,
    calendarEvents: buildSeasonCalendarEvents(
      state.seasonYear,
      nextMatches,
      state.userClubId,
      nextClubs
    ),
    copaFacultadChampionId,
    farewellMatchPlayed,
    activeMatchId: null,
    careerRecords: nextRecords,
  };

  const withPlayoffs = advanceCompletedPlayoffRounds(baseUpdated);
  if (!match.isUserMatch) return withPlayoffs;
  const userStarterIdsPlayed =
    match.homeClubId === state.userClubId ? homeStarterIdsPlayed : awayStarterIdsPlayed;
  const userSubIdsPlayed = Array.from(subMinuteBonus.keys()).filter((pid) =>
    adjustedPlayers.some((p) => p.id === pid && p.teamId === state.userClubId)
  );
  const physStars = getStaffStars(withPlayoffs, 'FISICO');
  const isFriendly = match.competition === 'AMISTOSO';
  const discRes = applyPostMatchDisciplineAndSharpness(
    withPlayoffs.players,
    state.userClubId,
    [...userStarterIdsPlayed, ...userSubIdsPlayed],
    updatedMatch.highlights,
    physStars,
    isFriendly
  );
  const discThreads: DtChatThread[] = discRes.newSuspensions.map((s, idx) => ({
    id: `thr-disc-${match.id}-${idx}`,
    senderRole: 'ARBITROS',
    senderName: 'Tribunal de Disciplina UFRO',
    subject: `Sanción confirmada: ${s.playerName}`,
    unread: true,
    resolved: true,
    messages: [
      {
        id: `m-disc-${match.id}-${idx}`,
        sender: 'THEM',
        dateISO: state.currentDateISO,
        text: `${s.playerName} deberá cumplir ${s.matches} fecha(s) de suspensión oficial por ${s.reason}.`,
      },
    ],
  }));

  const activePreseasonPlan = isFriendly
    ? PRESEASON_PLANS.find((pl) => pl.id === (withPlayoffs.preseasonPlanId ?? 'EQUILIBRADO'))
    : undefined;
  const preseasonAdjustedPlayers = activePreseasonPlan
    ? discRes.players.map((p) => {
        if (p.teamId !== state.userClubId) return p;
        const baseSharp = p.sharpness ?? 70;
        const baseFit = p.fitness ?? 100;
        const deltaSharp = Math.round(activePreseasonPlan.sharpnessGain * 0.45);
        const deltaFit = Math.round(activePreseasonPlan.fitnessDelta * 0.5);
        return {
          ...p,
          sharpness: Math.max(40, Math.min(100, baseSharp + deltaSharp)),
          fitness: Math.max(45, Math.min(100, baseFit + deltaFit)),
        };
      })
    : discRes.players;

  const withFc27: DtCareerState = {
    ...withPlayoffs,
    players: preseasonAdjustedPlayers,
    threads: discThreads.length
      ? [...discThreads, ...withPlayoffs.threads].slice(0, 45)
      : withPlayoffs.threads,
    preseasonFriendliesPlayed: isFriendly
      ? (withPlayoffs.preseasonFriendliesPlayed ?? 0) + 1
      : withPlayoffs.preseasonFriendliesPlayed,
  };
  const withObjectives: DtCareerState = {
    ...withFc27,
    boardObjectives: evaluateBoardObjectives(withFc27),
  };

  const withPromises = evaluatePromisesAfterMatch(
    withObjectives,
    updatedMatch,
    userStarterIdsPlayed,
    [...userStarterIdsPlayed, ...userSubIdsPlayed]
  );
  if (isFriendly) return withPromises;
  return evaluatePerformanceClauses(evaluateSponsorProgress(withPromises));
}

/**
 * Schedules the ENTIRE Second Semester across ALL divisions & competitions:
 * - Full Playoff brackets for Primera, Segunda & Tercera (or Final Four for 3x3)
 * - Full Liguilla 1ª/2ª and Liguilla 2ª/3ª for F7 Varones
 * - Interfacultad for Copa de Facultad Champion
 */
function scheduleAllDivisionsSecondSemester(state: DtCareerState): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const divisions: Array<1 | 2 | 3> = meta.hasDivisions ? [1, 2, 3] : [1];
  const nextMatches = [...state.matches];
  const news = [...state.newsFeed];

  const standingsByDiv = new Map<1 | 2 | 3, DtStandingsRow[]>();
  for (const div of divisions) {
    standingsByDiv.set(div, computeStandings(state.clubs, state.matches, div));
  }

  if (state.disciplineGroup === 'basquet-3x3-m') {
    const st = standingsByDiv.get(1) ?? [];
    if (st.length >= 4) {
      const pairs: Array<[string, string]> = [
        [st[0].clubId, st[3].clubId],
        [st[1].clubId, st[2].clubId],
      ];
      pairs.forEach(([h, a], idx) => {
        nextMatches.push({
          id: `m-${state.seasonYear}-ff-sf-${idx + 1}`,
          seasonYear: state.seasonYear,
          dateISO: snapToUfroMatchday(`${state.seasonYear}-09-18`, 1),
          time: `${17 + idx}:30`,
          competition: 'FINAL_FOUR',
          roundLabel: 'Final Four 3x3 · Semifinal',
          divisionLevel: 1,
          bracketRound: 'SEMIFINAL',
          bracketSlot: idx + 1,
          homeClubId: h,
          awayClubId: a,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 260,
          highlights: [],
          isUserMatch: h === userClub.id || a === userClub.id,
        });
      });
    }
  } else {
    // 1. Schedule Playoffs for EVERY division
    for (const div of divisions) {
      const st = standingsByDiv.get(div) ?? [];
      if (st.length >= 8) {
        // Full 12-team format (Top 4 bye + 4 Repechaje ties: 5v12, 6v11, 7v10, 8v9; adapts gracefully for 8..11)
        const poolEnd = Math.min(12, st.length);
        const repPairs: Array<[string, string]> = [];
        for (let i = 0; i < 4; i += 1) {
          const high = st[4 + i];
          const lowIdx = poolEnd - 1 - i;
          const low = lowIdx > 4 + i ? st[lowIdx] : undefined;
          if (high && low && high.clubId !== low.clubId) {
            repPairs.push([high.clubId, low.clubId]);
          }
        }
        // If division has 8..11 clubs and fewer than 4 pairs, ensure 4 valid pairs by seeding 5v8, 6v7 or direct Cuartos
        if (repPairs.length === 4) {
          repPairs.forEach(([h, a], idx) => {
            nextMatches.push({
              id: `m-${state.seasonYear}-d${div}-po-rep-${idx + 1}`,
              seasonYear: state.seasonYear,
              dateISO: snapToUfroMatchday(`${state.seasonYear}-08-15`, 1),
              time: `${14 + idx}:30`,
              competition: 'PLAYOFFS',
              roundLabel: 'Playoffs · Repechaje (5° al 12°)',
              divisionLevel: div,
              bracketRound: 'REPECHAJE',
              bracketSlot: idx + 1,
              homeClubId: h,
              awayClubId: a,
              played: false,
              homeScore: 0,
              awayScore: 0,
              periodScores: [],
              attendance: 270 + idx * 20,
              highlights: [],
              isUserMatch: h === userClub.id || a === userClub.id,
            });
          });
        } else {
          // 8-team direct Cuartos (1v8, 4v5, 2v7, 3v6)
          const qfPairs: Array<[string, string]> = [
            [st[0].clubId, st[7].clubId],
            [st[3].clubId, st[4].clubId],
            [st[1].clubId, st[6].clubId],
            [st[2].clubId, st[5].clubId],
          ];
          qfPairs.forEach(([h, a], idx) => {
            nextMatches.push({
              id: `m-${state.seasonYear}-d${div}-po-qf-${idx + 1}`,
              seasonYear: state.seasonYear,
              dateISO: snapToUfroMatchday(`${state.seasonYear}-09-05`, 1),
              time: `${15 + idx}:30`,
              competition: 'PLAYOFFS',
              roundLabel: 'Playoffs · Cuartos de Final',
              divisionLevel: div,
              bracketRound: 'CUARTOS',
              bracketSlot: idx + 1,
              homeClubId: h,
              awayClubId: a,
              played: false,
              homeScore: 0,
              awayScore: 0,
              periodScores: [],
              attendance: 310 + idx * 20,
              highlights: [],
              isUserMatch: h === userClub.id || a === userClub.id,
            });
          });
        }
      } else if (st.length >= 6) {
        // 6-team division: Top 2 bye + Repechaje (3v6, 4v5) -> Semifinales -> Final
        const repPairs: Array<[string, string]> = [
          [st[2].clubId, st[5].clubId],
          [st[3].clubId, st[4].clubId],
        ];
        repPairs.forEach(([h, a], idx) => {
          nextMatches.push({
            id: `m-${state.seasonYear}-d${div}-po-rep-${idx + 1}`,
            seasonYear: state.seasonYear,
            dateISO: snapToUfroMatchday(`${state.seasonYear}-08-15`, 1),
            time: `${15 + idx}:00`,
            competition: 'PLAYOFFS',
            roundLabel: 'Playoffs · Repechaje',
            divisionLevel: div,
            bracketRound: 'REPECHAJE',
            bracketSlot: idx + 1,
            homeClubId: h,
            awayClubId: a,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: 240,
            highlights: [],
            isUserMatch: h === userClub.id || a === userClub.id,
          });
        });
      } else if (st.length >= 4) {
        // 4-team Semifinals (1v4, 2v3) -> Final
        const sfPairs: Array<[string, string]> = [
          [st[0].clubId, st[3].clubId],
          [st[1].clubId, st[2].clubId],
        ];
        sfPairs.forEach(([h, a], idx) => {
          nextMatches.push({
            id: `m-${state.seasonYear}-d${div}-po-sf-${idx + 1}`,
            seasonYear: state.seasonYear,
            dateISO: snapToUfroMatchday(`${state.seasonYear}-10-03`, 1),
            time: `${17 + idx}:00`,
            competition: 'PLAYOFFS',
            roundLabel: 'Playoffs · Semifinal',
            divisionLevel: div,
            bracketRound: 'SEMIFINAL',
            bracketSlot: idx + 1,
            homeClubId: h,
            awayClubId: a,
            played: false,
            homeScore: 0,
            awayScore: 0,
            periodScores: [],
            attendance: 320,
            highlights: [],
            isUserMatch: h === userClub.id || a === userClub.id,
          });
        });
      }
    }

    // 2. Schedule FULL Liguilla 1ª/2ª and Liguilla 2ª/3ª for F7 Varones
    if (meta.hasDivisions) {
      const ligDates = [
        snapToUfroMatchday(`${state.seasonYear}-08-22`, 1),
        snapToUfroMatchday(`${state.seasonYear}-09-19`, 1),
        snapToUfroMatchday(`${state.seasonYear}-10-17`, 1),
      ];

      const scheduleLiguillaPair = (
        upperDiv: 1 | 2,
        lowerDiv: 2 | 3,
        group: '1-2' | '2-3'
      ) => {
        const upSt = standingsByDiv.get(upperDiv) ?? [];
        const lowSt = standingsByDiv.get(lowerDiv) ?? [];
        if (upSt.length < 4 || lowSt.length < 4) return;

        // Bottom 3 above direct relegation of upperDiv vs 2nd, 3rd, 4th of lowerDiv
        const upperClubs = upSt.slice(Math.max(0, upSt.length - 4), upSt.length - 1).map((r) => r.clubId);
        const lowerClubs = lowSt.slice(1, 4).map((r) => r.clubId);
        const count = Math.min(upperClubs.length, lowerClubs.length);
        if (count === 0) return;

        // 3 cross-division matchdays so every upper club plays every lower club once
        for (let r = 0; r < count; r += 1) {
          for (let i = 0; i < count; i += 1) {
            const upId = upperClubs[i];
            const lowId = lowerClubs[(i + r) % count];
            const homeId = (r + i) % 2 === 0 ? upId : lowId;
            const awayId = (r + i) % 2 === 0 ? lowId : upId;
            nextMatches.push({
              id: `m-${state.seasonYear}-lig-${group}-r${r + 1}-${i + 1}`,
              seasonYear: state.seasonYear,
              dateISO: ligDates[r % ligDates.length],
              time: `${14 + i}:00`,
              competition: 'LIGUILLA',
              roundLabel: `Liguilla ${upperDiv}ª/${lowerDiv}ª · Fecha ${r + 1}`,
              divisionLevel: upperDiv,
              liguillaGroup: group,
              homeClubId: homeId,
              awayClubId: awayId,
              played: false,
              homeScore: 0,
              awayScore: 0,
              periodScores: [],
              attendance: 230,
              highlights: [],
              isUserMatch: homeId === userClub.id || awayId === userClub.id,
            });
          }
        }
      };

      scheduleLiguillaPair(1, 2, '1-2');
      scheduleLiguillaPair(2, 3, '2-3');
    }
  }

  // 3. Interfacultad for Copa de Facultad Champion
  if (state.copaFacultadChampionId === userClub.id) {
    const rivalFacClub =
      state.clubs.find((c) => c.facultad !== userClub.facultad && c.divisionLevel === 1) ??
      state.clubs.find((c) => c.id !== userClub.id);
    if (rivalFacClub) {
      nextMatches.push(
        {
          id: `m-${state.seasonYear}-if-ida`,
          seasonYear: state.seasonYear,
          dateISO: snapToUfroMatchday(`${state.seasonYear}-09-26`, 1),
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
          dateISO: snapToUfroMatchday(`${state.seasonYear}-10-10`, 1),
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

  const userStandings = standingsByDiv.get(userClub.divisionLevel) ?? [];
  const rank = Math.max(1, userStandings.findIndex((r) => r.clubId === userClub.id) + 1);

  const s2Post: DtNewsPost = {
    id: `news-s2-${state.seasonYear}`,
    type: 'NOTICIA',
    handle: '@notintercarreras',
    authorLabel: 'NotiIntercarreras · Oficial',
    title: `¡Cuadros definidos! Arrancan los Playoffs y Liguillas ${state.seasonYear}`,
    body: `${userClub.nombre} cerró la Fase Liga en el puesto #${rank}. Ya puedes revisar todos los cruces de Playoffs y Liguillas en todas las divisiones desde el menú Gestión.`,
    dateISO: state.currentDateISO,
    likes: 248,
    commentsCount: 44,
    tag: 'PLAYOFFS',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      statHighlight: `FASE LIGA #${rank} · CUADRO COMPLETO EN GESTIÓN`,
    },
    comments: [
      {
        handle: '@seba.edfisica',
        text: 'Ahora empieza el torneo de verdad, a partido único cualquiera puede dar el batacazo 🔥',
        likes: 27,
      },
    ],
  };

  nextMatches.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const scheduledState: DtCareerState = {
    ...state,
    seasonStage: 'SEMESTRE_2',
    matches: nextMatches,
    newsFeed: [s2Post, ...news].slice(0, 42),
    calendarEvents: buildSeasonCalendarEvents(
      state.seasonYear,
      nextMatches,
      state.userClubId,
      state.clubs
    ),
  };
  return evaluatePerformanceClauses(evaluateSponsorProgress(scheduledState));
}

function executeDueTransfers(state: DtCareerState): DtCareerState {
  const due = state.pendingTransfers.filter(
    (t) => !t.completed && t.joinsOnDateISO <= state.currentDateISO
  );
  if (due.length === 0) return state;

  let nextPlayers = [...state.players];
  let nextClubs = [...state.clubs];
  let nextYouthAcademy = [...(state.youthAcademy ?? [])];
  const nextNews = [...state.newsFeed];
  const nextThreads = [...state.threads];

  const completedIds = new Set<string>();
  for (const tr of due) {
    completedIds.add(tr.id);
    const targetClub = nextClubs.find((c) => c.id === tr.toClubId);
    const existingDorsals = new Set(
      nextPlayers.filter((p) => p.teamId === tr.toClubId).map((p) => p.dorsal)
    );
    const fromClubObj = nextClubs.find((c) => c.id === tr.fromClubId);
    const swapDorsals = new Set(
      nextPlayers.filter((p) => p.teamId === tr.fromClubId).map((p) => p.dorsal)
    );

    const toCantera =
      tr.destination === 'CANTERA' && tr.toClubId === state.userClubId && Boolean(targetClub);
    if (toCantera && targetClub) {
      const incoming = nextPlayers.find((p) => p.id === tr.playerId);
      if (incoming) {
        const prospect = playerToYouthProspect(
          {
            ...incoming,
            salary: tr.salary,
            role: 'Promesa',
            contractYearsLeft: tr.contractYears ?? 3,
          },
          targetClub,
          state.currentDateISO,
          3
        );
        nextYouthAcademy = [prospect, ...nextYouthAcademy];
        nextPlayers = nextPlayers.filter((p) => p.id !== tr.playerId);
      }
      if (tr.swapPlayerId && fromClubObj) {
        nextPlayers = nextPlayers.map((p) => {
          if (p.id !== tr.swapPlayerId) return p;
          const dorsal = pickRealisticDorsal(p.position, swapDorsals, p.dorsal);
          return {
            ...p,
            teamId: fromClubObj.id,
            dorsal,
            isExternal: p.career !== fromClubObj.carrera,
            transferListed: false,
            wantToLeave: false,
            morale: 78,
          };
        });
      }
    } else {
      nextPlayers = nextPlayers.map((p) => {
        if (p.id === tr.playerId) {
          const dorsal = pickRealisticDorsal(p.position, existingDorsals, p.dorsal);
          return {
            ...p,
            teamId: tr.toClubId,
            dorsal,
            salary: tr.salary,
            role: tr.role,
            contractYearsLeft: tr.contractYears ?? 2,
            releaseClause: tr.releaseClause ?? p.releaseClause,
            isExternal: targetClub ? p.career !== targetClub.carrera : p.isExternal,
            transferListed: false,
            wantToLeave: false,
            morale: 86,
          };
        }
        if (tr.swapPlayerId && p.id === tr.swapPlayerId && fromClubObj) {
          const dorsal = pickRealisticDorsal(p.position, swapDorsals, p.dorsal);
          return {
            ...p,
            teamId: fromClubObj.id,
            dorsal,
            isExternal: p.career !== fromClubObj.carrera,
            transferListed: false,
            wantToLeave: false,
            morale: 78,
          };
        }
        return p;
      });
    }

    const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
    nextClubs = nextClubs.map((c) => {
      if (c.id === tr.fromClubId || c.id === tr.toClubId) {
        const updatedSquad = nextPlayers.filter((p) => p.teamId === c.id);
        return {
          ...c,
          strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
          tactics: reconcileClubLineup(c.tactics, updatedSquad, state.disciplineGroup),
        };
      }
      return c;
    });

    const fanBanner = targetClub?.fanClubName
      ? ` ${targetClub.fanClubName} ya celebra su llegada en redes.`
      : '';
    const swapNote = tr.swapPlayerName
      ? ` En la operación entró ${tr.swapPlayerName} como parte de pago.`
      : '';
    const destLabel = toCantera
      ? targetClub && (targetClub.divisionLevel === 1 || targetClub.divisionLevel === 2)
        ? 'al Filial B / Cantera'
        : 'a la Cantera'
      : `al plantel de ${tr.toClubName}`;
    nextNews.unshift({
      id: `news-tr-${tr.id}`,
      type: 'INSTAGRAM',
      handle: '@notintercarreras',
      authorLabel: 'Mercado de Pases UFRO',
      title: toCantera
        ? `¡OFICIAL! ${tr.playerName} llega como apuesta joven a ${tr.toClubName}`
        : `¡OFICIAL! ${tr.playerName} ya entrena en ${tr.toClubName}`,
      body: `Con la apertura de la ventana de traspasos, ${tr.playerName} se suma oficialmente ${destLabel} por ${tr.contractYears ?? 2} temporada(s), proveniente de ${tr.fromClubName}.${swapNote}${fanBanner}`,
      dateISO: state.currentDateISO,
      likes: 164,
      commentsCount: 27,
      tag: toCantera ? 'CANTERA' : 'FICHAJE',
      archetype: toCantera ? 'YOUTH_ACADEMY' : 'TRANSFER_RUMOR',
      sentiment: 'SUPPORT',
      visualMeta: {
        clubSigla: targetClub?.sigla,
        clubEscudo: targetClub?.escudo,
        clubColor: targetClub?.primaryColor ?? '#707ef9',
        statHighlight: toCantera
          ? `REFUERZO CANTERA · ${tr.toClubName.toUpperCase()}`
          : `NUEVO REFUERZO · ${tr.toClubName.toUpperCase()}`,
      },
      comments: targetClub?.fanClubName
        ? [
            {
              handle: `@${targetClub.fanClubName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20) || targetClub.sigla.toLowerCase()}`,
              text: `¡Bienvenido ${tr.playerName}! ${targetClub.fanClubName} te recibe con todo en ${targetClub.stadiumName ?? 'la UFRO'} 🔥`,
              likes: 41,
            },
          ]
        : undefined,
    });

    if (tr.toClubId === state.userClubId) {
      nextThreads.unshift({
        id: `thr-tr-arr-${tr.id}`,
        senderRole: 'DIRECTIVA',
        senderName: 'Directiva del Club',
        subject: toCantera
          ? `Incorporación en Cantera: ${tr.playerName}`
          : `Incorporación oficial: ${tr.playerName}`,
        unread: true,
        resolved: true,
        messages: [
          {
            id: `m-tra-${tr.id}`,
            sender: 'THEM',
            dateISO: state.currentDateISO,
            text: toCantera
              ? `${tr.playerName} ya fue inscrito en tu Cantera / Filial B y puede desarrollarse antes de subir al primer equipo.`
              : `${tr.playerName} ya quedó habilitado en planilla y está disponible en tu Plantilla y Táctica.${tr.swapPlayerName ? ` ${tr.swapPlayerName} partió a ${tr.fromClubName} y tu titularidad se ajustó automáticamente.` : ''}`,
          },
        ],
      });
    } else if (tr.fromClubId === state.userClubId) {
      nextThreads.unshift({
        id: `thr-tr-dep-${tr.id}`,
        senderRole: 'DIRECTIVA',
        senderName: 'Directiva del Club',
        subject: `Salida oficial en ventana: ${tr.playerName}`,
        unread: true,
        resolved: true,
        messages: [
          {
            id: `m-trd-${tr.id}`,
            sender: 'THEM',
            dateISO: state.currentDateISO,
            text: `Al abrirse la ventana de traspasos, ${tr.playerName} completó su partida acordada hacia ${tr.toClubName}. Si era titular, su puesto en cancha ya fue cubierto automáticamente por un suplente.`,
          },
        ],
      });
    }
  }

  return {
    ...state,
    clubs: nextClubs,
    players: nextPlayers,
    youthAcademy: nextYouthAcademy,
    pendingTransfers: state.pendingTransfers.map((t) =>
      completedIds.has(t.id) ? { ...t, completed: true } : t
    ),
    newsFeed: nextNews.slice(0, 42),
    threads: nextThreads.slice(0, 45),
  };
}

function buildSeasonEndSummary(state: DtCareerState): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const standings = computeStandings(state.clubs, state.matches, userClub.divisionLevel);
  const leaguePosition = Math.max(1, standings.findIndex((r) => r.clubId === userClub.id) + 1);
  const { movements, championsByDivision } = computeDivisionMovements(
    state.clubs,
    state.matches,
    state.disciplineGroup
  );

  const userMovement = movements.find((m) => m.clubId === userClub.id);
  const promoted = Boolean(userMovement && userMovement.toDiv < userMovement.fromDiv);
  const relegated = Boolean(userMovement && userMovement.toDiv > userMovement.fromDiv);

  const playoffsChampion = state.manager.titles.some(
    (t) => t.seasonYear === state.seasonYear && t.competition === 'Intercarreras UFRO'
  );
  const copaFacultadWon = state.copaFacultadChampionId === userClub.id;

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

  const jobOffers: DtJobOffer[] = state.clubs
    .filter((c) => c.id !== userClub.id)
    .sort(
      (a, b) =>
        Math.abs(a.strengthOvr - state.manager.reputation) -
        Math.abs(b.strengthOvr - state.manager.reputation)
    )
    .slice(0, 3)
    .map((c) => ({
      id: `job-${state.seasonYear}-${c.id}`,
      clubId: c.id,
      clubName: c.nombre,
      divisionLevel: c.divisionLevel,
      budget: c.budget,
      message: `Buscamos un proyecto serio para ${state.seasonYear + 1}. Tu trabajo en el campus nos convenció.`,
    }));

  const awards = computeSeasonAwards(state);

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
    divisionMovements: movements,
    championsByDivision,
    awards,
  };

  const endNews: DtNewsPost = {
    id: `news-season-end-${state.seasonYear}`,
    type: 'NOTICIA',
    handle: '@notintercarreras',
    authorLabel: 'NotiIntercarreras · Gala y Balance Anual',
    title: `Gala Intercarreras ${state.seasonYear}: campeones, TOTY y ascensos`,
    body: `${championsByDivision.map((c) => `${getDivisionLabel(c.divisionLevel, state.disciplineGroup === 'f7-h')}: ${c.clubName}`).join(' · ')}.${awards.mvp ? ` MVP del año: ${awards.mvp.playerName} (${awards.mvp.clubSigla}).` : ''}${movements.length > 0 ? ` Se confirmaron ${movements.length} movimientos entre divisiones para ${state.seasonYear + 1}.` : ''}`,
    dateISO: state.currentDateISO,
    likes: 412,
    commentsCount: 84,
    tag: 'GALA TOTY',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      statHighlight: `GALA ${state.seasonYear} · ${awards.toty.length} ELEGIDOS AL TOTY`,
    },
  };

  const prevHistory = state.awardsHistory ?? [];
  const nextAwardsHistory = prevHistory.some((a) => a.seasonYear === awards.seasonYear)
    ? prevHistory.map((a) => (a.seasonYear === awards.seasonYear ? awards : a))
    : [...prevHistory, awards];

  // Build permanent year-by-year season history snapshot for Career Archive & Trophy Cabinet
  const userSeasonMatches = state.matches.filter(
    (m) => m.played && m.isUserMatch && m.competition !== 'DESPEDIDA'
  );
  let sWins = 0;
  let sDraws = 0;
  let sLosses = 0;
  let sGf = 0;
  let sGa = 0;
  for (const m of userSeasonMatches) {
    const isHome = m.homeClubId === userClub.id;
    const own = isHome ? m.homeScore : m.awayScore;
    const opp = isHome ? m.awayScore : m.homeScore;
    const penWin = m.penaltyShootout?.winnerSide;
    const won =
      own > opp ||
      (own === opp && Boolean(penWin) && ((isHome && penWin === 'home') || (!isHome && penWin === 'away')));
    const draw = own === opp && !penWin;
    sGf += own;
    sGa += opp;
    if (won) sWins += 1;
    else if (draw) sDraws += 1;
    else sLosses += 1;
  }

  const seasonHistoryEntry: DtSeasonHistoryEntry = {
    seasonYear: state.seasonYear,
    clubId: userClub.id,
    clubName: userClub.nombre,
    clubSigla: userClub.sigla,
    clubEscudo: userClub.escudo,
    divisionLevel: userClub.divisionLevel,
    leaguePosition,
    wins: sWins,
    draws: sDraws,
    losses: sLosses,
    goalsFor: sGf,
    goalsAgainst: sGa,
    reputationAfter: state.manager.reputation,
    boardSatisfaction: userClub.boardSatisfaction,
    fanSatisfaction: userClub.fanSatisfaction,
    promoted,
    relegated,
    boardVerdict,
    titlesWon: state.manager.titles
      .filter((t) => t.seasonYear === state.seasonYear)
      .map((t) => t.title),
    championsByDivision: championsByDivision.map((c) => ({
      divisionLevel: c.divisionLevel,
      clubName: c.clubName,
    })),
    mvp: awards.mvp
      ? {
          playerName: awards.mvp.playerName,
          clubSigla: awards.mvp.clubSigla,
          avgRating: awards.mvp.avgRating,
          isUserClub: awards.mvp.isUserClub,
        }
      : null,
    topScorer: awards.topScorer
      ? {
          playerName: awards.topScorer.playerName,
          clubSigla: awards.topScorer.clubSigla,
          goalsOrPoints: awards.topScorer.goalsOrPoints,
          isUserClub: awards.topScorer.isUserClub,
        }
      : null,
    userTotyPlayers: awards.toty
      .filter((t) => t.isUserClub)
      .map((t) => ({
        playerName: t.playerName,
        slotLabel: t.slotLabel,
        ovr: t.ovr,
      })),
  };

  const prevSeasonHistory = state.seasonHistory ?? [];
  const nextSeasonHistory = prevSeasonHistory.some((h) => h.seasonYear === state.seasonYear)
    ? prevSeasonHistory.map((h) => (h.seasonYear === state.seasonYear ? seasonHistoryEntry : h))
    : [...prevSeasonHistory, seasonHistoryEntry];

  return {
    ...state,
    seasonStage: 'FIN_TEMPORADA',
    seasonSummary: summary,
    awardsHistory: nextAwardsHistory,
    seasonHistory: nextSeasonHistory,
    newsFeed: [endNews, ...state.newsFeed].slice(0, 42),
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

  // 1. Heal injuries, recover fitness (respecting weeklyTrainingLoad for user club), weekly training & late-semester academic dip
  const userLoad = state.weeklyTrainingLoad ?? 'EQUILIBRADA';
  const userLoadMeta = WEEKLY_LOAD_META[userLoad];
  const nextPlayers = state.players.map((p) => {
    const isUserPlayer = p.teamId === state.userClubId;
    const injuredDaysRemaining = Math.max(0, p.injuredDaysRemaining - 1);
    const dailyRecovery =
      injuredDaysRemaining === 0
        ? isUserPlayer
          ? userLoadMeta.dailyFitnessRecovery
          : 4
        : 1;
    let fitness = Math.min(100, p.fitness + dailyRecovery);
    let ovr = p.ovr;
    let position = p.position;
    let training = p.training;
    let attributes = p.attributes;

    if (dayOfWeek === 1 && (monthNum === 6 || monthNum === 11)) {
      const academicDip = isUserPlayer && userLoad === 'REGENERATIVA' ? 2 : 4;
      fitness = Math.max(62, fitness - academicDip);
    }

    if (dayOfWeek === 1 && training.focus !== 'NINGUNO' && training.weeksRemaining > 0) {
      const rem = training.weeksRemaining - 1;
      if (rem <= 0) {
        const curAttrs = ensurePlayerAttributes(p, meta.sportType);
        const cap = (v: number) => Math.max(35, Math.min(97, Math.round(v)));
        const highLoadExtra = isUserPlayer && userLoad === 'ALTA' ? 1 : 0;
        if (training.focus === 'CAMBIO_POSICION' && training.targetPosition) {
          position = training.targetPosition;
          const targetBase = generatePlayerAttributes(meta.sportType, position, ovr, p.id.length * 131 + ovr);
          attributes = {
            pace: cap((curAttrs.pace + targetBase.pace) / 2 + highLoadExtra),
            shooting: cap((curAttrs.shooting + targetBase.shooting) / 2),
            passing: cap((curAttrs.passing + targetBase.passing) / 2),
            dribbling: cap((curAttrs.dribbling + targetBase.dribbling) / 2),
            defending: cap((curAttrs.defending + targetBase.defending) / 2),
            physical: cap((curAttrs.physical + targetBase.physical) / 2 + highLoadExtra),
          };
        } else {
          ovr = Math.min(p.potential, p.ovr + 1);
          if (training.focus === 'DEFINICION') {
            attributes = {
              ...curAttrs,
              shooting: cap(curAttrs.shooting + 3 + highLoadExtra),
              dribbling: cap(curAttrs.dribbling + 1),
            };
          } else if (training.focus === 'PASE_VISION') {
            attributes = {
              ...curAttrs,
              passing: cap(curAttrs.passing + 3 + highLoadExtra),
              dribbling: cap(curAttrs.dribbling + 1),
            };
          } else if (training.focus === 'DEFENSA') {
            attributes = {
              ...curAttrs,
              defending: cap(curAttrs.defending + 3 + highLoadExtra),
              physical: cap(curAttrs.physical + 1),
            };
          } else if (training.focus === 'FISICO') {
            attributes = {
              ...curAttrs,
              physical: cap(curAttrs.physical + 3 + highLoadExtra),
              pace: cap(curAttrs.pace + 2 + highLoadExtra),
            };
          }
        }
        training = { focus: 'NINGUNO', weeksRemaining: 0, totalWeeks: 0 };
      } else {
        training = { ...training, weeksRemaining: rem };
      }
    }

    // High-intensity Monday sharpness boost for fit user players (outside exam months)
    if (
      isUserPlayer &&
      userLoad === 'ALTA' &&
      dayOfWeek === 1 &&
      monthNum !== 6 &&
      monthNum !== 11 &&
      injuredDaysRemaining === 0 &&
      fitness >= 76 &&
      p.ovr < p.potential
    ) {
      const curAttrs = ensurePlayerAttributes(p, meta.sportType);
      attributes = {
        ...curAttrs,
        physical: Math.min(95, curAttrs.physical + 1),
      };
      fitness = Math.max(60, fitness - 3);
    }

    return {
      ...p,
      injuredDaysRemaining,
      fitness,
      ovr,
      position,
      training,
      attributes,
    };
  });

  let nextState: DtCareerState = {
    ...state,
    currentDateISO: nextDateISO,
    players: nextPlayers,
  };

  // 2. Execute any transfers due today
  nextState = executeDueTransfers(nextState);

  // 3. Stage transitions: Transfer Window & Semester 2 (ALL divisions)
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
      threads: [twThread, ...nextState.threads].slice(0, 45),
    };
  }

  if (
    nextState.seasonStage === 'VENTANA_TRASPASOS' &&
    nextDateISO === nextState.transferWindowEndISO
  ) {
    nextState = triggerDeadlineDayEvent(nextState);
  }

  if (
    nextState.seasonStage === 'VENTANA_TRASPASOS' &&
    nextDateISO > nextState.transferWindowEndISO
  ) {
    nextState = scheduleAllDivisionsSecondSemester({
      ...nextState,
      deadlineDay: null,
    });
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
      visualMeta: {
        statHighlight: `${ufroEv.title.toUpperCase()}`,
      },
    };
    const nextThreads = [...nextState.threads];

    // Existing Seleccionados UFRO gain prestige/morale (+4) and slight match wear (-6 fitness) from university selection duty
    if (selected.length > 0) {
      const selectedIdSet = new Set(selected.map((s) => s.id));
      nextState = {
        ...nextState,
        players: nextState.players.map((p) =>
          selectedIdSet.has(p.id)
            ? {
                ...p,
                morale: Math.min(99, p.morale + 4),
                fitness: Math.max(68, p.fitness - 6),
              }
            : p
        ),
      };
    }

    if (selected.length >= meta.maxUfroSelected) {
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
          subject: `¡Exceso de ${meta.maxUfroSelected} Seleccionados UFRO en el plantel!`,
          relatedPlayerId: candidate.id,
          unread: true,
          resolved: false,
          messages: [
            {
              id: `m-uc-${candidate.id}`,
              sender: 'THEM',
              dateISO: nextDateISO,
              text: `Profe, Coordinación me acaba de citar a la Selección UFRO para ${ufroEv.title}. Como ya tenemos ${meta.maxUfroSelected} seleccionados en el equipo, debemos decidir: ¿me pides que rechace la citación para quedarme o me liberas para ir a la selección?`,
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
      newsFeed: [newsItem, ...nextState.newsFeed].slice(0, 42),
      threads: nextThreads.slice(0, 45),
    };
  }

  // 5. Incoming transfer offers for transfer-listed user players (evaluated daily!)
  nextState = generateIncomingTransferOffer(nextState);

  // 5b. Real UFRO university exam weeks (Mondays & Tuesdays) & advance graduation warning
  if (dayOfWeek === 1 || dayOfWeek === 2) {
    nextState = maybeGenerateExamEventThread(nextState);
  }
  if (dayOfWeek === 2 || dayOfWeek === 4 || dayOfWeek === 5) {
    nextState = maybeGenerateDynamicCampusEvent(nextState);
  }
  nextState = evaluateExpiredPromisesOnDay(nextState);
  nextState = maybeGenerateRivalDtPreMatchPost(nextState);
  nextState = maybeSendGraduationWarningThread(nextState);

  // 5d. Advance FC 27 Scouting assignments, monthly Youth Academy & live Board Objectives
  const scoutAdvance = advanceScoutingOneDay(nextState);
  const youthAdvance = advanceMonthlyYouthAcademy(nextState);
  const scoutThreads: DtChatThread[] = scoutAdvance.completedNames.map((playerName, idx) => ({
    id: `thr-scout-done-${nextDateISO}-${idx}`,
    senderRole: 'COORDINACION',
    senderName: 'Red de Ojeadores UFRO',
    subject: `Informe completo: ${playerName}`,
    unread: true,
    resolved: true,
    messages: [
      {
        id: `m-scout-${nextDateISO}-${idx}`,
        sender: 'THEM',
        dateISO: nextDateISO,
        text: `Ya tenemos los datos exactos de ${playerName} en el mercado. Revisa Traspasos para ver su OVR y potencial reales.`,
      },
    ],
  }));
  const reserveUpdate =
    dayOfWeek === 5
      ? advanceReserveLeagueAndAcademy({
          state: { ...nextState, youthAcademy: youthAdvance.youthAcademy },
          roundLabel: `Fecha Filial · ${nextDateISO}`,
        })
      : null;
  const loanReqThread =
    dayOfWeek === 3 ? maybeGenerateLoanRequestThread(nextState) : null;
  const addedThreads = [...scoutThreads, ...(loanReqThread ? [loanReqThread] : [])];

  nextState = {
    ...nextState,
    players: scoutAdvance.players,
    scoutingAssignments: scoutAdvance.scoutingAssignments,
    scoutedPlayerIds: scoutAdvance.scoutedPlayerIds,
    youthAcademy: reserveUpdate ? reserveUpdate.youthAcademy : youthAdvance.youthAcademy,
    reserveLeagueRows: reserveUpdate ? reserveUpdate.reserveLeagueRows : nextState.reserveLeagueRows,
    reserveLeagueMatches: reserveUpdate ? reserveUpdate.reserveLeagueMatches : nextState.reserveLeagueMatches,
    youthLastReportMonth: youthAdvance.youthLastReportMonth,
    threads: addedThreads.length
      ? [...addedThreads, ...nextState.threads].slice(0, 45)
      : nextState.threads,
  };
  nextState = {
    ...nextState,
    boardObjectives: evaluateBoardObjectives(nextState),
  };
  if (dayOfWeek === 5 && !nextState.isSacked) {
    const sackCheck = shouldTriggerSacking(nextState);
    if (sackCheck.sacked) {
      nextState = {
        ...nextState,
        isSacked: true,
        sackedReason: sackCheck.reason,
      };
    }
  }

  // 5c. Pre-match Clásico hype post (1-2 days before a Clásico)
  const upcomingClassic = nextState.matches.find(
    (m) =>
      m.isUserMatch &&
      m.isClassic &&
      !m.played &&
      diffDaysISO(nextDateISO, m.dateISO) >= 1 &&
      diffDaysISO(nextDateISO, m.dateISO) <= 2
  );
  if (upcomingClassic) {
    const hypeId = `news-classic-hype-${upcomingClassic.id}`;
    if (!nextState.newsFeed.some((n) => n.id === hypeId)) {
      const hClub = nextState.clubs.find((c) => c.id === upcomingClassic.homeClubId);
      const aClub = nextState.clubs.find((c) => c.id === upcomingClassic.awayClubId);
      if (hClub && aClub) {
        const classicPost: DtNewsPost = {
          id: hypeId,
          type: 'INSTAGRAM',
          handle: '@notintercarreras',
          authorLabel: 'Previa Clásico UFRO · @notintercarreras',
          title: `¡SE VIENE EL CLÁSICO! ${hClub.sigla} vs ${aClub.sigla} paraliza el campus`,
          body: `Las barras de ${hClub.nombre} y ${aClub.nombre} ya calientan el ambiente en redes. Se espera galería llena (${upcomingClassic.attendance} personas) y el doble de orgullo en juego.`,
          dateISO: nextDateISO,
          likes: 312,
          commentsCount: 64,
          tag: 'CLÁSICO',
          visualMeta: {
            clubSigla: hClub.sigla,
            clubEscudo: hClub.escudo,
            clubColor: hClub.primaryColor,
            rivalSigla: aClub.sigla,
            rivalEscudo: aClub.escudo,
            statHighlight: `CLÁSICO DE FACULTAD · ${upcomingClassic.attendance} EN GALERÍA`,
          },
          comments: [
            {
              handle: `@${hClub.sigla.toLowerCase()}.barra`,
              text: `${hClub.fanChant} 🔥`,
              likes: 41,
            },
          ],
        };
        nextState = {
          ...nextState,
          newsFeed: [classicPost, ...nextState.newsFeed].slice(0, 42),
        };
      }
    }
  }

  // 6. Periodic interactive player minutes concern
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
        threads: [minsThread, ...nextState.threads].slice(0, 45),
      };
    }
  }

  // 7. Simulate ALL AI matches scheduled for today across ALL divisions & competitions
  const todayMatches = nextState.matches.filter(
    (m) => !m.played && m.dateISO === nextDateISO
  );
  const playedAiToday: DtMatch[] = [];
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
    const updated = nextState.matches.find((x) => x.id === m.id);
    if (updated && !updated.isUserMatch) {
      playedAiToday.push(updated);
    }
  }

  // 8. Inject lively campus pulse news/comments on matchdays and Tue/Thu/Sat with anti-repeat memory
  if (playedAiToday.length > 0 || dayOfWeek === 2 || dayOfWeek === 4 || dayOfWeek === 6) {
    const newFeedItems: DtNewsPost[] = [];
    if (playedAiToday.length > 0 || dayOfWeek === 4) {
      const pulse = buildDailyCampusPulsePost(nextState, playedAiToday);
      if (pulse && !nextState.newsFeed.some((n) => n.id === pulse.id)) {
        newFeedItems.push(pulse);
      }
    }
    const richCount = playedAiToday.length > 0 ? 2 : 1;
    const rich = buildRichCampusPulsePosts(nextState, richCount);
    for (const p of rich.posts) {
      if (!nextState.newsFeed.some((n) => n.id === p.id)) {
        newFeedItems.push(p);
      }
    }
    if (newFeedItems.length > 0) {
      nextState = {
        ...nextState,
        newsFeed: [...newFeedItems, ...nextState.newsFeed].slice(0, 65),
        interactionsMeta: {
          ...(nextState.interactionsMeta ?? {}),
          usedNewsTemplateIds: pushUsedTemplateIds(
            nextState.interactionsMeta?.usedNewsTemplateIds,
            rich.usedNewsTemplateIds,
            80
          ),
          usedCommentTemplateIds: pushUsedTemplateIds(
            nextState.interactionsMeta?.usedCommentTemplateIds,
            rich.usedCommentTemplateIds,
            120
          ),
        },
      };
    }
  }

  // 8.5. Annual TOTY Gala Day (Nov 23) — simulate reveal from full season individual stats
  const galaCompletedYears = nextState.totyGalaCompletedYears ?? [];
  if (
    nextDateISO >= `${nextState.seasonYear}-11-23` &&
    !galaCompletedYears.includes(nextState.seasonYear)
  ) {
    // Finish any unplayed AI matches prior to Gala so standings & player stats are complete
    const preGalaUnplayed = nextState.matches.filter(
      (m) => !m.played && (!m.isUserMatch || autoSimUserMatch) && m.dateISO <= `${nextState.seasonYear}-11-23`
    );
    for (const m of preGalaUnplayed) {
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

    const galaAwards = computeSeasonAwards(nextState);
    const prevAwards = nextState.awardsHistory ?? [];
    const mergedAwards = prevAwards.some((a) => a.seasonYear === galaAwards.seasonYear)
      ? prevAwards.map((a) => (a.seasonYear === galaAwards.seasonYear ? galaAwards : a))
      : [...prevAwards, galaAwards];

    const uClub = nextState.clubs.find((c) => c.id === nextState.userClubId);
    const userTotyCount = galaAwards.toty.filter((t) => t.isUserClub).length;
    const fanTag = uClub?.fanClubName ?? 'La hinchada';
    const galaNews: DtNewsPost = {
      id: `news-toty-gala-${nextState.seasonYear}`,
      type: 'INSTAGRAM',
      handle: '@notintercarreras',
      authorLabel: 'Gala Oficial TOTY · NOT F.C',
      title: `¡Noche de Gala! Se revela el Equipo del Año TOTY ${nextState.seasonYear}`,
      body: `${galaAwards.mvp ? `MVP ${nextState.seasonYear}: ${galaAwards.mvp.playerName} (${galaAwards.mvp.clubSigla}). ` : ''}${galaAwards.topScorer ? `Máximo anotador: ${galaAwards.topScorer.playerName} (${galaAwards.topScorer.goalsOrPoints}). ` : ''}${uClub ? `${uClub.nombre} aporta ${userTotyCount} figura(s) al 7 ideal ante la ovación de ${fanTag}.` : ''}`,
      dateISO: nextDateISO,
      likes: 518,
      commentsCount: 94,
      tag: 'GALA TOTY',
      visualMeta: {
        clubSigla: uClub?.sigla,
        clubEscudo: uClub?.escudo,
        clubColor: uClub?.primaryColor ?? '#f59e0b',
        statHighlight: `TOTY ${nextState.seasonYear} · ${userTotyCount} DE ${uClub?.sigla ?? 'TU CLUB'}`,
      },
      comments: uClub
        ? [
            {
              handle: `@${uClub.fanClubName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20) || uClub.sigla.toLowerCase()}`,
              text:
                userTotyCount > 0
                  ? `¡ORGULLO TOTAL! ${userTotyCount} crack(s) en el TOTY ${nextState.seasonYear}. ${uClub.fanClubName} presente en la gala 🏆`
                  : `El próximo año metemos plantel completo al TOTY. ${uClub.fanClubName} sigue firme con ${uClub.sigla} 💪`,
              likes: 64,
            },
          ]
        : undefined,
    };

    nextState = {
      ...nextState,
      awardsHistory: mergedAwards,
      totyGalaPendingYear: nextState.seasonYear,
      totyGalaCompletedYears: [...galaCompletedYears, nextState.seasonYear],
      newsFeed: [galaNews, ...nextState.newsFeed].slice(0, 42),
    };
  }

  // 9. End of season check (Nov 26)
  if (nextDateISO >= `${nextState.seasonYear}-11-26`) {
    // Ensure any unplayed non-user matches are finished so standings & brackets are 100% complete
    const unplayedFinal = nextState.matches.filter((m) => !m.played);
    for (const m of unplayedFinal) {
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
    if (cur.totyGalaPendingYear === cur.seasonYear) return cur;
    if (cur.seasonStage === 'FIN_TEMPORADA') return cur;

    cur = advanceOneDay(cur, false);

    const nextMatchToday = cur.matches.find(
      (m) => m.isUserMatch && !m.played && m.dateISO === cur.currentDateISO
    );
    if (nextMatchToday || cur.totyGalaPendingYear === cur.seasonYear || cur.seasonStage === 'FIN_TEMPORADA') {
      return cur;
    }
    if (cur.currentDateISO === cur.transferWindowStartISO) return cur;
    if (
      cur.deadlineDay &&
      !cur.deadlineDay.dismissed &&
      cur.currentDateISO === cur.transferWindowEndISO
    ) {
      return cur;
    }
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
  contractYears?: number;
  signingBonus?: number;
  releaseClause?: number;
  sellOnPct?: number;
  playoffsBonus?: number;
  titleBonus?: number;
  isPreContract?: boolean;
  swapPlayerId?: string;
  destination?: 'FIRST_TEAM' | 'CANTERA';
}): { state: DtCareerState; error?: string; immediate: boolean } {
  const {
    state,
    playerId,
    fee,
    salary,
    role,
    contractYears = 2,
    signingBonus = 0,
    releaseClause,
    sellOnPct = 0,
    playoffsBonus = 0,
    titleBonus = 0,
    isPreContract = false,
    swapPlayerId,
    destination = 'FIRST_TEAM',
  } = params;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const player = state.players.find((p) => p.id === playerId);
  if (!userClub || !player) {
    return { state, error: 'Jugador o club no encontrado.', immediate: false };
  }
  if (isPreContract && (player.teamId === 'FREE_AGENT' || player.contractYearsLeft > 1)) {
    return {
      state,
      error: 'Solo puedes firmar pre-contratos a $0 con jugadores en su último año de contrato.',
      immediate: false,
    };
  }
  const hasPendingDeal = state.pendingTransfers.some(
    (t) =>
      !t.completed &&
      (t.playerId === player.id ||
        t.swapPlayerId === player.id ||
        (swapPlayerId && (t.playerId === swapPlayerId || t.swapPlayerId === swapPlayerId)))
  );
  if (hasPendingDeal) {
    return {
      state,
      error: 'Ya existe un traspaso acordado pendiente de ventana para este jugador.',
      immediate: false,
    };
  }
  const effectiveFee = isPreContract ? 0 : fee;
  const totalUpfront = effectiveFee + signingBonus;
  if (totalUpfront > userClub.budget) {
    return {
      state,
      error: 'Presupuesto insuficiente para cubrir el traspaso y el bono de firma.',
      immediate: false,
    };
  }

  const swapPlayer = !isPreContract && swapPlayerId
    ? state.players.find((p) => p.id === swapPlayerId && p.teamId === userClub.id)
    : undefined;
  const userSquad = state.players.filter(
    (p) => p.teamId === userClub.id && p.id !== swapPlayer?.id
  );
  if (destination === 'CANTERA') {
    if ((state.youthAcademy ?? []).length >= MAX_CANTERA_SIZE) {
      return {
        state,
        error: `Cantera llena (máx. ${MAX_CANTERA_SIZE} jugadores). Promueve o libera un cupo primero.`,
        immediate: false,
      };
    }
  } else {
    const validation = validateSquadAddition(state.disciplineGroup, userClub, userSquad, player);
    if (!validation.valid) {
      return { state, error: validation.reason, immediate: false };
    }
  }

  const fromClub = state.clubs.find((c) => c.id === player.teamId);
  const twInfo = getActiveTransferWindowInfo(state);
  const immediate = !isPreContract && (twInfo.isOpen || player.teamId === 'FREE_AGENT');
  const nextOpeningStart = getOpeningTransferWindowDates(state.seasonYear + 1).startISO;
  const joinsOnDateISO = isPreContract
    ? nextOpeningStart
    : immediate
      ? state.currentDateISO
      : twInfo.nextOpenISO;

  const deal: DtPendingTransfer = {
    id: `tr-${Date.now()}-${player.id}`,
    playerId: player.id,
    playerName: player.name,
    fromClubId: player.teamId,
    fromClubName: fromClub?.nombre ?? 'Agente Libre',
    toClubId: userClub.id,
    toClubName: userClub.nombre,
    fee: effectiveFee,
    salary,
    role,
    contractYears,
    signingBonus,
    releaseClause,
    sellOnPct: isPreContract ? 0 : sellOnPct,
    playoffsBonus,
    titleBonus,
    isPreContract,
    swapPlayerId: swapPlayer?.id,
    swapPlayerName: swapPlayer?.name,
    destination,
    joinsOnDateISO,
    completed: false,
  };

  const clauseSeasonYear = joinsOnDateISO.startsWith(`${state.seasonYear + 1}-`)
    ? state.seasonYear + 1
    : state.seasonYear;
  const nextPerformanceClauses: DtPerformanceClause[] =
    playoffsBonus > 0 || titleBonus > 0
      ? [
          ...(state.performanceClauses ?? []).filter(
            (cl) => !(cl.playerId === player.id && cl.seasonYear === clauseSeasonYear)
          ),
          {
            id: `cl-${Date.now()}-${player.id}`,
            playerId: player.id,
            playerName: player.name,
            playoffsBonus,
            titleBonus,
            playoffsPaid: false,
            titlePaid: false,
            seasonYear: clauseSeasonYear,
          },
        ]
      : state.performanceClauses ?? [];

  let nextState: DtCareerState = {
    ...state,
    clubs: state.clubs.map((c) => {
      if (c.id === userClub.id) return { ...c, budget: Math.max(0, c.budget - totalUpfront) };
      if (fromClub && effectiveFee > 0 && c.id === fromClub.id) {
        return { ...c, budget: c.budget + effectiveFee };
      }
      return c;
    }),
    pendingTransfers: [...state.pendingTransfers, deal],
    performanceClauses: nextPerformanceClauses,
  };

  if (immediate) {
    nextState = executeDueTransfers(nextState);
  } else {
    const preTrNews: DtNewsPost = {
      id: `news-pretr-${deal.id}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: isPreContract ? 'Mercado UFRO · Pre-contrato' : 'Mercado Intercarreras',
      title: isPreContract
        ? `¡GOLPE DE MERCADO! ${userClub.sigla} asegura a ${player.name} por pre-contrato ($0)`
        : `Preacuerdo cerrado: ${player.name} llegará a ${userClub.sigla}`,
      body: isPreContract
        ? `${userClub.nombre} aprovechó el último año de contrato de ${player.name} en ${fromClub?.nombre ?? 'su club'} y cerró un pre-contrato a costo $0. Se incorporará el ${joinsOnDateISO} por ${contractYears} temporada(s).`
        : `${userClub.nombre} cerró el traspaso de ${player.name}. Se incorporará oficialmente al plantel en la ventana de traspasos (${joinsOnDateISO}).`,
      dateISO: state.currentDateISO,
      likes: isPreContract ? 196 : 142,
      commentsCount: isPreContract ? 34 : 24,
      tag: isPreContract ? 'PRE-CONTRATO' : 'PREACUERDO',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        statHighlight: isPreContract
          ? `PRE-CONTRATO $0 · LLEGA EN ${state.seasonYear + 1}`
          : `LLEGA EL ${joinsOnDateISO}`,
      },
    };
    nextState = {
      ...nextState,
      newsFeed: [preTrNews, ...nextState.newsFeed].slice(0, 42),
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
  const startDateISO = snapToUfroMatchday(`${nextYear}-03-01`, 1);
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const isFemale =
    state.disciplineGroup === 'f7-m' ||
    state.disciplineGroup === 'voley-m' ||
    state.disciplineGroup === 'basquet-3x3-m';

  // 1. Apply ALL real promotions/relegations across ALL divisions (Primera, Segunda & Tercera)
  const movements =
    state.seasonSummary?.divisionMovements ??
    computeDivisionMovements(state.clubs, state.matches, state.disciplineGroup).movements;
  const moveByClubId = new Map(movements.map((m) => [m.clubId, m]));

  let nextClubs = state.clubs.map((c) => {
    const move = meta.hasDivisions ? moveByClubId.get(c.id) : undefined;
    const div: 1 | 2 | 3 = move ? move.toDiv : c.divisionLevel;
    return {
      ...c,
      divisionLevel: div,
      disciplineId: disciplineIdForDivision(state.disciplineGroup, div),
      budget: c.budget + (div === 1 ? 120_000 : div === 2 ? 80_000 : 50_000),
      boardSatisfaction: c.id === targetClubId ? 72 : c.boardSatisfaction,
      fanSatisfaction: c.id === targetClubId ? 70 : c.fanSatisfaction,
    };
  });

  // 2. Snapshot ending season history, age players, return loaned players with OVR/attribute growth, graduate seniors, convert expired contracts to free agents
  const clubByIdBefore = new Map(state.clubs.map((c) => [c.id, c]));
  const leagueChampionsByDiv = new Set<string>();
  const divLevels: Array<1 | 2 | 3> = meta.hasDivisions ? [1, 2, 3] : [1];
  for (const div of divLevels) {
    const standings = computeStandings(state.clubs, state.matches, div);
    if (standings[0]?.clubId) leagueChampionsByDiv.add(standings[0].clubId);
  }
  const cupChampionId = state.copaFacultadChampionId ?? null;
  const endingAwards = (state.awardsHistory ?? []).find((a) => a.seasonYear === state.seasonYear);
  const endingTotyIds = new Set((endingAwards?.toty ?? []).map((t) => t.playerId));

  const carryOverPendingIds = new Set(
    state.pendingTransfers
      .filter((t) => !t.completed)
      .flatMap((t) => (t.swapPlayerId ? [t.playerId, t.swapPlayerId] : [t.playerId]))
  );
  const nextPlayers: DtPlayer[] = [];
  const graduatedPlayers: DtPlayer[] = [];
  for (const p of state.players) {
    const nextAge = p.age + 1;
    const rawGrad = p.yearsToGraduate - 1;
    const hasCarryOverTransfer = carryOverPendingIds.has(p.id);
    if (!hasCarryOverTransfer && (rawGrad <= 0 || nextAge >= 27)) {
      graduatedPlayers.push(p);
      continue;
    }
    const nextGrad = Math.max(1, rawGrad);

    // Record end-of-season snapshot prior to resetting stats / moving club
    const prevClub = clubByIdBefore.get(p.teamId);
    const avgRating = p.stats.pj > 0 ? Number((p.stats.ratingSum / p.stats.pj).toFixed(1)) : 0;
    const snapshot = {
      seasonYear: state.seasonYear,
      clubId: p.teamId,
      clubName: prevClub?.nombre ?? (p.teamId === 'FREE_AGENT' ? 'Agente libre' : p.teamId),
      clubSigla: prevClub?.sigla ?? (p.teamId === 'FREE_AGENT' ? 'LIB' : '---'),
      ovr: p.ovr,
      potential: p.potential,
      pj: p.stats.pj,
      goalsOrPoints: p.stats.goalsOrPoints,
      assistsOrRebounds: p.stats.assistsOrRebounds,
      avgRating,
      ...(leagueChampionsByDiv.has(p.teamId) ? { wonLeague: true } : {}),
      ...(cupChampionId && p.teamId === cupChampionId ? { wonCup: true } : {}),
      ...(endingTotyIds.has(p.id) ? { toty: true } : {}),
    };
    const prevHistory = p.seasonHistory ?? [];
    const nextSeasonHistory = prevHistory.some((h) => h.seasonYear === state.seasonYear)
      ? prevHistory.map((h) => (h.seasonYear === state.seasonYear ? snapshot : h))
      : [...prevHistory, snapshot];

    const returningFromLoan = Boolean(p.loanOriginClubId && (p.loanSeasonsLeft ?? 1) <= 1);
    const nextContract = returningFromLoan
      ? Math.max(1, p.contractYearsLeft)
      : Math.max(0, p.contractYearsLeft - 1);
    const nextTeamId = returningFromLoan
      ? p.loanOriginClubId!
      : nextContract === 0
        ? 'FREE_AGENT'
        : p.teamId;
    const loanGrowth = returningFromLoan
      ? Math.min(Math.max(2, p.potential - p.ovr), p.age <= 20 ? 4 : 3)
      : 0;
    const naturalGrowth = !returningFromLoan && nextAge <= 21 && p.ovr < p.potential ? 1 : 0;
    const totalGrowth = Math.max(0, loanGrowth + naturalGrowth);
    const nextOvr = Math.min(92, Math.min(Math.max(p.ovr, p.potential), p.ovr + totalGrowth));
    const curAttrs = ensurePlayerAttributes(p, meta.sportType);
    const capAttr = (v: number) => Math.max(35, Math.min(97, Math.round(v)));
    const nextAttributes =
      totalGrowth > 0
        ? {
            pace: capAttr(curAttrs.pace + totalGrowth),
            shooting: capAttr(curAttrs.shooting + totalGrowth),
            passing: capAttr(curAttrs.passing + totalGrowth),
            dribbling: capAttr(curAttrs.dribbling + totalGrowth),
            defending: capAttr(curAttrs.defending + totalGrowth),
            physical: capAttr(curAttrs.physical + totalGrowth),
          }
        : curAttrs;

    nextPlayers.push({
      ...p,
      age: nextAge,
      yearsToGraduate: nextGrad,
      contractYearsLeft: nextContract,
      teamId: nextTeamId,
      ovr: nextOvr,
      attributes: nextAttributes,
      recentRatings: [],
      seasonHistory: nextSeasonHistory,
      loanOriginClubId: returningFromLoan ? undefined : p.loanOriginClubId,
      loanedToClubId: returningFromLoan ? undefined : p.loanedToClubId,
      loanSeasonsLeft: returningFromLoan
        ? undefined
        : p.loanSeasonsLeft
          ? p.loanSeasonsLeft - 1
          : undefined,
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

  // Replace every graduated player with a brand-new FREE_AGENT regen keeping position, career & similar potential
  graduatedPlayers.forEach((graduated, idx) => {
    const regen = buildRegenFreeAgentForGraduate({
      graduated,
      nextYear,
      isFemale,
      index: idx,
    });
    nextPlayers.push(regen);
  });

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

  nextClubs = nextClubs.map((c) => {
    const squad = nextPlayers.filter((p) => p.teamId === c.id);
    return {
      ...c,
      strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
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
  const stayedAtSameClub = targetClubId === state.userClubId;
  const nextSeasonsAtClub = stayedAtSameClub
    ? (state.seasonsAtCurrentClub ?? 1) + 1
    : 1;
  const lastHistory = state.seasonHistory?.[state.seasonHistory.length - 1];

  const friendlyDates = getPreseasonFriendlyDates(nextYear);
  const friendlyRivals = nextClubs.filter((c) => c.id !== userClub.id).slice(0, 3);
  const friendlyMatches: DtMatch[] = friendlyRivals.map((rival, idx) => ({
    id: `m-${nextYear}-pre-${idx + 1}-${rival.id}`,
    seasonYear: nextYear,
    dateISO: friendlyDates[idx] ?? snapToUfroMatchday(`${nextYear}-03-05`, 1),
    time: `${16 + idx}:00`,
    competition: 'AMISTOSO',
    roundLabel: `Amistoso de Pretemporada ${idx + 1}`,
    divisionLevel: userClub.divisionLevel,
    homeClubId: idx % 2 === 0 ? userClub.id : rival.id,
    awayClubId: idx % 2 === 0 ? rival.id : userClub.id,
    played: false,
    homeScore: 0,
    awayScore: 0,
    periodScores: [],
    attendance: 95 + idx * 25,
    highlights: [],
    isUserMatch: true,
  }));

  const matches = [...friendlyMatches, ...leagueMatches, ...copaMatches].sort((a, b) =>
    a.dateISO.localeCompare(b.dateISO)
  );

  const userSquad = nextPlayers.filter((p) => p.teamId === userClub.id);
  const threads = stayedAtSameClub
    ? buildContinuityThreads({
        manager: nextManager,
        club: userClub,
        squad: userSquad,
        startDateISO,
        seasonYear: nextYear,
        seasonsAtClub: nextSeasonsAtClub,
        previousFinishPos: state.seasonSummary?.leaguePosition ?? lastHistory?.leaguePosition,
        previousPromoted: state.seasonSummary?.promoted ?? lastHistory?.promoted,
        previousRelegated: state.seasonSummary?.relegated ?? lastHistory?.relegated,
        previousTitles: lastHistory?.titlesWon,
      })
    : buildInitialThreads(nextManager, userClub, userSquad, startDateISO);
  const newsFeed = stayedAtSameClub
    ? buildContinuityNewsFeed({
        manager: nextManager,
        userClub,
        allClubs: nextClubs,
        startDateISO,
        seasonYear: nextYear,
        seasonsAtClub: nextSeasonsAtClub,
        previousFinishPos: state.seasonSummary?.leaguePosition ?? lastHistory?.leaguePosition,
        previousTitles: lastHistory?.titlesWon,
      })
    : buildInitialNewsFeed(nextManager, userClub, nextClubs, startDateISO);
  const calendarEvents = buildSeasonCalendarEvents(nextYear, matches, userClub.id, nextClubs);

  const carryOverPending = state.pendingTransfers.filter((t) => !t.completed);

  const nextDraft: DtCareerState = {
    ...state,
    phase: 'hub',
    activeTab: 'central',
    seasonYear: nextYear,
    currentDateISO: startDateISO,
    transferWindowStartISO: `${nextYear}-07-20`,
    transferWindowEndISO: `${nextYear}-07-27`,
    openingTransferWindowStartISO: getOpeningTransferWindowDates(nextYear).startISO,
    openingTransferWindowEndISO: getOpeningTransferWindowDates(nextYear).endISO,
    dorsalMigrationVersion: 1,
    manager: nextManager,
    userClubId: userClub.id,
    clubs: nextClubs,
    matches,
    threads,
    newsFeed,
    pendingTransfers: carryOverPending,
    calendarEvents,
    settings: {
      ...state.settings,
      primaryColor: userClub.primaryColor,
      awayColor: userClub.awayColor,
      kitPattern: userClub.kitPattern,
      fanClubName: userClub.fanClubName,
      fanChant: userClub.fanChant ?? state.settings.fanChant,
      stadiumName: userClub.stadiumName ?? state.settings.stadiumName,
    },
    seasonStage: 'SEMESTRE_1',
    copaFacultadChampionId: null,
    seasonSummary: null,
    totyGalaPendingYear: null,
    activeSponsor: null,
    performanceClauses: (state.performanceClauses ?? []).filter(
      (cl) => cl.seasonYear >= nextYear
    ),
    interactionsMeta: {
      recentEventKeys: state.interactionsMeta?.recentEventKeys ?? [],
      preMatchPressMatchIds: [],
      rivalHeatByClubId: state.interactionsMeta?.rivalHeatByClubId ?? {},
      rivalBanterMatchIds: [],
      triggeredDeadlineYears: state.interactionsMeta?.triggeredDeadlineYears ?? [],
    },
    deadlineDay: null,
    promises:
      stayedAtSameClub
        ? (state.promises ?? []).filter((pr) => pr.status !== 'ACTIVE')
        : [],
    seasonsAtCurrentClub: nextSeasonsAtClub,
    lastClubChangeDateISO: stayedAtSameClub ? state.lastClubChangeDateISO : startDateISO,
    staff: stayedAtSameClub && state.staff?.length ? state.staff : buildDefaultStaff(userClub.divisionLevel),
    isSacked: false,
    sackedReason: undefined,
    preseasonFriendliesPlayed: 0,
    midSeasonJobOffers: [],
    players: nextPlayers.map((p) => ({
      ...p,
      yellowCardsSeason: 0,
      suspendedMatchesRemaining: 0,
      sharpness: 68,
    })),
  };

  const withCarriedTransfers = executeDueTransfers(nextDraft);

  return {
    ...withCarriedTransfers,
    boardObjectives: evaluateBoardObjectives(withCarriedTransfers),
    mechonesTrial: generateMechonesTrial(withCarriedTransfers),
  };
}

export function prepareFarewellMatch(state: DtCareerState): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const farewellClubId = `farewell-fc-${state.id}`;
  const farewellClubName = `${state.manager.name} FC`;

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
    awayColor: '#1e1b4b',
    kitPattern: 'sash',
    fanClubName: `Hinchada de ${state.manager.name}`,
    fanChant: `¡Gracias profe ${state.manager.name}, leyenda UFRO!`,
    stadiumName: 'Cancha Principal Campus Andrés Bello',
    boardSatisfaction: 100,
    fanSatisfaction: 100,
    strengthOvr: getClubAverageOvr(farewellPlayers, farewellClubId),
    tactics: buildDefaultTactics(farewellPlayers, meta.sportType),
  };

  const farewellMatch: DtMatch = {
    id: `m-farewell-${state.seasonYear}`,
    seasonYear: state.seasonYear,
    dateISO: snapToUfroMatchday(`${state.seasonYear}-11-29`, 1),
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
