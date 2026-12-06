import type { SportType } from '../../types/tournament';
import type {
  DtClub,
  DtMatch,
  DtMatchHighlight,
  DtPenaltyKickRecord,
  DtPlayer,
  PenaltyDirection,
} from './types';
import {
  getDefaultInstructionForPosition,
  getFormationSlots,
  resolvePlayerInstruction,
} from './tacticsCatalog';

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
  slotIndex?: number;
  slotLabel?: string;
  instructionId?: string;
  instructionLabel?: string;
  fitness: number; // 0..100
  rating: number; // 4.0..10.0
  goalsOrPoints: number;
  assistsOrRebounds: number;
  blocksOrAces: number;
}

export type MatchSimPhase =
  | 'BUILDUP'
  | 'PASS_FLIGHT'
  | 'SHOT_FLIGHT'
  | 'GOAL_CELEBRATION'
  | 'SAVE_REBOUND';

export interface SimGoalCelebration {
  side: 'home' | 'away';
  scorerName: string;
  scorerDorsal: number;
  assisterName?: string;
  clubSigla: string;
  clubColor: string;
  label: string; // "¡GOOOL!" | "¡TRIPLE!" | "¡CANASTA!" | "¡ACE!" | "¡PUNTO!"
  points: number;
  ttlTicks: number;
}

export interface SimSaveFlash {
  text: string;
  x: number;
  y: number;
  ttlTicks: number;
}

export interface PenaltyTakerInfo {
  playerId: string;
  name: string;
  dorsal: number;
  ovr: number;
}

export interface LivePenaltyShootoutState {
  homeScore: number;
  awayScore: number;
  homeTaken: number;
  awayTaken: number;
  currentRound: number; // 1-based
  turnSide: 'home' | 'away';
  homeTakers: PenaltyTakerInfo[];
  awayTakers: PenaltyTakerInfo[];
  homeKeeper: { playerId: string; name: string; ovr: number };
  awayKeeper: { playerId: string; name: string; ovr: number };
  kicks: DtPenaltyKickRecord[];
  lastKick: DtPenaltyKickRecord | null;
  finished: boolean;
  winnerSide: 'home' | 'away' | null;
  suddenDeath: boolean;
}

export interface LiveMatchSimState {
  matchId: string;
  sportType: SportType;
  allowDraw: boolean;
  period: number; // 1-based
  totalPeriods: number;
  periodDurationSeconds: number;
  elapsedInPeriod: number;
  status: 'PLAYING' | 'PERIOD_BREAK' | 'PENALTY_SHOOTOUT' | 'FINISHED';
  homeScore: number;
  awayScore: number;
  periodScores: Array<{ home: number; away: number }>;
  /** For volleyball: points inside current set; homeScore/awayScore track sets won. */
  currentSetPoints: { home: number; away: number };
  penaltyShootout?: LivePenaltyShootoutState;
  ballX: number;
  ballY: number;
  ballStartX: number;
  ballStartY: number;
  ballTargetX: number;
  ballTargetY: number;
  ballProgress: number; // 0..1 during PASS_FLIGHT or SHOT_FLIGHT
  ballTrail: Array<{ x: number; y: number }>;
  ballOwnerId: string | null;
  pendingReceiverId: string | null;
  pendingShotSuccess: boolean;
  pendingShotPoints: number;
  pendingShotIsSpecial: boolean; // triple / ace
  pendingShooterId: string | null;
  pendingAssisterId: string | null;
  phase: MatchSimPhase;
  phaseTicks: number;
  possessionSide: 'home' | 'away';
  goalEvent: SimGoalCelebration | null;
  saveFlash: SimSaveFlash | null;
  entities: SimEntity[];
  highlights: DtMatchHighlight[];
  lastBanner: string;
  tickCount: number;
  halftimeTalkUsed?: boolean;
}

/**
 * Returns true if the match is a direct-elimination / knockout tie
 * that CANNOT finish in a draw (Playoffs, Final Four, Copa Facultad, Interfacultad).
 */
export function isKnockoutMatch(match: Pick<DtMatch, 'competition'>): boolean {
  return (
    match.competition === 'PLAYOFFS' ||
    match.competition === 'FINAL_FOUR' ||
    match.competition === 'COPA_FACULTAD' ||
    match.competition === 'INTERFACULTAD'
  );
}

function getFormationAnchors(
  sportType: SportType,
  formation: string,
  count: number,
  side: 'home' | 'away'
): Array<{ x: number; y: number; label: string }> {
  const slots = getFormationSlots(sportType, formation);
  const out: Array<{ x: number; y: number; label: string }> = [];
  for (let i = 0; i < count; i += 1) {
    const slot = slots[i % slots.length];
    if (side === 'home') {
      out.push({ x: slot.simX, y: slot.simY, label: slot.label });
    } else {
      out.push({ x: 100 - slot.simX, y: 100 - slot.simY, label: slot.label });
    }
  }
  return out;
}

export function getTacticalPitchLayout(
  sportType: SportType,
  formation: string,
  count: number
): Array<{ x: number; y: number; label?: string }> {
  const slots = getFormationSlots(sportType, formation);
  const out: Array<{ x: number; y: number; label?: string }> = [];
  for (let i = 0; i < count; i += 1) {
    const slot = slots[i % slots.length];
    out.push({ x: slot.pitchX, y: slot.pitchY, label: slot.label });
  }
  return out;
}

export function createLiveMatchSim(params: {
  match: DtMatch;
  sportType: SportType;
  homeClub: DtClub;
  awayClub: DtClub;
  homeStarters: DtPlayer[];
  awayStarters: DtPlayer[];
  periodDurationSeconds: number;
  allowDraw?: boolean;
}): LiveMatchSimState {
  const { match, sportType, homeClub, awayClub, homeStarters, awayStarters, periodDurationSeconds } =
    params;
  const allowDraw = params.allowDraw ?? !isKnockoutMatch(match);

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

  const homeTaskMap = new Map(
    (homeClub.tactics.specialTasks ?? []).map((t) => [t.playerId, t.instruction])
  );
  const awayTaskMap = new Map(
    (awayClub.tactics.specialTasks ?? []).map((t) => [t.playerId, t.instruction])
  );

  const entities: SimEntity[] = [
    ...homeStarters.map((p, idx) => {
      const rawInst =
        homeTaskMap.get(p.id) ?? getDefaultInstructionForPosition(sportType, p.position, idx);
      const resolved = resolvePlayerInstruction(sportType, rawInst, p.position);
      return {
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
        slotIndex: idx,
        slotLabel: homeAnchors[idx]?.label ?? p.position,
        instructionId: resolved.id,
        instructionLabel: resolved.shortLabel,
        fitness: Math.max(60, p.fitness),
        rating: 6.4,
        goalsOrPoints: 0,
        assistsOrRebounds: 0,
        blocksOrAces: 0,
      };
    }),
    ...awayStarters.map((p, idx) => {
      const rawInst =
        awayTaskMap.get(p.id) ?? getDefaultInstructionForPosition(sportType, p.position, idx);
      const resolved = resolvePlayerInstruction(sportType, rawInst, p.position);
      return {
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
        slotIndex: idx,
        slotLabel: awayAnchors[idx]?.label ?? p.position,
        instructionId: resolved.id,
        instructionLabel: resolved.shortLabel,
        fitness: Math.max(60, p.fitness),
        rating: 6.4,
        goalsOrPoints: 0,
        assistsOrRebounds: 0,
        blocksOrAces: 0,
      };
    }),
  ];

  const firstOwner =
    entities.find((e) => e.side === 'home' && e.position !== 'POR') ?? entities[0];

  return {
    matchId: match.id,
    sportType,
    allowDraw,
    period: 1,
    totalPeriods,
    periodDurationSeconds: Math.max(10, periodDurationSeconds),
    elapsedInPeriod: 0,
    status: 'PLAYING',
    homeScore: 0,
    awayScore: 0,
    periodScores: [{ home: 0, away: 0 }],
    currentSetPoints: { home: 0, away: 0 },
    ballX: firstOwner?.x ?? 50,
    ballY: firstOwner?.y ?? 50,
    ballStartX: firstOwner?.x ?? 50,
    ballStartY: firstOwner?.y ?? 50,
    ballTargetX: firstOwner?.x ?? 50,
    ballTargetY: firstOwner?.y ?? 50,
    ballProgress: 1,
    ballTrail: [],
    ballOwnerId: firstOwner?.playerId ?? null,
    pendingReceiverId: null,
    pendingShotSuccess: false,
    pendingShotPoints: 1,
    pendingShotIsSpecial: false,
    pendingShooterId: null,
    pendingAssisterId: null,
    phase: 'BUILDUP',
    phaseTicks: 0,
    possessionSide: 'home',
    goalEvent: null,
    saveFlash: null,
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
  inPlayer: DtPlayer,
  customInstruction?: string
): LiveMatchSimState {
  const existing = sim.entities.find((e) => e.playerId === outPlayerId && e.side === side);
  if (!existing) return sim;

  const resolved = resolvePlayerInstruction(
    sim.sportType,
    customInstruction ?? existing.instructionId ?? getDefaultInstructionForPosition(sim.sportType, inPlayer.position, existing.slotIndex ?? 0),
    inPlayer.position
  );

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
    slotIndex: existing.slotIndex,
    slotLabel: existing.slotLabel,
    instructionId: resolved.id,
    instructionLabel: resolved.shortLabel,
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
    text: `Ingresa ${inPlayer.name} (${inPlayer.position}) por ${existing.name}.`,
  };

  return {
    ...sim,
    entities: sim.entities.map((e) => (e.playerId === outPlayerId ? replacement : e)),
    ballOwnerId: sim.ballOwnerId === outPlayerId ? inPlayer.id : sim.ballOwnerId,
    lastBanner: `Cambio táctico: entra #${inPlayer.dorsal} ${inPlayer.name} por ${existing.name}.`,
    highlights: [subHighlight, ...sim.highlights].slice(0, 30),
  };
}

export function applyLiveFormationChange(
  sim: LiveMatchSimState,
  side: 'home' | 'away',
  newFormation: string
): LiveMatchSimState {
  const sideList = sim.entities.filter((e) => e.side === side);
  const anchors = getFormationAnchors(sim.sportType, newFormation, sideList.length, side);
  let sideIdx = 0;

  const nextEntities = sim.entities.map((e) => {
    if (e.side !== side) return e;
    const anchor = anchors[sideIdx] ?? { x: e.anchorX, y: e.anchorY, label: e.slotLabel ?? e.position };
    const idx = sideIdx;
    sideIdx += 1;
    return {
      ...e,
      anchorX: anchor.x,
      anchorY: anchor.y,
      slotIndex: idx,
      slotLabel: anchor.label,
    };
  });

  return {
    ...sim,
    entities: nextEntities,
    lastBanner: `Ajuste táctico en vivo: nuevo esquema ${newFormation}.`,
  };
}

export function applyLivePositionSwap(
  sim: LiveMatchSimState,
  side: 'home' | 'away',
  playerAId: string,
  playerBId: string
): LiveMatchSimState {
  const entA = sim.entities.find((e) => e.playerId === playerAId && e.side === side);
  const entB = sim.entities.find((e) => e.playerId === playerBId && e.side === side);
  if (!entA || !entB || entA.playerId === entB.playerId) return sim;

  const nextEntities = sim.entities.map((e) => {
    if (e.playerId === entA.playerId) {
      return {
        ...e,
        anchorX: entB.anchorX,
        anchorY: entB.anchorY,
        slotIndex: entB.slotIndex,
        slotLabel: entB.slotLabel,
      };
    }
    if (e.playerId === entB.playerId) {
      return {
        ...e,
        anchorX: entA.anchorX,
        anchorY: entA.anchorY,
        slotIndex: entA.slotIndex,
        slotLabel: entA.slotLabel,
      };
    }
    return e;
  });

  return {
    ...sim,
    entities: nextEntities,
    lastBanner: `Permuta táctica: ${entA.name.split(' ')[0]} y ${entB.name.split(' ')[0]} intercambian zonas.`,
  };
}

export function applyLiveInstructionChange(
  sim: LiveMatchSimState,
  side: 'home' | 'away',
  playerId: string,
  instructionIdOrLabel: string
): LiveMatchSimState {
  const target = sim.entities.find((e) => e.playerId === playerId && e.side === side);
  if (!target) return sim;
  const resolved = resolvePlayerInstruction(sim.sportType, instructionIdOrLabel, target.position);

  return {
    ...sim,
    entities: sim.entities.map((e) =>
      e.playerId === playerId && e.side === side
        ? {
            ...e,
            instructionId: resolved.id,
            instructionLabel: resolved.shortLabel,
          }
        : e
    ),
    lastBanner: `Indicación en vivo: ${target.name.split(' ')[0]} pasa a rol "${resolved.label}".`,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function stepLiveMatchSim(
  sim: LiveMatchSimState,
  dtSeconds: number,
  homeClub: DtClub,
  awayClub: DtClub,
  rng: () => number = Math.random,
  fastMode = false
): LiveMatchSimState {
  if (sim.status !== 'PLAYING') return sim;

  const tickCount = sim.tickCount + 1;
  let homeScore = sim.homeScore;
  let awayScore = sim.awayScore;
  const periodScores = sim.periodScores.map((p) => ({ ...p }));
  let currentSetPoints = { ...sim.currentSetPoints };
  let possessionSide = sim.possessionSide;
  let ballOwnerId = sim.ballOwnerId;
  let pendingReceiverId = sim.pendingReceiverId;
  let pendingShotSuccess = sim.pendingShotSuccess;
  let pendingShotPoints = sim.pendingShotPoints;
  let pendingShotIsSpecial = sim.pendingShotIsSpecial;
  let pendingShooterId = sim.pendingShooterId;
  let pendingAssisterId = sim.pendingAssisterId;
  let ballX = sim.ballX;
  let ballY = sim.ballY;
  let ballStartX = sim.ballStartX;
  let ballStartY = sim.ballStartY;
  let ballTargetX = sim.ballTargetX;
  let ballTargetY = sim.ballTargetY;
  let ballProgress = sim.ballProgress;
  let phase: MatchSimPhase = sim.phase;
  let phaseTicks = sim.phaseTicks + 1;
  let goalEvent = sim.goalEvent
    ? sim.goalEvent.ttlTicks > 1
      ? { ...sim.goalEvent, ttlTicks: sim.goalEvent.ttlTicks - 1 }
      : null
    : null;
  let saveFlash = sim.saveFlash
    ? sim.saveFlash.ttlTicks > 1
      ? { ...sim.saveFlash, ttlTicks: sim.saveFlash.ttlTicks - 1 }
      : null
    : null;
  let lastBanner = sim.lastBanner;
  const highlights = [...sim.highlights];
  let ballTrail = [...sim.ballTrail];

  // Pause clock briefly during goal celebration (in visual live mode)
  const isCelebrating = phase === 'GOAL_CELEBRATION' && !fastMode;
  const nextElapsed = isCelebrating ? sim.elapsedInPeriod : sim.elapsedInPeriod + dtSeconds;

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
  const homePower = homeAvgOvr + mentalityBonus(homeClub.tactics.mentality) + 1.4;
  const awayPower = awayAvgOvr + mentalityBonus(awayClub.tactics.mentality);

  // 1. Update goal celebration phase -> cleanly reset to kickoff
  if (phase === 'GOAL_CELEBRATION') {
    if (fastMode || !goalEvent || phaseTicks >= 12) {
      phase = 'BUILDUP';
      phaseTicks = 0;
      goalEvent = null;
      const kickoffSidePlayers = sim.entities.filter(
        (e) => e.side === possessionSide && e.position !== 'POR'
      );
      const starter = kickoffSidePlayers[0] ?? sim.entities[0];
      ballOwnerId = starter?.playerId ?? null;
      ballX = 50;
      ballY = 50;
      ballStartX = 50;
      ballStartY = 50;
      ballTargetX = 50;
      ballTargetY = 50;
      ballTrail = [];
    }
  }

  // 2. Smooth tactical player movement (Elite F7 zonal basculación, pressing/cover, overlaps, false-9, man-marking)
  const homeTopStar = [...homeEntities]
    .filter((p) => p.position !== 'POR')
    .sort((a, b) => b.ovr - a.ovr)[0];
  const awayTopStar = [...awayEntities]
    .filter((p) => p.position !== 'POR')
    .sort((a, b) => b.ovr - a.ovr)[0];

  // Nearest 2 defending outfielders form the press + cover pair (presión + cobertura)
  const defendingOutfield = sim.entities
    .filter((p) => p.side !== possessionSide && !(sim.sportType === 'futbol7' && p.position === 'POR'))
    .map((p) => ({
      id: p.playerId,
      dist: Math.hypot(p.x - ballX, p.y - ballY),
    }))
    .sort((a, b) => a.dist - b.dist);
  const presserId = defendingOutfield[0]?.id ?? null;
  const coverId = defendingOutfield[1]?.id ?? null;

  const isCounterTransition =
    sim.sportType === 'futbol7' &&
    phase === 'BUILDUP' &&
    phaseTicks <= 4 &&
    ((possessionSide === 'home' && ballX < 52) || (possessionSide === 'away' && ballX > 48));

  const updatedEntities = sim.entities.map((e, idx) => {
    const isAttacking = e.side === possessionSide;
    const dir = e.side === 'home' ? 1 : -1;
    const club = e.side === 'home' ? homeClub : awayClub;
    const isOwner = e.playerId === ballOwnerId && phase === 'BUILDUP';
    const isReceiver = e.playerId === pendingReceiverId && phase === 'PASS_FLIGHT';
    const isGk = sim.sportType === 'futbol7' && e.position === 'POR';
    const inst = e.instructionId ?? '';

    const mentalityShift =
      club.tactics.mentality === 'Ofensiva' ? 8 : club.tactics.mentality === 'Defensiva' ? -8 : 0;

    let targetX = e.anchorX;
    let targetY = e.anchorY;
    let staminaFactor = 1.0;

    if (phase === 'GOAL_CELEBRATION') {
      targetX = e.anchorX;
      targetY = e.anchorY;
    } else if (sim.sportType === 'voleibol') {
      const minX = e.side === 'home' ? 8 : 56;
      const maxX = e.side === 'home' ? 44 : 92;
      const netPush =
        isAttacking && (inst === 'v_power' || inst === 'v_block' || e.anchorX * dir > (e.side === 'home' ? 25 : -75))
          ? dir * 5.5
          : inst === 'v_libero'
            ? -dir * 3.5
            : 0;
      targetX = clamp(e.anchorX + netPush + Math.sin(tickCount * 0.25 + idx) * 2.5, minX, maxX);
      targetY = clamp(
        e.anchorY + (ballY - e.anchorY) * (inst === 'v_libero' ? 0.38 : 0.24) + Math.cos(tickCount * 0.2 + idx) * 2.2,
        12,
        88
      );
    } else if (isGk) {
      if (inst === 'gk_sweeper' && isAttacking && ((e.side === 'home' && ballX > 52) || (e.side === 'away' && ballX < 48))) {
        // Sweeper keeper steps out as recycling option in F7 buildup
        targetX = e.side === 'home' ? 18 : 82;
        targetY = clamp(50 + (ballY - 50) * 0.28, 30, 70);
        staminaFactor = 1.1;
      } else if (inst === 'gk_line') {
        targetX = e.side === 'home' ? 5.8 : 94.2;
        targetY = clamp(50 + (ballY - 50) * 0.26, 37, 63);
        staminaFactor = 0.85;
      } else {
        targetX = e.side === 'home' ? 7.2 : 92.8;
        targetY = clamp(50 + (ballY - 50) * 0.34, 34, 66);
      }
    } else if (isOwner) {
      const attackGoalX = e.side === 'home' ? 89 : 11;
      const driveStep =
        inst === 'mid_winger' || inst === 'def_wingback'
          ? 11
          : inst === 'def_anchor' || inst === 'mid_pivot'
            ? 5
            : 9;
      targetX = clamp(lerp(e.x, attackGoalX, 0.24) + dir * driveStep * 0.38, 12, 88);
      // Wingers cut inside once deep in opponent half
      const cutIn =
        inst === 'mid_winger' && ((e.side === 'home' && e.x > 64) || (e.side === 'away' && e.x < 36))
          ? (50 - e.y) * 0.32
          : (50 - e.y) * 0.14;
      targetY = clamp(e.y + cutIn + Math.sin(tickCount * 0.38 + idx) * 4.5, 13, 87);
      staminaFactor = 1.15;
    } else if (isReceiver) {
      targetX = clamp(ballTargetX, 12, 88);
      targetY = clamp(ballTargetY, 12, 88);
      staminaFactor = 1.1;
    } else if (isAttacking) {
      // ATTACKING PHASE — authentic F7 triangles, overlaps, false-9 drops & width
      const basePush = sim.sportType === 'futbol7' ? 16 : 22;
      let instPushX = 0;
      let laneY = e.anchorY;

      if (inst === 'def_anchor') {
        // Stays back as safety cierre fijo
        instPushX = -10;
        laneY = lerp(e.anchorY, 50, 0.25);
        staminaFactor = 0.9;
      } else if (inst === 'def_wingback') {
        // Overlaps high & wide down the flank!
        instPushX = isCounterTransition ? 22 : 16;
        laneY = e.anchorY < 50 ? 13 : 87;
        staminaFactor = 1.24;
      } else if (inst === 'def_ballplaying') {
        instPushX = 6;
        laneY = lerp(e.anchorY, 50, 0.18);
      } else if (inst === 'mid_pivot') {
        // Central pivot offers constant triangle support behind the ball
        instPushX = -3;
        laneY = clamp(50 + (ballY - 50) * 0.32, 28, 72);
      } else if (inst === 'mid_playmaker') {
        // Floats into the half-space pocket between opponent defense & midfield
        instPushX = 10;
        laneY = clamp(50 + (ballY > 50 ? -12 : 12) + Math.sin(tickCount * 0.25) * 6, 22, 78);
      } else if (inst === 'mid_boxtobox') {
        instPushX = isCounterTransition ? 18 : 13;
        staminaFactor = 1.2;
      } else if (inst === 'mid_winger') {
        // Hugs touchline to stretch opponent F7 compact block
        instPushX = isCounterTransition ? 18 : 12;
        laneY = e.anchorY < 50 ? 11 : 89;
        staminaFactor = 1.14;
      } else if (inst === 'fwd_poacher') {
        // Pins opponent center-backs high near the box
        instPushX = 16;
        laneY = clamp(50 + (e.anchorY - 50) * 0.45, 30, 70);
      } else if (inst === 'fwd_false9') {
        // Drops toward midfield to combine & drag markers out of position
        instPushX = -8;
        laneY = clamp(50 + (ballY - 50) * 0.4, 26, 74);
      } else if (inst === 'fwd_press') {
        instPushX = 11;
        staminaFactor = 1.18;
      } else if (inst === 'b5_shooter' || inst === 'b3_perimeter') {
        laneY = e.anchorY < 50 ? 14 : 86;
      } else if (inst === 'b5_paint' || inst === 'b3_paint') {
        instPushX = 12;
        laneY = 50;
      }

      const ballBiasX = (ballX - 50) * 0.34;
      const rawTargetX = e.anchorX + dir * (basePush + instPushX + mentalityShift * 0.55) + ballBiasX;
      // Cierre fijo never crosses past midfield + 6
      if (inst === 'def_anchor') {
        targetX = e.side === 'home' ? clamp(rawTargetX, 15, 44) : clamp(rawTargetX, 56, 85);
      } else {
        targetX = clamp(rawTargetX, 14, 89);
      }
      targetY = clamp(
        laneY + (ballY - 50) * 0.16 + Math.sin(tickCount * 0.22 + idx * 1.7) * 3.8,
        10,
        90
      );
    } else {
      // DEFENDING PHASE — Zonal basculación + nearest press + cover + man-marking
      const oppStar = e.side === 'home' ? awayTopStar : homeTopStar;
      if (inst === 'def_manmark' && oppStar) {
        // Shadow opponent's top-OVR star closely on the pitch
        targetX = clamp(oppStar.x - dir * 4.2, 12, 88);
        targetY = clamp(oppStar.y + (50 - oppStar.y) * 0.12, 10, 90);
        staminaFactor = 1.16;
      } else if (e.playerId === presserId) {
        // Primary presser closes down ball carrier (alta intensidad)
        const pressAggression = inst === 'fwd_press' || inst === 'mid_boxtobox' ? 0.85 : 0.72;
        targetX = clamp(lerp(e.anchorX, ballX, pressAggression) - dir * 1.5, 11, 89);
        targetY = clamp(lerp(e.anchorY, ballY, pressAggression), 10, 90);
        staminaFactor = inst === 'fwd_press' ? 1.25 : 1.15;
      } else if (e.playerId === coverId) {
        // Second defender holds diagonal cover (cobertura) between ball & own goal
        targetX = clamp(ballX - dir * 11, 12, 88);
        targetY = clamp(lerp(ballY, 50, 0.38), 16, 84);
        staminaFactor = 1.08;
      } else if (inst === 'fwd_press' && sim.sportType === 'futbol7') {
        // High pressing striker stays close to enemy defense/GK to force turnovers
        targetX = clamp(lerp(e.anchorX, ballX, 0.52) + dir * 6, 15, 85);
        targetY = clamp(lerp(50, ballY, 0.55), 18, 82);
        staminaFactor = 1.22;
      } else if (inst === 'fwd_poacher' && sim.sportType === 'futbol7') {
        // Poacher stays poised near halfway line for instant counter-attack
        targetX = e.side === 'home' ? clamp(48 + mentalityShift * 0.5, 42, 58) : clamp(52 - mentalityShift * 0.5, 42, 58);
        targetY = clamp(50 + (ballY - 50) * 0.22, 26, 74);
        staminaFactor = 0.85;
      } else {
        // Compact zonal basculación toward ball Y while protecting central funnel
        const drop = (sim.sportType === 'futbol7' ? -9 : -10) + mentalityShift * 0.5;
        const ballPullX = (ballX - e.anchorX) * (inst === 'mid_pivot' ? 0.34 : 0.25);
        const basculacionY = (ballY - 50) * 0.42;
        targetX = clamp(e.anchorX + dir * drop + ballPullX, 11, 89);
        targetY = clamp(lerp(e.anchorY, 50, 0.2) + basculacionY, 12, 88);
        if (inst === 'mid_boxtobox') staminaFactor = 1.18;
      }
    }

    const smoothing = isOwner ? 0.36 : isGk ? 0.44 : e.playerId === presserId ? 0.34 : 0.28;
    const nx = lerp(e.x, targetX, smoothing);
    const ny = lerp(e.y, targetY, smoothing);
    const fatigueDrop = isCelebrating
      ? 0
      : dtSeconds * (sim.sportType === 'voleibol' ? 0.11 : 0.19) * staminaFactor;

    return {
      ...e,
      x: clamp(nx, 4, 96),
      y: clamp(ny, 8, 92),
      fitness: Math.max(25, e.fitness - fatigueDrop),
    };
  });

  const sidePlayers = updatedEntities.filter((e) => e.side === possessionSide);
  const oppPlayers = updatedEntities.filter((e) => e.side !== possessionSide);
  const attackClub = possessionSide === 'home' ? homeClub : awayClub;
  const defendClub = possessionSide === 'home' ? awayClub : homeClub;

  const minuteMark = Math.max(
    1,
    Math.round(((sim.period - 1) * sim.periodDurationSeconds + nextElapsed) / 2.2)
  );

  // 3. Ball & Phase State Machine
  if (phase === 'PASS_FLIGHT') {
    const step = fastMode ? 1 : 0.42;
    ballProgress = Math.min(1, ballProgress + step);
    const receiver = updatedEntities.find((e) => e.playerId === pendingReceiverId);
    if (receiver) {
      ballTargetX = receiver.x;
      ballTargetY = receiver.y;
    }
    ballX = lerp(ballStartX, ballTargetX, ballProgress);
    ballY = lerp(ballStartY, ballTargetY, ballProgress);
    ballTrail = [...ballTrail, { x: ballX, y: ballY }].slice(-6);

    if (ballProgress >= 1) {
      ballOwnerId = pendingReceiverId;
      pendingReceiverId = null;
      phase = 'BUILDUP';
      phaseTicks = 0;
    }
  } else if (phase === 'SHOT_FLIGHT') {
    const step = fastMode ? 1 : 0.48;
    ballProgress = Math.min(1, ballProgress + step);
    ballX = lerp(ballStartX, ballTargetX, ballProgress);
    ballY = lerp(ballStartY, ballTargetY, ballProgress);
    ballTrail = [...ballTrail, { x: ballX, y: ballY }].slice(-8);

    if (ballProgress >= 1) {
      const shooter =
        updatedEntities.find((e) => e.playerId === pendingShooterId) ?? sidePlayers[0];
      const assister =
        updatedEntities.find((e) => e.playerId === pendingAssisterId) ?? shooter;
      const defender =
        oppPlayers.find((p) => p.position === 'POR') ??
        oppPlayers[Math.floor(rng() * Math.max(1, oppPlayers.length))];

      if (pendingShotSuccess && shooter) {
        if (sim.sportType === 'futbol7') {
          if (possessionSide === 'home') homeScore += 1;
          else awayScore += 1;
          periodScores[sim.period - 1][possessionSide] += 1;
          shooter.goalsOrPoints += 1;
          shooter.rating = Math.min(10, Number((shooter.rating + 0.85).toFixed(1)));
          if (assister && assister.playerId !== shooter.playerId) {
            assister.assistsOrRebounds += 1;
            assister.rating = Math.min(10, Number((assister.rating + 0.4).toFixed(1)));
          }
          lastBanner = `¡GOOOL de ${attackClub.sigla}! ${shooter.name} (#${shooter.dorsal}) define cruzado al rincón.`;
          highlights.unshift({
            minute: minuteMark,
            period: sim.period,
            teamId: attackClub.id,
            playerId: shooter.playerId,
            playerName: shooter.name,
            type: 'SCORE',
            points: 1,
            text: `Gol de ${shooter.name} (${attackClub.sigla})${assister && assister.playerId !== shooter.playerId ? ` tras pase de ${assister.name}` : ''}.`,
          });
          goalEvent = {
            side: possessionSide,
            scorerName: shooter.name,
            scorerDorsal: shooter.dorsal,
            assisterName:
              assister && assister.playerId !== shooter.playerId ? assister.name : undefined,
            clubSigla: attackClub.sigla,
            clubColor: attackClub.primaryColor,
            label: '¡GOOOL!',
            points: 1,
            ttlTicks: fastMode ? 0 : 12,
          };
          possessionSide = possessionSide === 'home' ? 'away' : 'home';
          phase = fastMode ? 'BUILDUP' : 'GOAL_CELEBRATION';
          phaseTicks = 0;
        } else if (sim.sportType === 'basquetbol' || sim.sportType === 'basquetbol3x3') {
          const pts = pendingShotPoints;
          const isThree = pendingShotIsSpecial;
          if (possessionSide === 'home') homeScore += pts;
          else awayScore += pts;
          periodScores[sim.period - 1][possessionSide] += pts;
          shooter.goalsOrPoints += pts;
          shooter.rating = Math.min(10, Number((shooter.rating + pts * 0.18).toFixed(1)));
          if (assister && assister.playerId !== shooter.playerId && rng() < 0.65) {
            assister.assistsOrRebounds += 1;
            assister.rating = Math.min(10, Number((assister.rating + 0.14).toFixed(1)));
          }
          lastBanner = isThree
            ? `¡TRIPLE LIMPIO de ${shooter.name} (${attackClub.sigla})! +${pts}`
            : `¡Canasta de ${shooter.name} (${attackClub.sigla})! +${pts}`;
          highlights.unshift({
            minute: minuteMark,
            period: sim.period,
            teamId: attackClub.id,
            playerId: shooter.playerId,
            playerName: shooter.name,
            type: isThree ? 'TRIPLE' : 'SCORE',
            points: pts,
            text: `${isThree ? 'Triple' : 'Conversión'} de ${shooter.name} (+${pts}).`,
          });
          goalEvent = {
            side: possessionSide,
            scorerName: shooter.name,
            scorerDorsal: shooter.dorsal,
            clubSigla: attackClub.sigla,
            clubColor: attackClub.primaryColor,
            label: isThree ? '¡TRIPLE!' : `¡CANASTA +${pts}!`,
            points: pts,
            ttlTicks: fastMode ? 0 : isThree ? 10 : 7,
          };
          possessionSide = possessionSide === 'home' ? 'away' : 'home';
          phase = fastMode ? 'BUILDUP' : 'GOAL_CELEBRATION';
          phaseTicks = 0;
        } else {
          // Voleibol point
          const isAce = pendingShotIsSpecial;
          currentSetPoints[possessionSide] += 1;
          periodScores[sim.period - 1][possessionSide] = currentSetPoints[possessionSide];
          shooter.goalsOrPoints += 1;
          if (isAce) shooter.blocksOrAces += 1;
          shooter.rating = Math.min(10, Number((shooter.rating + 0.14).toFixed(1)));
          lastBanner = isAce
            ? `¡ACE de ${shooter.name} (${attackClub.sigla})! Set: ${currentSetPoints.home}-${currentSetPoints.away}`
            : `¡Remate ganador de ${shooter.name} (${attackClub.sigla})! · ${currentSetPoints.home}-${currentSetPoints.away}`;
          if (isAce || (currentSetPoints.home + currentSetPoints.away) % 4 === 0) {
            highlights.unshift({
              minute: minuteMark,
              period: sim.period,
              teamId: attackClub.id,
              playerId: shooter.playerId,
              playerName: shooter.name,
              type: isAce ? 'ACE' : 'SCORE',
              points: 1,
              text: isAce
                ? `Ace directo de ${shooter.name} (${attackClub.sigla}).`
                : `Remate imparable de ${shooter.name} (${attackClub.sigla}).`,
            });
          }
          if (isAce || (currentSetPoints.home + currentSetPoints.away) % 5 === 0) {
            goalEvent = {
              side: possessionSide,
              scorerName: shooter.name,
              scorerDorsal: shooter.dorsal,
              clubSigla: attackClub.sigla,
              clubColor: attackClub.primaryColor,
              label: isAce ? '¡ACE!' : '¡PUNTO!',
              points: 1,
              ttlTicks: fastMode ? 0 : 7,
            };
          }
          phase = 'BUILDUP';
          phaseTicks = 0;
          const nextServer = sidePlayers[Math.floor(rng() * sidePlayers.length)];
          ballOwnerId = nextServer?.playerId ?? null;
          ballTrail = [];
        }
      } else {
        // Shot saved / blocked / rimmed out — clearly communicated on pitch!
        const defName = defender?.name ?? defendClub.sigla;
        if (sim.sportType === 'voleibol') {
          if (defender) defender.blocksOrAces += 1;
          const oppSide = possessionSide === 'home' ? 'away' : 'home';
          currentSetPoints[oppSide] += 1;
          periodScores[sim.period - 1][oppSide] = currentSetPoints[oppSide];
          lastBanner = `¡BLOQUEO en la red de ${defName}! Punto para ${defendClub.sigla}.`;
          saveFlash = { text: '¡BLOQUEO!', x: 50, y: clamp(ballY, 20, 80), ttlTicks: 6 };
        } else if (sim.sportType === 'futbol7') {
          const hitPost = rng() < 0.25;
          if (defender) {
            defender.rating = Math.min(10, Number((defender.rating + 0.32).toFixed(1)));
          }
          lastBanner = hitPost
            ? `¡EN EL PALO! Se salva ${defendClub.sigla} tras el remate de ${shooter?.name ?? attackClub.sigla}.`
            : `¡ATAJADÓN de ${defName}! Despeja el peligro para ${defendClub.sigla}.`;
          saveFlash = {
            text: hitPost ? '¡PALO!' : '¡ATAJADA!',
            x: possessionSide === 'home' ? 88 : 12,
            y: clamp(ballY, 28, 72),
            ttlTicks: 7,
          };
          highlights.unshift({
            minute: minuteMark,
            period: sim.period,
            teamId: defendClub.id,
            playerId: defender?.playerId,
            playerName: defName,
            type: 'SAVE',
            points: 0,
            text: hitPost
              ? `Remate al palo de ${shooter?.name ?? attackClub.sigla}.`
              : `Gran atajada de ${defName} (${defendClub.sigla}).`,
          });
        } else {
          if (defender) {
            defender.assistsOrRebounds += 1;
            defender.rating = Math.min(10, Number((defender.rating + 0.18).toFixed(1)));
          }
          lastBanner = `Rebote defensivo de ${defName} (${defendClub.sigla}) tras tiro fallado.`;
          saveFlash = {
            text: 'REBOTE',
            x: possessionSide === 'home' ? 86 : 14,
            y: clamp(ballY, 25, 75),
            ttlTicks: 5,
          };
        }

        possessionSide = possessionSide === 'home' ? 'away' : 'home';
        const nextKeeperOrDef =
          oppPlayers.find((p) => p.position === 'POR') ?? oppPlayers[0];
        ballOwnerId = nextKeeperOrDef?.playerId ?? null;
        phase = 'BUILDUP';
        phaseTicks = 0;
        ballTrail = [];
      }
    }
  } else if (phase === 'BUILDUP') {
    const owner =
      updatedEntities.find((e) => e.playerId === ballOwnerId && e.side === possessionSide) ??
      sidePlayers.find((p) => p.position !== 'POR') ??
      sidePlayers[0];

    if (owner) {
      ballOwnerId = owner.playerId;
      ballX = lerp(ballX, owner.x + (possessionSide === 'home' ? 1.8 : -1.8), 0.65);
      ballY = lerp(ballY, owner.y, 0.65);
      ballTrail = [...ballTrail, { x: ballX, y: ballY }].slice(-4);
    }

    const inAttackZone =
      sim.sportType === 'voleibol' ||
      (owner &&
        ((possessionSide === 'home' && owner.x >= 56) ||
          (possessionSide === 'away' && owner.x <= 44)));

    const ownerInst = owner?.instructionId ?? '';
    const ownerShootBias =
      ownerInst === 'fwd_poacher'
        ? 1.38
        : ownerInst === 'mid_winger' || ownerInst === 'mid_playmaker' || ownerInst === 'b5_shooter'
          ? 1.18
          : ownerInst === 'fwd_false9' || ownerInst === 'mid_pivot' || ownerInst === 'def_anchor'
            ? 0.72
            : 1.0;

    const shotTriggerChance =
      (sim.sportType === 'futbol7'
        ? inAttackZone
          ? 0.24
          : 0.035
        : sim.sportType === 'basquetbol'
          ? 0.42
          : sim.sportType === 'basquetbol3x3'
            ? 0.44
            : 0.52) * ownerShootBias;

    const passInterval =
      sim.sportType === 'futbol7'
        ? ownerInst === 'gk_long' || ownerInst === 'mid_playmaker'
          ? 2
          : 3
        : 2;
    const shouldTryShot =
      owner &&
      owner.position !== 'POR' &&
      phaseTicks >= 2 &&
      rng() < shotTriggerChance * Math.min(1.6, dtSeconds * 2.6);

    if (shouldTryShot && owner) {
      // Launch a visible shot weighted by shooter OVR, instructions, opposing GK & man-marking!
      const fieldAttack = sidePlayers.filter((p) => p.position !== 'POR');
      const shooter = owner.position === 'POR' && fieldAttack.length > 0 ? fieldAttack[0] : owner;

      // Pick realistic assister (playmakers, false-9, wingbacks & wingers create most assists)
      const assistPool = fieldAttack.filter((p) => p.playerId !== shooter.playerId);
      const weightedAssister =
        assistPool.length > 0
          ? assistPool.reduce((best, cand) => {
              const score = (e: SimEntity) =>
                e.ovr * 0.6 +
                (e.instructionId === 'mid_playmaker'
                  ? 18
                  : e.instructionId === 'fwd_false9'
                    ? 15
                    : e.instructionId === 'def_wingback' || e.instructionId === 'mid_winger'
                      ? 12
                      : e.instructionId === 'b5_floorgen' || e.instructionId === 'v_setter'
                        ? 16
                        : 0) +
                rng() * 14;
              return score(cand) > score(best) ? cand : best;
            }, assistPool[0])
          : shooter;

      const oppGk = oppPlayers.find((p) => p.position === 'POR');
      const oppHasManMarkOnShooter =
        oppPlayers.some((p) => p.instructionId === 'def_manmark') &&
        shooter.playerId ===
          [...fieldAttack].sort((a, b) => b.ovr - a.ovr)[0]?.playerId;
      const oppDefWall = oppPlayers.some(
        (p) => p.instructionId === 'def_anchor' || p.instructionId === 'b5_rimprot' || p.instructionId === 'v_block'
      );

      const powerDiff =
        possessionSide === 'home' ? homePower - awayPower : awayPower - homePower;
      const shooterOvrEdge = (shooter.ovr - (oppGk?.ovr ?? 64)) * 0.008;
      const instFinishEdge =
        shooter.instructionId === 'fwd_poacher'
          ? 0.075
          : shooter.instructionId === 'mid_playmaker' || shooter.instructionId === 'b5_shooter' || shooter.instructionId === 'v_power'
            ? 0.045
            : shooter.instructionId === 'def_anchor'
              ? -0.05
              : 0;
      const gkSavePenalty = oppGk?.instructionId === 'gk_line' ? -0.055 : 0;
      const markPenalty = (oppHasManMarkOnShooter ? -0.05 : 0) + (oppDefWall ? -0.025 : 0);

      const baseSuccess =
        sim.sportType === 'futbol7'
          ? 0.34
          : sim.sportType === 'basquetbol'
            ? 0.56
            : sim.sportType === 'basquetbol3x3'
              ? 0.58
              : 0.58;
      const successProb = clamp(
        baseSuccess + powerDiff * 0.013 + shooterOvrEdge + instFinishEdge + gkSavePenalty + markPenalty,
        0.16,
        0.8
      );
      const willScore = rng() < successProb;

      pendingShooterId = shooter.playerId;
      pendingAssisterId = weightedAssister.playerId;
      pendingShotSuccess = willScore;

      if (sim.sportType === 'basquetbol' || sim.sportType === 'basquetbol3x3') {
        const threeChance =
          shooter.instructionId === 'b5_shooter' || shooter.instructionId === 'b3_perimeter'
            ? 0.52
            : shooter.instructionId === 'b5_paint' || shooter.instructionId === 'b3_paint'
              ? 0.12
              : 0.33;
        const isThree = rng() < threeChance;
        pendingShotIsSpecial = isThree;
        pendingShotPoints = sim.sportType === 'basquetbol3x3' ? (isThree ? 2 : 1) : isThree ? 3 : 2;
      } else if (sim.sportType === 'voleibol') {
        pendingShotIsSpecial = rng() < (shooter.instructionId === 'v_power' ? 0.3 : 0.21);
        pendingShotPoints = 1;
      } else {
        pendingShotIsSpecial = false;
        pendingShotPoints = 1;
      }

      ballStartX = shooter.x;
      ballStartY = shooter.y;
      if (sim.sportType === 'voleibol') {
        ballTargetX = possessionSide === 'home' ? 76 + rng() * 14 : 10 + rng() * 14;
        ballTargetY = 20 + rng() * 60;
      } else if (sim.sportType === 'futbol7') {
        ballTargetX = possessionSide === 'home' ? (willScore ? 98 : 93) : willScore ? 2 : 7;
        ballTargetY = willScore ? 42 + rng() * 16 : 36 + rng() * 28;
      } else {
        ballTargetX = possessionSide === 'home' ? 93 : 7;
        ballTargetY = 50 + (willScore ? 0 : (rng() - 0.5) * 14);
      }

      ballProgress = 0;
      phase = 'SHOT_FLIGHT';
      phaseTicks = 0;
      lastBanner =
        sim.sportType === 'futbol7'
          ? `¡Remata ${shooter.name} (#${shooter.dorsal}) hacia el arco de ${defendClub.sigla}!`
          : sim.sportType === 'voleibol'
            ? `¡Se eleva ${shooter.name} para el remate sobre la red!`
            : `¡Lanzamiento de ${shooter.name} (${attackClub.sigla}) hacia el aro!`;
    } else if (phaseTicks >= passInterval && owner && sidePlayers.length > 1) {
      // Midfield interception / high-press recovery weighted by instructions!
      const oppPressBonus =
        (oppPlayers.some((p) => p.instructionId === 'fwd_press') ? 0.045 : 0) +
        (oppPlayers.some((p) => p.instructionId === 'mid_pivot' || p.instructionId === 'def_anchor') ? 0.03 : 0) +
        (defendClub.tactics.mentality === 'Ofensiva' ? 0.02 : 0);
      const ballSafetyBonus =
        ownerInst === 'def_ballplaying' || ownerInst === 'mid_pivot' || ownerInst === 'mid_playmaker'
          ? -0.045
          : ownerInst === 'gk_long'
            ? 0.03
            : 0;
      const turnoverChance = clamp(
        (sim.sportType === 'futbol7' ? 0.17 : 0.12) + oppPressBonus + ballSafetyBonus,
        0.07,
        0.3
      );

      if (rng() < turnoverChance && oppPlayers.length > 0) {
        const oppField = oppPlayers.filter((p) => p.position !== 'POR');
        // Prefer nearest presser or pivot/anchor as interceptor
        const weightedPool = oppField.length > 0 ? oppField : oppPlayers;
        const interceptor = weightedPool.reduce((best, cand) => {
          const score = (e: SimEntity) =>
            (e.playerId === presserId ? 24 : 0) +
            (e.instructionId === 'mid_pivot' || e.instructionId === 'def_anchor' || e.instructionId === 'fwd_press'
              ? 16
              : 0) +
            e.ovr * 0.4 +
            rng() * 18;
          return score(cand) > score(best) ? cand : best;
        }, weightedPool[0]);
        interceptor.rating = Math.min(10, Number((interceptor.rating + 0.12).toFixed(1)));
        possessionSide = possessionSide === 'home' ? 'away' : 'home';
        ballOwnerId = interceptor.playerId;
        ballStartX = ballX;
        ballStartY = ballY;
        ballTargetX = interceptor.x;
        ballTargetY = interceptor.y;
        ballProgress = 0.5;
        phaseTicks = 0;
        lastBanner =
          interceptor.instructionId === 'fwd_press'
            ? `¡Presión alta! ${interceptor.name} (${defendClub.sigla}) roba en salida rival.`
            : `Recupera ${interceptor.name} (${defendClub.sigla}) cortando la línea de pase.`;
      } else {
        // Pick a smart tactical passing target based on role & instructions
        const teammates = sidePlayers.filter((p) => p.playerId !== owner.playerId);
        let candidatePool = teammates;

        if (ownerInst === 'gk_long') {
          const longTargets = teammates.filter(
            (p) => p.position === 'DEL' || p.instructionId === 'mid_winger' || p.instructionId === 'fwd_poacher'
          );
          if (longTargets.length > 0) candidatePool = longTargets;
        } else {
          const forwardMates = teammates.filter((p) =>
            possessionSide === 'home' ? p.x >= owner.x - 5 : p.x <= owner.x + 5
          );
          if (forwardMates.length > 0) candidatePool = forwardMates;
        }

        const receiver = candidatePool.reduce((best, cand) => {
          const score = (e: SimEntity) => {
            let w = e.ovr * 0.45 + rng() * 24;
            if (ownerInst === 'mid_playmaker' || ownerInst === 'fwd_false9') {
              if (e.position === 'DEL' || e.instructionId === 'mid_winger' || e.instructionId === 'def_wingback') {
                w += 18;
              }
            } else if (owner.position === 'POR' || owner.position === 'DEF') {
              if (e.instructionId === 'mid_pivot' || e.instructionId === 'mid_playmaker' || e.instructionId === 'def_wingback') {
                w += 14;
              }
            }
            if (e.position === 'POR' && e.instructionId !== 'gk_sweeper') w -= 24;
            return w;
          };
          return score(cand) > score(best) ? cand : best;
        }, candidatePool[0]);

        if (receiver) {
          pendingReceiverId = receiver.playerId;
          ballStartX = owner.x;
          ballStartY = owner.y;
          ballTargetX = receiver.x;
          ballTargetY = receiver.y;
          ballProgress = 0;
          phase = 'PASS_FLIGHT';
          phaseTicks = 0;
          lastBanner =
            ownerInst === 'gk_long'
              ? `Saque largo de ${owner.name.split(' ')[0]} buscando a ${receiver.name.split(' ')[0]} (${attackClub.sigla}).`
              : ownerInst === 'fwd_false9'
                ? `Pivoteo y pared de ${owner.name.split(' ')[0]} hacia ${receiver.name.split(' ')[0]} (${attackClub.sigla}).`
                : `Pase de ${owner.name.split(' ')[0]} hacia ${receiver.name.split(' ')[0]} (${attackClub.sigla}).`;
        }
      }
    }
  }

  // 4. Period / Volleyball Set / Knockout Tiebreaker Check
  let status: LiveMatchSimState['status'] = 'PLAYING';
  let elapsedOut = nextElapsed;
  let penaltyShootout = sim.penaltyShootout;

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
      goalEvent = null;
    }
  } else if (nextElapsed >= sim.periodDurationSeconds) {
    elapsedOut = sim.periodDurationSeconds;
    goalEvent = null;
    if (sim.period >= sim.totalPeriods) {
      if (!sim.allowDraw && homeScore === awayScore) {
        if (sim.sportType === 'futbol7') {
          status = 'PENALTY_SHOOTOUT';
          penaltyShootout = createPenaltyShootoutState(updatedEntities);
          lastBanner = `¡Empate ${homeScore}-${awayScore} en eliminación directa! ¡Todo se define en TANDA DE PENALES!`;
        } else {
          // Basketball knockout overtime clutch basket — playoffs can never end tied
          const homeEdge = clamp(0.5 + (homePower - awayPower) * 0.025, 0.35, 0.65);
          const otWinner: 'home' | 'away' = rng() < homeEdge ? 'home' : 'away';
          const otPts = sim.sportType === 'basquetbol3x3' ? 1 : 2;
          const otClub = otWinner === 'home' ? homeClub : awayClub;
          const otScorer =
            updatedEntities
              .filter((e) => e.side === otWinner)
              .sort((a, b) => b.ovr - a.ovr)[0] ?? updatedEntities[0];
          if (otWinner === 'home') homeScore += otPts;
          else awayScore += otPts;
          periodScores.push({
            home: otWinner === 'home' ? otPts : 0,
            away: otWinner === 'away' ? otPts : 0,
          });
          if (otScorer) {
            otScorer.goalsOrPoints += otPts;
            otScorer.rating = Math.min(10, Number((otScorer.rating + 0.6).toFixed(1)));
          }
          highlights.unshift({
            minute: minuteMark + 1,
            period: sim.period + 1,
            teamId: otClub.id,
            playerId: otScorer?.playerId,
            playerName: otScorer?.name ?? otClub.sigla,
            type: 'SCORE',
            points: otPts,
            text: `¡Canasta ganadora en prórroga de ${otScorer?.name ?? otClub.sigla} (+${otPts})!`,
          });
          status = 'FINISHED';
          lastBanner = `¡Prórroga dramática! ${otClub.sigla} se lleva la serie ${homeScore} - ${awayScore}.`;
        }
      } else {
        status = 'FINISHED';
        lastBanner = `¡Pitazo final! ${homeClub.sigla} ${homeScore} - ${awayScore} ${awayClub.sigla}.`;
      }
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
    penaltyShootout,
    ballX: clamp(ballX, 1, 99),
    ballY: clamp(ballY, 4, 96),
    ballStartX,
    ballStartY,
    ballTargetX,
    ballTargetY,
    ballProgress,
    ballTrail,
    ballOwnerId,
    pendingReceiverId,
    pendingShotSuccess,
    pendingShotPoints,
    pendingShotIsSpecial,
    pendingShooterId,
    pendingAssisterId,
    phase,
    phaseTicks,
    possessionSide,
    goalEvent,
    saveFlash,
    entities: updatedEntities,
    highlights: highlights.slice(0, 30),
    lastBanner,
    tickCount,
  };
}

const PENALTY_DIRECTIONS: PenaltyDirection[] = ['LEFT', 'CENTER', 'RIGHT'];

export function createPenaltyShootoutState(
  entities: SimEntity[]
): LivePenaltyShootoutState {
  const buildSide = (side: 'home' | 'away') => {
    const sideList = entities.filter((e) => e.side === side);
    const keeper =
      sideList.find((e) => e.position === 'POR') ??
      [...sideList].sort((a, b) => b.ovr - a.ovr)[0] ?? {
        playerId: `gk-${side}`,
        name: side === 'home' ? 'Arquero Local' : 'Arquero Visita',
        dorsal: 1,
        ovr: 65,
      };
    const fieldSorted = sideList
      .filter((e) => e.playerId !== keeper.playerId)
      .sort((a, b) => b.ovr - a.ovr);
    const ordered = [...fieldSorted, keeper].map((p) => ({
      playerId: p.playerId,
      name: p.name,
      dorsal: p.dorsal,
      ovr: p.ovr,
    }));
    return {
      takers:
        ordered.length > 0
          ? ordered
          : [{ playerId: `tk-${side}`, name: 'Capitán', dorsal: 10, ovr: 68 }],
      keeper: {
        playerId: keeper.playerId,
        name: keeper.name,
        ovr: keeper.ovr,
      },
    };
  };

  const home = buildSide('home');
  const away = buildSide('away');

  return {
    homeScore: 0,
    awayScore: 0,
    homeTaken: 0,
    awayTaken: 0,
    currentRound: 1,
    turnSide: 'home',
    homeTakers: home.takers,
    awayTakers: away.takers,
    homeKeeper: home.keeper,
    awayKeeper: away.keeper,
    kicks: [],
    lastKick: null,
    finished: false,
    winnerSide: null,
    suddenDeath: false,
  };
}

/**
 * Checks standard IFAB 5-kick + sudden-death mathematical clinch condition.
 */
export function isShootoutMathematicallyOver(
  homeScore: number,
  awayScore: number,
  homeTaken: number,
  awayTaken: number
): 'home' | 'away' | null {
  if (homeTaken <= 5 && awayTaken <= 5) {
    const homeRemaining = 5 - homeTaken;
    const awayRemaining = 5 - awayTaken;
    if (homeScore > awayScore + awayRemaining) return 'home';
    if (awayScore > homeScore + homeRemaining) return 'away';
    if (homeTaken === 5 && awayTaken === 5 && homeScore !== awayScore) {
      return homeScore > awayScore ? 'home' : 'away';
    }
    return null;
  }

  // Sudden death (round 6+): both sides must take the same number of kicks per round
  if (homeTaken === awayTaken && homeScore !== awayScore) {
    return homeScore > awayScore ? 'home' : 'away';
  }
  return null;
}

export function takePenaltyKick(
  sim: LiveMatchSimState,
  homeClub: DtClub,
  awayClub: DtClub,
  userChoice?: { aim?: PenaltyDirection; keeperDive?: PenaltyDirection },
  rng: () => number = Math.random
): LiveMatchSimState {
  if (sim.status !== 'PENALTY_SHOOTOUT' || !sim.penaltyShootout || sim.penaltyShootout.finished) {
    return sim;
  }

  const ps = sim.penaltyShootout;
  const side = ps.turnSide;
  const takerList = side === 'home' ? ps.homeTakers : ps.awayTakers;
  const takenIdx = side === 'home' ? ps.homeTaken : ps.awayTaken;
  const taker = takerList[takenIdx % takerList.length];
  const keeper = side === 'home' ? ps.awayKeeper : ps.homeKeeper;
  const attackClub = side === 'home' ? homeClub : awayClub;
  const defendClub = side === 'home' ? awayClub : homeClub;

  const pickRandomDir = (): PenaltyDirection =>
    PENALTY_DIRECTIONS[Math.floor(rng() * PENALTY_DIRECTIONS.length)] ?? 'LEFT';

  const aim: PenaltyDirection = userChoice?.aim ?? pickRandomDir();
  const keeperDive: PenaltyDirection = userChoice?.keeperDive ?? pickRandomDir();

  const skillEdge = (taker.ovr - keeper.ovr) * 0.008;
  let outcome: 'GOAL' | 'SAVED' | 'POST';
  if (aim === keeperDive) {
    // Keeper guessed the right side! High save probability, though elite shots can still squeeze in
    const squeezeInChance = clamp(0.32 + skillEdge, 0.16, 0.52);
    outcome = rng() < squeezeInChance ? 'GOAL' : 'SAVED';
  } else {
    // Keeper went the wrong way! Very high conversion chance, rare off-target/post under pressure
    const missChance = clamp(0.08 - skillEdge * 0.4, 0.03, 0.14);
    outcome = rng() < missChance ? 'POST' : 'GOAL';
  }

  const scored = outcome === 'GOAL';
  const record: DtPenaltyKickRecord = {
    round: ps.currentRound,
    side,
    takerId: taker.playerId,
    takerName: taker.name,
    takerDorsal: taker.dorsal,
    keeperName: keeper.name,
    aim,
    keeperDive,
    outcome,
    scored,
  };

  const nextHomeScore = ps.homeScore + (side === 'home' && scored ? 1 : 0);
  const nextAwayScore = ps.awayScore + (side === 'away' && scored ? 1 : 0);
  const nextHomeTaken = ps.homeTaken + (side === 'home' ? 1 : 0);
  const nextAwayTaken = ps.awayTaken + (side === 'away' ? 1 : 0);

  const winnerSide = isShootoutMathematicallyOver(
    nextHomeScore,
    nextAwayScore,
    nextHomeTaken,
    nextAwayTaken
  );

  const nextTurnSide: 'home' | 'away' = side === 'home' ? 'away' : 'home';
  const nextRound = side === 'away' ? ps.currentRound + 1 : ps.currentRound;
  const suddenDeath = ps.suddenDeath || (!winnerSide && nextRound > 5);

  const dirLabel: Record<PenaltyDirection, string> = {
    LEFT: 'izquierda',
    CENTER: 'al centro',
    RIGHT: 'derecha',
  };

  const kickBanner =
    outcome === 'GOAL'
      ? `¡GOL DE PENAL! ${taker.name} (#${taker.dorsal}, ${attackClub.sigla}) define a la ${dirLabel[aim]}.`
      : outcome === 'SAVED'
        ? `¡ATAJÓ ${keeper.name}! Gigante el arquero de ${defendClub.sigla} volando hacia la ${dirLabel[keeperDive]}.`
        : `¡AL PALO! ${taker.name} (${attackClub.sigla}) estrella su penal en el travesaño.`;

  const winnerClub = winnerSide === 'home' ? homeClub : awayClub;
  const finalBanner = winnerSide
    ? `¡${winnerClub.sigla} GANA EN PENALES (${nextHomeScore}-${nextAwayScore})! ${kickBanner}`
    : kickBanner;

  const updatedEntities = sim.entities.map((e) => {
    if (e.playerId === taker.playerId) {
      return {
        ...e,
        rating: clamp(Number((e.rating + (scored ? 0.35 : -0.35)).toFixed(1)), 4, 10),
      };
    }
    if (e.playerId === keeper.playerId && outcome === 'SAVED') {
      return {
        ...e,
        rating: clamp(Number((e.rating + 0.65).toFixed(1)), 4, 10),
      };
    }
    return e;
  });

  const penHighlight: DtMatchHighlight = {
    minute: 90 + ps.currentRound,
    period: sim.totalPeriods + 1,
    teamId: scored ? attackClub.id : defendClub.id,
    playerId: scored ? taker.playerId : keeper.playerId,
    playerName: scored ? taker.name : keeper.name,
    type: 'PENALTY',
    points: scored ? 1 : 0,
    text:
      outcome === 'GOAL'
        ? `Penal ${ps.currentRound}: Gol de ${taker.name} (${attackClub.sigla}) · ${nextHomeScore}-${nextAwayScore}.`
        : outcome === 'SAVED'
          ? `Penal ${ps.currentRound}: ${keeper.name} (${defendClub.sigla}) ataja a ${taker.name}!`
          : `Penal ${ps.currentRound}: ${taker.name} (${attackClub.sigla}) falla al palo.`,
  };

  return {
    ...sim,
    status: winnerSide ? 'FINISHED' : 'PENALTY_SHOOTOUT',
    entities: updatedEntities,
    highlights: [penHighlight, ...sim.highlights].slice(0, 35),
    lastBanner: finalBanner,
    penaltyShootout: {
      ...ps,
      homeScore: nextHomeScore,
      awayScore: nextAwayScore,
      homeTaken: nextHomeTaken,
      awayTaken: nextAwayTaken,
      currentRound: winnerSide ? ps.currentRound : nextRound,
      turnSide: nextTurnSide,
      kicks: [...ps.kicks, record],
      lastKick: record,
      finished: Boolean(winnerSide),
      winnerSide,
      suddenDeath,
    },
  };
}

export function finishPenaltyShootoutInstantly(
  sim: LiveMatchSimState,
  homeClub: DtClub,
  awayClub: DtClub,
  rng: () => number = Math.random
): LiveMatchSimState {
  let cur = sim;
  let guard = 0;
  while (cur.status === 'PENALTY_SHOOTOUT' && guard < 80) {
    guard += 1;
    cur = takePenaltyKick(cur, homeClub, awayClub, undefined, rng);
  }
  return cur;
}

export type HalftimeTalkType = 'MOTIVATE' | 'CALM' | 'PRESS';

export function applyHalftimeTalk(
  sim: LiveMatchSimState,
  userSide: 'home' | 'away',
  talkType: HalftimeTalkType
): LiveMatchSimState {
  if (sim.status !== 'PERIOD_BREAK' || sim.halftimeTalkUsed) return sim;

  const updatedEntities = sim.entities.map((e) => {
    if (e.side !== userSide) return e;
    if (talkType === 'MOTIVATE') {
      return {
        ...e,
        fitness: Math.min(100, e.fitness + 7),
        rating: Math.min(10, Number((e.rating + 0.25).toFixed(1))),
      };
    }
    if (talkType === 'CALM') {
      const isDef = e.position === 'POR' || e.position === 'DEF' || e.position === 'LIBERO' || e.position === 'PIVOT';
      return {
        ...e,
        fitness: Math.min(100, e.fitness + 11),
        rating: Math.min(10, Number((e.rating + (isDef ? 0.35 : 0.15)).toFixed(1))),
      };
    }
    // PRESS
    const isAtt = e.position === 'DEL' || e.position === 'MED' || e.position === 'OPUESTO' || e.position === 'BASE' || e.position === 'ALERO';
    return {
      ...e,
      fitness: Math.max(35, e.fitness - 3),
      rating: Math.min(10, Number((e.rating + (isAtt ? 0.4 : 0.1)).toFixed(1))),
    };
  });

  const bannerMap: Record<HalftimeTalkType, string> = {
    MOTIVATE: 'Charla de camarín: el equipo sale encendido y con energía renovada.',
    CALM: 'Charla de camarín: orden defensivo, aire fresco y control de ritmo.',
    PRESS: 'Charla de camarín: presión alta total en busca del golpe inmediato.',
  };

  return {
    ...sim,
    entities: updatedEntities,
    possessionSide: talkType === 'PRESS' ? userSide : sim.possessionSide,
    halftimeTalkUsed: true,
    lastBanner: bannerMap[talkType],
  };
}

export function resumeNextPeriod(sim: LiveMatchSimState): LiveMatchSimState {
  if (sim.status !== 'PERIOD_BREAK') return sim;
  const nextPeriod = sim.period + 1;
  const nextSide: 'home' | 'away' = nextPeriod % 2 === 0 ? 'away' : 'home';
  const starter =
    sim.entities.find((e) => e.side === nextSide && e.position !== 'POR') ?? sim.entities[0];
  return {
    ...sim,
    period: nextPeriod,
    elapsedInPeriod: 0,
    status: 'PLAYING',
    currentSetPoints: { home: 0, away: 0 },
    periodScores: [...sim.periodScores, { home: 0, away: 0 }],
    ballX: 50,
    ballY: 50,
    ballStartX: 50,
    ballStartY: 50,
    ballTargetX: 50,
    ballTargetY: 50,
    ballProgress: 1,
    ballTrail: [],
    ballOwnerId: starter?.playerId ?? null,
    pendingReceiverId: null,
    phase: 'BUILDUP',
    phaseTicks: 0,
    possessionSide: nextSide,
    goalEvent: null,
    saveFlash: null,
    halftimeTalkUsed: false,
    lastBanner: `¡Arranca el periodo ${nextPeriod}!`,
  };
}

export function finishLiveMatchInstantly(
  sim: LiveMatchSimState,
  homeClub: DtClub,
  awayClub: DtClub,
  rng: () => number = Math.random,
  stopAtPenalties = false
): LiveMatchSimState {
  let cur = sim;
  let guard = 0;
  while (cur.status !== 'FINISHED' && guard < 1200) {
    guard += 1;
    if (cur.status === 'PENALTY_SHOOTOUT') {
      if (stopAtPenalties) return cur;
      return finishPenaltyShootoutInstantly(cur, homeClub, awayClub, rng);
    }
    if (cur.status === 'PERIOD_BREAK') {
      cur = resumeNextPeriod(cur);
    }
    cur = stepLiveMatchSim(cur, 1.5, homeClub, awayClub, rng, true);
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
    allowDraw: params.allowDraw,
  });
  sim = finishLiveMatchInstantly(sim, params.homeClub, params.awayClub, rng, false);

  // Safety guarantee: knockout matches can NEVER end without a winner
  if (!params.allowDraw && sim.homeScore === sim.awayScore && !sim.penaltyShootout?.winnerSide) {
    if (params.sportType === 'futbol7') {
      sim = finishPenaltyShootoutInstantly(
        {
          ...sim,
          status: 'PENALTY_SHOOTOUT',
          penaltyShootout: createPenaltyShootoutState(sim.entities),
        },
        params.homeClub,
        params.awayClub,
        rng
      );
    } else {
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
  }
  return sim;
}
