import type {
  ChampionshipMvpVoteRecord,
  DisciplineId,
  Match,
  MvpVoteRecord,
  Player,
  PositionAwardVoteRecord,
  SportType,
  Team,
  TotyBallotRecord,
} from '../../types/tournament';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type ClubExpectations,
  type DtClub,
  type DtDisciplineGroup,
  type DtKitPattern,
  type DtPlayer,
  type DtPlayerRole,
  type ExpectationLevel,
} from './types';
import { getDefaultInstructionForPosition } from './tacticsCatalog';

export interface DtValuationAwardsContext {
  totyBallots?: TotyBallotRecord[];
  mvpVotes?: MvpVoteRecord[];
  championshipMvpVotes?: ChampionshipMvpVoteRecord[];
  positionAwardVotes?: PositionAwardVoteRecord[];
  totyPlayerCards?: Record<string, string>;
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
  const ovrBonus = Math.max(0, strengthOvr - 58) * 14_000;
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
  sportType: SportType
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

  const stageMeta: Record<number, { label: string; bonus: number }> = {
    6: { label: 'Campeón 2026', bonus: 11.5 },
    5: { label: 'Subcampeón 2026', bonus: 8.8 },
    4: { label: '3er Lugar 2026', bonus: 6.8 },
    3: { label: 'Semifinalista 2026', bonus: 5.2 },
    2: { label: 'Cuartos 2026', bonus: 3.1 },
    1: { label: 'Octavos 2026', bonus: 1.5 },
    0: { label: 'Fase de Grupos 2026', bonus: 0 },
  };

  const divLevel = getDivisionFromDisciplineId(team.disciplineId);
  const divBase =
    team.disciplineId === 'f7-h-1'
      ? 67
      : team.disciplineId === 'f7-h-2'
        ? 60
        : team.disciplineId === 'f7-h-3'
          ? 54
          : 64;

  const played = playedMatches.length;
  const dg = gf - gc;

  let recordAdj = 0;
  let scoringAdj = 0;
  if (played > 0) {
    const ppg = (wins * 3 + draws) / played; // 0..3
    // 1.5 ppg is neutral; 3.0 ppg gives +6.5, 0 ppg gives -5.5
    recordAdj = (ppg - 1.45) * 4.2;

    const dgPerGame = dg / played;
    const gfPerGame = gf / played;
    if (sportType === 'futbol7') {
      scoringAdj =
        Math.max(-4.5, Math.min(5.5, dgPerGame * 1.45)) +
        Math.max(-1, Math.min(2.5, (gfPerGame - 1.8) * 0.75));
    } else if (sportType === 'basquetbol' || sportType === 'basquetbol3x3') {
      const scale = sportType === 'basquetbol3x3' ? 0.55 : 0.25;
      scoringAdj = Math.max(-4.5, Math.min(5.5, dgPerGame * scale));
    } else {
      scoringAdj = Math.max(-4.0, Math.min(5.0, dgPerGame * 2.2));
    }
  } else {
    // Gentle deterministic differentiation when no 2026 matches were loaded
    const seed = hashSeed(team.id + team.nombre);
    recordAdj = ((seed % 7) - 3) * 0.85;
  }

  const tinyTiebreak = ((hashSeed(team.id) % 5) - 2) * 0.35;
  const rawOvr = divBase + stageMeta[stageRank].bonus + recordAdj + scoringAdj + tinyTiebreak;

  const minFloor = divLevel === 1 ? 58 : divLevel === 2 ? 53 : 49;
  const maxCeil = divLevel === 1 ? 86 : divLevel === 2 ? 75 : 68;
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

function normalizePosition(rawPos: string, sportType: SportType, idx: number): string {
  const p = (rawPos || '').toUpperCase();
  if (sportType === 'futbol7') {
    if (p.includes('POR') || p.includes('ARQ') || p.includes('GK')) return 'POR';
    if (p.includes('DEF') || p.includes('LAT') || p.includes('CEN') || p.includes('DF')) return 'DEF';
    if (p.includes('DEL') || p.includes('ATA') || p.includes('EXT') || p.includes('DC') || p.includes('9')) return 'DEL';
    if (p.includes('MED') || p.includes('VOL') || p.includes('MC') || p.includes('ENG')) return 'MED';
    const fallback = ['POR', 'DEF', 'DEF', 'MED', 'MED', 'DEL', 'DEL'];
    return fallback[idx % fallback.length];
  }
  const allowed = getSportPositions(sportType);
  const found = allowed.find((a) => p.includes(a.toUpperCase().slice(0, 3)));
  return found ?? allowed[idx % allowed.length];
}

function computeAgeFromDob(dob: string, seed: number): number {
  if (dob && dob.length >= 4) {
    const year = Number(dob.slice(0, 4));
    if (!Number.isNaN(year) && year >= 1994 && year <= 2009) {
      return Math.max(18, Math.min(28, 2027 - year));
    }
  }
  return 19 + (seed % 6);
}

interface PlayerVoteSignal {
  totyBallotCount: number;
  championshipMvpCount: number;
  positionAwardCount: number;
  matchMvpCount: number;
  hasCustomTotyCard: boolean;
}

function buildAwardsVoteIndex(
  disciplineIds: DisciplineId[],
  awardsContext?: DtValuationAwardsContext
): {
  byPlayer: Map<string, PlayerVoteSignal>;
  maxTotyBallots: number;
  maxMvpVotes: number;
} {
  const allowed = new Set(disciplineIds);
  const byPlayer = new Map<string, PlayerVoteSignal>();
  const ensure = (pid: string): PlayerVoteSignal => {
    let cur = byPlayer.get(pid);
    if (!cur) {
      cur = {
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

  for (const ballot of awardsContext?.totyBallots ?? []) {
    if (!allowed.has(ballot.disciplineId)) continue;
    const seenInBallot = new Set<string>();
    for (const pid of Object.values(ballot.selections ?? {})) {
      if (!pid || seenInBallot.has(pid)) continue;
      seenInBallot.add(pid);
      ensure(pid).totyBallotCount += 1;
    }
  }

  for (const v of awardsContext?.championshipMvpVotes ?? []) {
    if (!allowed.has(v.disciplineId) || !v.playerId) continue;
    ensure(v.playerId).championshipMvpCount += 1;
  }

  for (const v of awardsContext?.positionAwardVotes ?? []) {
    if (!allowed.has(v.disciplineId) || !v.playerId) continue;
    ensure(v.playerId).positionAwardCount += 1;
  }

  for (const v of awardsContext?.mvpVotes ?? []) {
    if (!allowed.has(v.disciplineId) || !v.playerId) continue;
    ensure(v.playerId).matchMvpCount += 1;
  }

  for (const [pid, url] of Object.entries(awardsContext?.totyPlayerCards ?? {})) {
    if (url && url.trim().length > 0) {
      ensure(pid).hasCustomTotyCard = true;
    }
  }

  let maxTotyBallots = 0;
  let maxMvpVotes = 0;
  for (const sig of byPlayer.values()) {
    if (sig.totyBallotCount > maxTotyBallots) maxTotyBallots = sig.totyBallotCount;
    const mvpTotal = sig.championshipMvpCount * 2 + sig.matchMvpCount + sig.positionAwardCount;
    if (mvpTotal > maxMvpVotes) maxMvpVotes = mvpTotal;
  }

  return { byPlayer, maxTotyBallots, maxMvpVotes };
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
  if (sportType === 'futbol7') return ['1-2-2-2', '1-3-2-1', '1-2-3-1', '1-3-1-2'];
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

  // Assign authentic initial tactical instructions to starters so every club plays with identity
  const specialTasks = starters.map((p, idx) => ({
    playerId: p.id,
    instruction: getDefaultInstructionForPosition(sportType, p.position, idx),
  }));

  return {
    formation: formations[0],
    mentality: 'Equilibrada',
    starterIds: starters.map((s) => s.id),
    benchIds,
    specialTasks,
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
  let dorsal = 1 + (seed % 32);
  while (params.usedDorsals.has(dorsal)) {
    dorsal = (dorsal % 99) + 1;
  }
  params.usedDorsals.add(dorsal);

  const divBase = params.divisionLevel === 1 ? 61 : params.divisionLevel === 2 ? 56 : 52;
  const ovr = Math.max(48, Math.min(73, divBase + (seed % 11) - 3));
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

/**
 * Computes each player's 2027 NOT F.C OVR anchored in real 2026 championship data:
 * 1. Team's 2026 performance OVR + collective stage achieved (Champion/Final/3rd/Semi/QF)
 * 2. Individual 2026 stats (position-fair: keepers/defenders rewarded for team defense & clean sheets!)
 * 3. TOTY ballots, Championship MVP votes, Position Award votes & Match MVP votes
 */
function computeCalibratedPlayerOvr(params: {
  raw: Player;
  pos: string;
  sportType: SportType;
  teamProfile: Team2026PerformanceProfile;
  divLevel: 1 | 2 | 3;
  voteSignal?: PlayerVoteSignal;
  maxTotyBallots: number;
  maxMvpVotes: number;
  seed: number;
}): { ovr: number; totyTag?: string } {
  const {
    raw,
    pos,
    sportType,
    teamProfile,
    divLevel,
    voteSignal,
    maxTotyBallots,
    maxMvpVotes,
    seed,
  } = params;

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

  // Anchor player around team's 2026 strength (slightly below so stars rise above team average)
  let score = teamProfile.performanceOvr - 2.5;

  // Collective achievement bonus (champions & finalists have battle-tested rosters)
  if (teamProfile.stageRank >= 6) score += 3.2;
  else if (teamProfile.stageRank === 5) score += 2.3;
  else if (teamProfile.stageRank === 4) score += 1.6;
  else if (teamProfile.stageRank === 3) score += 1.1;
  else if (teamProfile.stageRank === 2) score += 0.5;

  // Individual stats contribution (sport & position aware)
  if (sportType === 'futbol7') {
    const isDefensive = pos === 'POR' || pos === 'DEF';
    const goalsImpact = Math.min(8.5, (st.goles || 0) * (isDefensive ? 1.85 : 1.15));
    const assistsImpact = Math.min(4.5, (st.asistencias || 0) * 0.9);
    const appearanceImpact = Math.min(2.6, pj * 0.35);

    let defensiveImpact = 0;
    if (isDefensive && teamProfile.played > 0) {
      const gcPerGame = teamProfile.gc / teamProfile.played;
      const csRate = teamProfile.cleanSheets / teamProfile.played;
      // Low goals conceded & high clean sheet rate reward POR & DEF fairly
      defensiveImpact = Math.max(-2, Math.min(6.2, (2.2 - gcPerGame) * 2.1 + csRate * 3.5));
    }

    const disciplinePenalty = Math.min(2.5, (st.tarjetasRojas || 0) * 1.1 + (st.tarjetasAmarillas || 0) * 0.2);
    score += goalsImpact + assistsImpact + appearanceImpact + defensiveImpact - disciplinePenalty;
  } else if (sportType === 'basquetbol' || sportType === 'basquetbol3x3') {
    const ptsScale = sportType === 'basquetbol3x3' ? 0.32 : 0.14;
    const ptsImpact = Math.min(8.5, (st.puntos || 0) * ptsScale);
    const rebImpact = Math.min(3.5, (st.rebotes || 0) * 0.25);
    const triImpact = Math.min(2.5, (st.triples || 0) * 0.45);
    const appImpact = Math.min(2.2, pj * 0.3);
    score += ptsImpact + rebImpact + triImpact + appImpact;
  } else {
    // Voleibol
    const ptsImpact = Math.min(7.5, (st.puntos || 0) * 0.22);
    const aceImpact = Math.min(3.8, (st.aces || 0) * 0.65);
    const blkImpact = Math.min(3.8, (st.bloqueos || 0) * 0.65);
    const appImpact = Math.min(2.2, pj * 0.3);
    score += ptsImpact + aceImpact + blkImpact + appImpact;
  }

  // Seleccionado UFRO bump
  if (raw.esSeleccionadoUfro) {
    score += 3.2;
  }

  // TOTY & MVP vote consensus boost from 2026 championship
  let totyTag: string | undefined;
  if (voteSignal) {
    let voteBoost = 0;
    if (voteSignal.totyBallotCount > 0) {
      const share = maxTotyBallots > 0 ? voteSignal.totyBallotCount / maxTotyBallots : 1;
      voteBoost += 2.5 + share * 5.0; // up to +7.5 for top TOTY vote-getter
      if (share >= 0.45 || voteSignal.totyBallotCount >= 3) {
        totyTag = 'TOTY 2026';
      }
    }
    const mvpWeighted =
      voteSignal.championshipMvpCount * 2 +
      voteSignal.matchMvpCount +
      voteSignal.positionAwardCount;
    if (mvpWeighted > 0) {
      const mvpShare = maxMvpVotes > 0 ? mvpWeighted / maxMvpVotes : 1;
      voteBoost += 1.5 + mvpShare * 3.2;
      if (!totyTag && (voteSignal.championshipMvpCount > 0 || voteSignal.positionAwardCount > 0)) {
        totyTag = 'Premiado 2026';
      }
    }
    if (voteSignal.hasCustomTotyCard) {
      voteBoost = Math.max(voteBoost, 5.5);
      totyTag = 'TOTY 2026';
    }
    score += Math.min(10.5, voteBoost);
  }

  // Subtle deterministic variation (±2) so squadmates with identical 0-stat lines aren't cloned
  const subtleSpread = ((seed % 5) - 2) * 0.9;
  score += subtleSpread;

  const minFloor = divLevel === 1 ? 56 : divLevel === 2 ? 52 : 48;
  const maxCeil = divLevel === 1 ? 89 : divLevel === 2 ? 79 : 72;
  const ovr = Math.max(minFloor, Math.min(maxCeil, Math.round(score)));

  return { ovr, totyTag };
}

export function buildDisciplineUniverse(
  disciplineGroup: DtDisciplineGroup,
  allTeams: Team[],
  allPlayers: Player[],
  allMatches: Match[],
  awardsContext?: DtValuationAwardsContext
): { clubs: DtClub[]; players: DtPlayer[] } {
  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];
  const female = disciplineGroup === 'f7-m' || disciplineGroup === 'basquet-3x3-m' || disciplineGroup === 'voley-m';

  const groupTeams = allTeams.filter((t) => meta.disciplineIds.includes(t.disciplineId));
  const voteIndex = buildAwardsVoteIndex(meta.disciplineIds, awardsContext);

  const clubs: DtClub[] = [];
  const players: DtPlayer[] = [];

  for (let tIdx = 0; tIdx < groupTeams.length; tIdx += 1) {
    const team = groupTeams[tIdx];
    const divLevel = meta.hasDivisions ? getDivisionFromDisciplineId(team.disciplineId) : 1;
    const teamProfile = computeTeam2026Profile(team, allMatches, meta.sportType);

    const realTeamPlayers = allPlayers.filter((p) => p.teamId === team.id);
    const clubSquad: DtPlayer[] = [];
    const usedDorsals = new Set<number>();

    realTeamPlayers.slice(0, meta.maxSquadSize).forEach((raw, idx) => {
      const seed = hashSeed(raw.id + raw.nombre);
      const pos = normalizePosition(raw.posicion, meta.sportType, idx);
      const { ovr, totyTag } = computeCalibratedPlayerOvr({
        raw,
        pos,
        sportType: meta.sportType,
        teamProfile,
        divLevel,
        voteSignal: voteIndex.byPlayer.get(raw.id),
        maxTotyBallots: voteIndex.maxTotyBallots,
        maxMvpVotes: voteIndex.maxMvpVotes,
        seed,
      });

      const age = computeAgeFromDob(raw.fechaNacimiento, seed);
      const potential = Math.min(
        92,
        Math.max(ovr, ovr + (age <= 20 ? 7 : age <= 22 ? 4 : 2))
      );

      let dorsal = raw.dorsal || idx + 1;
      while (usedDorsals.has(dorsal)) dorsal = (dorsal % 99) + 1;
      usedDorsals.add(dorsal);

      const marketValue = computePlayerMarketValue(ovr, age, potential);
      const salary = computePlayerSalary(ovr);
      const role: DtPlayerRole =
        ovr >= 75 ? 'Estrella' : ovr >= 66 ? 'Titular' : age <= 19 ? 'Promesa' : 'Rotación';

      const fullName = [raw.nombre, raw.apellidoPaterno].filter(Boolean).join(' ').trim() || `Jugador ${idx + 1}`;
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

    // Ensure every team has a playable squad (starters + bench)
    const minPlayable = Math.min(meta.maxSquadSize, meta.startersCount + 4);
    const positions = getSportPositions(meta.sportType);
    let synthIdx = 0;
    while (clubSquad.length < minPlayable) {
      let dorsal = 1 + synthIdx;
      while (usedDorsals.has(dorsal)) dorsal = (dorsal % 99) + 1;
      usedDorsals.add(dorsal);

      const needPos =
        meta.sportType === 'futbol7' && !clubSquad.some((p) => p.position === 'POR')
          ? 'POR'
          : positions[(clubSquad.length + synthIdx) % positions.length];
      const seed = hashSeed(`${team.id}-synth-${synthIdx}`);
      const synthOvr = Math.max(
        50,
        Math.min(82, teamProfile.performanceOvr - 4 + (seed % 7))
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
    const strengthOvr = Math.round(teamProfile.performanceOvr * 0.55 + avgTopOvr * 0.45);

    const budget = computeInitialBudget(team, strengthOvr, divLevel);
    const clubValue =
      clubSquad.reduce((acc, p) => acc + p.marketValue, 0) + budget + (divLevel === 1 ? 250_000 : 120_000);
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
    const ovr = 58 + (seed % 18); // 58..75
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

export function getClubAverageOvr(players: DtPlayer[], clubId: string): number {
  const squad = players.filter((p) => p.teamId === clubId);
  if (squad.length === 0) return 60;
  return Math.round(squad.reduce((acc, p) => acc + p.ovr, 0) / squad.length);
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
