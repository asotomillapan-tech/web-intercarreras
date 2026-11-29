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

  const annualScore =
    typeof params.s1IndividualScore === 'number' && Number.isFinite(params.s1IndividualScore)
      ? params.s1IndividualScore * 0.35 + s2Eval.score * 0.65
      : s2Eval.score;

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
    86,
    Math.max(41, Math.round(40 + (annualScore - 64) * 1.15 + rng() * 6))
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
