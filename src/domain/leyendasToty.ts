import type { LeyendasAwardRecord } from '../types/tournament';
import type { LeyendasSportKey, LeyendasStats } from './leyendasEngine';
import type { LeyendasFocusTier } from './leyendasFocusCards';

export interface LeyendasTotySelection {
  won: boolean;
  year: number;
  sportKey: LeyendasSportKey;
  sportLabel: string;
  formationLabel: string;
  positionCode: string;
  positionLabel: string;
  divisionLabel: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  playerOvr: number;
  individualRating: number; // 1.0 .. 10.0 match-rating style (e.g. 8.9)
  annualScore: number; // 0 .. 100 internal composite
  communityVoteShare: number; // e.g. 42..86 %
  statHighlight: string;
  wonWithoutTitle: boolean;
  narrative: string;
  awardRecord: LeyendasAwardRecord;
}

const SPORT_FORMATION_META: Record<
  LeyendasSportKey,
  { sportLabel: string; formationLabel: string }
> = {
  futbol: { sportLabel: 'Fútbol 7', formationLabel: '1-2-2-2' },
  basquet: { sportLabel: 'Básquetbol', formationLabel: 'Quinteto Ideal' },
  voley: { sportLabel: 'Voleibol', formationLabel: '6 + Líbero' },
};

const POSITION_DISPLAY_LABEL: Record<string, string> = {
  DEL: 'Delantero/a',
  MED: 'Mediocampista',
  DEF: 'Defensa',
  ARQ: 'Arquero/a',
  BASE: 'Base',
  ESC: 'Escolta',
  ALA: 'Alero',
  PIV: 'Pívot',
  ARM: 'Armador/a',
  PUN: 'Punta',
  CEN: 'Central',
  LIB: 'Líbero',
};

export function isTotyAwardTitle(title: string): boolean {
  const lower = title.toLowerCase();
  return lower.includes('toty') || lower.includes('equipo ideal') || lower.includes('team of the year');
}

export function countTotyAwards(awards: LeyendasAwardRecord[]): number {
  return awards.filter((a) => isTotyAwardTitle(a.title)).length;
}

/**
 * Computes a position-fair 0..32 statistical production score for a single semester.
 * Normalized against each position's expected output so defenders, goalkeepers,
 * liberos, centers, and point guards have the exact same TOTY opportunity as scorers.
 */
function computePositionProductionScore(params: {
  sportKey: LeyendasSportKey;
  pos: string;
  semStats: LeyendasStats;
  ovr: number;
  momentSuccess: boolean;
  momentum: number;
}): { score: number; statHighlight: string } {
  const { sportKey, pos, semStats, ovr, momentSuccess, momentum } = params;
  const clamp32 = (v: number) => Math.max(0, Math.min(32, v));

  if (sportKey === 'futbol') {
    if (pos === 'DEL') {
      const raw = semStats.g * 2.7 + semStats.a * 1.8;
      return {
        score: clamp32(raw),
        statHighlight: `${semStats.g} goles · ${semStats.a} asist. en ${semStats.m} PJ`,
      };
    }
    if (pos === 'MED') {
      const raw = semStats.a * 3.1 + semStats.g * 2.5;
      return {
        score: clamp32(raw),
        statHighlight: `${semStats.a} asist. · ${semStats.g} goles en ${semStats.m} PJ`,
      };
    }
    if (pos === 'DEF') {
      // Defenders are judged on duels/interceptions/clean solidity (scaled from OVR + form) plus goal/assist contribution
      const cleanSolidity = Math.max(0, (ovr - 64) * 0.72) + (momentSuccess ? 6 : 1) + Math.max(0, momentum) * 2.2;
      const contrib = semStats.g * 3.2 + semStats.a * 2.4;
      const cleanSheets = Math.min(semStats.m, Math.max(1, Math.round(semStats.m * (0.32 + Math.max(0, ovr - 70) * 0.015))));
      return {
        score: clamp32(cleanSolidity + contrib),
        statHighlight: `${cleanSheets} vallas invictas · ${semStats.g + semStats.a} part. de gol`,
      };
    }
    // ARQ
    const savePct = Math.min(93, Math.max(68, Math.round(70 + (ovr - 66) * 0.85 + (momentSuccess ? 4 : 0))));
    const cleanSheets = Math.min(semStats.m, Math.max(1, Math.round(semStats.m * (0.38 + Math.max(0, ovr - 70) * 0.016))));
    const keeperBase = Math.max(0, (ovr - 63) * 0.85) + (momentSuccess ? 7 : 1) + Math.max(0, momentum) * 2.4 + semStats.a * 2.0;
    return {
      score: clamp32(keeperBase),
      statHighlight: `${cleanSheets} vallas invictas · ${savePct}% atajadas`,
    };
  }

  if (sportKey === 'basquet') {
    const m = Math.max(1, semStats.m);
    const ppg = (semStats.pts / m).toFixed(1);
    const rpg = (semStats.reb / m).toFixed(1);
    const apg = (semStats.ast / m).toFixed(1);
    if (pos === 'BASE') {
      const raw = semStats.ast * 0.45 + semStats.pts * 0.14;
      return {
        score: clamp32(raw),
        statHighlight: `${ppg} PTS · ${apg} AST por partido`,
      };
    }
    if (pos === 'ESC') {
      const raw = semStats.pts * 0.21 + semStats.ast * 0.24;
      return {
        score: clamp32(raw),
        statHighlight: `${ppg} PTS · ${apg} AST por partido`,
      };
    }
    if (pos === 'ALA') {
      const raw = semStats.pts * 0.16 + semStats.reb * 0.24 + semStats.ast * 0.2;
      return {
        score: clamp32(raw),
        statHighlight: `${ppg} PTS · ${rpg} REB por partido`,
      };
    }
    // PIV
    const raw = semStats.reb * 0.26 + semStats.blk * 0.9 + semStats.pts * 0.11;
    return {
      score: clamp32(raw),
      statHighlight: `${ppg} PTS · ${rpg} REB · ${semStats.blk} tapones`,
    };
  }

  // Voleibol
  if (pos === 'ARM') {
    const raw = semStats.ast * 0.21 + semStats.ace * 0.75 + semStats.pts * 0.15;
    return {
      score: clamp32(raw),
      statHighlight: `${semStats.ast} armados clave · ${semStats.ace} aces`,
    };
  }
  if (pos === 'PUN') {
    const raw = semStats.pts * 0.28 + semStats.ace * 0.65 + semStats.blk * 0.45;
    return {
      score: clamp32(raw),
      statHighlight: `${semStats.pts} pts ataque · ${semStats.ace} aces`,
    };
  }
  if (pos === 'CEN') {
    const raw = semStats.blk * 0.85 + semStats.pts * 0.19;
    return {
      score: clamp32(raw),
      statHighlight: `${semStats.blk} bloqueos · ${semStats.pts} pts`,
    };
  }
  // LIB
  const receptionPct = Math.min(95, Math.max(72, Math.round(74 + (ovr - 66) * 0.8 + (momentSuccess ? 4 : 0))));
  const raw = semStats.ast * 0.25 + Math.max(0, (ovr - 65) * 0.55) + (momentSuccess ? 5 : 1);
  return {
    score: clamp32(raw),
    statHighlight: `${semStats.ast} defensas/recepciones · ${receptionPct}% eficiencia`,
  };
}

/**
 * Computes a single semester's 0..100 individual performance score
 * independent of collective team standings or titles.
 */
export function computeSemesterIndividualScore(params: {
  sportKey: LeyendasSportKey;
  pos: string;
  ovr: number;
  semStats: LeyendasStats;
  momentSuccess: boolean;
  gauntletRoundsCleared?: number;
  momentum: number;
  focusTier: LeyendasFocusTier;
  sufferedInjury: boolean;
}): { score: number; statHighlight: string } {
  const { score: prodScore, statHighlight } = computePositionProductionScore({
    sportKey: params.sportKey,
    pos: params.pos,
    semStats: params.semStats,
    ovr: params.ovr,
    momentSuccess: params.momentSuccess,
    momentum: params.momentum,
  });

  // OVR contribution (max ~54 pts at 92 OVR)
  const ovrScore = Math.max(0, Math.min(58, (params.ovr - 60) * 1.68));

  // Clutch & form contribution (independent of winning the trophy)
  let clutchScore = params.momentSuccess ? 8 : 0;
  if ((params.gauntletRoundsCleared ?? 0) >= 2) {
    clutchScore = Math.max(clutchScore, 11);
  }
  const momentumBonus =
    params.momentum >= 2 ? 6 : params.momentum === 1 ? 3 : params.momentum <= -1 ? -4 : 0;
  const focusBonus =
    params.focusTier === 'ESPECIAL'
      ? 6
      : params.focusTier === 'ORO'
      ? 3
      : params.focusTier === 'PLATA'
      ? 1
      : 0;
  const injuryPenalty = params.sufferedInjury ? (params.ovr >= 86 ? -8 : -13) : 0;

  const total = Math.max(
    0,
    Math.min(100, ovrScore + prodScore + clutchScore + momentumBonus + focusBonus + injuryPenalty)
  );
  return { score: total, statHighlight };
}

/**
 * Evaluates whether the player earns a spot in the official Intercarreras UFRO
 * Team of the Year (TOTY) at the end of Semester 2.
 *
 * Strictly based on INDIVIDUAL performance in any position — does NOT require
 * winning the Intercarreras championship or even making the final.
 */
export function evaluateTotySelection(params: {
  year: number;
  sportKey: LeyendasSportKey;
  pos: string;
  ovr: number;
  divisionLabel: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  semStats: LeyendasStats;
  s1IndividualScore?: number | null;
  momentSuccess: boolean;
  gauntletRoundsCleared?: number;
  momentum: number;
  focusTier: LeyendasFocusTier;
  sufferedInjury: boolean;
  matchesPlayed: number;
  wonChampionship: boolean;
  traitBonus?: number;
  hypeScoreBonus?: number;
  hypeVoteBonus?: number;
  rng?: () => number;
}): LeyendasTotySelection | null {
  const rng = params.rng ?? Math.random;

  // Severe injury missing almost all matches prevents annual TOTY selection
  if (params.sufferedInjury && params.matchesPlayed <= 2) {
    return null;
  }

  const s2Eval = computeSemesterIndividualScore({
    sportKey: params.sportKey,
    pos: params.pos,
    ovr: params.ovr,
    semStats: params.semStats,
    momentSuccess: params.momentSuccess,
    gauntletRoundsCleared: params.gauntletRoundsCleared,
    momentum: params.momentum,
    focusTier: params.focusTier,
    sufferedInjury: params.sufferedInjury,
  });

  const baseAnnualScore =
    typeof params.s1IndividualScore === 'number' && Number.isFinite(params.s1IndividualScore)
      ? params.s1IndividualScore * 0.35 + s2Eval.score * 0.65
      : s2Eval.score;
  const annualScore = Math.min(
    100,
    baseAnnualScore + (params.traitBonus ?? 0) + (params.hypeScoreBonus ?? 0)
  );

  // Minimum individual standard: standout level (OVR >= 73 and strong annual performance >= 66)
  if (params.ovr < 73 || annualScore < 66) {
    return null;
  }

  // Smooth probability: 24% at score 66 -> 95% at 81 -> 100% guaranteed at >= 82
  const winChance =
    annualScore >= 82
      ? 1
      : Math.min(0.96, 0.24 + ((annualScore - 66) / 16) * 0.72);

  if (rng() >= winChance) {
    return null;
  }

  const meta = SPORT_FORMATION_META[params.sportKey];
  const positionLabel = POSITION_DISPLAY_LABEL[params.pos] ?? params.pos;
  const individualRating = Number(
    Math.min(9.9, Math.max(7.6, 7.2 + (annualScore - 62) * 0.072)).toFixed(1)
  );
  const communityVoteShare = Math.min(
    91,
    Math.max(
      41,
      Math.round(40 + (annualScore - 64) * 1.15 + (params.hypeVoteBonus ?? 0) + rng() * 6)
    )
  );
  const wonWithoutTitle = !params.wonChampionship;

  const narrative = wonWithoutTitle
    ? `Aunque ${params.clubName} no levantó el título colectivo, tu rendimiento individual como ${positionLabel} arrasó en la votación oficial de los TOTYs ${params.year}.`
    : `Coronaste una temporada inolvidable con ${params.clubName} y fuiste elegido en el ${meta.formationLabel} oficial de los TOTYs ${params.year}.`;

  const awardRecord: LeyendasAwardRecord = {
    id: `toty-${params.year}`,
    title: `TOTY ${params.year} · ${positionLabel}`,
    year: params.year,
  };

  return {
    won: true,
    year: params.year,
    sportKey: params.sportKey,
    sportLabel: meta.sportLabel,
    formationLabel: meta.formationLabel,
    positionCode: params.pos,
    positionLabel,
    divisionLabel: params.divisionLabel,
    clubName: params.clubName,
    clubSigla: params.clubSigla,
    clubEscudo: params.clubEscudo,
    playerOvr: params.ovr,
    individualRating,
    annualScore: Math.round(annualScore),
    communityVoteShare,
    statHighlight: s2Eval.statHighlight,
    wonWithoutTitle,
    narrative,
    awardRecord,
  };
}

export interface LeyendasTotyLineupSlot {
  slotId: string;
  row: number; // 0 = front/attack, 1 = mid, 2 = back/defense, 3 = keeper/libero
  positionCode: string;
  positionLabel: string;
  playerName: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  ovr: number;
  rating: number;
  statLine?: string;
  isPlayer: boolean;
  isRealPlatformPlayer: boolean;
  isRival?: boolean;
}

const FORMATION_TEMPLATES: Record<
  LeyendasSportKey,
  Array<{ slotId: string; row: number; posCode: string; label: string }>
> = {
  futbol: [
    { slotId: 'del-1', row: 0, posCode: 'DEL', label: 'Delantero' },
    { slotId: 'del-2', row: 0, posCode: 'DEL', label: 'Delantero' },
    { slotId: 'med-1', row: 1, posCode: 'MED', label: 'Mediocampista' },
    { slotId: 'med-2', row: 1, posCode: 'MED', label: 'Mediocampista' },
    { slotId: 'def-1', row: 2, posCode: 'DEF', label: 'Defensa' },
    { slotId: 'def-2', row: 2, posCode: 'DEF', label: 'Defensa' },
    { slotId: 'arq-1', row: 3, posCode: 'ARQ', label: 'Arquero' },
  ],
  basquet: [
    { slotId: 'piv-1', row: 0, posCode: 'PIV', label: 'Pívot' },
    { slotId: 'ala-1', row: 1, posCode: 'ALA', label: 'Ala-Pívot' },
    { slotId: 'ala-2', row: 1, posCode: 'ALA', label: 'Alero' },
    { slotId: 'esc-1', row: 2, posCode: 'ESC', label: 'Escolta' },
    { slotId: 'base-1', row: 2, posCode: 'BASE', label: 'Base' },
  ],
  voley: [
    { slotId: 'pun-1', row: 0, posCode: 'PUN', label: 'Punta' },
    { slotId: 'cen-1', row: 0, posCode: 'CEN', label: 'Central' },
    { slotId: 'pun-2', row: 0, posCode: 'PUN', label: 'Opuesto' },
    { slotId: 'arm-1', row: 1, posCode: 'ARM', label: 'Armador' },
    { slotId: 'cen-2', row: 1, posCode: 'CEN', label: 'Central' },
    { slotId: 'pun-3', row: 1, posCode: 'PUN', label: 'Punta' },
    { slotId: 'lib-1', row: 2, posCode: 'LIB', label: 'Líbero' },
  ],
};

const FALLBACK_STARS_MALE = [
  'Benjamín Paredes',
  'Matías Valdivia',
  'Lucas Morales',
  'Nicolás Sepúlveda',
  'Joaquín Fuentealba',
  'Martín Huenchuleo',
  'Ignacio Riffo',
  'Gabriel Salgado',
];

const FALLBACK_STARS_FEMALE = [
  'Valentina Millapán',
  'Sofía Contreras',
  'Antonia Figueroa',
  'Camila Sepúlveda',
  'Catalina Riquelme',
  'Javiera Alarcón',
  'Martina Sanhueza',
  'Florencia Carrasco',
];

interface TeamWeeklyForm {
  pj: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  cleanSheets: number;
  playoffBonus: number;
  formScore: number; // 0..40 team merit factor
}

function normalizePosToCode(rawPos: string | undefined, sportKey: LeyendasSportKey): string {
  const p = (rawPos ?? '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (sportKey === 'futbol') {
    if (p.includes('ARQ') || p.includes('POR') || p.includes('GK')) return 'ARQ';
    if (p.includes('DEF') || p.includes('LAT') || p.includes('CEN') || p.includes('ZAG') || p.includes('DF')) return 'DEF';
    if (p.includes('MED') || p.includes('VOL') || p.includes('ENG') || p.includes('MC') || p.includes('MI')) return 'MED';
    if (p.includes('DEL') || p.includes('EXT') || p.includes('ATA') || p.includes('PUN') || p.includes('DC')) return 'DEL';
    return '';
  }
  if (sportKey === 'basquet') {
    if (p.includes('PIV') || p.includes('CEN') || p.includes('POST')) return 'PIV';
    if (p.includes('ALA') || p.includes('ALE') || p.includes('SF') || p.includes('PF')) return 'ALA';
    if (p.includes('ESC') || p.includes('SG') || p.includes('TIR')) return 'ESC';
    if (p.includes('BAS') || p.includes('PG') || p.includes('ARM')) return 'BASE';
    return '';
  }
  if (p.includes('LIB')) return 'LIB';
  if (p.includes('ARM') || p.includes('LEV')) return 'ARM';
  if (p.includes('CEN') || p.includes('BLO')) return 'CEN';
  if (p.includes('PUN') || p.includes('OPU') || p.includes('ATA') || p.includes('REM')) return 'PUN';
  return '';
}

function computeTeamWeeklyForms(
  matches: Array<{
    status: string;
    fase?: string;
    homeTeamId: string;
    awayTeamId: string;
    homeScore: number;
    awayScore: number;
  }>
): Map<string, TeamWeeklyForm> {
  const map = new Map<string, TeamWeeklyForm>();
  const ensure = (id: string): TeamWeeklyForm => {
    let cur = map.get(id);
    if (!cur) {
      cur = {
        pj: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        cleanSheets: 0,
        playoffBonus: 0,
        formScore: 12,
      };
      map.set(id, cur);
    }
    return cur;
  };

  for (const m of matches) {
    if (m.status !== 'FINALIZADO') continue;
    const home = ensure(m.homeTeamId);
    const away = ensure(m.awayTeamId);

    home.pj += 1;
    away.pj += 1;
    home.goalsFor += m.homeScore;
    home.goalsAgainst += m.awayScore;
    away.goalsFor += m.awayScore;
    away.goalsAgainst += m.homeScore;

    if (m.awayScore === 0) home.cleanSheets += 1;
    if (m.homeScore === 0) away.cleanSheets += 1;

    if (m.homeScore > m.awayScore) {
      home.wins += 1;
      away.losses += 1;
    } else if (m.awayScore > m.homeScore) {
      away.wins += 1;
      home.losses += 1;
    } else {
      home.draws += 1;
      away.draws += 1;
    }

    const phasePts =
      m.fase === 'Final'
        ? 8
        : m.fase === 'Semifinal'
        ? 5
        : m.fase === 'Cuartos'
        ? 3
        : m.fase === 'Octavos'
        ? 1.5
        : 0;
    if (phasePts > 0) {
      home.playoffBonus = Math.max(home.playoffBonus, phasePts);
      away.playoffBonus = Math.max(away.playoffBonus, phasePts);
    }
  }

  for (const form of map.values()) {
    const winRate = form.pj > 0 ? (form.wins + form.draws * 0.35) / form.pj : 0.4;
    const diffPerGame = form.pj > 0 ? (form.goalsFor - form.goalsAgainst) / form.pj : 0;
    form.formScore = Math.max(
      0,
      Math.min(40, winRate * 24 + Math.max(-6, Math.min(8, diffPerGame * 2)) + form.playoffBonus)
    );
  }

  return map;
}

/**
 * Builds the complete official Team of the Year (TOTY) starting lineup for the player's
 * sport & year, strictly selecting real platform players who actually performed week-by-week
 * (match events, weekly consistency, stats, and team form), preventing inactive or weak-team
 * fillers from slipping into the TOTY XI/Quintet.
 */
export function buildTotyAnnualLineup(params: {
  selection: LeyendasTotySelection;
  playerName: string;
  branch: 'hombre' | 'mujer';
  allClubs: Array<{
    id: string;
    realTeamId?: string;
    name: string;
    sigla: string;
    escudo?: string;
    sportKey: LeyendasSportKey;
    branch: 'hombre' | 'mujer';
    ovr: number;
  }>;
  realPlayers: Array<{
    id: string;
    teamId: string;
    nombre: string;
    apellidoPaterno?: string;
    apellido?: string;
    posicion?: string;
    esSeleccionadoUfro?: boolean;
    stats?: {
      partidosJugados?: number;
      goles?: number;
      asistencias?: number;
      tarjetasAmarillas?: number;
      tarjetasRojas?: number;
      puntos?: number;
      rebotes?: number;
      triples?: number;
      faltas?: number;
      aces?: number;
      bloqueos?: number;
    };
  }>;
  matches?: Array<{
    id: string;
    status: string;
    fase?: string;
    homeTeamId: string;
    awayTeamId: string;
    homeScore: number;
    awayScore: number;
    events?: Array<{
      playerId?: string;
      type: string;
      pointsDelta?: number;
    }>;
    attendance?: {
      homePresentIds?: string[];
      awayPresentIds?: string[];
    };
  }>;
  rivalCandidate?: {
    name: string;
    clubName: string;
    clubSigla: string;
    clubEscudo?: string;
    ovr: number;
  } | null;
}): LeyendasTotyLineupSlot[] {
  const { selection, playerName, branch, allClubs, realPlayers } = params;
  const matches = params.matches ?? [];
  const template = FORMATION_TEMPLATES[selection.sportKey];

  const teamForms = computeTeamWeeklyForms(matches);

  // Rank clubs by real weekly form first, then OVR
  const matchingClubs = allClubs
    .filter((c) => c.sportKey === selection.sportKey && c.branch === branch)
    .sort((a, b) => {
      const formA = a.realTeamId ? (teamForms.get(a.realTeamId)?.formScore ?? 0) : 0;
      const formB = b.realTeamId ? (teamForms.get(b.realTeamId)?.formScore ?? 0) : 0;
      if (Math.abs(formB - formA) >= 2) return formB - formA;
      return b.ovr - a.ovr;
    });

  const clubByRealId = new Map(
    matchingClubs.filter((c) => c.realTeamId).map((c) => [c.realTeamId!, c])
  );

  // Aggregate per-player week-by-week impact from finalized match events & attendance
  const playerMatchImpact = new Map<
    string,
    {
      impactWeeks: number;
      attendedWeeks: number;
      eventGoles: number;
      eventAsist: number;
      eventPts: number;
      eventReb: number;
      eventTri: number;
      eventAce: number;
      eventBlq: number;
      eventRojas: number;
    }
  >();

  for (const m of matches) {
    if (m.status !== 'FINALIZADO') continue;
    const impactedInThisMatch = new Set<string>();

    const presentIds = [
      ...(m.attendance?.homePresentIds ?? []),
      ...(m.attendance?.awayPresentIds ?? []),
    ];
    for (const pid of presentIds) {
      let rec = playerMatchImpact.get(pid);
      if (!rec) {
        rec = {
          impactWeeks: 0,
          attendedWeeks: 0,
          eventGoles: 0,
          eventAsist: 0,
          eventPts: 0,
          eventReb: 0,
          eventTri: 0,
          eventAce: 0,
          eventBlq: 0,
          eventRojas: 0,
        };
        playerMatchImpact.set(pid, rec);
      }
      rec.attendedWeeks += 1;
    }

    for (const ev of m.events ?? []) {
      if (!ev.playerId) continue;
      let rec = playerMatchImpact.get(ev.playerId);
      if (!rec) {
        rec = {
          impactWeeks: 0,
          attendedWeeks: 0,
          eventGoles: 0,
          eventAsist: 0,
          eventPts: 0,
          eventReb: 0,
          eventTri: 0,
          eventAce: 0,
          eventBlq: 0,
          eventRojas: 0,
        };
        playerMatchImpact.set(ev.playerId, rec);
      }
      switch (ev.type) {
        case 'GOL':
          rec.eventGoles += 1;
          impactedInThisMatch.add(ev.playerId);
          break;
        case 'ASISTENCIA':
          rec.eventAsist += 1;
          impactedInThisMatch.add(ev.playerId);
          break;
        case 'PUNTO_1':
          rec.eventPts += ev.pointsDelta ?? 1;
          impactedInThisMatch.add(ev.playerId);
          break;
        case 'PUNTO_2':
          rec.eventPts += ev.pointsDelta ?? 2;
          impactedInThisMatch.add(ev.playerId);
          break;
        case 'PUNTO_3':
          rec.eventPts += ev.pointsDelta ?? 3;
          rec.eventTri += 1;
          impactedInThisMatch.add(ev.playerId);
          break;
        case 'REBOTE':
          rec.eventReb += 1;
          impactedInThisMatch.add(ev.playerId);
          break;
        case 'PUNTO_VOLEY':
          rec.eventPts += ev.pointsDelta ?? 1;
          impactedInThisMatch.add(ev.playerId);
          break;
        case 'ACE':
          rec.eventAce += 1;
          rec.eventPts += ev.pointsDelta ?? 1;
          impactedInThisMatch.add(ev.playerId);
          break;
        case 'BLOQUEO':
          rec.eventBlq += 1;
          rec.eventPts += ev.pointsDelta ?? 1;
          impactedInThisMatch.add(ev.playerId);
          break;
        case 'ROJA':
          rec.eventRojas += 1;
          break;
        default:
          break;
      }
    }

    for (const pid of impactedInThisMatch) {
      const rec = playerMatchImpact.get(pid);
      if (rec) rec.impactWeeks += 1;
    }
  }

  // Find which slot receives the user's player
  let playerSlotIdx = template.findIndex((t) => t.posCode === selection.positionCode);
  if (playerSlotIdx === -1) playerSlotIdx = 0;

  const selfNorm = playerName.trim().toLowerCase();

  interface ScoredRealCandidate {
    name: string;
    club: (typeof matchingClubs)[number];
    posCode: string;
    meritScore: number;
    hasWeeklyOutput: boolean;
    ovr: number;
    rating: number;
    statLine: string;
  }

  const scoredCandidates: ScoredRealCandidate[] = realPlayers
    .filter((p) => {
      const club = clubByRealId.get(p.teamId);
      const surname = p.apellidoPaterno ?? p.apellido ?? '';
      const full = `${p.nombre} ${surname}`.trim().toLowerCase();
      return Boolean(club) && full.length > 2 && full !== selfNorm;
    })
    .map((p) => {
      const club = clubByRealId.get(p.teamId)!;
      const surname = p.apellidoPaterno ?? p.apellido ?? '';
      const fullName = `${p.nombre} ${surname}`.trim();
      const posCode = normalizePosToCode(p.posicion, selection.sportKey);
      const st = p.stats ?? {};
      const ev = playerMatchImpact.get(p.id);
      const teamForm = teamForms.get(p.teamId);

      const goles = Math.max(st.goles ?? 0, ev?.eventGoles ?? 0);
      const asist = Math.max(st.asistencias ?? 0, ev?.eventAsist ?? 0);
      const pts = Math.max(st.puntos ?? 0, ev?.eventPts ?? 0);
      const reb = Math.max(st.rebotes ?? 0, ev?.eventReb ?? 0);
      const tri = Math.max(st.triples ?? 0, ev?.eventTri ?? 0);
      const ace = Math.max(st.aces ?? 0, ev?.eventAce ?? 0);
      const blq = Math.max(st.bloqueos ?? 0, ev?.eventBlq ?? 0);
      const rojas = Math.max(st.tarjetasRojas ?? 0, ev?.eventRojas ?? 0);
      const pj = Math.max(st.partidosJugados ?? 0, ev?.attendedWeeks ?? 0, ev?.impactWeeks ?? 0);
      const impactWeeks = Math.max(
        ev?.impactWeeks ?? 0,
        pj > 0 && (goles + asist + pts + reb + ace + blq) > 0
          ? Math.min(pj, Math.max(1, Math.round((goles + asist + Math.ceil(pts / 8) + ace + blq) * 0.65)))
          : 0
      );

      let individualScore = 0;
      let statLine = '';
      let hasWeeklyOutput = false;

      if (selection.sportKey === 'futbol') {
        const isDefensive = posCode === 'DEF' || posCode === 'ARQ';
        if (isDefensive) {
          const cs = teamForm?.cleanSheets ?? 0;
          const gaPerGame =
            teamForm && teamForm.pj > 0 ? teamForm.goalsAgainst / teamForm.pj : 1.8;
          const defensiveSolidity = teamForm && teamForm.pj > 0
            ? Math.max(0, (2.4 - gaPerGame) * 9) + cs * 5.5
            : 0;
          individualScore =
            defensiveSolidity +
            goles * 5 +
            asist * 4 +
            Math.min(10, pj * 1.6) +
            impactWeeks * 2.5 -
            rojas * 7;
          hasWeeklyOutput = pj >= 2 || cs >= 1 || goles + asist >= 1 || (teamForm?.wins ?? 0) >= 2;
          statLine =
            cs > 0
              ? `${cs} valla${cs === 1 ? '' : 's'} invicta${cs === 1 ? '' : 's'} · ${goles + asist} G/A`
              : goles + asist > 0
              ? `${goles} G · ${asist} A en ${Math.max(1, pj)} PJ`
              : `${Math.max(1, pj)} PJ · ${teamForm?.wins ?? 0}G con ${club.sigla}`;
        } else {
          individualScore =
            goles * 5.2 +
            asist * 3.8 +
            impactWeeks * 3.4 +
            Math.min(8, pj * 1.1) -
            rojas * 7;
          hasWeeklyOutput = goles + asist >= 2 || impactWeeks >= 2;
          statLine = `${goles} G · ${asist} A${impactWeeks > 0 ? ` · ${impactWeeks} fechas` : ''}`;
        }
      } else if (selection.sportKey === 'basquet') {
        individualScore =
          pts * 0.55 +
          reb * 1.1 +
          asist * 1.35 +
          tri * 1.6 +
          impactWeeks * 3.2;
        hasWeeklyOutput = pts >= 8 || reb + asist >= 5 || impactWeeks >= 2;
        statLine = `${pts} PTS · ${reb} REB · ${asist} AST`;
      } else {
        individualScore =
          pts * 0.72 +
          ace * 2.6 +
          blq * 2.8 +
          asist * 0.8 +
          impactWeeks * 3.2;
        hasWeeklyOutput = pts >= 6 || ace + blq >= 3 || impactWeeks >= 2;
        statLine = `${pts} PTS · ${blq} BLQ · ${ace} ACE`;
      }

      // Team performance weighting: strongly favors players from winning / high-form teams,
      // while still allowing truly extraordinary individual performers on mid-table teams.
      const teamFormBonus = teamForm
        ? teamForm.formScore * 0.75
        : Math.max(0, (club.ovr - 68) * 0.75);
      const weakTeamPenalty =
        teamForm && teamForm.pj >= 3 && teamForm.wins === 0 && individualScore < 22
          ? -18
          : teamForm && teamForm.pj >= 3 && teamForm.wins / teamForm.pj < 0.25 && individualScore < 26
          ? -10
          : 0;
      const seleccionBonus = p.esSeleccionadoUfro ? 4 : 0;

      const meritScore = Math.max(
        0,
        individualScore + teamFormBonus + weakTeamPenalty + seleccionBonus
      );

      const derivedOvr = Math.max(
        77,
        Math.min(94, Math.round(74 + Math.min(18, meritScore * 0.28) + (club.ovr - 74) * 0.25))
      );
      const derivedRating = Number(
        Math.min(9.6, Math.max(7.8, 7.6 + Math.min(1.9, meritScore * 0.028))).toFixed(1)
      );

      return {
        name: fullName,
        club,
        posCode,
        meritScore,
        hasWeeklyOutput,
        ovr: derivedOvr,
        rating: derivedRating,
        statLine,
      };
    })
    .filter((c) => c.hasWeeklyOutput && c.meritScore >= 16)
    .sort((a, b) => b.meritScore - a.meritScore);

  const usedNames = new Set<string>([selfNorm]);
  const clubPickCounts = new Map<string, number>();
  const fallbackNames = branch === 'mujer' ? FALLBACK_STARS_FEMALE : FALLBACK_STARS_MALE;
  let fallbackIdx = 0;
  let clubCursor = 0;

  // Top-performing clubs only for fallback slots (top 60% of ranked clubs)
  const topClubs = matchingClubs.slice(0, Math.max(3, Math.ceil(matchingClubs.length * 0.6)));

  let rivalPlaced = false;
  const rivalCanAppear =
    Boolean(params.rivalCandidate) &&
    (params.rivalCandidate?.ovr ?? 0) >= 82 &&
    !usedNames.has((params.rivalCandidate?.name ?? '').toLowerCase());

  return template.map((slot, idx) => {
    if (idx === playerSlotIdx) {
      return {
        slotId: slot.slotId,
        row: slot.row,
        positionCode: selection.positionCode,
        positionLabel: selection.positionLabel,
        playerName,
        clubName: selection.clubName,
        clubSigla: selection.clubSigla,
        clubEscudo: selection.clubEscudo,
        ovr: selection.playerOvr,
        rating: selection.individualRating,
        statLine: selection.statHighlight,
        isPlayer: true,
        isRealPlatformPlayer: false,
      };
    }

    // Helper that respects max-2-per-club diversity unless no other candidate exists
    const pickBestReal = (strictPos: boolean, respectClubCap: boolean) =>
      scoredCandidates.find((c) => {
        if (usedNames.has(c.name.toLowerCase())) return false;
        if (strictPos && c.posCode !== slot.posCode) return false;
        if (respectClubCap && (clubPickCounts.get(c.club.id) ?? 0) >= 2) return false;
        return true;
      });

    const realMatch =
      pickBestReal(true, true) ??
      pickBestReal(false, true) ??
      pickBestReal(true, false) ??
      pickBestReal(false, false);

    if (realMatch) {
      usedNames.add(realMatch.name.toLowerCase());
      clubPickCounts.set(realMatch.club.id, (clubPickCounts.get(realMatch.club.id) ?? 0) + 1);
      return {
        slotId: slot.slotId,
        row: slot.row,
        positionCode: slot.posCode,
        positionLabel: slot.label,
        playerName: realMatch.name,
        clubName: realMatch.club.name,
        clubSigla: realMatch.club.sigla,
        clubEscudo: realMatch.club.escudo,
        ovr: realMatch.ovr,
        rating: realMatch.rating,
        statLine: realMatch.statLine,
        isPlayer: false,
        isRealPlatformPlayer: true,
      };
    }

    // Place the Generational Rival in one attacking/midfield slot if they had an elite year and no real candidate filled it
    if (rivalCanAppear && !rivalPlaced && params.rivalCandidate && idx <= 2) {
      rivalPlaced = true;
      usedNames.add(params.rivalCandidate.name.toLowerCase());
      return {
        slotId: slot.slotId,
        row: slot.row,
        positionCode: slot.posCode,
        positionLabel: slot.label,
        playerName: params.rivalCandidate.name,
        clubName: params.rivalCandidate.clubName,
        clubSigla: params.rivalCandidate.clubSigla,
        clubEscudo: params.rivalCandidate.clubEscudo,
        ovr: params.rivalCandidate.ovr,
        rating: Number(Math.min(9.4, Math.max(8.2, 7.6 + (params.rivalCandidate.ovr - 75) * 0.09)).toFixed(1)),
        statLine: 'Rival generacional · Temporada élite',
        isPlayer: false,
        isRealPlatformPlayer: false,
        isRival: true,
      };
    }

    // Fallback strictly from TOP-performing clubs (never weak/bottom clubs)
    let name = fallbackNames[fallbackIdx % fallbackNames.length];
    while (usedNames.has(name.toLowerCase()) && fallbackIdx < fallbackNames.length * 2) {
      fallbackIdx += 1;
      name = fallbackNames[fallbackIdx % fallbackNames.length];
    }
    fallbackIdx += 1;
    usedNames.add(name.toLowerCase());

    const club = topClubs[clubCursor % Math.max(1, topClubs.length)];
    clubCursor += 1;
    const clubForm = club?.realTeamId ? teamForms.get(club.realTeamId) : undefined;
    const fallbackStat =
      clubForm && clubForm.pj > 0
        ? `Figura regular · ${clubForm.wins}G en ${clubForm.pj} PJ`
        : 'Figura destacada · Top tabla UFRO';

    return {
      slotId: slot.slotId,
      row: slot.row,
      positionCode: slot.posCode,
      positionLabel: slot.label,
      playerName: name,
      clubName: club?.name ?? 'Selección Campus UFRO',
      clubSigla: club?.sigla ?? 'UFRO',
      clubEscudo: club?.escudo,
      ovr: Math.max(80, Math.min(92, (club?.ovr ?? 79) + 4)),
      rating: Number((8.3 + ((idx * 2) % 7) * 0.1).toFixed(1)),
      statLine: fallbackStat,
      isPlayer: false,
      isRealPlatformPlayer: false,
    };
  });
}
