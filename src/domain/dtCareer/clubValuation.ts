import type {
  ChampionshipMvpVoteRecord,
  DisciplineId,
  DisciplineTotyConfig,
  Match,
  MvpVoteRecord,
  OvrCalibrationConfig,
  Player,
  PositionAwardVoteRecord,
  SportType,
  Team,
  TotyBallotRecord,
} from '../../types/tournament';
import { computeCommunityToty, matchPlayerToPositionKey } from '../awardsEngine';
import { calculateExactAgeFromDob, normalizeSearchText } from '../tursoHelpers';
import {
  getDivisionBoundsForLevel,
  normalizeOvrCalibrationConfig,
} from './ovrCalibrationConfig';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type ClubExpectations,
  type DtCareerState,
  type DtClub,
  type DtDisciplineGroup,
  type DtKitPattern,
  type DtPlayer,
  type DtPlayerAttributes,
  type DtPlayerRole,
  type DtSeasonAwards,
  type DtSpecialTask,
  type DtTacticalPreset,
  type DtTactics,
  type ExpectationLevel,
} from './types';
import {
  getDefaultInstructionForPosition,
  getFormationSlots,
  getInstructionCategoryForPosition,
  isGoalkeeperPositionText,
  resolvePlayerInstruction,
  type SlotRoleGroup,
} from './tacticsCatalog';

export interface DtValuationAwardsSummary {
  totyWinnerIds?: string[];
  totyRunnerUpIds?: string[];
  totyVoteCounts?: Record<string, number>;
  championshipMvpCounts?: Record<string, number>;
  positionAwardCounts?: Record<string, number>;
  matchMvpCounts?: Record<string, number>;
  customTotyCardPlayerIds?: string[];
  /** Exact current age in years derived server-side from registered fechaNacimiento. */
  playerAgesById?: Record<string, number>;
  /** Official TOTY 2026 winning slot positionKey per winning playerId. */
  totyWinnerPositionsByPlayerId?: Record<string, string>;
  /** Primary community-voted positionKey from TOTY ballots & Position Awards. */
  totyVotedPositionsByPlayerId?: Record<string, string>;
}

export interface DtValuationAwardsContext {
  totyBallots?: TotyBallotRecord[];
  totyConfigs?: Partial<Record<DisciplineId, DisciplineTotyConfig>>;
  mvpVotes?: MvpVoteRecord[];
  championshipMvpVotes?: ChampionshipMvpVoteRecord[];
  positionAwardVotes?: PositionAwardVoteRecord[];
  totyPlayerCards?: Record<string, string>;
  awardsSummary?: DtValuationAwardsSummary;
  /** Admin-editable global OVR balance bounds, factor weights, and per-player manual overrides. */
  ovrConfig?: OvrCalibrationConfig;
}

export const CURRENT_OVR_CALIBRATION_VERSION = 8;

function clampAttr(v: number): number {
  return Math.max(38, Math.min(96, Math.round(v)));
}

export function generatePlayerAttributes(
  sportType: SportType,
  position: string,
  ovr: number,
  seed: number
): DtPlayerAttributes {
  const j = (offset: number) => (((seed + offset * 37) % 7) - 3); // -3..+3
  const cat = getInstructionCategoryForPosition(sportType, position);

  if (sportType === 'futbol7') {
    if (cat === 'PORTERO') {
      return {
        pace: clampAttr(ovr - 8 + j(1)),
        shooting: clampAttr(ovr - 22 + j(2)),
        passing: clampAttr(ovr - 3 + j(3)),
        dribbling: clampAttr(ovr - 14 + j(4)),
        defending: clampAttr(ovr + 5 + j(5)),
        physical: clampAttr(ovr + 2 + j(6)),
      };
    }
    if (cat === 'DEFENSA') {
      return {
        pace: clampAttr(ovr - 1 + j(1)),
        shooting: clampAttr(ovr - 11 + j(2)),
        passing: clampAttr(ovr - 1 + j(3)),
        dribbling: clampAttr(ovr - 5 + j(4)),
        defending: clampAttr(ovr + 5 + j(5)),
        physical: clampAttr(ovr + 4 + j(6)),
      };
    }
    if (cat === 'MEDIOCAMPO') {
      return {
        pace: clampAttr(ovr + 1 + j(1)),
        shooting: clampAttr(ovr - 1 + j(2)),
        passing: clampAttr(ovr + 5 + j(3)),
        dribbling: clampAttr(ovr + 4 + j(4)),
        defending: clampAttr(ovr - 2 + j(5)),
        physical: clampAttr(ovr + 1 + j(6)),
      };
    }
    // ATAQUE
    return {
      pace: clampAttr(ovr + 4 + j(1)),
      shooting: clampAttr(ovr + 6 + j(2)),
      passing: clampAttr(ovr - 2 + j(3)),
      dribbling: clampAttr(ovr + 4 + j(4)),
      defending: clampAttr(ovr - 16 + j(5)),
      physical: clampAttr(ovr - 1 + j(6)),
    };
  }

  if (sportType === 'basquetbol' || sportType === 'basquetbol3x3') {
    if (cat === 'DEFENSA') {
      return {
        pace: clampAttr(ovr - 4 + j(1)),
        shooting: clampAttr(ovr + 2 + j(2)),
        passing: clampAttr(ovr - 3 + j(3)),
        dribbling: clampAttr(ovr - 5 + j(4)),
        defending: clampAttr(ovr + 5 + j(5)),
        physical: clampAttr(ovr + 6 + j(6)),
      };
    }
    if (cat === 'MEDIOCAMPO') {
      return {
        pace: clampAttr(ovr + 4 + j(1)),
        shooting: clampAttr(ovr + 1 + j(2)),
        passing: clampAttr(ovr + 6 + j(3)),
        dribbling: clampAttr(ovr + 5 + j(4)),
        defending: clampAttr(ovr - 2 + j(5)),
        physical: clampAttr(ovr - 2 + j(6)),
      };
    }
    return {
      pace: clampAttr(ovr + 3 + j(1)),
      shooting: clampAttr(ovr + 6 + j(2)),
      passing: clampAttr(ovr + 1 + j(3)),
      dribbling: clampAttr(ovr + 3 + j(4)),
      defending: clampAttr(ovr - 1 + j(5)),
      physical: clampAttr(ovr + 1 + j(6)),
    };
  }

  // Voleibol
  if (cat === 'PORTERO') {
    return {
      pace: clampAttr(ovr + 4 + j(1)),
      shooting: clampAttr(ovr - 10 + j(2)),
      passing: clampAttr(ovr + 5 + j(3)),
      dribbling: clampAttr(ovr + 3 + j(4)),
      defending: clampAttr(ovr + 6 + j(5)),
      physical: clampAttr(ovr - 2 + j(6)),
    };
  }
  if (cat === 'DEFENSA') {
    return {
      pace: clampAttr(ovr - 1 + j(1)),
      shooting: clampAttr(ovr + 2 + j(2)),
      passing: clampAttr(ovr - 2 + j(3)),
      dribbling: clampAttr(ovr - 3 + j(4)),
      defending: clampAttr(ovr + 6 + j(5)),
      physical: clampAttr(ovr + 5 + j(6)),
    };
  }
  if (cat === 'MEDIOCAMPO') {
    return {
      pace: clampAttr(ovr + 2 + j(1)),
      shooting: clampAttr(ovr - 2 + j(2)),
      passing: clampAttr(ovr + 7 + j(3)),
      dribbling: clampAttr(ovr + 5 + j(4)),
      defending: clampAttr(ovr - 1 + j(5)),
      physical: clampAttr(ovr + j(6)),
    };
  }
  return {
    pace: clampAttr(ovr + 3 + j(1)),
    shooting: clampAttr(ovr + 6 + j(2)),
    passing: clampAttr(ovr - 1 + j(3)),
    dribbling: clampAttr(ovr + 2 + j(4)),
    defending: clampAttr(ovr + 1 + j(5)),
    physical: clampAttr(ovr + 4 + j(6)),
  };
}

export function ensurePlayerAttributes(
  player: Pick<DtPlayer, 'id' | 'name' | 'position' | 'ovr' | 'attributes'>,
  sportType: SportType = 'futbol7'
): DtPlayerAttributes {
  if (player.attributes) return player.attributes;
  return generatePlayerAttributes(
    sportType,
    player.position,
    player.ovr,
    hashSeed(`${player.id}-${player.name}`)
  );
}

export interface PositionAffinityInfo {
  level: 'NATURAL' | 'ADAPTABLE' | 'OUT_OF_POSITION';
  multiplier: number;
  label: string;
}

export function getPositionAffinity(
  sportType: SportType,
  playerPosition: string,
  slotRoleGroup?: SlotRoleGroup,
  slotIndex: number = -1
): PositionAffinityInfo {
  const playerCat = getInstructionCategoryForPosition(sportType, playerPosition);
  const slotCat = getInstructionCategoryForPosition(sportType, undefined, slotRoleGroup, slotIndex);
  if (playerCat === slotCat) {
    return { level: 'NATURAL', multiplier: 1.0, label: 'Natural' };
  }
  if (sportType === 'futbol7' && (playerCat === 'PORTERO' || slotCat === 'PORTERO')) {
    return { level: 'OUT_OF_POSITION', multiplier: 0.68, label: 'Fuera de puesto' };
  }
  const order: Record<string, number> = {
    PORTERO: 0,
    DEFENSA: 1,
    MEDIOCAMPO: 2,
    ATAQUE: 3,
  };
  const dist = Math.abs((order[playerCat] ?? 2) - (order[slotCat] ?? 2));
  if (dist === 1) {
    return { level: 'ADAPTABLE', multiplier: 0.94, label: 'Adaptable' };
  }
  return { level: 'OUT_OF_POSITION', multiplier: 0.82, label: 'Fuera de puesto' };
}

export interface PlayerFormInfo {
  state: 'EN_RACHA' | 'NORMAL' | 'BAJO';
  ovrDelta: number;
  label: string;
  avgRating: number;
}

export function getPlayerFormInfo(
  input?: number[] | Pick<DtPlayer, 'recentRatings'>
): PlayerFormInfo {
  const recentRatings = Array.isArray(input) ? input : input?.recentRatings;
  const sample = (recentRatings ?? []).slice(-3);
  if (sample.length < 2) {
    return { state: 'NORMAL', ovrDelta: 0, label: 'Estable', avgRating: sample[0] ?? 6.7 };
  }
  const avg = sample.reduce((acc, r) => acc + r, 0) / sample.length;
  const rounded = Math.round(avg * 10) / 10;
  if (avg >= 7.5) {
    return { state: 'EN_RACHA', ovrDelta: 2, label: 'En racha', avgRating: rounded };
  }
  if (avg <= 5.95) {
    return { state: 'BAJO', ovrDelta: -2, label: 'Bajo nivel', avgRating: rounded };
  }
  return { state: 'NORMAL', ovrDelta: 0, label: 'Estable', avgRating: rounded };
}

export function buildDefaultTacticalPresets(
  sportType: SportType,
  baseFormation: string,
  baseTasks: DtSpecialTask[] = []
): DtTacticalPreset[] {
  const formations = getSportFormations(sportType);
  const attackFormation = formations[formations.length - 1] ?? baseFormation;
  const defenseFormation = formations[1] ?? baseFormation;
  return [
    {
      id: 'preset-control',
      name: 'Control',
      formation: baseFormation,
      mentality: 'Equilibrada',
      specialTasks: baseTasks.map((t) => ({ ...t })),
    },
    {
      id: 'preset-ataque',
      name: 'Ofensiva total',
      formation: attackFormation,
      mentality: 'Ofensiva',
      specialTasks: baseTasks.map((t) => ({ ...t })),
    },
    {
      id: 'preset-cerrar',
      name: 'Cerrar partido',
      formation: defenseFormation,
      mentality: 'Defensiva',
      specialTasks: baseTasks.map((t) => ({ ...t })),
    },
  ];
}

/**
 * Ensures a club's starting lineup always has the full `startersCount` valid squad
 * members (preserving existing starters at their current tactical slot indices) and
 * automatically fills any vacated slots (e.g. after a transfer, swap, loan, or release)
 * with the best positional replacement from the remaining squad.
 */
export function reconcileClubLineup(
  tactics: DtTactics,
  clubSquad: DtPlayer[],
  disciplineGroup: DtDisciplineGroup
): DtTactics {
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];
  const targetCount = Math.min(meta.startersCount, clubSquad.length);
  const squadMap = new Map(clubSquad.map((p) => [p.id, p]));
  const slots = getFormationSlots(meta.sportType, tactics.formation);

  // Preserve valid starters at their original slot indices (no duplicates)
  const placed: Array<string | null> = Array.from({ length: targetCount }, () => null);
  const usedIds = new Set<string>();

  for (let i = 0; i < Math.min(tactics.starterIds.length, targetCount); i += 1) {
    const pid = tactics.starterIds[i];
    if (pid && squadMap.has(pid) && !usedIds.has(pid)) {
      placed[i] = pid;
      usedIds.add(pid);
    }
  }
  // If any extra valid starter existed beyond targetCount (shouldn't happen, safety fallback)
  for (let i = targetCount; i < tactics.starterIds.length; i += 1) {
    const pid = tactics.starterIds[i];
    const emptyIdx = placed.indexOf(null);
    if (emptyIdx === -1) break;
    if (pid && squadMap.has(pid) && !usedIds.has(pid)) {
      placed[emptyIdx] = pid;
      usedIds.add(pid);
    }
  }

  // Fill every vacated slot with the best positional fit from remaining squad
  for (let slotIdx = 0; slotIdx < targetCount; slotIdx += 1) {
    if (placed[slotIdx] !== null) continue;
    const slot = slots[slotIdx];
    const remaining = clubSquad.filter((p) => !usedIds.has(p.id));
    if (remaining.length === 0) break;

    remaining.sort((a, b) => {
      const affA = getPositionAffinity(meta.sportType, a.position, slot?.roleGroup, slotIdx).multiplier;
      const affB = getPositionAffinity(meta.sportType, b.position, slot?.roleGroup, slotIdx).multiplier;
      const scoreA = affA * 100 + a.ovr + (a.injuredDaysRemaining === 0 ? 35 : 0);
      const scoreB = affB * 100 + b.ovr + (b.injuredDaysRemaining === 0 ? 35 : 0);
      return scoreB - scoreA || b.ovr - a.ovr;
    });

    const replacement = remaining[0];
    if (replacement) {
      placed[slotIdx] = replacement.id;
      usedIds.add(replacement.id);
    }
  }

  const nextStarterIds = placed.filter((id): id is string => Boolean(id));
  const starterSet = new Set(nextStarterIds);
  const nextBenchIds = clubSquad.filter((p) => !starterSet.has(p.id)).map((p) => p.id);

  // Reconcile per-starter instructions with their actual slot role
  const taskMap = new Map(
    (tactics.specialTasks ?? []).map((t) => [t.playerId, t.instruction ?? t.task ?? ''])
  );
  const nextStarterTasks: DtSpecialTask[] = nextStarterIds.map((pid, idx) => {
    const p = squadMap.get(pid);
    const slot = slots[idx];
    const resolved = resolvePlayerInstruction(
      meta.sportType,
      taskMap.get(pid),
      p?.position,
      slot?.roleGroup,
      idx
    );
    return { playerId: pid, instruction: resolved.id };
  });
  const preservedBenchTasks = (tactics.specialTasks ?? []).filter(
    (t) => !starterSet.has(t.playerId) && squadMap.has(t.playerId)
  );
  const nextSpecialTasks = [...nextStarterTasks, ...preservedBenchTasks];

  // Repair captain & set-piece takers if any previous holder left the club
  const starterPlayers = nextStarterIds
    .map((pid) => squadMap.get(pid))
    .filter((p): p is DtPlayer => Boolean(p));
  const outfieldStarters = starterPlayers.filter(
    (p, idx) => !(meta.sportType === 'futbol7' && (idx === 0 || p.position === 'POR'))
  );
  const fallbackCap = starterPlayers[0]?.id ?? clubSquad[0]?.id;
  const fallbackPen =
    [...outfieldStarters].sort(
      (a, b) =>
        ensurePlayerAttributes(b, meta.sportType).shooting -
        ensurePlayerAttributes(a, meta.sportType).shooting
    )[0]?.id ?? fallbackCap;
  const fallbackCorner =
    [...outfieldStarters].sort(
      (a, b) =>
        ensurePlayerAttributes(b, meta.sportType).passing -
        ensurePlayerAttributes(a, meta.sportType).passing
    )[0]?.id ?? fallbackPen;

  return {
    ...tactics,
    starterIds: nextStarterIds,
    benchIds: nextBenchIds,
    specialTasks: nextSpecialTasks,
    captainId: tactics.captainId && squadMap.has(tactics.captainId) ? tactics.captainId : fallbackCap,
    penaltyTakerId:
      tactics.penaltyTakerId && squadMap.has(tactics.penaltyTakerId)
        ? tactics.penaltyTakerId
        : fallbackPen,
    freeKickTakerId:
      tactics.freeKickTakerId && squadMap.has(tactics.freeKickTakerId)
        ? tactics.freeKickTakerId
        : fallbackPen,
    cornerTakerId:
      tactics.cornerTakerId && squadMap.has(tactics.cornerTakerId)
        ? tactics.cornerTakerId
        : fallbackCorner,
    presets:
      tactics.presets && tactics.presets.length > 0
        ? tactics.presets
        : buildDefaultTacticalPresets(meta.sportType, tactics.formation, nextStarterTasks),
    activePresetId: tactics.activePresetId ?? 'preset-control',
  };
}

export interface Team2026PerformanceProfile {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  gc: number;
  dg: number;
  cleanSheets: number;
  stageRank: number; // 0=Grupos .. 6=Campeón
  stageLabel: string;
  stageBonus: number;
  performanceOvr: number;
}

const FIRST_NAMES_M = [
  'Matías', 'Benjamín', 'Vicente', 'Martín', 'Joaquín', 'Lucas', 'Tomás',
  'Diego', 'Sebastián', 'Nicolás', 'Felipe', 'Ignacio', 'Cristóbal', 'Agustín',
  'Gabriel', 'Maximiliano', 'Rodrigo', 'Bastián', 'Fabián', 'Esteban',
];

const FIRST_NAMES_F = [
  'Valentina', 'Sofía', 'Camila', 'Isidora', 'Antonia', 'Catalina', 'Fernanda',
  'Constanza', 'Javiera', 'Francisca', 'Martina', 'Emilia', 'Florencia', 'Maite',
  'Trinidad', 'Amanda', 'Josefa', 'Rocío', 'Daniela', 'Belén',
];

const LAST_NAMES = [
  'Rojas', 'Muñoz', 'Díaz', 'Soto', 'Contreras', 'Silva', 'Martínez',
  'Sepúlveda', 'Morales', 'Rodríguez', 'López', 'Fuentes', 'Hernández',
  'Torres', 'Araya', 'Flores', 'Espinoza', 'Valenzuela', 'Castillo', 'Ramírez',
  'Vargas', 'Reyes', 'Gutiérrez', 'Castro', 'Pizarro', 'Navarro', 'Carrasco',
];

export interface ClubColorSwatch {
  hex: string;
  name: string;
}

export const CLUB_COLOR_SWATCHES: ClubColorSwatch[] = [
  { hex: '#707ef9', name: 'Índigo UFRO' },
  { hex: '#1d4ed8', name: 'Azul Real' },
  { hex: '#0284c7', name: 'Celeste Andino' },
  { hex: '#0ea5e9', name: 'Cian Eléctrico' },
  { hex: '#0d9488', name: 'Turquesa Sur' },
  { hex: '#10b981', name: 'Esmeralda' },
  { hex: '#15803d', name: 'Verde Bosque' },
  { hex: '#84cc16', name: 'Lima Vivo' },
  { hex: '#eab308', name: 'Amarillo Oro' },
  { hex: '#f59e0b', name: 'Ámbar Sol' },
  { hex: '#f97316', name: 'Naranja Fuego' },
  { hex: '#ea580c', name: 'Cobre Araucanía' },
  { hex: '#dc2626', name: 'Rojo Pasión' },
  { hex: '#991b1b', name: 'Granate Clásico' },
  { hex: '#e11d48', name: 'Carmesí' },
  { hex: '#ec4899', name: 'Fucsia Vibrante' },
  { hex: '#a855f7', name: 'Púrpura Nocturno' },
  { hex: '#6d28d9', name: 'Violeta Profundo' },
  { hex: '#312e81', name: 'Azul Marino' },
  { hex: '#1e293b', name: 'Grafito Oscuro' },
  { hex: '#475569', name: 'Acero Titanio' },
  { hex: '#94a3b8', name: 'Plata Metálico' },
  { hex: '#f8fafc', name: 'Blanco Nieve' },
  { hex: '#d97706', name: 'Bronce Dorado' },
];

const CLUB_COLOR_PALETTE = CLUB_COLOR_SWATCHES.map((s) => s.hex);

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#707ef9').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return [112, 126, 249];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const rMean = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db
  );
}

export function getContrastTextColor(bgHex: string): '#050507' | '#ffffff' {
  const [r, g, b] = parseHexRgb(bgHex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#050507' : '#ffffff';
}

export function pickContrastingAwayColor(primaryHex: string): string {
  const candidates = ['#f8fafc', '#eab308', '#1e293b', '#0ea5e9', '#dc2626', '#10b981'];
  let best = candidates[0];
  let bestDist = -1;
  for (const c of candidates) {
    const d = colorDistance(primaryHex, c);
    if (d > bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

export function resolveNonClashingKitColors(params: {
  homePrimary: string;
  awayPrimary: string;
  awayAlternate?: string;
}): { homeColor: string; awayColor: string; awayUsedAlternate: boolean } {
  const MIN_CONTRAST_DISTANCE = 145;
  const { homePrimary, awayPrimary, awayAlternate } = params;

  if (colorDistance(homePrimary, awayPrimary) >= MIN_CONTRAST_DISTANCE) {
    return { homeColor: homePrimary, awayColor: awayPrimary, awayUsedAlternate: false };
  }

  if (
    awayAlternate &&
    colorDistance(homePrimary, awayAlternate) >= MIN_CONTRAST_DISTANCE
  ) {
    return { homeColor: homePrimary, awayColor: awayAlternate, awayUsedAlternate: true };
  }

  const fallbacks = ['#f8fafc', '#eab308', '#0ea5e9', '#1e293b', '#ec4899', '#10b981'];
  let best = fallbacks[0];
  let bestDist = -1;
  for (const fb of fallbacks) {
    const d = colorDistance(homePrimary, fb);
    if (d > bestDist) {
      bestDist = d;
      best = fb;
    }
  }
  return { homeColor: homePrimary, awayColor: best, awayUsedAlternate: true };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getDivisionFromDisciplineId(disciplineId: DisciplineId): 1 | 2 | 3 {
  if (disciplineId === 'f7-h-2') return 2;
  if (disciplineId === 'f7-h-3') return 3;
  return 1;
}

export function getCareerYearsTotal(career: string): number {
  const c = career.toLowerCase();
  if (c.includes('medicina') || c.includes('odontología')) return 7;
  if (
    c.includes('derecho') ||
    c.includes('ingeniería civil') ||
    c.includes('bioquímica') ||
    c.includes('química y farmacia') ||
    c.includes('agronomía') ||
    c.includes('biotecnología')
  ) {
    return 6;
  }
  if (c.includes('bachillerato')) return 2;
  if (c.includes('técnico')) return 3;
  return 5;
}

export function clampExpectation(n: number): ExpectationLevel {
  return Math.max(0, Math.min(4, Math.round(n))) as ExpectationLevel;
}

export function estimateClubExpectations(
  team: Team,
  strengthOvr: number,
  divisionLevel: 1 | 2 | 3
): ClubExpectations {
  const carrera = team.carrera.toLowerCase();
  const nombre = team.nombre.toLowerCase();

  let sporting = divisionLevel === 1 ? 2.5 : divisionLevel === 2 ? 1.8 : 1.1;
  if (strengthOvr >= 75) sporting += 1.35;
  else if (strengthOvr >= 70) sporting += 0.85;
  else if (strengthOvr >= 65) sporting += 0.35;
  else if (strengthOvr <= 58) sporting -= 0.7;

  if (
    carrera.includes('educación física') ||
    carrera.includes('kinesiología') ||
    nombre.includes('ef') ||
    nombre.includes('kine')
  ) {
    sporting += 1.15;
  }
  if (team.logrosAnteriores && team.logrosAnteriores.trim().length > 4) {
    sporting += 0.55;
  }

  let fans = divisionLevel === 1 ? 2.2 : 1.5;
  if (
    carrera.includes('educación física') ||
    carrera.includes('derecho') ||
    carrera.includes('ingeniería civil') ||
    carrera.includes('medicina') ||
    carrera.includes('enfermería')
  ) {
    fans += 0.9;
  }
  if (strengthOvr >= 73) fans += 0.75;

  let financial = 2.0;
  if (
    carrera.includes('comercial') ||
    carrera.includes('contador') ||
    carrera.includes('derecho') ||
    carrera.includes('industrial') ||
    carrera.includes('civil') ||
    carrera.includes('medicina') ||
    carrera.includes('odontología')
  ) {
    financial += 1.2;
  } else if (carrera.includes('pedagogía') || carrera.includes('trabajo social')) {
    financial -= 0.4;
  }

  return {
    sporting: clampExpectation(sporting),
    fans: clampExpectation(fans),
    financial: clampExpectation(financial),
  };
}

export function computeInitialBudget(
  team: Team,
  strengthOvr: number,
  divisionLevel: 1 | 2 | 3
): number {
  const divBase = divisionLevel === 1 ? 180_000 : divisionLevel === 2 ? 120_000 : 80_000;
  const ovrBonus = Math.max(0, strengthOvr - 64) * 14_000;
  const c = team.carrera.toLowerCase();
  const careerBonus =
    c.includes('comercial') ||
    c.includes('industrial') ||
    c.includes('civil') ||
    c.includes('medicina') ||
    c.includes('odontología') ||
    c.includes('derecho')
      ? 90_000
      : 20_000;

  const raw = divBase + ovrBonus + careerBonus;
  return Math.round(raw / 10_000) * 10_000;
}

function get2026MatchWinnerId(m: Match): string | null {
  if (m.homeScore > m.awayScore) return m.homeTeamId;
  if (m.awayScore > m.homeScore) return m.awayTeamId;
  if (m.penaltyScore) {
    if (m.penaltyScore.home > m.penaltyScore.away) return m.homeTeamId;
    if (m.penaltyScore.away > m.penaltyScore.home) return m.awayTeamId;
  }
  return null;
}

/**
 * Evaluates a team's authentic 2026 championship campaign:
 * - Highest tournament instance reached (Campeón, Subcampeón, 3er Lugar, Semifinal, Cuartos, Octavos, Grupos)
 * - Win/Draw/Loss record and points per game
 * - Goals/Points scored, conceded, goal differential, and clean sheets
 */
export function computeTeam2026Profile(
  team: Team,
  allMatches: Match[],
  sportType: SportType,
  ovrConfig?: OvrCalibrationConfig
): Team2026PerformanceProfile {
  const playedMatches = allMatches.filter(
    (m) =>
      m.status === 'FINALIZADO' &&
      (m.homeTeamId === team.id || m.awayTeamId === team.id)
  );

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let gf = 0;
  let gc = 0;
  let cleanSheets = 0;

  // Stage rank: 0 Grupos, 1 Octavos, 2 Cuartos, 3 Semifinal, 4 Tercer Lugar, 5 Subcampeón, 6 Campeón
  let stageRank = 0;

  for (const m of playedMatches) {
    const isHome = m.homeTeamId === team.id;
    const own = isHome ? m.homeScore : m.awayScore;
    const opp = isHome ? m.awayScore : m.homeScore;
    gf += own;
    gc += opp;
    if (opp === 0) cleanSheets += 1;

    const winnerId = get2026MatchWinnerId(m);
    const won = winnerId === team.id;
    const lost = winnerId !== null && winnerId !== team.id;
    if (won) wins += 1;
    else if (lost) losses += 1;
    else draws += 1;

    if (m.fase === 'Final') {
      stageRank = Math.max(stageRank, won ? 6 : 5);
    } else if (m.fase === 'Tercer Lugar') {
      stageRank = Math.max(stageRank, won ? 4 : 3);
    } else if (m.fase === 'Semifinal') {
      stageRank = Math.max(stageRank, 3);
    } else if (m.fase === 'Cuartos') {
      stageRank = Math.max(stageRank, 2);
    } else if (m.fase === 'Octavos') {
      stageRank = Math.max(stageRank, 1);
    }
  }

  // Also check historical logrosAnteriores text if match records are incomplete
  const logros = (team.logrosAnteriores ?? '').toLowerCase();
  if (stageRank === 0 && logros) {
    if (logros.includes('campeón') || logros.includes('campeon') || logros.includes('1°')) {
      stageRank = 6;
    } else if (logros.includes('subcampeón') || logros.includes('final')) {
      stageRank = 5;
    } else if (logros.includes('tercer') || logros.includes('3°')) {
      stageRank = 4;
    } else if (logros.includes('semifinal')) {
      stageRank = 3;
    } else if (logros.includes('cuartos')) {
      stageRank = 2;
    }
  }

  const normOvrCfg = normalizeOvrCalibrationConfig(ovrConfig);
  const stageWeight = normOvrCfg.weights.stageWeight;
  const stageMeta: Record<number, { label: string; bonus: number }> = {
    6: { label: 'Campeón 2026', bonus: 5.0 * stageWeight },
    5: { label: 'Subcampeón 2026', bonus: 3.8 * stageWeight },
    4: { label: '3er Lugar 2026', bonus: 3.0 * stageWeight },
    3: { label: 'Semifinalista 2026', bonus: 2.2 * stageWeight },
    2: { label: 'Cuartos 2026', bonus: 1.4 * stageWeight },
    1: { label: 'Octavos 2026', bonus: 0.7 * stageWeight },
    0: { label: 'Fase de Grupos 2026', bonus: 0 },
  };

  const divLevel = getDivisionFromDisciplineId(team.disciplineId);
  const divBounds = getDivisionBoundsForLevel(normOvrCfg, divLevel);
  const baseMid = Math.round((divBounds.minFloor + divBounds.nonTotyMax) / 2);
  const divBase =
    team.disciplineId === 'f7-h-1'
      ? baseMid - 2
      : team.disciplineId === 'f7-h-2'
        ? baseMid - 3
        : team.disciplineId === 'f7-h-3'
          ? baseMid - 3
          : baseMid - 3;

  const played = playedMatches.length;
  const dg = gf - gc;

  let recordAdj = 0;
  let scoringAdj = 0;
  if (played > 0) {
    const ppg = (wins * 3 + draws) / played; // 0..3
    // 1.45 ppg is neutral; 3.0 ppg gives +3.3, 0 ppg gives -3.0
    recordAdj = (ppg - 1.45) * 2.1;

    const dgPerGame = dg / played;
    const gfPerGame = gf / played;
    if (sportType === 'futbol7') {
      scoringAdj =
        Math.max(-2.0, Math.min(2.4, dgPerGame * 0.62)) +
        Math.max(-0.6, Math.min(1.0, (gfPerGame - 1.8) * 0.35));
    } else if (sportType === 'basquetbol' || sportType === 'basquetbol3x3') {
      const scale = sportType === 'basquetbol3x3' ? 0.25 : 0.11;
      scoringAdj = Math.max(-2.2, Math.min(2.6, dgPerGame * scale));
    } else {
      scoringAdj = Math.max(-2.0, Math.min(2.5, dgPerGame * 1.0));
    }
  } else {
    const seed = hashSeed(team.id + team.nombre);
    recordAdj = ((seed % 7) - 3) * 0.65;
  }

  const tinyTiebreak = ((hashSeed(team.id) % 5) - 2) * 0.25;
  const rawOvr = divBase + stageMeta[stageRank].bonus + recordAdj + scoringAdj + tinyTiebreak;

  // Cohesive university band driven by admin OVR config (defaults 67..80 in Primera)
  const minFloor = Math.min(divBounds.nonTotyMax - 2, divBounds.minFloor + 1);
  const maxCeil = Math.max(minFloor + 2, divBounds.nonTotyMax - 1);
  const performanceOvr = Math.max(minFloor, Math.min(maxCeil, Math.round(rawOvr)));

  return {
    played,
    wins,
    draws,
    losses,
    gf,
    gc,
    dg,
    cleanSheets,
    stageRank,
    stageLabel: stageMeta[stageRank].label,
    stageBonus: stageMeta[stageRank].bonus,
    performanceOvr,
  };
}

export function getSportPositions(sportType: SportType): string[] {
  if (sportType === 'futbol7') return ['POR', 'DEF', 'MED', 'DEL'];
  if (sportType === 'basquetbol') return ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];
  if (sportType === 'basquetbol3x3') return ['Base', 'Alero', 'Pívot'];
  return ['Armador', 'Punta', 'Central', 'Opuesto', 'Líbero'];
}

const GENERIC_POSITION_LABELS = new Set<string>([
  '',
  '-',
  'n/a',
  'na',
  'tbd',
  'por definir',
  'sin definir',
  'sin posicion',
  'ninguna',
  'jugador',
  'jugadora',
  'deportista',
  'integrante',
]);

export function isGenericPositionText(rawPos: string | undefined | null): boolean {
  const norm = (rawPos || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return GENERIC_POSITION_LABELS.has(norm);
}

/**
 * Maps a canonical awards/TOTY positionKey (e.g. 'arquero', 'defensa', 'ala_pivot', 'armador')
 * or slot key (e.g. 'defensa_1', 'punta_2') to the sport's canonical NOT F.C position string.
 */
export function mapAwardsPositionKeyToDtPosition(
  positionKey: string | undefined | null,
  sportType: SportType
): string | null {
  if (!positionKey || typeof positionKey !== 'string') return null;
  const cleaned = positionKey
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/_\d+$/, '');

  if (sportType === 'futbol7') {
    if (cleaned === 'arquero' || cleaned === 'portero' || cleaned === 'por' || cleaned === 'arq') {
      return 'POR';
    }
    if (cleaned === 'defensa' || cleaned === 'def') return 'DEF';
    if (cleaned === 'mediocampista' || cleaned === 'medio' || cleaned === 'med') return 'MED';
    if (cleaned === 'delantero' || cleaned === 'delantera' || cleaned === 'del') return 'DEL';
    const matched = matchPlayerToPositionKey(cleaned, 'futbol7');
    if (matched && matched !== cleaned) {
      return mapAwardsPositionKeyToDtPosition(matched, 'futbol7');
    }
    return null;
  }

  if (sportType === 'basquetbol') {
    const map: Record<string, string> = {
      base: 'Base',
      escolta: 'Escolta',
      alero: 'Alero',
      ala_pivot: 'Ala-Pívot',
      'ala-pivot': 'Ala-Pívot',
      pivot: 'Pívot',
    };
    if (map[cleaned]) return map[cleaned];
    const matched = matchPlayerToPositionKey(cleaned, 'basquetbol');
    return matched ? map[matched] ?? null : null;
  }

  if (sportType === 'basquetbol3x3') {
    const map: Record<string, string> = {
      base: 'Base',
      escolta: 'Base',
      alero: 'Alero',
      ala_pivot: 'Pívot',
      pivot: 'Pívot',
    };
    if (map[cleaned]) return map[cleaned];
    const matched = matchPlayerToPositionKey(cleaned, 'basquetbol3x3');
    return matched ? map[matched] ?? null : null;
  }

  // voleibol
  const voleyMap: Record<string, string> = {
    armador: 'Armador',
    punta: 'Punta',
    central: 'Central',
    opuesto: 'Opuesto',
    libero: 'Líbero',
  };
  if (voleyMap[cleaned]) return voleyMap[cleaned];
  const matched = matchPlayerToPositionKey(cleaned, 'voleibol');
  return matched ? voleyMap[matched] ?? null : null;
}

/**
 * Parses an explicit registered web `posicion` into a canonical NOT F.C position,
 * returning null if blank or generic (e.g. "Por definir", "Jugador", "Deportista").
 */
export function parseExplicitRegisteredPosition(
  rawPos: string | undefined | null,
  sportType: SportType
): string | null {
  if (isGenericPositionText(rawPos)) return null;
  const p = (rawPos || '').trim().toUpperCase();

  if (sportType === 'futbol7') {
    if (isGoalkeeperPositionText(p)) return 'POR';
    if (
      p.includes('DEF') ||
      p.includes('LAT') ||
      p.includes('CEN') ||
      p.includes('CIERRE') ||
      p.includes('ZAGUERO') ||
      p.includes('CARRILERO') ||
      p === 'DF'
    ) {
      return 'DEF';
    }
    if (
      p.includes('DEL') ||
      p.includes('ATA') ||
      p.includes('EXT') ||
      p.includes('DC') ||
      p.includes('ARIETE') ||
      p === '9'
    ) {
      return 'DEL';
    }
    if (
      p.includes('MED') ||
      p.includes('VOL') ||
      p.includes('MC') ||
      p.includes('ENG') ||
      p.includes('PIV') ||
      p.includes('INTERIOR') ||
      p.includes('MIXTO')
    ) {
      return 'MED';
    }
    const viaAwards = matchPlayerToPositionKey(rawPos || '', 'futbol7');
    return mapAwardsPositionKeyToDtPosition(viaAwards, 'futbol7');
  }

  const viaAwards = matchPlayerToPositionKey(rawPos || '', sportType);
  if (viaAwards) {
    return mapAwardsPositionKeyToDtPosition(viaAwards, sportType);
  }
  const allowed = getSportPositions(sportType);
  const found = allowed.find((a) => p.includes(a.toUpperCase().slice(0, 3)));
  return found ?? null;
}

function normalizePosition(rawPos: string, sportType: SportType, idx: number): string {
  const explicit = parseExplicitRegisteredPosition(rawPos, sportType);
  if (explicit) return explicit;
  if (sportType === 'futbol7') {
    // When position is blank or "Por definir", assign only idx 0 as POR and distribute the rest across outfield lines
    if (idx === 0) return 'POR';
    const outfieldFallback = ['DEF', 'DEF', 'MED', 'MED', 'DEL', 'DEL'];
    return outfieldFallback[(idx - 1) % outfieldFallback.length];
  }
  const allowed = getSportPositions(sportType);
  return allowed[idx % allowed.length];
}

/**
 * Resolves positions for an entire club squad in two passes:
 * - Pass 1 (Authoritative):
 *     1) Official TOTY 2026 winning slot position (highest authority for TOTY winners)
 *     2) Explicit registered web `posicion` (if not generic like "Por definir" / "Jugador")
 *     3) Community-voted TOTY ballot / Position Award primary position
 * - Pass 2 (Balanced Fallback):
 *     Assigns remaining players without a known position to fill missing squad lines
 *     (ensuring at least 1 POR in F7 only if none exists yet, without spawning duplicate GKs).
 */
function resolveClubSquadPositions(
  realTeamPlayers: Player[],
  sportType: SportType,
  voteIndex: { byPlayer: Map<string, PlayerVoteSignal> }
): Map<string, string> {
  const resolved = new Map<string, string>();
  const posCounts = new Map<string, number>();
  const bumpCount = (pos: string) => {
    posCounts.set(pos, (posCounts.get(pos) ?? 0) + 1);
  };

  // Pass 1: Known positions from TOTY winners, explicit web registration, or TOTY/award votes
  const unassigned: Player[] = [];
  for (const raw of realTeamPlayers) {
    const sig = voteIndex.byPlayer.get(raw.id);
    const fromTotyWinner = mapAwardsPositionKeyToDtPosition(sig?.totyWinnerPositionKey, sportType);
    if (fromTotyWinner) {
      resolved.set(raw.id, fromTotyWinner);
      bumpCount(fromTotyWinner);
      continue;
    }

    const fromWeb = parseExplicitRegisteredPosition(raw.posicion, sportType);
    if (fromWeb) {
      resolved.set(raw.id, fromWeb);
      bumpCount(fromWeb);
      continue;
    }

    const fromTotyVotes = mapAwardsPositionKeyToDtPosition(sig?.totyVotedPositionKey, sportType);
    if (fromTotyVotes) {
      resolved.set(raw.id, fromTotyVotes);
      bumpCount(fromTotyVotes);
      continue;
    }

    unassigned.push(raw);
  }

  // Pass 2: Balanced squad fill for players whose position is still unknown
  const sportPositions = getSportPositions(sportType);
  const f7Outfield = ['DEF', 'MED', 'DEL'];
  for (const raw of unassigned) {
    let assignedPos: string;
    if (sportType === 'futbol7') {
      if ((posCounts.get('POR') ?? 0) === 0) {
        assignedPos = 'POR';
      } else {
        assignedPos = f7Outfield.reduce((best, candidate) =>
          (posCounts.get(candidate) ?? 0) < (posCounts.get(best) ?? 0) ? candidate : best
        );
      }
    } else {
      assignedPos = sportPositions.reduce((best, candidate) =>
        (posCounts.get(candidate) ?? 0) < (posCounts.get(best) ?? 0) ? candidate : best
      );
    }
    resolved.set(raw.id, assignedPos);
    bumpCount(assignedPos);
  }

  return resolved;
}

export function computeAgeFromDob(
  dob: string,
  seed: number,
  explicitAge?: number,
  referenceDate?: Date
): number {
  if (
    typeof explicitAge === 'number' &&
    Number.isFinite(explicitAge) &&
    explicitAge >= 15 &&
    explicitAge <= 65
  ) {
    return Math.round(explicitAge);
  }
  const exact = calculateExactAgeFromDob(dob, referenceDate);
  if (exact !== null) {
    return exact;
  }
  return 19 + (seed % 6);
}

interface PlayerVoteSignal {
  isTotyWinner: boolean;
  isTotyRunnerUp: boolean;
  totyBallotCount: number;
  championshipMvpCount: number;
  positionAwardCount: number;
  matchMvpCount: number;
  hasCustomTotyCard: boolean;
  totyWinnerPositionKey?: string;
  totyVotedPositionKey?: string;
}

function buildAwardsVoteIndex(
  disciplineIds: DisciplineId[],
  sportType: SportType,
  allPlayers: Player[],
  allTeams: Team[],
  awardsContext?: DtValuationAwardsContext
): {
  byPlayer: Map<string, PlayerVoteSignal>;
  playerAgesById: Map<string, number>;
  maxTotyBallots: number;
  maxMvpVotes: number;
} {
  const allowed = new Set(disciplineIds);
  const byPlayer = new Map<string, PlayerVoteSignal>();
  const playerAgesById = new Map<string, number>();
  const ensure = (pid: string): PlayerVoteSignal => {
    let cur = byPlayer.get(pid);
    if (!cur) {
      cur = {
        isTotyWinner: false,
        isTotyRunnerUp: false,
        totyBallotCount: 0,
        championshipMvpCount: 0,
        positionAwardCount: 0,
        matchMvpCount: 0,
        hasCustomTotyCard: false,
      };
      byPlayer.set(pid, cur);
    }
    return cur;
  };

  // 1. Pre-aggregated authoritative server summary (works for ALL public visitors!)
  const summary = awardsContext?.awardsSummary;
  if (summary) {
    for (const [pid, ageVal] of Object.entries(summary.playerAgesById ?? {})) {
      if (pid && typeof ageVal === 'number' && Number.isFinite(ageVal) && ageVal >= 15 && ageVal <= 65) {
        playerAgesById.set(pid, Math.round(ageVal));
      }
    }
    for (const pid of summary.totyWinnerIds ?? []) {
      if (pid) ensure(pid).isTotyWinner = true;
    }
    for (const [pid, posKey] of Object.entries(summary.totyWinnerPositionsByPlayerId ?? {})) {
      if (pid && posKey) {
        const sig = ensure(pid);
        sig.totyWinnerPositionKey = posKey;
        sig.isTotyWinner = true;
      }
    }
    for (const [pid, posKey] of Object.entries(summary.totyVotedPositionsByPlayerId ?? {})) {
      if (pid && posKey) {
        const sig = ensure(pid);
        if (!sig.totyVotedPositionKey) {
          sig.totyVotedPositionKey = posKey;
        }
      }
    }
    for (const pid of summary.totyRunnerUpIds ?? []) {
      if (pid) ensure(pid).isTotyRunnerUp = true;
    }
    for (const [pid, count] of Object.entries(summary.totyVoteCounts ?? {})) {
      if (pid && count > 0) {
        ensure(pid).totyBallotCount = Math.max(ensure(pid).totyBallotCount, count);
      }
    }
    for (const [pid, count] of Object.entries(summary.championshipMvpCounts ?? {})) {
      if (pid && count > 0) {
        ensure(pid).championshipMvpCount = Math.max(ensure(pid).championshipMvpCount, count);
      }
    }
    for (const [pid, count] of Object.entries(summary.positionAwardCounts ?? {})) {
      if (pid && count > 0) {
        ensure(pid).positionAwardCount = Math.max(ensure(pid).positionAwardCount, count);
      }
    }
    for (const [pid, count] of Object.entries(summary.matchMvpCounts ?? {})) {
      if (pid && count > 0) {
        ensure(pid).matchMvpCount = Math.max(ensure(pid).matchMvpCount, count);
      }
    }
    for (const pid of summary.customTotyCardPlayerIds ?? []) {
      if (pid) {
        const sig = ensure(pid);
        sig.hasCustomTotyCard = true;
        sig.isTotyWinner = true;
      }
    }
  }

  // 2. Client-side raw ballots (admin session / unit tests) -> run authoritative computeCommunityToty
  const rawBallots = (awardsContext?.totyBallots ?? []).filter((b) =>
    allowed.has(b.disciplineId)
  );
  if (rawBallots.length > 0) {
    const ballotCounts = new Map<string, number>();
    for (const ballot of rawBallots) {
      const seenInBallot = new Set<string>();
      for (const pid of Object.values(ballot.selections ?? {})) {
        if (!pid || seenInBallot.has(pid)) continue;
        seenInBallot.add(pid);
        ballotCounts.set(pid, (ballotCounts.get(pid) ?? 0) + 1);
      }
    }
    for (const [pid, count] of ballotCounts.entries()) {
      ensure(pid).totyBallotCount = Math.max(ensure(pid).totyBallotCount, count);
    }

    const votedBestPos = new Map<string, { posKey: string; votes: number }>();
    for (const discId of disciplineIds) {
      const discBallots = rawBallots.filter((b) => b.disciplineId === discId);
      if (discBallots.length === 0) continue;
      const community = computeCommunityToty(
        discId,
        sportType,
        discBallots,
        allPlayers,
        allTeams,
        awardsContext?.totyConfigs?.[discId] ?? null,
        { consolidateOutOfPositionVotes: true }
      );
      for (const slot of community.slots) {
        if (slot.winner && slot.winner.votes > 0) {
          const sig = ensure(slot.winner.playerId);
          sig.isTotyWinner = true;
          if (slot.slot.positionKey) {
            sig.totyWinnerPositionKey = slot.slot.positionKey;
          }
        }
        for (const runner of slot.runnerUps.slice(0, 2)) {
          if (runner.votes > 0 && !ensure(runner.playerId).isTotyWinner) {
            ensure(runner.playerId).isTotyRunnerUp = true;
          }
        }
      }
      for (const breakdown of community.positionBreakdowns) {
        const posKey = breakdown.position?.key;
        if (!posKey) continue;
        for (const cand of breakdown.candidates) {
          if (!cand.playerId || cand.votes <= 0) continue;
          const prev = votedBestPos.get(cand.playerId);
          if (!prev || cand.votes > prev.votes) {
            votedBestPos.set(cand.playerId, { posKey, votes: cand.votes });
          }
        }
      }
    }
    for (const [pid, info] of votedBestPos.entries()) {
      const sig = ensure(pid);
      if (!sig.totyVotedPositionKey) {
        sig.totyVotedPositionKey = info.posKey;
      }
    }
  }

  for (const v of awardsContext?.championshipMvpVotes ?? []) {
    if (!allowed.has(v.disciplineId) || !v.playerId) continue;
    ensure(v.playerId).championshipMvpCount += 1;
  }

  const posAwardByPlayer = new Map<string, Map<string, number>>();
  for (const v of awardsContext?.positionAwardVotes ?? []) {
    if (!allowed.has(v.disciplineId) || !v.playerId) continue;
    ensure(v.playerId).positionAwardCount += 1;
    if (v.positionKey) {
      let byPos = posAwardByPlayer.get(v.playerId);
      if (!byPos) {
        byPos = new Map<string, number>();
        posAwardByPlayer.set(v.playerId, byPos);
      }
      byPos.set(v.positionKey, (byPos.get(v.positionKey) ?? 0) + 1);
    }
  }
  for (const [pid, byPos] of posAwardByPlayer.entries()) {
    const sig = ensure(pid);
    if (sig.totyVotedPositionKey) continue;
    let bestKey = '';
    let bestCount = 0;
    for (const [posKey, count] of byPos.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestKey = posKey;
      }
    }
    if (bestKey) {
      sig.totyVotedPositionKey = bestKey;
    }
  }

  for (const v of awardsContext?.mvpVotes ?? []) {
    if (!allowed.has(v.disciplineId) || !v.playerId) continue;
    ensure(v.playerId).matchMvpCount += 1;
  }

  for (const [pid, url] of Object.entries(awardsContext?.totyPlayerCards ?? {})) {
    if (url && url.trim().length > 0) {
      const sig = ensure(pid);
      sig.hasCustomTotyCard = true;
      sig.isTotyWinner = true;
    }
  }

  let maxTotyBallots = 0;
  let maxMvpVotes = 0;
  for (const sig of byPlayer.values()) {
    if (sig.totyBallotCount > maxTotyBallots) maxTotyBallots = sig.totyBallotCount;
    const mvpTotal = sig.championshipMvpCount * 2 + sig.matchMvpCount + sig.positionAwardCount;
    if (mvpTotal > maxMvpVotes) maxMvpVotes = mvpTotal;
  }

  return { byPlayer, playerAgesById, maxTotyBallots, maxMvpVotes };
}

export function computePlayerMarketValue(ovr: number, age: number, potential: number): number {
  const base = Math.max(15_000, (ovr - 44) * 5_500 + (potential - ovr) * 3_500);
  const ageFactor = age <= 21 ? 1.24 : age <= 24 ? 1.04 : 0.85;
  const starPremium = ovr >= 82 ? 1.48 : ovr >= 76 ? 1.24 : 1.0;
  return Math.round((base * ageFactor * starPremium) / 5_000) * 5_000;
}

export function computePlayerSalary(ovr: number): number {
  const raw = Math.max(15_000, (ovr - 46) * 2_100);
  return Math.round(raw / 2_500) * 2_500;
}

export function getSportFormations(sportType: SportType): string[] {
  if (sportType === 'futbol7') {
    return ['1-2-3-1', '1-3-2-1', '1-2-2-2', '1-3-1-2', '1-2-1-2-1', '1-3-3', '1-1-3-1'];
  }
  if (sportType === 'basquetbol') {
    return ['2-1-2 Zona', '1-2-2 Presión', '5-Out Abierto', '1-3-1 Trampa'];
  }
  if (sportType === 'basquetbol3x3') {
    return ['Triángulo 1-2', 'Aislamiento 2-1', 'Pick & Roll'];
  }
  return ['5-1 Clásico', '4-2 Ofensivo', '6-2 Rotación'];
}

export function buildDefaultTactics(
  squad: DtPlayer[],
  sportType: SportType
): DtClub['tactics'] {
  const startersCount =
    sportType === 'futbol7'
      ? 7
      : sportType === 'basquetbol'
        ? 5
        : sportType === 'basquetbol3x3'
          ? 3
          : 6;
  const formations = getSportFormations(sportType);
  const sorted = [...squad].sort((a, b) => b.ovr - a.ovr);
  const starters: DtPlayer[] = [];

  if (sportType === 'futbol7') {
    const gk = sorted.find((p) => p.position === 'POR');
    if (gk) starters.push(gk);
    const defs = sorted.filter((p) => p.position === 'DEF' && !starters.includes(p)).slice(0, 2);
    starters.push(...defs);
    const mids = sorted.filter((p) => p.position === 'MED' && !starters.includes(p)).slice(0, 2);
    starters.push(...mids);
    const fwds = sorted.filter((p) => p.position === 'DEL' && !starters.includes(p)).slice(0, 2);
    starters.push(...fwds);
  }

  for (const p of sorted) {
    if (starters.length >= startersCount) break;
    if (!starters.some((s) => s.id === p.id)) starters.push(p);
  }

  const starterIdSet = new Set(starters.map((s) => s.id));
  const benchIds = sorted.filter((p) => !starterIdSet.has(p.id)).map((p) => p.id);

  const defaultFormation = formations[0];
  const slots = getFormationSlots(sportType, defaultFormation);

  // Assign authentic initial tactical instructions strictly correlated with each starter's pitch slot
  const specialTasks = starters.map((p, idx) => ({
    playerId: p.id,
    instruction: getDefaultInstructionForPosition(
      sportType,
      p.position,
      idx,
      slots[idx]?.roleGroup
    ),
  }));

  const outfieldStarters = starters.filter(
    (p, idx) => !(sportType === 'futbol7' && (idx === 0 || p.position === 'POR'))
  );
  const captain =
    [...starters].sort((a, b) => (b.ovr + b.age * 1.4) - (a.ovr + a.age * 1.4))[0] ?? starters[0];
  const penaltyTaker =
    [...outfieldStarters].sort(
      (a, b) =>
        ensurePlayerAttributes(b, sportType).shooting -
        ensurePlayerAttributes(a, sportType).shooting
    )[0] ?? starters[0];
  const freeKickTaker =
    [...outfieldStarters].sort(
      (a, b) =>
        ensurePlayerAttributes(b, sportType).shooting +
        ensurePlayerAttributes(b, sportType).passing -
        (ensurePlayerAttributes(a, sportType).shooting +
          ensurePlayerAttributes(a, sportType).passing)
    )[0] ?? penaltyTaker;
  const cornerTaker =
    [...outfieldStarters].sort(
      (a, b) =>
        ensurePlayerAttributes(b, sportType).passing -
        ensurePlayerAttributes(a, sportType).passing
    )[0] ?? freeKickTaker;

  return {
    formation: defaultFormation,
    mentality: 'Equilibrada',
    starterIds: starters.map((s) => s.id),
    benchIds,
    specialTasks,
    captainId: captain?.id,
    penaltyTakerId: penaltyTaker?.id,
    freeKickTakerId: freeKickTaker?.id,
    cornerTakerId: cornerTaker?.id,
    presets: buildDefaultTacticalPresets(sportType, defaultFormation, specialTasks),
    activePresetId: 'preset-control',
  };
}

export function generateFreshmanPlayer(params: {
  id: string;
  teamId: string;
  career: string;
  facultad: string;
  sportType: SportType;
  isFemale: boolean;
  divisionLevel: 1 | 2 | 3;
  usedDorsals: Set<number>;
  position?: string;
  seedKey: string;
  isExternal?: boolean;
  isSeleccionadoUfro?: boolean;
}): DtPlayer {
  const seed = hashSeed(params.seedKey);
  const positions = getSportPositions(params.sportType);
  const position = params.position ?? positions[seed % positions.length];
  const dorsal = pickRealisticDorsal(position, params.usedDorsals);
  params.usedDorsals.add(dorsal);

  const divBase = params.divisionLevel === 1 ? 68 : params.divisionLevel === 2 ? 65 : 62;
  const ovr = Math.max(60, Math.min(76, divBase + (seed % 9) - 3));
  const disciplineGroup: DtDisciplineGroup =
    params.sportType === 'futbol7'
      ? params.isFemale
        ? 'f7-m'
        : 'f7-h'
      : params.sportType === 'basquetbol'
        ? 'basquet-h'
        : params.sportType === 'basquetbol3x3'
          ? 'basquet-3x3-m'
          : params.isFemale
            ? 'voley-m'
            : 'voley-h';

  const player = createSyntheticPlayer({
    id: params.id,
    teamId: params.teamId,
    disciplineGroup,
    career: params.career,
    facultad: params.facultad,
    position,
    dorsal,
    ovr,
    female: params.isFemale,
    seed,
  });
  player.age = 18 + (seed % 2);
  player.yearsToGraduate = 5;
  player.isExternal = params.isExternal ?? false;
  player.isSeleccionadoUfro = params.isSeleccionadoUfro ?? false;
  player.potential = Math.min(90, Math.max(player.ovr + 5, player.potential + 3));
  return player;
}

function createSyntheticPlayer(params: {
  id: string;
  teamId: string;
  disciplineGroup: DtDisciplineGroup;
  career: string;
  facultad: string;
  position: string;
  dorsal: number;
  ovr: number;
  female: boolean;
  seed: number;
}): DtPlayer {
  const firsts = params.female ? FIRST_NAMES_F : FIRST_NAMES_M;
  const first = firsts[params.seed % firsts.length];
  const last1 = LAST_NAMES[(params.seed * 7 + 3) % LAST_NAMES.length];
  const last2 = LAST_NAMES[(params.seed * 13 + 11) % LAST_NAMES.length];
  const age = 18 + (params.seed % 6);
  const potential = Math.min(91, Math.max(params.ovr, params.ovr + (age <= 20 ? 7 : age <= 22 ? 4 : 1)));
  const marketValue = computePlayerMarketValue(params.ovr, age, potential);
  const salary = computePlayerSalary(params.ovr);
  const role: DtPlayerRole =
    params.ovr >= 75 ? 'Estrella' : params.ovr >= 66 ? 'Titular' : age <= 19 ? 'Promesa' : 'Rotación';

  const sportType = DT_DISCIPLINE_GROUP_MAP[params.disciplineGroup].sportType;
  const attributes = generatePlayerAttributes(sportType, params.position, params.ovr, params.seed);

  return {
    id: params.id,
    name: `${first} ${last1} ${last2}`,
    teamId: params.teamId,
    disciplineGroup: params.disciplineGroup,
    position: params.position,
    dorsal: params.dorsal,
    age,
    career: params.career,
    facultad: params.facultad,
    ovr: params.ovr,
    potential,
    attributes,
    recentRatings: [],
    marketValue,
    salary,
    releaseClause: Math.round((marketValue * 1.45) / 5_000) * 5_000,
    contractYearsLeft: 1 + (params.seed % 3),
    role,
    morale: 74 + (params.seed % 14),
    fitness: 90 + (params.seed % 10),
    isSeleccionadoUfro: false,
    isExternal: false,
    transferListed: false,
    wantToLeave: false,
    injuredDaysRemaining: 0,
    yearsToGraduate: Math.max(1, 25 - age),
    training: { focus: 'NINGUNO', weeksRemaining: 0, totalWeeks: 0 },
    stats: {
      pj: 0,
      goalsOrPoints: 0,
      assistsOrRebounds: 0,
      blocksOrAces: 0,
      cleanSheets: 0,
      ratingSum: 0,
      minutesPlayed: 0,
    },
  };
}

interface SquadCalibrationCandidate {
  raw: Player;
  pos: string;
  age: number;
  seed: number;
  rawScore: number;
  statMerit: number;
  playRatio: number;
  talentDelta: number;
  ageAdj: number;
  voteBoost: number;
  isSeleccionadoUfro: boolean;
  isTotyWinner: boolean;
  isMajorAwardWinner: boolean;
  votePriorityScore: number;
  totyTag?: string;
}

/**
 * Computes a smooth bell-shaped deterministic individual talent spread in [-3.4, +2.8]
 * by combining two independent hashes (triangular distribution) + dorsal starter signal.
 */
function computeDeterministicTalentDelta(raw: Player, seed: number): number {
  const h1 = (seed % 101) / 100; // 0..1
  const h2 = (hashSeed(`${raw.id}-arch-${raw.dorsal || 0}-${raw.apellidoPaterno || ''}`) % 101) / 100;
  const bell = (h1 + h2) / 2; // 0..1 peaked around 0.5
  let delta = (bell - 0.5) * 6.8; // approx -3.4 .. +3.4

  // Subtle realistic dorsal signal (core starters tend to hold 1..11, reserves 19+)
  const d = raw.dorsal || 0;
  if (d >= 1 && d <= 11) delta += 0.45;
  else if (d >= 19) delta -= 0.5;

  return Math.max(-3.4, Math.min(2.8, delta));
}

function getAgePotentialGrowth(age: number): number {
  if (age <= 18) return 7;
  if (age === 19) return 6;
  if (age === 20) return 5;
  if (age === 21) return 4;
  if (age === 22) return 3;
  if (age === 23) return 2;
  return 1;
}

/**
 * Computes a player's potential combining age curve, 2026 individual production
 * (goals/assists/points/etc.), 2026 team stage reached, TOTY voting/awards,
 * and Selección UFRO varsity status.
 */
export function computePlayerPotential(params: {
  ovr: number;
  age: number;
  sportType: SportType;
  stats?: Partial<Player['stats']>;
  teamStageRank?: number;
  totyBallotCount?: number;
  maxTotyBallots?: number;
  isTotyWinner?: boolean;
  isTotyRunnerUp?: boolean;
  hasAwardVotes?: boolean;
  isSeleccionadoUfro?: boolean;
  weights?: Partial<OvrCalibrationConfig['weights']>;
}): number {
  const {
    ovr,
    age,
    sportType,
    stats,
    teamStageRank = 0,
    totyBallotCount = 0,
    maxTotyBallots = 0,
    isTotyWinner = false,
    isTotyRunnerUp = false,
    hasAwardVotes = false,
    isSeleccionadoUfro = false,
    weights,
  } = params;

  const wGoals = weights?.goalsWeight ?? 1;
  const wStage = weights?.stageWeight ?? 1;
  const wToty = weights?.totyVotesWeight ?? 1;
  const wUfro = weights?.ufroSelectionWeight ?? 1;

  const ageGrowth = getAgePotentialGrowth(age);

  let productionBonus = 0;
  if (stats) {
    if (sportType === 'futbol7') {
      const g = Math.max(0, stats.goles || 0);
      const a = Math.max(0, stats.asistencias || 0);
      productionBonus = Math.min(3.5, Math.sqrt(g) * 0.95 + Math.sqrt(a) * 0.4) * wGoals;
    } else if (sportType === 'basquetbol' || sportType === 'basquetbol3x3') {
      const pts = Math.max(0, stats.puntos || 0);
      const reb = Math.max(0, stats.rebotes || 0);
      productionBonus = Math.min(3.5, Math.sqrt(pts) * 0.25 + Math.sqrt(reb) * 0.2) * wGoals;
    } else {
      const pts = Math.max(0, stats.puntos || 0);
      const ac = Math.max(0, stats.aces || 0);
      const bl = Math.max(0, stats.bloqueos || 0);
      productionBonus = Math.min(3.5, Math.sqrt(pts) * 0.3 + Math.sqrt(ac + bl) * 0.35) * wGoals;
    }
  }

  const stageBonus = Math.max(0, Math.min(6, teamStageRank)) * 0.4 * wStage;

  const ballotShare =
    maxTotyBallots > 0
      ? Math.max(0, Math.min(1, totyBallotCount / maxTotyBallots))
      : totyBallotCount > 0
        ? 1
        : 0;
  const totyBonus =
    (isTotyWinner
      ? 2.6 + ballotShare * 0.9
      : isTotyRunnerUp
        ? 1.7 + ballotShare * 0.7
        : hasAwardVotes || totyBallotCount > 0
          ? 0.8 + ballotShare * 0.9
          : 0) * wToty;

  const ufroBonus = (isSeleccionadoUfro ? 1.8 : 0) * wUfro;

  const ageScale = age <= 21 ? 1.0 : age <= 23 ? 0.8 : 0.55;
  const extraGrowth = (productionBonus + stageBonus + totyBonus + ufroBonus) * ageScale;
  const rawPotential = Math.round(ovr + ageGrowth + Math.min(6, extraGrowth));

  return Math.min(95, Math.max(ovr, rawPotential));
}

/**
 * 2-pass squad-aware OVR calibration:
 * - Pass 1 scores each player on individual 2026 stats, participation ratio, age curve,
 *   natural talent hierarchy, and 2026 TOTY/MVP consensus (NEVER double-counting team stageRank).
 * - Pass 2 ensures realistic intra-squad spread (~10-14 OVR points from bench/youth to top starter)
 *   AND strictly elevates official TOTY 2026 winners into an exclusive top tier (+3..+6 above
 *   non-TOTY teammates), while differentiating multiple TOTY winners on the same team.
 */
function calibrateClubSquadOvrs(params: {
  realTeamPlayers: Player[];
  resolvedPositions: Map<string, string>;
  sportType: SportType;
  teamProfile: Team2026PerformanceProfile;
  divLevel: 1 | 2 | 3;
  voteIndex: {
    byPlayer: Map<string, PlayerVoteSignal>;
    playerAgesById: Map<string, number>;
    maxTotyBallots: number;
    maxMvpVotes: number;
  };
  ovrConfig?: OvrCalibrationConfig;
}): Map<string, { ovr: number; totyTag?: string }> {
  const { realTeamPlayers, resolvedPositions, sportType, teamProfile, divLevel, voteIndex, ovrConfig } = params;
  const result = new Map<string, { ovr: number; totyTag?: string }>();
  if (realTeamPlayers.length === 0) return result;

  const normCfg = normalizeOvrCalibrationConfig(ovrConfig);
  const divBounds = getDivisionBoundsForLevel(normCfg, divLevel);
  const { goalsWeight, stageWeight, totyVotesWeight, ufroSelectionWeight, squadSpread } = normCfg.weights;

  const teamHasAppearancesRecorded = realTeamPlayers.some(
    (p) => (p.stats?.partidosJugados || 0) > 0
  );
  const maxSquadPj = Math.max(
    1,
    teamProfile.played,
    ...realTeamPlayers.map((p) => p.stats?.partidosJugados || 0)
  );

  // Cohesive university division bounds driven by admin OVR config (defaults to v8):
  const minFloor = divBounds.minFloor;
  const nonTotyMaxCeil = divBounds.nonTotyMax;
  const mvpNonTotyMaxCeil = Math.min(97, nonTotyMaxCeil + 2);
  const ufroMinFloor = divBounds.ufroMin;
  const ufroMaxCeil = divBounds.ufroMax;
  const ufroVarsityBase = Math.round((ufroMinFloor + ufroMaxCeil * 0.45) / 1.45 * 10) / 10;
  const totyMinFloor = divBounds.totyMin;
  const totyMaxCeil = divBounds.totyMax;

  // PASS 1: Individual raw merit score per player (anchored around teamProfile.performanceOvr - 1.8)
  const candidates: SquadCalibrationCandidate[] = realTeamPlayers.map((raw, idx) => {
    const seed = hashSeed(raw.id + raw.nombre);
    const pos = resolvedPositions.get(raw.id) ?? normalizePosition(raw.posicion, sportType, idx);
    const age = computeAgeFromDob(raw.fechaNacimiento, seed, voteIndex.playerAgesById.get(raw.id));
    const st = raw.stats ?? {
      partidosJugados: 0,
      goles: 0,
      asistencias: 0,
      tarjetasAmarillas: 0,
      tarjetasRojas: 0,
      puntos: 0,
      rebotes: 0,
      triples: 0,
      faltas: 0,
      aces: 0,
      bloqueos: 0,
    };

    const pj = Math.max(0, st.partidosJugados || 0);
    const hasRecordedStats =
      pj > 0 ||
      (st.goles || 0) > 0 ||
      (st.asistencias || 0) > 0 ||
      (st.puntos || 0) > 0 ||
      (st.rebotes || 0) > 0 ||
      (st.aces || 0) > 0 ||
      (st.bloqueos || 0) > 0;
    const playRatio =
      teamHasAppearancesRecorded && pj > 0
        ? Math.max(0, Math.min(1, pj / maxSquadPj))
        : 0.62;

    // Anchor slightly below team OVR so starters average around team OVR & unrecorded players stay competitive
    let score = teamProfile.performanceOvr - 1.2;

    // Gentler participation adjustment so players without match logs aren't heavily penalized
    if (teamHasAppearancesRecorded) {
      score += hasRecordedStats ? (playRatio - 0.58) * 3.0 : -0.8;
    }

    // Individual stats (concave scaling — rewards goals/production without extreme inflation)
    let statMerit = 0;
    if (sportType === 'futbol7') {
      const isDefensive = pos === 'POR' || pos === 'DEF';
      const goals = Math.max(0, st.goles || 0);
      const assists = Math.max(0, st.asistencias || 0);
      const goalsImpact =
        goals > 0
          ? Math.min(6.4, Math.sqrt(goals) * (isDefensive ? 2.1 : 1.7) + goals * 0.1)
          : 0;
      const assistsImpact = assists > 0 ? Math.min(2.4, Math.sqrt(assists) * 0.9) : 0;

      // Defensive bonus scaled by actual participation so bench defenders don't get free clean-sheet credit
      let defensiveImpact = 0;
      if (isDefensive && teamProfile.played > 0) {
        const gcPerGame = teamProfile.gc / teamProfile.played;
        const csRate = teamProfile.cleanSheets / teamProfile.played;
        defensiveImpact =
          Math.max(-1.2, Math.min(2.2, (1.85 - gcPerGame) * 0.9 + csRate * 1.4)) *
          Math.max(0.25, playRatio);
      }

      const disciplinePenalty = Math.min(
        1.6,
        (st.tarjetasRojas || 0) * 0.7 + (st.tarjetasAmarillas || 0) * 0.12
      );
      statMerit = goalsImpact + assistsImpact + defensiveImpact - disciplinePenalty;
    } else if (sportType === 'basquetbol' || sportType === 'basquetbol3x3') {
      const ptsScale = sportType === 'basquetbol3x3' ? 0.55 : 0.36;
      const pts = Math.max(0, st.puntos || 0);
      const ptsImpact = pts > 0 ? Math.min(6.4, Math.sqrt(pts) * ptsScale + pts * 0.025) : 0;
      const rebImpact = Math.min(2.4, Math.sqrt(Math.max(0, st.rebotes || 0)) * 0.45);
      const triImpact = Math.min(2.0, Math.sqrt(Math.max(0, st.triples || 0)) * 0.55);
      statMerit = ptsImpact + rebImpact + triImpact;
    } else {
      const pts = Math.max(0, st.puntos || 0);
      const ptsImpact = pts > 0 ? Math.min(5.8, Math.sqrt(pts) * 0.48) : 0;
      const aceImpact = Math.min(2.5, Math.sqrt(Math.max(0, st.aces || 0)) * 0.8);
      const blkImpact = Math.min(2.5, Math.sqrt(Math.max(0, st.bloqueos || 0)) * 0.8);
      statMerit = ptsImpact + aceImpact + blkImpact;
    }
    statMerit *= goalsWeight;
    score += statMerit;

    // Gentle age & experience curve (youngsters start slightly lower with higher growth ceiling)
    const ageAdj =
      age <= 19 ? -1.2 : age === 20 ? -0.5 : age >= 21 && age <= 24 ? 0.6 : 0.25;
    score += ageAdj;

    // Seleccionado/a UFRO university varsity athlete flag
    const isSeleccionadoUfro = Boolean(raw.esSeleccionadoUfro);
    if (isSeleccionadoUfro) {
      score += 5.5 * ufroSelectionWeight;
    }

    // Deterministic individual talent hierarchy (prevents cloned OVRs without widening the pool excessively)
    const talentDelta = computeDeterministicTalentDelta(raw, seed) * squadSpread;
    score += talentDelta;

    // 2026 TOTY & MVP awards tiering
    const voteSignal = voteIndex.byPlayer.get(raw.id);
    let isTotyWinner = false;
    let isMajorAwardWinner = false;
    let votePriorityScore = statMerit + (isSeleccionadoUfro ? 3.5 : 0);
    let voteBoost = 0;
    let totyTag: string | undefined;

    if (voteSignal) {
      const ballotShare =
        voteIndex.maxTotyBallots > 0
          ? voteSignal.totyBallotCount / voteIndex.maxTotyBallots
          : voteSignal.totyBallotCount > 0
            ? 1
            : 0;
      const mvpWeighted =
        voteSignal.championshipMvpCount * 2.5 +
        voteSignal.positionAwardCount * 1.4 +
        voteSignal.matchMvpCount;
      const mvpShare =
        voteIndex.maxMvpVotes > 0
          ? mvpWeighted / voteIndex.maxMvpVotes
          : mvpWeighted > 0
            ? 1
            : 0;

      votePriorityScore +=
        voteSignal.totyBallotCount * 2.2 +
        mvpWeighted * 1.8 +
        (voteSignal.hasCustomTotyCard ? 4 : 0);

      if (voteSignal.isTotyWinner || voteSignal.hasCustomTotyCard) {
        isTotyWinner = true;
        totyTag = 'TOTY 2026';
        // Official TOTY 2026 winners jump clearly above regular squadmates
        voteBoost = Math.min(10.0, 5.8 + ballotShare * 2.6 + mvpShare * 1.8) * totyVotesWeight;
        score += voteBoost;
      } else if (
        voteSignal.isTotyRunnerUp ||
        voteSignal.championshipMvpCount > 0 ||
        voteSignal.positionAwardCount > 0
      ) {
        isMajorAwardWinner =
          voteSignal.championshipMvpCount > 0 || voteSignal.positionAwardCount > 0;
        totyTag = isMajorAwardWinner ? 'Premiado 2026' : 'Finalista TOTY';
        voteBoost = Math.min(5.2, 2.6 + ballotShare * 1.8 + mvpShare * 1.6) * totyVotesWeight;
        score += voteBoost;
      } else if (voteSignal.totyBallotCount > 0 || voteSignal.matchMvpCount > 0) {
        voteBoost = Math.min(2.8, 1.0 + ballotShare * 1.4 + mvpShare * 1.1) * totyVotesWeight;
        score += voteBoost;
      }
    }

    return {
      raw,
      pos,
      age,
      seed,
      rawScore: score,
      statMerit,
      playRatio,
      talentDelta,
      ageAdj,
      voteBoost,
      isSeleccionadoUfro,
      isTotyWinner,
      isMajorAwardWinner,
      votePriorityScore,
      totyTag,
    };
  });

  // Partition squad into 3 distinct realistic tiers so Seleccionados UFRO & TOTY stars are never flattened by team anchors
  const regularPlayers = candidates.filter((c) => !c.isTotyWinner && !c.isSeleccionadoUfro);
  const ufroNonToty = candidates.filter((c) => !c.isTotyWinner && c.isSeleccionadoUfro);
  const totyWinners = candidates.filter((c) => c.isTotyWinner);

  const regularFinalScores = new Map<string, number>();

  // PASS 2A: Calibrate regular squad members with organic intra-squad dispersion
  if (regularPlayers.length > 0) {
    const sortedRegular = [...regularPlayers].sort(
      (a, b) => b.rawScore - a.rawScore || (a.seed % 97) - (b.seed % 97)
    );
    const meanRaw =
      sortedRegular.reduce((acc, c) => acc + c.rawScore, 0) / sortedRegular.length;
    const minRaw = sortedRegular[sortedRegular.length - 1].rawScore;
    const maxRaw = sortedRegular[0].rawScore;
    const currentSpread = maxRaw - minRaw;

    // Target cohesive squad span scaled by admin squadSpread weight
    const desiredMinSpread = Math.min(12, Math.max(3, (sortedRegular.length - 1) * 0.85 * squadSpread));
    const stretchFactor =
      sortedRegular.length >= 4 && currentSpread > 0.25 && currentSpread < desiredMinSpread
        ? Math.min(1.65, desiredMinSpread / currentSpread)
        : 1;

    // Keep squad anchor close to team performanceOvr so regulars cluster naturally around club strength
    const squadAnchor = Math.min(
      nonTotyMaxCeil - 4,
      Math.max(minFloor + 3.5, teamProfile.performanceOvr - 1.5)
    );
    const centeredMean = meanRaw * 0.35 + squadAnchor * 0.65;

    sortedRegular.forEach((cand, rankIdx) => {
      const n = sortedRegular.length;
      const pctFromBottom = n > 1 ? (n - 1 - rankIdx) / (n - 1) : 0.6;

      const stretched = centeredMean + (cand.rawScore - meanRaw) * stretchFactor;
      const rankRange = Math.min(11, (3.0 + n * 0.5) * squadSpread);
      const rankTarget = squadAnchor - rankRange * 0.5 + pctFromBottom * rankRange;
      const finalScore = stretched * 0.58 + rankTarget * 0.42;

      const cap = cand.isMajorAwardWinner ? mvpNonTotyMaxCeil : nonTotyMaxCeil;
      const clamped = Math.max(minFloor, Math.min(cap, Math.round(finalScore)));
      regularFinalScores.set(cand.raw.id, clamped);
      result.set(cand.raw.id, { ovr: clamped, totyTag: cand.totyTag });
    });
  }

  const bestRegularOvr =
    regularFinalScores.size > 0
      ? Math.max(...Array.from(regularFinalScores.values()))
      : Math.min(nonTotyMaxCeil - 2, teamProfile.performanceOvr + 1);

  // PASS 2B: Calibrate Seleccionados/as UFRO (non-TOTY) — Varsity tier boosted by stats, votes, and 2026 stage
  const ufroFinalScores = new Map<string, number>();
  if (ufroNonToty.length > 0) {
    const sortedUfro = [...ufroNonToty].sort(
      (a, b) =>
        b.votePriorityScore - a.votePriorityScore ||
        b.statMerit - a.statMerit ||
        b.rawScore - a.rawScore ||
        (a.seed % 97) - (b.seed % 97)
    );

    let prevUfroOvr = ufroMaxCeil + 2;
    sortedUfro.forEach((cand, idx) => {
      const teamContextAdj = (teamProfile.performanceOvr - 72) * 0.16;
      const stageLift = teamProfile.stageRank * 0.35 * stageWeight;
      const participationAdj = teamHasAppearancesRecorded ? (cand.playRatio - 0.55) * 1.8 : 0.3;
      const statsBoost = Math.min(3.8, cand.statMerit * 0.52);
      const awardsBoost = Math.min(2.8, cand.voteBoost * 0.58);
      const varsityRaw =
        ufroVarsityBase +
        teamContextAdj +
        stageLift +
        participationAdj +
        statsBoost +
        awardsBoost +
        cand.ageAdj * 0.4 +
        cand.talentDelta * 0.35;

      const floor = Math.min(ufroMaxCeil - 1, Math.max(ufroMinFloor, bestRegularOvr + 1));
      let finalOvr = Math.max(floor, Math.min(ufroMaxCeil, Math.round(varsityRaw)));

      if (idx > 0 && finalOvr >= prevUfroOvr) {
        finalOvr = Math.max(ufroMinFloor, prevUfroOvr - 1);
      }
      prevUfroOvr = finalOvr;

      ufroFinalScores.set(cand.raw.id, finalOvr);
      result.set(cand.raw.id, { ovr: finalOvr, totyTag: cand.totyTag });
    });
  }

  // PASS 2C: Calibrate Official TOTY 2026 Winners — pinnacle tier factoring goals, votes, stage, and Selección UFRO
  if (totyWinners.length > 0) {
    const bestNonTotyRegular = bestRegularOvr;
    const sortedWinners = [...totyWinners].sort(
      (a, b) =>
        b.votePriorityScore - a.votePriorityScore ||
        b.rawScore - a.rawScore ||
        (a.seed % 97) - (b.seed % 97)
    );

    const floorAboveRegulars = Math.min(totyMaxCeil - 3, Math.max(totyMinFloor, bestNonTotyRegular + 3));
    let prevWinnerOvr = totyMaxCeil + 2;

    sortedWinners.forEach((winner, idx) => {
      const rankStep = idx === 0 ? 1.8 : idx === 1 ? 0.4 : -0.7 * (idx - 1);
      const effectiveTeamAnchor = Math.max(
        teamProfile.performanceOvr,
        divLevel === 1 ? 76 : divLevel === 2 ? 72 : 69
      );
      const stageLift = teamProfile.stageRank * 0.35 * stageWeight;
      const ufroTotyLift = winner.isSeleccionadoUfro ? 2.2 * ufroSelectionWeight : 0;
      const targetBase = Math.max(
        floorAboveRegulars +
          (idx === 0 && sortedWinners.length > 1 ? 1 : 0) +
          (winner.isSeleccionadoUfro ? 2 : 0),
        Math.round(
          winner.rawScore * 0.38 +
            (effectiveTeamAnchor + 5.2 + stageLift + ufroTotyLift + rankStep) * 0.62
        )
      );

      const minForThisWinner = winner.isSeleccionadoUfro
        ? Math.min(totyMaxCeil - 1, Math.max(floorAboveRegulars + 2, ufroMinFloor + 4))
        : floorAboveRegulars;
      let finalOvr = Math.max(minForThisWinner, Math.min(totyMaxCeil, targetBase));

      if (idx > 0 && finalOvr >= prevWinnerOvr) {
        finalOvr = Math.max(floorAboveRegulars, prevWinnerOvr - 1);
      }
      prevWinnerOvr = finalOvr;

      result.set(winner.raw.id, { ovr: finalOvr, totyTag: 'TOTY 2026' });
    });
  }

  // PASS 3: Apply explicit admin manual OVR overrides (highest priority)
  for (const raw of realTeamPlayers) {
    const manual = normCfg.manualOverrides[raw.id];
    if (!manual) continue;
    const prev = result.get(raw.id);
    result.set(raw.id, {
      ovr: Math.max(40, Math.min(99, Math.round(manual.ovr))),
      totyTag: prev?.totyTag,
    });
  }

  return result;
}

export function buildDisciplineUniverse(
  disciplineGroup: DtDisciplineGroup,
  allTeams: Team[],
  allPlayers: Player[],
  allMatches: Match[],
  awardsContext?: DtValuationAwardsContext
): { clubs: DtClub[]; players: DtPlayer[] } {
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];
  const female =
    disciplineGroup === 'f7-m' ||
    disciplineGroup === 'basquet-3x3-m' ||
    disciplineGroup === 'voley-m';

  const groupTeams = allTeams.filter((t) => meta.disciplineIds.includes(t.disciplineId));
  const voteIndex = buildAwardsVoteIndex(
    meta.disciplineIds,
    meta.sportType,
    allPlayers,
    allTeams,
    awardsContext
  );

  const normOvrCfg = normalizeOvrCalibrationConfig(awardsContext?.ovrConfig);

  const clubs: DtClub[] = [];
  const players: DtPlayer[] = [];

  for (let tIdx = 0; tIdx < groupTeams.length; tIdx += 1) {
    const team = groupTeams[tIdx];
    const divLevel = meta.hasDivisions ? getDivisionFromDisciplineId(team.disciplineId) : 1;
    const divBounds = getDivisionBoundsForLevel(normOvrCfg, divLevel);
    const teamProfile = computeTeam2026Profile(team, allMatches, meta.sportType, normOvrCfg);

    // Prioritize TOTY winners, Seleccionados UFRO, and active 2026 players before capping at maxSquadSize
    // so key stars are never truncated out of large registered rosters.
    const realTeamPlayers = allPlayers
      .filter((p) => p.teamId === team.id)
      .sort((a, b) => {
        const sigA = voteIndex.byPlayer.get(a.id);
        const sigB = voteIndex.byPlayer.get(b.id);
        const priA =
          (sigA?.isTotyWinner || sigA?.hasCustomTotyCard ? 1000 : 0) +
          (a.esSeleccionadoUfro ? 500 : 0) +
          (sigA?.isTotyRunnerUp ? 200 : 0) +
          (a.stats?.partidosJugados || 0) * 10 +
          (a.stats?.goles || 0) * 6 +
          (a.stats?.puntos || 0) * 2;
        const priB =
          (sigB?.isTotyWinner || sigB?.hasCustomTotyCard ? 1000 : 0) +
          (b.esSeleccionadoUfro ? 500 : 0) +
          (sigB?.isTotyRunnerUp ? 200 : 0) +
          (b.stats?.partidosJugados || 0) * 10 +
          (b.stats?.goles || 0) * 6 +
          (b.stats?.puntos || 0) * 2;
        return priB - priA;
      })
      .slice(0, meta.maxSquadSize);
    const resolvedPositions = resolveClubSquadPositions(
      realTeamPlayers,
      meta.sportType,
      voteIndex
    );
    const calibratedMap = calibrateClubSquadOvrs({
      realTeamPlayers,
      resolvedPositions,
      sportType: meta.sportType,
      teamProfile,
      divLevel,
      voteIndex,
      ovrConfig: normOvrCfg,
    });

    const clubSquad: DtPlayer[] = [];
    const usedDorsals = new Set<number>();

    realTeamPlayers.forEach((raw, idx) => {
      const seed = hashSeed(raw.id + raw.nombre);
      const pos = resolvedPositions.get(raw.id) ?? normalizePosition(raw.posicion, meta.sportType, idx);
      const calibrated = calibratedMap.get(raw.id) ?? {
        ovr: Math.max(divBounds.minFloor, Math.min(divBounds.nonTotyMax, teamProfile.performanceOvr - 1 + (seed % 5) - 2)),
        totyTag: undefined,
      };
      const ovr = calibrated.ovr;
      const totyTag = calibrated.totyTag;

      const manualOverride = normOvrCfg.manualOverrides[raw.id];
      const age =
        manualOverride?.age !== undefined && manualOverride.age >= 15 && manualOverride.age <= 45
          ? Math.round(manualOverride.age)
          : computeAgeFromDob(raw.fechaNacimiento, seed, voteIndex.playerAgesById.get(raw.id));
      const voteSignal = voteIndex.byPlayer.get(raw.id);
      const computedPotential = computePlayerPotential({
        ovr,
        age,
        sportType: meta.sportType,
        stats: raw.stats,
        teamStageRank: teamProfile.stageRank,
        totyBallotCount: voteSignal?.totyBallotCount ?? 0,
        maxTotyBallots: voteIndex.maxTotyBallots,
        isTotyWinner: Boolean(voteSignal?.isTotyWinner || voteSignal?.hasCustomTotyCard),
        isTotyRunnerUp: Boolean(voteSignal?.isTotyRunnerUp),
        hasAwardVotes: Boolean(
          voteSignal &&
            (voteSignal.championshipMvpCount > 0 ||
              voteSignal.positionAwardCount > 0 ||
              voteSignal.matchMvpCount > 0)
        ),
        isSeleccionadoUfro: Boolean(raw.esSeleccionadoUfro),
        weights: normOvrCfg.weights,
      });
      const potential =
        manualOverride?.potential !== undefined
          ? Math.max(ovr, Math.min(99, Math.round(manualOverride.potential)))
          : computedPotential;

      const dorsal = pickRealisticDorsal(pos, usedDorsals, raw.dorsal || undefined);
      usedDorsals.add(dorsal);

      const marketValue = computePlayerMarketValue(ovr, age, potential);
      const salary = computePlayerSalary(ovr);
      const role: DtPlayerRole =
        totyTag === 'TOTY 2026' || ovr >= teamProfile.performanceOvr + 3
          ? 'Estrella'
          : ovr >= teamProfile.performanceOvr - 2
            ? 'Titular'
            : age <= 19
              ? 'Promesa'
              : 'Rotación';

      const fullName =
        [raw.nombre, raw.apellidoPaterno].filter(Boolean).join(' ').trim() ||
        `Jugador ${idx + 1}`;
      clubSquad.push({
        id: raw.id,
        name: fullName,
        teamId: team.id,
        disciplineGroup,
        position: pos,
        dorsal,
        age,
        career: raw.carrera || team.carrera,
        facultad: raw.facultad || team.facultad,
        ovr,
        potential,
        attributes: generatePlayerAttributes(meta.sportType, pos, ovr, seed),
        recentRatings: [],
        marketValue,
        salary,
        releaseClause: Math.round((marketValue * 1.45) / 5_000) * 5_000,
        contractYearsLeft: 1 + (seed % 3),
        role,
        morale: 76 + (seed % 15),
        fitness: 92 + (seed % 8),
        isSeleccionadoUfro: Boolean(raw.esSeleccionadoUfro),
        isExternal: Boolean(raw.carrera && raw.carrera !== team.carrera),
        transferListed: false,
        wantToLeave: false,
        injuredDaysRemaining: 0,
        yearsToGraduate: Math.max(1, 25 - age),
        training: { focus: 'NINGUNO', weeksRemaining: 0, totalWeeks: 0 },
        stats: {
          pj: 0,
          goalsOrPoints: 0,
          assistsOrRebounds: 0,
          blocksOrAces: 0,
          cleanSheets: 0,
          ratingSum: 0,
          minutesPlayed: 0,
        },
        toty2026Tag: totyTag,
      });
    });

    // Ensure every team has a playable squad (starters + bench) with natural OVR spread
    const minPlayable = Math.min(meta.maxSquadSize, meta.startersCount + 4);
    const positions = getSportPositions(meta.sportType);
    const f7OutfieldCycle = ['DEF', 'MED', 'DEL', 'DEF', 'MED', 'DEL'];
    let synthIdx = 0;
    const synthFloor = divLevel === 1 ? 66 : divLevel === 2 ? 63 : 60;
    const synthCeil = divLevel === 1 ? 80 : divLevel === 2 ? 76 : 73;
    while (clubSquad.length < minPlayable) {
      const gkCount = clubSquad.filter((p) => p.position === 'POR').length;
      const needPos =
        meta.sportType === 'futbol7'
          ? gkCount === 0
            ? 'POR'
            : clubSquad.length === minPlayable - 1 && gkCount < 2
              ? 'POR'
              : f7OutfieldCycle[synthIdx % f7OutfieldCycle.length]
          : positions[synthIdx % positions.length];
      const dorsal = pickRealisticDorsal(needPos, usedDorsals);
      usedDorsals.add(dorsal);
      const seed = hashSeed(`${team.id}-synth-${synthIdx}`);
      // Spread synthetic starters/rotation players across a cohesive -5 .. +2 curve
      const tierOffset =
        synthIdx < meta.startersCount
          ? 2 - Math.round((synthIdx / Math.max(1, meta.startersCount - 1)) * 4.5)
          : -3.5 - (synthIdx - meta.startersCount) * 1.1;
      const jitter = ((seed % 5) - 2) * 0.6;
      const synthOvr = Math.max(
        synthFloor,
        Math.min(synthCeil, Math.round(teamProfile.performanceOvr + tierOffset + jitter))
      );
      clubSquad.push(
        createSyntheticPlayer({
          id: `dt-syn-${team.id}-${synthIdx}`,
          teamId: team.id,
          disciplineGroup,
          career: team.carrera,
          facultad: team.facultad,
          position: needPos,
          dorsal,
          ovr: synthOvr,
          female,
          seed,
        })
      );
      synthIdx += 1;
    }

    // Coherent Team OVR: blends 2026 team campaign OVR with top starting lineup OVR
    const topStarters = [...clubSquad]
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, meta.startersCount);
    const avgTopOvr =
      topStarters.length > 0
        ? topStarters.reduce((acc, p) => acc + p.ovr, 0) / topStarters.length
        : teamProfile.performanceOvr;
    const strengthOvr = Math.round(teamProfile.performanceOvr * 0.45 + avgTopOvr * 0.55);

    const budget = computeInitialBudget(team, strengthOvr, divLevel);
    const clubValue =
      clubSquad.reduce((acc, p) => acc + p.marketValue, 0) +
      budget +
      (divLevel === 1 ? 250_000 : 120_000);
    const expectations = estimateClubExpectations(team, strengthOvr, divLevel);
    const primaryColor = CLUB_COLOR_PALETTE[hashSeed(team.id) % CLUB_COLOR_PALETTE.length];
    const awayColor = pickContrastingAwayColor(primaryColor);
    const patterns: DtKitPattern[] = ['solid', 'stripes', 'sash', 'hoops'];
    const kitPattern = patterns[hashSeed(`${team.id}-pat`) % patterns.length];
    const stadiumOptions = [
      'Cancha Sintética Norte UFRO',
      'Complejo Deportivo Campus Andrés Bello',
      'Cancha 2 Gimnasio Olímpico UFRO',
      'Cancha Sur Facultad de Ingeniería',
      'Estadio Universitario Temuco',
    ];
    const stadiumName = stadiumOptions[hashSeed(`${team.id}-st`) % stadiumOptions.length];
    const fanClubName = `La Banda de ${team.sigla}`;
    const fanChant = `¡Vamos ${team.sigla}, hoy ganamos en la UFRO!`;

    clubs.push({
      id: team.id,
      nombre: team.nombre,
      sigla: team.sigla,
      escudo: team.escudo,
      carrera: team.carrera,
      facultad: team.facultad,
      disciplineGroup,
      disciplineId: team.disciplineId,
      divisionLevel: divLevel,
      originalDivisionLevel: divLevel,
      primaryColor,
      awayColor,
      kitPattern,
      fanClubName,
      fanChant,
      stadiumName,
      budget,
      clubValue,
      expectations,
      boardSatisfaction: 72,
      fanSatisfaction: 74,
      strengthOvr,
      stage2026Label: teamProfile.stageLabel,
      tactics: buildDefaultTactics(clubSquad, meta.sportType),
    });

    players.push(...clubSquad);
  }

  // Seed 14 Free Agents so the Transfer Market always has immediate $0 signings
  const freeCareers = [
    { c: 'Ingeniería Civil Informática', f: 'Facultad de Ingeniería y Ciencias' },
    { c: 'Pedagogía en Educación Física, Deportes y Recreación', f: 'Facultad de Educación, Ciencias Sociales y Humanidades' },
    { c: 'Derecho', f: 'Facultad de Ciencias Jurídicas y Empresariales' },
    { c: 'Medicina', f: 'Facultad de Medicina' },
    { c: 'Kinesiología', f: 'Facultad de Medicina' },
    { c: 'Agronomía', f: 'Facultad de Ciencias Agropecuarias y Medioambiente' },
    { c: 'Ingeniería Comercial', f: 'Facultad de Ciencias Jurídicas y Empresariales' },
  ];
  const positions = getSportPositions(meta.sportType);
  for (let i = 0; i < 14; i += 1) {
    const seed = hashSeed(`free-agent-${disciplineGroup}-${i}`);
    const cf = freeCareers[i % freeCareers.length];
    const ovr = 64 + (seed % 14); // 64..77
    const fa = createSyntheticPlayer({
      id: `dt-fa-${disciplineGroup}-${i}`,
      teamId: 'FREE_AGENT',
      disciplineGroup,
      career: cf.c,
      facultad: cf.f,
      position: positions[i % positions.length],
      dorsal: 10 + i,
      ovr,
      female,
      seed,
    });
    fa.contractYearsLeft = 0;
    fa.marketValue = 0;
    fa.releaseClause = undefined;
    players.push(fa);
  }

  clubs.sort((a, b) => a.divisionLevel - b.divisionLevel || b.strengthOvr - a.strengthOvr);
  return { clubs, players };
}

export function applyDivisionSwap(
  clubs: DtClub[],
  players: DtPlayer[],
  selectedClubId: string,
  swapWithClubId: string
): { clubs: DtClub[]; players: DtPlayer[] } {
  const clubA = clubs.find((c) => c.id === selectedClubId);
  const clubB = clubs.find((c) => c.id === swapWithClubId);
  if (!clubA || !clubB || clubA.id === clubB.id) {
    return { clubs, players };
  }

  const divA = clubA.divisionLevel;
  const divB = clubB.divisionLevel;
  const discA = clubA.disciplineId;
  const discB = clubB.disciplineId;
  const demoted = divB > divA;

  const nextClubs = clubs.map((c) => {
    if (c.id === clubA.id) {
      return { ...c, divisionLevel: divB, disciplineId: discB };
    }
    if (c.id === clubB.id) {
      return { ...c, divisionLevel: divA, disciplineId: discA };
    }
    return c;
  });

  const nextPlayers = players.map((p) => {
    if (p.teamId !== clubA.id) return p;
    if (demoted) {
      const upset = p.ovr >= 68;
      return {
        ...p,
        morale: Math.max(25, p.morale - (upset ? 26 : 10)),
        wantToLeave: upset,
      };
    }
    return {
      ...p,
      morale: Math.min(96, p.morale + 10),
      wantToLeave: false,
    };
  });

  return { clubs: nextClubs, players: nextPlayers };
}

export function validateSquadAddition(
  disciplineGroup: DtDisciplineGroup,
  club: DtClub,
  currentSquad: DtPlayer[],
  incoming: DtPlayer
): { valid: boolean; reason?: string } {
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];
  if (currentSquad.length >= meta.maxSquadSize) {
    return {
      valid: false,
      reason: `Plantel completo (${currentSquad.length}/${meta.maxSquadSize}). Libera o vende un jugador primero.`,
    };
  }

  const isIncomingExternal = incoming.career !== club.carrera;
  const currentExternals = currentSquad.filter((p) => p.career !== club.carrera).length;
  if (isIncomingExternal && currentExternals >= meta.maxExternals) {
    return {
      valid: false,
      reason: `Límite de externos alcanzado (${currentExternals}/${meta.maxExternals}) para ${club.carrera}.`,
    };
  }

  const currentUfro = currentSquad.filter((p) => p.isSeleccionadoUfro).length;
  if (incoming.isSeleccionadoUfro && currentUfro >= meta.maxUfroSelected) {
    return {
      valid: false,
      reason: `Límite de Seleccionados UFRO alcanzado (${currentUfro}/${meta.maxUfroSelected}).`,
    };
  }

  return { valid: true };
}

export function getClubAverageOvr(
  players: DtPlayer[],
  clubId: string,
  startersCount = 7
): number {
  const squad = players.filter((p) => p.teamId === clubId);
  if (squad.length === 0) return 60;
  const sorted = [...squad].sort((a, b) => b.ovr - a.ovr);
  const top = sorted.slice(0, Math.min(startersCount, sorted.length));
  const bench = sorted.slice(top.length);
  const topAvg = top.reduce((acc, p) => acc + p.ovr, 0) / top.length;
  if (bench.length === 0) return Math.round(topAvg);
  const benchAvg = bench.reduce((acc, p) => acc + p.ovr, 0) / bench.length;
  return Math.round(topAvg * 0.85 + benchAvg * 0.15);
}

export function formatClp(amount: number): string {
  return `$${Math.round(amount).toLocaleString('es-CL')}`;
}

export function getDivisionLabel(level: 1 | 2 | 3, hasDivisions: boolean): string {
  if (!hasDivisions) return 'División Única';
  if (level === 1) return 'Primera División';
  if (level === 2) return 'Segunda División';
  return 'Tercera División';
}

/**
 * Non-destructively upgrades an existing pre-v2 saved NOT F.C career so previously flat
 * squad OVRs (e.g. everyone capped at 89) receive the dynamic v2 hierarchy and TOTY separation
 * while preserving user progress, transfers, dates, match stats, and tactics.
 */
export function recalibrateCareerSaveOvrs(
  career: DtCareerState,
  allTeams: Team[],
  allPlayers: Player[],
  allMatches: Match[],
  awardsContext?: DtValuationAwardsContext
): DtCareerState {
  const targetRevision = normalizeOvrCalibrationConfig(awardsContext?.ovrConfig).revision;
  if (
    career.ovrCalibrationVersion === CURRENT_OVR_CALIBRATION_VERSION &&
    (career.ovrConfigRevision ?? 0) === targetRevision
  ) {
    return career;
  }

  const fresh = buildDisciplineUniverse(
    career.disciplineGroup,
    allTeams,
    allPlayers,
    allMatches,
    awardsContext
  );
  const freshPlayerById = new Map(fresh.players.map((p) => [p.id, p]));
  const freshClubById = new Map(fresh.clubs.map((c) => [c.id, c]));

  const meta = DT_DISCIPLINE_GROUP_MAP[career.disciplineGroup];
  const yearsElapsed = Math.max(0, (career.seasonYear ?? 2027) - 2027);

  const updatedPlayers = career.players.map((p) => {
    const ref = freshPlayerById.get(p.id);
    if (!ref) {
      return {
        ...p,
        attributes:
          p.attributes ??
          generatePlayerAttributes(meta.sportType, p.position, p.ovr, hashSeed(p.id + p.name)),
        recentRatings: p.recentRatings ?? [],
      };
    }
    return {
      ...p,
      age: ref.age + yearsElapsed,
      yearsToGraduate: Math.max(1, ref.yearsToGraduate - yearsElapsed),
      position: ref.position,
      ovr: ref.ovr,
      potential: Math.max(ref.ovr, ref.potential),
      attributes: ref.attributes,
      recentRatings: p.recentRatings ?? [],
      marketValue: ref.marketValue,
      salary: ref.salary,
      releaseClause: ref.releaseClause,
      role: ref.role,
      isSeleccionadoUfro: ref.isSeleccionadoUfro,
      toty2026Tag: ref.toty2026Tag,
    };
  });

  const playerById = new Map(updatedPlayers.map((p) => [p.id, p]));
  const updatedClubs = career.clubs.map((c) => {
    const refClub = freshClubById.get(c.id);
    const clubPlayers = updatedPlayers.filter((p) => p.teamId === c.id);
    const topStarters = [...clubPlayers]
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, meta.startersCount);
    const avgTop =
      topStarters.length > 0
        ? topStarters.reduce((acc, p) => acc + p.ovr, 0) / topStarters.length
        : refClub?.strengthOvr ?? c.strengthOvr;
    const nextStrength = refClub
      ? Math.round(refClub.strengthOvr * 0.5 + avgTop * 0.5)
      : Math.round(avgTop);

    // If a player's position changed via TOTY calibration (e.g., a TOTY goalkeeper was identified),
    // ensure slot 0 in Fútbol 7 holds an actual POR when available on the squad.
    let baseTactics = c.tactics;
    if (meta.sportType === 'futbol7' && baseTactics.starterIds.length > 0) {
      const slot0Player = playerById.get(baseTactics.starterIds[0]);
      if (slot0Player && slot0Player.position !== 'POR') {
        const bestGk = [...clubPlayers]
          .filter((p) => p.position === 'POR')
          .sort((a, b) => b.ovr - a.ovr)[0];
        if (bestGk) {
          const nextStarters = [...baseTactics.starterIds];
          const existingIdx = nextStarters.indexOf(bestGk.id);
          if (existingIdx > 0) {
            nextStarters[existingIdx] = nextStarters[0];
            nextStarters[0] = bestGk.id;
          } else if (existingIdx === -1) {
            nextStarters[0] = bestGk.id;
          }
          baseTactics = { ...baseTactics, starterIds: nextStarters };
        }
      }
    }

    // Reconcile full starting lineup (auto-replacing any missing/transferred starters),
    // instructions, captain/set-piece takers, and presets
    const reconciledTactics = reconcileClubLineup(
      baseTactics,
      clubPlayers,
      career.disciplineGroup
    );

    return {
      ...c,
      strengthOvr: nextStrength,
      stage2026Label: refClub?.stage2026Label ?? c.stage2026Label,
      tactics: reconciledTactics,
    };
  });

  return {
    ...career,
    clubs: updatedClubs,
    players: updatedPlayers,
    careerRecords: career.careerRecords ?? {
      totalWins: career.manager.totalWins ?? 0,
      totalDraws: career.manager.totalDraws ?? 0,
      totalLosses: career.manager.totalLosses ?? 0,
      goalsFor: 0,
      goalsAgainst: 0,
      rivalWins: 0,
      rivalDraws: 0,
      rivalLosses: 0,
      clubAllTimeScorers: {},
    },
    ovrCalibrationVersion: CURRENT_OVR_CALIBRATION_VERSION,
    ovrConfigRevision: targetRevision,
  };
}

/**
 * Non-destructively reconciles every real player's age inside a NOT F.C career
 * against authoritative database ages (`awardsContext.awardsSummary.playerAgesById`
 * and any hydrated `fechaNacimiento` on `allPlayers`), respecting `yearsElapsed`
 * across seasons. Returns the exact same `career` reference if all ages already match.
 */
export function syncCareerRealPlayerAges(
  career: DtCareerState,
  allPlayers: Player[],
  awardsContext?: DtValuationAwardsContext,
  referenceDate?: Date
): DtCareerState {
  const realAgeById = new Map<string, number>();

  const summaryAges = awardsContext?.awardsSummary?.playerAgesById;
  if (summaryAges) {
    for (const [pid, ageVal] of Object.entries(summaryAges)) {
      if (
        pid &&
        typeof ageVal === 'number' &&
        Number.isFinite(ageVal) &&
        ageVal >= 15 &&
        ageVal <= 65
      ) {
        realAgeById.set(pid, Math.round(ageVal));
      }
    }
  }

  const manualOverrides = awardsContext?.ovrConfig?.manualOverrides ?? {};
  // Also collect any direct fechaNacimiento present on hydrated players (e.g. admin session)
  // Using strict 3-part name (nombre + apellidoPaterno + apellidoMaterno) to prevent homonym collisions!
  const agesByNormalizedName = new Map<string, Set<number>>();
  for (const raw of allPlayers) {
    const manualAge = manualOverrides[raw.id]?.age;
    let resolvedAge =
      manualAge !== undefined && manualAge >= 15 && manualAge <= 45
        ? Math.round(manualAge)
        : (realAgeById.get(raw.id) ?? null);
    if (manualAge !== undefined && resolvedAge !== null) {
      realAgeById.set(raw.id, resolvedAge);
    }
    if (resolvedAge === null && raw.fechaNacimiento) {
      const exact = calculateExactAgeFromDob(raw.fechaNacimiento, referenceDate);
      if (exact !== null) {
        resolvedAge = exact;
        realAgeById.set(raw.id, exact);
      }
    }
    if (resolvedAge !== null) {
      const strictFullName = normalizeSearchText(
        [raw.nombre, raw.apellidoPaterno, raw.apellidoMaterno].filter(Boolean).join(' ')
      );
      const tokenCount = strictFullName.split(/\s+/).filter(Boolean).length;
      if (strictFullName && tokenCount >= 3) {
        let set = agesByNormalizedName.get(strictFullName);
        if (!set) {
          set = new Set<number>();
          agesByNormalizedName.set(strictFullName, set);
        }
        set.add(resolvedAge);
      }
    }
  }

  if (realAgeById.size === 0) return career;

  const yearsElapsed = Math.max(0, (career.seasonYear ?? 2027) - 2027);
  let changed = false;

  const nextPlayers = career.players.map((p) => {
    // Skip synthetic / generated freshman / regen players
    if (
      p.id.startsWith('dtp-synth-') ||
      p.id.startsWith('dtp-mechon-') ||
      p.id.startsWith('dtp-regen-') ||
      p.id.startsWith('pl-youth-')
    ) {
      return p;
    }
    let baseAge = realAgeById.get(p.id);
    if (baseAge === undefined) {
      const normName = normalizeSearchText(p.name);
      const nameAges =
        normName && normName.split(/\s+/).filter(Boolean).length >= 3
          ? agesByNormalizedName.get(normName)
          : undefined;
      if (nameAges && nameAges.size === 1) {
        baseAge = Array.from(nameAges)[0];
      }
    }
    if (baseAge === undefined) return p;

    const targetAge = baseAge + yearsElapsed;
    const targetYearsToGrad = Math.max(1, 25 - targetAge);
    if (p.age === targetAge && p.yearsToGraduate === targetYearsToGrad) {
      return p;
    }

    changed = true;
    const nextPotential =
      yearsElapsed === 0
        ? Math.min(
            95,
            Math.max(
              p.ovr,
              p.potential + (getAgePotentialGrowth(targetAge) - getAgePotentialGrowth(p.age))
            )
          )
        : Math.max(p.ovr, p.potential);
    const nextMarketValue =
      yearsElapsed === 0
        ? computePlayerMarketValue(p.ovr, targetAge, nextPotential)
        : p.marketValue;

    return {
      ...p,
      age: targetAge,
      yearsToGraduate: targetYearsToGrad,
      potential: nextPotential,
      marketValue: nextMarketValue,
    };
  });

  if (!changed) return career;

  return {
    ...career,
    players: nextPlayers,
  };
}

/**
 * Returns the TOTY edition year if the player is a reigning TOTY winner for `seasonYear`
 * (e.g., TOTY 2026 winners are highlighted during 2027; TOTY 2027 winners during 2028).
 * Non-TOTY award tags such as "Premiado 2026" or "Finalista TOTY" always return `null`.
 */
export function getReigningTotyYear(
  player: Pick<DtPlayer, 'id' | 'toty2026Tag'>,
  seasonYear: number,
  awardsHistory?: DtSeasonAwards[]
): number | null {
  const targetTotyYear = seasonYear - 1;
  if (awardsHistory && awardsHistory.length > 0) {
    const edition = awardsHistory.find((a) => a.seasonYear === targetTotyYear);
    if (edition) {
      return edition.toty.some((entry) => entry.playerId === player.id)
        ? targetTotyYear
        : null;
    }
  }
  if (targetTotyYear === 2026 && player.toty2026Tag === 'TOTY 2026') {
    return 2026;
  }
  return null;
}

export const CURRENT_DORSAL_MIGRATION_VERSION = 1;

export const DORSAL_POOLS_BY_ROLE: Record<'GK' | 'DEF' | 'MED' | 'FWD', number[]> = {
  GK: [1, 13, 25],
  DEF: [2, 3, 4, 12, 14],
  MED: [5, 6, 8, 16, 18, 21],
  FWD: [7, 9, 10, 11, 17, 19, 20],
};

const SECONDARY_DORSAL_POOL = [
  15, 22, 23, 24, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40,
];

export function getDorsalRoleForPosition(position: string): 'GK' | 'DEF' | 'MED' | 'FWD' {
  const pos = (position || '').trim().toUpperCase();
  if (pos === 'POR' || pos === 'ARQ' || pos === 'GK' || pos.includes('ARQUER') || pos.includes('PORTER')) {
    return 'GK';
  }
  if (
    pos === 'DEF' ||
    pos === 'DFC' ||
    pos === 'LI' ||
    pos === 'LD' ||
    pos === 'LAT' ||
    pos === 'LTI' ||
    pos === 'LTD' ||
    pos === 'CAR' ||
    pos === 'CI' ||
    pos === 'CD' ||
    pos === 'CIE' ||
    pos.includes('DEF') ||
    pos.includes('LATERAL')
  ) {
    return 'DEF';
  }
  if (
    pos === 'DEL' ||
    pos === 'DC' ||
    pos === 'SD' ||
    pos === 'EI' ||
    pos === 'ED' ||
    pos === 'EXT' ||
    pos === 'ATA' ||
    pos === 'PIV' ||
    pos === 'MP' ||
    pos.includes('DELAN') ||
    pos.includes('EXTREM')
  ) {
    return 'FWD';
  }
  return 'MED';
}

export function getDorsalPoolForPosition(position: string): number[] {
  return DORSAL_POOLS_BY_ROLE[getDorsalRoleForPosition(position)];
}

/**
 * Picks a realistic dorsal number for `position` without colliding with `usedDorsals`.
 * Preserves `preferredDorsal` only if it is available and belongs to the player's position pool.
 */
export function pickRealisticDorsal(
  position: string,
  usedDorsals: Set<number>,
  preferredDorsal?: number
): number {
  const pool = getDorsalPoolForPosition(position);
  if (
    preferredDorsal !== undefined &&
    Number.isInteger(preferredDorsal) &&
    preferredDorsal >= 1 &&
    preferredDorsal <= 99 &&
    pool.includes(preferredDorsal) &&
    !usedDorsals.has(preferredDorsal)
  ) {
    return preferredDorsal;
  }
  for (const num of pool) {
    if (!usedDorsals.has(num)) return num;
  }
  for (const num of SECONDARY_DORSAL_POOL) {
    if (!usedDorsals.has(num)) return num;
  }
  for (let num = 1; num <= 99; num += 1) {
    if (!usedDorsals.has(num)) return num;
  }
  return 99;
}

const DORSAL_ROLE_PRIORITY: Record<DtPlayerRole, number> = {
  Estrella: 0,
  Titular: 1,
  Rotación: 2,
  Promesa: 3,
};

/**
 * Reassigns realistic unique dorsals for a single club squad grouped by position priority.
 * Higher-hierarchy / higher-OVR players receive primary numbers first.
 */
export function reassignClubDorsalsByPosition(clubPlayers: DtPlayer[]): DtPlayer[] {
  const ordered = [...clubPlayers].sort((a, b) => {
    const rDiff = (DORSAL_ROLE_PRIORITY[a.role] ?? 9) - (DORSAL_ROLE_PRIORITY[b.role] ?? 9);
    if (rDiff !== 0) return rDiff;
    if (b.ovr !== a.ovr) return b.ovr - a.ovr;
    return a.id.localeCompare(b.id);
  });
  const used = new Set<number>();
  const assignedById = new Map<string, number>();

  for (const p of ordered) {
    const dorsal = pickRealisticDorsal(p.position, used, p.dorsal);
    used.add(dorsal);
    assignedById.set(p.id, dorsal);
  }

  return clubPlayers.map((p) => {
    const next = assignedById.get(p.id);
    return next !== undefined && next !== p.dorsal ? { ...p, dorsal: next } : p;
  });
}

/**
 * Reassigns realistic unique dorsals for every club in `players` (leaves `FREE_AGENT` untouched).
 */
export function reassignAllClubDorsals(players: DtPlayer[]): DtPlayer[] {
  const byTeam = new Map<string, DtPlayer[]>();
  for (const p of players) {
    if (!p.teamId || p.teamId === 'FREE_AGENT') continue;
    const list = byTeam.get(p.teamId);
    if (list) list.push(p);
    else byTeam.set(p.teamId, [p]);
  }

  const nextDorsalById = new Map<string, number>();
  for (const squad of byTeam.values()) {
    const updated = reassignClubDorsalsByPosition(squad);
    for (const p of updated) nextDorsalById.set(p.id, p.dorsal);
  }

  let changed = false;
  const result = players.map((p) => {
    const next = nextDorsalById.get(p.id);
    if (next !== undefined && next !== p.dorsal) {
      changed = true;
      return { ...p, dorsal: next };
    }
    return p;
  });
  return changed ? result : players;
}




