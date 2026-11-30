import type { SportType } from '../../types/tournament';
import type { DtClub, DtMatch, DtMatchHighlight, DtPlayer } from './types';

export interface SimEntity {
  playerId: string;
  name: string;
  dorsal: number;
  position: string;
  side: 'home' | 'away';
  ovr: number;
  x: number; // 0..100 pitch width
  y: number; // 0..100 pitch height
  anchorX: number;
  anchorY: number;
  fitness: number; // 0..100
  rating: number; // 4.0..10.0
  goalsOrPoints: number;
  assistsOrRebounds: number;
  blocksOrAces: number;
}

export interface LiveMatchSimState {
  matchId: string;
  sportType: SportType;
  period: number; // 1-based
  totalPeriods: number;
  periodDurationSeconds: number;
  elapsedInPeriod: number;
  status: 'PLAYING' | 'PERIOD_BREAK' | 'FINISHED';
  homeScore: number;
  awayScore: number;
  periodScores: Array<{ home: number; away: number }>;
  /** For volleyball: points inside current set; homeScore/awayScore track sets won. */
  currentSetPoints: { home: number; away: number };
  ballX: number;
  ballY: number;
  ballOwnerId: string | null;
  possessionSide: 'home' | 'away';
  entities: SimEntity[];
  highlights: DtMatchHighlight[];
  lastBanner: string;
  tickCount: number;
}

function getFormationAnchors(
  sportType: SportType,
  formation: string,
  count: number,
  side: 'home' | 'away'
): Array<{ x: number; y: number }> {
  let base: Array<{ x: number; y: number }> = [];

  if (sportType === 'futbol7') {
    const map: Record<string, Array<{ x: number; y: number }>> = {
      '1-2-2-2': [
        { x: 9, y: 50 },
        { x: 24, y: 30 },
        { x: 24, y: 70 },
        { x: 40, y: 32 },
        { x: 40, y: 68 },
        { x: 56, y: 35 },
        { x: 56, y: 65 },
      ],
      '1-3-2-1': [
        { x: 9, y: 50 },
        { x: 23, y: 22 },
        { x: 22, y: 50 },
        { x: 23, y: 78 },
        { x: 40, y: 34 },
        { x: 40, y: 66 },
        { x: 58, y: 50 },
      ],
      '1-2-3-1': [
        { x: 9, y: 50 },
        { x: 24, y: 32 },
        { x: 24, y: 68 },
        { x: 41, y: 20 },
        { x: 39, y: 50 },
        { x: 41, y: 80 },
        { x: 59, y: 50 },
      ],
      '1-3-1-2': [
        { x: 9, y: 50 },
        { x: 23, y: 22 },
        { x: 21, y: 50 },
        { x: 23, y: 78 },
        { x: 38, y: 50 },
        { x: 56, y: 34 },
        { x: 56, y: 66 },
      ],
    };
    base = map[formation] ?? map['1-2-2-2'];
  } else if (sportType === 'basquetbol') {
    const map: Record<string, Array<{ x: number; y: number }>> = {
      'Clásica 1-2-2': [
        { x: 34, y: 50 },
        { x: 24, y: 24 },
        { x: 24, y: 76 },
        { x: 44, y: 28 },
        { x: 44, y: 72 },
      ],
      'Small Ball': [
        { x: 36, y: 50 },
        { x: 28, y: 18 },
        { x: 28, y: 82 },
        { x: 46, y: 20 },
        { x: 46, y: 80 },
      ],
      'Torres Gemelas': [
        { x: 32, y: 50 },
        { x: 22, y: 30 },
        { x: 22, y: 70 },
        { x: 45, y: 38 },
        { x: 45, y: 62 },
      ],
    };
    base = map[formation] ?? map['Clásica 1-2-2'];
  } else if (sportType === 'basquetbol3x3') {
    base =
      formation === 'Perímetro'
        ? [
            { x: 34, y: 50 },
            { x: 26, y: 20 },
            { x: 26, y: 80 },
          ]
        : [
            { x: 26, y: 50 },
            { x: 42, y: 26 },
            { x: 42, y: 74 },
          ];
  } else {
    // Voleibol: 6 players strictly on their half (left for home, right for away)
    base = [
      { x: 18, y: 22 },
      { x: 18, y: 50 },
      { x: 18, y: 78 },
      { x: 38, y: 22 },
      { x: 38, y: 50 },
      { x: 38, y: 78 },
    ];
  }

  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const pt = base[i % base.length];
    if (side === 'home') {
      out.push({ x: pt.x, y: pt.y });
    } else {
      out.push({ x: 100 - pt.x, y: 100 - pt.y });
    }
  }
  return out;
}

export function getTacticalPitchLayout(
  sportType: SportType,
  formation: string,
  count: number
): Array<{ x: number; y: number }> {
  // Normalized vertical pitch (0..100 x, 0..100 y where 90 is bottom/own goal and 15 is attack)
  const horiz = getFormationAnchors(sportType, formation, count, 'home');
  return horiz.map((pt) => ({
    x: pt.y,
    y: Math.max(12, Math.min(88, 96 - pt.x * 1.32)),
  }));
}

export function createLiveMatchSim(params: {
  match: DtMatch;
  sportType: SportType;
  homeClub: DtClub;
  awayClub: DtClub;
  homeStarters: DtPlayer[];
  awayStarters: DtPlayer[];
  periodDurationSeconds: number;
}): LiveMatchSimState {
  const { match, sportType, homeClub, awayClub, homeStarters, awayStarters, periodDurationSeconds } =
    params;

  const totalPeriods =
    sportType === 'futbol7'
      ? 2
      : sportType === 'basquetbol'
        ? 4
        : sportType === 'basquetbol3x3'
          ? 2
          : 3;

  const homeAnchors = getFormationAnchors(
    sportType,
    homeClub.tactics.formation,
    homeStarters.length,
    'home'
  );
  const awayAnchors = getFormationAnchors(
    sportType,
    awayClub.tactics.formation,
    awayStarters.length,
    'away'
  );

  const entities: SimEntity[] = [
    ...homeStarters.map((p, idx) => ({
      playerId: p.id,
      name: p.name,
      dorsal: p.dorsal,
      position: p.position,
      side: 'home' as const,
      ovr: p.ovr,
      x: homeAnchors[idx]?.x ?? 25,
      y: homeAnchors[idx]?.y ?? 50,
      anchorX: homeAnchors[idx]?.x ?? 25,
      anchorY: homeAnchors[idx]?.y ?? 50,
      fitness: Math.max(60, p.fitness),
      rating: 6.4,
      goalsOrPoints: 0,
      assistsOrRebounds: 0,
      blocksOrAces: 0,
    })),
    ...awayStarters.map((p, idx) => ({
      playerId: p.id,
      name: p.name,
      dorsal: p.dorsal,
      position: p.position,
      side: 'away' as const,
      ovr: p.ovr,
      x: awayAnchors[idx]?.x ?? 75,
      y: awayAnchors[idx]?.y ?? 50,
      anchorX: awayAnchors[idx]?.x ?? 75,
      anchorY: awayAnchors[idx]?.y ?? 50,
      fitness: Math.max(60, p.fitness),
      rating: 6.4,
      goalsOrPoints: 0,
      assistsOrRebounds: 0,
      blocksOrAces: 0,
    })),
  ];

  const firstOwner = entities[Math.floor(homeStarters.length / 2)] ?? entities[0];

  return {
    matchId: match.id,
    sportType,
    period: 1,
    totalPeriods,
    periodDurationSeconds: Math.max(10, periodDurationSeconds),
    elapsedInPeriod: 0,
    status: 'PLAYING',
    homeScore: 0,
    awayScore: 0,
    periodScores: [{ home: 0, away: 0 }],
    currentSetPoints: { home: 0, away: 0 },
    ballX: 50,
    ballY: 50,
    ballOwnerId: firstOwner?.playerId ?? null,
    possessionSide: 'home',
    entities,
    highlights: [],
    lastBanner: `¡Comienza el partido en la UFRO! ${homeClub.sigla} vs ${awayClub.sigla}`,
    tickCount: 0,
  };
}

export function applyLiveSubstitution(
  sim: LiveMatchSimState,
  side: 'home' | 'away',
  outPlayerId: string,
  inPlayer: DtPlayer
): LiveMatchSimState {
  const existing = sim.entities.find((e) => e.playerId === outPlayerId && e.side === side);
  if (!existing) return sim;

  const replacement: SimEntity = {
    playerId: inPlayer.id,
    name: inPlayer.name,
    dorsal: inPlayer.dorsal,
    position: inPlayer.position,
    side,
    ovr: inPlayer.ovr,
    x: existing.x,
    y: existing.y,
    anchorX: existing.anchorX,
    anchorY: existing.anchorY,
    fitness: Math.max(75, inPlayer.fitness),
    rating: 6.5,
    goalsOrPoints: 0,
    assistsOrRebounds: 0,
    blocksOrAces: 0,
  };

  const subHighlight: DtMatchHighlight = {
    minute: Math.max(1, Math.round(sim.elapsedInPeriod)),
    period: sim.period,
    teamId: side,
    playerId: inPlayer.id,
    playerName: inPlayer.name,
    type: 'SUB',
    points: 0,
    text: `Ingresa ${inPlayer.name} por ${existing.name}.`,
  };

  return {
    ...sim,
    entities: sim.entities.map((e) => (e.playerId === outPlayerId ? replacement : e)),
    ballOwnerId: sim.ballOwnerId === outPlayerId ? inPlayer.id : sim.ballOwnerId,
    lastBanner: `Cambio táctico: entra #${inPlayer.dorsal} ${inPlayer.name} por ${existing.name}.`,
    highlights: [subHighlight, ...sim.highlights].slice(0, 30),
  };
}

export function stepLiveMatchSim(
  sim: LiveMatchSimState,
  dtSeconds: number,
  homeClub: DtClub,
  awayClub: DtClub,
  rng: () => number = Math.random
): LiveMatchSimState {
  if (sim.status !== 'PLAYING') return sim;

  const nextElapsed = sim.elapsedInPeriod + dtSeconds;
  const tickCount = sim.tickCount + 1;
  let homeScore = sim.homeScore;
  let awayScore = sim.awayScore;
  const periodScores = sim.periodScores.map((p) => ({ ...p }));
  let currentSetPoints = { ...sim.currentSetPoints };
  let possessionSide = sim.possessionSide;
  let ballOwnerId = sim.ballOwnerId;
  let ballX = sim.ballX;
  let ballY = sim.ballY;
  let lastBanner = sim.lastBanner;
  const highlights = [...sim.highlights];

  const homeEntities = sim.entities.filter((e) => e.side === 'home');
  const awayEntities = sim.entities.filter((e) => e.side === 'away');
  const homeAvgOvr =
    homeEntities.reduce((a, e) => a + e.ovr * (0.65 + e.fitness / 280), 0) /
    Math.max(1, homeEntities.length);
  const awayAvgOvr =
    awayEntities.reduce((a, e) => a + e.ovr * (0.65 + e.fitness / 280), 0) /
    Math.max(1, awayEntities.length);

  const mentalityBonus = (m: DtClub['tactics']['mentality']) =>
    m === 'Ofensiva' ? 2.5 : m === 'Defensiva' ? -1.5 : 0;
  const homePower = homeAvgOvr + mentalityBonus(homeClub.tactics.mentality) + 1.5;
  const awayPower = awayAvgOvr + mentalityBonus(awayClub.tactics.mentality);

  // Move entities gently around tactical anchors + ball gravity
  const updatedEntities = sim.entities.map((e) => {
    const isAttacking = e.side === possessionSide;
    const attackShift =
      sim.sportType === 'voleibol'
        ? 0
        : isAttacking
          ? e.side === 'home'
            ? 14
            : -14
          : e.side === 'home'
            ? -6
            : 6;
    const isGk = sim.sportType === 'futbol7' && e.position === 'POR';
    const targetX = isGk
      ? e.anchorX
      : Math.max(8, Math.min(92, e.anchorX + attackShift + (rng() - 0.5) * 9));
    const targetY = Math.max(10, Math.min(90, e.anchorY + (ballY - e.anchorY) * 0.16 + (rng() - 0.5) * 10));

    const nx = e.x + (targetX - e.x) * 0.28;
    const ny = e.y + (targetY - e.y) * 0.28;
    const fatigueDrop = dtSeconds * (sim.sportType === 'voleibol' ? 0.12 : 0.22);

    return {
      ...e,
      x: Math.max(5, Math.min(95, nx)),
      y: Math.max(8, Math.min(92, ny)),
      fitness: Math.max(25, e.fitness - fatigueDrop),
    };
  });

  // Pass & possession logic every tick
  const sidePlayers = updatedEntities.filter((e) => e.side === possessionSide);
  const oppPlayers = updatedEntities.filter((e) => e.side !== possessionSide);

  if (tickCount % 3 === 0 && sidePlayers.length > 0) {
    const receiver = sidePlayers[Math.floor(rng() * sidePlayers.length)];
    ballOwnerId = receiver.playerId;
  }

  const owner = updatedEntities.find((e) => e.playerId === ballOwnerId) ?? sidePlayers[0];
  if (owner) {
    ballX = ballX + (owner.x - ballX) * 0.52;
    ballY = ballY + (owner.y - ballY) * 0.52;
  }

  // Sport-specific rapid action resolution
  const actionChance =
    sim.sportType === 'futbol7'
      ? 0.085
      : sim.sportType === 'basquetbol'
        ? 0.34
        : sim.sportType === 'basquetbol3x3'
          ? 0.32
          : 0.42;

  if (rng() < actionChance * dtSeconds * 2.4 && sidePlayers.length > 0) {
    const attackProb =
      possessionSide === 'home'
        ? Math.max(0.28, Math.min(0.72, 0.5 + (homePower - awayPower) * 0.018))
        : Math.max(0.28, Math.min(0.72, 0.5 + (awayPower - homePower) * 0.018));

    const shooter =
      sidePlayers.filter((p) => p.position !== 'POR')[
        Math.floor(rng() * Math.max(1, sidePlayers.filter((p) => p.position !== 'POR').length))
      ] ?? sidePlayers[0];
    const assister =
      sidePlayers.find((p) => p.playerId !== shooter.playerId) ?? shooter;
    const defender = oppPlayers[Math.floor(rng() * oppPlayers.length)];
    const teamClub = possessionSide === 'home' ? homeClub : awayClub;
    const minuteMark = Math.max(
      1,
      Math.round(((sim.period - 1) * sim.periodDurationSeconds + nextElapsed) / 2.2)
    );

    if (rng() < attackProb) {
      if (sim.sportType === 'futbol7') {
        if (possessionSide === 'home') homeScore += 1;
        else awayScore += 1;
        periodScores[sim.period - 1][possessionSide] += 1;
        shooter.goalsOrPoints += 1;
        shooter.rating = Math.min(10, Number((shooter.rating + 0.85).toFixed(1)));
        if (assister.playerId !== shooter.playerId) {
          assister.assistsOrRebounds += 1;
          assister.rating = Math.min(10, Number((assister.rating + 0.4).toFixed(1)));
        }
        ballX = possessionSide === 'home' ? 95 : 5;
        ballY = 50;
        lastBanner = `¡GOL de ${teamClub.sigla}! ${shooter.name} define con clase.`;
        highlights.unshift({
          minute: minuteMark,
          period: sim.period,
          teamId: teamClub.id,
          playerId: shooter.playerId,
          playerName: shooter.name,
          type: 'SCORE',
          points: 1,
          text: `Gol de ${shooter.name} (${teamClub.sigla}) tras pase de ${assister.name}.`,
        });
        possessionSide = possessionSide === 'home' ? 'away' : 'home';
      } else if (sim.sportType === 'basquetbol' || sim.sportType === 'basquetbol3x3') {
        const isThree =
          sim.sportType === 'basquetbol3x3' ? rng() < 0.34 : rng() < 0.32;
        const pts =
          sim.sportType === 'basquetbol3x3' ? (isThree ? 2 : 1) : isThree ? 3 : 2;
        if (possessionSide === 'home') homeScore += pts;
        else awayScore += pts;
        periodScores[sim.period - 1][possessionSide] += pts;
        shooter.goalsOrPoints += pts;
        shooter.rating = Math.min(10, Number((shooter.rating + pts * 0.18).toFixed(1)));
        if (assister.playerId !== shooter.playerId && rng() < 0.6) {
          assister.assistsOrRebounds += 1;
          assister.rating = Math.min(10, Number((assister.rating + 0.14).toFixed(1)));
        }
        ballX = possessionSide === 'home' ? 92 : 8;
        ballY = 50;
        lastBanner = isThree
          ? `¡TRIPLE de ${shooter.name} (${teamClub.sigla})! +${pts}`
          : `Canasta de ${shooter.name} (${teamClub.sigla}) +${pts}`;
        highlights.unshift({
          minute: minuteMark,
          period: sim.period,
          teamId: teamClub.id,
          playerId: shooter.playerId,
          playerName: shooter.name,
          type: isThree ? 'TRIPLE' : 'SCORE',
          points: pts,
          text: `${isThree ? 'Triple' : 'Conversión'} de ${shooter.name} (+${pts}).`,
        });
        possessionSide = possessionSide === 'home' ? 'away' : 'home';
      } else {
        // Voleibol rally point
        const isAce = rng() < 0.22;
        currentSetPoints[possessionSide] += 1;
        periodScores[sim.period - 1][possessionSide] = currentSetPoints[possessionSide];
        shooter.goalsOrPoints += 1;
        if (isAce) shooter.blocksOrAces += 1;
        shooter.rating = Math.min(10, Number((shooter.rating + 0.12).toFixed(1)));
        ballX = possessionSide === 'home' ? 84 : 16;
        ballY = 25 + rng() * 50;
        lastBanner = isAce
          ? `¡ACE de ${shooter.name} (${teamClub.sigla})! Set: ${currentSetPoints.home}-${currentSetPoints.away}`
          : `Remate ganador de ${shooter.name} (${teamClub.sigla}) · ${currentSetPoints.home}-${currentSetPoints.away}`;
        if (isAce || (currentSetPoints.home + currentSetPoints.away) % 5 === 0) {
          highlights.unshift({
            minute: minuteMark,
            period: sim.period,
            teamId: teamClub.id,
            playerId: shooter.playerId,
            playerName: shooter.name,
            type: isAce ? 'ACE' : 'SCORE',
            points: 1,
            text: isAce
              ? `Ace directo de ${shooter.name} (${teamClub.sigla}).`
              : `Remate imparable de ${shooter.name} (${teamClub.sigla}).`,
          });
        }
      }
    } else {
      // Defensive stop / save / block / turnover
      if (defender) {
        if (sim.sportType === 'voleibol') {
          defender.blocksOrAces += 1;
          const oppSide = possessionSide === 'home' ? 'away' : 'home';
          currentSetPoints[oppSide] += 1;
          periodScores[sim.period - 1][oppSide] = currentSetPoints[oppSide];
          lastBanner = `¡BLOQUEO de ${defender.name}! Punto para ${oppSide === 'home' ? homeClub.sigla : awayClub.sigla}.`;
        } else if (sim.sportType === 'futbol7') {
          defender.rating = Math.min(10, Number((defender.rating + 0.22).toFixed(1)));
          lastBanner = `Gran cierre defensivo de ${defender.name} para recuperar el balón.`;
        } else {
          defender.assistsOrRebounds += 1;
          defender.rating = Math.min(10, Number((defender.rating + 0.16).toFixed(1)));
          lastBanner = `Rebote y recuperación de ${defender.name}.`;
        }
      }
      possessionSide = possessionSide === 'home' ? 'away' : 'home';
    }
  }

  // Check period end / volleyball set completion
  let status: LiveMatchSimState['status'] = 'PLAYING';
  let elapsedOut = nextElapsed;

  if (sim.sportType === 'voleibol') {
    const targetPts = sim.period === 3 ? 15 : 25;
    const setWonByHome =
      currentSetPoints.home >= targetPts && currentSetPoints.home - currentSetPoints.away >= 2;
    const setWonByAway =
      currentSetPoints.away >= targetPts && currentSetPoints.away - currentSetPoints.home >= 2;
    const timeUp = nextElapsed >= sim.periodDurationSeconds;

    if (setWonByHome || setWonByAway || timeUp) {
      let winner: 'home' | 'away' = 'home';
      if (setWonByHome) winner = 'home';
      else if (setWonByAway) winner = 'away';
      else if (currentSetPoints.home > currentSetPoints.away) winner = 'home';
      else if (currentSetPoints.away > currentSetPoints.home) winner = 'away';
      else {
        winner = homePower >= awayPower ? 'home' : 'away';
        currentSetPoints[winner] += 2;
        periodScores[sim.period - 1][winner] = currentSetPoints[winner];
      }
      if (winner === 'home') homeScore += 1;
      else awayScore += 1;

      if (homeScore >= 2 || awayScore >= 2 || sim.period >= sim.totalPeriods) {
        status = 'FINISHED';
        lastBanner = `¡Final del encuentro! ${homeClub.sigla} ${homeScore} - ${awayScore} ${awayClub.sigla} en sets.`;
      } else {
        status = 'PERIOD_BREAK';
        lastBanner = `Fin del Set ${sim.period} (${currentSetPoints.home}-${currentSetPoints.away}). Pulsa Continuar para el siguiente set.`;
      }
      elapsedOut = sim.periodDurationSeconds;
    }
  } else if (nextElapsed >= sim.periodDurationSeconds) {
    elapsedOut = sim.periodDurationSeconds;
    if (sim.period >= sim.totalPeriods) {
      status = 'FINISHED';
      lastBanner = `¡Pitazo final! ${homeClub.sigla} ${homeScore} - ${awayScore} ${awayClub.sigla}.`;
    } else {
      status = 'PERIOD_BREAK';
      lastBanner =
        sim.sportType === 'futbol7'
          ? `Entretiempo: ${homeClub.sigla} ${homeScore} - ${awayScore} ${awayClub.sigla}. Ajusta tu táctica y pulsa Continuar.`
          : `Fin del periodo ${sim.period}. Pulsa Continuar para reanudar.`;
    }
  }

  return {
    ...sim,
    elapsedInPeriod: elapsedOut,
    status,
    homeScore,
    awayScore,
    periodScores,
    currentSetPoints,
    ballX,
    ballY,
    ballOwnerId,
    possessionSide,
    entities: updatedEntities,
    highlights: highlights.slice(0, 30),
    lastBanner,
    tickCount,
  };
}

export function resumeNextPeriod(sim: LiveMatchSimState): LiveMatchSimState {
  if (sim.status !== 'PERIOD_BREAK') return sim;
  const nextPeriod = sim.period + 1;
  return {
    ...sim,
    period: nextPeriod,
    elapsedInPeriod: 0,
    status: 'PLAYING',
    currentSetPoints: { home: 0, away: 0 },
    periodScores: [...sim.periodScores, { home: 0, away: 0 }],
    ballX: 50,
    ballY: 50,
    lastBanner: `¡Arranca el periodo ${nextPeriod}!`,
  };
}

export function finishLiveMatchInstantly(
  sim: LiveMatchSimState,
  homeClub: DtClub,
  awayClub: DtClub,
  rng: () => number = Math.random
): LiveMatchSimState {
  let cur = sim;
  let guard = 0;
  while (cur.status !== 'FINISHED' && guard < 1200) {
    guard += 1;
    if (cur.status === 'PERIOD_BREAK') {
      cur = resumeNextPeriod(cur);
    }
    cur = stepLiveMatchSim(cur, 1.5, homeClub, awayClub, rng);
  }
  return cur;
}

export function quickSimMatch(params: {
  match: DtMatch;
  sportType: SportType;
  homeClub: DtClub;
  awayClub: DtClub;
  homeStarters: DtPlayer[];
  awayStarters: DtPlayer[];
  allowDraw: boolean;
  rng?: () => number;
}): LiveMatchSimState {
  const rng = params.rng ?? Math.random;
  let sim = createLiveMatchSim({
    match: params.match,
    sportType: params.sportType,
    homeClub: params.homeClub,
    awayClub: params.awayClub,
    homeStarters: params.homeStarters,
    awayStarters: params.awayStarters,
    periodDurationSeconds: params.sportType === 'basquetbol' ? 24 : 40,
  });
  sim = finishLiveMatchInstantly(sim, params.homeClub, params.awayClub, rng);

  // Knockout tiebreaker if draws aren't allowed
  if (!params.allowDraw && sim.homeScore === sim.awayScore) {
    const homeEdge = params.homeClub.strengthOvr >= params.awayClub.strengthOvr ? 0.55 : 0.45;
    if (rng() < homeEdge) {
      sim = {
        ...sim,
        homeScore: sim.homeScore + 1,
        lastBanner: `${params.homeClub.sigla} se lleva el desempate definitivo.`,
      };
    } else {
      sim = {
        ...sim,
        awayScore: sim.awayScore + 1,
        lastBanner: `${params.awayClub.sigla} se lleva el desempate definitivo.`,
      };
    }
  }
  return sim;
}
