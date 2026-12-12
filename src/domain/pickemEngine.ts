import { DISCIPLINE_MAP } from '../data/ufroSeed.ts';
import { buildFullPlayoffTree, computeStandings } from './tournamentEngine.ts';
import type {
  DisciplineFormatConfig,
  DisciplineId,
  FullPlayoffBracket,
  Match,
  PickEmEntry,
  StandingsRow,
  Team,
} from '../types/tournament.ts';

export const PICKEM_SCORING_RULES = {
  exactGroupPosition: 5,
  qualifierAnyPosition: 2,
  perfectGroupBonus: 10,
  octavosWinner: 6,
  cuartosWinner: 10,
  semifinalistHit: 15,
  finalistHit: 20,
  championExact: 35,
  allFourSemifinalistsBonus: 25,
  bothFinalistsBonus: 20,
  perfectPlayoffsChainBonus: 30,
} as const;

export interface SimulatedScoreOverride {
  homeScore: number;
  awayScore: number;
}

export interface SimulatedStandingRow extends StandingsRow {
  realPosition: number;
  positionDelta: number; // positive means moved UP
  qualifies: boolean;
}

export interface PlayoffSimulationResult {
  standingsByGroup: Record<string, SimulatedStandingRow[]>;
  bracket: FullPlayoffBracket;
  simulatedCount: number;
}

/**
 * Simulates user-entered scores for scheduled matches without mutating tournament state,
 * computing updated group tables, movement deltas, and the resulting playoff bracket.
 */
export function computePlayoffCalculatorSimulation(params: {
  disciplineId: DisciplineId;
  config: DisciplineFormatConfig;
  teams: Team[];
  matches: Match[];
  overrides: Record<string, SimulatedScoreOverride>;
}): PlayoffSimulationResult {
  const { disciplineId, config, teams, matches, overrides } = params;
  const meta = DISCIPLINE_MAP[disciplineId];
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const groups = Array.from(new Set(teams.map((t) => t.groupName))).sort();

  let simulatedCount = 0;
  const effectiveMatches: Match[] = matches.map((m) => {
    const ov = overrides[m.id];
    if (!ov || m.status === 'FINALIZADO') return m;
    simulatedCount += 1;
    return {
      ...m,
      status: 'FINALIZADO',
      homeScore: Math.max(0, Math.min(200, Math.trunc(ov.homeScore))),
      awayScore: Math.max(0, Math.min(200, Math.trunc(ov.awayScore))),
    };
  });

  const standingsByGroup: Record<string, SimulatedStandingRow[]> = {};
  const rawStandingsForBracket: Record<string, StandingsRow[]> = {};

  for (const group of groups) {
    const gTeams = teams.filter((t) => t.groupName === group);
    const realMatches = matches.filter((m) => m.groupName === group);
    const simMatches = effectiveMatches.filter((m) => m.groupName === group);

    const realRows = computeStandings(meta.sportType, gTeams, realMatches);
    const realPosByTeam = new Map(realRows.map((r, idx) => [r.teamId, idx + 1]));

    const simRows = computeStandings(meta.sportType, gTeams, simMatches);
    rawStandingsForBracket[group] = simRows;

    standingsByGroup[group] = simRows.map((row, idx) => {
      const simPos = idx + 1;
      const realPos = realPosByTeam.get(row.teamId) ?? simPos;
      return {
        ...row,
        realPosition: realPos,
        positionDelta: realPos - simPos,
        qualifies: simPos <= config.clasificadosPorGrupo,
      };
    });
  }

  const bracket = buildFullPlayoffTree({
    standingsByGroup: rawStandingsForBracket,
    clasificadosPorGrupo: config.clasificadosPorGrupo,
    formatoPlayoff: config.formatoPlayoff,
    incluyeTercerLugar: config.incluyeTercerLugar !== false,
    playoffsIdaYVuelta: Boolean(config.playoffsIdaYVuelta),
    disciplineMatches: effectiveMatches,
    teamMap,
  });

  return { standingsByGroup, bracket, simulatedCount };
}

export interface PickEmBracketSlotSpec {
  key: string;
  round: 'Octavos' | 'Cuartos' | 'Semifinal' | 'Final';
  label: string;
  sourceA: string; // either "GROUP:<group>:<rank>" or another slot key
  sourceB: string;
}

/**
 * Builds deterministic Pick'Em knockout bracket slot definitions matching the discipline's
 * configured playoff format (Top 4, Top 8, or Top 16) and groups.
 */
export function buildPickEmBracketSpecs(params: {
  groups: string[];
  clasificadosPorGrupo: number;
  formatoPlayoff: 4 | 8 | 16;
}): PickEmBracketSlotSpec[] {
  const { groups, clasificadosPorGrupo, formatoPlayoff } = params;
  const sortedGroups = [...groups].sort();
  if (sortedGroups.length === 0) return [];

  // Build ordered seed references from predicted group standings (rank 1 across groups, then rank 2, etc.)
  const seeds: string[] = [];
  const maxRank = Math.max(1, clasificadosPorGrupo);
  for (let rank = 1; rank <= maxRank; rank++) {
    for (const g of sortedGroups) {
      seeds.push(`GROUP:${g}:${rank}`);
    }
  }
  // If fewer seeds than formatoPlayoff, pad with remaining group ranks
  for (let rank = maxRank + 1; seeds.length < formatoPlayoff && rank <= 8; rank++) {
    for (const g of sortedGroups) {
      if (seeds.length >= formatoPlayoff) break;
      seeds.push(`GROUP:${g}:${rank}`);
    }
  }

  const takeSeed = (idx: number) => seeds[idx] ?? `SEED:${idx + 1}`;
  const specs: PickEmBracketSlotSpec[] = [];

  if (formatoPlayoff === 4) {
    specs.push(
      { key: 'SF-1', round: 'Semifinal', label: 'Semifinal 1', sourceA: takeSeed(0), sourceB: takeSeed(3) },
      { key: 'SF-2', round: 'Semifinal', label: 'Semifinal 2', sourceA: takeSeed(1), sourceB: takeSeed(2) },
      { key: 'FINAL', round: 'Final', label: 'Gran Final', sourceA: 'SF-1', sourceB: 'SF-2' }
    );
    return specs;
  }

  if (formatoPlayoff === 8) {
    specs.push(
      { key: 'QF-1', round: 'Cuartos', label: 'Cuartos 1', sourceA: takeSeed(0), sourceB: takeSeed(7) },
      { key: 'QF-2', round: 'Cuartos', label: 'Cuartos 2', sourceA: takeSeed(3), sourceB: takeSeed(4) },
      { key: 'QF-3', round: 'Cuartos', label: 'Cuartos 3', sourceA: takeSeed(1), sourceB: takeSeed(6) },
      { key: 'QF-4', round: 'Cuartos', label: 'Cuartos 4', sourceA: takeSeed(2), sourceB: takeSeed(5) },
      { key: 'SF-1', round: 'Semifinal', label: 'Semifinal 1', sourceA: 'QF-1', sourceB: 'QF-2' },
      { key: 'SF-2', round: 'Semifinal', label: 'Semifinal 2', sourceA: 'QF-3', sourceB: 'QF-4' },
      { key: 'FINAL', round: 'Final', label: 'Gran Final', sourceA: 'SF-1', sourceB: 'SF-2' }
    );
    return specs;
  }

  // Top 16
  const pairs: Array<[number, number]> = [
    [0, 15],
    [7, 8],
    [3, 12],
    [4, 11],
    [1, 14],
    [6, 9],
    [2, 13],
    [5, 10],
  ];
  pairs.forEach(([a, b], idx) => {
    specs.push({
      key: `R16-${idx + 1}`,
      round: 'Octavos',
      label: `Octavos ${idx + 1}`,
      sourceA: takeSeed(a),
      sourceB: takeSeed(b),
    });
  });
  for (let i = 0; i < 4; i++) {
    specs.push({
      key: `QF-${i + 1}`,
      round: 'Cuartos',
      label: `Cuartos ${i + 1}`,
      sourceA: `R16-${i * 2 + 1}`,
      sourceB: `R16-${i * 2 + 2}`,
    });
  }
  specs.push(
    { key: 'SF-1', round: 'Semifinal', label: 'Semifinal 1', sourceA: 'QF-1', sourceB: 'QF-2' },
    { key: 'SF-2', round: 'Semifinal', label: 'Semifinal 2', sourceA: 'QF-3', sourceB: 'QF-4' },
    { key: 'FINAL', round: 'Final', label: 'Gran Final', sourceA: 'SF-1', sourceB: 'SF-2' }
  );
  return specs;
}

export function resolvePickEmSlotContender(
  source: string,
  groupRankings: Record<string, string[]>,
  playoffWinners: Record<string, string>
): string | null {
  if (source.startsWith('GROUP:')) {
    const parts = source.split(':');
    const groupName = parts[1];
    const rank = Number(parts[2]);
    const list = groupRankings[groupName];
    if (!list || !Number.isFinite(rank) || rank < 1) return null;
    return list[rank - 1] ?? null;
  }
  return playoffWinners[source] ?? null;
}

export interface PickEmScoreBreakdown {
  totalPoints: number;
  groupPositionPoints: number;
  perfectGroupsCount: number;
  perfectGroupsBonus: number;
  playoffRoundPoints: number;
  championPoints: number;
  semifinalistChainBonus: number;
  finalistsChainBonus: number;
  perfectPlayoffChainBonus: number;
  exactGroupHits: number;
  playoffHits: number;
  badges: string[];
}

function getMatchWinnerId(match: Match): string | null {
  if (match.status !== 'FINALIZADO') return null;
  if (match.homeScore > match.awayScore) return match.homeTeamId;
  if (match.awayScore > match.homeScore) return match.awayTeamId;
  if (match.penaltyScore) {
    if (match.penaltyScore.home > match.penaltyScore.away) return match.homeTeamId;
    if (match.penaltyScore.away > match.penaltyScore.home) return match.awayTeamId;
  }
  return null;
}

/**
 * Evaluates a user's Pick'Em entry against live/finished tournament results,
 * awarding stage points plus chain bonuses for perfect groups and playoff streaks.
 */
export function scorePickEmEntry(params: {
  entry: PickEmEntry;
  disciplineId: DisciplineId;
  config: DisciplineFormatConfig;
  teams: Team[];
  matches: Match[];
}): PickEmScoreBreakdown {
  const { entry, disciplineId, config, teams, matches } = params;
  const meta = DISCIPLINE_MAP[disciplineId];
  const groups = Array.from(new Set(teams.map((t) => t.groupName))).sort();

  let groupPositionPoints = 0;
  let exactGroupHits = 0;
  let perfectGroupsCount = 0;

  for (const group of groups) {
    const gTeams = teams.filter((t) => t.groupName === group);
    const gMatches = matches.filter((m) => m.groupName === group && m.fase === 'Grupos');
    const finishedGroupMatches = gMatches.filter((m) => m.status === 'FINALIZADO');
    // Score a group once at least 1 match in that group has finished
    if (finishedGroupMatches.length === 0 || gTeams.length === 0) continue;

    const actualRows = computeStandings(meta.sportType, gTeams, gMatches);
    const actualOrder = actualRows.map((r) => r.teamId);
    const actualQualifiers = new Set(actualOrder.slice(0, config.clasificadosPorGrupo));
    const predictedOrder = entry.groupRankings[group] ?? [];

    let allExact = predictedOrder.length >= actualOrder.length && actualOrder.length > 0;
    actualOrder.forEach((actualTeamId, idx) => {
      const predTeamId = predictedOrder[idx];
      if (predTeamId === actualTeamId) {
        groupPositionPoints += PICKEM_SCORING_RULES.exactGroupPosition;
        exactGroupHits += 1;
      } else {
        allExact = false;
        if (
          idx < config.clasificadosPorGrupo &&
          predTeamId &&
          actualQualifiers.has(predTeamId)
        ) {
          groupPositionPoints += PICKEM_SCORING_RULES.qualifierAnyPosition;
        }
      }
    });

    // Perfect group bonus applies once all scheduled group matches are finalized (or all teams played)
    const allGroupFinished = gMatches.length > 0 && finishedGroupMatches.length === gMatches.length;
    if (allExact && allGroupFinished) {
      perfectGroupsCount += 1;
    }
  }

  const perfectGroupsBonus = perfectGroupsCount * PICKEM_SCORING_RULES.perfectGroupBonus;

  // Extract actual playoff stage participants & winners
  const finishedPlayoffs = matches.filter((m) => m.status === 'FINALIZADO' && m.fase !== 'Grupos');
  const actualOctavosWinners = new Set<string>();
  const actualCuartosWinners = new Set<string>();
  const actualSemifinalists = new Set<string>();
  const actualFinalists = new Set<string>();
  let actualChampion: string | null = null;

  for (const m of finishedPlayoffs) {
    const winner = getMatchWinnerId(m);
    if (m.fase === 'Octavos' && winner) actualOctavosWinners.add(winner);
    if (m.fase === 'Cuartos' && winner) {
      actualCuartosWinners.add(winner);
      actualSemifinalists.add(winner);
    }
    if (m.fase === 'Semifinal') {
      actualSemifinalists.add(m.homeTeamId);
      actualSemifinalists.add(m.awayTeamId);
      if (winner) actualFinalists.add(winner);
    }
    if (m.fase === 'Final') {
      actualFinalists.add(m.homeTeamId);
      actualFinalists.add(m.awayTeamId);
      if (winner) actualChampion = winner;
    }
  }

  let playoffRoundPoints = 0;
  let playoffHits = 0;
  const predictedSemifinalists = new Set<string>();
  const predictedFinalists = new Set<string>();

  for (const [slotKey, predictedTeamId] of Object.entries(entry.playoffWinners || {})) {
    if (!predictedTeamId) continue;
    if (slotKey.startsWith('R16-') && actualOctavosWinners.has(predictedTeamId)) {
      playoffRoundPoints += PICKEM_SCORING_RULES.octavosWinner;
      playoffHits += 1;
    } else if (slotKey.startsWith('QF-')) {
      predictedSemifinalists.add(predictedTeamId);
      if (actualCuartosWinners.has(predictedTeamId) || actualSemifinalists.has(predictedTeamId)) {
        playoffRoundPoints += PICKEM_SCORING_RULES.cuartosWinner;
        playoffHits += 1;
      }
    } else if (slotKey.startsWith('SF-')) {
      predictedFinalists.add(predictedTeamId);
      if (actualFinalists.has(predictedTeamId)) {
        playoffRoundPoints += PICKEM_SCORING_RULES.finalistHit;
        playoffHits += 1;
      }
    }
  }

  // If formatoPlayoff === 4, semifinalists come from predicted group qualifiers in SF-1 / SF-2 sources
  if (config.formatoPlayoff === 4 && predictedSemifinalists.size === 0) {
    const specs = buildPickEmBracketSpecs({
      groups,
      clasificadosPorGrupo: config.clasificadosPorGrupo,
      formatoPlayoff: 4,
    });
    for (const s of specs) {
      if (s.round === 'Semifinal') {
        const a = resolvePickEmSlotContender(s.sourceA, entry.groupRankings, entry.playoffWinners);
        const b = resolvePickEmSlotContender(s.sourceB, entry.groupRankings, entry.playoffWinners);
        if (a) predictedSemifinalists.add(a);
        if (b) predictedSemifinalists.add(b);
      }
    }
    for (const teamId of predictedSemifinalists) {
      if (actualSemifinalists.has(teamId)) {
        playoffRoundPoints += PICKEM_SCORING_RULES.semifinalistHit;
        playoffHits += 1;
      }
    }
  }

  const championHit = Boolean(actualChampion && entry.championTeamId === actualChampion);
  const championPoints = championHit ? PICKEM_SCORING_RULES.championExact : 0;
  if (championHit) playoffHits += 1;

  // Chain bonuses!
  const hitAllFourSemis =
    actualSemifinalists.size >= 4 &&
    Array.from(actualSemifinalists).every((id) => predictedSemifinalists.has(id));
  const semifinalistChainBonus = hitAllFourSemis
    ? PICKEM_SCORING_RULES.allFourSemifinalistsBonus
    : 0;

  const hitBothFinalists =
    actualFinalists.size >= 2 &&
    Array.from(actualFinalists).every((id) => predictedFinalists.has(id));
  const finalistsChainBonus = hitBothFinalists ? PICKEM_SCORING_RULES.bothFinalistsBonus : 0;

  const perfectPlayoffChainBonus =
    hitAllFourSemis && hitBothFinalists && championHit
      ? PICKEM_SCORING_RULES.perfectPlayoffsChainBonus
      : 0;

  const badges: string[] = [];
  if (perfectGroupsCount > 0) {
    badges.push(
      perfectGroupsCount === 1 ? 'Grupo Perfecto' : `${perfectGroupsCount} Grupos Perfectos`
    );
  }
  if (hitAllFourSemis) badges.push('Pleno 4 Semifinalistas');
  if (hitBothFinalists) badges.push('Final Exacta');
  if (championHit) badges.push('Campeón Acertado');
  if (perfectPlayoffChainBonus > 0) badges.push('Racha Perfecta Playoffs');

  const totalPoints =
    groupPositionPoints +
    perfectGroupsBonus +
    playoffRoundPoints +
    championPoints +
    semifinalistChainBonus +
    finalistsChainBonus +
    perfectPlayoffChainBonus;

  return {
    totalPoints,
    groupPositionPoints,
    perfectGroupsCount,
    perfectGroupsBonus,
    playoffRoundPoints,
    championPoints,
    semifinalistChainBonus,
    finalistsChainBonus,
    perfectPlayoffChainBonus,
    exactGroupHits,
    playoffHits,
    badges,
  };
}
