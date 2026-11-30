import type { LeyendasClub, LeyendasSportKey } from './leyendasEngine';

export interface LeyendasGroupTableRow {
  pos: number;
  teamId: string;
  teamName: string;
  sigla: string;
  escudo?: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  dg: number;
  pts: number;
  isPlayerTeam: boolean;
  zone: 'PLAYOFFS' | 'MEDIA' | 'DESCENSO';
}

export interface LeyendasGroupTableSnapshot {
  year: number;
  division: string;
  groupName: string;
  rows: LeyendasGroupTableRow[];
}

export interface LeyendasBracketMatchNode {
  id: string;
  round: 'CUARTOS' | 'SEMIFINAL' | 'FINAL';
  homeName: string;
  homeSigla: string;
  homeEscudo?: string;
  awayName: string;
  awaySigla: string;
  awayEscudo?: string;
  homeScore: number;
  awayScore: number;
  winnerSide: 'home' | 'away';
  involvesPlayer: boolean;
}

export interface LeyendasPlayoffBracketSnapshot {
  year: number;
  division: string;
  sportKey: LeyendasSportKey;
  championName: string;
  playerStage: 'CAMPEÓN' | 'FINAL' | 'SEMIFINAL' | 'CUARTOS' | 'DESCENSO';
  quarterfinals: LeyendasBracketMatchNode[];
  semifinals: LeyendasBracketMatchNode[];
  finalMatch: LeyendasBracketMatchNode;
}

function pickDivisionPeers(
  team: LeyendasClub,
  allClubs: LeyendasClub[],
  needed: number,
  rng: () => number
): LeyendasClub[] {
  const sameDiv = allClubs.filter(
    (c) =>
      c.id !== team.id &&
      c.sportKey === team.sportKey &&
      c.branch === team.branch &&
      c.div === team.div
  );
  const sameSport = allClubs.filter(
    (c) =>
      c.id !== team.id &&
      c.sportKey === team.sportKey &&
      c.branch === team.branch &&
      c.div !== team.div
  );

  const shuffledDiv = [...sameDiv].sort(() => rng() - 0.5);
  const shuffledSport = [...sameSport].sort(() => rng() - 0.5);
  const picked = [...shuffledDiv, ...shuffledSport].slice(0, needed);

  // Fill with fallback UFRO clubs if pool is unusually small (e.g. unit test fixtures)
  let fallbackIdx = 1;
  while (picked.length < needed) {
    picked.push({
      id: `peer-fallback-${fallbackIdx}`,
      name: `Club Campus UFRO ${fallbackIdx}`,
      sigla: `UF${fallbackIdx}`,
      disciplineId: team.disciplineId,
      sportKey: team.sportKey,
      branch: team.branch,
      div: team.div,
      ovr: Math.max(62, Math.min(84, team.ovr + (fallbackIdx % 3) - 1)),
      carrera: 'Campus UFRO',
      facultad: 'UFRO',
      isRealTeam: false,
    });
    fallbackIdx += 1;
  }
  return picked;
}

/**
 * Generates an authentic 6-team Semester 1 group standings table matching the player's
 * exact qualification outcome (top 2 advance to Playoffs S2).
 */
export function buildSemesterGroupStandings(params: {
  team: LeyendasClub;
  allClubs: LeyendasClub[];
  qualified: boolean;
  perfRoll: number;
  year: number;
  rng?: () => number;
}): LeyendasGroupTableSnapshot {
  const rng = params.rng ?? Math.random;
  const peers = pickDivisionPeers(params.team, params.allClubs, 5, rng);
  const hasRelegation =
    params.team.sportKey === 'futbol' &&
    params.team.branch === 'hombre' &&
    (params.team.div === '1ª Div' || params.team.div === '2ª Div');

  const pj = 5;
  // Determine target rank for the player's team (1-2 if qualified, 3-6 if eliminated)
  const targetRank = params.qualified
    ? params.perfRoll >= 82
      ? 1
      : 2
    : params.perfRoll >= 70
    ? 3
    : params.perfRoll >= 66
    ? 4
    : 5;

  // Ordered point templates for 6 teams (descending)
  const templates: Array<{ pg: number; pe: number; pp: number; dg: number }> = [
    { pg: 4, pe: 1, pp: 0, dg: 7 },
    { pg: 3, pe: 1, pp: 1, dg: 4 },
    { pg: 2, pe: 2, pp: 1, dg: 1 },
    { pg: 2, pe: 0, pp: 3, dg: -2 },
    { pg: 1, pe: 1, pp: 3, dg: -4 },
    { pg: 0, pe: 1, pp: 4, dg: -6 },
  ];

  const sortedPeers = [...peers].sort((a, b) => b.ovr - a.ovr);
  const orderedClubs: LeyendasClub[] = [];
  let peerCursor = 0;
  for (let rank = 1; rank <= 6; rank++) {
    if (rank === targetRank) {
      orderedClubs.push(params.team);
    } else {
      orderedClubs.push(sortedPeers[peerCursor]);
      peerCursor += 1;
    }
  }

  const groupLetters = ['Grupo A', 'Grupo B', 'Grupo C'];
  const groupName = groupLetters[params.year % groupLetters.length];

  const rows: LeyendasGroupTableRow[] = orderedClubs.map((club, idx) => {
    const pos = idx + 1;
    const tpl = templates[idx];
    const pts = tpl.pg * 3 + tpl.pe;
    const zone: 'PLAYOFFS' | 'MEDIA' | 'DESCENSO' =
      pos <= 2 ? 'PLAYOFFS' : hasRelegation && pos >= 5 ? 'DESCENSO' : 'MEDIA';
    return {
      pos,
      teamId: club.id,
      teamName: club.name,
      sigla: club.sigla,
      escudo: club.escudo,
      pj,
      pg: tpl.pg,
      pe: tpl.pe,
      pp: tpl.pp,
      dg: tpl.dg,
      pts,
      isPlayerTeam: club.id === params.team.id,
      zone,
    };
  });

  return {
    year: params.year,
    division: params.team.div,
    groupName,
    rows,
  };
}

function rollSportScore(
  sportKey: LeyendasSportKey,
  winner: 'home' | 'away',
  rng: () => number
): { homeScore: number; awayScore: number } {
  if (sportKey === 'futbol') {
    const winGoals = 2 + Math.floor(rng() * 3); // 2..4
    const loseGoals = Math.max(0, winGoals - 1 - Math.floor(rng() * 2));
    return winner === 'home'
      ? { homeScore: winGoals, awayScore: loseGoals }
      : { homeScore: loseGoals, awayScore: winGoals };
  }
  if (sportKey === 'basquet') {
    const winPts = 58 + Math.floor(rng() * 22);
    const losePts = Math.max(40, winPts - (3 + Math.floor(rng() * 14)));
    return winner === 'home'
      ? { homeScore: winPts, awayScore: losePts }
      : { homeScore: losePts, awayScore: winPts };
  }
  // Voleibol (sets: 2-0 or 2-1)
  const loseSets = rng() < 0.45 ? 1 : 0;
  return winner === 'home'
    ? { homeScore: 2, awayScore: loseSets }
    : { homeScore: loseSets, awayScore: 2 };
}

/**
 * Generates an authentic 8-team Semester 2 Playoff knockout bracket (Cuartos -> Semis -> Final)
 * using real division clubs and matching the player's exact tournament run.
 */
export function buildSemesterPlayoffBracket(params: {
  team: LeyendasClub;
  allClubs: LeyendasClub[];
  playerStage: 'CAMPEÓN' | 'FINAL' | 'SEMIFINAL' | 'CUARTOS' | 'DESCENSO';
  year: number;
  rng?: () => number;
}): LeyendasPlayoffBracketSnapshot {
  const rng = params.rng ?? Math.random;
  const peers = pickDivisionPeers(params.team, params.allClubs, 7, rng);

  // Pairings: QF1 = Player vs peer[0], QF2 = peer[1] vs peer[2], QF3 = peer[3] vs peer[4], QF4 = peer[5] vs peer[6]
  const playerWinsQf =
    params.playerStage === 'CAMPEÓN' ||
    params.playerStage === 'FINAL' ||
    params.playerStage === 'SEMIFINAL';
  const playerWinsSf =
    params.playerStage === 'CAMPEÓN' || params.playerStage === 'FINAL';
  const playerWinsFinal = params.playerStage === 'CAMPEÓN';

  const mkMatch = (
    id: string,
    round: 'CUARTOS' | 'SEMIFINAL' | 'FINAL',
    home: LeyendasClub,
    away: LeyendasClub,
    forcedWinner?: 'home' | 'away'
  ): { node: LeyendasBracketMatchNode; winner: LeyendasClub } => {
    const winnerSide: 'home' | 'away' =
      forcedWinner ?? (home.ovr + rng() * 8 >= away.ovr + rng() * 8 ? 'home' : 'away');
    const { homeScore, awayScore } = rollSportScore(params.team.sportKey, winnerSide, rng);
    return {
      node: {
        id,
        round,
        homeName: home.name,
        homeSigla: home.sigla,
        homeEscudo: home.escudo,
        awayName: away.name,
        awaySigla: away.sigla,
        awayEscudo: away.escudo,
        homeScore,
        awayScore,
        winnerSide,
        involvesPlayer: home.id === params.team.id || away.id === params.team.id,
      },
      winner: winnerSide === 'home' ? home : away,
    };
  };

  const qf1 = mkMatch(
    `qf1-${params.year}`,
    'CUARTOS',
    params.team,
    peers[0],
    playerWinsQf ? 'home' : 'away'
  );
  const qf2 = mkMatch(`qf2-${params.year}`, 'CUARTOS', peers[1], peers[2]);
  const qf3 = mkMatch(`qf3-${params.year}`, 'CUARTOS', peers[3], peers[4]);
  const qf4 = mkMatch(`qf4-${params.year}`, 'CUARTOS', peers[5], peers[6]);

  const sf1 = mkMatch(
    `sf1-${params.year}`,
    'SEMIFINAL',
    qf1.winner,
    qf2.winner,
    qf1.winner.id === params.team.id ? (playerWinsSf ? 'home' : 'away') : undefined
  );
  const sf2 = mkMatch(`sf2-${params.year}`, 'SEMIFINAL', qf3.winner, qf4.winner);

  const finalRes = mkMatch(
    `fin-${params.year}`,
    'FINAL',
    sf1.winner,
    sf2.winner,
    sf1.winner.id === params.team.id ? (playerWinsFinal ? 'home' : 'away') : undefined
  );

  return {
    year: params.year,
    division: params.team.div,
    sportKey: params.team.sportKey,
    championName: finalRes.winner.name,
    playerStage: params.playerStage,
    quarterfinals: [qf1.node, qf2.node, qf3.node, qf4.node],
    semifinals: [sf1.node, sf2.node],
    finalMatch: finalRes.node,
  };
}
