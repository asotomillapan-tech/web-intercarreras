export type RankingBreakdownCategory =
  | 'titles'
  | 'performance'
  | 'awards'
  | 'progression'
  | 'milestones';

export interface RankingIndexBreakdownItem {
  key: string;
  label: string;
  valueLabel: string;
  points: number;
  weightPct: number;
  category: RankingBreakdownCategory;
}

export type CareerIndexTier =
  | 'Leyenda UFRO'
  | 'Élite'
  | 'Referente'
  | 'Consolidado'
  | 'Promesa';

export interface ChileWeekInfo {
  weekKey: string;
  weekNumber: number;
  year: number;
  label: string;
  dateRangeLabel: string;
  msRemaining: number;
  resetsAtISO: string;
}

export interface WeeklyPodiumEntry {
  rank: 1 | 2 | 3;
  id: string;
  uid: string;
  name: string;
  clubName: string;
  subtitle: string;
  score: number;
  careerIndex: number;
  indexTier: CareerIndexTier;
  titlesCount: number;
  weekKey: string;
}

export interface WeeklyPodiumWeek {
  weekKey: string;
  label: string;
  entries: WeeklyPodiumEntry[];
}

export function buildPreviousWeeklyPodiums<
  T extends {
    id: string;
    uid: string;
    score: number;
    weekKey: string;
    careerIndex?: number;
    indexTier?: CareerIndexTier;
    titlesCount: number;
  },
>(
  entries: T[],
  currentWeekKey: string,
  mapEntry: (entry: T) => { name: string; clubName: string; subtitle: string },
  maxRef: number,
  maxWeeks: number = 4
): { podiums: WeeklyPodiumWeek[]; championUids: string[] } {
  const byWeek = new Map<string, T[]>();
  for (const e of entries) {
    if (!e.weekKey || e.weekKey >= currentWeekKey) continue;
    const list = byWeek.get(e.weekKey) ?? [];
    list.push(e);
    byWeek.set(e.weekKey, list);
  }

  const sortedWeeks = [...byWeek.keys()].sort((a, b) => b.localeCompare(a)).slice(0, maxWeeks);
  const championSet = new Set<string>();
  const podiums: WeeklyPodiumWeek[] = sortedWeeks.map((wk) => {
    const top = [...(byWeek.get(wk) ?? [])]
      .sort((a, b) => b.score - a.score || b.titlesCount - a.titlesCount)
      .slice(0, 3);
    const weekMatch = /^(\d{4})-W(\d{2})$/.exec(wk);
    const label = weekMatch ? `Semana ${weekMatch[2]} · ${weekMatch[1]}` : wk;
    if (top[0]?.uid) championSet.add(top[0].uid);
    return {
      weekKey: wk,
      label,
      entries: top.map((item, idx) => {
        const mapped = mapEntry(item);
        const computed = computeCareerIndexFromScore(item.score, maxRef);
        return {
          rank: (idx + 1) as 1 | 2 | 3,
          id: item.id,
          uid: item.uid,
          name: mapped.name,
          clubName: mapped.clubName,
          subtitle: mapped.subtitle,
          score: item.score,
          careerIndex: item.careerIndex ?? computed.careerIndex,
          indexTier: item.indexTier ?? computed.indexTier,
          titlesCount: item.titlesCount,
          weekKey: wk,
        };
      }),
    };
  });

  // Also include all-time previous week champions even beyond maxWeeks
  for (const [wk, list] of byWeek.entries()) {
    if (!wk || wk >= currentWeekKey) continue;
    const best = [...list].sort((a, b) => b.score - a.score || b.titlesCount - a.titlesCount)[0];
    if (best?.uid) championSet.add(best.uid);
  }

  return { podiums, championUids: [...championSet] };
}

const CHILE_TZ = 'America/Santiago';

const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

function getWallPartsInChile(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: CHILE_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year) || date.getUTCFullYear(),
    month: Number(parts.month) || date.getUTCMonth() + 1,
    day: Number(parts.day) || date.getUTCDate(),
    hour: Number(parts.hour) || 0,
    minute: Number(parts.minute) || 0,
    second: Number(parts.second) || 0,
  };
}

/**
 * Computes the exact UTC instant corresponding to 00:00:00 in America/Santiago
 * for a given Santiago calendar date (y, m, d), DST-safe.
 */
function chileMidnightToUtcMs(year: number, month: number, day: number): number {
  const approxUtc = Date.UTC(year, month - 1, day, 3, 0, 0);
  const sample = getWallPartsInChile(new Date(approxUtc));
  const sampleAsUtc = Date.UTC(
    sample.year,
    sample.month - 1,
    sample.day,
    sample.hour,
    sample.minute,
    sample.second
  );
  const offsetMs = sampleAsUtc - approxUtc; // negative for UTC-3 / UTC-4
  return Date.UTC(year, month - 1, day, 0, 0, 0) - offsetMs;
}

/**
 * Authoritative weekly ranking clock strictly anchored to Monday 00:00 America/Santiago.
 * Shared across client and backend so both career rankings reset at the exact same instant.
 */
export function getChileWeekInfo(now: Date = new Date()): ChileWeekInfo {
  const parts = getWallPartsInChile(now);
  const wallUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const dayNum = wallUtc.getUTCDay() || 7; // Mon=1 .. Sun=7

  // ISO week number using Santiago wall date
  const isoAnchor = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  isoAnchor.setUTCDate(isoAnchor.getUTCDate() + 4 - dayNum);
  const isoYear = isoAnchor.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNumber = Math.ceil(((isoAnchor.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekKey = `${isoYear}-W${String(weekNumber).padStart(2, '0')}`;

  // Date range Mon..Sun in Santiago wall time
  const mondayWall = new Date(Date.UTC(parts.year, parts.month - 1, parts.day - (dayNum - 1)));
  const sundayWall = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + (7 - dayNum)));
  const dateRangeLabel = `${mondayWall.getUTCDate()} ${SHORT_MONTHS_ES[mondayWall.getUTCMonth()]} – ${sundayWall.getUTCDate()} ${SHORT_MONTHS_ES[sundayWall.getUTCMonth()]}`;

  // Next Monday 00:00:00 in America/Santiago
  const nextMondayWall = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + (8 - dayNum)));
  const resetsAtMs = chileMidnightToUtcMs(
    nextMondayWall.getUTCFullYear(),
    nextMondayWall.getUTCMonth() + 1,
    nextMondayWall.getUTCDate()
  );
  const msRemaining = Math.max(0, resetsAtMs - now.getTime());

  return {
    weekKey,
    weekNumber,
    year: isoYear,
    label: `Semana ${String(weekNumber).padStart(2, '0')} · ${isoYear}`,
    dateRangeLabel,
    msRemaining,
    resetsAtISO: new Date(resetsAtMs).toISOString(),
  };
}

export function formatWeeklyCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function getCareerIndexTier(careerIndex: number): CareerIndexTier {
  if (careerIndex >= 850) return 'Leyenda UFRO';
  if (careerIndex >= 680) return 'Élite';
  if (careerIndex >= 500) return 'Referente';
  if (careerIndex >= 320) return 'Consolidado';
  return 'Promesa';
}

/**
 * Normalizes a raw achievement score into a 0–1000 Índice de Carrera
 * with a concave curve so mid-tier progress is legible and 1000 remains prestigious.
 */
export function computeCareerIndexFromScore(
  rawScore: number,
  maxRef: number = 6500
): { careerIndex: number; indexTier: CareerIndexTier } {
  const safeRaw = Math.max(0, Number.isFinite(rawScore) ? rawScore : 0);
  const safeRef = Math.max(100, maxRef);
  const ratio = Math.min(1, safeRaw / safeRef);
  const careerIndex = Math.round(Math.min(1000, Math.pow(ratio, 0.78) * 1000));
  return {
    careerIndex,
    indexTier: getCareerIndexTier(careerIndex),
  };
}

export const DT_INDEX_MAX_REF = 5500;
export const LEYENDAS_INDEX_MAX_REF = 7500;

function finalizeWeights(items: Array<Omit<RankingIndexBreakdownItem, 'weightPct'>>): RankingIndexBreakdownItem[] {
  const positiveTotal = items.reduce((sum, item) => sum + Math.max(0, item.points), 0);
  return items
    .filter((item) => item.points > 0)
    .map((item) => ({
      ...item,
      weightPct: positiveTotal > 0 ? Math.round((item.points / positiveTotal) * 100) : 0,
    }))
    .sort((a, b) => b.points - a.points);
}

export interface DtBreakdownInput {
  titlesCount: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  reputation: number;
  seasonsCompleted: number;
  boardSatisfaction?: number;
  awardsBonusPoints?: number;
  awardsCount?: number;
}

export function buildDtScoreBreakdown(input: DtBreakdownInput): {
  score: number;
  careerIndex: number;
  indexTier: CareerIndexTier;
  breakdown: RankingIndexBreakdownItem[];
} {
  const titlesCount = Math.max(0, Math.round(input.titlesCount));
  const wins = Math.max(0, Math.round(input.wins));
  const draws = Math.max(0, Math.round(input.draws));
  const losses = Math.max(0, Math.round(input.losses));
  const totalMatches = wins + draws + losses;
  const winRate = Number.isFinite(input.winRate)
    ? Math.max(0, Math.min(100, Math.round(input.winRate)))
    : totalMatches > 0
      ? Math.round((wins / totalMatches) * 100)
      : 0;
  const reputation = Math.max(0, Math.min(100, Math.round(input.reputation)));
  const seasons = Math.max(0, Math.round(input.seasonsCompleted));
  const boardSatisfaction = Math.max(0, Math.min(100, Math.round(input.boardSatisfaction ?? 60)));
  const awardsBonus = Math.max(0, Math.round(input.awardsBonusPoints ?? 0));

  const titlePts = titlesCount * 450;
  const winPts = wins * 32;
  const drawPts = draws * 10;
  const winRatePts = winRate * 5;
  const repPts = reputation * 12;
  const seasonPts = seasons * 120;
  const boardPts = Math.round(boardSatisfaction * 2);

  const score = Math.round(
    titlePts + winPts + drawPts + repPts + winRatePts + seasonPts + boardPts + awardsBonus
  );

  const breakdown = finalizeWeights([
    {
      key: 'titles',
      label: 'Títulos oficiales',
      valueLabel: `${titlesCount} título${titlesCount === 1 ? '' : 's'}`,
      points: titlePts,
      category: 'titles',
    },
    {
      key: 'wins',
      label: 'Victorias en banca',
      valueLabel: `${wins}G · ${draws}E · ${losses}P`,
      points: winPts + drawPts,
      category: 'performance',
    },
    {
      key: 'winRate',
      label: 'Efectividad global',
      valueLabel: `${winRate}% triunfos`,
      points: winRatePts,
      category: 'performance',
    },
    {
      key: 'reputation',
      label: 'Reputación DT',
      valueLabel: `${reputation} / 100`,
      points: repPts,
      category: 'progression',
    },
    {
      key: 'awards',
      label: 'Premios y Gala TOTY',
      valueLabel:
        input.awardsCount && input.awardsCount > 0
          ? `${input.awardsCount} distinción${input.awardsCount === 1 ? '' : 'es'}`
          : 'Bonos por temporada',
      points: awardsBonus,
      category: 'awards',
    },
    {
      key: 'seasons',
      label: 'Trayectoria en banquillos',
      valueLabel: `${seasons} temp.`,
      points: seasonPts,
      category: 'milestones',
    },
    {
      key: 'board',
      label: 'Respaldo dirigencial',
      valueLabel: `${boardSatisfaction}% confianza`,
      points: boardPts,
      category: 'milestones',
    },
  ]);

  const { careerIndex, indexTier } = computeCareerIndexFromScore(score, DT_INDEX_MAX_REF);
  return { score, careerIndex, indexTier, breakdown };
}

export interface LeyendasBreakdownInput {
  maxOvr: number;
  titlesCount: number;
  awardsCount: number;
  totyCount: number;
  caps: number;
  semestersPlayed: number;
  uniqueClubs: number;
  stats: {
    g: number;
    a: number;
    m: number;
    pts: number;
    reb: number;
    ast: number;
    blk: number;
    ace: number;
  };
  climbedFromThirdToFirst?: boolean;
  hasScholarship?: boolean;
  postgradStage?: 'PREGRADO' | 'MAGISTER' | 'DOCTORADO';
  sportKey: 'futbol' | 'basquet' | 'voley';
}

export function buildLeyendasScoreBreakdown(input: LeyendasBreakdownInput): {
  score: number;
  careerIndex: number;
  indexTier: CareerIndexTier;
  breakdown: RankingIndexBreakdownItem[];
} {
  const maxOvrPts = Math.round(input.maxOvr) * 25;
  const titlesPts = input.titlesCount * 420;
  const awardsPts = input.awardsCount * 260 + input.totyCount * 140;
  const capsPts = input.caps * 65;
  const statsPts =
    input.stats.g * 16 +
    input.stats.a * 11 +
    Math.round(
      input.stats.pts * 1.4 +
        input.stats.reb * 1.2 +
        input.stats.ast * 1.6 +
        input.stats.blk * 4 +
        input.stats.ace * 5
    );
  const climbedPts = input.climbedFromThirdToFirst ? 600 : 0;
  const loyaltyPts = input.uniqueClubs === 1 && input.semestersPlayed >= 8 ? 350 : 0;
  const scholarshipPts = input.hasScholarship ? 200 : 0;
  const postgradPts =
    input.postgradStage === 'DOCTORADO' ? 350 : input.postgradStage === 'MAGISTER' ? 150 : 0;

  const rawScore =
    maxOvrPts +
    titlesPts +
    awardsPts +
    capsPts +
    statsPts +
    climbedPts +
    loyaltyPts +
    scholarshipPts +
    postgradPts;
  const score = Math.max(0, Math.min(100000, Math.round(rawScore)));

  const statsLabel =
    input.sportKey === 'futbol'
      ? `${input.stats.g}G · ${input.stats.a}A`
      : input.sportKey === 'basquet'
        ? `${input.stats.pts} PTS · ${input.stats.reb} REB · ${input.stats.ast} AST`
        : `${input.stats.pts} PTS · ${input.stats.blk} BLQ · ${input.stats.ace} ACE`;

  const milestonesPts = climbedPts + loyaltyPts + scholarshipPts;
  const milestoneParts: string[] = [];
  if (climbedPts > 0) milestoneParts.push('3ª→1ª');
  if (loyaltyPts > 0) milestoneParts.push('Un solo club');
  if (scholarshipPts > 0) milestoneParts.push('Beca');

  const breakdown = finalizeWeights([
    {
      key: 'titles',
      label: 'Títulos conquistados',
      valueLabel: `${input.titlesCount} título${input.titlesCount === 1 ? '' : 's'}`,
      points: titlesPts,
      category: 'titles',
    },
    {
      key: 'maxOvr',
      label: 'Nivel máximo (OVR)',
      valueLabel: `${Math.round(input.maxOvr)} OVR pico`,
      points: maxOvrPts,
      category: 'progression',
    },
    {
      key: 'awards',
      label: 'Premios y TOTY',
      valueLabel: `${input.awardsCount} premio${input.awardsCount === 1 ? '' : 's'}${input.totyCount > 0 ? ` · ${input.totyCount} TOTY` : ''}`,
      points: awardsPts,
      category: 'awards',
    },
    {
      key: 'stats',
      label: 'Rendimiento en cancha',
      valueLabel: statsLabel,
      points: statsPts,
      category: 'performance',
    },
    {
      key: 'caps',
      label: 'Selección y presencias',
      valueLabel: `${input.caps} PJ · ${input.semestersPlayed} sem.`,
      points: capsPts,
      category: 'milestones',
    },
    {
      key: 'milestones',
      label: 'Hitos especiales',
      valueLabel: milestoneParts.length > 0 ? milestoneParts.join(' · ') : 'Sin hitos extra',
      points: milestonesPts,
      category: 'milestones',
    },
    {
      key: 'postgrad',
      label: 'Postgrado UFRO',
      valueLabel:
        input.postgradStage === 'DOCTORADO'
          ? 'Doctorado'
          : input.postgradStage === 'MAGISTER'
            ? 'Magíster'
            : 'Pregrado',
      points: postgradPts,
      category: 'progression',
    },
  ]);

  const { careerIndex, indexTier } = computeCareerIndexFromScore(score, LEYENDAS_INDEX_MAX_REF);
  return { score, careerIndex, indexTier, breakdown };
}

export function buildDtCareerSummaryText(params: {
  managerName: string;
  clubName: string;
  disciplineLabel: string;
  seasonsCompleted: number;
  titlesCount: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  reputation: number;
  clubsCount?: number;
}): string {
  const clubPhrase =
    params.clubsCount && params.clubsCount > 1
      ? `dirigió ${params.clubsCount} clubes (cerrando en ${params.clubName})`
      : `lideró el proyecto de ${params.clubName}`;
  const titlePhrase =
    params.titlesCount > 0
      ? `levantó ${params.titlesCount} título${params.titlesCount === 1 ? '' : 's'} oficial${params.titlesCount === 1 ? '' : 'es'}`
      : 'consolidó un proceso competitivo sin títulos mayores';
  return `${params.managerName} ${clubPhrase} en ${params.disciplineLabel} durante ${params.seasonsCompleted} temporada${params.seasonsCompleted === 1 ? '' : 's'}, con marca ${params.wins}G-${params.draws}E-${params.losses}P (${params.winRate}%). Además, ${titlePhrase} y alcanzó reputación ${params.reputation}/100.`;
}

export function buildLeyendasCareerSummaryText(params: {
  playerName: string;
  finalTeam: string;
  career: string;
  sportLabel: string;
  semestersPlayed: number;
  uniqueClubs: number;
  titlesCount: number;
  awardsCount: number;
  maxOvr: number;
  statsSummary: string;
}): string {
  const clubsPhrase =
    params.uniqueClubs > 1
      ? `defendió ${params.uniqueClubs} escudos (retiro en ${params.finalTeam})`
      : `jugó toda su etapa en ${params.finalTeam}`;
  const honoursPhrase =
    params.titlesCount > 0 || params.awardsCount > 0
      ? `sumó ${params.titlesCount} título${params.titlesCount === 1 ? '' : 's'} y ${params.awardsCount} premio${params.awardsCount === 1 ? '' : 's'}`
      : 'dejó huella por su constancia en cada semestre';
  return `${params.playerName} (${params.career}) ${clubsPhrase} en ${params.sportLabel} durante ${params.semestersPlayed} semestres, alcanzando ${Math.round(params.maxOvr)} OVR pico (${params.statsSummary}) y ${honoursPhrase}.`;
}
