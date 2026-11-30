import { UFRO_CAREERS } from '../data/ufroSeed';
import type {
  LeyendasBranch,
  LeyendasClub,
  LeyendasSportKey,
} from './leyendasEngine';

export interface LeyendasDailyBlitzScenario {
  dayKey: string; // YYYY-MM-DD in America/Santiago
  displayDate: string;
  seed: number;
  title: string;
  tagline: string;
  sportKey: LeyendasSportKey;
  branch: LeyendasBranch;
  pos: string;
  careerName: string;
  club: LeyendasClub;
  startOvr: number;
  goalLabel: string;
  totalSemesters: 2;
}

export interface LeyendasDailyBlitzEntry {
  id: string;
  dayKey: string;
  playerName: string;
  score: number;
  maxOvr: number;
  titlesCount: number;
  wonToty: boolean;
  completedAt: string;
}

const DAILY_BLITZ_STORAGE_KEY = 'ufro_leyendas_daily_blitz_v1';

/**
 * Deterministic PRNG (Mulberry32) so every student playing the Daily Blitz on
 * the same Chile date gets the exact same clubs, cards, events, and dice rolls.
 */
export function createSeededRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashDailyKey(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getChileDayInfo(now: Date = new Date()): {
  dayKey: string;
  displayDate: string;
} {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const y = parts.year || String(now.getUTCFullYear());
  const m = parts.month || String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = parts.day || String(now.getUTCDate()).padStart(2, '0');
  const dayKey = `${y}-${m}-${d}`;

  const displayFmt = new Intl.DateTimeFormat('es-CL', {
    timeZone: 'America/Santiago',
    day: 'numeric',
    month: 'short',
  });
  return {
    dayKey,
    displayDate: displayFmt.format(now),
  };
}

const DAILY_POSITIONS: Record<LeyendasSportKey, string[]> = {
  futbol: ['DEL', 'MED', 'DEF', 'ARQ'],
  basquet: ['BASE', 'ESC', 'ALA', 'PIV'],
  voley: ['ARM', 'PUN', 'CEN', 'LIB'],
};

const DAILY_BLITZ_THEMES = [
  {
    title: 'Operación Relámpago Intercarreras',
    tagline: '1 temporada (S1 + S2) idéntica para todo el campus. Sin margen de error.',
    goalLabel: 'Pelear título S2 o colarse en el TOTY del año',
  },
  {
    title: 'Desafío de Recreo UFRO',
    tagline: 'Misma camiseta, misma carrera y mismas cartas del día para todos.',
    goalLabel: 'Maximizar puntaje y OVR en solo 2 semestres',
  },
  {
    title: 'Temporada Perfecta Exprés',
    tagline: 'Partida rápida de 3 minutos con semilla oficial diaria.',
    goalLabel: 'Ganar Copa Facultad + Playoffs o premio individual',
  },
];

export function buildDailyBlitzScenario(
  allClubs: LeyendasClub[],
  now: Date = new Date()
): LeyendasDailyBlitzScenario | null {
  if (allClubs.length === 0) return null;
  const { dayKey, displayDate } = getChileDayInfo(now);
  const seed = hashDailyKey(`ufro-leyendas-daily:${dayKey}`);
  const rng = createSeededRng(seed);

  const sports: LeyendasSportKey[] = ['futbol', 'basquet', 'voley'];
  const sportKey = sports[Math.floor(rng() * sports.length)] ?? 'futbol';
  const branch: LeyendasBranch = rng() < 0.58 ? 'hombre' : 'mujer';

  const candidates = allClubs.filter(
    (c) => c.sportKey === sportKey && c.branch === branch
  );
  const pool = candidates.length > 0 ? candidates : allClubs;
  const realPool = pool.filter((c) => c.isRealTeam);
  const finalPool = realPool.length > 0 ? realPool : pool;
  const club = finalPool[Math.floor(rng() * finalPool.length)] ?? allClubs[0];

  const posPool = DAILY_POSITIONS[club.sportKey];
  const pos = posPool[Math.floor(rng() * posPool.length)] ?? posPool[0];

  const matchedCareer =
    UFRO_CAREERS.find(
      (c) => c.carrera.toLowerCase().trim() === club.carrera.toLowerCase().trim()
    )?.carrera ?? UFRO_CAREERS[Math.floor(rng() * UFRO_CAREERS.length)].carrera;

  const theme = DAILY_BLITZ_THEMES[Math.floor(rng() * DAILY_BLITZ_THEMES.length)] ?? DAILY_BLITZ_THEMES[0];
  const startOvr = 75 + Math.floor(rng() * 6); // Higher starting OVR (75..80) so 1-season blitz has immediate stakes & TOTY contention!

  return {
    dayKey,
    displayDate,
    seed,
    title: theme.title,
    tagline: theme.tagline,
    sportKey: club.sportKey,
    branch: club.branch,
    pos,
    careerName: matchedCareer,
    club,
    startOvr,
    goalLabel: theme.goalLabel,
    totalSemesters: 2,
  };
}

export function loadDailyBlitzEntries(dayKey: string): LeyendasDailyBlitzEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DAILY_BLITZ_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e: LeyendasDailyBlitzEntry) => e && e.dayKey === dayKey)
      .sort((a, b) => b.score - a.score || b.maxOvr - a.maxOvr)
      .slice(0, 15);
  } catch {
    return [];
  }
}

export function saveDailyBlitzEntry(entry: LeyendasDailyBlitzEntry): LeyendasDailyBlitzEntry[] {
  if (typeof window === 'undefined') return [entry];
  try {
    const raw = window.localStorage.getItem(DAILY_BLITZ_STORAGE_KEY);
    const prev: LeyendasDailyBlitzEntry[] = raw ? JSON.parse(raw) : [];
    const safePrev = Array.isArray(prev) ? prev : [];
    // Keep last 7 days max to keep storage clean
    const filtered = safePrev.filter((e) => e.id !== entry.id);
    const merged = [entry, ...filtered].slice(0, 60);
    window.localStorage.setItem(DAILY_BLITZ_STORAGE_KEY, JSON.stringify(merged));
    return merged
      .filter((e) => e.dayKey === entry.dayKey)
      .sort((a, b) => b.score - a.score || b.maxOvr - a.maxOvr)
      .slice(0, 15);
  } catch {
    return [entry];
  }
}
