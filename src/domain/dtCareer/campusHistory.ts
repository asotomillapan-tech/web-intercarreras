import type { DtCareerState, DtMatch, DtPlayer } from './types';

export interface HeadToHeadSummary {
  clubAId: string;
  clubBId: string;
  played: number;
  winsA: number;
  draws: number;
  winsB: number;
  goalsA: number;
  goalsB: number;
  classicsPlayed: number;
  streakText: string;
  biggestWin: {
    scoreText: string;
    winnerClubId: string;
    dateISO: string;
    roundLabel: string;
  } | null;
  recentMatches: DtMatch[];
}

export function computeHeadToHead(
  clubAId: string,
  clubBId: string,
  matches: DtMatch[]
): HeadToHeadSummary {
  const relevant = matches
    .filter(
      (m) =>
        m.played &&
        m.competition !== 'DESPEDIDA' &&
        ((m.homeClubId === clubAId && m.awayClubId === clubBId) ||
          (m.homeClubId === clubBId && m.awayClubId === clubAId))
    )
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO));

  let winsA = 0;
  let draws = 0;
  let winsB = 0;
  let goalsA = 0;
  let goalsB = 0;
  let classicsPlayed = 0;
  let bestMargin = -1;
  let biggestWin: HeadToHeadSummary['biggestWin'] = null;
  const outcomesForA: Array<'W' | 'D' | 'L'> = [];

  for (const m of relevant) {
    if (m.isClassic) classicsPlayed += 1;
    const isAHome = m.homeClubId === clubAId;
    const scoreA = isAHome ? m.homeScore : m.awayScore;
    const scoreB = isAHome ? m.awayScore : m.homeScore;
    goalsA += scoreA;
    goalsB += scoreB;

    let winnerId: string | null = null;
    if (scoreA > scoreB) {
      winsA += 1;
      winnerId = clubAId;
      outcomesForA.push('W');
    } else if (scoreB > scoreA) {
      winsB += 1;
      winnerId = clubBId;
      outcomesForA.push('L');
    } else if (m.penaltyShootout) {
      const aWonPens =
        (isAHome && m.penaltyShootout.winnerSide === 'home') ||
        (!isAHome && m.penaltyShootout.winnerSide === 'away');
      if (aWonPens) {
        winsA += 1;
        winnerId = clubAId;
        outcomesForA.push('W');
      } else {
        winsB += 1;
        winnerId = clubBId;
        outcomesForA.push('L');
      }
    } else {
      draws += 1;
      outcomesForA.push('D');
    }

    const margin = Math.abs(scoreA - scoreB);
    if (winnerId && margin > bestMargin) {
      bestMargin = margin;
      biggestWin = {
        scoreText: `${scoreA}-${scoreB}`,
        winnerClubId: winnerId,
        dateISO: m.dateISO,
        roundLabel: m.roundLabel,
      };
    }
  }

  let streakText = 'Sin enfrentamientos';
  if (outcomesForA.length > 0) {
    const last = outcomesForA[outcomesForA.length - 1];
    let count = 0;
    for (let i = outcomesForA.length - 1; i >= 0; i -= 1) {
      if (outcomesForA[i] === last) count += 1;
      else break;
    }
    streakText =
      last === 'W'
        ? `${count} victoria(s) seguida(s)`
        : last === 'L'
          ? `${count} derrota(s) seguida(s)`
          : `${count} empate(s) seguido(s)`;
  }

  return {
    clubAId,
    clubBId,
    played: relevant.length,
    winsA,
    draws,
    winsB,
    goalsA,
    goalsB,
    classicsPlayed,
    streakText,
    biggestWin,
    recentMatches: [...relevant].reverse().slice(0, 6),
  };
}

export interface CampusClubTrophyRow {
  clubId: string;
  clubName: string;
  clubSigla: string;
  leagueTitles: number;
  cupTitles: number;
  totyCount: number;
  totalTrophies: number;
}

export function computeCampusTrophyCabinet(state: DtCareerState): CampusClubTrophyRow[] {
  const map = new Map<string, CampusClubTrophyRow>();
  const ensure = (clubId: string) => {
    const found = map.get(clubId);
    if (found) return found;
    const club = state.clubs.find((c) => c.id === clubId);
    const created: CampusClubTrophyRow = {
      clubId,
      clubName: club?.nombre ?? clubId,
      clubSigla: club?.sigla ?? 'CLB',
      leagueTitles: 0,
      cupTitles: 0,
      totyCount: 0,
      totalTrophies: 0,
    };
    map.set(clubId, created);
    return created;
  };

  for (const c of state.clubs) ensure(c.id);

  for (const title of state.manager.titles ?? []) {
    const club = state.clubs.find((c) => c.nombre === title.clubName || c.sigla === title.clubName);
    if (!club) continue;
    const row = ensure(club.id);
    const label = title.competition.toUpperCase();
    if (label.includes('COPA')) row.cupTitles += 1;
    else row.leagueTitles += 1;
  }

  for (const award of state.awardsHistory ?? []) {
    for (const entry of award.toty ?? []) {
      const club = state.clubs.find(
        (c) => c.id === entry.clubId || c.sigla === entry.clubSigla
      );
      if (club) {
        ensure(club.id).totyCount += 1;
      }
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    totalTrophies: r.leagueTitles + r.cupTitles,
  }));

  rows.sort(
    (a, b) =>
      b.totalTrophies - a.totalTrophies ||
      b.leagueTitles - a.leagueTitles ||
      b.totyCount - a.totyCount ||
      a.clubName.localeCompare(b.clubName, 'es')
  );
  return rows;
}

export interface MarketOpportunityInfo {
  isExpiring: boolean;
  isBargain: boolean;
  isCanteraEligible: boolean;
  fairValue: number;
}

export function estimateFairMarketValue(ovr: number, age: number): number {
  const base = Math.max(20_000, Math.round(Math.pow(Math.max(55, ovr) - 52, 2.35) * 42));
  const ageFactor = age <= 20 ? 1.25 : age <= 23 ? 1.1 : age >= 26 ? 0.85 : 1;
  return Math.round((base * ageFactor) / 5_000) * 5_000;
}

export function computeMarketOpportunity(player: DtPlayer): MarketOpportunityInfo {
  const isFree = player.teamId === 'FREE_AGENT';
  const fairValue = estimateFairMarketValue(player.ovr, player.age);
  const isExpiring = !isFree && player.contractYearsLeft <= 1;
  const isBargain = !isFree && player.marketValue > 0 && player.marketValue <= fairValue * 0.82;
  const isCanteraEligible = player.age <= 21 || player.role === 'Promesa';
  return {
    isExpiring,
    isBargain,
    isCanteraEligible,
    fairValue,
  };
}

export type PreseasonPlanId = 'SUAVE' | 'EQUILIBRADO' | 'EXIGENTE';

export interface PreseasonPlanMeta {
  id: PreseasonPlanId;
  label: string;
  tagline: string;
  sharpnessGain: number;
  fitnessDelta: number;
  injuryRiskLabel: string;
}

export const PRESEASON_PLANS: ReadonlyArray<PreseasonPlanMeta> = [
  {
    id: 'SUAVE',
    label: 'Suave',
    tagline: 'Prioriza frescura física y cero lesiones antes del debut.',
    sharpnessGain: 6,
    fitnessDelta: 5,
    injuryRiskLabel: 'Muy bajo',
  },
  {
    id: 'EQUILIBRADO',
    label: 'Equilibrado',
    tagline: 'Balance ideal entre ritmo de juego y carga física.',
    sharpnessGain: 12,
    fitnessDelta: -2,
    injuryRiskLabel: 'Moderado',
  },
  {
    id: 'EXIGENTE',
    label: 'Exigente',
    tagline: 'Máxima intensidad para llegar a tope de ritmo al torneo.',
    sharpnessGain: 20,
    fitnessDelta: -8,
    injuryRiskLabel: 'Alto',
  },
];

export const PRESEASON_OBJECTIVES: ReadonlyArray<{
  id: string;
  label: string;
  detail: string;
}> = [
  {
    id: 'SHARPNESS_80',
    label: 'Alcanzar ritmo promedio 78%+',
    detail: 'Usa amistosos o intensidad Equilibrada/Exigente para activar a tus titulares.',
  },
  {
    id: 'PLAY_FRIENDLIES',
    label: 'Completar 2 amistosos',
    detail: 'Suma rodaje táctico antes de la Fecha 1 del torneo.',
  },
  {
    id: 'ROTATE_SUB21',
    label: 'Tener banca lista y sin fatiga (<78%)',
    detail: 'Llega a la Fecha 1 con el 7 titular fresco para evitar lesiones tempranas.',
  },
];
