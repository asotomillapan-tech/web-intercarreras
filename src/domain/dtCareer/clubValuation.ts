import type {
  DisciplineId,
  Match,
  Player,
  SportType,
  Team,
} from '../../types/tournament';
import { UFRO_CAREERS } from '../../data/ufroSeed';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type ClubExpectations,
  type DtClub,
  type DtDisciplineGroup,
  type DtKitPattern,
  type DtPlayer,
  type DtPlayerRole,
  type DtTactics,
  type ExpectationLevel,
  type SquadLimitValidation,
} from './types';

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const MALE_FIRST_NAMES = [
  'Matías', 'Benjamín', 'Vicente', 'Martín', 'Joaquín', 'Cristóbal', 'Tomás',
  'Lucas', 'Nicolás', 'Diego', 'Sebastián', 'Ignacio', 'Felipe', 'Bastián',
  'Gabriel', 'Maximiliano', 'Rodrigo', 'Alonso', 'Agustín', 'Esteban', 'Fabián',
  'Gonzalo', 'Javier', 'Patricio', 'Renato', 'Camilo', 'Mauricio', 'Daniel',
];

const FEMALE_FIRST_NAMES = [
  'Sofía', 'Valentina', 'Isidora', 'Emilia', 'Florencia', 'Maite', 'Martina',
  'Antonia', 'Catalina', 'Josefa', 'Amanda', 'Fernanda', 'Camila', 'Javiera',
  'Constanza', 'Francisca', 'Rocío', 'Belén', 'Daniela', 'Gabriela', 'Laura',
  'Paula', 'Trinidad', 'Victoria', 'Paz', 'Ignacia', 'Millaray', 'Aylin',
];

const LAST_NAMES = [
  'González', 'Muñoz', 'Rojas', 'Díaz', 'Pérez', 'Soto', 'Contreras', 'Silva',
  'Martínez', 'Sepúlveda', 'Morales', 'Rodríguez', 'López', 'Fuentes', 'Hernández',
  'Torres', 'Araya', 'Flores', 'Espinoza', 'Valenzuela', 'Castillo', 'Ramírez',
  'Reyes', 'Gutiérrez', 'Castro', 'Vargas', 'Álvarez', 'Vásquez', 'Tapia', 'Fernández',
  'Sánchez', 'Carrasco', 'Gómez', 'Cortés', 'Herrera', 'Núñez', 'Jara', 'Vergara',
  'Rivera', 'Figueroa', 'Riquelme', 'García', 'Miranda', 'Bravo', 'Vera', 'Molina',
  'Cárdenas', 'Navarro', 'Pizarro', 'Sandoval', 'Zúñiga', 'Salazar', 'Vidal', 'Paredes',
];

export const CAREER_DURATION_YEARS: Record<string, number> = {
  Medicina: 7,
  Odontología: 6,
  'Ingeniería Civil Industrial': 6,
  'Ingeniería Civil Informática': 6,
  'Ingeniería Civil Mecánica': 6,
  'Ingeniería Civil Eléctrica': 6,
  'Ingeniería Civil Electrónica': 6,
  'Ingeniería Civil Química': 6,
  'Ingeniería Civil Matemática': 6,
  'Ingeniería Civil Ambiental': 6,
  'Ingeniería Civil Física': 6,
  'Ingeniería Civil Telemática': 6,
  'Ingeniería Civil en Biotecnología': 6,
  'Ingeniería Civil (Plan Común)': 6,
  Derecho: 5,
  'Ingeniería Comercial': 5,
  'Contador Público y Auditor': 5,
  'Pedagogía en Educación Física, Deportes y Recreación': 5,
  Enfermería: 5,
  Kinesiología: 5,
  'Medicina Veterinaria': 5,
  Psicología: 5,
  Agronomía: 5,
  'Química y Farmacia': 5,
  'Tecnología Médica': 5,
  'Obstetricia y Puericultura': 5,
  'Nutrición y Dietética': 5,
  Fonoaudiología: 5,
  'Terapia Ocupacional': 5,
  Periodismo: 5,
  Sociología: 5,
  'Trabajo Social': 5,
  'Bachillerato en Ciencias Sociales': 4,
};

export function getCareerYearsTotal(career: string): number {
  return CAREER_DURATION_YEARS[career] ?? 5;
}

export function getSportPositions(sportType: SportType): string[] {
  switch (sportType) {
    case 'futbol7':
      return ['POR', 'DEF', 'MED', 'DEL'];
    case 'basquetbol':
      return ['BASE', 'ESCOLTA', 'ALERO', 'ALA-PIV', 'PIVOT'];
    case 'basquetbol3x3':
      return ['BASE', 'ALERO', 'PIVOT'];
    case 'voleibol':
      return ['ARMADOR', 'OPUESTO', 'PUNTA', 'CENTRAL', 'LIBERO'];
  }
}

export function getSportFormations(sportType: SportType): string[] {
  switch (sportType) {
    case 'futbol7':
      return ['1-2-2-2', '1-3-2-1', '1-2-3-1', '1-3-1-2'];
    case 'basquetbol':
      return ['Clásica 1-2-2', 'Small Ball', 'Torres Gemelas'];
    case 'basquetbol3x3':
      return ['1-1-1', 'Perímetro'];
    case 'voleibol':
      return ['5-1', '4-2', '6-2'];
  }
}

export function getDivisionFromDisciplineId(disciplineId: DisciplineId): 1 | 2 | 3 {
  if (disciplineId === 'f7-h-2') return 2;
  if (disciplineId === 'f7-h-3') return 3;
  return 1;
}

export function getDivisionLabel(divisionLevel: 1 | 2 | 3, hasDivisions: boolean): string {
  if (!hasDivisions) return 'División Única';
  if (divisionLevel === 1) return 'Primera División';
  if (divisionLevel === 2) return 'Segunda División';
  return 'Tercera División';
}

export function formatClp(amount: number): string {
  const safe = Math.round(amount);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}$${abs}`;
}

export function clampExpectation(val: number): ExpectationLevel {
  const n = Math.max(0, Math.min(4, Math.round(val)));
  return n as ExpectationLevel;
}

export interface ClubColorSwatch {
  hex: string;
  name: string;
}

export const CLUB_COLOR_SWATCHES: ClubColorSwatch[] = [
  { hex: '#707ef9', name: 'Índigo UFRO' },
  { hex: '#2563eb', name: 'Azul Rey' },
  { hex: '#1e3a8a', name: 'Azul Marino' },
  { hex: '#38bdf8', name: 'Celeste' },
  { hex: '#06b6d4', name: 'Cian' },
  { hex: '#14b8a6', name: 'Turquesa' },
  { hex: '#10b981', name: 'Esmeralda' },
  { hex: '#15803d', name: 'Verde Bosque' },
  { hex: '#84cc16', name: 'Lima' },
  { hex: '#eab308', name: 'Dorado' },
  { hex: '#f59e0b', name: 'Ámbar' },
  { hex: '#f97316', name: 'Naranjo' },
  { hex: '#ef4444', name: 'Rojo Intenso' },
  { hex: '#b91c1c', name: 'Carmesí' },
  { hex: '#881337', name: 'Granate' },
  { hex: '#ec4899', name: 'Fucsia' },
  { hex: '#d946ef', name: 'Magenta' },
  { hex: '#8b5cf6', name: 'Violeta' },
  { hex: '#6d28d9', name: 'Púrpura' },
  { hex: '#f8fafc', name: 'Blanco Puro' },
  { hex: '#fef3c7', name: 'Crema' },
  { hex: '#94a3b8', name: 'Acero' },
  { hex: '#334155', name: 'Grafito' },
  { hex: '#18181b', name: 'Negro Carbón' },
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
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return [r, g, b];
}

/** Weighted perceptual color distance (0..~765). Values < 155 are visually too close on a 2D pitch. */
export function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const rMean = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db
  );
}

/** Returns crisp dark or white ink color depending on kit luminance. */
export function getContrastTextColor(hex: string): '#050507' | '#ffffff' {
  const [r, g, b] = parseHexRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#050507' : '#ffffff';
}

/** Picks a high-contrast default away kit color given a club's home primaryColor. */
export function pickContrastingAwayColor(primaryHex: string, seed = 0): string {
  const preferred = ['#f8fafc', '#18181b', '#eab308', '#38bdf8', '#ef4444', '#10b981'];
  const rotated = [...preferred.slice(seed % preferred.length), ...preferred.slice(0, seed % preferred.length)];
  for (const candidate of rotated) {
    if (colorDistance(primaryHex, candidate) >= 220) {
      return candidate;
    }
  }
  return getContrastTextColor(primaryHex) === '#050507' ? '#18181b' : '#f8fafc';
}

/**
 * Guarantees that Home and Away teams NEVER wear clashing colors in a match simulation.
 * Home always keeps its home color; Away uses home color if clear, switches to awayColor on clash,
 * or falls back to a maximum-contrast third jersey if both clash.
 */
export function resolveNonClashingKitColors(params: {
  homePrimary: string;
  awayPrimary: string;
  awayAlternate?: string;
  awaySecondary?: string;
}): { homeColor: string; awayColor: string; awayUsedAlternate: boolean } {
  const CLASH_THRESHOLD = 165;
  const homeColor = params.homePrimary || '#707ef9';
  const awayPrimary = params.awayPrimary || '#e4e4e7';
  const awaySecondary =
    params.awayAlternate || params.awaySecondary || pickContrastingAwayColor(awayPrimary);

  if (colorDistance(homeColor, awayPrimary) >= CLASH_THRESHOLD) {
    return { homeColor, awayColor: awayPrimary, awayUsedAlternate: false };
  }
  if (colorDistance(homeColor, awaySecondary) >= CLASH_THRESHOLD) {
    return { homeColor, awayColor: awaySecondary, awayUsedAlternate: true };
  }
  // Third-kit emergency high-contrast fallback
  const fallbacks = ['#f8fafc', '#18181b', '#eab308', '#06b6d4', '#ef4444'];
  let best = '#f8fafc';
  let bestDist = -1;
  for (const fb of fallbacks) {
    const d = colorDistance(homeColor, fb);
    if (d > bestDist) {
      bestDist = d;
      best = fb;
    }
  }
  return { homeColor, awayColor: best, awayUsedAlternate: true };
}

const DEFAULT_KIT_PATTERNS: DtKitPattern[] = ['solid', 'stripes', 'sash', 'hoops'];
const DEFAULT_STADIUMS = [
  'Cancha Sintética UFRO 1',
  'Cancha Sintética UFRO 2',
  'Estadio Campus Andrés Bello',
  'Gimnasio Olímpico UFRO',
  'Cancha Norte Campus Integrado',
];

function computeTeamPerformanceScore(
  team: Team,
  allMatches: Match[],
  allPlayers: Player[]
): {
  perfScore: number;
  goalsOrPts: number;
  selectedCount: number;
  matchesPlayed: number;
} {
  const teamMatches = allMatches.filter(
    (m) =>
      m.disciplineId === team.disciplineId &&
      m.status === 'FINALIZADO' &&
      (m.homeTeamId === team.id || m.awayTeamId === team.id)
  );
  let wins = 0;
  let draws = 0;
  let playoffBonus = 0;
  let goalsOrPts = 0;

  for (const m of teamMatches) {
    const isHome = m.homeTeamId === team.id;
    const own = isHome ? m.homeScore : m.awayScore;
    const opp = isHome ? m.awayScore : m.homeScore;
    goalsOrPts += own;
    if (own > opp) wins += 1;
    else if (own === opp) draws += 1;

    if (m.fase === 'Final') playoffBonus += 20;
    else if (m.fase === 'Semifinal') playoffBonus += 14;
    else if (m.fase === 'Cuartos') playoffBonus += 9;
    else if (m.fase === 'Octavos') playoffBonus += 5;
  }

  const teamPlayers = allPlayers.filter((p) => p.teamId === team.id);
  const selectedCount = teamPlayers.filter((p) => p.esSeleccionadoUfro).length;
  const divisionBase =
    team.disciplineId === 'f7-h-1'
      ? 68
      : team.disciplineId === 'f7-h-2'
        ? 54
        : team.disciplineId === 'f7-h-3'
          ? 40
          : 60;

  const seedJitter = (hashSeed(team.id + team.nombre) % 19) - 9;
  const winRateBonus =
    teamMatches.length > 0
      ? Math.round(((wins * 3 + draws) / (teamMatches.length * 3)) * 22)
      : 8;

  const perfScore = Math.max(
    25,
    Math.min(96, divisionBase + winRateBonus + Math.min(20, playoffBonus) + selectedCount * 4 + seedJitter)
  );

  return {
    perfScore,
    goalsOrPts,
    selectedCount,
    matchesPlayed: teamMatches.length,
  };
}

export function estimateClubExpectations(
  team: Team,
  perfScore: number,
  sameCareerTeamCount: number
): ClubExpectations {
  const c = team.carrera.toLowerCase();
  const div = getDivisionFromDisciplineId(team.disciplineId);

  let sporting = perfScore >= 76 ? 3 : perfScore >= 60 ? 2 : perfScore >= 46 ? 1 : 0;
  let fans = sameCareerTeamCount >= 2 ? 3 : perfScore >= 70 ? 2 : 1;
  let financial = div === 1 ? 2 : 1;

  if (c.includes('educación física') || c.includes('kinesiología')) {
    sporting += 1;
  }
  if (
    c.includes('comercial') ||
    c.includes('contador') ||
    c.includes('auditor') ||
    c.includes('industrial')
  ) {
    financial += 2;
  }
  if (
    c.includes('derecho') ||
    c.includes('medicina') ||
    c.includes('civil') ||
    c.includes('psicología') ||
    c.includes('enfermería')
  ) {
    fans += 1;
  }
  if (c.includes('agr') || c.includes('construcción') || c.includes('veterinaria')) {
    fans += 1;
  }
  if (div === 1 && perfScore >= 80) {
    sporting = 4;
  }

  return {
    sporting: clampExpectation(sporting),
    fans: clampExpectation(fans),
    financial: clampExpectation(financial),
  };
}

function normalizePosition(rawPos: string, sportType: SportType, index: number): string {
  const p = (rawPos || '').toUpperCase();
  if (sportType === 'futbol7') {
    if (p.includes('POR') || p.includes('ARQ') || p === 'GK') return 'POR';
    if (p.includes('DEF') || p.includes('LAT') || p.includes('CEN')) return 'DEF';
    if (p.includes('DEL') || p.includes('ATA') || p.includes('EXT')) return 'DEL';
    if (p.includes('MED') || p.includes('VOL') || p.includes('MC')) return 'MED';
    const fallback = ['POR', 'DEF', 'DEF', 'MED', 'MED', 'DEL', 'DEL'];
    return fallback[index % fallback.length];
  }
  if (sportType === 'basquetbol') {
    if (p.includes('BAS') || p === 'PG') return 'BASE';
    if (p.includes('ESC') || p === 'SG') return 'ESCOLTA';
    if (p.includes('ALA') || p === 'PF') return 'ALA-PIV';
    if (p.includes('PIV') || p === 'C') return 'PIVOT';
    if (p.includes('ALE') || p === 'SF') return 'ALERO';
    const fallback = ['BASE', 'ESCOLTA', 'ALERO', 'ALA-PIV', 'PIVOT'];
    return fallback[index % fallback.length];
  }
  if (sportType === 'basquetbol3x3') {
    if (p.includes('BAS') || p === 'PG') return 'BASE';
    if (p.includes('PIV') || p === 'C') return 'PIVOT';
    return ['BASE', 'ALERO', 'PIVOT'][index % 3];
  }
  if (p.includes('ARM') || p.includes('LEV')) return 'ARMADOR';
  if (p.includes('OPU')) return 'OPUESTO';
  if (p.includes('LIB')) return 'LIBERO';
  if (p.includes('CEN')) return 'CENTRAL';
  if (p.includes('PUN')) return 'PUNTA';
  const fallback = ['ARMADOR', 'OPUESTO', 'PUNTA', 'PUNTA', 'CENTRAL', 'LIBERO'];
  return fallback[index % fallback.length];
}

export function estimatePlayerMarketValue(ovr: number, age: number, isSelected: boolean): number {
  const base = Math.max(45_000, Math.round(((ovr - 42) ** 2) * 320));
  const ageFactor = age <= 20 ? 1.18 : age <= 22 ? 1.05 : 0.88;
  const selFactor = isSelected ? 1.35 : 1.0;
  return Math.round((base * ageFactor * selFactor) / 5_000) * 5_000;
}

export function estimatePlayerSalary(ovr: number, role: DtPlayerRole): number {
  const roleMult =
    role === 'Estrella' ? 1.35 : role === 'Titular' ? 1.05 : role === 'Rotación' ? 0.85 : 0.7;
  const raw = Math.max(15_000, Math.round((ovr - 45) * 2_800 * roleMult));
  return Math.round(raw / 2_500) * 2_500;
}

export function buildDefaultTactics(
  clubPlayers: DtPlayer[],
  sportType: SportType
): DtTactics {
  const formations = getSportFormations(sportType);
  const formation = formations[0];
  const startersNeeded =
    sportType === 'futbol7'
      ? 7
      : sportType === 'voleibol'
        ? 6
        : sportType === 'basquetbol'
          ? 5
          : 3;

  const sorted = [...clubPlayers].sort((a, b) => b.ovr - a.ovr);
  const starterIds: string[] = [];

  if (sportType === 'futbol7') {
    const gk = sorted.find((p) => p.position === 'POR');
    if (gk) starterIds.push(gk.id);
  } else if (sportType === 'voleibol') {
    const setter = sorted.find((p) => p.position === 'ARMADOR');
    if (setter) starterIds.push(setter.id);
  }

  for (const p of sorted) {
    if (starterIds.length >= startersNeeded) break;
    if (!starterIds.includes(p.id)) starterIds.push(p.id);
  }

  const benchIds = sorted.filter((p) => !starterIds.includes(p.id)).map((p) => p.id);

  return {
    formation,
    starterIds,
    benchIds,
    mentality: 'Equilibrada',
    specialTasks: [],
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
  const rand = seededRand(hashSeed(params.seedKey));
  const firstNames = params.isFemale ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES;
  const first = firstNames[Math.floor(rand() * firstNames.length)];
  const last1 = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];
  const last2 = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];

  let dorsal = 1 + Math.floor(rand() * 35);
  while (params.usedDorsals.has(dorsal)) {
    dorsal = (dorsal % 99) + 1;
  }
  params.usedDorsals.add(dorsal);

  const positions = getSportPositions(params.sportType);
  const position = params.position ?? positions[Math.floor(rand() * positions.length)];
  const divBase = params.divisionLevel === 1 ? 66 : params.divisionLevel === 2 ? 59 : 53;
  const ovr = Math.max(48, Math.min(84, divBase + Math.floor(rand() * 14) - 5 + (params.isSeleccionadoUfro ? 6 : 0)));
  const age = 18 + Math.floor(rand() * 6);
  const potential = Math.min(92, ovr + Math.max(2, (24 - age) * 2 + Math.floor(rand() * 5)));
  const role: DtPlayerRole =
    ovr >= divBase + 7 ? 'Estrella' : ovr >= divBase + 1 ? 'Titular' : age <= 19 ? 'Promesa' : 'Rotación';
  const marketValue = estimatePlayerMarketValue(ovr, age, Boolean(params.isSeleccionadoUfro));
  const salary = estimatePlayerSalary(ovr, role);
  const hasClause = rand() > 0.45;

  return {
    id: params.id,
    teamId: params.teamId,
    dorsal,
    position,
    name: `${first} ${last1} ${last2}`,
    age,
    yearsToGraduate: Math.max(1, 25 - age),
    career: params.career,
    facultad: params.facultad,
    isExternal: Boolean(params.isExternal),
    isSeleccionadoUfro: Boolean(params.isSeleccionadoUfro),
    ovr,
    potential,
    role,
    morale: 70 + Math.floor(rand() * 18),
    fitness: 86 + Math.floor(rand() * 14),
    contractYearsLeft: 1 + Math.floor(rand() * 3),
    marketValue,
    salary,
    releaseClause: hasClause ? Math.round((marketValue * 1.45) / 5_000) * 5_000 : undefined,
    transferListed: false,
    wantToLeave: false,
    injuredDaysRemaining: 0,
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

export function buildDisciplineUniverse(
  disciplineGroup: DtDisciplineGroup,
  allTeams: Team[],
  allPlayers: Player[],
  allMatches: Match[]
): { clubs: DtClub[]; players: DtPlayer[] } {
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];
  const isFemale =
    disciplineGroup === 'f7-m' ||
    disciplineGroup === 'voley-m' ||
    disciplineGroup === 'basquet-3x3-m';

  const eligibleTeams = allTeams.filter((t) => meta.disciplineIds.includes(t.disciplineId));
  const careerCounts = new Map<string, number>();
  for (const t of eligibleTeams) {
    careerCounts.set(t.carrera, (careerCounts.get(t.carrera) ?? 0) + 1);
  }

  const clubs: DtClub[] = [];
  const dtPlayers: DtPlayer[] = [];

  for (let idx = 0; idx < eligibleTeams.length; idx += 1) {
    const team = eligibleTeams[idx];
    const div = getDivisionFromDisciplineId(team.disciplineId);
    const perf = computeTeamPerformanceScore(team, allMatches, allPlayers);
    const expectations = estimateClubExpectations(
      team,
      perf.perfScore,
      careerCounts.get(team.carrera) ?? 1
    );

    const realTeamPlayers = allPlayers.filter(
      (p) => p.teamId === team.id && p.disciplineId === team.disciplineId
    );
    const usedDorsals = new Set<number>();
    const squad: DtPlayer[] = [];

    const maxRoster = meta.maxSquadSize;
    const targetMinSize =
      meta.sportType === 'basquetbol3x3'
        ? 4
        : meta.sportType === 'futbol7'
          ? 11
          : 9;

    const divBase = div === 1 ? 66 : div === 2 ? 59 : 53;

    // 1. Convert real tournament players first (respecting max squad size)
    for (let pIdx = 0; pIdx < Math.min(realTeamPlayers.length, maxRoster); pIdx += 1) {
      const rp = realTeamPlayers[pIdx];
      const rand = seededRand(hashSeed(rp.id + team.id));
      let dorsal = rp.dorsal && rp.dorsal > 0 && rp.dorsal <= 99 ? rp.dorsal : pIdx + 1;
      while (usedDorsals.has(dorsal)) dorsal = (dorsal % 99) + 1;
      usedDorsals.add(dorsal);

      const statBoost = Math.min(
        10,
        Math.round(
          (rp.stats.goles || 0) * 1.4 +
            (rp.stats.asistencias || 0) * 0.9 +
            (rp.stats.puntos || 0) * 0.15 +
            (rp.stats.aces || 0) * 0.8 +
            (rp.stats.bloqueos || 0) * 0.8
        )
      );
      const ovr = Math.max(
        50,
        Math.min(
          89,
          divBase +
            Math.round((perf.perfScore - 60) * 0.22) +
            statBoost +
            (rp.esSeleccionadoUfro ? 6 : 0) +
            Math.floor(rand() * 8) -
            3
        )
      );

      let age = 20 + Math.floor(rand() * 4);
      if (rp.fechaNacimiento && /^\d{4}/.test(rp.fechaNacimiento)) {
        const birthYear = Number(rp.fechaNacimiento.slice(0, 4));
        if (birthYear >= 1995 && birthYear <= 2009) {
          age = Math.max(18, Math.min(26, 2027 - birthYear));
        }
      }
      const role: DtPlayerRole =
        ovr >= divBase + 7 ? 'Estrella' : ovr >= divBase + 1 ? 'Titular' : age <= 19 ? 'Promesa' : 'Rotación';
      const marketValue = estimatePlayerMarketValue(ovr, age, rp.esSeleccionadoUfro);
      const salary = estimatePlayerSalary(ovr, role);
      const fullName = [rp.nombre, rp.apellidoPaterno, rp.apellidoMaterno]
        .map((part) => (part || '').trim())
        .filter((part) => Boolean(part) && part !== '-' && part !== '—' && part !== 'N/A')
        .join(' ')
        .replace(/(\s+[-—]+)+$/g, '')
        .trim();

      squad.push({
        id: `dtp-${rp.id}`,
        teamId: team.id,
        dorsal,
        position: normalizePosition(rp.posicion, meta.sportType, pIdx),
        name: fullName || `Jugador ${dorsal}`,
        age,
        yearsToGraduate: Math.max(1, 25 - age),
        career: rp.carrera || team.carrera,
        facultad: rp.facultad || team.facultad,
        isExternal: Boolean(rp.carrera && rp.carrera !== team.carrera),
        isSeleccionadoUfro: Boolean(rp.esSeleccionadoUfro),
        ovr,
        potential: Math.min(92, ovr + Math.max(1, 24 - age)),
        role,
        morale: 74 + Math.floor(rand() * 14),
        fitness: 88 + Math.floor(rand() * 12),
        contractYearsLeft: 1 + Math.floor(rand() * 3),
        marketValue,
        salary,
        releaseClause: rand() > 0.45 ? Math.round((marketValue * 1.45) / 5_000) * 5_000 : undefined,
        transferListed: false,
        wantToLeave: false,
        injuredDaysRemaining: 0,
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
      });
    }

    // 2. Synthesize realistic UFRO teammates if roster is below playable minimum
    const positions = getSportPositions(meta.sportType);
    let synthIdx = 0;
    while (squad.length < targetMinSize) {
      const neededPos =
        meta.sportType === 'futbol7' && !squad.some((p) => p.position === 'POR')
          ? 'POR'
          : meta.sportType === 'voleibol' && !squad.some((p) => p.position === 'ARMADOR')
            ? 'ARMADOR'
            : positions[(squad.length + synthIdx) % positions.length];

      const curSelected = squad.filter((p) => p.isSeleccionadoUfro).length;
      const shouldSelect =
        curSelected < 2 &&
        div === 1 &&
        perf.perfScore >= 74 &&
        synthIdx === 0;

      const synth = generateFreshmanPlayer({
        id: `dtp-syn-${team.id}-${synthIdx}`,
        teamId: team.id,
        career: team.carrera,
        facultad: team.facultad,
        sportType: meta.sportType,
        isFemale,
        divisionLevel: div,
        usedDorsals,
        position: neededPos,
        seedKey: `${team.id}-syn-${synthIdx}`,
        isExternal: false,
        isSeleccionadoUfro: shouldSelect,
      });
      squad.push(synth);
      synthIdx += 1;
    }

    // Enforce max 4 externals / max 4 UFRO selected on initial universe build
    let extSeen = 0;
    let selSeen = 0;
    for (const p of squad) {
      if (p.isExternal) {
        extSeen += 1;
        if (extSeen > meta.maxExternals) {
          p.isExternal = false;
          p.career = team.carrera;
        }
      }
      if (p.isSeleccionadoUfro) {
        selSeen += 1;
        if (selSeen > meta.maxUfroSelected) {
          p.isSeleccionadoUfro = false;
        }
      }
    }

    const totalSquadValue = squad.reduce((acc, p) => acc + p.marketValue, 0);
    const rawBudget =
      (div === 1 ? 250_000 : div === 2 ? 150_000 : 100_000) +
      Math.round((perf.perfScore - 40) * 5_500) +
      expectations.financial * 35_000;
    const budget = Math.max(50_000, Math.round(rawBudget / 50_000) * 50_000);
    const clubValue = Math.round((totalSquadValue + budget * 1.4) / 10_000) * 10_000;
    const strengthOvr = Math.round(
      squad.reduce((acc, p) => acc + p.ovr, 0) / Math.max(1, squad.length)
    );

    const tactics = buildDefaultTactics(squad, meta.sportType);
    const hSeed = hashSeed(team.id + team.nombre);
    const color = CLUB_COLOR_PALETTE[hSeed % CLUB_COLOR_PALETTE.length];
    const awayColor = pickContrastingAwayColor(color, hSeed);
    const kitPattern = DEFAULT_KIT_PATTERNS[hSeed % DEFAULT_KIT_PATTERNS.length];
    const siglaClean = team.sigla || team.nombre.slice(0, 3).toUpperCase();
    const stadiumName =
      meta.sportType === 'futbol7'
        ? DEFAULT_STADIUMS[hSeed % 3]
        : 'Gimnasio Olímpico UFRO';

    clubs.push({
      id: team.id,
      nombre: team.nombre,
      sigla: siglaClean,
      escudo: team.escudo,
      disciplineId: team.disciplineId,
      divisionLevel: div,
      carrera: team.carrera,
      facultad: team.facultad,
      budget,
      initialBudget: budget,
      clubValue,
      expectations,
      primaryColor: color,
      awayColor,
      kitPattern,
      stadiumName,
      fanChant: `¡Dale ${siglaClean}, deja el alma en la cancha!`,
      fanClubName: `Barra ${team.sigla || team.nombre.split(' ')[0]}`,
      boardSatisfaction: 72,
      fanSatisfaction: 70,
      strengthOvr,
      tactics,
    });
    dtPlayers.push(...squad);
  }

  // Assign deterministic clásico rival for each club (prefer same facultad in same division, else closest OVR in same division)
  for (const club of clubs) {
    const sameDiv = clubs.filter(
      (other) => other.id !== club.id && other.divisionLevel === club.divisionLevel
    );
    if (sameDiv.length === 0) continue;
    const sameFac = sameDiv.filter((other) => other.facultad === club.facultad);
    const pool = sameFac.length > 0 ? sameFac : sameDiv;
    const rival = [...pool].sort(
      (a, b) =>
        Math.abs(a.strengthOvr - club.strengthOvr) -
        Math.abs(b.strengthOvr - club.strengthOvr)
    )[0];
    if (rival) {
      club.rivalClubId = rival.id;
    }
  }

  // 3. Build Free Agents pool (18 realistic UFRO free agents across careers)
  const freeDorsals = new Set<number>();
  for (let i = 0; i < 18; i += 1) {
    const careerOpt = UFRO_CAREERS[(i * 3 + hashSeed(disciplineGroup)) % UFRO_CAREERS.length];
    const fa = generateFreshmanPlayer({
      id: `dtp-fa-${disciplineGroup}-${i}`,
      teamId: 'FREE_AGENT',
      career: careerOpt.carrera,
      facultad: careerOpt.facultad,
      sportType: meta.sportType,
      isFemale,
      divisionLevel: i < 5 ? 1 : i < 12 ? 2 : 3,
      usedDorsals: freeDorsals,
      seedKey: `fa-${disciplineGroup}-${i}`,
      isExternal: true,
      isSeleccionadoUfro: i < 2,
    });
    fa.contractYearsLeft = 0;
    fa.releaseClause = undefined;
    dtPlayers.push(fa);
  }

  return { clubs, players: dtPlayers };
}

export function applyDivisionSwap(
  clubs: DtClub[],
  players: DtPlayer[],
  sourceClubId: string,
  replacementClubId: string
): { clubs: DtClub[]; players: DtPlayer[] } {
  const source = clubs.find((c) => c.id === sourceClubId);
  const replacement = clubs.find((c) => c.id === replacementClubId);
  if (!source || !replacement || source.divisionLevel === replacement.divisionLevel) {
    return { clubs, players };
  }

  const nextClubs = clubs.map((c) => {
    if (c.id === sourceClubId) {
      const targetDiv = replacement.divisionLevel;
      const targetDisciplineId: DisciplineId =
        targetDiv === 1 ? 'f7-h-1' : targetDiv === 2 ? 'f7-h-2' : 'f7-h-3';
      return {
        ...c,
        divisionLevel: targetDiv,
        disciplineId: targetDisciplineId,
      };
    }
    if (c.id === replacementClubId) {
      const targetDiv = source.divisionLevel;
      const targetDisciplineId: DisciplineId =
        targetDiv === 1 ? 'f7-h-1' : targetDiv === 2 ? 'f7-h-2' : 'f7-h-3';
      return {
        ...c,
        divisionLevel: targetDiv,
        disciplineId: targetDisciplineId,
      };
    }
    return c;
  });

  // Consequences: club moving down has high-OVR players unsettled; club moving up gets morale lift
  const demotedClubId =
    replacement.divisionLevel > source.divisionLevel ? sourceClubId : replacementClubId;
  const promotedClubId =
    replacement.divisionLevel < source.divisionLevel ? sourceClubId : replacementClubId;
  const demotedNewDiv = Math.max(source.divisionLevel, replacement.divisionLevel);

  const nextPlayers = players.map((p) => {
    if (p.teamId === demotedClubId) {
      const ovrThreshold = demotedNewDiv === 3 ? 67 : 71;
      if (p.ovr >= ovrThreshold) {
        return {
          ...p,
          morale: Math.max(28, p.morale - 24),
          wantToLeave: true,
        };
      }
      return p;
    }
    if (p.teamId === promotedClubId) {
      return {
        ...p,
        morale: Math.min(96, p.morale + 10),
        wantToLeave: false,
      };
    }
    return p;
  });

  return { clubs: nextClubs, players: nextPlayers };
}

export function validateSquadAddition(
  disciplineGroup: DtDisciplineGroup,
  club: DtClub,
  currentClubPlayers: DtPlayer[],
  incomingPlayer: DtPlayer
): SquadLimitValidation {
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];
  const squadCount = currentClubPlayers.length;
  const externalsCount = currentClubPlayers.filter(
    (p) => p.career !== club.carrera
  ).length;
  const ufroSelectedCount = currentClubPlayers.filter(
    (p) => p.isSeleccionadoUfro
  ).length;

  const incomingExternal = incomingPlayer.career !== club.carrera;

  if (squadCount + 1 > meta.maxSquadSize) {
    return {
      valid: false,
      reason: `Plantilla llena: el límite reglamentario es de ${meta.maxSquadSize} jugadores.`,
      squadCount,
      maxSquadSize: meta.maxSquadSize,
      externalsCount,
      maxExternals: meta.maxExternals,
      ufroSelectedCount,
      maxUfroSelected: meta.maxUfroSelected,
    };
  }
  if (incomingExternal && externalsCount + 1 > meta.maxExternals) {
    return {
      valid: false,
      reason: `Cupo de externos completo (${meta.maxExternals}/${meta.maxExternals} jugadores de otras carreras).`,
      squadCount,
      maxSquadSize: meta.maxSquadSize,
      externalsCount,
      maxExternals: meta.maxExternals,
      ufroSelectedCount,
      maxUfroSelected: meta.maxUfroSelected,
    };
  }
  if (incomingPlayer.isSeleccionadoUfro && ufroSelectedCount + 1 > meta.maxUfroSelected) {
    return {
      valid: false,
      reason: `Cupo de Seleccionados UFRO completo (${meta.maxUfroSelected}/${meta.maxUfroSelected}).`,
      squadCount,
      maxSquadSize: meta.maxSquadSize,
      externalsCount,
      maxExternals: meta.maxExternals,
      ufroSelectedCount,
      maxUfroSelected: meta.maxUfroSelected,
    };
  }

  return {
    valid: true,
    squadCount,
    maxSquadSize: meta.maxSquadSize,
    externalsCount,
    maxExternals: meta.maxExternals,
    ufroSelectedCount,
    maxUfroSelected: meta.maxUfroSelected,
  };
}

export function getClubAverageOvr(players: DtPlayer[], clubId: string): number {
  const squad = players.filter((p) => p.teamId === clubId);
  if (squad.length === 0) return 60;
  return Math.round(squad.reduce((acc, p) => acc + p.ovr, 0) / squad.length);
}
