import type { SportType } from '../../types/tournament';
import type {
  DtBuildUpStyleId,
  DtDefensiveApproachId,
  DtPlayerFocusId,
} from './types';

export type SlotRoleGroup = 'GK' | 'DEF' | 'MID' | 'FWD';
export type InstructionCategory = 'PORTERO' | 'DEFENSA' | 'MEDIOCAMPO' | 'ATAQUE' | 'GENERAL';
export type TacticalPitchPhase = 'with_ball' | 'without_ball' | 'balanced';

export interface FormationSlotCoordinate {
  /** Normalized pitch coordinate on a 0..100 vertical pitch (for tactics board & modal). */
  x: number;
  y: number;
  /** Phase-specific vertical coordinates (Con balón / Sin balón) for perspective board & sim. */
  inPosX?: number;
  inPosY?: number;
  outPosX?: number;
  outPosY?: number;
  /** Short classic positional code displayed at the bottom of shield cards (POR, DFC, LI, LD, MCD, MC, MCO, EXT, DEL). */
  shortPos?: string;
  /** Alias for vertical tactics board X/Y (0..100). */
  pitchX?: number;
  pitchY?: number;
  /** Horizontal 2D match simulation X/Y (0..100, home defends left, attacks right). */
  simX?: number;
  simY?: number;
  /** Expected tactical role label shown on the pitch slot. */
  label: string;
  /** Canonical position group for matching & OVR/stat role checks. */
  roleGroup: SlotRoleGroup;
}

export interface F7FormationProfile {
  id: string;
  label: string;
  archetype: string;
  summary: string;
  strengths: string;
  defaultBuildUp: DtBuildUpStyleId;
  defaultDefense: DtDefensiveApproachId;
}

export interface DtBuildUpStyleMeta {
  id: DtBuildUpStyleId;
  label: string;
  shortLabel: string;
  description: string;
  sim: {
    passIntervalBias: number;
    longBallBias: number;
    widthBias: number;
    gkSweeperPush: number;
    forwardUrgency: number;
    backpassPenalty: number;
  };
}

export interface DtDefensiveApproachMeta {
  id: DtDefensiveApproachId;
  label: string;
  shortLabel: string;
  description: string;
  sim: {
    lineShift: number;
    pressHeightShift: number;
    pressTriggerDistance: number;
    compactnessY: number;
    recoveryBonus: number;
    staminaCost: number;
    counterPressTicks: number;
  };
}

export interface DtPlayerFocusMeta {
  id: DtPlayerFocusId;
  label: string;
  shortLabel: string;
  description: string;
  attackXShift: number;
  defenseXShift: number;
  roamY: number;
  shotMod: number;
  passMod: number;
  defendMod: number;
}

export const BUILD_UP_STYLES: DtBuildUpStyleMeta[] = [
  {
    id: 'SHORT_PASSING',
    label: 'Salida en corto',
    shortLabel: 'CORTO',
    description:
      'El arquero líbero se suma como tercer hombre y el equipo progresa con triángulos cortos, apoyos escalonados y paredes sin regalar la pelota.',
    sim: {
      passIntervalBias: -0.5,
      longBallBias: 0.04,
      widthBias: 2,
      gkSweeperPush: 11,
      forwardUrgency: 0.96,
      backpassPenalty: 0.35,
    },
  },
  {
    id: 'BALANCED',
    label: 'Equilibrado',
    shortLabel: 'EQUILIBRADO',
    description:
      'Tus futbolistas alternarán desmarques hacia delante con salida en corto. La transición a posesión será constante, vertical cuando haya hueco y ordenada sin apuros.',
    sim: {
      passIntervalBias: 0,
      longBallBias: 0.14,
      widthBias: 3,
      gkSweeperPush: 6,
      forwardUrgency: 1.08,
      backpassPenalty: 0.55,
    },
  },
  {
    id: 'COUNTER_VERTICAL',
    label: 'Transición rápida',
    shortLabel: 'CONTRAGOLPE',
    description:
      'Apenas se recupera el balón, los delanteros y extremos atacan el espacio en velocidad. Se prioriza el primer pase vertical evitando pases atrás innecesarios.',
    sim: {
      passIntervalBias: -0.7,
      longBallBias: 0.34,
      widthBias: 4,
      gkSweeperPush: 4,
      forwardUrgency: 1.32,
      backpassPenalty: 0.9,
    },
  },
  {
    id: 'DIRECT_LONG',
    label: 'Juego directo',
    shortLabel: 'DIRECTO',
    description:
      'Salta la presión rival con envíos largos precisos hacia el pivote o la doble punta, ganando segundas jugadas cerca del área contraria.',
    sim: {
      passIntervalBias: -0.4,
      longBallBias: 0.44,
      widthBias: -2,
      gkSweeperPush: 3,
      forwardUrgency: 1.24,
      backpassPenalty: 0.8,
    },
  },
  {
    id: 'WIDE_OVERLOAD',
    label: 'Por bandas',
    shortLabel: 'BANDAS',
    description:
      'Carrileros y extremos estiran el campo para fijar al bloque rival, habilitando diagonales interiores del lado opuesto y centros rasos al segundo palo.',
    sim: {
      passIntervalBias: -0.2,
      longBallBias: 0.18,
      widthBias: 12,
      gkSweeperPush: 7,
      forwardUrgency: 1.12,
      backpassPenalty: 0.6,
    },
  },
];

export const DEFENSIVE_APPROACHES: DtDefensiveApproachMeta[] = [
  {
    id: 'HIGH_BLOCK',
    label: 'Bloque alto (Presión)',
    shortLabel: 'ALTO',
    description:
      'El delantero salta sobre el central y los volantes cortan líneas interiores ante cada control pesado o pase atrás rival.',
    sim: {
      lineShift: 9,
      pressHeightShift: 13,
      pressTriggerDistance: 28,
      compactnessY: 0.25,
      recoveryBonus: 0.048,
      staminaCost: 1.18,
      counterPressTicks: 4,
    },
  },
  {
    id: 'MID_BLOCK',
    label: 'Bloque medio',
    shortLabel: 'MEDIO',
    description:
      'Espera compacto en mitad de cancha cerrando el carril central y orienta al rival hacia la banda para robar con superioridad numérica.',
    sim: {
      lineShift: 0,
      pressHeightShift: 2,
      pressTriggerDistance: 21,
      compactnessY: 0.48,
      recoveryBonus: 0.028,
      staminaCost: 1.0,
      counterPressTicks: 2,
    },
  },
  {
    id: 'LOW_BLOCK',
    label: 'Repliegue intensivo',
    shortLabel: 'BAJO',
    description:
      'Cierra líneas cerca del área propia, protege el eje central y obliga al rival a probar remates incómodos desde media distancia.',
    sim: {
      lineShift: -9,
      pressHeightShift: -10,
      pressTriggerDistance: 15,
      compactnessY: 0.62,
      recoveryBonus: 0.036,
      staminaCost: 0.88,
      counterPressTicks: 1,
    },
  },
  {
    id: 'COUNTER_PRESS',
    label: 'Presión tras pérdida',
    shortLabel: 'AGRESIVO',
    description:
      'Durante los primeros segundos tras perder la pelota, el jugador más cercano acosa y el segundo cierra la sombra de pase para frenar la contra.',
    sim: {
      lineShift: 6,
      pressHeightShift: 10,
      pressTriggerDistance: 25,
      compactnessY: 0.36,
      recoveryBonus: 0.056,
      staminaCost: 1.24,
      counterPressTicks: 6,
    },
  },
];

export const PLAYER_FOCUS_OPTIONS: DtPlayerFocusMeta[] = [
  {
    id: 'EQUILIBRADO',
    label: 'Equilibrado',
    shortLabel: 'Equilibrado',
    description: 'Alterna apoyos ofensivos y coberturas según el desarrollo del juego.',
    attackXShift: 0,
    defenseXShift: 0,
    roamY: 0,
    shotMod: 0,
    passMod: 0,
    defendMod: 0,
  },
  {
    id: 'OFENSIVO',
    label: 'Ofensivo',
    shortLabel: 'Ofensivo',
    description: 'Prioriza desmarques profundos, rupturas al área y remates rápidos.',
    attackXShift: 8,
    defenseXShift: 3,
    roamY: 2,
    shotMod: 0.1,
    passMod: -0.02,
    defendMod: -0.06,
  },
  {
    id: 'DEFENSIVO',
    label: 'Defensivo',
    shortLabel: 'Defensivo',
    description: 'Cuida la espalda de sus compañeros y prioriza interceptar y cubrir zonas.',
    attackXShift: -6,
    defenseXShift: -5,
    roamY: -3,
    shotMod: -0.05,
    passMod: 0.04,
    defendMod: 0.12,
  },
  {
    id: 'APOYO',
    label: 'Apoyo',
    shortLabel: 'Apoyo',
    description: 'Se ofrece como tercer hombre en corto para sostener triángulos y paredes.',
    attackXShift: -2,
    defenseXShift: 1,
    roamY: 0,
    shotMod: -0.02,
    passMod: 0.1,
    defendMod: 0.03,
  },
  {
    id: 'MOVIMIENTO_LIBRE',
    label: 'Movimiento libre',
    shortLabel: 'Mov. libre',
    description: 'Rota posiciones, cambia de banda con el delantero y busca espacios vacíos.',
    attackXShift: 5,
    defenseXShift: 2,
    roamY: 8,
    shotMod: 0.05,
    passMod: 0.07,
    defendMod: -0.02,
  },
];

export const F7_FORMATION_PROFILES: Record<string, F7FormationProfile> = {
  '1-2-3-1': {
    id: '1-2-3-1',
    label: '1-2-3-1 Equilibrada',
    archetype: 'Estándar de F7',
    summary: 'Dos centrales, línea media de tres y un punta móvil que habilita triángulos en toda la cancha.',
    strengths: 'Amplitud, balance y coberturas simples',
    defaultBuildUp: 'BALANCED',
    defaultDefense: 'MID_BLOCK',
  },
  '1-3-2-1': {
    id: '1-3-2-1',
    label: '1-3-2-1 Pirámide',
    archetype: 'Control y cobertura',
    summary: 'Cierre líbero respaldado por dos laterales que se proyectan mientras dos volantes controlan el eje.',
    strengths: 'Sólida ante dos puntas y balones largos',
    defaultBuildUp: 'SHORT_PASSING',
    defaultDefense: 'LOW_BLOCK',
  },
  '1-2-2-2': {
    id: '1-2-2-2',
    label: '1-2-2-2 Vertical',
    archetype: 'Ofensiva directa',
    summary: 'Doble punta fija a ambos centrales rivales con dos volantes de ida y vuelta constante.',
    strengths: 'Presencia en el área y presión alta',
    defaultBuildUp: 'COUNTER_VERTICAL',
    defaultDefense: 'HIGH_BLOCK',
  },
  '1-3-1-2': {
    id: '1-3-1-2',
    label: '1-3-1-2 Contraataque',
    archetype: 'Transición rápida',
    summary: 'Bloque de tres firme, un pivote distribuidor y dos delanteros lanzados al espacio.',
    strengths: 'Salidas veloces tras robo en campo propio',
    defaultBuildUp: 'DIRECT_LONG',
    defaultDefense: 'LOW_BLOCK',
  },
  '1-2-1-2-1': {
    id: '1-2-1-2-1',
    label: '1-2-1-2-1 Rombo',
    archetype: 'Dominio interior',
    summary: 'Pivote posicional, dos interiores creativos y un punta para superioridad en el carril central.',
    strengths: 'Triangulaciones cortas y tercer hombre',
    defaultBuildUp: 'SHORT_PASSING',
    defaultDefense: 'COUNTER_PRESS',
  },
  '1-3-3': {
    id: '1-3-3',
    label: '1-3-3 Abierta',
    archetype: 'Amplitud total',
    summary: 'Tres defensores sostienen atrás mientras dos extremos abiertos y un 9 atacan todo el frente.',
    strengths: 'Desbordes por fuera y transiciones directas',
    defaultBuildUp: 'WIDE_OVERLOAD',
    defaultDefense: 'MID_BLOCK',
  },
  '1-1-3-1': {
    id: '1-1-3-1',
    label: '1-1-3-1 Líbero',
    archetype: 'Posesión moderna',
    summary: 'Un cierre líbero junto al arquero líbero construyen desde el fondo liberando tres volantes ofensivos.',
    strengths: 'Salida limpia y presión tras pérdida',
    defaultBuildUp: 'SHORT_PASSING',
    defaultDefense: 'COUNTER_PRESS',
  },
};

export function getBuildUpStyleMeta(id?: DtBuildUpStyleId | null): DtBuildUpStyleMeta {
  return BUILD_UP_STYLES.find((b) => b.id === id) ?? BUILD_UP_STYLES[1];
}

export function getDefensiveApproachMeta(id?: DtDefensiveApproachId | null): DtDefensiveApproachMeta {
  return DEFENSIVE_APPROACHES.find((d) => d.id === id) ?? DEFENSIVE_APPROACHES[1];
}

export function getPlayerFocusMeta(id?: DtPlayerFocusId | null): DtPlayerFocusMeta {
  return PLAYER_FOCUS_OPTIONS.find((f) => f.id === id) ?? PLAYER_FOCUS_OPTIONS[0];
}

export function getFormationMeta(formation: string): F7FormationProfile {
  return F7_FORMATION_PROFILES[formation] ?? F7_FORMATION_PROFILES['1-2-3-1'];
}

export function getDefaultFocusForSlot(roleGroup?: SlotRoleGroup, slotLabel?: string): DtPlayerFocusId {
  const lbl = (slotLabel ?? '').toUpperCase();
  if (roleGroup === 'GK') return 'EQUILIBRADO';
  if (roleGroup === 'DEF') {
    if (lbl.includes('LAT')) return 'EQUILIBRADO';
    return 'DEFENSIVO';
  }
  if (roleGroup === 'MID') {
    if (lbl.includes('PIVOTE')) return 'APOYO';
    if (lbl.includes('EXT')) return 'OFENSIVO';
    if (lbl.includes('MCO') || lbl.includes('ENG')) return 'MOVIMIENTO_LIBRE';
    return 'EQUILIBRADO';
  }
  return 'OFENSIVO';
}

export interface PlayerInstructionOption {
  id: string;
  label: string;
  shortLabel: string;
  category: InstructionCategory;
  description: string;
  /** Gameplay modifiers directly consumed by matchSimEngine.ts */
  effects: {
    /** Shift along attacking direction in 0..100 field units (+ pushes forward, - holds deeper) */
    attackXShift: number;
    /** Shift along defending direction (+ pushes higher to press, - sits deeper in block) */
    defenseXShift: number;
    /** Lateral width push (+ widens toward touchline, - tucks centrally) */
    widthBias: number;
    /** Multiplier on shot probability & finishing accuracy */
    shotBonus: number;
    /** Multiplier on progressive/key pass accuracy & assist priority */
    passBonus: number;
    /** Multiplier on interception / tackle / pressing recovery chance */
    defendBonus: number;
    /** Multiplier on goalkeeper save probability (for GK instructions) */
    saveBonus: number;
    /** Multiplier on stamina/fitness drain (1.0 = normal, >1 = higher effort) */
    staminaCost: number;
    /** When true, defender shadows the opponent's highest-OVR attacker */
    manMarkStar?: boolean;
    /** When true, forward/mid drops to link play & trigger wall passes */
    dropToLink?: boolean;
    /** When true, player distributes long directly to attackers/opposite flank */
    longDistribution?: boolean;
    /** When true, defender holds defensive line and does not cross past midfield */
    holdLine?: boolean;
    /** When true, wide player cuts/tucks inside during possession */
    invertInside?: boolean;
    /** When true, attacker stays high near halfway line for rapid counter-attacks */
    stayForwardCounter?: boolean;
    /** When true, goalkeeper pushes out aggressively as an extra field player in possession */
    joinAttack?: boolean;
  };
}

export const FORMATION_SLOTS: Record<string, FormationSlotCoordinate[]> = {
  // Fútbol 7 (7 starters) — 7 real F7 shapes with distinct Con balón (inPos) & Sin balón (outPos) geometry
  '1-2-3-1': [
    { x: 50, y: 88, inPosX: 50, inPosY: 80, outPosX: 50, outPosY: 89, label: 'POR', shortPos: 'POR', roleGroup: 'GK' },
    { x: 32, y: 71, inPosX: 25, inPosY: 70, outPosX: 35, outPosY: 75, label: 'DEF I', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 68, y: 71, inPosX: 75, inPosY: 70, outPosX: 65, outPosY: 75, label: 'DEF D', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 18, y: 45, inPosX: 14, inPosY: 34, outPosX: 22, outPosY: 54, label: 'EXT I', shortPos: 'MI', roleGroup: 'MID' },
    { x: 50, y: 49, inPosX: 50, inPosY: 52, outPosX: 50, outPosY: 58, label: 'PIVOTE', shortPos: 'MCD', roleGroup: 'MID' },
    { x: 82, y: 45, inPosX: 86, inPosY: 34, outPosX: 78, outPosY: 54, label: 'EXT D', shortPos: 'MD', roleGroup: 'MID' },
    { x: 50, y: 18, inPosX: 50, inPosY: 16, outPosX: 50, outPosY: 32, label: 'DEL', shortPos: 'DC', roleGroup: 'FWD' },
  ],
  '1-3-2-1': [
    { x: 50, y: 88, inPosX: 50, inPosY: 81, outPosX: 50, outPosY: 89, label: 'POR', shortPos: 'POR', roleGroup: 'GK' },
    { x: 20, y: 67, inPosX: 14, inPosY: 50, outPosX: 24, outPosY: 73, label: 'LAT I', shortPos: 'LI', roleGroup: 'DEF' },
    { x: 50, y: 73, inPosX: 50, inPosY: 71, outPosX: 50, outPosY: 76, label: 'CIERRE', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 80, y: 67, inPosX: 86, inPosY: 50, outPosX: 76, outPosY: 73, label: 'LAT D', shortPos: 'LD', roleGroup: 'DEF' },
    { x: 34, y: 43, inPosX: 33, inPosY: 34, outPosX: 38, outPosY: 55, label: 'VOL I', shortPos: 'MC', roleGroup: 'MID' },
    { x: 66, y: 43, inPosX: 67, inPosY: 34, outPosX: 62, outPosY: 55, label: 'VOL D', shortPos: 'MC', roleGroup: 'MID' },
    { x: 50, y: 18, inPosX: 50, inPosY: 16, outPosX: 50, outPosY: 33, label: '9 REF', shortPos: 'DC', roleGroup: 'FWD' },
  ],
  '1-2-2-2': [
    { x: 50, y: 88, inPosX: 50, inPosY: 82, outPosX: 50, outPosY: 89, label: 'POR', shortPos: 'POR', roleGroup: 'GK' },
    { x: 30, y: 69, inPosX: 26, inPosY: 66, outPosX: 34, outPosY: 74, label: 'DEF I', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 70, y: 69, inPosX: 74, inPosY: 66, outPosX: 66, outPosY: 74, label: 'DEF D', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 26, y: 45, inPosX: 20, inPosY: 39, outPosX: 30, outPosY: 55, label: 'MED I', shortPos: 'MC', roleGroup: 'MID' },
    { x: 74, y: 45, inPosX: 80, inPosY: 39, outPosX: 70, outPosY: 55, label: 'MED D', shortPos: 'MC', roleGroup: 'MID' },
    { x: 34, y: 20, inPosX: 30, inPosY: 16, outPosX: 36, outPosY: 31, label: 'DEL I', shortPos: 'DC', roleGroup: 'FWD' },
    { x: 66, y: 20, inPosX: 70, inPosY: 16, outPosX: 64, outPosY: 31, label: 'DEL D', shortPos: 'DC', roleGroup: 'FWD' },
  ],
  '1-3-1-2': [
    { x: 50, y: 88, inPosX: 50, inPosY: 83, outPosX: 50, outPosY: 89, label: 'POR', shortPos: 'POR', roleGroup: 'GK' },
    { x: 20, y: 68, inPosX: 16, inPosY: 56, outPosX: 24, outPosY: 75, label: 'LAT I', shortPos: 'LI', roleGroup: 'DEF' },
    { x: 50, y: 73, inPosX: 50, inPosY: 72, outPosX: 50, outPosY: 77, label: 'CIERRE', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 80, y: 68, inPosX: 84, inPosY: 56, outPosX: 76, outPosY: 75, label: 'LAT D', shortPos: 'LD', roleGroup: 'DEF' },
    { x: 50, y: 46, inPosX: 50, inPosY: 42, outPosX: 50, outPosY: 57, label: 'PIVOTE', shortPos: 'MCD', roleGroup: 'MID' },
    { x: 33, y: 20, inPosX: 28, inPosY: 17, outPosX: 36, outPosY: 35, label: 'DEL I', shortPos: 'DC', roleGroup: 'FWD' },
    { x: 67, y: 20, inPosX: 72, inPosY: 17, outPosX: 64, outPosY: 35, label: 'DEL D', shortPos: 'DC', roleGroup: 'FWD' },
  ],
  '1-2-1-2-1': [
    { x: 50, y: 88, inPosX: 50, inPosY: 80, outPosX: 50, outPosY: 89, label: 'POR', shortPos: 'POR', roleGroup: 'GK' },
    { x: 31, y: 71, inPosX: 25, inPosY: 69, outPosX: 35, outPosY: 75, label: 'DEF I', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 69, y: 71, inPosX: 75, inPosY: 69, outPosX: 65, outPosY: 75, label: 'DEF D', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 50, y: 55, inPosX: 50, inPosY: 55, outPosX: 50, outPosY: 61, label: 'PIVOTE', shortPos: 'MCD', roleGroup: 'MID' },
    { x: 26, y: 38, inPosX: 21, inPosY: 31, outPosX: 31, outPosY: 49, label: 'INT I', shortPos: 'MCO', roleGroup: 'MID' },
    { x: 74, y: 38, inPosX: 79, inPosY: 31, outPosX: 69, outPosY: 49, label: 'INT D', shortPos: 'MCO', roleGroup: 'MID' },
    { x: 50, y: 18, inPosX: 50, inPosY: 15, outPosX: 50, outPosY: 31, label: 'DEL', shortPos: 'DC', roleGroup: 'FWD' },
  ],
  '1-3-3': [
    { x: 50, y: 88, inPosX: 50, inPosY: 82, outPosX: 50, outPosY: 89, label: 'POR', shortPos: 'POR', roleGroup: 'GK' },
    { x: 20, y: 67, inPosX: 18, inPosY: 61, outPosX: 24, outPosY: 73, label: 'LAT I', shortPos: 'LI', roleGroup: 'DEF' },
    { x: 50, y: 72, inPosX: 50, inPosY: 69, outPosX: 50, outPosY: 76, label: 'CIERRE', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 80, y: 67, inPosX: 82, inPosY: 61, outPosX: 76, outPosY: 73, label: 'LAT D', shortPos: 'LD', roleGroup: 'DEF' },
    { x: 18, y: 30, inPosX: 13, inPosY: 22, outPosX: 22, outPosY: 48, label: 'EXT I', shortPos: 'EI', roleGroup: 'FWD' },
    { x: 50, y: 20, inPosX: 50, inPosY: 15, outPosX: 50, outPosY: 33, label: '9 REF', shortPos: 'DC', roleGroup: 'FWD' },
    { x: 82, y: 30, inPosX: 87, inPosY: 22, outPosX: 78, outPosY: 48, label: 'EXT D', shortPos: 'ED', roleGroup: 'FWD' },
  ],
  '1-1-3-1': [
    { x: 50, y: 88, inPosX: 38, inPosY: 79, outPosX: 50, outPosY: 89, label: 'POR LÍB', shortPos: 'POR', roleGroup: 'GK' },
    { x: 50, y: 70, inPosX: 62, inPosY: 72, outPosX: 50, outPosY: 75, label: 'CIERRE', shortPos: 'DFC', roleGroup: 'DEF' },
    { x: 18, y: 45, inPosX: 14, inPosY: 33, outPosX: 22, outPosY: 54, label: 'VOL I', shortPos: 'MI', roleGroup: 'MID' },
    { x: 50, y: 48, inPosX: 50, inPosY: 49, outPosX: 50, outPosY: 58, label: 'ENG', shortPos: 'MCO', roleGroup: 'MID' },
    { x: 82, y: 45, inPosX: 86, inPosY: 33, outPosX: 78, outPosY: 54, label: 'VOL D', shortPos: 'MD', roleGroup: 'MID' },
    { x: 38, y: 22, inPosX: 32, inPosY: 24, outPosX: 40, outPosY: 40, label: '2° PTA', shortPos: 'SD', roleGroup: 'MID' },
    { x: 60, y: 17, inPosX: 58, inPosY: 15, outPosX: 55, outPosY: 29, label: 'DEL', shortPos: 'DC', roleGroup: 'FWD' },
  ],

  // Básquetbol 5v5
  '2-1-2 Zona': [
    { x: 32, y: 74, label: 'BASE', roleGroup: 'MID' },
    { x: 68, y: 74, label: 'ESC', roleGroup: 'MID' },
    { x: 50, y: 50, label: 'ALERO', roleGroup: 'FWD' },
    { x: 30, y: 26, label: 'A-PIV', roleGroup: 'DEF' },
    { x: 70, y: 26, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  '1-2-2 Presión': [
    { x: 50, y: 78, label: 'BASE', roleGroup: 'MID' },
    { x: 26, y: 54, label: 'ESC', roleGroup: 'MID' },
    { x: 74, y: 54, label: 'ALERO', roleGroup: 'FWD' },
    { x: 32, y: 26, label: 'A-PIV', roleGroup: 'DEF' },
    { x: 68, y: 26, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  '5-Out Abierto': [
    { x: 50, y: 80, label: 'BASE', roleGroup: 'MID' },
    { x: 18, y: 58, label: 'ESC', roleGroup: 'MID' },
    { x: 82, y: 58, label: 'ALERO', roleGroup: 'FWD' },
    { x: 24, y: 24, label: 'A-PIV', roleGroup: 'FWD' },
    { x: 76, y: 24, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  '1-3-1 Trampa': [
    { x: 50, y: 80, label: 'BASE', roleGroup: 'MID' },
    { x: 20, y: 50, label: 'ESC', roleGroup: 'MID' },
    { x: 50, y: 50, label: 'ALERO', roleGroup: 'MID' },
    { x: 80, y: 50, label: 'A-PIV', roleGroup: 'DEF' },
    { x: 50, y: 22, label: 'PÍVOT', roleGroup: 'DEF' },
  ],

  // Básquetbol 3x3
  'Triángulo 1-2': [
    { x: 50, y: 74, label: 'BASE', roleGroup: 'MID' },
    { x: 28, y: 34, label: 'ALERO', roleGroup: 'FWD' },
    { x: 72, y: 34, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  'Aislamiento 2-1': [
    { x: 30, y: 70, label: 'BASE', roleGroup: 'MID' },
    { x: 70, y: 70, label: 'ALERO', roleGroup: 'FWD' },
    { x: 50, y: 28, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  'Pick & Roll': [
    { x: 42, y: 72, label: 'BASE', roleGroup: 'MID' },
    { x: 58, y: 46, label: 'PÍVOT', roleGroup: 'DEF' },
    { x: 24, y: 32, label: 'ALERO', roleGroup: 'FWD' },
  ],

  // Voleibol 6v6
  '5-1 Clásico': [
    { x: 22, y: 30, label: 'PUNT I', roleGroup: 'FWD' },
    { x: 50, y: 26, label: 'CENT', roleGroup: 'DEF' },
    { x: 78, y: 30, label: 'OPU', roleGroup: 'FWD' },
    { x: 22, y: 70, label: 'LÍB', roleGroup: 'GK' },
    { x: 50, y: 74, label: 'PUNT D', roleGroup: 'MID' },
    { x: 78, y: 70, label: 'ARM', roleGroup: 'MID' },
  ],
  '4-2 Ofensivo': [
    { x: 24, y: 28, label: 'PUNT', roleGroup: 'FWD' },
    { x: 50, y: 26, label: 'CENT', roleGroup: 'DEF' },
    { x: 76, y: 28, label: 'ARM 1', roleGroup: 'MID' },
    { x: 24, y: 70, label: 'ARM 2', roleGroup: 'MID' },
    { x: 50, y: 74, label: 'LÍB', roleGroup: 'GK' },
    { x: 76, y: 70, label: 'OPU', roleGroup: 'FWD' },
  ],
  '6-2 Rotación': [
    { x: 22, y: 28, label: 'PUNT I', roleGroup: 'FWD' },
    { x: 50, y: 26, label: 'CENT', roleGroup: 'DEF' },
    { x: 78, y: 28, label: 'PUNT D', roleGroup: 'FWD' },
    { x: 24, y: 72, label: 'LÍB', roleGroup: 'GK' },
    { x: 50, y: 72, label: 'ARM', roleGroup: 'MID' },
    { x: 76, y: 72, label: 'OPU', roleGroup: 'MID' },
  ],
};

export interface ResolvedFormationSlot extends FormationSlotCoordinate {
  pitchX: number;
  pitchY: number;
  inPosX: number;
  inPosY: number;
  outPosX: number;
  outPosY: number;
  shortPos: string;
  simX: number;
  simY: number;
  inSimX: number;
  inSimY: number;
  outSimX: number;
  outSimY: number;
}

export function getFormationSlots(
  sportType: SportType,
  formation: string
): ResolvedFormationSlot[] {
  const base =
    FORMATION_SLOTS[formation] ??
    (sportType === 'futbol7'
      ? FORMATION_SLOTS['1-2-3-1']
      : sportType === 'basquetbol'
        ? FORMATION_SLOTS['2-1-2 Zona']
        : sportType === 'basquetbol3x3'
          ? FORMATION_SLOTS['Triángulo 1-2']
          : FORMATION_SLOTS['5-1 Clásico']);

  return base.map((slot) => {
    const inPosX = slot.inPosX ?? slot.x;
    const inPosY = slot.inPosY ?? slot.y;
    const outPosX = slot.outPosX ?? slot.x;
    const outPosY = slot.outPosY ?? slot.y;
    const fallbackShort =
      slot.roleGroup === 'GK'
        ? 'POR'
        : slot.roleGroup === 'DEF'
          ? 'DFC'
          : slot.roleGroup === 'FWD'
            ? 'DC'
            : 'MC';
    return {
      ...slot,
      pitchX: slot.x,
      pitchY: slot.y,
      inPosX,
      inPosY,
      outPosX,
      outPosY,
      shortPos: slot.shortPos ?? fallbackShort,
      simX: Math.max(7, Math.min(47, Math.round((100 - slot.y) * 0.56))),
      simY: slot.x,
      inSimX: Math.max(8, Math.min(72, Math.round((100 - inPosY) * 0.85))),
      inSimY: inPosX,
      outSimX: Math.max(6, Math.min(46, Math.round((100 - outPosY) * 0.62))),
      outSimY: outPosX,
    };
  });
}

export function getFormationSlotsForPhase(
  sportType: SportType,
  formation: string,
  phase: TacticalPitchPhase
): Array<ResolvedFormationSlot & { x: number; y: number }> {
  const slots = getFormationSlots(sportType, formation);
  return slots.map((s) => {
    if (phase === 'with_ball') {
      return { ...s, x: s.inPosX, y: s.inPosY };
    }
    if (phase === 'without_ball') {
      return { ...s, x: s.outPosX, y: s.outPosY };
    }
    return { ...s, x: s.pitchX, y: s.pitchY };
  });
}

export const PLAYER_INSTRUCTIONS_BY_SPORT: Record<SportType, PlayerInstructionOption[]> = {
  futbol7: [
    // ======================= PORTERO (9 instrucciones) =======================
    {
      id: 'gk_line',
      label: 'Bajo los Tres Palos',
      shortLabel: 'Bajo Palos',
      category: 'PORTERO',
      description: 'Prioriza reflejos puros sobre la línea y seguridad ante remates cercanos.',
      effects: {
        attackXShift: -3,
        defenseXShift: -2,
        widthBias: 0,
        shotBonus: 0,
        passBonus: -0.02,
        defendBonus: 0.05,
        saveBonus: 0.13,
        staminaCost: 0.92,
      },
    },
    {
      id: 'gk_sweeper',
      label: 'Portero Líbero (Salida con Pies)',
      shortLabel: 'Líbero',
      category: 'PORTERO',
      description: 'Se adelanta fuera del área para cortar pases largos y dar salida limpia.',
      effects: {
        attackXShift: 11,
        defenseXShift: 5,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.18,
        defendBonus: 0.14,
        saveBonus: 0.02,
        staminaCost: 1.12,
      },
    },
    {
      id: 'gk_long',
      label: 'Saque Largo al Pivote',
      shortLabel: 'Saque Largo',
      category: 'PORTERO',
      description: 'Lanza directo a los delanteros para saltar la presión rival y activar contras.',
      effects: {
        attackXShift: 2,
        defenseXShift: 0,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.14,
        defendBonus: 0.02,
        saveBonus: 0.05,
        staminaCost: 1.0,
        longDistribution: true,
      },
    },
    {
      id: 'gk_short_build',
      label: 'Salida en Corto Asociada',
      shortLabel: 'Salida Corta',
      category: 'PORTERO',
      description: 'Asegura el primer pase raso al cierre o laterales para iniciar con posesión.',
      effects: {
        attackXShift: 5,
        defenseXShift: 0,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.22,
        defendBonus: 0.04,
        saveBonus: 0.04,
        staminaCost: 1.0,
      },
    },
    {
      id: 'gk_rusher',
      label: 'Achique Agresivo 1 vs 1',
      shortLabel: 'Achique 1v1',
      category: 'PORTERO',
      description: 'Sale veloz a cerrar ángulo cuando un atacante rival rompe la última línea.',
      effects: {
        attackXShift: 6,
        defenseXShift: 7,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.02,
        defendBonus: 0.16,
        saveBonus: 0.1,
        staminaCost: 1.1,
      },
    },
    {
      id: 'gk_quick_counter',
      label: 'Contragolpe Relámpago',
      shortLabel: 'Saque Rápido',
      category: 'PORTERO',
      description: 'Apenas ataja lanza inmediatamente al extremo o delantero desmarcado.',
      effects: {
        attackXShift: 3,
        defenseXShift: 1,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.17,
        defendBonus: 0.03,
        saveBonus: 0.07,
        staminaCost: 1.04,
        longDistribution: true,
      },
    },
    {
      id: 'gk_aerial_boss',
      label: 'Dueño del Área Chica',
      shortLabel: 'Dueño Área',
      category: 'PORTERO',
      description: 'Domina centros cruzados y balones divididos protegiendo el punto penal.',
      effects: {
        attackXShift: 1,
        defenseXShift: 3,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.04,
        defendBonus: 0.12,
        saveBonus: 0.11,
        staminaCost: 1.02,
      },
    },
    {
      id: 'gk_seventh_man',
      label: 'Arquero Jugador (7° de Campo)',
      shortLabel: '7° Jugador',
      category: 'PORTERO',
      description: 'Se adelanta hasta tres cuartos en ataque posicional generando superioridad numérica.',
      effects: {
        attackXShift: 20,
        defenseXShift: 4,
        widthBias: 0,
        shotBonus: 0.08,
        passBonus: 0.2,
        defendBonus: 0.06,
        saveBonus: -0.05,
        staminaCost: 1.24,
        joinAttack: true,
      },
    },
    {
      id: 'gk_organizer',
      label: 'Voz de Mando Defensiva',
      shortLabel: 'Organizador',
      category: 'PORTERO',
      description: 'Ordena las marcas en bloque bajo y evita rebotes peligrosos en el área.',
      effects: {
        attackXShift: -1,
        defenseXShift: -1,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.06,
        defendBonus: 0.14,
        saveBonus: 0.09,
        staminaCost: 0.96,
      },
    },

    // ======================= DEFENSA (9 instrucciones) =======================
    {
      id: 'def_anchor',
      label: 'Cierre Fijo (Último Hombre)',
      shortLabel: 'Cierre Fijo',
      category: 'DEFENSA',
      description: 'Mantiene posición retrasada sin cruzar el mediocampo, protegiendo espaldas.',
      effects: {
        attackXShift: -10,
        defenseXShift: -7,
        widthBias: -9,
        shotBonus: -0.08,
        passBonus: 0.06,
        defendBonus: 0.24,
        saveBonus: 0,
        staminaCost: 0.9,
        holdLine: true,
      },
    },
    {
      id: 'def_wingback',
      label: 'Carrilero con Proyección',
      shortLabel: 'Carrilero',
      category: 'DEFENSA',
      description: 'Sube por la banda en ataque doblando al volante para tirar centros rasos.',
      effects: {
        attackXShift: 16,
        defenseXShift: 3,
        widthBias: 18,
        shotBonus: 0.06,
        passBonus: 0.15,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.25,
      },
    },
    {
      id: 'def_ballplaying',
      label: 'Central con Salida Limpia',
      shortLabel: 'Salida Limpia',
      category: 'DEFENSA',
      description: 'Rompe la primera presión rival filtrando pases verticales al mediocampo.',
      effects: {
        attackXShift: 6,
        defenseXShift: -1,
        widthBias: -4,
        shotBonus: 0.02,
        passBonus: 0.22,
        defendBonus: 0.08,
        saveBonus: 0,
        staminaCost: 1.05,
      },
    },
    {
      id: 'def_manmark',
      label: 'Marca Personal a la Figura',
      shortLabel: 'Marca Personal',
      category: 'DEFENSA',
      description: 'Persigue sombra a sombra al atacante de mayor OVR rival para anularlo.',
      effects: {
        attackXShift: -5,
        defenseXShift: 5,
        widthBias: 0,
        shotBonus: -0.06,
        passBonus: -0.02,
        defendBonus: 0.25,
        saveBonus: 0,
        staminaCost: 1.22,
        manMarkStar: true,
      },
    },
    {
      id: 'def_stopper',
      label: 'Defensor Anticipador (Stopper)',
      shortLabel: 'Anticipador',
      category: 'DEFENSA',
      description: 'Salta agresivamente a cortar pases antes de que el delantero pueda girar.',
      effects: {
        attackXShift: 1,
        defenseXShift: 9,
        widthBias: -4,
        shotBonus: 0,
        passBonus: 0.04,
        defendBonus: 0.22,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'def_inverted',
      label: 'Lateral Invertido (Interior)',
      shortLabel: 'Lat. Invertido',
      category: 'DEFENSA',
      description: 'En posesión se cierra al centro formando doble pivote junto al mediocampo.',
      effects: {
        attackXShift: 9,
        defenseXShift: 0,
        widthBias: -15,
        shotBonus: 0.03,
        passBonus: 0.18,
        defendBonus: 0.12,
        saveBonus: 0,
        staminaCost: 1.14,
        invertInside: true,
      },
    },
    {
      id: 'def_sweeper_cover',
      label: 'Cobertura Diagonal (Escoba)',
      shortLabel: 'Cobertura',
      category: 'DEFENSA',
      description: 'Bascula detrás de su compañero para barrer balones filtrados a la espalda.',
      effects: {
        attackXShift: -8,
        defenseXShift: -5,
        widthBias: -6,
        shotBonus: -0.05,
        passBonus: 0.08,
        defendBonus: 0.21,
        saveBonus: 0,
        staminaCost: 0.98,
        holdLine: true,
      },
    },
    {
      id: 'def_overlap_shooter',
      label: 'Lateral con Remate Exterior',
      shortLabel: 'Remate Ext.',
      category: 'DEFENSA',
      description: 'Acompaña la jugada por fuera y busca perfil cambiado para rematar de media distancia.',
      effects: {
        attackXShift: 13,
        defenseXShift: 1,
        widthBias: 10,
        shotBonus: 0.16,
        passBonus: 0.08,
        defendBonus: -0.02,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'def_long_switch',
      label: 'Cambio de Frente Largo',
      shortLabel: 'Cambio Frente',
      category: 'DEFENSA',
      description: 'Lanza pases cruzados largos desde el fondo hacia el costado libre.',
      effects: {
        attackXShift: -3,
        defenseXShift: -3,
        widthBias: 4,
        shotBonus: 0,
        passBonus: 0.2,
        defendBonus: 0.12,
        saveBonus: 0,
        staminaCost: 1.0,
        longDistribution: true,
      },
    },

    // ======================= MEDIOCAMPO (9 instrucciones) =======================
    {
      id: 'mid_pivot',
      label: 'Pivote Equilibrio / Destructor',
      shortLabel: 'Pivote',
      category: 'MEDIOCAMPO',
      description: 'Sostiene el triángulo central, corta contras y asegura la primera entrega.',
      effects: {
        attackXShift: -6,
        defenseXShift: -5,
        widthBias: -11,
        shotBonus: -0.04,
        passBonus: 0.13,
        defendBonus: 0.23,
        saveBonus: 0,
        staminaCost: 1.06,
      },
    },
    {
      id: 'mid_playmaker',
      label: 'Armador Libre (Enganche)',
      shortLabel: 'Armador',
      category: 'MEDIOCAMPO',
      description: 'Flota entre líneas buscando paredes y pases filtrados decisivos al área.',
      effects: {
        attackXShift: 9,
        defenseXShift: 1,
        widthBias: -6,
        shotBonus: 0.08,
        passBonus: 0.27,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.04,
      },
    },
    {
      id: 'mid_boxtobox',
      label: 'Box-to-Box (Ida y Vuelta)',
      shortLabel: 'Box-to-Box',
      category: 'MEDIOCAMPO',
      description: 'Acompaña todas las jugadas: pisa el área rival y repliega a toda velocidad.',
      effects: {
        attackXShift: 12,
        defenseXShift: -4,
        widthBias: 0,
        shotBonus: 0.13,
        passBonus: 0.09,
        defendBonus: 0.13,
        saveBonus: 0,
        staminaCost: 1.28,
      },
    },
    {
      id: 'mid_winger',
      label: 'Extremo Abierto / Diagonal',
      shortLabel: 'Extremo',
      category: 'MEDIOCAMPO',
      description: 'Estira la cancha pegado a la línea y recorta en diagonal hacia el área.',
      effects: {
        attackXShift: 14,
        defenseXShift: 4,
        widthBias: 18,
        shotBonus: 0.15,
        passBonus: 0.11,
        defendBonus: -0.06,
        saveBonus: 0,
        staminaCost: 1.16,
      },
    },
    {
      id: 'mid_regista',
      label: 'Organizador Retrasado (Regista)',
      shortLabel: 'Regista',
      category: 'MEDIOCAMPO',
      description: 'Desciende junto a los defensas para dictar el ritmo y lanzar pases precisos.',
      effects: {
        attackXShift: -7,
        defenseXShift: -3,
        widthBias: -8,
        shotBonus: 0.02,
        passBonus: 0.26,
        defendBonus: 0.08,
        saveBonus: 0,
        staminaCost: 1.0,
        dropToLink: true,
      },
    },
    {
      id: 'mid_mezzala',
      label: 'Interior de Ruptura (Mezzala)',
      shortLabel: 'Mezzala',
      category: 'MEDIOCAMPO',
      description: 'Ataca el pasillo intermedio entre central y lateral generando superioridades.',
      effects: {
        attackXShift: 11,
        defenseXShift: 2,
        widthBias: 11,
        shotBonus: 0.12,
        passBonus: 0.16,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'mid_ballwinner',
      label: 'Recuperador en Presión',
      shortLabel: 'Recuperador',
      category: 'MEDIOCAMPO',
      description: 'Persigue agresivamente al poseedor rival en zona media para robar rápido.',
      effects: {
        attackXShift: 2,
        defenseXShift: 11,
        widthBias: -3,
        shotBonus: -0.02,
        passBonus: 0.05,
        defendBonus: 0.26,
        saveBonus: 0,
        staminaCost: 1.26,
      },
    },
    {
      id: 'mid_shadow_striker',
      label: 'Llegador de Segunda Línea',
      shortLabel: 'Llegador',
      category: 'MEDIOCAMPO',
      description: 'Aprovecha los huecos que abre el delantero para llegar al área y definir.',
      effects: {
        attackXShift: 16,
        defenseXShift: 2,
        widthBias: -5,
        shotBonus: 0.21,
        passBonus: 0.06,
        defendBonus: -0.05,
        saveBonus: 0,
        staminaCost: 1.15,
      },
    },
    {
      id: 'mid_wall_pass',
      label: 'Especialista en Paredes Cortas',
      shortLabel: 'Paredes',
      category: 'MEDIOCAMPO',
      description: 'Teje triangulaciones rápidas a un toque en F7 para romper bloques cerrados.',
      effects: {
        attackXShift: 5,
        defenseXShift: 0,
        widthBias: -4,
        shotBonus: 0.06,
        passBonus: 0.23,
        defendBonus: 0.06,
        saveBonus: 0,
        staminaCost: 1.1,
      },
    },

    // ======================= ATAQUE (9 instrucciones) =======================
    {
      id: 'fwd_poacher',
      label: 'Cazagoles / Desmarque al Área',
      shortLabel: 'Cazagoles',
      category: 'ATAQUE',
      description: 'Fija a los centrales cerca del área y define al primer toque.',
      effects: {
        attackXShift: 14,
        defenseXShift: 11,
        widthBias: -6,
        shotBonus: 0.25,
        passBonus: -0.04,
        defendBonus: -0.08,
        saveBonus: 0,
        staminaCost: 0.96,
      },
    },
    {
      id: 'fwd_false9',
      label: 'Falso 9 (Apoyo y Paredes)',
      shortLabel: 'Falso 9',
      category: 'ATAQUE',
      description: 'Desciende al mediocampo para asociarse, atraer marcas y habilitar volantes.',
      effects: {
        attackXShift: -8,
        defenseXShift: 2,
        widthBias: -5,
        shotBonus: 0.05,
        passBonus: 0.25,
        defendBonus: 0.06,
        saveBonus: 0,
        staminaCost: 1.08,
        dropToLink: true,
      },
    },
    {
      id: 'fwd_press',
      label: 'Presión Alta en Salida',
      shortLabel: 'Presión Alta',
      category: 'ATAQUE',
      description: 'Asfixia al arquero y cierre rival para forzar robos cerca del área contraria.',
      effects: {
        attackXShift: 9,
        defenseXShift: 16,
        widthBias: 0,
        shotBonus: 0.11,
        passBonus: 0.04,
        defendBonus: 0.22,
        saveBonus: 0,
        staminaCost: 1.3,
      },
    },
    {
      id: 'fwd_target',
      label: 'Pivote Ofensivo (De Espaldas)',
      shortLabel: 'Pivote 9',
      category: 'ATAQUE',
      description: 'Recibe de espaldas al arco, aguanta la marca física y descarga de frente.',
      effects: {
        attackXShift: 7,
        defenseXShift: 5,
        widthBias: -9,
        shotBonus: 0.14,
        passBonus: 0.18,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.04,
        dropToLink: true,
      },
    },
    {
      id: 'fwd_inside_cut',
      label: 'Extremo a Pierna Cambiada',
      shortLabel: 'Diagonal Int.',
      category: 'ATAQUE',
      description: 'Parte abierto por banda y recorta hacia el eje buscando tiro colocado.',
      effects: {
        attackXShift: 12,
        defenseXShift: 6,
        widthBias: 15,
        shotBonus: 0.21,
        passBonus: 0.08,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.16,
        invertInside: true,
      },
    },
    {
      id: 'fwd_channel_runner',
      label: 'Ruptura a la Espalda',
      shortLabel: 'Al Espacio',
      category: 'ATAQUE',
      description: 'Pica constantemente al espacio vacío detrás de la defensa en transición.',
      effects: {
        attackXShift: 17,
        defenseXShift: 12,
        widthBias: 7,
        shotBonus: 0.2,
        passBonus: 0.04,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.22,
      },
    },
    {
      id: 'fwd_complete',
      label: 'Delantero Completo (Libre)',
      shortLabel: 'Completo',
      category: 'ATAQUE',
      description: 'Alterna apoyos asociativos con desmarques al área leyendo el espacio libre.',
      effects: {
        attackXShift: 8,
        defenseXShift: 5,
        widthBias: 0,
        shotBonus: 0.17,
        passBonus: 0.14,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.14,
      },
    },
    {
      id: 'fwd_counter_spear',
      label: 'Punta de Contragolpe',
      shortLabel: 'Contragolpe',
      category: 'ATAQUE',
      description: 'Queda descolgado cerca de mitad de cancha listo para explotar cada robo.',
      effects: {
        attackXShift: 15,
        defenseXShift: 15,
        widthBias: 0,
        shotBonus: 0.22,
        passBonus: 0.05,
        defendBonus: -0.1,
        saveBonus: 0,
        staminaCost: 0.9,
        stayForwardCounter: true,
      },
    },
    {
      id: 'fwd_wide_support',
      label: 'Segundo Punta Asociativo',
      shortLabel: '2° Punta',
      category: 'ATAQUE',
      description: 'Conecta mediocampo y área rival ofreciendo pared y remate de media distancia.',
      effects: {
        attackXShift: 3,
        defenseXShift: 3,
        widthBias: 6,
        shotBonus: 0.15,
        passBonus: 0.19,
        defendBonus: 0.05,
        saveBonus: 0,
        staminaCost: 1.12,
      },
    },
  ],
  basquetbol: [
    {
      id: 'bk_floor_general',
      label: 'Base Organizador',
      shortLabel: 'Organizador',
      category: 'MEDIOCAMPO',
      description: 'Controla el ritmo del balón y genera tiros abiertos para sus compañeros.',
      effects: {
        attackXShift: -4,
        defenseXShift: 2,
        widthBias: 0,
        shotBonus: 0.04,
        passBonus: 0.24,
        defendBonus: 0.08,
        saveBonus: 0,
        staminaCost: 1.04,
      },
    },
    {
      id: 'bk_combo_guard',
      label: 'Escolta Anotador (Pick & Pop)',
      shortLabel: 'Combo Guard',
      category: 'MEDIOCAMPO',
      description: 'Alterna creación con tiros tras bote saliendo de cortinas indirectas.',
      effects: {
        attackXShift: 4,
        defenseXShift: 2,
        widthBias: 8,
        shotBonus: 0.16,
        passBonus: 0.14,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.12,
      },
    },
    {
      id: 'bk_sharpshooter',
      label: 'Tirador de Perímetro (3 pts)',
      shortLabel: 'Triplero',
      category: 'ATAQUE',
      description: 'Busca salidas por cortinas para castigar desde el arco de tres puntos.',
      effects: {
        attackXShift: 6,
        defenseXShift: 0,
        widthBias: 16,
        shotBonus: 0.23,
        passBonus: 0.02,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.05,
      },
    },
    {
      id: 'bk_slasher',
      label: 'Penetrador al Aro',
      shortLabel: 'Penetrador',
      category: 'ATAQUE',
      description: 'Ataca el aro en velocidad generando puntos en la pintura y descargas.',
      effects: {
        attackXShift: 12,
        defenseXShift: 4,
        widthBias: -4,
        shotBonus: 0.19,
        passBonus: 0.1,
        defendBonus: 0.02,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'bk_two_way_wing',
      label: 'Alero 3&D (Triple y Defensa)',
      shortLabel: 'Alero 3&D',
      category: 'ATAQUE',
      description: 'Abre la cancha en las esquinas y marca fuerte al perimetral rival.',
      effects: {
        attackXShift: 5,
        defenseXShift: 6,
        widthBias: 14,
        shotBonus: 0.14,
        passBonus: 0.06,
        defendBonus: 0.16,
        saveBonus: 0,
        staminaCost: 1.16,
      },
    },
    {
      id: 'bk_lockdown',
      label: 'Defensor Perimetral (Marca)',
      shortLabel: 'Marca Férrea',
      category: 'DEFENSA',
      description: 'Asfixia al anotador rival y roba líneas de pase.',
      effects: {
        attackXShift: -2,
        defenseXShift: 8,
        widthBias: 0,
        shotBonus: -0.04,
        passBonus: 0.04,
        defendBonus: 0.24,
        saveBonus: 0,
        staminaCost: 1.2,
        manMarkStar: true,
      },
    },
    {
      id: 'bk_rim_protector',
      label: 'Protector del Aro y Rebotes',
      shortLabel: 'Protector Aro',
      category: 'DEFENSA',
      description: 'Asegura la tabla defensiva y tapona ingresos a la pintura.',
      effects: {
        attackXShift: -5,
        defenseXShift: -8,
        widthBias: -10,
        shotBonus: 0.06,
        passBonus: 0.02,
        defendBonus: 0.22,
        saveBonus: 0.12,
        staminaCost: 1.02,
      },
    },
    {
      id: 'bk_post_scorer',
      label: 'Pívot Dominante en Pintura',
      shortLabel: 'Poste Bajo',
      category: 'DEFENSA',
      description: 'Sella en el poste bajo buscando canastas de alto porcentaje y rebotes ofensivos.',
      effects: {
        attackXShift: 10,
        defenseXShift: -5,
        widthBias: -10,
        shotBonus: 0.2,
        passBonus: 0.06,
        defendBonus: 0.14,
        saveBonus: 0.06,
        staminaCost: 1.12,
      },
    },
  ],
  basquetbol3x3: [
    {
      id: 'bk3_pickroll',
      label: 'Maestro del Pick & Roll',
      shortLabel: 'Pick & Roll',
      category: 'MEDIOCAMPO',
      description: 'Juega cortinas constantes para liberar tiros de 2 puntos o caídas al aro.',
      effects: {
        attackXShift: 4,
        defenseXShift: 2,
        widthBias: 0,
        shotBonus: 0.12,
        passBonus: 0.2,
        defendBonus: 0.06,
        saveBonus: 0,
        staminaCost: 1.12,
      },
    },
    {
      id: 'bk3_iso_creator',
      label: 'Creador en 1 vs 1',
      shortLabel: 'Aislamiento',
      category: 'MEDIOCAMPO',
      description: 'Rompe a su marca desde el drible forzando ayudas para asistir o definir.',
      effects: {
        attackXShift: 9,
        defenseXShift: 3,
        widthBias: 4,
        shotBonus: 0.18,
        passBonus: 0.14,
        defendBonus: 0.02,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'bk3_sniper',
      label: 'Especialista Arco de 2 pts',
      shortLabel: 'Tirador 2pts',
      category: 'ATAQUE',
      description: 'Abre la media cancha para castigar de larga distancia.',
      effects: {
        attackXShift: 2,
        defenseXShift: 0,
        widthBias: 15,
        shotBonus: 0.23,
        passBonus: 0.04,
        defendBonus: -0.02,
        saveBonus: 0,
        staminaCost: 1.04,
      },
    },
    {
      id: 'bk3_cutter',
      label: 'Cortador Backdoor al Aro',
      shortLabel: 'Corte Aro',
      category: 'ATAQUE',
      description: 'Corta sin balón por la línea de fondo para bandejas limpias.',
      effects: {
        attackXShift: 12,
        defenseXShift: 4,
        widthBias: -4,
        shotBonus: 0.19,
        passBonus: 0.08,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.16,
      },
    },
    {
      id: 'bk3_stopper',
      label: 'Defensa Físico + Rebotes',
      shortLabel: 'Defensa/Reb',
      category: 'DEFENSA',
      description: 'Domina el contacto cerca del aro y asegura segundas oportunidades.',
      effects: {
        attackXShift: 6,
        defenseXShift: -6,
        widthBias: -8,
        shotBonus: 0.08,
        passBonus: 0.02,
        defendBonus: 0.24,
        saveBonus: 0.1,
        staminaCost: 1.15,
        manMarkStar: true,
      },
    },
    {
      id: 'bk3_glass_cleaner',
      label: 'Reboteador y Salida Rápida',
      shortLabel: 'Reboteador',
      category: 'DEFENSA',
      description: 'Asegura cada rebote defensivo y despeja de inmediato fuera del arco.',
      effects: {
        attackXShift: 3,
        defenseXShift: -8,
        widthBias: -6,
        shotBonus: 0.06,
        passBonus: 0.14,
        defendBonus: 0.2,
        saveBonus: 0.08,
        staminaCost: 1.08,
      },
    },
  ],
  voleibol: [
    {
      id: 'vb_fast_setter',
      label: 'Armado Rápido en 1° Tiempo',
      shortLabel: 'Armado Rápido',
      category: 'MEDIOCAMPO',
      description: 'Acelera la distribución para desarmar el bloqueo rival.',
      effects: {
        attackXShift: 2,
        defenseXShift: 0,
        widthBias: 0,
        shotBonus: 0.04,
        passBonus: 0.25,
        defendBonus: 0.06,
        saveBonus: 0,
        staminaCost: 1.05,
      },
    },
    {
      id: 'vb_setter_dump',
      label: 'Armador con Toque Sorpresa',
      shortLabel: 'Toque Red',
      category: 'MEDIOCAMPO',
      description: 'Engaña al bloqueo rival definiendo de segundo toque cuando hay hueco.',
      effects: {
        attackXShift: 6,
        defenseXShift: 2,
        widthBias: 0,
        shotBonus: 0.14,
        passBonus: 0.18,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.1,
      },
    },
    {
      id: 'vb_power_spike',
      label: 'Remate Potente en Diagonal',
      shortLabel: 'Remate Diag.',
      category: 'ATAQUE',
      description: 'Busca potencia máxima sobre el bloqueo para cerrar puntos rápido.',
      effects: {
        attackXShift: 8,
        defenseXShift: 2,
        widthBias: 8,
        shotBonus: 0.24,
        passBonus: -0.02,
        defendBonus: 0.02,
        saveBonus: 0,
        staminaCost: 1.16,
      },
    },
    {
      id: 'vb_pipe_attack',
      label: 'Ataque Zaguero (Pipe)',
      shortLabel: 'Ataque Pipe',
      category: 'ATAQUE',
      description: 'Sorprende atacando desde segunda línea por el centro de la cancha.',
      effects: {
        attackXShift: 5,
        defenseXShift: -2,
        widthBias: -4,
        shotBonus: 0.2,
        passBonus: 0.06,
        defendBonus: 0.08,
        saveBonus: 0,
        staminaCost: 1.14,
      },
    },
    {
      id: 'vb_ace_serve',
      label: 'Saque Agresivo (Caza Aces)',
      shortLabel: 'Saque Ace',
      category: 'ATAQUE',
      description: 'Arriesga en el servicio buscando puntos directos y desarmar la recepción.',
      effects: {
        attackXShift: 5,
        defenseXShift: 0,
        widthBias: 4,
        shotBonus: 0.18,
        passBonus: 0.06,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.08,
      },
    },
    {
      id: 'vb_wall_block',
      label: 'Muro en la Red (Bloqueo)',
      shortLabel: 'Bloqueo Red',
      category: 'DEFENSA',
      description: 'Prioriza lectura y cierre en la red para frenar remates rivales.',
      effects: {
        attackXShift: 4,
        defenseXShift: 6,
        widthBias: -4,
        shotBonus: 0.06,
        passBonus: 0.02,
        defendBonus: 0.24,
        saveBonus: 0.12,
        staminaCost: 1.1,
      },
    },
    {
      id: 'vb_quick_middle',
      label: 'Central de Primer Tiempo',
      shortLabel: '1° Tiempo',
      category: 'DEFENSA',
      description: 'Fija al central rival atacando pelotas cortas y doblando bloqueos en puntas.',
      effects: {
        attackXShift: 7,
        defenseXShift: 5,
        widthBias: -2,
        shotBonus: 0.16,
        passBonus: 0.04,
        defendBonus: 0.18,
        saveBonus: 0.08,
        staminaCost: 1.15,
      },
    },
    {
      id: 'vb_libero_cover',
      label: 'Cobertura y Defensa Total',
      shortLabel: 'Cobertura',
      category: 'PORTERO',
      description: 'Protege la zona trasera levantando remates imposibles y asegurando recepción.',
      effects: {
        attackXShift: -5,
        defenseXShift: -6,
        widthBias: 0,
        shotBonus: -0.06,
        passBonus: 0.18,
        defendBonus: 0.22,
        saveBonus: 0.14,
        staminaCost: 1.04,
      },
    },
  ],
};

const LEGACY_INSTRUCTION_MAP: Record<string, string> = {
  'Presión alta constante': 'fwd_press',
  'Quedarse atrás al atacar': 'def_anchor',
  'Llegar al área como sorpresa': 'mid_boxtobox',
  'Lanzador de tiros libres / penales': 'fwd_poacher',
  'Referente ofensivo principal': 'fwd_poacher',
  'Marca personal a la figura rival': 'def_manmark',
};

/**
 * Strictly checks whether a raw position string refers to a real Goalkeeper.
 * Explicitly avoids matching substrings like "Por definir" or "Deportista".
 */
export function isGoalkeeperPositionText(rawPos?: string | null): boolean {
  const up = (rawPos || '').trim().toUpperCase();
  if (!up || up.includes('POR DEFINIR') || up.includes('DEPORTISTA')) return false;
  return (
    up === 'POR' ||
    up === 'GK' ||
    up === 'ARQ' ||
    /^PORTER[OA]\b/.test(up) ||
    /\bARQUER[OA]\b/.test(up) ||
    /\bGUARDAMETA\b/.test(up) ||
    /\bGOALKEEPER\b/.test(up)
  );
}

/**
 * Maps a slot roleGroup (authoritative when on the pitch) or player position string
 * to its canonical instruction category.
 */
export function getInstructionCategoryForPosition(
  sportType: SportType,
  position?: string,
  slotRoleGroup?: SlotRoleGroup,
  slotIndex: number = -1
): InstructionCategory {
  if (sportType === 'futbol7') {
    if (slotRoleGroup === 'GK') return 'PORTERO';
    if (slotRoleGroup === 'DEF') return 'DEFENSA';
    if (slotRoleGroup === 'MID') return 'MEDIOCAMPO';
    if (slotRoleGroup === 'FWD') return 'ATAQUE';
    if (slotIndex === 0) return 'PORTERO';

    const up = (position || '').trim().toUpperCase();
    if (isGoalkeeperPositionText(up)) return 'PORTERO';
    if (
      up === 'DEF' ||
      up.includes('DEFENSA') ||
      up.includes('LATERAL') ||
      up.includes('CENTRAL') ||
      up.includes('CIERRE') ||
      up.startsWith('LAT')
    ) {
      return 'DEFENSA';
    }
    if (
      up === 'MED' ||
      up.includes('MEDIO') ||
      up.includes('VOLANTE') ||
      up.includes('PIVOTE') ||
      up.includes('ENGANCHE') ||
      up.startsWith('VOL') ||
      up.startsWith('EXT')
    ) {
      return 'MEDIOCAMPO';
    }
    return 'ATAQUE';
  }

  if (sportType === 'voleibol') {
    if (slotRoleGroup === 'GK') return 'PORTERO';
    if (slotRoleGroup === 'DEF') return 'DEFENSA';
    if (slotRoleGroup === 'MID') return 'MEDIOCAMPO';
    if (slotRoleGroup === 'FWD') return 'ATAQUE';
    const up = (position || '').toUpperCase();
    if (up.includes('LÍB') || up.includes('LIB')) return 'PORTERO';
    if (up.includes('CENT')) return 'DEFENSA';
    if (up.includes('ARM')) return 'MEDIOCAMPO';
    return 'ATAQUE';
  }

  // Básquetbol 5v5 & 3x3
  if (slotRoleGroup === 'DEF') return 'DEFENSA';
  if (slotRoleGroup === 'MID') return 'MEDIOCAMPO';
  if (slotRoleGroup === 'FWD') return 'ATAQUE';
  const up = (position || '').toUpperCase();
  if (up.includes('PÍVOT') || up.includes('PIVOT') || up.includes('ALA')) return 'DEFENSA';
  if (up.includes('BASE') || up.includes('ESC')) return 'MEDIOCAMPO';
  return 'ATAQUE';
}

export function getCategoryDisplayLabel(
  sportType: SportType,
  category: InstructionCategory
): string {
  if (sportType === 'futbol7') {
    if (category === 'PORTERO') return 'Portero';
    if (category === 'DEFENSA') return 'Defensa';
    if (category === 'MEDIOCAMPO') return 'Mediocampo';
    if (category === 'ATAQUE') return 'Delantero';
  }
  if (sportType === 'voleibol') {
    if (category === 'PORTERO') return 'Líbero / Defensa';
    if (category === 'DEFENSA') return 'Central / Bloqueo';
    if (category === 'MEDIOCAMPO') return 'Armador';
    if (category === 'ATAQUE') return 'Punta / Opuesto';
  }
  if (category === 'DEFENSA') return 'Interior / Pívot';
  if (category === 'MEDIOCAMPO') return 'Base / Escolta';
  return 'Alero / Perímetro';
}

export function getDefaultInstructionForPosition(
  sportType: SportType,
  position: string,
  slotIndex: number = -1,
  slotRoleGroup?: SlotRoleGroup
): string {
  const category = getInstructionCategoryForPosition(sportType, position, slotRoleGroup, slotIndex);
  const idx = Math.max(0, slotIndex);

  if (sportType === 'futbol7') {
    if (category === 'PORTERO') return 'gk_line';
    if (category === 'DEFENSA') {
      const defaults = ['def_anchor', 'def_wingback', 'def_ballplaying'];
      return defaults[idx % defaults.length];
    }
    if (category === 'MEDIOCAMPO') {
      const defaults = ['mid_pivot', 'mid_playmaker', 'mid_boxtobox', 'mid_winger'];
      return defaults[idx % defaults.length];
    }
    const fwdDefaults = ['fwd_poacher', 'fwd_false9', 'fwd_press'];
    return fwdDefaults[idx % fwdDefaults.length];
  }

  if (sportType === 'basquetbol') {
    if (category === 'MEDIOCAMPO') return idx % 2 === 0 ? 'bk_floor_general' : 'bk_combo_guard';
    if (category === 'DEFENSA') return idx % 2 === 0 ? 'bk_rim_protector' : 'bk_post_scorer';
    return idx % 2 === 0 ? 'bk_sharpshooter' : 'bk_slasher';
  }
  if (sportType === 'basquetbol3x3') {
    if (category === 'MEDIOCAMPO') return 'bk3_pickroll';
    if (category === 'DEFENSA') return 'bk3_stopper';
    return 'bk3_sniper';
  }
  if (category === 'PORTERO') return 'vb_libero_cover';
  if (category === 'DEFENSA') return 'vb_wall_block';
  if (category === 'MEDIOCAMPO') return 'vb_fast_setter';
  return 'vb_power_spike';
}

/**
 * Returns the position-correlated instructions for a player/slot.
 * In Fútbol 7, strictly returns ONLY the 9 instructions belonging to the player's
 * slot/position category so outfielders never receive Goalkeeper instructions (and vice-versa).
 */
export function getSuggestedInstructionsForPosition(
  sportType: SportType,
  position: string,
  slotRoleGroup?: SlotRoleGroup,
  slotIndex: number = -1
): PlayerInstructionOption[] {
  const catalog = PLAYER_INSTRUCTIONS_BY_SPORT[sportType] ?? PLAYER_INSTRUCTIONS_BY_SPORT.futbol7;
  const primaryCat = getInstructionCategoryForPosition(
    sportType,
    position,
    slotRoleGroup,
    slotIndex
  );
  const matching = catalog.filter((c) => c.category === primaryCat);
  if (sportType === 'futbol7') {
    return matching;
  }
  return matching.length > 0
    ? [...matching, ...catalog.filter((c) => c.category !== primaryCat)]
    : catalog;
}

/**
 * Resolves a player's active instruction while enforcing strict position correlation:
 * in Fútbol 7, an outfield player can never resolve to a PORTERO instruction,
 * and a goalkeeper in slot 0 always resolves to a PORTERO instruction.
 */
export function resolvePlayerInstruction(
  sportType: SportType,
  rawInstruction?: string | null,
  fallbackPosition?: string,
  slotRoleGroup?: SlotRoleGroup,
  slotIndex: number = -1
): PlayerInstructionOption {
  const catalog = PLAYER_INSTRUCTIONS_BY_SPORT[sportType] ?? PLAYER_INSTRUCTIONS_BY_SPORT.futbol7;
  const expectedCat = getInstructionCategoryForPosition(
    sportType,
    fallbackPosition,
    slotRoleGroup,
    slotIndex
  );

  let found: PlayerInstructionOption | undefined;
  if (rawInstruction) {
    found = catalog.find(
      (opt) =>
        opt.id === rawInstruction ||
        opt.label === rawInstruction ||
        opt.shortLabel === rawInstruction
    );
    if (!found) {
      const mappedId = LEGACY_INSTRUCTION_MAP[rawInstruction];
      if (mappedId) {
        found = catalog.find((opt) => opt.id === mappedId);
      }
    }
  }

  // Enforce strict correlation in Fútbol 7 so outfielders NEVER keep GK instructions (or vice-versa)
  if (found && sportType === 'futbol7') {
    if (found.category === expectedCat) {
      return found;
    }
    // Mismatched category (e.g., player swapped between GK & outfield or legacy mis-assignment)
    const correctedId = getDefaultInstructionForPosition(
      sportType,
      fallbackPosition ?? '',
      slotIndex,
      slotRoleGroup
    );
    return catalog.find((opt) => opt.id === correctedId) ?? catalog.find((opt) => opt.category === expectedCat) ?? catalog[0];
  }

  if (found) return found;

  const fallbackId = getDefaultInstructionForPosition(
    sportType,
    fallbackPosition ?? '',
    slotIndex,
    slotRoleGroup
  );
  return catalog.find((opt) => opt.id === fallbackId) ?? catalog.find((opt) => opt.category === expectedCat) ?? catalog[0];
}

export interface DecodedTacticalCode {
  formation: string;
  buildUpStyle: DtBuildUpStyleId;
  defensiveApproach: DtDefensiveApproachId;
  mentality: 'Defensiva' | 'Equilibrada' | 'Ofensiva';
  playStyleId?: string;
}

const BUILD_UP_CODE_MAP: Record<DtBuildUpStyleId, string> = {
  SHORT_PASSING: 'SP',
  BALANCED: 'BA',
  COUNTER_VERTICAL: 'CV',
  DIRECT_LONG: 'DL',
  WIDE_OVERLOAD: 'WO',
};

const DEFENSE_CODE_MAP: Record<DtDefensiveApproachId, string> = {
  HIGH_BLOCK: 'HB',
  MID_BLOCK: 'MB',
  LOW_BLOCK: 'LB',
  COUNTER_PRESS: 'CP',
};

const MENTALITY_CODE_MAP: Record<'Defensiva' | 'Equilibrada' | 'Ofensiva', string> = {
  Defensiva: 'D',
  Equilibrada: 'E',
  Ofensiva: 'O',
};

const VALID_PLAY_STYLE_CODES: Record<string, string> = {
  TIKI_TAKA: 'TT',
  POSSESSION_CONTROL: 'PC',
  GEGENPRESS: 'GP',
  BALANCED_CONTROL: 'BC',
  WING_PLAY: 'WP',
  DIRECT_VERTICAL: 'DV',
  LOW_BLOCK: 'LB',
  COUNTER_ATTACK: 'CA',
};

function computeTacticalChecksum(payload: string): string {
  const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let h = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const v = Math.abs(h);
  return `${alphabet[v % alphabet.length]}${alphabet[Math.floor(v / alphabet.length) % alphabet.length]}`;
}

export function encodeTacticalCode(
  clubSigla: string,
  tactics: {
    formation: string;
    buildUpStyle?: DtBuildUpStyleId;
    defensiveApproach?: DtDefensiveApproachId;
    mentality: 'Defensiva' | 'Equilibrada' | 'Ofensiva';
    playStyleId?: string;
  }
): string {
  const sigla = (clubSigla || 'NFC').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'NFC';
  const formToken = tactics.formation.trim().replace(/\s+/g, '_').replace(/&/g, 'AND');
  const buToken = BUILD_UP_CODE_MAP[tactics.buildUpStyle ?? 'BALANCED'] ?? 'BA';
  const defToken = DEFENSE_CODE_MAP[tactics.defensiveApproach ?? 'MID_BLOCK'] ?? 'MB';
  const mentToken = MENTALITY_CODE_MAP[tactics.mentality] ?? 'E';
  const styleToken = VALID_PLAY_STYLE_CODES[tactics.playStyleId ?? 'BALANCED_CONTROL'] ?? 'BC';
  const body = `NFC1-${sigla}-${formToken}-${buToken}-${defToken}-${mentToken}-${styleToken}`;
  return `${body}-${computeTacticalChecksum(body)}`;
}

export function decodeTacticalCode(
  rawCode: string,
  allowedFormations?: string[]
): { ok: true; data: DecodedTacticalCode } | { ok: false; error: string } {
  const cleaned = rawCode.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) {
    return { ok: false, error: 'Pega un código táctico válido.' };
  }
  const parts = cleaned.split('-');
  if (parts.length < 8 || parts[0] !== 'NFC1') {
    return { ok: false, error: 'Formato inválido. Ejemplo: NFC1-ING-1-2-3-1-BA-MB-E-BC-XX' };
  }
  const checksum = parts[parts.length - 1];
  const styleToken = parts[parts.length - 2];
  const mentToken = parts[parts.length - 3];
  const defToken = parts[parts.length - 4];
  const buToken = parts[parts.length - 5];
  const formParts = parts.slice(2, parts.length - 5);
  const body = parts.slice(0, parts.length - 1).join('-');

  if (computeTacticalChecksum(body) !== checksum) {
    return { ok: false, error: 'Código alterado o incompleto (verificación fallida).' };
  }

  const rawFormation = formParts.join('-').replace(/_/g, ' ').replace(/AND/g, '&');
  const candidates = new Map<string, string>();
  for (const key of Object.keys(FORMATION_SLOTS)) {
    candidates.set(key.toUpperCase(), key);
  }
  for (const f of allowedFormations ?? []) {
    candidates.set(f.toUpperCase(), f);
  }
  const resolvedFormation = candidates.get(rawFormation.toUpperCase());
  if (!resolvedFormation) {
    return { ok: false, error: `Formación no reconocida: ${rawFormation}.` };
  }
  if (
    allowedFormations &&
    allowedFormations.length > 0 &&
    !allowedFormations.some((f) => f.toUpperCase() === resolvedFormation.toUpperCase())
  ) {
    return {
      ok: false,
      error: `La formación ${resolvedFormation} no corresponde a esta disciplina.`,
    };
  }

  const buEntry = Object.entries(BUILD_UP_CODE_MAP).find(([, v]) => v === buToken);
  const defEntry = Object.entries(DEFENSE_CODE_MAP).find(([, v]) => v === defToken);
  const mentEntry = Object.entries(MENTALITY_CODE_MAP).find(([, v]) => v === mentToken);
  const styleEntry = Object.entries(VALID_PLAY_STYLE_CODES).find(([, v]) => v === styleToken);

  if (!buEntry || !defEntry || !mentEntry) {
    return { ok: false, error: 'Parámetros tácticos no válidos en el código.' };
  }

  return {
    ok: true,
    data: {
      formation: resolvedFormation,
      buildUpStyle: buEntry[0] as DtBuildUpStyleId,
      defensiveApproach: defEntry[0] as DtDefensiveApproachId,
      mentality: mentEntry[0] as 'Defensiva' | 'Equilibrada' | 'Ofensiva',
      playStyleId: styleEntry?.[0],
    },
  };
}

