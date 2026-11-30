import type {
  LeyendasMiniGameOutcome,
  LeyendasSportKey,
} from './leyendasEngine';

export type ShootoutZone = 'LEFT' | 'CENTER' | 'RIGHT';

export type ShootoutSportMode =
  | 'PENALES_FUTBOL'
  | 'ULTIMOS_20S_BASQUET'
  | 'TIEBREAK_VOLEY';

export interface ShootoutRoundRecord {
  round: number;
  side: 'PLAYER' | 'RIVAL';
  scored: boolean;
  pointsDelta: number;
  detail: string;
}

export interface LeyendasShootoutConfig {
  id: string;
  mode: ShootoutSportMode;
  sportKey: LeyendasSportKey;
  title: string;
  subtitle: string;
  venue: string;
  teamName: string;
  rivalName: string;
  baseRounds: number; // 5 for football penalties, 3 possessions for basketball, 3-pt target for volley
  targetLeadToWin: number;
  playerOvr: number;
  sweetSpotWidth: number;
  goodZoneWidth: number;
  speedMultiplier: number;
  hypeTierLabel?: string;
}

export interface LeyendasShootoutState {
  config: LeyendasShootoutConfig;
  playerScore: number;
  rivalScore: number;
  playerAttempts: number;
  rivalAttempts: number;
  turn: 'PLAYER_ATTACK' | 'PLAYER_DEFENSE';
  suddenDeath: boolean;
  finished: boolean;
  winner: 'PLAYER' | 'RIVAL' | null;
  history: ShootoutRoundRecord[];
  lastBanner: string;
  perfectActions: number;
}

export function shouldTriggerShootout(params: {
  semester: 1 | 2;
  hasActiveInjury: boolean;
  ovr: number;
  isDailyBlitz?: boolean;
  rng?: () => number;
}): boolean {
  if (params.hasActiveInjury) return false;
  if (params.semester !== 2) return false;
  const rng = params.rng ?? Math.random;
  // Daily blitz S2 always gets a dramatic finale (~45%); regular S2 triggers ~34% when not in Gauntlet
  const chance = params.isDailyBlitz ? 0.45 : params.ovr >= 78 ? 0.36 : 0.28;
  return rng() < chance;
}

export function buildShootoutConfig(params: {
  year: number;
  sportKey: LeyendasSportKey;
  teamName: string;
  rivalName: string;
  playerOvr: number;
  hypeSweetSpotBonus?: number;
  hypeTierLabel?: string;
}): LeyendasShootoutConfig {
  const hypeBonus = params.hypeSweetSpotBonus ?? 0;
  const sweet = Math.max(10, Math.min(24, Math.round(12 + (params.playerOvr - 68) * 0.22 + hypeBonus)));
  const good = Math.max(24, Math.min(44, sweet + 16));
  const speed = Number(Math.max(0.92, Math.min(1.26, 1.0 + (params.playerOvr - 72) * 0.004)).toFixed(2));

  if (params.sportKey === 'futbol') {
    return {
      id: `shootout-fut-${params.year}`,
      mode: 'PENALES_FUTBOL',
      sportKey: 'futbol',
      title: 'Tanda de 5 Penales · Final Empatada',
      subtitle: 'Alterna entre patear tu penal con precisión y adivinar hacia dónde remata el rival. Si empatan tras 5 remates, van a muerte súbita.',
      venue: 'Cancha 1 UFRO · Definición desde los 12 pasos',
      teamName: params.teamName,
      rivalName: params.rivalName,
      baseRounds: 5,
      targetLeadToWin: 1,
      playerOvr: params.playerOvr,
      sweetSpotWidth: sweet,
      goodZoneWidth: good,
      speedMultiplier: speed,
      hypeTierLabel: params.hypeTierLabel,
    };
  }

  if (params.sportKey === 'basquet') {
    return {
      id: `shootout-basq-${params.year}`,
      mode: 'ULTIMOS_20S_BASQUET',
      sportKey: 'basquet',
      title: 'Últimos 20 Segundos · Posesión Ida y Vuelta',
      subtitle: '3 posesiones decisivas en el Gimnasio Olímpico: anota con el medidor en ataque y cierra la línea de tiro en defensa.',
      venue: 'Gimnasio Olímpico UFRO · 4° Cuarto 00:20',
      teamName: params.teamName,
      rivalName: params.rivalName,
      baseRounds: 3,
      targetLeadToWin: 1,
      playerOvr: params.playerOvr,
      sweetSpotWidth: sweet,
      goodZoneWidth: good,
      speedMultiplier: speed,
      hypeTierLabel: params.hypeTierLabel,
    };
  }

  return {
    id: `shootout-vol-${params.year}`,
    mode: 'TIEBREAK_VOLEY',
    sportKey: 'voley',
    title: 'Tie-Break de Muerte Súbita · A 3 Puntos',
    subtitle: 'Set definitivo empatado 14-14: alterna remache/saque ofensivo y lectura de bloqueo hasta sacar la ventaja definitiva.',
    venue: 'Gimnasio Olímpico UFRO · Set 5 (14–14)',
    teamName: params.teamName,
    rivalName: params.rivalName,
    baseRounds: 3,
    targetLeadToWin: 1,
    playerOvr: params.playerOvr,
    sweetSpotWidth: sweet,
    goodZoneWidth: good,
    speedMultiplier: speed,
    hypeTierLabel: params.hypeTierLabel,
  };
}

export function createInitialShootoutState(config: LeyendasShootoutConfig): LeyendasShootoutState {
  return {
    config,
    playerScore: 0,
    rivalScore: 0,
    playerAttempts: 0,
    rivalAttempts: 0,
    turn: 'PLAYER_ATTACK',
    suddenDeath: false,
    finished: false,
    winner: null,
    history: [],
    lastBanner:
      config.mode === 'PENALES_FUTBOL'
        ? 'Tu turno de patear: elige rincón y frena el medidor en la zona dorada.'
        : config.mode === 'ULTIMOS_20S_BASQUET'
        ? 'Posesión tuya: elige jugada y clava el lanzamiento.'
        : 'Saque/ataque tuyo: busca la zona libre y clava el remache.',
    perfectActions: 0,
  };
}

function checkShootoutCompletion(state: LeyendasShootoutState): {
  finished: boolean;
  winner: 'PLAYER' | 'RIVAL' | null;
  suddenDeath: boolean;
} {
  const { baseRounds, mode } = state.config;
  const pScore = state.playerScore;
  const rScore = state.rivalScore;
  const pAtt = state.playerAttempts;
  const rAtt = state.rivalAttempts;

  if (mode === 'PENALES_FUTBOL') {
    if (pAtt <= baseRounds && rAtt <= baseRounds) {
      const pRem = baseRounds - pAtt;
      const rRem = baseRounds - rAtt;
      if (pScore > rScore + rRem) {
        return { finished: true, winner: 'PLAYER', suddenDeath: false };
      }
      if (rScore > pScore + pRem) {
        return { finished: true, winner: 'RIVAL', suddenDeath: false };
      }
      if (pAtt === baseRounds && rAtt === baseRounds) {
        if (pScore !== rScore) {
          return { finished: true, winner: pScore > rScore ? 'PLAYER' : 'RIVAL', suddenDeath: false };
        }
        return { finished: false, winner: null, suddenDeath: true };
      }
      return { finished: false, winner: null, suddenDeath: false };
    }
    // Sudden death: resolve only when both sides have taken equal kicks
    if (pAtt === rAtt && pScore !== rScore) {
      return { finished: true, winner: pScore > rScore ? 'PLAYER' : 'RIVAL', suddenDeath: true };
    }
    return { finished: false, winner: null, suddenDeath: true };
  }

  // Basketball (3 possessions each -> overtime sudden death if tied) & Volleyball (3 turns each -> win by lead)
  if (pAtt >= baseRounds && rAtt >= baseRounds && pAtt === rAtt) {
    if (pScore !== rScore) {
      return {
        finished: true,
        winner: pScore > rScore ? 'PLAYER' : 'RIVAL',
        suddenDeath: pAtt > baseRounds,
      };
    }
    return { finished: false, winner: null, suddenDeath: true };
  }

  return { finished: false, winner: null, suddenDeath: state.suddenDeath };
}

/**
 * Resolves the player's offensive turn (cursor 0..100 + chosen zone).
 */
export function resolveShootoutPlayerAttack(params: {
  state: LeyendasShootoutState;
  cursorPos: number;
  aimZone: ShootoutZone;
  rng?: () => number;
}): {
  nextState: LeyendasShootoutState;
  rivalGuessZone: ShootoutZone;
  tier: 'PERFECT' | 'GOOD' | 'MISS';
} {
  const { state, cursorPos, aimZone } = params;
  const rng = params.rng ?? Math.random;
  if (state.finished || state.turn !== 'PLAYER_ATTACK') {
    return { nextState: state, rivalGuessZone: 'CENTER', tier: 'MISS' };
  }

  const zones: ShootoutZone[] = ['LEFT', 'CENTER', 'RIGHT'];
  const rivalGuessZone = zones[Math.floor(rng() * 3)] ?? 'CENTER';
  const dist = Math.abs(cursorPos - 50);
  const sweetHalf = state.config.sweetSpotWidth / 2;
  const goodHalf = state.config.goodZoneWidth / 2;

  let tier: 'PERFECT' | 'GOOD' | 'MISS';
  let scored = false;
  let pointsDelta = 0;

  if (dist <= sweetHalf) {
    tier = 'PERFECT';
    scored = true;
    pointsDelta = state.config.mode === 'ULTIMOS_20S_BASQUET' ? 3 : 1;
  } else if (dist <= goodHalf) {
    tier = 'GOOD';
    // If rival guessed the exact zone on a non-perfect shot, 40% chance they block/save it
    const rivalStopped = rivalGuessZone === aimZone && rng() < 0.4;
    scored = !rivalStopped;
    pointsDelta = scored ? (state.config.mode === 'ULTIMOS_20S_BASQUET' ? 2 : 1) : 0;
  } else {
    tier = 'MISS';
    scored = false;
    pointsDelta = 0;
  }

  const roundNum = state.playerAttempts + 1;
  let detail = '';
  if (state.config.mode === 'PENALES_FUTBOL') {
    detail =
      tier === 'PERFECT'
        ? `¡GOLAZO al ángulo (${aimZone === 'LEFT' ? 'Izquierda' : aimZone === 'RIGHT' ? 'Derecha' : 'Centro'})! Imposible para el arquero.`
        : scored
        ? `¡Gol convertido! Aseguraste el penal #${roundNum}.`
        : rivalGuessZone === aimZone && tier === 'GOOD'
        ? `El arquero de ${state.config.rivalName} adivinó el lado y la tapó.`
        : `Remate desviado fuera del arco en el penal #${roundNum}.`;
  } else if (state.config.mode === 'ULTIMOS_20S_BASQUET') {
    detail =
      tier === 'PERFECT'
        ? `¡TRIPLE LIMPIO (+3)! Explota el Gimnasio Olímpico.`
        : scored
        ? `¡Doble seguro (+2) penetrando la pintura!`
        : `El aro escupió el lanzamiento bajo marca apretada.`;
  } else {
    detail =
      tier === 'PERFECT'
        ? `¡Punto imparable sobre la línea! (+1)`
        : scored
        ? `¡Punto conseguido tras roce en el bloqueo! (+1)`
        : `El bloqueo de ${state.config.rivalName} cerró la diagonal.`;
  }

  const nextBase: LeyendasShootoutState = {
    ...state,
    playerScore: state.playerScore + pointsDelta,
    playerAttempts: state.playerAttempts + 1,
    turn: 'PLAYER_DEFENSE',
    perfectActions: state.perfectActions + (tier === 'PERFECT' ? 1 : 0),
    history: [
      ...state.history,
      { round: roundNum, side: 'PLAYER', scored, pointsDelta, detail },
    ],
    lastBanner: detail,
  };

  const check = checkShootoutCompletion(nextBase);
  return {
    nextState: {
      ...nextBase,
      finished: check.finished,
      winner: check.winner,
      suddenDeath: check.suddenDeath,
    },
    rivalGuessZone,
    tier,
  };
}

/**
 * Resolves the rival's offensive turn where the player chooses a zone to dive/block/guard.
 */
export function resolveShootoutPlayerDefense(params: {
  state: LeyendasShootoutState;
  guardZone: ShootoutZone;
  rng?: () => number;
}): {
  nextState: LeyendasShootoutState;
  rivalShotZone: ShootoutZone;
  stopped: boolean;
} {
  const { state, guardZone } = params;
  const rng = params.rng ?? Math.random;
  if (state.finished || state.turn !== 'PLAYER_DEFENSE') {
    return { nextState: state, rivalShotZone: 'CENTER', stopped: false };
  }

  const zones: ShootoutZone[] = ['LEFT', 'CENTER', 'RIGHT'];
  const rivalShotZone = zones[Math.floor(rng() * 3)] ?? 'CENTER';
  const guessedRight = rivalShotZone === guardZone;

  // Reading the right zone gives a very high stop chance (82% + OVR edge); wrong zone has a small 14% rival miss chance
  const ovrEdge = Math.max(-0.04, Math.min(0.1, (state.config.playerOvr - 75) * 0.004));
  const stopChance = guessedRight ? 0.8 + ovrEdge : 0.14;
  const stopped = rng() < stopChance;

  const pointsDelta = stopped
    ? 0
    : state.config.mode === 'ULTIMOS_20S_BASQUET'
    ? rng() < 0.35
      ? 3
      : 2
    : 1;

  const roundNum = state.rivalAttempts + 1;
  let detail = '';
  if (state.config.mode === 'PENALES_FUTBOL') {
    detail = stopped
      ? guessedRight
        ? `¡ATAJADÓN! Adivinaste el remate de ${state.config.rivalName}.`
        : `¡Palo y afuera! ${state.config.rivalName} falló su penal.`
      : `Gol de ${state.config.rivalName} en el remate #${roundNum}.`;
  } else if (state.config.mode === 'ULTIMOS_20S_BASQUET') {
    detail = stopped
      ? `¡DEFENSA CLAVE! Cortaste la línea de tiro de ${state.config.rivalName}.`
      : `${state.config.rivalName} convirtió (+${pointsDelta}) en su posesión.`;
  } else {
    detail = stopped
      ? `¡BLOQUEO MONUMENTAL! Frenaste el ataque de ${state.config.rivalName}.`
      : `Punto de ${state.config.rivalName} en el tie-break (+1).`;
  }

  const nextBase: LeyendasShootoutState = {
    ...state,
    rivalScore: state.rivalScore + pointsDelta,
    rivalAttempts: state.rivalAttempts + 1,
    turn: 'PLAYER_ATTACK',
    perfectActions: state.perfectActions + (stopped && guessedRight ? 1 : 0),
    history: [
      ...state.history,
      { round: roundNum, side: 'RIVAL', scored: !stopped, pointsDelta, detail },
    ],
    lastBanner: detail,
  };

  const check = checkShootoutCompletion(nextBase);
  return {
    nextState: {
      ...nextBase,
      finished: check.finished,
      winner: check.winner,
      suddenDeath: check.suddenDeath,
    },
    rivalShotZone,
    stopped,
  };
}

export function buildShootoutMiniGameOutcome(
  finalState: LeyendasShootoutState
): LeyendasMiniGameOutcome {
  const won = finalState.winner === 'PLAYER';
  const scoreStr = `${finalState.playerScore}–${finalState.rivalScore}`;
  const modeLabel =
    finalState.config.mode === 'PENALES_FUTBOL'
      ? 'la tanda de penales'
      : finalState.config.mode === 'ULTIMOS_20S_BASQUET'
      ? 'los últimos 20 segundos'
      : 'el tie-break definitivo';

  if (won) {
    const perfectTier = finalState.perfectActions >= 2;
    return {
      tier: perfectTier ? 'PERFECT' : 'GOOD',
      success: true,
      ovrDelta: perfectTier ? 2 : 1,
      ovrXpDelta: perfectTier ? 92 : 64,
      statBoost: perfectTier ? 4 : 3,
      headline: `¡VICTORIA EN MUERTE SÚBITA (${scoreStr})!`,
      narrative: `Con temple de acero ganaste ${modeLabel} ante ${finalState.config.rivalName}${finalState.suddenDeath ? ' en muerte súbita' : ''}.`,
    };
  }

  return {
    tier: 'MISS',
    success: false,
    ovrDelta: -1,
    ovrXpDelta: -26,
    statBoost: 1,
    headline: `Derrota dramática (${scoreStr})`,
    narrative: `${finalState.config.rivalName} se impuso en ${modeLabel}${finalState.suddenDeath ? ' tras muerte súbita' : ''}. Queda la espina para la próxima temporada.`,
  };
}
