import type {
  OvrCalibrationConfig,
  OvrDivisionBounds,
  OvrManualOverride,
  OvrWeightsConfig,
} from '../../types/tournament';

export type OvrBalancePresetId = 'equilibrado' | 'compacto' | 'estrella';

export interface OvrBalancePreset {
  id: OvrBalancePresetId;
  label: string;
  description: string;
  divisions: OvrCalibrationConfig['divisions'];
  weights: OvrWeightsConfig;
}

export interface OvrDistributionBucket {
  label: string;
  count: number;
  pct: number;
}

export interface OvrDistributionSummary {
  count: number;
  min: number;
  max: number;
  spread: number;
  mean: number;
  median: number;
  p10: number;
  p90: number;
  buckets: OvrDistributionBucket[];
}

export const DEFAULT_OVR_CALIBRATION_CONFIG: OvrCalibrationConfig = {
  revision: 0,
  divisions: {
    div1: { minFloor: 66, nonTotyMax: 81, ufroMin: 80, ufroMax: 86, totyMin: 83, totyMax: 90 },
    div2: { minFloor: 63, nonTotyMax: 77, ufroMin: 76, ufroMax: 82, totyMin: 79, totyMax: 86 },
    div3: { minFloor: 60, nonTotyMax: 74, ufroMin: 73, ufroMax: 79, totyMin: 76, totyMax: 83 },
  },
  weights: {
    goalsWeight: 1,
    stageWeight: 1,
    totyVotesWeight: 1,
    ufroSelectionWeight: 1,
    squadSpread: 1,
  },
  manualOverrides: {},
};

export const OVR_BALANCE_PRESETS: ReadonlyArray<OvrBalancePreset> = [
  {
    id: 'equilibrado',
    label: 'Equilibrado UFRO',
    description: 'Brecha realista entre planteles y figuras TOTY / Selección UFRO (66–90 en 1ª Div).',
    divisions: {
      div1: { minFloor: 66, nonTotyMax: 81, ufroMin: 80, ufroMax: 86, totyMin: 83, totyMax: 90 },
      div2: { minFloor: 63, nonTotyMax: 77, ufroMin: 76, ufroMax: 82, totyMin: 79, totyMax: 86 },
      div3: { minFloor: 60, nonTotyMax: 74, ufroMin: 73, ufroMax: 79, totyMin: 76, totyMax: 83 },
    },
    weights: {
      goalsWeight: 1,
      stageWeight: 1,
      totyVotesWeight: 1,
      ufroSelectionWeight: 1,
      squadSpread: 1,
    },
  },
  {
    id: 'compacto',
    label: 'Liga Pareja',
    description: 'Rango muy compacto para máxima competitividad entre todos los equipos (70–87 en 1ª Div).',
    divisions: {
      div1: { minFloor: 70, nonTotyMax: 80, ufroMin: 80, ufroMax: 84, totyMin: 82, totyMax: 87 },
      div2: { minFloor: 68, nonTotyMax: 77, ufroMin: 77, ufroMax: 81, totyMin: 79, totyMax: 84 },
      div3: { minFloor: 65, nonTotyMax: 75, ufroMin: 74, ufroMax: 78, totyMin: 76, totyMax: 81 },
    },
    weights: {
      goalsWeight: 0.75,
      stageWeight: 0.75,
      totyVotesWeight: 0.8,
      ufroSelectionWeight: 0.75,
      squadSpread: 0.7,
    },
  },
  {
    id: 'estrella',
    label: 'Brecha Estelar',
    description: 'Mayor diferencia para premiar campeones, goleadores, TOTY y Selección UFRO (62–93 en 1ª Div).',
    divisions: {
      div1: { minFloor: 62, nonTotyMax: 82, ufroMin: 81, ufroMax: 89, totyMin: 84, totyMax: 93 },
      div2: { minFloor: 58, nonTotyMax: 78, ufroMin: 77, ufroMax: 85, totyMin: 80, totyMax: 89 },
      div3: { minFloor: 54, nonTotyMax: 74, ufroMin: 73, ufroMax: 81, totyMin: 76, totyMax: 85 },
    },
    weights: {
      goalsWeight: 1.3,
      stageWeight: 1.25,
      totyVotesWeight: 1.35,
      ufroSelectionWeight: 1.3,
      squadSpread: 1.25,
    },
  },
];

const MAX_MANUAL_OVERRIDES = 2500;
const SAFE_PLAYER_ID_REGEX = /^[^\s\x00-\x1f]{1,128}$/;

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function clampWeight(val: unknown, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(0, Math.min(2, num)) * 100) / 100;
}

function normalizeDivisionBounds(
  raw: Partial<OvrDivisionBounds> | undefined | null,
  fallback: OvrDivisionBounds
): OvrDivisionBounds {
  const minFloor = clampInt(raw?.minFloor, fallback.minFloor, 40, 88);
  const nonTotyMax = clampInt(raw?.nonTotyMax, fallback.nonTotyMax, Math.min(92, minFloor + 4), 95);
  const ufroMin = clampInt(raw?.ufroMin, fallback.ufroMin, 45, 96);
  const ufroMax = clampInt(raw?.ufroMax, fallback.ufroMax, ufroMin, 98);
  const totyMin = clampInt(raw?.totyMin, fallback.totyMin, 50, 97);
  const totyMax = clampInt(raw?.totyMax, fallback.totyMax, totyMin, 99);
  return {
    minFloor,
    nonTotyMax,
    ufroMin,
    ufroMax,
    totyMin,
    totyMax,
  };
}

function normalizeWeights(
  raw: Partial<OvrWeightsConfig> | undefined | null
): OvrWeightsConfig {
  const d = DEFAULT_OVR_CALIBRATION_CONFIG.weights;
  return {
    goalsWeight: clampWeight(raw?.goalsWeight, d.goalsWeight),
    stageWeight: clampWeight(raw?.stageWeight, d.stageWeight),
    totyVotesWeight: clampWeight(raw?.totyVotesWeight, d.totyVotesWeight),
    ufroSelectionWeight: clampWeight(raw?.ufroSelectionWeight, d.ufroSelectionWeight),
    squadSpread: clampWeight(raw?.squadSpread, d.squadSpread),
  };
}

export function normalizeOvrCalibrationConfig(
  raw: Partial<OvrCalibrationConfig> | null | undefined
): OvrCalibrationConfig {
  const d = DEFAULT_OVR_CALIBRATION_CONFIG;
  if (!raw || typeof raw !== 'object') {
    return {
      revision: d.revision,
      divisions: {
        div1: { ...d.divisions.div1 },
        div2: { ...d.divisions.div2 },
        div3: { ...d.divisions.div3 },
      },
      weights: { ...d.weights },
      manualOverrides: {},
    };
  }

  const manualOverrides: Record<string, OvrManualOverride> = {};
  if (raw.manualOverrides && typeof raw.manualOverrides === 'object' && !Array.isArray(raw.manualOverrides)) {
    let count = 0;
    for (const [playerId, entry] of Object.entries(raw.manualOverrides)) {
      if (count >= MAX_MANUAL_OVERRIDES) break;
      if (!SAFE_PLAYER_ID_REGEX.test(playerId) || !entry || typeof entry !== 'object') continue;
      const rawOvr = Number((entry as OvrManualOverride).ovr);
      if (!Number.isFinite(rawOvr) || rawOvr < 40 || rawOvr > 99) continue;
      const ovr = Math.round(rawOvr);
      const rawPot = (entry as OvrManualOverride).potential;
      const rawAge = (entry as OvrManualOverride).age;
      const overrideObj: OvrManualOverride = { ovr };
      if (rawPot !== undefined && rawPot !== null && Number.isFinite(Number(rawPot))) {
        overrideObj.potential = Math.max(ovr, clampInt(rawPot, ovr, 40, 99));
      }
      if (rawAge !== undefined && rawAge !== null && Number.isFinite(Number(rawAge))) {
        overrideObj.age = clampInt(rawAge, 21, 15, 45);
      }
      manualOverrides[playerId] = overrideObj;
      count += 1;
    }
  }

  return {
    revision: clampInt(raw.revision, 0, 0, 1_000_000),
    ...(typeof raw.updatedAt === 'string' && raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
    divisions: {
      div1: normalizeDivisionBounds(raw.divisions?.div1, d.divisions.div1),
      div2: normalizeDivisionBounds(raw.divisions?.div2, d.divisions.div2),
      div3: normalizeDivisionBounds(raw.divisions?.div3, d.divisions.div3),
    },
    weights: normalizeWeights(raw.weights),
    manualOverrides,
  };
}

export function validateOvrCalibrationConfig(
  raw: unknown
): { ok: true; config: OvrCalibrationConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Configuración OVR inválida.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.manualOverrides !== undefined && (typeof obj.manualOverrides !== 'object' || obj.manualOverrides === null || Array.isArray(obj.manualOverrides))) {
    return { ok: false, error: 'El mapa de ajustes manuales de OVR es inválido.' };
  }
  const overrideCount =
    obj.manualOverrides && typeof obj.manualOverrides === 'object'
      ? Object.keys(obj.manualOverrides as Record<string, unknown>).length
      : 0;
  if (overrideCount > MAX_MANUAL_OVERRIDES) {
    return { ok: false, error: `Se superó el máximo de ${MAX_MANUAL_OVERRIDES} ajustes manuales.` };
  }

  const normalized = normalizeOvrCalibrationConfig(raw as Partial<OvrCalibrationConfig>);
  return { ok: true, config: normalized };
}

export function getDivisionBoundsForLevel(
  config: OvrCalibrationConfig | undefined,
  divLevel: 1 | 2 | 3
): OvrDivisionBounds {
  const normalized = normalizeOvrCalibrationConfig(config);
  if (divLevel === 1) return normalized.divisions.div1;
  if (divLevel === 2) return normalized.divisions.div2;
  return normalized.divisions.div3;
}

/**
 * Generates an auto-balanced OvrCalibrationConfig.
 * - If `presetId` is provided, applies that preset directly.
 * - Otherwise, performs adaptive auto-balance targeting a cohesive competitive spread
 *   based on the current evaluated player OVRs (default target ~74 mean in D1, <=22 spread).
 */
export function computeAutoBalancedOvrConfig(
  current: OvrCalibrationConfig | undefined,
  options?: {
    presetId?: OvrBalancePresetId;
    clearManualOverrides?: boolean;
    observedOvrs?: number[];
  }
): OvrCalibrationConfig {
  const base = normalizeOvrCalibrationConfig(current);
  const manualOverrides = options?.clearManualOverrides ? {} : { ...base.manualOverrides };

  if (options?.presetId) {
    const preset =
      OVR_BALANCE_PRESETS.find((p) => p.id === options.presetId) ?? OVR_BALANCE_PRESETS[0];
    return {
      revision: base.revision,
      divisions: {
        div1: { ...preset.divisions.div1 },
        div2: { ...preset.divisions.div2 },
        div3: { ...preset.divisions.div3 },
      },
      weights: { ...preset.weights },
      manualOverrides,
    };
  }

  // Adaptive balancing from live player distribution: compress extreme gaps and center around healthy university bands
  const sample = (options?.observedOvrs ?? []).filter((n) => Number.isFinite(n));
  if (sample.length < 4) {
    const balanced = OVR_BALANCE_PRESETS[0];
    return {
      revision: base.revision,
      divisions: {
        div1: { ...balanced.divisions.div1 },
        div2: { ...balanced.divisions.div2 },
        div3: { ...balanced.divisions.div3 },
      },
      weights: { ...balanced.weights },
      manualOverrides,
    };
  }

  const minObs = Math.min(...sample);
  const maxObs = Math.max(...sample);
  const spread = maxObs - minObs;
  const meanObs = sample.reduce((acc, v) => acc + v, 0) / sample.length;

  // Target cohesive university band: ~67..88 in D1 if spread was too wide, gently expand if too flat
  const shift = Math.round(Math.max(-3, Math.min(3, 74 - meanObs)));
  const compress = spread > 24;
  const tooFlat = spread < 12;

  const targetD1Floor = compress ? 68 : tooFlat ? 64 : 66 + shift;
  const targetD1RegularMax = compress ? 80 : tooFlat ? 82 : 81 + shift;
  const targetD1TotyMax = compress ? 88 : tooFlat ? 91 : 90 + shift;

  const clampB = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
  const makeBounds = (offset: number): OvrDivisionBounds => {
    const minFloor = clampB(targetD1Floor - offset, 52, 78);
    const nonTotyMax = clampB(targetD1RegularMax - offset, minFloor + 8, 88);
    const ufroMin = clampB(nonTotyMax - 1, minFloor + 7, 87);
    const ufroMax = clampB(ufroMin + 6, ufroMin + 3, 93);
    const totyMin = clampB(nonTotyMax + 2, minFloor + 10, 91);
    const totyMax = clampB(targetD1TotyMax - offset, totyMin + 4, 96);
    return { minFloor, nonTotyMax, ufroMin, ufroMax, totyMin, totyMax };
  };

  return {
    revision: base.revision,
    divisions: {
      div1: makeBounds(0),
      div2: makeBounds(3),
      div3: makeBounds(6),
    },
    weights: {
      goalsWeight: compress ? 0.9 : tooFlat ? 1.15 : 1,
      stageWeight: compress ? 0.9 : tooFlat ? 1.15 : 1,
      totyVotesWeight: compress ? 0.95 : tooFlat ? 1.2 : 1,
      ufroSelectionWeight: compress ? 0.9 : tooFlat ? 1.15 : 1,
      squadSpread: compress ? 0.85 : tooFlat ? 1.2 : 1,
    },
    manualOverrides,
  };
}

export function computeOvrDistributionSummary(ovrs: number[]): OvrDistributionSummary {
  const clean = ovrs.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const count = clean.length;
  const bucketDefs: Array<{ label: string; test: (v: number) => boolean }> = [
    { label: '<65', test: (v) => v < 65 },
    { label: '65–69', test: (v) => v >= 65 && v <= 69 },
    { label: '70–74', test: (v) => v >= 70 && v <= 74 },
    { label: '75–79', test: (v) => v >= 75 && v <= 79 },
    { label: '80–84', test: (v) => v >= 80 && v <= 84 },
    { label: '85+', test: (v) => v >= 85 },
  ];

  if (count === 0) {
    return {
      count: 0,
      min: 0,
      max: 0,
      spread: 0,
      mean: 0,
      median: 0,
      p10: 0,
      p90: 0,
      buckets: bucketDefs.map((b) => ({ label: b.label, count: 0, pct: 0 })),
    };
  }

  const pickPct = (p: number) => clean[Math.min(count - 1, Math.max(0, Math.floor((count - 1) * p)))];
  const min = clean[0];
  const max = clean[count - 1];
  const mean = Math.round((clean.reduce((acc, v) => acc + v, 0) / count) * 10) / 10;
  const median =
    count % 2 === 1
      ? clean[(count - 1) / 2]
      : Math.round(((clean[count / 2 - 1] + clean[count / 2]) / 2) * 10) / 10;

  return {
    count,
    min,
    max,
    spread: max - min,
    mean,
    median,
    p10: pickPct(0.1),
    p90: pickPct(0.9),
    buckets: bucketDefs.map((b) => {
      const c = clean.filter(b.test).length;
      return { label: b.label, count: c, pct: Math.round((c / count) * 100) };
    }),
  };
}
