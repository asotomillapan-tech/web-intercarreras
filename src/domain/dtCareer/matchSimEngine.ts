import type { SportType } from '../../types/tournament';
import type {
  DtClub,
  DtMatch,
  DtMatchBoxScore,
  DtMatchHighlight,
  DtPenaltyKickRecord,
  DtPlayer,
  DtPlayerAttributes,
  DtPlayerFocusId,
  DtTacticalPreset,
  DtTouchlineShout,
  DtWeatherType,
  PenaltyDirection,
} from './types';
import {
  ensurePlayerAttributes,
  getPlayerFormInfo,
  getPositionAffinity,
} from './clubValuation';
import {
  getBuildUpStyleMeta,
  getDefaultFocusForSlot,
  getDefaultInstructionForPosition,
  getDefensiveApproachMeta,
  getFormationSlots,
  getPlayerFocusMeta,
  resolvePlayerInstruction,
  type SlotRoleGroup,
} from './tacticsCatalog';
import { computeLineupChemistry } from './careerExtras';
import { computeRoleAffinity, FC_IQ_ROLE_MAP, getSharpnessOvrDelta } from './fc27Features';
import { getPlayStyleMeta } from './playStyles';

/**
 * Determines whether the ball carrier in Fútbol 7 is in a clear 1v1 breakaway
 * against the goalkeeper or inside the high-danger finishing zone.
 * Used both by the live 2D simulator and unit tests to guarantee strikers shoot
 * instead of passing backward when clean through on goal.
 */
export function evaluateF7ShotContext(params: {
  possessionSide: 'home' | 'away';
  ownerX: number;
  ownerY: number;
  defenderXs: number[];
  isGoalkeeper: boolean;
}): {
  inAttackZone: boolean;
  inBox: boolean;
  isOneOnOne: boolean;
  forbidBackwardPass: boolean;
} {
  const { possessionSide, ownerX, ownerY, defenderXs, isGoalkeeper } = params;
  if (isGoalkeeper) {
    return { inAttackZone: false, inBox: false, isOneOnOne: false, forbidBackwardPass: false };
  }
  const progress = possessionSide === 'home' ? ownerX : 100 - ownerX;
  const distFromCenterY = Math.abs(ownerY - 50);
  const inAttackZone = progress >= 56;
  const inBox = progress >= 74 && distFromCenterY <= 30;

  // Outfield defenders strictly closer to their own goal than the ball carrier
  const defendersAhead = defenderXs.filter((dx) =>
    possessionSide === 'home' ? dx > ownerX + 2.5 : dx < ownerX - 2.5
  ).length;

  const isOneOnOne = progress >= 60 && distFromCenterY <= 36 && defendersAhead === 0;
  const forbidBackwardPass = isOneOnOne || (inBox && defendersAhead <= 1);
  return { inAttackZone, inBox, isOneOnOne, forbidBackwardPass };
}

/**
 * Computes a realistic F7 pass-target utility score that rewards forward progression,
 * third-man runs during transitions, and strongly discourages needless backward passes
 * when viable forward or square options exist.
 */
export function scoreF7PassCandidate(params: {
  possessionSide: 'home' | 'away';
  ownerX: number;
  ownerY: number;
  ownerIsGk: boolean;
  ownerDropToLink: boolean;
  preferLongBall: boolean;
  isTransition: boolean;
  backpassPenalty: number; // 0.35..0.95
  candidate: {
    x: number;
    y: number;
    ovr: number;
    isGk: boolean;
    roleGroup?: SlotRoleGroup;
    attackXShift: number;
    passBonus: number;
    dropToLink: boolean;
    focus?: DtPlayerFocusId;
  };
}): number {
  const {
    possessionSide,
    ownerX,
    ownerY,
    ownerIsGk,
    ownerDropToLink,
    preferLongBall,
    isTransition,
    backpassPenalty,
    candidate,
  } = params;

  const progressDelta =
    possessionSide === 'home' ? candidate.x - ownerX : ownerX - candidate.x;
  const dist = Math.hypot(candidate.x - ownerX, candidate.y - ownerY);
  let w = candidate.ovr * 0.42;

  // Strongly favor progressive forward lanes & rapid transitions
  if (progressDelta >= 8) {
    w += isTransition ? 26 : 16;
  } else if (progressDelta >= 1) {
    w += isTransition ? 12 : 8;
  } else if (progressDelta < -3) {
    // Penalize unnecessary backward passes (stronger during fast transitions / high urgency)
    w -= (16 + backpassPenalty * 28) * (isTransition ? 1.45 : 1.0);
  }

  // Reward diagonal/wide switches in midfield & attack
  const lateralSep = Math.abs(candidate.y - ownerY);
  if (lateralSep >= 18 && dist <= 52) {
    w += 6;
  }

  // Role & build-up preference
  if (ownerDropToLink || preferLongBall) {
    if (candidate.roleGroup === 'FWD' || candidate.attackXShift >= 10 || candidate.focus === 'OFENSIVO') {
      w += 18;
    }
  } else if (ownerIsGk) {
    // GK libero favors safe vertical outlet into midfield or fullbacks pushing wide
    if (candidate.roleGroup === 'MID' || candidate.dropToLink || candidate.focus === 'APOYO') {
      w += 17;
    } else if (candidate.roleGroup === 'DEF' && lateralSep >= 14) {
      w += 10;
    }
  } else if (candidate.focus === 'MOVIMIENTO_LIBRE' && progressDelta >= -1) {
    w += 7;
  }

  // Avoid passing blindly back to own goalkeeper unless no safe forward option
  if (candidate.isGk && !ownerIsGk && progressDelta < -8) {
    w -= 38;
  }

  // Slight comfort window for realistic F7 passing distances
  if (dist > 62 && !preferLongBall) {
    w -= 10;
  }

  return w;
}

export type HalftimeTalkType = 'MOTIVATE' | 'CALM' | 'PRESS' | 'ADJUST_MARKS';

export interface DtHalftimeEffect {
  type: HalftimeTalkType;
  label: string;
  shortLabel: string;
  moraleDelta: number;
  powerBonus: number;
  passBonus: number;
  shotBonus: number;
  pressBonus: number;
  markOppBonus: number;
  staminaMult: number;
  foulMod: number;
  lineShift: number;
}

export const HALFTIME_TALK_META: Record<
  HalftimeTalkType,
  DtHalftimeEffect & { desc: string; impactTags: string[] }
> = {
  MOTIVATE: {
    type: 'MOTIVATE',
    label: 'Motivar al límite',
    shortLabel: 'Motivados',
    desc: 'Enciende el camarín para buscar el partido con convicción.',
    impactTags: ['+5 Moral', '+7 Energía', '+Precisión remate'],
    moraleDelta: 5,
    powerBonus: 1.6,
    passBonus: 0.012,
    shotBonus: 0.035,
    pressBonus: 0.015,
    markOppBonus: 0,
    staminaMult: 1.05,
    foulMod: 0.015,
    lineShift: 3,
  },
  CALM: {
    type: 'CALM',
    label: 'Pedir calma y posesión',
    shortLabel: 'Calma y control',
    desc: 'Baja las revoluciones, cuida el físico y asegura el balón.',
    impactTags: ['+3 Moral', '+11 Energía', '-Desgaste y faltas'],
    moraleDelta: 3,
    powerBonus: 0.8,
    passBonus: 0.032,
    shotBonus: 0.005,
    pressBonus: -0.01,
    markOppBonus: 0.015,
    staminaMult: 0.84,
    foulMod: -0.03,
    lineShift: -3,
  },
  PRESS: {
    type: 'PRESS',
    label: 'Exigir intensidad alta',
    shortLabel: 'Presión total',
    desc: 'Asfixia la salida rival a cambio de mayor desgaste y riesgo de tarjeta.',
    impactTags: ['+2 Moral', '+Robos altos', '+Desgaste y agresividad'],
    moraleDelta: 2,
    powerBonus: 1.4,
    passBonus: -0.008,
    shotBonus: 0.02,
    pressBonus: 0.055,
    markOppBonus: 0.01,
    staminaMult: 1.24,
    foulMod: 0.045,
    lineShift: 6,
  },
  ADJUST_MARKS: {
    type: 'ADJUST_MARKS',
    label: 'Ajustar marcas y coberturas',
    shortLabel: 'Marcas ajustadas',
    desc: 'Reordena referencias defensivas y anula a la figura rival.',
    impactTags: ['+3 Moral', '+6 Energía', 'Anula figura rival'],
    moraleDelta: 3,
    powerBonus: 1.1,
    passBonus: 0.015,
    shotBonus: 0,
    pressBonus: 0.038,
    markOppBonus: 0.055,
    staminaMult: 0.94,
    foulMod: -0.01,
    lineShift: -4,
  },
};

export type IndividualHalftimeTalkType = 'CALM_CARD' | 'DEMAND_MORE' | 'BACK_CONFIDENCE';

export interface DtIndividualHalftimeEffect {
  type: IndividualHalftimeTalkType;
  label: string;
  shortLabel: string;
  desc: string;
  impactTags: string[];
  moraleDelta: number;
  fitnessDelta: number;
  ratingDelta: number;
  passBonus: number;
  shotBonus: number;
  foulRiskMult: number;
}

export const INDIVIDUAL_HALFTIME_TALK_META: Record<
  IndividualHalftimeTalkType,
  DtIndividualHalftimeEffect
> = {
  CALM_CARD: {
    type: 'CALM_CARD',
    label: 'Cabeza fría / Cuidar amarilla',
    shortLabel: 'Cabeza fría',
    desc: 'Pide templanza y marca inteligente para evitar faltas innecesarias o una segunda amarilla.',
    impactTags: ['-75% riesgo tarjeta', '+5 Energía', '+Pases seguros'],
    moraleDelta: 2,
    fitnessDelta: 5,
    ratingDelta: 0.2,
    passBonus: 0.025,
    shotBonus: 0,
    foulRiskMult: 0.25,
  },
  DEMAND_MORE: {
    type: 'DEMAND_MORE',
    label: 'Exigir protagonismo',
    shortLabel: 'Más protagonismo',
    desc: 'Desafía al jugador a pedir la pelota y desequilibrar en el complemento.',
    impactTags: ['+Remate y peligro', '+0.35 Rating', '-3 Energía'],
    moraleDelta: 2,
    fitnessDelta: -3,
    ratingDelta: 0.35,
    passBonus: 0.015,
    shotBonus: 0.065,
    foulRiskMult: 1.1,
  },
  BACK_CONFIDENCE: {
    type: 'BACK_CONFIDENCE',
    label: 'Respaldar y dar confianza',
    shortLabel: 'Respaldo total',
    desc: 'Quita presión a un jugador en bajo nivel o cansado para que vuelva a soltarse.',
    impactTags: ['+5 Moral', '+8 Energía', '+Precisión general'],
    moraleDelta: 5,
    fitnessDelta: 8,
    ratingDelta: 0.3,
    passBonus: 0.03,
    shotBonus: 0.035,
    foulRiskMult: 0.85,
  },
};

export interface WeatherMeta {
  id: DtWeatherType;
  label: string;
  shortLabel: string;
  detail: string;
  passMod: number;
  shotMod: number;
  reboundMod: number;
  staminaMod: number;
}

export const WEATHER_META: Record<DtWeatherType, WeatherMeta> = {
  DESPEJADO: {
    id: 'DESPEJADO',
    label: 'Tarde despejada · Campus Andrés Bello',
    shortLabel: 'Despejado',
    detail: 'Condiciones ideales de juego sin penalizaciones.',
    passMod: 0,
    shotMod: 0,
    reboundMod: 0,
    staminaMod: 1.0,
  },
  LLUVIA: {
    id: 'LLUVIA',
    label: 'Lluvia sureña de Temuco',
    shortLabel: 'Lluvia',
    detail: 'Cancha pesada: pases largos más imprecisos, más desgaste y rebotes peligrosos.',
    passMod: -0.04,
    shotMod: 0.02,
    reboundMod: 0.05,
    staminaMod: 1.18,
  },
  VIENTO_SUR: {
    id: 'VIENTO_SUR',
    label: 'Viento sur intenso',
    shortLabel: 'Viento Sur',
    detail: 'Ráfagas cruzadas: dificulta envíos largos y remates de media distancia.',
    passMod: -0.035,
    shotMod: -0.025,
    reboundMod: 0.02,
    staminaMod: 1.08,
  },
  CANCHA_RAPIDA: {
    id: 'CANCHA_RAPIDA',
    label: 'Sintético húmedo y rápido',
    shortLabel: 'Cancha Rápida',
    detail: 'Balón veloz a ras de piso: favorece paredes cortas y remates cruzados.',
    passMod: 0.035,
    shotMod: 0.03,
    reboundMod: 0.02,
    staminaMod: 1.06,
  },
};

export const TOUCHLINE_SHOUT_META: Record<
  DtTouchlineShout,
  { id: DtTouchlineShout; label: string; shortLabel: string; detail: string }
> = {
  PRESS_HIGH: {
    id: 'PRESS_HIGH',
    label: '¡Presionar alto!',
    shortLabel: 'Presionar alto',
    detail: 'Aumenta la intensidad de robo y empuja el bloque rival (+desgaste).',
  },
  SLOW_TEMPO: {
    id: 'SLOW_TEMPO',
    label: '¡Enfriar el juego!',
    shortLabel: 'Enfriar juego',
    detail: 'Asegura la posesión corta, reduce pérdidas y cuida el físico.',
  },
  PLAY_WIDE: {
    id: 'PLAY_WIDE',
    label: '¡Buscar las bandas!',
    shortLabel: 'Buscar bandas',
    detail: 'Abre la cancha por los costados para romper defensas cerradas.',
  },
};

export function rollMatchWeather(match: Pick<DtMatch, 'id' | 'dateISO' | 'weather'>, sportType: SportType): DtWeatherType {
  if (match.weather) return match.weather;
  if (sportType !== 'futbol7') return 'DESPEJADO';
  let h = 2166136261;
  const key = `${match.id}-${match.dateISO}`;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const month = Number((match.dateISO || '2027-06-01').slice(5, 7)) || 6;
  const r = Math.abs(h) % 100;
  // Temuco autumn/winter (May–Aug): higher rain & fast wet turf probability
  if (month >= 5 && month <= 8) {
    if (r < 42) return 'LLUVIA';
    if (r < 68) return 'CANCHA_RAPIDA';
    if (r < 85) return 'VIENTO_SUR';
    return 'DESPEJADO';
  }
  if (r < 20) return 'LLUVIA';
  if (r < 42) return 'CANCHA_RAPIDA';
  if (r < 62) return 'VIENTO_SUR';
  return 'DESPEJADO';
}

export interface SimEntity {
  playerId: string;
  name: string;
  dorsal: number;
  position: string;
  side: 'home' | 'away';
  ovr: number;
  attributes?: DtPlayerAttributes;
  affinityLevel?: 'NATURAL' | 'ADAPTABLE' | 'OUT_OF_POSITION';
  affinityMultiplier?: number;
  formDelta?: number;
  x: number; // 0..100 pitch width
  y: number; // 0..100 pitch height
  anchorX: number;
  anchorY: number;
  inAnchorX?: number;
  inAnchorY?: number;
  outAnchorX?: number;
  outAnchorY?: number;
  slotIndex?: number;
  slotLabel?: string;
  slotRoleGroup?: SlotRoleGroup;
  focus?: DtPlayerFocusId;
  instructionId?: string;
  instructionLabel?: string;
  roleLabel?: string;
  roleAffinity?: '++' | '+' | 'NEUTRAL' | 'MISMATCH';
  sharpness?: number;
  fitness: number; // 0..100
  rating: number; // 4.0..10.0
  goalsOrPoints: number;
  assistsOrRebounds: number;
  blocksOrAces: number;
  yellowCards?: number;
  sentOff?: boolean;
  injuredOut?: boolean;
}

/**
 * Only the single starter occupying the Goalkeeper slot (slotIndex === 0 / roleGroup === 'GK')
 * plays as the goalkeeper in Fútbol 7. Prevents multiple outfielders from camping in goal
 * even if a roster has extra goalkeepers or players with missing position metadata.
 */
export function isEntityGoalkeeper(
  sportType: SportType,
  entity: Pick<SimEntity, 'slotIndex' | 'slotRoleGroup' | 'position'>
): boolean {
  if (sportType !== 'futbol7') return false;
  if (typeof entity.slotIndex === 'number') {
    return entity.slotIndex === 0;
  }
  if (entity.slotRoleGroup) {
    return entity.slotRoleGroup === 'GK';
  }
  return entity.position === 'POR';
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
  activeHalftimeEffect?: {
    home: DtHalftimeEffect | null;
    away: DtHalftimeEffect | null;
  };
  /** Individual halftime player talks active for the current match (keyed by playerId). */
  activeIndividualTalks?: Record<string, IndividualHalftimeTalkType>;
  /** Player IDs spoken to individually during the current period break (max 2 per break). */
  individualTalksUsedInBreak?: string[];
  homeChemistry?: { score: number; ovrBonus: number; passBonus: number };
  awayChemistry?: { score: number; ovrBonus: number; passBonus: number };
  weather: DtWeatherType;
  homeFanBoost: number;
  isClassicOrKnockout: boolean;
  stats: DtMatchBoxScore;
  possessionTicks: { home: number; away: number };
  activeShout: {
    home: { type: DtTouchlineShout; ticksLeft: number } | null;
    away: { type: DtTouchlineShout; ticksLeft: number } | null;
  };
  injuryAlert?: { side: 'home' | 'away'; playerId: string; playerName: string } | null;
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
): Array<{
  x: number;
  y: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
  label: string;
  roleGroup: SlotRoleGroup;
}> {
  const slots = getFormationSlots(sportType, formation);
  const out: Array<{
    x: number;
    y: number;
    inX: number;
    inY: number;
    outX: number;
    outY: number;
    label: string;
    roleGroup: SlotRoleGroup;
  }> = [];
  for (let i = 0; i < count; i += 1) {
    const slot = slots[i % slots.length];
    if (side === 'home') {
      out.push({
        x: slot.simX,
        y: slot.simY,
        inX: slot.inSimX,
        inY: slot.inSimY,
        outX: slot.outSimX,
        outY: slot.outSimY,
        label: slot.label,
        roleGroup: slot.roleGroup,
      });
    } else {
      out.push({
        x: 100 - slot.simX,
        y: 100 - slot.simY,
        inX: 100 - slot.inSimX,
        inY: 100 - slot.inSimY,
        outX: 100 - slot.outSimX,
        outY: 100 - slot.outSimY,
        label: slot.label,
        roleGroup: slot.roleGroup,
      });
    }
  }
  return out;
}

export function getTacticalPitchLayout(
  sportType: SportType,
  formation: string,
  count: number
): Array<{ x: number; y: number; label?: string; roleGroup: SlotRoleGroup }> {
  const slots = getFormationSlots(sportType, formation);
  const out: Array<{ x: number; y: number; label?: string; roleGroup: SlotRoleGroup }> = [];
  for (let i = 0; i < count; i += 1) {
    const slot = slots[i % slots.length];
    out.push({ x: slot.pitchX, y: slot.pitchY, label: slot.label, roleGroup: slot.roleGroup });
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

  const weather = rollMatchWeather(match, sportType);
  const isClassicOrKnockout = Boolean(match.isClassic) || isKnockoutMatch(match);
  const fanRaw = (homeClub.fanSatisfaction - 50) * 0.04;
  const homeFanBoost = Number(
    clamp((1.1 + fanRaw) * (isClassicOrKnockout ? 1.45 : 1.0), 0.3, 4.2).toFixed(2)
  );
  const homeChemSummary = computeLineupChemistry(homeClub, homeStarters);
  const awayChemSummary = computeLineupChemistry(awayClub, awayStarters);

  const entities: SimEntity[] = [
    ...homeStarters.map((p, idx) => {
      const slot = homeAnchors[idx];
      const rawInst =
        homeTaskMap.get(p.id) ??
        getDefaultInstructionForPosition(sportType, p.position, idx, slot?.roleGroup);
      const resolved = resolvePlayerInstruction(
        sportType,
        rawInst,
        p.position,
        slot?.roleGroup,
        idx
      );
      const affinity = getPositionAffinity(sportType, p.position, slot?.roleGroup, idx);
      const form = getPlayerFormInfo(p.recentRatings);
      const sharpDelta = sportType === 'futbol7' ? getSharpnessOvrDelta(p) : 0;
      const roleInfo = sportType === 'futbol7' ? computeRoleAffinity(p) : null;
      const roleDelta = roleInfo?.ovrDelta ?? 0;
      const roleMeta = p.assignedRole ? FC_IQ_ROLE_MAP[p.assignedRole] : undefined;
      return {
        playerId: p.id,
        name: p.name,
        dorsal: p.dorsal,
        position: p.position,
        side: 'home' as const,
        ovr: p.ovr,
        attributes: ensurePlayerAttributes(p, sportType),
        affinityLevel: affinity.level,
        affinityMultiplier: affinity.multiplier,
        formDelta: Number((form.ovrDelta + sharpDelta * 0.55 + roleDelta * 0.55).toFixed(2)),
        x: slot?.x ?? 25,
        y: slot?.y ?? 50,
        anchorX: slot?.x ?? 25,
        anchorY: slot?.y ?? 50,
        inAnchorX: slot?.inX ?? slot?.x ?? 25,
        inAnchorY: slot?.inY ?? slot?.y ?? 50,
        outAnchorX: slot?.outX ?? slot?.x ?? 25,
        outAnchorY: slot?.outY ?? slot?.y ?? 50,
        slotIndex: idx,
        slotLabel: slot?.label ?? p.position,
        slotRoleGroup: slot?.roleGroup,
        focus: homeClub.tactics.playerFocusByPlayerId?.[p.id] ?? getDefaultFocusForSlot(slot?.roleGroup, slot?.label),
        instructionId: resolved.id,
        instructionLabel: resolved.shortLabel,
        roleLabel: roleMeta?.shortLabel,
        roleAffinity: roleInfo?.affinity,
        sharpness: typeof p.sharpness === 'number' ? p.sharpness : 65,
        fitness: Math.max(55, p.fitness),
        rating: 6.4,
        goalsOrPoints: 0,
        assistsOrRebounds: 0,
        blocksOrAces: 0,
        yellowCards: 0,
        sentOff: false,
        injuredOut: false,
      };
    }),
    ...awayStarters.map((p, idx) => {
      const slot = awayAnchors[idx];
      const rawInst =
        awayTaskMap.get(p.id) ??
        getDefaultInstructionForPosition(sportType, p.position, idx, slot?.roleGroup);
      const resolved = resolvePlayerInstruction(
        sportType,
        rawInst,
        p.position,
        slot?.roleGroup,
        idx
      );
      const affinity = getPositionAffinity(sportType, p.position, slot?.roleGroup, idx);
      const form = getPlayerFormInfo(p.recentRatings);
      const sharpDelta = sportType === 'futbol7' ? getSharpnessOvrDelta(p) : 0;
      const roleInfo = sportType === 'futbol7' ? computeRoleAffinity(p) : null;
      const roleDelta = roleInfo?.ovrDelta ?? 0;
      const roleMeta = p.assignedRole ? FC_IQ_ROLE_MAP[p.assignedRole] : undefined;
      return {
        playerId: p.id,
        name: p.name,
        dorsal: p.dorsal,
        position: p.position,
        side: 'away' as const,
        ovr: p.ovr,
        attributes: ensurePlayerAttributes(p, sportType),
        affinityLevel: affinity.level,
        affinityMultiplier: affinity.multiplier,
        formDelta: Number((form.ovrDelta + sharpDelta * 0.55 + roleDelta * 0.55).toFixed(2)),
        x: slot?.x ?? 75,
        y: slot?.y ?? 50,
        anchorX: slot?.x ?? 75,
        anchorY: slot?.y ?? 50,
        inAnchorX: slot?.inX ?? slot?.x ?? 75,
        inAnchorY: slot?.inY ?? slot?.y ?? 50,
        outAnchorX: slot?.outX ?? slot?.x ?? 75,
        outAnchorY: slot?.outY ?? slot?.y ?? 50,
        slotIndex: idx,
        slotLabel: slot?.label ?? p.position,
        slotRoleGroup: slot?.roleGroup,
        focus: awayClub.tactics.playerFocusByPlayerId?.[p.id] ?? getDefaultFocusForSlot(slot?.roleGroup, slot?.label),
        instructionId: resolved.id,
        instructionLabel: resolved.shortLabel,
        roleLabel: roleMeta?.shortLabel,
        roleAffinity: roleInfo?.affinity,
        sharpness: typeof p.sharpness === 'number' ? p.sharpness : 65,
        fitness: Math.max(55, p.fitness),
        rating: 6.4,
        goalsOrPoints: 0,
        assistsOrRebounds: 0,
        blocksOrAces: 0,
        yellowCards: 0,
        sentOff: false,
        injuredOut: false,
      };
    }),
  ];

  const firstOwner =
    entities.find((e) => e.side === 'home' && !isEntityGoalkeeper(sportType, e)) ?? entities[0];

  const emptyBox = () => ({
    possessionPct: 50,
    shots: 0,
    shotsOnTarget: 0,
    saves: 0,
    passesCompleted: 0,
    interceptions: 0,
    corners: 0,
    yellowCards: 0,
    redCards: 0,
    xg: 0,
    progressivePasses: 0,
    highRecoveries: 0,
    dangerZones: { left: 0, center: 0, right: 0, box: 0 },
    fieldThirds: { def: 0, mid: 0, att: 0 },
  });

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
    lastBanner: `¡Comienza el partido en ${homeClub.stadiumName || 'la UFRO'}! ${homeClub.sigla} vs ${awayClub.sigla} · ${WEATHER_META[weather].shortLabel}.`,
    tickCount: 0,
    activeHalftimeEffect: { home: null, away: null },
    homeChemistry: {
      score: homeChemSummary.score,
      ovrBonus: homeChemSummary.ovrBonus,
      passBonus: homeChemSummary.passBonus,
    },
    awayChemistry: {
      score: awayChemSummary.score,
      ovrBonus: awayChemSummary.ovrBonus,
      passBonus: awayChemSummary.passBonus,
    },
    weather,
    homeFanBoost,
    isClassicOrKnockout,
    stats: { home: emptyBox(), away: emptyBox() },
    possessionTicks: { home: 1, away: 1 },
    activeShout: { home: null, away: null },
    injuryAlert: null,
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
  if (!existing || existing.sentOff) return sim;

  const slotIdx = existing.slotIndex ?? 1;
  const resolved = resolvePlayerInstruction(
    sim.sportType,
    customInstruction ??
      existing.instructionId ??
      getDefaultInstructionForPosition(sim.sportType, inPlayer.position, slotIdx, existing.slotRoleGroup),
    inPlayer.position,
    existing.slotRoleGroup,
    slotIdx
  );
  const affinity = getPositionAffinity(sim.sportType, inPlayer.position, existing.slotRoleGroup, slotIdx);
  const form = getPlayerFormInfo(inPlayer.recentRatings);

  const replacement: SimEntity = {
    playerId: inPlayer.id,
    name: inPlayer.name,
    dorsal: inPlayer.dorsal,
    position: inPlayer.position,
    side,
    ovr: inPlayer.ovr,
    attributes: ensurePlayerAttributes(inPlayer, sim.sportType),
    affinityLevel: affinity.level,
    affinityMultiplier: affinity.multiplier,
    formDelta: form.ovrDelta,
    x: existing.x,
    y: existing.y,
    anchorX: existing.anchorX,
    anchorY: existing.anchorY,
    slotIndex: existing.slotIndex,
    slotLabel: existing.slotLabel,
    slotRoleGroup: existing.slotRoleGroup,
    instructionId: resolved.id,
    instructionLabel: resolved.shortLabel,
    fitness: Math.max(75, inPlayer.fitness),
    rating: 6.5,
    goalsOrPoints: 0,
    assistsOrRebounds: 0,
    blocksOrAces: 0,
    yellowCards: 0,
    sentOff: false,
    injuredOut: false,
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
    injuryAlert: sim.injuryAlert?.playerId === outPlayerId ? null : sim.injuryAlert,
    lastBanner: `Cambio táctico: entra #${inPlayer.dorsal} ${inPlayer.name} por ${existing.name}.`,
    highlights: [subHighlight, ...sim.highlights].slice(0, 35),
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
    const idx = sideIdx;
    const anchor = anchors[idx] ?? {
      x: e.anchorX,
      y: e.anchorY,
      label: e.slotLabel ?? e.position,
      roleGroup: e.slotRoleGroup ?? 'MID',
    };
    sideIdx += 1;
    const resolved = resolvePlayerInstruction(
      sim.sportType,
      e.instructionId,
      e.position,
      anchor.roleGroup,
      idx
    );
    const affinity = getPositionAffinity(sim.sportType, e.position, anchor.roleGroup, idx);
    return {
      ...e,
      anchorX: anchor.x,
      anchorY: anchor.y,
      inAnchorX: anchor.inX,
      inAnchorY: anchor.inY,
      outAnchorX: anchor.outX,
      outAnchorY: anchor.outY,
      slotIndex: idx,
      slotLabel: anchor.label,
      slotRoleGroup: anchor.roleGroup,
      instructionId: resolved.id,
      instructionLabel: resolved.shortLabel,
      affinityLevel: affinity.level,
      affinityMultiplier: affinity.multiplier,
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
      const resolved = resolvePlayerInstruction(
        sim.sportType,
        entA.instructionId,
        entA.position,
        entB.slotRoleGroup,
        entB.slotIndex ?? -1
      );
      const affinity = getPositionAffinity(
        sim.sportType,
        entA.position,
        entB.slotRoleGroup,
        entB.slotIndex ?? -1
      );
      return {
        ...e,
        anchorX: entB.anchorX,
        anchorY: entB.anchorY,
        slotIndex: entB.slotIndex,
        slotLabel: entB.slotLabel,
        slotRoleGroup: entB.slotRoleGroup,
        instructionId: resolved.id,
        instructionLabel: resolved.shortLabel,
        affinityLevel: affinity.level,
        affinityMultiplier: affinity.multiplier,
      };
    }
    if (e.playerId === entB.playerId) {
      const resolved = resolvePlayerInstruction(
        sim.sportType,
        entB.instructionId,
        entB.position,
        entA.slotRoleGroup,
        entA.slotIndex ?? -1
      );
      const affinity = getPositionAffinity(
        sim.sportType,
        entB.position,
        entA.slotRoleGroup,
        entA.slotIndex ?? -1
      );
      return {
        ...e,
        anchorX: entA.anchorX,
        anchorY: entA.anchorY,
        slotIndex: entA.slotIndex,
        slotLabel: entA.slotLabel,
        slotRoleGroup: entA.slotRoleGroup,
        instructionId: resolved.id,
        instructionLabel: resolved.shortLabel,
        affinityLevel: affinity.level,
        affinityMultiplier: affinity.multiplier,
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
  const resolved = resolvePlayerInstruction(
    sim.sportType,
    instructionIdOrLabel,
    target.position,
    target.slotRoleGroup,
    target.slotIndex ?? -1
  );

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

export function applyLiveTouchlineShout(
  sim: LiveMatchSimState,
  side: 'home' | 'away',
  shout: DtTouchlineShout
): LiveMatchSimState {
  const meta = TOUCHLINE_SHOUT_META[shout];
  return {
    ...sim,
    activeShout: {
      ...sim.activeShout,
      [side]: { type: shout, ticksLeft: 18 },
    },
    lastBanner: `Grito desde la banda: ${meta.label} (${meta.detail})`,
  };
}

export function applyLiveTacticalPreset(
  sim: LiveMatchSimState,
  side: 'home' | 'away',
  preset: DtTacticalPreset
): LiveMatchSimState {
  let next = applyLiveFormationChange(sim, side, preset.formation);
  const taskMap = new Map(
    (preset.specialTasks ?? []).map((t) => [t.playerId, t.instruction ?? t.task ?? ''])
  );
  next = {
    ...next,
    entities: next.entities.map((e) => {
      if (e.side !== side) return e;
      const rawInst = taskMap.get(e.playerId) ?? e.instructionId;
      const resolved = resolvePlayerInstruction(
        next.sportType,
        rawInst,
        e.position,
        e.slotRoleGroup,
        e.slotIndex ?? -1
      );
      const affinity = getPositionAffinity(
        next.sportType,
        e.position,
        e.slotRoleGroup,
        e.slotIndex ?? -1
      );
      return {
        ...e,
        instructionId: resolved.id,
        instructionLabel: resolved.shortLabel,
        affinityLevel: affinity.level,
        affinityMultiplier: affinity.multiplier,
      };
    }),
    lastBanner: `Plan táctico activo: "${preset.name}" (${preset.formation} · ${preset.mentality}).`,
  };
  return next;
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

  const weatherMeta = WEATHER_META[sim.weather ?? 'DESPEJADO'];
  const cloneTeamBox = (raw: DtMatchBoxScore['home'] | undefined): DtMatchBoxScore['home'] => ({
    possessionPct: raw?.possessionPct ?? 50,
    shots: raw?.shots ?? 0,
    shotsOnTarget: raw?.shotsOnTarget ?? 0,
    saves: raw?.saves ?? 0,
    passesCompleted: raw?.passesCompleted ?? 0,
    interceptions: raw?.interceptions ?? 0,
    corners: raw?.corners ?? 0,
    yellowCards: raw?.yellowCards ?? 0,
    redCards: raw?.redCards ?? 0,
    xg: raw?.xg ?? 0,
    progressivePasses: raw?.progressivePasses ?? 0,
    highRecoveries: raw?.highRecoveries ?? 0,
    dangerZones: raw?.dangerZones
      ? { ...raw.dangerZones }
      : { left: 0, center: 0, right: 0, box: 0 },
    fieldThirds: raw?.fieldThirds
      ? { ...raw.fieldThirds }
      : { def: 0, mid: 0, att: 0 },
  });
  const stats: DtMatchBoxScore = {
    home: cloneTeamBox(sim.stats?.home),
    away: cloneTeamBox(sim.stats?.away),
    momentumTimeline: [...(sim.stats?.momentumTimeline ?? [])],
  };
  const possessionTicks = {
    home: (sim.possessionTicks?.home ?? 1) + (possessionSide === 'home' ? 1 : 0),
    away: (sim.possessionTicks?.away ?? 1) + (possessionSide === 'away' ? 1 : 0),
  };
  const totalPossTicks = Math.max(1, possessionTicks.home + possessionTicks.away);
  stats.home.possessionPct = Math.round((possessionTicks.home / totalPossTicks) * 100);
  stats.away.possessionPct = 100 - stats.home.possessionPct;

  if (sim.sportType === 'futbol7' && stats[possessionSide].fieldThirds) {
    const attackingProgressX = possessionSide === 'home' ? ballX : 100 - ballX;
    if (attackingProgressX < 34) {
      stats[possessionSide].fieldThirds!.def += 1;
    } else if (attackingProgressX < 67) {
      stats[possessionSide].fieldThirds!.mid += 1;
    } else {
      stats[possessionSide].fieldThirds!.att += 1;
    }
  }

  const activeShout = {
    home:
      sim.activeShout?.home && sim.activeShout.home.ticksLeft > 1
        ? { ...sim.activeShout.home, ticksLeft: sim.activeShout.home.ticksLeft - 1 }
        : null,
    away:
      sim.activeShout?.away && sim.activeShout.away.ticksLeft > 1
        ? { ...sim.activeShout.away, ticksLeft: sim.activeShout.away.ticksLeft - 1 }
        : null,
  };
  let injuryAlert = sim.injuryAlert ?? null;

  const homeActive = sim.entities.filter((e) => e.side === 'home' && !e.sentOff);
  const awayActive = sim.entities.filter((e) => e.side === 'away' && !e.sentOff);
  const entityEffectiveOvr = (e: SimEntity) =>
    (e.ovr + (e.formDelta ?? 0)) *
    (e.affinityMultiplier ?? 1.0) *
    (e.injuredOut ? 0.72 : 1.0) *
    (0.65 + e.fitness / 280);

  const homeAvgOvr =
    homeActive.reduce((a, e) => a + entityEffectiveOvr(e), 0) / Math.max(1, homeActive.length);
  const awayAvgOvr =
    awayActive.reduce((a, e) => a + entityEffectiveOvr(e), 0) / Math.max(1, awayActive.length);
  // Numerical disadvantage penalty when reduced to 6 (or fewer) players via red card!
  const manAdvantageHome = (homeActive.length - awayActive.length) * 4.5;

  const mentalityBonus = (m: DtClub['tactics']['mentality']) =>
    m === 'Ofensiva' ? 2.5 : m === 'Defensiva' ? -1.5 : 0;
  const homeCapOnPitch = homeActive.some((e) => e.playerId === homeClub.tactics.captainId);
  const awayCapOnPitch = awayActive.some((e) => e.playerId === awayClub.tactics.captainId);
  const lateHalf = sim.period >= sim.totalPeriods;
  const homeCapBoost = homeCapOnPitch ? (lateHalf && homeScore < awayScore ? 1.5 : 0.7) : 0;
  const awayCapBoost = awayCapOnPitch ? (lateHalf && awayScore < homeScore ? 1.5 : 0.7) : 0;
  const homeLateFanPush =
    lateHalf && homeScore <= awayScore && homeClub.fanSatisfaction >= 72 ? 1.1 : 0;

  const homeTalkFx = sim.activeHalftimeEffect?.home ?? null;
  const awayTalkFx = sim.activeHalftimeEffect?.away ?? null;
  const homeChemBonus = sim.homeChemistry?.ovrBonus ?? 0;
  const awayChemBonus = sim.awayChemistry?.ovrBonus ?? 0;

  const homePower =
    homeAvgOvr +
    mentalityBonus(homeClub.tactics.mentality) +
    (sim.homeFanBoost ?? 1.4) +
    homeCapBoost +
    homeLateFanPush +
    homeChemBonus +
    (homeTalkFx?.powerBonus ?? 0) +
    manAdvantageHome;
  const awayPower =
    awayAvgOvr +
    mentalityBonus(awayClub.tactics.mentality) +
    awayCapBoost +
    awayChemBonus +
    (awayTalkFx?.powerBonus ?? 0) -
    manAdvantageHome;

  // 1. Update goal celebration phase -> cleanly reset to kickoff
  if (phase === 'GOAL_CELEBRATION') {
    if (fastMode || !goalEvent || phaseTicks >= 12) {
      phase = 'BUILDUP';
      phaseTicks = 0;
      goalEvent = null;
      const kickoffSidePlayers = sim.entities.filter(
        (e) => e.side === possessionSide && !isEntityGoalkeeper(sim.sportType, e)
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

  // Pre-resolve every player's tactical instruction effects once per tick
  const resolvedByPlayer = new Map(
    sim.entities.map((e) => [
      e.playerId,
      resolvePlayerInstruction(
        sim.sportType,
        e.instructionId,
        e.position,
        e.slotRoleGroup,
        e.slotIndex ?? -1
      ),
    ])
  );

  // 2. Smooth tactical player movement driven directly by all 36 F7 & sport instructions
  const homeTopStar = [...homeActive]
    .filter((p) => !isEntityGoalkeeper(sim.sportType, p))
    .sort((a, b) => b.ovr - a.ovr)[0];
  const awayTopStar = [...awayActive]
    .filter((p) => !isEntityGoalkeeper(sim.sportType, p))
    .sort((a, b) => b.ovr - a.ovr)[0];

  // Nearest 2 defending outfielders form the press + cover pair (presión + cobertura)
  const defendingOutfield = sim.entities
    .filter((p) => !p.sentOff && p.side !== possessionSide && !isEntityGoalkeeper(sim.sportType, p))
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
    if (e.sentOff) {
      return {
        ...e,
        x: e.side === 'home' ? 2 : 98,
        y: 96,
      };
    }
    const isAttacking = e.side === possessionSide;
    const dir = e.side === 'home' ? 1 : -1;
    const club = e.side === 'home' ? homeClub : awayClub;
    const sideShout = activeShout[e.side]?.type ?? null;
    const isOwner = e.playerId === ballOwnerId && phase === 'BUILDUP';
    const isReceiver = e.playerId === pendingReceiverId && phase === 'PASS_FLIGHT';
    const isGk = isEntityGoalkeeper(sim.sportType, e);
    const resolvedInst = resolvedByPlayer.get(e.playerId)!;
    const fx = resolvedInst.effects;
    const paceAttr = e.attributes?.pace ?? e.ovr;
    const physAttr = e.attributes?.physical ?? e.ovr;

    const sideStyle = getPlayStyleMeta(club.tactics.playStyleId);
    const sideBuildUp = getBuildUpStyleMeta(club.tactics.buildUpStyle);
    const sideDefBlock = getDefensiveApproachMeta(club.tactics.defensiveApproach);
    const focusMeta = getPlayerFocusMeta(e.focus);
    const sideTalkFx = e.side === 'home' ? homeTalkFx : awayTalkFx;
    const shoutAttackShift =
      (sideShout === 'PRESS_HIGH' ? 5 : sideShout === 'SLOW_TEMPO' ? -4 : 0) +
      (sideTalkFx?.lineShift ?? 0);
    const shoutWidthShift =
      (sideShout === 'PLAY_WIDE' ? 10 : 0) +
      sideStyle.sim.widthBias * 0.45 +
      sideBuildUp.sim.widthBias * 0.45;
    const mentalityShift =
      (club.tactics.mentality === 'Ofensiva' ? 8 : club.tactics.mentality === 'Defensiva' ? -8 : 0) +
      shoutAttackShift +
      (isAttacking
        ? sideDefBlock.sim.lineShift * 0.45 + sideStyle.sim.defensiveLineShift * 0.25
        : sideDefBlock.sim.pressHeightShift * 0.55 + sideStyle.sim.pressHeightShift * 0.25);

    // Use real dual-phase formation coordinates (Con balón / Sin balón) in Fútbol 7
    const phaseAnchorX =
      sim.sportType === 'futbol7'
        ? isAttacking
          ? e.inAnchorX ?? e.anchorX
          : e.outAnchorX ?? e.anchorX
        : e.anchorX;
    const phaseAnchorY =
      sim.sportType === 'futbol7'
        ? isAttacking
          ? e.inAnchorY ?? e.anchorY
          : e.outAnchorY ?? e.anchorY
        : e.anchorY;

    let targetX = phaseAnchorX;
    let targetY = phaseAnchorY;
    let staminaFactor =
      (fx.staminaCost || 1.0) *
      sideStyle.sim.staminaCost *
      (0.55 + sideDefBlock.sim.staminaCost * 0.45) *
      weatherMeta.staminaMod *
      (sideShout === 'PRESS_HIGH' ? 1.22 : sideShout === 'SLOW_TEMPO' ? 0.82 : 1.0) *
      (sideTalkFx?.staminaMult ?? 1.0) *
      clamp(1.18 - (physAttr - 55) * 0.008, 0.78, 1.22);

    // Identify if a fellow teammate pushed high so another slides over to cover ("uno va, otro cubre")
    const pushedTeammatesCount =
      sim.sportType === 'futbol7' && !isGk && !isAttacking
        ? sim.entities.filter(
            (t) =>
              t.side === e.side &&
              t.playerId !== e.playerId &&
              !t.sentOff &&
              !isEntityGoalkeeper(sim.sportType, t) &&
              (e.side === 'home' ? t.x > 52 : t.x < 48)
          ).length
        : 0;

    if (phase === 'GOAL_CELEBRATION') {
      targetX = e.anchorX;
      targetY = e.anchorY;
    } else if (sim.sportType === 'voleibol') {
      const minX = e.side === 'home' ? 8 : 56;
      const maxX = e.side === 'home' ? 44 : 92;
      const netPush = isAttacking ? dir * (fx.attackXShift * 0.65) : dir * (fx.defenseXShift * 0.55);
      targetX = clamp(e.anchorX + netPush + Math.sin(tickCount * 0.25 + idx) * 2.5, minX, maxX);
      targetY = clamp(
        e.anchorY +
          (ballY - e.anchorY) * (resolvedInst.category === 'PORTERO' ? 0.38 : 0.24) +
          Math.cos(tickCount * 0.2 + idx) * 2.2,
        12,
        88
      );
    } else if (isGk) {
      // ONLY the single slot-0 goalkeeper operates around the goal area (or steps up as GK Libero / Sweeper)
      const ballInOppHalf = (e.side === 'home' && ballX > 50) || (e.side === 'away' && ballX < 50);
      const gkLiberoBonus = sideBuildUp.sim.gkSweeperPush;
      if (fx.joinAttack && isAttacking && ballInOppHalf) {
        // 7° Jugador pushes high into midfield as an extra outfield passing option
        targetX = e.side === 'home' ? clamp(24 + fx.attackXShift * 0.7, 18, 44) : clamp(76 - fx.attackXShift * 0.7, 56, 82);
        targetY = clamp(50 + (ballY - 50) * 0.34, 26, 74);
      } else if (isAttacking && (fx.attackXShift >= 4 || gkLiberoBonus >= 6)) {
        // Arquero líbero offers third-man build-up outlet between/behind splitting CBs
        const advance = clamp(8 + Math.max(fx.attackXShift, gkLiberoBonus) * 0.85, 8, ballInOppHalf ? 25 : 15);
        targetX = e.side === 'home' ? advance : 100 - advance;
        targetY = clamp(50 + (ballY - 50) * 0.28, 30, 70);
      } else if (!isAttacking) {
        // Sweeps long balls behind high defensive line when defending
        const distFromGoal = e.side === 'home' ? ballX : 100 - ballX;
        const highLineSweep = sideDefBlock.sim.lineShift >= 5 || fx.defenseXShift >= 5;
        const sweepAdvance = highLineSweep && distFromGoal < 42
          ? clamp(10 + Math.max(fx.defenseXShift, sideDefBlock.sim.lineShift) * 0.55, 8.5, 16)
          : clamp(6.8 + fx.defenseXShift * 0.3, 5.4, 9.5);
        targetX = e.side === 'home' ? sweepAdvance : 100 - sweepAdvance;
        targetY = clamp(50 + (ballY - 50) * 0.34, 34, 66);
      } else {
        const baseGkX = clamp(7.2 + fx.defenseXShift * 0.35, 5.5, 10.5);
        targetX = e.side === 'home' ? baseGkX : 100 - baseGkX;
        targetY = clamp(50 + (ballY - 50) * 0.28, 36, 64);
      }
    } else if (isOwner) {
      const attackGoalX = e.side === 'home' ? 89 : 11;
      const driveStep = clamp(8 + fx.attackXShift * 0.28 + focusMeta.attackXShift * 0.25, 4, 14);
      targetX = clamp(lerp(e.x, attackGoalX, 0.26) + dir * driveStep * 0.36, 12, 88);
      const inDeepZone = (e.side === 'home' && e.x > 64) || (e.side === 'away' && e.x < 36);
      const cutIn =
        (fx.invertInside || fx.widthBias >= 14) && inDeepZone
          ? (50 - e.y) * 0.36
          : (50 - e.y) * 0.14;
      targetY = clamp(e.y + cutIn + Math.sin(tickCount * 0.38 + idx) * 4.2, 13, 87);
      staminaFactor *= 1.08;
    } else if (isReceiver) {
      targetX = clamp(ballTargetX, 12, 88);
      targetY = clamp(ballTargetY, 12, 88);
    } else if (isAttacking) {
      // ATTACKING PHASE — authentic F7 triangles, third-man runs, winger/striker diagonal interchanges & rotational cover
      const basePush = sim.sportType === 'futbol7' ? 8 : 20;
      const counterBoost =
        isCounterTransition && (fx.attackXShift >= 6 || focusMeta.id === 'OFENSIVO') ? 9 : 0;
      const instPushX = fx.attackXShift * 0.75 + focusMeta.attackXShift + counterBoost;

      let laneY = phaseAnchorY;
      // Diagonal striker/winger interchange when MOVIMIENTO_LIBRE or attacking weak side
      const isWeakSideSlash =
        sim.sportType === 'futbol7' &&
        e.slotRoleGroup === 'FWD' &&
        ((ballY < 38 && phaseAnchorY > 60) || (ballY > 62 && phaseAnchorY < 40));
      if (isWeakSideSlash || focusMeta.id === 'MOVIMIENTO_LIBRE') {
        laneY = lerp(phaseAnchorY, 50 + Math.sin(tickCount * 0.18 + idx) * 14, 0.52);
      } else if (fx.invertInside) {
        laneY = lerp(phaseAnchorY, 50, 0.45);
      } else if (fx.widthBias >= 10) {
        laneY =
          phaseAnchorY < 50
            ? clamp(15 - (fx.widthBias - 10) * 0.45, 10, 22)
            : clamp(85 + (fx.widthBias - 10) * 0.45, 78, 90);
      } else if (fx.widthBias <= -8 || focusMeta.id === 'APOYO') {
        laneY = clamp(50 + (ballY - 50) * 0.36, 26, 74);
      } else if (fx.dropToLink) {
        laneY = clamp(50 + (ballY - 50) * 0.42, 24, 76);
      } else {
        laneY = clamp(
          phaseAnchorY + (phaseAnchorY < 50 ? -fx.widthBias * 0.4 : fx.widthBias * 0.4),
          14,
          86
        );
      }

      const ballBiasX = (ballX - 50) * 0.3;
      const rawTargetX =
        phaseAnchorX + dir * (basePush + instPushX + mentalityShift * 0.45) + ballBiasX;
      // Rotational balance: DEFENSIVO focus / holdLine stays deeper when others attack
      if (fx.holdLine || (e.slotRoleGroup === 'DEF' && focusMeta.id === 'DEFENSIVO')) {
        targetX = e.side === 'home' ? clamp(rawTargetX, 15, 44) : clamp(rawTargetX, 56, 85);
      } else {
        targetX = clamp(rawTargetX, 14, 89);
      }
      const roamWave = Math.sin(tickCount * 0.22 + idx * 1.7) * (3.6 + focusMeta.roamY * 0.4);
      targetY = clamp(
        laneY +
          (phaseAnchorY < 50 ? -shoutWidthShift * 0.48 : shoutWidthShift * 0.48) +
          (ballY - 50) * 0.16 +
          roamWave,
        10,
        90
      );
    } else {
      // DEFENDING PHASE — High/Mid/Low Block + Press/Cover shadow + "One Goes, One Covers" rotation
      const minDefX = e.side === 'home' ? 16 : 12;
      const maxDefX = e.side === 'home' ? 88 : 84;
      const oppStar = e.side === 'home' ? awayTopStar : homeTopStar;
      const isCounterPressActive = phaseTicks <= sideDefBlock.sim.counterPressTicks;
      const ballDistToSelf = Math.hypot(ballX - e.x, ballY - e.y);

      if (fx.manMarkStar && oppStar) {
        targetX = clamp(oppStar.x - dir * 4.0, minDefX, maxDefX);
        targetY = clamp(oppStar.y + (50 - oppStar.y) * 0.14, 10, 90);
      } else if (
        e.playerId === presserId &&
        (isCounterPressActive || ballDistToSelf <= sideDefBlock.sim.pressTriggerDistance || sideDefBlock.id === 'HIGH_BLOCK')
      ) {
        // Coordinated pressing trigger: presser closes angle forcing rival toward the touchline
        const pressAggression =
          sideDefBlock.id === 'HIGH_BLOCK' || sideDefBlock.id === 'COUNTER_PRESS' || sideShout === 'PRESS_HIGH'
            ? 0.9
            : 0.72;
        targetX = clamp(lerp(phaseAnchorX, ballX, pressAggression) - dir * 1.4, minDefX, maxDefX);
        targetY = clamp(lerp(phaseAnchorY, ballY, pressAggression), 10, 90);
        staminaFactor *= 1.1;
      } else if (e.playerId === coverId) {
        // Diagonal cover shadow protecting central corridor behind the presser ("uno va, otro cubre")
        const ownGoalX = e.side === 'home' ? 16 : 84;
        targetX = clamp(lerp(ballX - dir * 10, ownGoalX, 0.28), minDefX, maxDefX);
        targetY = clamp(lerp(ballY, 50, 0.56), 18, 82);
      } else if (fx.stayForwardCounter && sim.sportType === 'futbol7' && sideDefBlock.id !== 'HIGH_BLOCK') {
        targetX =
          e.side === 'home'
            ? clamp(48 + mentalityShift * 0.45, 42, 58)
            : clamp(52 - mentalityShift * 0.45, 42, 58);
        targetY = clamp(50 + (ballY - 50) * 0.22, 26, 74);
      } else if (
        (sideDefBlock.id === 'HIGH_BLOCK' || fx.defenseXShift >= 12 || sideShout === 'PRESS_HIGH') &&
        sim.sportType === 'futbol7' &&
        (e.slotRoleGroup === 'FWD' || e.slotRoleGroup === 'MID')
      ) {
        // High block cuts central passes & closes down opposing build-up
        targetX = clamp(lerp(phaseAnchorX, ballX, 0.52) + dir * 7, minDefX, maxDefX);
        targetY = clamp(lerp(50, ballY, 0.58), 16, 84);
      } else {
        // Compact zonal block (Mid-Block touchline funnel vs Low-Block box shield) + rotational cover
        const coverDrop = pushedTeammatesCount >= 2 && e.slotRoleGroup !== 'FWD' ? -8 : 0;
        const drop =
          (sim.sportType === 'futbol7' ? -5 : -10) +
          fx.defenseXShift * 0.45 +
          focusMeta.defenseXShift * 0.5 +
          mentalityShift * 0.45 +
          coverDrop;
        const ballPullX = (ballX - phaseAnchorX) * (fx.defendBonus >= 0.18 ? 0.34 : 0.24);
        const basculacionY = (ballY - 50) * sideDefBlock.sim.compactnessY;
        targetX = clamp(phaseAnchorX + dir * drop + ballPullX, minDefX, maxDefX);
        targetY = clamp(
          lerp(phaseAnchorY, 50, sideDefBlock.sim.compactnessY * 0.45) + basculacionY,
          12,
          88
        );
      }
    }

    const paceMod = clamp(0.86 + (paceAttr - 55) * 0.008, 0.8, 1.18) * (e.injuredOut ? 0.55 : 1);
    const smoothing = clamp(
      (isOwner ? 0.38 : isGk ? 0.45 : e.playerId === presserId ? 0.36 : 0.3) * paceMod,
      0.16,
      0.52
    );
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

  const sidePlayers = updatedEntities.filter((e) => e.side === possessionSide && !e.sentOff);
  const oppPlayers = updatedEntities.filter((e) => e.side !== possessionSide && !e.sentOff);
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
      stats[possessionSide].passesCompleted += 1;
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
        oppPlayers.find((p) => isEntityGoalkeeper(sim.sportType, p)) ??
        oppPlayers[Math.floor(rng() * Math.max(1, oppPlayers.length))];

      const defendSide: 'home' | 'away' = possessionSide === 'home' ? 'away' : 'home';
      stats[possessionSide].shots += 1;
      if (sim.sportType === 'futbol7') {
        const prevXg = stats[possessionSide].xg ?? 0;
        const shotDist = Math.hypot(
          (possessionSide === 'home' ? 98 - ballStartX : ballStartX - 2),
          (ballStartY - 50) * 0.72
        );
        const isInBox = possessionSide === 'home' ? ballStartX >= 76 : ballStartX <= 24;
        const baseXg = isInBox
          ? clamp(0.46 - shotDist * 0.0085, 0.14, 0.44)
          : clamp(0.24 - shotDist * 0.0045, 0.04, 0.18);
        const shotXg = pendingShotSuccess ? Math.max(baseXg, 0.22) : baseXg * 0.75;
        stats[possessionSide].xg = Number((prevXg + shotXg).toFixed(2));
        if (stats[possessionSide].dangerZones) {
          const dz = stats[possessionSide].dangerZones!;
          if (ballStartY < 36) dz.left += 1;
          else if (ballStartY > 64) dz.right += 1;
          else dz.center += 1;
          if (isInBox) dz.box += 1;
        }
        const shift = possessionSide === 'home' ? (pendingShotSuccess ? 38 : 14) : (pendingShotSuccess ? -38 : -14);
        const tl = stats.momentumTimeline ?? [];
        const prevMom = tl.length ? tl[tl.length - 1] : 0;
        const nextMom = Math.max(-100, Math.min(100, Math.round(prevMom * 0.55 + shift)));
        stats.momentumTimeline = [...tl, nextMom].slice(-24);
      }

      if (pendingShotSuccess && shooter) {
        stats[possessionSide].shotsOnTarget += 1;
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
          const hasRoleBoost = shooter.roleLabel && (shooter.roleAffinity === '++' || shooter.roleAffinity === '+');
          const shooterRoleTag = hasRoleBoost ? ` (${shooter.roleLabel}${shooter.roleAffinity})` : '';
          const attackChemScore =
            possessionSide === 'home'
              ? (sim.homeChemistry?.score ?? 50)
              : (sim.awayChemistry?.score ?? 50);
          const hasDuo = Boolean(assister && assister.playerId !== shooter.playerId && attackChemScore >= 68);
          const sharpNote = (shooter.sharpness ?? 65) >= 75 ? ' en gran ritmo' : '';
          lastBanner = `¡GOOOL de ${attackClub.sigla}! ${shooter.name}${shooterRoleTag} (#${shooter.dorsal}) define${sharpNote} cruzado al rincón.${hasDuo ? ' ¡Conexión de dupla!' : ''}`;
          highlights.unshift({
            minute: minuteMark,
            period: sim.period,
            teamId: attackClub.id,
            playerId: shooter.playerId,
            playerName: shooter.name,
            type: 'SCORE',
            points: 1,
            text: `Gol de ${shooter.name}${shooterRoleTag} (${attackClub.sigla})${assister && assister.playerId !== shooter.playerId ? ` tras pase de ${assister.name}${hasDuo ? ' [Dupla]' : ''}` : ''}${sharpNote}.`,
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
          const hitPost = rng() < 0.22;
          const isSaved = !hitPost && rng() < 0.72 + weatherMeta.reboundMod;
          if (isSaved) {
            stats[possessionSide].shotsOnTarget += 1;
            stats[defendSide].saves += 1;
          }
          if (defender && isSaved) {
            defender.rating = Math.min(10, Number((defender.rating + 0.34).toFixed(1)));
          }
          const cornerWon = isSaved && rng() < 0.38;
          if (cornerWon) {
            stats[possessionSide].corners += 1;
            const cornerTaker =
              sidePlayers.find((p) => p.playerId === attackClub.tactics.cornerTakerId) ??
              sidePlayers.find((p) => !isEntityGoalkeeper(sim.sportType, p)) ??
              sidePlayers[0];
            lastBanner = `¡ATAJADÓN de ${defName} al CÓRNER! Ejecuta ${cornerTaker?.name ?? attackClub.sigla} desde la esquina.`;
            saveFlash = {
              text: 'CÓRNER',
              x: possessionSide === 'home' ? 92 : 8,
              y: ballY < 50 ? 12 : 88,
              ttlTicks: 7,
            };
            highlights.unshift({
              minute: minuteMark,
              period: sim.period,
              teamId: attackClub.id,
              playerId: cornerTaker?.playerId,
              playerName: cornerTaker?.name,
              type: 'CORNER',
              points: 0,
              text: `Córner para ${attackClub.sigla} tras gran desvío de ${defName}.`,
            });
            // Keep possession with corner taker for immediate dangerous set-piece delivery!
            ballOwnerId = cornerTaker?.playerId ?? ballOwnerId;
            ballX = possessionSide === 'home' ? 94 : 6;
            ballY = ballY < 50 ? 8 : 92;
            phase = 'BUILDUP';
            phaseTicks = 2;
            ballTrail = [];
          } else {
            const defRoleTag =
              defender?.roleLabel && (defender.roleAffinity === '++' || defender.roleAffinity === '+')
                ? ` (${defender.roleLabel}${defender.roleAffinity})`
                : '';
            lastBanner = hitPost
              ? `¡EN EL PALO! Se salva ${defendClub.sigla} tras el remate de ${shooter?.name ?? attackClub.sigla}.`
              : isSaved
                ? `¡ATAJADÓN de ${defName}${defRoleTag}! Despeja el peligro para ${defendClub.sigla}.`
                : `Remate desviado de ${shooter?.name ?? attackClub.sigla}. Saque de arco para ${defendClub.sigla}.`;
            saveFlash = {
              text: hitPost ? '¡PALO!' : isSaved ? '¡ATAJADA!' : 'AFUERA',
              x: possessionSide === 'home' ? 88 : 12,
              y: clamp(ballY, 28, 72),
              ttlTicks: 7,
            };
            if (hitPost || isSaved) {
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
                  : `Gran atajada de ${defName}${defRoleTag} (${defendClub.sigla}).`,
              });
            }
            possessionSide = defendSide;
            const nextKeeperOrDef =
              oppPlayers.find((p) => isEntityGoalkeeper(sim.sportType, p)) ?? oppPlayers[0];
            ballOwnerId = nextKeeperOrDef?.playerId ?? null;
            phase = 'BUILDUP';
            phaseTicks = 0;
            ballTrail = [];
          }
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
          possessionSide = defendSide;
          const nextKeeperOrDef =
            oppPlayers.find((p) => isEntityGoalkeeper(sim.sportType, p)) ?? oppPlayers[0];
          ballOwnerId = nextKeeperOrDef?.playerId ?? null;
          phase = 'BUILDUP';
          phaseTicks = 0;
          ballTrail = [];
        }
      }
    }
  } else if (phase === 'BUILDUP') {
    const owner =
      updatedEntities.find((e) => e.playerId === ballOwnerId && e.side === possessionSide) ??
      sidePlayers.find((p) => !isEntityGoalkeeper(sim.sportType, p)) ??
      sidePlayers[0];

    if (owner) {
      ballOwnerId = owner.playerId;
      ballX = lerp(ballX, owner.x + (possessionSide === 'home' ? 1.8 : -1.8), 0.65);
      ballY = lerp(ballY, owner.y, 0.65);
      ballTrail = [...ballTrail, { x: ballX, y: ballY }].slice(-4);
    }

    const attackStyle = getPlayStyleMeta(attackClub.tactics.playStyleId);
    const defendStyle = getPlayStyleMeta(defendClub.tactics.playStyleId);
    const ownerIsGk = Boolean(owner && isEntityGoalkeeper(sim.sportType, owner));
    const oppOutfieldXs = oppPlayers
      .filter((p) => !isEntityGoalkeeper(sim.sportType, p))
      .map((p) => p.x);

    const f7ShotCtx =
      sim.sportType === 'futbol7' && owner
        ? evaluateF7ShotContext({
            possessionSide,
            ownerX: owner.x,
            ownerY: owner.y,
            defenderXs: oppOutfieldXs,
            isGoalkeeper: ownerIsGk,
          })
        : { inAttackZone: true, inBox: false, isOneOnOne: false, forbidBackwardPass: false };

    const inAttackZone = sim.sportType === 'voleibol' || f7ShotCtx.inAttackZone;

    const ownerResolved = owner ? resolvedByPlayer.get(owner.playerId) : undefined;
    const ownerFx = ownerResolved?.effects;
    const ownerShootBias = clamp(
      (1 + (ownerFx?.shotBonus ?? 0) * 1.6) * attackStyle.sim.shotUrgencyBias,
      0.65,
      1.75
    );

    const baseF7ShotTrigger = f7ShotCtx.isOneOnOne
      ? 0.9
      : f7ShotCtx.inBox
        ? 0.62
        : inAttackZone
          ? 0.28
          : 0.035;

    const shotTriggerChance =
      (sim.sportType === 'futbol7'
        ? baseF7ShotTrigger
        : sim.sportType === 'basquetbol'
          ? 0.42
          : sim.sportType === 'basquetbol3x3'
            ? 0.44
            : 0.52) * ownerShootBias;

    const basePassInterval =
      sim.sportType === 'futbol7'
        ? ownerFx?.longDistribution || (ownerFx?.passBonus ?? 0) >= 0.22
          ? 2
          : 3
        : 2;
    const passInterval = Math.max(
      1,
      Math.round(basePassInterval + (sim.sportType === 'futbol7' ? attackStyle.sim.passIntervalBias : 0))
    );
    const ownerCanShoot = owner && (!ownerIsGk || Boolean(ownerFx?.joinAttack));
    // In a clear 1v1 breakaway in F7, immediately prioritize attempting the shot!
    const shouldTryShot =
      ownerCanShoot &&
      ((sim.sportType === 'futbol7' && f7ShotCtx.isOneOnOne) ||
        (phaseTicks >= 2 && rng() < shotTriggerChance * Math.min(1.6, dtSeconds * 2.6)));

    if (shouldTryShot && owner) {
      // Launch a visible shot weighted by shooter OVR, data-driven instruction effects, opposing GK & man-marking
      const fieldAttack = sidePlayers.filter((p) => !isEntityGoalkeeper(sim.sportType, p));
      const shooter =
        isEntityGoalkeeper(sim.sportType, owner) && !ownerFx?.joinAttack && fieldAttack.length > 0
          ? fieldAttack[0]
          : owner;
      const shooterFx = resolvedByPlayer.get(shooter.playerId)?.effects;

      // Pick realistic assister weighted by each teammate's instruction passBonus
      const assistPool = fieldAttack.filter((p) => p.playerId !== shooter.playerId);
      const weightedAssister =
        assistPool.length > 0
          ? assistPool.reduce((best, cand) => {
              const score = (e: SimEntity) => {
                const eFx = resolvedByPlayer.get(e.playerId)?.effects;
                return (
                  e.ovr * 0.6 +
                  (eFx?.passBonus ?? 0) * 75 +
                  (eFx?.dropToLink ? 8 : 0) +
                  rng() * 14
                );
              };
              return score(cand) > score(best) ? cand : best;
            }, assistPool[0])
          : shooter;

      const oppGk = oppPlayers.find((p) => isEntityGoalkeeper(sim.sportType, p));
      const oppGkFx = oppGk ? resolvedByPlayer.get(oppGk.playerId)?.effects : undefined;
      const oppHasManMarkOnShooter =
        oppPlayers.some((p) => resolvedByPlayer.get(p.playerId)?.effects.manMarkStar) &&
        shooter.playerId ===
          [...fieldAttack].sort((a, b) => b.ovr - a.ovr)[0]?.playerId;
      const oppDefWall = oppPlayers.some((p) => {
        const pFx = resolvedByPlayer.get(p.playerId)?.effects;
        return Boolean(pFx?.holdLine || (pFx?.defendBonus ?? 0) >= 0.22);
      });

      const powerDiff =
        possessionSide === 'home' ? homePower - awayPower : awayPower - homePower;
      const shooterAttr = shooter.attributes?.shooting ?? shooter.ovr;
      const gkDefAttr = oppGk?.attributes?.defending ?? oppGk?.ovr ?? 64;
      const shooterOvrEdge =
        (shooterAttr * (shooter.affinityMultiplier ?? 1) + (shooter.formDelta ?? 0) - gkDefAttr) *
        0.0065;
      const instFinishEdge = (shooterFx?.shotBonus ?? 0) * 0.34;
      const gkSavePenalty = -(oppGkFx?.saveBonus ?? 0) * 0.45;
      const markPenalty = (oppHasManMarkOnShooter ? -0.055 : 0) + (oppDefWall ? -0.025 : 0);

      const ownTalkFx = possessionSide === 'home' ? homeTalkFx : awayTalkFx;
      const oppTalkFx = possessionSide === 'home' ? awayTalkFx : homeTalkFx;
      const ownChemPass =
        possessionSide === 'home'
          ? (sim.homeChemistry?.passBonus ?? 0)
          : (sim.awayChemistry?.passBonus ?? 0);
      const shooterIndTalk = sim.activeIndividualTalks?.[shooter.playerId];
      const shooterIndShotBonus = shooterIndTalk
        ? INDIVIDUAL_HALFTIME_TALK_META[shooterIndTalk].shotBonus
        : 0;
      const talkShotEdge =
        (ownTalkFx?.shotBonus ?? 0) + shooterIndShotBonus - (oppTalkFx?.markOppBonus ?? 0);

      const baseSuccess =
        sim.sportType === 'futbol7'
          ? 0.33
          : sim.sportType === 'basquetbol'
            ? 0.56
            : sim.sportType === 'basquetbol3x3'
              ? 0.58
              : 0.58;
      const successProb = clamp(
        baseSuccess +
          powerDiff * 0.013 +
          shooterOvrEdge +
          instFinishEdge +
          gkSavePenalty +
          markPenalty +
          talkShotEdge +
          ownChemPass * 0.8 +
          weatherMeta.shotMod,
        0.15,
        0.8
      );
      const willScore = rng() < successProb;

      pendingShooterId = shooter.playerId;
      pendingAssisterId = weightedAssister.playerId;
      pendingShotSuccess = willScore;

      if (sim.sportType === 'basquetbol' || sim.sportType === 'basquetbol3x3') {
        const threeChance =
          (shooterFx?.widthBias ?? 0) >= 12
            ? 0.52
            : (shooterFx?.widthBias ?? 0) <= -6
              ? 0.14
              : 0.33;
        const isThree = rng() < threeChance;
        pendingShotIsSpecial = isThree;
        pendingShotPoints = sim.sportType === 'basquetbol3x3' ? (isThree ? 2 : 1) : isThree ? 3 : 2;
      } else if (sim.sportType === 'voleibol') {
        pendingShotIsSpecial = rng() < clamp(0.2 + (shooterFx?.shotBonus ?? 0) * 0.5, 0.15, 0.38);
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
      // Midfield interception / high-press recovery + fouls, cards, free kicks & penalties!
      const defendSide: 'home' | 'away' = possessionSide === 'home' ? 'away' : 'home';
      const oppShout = activeShout[defendSide]?.type ?? null;
      const ownShout = activeShout[possessionSide]?.type ?? null;
      const oppPressSum = oppPlayers.reduce((sum, p) => {
        const pFx = resolvedByPlayer.get(p.playerId)?.effects;
        return sum + Math.max(0, pFx?.defendBonus ?? 0);
      }, 0);
      const oppTalkFx = defendSide === 'home' ? homeTalkFx : awayTalkFx;
      const ownTalkFx = possessionSide === 'home' ? homeTalkFx : awayTalkFx;
      const ownChemPass =
        possessionSide === 'home'
          ? (sim.homeChemistry?.passBonus ?? 0)
          : (sim.awayChemistry?.passBonus ?? 0);
      const ownerPassAttr = owner.attributes?.passing ?? owner.ovr;
      const oppPressBonus =
        Math.min(0.085, oppPressSum * 0.075) +
        (defendClub.tactics.mentality === 'Ofensiva' ? 0.02 : 0) +
        (oppShout === 'PRESS_HIGH' ? 0.045 : 0) +
        defendStyle.sim.turnoverDefenseBonus +
        (oppTalkFx?.pressBonus ?? 0);
      const ownerIndTalk = sim.activeIndividualTalks?.[owner.playerId];
      const ownerIndPassBonus = ownerIndTalk
        ? INDIVIDUAL_HALFTIME_TALK_META[ownerIndTalk].passBonus
        : 0;
      const ballSafetyBonus =
        -(ownerFx?.passBonus ?? 0) * 0.2 -
        (ownerPassAttr - 65) * 0.0025 -
        (ownShout === 'SLOW_TEMPO' ? 0.045 : 0) -
        attackStyle.sim.passSafetyBonus -
        (ownTalkFx?.passBonus ?? 0) -
        ownerIndPassBonus -
        ownChemPass -
        weatherMeta.passMod +
        (ownerFx?.longDistribution ? 0.03 : 0);
      const turnoverChance = clamp(
        (sim.sportType === 'futbol7' ? 0.145 : 0.12) + oppPressBonus + ballSafetyBonus,
        0.04,
        0.33
      );

      // Rare live injury check during physical duels (max 1 active injury alert)
      if (
        sim.sportType === 'futbol7' &&
        !injuryAlert &&
        !owner.injuredOut &&
        owner.fitness < 74 &&
        rng() < 0.008
      ) {
        owner.injuredOut = true;
        owner.fitness = Math.max(25, owner.fitness - 16);
        injuryAlert = { side: owner.side, playerId: owner.playerId, playerName: owner.name };
        lastBanner = `¡ALERTA MÉDICA! ${owner.name} (${attackClub.sigla}) siente un pinchazo y pide cambio desde la banca.`;
        highlights.unshift({
          minute: minuteMark,
          period: sim.period,
          teamId: attackClub.id,
          playerId: owner.playerId,
          playerName: owner.name,
          type: 'INJURY',
          points: 0,
          text: `${owner.name} (${attackClub.sigla}) sufre una molestia física en cancha y baja su rendimiento.`,
        });
      }

      if (rng() < turnoverChance && oppPlayers.length > 0) {
        const oppField = oppPlayers.filter((p) => !isEntityGoalkeeper(sim.sportType, p));
        const weightedPool = oppField.length > 0 ? oppField : oppPlayers;
        const interceptor = weightedPool.reduce((best, cand) => {
          const score = (e: SimEntity) => {
            const eFx = resolvedByPlayer.get(e.playerId)?.effects;
            const defAttr = e.attributes?.defending ?? e.ovr;
            return (
              (e.playerId === presserId ? 24 : 0) +
              Math.max(0, eFx?.defendBonus ?? 0) * 70 +
              defAttr * 0.45 +
              rng() * 18
            );
          };
          return score(cand) > score(best) ? cand : best;
        }, weightedPool[0]);

        // Foul, Yellow/Red card, Direct Free Kick & Regular-time Penalty check in Fútbol 7
        const interceptorIndTalk = sim.activeIndividualTalks?.[interceptor.playerId];
        const interceptorFoulMult = interceptorIndTalk
          ? INDIVIDUAL_HALFTIME_TALK_META[interceptorIndTalk].foulRiskMult
          : 1;
        const foulRoll = sim.sportType === 'futbol7' ? rng() : 1;
        const foulThreshold = clamp(
          (0.11 +
            (oppShout === 'PRESS_HIGH' ? 0.04 : 0) +
            (oppTalkFx?.foulMod ?? 0) +
            (sim.weather === 'LLUVIA' ? 0.03 : 0)) *
            interceptorFoulMult,
          0.015,
          0.26
        );

        if (foulRoll < foulThreshold && !isEntityGoalkeeper(sim.sportType, interceptor)) {
          const inDangerBox =
            (possessionSide === 'home' && owner.x >= 74) ||
            (possessionSide === 'away' && owner.x <= 26);
          const inFreeKickRange =
            (possessionSide === 'home' && owner.x >= 55) ||
            (possessionSide === 'away' && owner.x <= 45);

          // Card check (Yellow, 2nd Yellow = Red, or rare straight Red)
          const cardRoll = rng();
          const cardThreshold = clamp(0.34 * interceptorFoulMult, 0.08, 0.42);
          let cardTag = '';
          if (cardRoll < cardThreshold) {
            const prevYellows = interceptor.yellowCards ?? 0;
            const straightRed = cardRoll < 0.035 && oppPlayers.length > 5;
            if (straightRed || (prevYellows >= 1 && oppPlayers.length > 5)) {
              interceptor.sentOff = true;
              stats[defendSide].redCards += 1;
              if (prevYellows >= 1) stats[defendSide].yellowCards += 1;
              cardTag = prevYellows >= 1 ? ' (Doble Amarilla → ¡ROJA!)' : ' (¡TARJETA ROJA DIRECTA!)';
              highlights.unshift({
                minute: minuteMark,
                period: sim.period,
                teamId: defendClub.id,
                playerId: interceptor.playerId,
                playerName: interceptor.name,
                type: 'RED_CARD',
                points: 0,
                text: `¡EXPULSADO ${interceptor.name} (${defendClub.sigla})! Su equipo queda con ${oppPlayers.length - 1} en cancha.`,
              });
            } else {
              interceptor.yellowCards = prevYellows + 1;
              stats[defendSide].yellowCards += 1;
              cardTag = ' (Tarjeta Amarilla)';
              highlights.unshift({
                minute: minuteMark,
                period: sim.period,
                teamId: defendClub.id,
                playerId: interceptor.playerId,
                playerName: interceptor.name,
                type: 'YELLOW_CARD',
                points: 0,
                text: `Tarjeta amarilla para ${interceptor.name} (${defendClub.sigla}) por infracción táctica.`,
              });
            }
          }

          if (inDangerBox && rng() < 0.32) {
            // Regular-time PENALTY KICK!
            const penTaker =
              sidePlayers.find((p) => p.playerId === attackClub.tactics.penaltyTakerId) ??
              sidePlayers.find((p) => !isEntityGoalkeeper(sim.sportType, p)) ??
              owner;
            const oppGk = oppPlayers.find((p) => isEntityGoalkeeper(sim.sportType, p));
            const penProb = clamp(
              0.74 + ((penTaker.attributes?.shooting ?? penTaker.ovr) - (oppGk?.ovr ?? 64)) * 0.005,
              0.58,
              0.88
            );
            pendingShooterId = penTaker.playerId;
            pendingAssisterId = penTaker.playerId;
            pendingShotSuccess = rng() < penProb;
            pendingShotPoints = 1;
            pendingShotIsSpecial = false;
            ballStartX = possessionSide === 'home' ? 84 : 16;
            ballStartY = 50;
            ballTargetX = possessionSide === 'home' ? (pendingShotSuccess ? 98 : 93) : pendingShotSuccess ? 2 : 7;
            ballTargetY = 44 + rng() * 12;
            ballProgress = 0;
            phase = 'SHOT_FLIGHT';
            phaseTicks = 0;
            lastBanner = `¡PENAL PARA ${attackClub.sigla}!${cardTag} Se acomoda ${penTaker.name} (#${penTaker.dorsal}) desde los 9 metros.`;
            highlights.unshift({
              minute: minuteMark,
              period: sim.period,
              teamId: attackClub.id,
              playerId: penTaker.playerId,
              playerName: penTaker.name,
              type: 'PENALTY_AWARDED',
              points: 0,
              text: `¡Penal para ${attackClub.sigla} tras falta de ${interceptor.name}! Ejecuta ${penTaker.name}.`,
            });
          } else if (inFreeKickRange) {
            // Direct FREE KICK!
            const fkTaker =
              sidePlayers.find((p) => p.playerId === attackClub.tactics.freeKickTakerId) ??
              sidePlayers.find((p) => !isEntityGoalkeeper(sim.sportType, p)) ??
              owner;
            const oppGk = oppPlayers.find((p) => isEntityGoalkeeper(sim.sportType, p));
            const fkProb = clamp(
              0.28 + ((fkTaker.attributes?.shooting ?? fkTaker.ovr) - (oppGk?.ovr ?? 64)) * 0.006 + weatherMeta.shotMod,
              0.14,
              0.52
            );
            pendingShooterId = fkTaker.playerId;
            pendingAssisterId = fkTaker.playerId;
            pendingShotSuccess = rng() < fkProb;
            pendingShotPoints = 1;
            pendingShotIsSpecial = false;
            ballStartX = owner.x;
            ballStartY = owner.y;
            ballTargetX = possessionSide === 'home' ? (pendingShotSuccess ? 98 : 93) : pendingShotSuccess ? 2 : 7;
            ballTargetY = 42 + rng() * 16;
            ballProgress = 0;
            phase = 'SHOT_FLIGHT';
            phaseTicks = 0;
            lastBanner = `¡Tiro libre peligroso para ${attackClub.sigla}!${cardTag} Le pega ${fkTaker.name} (#${fkTaker.dorsal}).`;
          } else {
            lastBanner = `Falta táctica de ${interceptor.name} (${defendClub.sigla})${cardTag}. Balón detenido para ${attackClub.sigla}.`;
            phaseTicks = 0;
          }
        } else {
          // Clean interception!
          stats[defendSide].interceptions += 1;
          const isOppHalf = defendSide === 'home' ? ballX >= 50 : ballX <= 50;
          if (sim.sportType === 'futbol7' && isOppHalf) {
            stats[defendSide].highRecoveries = (stats[defendSide].highRecoveries ?? 0) + 1;
          }
          const interFx = resolvedByPlayer.get(interceptor.playerId)?.effects;
          interceptor.rating = Math.min(10, Number((interceptor.rating + 0.14).toFixed(1)));
          possessionSide = defendSide;
          ballOwnerId = interceptor.playerId;
          ballStartX = ballX;
          ballStartY = ballY;
          ballTargetX = interceptor.x;
          ballTargetY = interceptor.y;
          ballProgress = 0.5;
          phaseTicks = 0;
          lastBanner =
            (interFx?.defenseXShift ?? 0) >= 10
              ? `¡Presión alta! ${interceptor.name} (${defendClub.sigla}) roba en salida rival.`
              : `Recupera ${interceptor.name} (${defendClub.sigla}) cortando la línea de pase.`;
        }
      } else {
        // Pick a smart tactical passing target based on role, play style & shot context
        const teammates = sidePlayers.filter((p) => p.playerId !== owner.playerId);
        let candidatePool = teammates;
        const attackBuildUp = getBuildUpStyleMeta(attackClub.tactics.buildUpStyle);
        const preferLongBall =
          Boolean(ownerFx?.longDistribution) ||
          (sim.sportType === 'futbol7' &&
            rng() < Math.max(attackStyle.sim.longBallBias, attackBuildUp.sim.longBallBias));

        // NEVER allow a striker in a clear 1v1 / deep box position to recycle backward!
        if (sim.sportType === 'futbol7' && f7ShotCtx.forbidBackwardPass) {
          const squareOrAhead = teammates.filter((p) =>
            possessionSide === 'home' ? p.x >= owner.x - 1 : p.x <= owner.x + 1
          );
          if (squareOrAhead.length === 0) {
            // Force immediate shot toward goal instead of a nonsensical back-pass!
            const oppGk = oppPlayers.find((p) => isEntityGoalkeeper(sim.sportType, p));
            const finishProb = clamp(
              0.46 +
                ((owner.attributes?.shooting ?? owner.ovr) - (oppGk?.attributes?.defending ?? oppGk?.ovr ?? 64)) * 0.008 +
                weatherMeta.shotMod,
              0.25,
              0.84
            );
            const willScore = rng() < finishProb;
            pendingShooterId = owner.playerId;
            pendingAssisterId = owner.playerId;
            pendingShotSuccess = willScore;
            pendingShotIsSpecial = false;
            pendingShotPoints = 1;
            ballStartX = owner.x;
            ballStartY = owner.y;
            ballTargetX = possessionSide === 'home' ? (willScore ? 98 : 93) : willScore ? 2 : 7;
            ballTargetY = willScore ? 43 + rng() * 14 : 36 + rng() * 28;
            ballProgress = 0;
            phase = 'SHOT_FLIGHT';
            phaseTicks = 0;
            lastBanner = `¡Mano a mano! ${owner.name} (#${owner.dorsal}) define ante el portero de ${defendClub.sigla}.`;
            candidatePool = [];
          } else {
            candidatePool = squareOrAhead;
          }
        } else if (preferLongBall) {
          const longTargets = teammates.filter(
            (p) =>
              p.slotRoleGroup === 'FWD' ||
              p.position === 'DEL' ||
              (resolvedByPlayer.get(p.playerId)?.effects.attackXShift ?? 0) >= 12
          );
          if (longTargets.length > 0) candidatePool = longTargets;
        } else {
          // Prioritize forward or square passing lanes before considering any backward recycle
          const forwardMates = teammates.filter((p) =>
            possessionSide === 'home' ? p.x >= owner.x - 2 : p.x <= owner.x + 2
          );
          if (forwardMates.length > 0) candidatePool = forwardMates;
        }

        const receiver =
          candidatePool.length > 0
            ? candidatePool.reduce((best, cand) => {
                const score = (e: SimEntity) => {
                  const eFx = resolvedByPlayer.get(e.playerId)?.effects;
                  if (sim.sportType === 'futbol7') {
                    return (
                      scoreF7PassCandidate({
                        possessionSide,
                        ownerX: owner.x,
                        ownerY: owner.y,
                        ownerIsGk,
                        ownerDropToLink: Boolean(ownerFx?.dropToLink),
                        preferLongBall,
                        isTransition: isCounterTransition,
                        backpassPenalty: attackBuildUp.sim.backpassPenalty,
                        candidate: {
                          x: e.x,
                          y: e.y,
                          ovr: e.ovr,
                          isGk: isEntityGoalkeeper(sim.sportType, e),
                          roleGroup: e.slotRoleGroup,
                          attackXShift: eFx?.attackXShift ?? 0,
                          passBonus: eFx?.passBonus ?? 0,
                          dropToLink: Boolean(eFx?.dropToLink),
                          focus: e.focus,
                        },
                      }) +
                      rng() * 16
                    );
                  }
                  return e.ovr * 0.45 + rng() * 22;
                };
                return score(cand) > score(best) ? cand : best;
              }, candidatePool[0])
            : undefined;

        if (receiver) {
          pendingReceiverId = receiver.playerId;
          ballStartX = owner.x;
          ballStartY = owner.y;
          ballTargetX = receiver.x;
          ballTargetY = receiver.y;
          ballProgress = 0;
          phase = 'PASS_FLIGHT';
          phaseTicks = 0;
          const isVerticalBreak =
            sim.sportType === 'futbol7' &&
            (possessionSide === 'home' ? receiver.x - owner.x >= 12 : owner.x - receiver.x >= 12);
          if (isVerticalBreak) {
            stats[possessionSide].progressivePasses =
              (stats[possessionSide].progressivePasses ?? 0) + 1;
            const targetInFinalThird =
              possessionSide === 'home' ? receiver.x >= 66 : receiver.x <= 34;
            if (targetInFinalThird && stats[possessionSide].dangerZones) {
              const dz = stats[possessionSide].dangerZones!;
              if (receiver.y < 36) dz.left += 1;
              else if (receiver.y > 64) dz.right += 1;
              else dz.center += 1;
              if (possessionSide === 'home' ? receiver.x >= 78 : receiver.x <= 22) {
                dz.box += 1;
              }
            }
          }
          lastBanner = preferLongBall
            ? `Lanzamiento largo de ${owner.name.split(' ')[0]} buscando a ${receiver.name.split(' ')[0]} (${attackClub.sigla}).`
            : isCounterTransition && isVerticalBreak
              ? `¡Transición rápida! ${owner.name.split(' ')[0]} filtra vertical a ${receiver.name.split(' ')[0]} (${attackClub.sigla}).`
              : ownerIsGk
                ? `Salida limpia del arquero líbero ${owner.name.split(' ')[0]} hacia ${receiver.name.split(' ')[0]}.`
                : ownerFx?.dropToLink
                  ? `Pivoteo y tercer hombre de ${owner.name.split(' ')[0]} hacia ${receiver.name.split(' ')[0]} (${attackClub.sigla}).`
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
    highlights: highlights.slice(0, 35),
    lastBanner,
    tickCount,
    stats,
    possessionTicks,
    activeShout,
    injuryAlert,
  };
}

const PENALTY_DIRECTIONS: PenaltyDirection[] = ['LEFT', 'CENTER', 'RIGHT'];

export function createPenaltyShootoutState(
  entities: SimEntity[]
): LivePenaltyShootoutState {
  const buildSide = (side: 'home' | 'away') => {
    const sideList = entities.filter((e) => e.side === side);
    const keeper =
      sideList.find((e) => e.slotIndex === 0 || e.slotRoleGroup === 'GK') ??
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

export function applyHalftimeTalk(
  sim: LiveMatchSimState,
  userSide: 'home' | 'away',
  talkType: HalftimeTalkType
): LiveMatchSimState {
  if (sim.status !== 'PERIOD_BREAK' || sim.halftimeTalkUsed) return sim;

  const meta = HALFTIME_TALK_META[talkType] ?? HALFTIME_TALK_META.MOTIVATE;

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
      const isDef =
        e.position === 'POR' ||
        e.position === 'DEF' ||
        e.position === 'LIBERO' ||
        e.position === 'PIVOT';
      return {
        ...e,
        fitness: Math.min(100, e.fitness + 11),
        rating: Math.min(10, Number((e.rating + (isDef ? 0.35 : 0.15)).toFixed(1))),
      };
    }
    if (talkType === 'ADJUST_MARKS') {
      const isDefOrMid =
        e.position === 'POR' ||
        e.position === 'DEF' ||
        e.position === 'MED' ||
        e.position === 'LIBERO' ||
        e.position === 'CENTRAL' ||
        e.position === 'PIVOT';
      return {
        ...e,
        fitness: Math.min(100, e.fitness + 6),
        rating: Math.min(10, Number((e.rating + (isDefOrMid ? 0.35 : 0.15)).toFixed(1))),
      };
    }
    // PRESS
    const isAtt =
      e.position === 'DEL' ||
      e.position === 'MED' ||
      e.position === 'OPUESTO' ||
      e.position === 'BASE' ||
      e.position === 'ALERO';
    return {
      ...e,
      fitness: Math.max(35, e.fitness - 3),
      rating: Math.min(10, Number((e.rating + (isAtt ? 0.4 : 0.1)).toFixed(1))),
    };
  });

  const bannerMap: Record<HalftimeTalkType, string> = {
    MOTIVATE:
      'Charla de camarín: el equipo sale encendido (+moral, +precisión de remate y energía renovada).',
    CALM: 'Charla de camarín: calma y control (+11 físico, pases más seguros y menos desgaste).',
    PRESS:
      'Charla de camarín: presión alta total (+robos y empuje arriba, con mayor exigencia física y riesgo de amarillas).',
    ADJUST_MARKS:
      'Charla de camarín: marcas ajustadas (coberturas cerradas para neutralizar a la figura rival).',
  };

  const talkHighlight: DtMatchHighlight = {
    minute: Math.max(1, Math.round(sim.period * sim.periodDurationSeconds * 0.45)),
    period: sim.period,
    teamId: userSide,
    type: 'TALK',
    points: 0,
    text: `Charla de entretiempo (${meta.label}): ${meta.impactTags.join(' · ')}.`,
  };

  const prevEffects = sim.activeHalftimeEffect ?? { home: null, away: null };
  return {
    ...sim,
    entities: updatedEntities,
    possessionSide: talkType === 'PRESS' ? userSide : sim.possessionSide,
    halftimeTalkUsed: true,
    activeHalftimeEffect: {
      ...prevEffects,
      [userSide]: meta,
    },
    highlights: [talkHighlight, ...sim.highlights].slice(0, 35),
    lastBanner: bannerMap[talkType],
  };
}

export function applyIndividualHalftimeTalk(
  sim: LiveMatchSimState,
  userSide: 'home' | 'away',
  playerId: string,
  talkType: IndividualHalftimeTalkType
): LiveMatchSimState {
  if (sim.status !== 'PERIOD_BREAK') return sim;
  const usedInBreak = sim.individualTalksUsedInBreak ?? [];
  if (usedInBreak.length >= 2 || usedInBreak.includes(playerId)) return sim;

  const target = sim.entities.find(
    (e) => e.playerId === playerId && e.side === userSide && !e.sentOff && !e.injuredOut
  );
  if (!target) return sim;

  const meta = INDIVIDUAL_HALFTIME_TALK_META[talkType] ?? INDIVIDUAL_HALFTIME_TALK_META.BACK_CONFIDENCE;
  const updatedEntities = sim.entities.map((e) =>
    e.playerId === playerId
      ? {
          ...e,
          fitness: Math.max(35, Math.min(100, e.fitness + meta.fitnessDelta)),
          rating: Math.min(10, Number((e.rating + meta.ratingDelta).toFixed(1))),
        }
      : e
  );

  const talkHighlight: DtMatchHighlight = {
    minute: Math.max(1, Math.round(sim.period * sim.periodDurationSeconds * 0.45)),
    period: sim.period,
    teamId: userSide,
    playerId: target.playerId,
    playerName: target.name,
    type: 'TALK',
    points: 0,
    text: `Charla 1 a 1 con ${target.name} (${meta.shortLabel}): ${meta.impactTags.join(' · ')}.`,
  };

  return {
    ...sim,
    entities: updatedEntities,
    activeIndividualTalks: {
      ...(sim.activeIndividualTalks ?? {}),
      [playerId]: talkType,
    },
    individualTalksUsedInBreak: [...usedInBreak, playerId],
    highlights: [talkHighlight, ...sim.highlights].slice(0, 35),
    lastBanner: `Charla individual con ${target.name}: "${meta.label}" (${meta.impactTags.join(' · ')}).`,
  };
}

export function resumeNextPeriod(sim: LiveMatchSimState): LiveMatchSimState {
  if (sim.status !== 'PERIOD_BREAK') return sim;
  const nextPeriod = sim.period + 1;
  const nextSide: 'home' | 'away' = nextPeriod % 2 === 0 ? 'away' : 'home';
  const starter =
    sim.entities.find((e) => e.side === nextSide && !isEntityGoalkeeper(sim.sportType, e)) ??
    sim.entities[0];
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
    individualTalksUsedInBreak: [],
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
