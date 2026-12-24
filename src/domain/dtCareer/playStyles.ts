import type {
  DtClub,
  DtPlayer,
  DtPlayerAttributes,
  DtPlayerRole,
  DtPlayStyleId,
} from './types';

export interface DtPlayStyleMeta {
  id: DtPlayStyleId;
  order: number; // 0 (Tiki-Taka) -> 7 (Contraataque)
  label: string;
  shortLabel: string;
  category: 'Posesión' | 'Presión' | 'Equilibrio' | 'Transición';
  tagline: string;
  description: string;
  recommendedMentality: 'Defensiva' | 'Equilibrada' | 'Ofensiva';
  /** Attribute weights summing to ~1.0 used to measure individual player compatibility. */
  attrWeights: Partial<Record<keyof DtPlayerAttributes, number>>;
  /** Live simulation modifiers consumed by matchSimEngine.ts */
  sim: {
    passIntervalBias: number; // -1 = faster passing, +1 = more direct/patient
    pressHeightShift: number; // -12 (low block) .. +14 (high press)
    defensiveLineShift: number; // -10 .. +10
    widthBias: number; // -8 (central) .. +12 (wide)
    longBallBias: number; // 0 .. 0.45
    shotUrgencyBias: number; // 0.8 .. 1.35
    turnoverDefenseBonus: number; // -0.02 .. +0.06
    passSafetyBonus: number; // -0.02 .. +0.06
    staminaCost: number; // 0.88 .. 1.24
  };
  /** Visual flow vectors for the interactive tactics board (normalized 0..100). */
  boardNote: string;
}

export const PLAY_STYLES: DtPlayStyleMeta[] = [
  {
    id: 'TIKI_TAKA',
    order: 0,
    label: 'Tiki-Taka',
    shortLabel: 'Tiki-Taka',
    category: 'Posesión',
    tagline: 'Posesión corta, movilidad constante y triangulaciones a un toque.',
    description:
      'Prioriza la conservación del balón, paredes cortas por el carril central y llegada paciente al área. Favorece jugadores técnicos y de gran visión.',
    recommendedMentality: 'Ofensiva',
    attrWeights: { passing: 0.38, dribbling: 0.28, pace: 0.1, shooting: 0.12, defending: 0.06, physical: 0.06 },
    sim: {
      passIntervalBias: -0.6,
      pressHeightShift: 5,
      defensiveLineShift: 4,
      widthBias: -6,
      longBallBias: 0.02,
      shotUrgencyBias: 0.92,
      turnoverDefenseBonus: 0.02,
      passSafetyBonus: 0.055,
      staminaCost: 1.06,
    },
    boardNote: 'Apoyos cortos y triángulos interiores',
  },
  {
    id: 'POSSESSION_CONTROL',
    order: 1,
    label: 'Juego de Posición',
    shortLabel: 'Posicional',
    category: 'Posesión',
    tagline: 'Circulación ordenada ocupando espacios para desajustar marcas.',
    description:
      'Fija extremos abiertos, atrae presión y filtra pases a jugadores libres entre líneas. Ideal para planteles con buena lectura táctica.',
    recommendedMentality: 'Equilibrada',
    attrWeights: { passing: 0.34, dribbling: 0.22, defending: 0.14, shooting: 0.12, pace: 0.1, physical: 0.08 },
    sim: {
      passIntervalBias: -0.3,
      pressHeightShift: 3,
      defensiveLineShift: 2,
      widthBias: 5,
      longBallBias: 0.06,
      shotUrgencyBias: 0.98,
      turnoverDefenseBonus: 0.025,
      passSafetyBonus: 0.045,
      staminaCost: 1.02,
    },
    boardNote: 'Amplitud para abrir carriles interiores',
  },
  {
    id: 'GEGENPRESS',
    order: 2,
    label: 'Gegenpressing',
    shortLabel: 'Presión Alta',
    category: 'Presión',
    tagline: 'Asfixia tras pérdida para robar cerca del arco rival y rematar rápido.',
    description:
      'Bloque adelantado y acoso inmediato apenas se pierde el balón. Exige gran despliegue físico y velocidad; genera robos altos y ocasiones claras.',
    recommendedMentality: 'Ofensiva',
    attrWeights: { physical: 0.3, pace: 0.26, defending: 0.22, passing: 0.1, shooting: 0.08, dribbling: 0.04 },
    sim: {
      passIntervalBias: -0.4,
      pressHeightShift: 13,
      defensiveLineShift: 9,
      widthBias: 0,
      longBallBias: 0.12,
      shotUrgencyBias: 1.24,
      turnoverDefenseBonus: 0.055,
      passSafetyBonus: 0.0,
      staminaCost: 1.22,
    },
    boardNote: 'Salto agresivo sobre la salida rival',
  },
  {
    id: 'BALANCED_CONTROL',
    order: 3,
    label: 'Control Equilibrado',
    shortLabel: 'Equilibrado',
    category: 'Equilibrio',
    tagline: 'Adaptabilidad total entre posesión paciente y ataque directo.',
    description:
      'Mantiene compactas las líneas de F7 sin exponer la espalda. Permite aprovechar tanto combinaciones cortas como rupturas según la situación.',
    recommendedMentality: 'Equilibrada',
    attrWeights: { passing: 0.2, shooting: 0.18, pace: 0.16, dribbling: 0.16, defending: 0.15, physical: 0.15 },
    sim: {
      passIntervalBias: 0,
      pressHeightShift: 1,
      defensiveLineShift: 0,
      widthBias: 2,
      longBallBias: 0.14,
      shotUrgencyBias: 1.05,
      turnoverDefenseBonus: 0.02,
      passSafetyBonus: 0.02,
      staminaCost: 1.0,
    },
    boardNote: 'Balance entre líneas y cobertura mutua',
  },
  {
    id: 'WING_PLAY',
    order: 4,
    label: 'Bandas y Centros',
    shortLabel: 'Por Bandas',
    category: 'Equilibrio',
    tagline: 'Desbordes por las bandas, diagonales interiores y llegada al segundo palo.',
    description:
      'Aprovecha la amplitud del campo de F7 con carrileros y extremos veloces que buscan el centro raso o el remate cruzado.',
    recommendedMentality: 'Ofensiva',
    attrWeights: { pace: 0.3, dribbling: 0.26, passing: 0.18, shooting: 0.16, physical: 0.06, defending: 0.04 },
    sim: {
      passIntervalBias: -0.2,
      pressHeightShift: 3,
      defensiveLineShift: 1,
      widthBias: 11,
      longBallBias: 0.18,
      shotUrgencyBias: 1.12,
      turnoverDefenseBonus: 0.01,
      passSafetyBonus: 0.015,
      staminaCost: 1.12,
    },
    boardNote: 'Proyección exterior y diagonales al área',
  },
  {
    id: 'DIRECT_VERTICAL',
    order: 5,
    label: 'Vertical Directo',
    shortLabel: 'Vertical',
    category: 'Transición',
    tagline: 'Juego rápido hacia delante, descarga de pívot y remate inmediato.',
    description:
      'Reduce pases innecesarios en campo propio y busca atacar la espalda rival en dos o tres toques. Premia potencia, pase vertical y definición.',
    recommendedMentality: 'Ofensiva',
    attrWeights: { shooting: 0.28, pace: 0.24, physical: 0.22, passing: 0.14, dribbling: 0.06, defending: 0.06 },
    sim: {
      passIntervalBias: -0.5,
      pressHeightShift: 2,
      defensiveLineShift: -2,
      widthBias: -2,
      longBallBias: 0.32,
      shotUrgencyBias: 1.28,
      turnoverDefenseBonus: 0.015,
      passSafetyBonus: -0.005,
      staminaCost: 1.04,
    },
    boardNote: 'Rupturas verticales hacia el 9 de referencia',
  },
  {
    id: 'LOW_BLOCK',
    order: 6,
    label: 'Bloque Bajo y Orden',
    shortLabel: 'Bloque Bajo',
    category: 'Equilibrio',
    tagline: 'Cierre sólido del carril central, disciplina defensiva y desgaste mínimo.',
    description:
      'Protege el área propia con marcaje escalonado y obligando al rival a rematar incómodo. Perfecto para defender ventajas o enfrentar rivales superiores.',
    recommendedMentality: 'Defensiva',
    attrWeights: { defending: 0.38, physical: 0.28, passing: 0.14, pace: 0.08, shooting: 0.08, dribbling: 0.04 },
    sim: {
      passIntervalBias: 0.35,
      pressHeightShift: -10,
      defensiveLineShift: -9,
      widthBias: -5,
      longBallBias: 0.26,
      shotUrgencyBias: 0.96,
      turnoverDefenseBonus: 0.04,
      passSafetyBonus: 0.025,
      staminaCost: 0.88,
    },
    boardNote: 'Embudo defensivo cerrando el eje central',
  },
  {
    id: 'COUNTER_ATTACK',
    order: 7,
    label: 'Contraataque',
    shortLabel: 'Contraataque',
    category: 'Transición',
    tagline: 'Repliegue firme, pases largos al recuperar y transiciones eléctricas.',
    description:
      'Invita al rival a adelantar líneas para castigarlo con lanzamientos largos hacia delanteros rápidos y fuertes en el 1 contra 1.',
    recommendedMentality: 'Defensiva',
    attrWeights: { pace: 0.34, physical: 0.24, shooting: 0.2, defending: 0.12, passing: 0.08, dribbling: 0.02 },
    sim: {
      passIntervalBias: -0.7,
      pressHeightShift: -8,
      defensiveLineShift: -7,
      widthBias: 4,
      longBallBias: 0.44,
      shotUrgencyBias: 1.32,
      turnoverDefenseBonus: 0.038,
      passSafetyBonus: -0.01,
      staminaCost: 0.95,
    },
    boardNote: 'Robo atrás y salida larga directa a gol',
  },
];

export const PLAY_STYLE_MAP: Record<DtPlayStyleId, DtPlayStyleMeta> = PLAY_STYLES.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<DtPlayStyleId, DtPlayStyleMeta>
);

export function getPlayStyleMeta(id?: DtPlayStyleId | null): DtPlayStyleMeta {
  return (id && PLAY_STYLE_MAP[id]) || PLAY_STYLE_MAP.BALANCED_CONTROL;
}

export interface PlayStyleFitResult {
  score: number; // 0..100
  tier: 'Ideal' | 'Compatible' | 'Neutral' | 'Incomodo';
  deltaOvr: number; // -2.0 .. +2.5
  topAttrLabel: string;
}

const ATTR_SHORT: Record<keyof DtPlayerAttributes, string> = {
  pace: 'Ritmo',
  shooting: 'Tiro',
  passing: 'Pase',
  dribbling: 'Regate',
  defending: 'Defensa',
  physical: 'Físico',
};

/**
 * Evaluates how compatible an individual player's stats are with the chosen play style.
 */
export function computePlayerPlayStyleFit(
  player: Pick<DtPlayer, 'ovr' | 'position' | 'attributes'>,
  playStyleId?: DtPlayStyleId | null
): PlayStyleFitResult {
  const style = getPlayStyleMeta(playStyleId);
  const attrs: DtPlayerAttributes = player.attributes ?? {
    pace: player.ovr,
    shooting: player.ovr,
    passing: player.ovr,
    dribbling: player.ovr,
    defending: player.ovr,
    physical: player.ovr,
  };

  let weighted = 0;
  let totalW = 0;
  let bestKey: keyof DtPlayerAttributes = 'passing';
  let bestScore = -1;
  for (const [k, w] of Object.entries(style.attrWeights) as Array<[keyof DtPlayerAttributes, number]>) {
    if (!w) continue;
    const val = attrs[k] ?? player.ovr;
    weighted += val * w;
    totalW += w;
    const contrib = val * w;
    if (contrib > bestScore) {
      bestScore = contrib;
      bestKey = k;
    }
  }
  const styleAvg = totalW > 0 ? weighted / totalW : player.ovr;
  // Relative fit compares the player's style-relevant average against their own overall average
  const playerBaseAvg =
    (attrs.pace + attrs.shooting + attrs.passing + attrs.dribbling + attrs.defending + attrs.physical) / 6;
  const relDiff = styleAvg - playerBaseAvg;
  // Combine style specialization with baseline competence
  const rawScore = 66 + relDiff * 3.1 + (styleAvg - 70) * 0.65;
  const score = Math.max(25, Math.min(99, Math.round(rawScore)));

  if (score >= 78) {
    return { score, tier: 'Ideal', deltaOvr: 2.0, topAttrLabel: ATTR_SHORT[bestKey] };
  }
  if (score >= 63) {
    return { score, tier: 'Compatible', deltaOvr: 1.0, topAttrLabel: ATTR_SHORT[bestKey] };
  }
  if (score >= 48) {
    return { score, tier: 'Neutral', deltaOvr: 0, topAttrLabel: ATTR_SHORT[bestKey] };
  }
  return { score, tier: 'Incomodo', deltaOvr: -1.5, topAttrLabel: ATTR_SHORT[bestKey] };
}

export function computeTeamPlayStyleFit(
  players: Array<Pick<DtPlayer, 'ovr' | 'position' | 'attributes'>>,
  playStyleId?: DtPlayStyleId | null
): number {
  if (players.length === 0) return 60;
  const sum = players.reduce((acc, p) => acc + computePlayerPlayStyleFit(p, playStyleId).score, 0);
  return Math.round(sum / players.length);
}

/**
 * Global Club Star Rating (0.5 to 5.0 in half-star steps, NEVER 0 stars).
 * Anchored globally across all divisions so top 1st Division / champion teams approach 4.5–5.0★
 * and lower 3rd Division clubs sit cleanly around 1.0–2.5★ (floor 0.5★).
 */
export function computeClubStarRating(
  strengthOvr: number,
  allClubs?: ReadonlyArray<Pick<DtClub, 'strengthOvr'>>
): number {
  const safeOvr = Number.isFinite(strengthOvr) ? strengthOvr : 68;
  // Dynamic global anchor when club list is available (keeps spread readable even under compact OVR presets)
  let minRef = 59;
  let maxRef = 83;
  if (allClubs && allClubs.length >= 4) {
    const vals = allClubs.map((c) => c.strengthOvr).filter((v) => Number.isFinite(v));
    if (vals.length >= 4) {
      const obsMin = Math.min(...vals);
      const obsMax = Math.max(...vals);
      // Blend with absolute bounds so a single outlier doesn't crush the whole scale
      minRef = Math.min(obsMin - 2, 62);
      maxRef = Math.max(obsMax + 1, minRef + 14);
    }
  }
  const normalized = (safeOvr - minRef) / Math.max(1, maxRef - minRef);
  // Map 0..1 -> 0.5..5.0 in 0.5 increments, never returning 0
  const scaled = 0.5 + Math.max(0, Math.min(1, normalized)) * 4.5;
  const halfStep = Math.round(scaled * 2) / 2;
  return Math.max(0.5, Math.min(5.0, halfStep));
}

export function formatStarRatingLabel(stars: number): string {
  const clamped = Math.max(0.5, Math.min(5, Math.round(stars * 2) / 2));
  return clamped % 1 === 0 ? `${clamped.toFixed(1)}` : `${clamped.toFixed(1)}`;
}

/**
 * Realistic expected role based on BOTH the player's level/age AND the destination club's global strength.
 * Prevents young or low-OVR players from demanding "Estrella" at top-tier clubs.
 */
export function computeExpectedPlayerRole(params: {
  player: Pick<DtPlayer, 'ovr' | 'age' | 'potential'>;
  targetClub: Pick<DtClub, 'strengthOvr' | 'divisionLevel'>;
  clubSquadOvrs?: number[];
}): DtPlayerRole {
  const { player, targetClub, clubSquadOvrs } = params;
  const squadRefOvr =
    clubSquadOvrs && clubSquadOvrs.length > 0
      ? [...clubSquadOvrs].sort((a, b) => b - a).slice(0, 7).reduce((s, v) => s + v, 0) /
        Math.min(7, clubSquadOvrs.length)
      : targetClub.strengthOvr;
  const diff = player.ovr - squadRefOvr;

  // Very young players with low-to-mid relative level are Promesas, never Estrellas at strong clubs
  if (player.age <= 20 && diff <= -3) {
    return 'Promesa';
  }
  if (diff >= 3.5 && player.ovr >= 74) {
    return 'Estrella';
  }
  // In a smaller / 3rd div club, a solid player clearly above squad avg can be Estrella
  if (targetClub.divisionLevel === 3 && diff >= 4 && player.ovr >= 68) {
    return 'Estrella';
  }
  if (diff >= -1.5) {
    return 'Titular';
  }
  if (player.age <= 21 && player.potential >= squadRefOvr + 1) {
    return 'Promesa';
  }
  if (diff >= -6) {
    return 'Rotación';
  }
  return player.age <= 22 ? 'Promesa' : 'Rotación';
}
