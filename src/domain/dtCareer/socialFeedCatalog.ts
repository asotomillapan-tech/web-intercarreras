import type {
  DtCareerState,
  DtClub,
  DtManagerProfile,
  DtNewsArchetype,
  DtNewsAuthorRole,
  DtNewsComment,
  DtNewsFeedCategory,
  DtNewsPost,
  DtNewsSentiment,
  DtPlayer,
} from './types';
import { formatClp } from './clubValuation';
import { computeClubStarRating, formatStarRatingLabel } from './playStyles';

export type FeedReplyStance =
  | 'thank'
  | 'back_squad'
  | 'banter'
  | 'deny_rumor'
  | 'open_door'
  | 'play_along'
  | 'defend_player'
  | 'self_critique'
  | 'play_down'
  | 'respectful'
  | 'challenge_rival';

export interface FeedToneOption {
  stance: FeedReplyStance;
  label: string;
  hint: string;
  accent: 'indigo' | 'emerald' | 'amber' | 'sky' | 'rose';
}

export interface FeedTemplateContext {
  club: string;
  sigla: string;
  manager: string;
  fanClub: string;
  stadium: string;
  division: string;
  seasonYear: number;
  career: string;
  stars: string;
  playStyle: string;
  player: string;
  playerPos: string;
  playerOvr: number;
  playerValue: string;
  rival: string;
  rivalSigla: string;
  rivalDt: string;
  rivalPlayer: string;
  streakText: string;
}

export interface TemplateEntry {
  id: string;
  text: string;
}

interface PostTemplate {
  id: string;
  type: DtNewsPost['type'];
  archetype: DtNewsArchetype;
  sentiment: DtNewsSentiment;
  category: DtNewsFeedCategory;
  authorRole: DtNewsAuthorRole;
  handle: string | ((ctx: FeedTemplateContext, userClub: DtClub) => string);
  authorLabel: string | ((ctx: FeedTemplateContext, userClub: DtClub) => string);
  tag: string;
  title: string;
  body: string;
  statHighlight?: string;
  includeRivalVisual?: boolean;
  likesRange: [number, number];
  commentsBaseRange: [number, number];
  usesPlayer?: boolean;
  usesRival?: boolean;
}

export const AUTHOR_ROLE_LABELS: Record<DtNewsAuthorRole, string> = {
  PRENSA: 'Prensa',
  INSIDER: 'Insider',
  DEBATE: 'Debate',
  HINCHADA: 'Hinchada',
  MEME: 'Meme',
  ESTUDIANTE: 'Estudiante',
  JUGADOR: 'Jugador',
  RIVAL: 'Rival',
  DT_RIVAL: 'DT Rival',
  CLUB: 'Club',
  DT: 'DT',
  CANTERA: 'Cantera',
};

export const JOURNALIST_PERSONAS = [
  { handle: '@notintercarreras', label: 'NotiIntercarreras UFRO', role: 'PRENSA' as const },
  { handle: '@mercado.ufro', label: 'Mercado UFRO · Insiders', role: 'INSIDER' as const },
  { handle: '@pasillo.tactico', label: 'Pasillo Táctico F7', role: 'DEBATE' as const },
  { handle: '@radio.campus.f7', label: 'Radio Campus · La Previa', role: 'DEBATE' as const },
  { handle: '@var.de.pasto', label: 'VAR de Pasto Sintético', role: 'PRENSA' as const },
  { handle: '@cronica.andresbello', label: 'Crónica Andrés Bello', role: 'PRENSA' as const },
  { handle: '@ojo.de.halcon.cl', label: 'Ojo de Halcón · Fichajes', role: 'INSIDER' as const },
];

export const MEME_AND_FAN_PERSONAS = [
  { handle: '@memeros.ufro', label: 'Memeros UFRO', role: 'MEME' as const },
  { handle: '@ing.memes.temuco', label: 'Ing. Memes Temuco', role: 'MEME' as const },
  { handle: '@facmed.sin.sueno', label: 'FacMed Sin Sueño', role: 'MEME' as const },
  { handle: '@der.memelandia', label: 'Derecho Memelandia', role: 'MEME' as const },
  { handle: '@la.galeria.ufro', label: 'La Galería UFRO', role: 'HINCHADA' as const },
  { handle: '@lluvia.en.la.cancha', label: 'Lluvia en la Cancha', role: 'ESTUDIANTE' as const },
  { handle: '@casino.central.fc', label: 'Casino Central F.C.', role: 'MEME' as const },
  { handle: '@banca.eterna.cl', label: 'Banca Eterna UFRO', role: 'MEME' as const },
];

export const CAMPUS_STUDENT_HANDLES = [
  '@seba.civil.27',
  '@coniii.kine',
  '@mati.info.ufro',
  '@vale.psico',
  '@nico.derecho',
  '@fran.med.cl',
  '@tomas.agro',
  '@camila.enfermeria',
  '@basti.electrica',
  '@sofia.pedagogia',
  '@diego.odontoufro',
  '@pau.trabajo.social',
  '@joaco.ico.temuco',
  '@ignacia.nutricion',
  '@felipe.mecanica',
  '@antonia.bioq',
];

const PLAY_STYLE_LABELS: Record<string, string> = {
  TIKI_TAKA: 'Tiki-Taka',
  POSSESSION_CONTROL: 'Posesión y Control',
  GEGENPRESS: 'Presión Alta',
  BALANCED_CONTROL: 'Equilibrio Táctico',
  DIRECT_VERTICAL: 'Juego Directo',
  WING_PLAY: 'Bandas Abiertas',
  LOW_BLOCK: 'Bloque Bajo',
  COUNTER_ATTACK: 'Contraataque',
};

function slugifyHandle(input: string, fallback = 'ufro'): string {
  const clean = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 14);
  return clean || fallback;
}

function interpolate(template: string, ctx: FeedTemplateContext): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key: string) => {
    const val = (ctx as unknown as Record<string, string | number | undefined>)[key];
    return val !== undefined ? String(val) : '';
  });
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deterministic yet varied selector that prioritizes template IDs not present
 * in `usedIds`, ensuring users rarely see repeated posts, replies, or comments.
 */
export function pickNonRepeating<T extends { id: string }>(
  pool: T[],
  usedIds: readonly string[],
  seed: number
): T {
  const usedSet = new Set(usedIds);
  const fresh = pool.filter((item) => !usedSet.has(item.id));
  const candidates = fresh.length > 0 ? fresh : pool;
  const idx = Math.abs(seed) % candidates.length;
  return candidates[idx];
}

export function pushUsedTemplateIds(
  existing: readonly string[] | undefined,
  additions: readonly string[],
  maxSize = 100
): string[] {
  const merged = [...(existing ?? [])];
  for (const id of additions) {
    if (!id) continue;
    const prevIdx = merged.indexOf(id);
    if (prevIdx >= 0) merged.splice(prevIdx, 1);
    merged.push(id);
  }
  return merged.length > maxSize ? merged.slice(merged.length - maxSize) : merged;
}

function getDivisionName(level: 1 | 2 | 3): string {
  if (level === 1) return 'Primera División';
  if (level === 2) return 'Segunda División';
  return 'Tercera División';
}

function getFallbackRivalDtName(club: DtClub): { name: string; handle: string } {
  const seed = hashSeed(club.id);
  const firstNames = ['Cristóbal', 'Rodrigo', 'Martín', 'Sebastián', 'Tomás', 'Ignacio', 'Lucas', 'Benjamín', 'Andrés', 'Pablo'];
  const lastNames = ['Vera', 'Muñoz', 'Cárdenas', 'Araya', 'Valdés', 'Riquelme', 'Figueroa', 'Contreras', 'Mendoza', 'Pizarro'];
  const fn = firstNames[seed % firstNames.length];
  const ln = lastNames[(seed >> 3) % lastNames.length];
  return {
    name: `DT ${fn} ${ln}`,
    handle: `@dt.${slugifyHandle(club.sigla)}`,
  };
}

function getClubRecentStreak(matches: DtCareerState['matches'], clubId: string): string {
  const played = matches
    .filter((m) => m.played && (m.homeClubId === clubId || m.awayClubId === clubId))
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO))
    .slice(0, 5);
  if (played.length === 0) return 'arranque de temporada';
  let wins = 0;
  let losses = 0;
  for (const m of played) {
    const isHome = m.homeClubId === clubId;
    const gf = isHome ? m.homeScore : m.awayScore;
    const ga = isHome ? m.awayScore : m.homeScore;
    if (gf > ga) wins++;
    else if (gf < ga) losses++;
  }
  if (wins >= 3) return `${wins} triunfos en sus últimos ${played.length} juegos`;
  if (losses >= 3) return `${losses} caídas en los últimos ${played.length} partidos`;
  return `registro parejo (${wins}G-${played.length - wins - losses}E-${losses}P)`;
}

function buildContext(params: {
  manager: DtManagerProfile;
  userClub: DtClub;
  allClubs: DtClub[];
  players: DtPlayer[];
  matches: DtCareerState['matches'];
  seasonYear: number;
  seed: number;
  forcedRival?: DtClub;
  forcedPlayer?: DtPlayer;
}): { ctx: FeedTemplateContext; rivalClub?: DtClub; featuredPlayer?: DtPlayer } {
  const { manager, userClub, allClubs, players, matches, seasonYear, seed, forcedRival, forcedPlayer } = params;
  const sameDiv = allClubs.filter((c) => c.id !== userClub.id && c.divisionLevel === userClub.divisionLevel);
  const poolRivals = sameDiv.length > 0 ? sameDiv : allClubs.filter((c) => c.id !== userClub.id);
  const rivalClub =
    forcedRival ??
    (poolRivals.length > 0 ? poolRivals[seed % poolRivals.length] : userClub);
  const userSquad = players.filter((p) => p.teamId === userClub.id);
  const featuredPlayer =
    forcedPlayer ??
    (userSquad.length > 0
      ? [...userSquad].sort((a, b) => b.ovr - a.ovr)[seed % Math.min(userSquad.length, 6)]
      : undefined);
  const rivalSquad = players.filter((p) => p.teamId === rivalClub.id);
  const rivalPlayer =
    rivalSquad.length > 0
      ? [...rivalSquad].sort((a, b) => b.ovr - a.ovr)[seed % Math.min(rivalSquad.length, 4)]
      : undefined;

  const rivalDtInfo = getFallbackRivalDtName(rivalClub);
  const stars = formatStarRatingLabel(computeClubStarRating(userClub.strengthOvr, allClubs));
  const playStyle = PLAY_STYLE_LABELS[userClub.tactics.playStyleId ?? 'BALANCED_CONTROL'] ?? 'Equilibrio Táctico';

  return {
    rivalClub,
    featuredPlayer,
    ctx: {
      club: userClub.nombre,
      sigla: userClub.sigla,
      manager: manager.name,
      fanClub: userClub.fanClubName,
      stadium: userClub.stadiumName,
      division: getDivisionName(userClub.divisionLevel),
      seasonYear,
      career: manager.career,
      stars,
      playStyle,
      player: featuredPlayer?.name ?? 'el capitán',
      playerPos: featuredPlayer?.position ?? 'MED',
      playerOvr: featuredPlayer?.ovr ?? 70,
      playerValue: featuredPlayer ? formatClp(featuredPlayer.marketValue) : '$150.000',
      rival: rivalClub.nombre,
      rivalSigla: rivalClub.sigla,
      rivalDt: rivalDtInfo.name,
      rivalPlayer: rivalPlayer?.name ?? 'el referente rival',
      streakText: getClubRecentStreak(matches, userClub.id),
    },
  };
}

// ---------------------------------------------------------------------------
// 1. LARGE POST TEMPLATE CATALOG (3 Requested Categories)
// ---------------------------------------------------------------------------

export const SOCIAL_POST_TEMPLATES: PostTemplate[] = [
  // --- A. Periodistas, Rumores de Fichajes y Polémicas (26 templates) ---
  {
    id: 'post-rumor-01',
    type: 'NOTICIA',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'INSIDER',
    handle: '@mercado.ufro',
    authorLabel: 'Mercado UFRO · Insiders',
    tag: 'RUMOR',
    title: 'Sondeo desde {rivalSigla} por {player} agita el pasillo de fichajes',
    body: 'Fuentes cercanas al torneo aseguran que {rival} preguntó por las condiciones de {player} ({playerPos}) tras su nivel reciente. En {sigla} todavía no confirman si escuchan ofertas o cierran la puerta.',
    statHighlight: 'INTERÉS DE {rivalSigla} · {player}',
    includeRivalVisual: true,
    likesRange: [130, 290],
    commentsBaseRange: [22, 48],
    usesPlayer: true,
    usesRival: true,
  },
  {
    id: 'post-rumor-02',
    type: 'NOTICIA',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'INSIDER',
    handle: '@ojo.de.halcon.cl',
    authorLabel: 'Ojo de Halcón · Fichajes',
    tag: 'BOMBA DE MERCADO',
    title: '¿Reunión secreta en el casino central? Vieron a gente de {sigla} mirando refuerzos',
    body: 'El cuerpo técnico de {manager} busca darle una vuelta al sistema {playStyle} y un nombre de {rival} habría aparecido en carpeta. Por ahora todo es humo de pasillo, pero la ventana nunca duerme.',
    statHighlight: 'SISTEMA: {playStyle} · MERCADO {seasonYear}',
    likesRange: [155, 310],
    commentsBaseRange: [28, 61],
    usesRival: true,
  },
  {
    id: 'post-rumor-03',
    type: 'NOTICIA',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'PRENSA',
    handle: '@notintercarreras',
    authorLabel: 'NotiIntercarreras UFRO',
    tag: 'RUMORES',
    title: 'Tasación al alza: el pase de {player} despierta miradas en toda la {division}',
    body: 'Con {sigla} consolidando un proyecto de {stars}, varios ojeadores anotaron a {player} en su libreta. Se comenta que {manager} tendría la última palabra si llega una oferta formal.',
    statHighlight: 'VALUACIÓN: {playerValue} · {playerPos}',
    likesRange: [142, 265],
    commentsBaseRange: [19, 44],
    usesPlayer: true,
  },
  {
    id: 'post-rumor-04',
    type: 'COMENTARIO',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'INSIDER',
    handle: '@mercado.ufro',
    authorLabel: 'Mercado UFRO · Insiders',
    tag: 'ALERTA HUMO',
    title: 'Versión cruzada: {player} habría pedido garantías de protagonismo para renovar',
    body: 'Según cuentan en los camarines, el entorno de {player} quiere claridad sobre su rol en el once titular de {sigla}. ¿Blindaje de {manager} o posible novela de verano en Temuco?',
    statHighlight: 'NOVELA EN {sigla} · {player}',
    likesRange: [168, 320],
    commentsBaseRange: [31, 64],
    usesPlayer: true,
  },
  {
    id: 'post-rumor-05',
    type: 'NOTICIA',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'INSIDER',
    handle: '@ojo.de.halcon.cl',
    authorLabel: 'Ojo de Halcón · Fichajes',
    tag: 'EXCLUSIVA',
    title: 'Trueque a la vista entre {sigla} y {rivalSigla}? Nadie desmiente el rumor',
    body: 'La posibilidad de un intercambio de jugadores jóvenes más un pequeño aporte económico tomó fuerza en redes. Desde {club} guardan silencio estratégico.',
    statHighlight: 'POSIBLE TRUEQUE · {sigla} ↔ {rivalSigla}',
    includeRivalVisual: true,
    likesRange: [188, 355],
    commentsBaseRange: [34, 70],
    usesRival: true,
  },
  {
    id: 'post-controversy-01',
    type: 'NOTICIA',
    archetype: 'CONTROVERSY',
    sentiment: 'CRITIC',
    category: 'RUMORES',
    authorRole: 'DEBATE',
    handle: '@radio.campus.f7',
    authorLabel: 'Radio Campus · La Previa',
    tag: 'POLÉMICA',
    title: 'Debate encendido: ¿el arbitraje en {stadium} favorece a los clubes con más historia?',
    body: 'En el panel nocturno de la radio se armó discusión tras una semana cargada de cobros finos en {division}. Varios hinchas de {rivalSigla} apuntan a {sigla}, mientras en {fanClub} responden con estadísticas.',
    statHighlight: 'DEBATE EN VIVO · {division}',
    likesRange: [195, 390],
    commentsBaseRange: [45, 92],
    usesRival: true,
  },
  {
    id: 'post-controversy-02',
    type: 'NOTICIA',
    archetype: 'CONTROVERSY',
    sentiment: 'CRITIC',
    category: 'RUMORES',
    authorRole: 'PRENSA',
    handle: '@var.de.pasto',
    authorLabel: 'VAR de Pasto Sintético',
    tag: 'LUPA ARBITRAL',
    title: 'La jugada de la semana: ¿fue falta de {player} o siga-siga de libro?',
    body: 'El clip grabado desde la galería de {stadium} superó las mil reproducciones. Unos piden tarjeta, otros dicen que fue carga legal de F7. ¿Qué dirá {manager}?',
    statHighlight: 'CLIP VIRAL · {sigla}',
    likesRange: [210, 420],
    commentsBaseRange: [51, 98],
    usesPlayer: true,
  },
  {
    id: 'post-controversy-03',
    type: 'NOTICIA',
    archetype: 'CONTROVERSY',
    sentiment: 'CRITIC',
    category: 'RUMORES',
    authorRole: 'DEBATE',
    handle: '@pasillo.tactico',
    authorLabel: 'Pasillo Táctico F7',
    tag: 'CRÍTICA TÁCTICA',
    title: '¿Le queda corto el plan {playStyle} a {club} en los partidos cerrados?',
    body: 'Un sector de la prensa especializada cuestionó si {manager} debería arriesgar más en los cierres ante rivales directos como {rival}. Con {streakText}, las opiniones están divididas.',
    statHighlight: 'ANÁLISIS · {playStyle}',
    likesRange: [148, 295],
    commentsBaseRange: [29, 58],
    usesRival: true,
  },
  {
    id: 'post-controversy-04',
    type: 'NOTICIA',
    archetype: 'CONTROVERSY',
    sentiment: 'CRITIC',
    category: 'RUMORES',
    authorRole: 'PRENSA',
    handle: '@cronica.andresbello',
    authorLabel: 'Crónica Andrés Bello',
    tag: 'TENSIÓN',
    title: 'Supuesto encontrón en entrenamiento de {sigla} enciende las alarmas',
    body: 'Testigos desde la reja hablan de una discusión fuerte por una pelota dividida entre titulares. Desde el entorno de {player} le bajan el perfil: "son cosas de fútbol".',
    statHighlight: 'AMBIENTE DE CAMARÍN · {sigla}',
    likesRange: [176, 330],
    commentsBaseRange: [37, 74],
    usesPlayer: true,
  },
  {
    id: 'post-debate-01',
    type: 'NOTICIA',
    archetype: 'MEDIA_DEBATE',
    sentiment: 'NEUTRAL',
    category: 'RUMORES',
    authorRole: 'DEBATE',
    handle: '@pasillo.tactico',
    authorLabel: 'Pasillo Táctico F7',
    tag: 'PANTALLA TÁCTICA',
    title: 'Radiografía de {sigla}: la pizarra de {manager} que da que hablar en {division}',
    body: 'Desmenuzamos los números del equipo ({streakText}): presión en la salida, transiciones rápidas y protagonismo de {player}. ¿Candidato serio o todavía en construcción?',
    statHighlight: 'PIZARRA · {stars} · {playStyle}',
    likesRange: [132, 240],
    commentsBaseRange: [18, 41],
    usesPlayer: true,
  },
  {
    id: 'post-debate-02',
    type: 'NOTICIA',
    archetype: 'MEDIA_DEBATE',
    sentiment: 'NEUTRAL',
    category: 'RUMORES',
    authorRole: 'DEBATE',
    handle: '@radio.campus.f7',
    authorLabel: 'Radio Campus · La Previa',
    tag: 'ENCUESTA',
    title: 'Pregunta de la semana: ¿quién llega mejor armado al tramo clave, {sigla} o {rivalSigla}?',
    body: 'Comparamos planteles, banca y nivel de confianza entre ambos proyectos. {club} apuesta al sello de {manager}; {rival} saca pecho por su intensidad física.',
    statHighlight: 'ENCUESTA ABIERTA · {sigla} VS {rivalSigla}',
    includeRivalVisual: true,
    likesRange: [164, 305],
    commentsBaseRange: [39, 82],
    usesRival: true,
  },
  {
    id: 'post-controversy-05',
    type: 'NOTICIA',
    archetype: 'CONTROVERSY',
    sentiment: 'CRITIC',
    category: 'RUMORES',
    authorRole: 'PRENSA',
    handle: '@notintercarreras',
    authorLabel: 'NotiIntercarreras UFRO',
    tag: 'CALENDARIO',
    title: 'Molestia de varios clubes por choque de partidos con semana de certámenes',
    body: 'Dirigentes de {division} discuten si se debe reprogramar una fecha para cuidar a los estudiantes. En {sigla} esperan que la decisión no desarme la planificación de {manager}.',
    statHighlight: 'UFRO {seasonYear} · CERTÁMENES',
    likesRange: [222, 415],
    commentsBaseRange: [44, 88],
  },
  // Nuevas publicaciones RUMORES / PRENSA / TÁCTICA F7 (14 nuevas)
  {
    id: 'post-rumor-06',
    type: 'NOTICIA',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'INSIDER',
    handle: '@mercado.ufro',
    authorLabel: 'Mercado UFRO · Insiders',
    tag: 'CANTERA Y MERCADO',
    title: '¿Doble apuesta en {sigla}? Buscan talento joven para potenciar el Filial B',
    body: 'Según trascendidos del campus, {manager} quiere reforzar la Cantera sin tocar demasiado la columna vertebral del primer equipo. Varios sub-21 de otras carreras están bajo lupa.',
    statHighlight: 'PROYECTO JUVENIL · {sigla}',
    likesRange: [148, 280],
    commentsBaseRange: [20, 46],
  },
  {
    id: 'post-rumor-07',
    type: 'NOTICIA',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'INSIDER',
    handle: '@ojo.de.halcon.cl',
    authorLabel: 'Ojo de Halcón · Fichajes',
    tag: 'ARQUERO LÍBERO',
    title: 'La moda del F7 en {division}: todos buscan un arquero con buen pie como en {sigla}',
    body: 'Las secretarías técnicas analizan el rol de arquero adelantado para romper la primera presión. En {club} destacan que {player} y compañía aprovechan ese hombre extra en salida.',
    statHighlight: 'TENDENCIA F7 · SALIDA 3+1',
    likesRange: [160, 298],
    commentsBaseRange: [24, 52],
    usesPlayer: true,
  },
  {
    id: 'post-rumor-08',
    type: 'NOTICIA',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'INSIDER',
    handle: '@mercado.ufro',
    authorLabel: 'Mercado UFRO · Insiders',
    tag: 'SEGUIMIENTO',
    title: 'Veedores de {rivalSigla} estuvieron en {stadium} tomando apuntes del partido',
    body: 'Dos integrantes del cuerpo técnico rival siguieron atentamente la transición ofensiva de {sigla} y preguntaron por la situación contractual de {player}.',
    statHighlight: 'OJEADORES EN {stadium}',
    includeRivalVisual: true,
    likesRange: [142, 275],
    commentsBaseRange: [19, 44],
    usesRival: true,
    usesPlayer: true,
  },
  {
    id: 'post-rumor-09',
    type: 'COMENTARIO',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'PRENSA',
    handle: '@notintercarreras',
    authorLabel: 'NotiIntercarreras UFRO',
    tag: 'AGENTE LIBRE',
    title: 'Varios libres con experiencia en F7 ofrecen su ficha para llegar a {club}',
    body: 'El crecimiento de {sigla} ({stars}) atrae a futbolistas sin club que buscan minutos y un proyecto ordenado bajo {manager}.',
    statHighlight: 'MERCADO ABIERTO · {seasonYear}',
    likesRange: [134, 248],
    commentsBaseRange: [17, 39],
  },
  {
    id: 'post-rumor-10',
    type: 'NOTICIA',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'INSIDER',
    handle: '@ojo.de.halcon.cl',
    authorLabel: 'Ojo de Halcón · Fichajes',
    tag: 'PRE-CONTRATO',
    title: 'Alerta de renovación: {player} entra en la lista de los más buscados del campus',
    body: 'Clubes de la zona alta de {division} observan de cerca el contrato del referente de {sigla}. En {club} dicen estar tranquilos con la relación diaria.',
    statHighlight: 'VALUACIÓN: {playerValue}',
    likesRange: [175, 330],
    commentsBaseRange: [29, 59],
    usesPlayer: true,
  },
  {
    id: 'post-debate-03',
    type: 'NOTICIA',
    archetype: 'MEDIA_DEBATE',
    sentiment: 'PRAISE',
    category: 'RUMORES',
    authorRole: 'DEBATE',
    handle: '@pasillo.tactico',
    authorLabel: 'Pasillo Táctico F7',
    tag: 'ELOGIO TÁCTICO',
    title: 'Clase de F7: las coberturas y rotaciones de {sigla} marcan pauta en {division}',
    body: 'Mientras varios equipos se quedan rígidos por zonas, {manager} logró que un jugador presione y otro cubra automáticamente la espalda. Un gran paso en el nivel del torneo.',
    statHighlight: 'F7 MODERNO · {playStyle}',
    likesRange: [188, 340],
    commentsBaseRange: [26, 54],
  },
  {
    id: 'post-debate-04',
    type: 'NOTICIA',
    archetype: 'MEDIA_DEBATE',
    sentiment: 'PRAISE',
    category: 'RUMORES',
    authorRole: 'PRENSA',
    handle: '@cronica.andresbello',
    authorLabel: 'Crónica Andrés Bello',
    tag: 'RECONOCIMIENTO',
    title: 'Destacan la seriedad institucional de {club} en su manejo de cantera y finanzas',
    body: 'Docentes y coordinadores valoraron que {sigla} combine competitividad ({streakText}) con oportunidades reales para mechones y orden presupuestario.',
    statHighlight: 'PROYECTO EJEMPLAR · {sigla}',
    likesRange: [170, 315],
    commentsBaseRange: [21, 43],
  },
  {
    id: 'post-debate-05',
    type: 'NOTICIA',
    archetype: 'MEDIA_DEBATE',
    sentiment: 'NEUTRAL',
    category: 'RUMORES',
    authorRole: 'DEBATE',
    handle: '@pasillo.tactico',
    authorLabel: 'Pasillo Táctico F7',
    tag: 'PIZARRA F7',
    title: '¿1-2-3-1 o 1-3-2-1? El dilema táctico que divide a los técnicos de {division}',
    body: 'Analistas comparan el equilibrio de la línea de tres en el fondo frente a la agresividad de los carrileros con amplitud total. ¿Qué necesita {club} para la recta final?',
    statHighlight: 'FORMACIONES REALES · F7',
    likesRange: [152, 286],
    commentsBaseRange: [28, 60],
  },
  {
    id: 'post-debate-06',
    type: 'NOTICIA',
    archetype: 'MEDIA_DEBATE',
    sentiment: 'NEUTRAL',
    category: 'RUMORES',
    authorRole: 'DEBATE',
    handle: '@radio.campus.f7',
    authorLabel: 'Radio Campus · La Previa',
    tag: 'DEBATE ABIERTO',
    title: 'Mesa redonda: ¿cuánto pesa el juego rápido de transición sobre la posesión larga en F7?',
    body: 'En cancha chica cada pérdida se paga caro. Varios exjugadores creen que {sigla} encuentra su mejor versión cuando progresa vertical sin abusar del pase atrás.',
    statHighlight: 'TRANSICIÓN VS POSESIÓN',
    likesRange: [145, 270],
    commentsBaseRange: [25, 53],
  },
  {
    id: 'post-debate-07',
    type: 'NOTICIA',
    archetype: 'MEDIA_DEBATE',
    sentiment: 'PRAISE',
    category: 'RUMORES',
    authorRole: 'PRENSA',
    handle: '@notintercarreras',
    authorLabel: 'NotiIntercarreras UFRO',
    tag: 'DESTACADO',
    title: '{player} entra en el radar de los mejores rendimientos de la {division}',
    body: 'Con regularidad, lectura de espacios y entrega en los dos sentidos, el jugador de {sigla} se ganó aplausos incluso de hinchadas rivales.',
    statHighlight: 'NIVEL TOP · {player}',
    likesRange: [202, 378],
    commentsBaseRange: [30, 62],
    usesPlayer: true,
  },
  {
    id: 'post-controversy-06',
    type: 'NOTICIA',
    archetype: 'CONTROVERSY',
    sentiment: 'CRITIC',
    category: 'RUMORES',
    authorRole: 'PRENSA',
    handle: '@var.de.pasto',
    authorLabel: 'VAR de Pasto Sintético',
    tag: 'REGLAMENTO',
    title: 'Polémica por el tiempo de reposición en las canchas de {division}',
    body: 'Varios técnicos reclaman criterios distintos entre árbitros cuando el rival hace tiempo en los últimos cinco minutos. {rivalSigla} y {sigla} ya sufrieron finales cortados.',
    statHighlight: 'DEBATE REGLAMENTARIO',
    likesRange: [192, 360],
    commentsBaseRange: [39, 77],
    usesRival: true,
  },
  {
    id: 'post-controversy-07',
    type: 'NOTICIA',
    archetype: 'CONTROVERSY',
    sentiment: 'CRITIC',
    category: 'RUMORES',
    authorRole: 'DEBATE',
    handle: '@radio.campus.f7',
    authorLabel: 'Radio Campus · La Previa',
    tag: 'OPINIÓN DURA',
    title: '¿Depende demasiado {club} de lo que invente {player} en los últimos metros?',
    body: 'Un columnista planteó que cuando logran tapar al referente de {sigla}, al equipo le cuesta abrir bloques bajos. ¿Le responde {manager} en la cancha?',
    statHighlight: 'LUPA SOBRE {sigla}',
    likesRange: [165, 310],
    commentsBaseRange: [33, 68],
    usesPlayer: true,
  },
  {
    id: 'post-rumor-11',
    type: 'NOTICIA',
    archetype: 'TRANSFER_RUMOR',
    sentiment: 'RUMOR',
    category: 'RUMORES',
    authorRole: 'INSIDER',
    handle: '@mercado.ufro',
    authorLabel: 'Mercado UFRO · Insiders',
    tag: 'INFORME EXPRESS',
    title: 'Desde la banca de {rivalSigla} admiten que siguen a dos promesas de {division}',
    body: 'El mercado de invierno promete movimiento intenso en el F7 universitario. La lucha por los mejores sub-21 recién empieza.',
    statHighlight: 'SUB-21 EN LA MIRA',
    likesRange: [130, 245],
    commentsBaseRange: [18, 38],
    usesRival: true,
  },
  {
    id: 'post-debate-08',
    type: 'NOTICIA',
    archetype: 'MEDIA_DEBATE',
    sentiment: 'NEUTRAL',
    category: 'RUMORES',
    authorRole: 'PRENSA',
    handle: '@cronica.andresbello',
    authorLabel: 'Crónica Andrés Bello',
    tag: 'BALANCE',
    title: 'Radiografía de mitad de campaña: así llega la lucha por la {division}',
    body: 'Diferencias mínimas en la tabla y cada gol de diferencia cuenta. {club} ({streakText}) y {rival} aparecen en las conversaciones de todos los pasillos.',
    statHighlight: 'RECTA CLAVE · {seasonYear}',
    likesRange: [148, 282],
    commentsBaseRange: [22, 47],
    usesRival: true,
  },

  // --- B. Hinchada, Alumnos y Memes de Campus (25 templates) ---
  {
    id: 'post-meme-01',
    type: 'INSTAGRAM',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@memeros.ufro',
    authorLabel: 'Memeros UFRO',
    tag: 'MEME DEL DÍA',
    title: 'Yo estudiando para el certamen vs yo analizando la formación de {sigla}',
    body: 'Prioridades claras en el campus: 10 páginas de apuntes abiertas y tres pestañas revisando si {manager} pone a {player} de titular este finde en {stadium}.',
    statHighlight: 'PRIORIDADES UFRO · {sigla}',
    likesRange: [310, 590],
    commentsBaseRange: [42, 89],
    usesPlayer: true,
  },
  {
    id: 'post-meme-02',
    type: 'INSTAGRAM',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@casino.central.fc',
    authorLabel: 'Casino Central F.C.',
    tag: 'HUMOR CAMPUS',
    title: 'El té con pan del casino pega distinto cuando {sigla} anda en racha',
    body: 'Dicen que en la fila del almuerzo ya se discute más de la pizarra {playStyle} de {manager} que del último control. Salud por {fanClub} que nunca falla.',
    statHighlight: 'MODO {sigla} · {streakText}',
    likesRange: [265, 480],
    commentsBaseRange: [31, 67],
  },
  {
    id: 'post-meme-03',
    type: 'COMENTARIO',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@lluvia.en.la.cancha',
    authorLabel: 'Lluvia en la Cancha',
    tag: 'TEMUCO CORE',
    title: 'Pronóstico del finde: 90% lluvia, 100% barro imaginario y un gol de {player} igual',
    body: 'El pasto sintético de {stadium} con llovizna del sur convierte cada pase largo en una película de suspenso. Si gana {sigla} en este clima, vale doble.',
    statHighlight: 'CLIMA SUR · {stadium}',
    likesRange: [280, 540],
    commentsBaseRange: [36, 72],
    usesPlayer: true,
  },
  {
    id: 'post-meme-04',
    type: 'INSTAGRAM',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@banca.eterna.cl',
    authorLabel: 'Banca Eterna UFRO',
    tag: 'MEME',
    title: 'El profe {manager} cuando alguien pide jugar "solo de 9 sin bajar a marcar"',
    body: 'En el F7 de la {division} corren hasta los conos. Si no apoyas en el retroceso, toca calentar banca con polerón puesto mientras {fanClub} pide presión.',
    statHighlight: 'REGLA #1 DEL F7',
    likesRange: [340, 620],
    commentsBaseRange: [48, 95],
  },
  {
    id: 'post-meme-05',
    type: 'INSTAGRAM',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@ing.memes.temuco',
    authorLabel: 'Ing. Memes Temuco',
    tag: 'VIRAL',
    title: 'La tabla de posiciones es más emocionante que el final de semestre',
    body: 'Hasta los que no juegan F7 ya están sacando promedios y diferencias de gol con Excel. En {sigla} rezan para no depender de resultados de {rivalSigla}.',
    statHighlight: 'CALCULADORA ON · {division}',
    likesRange: [255, 495],
    commentsBaseRange: [29, 58],
    usesRival: true,
  },
  {
    id: 'post-meme-06',
    type: 'COMENTARIO',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@facmed.sin.sueno',
    authorLabel: 'FacMed Sin Sueño',
    tag: 'MEME',
    title: 'Dormir 3 horas por estudiar: mal. Llegar igual a alentar a {sigla}: excelente.',
    body: 'Los cánticos de {fanClub} curan el sueño mejor que tres cafés cargados. Respect máximo a los que dejan la voz en la reja.',
    statHighlight: 'ENERGÍA DE GALERÍA · {fanClub}',
    likesRange: [240, 460],
    commentsBaseRange: [24, 52],
  },
  {
    id: 'post-meme-07',
    type: 'INSTAGRAM',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@der.memelandia',
    authorLabel: 'Derecho Memelandia',
    tag: 'HUMOR',
    title: 'Jurisprudencia del campus: todo balón al travesaño de {rivalSigla} se celebra como gol',
    body: 'Sobre todo si el relator de la tribuna se emociona antes de tiempo. En la galería de {stadium} ya es tradición.',
    statHighlight: 'TRIBUNAL DEL CAMPUS',
    likesRange: [230, 440],
    commentsBaseRange: [26, 49],
    usesRival: true,
  },
  {
    id: 'post-fan-01',
    type: 'COMENTARIO',
    archetype: 'FAN_CAMPUS',
    sentiment: 'SUPPORT',
    category: 'MEMES_HINCHADA',
    authorRole: 'HINCHADA',
    handle: (_ctx, club) => `@barra.${slugifyHandle(club.fanClubName, club.sigla)}`,
    authorLabel: (_ctx, club) => `${club.fanClubName} · Oficial`,
    tag: 'TRIBUNA',
    title: 'Convocatoria abierta: {fanClub} llena {stadium} en la próxima fecha',
    body: 'Se pide llegar 20 minutos antes con camiseta y bandera. Acompañemos al equipo de {manager} en las buenas y en las difíciles; el plantel necesita sentir el empuje de su carrera.',
    statHighlight: 'LLENO TOTAL EN {stadium}',
    likesRange: [215, 390],
    commentsBaseRange: [30, 62],
  },
  {
    id: 'post-fan-02',
    type: 'COMENTARIO',
    archetype: 'FAN_CAMPUS',
    sentiment: 'SUPPORT',
    category: 'MEMES_HINCHADA',
    authorRole: 'HINCHADA',
    handle: '@la.galeria.ufro',
    authorLabel: 'La Galería UFRO',
    tag: 'POSTAL DE HINCHA',
    title: 'Así se vive la previa desde la reja: "Lo mejor de {sigla} es su gente"',
    body: 'Entre termos de mate, análisis improvisados y apuestas simbólicas de un café, la hinchada de {club} ya eligió a {player} como bandera para el semestre.',
    statHighlight: 'AGUANTE EN {division}',
    likesRange: [185, 340],
    commentsBaseRange: [23, 47],
    usesPlayer: true,
  },
  {
    id: 'post-fan-03',
    type: 'COMENTARIO',
    archetype: 'FAN_CAMPUS',
    sentiment: 'PRAISE',
    category: 'MEMES_HINCHADA',
    authorRole: 'ESTUDIANTE',
    handle: (ctx) => CAMPUS_STUDENT_HANDLES[hashSeed(`${ctx.sigla}-${ctx.seasonYear}-${ctx.streakText}`) % CAMPUS_STUDENT_HANDLES.length],
    authorLabel: 'Voz Estudiantil · Campus',
    tag: 'OPINIÓN',
    title: '¿Soy yo o {sigla} se volvió el equipo más entretenido de ver en {division}?',
    body: 'No siempre sale perfecto, pero cuando agarran ritmo con la idea {playStyle} da gusto quedarse después de clases a ver el partido en {stadium}.',
    statHighlight: 'FEEDBACK DE LA TRIBUNA',
    likesRange: [135, 260],
    commentsBaseRange: [17, 38],
  },
  {
    id: 'post-fan-04',
    type: 'INSTAGRAM',
    archetype: 'FAN_CAMPUS',
    sentiment: 'SUPPORT',
    category: 'MEMES_HINCHADA',
    authorRole: 'HINCHADA',
    handle: (_ctx, club) => `@barra.${slugifyHandle(club.fanClubName, club.sigla)}`,
    authorLabel: (_ctx, club) => `${club.fanClubName} · Galería`,
    tag: 'CÁBALA',
    title: 'Se mantiene la cábala del grupo: nadie cambia de puesto en la reja',
    body: 'Desde que arrancó la racha ({streakText}), hasta el bombo tiene su esquina asignada. ¡Vamos {club} que este {seasonYear} lo defendemos entre todos!',
    statHighlight: 'CÁBALA ACTIVA · {sigla}',
    likesRange: [204, 380],
    commentsBaseRange: [25, 51],
  },
  // Nuevas publicaciones MEMES / HINCHADA / CAMPUS (14 nuevas)
  {
    id: 'post-meme-08',
    type: 'INSTAGRAM',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@memeros.ufro',
    authorLabel: 'Memeros UFRO',
    tag: 'MEME F7',
    title: 'Cuando el arquero de {sigla} cruza mitad de cancha y se cree enganche',
    body: 'La galería en {stadium} aguanta la respiración dos segundos... y después aplaude de pie cuando sale el pase filtrado para {player}.',
    statHighlight: 'MODO LÍBERO ON',
    likesRange: [295, 560],
    commentsBaseRange: [37, 79],
    usesPlayer: true,
  },
  {
    id: 'post-meme-09',
    type: 'COMENTARIO',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@banca.eterna.cl',
    authorLabel: 'Banca Eterna UFRO',
    tag: 'MEME',
    title: 'Nivel de confianza: dar pase atrás en F7 cuando {manager} grita "¡para adelante!"',
    body: 'El sonido del eco de las instrucciones desde el banco se escucha hasta la biblioteca central.',
    statHighlight: 'PROHIBIDO DORMIRSE',
    likesRange: [275, 510],
    commentsBaseRange: [33, 66],
  },
  {
    id: 'post-meme-10',
    type: 'INSTAGRAM',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@casino.central.fc',
    authorLabel: 'Casino Central F.C.',
    tag: 'HUMOR CAMPUS',
    title: 'Manual rápido del mechón: cómo distinguir un gol de {sigla} desde tres pabellones lejos',
    body: 'Si escuchas el grito de {fanClub} y se mueven los vidrios de la sala, ni mires el celular: ya abrieron el marcador.',
    statHighlight: 'ACÚSTICA DE {stadium}',
    likesRange: [260, 495],
    commentsBaseRange: [28, 60],
  },
  {
    id: 'post-meme-11',
    type: 'INSTAGRAM',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@ing.memes.temuco',
    authorLabel: 'Ing. Memes Temuco',
    tag: 'MEME',
    title: 'Pizarra de {manager}: "Hagan una rotación simple". El grupo: 47 movimientos en 3 segundos',
    body: 'Igual hay que reconocer que cuando les sale la diagonal en F7 da gusto ver la repetición.',
    statHighlight: 'FÍSICA CUÁNTICA EN {sigla}',
    likesRange: [248, 470],
    commentsBaseRange: [24, 54],
  },
  {
    id: 'post-meme-12',
    type: 'COMENTARIO',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@lluvia.en.la.cancha',
    authorLabel: 'Lluvia en la Cancha',
    tag: 'TEMUCO CORE',
    title: 'Los que traen cortavientos y termo en pleno sol de Temuco ya entienden el torneo',
    body: 'En dos tiempos de F7 puedes vivir verano, viento, llovizna y arcoíris sin salir de {stadium}.',
    statHighlight: 'CUATRO ESTACIONES · UFRO',
    likesRange: [242, 465],
    commentsBaseRange: [23, 51],
  },
  {
    id: 'post-meme-13',
    type: 'INSTAGRAM',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@facmed.sin.sueno',
    authorLabel: 'FacMed Sin Sueño',
    tag: 'HUMOR',
    title: 'Presión alta del rival vs presión alta de entregar el informe a las 23:59',
    body: 'Si sobrevives a ambas semanas seguidas, estás listo para jugar la final de {division}.',
    statHighlight: 'SUPERVIVENCIA {seasonYear}',
    likesRange: [305, 575],
    commentsBaseRange: [36, 75],
  },
  {
    id: 'post-meme-14',
    type: 'COMENTARIO',
    archetype: 'CAMPUS_MEME',
    sentiment: 'HUMOR',
    category: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    handle: '@der.memelandia',
    authorLabel: 'Derecho Memelandia',
    tag: 'MEME',
    title: 'Confirmado: el compañero que nunca baja a defender siempre pide el balón libre',
    body: 'Aun así, si clava el gol del triunfo, nadie le cobra la planilla de carrera.',
    statHighlight: 'LEY DE LA CANCHA',
    likesRange: [252, 488],
    commentsBaseRange: [29, 61],
  },
  {
    id: 'post-fan-05',
    type: 'COMENTARIO',
    archetype: 'FAN_CAMPUS',
    sentiment: 'SUPPORT',
    category: 'MEMES_HINCHADA',
    authorRole: 'HINCHADA',
    handle: (_ctx, club) => `@barra.${slugifyHandle(club.fanClubName, club.sigla)}`,
    authorLabel: (_ctx, club) => `${club.fanClubName} · Oficial`,
    tag: 'CANTERA',
    title: 'Orgullo de facultad: queremos ver a los cabros de la Cantera sumando minutos',
    body: 'Da alegría que en {club} no se olviden de los mechones y la Filial B. Los que vienen atrás también juegan por este escudo.',
    statHighlight: 'SEMILLERO DE {sigla}',
    likesRange: [195, 365],
    commentsBaseRange: [22, 48],
  },
  {
    id: 'post-fan-06',
    type: 'INSTAGRAM',
    archetype: 'FAN_CAMPUS',
    sentiment: 'SUPPORT',
    category: 'MEMES_HINCHADA',
    authorRole: 'HINCHADA',
    handle: '@la.galeria.ufro',
    authorLabel: 'La Galería UFRO',
    tag: 'POSTAL',
    title: 'Los trapos nuevos de {fanClub} ya están listos para la próxima jornada',
    body: 'Tarde entera pintando lienzos en comunidad para que {stadium} se vista con los colores de {club}.',
    statHighlight: 'FIESTA EN LA REJA',
    likesRange: [228, 415],
    commentsBaseRange: [27, 56],
  },
  {
    id: 'post-fan-07',
    type: 'COMENTARIO',
    archetype: 'FAN_CAMPUS',
    sentiment: 'PRAISE',
    category: 'MEMES_HINCHADA',
    authorRole: 'ESTUDIANTE',
    handle: (ctx) => CAMPUS_STUDENT_HANDLES[(hashSeed(`${ctx.club}-${ctx.player}`) + 3) % CAMPUS_STUDENT_HANDLES.length],
    authorLabel: 'Voz Estudiantil · Campus',
    tag: 'APLAUSO',
    title: 'Vengo de otra carrera y igual aplaudo el ambiente sano que arma {sigla}',
    body: 'Se puede competir a muerte en {division} sin perder el respeto. Qué bien le hace al torneo que equipos como {club} den ese ejemplo.',
    statHighlight: 'FAIR PLAY EN EL CAMPUS',
    likesRange: [178, 330],
    commentsBaseRange: [18, 40],
  },
  {
    id: 'post-fan-08',
    type: 'COMENTARIO',
    archetype: 'FAN_CAMPUS',
    sentiment: 'SUPPORT',
    category: 'MEMES_HINCHADA',
    authorRole: 'ESTUDIANTE',
    handle: (ctx) => CAMPUS_STUDENT_HANDLES[(hashSeed(`${ctx.stadium}-${ctx.seasonYear}`) + 7) % CAMPUS_STUDENT_HANDLES.length],
    authorLabel: 'Voz Estudiantil · Campus',
    tag: 'ALIENTO',
    title: 'Salgo de laboratorio y voy directo a la reja de {stadium} a bancar al equipo',
    body: 'Con {streakText} o en semanas duras, este grupo siempre deja una entrega que representa perfecto a {career}.',
    statHighlight: 'SIEMPRE PRESENTES',
    likesRange: [164, 302],
    commentsBaseRange: [16, 36],
  },
  {
    id: 'post-fan-09',
    type: 'INSTAGRAM',
    archetype: 'FAN_CAMPUS',
    sentiment: 'SUPPORT',
    category: 'MEMES_HINCHADA',
    authorRole: 'HINCHADA',
    handle: (_ctx, club) => `@barra.${slugifyHandle(club.fanClubName, club.sigla)}`,
    authorLabel: (_ctx, club) => `${club.fanClubName} · Galería`,
    tag: 'MÍSTICA',
    title: 'Mensaje para {player} y todo el camarín: jueguen con la libertad de siempre',
    body: 'Confiamos en el trabajo de {manager}. Si se corre cada pelota y se cuida al compañero, la gente responde.',
    statHighlight: 'UNIÓN EN {sigla}',
    likesRange: [212, 385],
    commentsBaseRange: [24, 49],
    usesPlayer: true,
  },
  {
    id: 'post-fan-10',
    type: 'COMENTARIO',
    archetype: 'FAN_CAMPUS',
    sentiment: 'CRITIC',
    category: 'MEMES_HINCHADA',
    authorRole: 'ESTUDIANTE',
    handle: (ctx) => CAMPUS_STUDENT_HANDLES[(hashSeed(`${ctx.sigla}-${ctx.rivalSigla}`) + 11) % CAMPUS_STUDENT_HANDLES.length],
    authorLabel: 'Voz Estudiantil · Campus',
    tag: 'RECLAMO DE HINCHA',
    title: 'Ojo con los cierres de partido: a veces regalamos metros innecesarios',
    body: 'Amo a {club}, pero siento que podríamos asegurar mejor el balón cuando vamos arriba en el marcador. Confío en que {manager} lo ajuste.',
    statHighlight: 'EXIGENCIA DE TRIBUNA',
    likesRange: [148, 280],
    commentsBaseRange: [26, 55],
  },
  {
    id: 'post-fan-11',
    type: 'COMENTARIO',
    archetype: 'FAN_CAMPUS',
    sentiment: 'SUPPORT',
    category: 'MEMES_HINCHADA',
    authorRole: 'HINCHADA',
    handle: '@la.galeria.ufro',
    authorLabel: 'La Galería UFRO',
    tag: 'HISTORIA',
    title: 'Qué lindo ver familias, profes y mechones gritando juntos por {sigla}',
    body: 'El intercarreras es mucho más que una tabla: es el punto de encuentro de toda la semana en Temuco.',
    statHighlight: 'CULTURA UFRO · {seasonYear}',
    likesRange: [206, 378],
    commentsBaseRange: [21, 44],
  },

  // --- C. Jugadores Propios, Rivales y Otros DTs (24 templates) ---
  {
    id: 'post-player-01',
    type: 'INSTAGRAM',
    archetype: 'PLAYER_VOICE',
    sentiment: 'SUPPORT',
    category: 'JUGADORES_DTS',
    authorRole: 'JUGADOR',
    handle: (ctx) => `@${slugifyHandle(ctx.player)}.f7`,
    authorLabel: (ctx) => `${ctx.player} · ${ctx.sigla}`,
    tag: 'VESTUARIO',
    title: '"{club} está para pelearle de igual a igual a cualquiera"',
    body: 'Gran semana de prácticas bajo la mano de {manager}. Estamos afinando detalles en el estilo {playStyle} y sentimos todo el cariño de {fanClub}. Nos vemos en {stadium}.',
    statHighlight: '{player} ({playerPos}) · {sigla}',
    likesRange: [210, 395],
    commentsBaseRange: [28, 61],
    usesPlayer: true,
  },
  {
    id: 'post-player-02',
    type: 'INSTAGRAM',
    archetype: 'PLAYER_VOICE',
    sentiment: 'SUPPORT',
    category: 'JUGADORES_DTS',
    authorRole: 'JUGADOR',
    handle: (ctx) => `@${slugifyHandle(ctx.player)}.f7`,
    authorLabel: (ctx) => `${ctx.player} · Plantel`,
    tag: 'CONCENTRACIÓN',
    title: 'Menos excusas y más cancha: {player} manda mensaje al grupo',
    body: 'El grupo está unido y con ganas de responder con juego ({streakText}). Gracias a los que siempre acompañan incluso cuando el clima de Temuco no ayuda.',
    statHighlight: 'COMPROMISO EN {sigla}',
    likesRange: [195, 360],
    commentsBaseRange: [22, 48],
    usesPlayer: true,
  },
  {
    id: 'post-player-03',
    type: 'COMENTARIO',
    archetype: 'PLAYER_VOICE',
    sentiment: 'CRITIC',
    category: 'JUGADORES_DTS',
    authorRole: 'JUGADOR',
    handle: (ctx) => `@${slugifyHandle(ctx.player)}.f7`,
    authorLabel: (ctx) => `${ctx.player} · ${ctx.sigla}`,
    tag: 'PROTAGONISTA',
    title: 'Autocrítica abierta de {player}: "Podemos dar mucho más en definición"',
    body: 'Salimos contentos con el esfuerzo, pero sabemos que en {division} los detalles te definen el semestre. Vamos a trabajar el doble para devolverle la alegría a {fanClub}.',
    statHighlight: 'AUTOCRÍTICA · {player}',
    likesRange: [182, 340],
    commentsBaseRange: [24, 52],
    usesPlayer: true,
  },
  {
    id: 'post-player-04',
    type: 'INSTAGRAM',
    archetype: 'PLAYER_VOICE',
    sentiment: 'SUPPORT',
    category: 'JUGADORES_DTS',
    authorRole: 'JUGADOR',
    handle: (ctx) => `@${slugifyHandle(ctx.player)}.f7`,
    authorLabel: (ctx) => `${ctx.player} · ${ctx.sigla}`,
    tag: 'POSTAL',
    title: 'Post-entrenamiento nocturno en {stadium}: este grupo no negocia la entrega',
    body: 'Foto de cierre después de un partidito de práctica bien intenso. Los nuevos se adaptaron rapidísimo a lo que pide {manager}. ¡Aguante {sigla}!',
    statHighlight: 'UNIÓN DE PLANTEL · {sigla}',
    likesRange: [228, 410],
    commentsBaseRange: [29, 57],
    usesPlayer: true,
  },
  {
    id: 'post-rival-player-01',
    type: 'COMENTARIO',
    archetype: 'RIVAL_BANTER',
    sentiment: 'PROVOKE',
    category: 'JUGADORES_DTS',
    authorRole: 'RIVAL',
    handle: (ctx) => `@${slugifyHandle(ctx.rivalPlayer)}.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalPlayer} · ${ctx.rivalSigla}`,
    tag: 'CHICANA RIVAL',
    title: 'Desde {rivalSigla} avisan: "A {sigla} no le vamos a regalar ni un metro"',
    body: 'Respetamos lo que arma {manager}, pero en nuestra cancha el ritmo lo ponemos nosotros. Que {fanClub} traiga paraguas porque vamos con todo.',
    statHighlight: 'PICANTE · {rivalSigla} → {sigla}',
    includeRivalVisual: true,
    likesRange: [165, 315],
    commentsBaseRange: [33, 68],
    usesRival: true,
  },
  {
    id: 'post-rival-player-02',
    type: 'INSTAGRAM',
    archetype: 'RIVAL_BANTER',
    sentiment: 'PROVOKE',
    category: 'JUGADORES_DTS',
    authorRole: 'RIVAL',
    handle: (ctx) => `@${slugifyHandle(ctx.rivalPlayer)}.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalPlayer} · ${ctx.rivalSigla}`,
    tag: 'PREVIA CALIENTE',
    title: '{rivalPlayer} enciende redes antes del cruce: "Se habla mucho de {sigla}"',
    body: 'En la {division} los puntos se ganan corriendo, no con likes. Nosotros llegamos con hambre y con la tabla en la mira.',
    statHighlight: 'DUELO DIRECTO · {rivalSigla}',
    includeRivalVisual: true,
    likesRange: [178, 335],
    commentsBaseRange: [38, 76],
    usesRival: true,
  },
  {
    id: 'post-rival-dt-01',
    type: 'NOTICIA',
    archetype: 'RIVAL_DT',
    sentiment: 'PROVOKE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'BANQUILLO RIVAL',
    title: '{rivalDt}: "El estilo {playStyle} de {manager} se ve bien, pero sabemos cómo frenarlo"',
    body: 'El técnico de {rival} valoró el crecimiento de {club}, aunque deslizó que su equipo tiene estudiados los movimientos de {player} y las bandas.',
    statHighlight: 'DUELO DE DTs · {rivalSigla}',
    includeRivalVisual: true,
    likesRange: [158, 305],
    commentsBaseRange: [27, 56],
    usesRival: true,
    usesPlayer: true,
  },
  {
    id: 'post-rival-dt-02',
    type: 'NOTICIA',
    archetype: 'RIVAL_DT',
    sentiment: 'PRAISE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'CONFERENCIA',
    title: '{rivalDt} respeta a {club}: "Tienen uno de los procesos más serios del campus"',
    body: 'En diálogo tras la práctica, el entrenador de {rival} destacó el trabajo de {manager} ({stars}) y anticipó que cualquier choque entre ambos será una final adelantada.',
    statHighlight: 'RESPETO EN {division}',
    includeRivalVisual: true,
    likesRange: [142, 275],
    commentsBaseRange: [19, 43],
    usesRival: true,
  },
  {
    id: 'post-rival-dt-03',
    type: 'COMENTARIO',
    archetype: 'RIVAL_DT',
    sentiment: 'PROVOKE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'DARDO TÁCTICO',
    title: '{rivalDt} lanza un guiño picante: "A veces en {sigla} hablan más de la prensa que de entrenar"',
    body: 'La declaración encendió de inmediato a los hinchas de {fanClub} en redes. Nadie quiere regalar ni un centímetro en este {seasonYear}.',
    statHighlight: 'TENSIÓN · {rivalSigla} VS {sigla}',
    includeRivalVisual: true,
    likesRange: [195, 385],
    commentsBaseRange: [44, 91],
    usesRival: true,
  },
  {
    id: 'post-rival-dt-04',
    type: 'NOTICIA',
    archetype: 'RIVAL_DT',
    sentiment: 'PRAISE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'ANÁLISIS RIVAL',
    title: 'Otro DT opina del momento de {sigla}: "{player} marca la diferencia en la categoría"',
    body: 'Desde el cuerpo técnico de {rival} reconocen que sostener ese nivel en un torneo tan corto es mérito tanto del jugador como del planteamiento de {manager}.',
    statHighlight: 'FOCO EN {player}',
    includeRivalVisual: true,
    likesRange: [152, 288],
    commentsBaseRange: [21, 45],
    usesRival: true,
    usesPlayer: true,
  },
  // Nuevas publicaciones JUGADORES / RIVALES / DTs (14 nuevas — con variedad real de sentimientos)
  {
    id: 'post-rival-dt-05',
    type: 'NOTICIA',
    archetype: 'RIVAL_DT',
    sentiment: 'PRAISE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'FAIR PLAY',
    title: '{rivalDt} felicita la idea de {sigla}: "Da gusto enfrentar equipos que intentan jugar"',
    body: 'El DT de {rival} elogió el orden en salida y el respeto dentro de la cancha del cuadro de {manager}. "Elevan el nivel de toda la {division}", señaló.',
    statHighlight: 'ELOGIO RIVAL · {rivalSigla}',
    includeRivalVisual: true,
    likesRange: [162, 298],
    commentsBaseRange: [18, 38],
    usesRival: true,
  },
  {
    id: 'post-rival-dt-06',
    type: 'NOTICIA',
    archetype: 'RIVAL_DT',
    sentiment: 'PRAISE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'RECONOCIMIENTO',
    title: 'Desde {rivalSigla} destacan a la hinchada de {club}: "Tienen una atmósfera única"',
    body: '{rivalDt} recordó lo difícil que es jugar en {stadium} por el empuje constante de {fanClub}. "Es admirable cómo acompañan cada fecha", afirmó.',
    statHighlight: 'RESPETO A {fanClub}',
    includeRivalVisual: true,
    likesRange: [176, 325],
    commentsBaseRange: [21, 44],
    usesRival: true,
  },
  {
    id: 'post-rival-dt-07',
    type: 'NOTICIA',
    archetype: 'RIVAL_DT',
    sentiment: 'PRAISE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'COLEGA',
    title: '{rivalDt}: "El manejo de la Cantera en {sigla} es un ejemplo para todo el campus"',
    body: 'En entrevista abierta, el entrenador de {rival} valoró que {manager} dé oportunidades a jóvenes sin perder competitividad en {division}.',
    statHighlight: 'MODELO FORMATIVO · {sigla}',
    includeRivalVisual: true,
    likesRange: [154, 286],
    commentsBaseRange: [17, 36],
    usesRival: true,
  },
  {
    id: 'post-rival-dt-08',
    type: 'COMENTARIO',
    archetype: 'RIVAL_DT',
    sentiment: 'NEUTRAL',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'ANÁLISIS',
    title: '{rivalDt}: "En F7 los pequeños detalles en transición te definen la tarde"',
    body: 'Consultado sobre el cruce ante {club}, el técnico rival evitó polémicas y subrayó que la clave estará en cerrar las bandas y sostener la concentración.',
    statHighlight: 'MIRADA TÁCTICA · {rivalSigla}',
    includeRivalVisual: true,
    likesRange: [138, 255],
    commentsBaseRange: [16, 35],
    usesRival: true,
  },
  {
    id: 'post-rival-dt-09',
    type: 'NOTICIA',
    archetype: 'RIVAL_DT',
    sentiment: 'PROVOKE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'CALIENTA LA PREVIA',
    title: '{rivalDt} desafía a {sigla}: "Si nos salen a presionar arriba, les vamos a correr la espalda"',
    body: 'El banco de {rival} cree tener la receta para lastimar la línea alta de {manager}. Los hinchas de ambos lados ya empezaron el debate.',
    statHighlight: 'CHOQUE DE PIZARRÓN · {rivalSigla}',
    includeRivalVisual: true,
    likesRange: [185, 348],
    commentsBaseRange: [35, 72],
    usesRival: true,
  },
  {
    id: 'post-rival-dt-10',
    type: 'NOTICIA',
    archetype: 'RIVAL_DT',
    sentiment: 'PRAISE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'RESPETO TOTAL',
    title: '{rivalDt}: "{manager} le dio identidad real a {club} en muy poco tiempo"',
    body: 'El técnico adversario reconoció el mérito del cuerpo técnico de {sigla} para sostener la racha ({streakText}) con un fútbol claro y valiente.',
    statHighlight: 'SALUDO DE COLEGA',
    includeRivalVisual: true,
    likesRange: [168, 308],
    commentsBaseRange: [20, 41],
    usesRival: true,
  },
  {
    id: 'post-rival-player-03',
    type: 'COMENTARIO',
    archetype: 'RIVAL_BANTER',
    sentiment: 'PRAISE',
    category: 'JUGADORES_DTS',
    authorRole: 'RIVAL',
    handle: (ctx) => `@${slugifyHandle(ctx.rivalPlayer)}.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalPlayer} · ${ctx.rivalSigla}`,
    tag: 'RESPETO',
    title: '{rivalPlayer} elogia a {player}: "Es el rival más bravo que me tocó marcar este año"',
    body: 'Desde {rivalSigla} valoran el nivel limpio y competitivo de los cruces frente a {club}. "Cuando toca jugar contra buenos futbolistas, uno también crece".',
    statHighlight: 'DUELO DE FIGURAS',
    includeRivalVisual: true,
    likesRange: [172, 318],
    commentsBaseRange: [22, 46],
    usesRival: true,
    usesPlayer: true,
  },
  {
    id: 'post-rival-player-04',
    type: 'INSTAGRAM',
    archetype: 'RIVAL_BANTER',
    sentiment: 'PROVOKE',
    category: 'JUGADORES_DTS',
    authorRole: 'RIVAL',
    handle: (ctx) => `@${slugifyHandle(ctx.rivalPlayer)}.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalPlayer} · ${ctx.rivalSigla}`,
    tag: 'DUELO PERSONAL',
    title: '{rivalPlayer} calienta el clásico: "Anota mi nombre para el próximo partido en {stadium}"',
    body: 'La figura de {rival} se mostró con confianza de cara al enfrentamiento directo ante {sigla}.',
    statHighlight: 'PROMESA DE GOLES · {rivalSigla}',
    includeRivalVisual: true,
    likesRange: [182, 355],
    commentsBaseRange: [39, 78],
    usesRival: true,
  },
  {
    id: 'post-player-05',
    type: 'INSTAGRAM',
    archetype: 'PLAYER_VOICE',
    sentiment: 'SUPPORT',
    category: 'JUGADORES_DTS',
    authorRole: 'JUGADOR',
    handle: (ctx) => `@${slugifyHandle(ctx.player)}.f7`,
    authorLabel: (ctx) => `${ctx.player} · ${ctx.sigla}`,
    tag: 'AGRADECIMIENTO',
    title: '{player} agradece la confianza del cuerpo técnico: "Siento que estoy creciendo mucho"',
    body: 'Trabajar las rotaciones y los desmarques en cada entrenamiento me ayudó a entender mejor el F7. Gracias a {manager} y a los compañeros de {sigla}.',
    statHighlight: 'EVOLUCIÓN · {player}',
    likesRange: [204, 380],
    commentsBaseRange: [25, 50],
    usesPlayer: true,
  },
  {
    id: 'post-player-06',
    type: 'COMENTARIO',
    archetype: 'PLAYER_VOICE',
    sentiment: 'SUPPORT',
    category: 'JUGADORES_DTS',
    authorRole: 'JUGADOR',
    handle: (ctx) => `@${slugifyHandle(ctx.player)}.f7`,
    authorLabel: (ctx) => `${ctx.player} · ${ctx.sigla}`,
    tag: 'CAMARÍN',
    title: 'Los referentes arropan a los más jóvenes: "Acá el que entra corre por el de al lado"',
    body: 'Mensaje de unidad en {club} de cara a una semana exigente en {division}. La competencia sana eleva el nivel de todos.',
    statHighlight: 'LIDERAZGO EN {sigla}',
    likesRange: [192, 348],
    commentsBaseRange: [21, 45],
    usesPlayer: true,
  },
  {
    id: 'post-player-07',
    type: 'COMENTARIO',
    archetype: 'PLAYER_VOICE',
    sentiment: 'HUMOR',
    category: 'JUGADORES_DTS',
    authorRole: 'JUGADOR',
    handle: (ctx) => `@${slugifyHandle(ctx.player)}.f7`,
    authorLabel: (ctx) => `${ctx.player} · ${ctx.sigla}`,
    tag: 'POST-PRÁCTICA',
    title: 'Anécdota del entrenamiento: el gol de arco a arco que todavía se discute en {sigla}',
    body: 'La mitad del plantel pide VAR y la otra mitad lo festeja como final de copa. Buen ambiente para preparar el duelo ante {rivalSigla}.',
    statHighlight: 'RISAS EN {stadium}',
    likesRange: [238, 430],
    commentsBaseRange: [29, 59],
    usesPlayer: true,
    usesRival: true,
  },
  {
    id: 'post-player-08',
    type: 'INSTAGRAM',
    archetype: 'PLAYER_VOICE',
    sentiment: 'PRAISE',
    category: 'JUGADORES_DTS',
    authorRole: 'JUGADOR',
    handle: (ctx) => `@${slugifyHandle(ctx.player)}.f7`,
    authorLabel: (ctx) => `${ctx.player} · ${ctx.sigla}`,
    tag: 'RESPETO',
    title: '{player} valora el nivel de la competencia: "Cada fecha nos obliga a estar finos"',
    body: 'El jugador de {club} elogió la paridad de la {division} y felicitó a {rival} por los partidos cerrados que siempre regalan.',
    statHighlight: 'ESPÍRITU DEPORTIVO',
    likesRange: [168, 304],
    commentsBaseRange: [19, 38],
    usesPlayer: true,
    usesRival: true,
  },
  {
    id: 'post-player-09',
    type: 'COMENTARIO',
    archetype: 'PLAYER_VOICE',
    sentiment: 'CRITIC',
    category: 'JUGADORES_DTS',
    authorRole: 'JUGADOR',
    handle: (ctx) => `@${slugifyHandle(ctx.player)}.f7`,
    authorLabel: (ctx) => `${ctx.player} · ${ctx.sigla}`,
    tag: 'MENTALIDAD',
    title: '{player}: "Nos faltó cabeza fría en los últimos minutos y toca corregir rápido"',
    body: 'Sin esconderse tras el marcador, el referente de {sigla} asumió responsabilidad y pidió apoyo para volver más fuertes en {stadium}.',
    statHighlight: 'COMPROMISO · {sigla}',
    likesRange: [176, 326],
    commentsBaseRange: [23, 47],
    usesPlayer: true,
  },
  {
    id: 'post-rival-dt-11',
    type: 'COMENTARIO',
    archetype: 'RIVAL_DT',
    sentiment: 'PRAISE',
    category: 'JUGADORES_DTS',
    authorRole: 'DT_RIVAL',
    handle: (ctx) => `@dt.${slugifyHandle(ctx.rivalSigla)}`,
    authorLabel: (ctx) => `${ctx.rivalDt} · ${ctx.rivalSigla}`,
    tag: 'SALUDO DE CAMPAÑA',
    title: '{rivalDt} aplaude el esfuerzo de {club}: "Sacan partidos adelante con mucho carácter"',
    body: 'Incluso en semanas cargadas de certámenes, el entrenador de {rival} destacó la mentalidad competitiva que sostiene {manager}.',
    statHighlight: 'CARÁCTER DE {sigla}',
    includeRivalVisual: true,
    likesRange: [158, 294],
    commentsBaseRange: [18, 37],
    usesRival: true,
  },
];

// ---------------------------------------------------------------------------
// 2. LARGE INITIAL COMMENT BANKS (for post creation)
// ---------------------------------------------------------------------------

const INITIAL_COMMENTS_BY_CATEGORY: Record<
  DtNewsFeedCategory,
  Array<{ id: string; role: DtNewsAuthorRole; text: string; likesRange: [number, number] }>
> = {
  RUMORES: [
    { id: 'ic-rum-1', role: 'ESTUDIANTE', text: 'Si es verdad se arma un lío hermoso en la fecha que viene 👀', likesRange: [9, 28] },
    { id: 'ic-rum-2', role: 'ESTUDIANTE', text: 'Humo del bueno, pero igual le doy follow por si acaso 😂', likesRange: [14, 34] },
    { id: 'ic-rum-3', role: 'HINCHADA', text: 'Que {manager} no lo suelte por menos de lo que vale, {player} rinde siempre.', likesRange: [18, 42] },
    { id: 'ic-rum-4', role: 'MEME', text: 'Fuente: el primo de un compañero que escuchó en la fotocopiadora.', likesRange: [25, 65] },
    { id: 'ic-rum-5', role: 'DEBATE', text: 'Lo táctico no miente: {sigla} necesita solidez antes de mirar para afuera.', likesRange: [8, 22] },
    { id: 'ic-rum-6', role: 'RIVAL', text: 'Con nosotros pelearía título seguro, piénsalo {player} 👀', likesRange: [11, 29] },
    { id: 'ic-rum-7', role: 'ESTUDIANTE', text: 'No creo que pase, pero qué ganas de ver ese duelo en {stadium}.', likesRange: [7, 19] },
    { id: 'ic-rum-8', role: 'HINCHADA', text: 'Tranquilos muchachos, confiamos en el criterio del profe.', likesRange: [15, 33] },
    { id: 'ic-rum-9', role: 'PRENSA', text: 'Habrá novedades apenas avance el calendario de {division}.', likesRange: [10, 24] },
    { id: 'ic-rum-10', role: 'MEME', text: 'Otra novela más para distraerse antes del certamen.', likesRange: [21, 49] },
    { id: 'ic-rum-11', role: 'DEBATE', text: 'Ojalá no desarmen la base de {sigla}, vienen jugando muy bien juntos.', likesRange: [12, 31] },
    { id: 'ic-rum-12', role: 'ESTUDIANTE', text: 'Si suben a uno de la Cantera en vez de gastar, banco la decisión.', likesRange: [16, 38] },
    { id: 'ic-rum-13', role: 'PRENSA', text: 'El dato táctico no falla: la presión tras pérdida está marcando diferencias.', likesRange: [11, 26] },
    { id: 'ic-rum-14', role: 'HINCHADA', text: 'Confiamos en el cuerpo técnico para tomar la mejor decisión en esta ventana.', likesRange: [14, 29] },
    { id: 'ic-rum-15', role: 'MEME', text: 'Mientras tanto el grupo de WhatsApp del equipo ardiendo 🔥', likesRange: [22, 51] },
    { id: 'ic-rum-16', role: 'DEBATE', text: 'En F7 el que mejor defiende en transición siempre saca ventaja.', likesRange: [13, 30] },
    { id: 'ic-rum-17', role: 'RIVAL', text: 'Nosotros también tenemos el ojo puesto en el mercado 👀', likesRange: [9, 23] },
    { id: 'ic-rum-18', role: 'ESTUDIANTE', text: 'Qué buen análisis, me ayudó a entender mejor la formación de {club}.', likesRange: [15, 35] },
  ],
  MEMES_HINCHADA: [
    { id: 'ic-mem-1', role: 'ESTUDIANTE', text: 'Demasiado real, me sentí personalmente atacado 😂', likesRange: [19, 52] },
    { id: 'ic-mem-2', role: 'HINCHADA', text: '¡Ahí vamos a estar igual aunque llueva a cántaros! 💪', likesRange: [17, 46] },
    { id: 'ic-mem-3', role: 'MEME', text: 'Etiqueta al compañero que siempre llega tarde al calentamiento.', likesRange: [24, 61] },
    { id: 'ic-mem-4', role: 'ESTUDIANTE', text: '10/10 el contenido de esta página en este {seasonYear}.', likesRange: [13, 31] },
    { id: 'ic-mem-5', role: 'HINCHADA', text: '{fanClub} presente desde antes que abran la cancha 🔥', likesRange: [22, 48] },
    { id: 'ic-mem-6', role: 'ESTUDIANTE', text: 'Puro cine del campus, ojalá {sigla} responda con goles.', likesRange: [12, 35] },
    { id: 'ic-mem-7', role: 'MEME', text: 'Mi salud mental depende demasiado de este torneo de F7.', likesRange: [29, 73] },
    { id: 'ic-mem-8', role: 'ESTUDIANTE', text: 'Por favor no le muestren esto al profe antes del partido jaja.', likesRange: [16, 39] },
    { id: 'ic-mem-9', role: 'RIVAL', text: 'Igual buen meme, pero los tres puntos son nuestros el finde.', likesRange: [9, 27] },
    { id: 'ic-mem-10', role: 'HINCHADA', text: 'Qué grande es {club} y toda la gente que acompaña 🙌', likesRange: [18, 41] },
    { id: 'ic-mem-11', role: 'ESTUDIANTE', text: 'Con lluvia y todo, no me pierdo un partido de {sigla} en {stadium}.', likesRange: [15, 36] },
    { id: 'ic-mem-12', role: 'MEME', text: 'El termo de mate ya debería tener abono VIP en la galería.', likesRange: [26, 58] },
    { id: 'ic-mem-13', role: 'HINCHADA', text: 'Los que se quedan después de clases a alentar son la verdadera barra.', likesRange: [19, 44] },
    { id: 'ic-mem-14', role: 'ESTUDIANTE', text: 'Buen ambiente en {division}, ojalá siga así todo el año.', likesRange: [13, 29] },
    { id: 'ic-mem-15', role: 'MEME', text: 'Cuando sale el arquero jugando hasta la mitad se para el corazón 😅', likesRange: [28, 63] },
    { id: 'ic-mem-16', role: 'HINCHADA', text: 'Vamos {sigla} que con esta gente no se pierde nunca.', likesRange: [17, 39] },
    { id: 'ic-mem-17', role: 'ESTUDIANTE', text: 'Necesito una polera de {fanClub} para este semestre.', likesRange: [14, 32] },
    { id: 'ic-mem-18', role: 'RIVAL', text: 'Respeto por la hinchada, siempre le meten color a la fecha.', likesRange: [11, 28] },
  ],
  JUGADORES_DTS: [
    { id: 'ic-jug-1', role: 'HINCHADA', text: 'Así se habla, con la cabeza en la cancha y humildad 💪', likesRange: [16, 39] },
    { id: 'ic-jug-2', role: 'ESTUDIANTE', text: 'Se viene un partidazo, ojalá llenen la galería de {stadium}.', likesRange: [11, 28] },
    { id: 'ic-jug-3', role: 'MEME', text: 'Anotado el pantallazo para cobrar después del pitazo final 📸', likesRange: [23, 55] },
    { id: 'ic-jug-4', role: 'DEBATE', text: 'Interesante duelo de estilos: {playStyle} contra intensidad pura.', likesRange: [10, 26] },
    { id: 'ic-jug-5', role: 'HINCHADA', text: '¡A romperla {player}! Todo {fanClub} confía en ti 🔥', likesRange: [19, 44] },
    { id: 'ic-jug-6', role: 'RIVAL', text: 'Mucho respeto, pero en la cancha no hay amigos.', likesRange: [13, 30] },
    { id: 'ic-jug-7', role: 'ESTUDIANTE', text: 'Qué nivel de previa estamos teniendo este {seasonYear} 👏', likesRange: [14, 33] },
    { id: 'ic-jug-8', role: 'HINCHADA', text: 'A responder con fútbol y dejar la camiseta mojada.', likesRange: [17, 38] },
    { id: 'ic-jug-9', role: 'MEME', text: 'La conferencia de prensa más picante desde el último clásico.', likesRange: [20, 47] },
    { id: 'ic-jug-10', role: 'PRENSA', text: 'Veremos quién sostiene la palabra cuando ruede la pelota.', likesRange: [9, 25] },
    { id: 'ic-jug-11', role: 'ESTUDIANTE', text: 'Qué lindo cuando hay respeto real entre dos buenos proyectos.', likesRange: [18, 42] },
    { id: 'ic-jug-12', role: 'HINCHADA', text: 'Da orgullo ver cómo valoran el trabajo de {manager} en otros clubes.', likesRange: [16, 37] },
    { id: 'ic-jug-13', role: 'DEBATE', text: 'Equipos así levantan la vara de toda la {division}.', likesRange: [12, 29] },
    { id: 'ic-jug-14', role: 'PRENSA', text: 'Buen clima de fair play antes de un choque directo clave.', likesRange: [11, 27] },
    { id: 'ic-jug-15', role: 'RIVAL', text: 'Ojalá salga un gran partido para toda la gente que va a {stadium}.', likesRange: [13, 31] },
    { id: 'ic-jug-16', role: 'HINCHADA', text: 'Aplausos para los que compiten serio y cuidan el respeto del torneo.', likesRange: [15, 34] },
    { id: 'ic-jug-17', role: 'MEME', text: 'Los DTs tirándose flores antes del clásico: ¿estamos en el campus o en una gala? 😄', likesRange: [21, 48] },
    { id: 'ic-jug-18', role: 'ESTUDIANTE', text: 'Con este nivel de compromiso, {sigla} va a dar que hablar seguro.', likesRange: [14, 33] },
  ],
};

// ---------------------------------------------------------------------------
// 3. CONTEXTUAL DT REPLY TONES (11 tones × 8–10 phrases each = 96 phrases!)
// ---------------------------------------------------------------------------

interface ToneConfig {
  label: string;
  hint: string;
  accent: FeedToneOption['accent'];
  fanDelta: number;
  moraleDelta: number;
  repDelta: number;
  rivalHeatDelta: number;
  templates: TemplateEntry[];
}

export const DT_REPLY_TONE_CATALOG: Record<FeedReplyStance, ToneConfig> = {
  thank: {
    label: 'Agradecer a la hinchada',
    hint: '+3 Hinchada · +1 Moral',
    accent: 'emerald',
    fanDelta: 3,
    moraleDelta: 1,
    repDelta: 0,
    rivalHeatDelta: 0,
    templates: [
      { id: 'rep-thk-1', text: '¡Gracias por el aguante constante a {fanClub}! Seguimos trabajando paso a paso por {sigla}.' },
      { id: 'rep-thk-2', text: 'Lo que hace la gente en {stadium} no tiene precio. Este esfuerzo es para toda la carrera 💪' },
      { id: 'rep-thk-3', text: 'Se siente el cariño en cada entrenamiento. Vamos juntos en este {seasonYear}, ¡aguante {club}!' },
      { id: 'rep-thk-4', text: 'Gracias de corazón por llenar la reja llueva o truene. El equipo lo nota dentro de la cancha.' },
      { id: 'rep-thk-5', text: 'Sin {fanClub} nada de esto tendría la misma magia. Prometemos entrega total cada fecha.' },
      { id: 'rep-thk-6', text: 'Qué orgullo representar estos colores junto a una hinchada tan fiel. ¡Nos vemos en el próximo partido!' },
      { id: 'rep-thk-7', text: 'Valoramos cada mensaje de apoyo en redes y en los pasillos. ¡A seguir empujando juntos!' },
      { id: 'rep-thk-8', text: 'Gracias por estar siempre. Cuando {club} entra a jugar, jugamos todos los de la facultad.' },
      { id: 'rep-thk-9', text: 'Muchas gracias por las buenas palabras. Seguimos con humildad y mucho trabajo en {stadium}.' },
      { id: 'rep-thk-10', text: 'Agradecemos el reconocimiento de corazón. Es un impulso enorme para seguir creciendo en {division}.' },
      { id: 'rep-thk-11', text: 'Qué gesto tan noble. En {sigla} valoramos muchísimo el respeto que nos llega desde afuera.' },
      { id: 'rep-thk-12', text: 'Gracias por destacar el esfuerzo del grupo. Nada de esto sería posible sin toda esta comunidad.' },
    ],
  },
  back_squad: {
    label: 'Respaldar al plantel',
    hint: '+2 Moral · +1 Hinchada',
    accent: 'indigo',
    fanDelta: 1,
    moraleDelta: 2,
    repDelta: 0,
    rivalHeatDelta: 0,
    templates: [
      { id: 'rep-bck-1', text: 'Orgulloso del compromiso de este plantel dentro y fuera de la cancha. ¡Vamos {sigla}! 👏' },
      { id: 'rep-bck-2', text: 'Conozco cómo entrena este grupo todos los días. Confianza ciega en cada uno de los que defienden {club}.' },
      { id: 'rep-bck-3', text: 'Las críticas pasan, el trabajo queda. Este camarín está más unido que nunca en {division}.' },
      { id: 'rep-bck-4', text: 'Acá no se señala a nadie: ganamos todos y corregimos todos. Sigo a muerte con mis jugadores.' },
      { id: 'rep-bck-5', text: 'Tenemos hambre, disciplina y una idea clara ({playStyle}). Paso a paso vamos a dar que hablar.' },
      { id: 'rep-bck-6', text: 'Cuando el grupo cree en la idea, los resultados terminan llegando. Gran semana del plantel.' },
      { id: 'rep-bck-7', text: 'De la banca al titular, todos empujan para el mismo lado. Ese es el sello real de {sigla}.' },
      { id: 'rep-bck-8', text: 'Agradecido de dirigir a deportistas y estudiantes con tanto compromiso. ¡Seguimos firmes!' },
      { id: 'rep-bck-9', text: 'Todo el mérito es de los jugadores y de los cabros que empujan desde la Cantera cada semana.' },
      { id: 'rep-bck-10', text: 'Cuando un rival nos elogia, es reflejo del trabajo silencioso de todo este vestuario.' },
      { id: 'rep-bck-11', text: 'Respaldo absoluto a cada compañero, juegue cinco minutos o el partido entero.' },
    ],
  },
  banter: {
    label: 'Picardía en redes',
    hint: '+3 Hinchada · +1 Rep · Calor',
    accent: 'amber',
    fanDelta: 3,
    moraleDelta: 1,
    repDelta: 1,
    rivalHeatDelta: 15,
    templates: [
      { id: 'rep-bnt-1', text: 'Mucho micrófono por acá... En el pasto de {stadium} la pelota no miente. Nos vemos allá 🔥' },
      { id: 'rep-bnt-2', text: 'Buen titular para juntar likes, pero los puntos se reparten el día del partido 😉' },
      { id: 'rep-bnt-3', text: 'Si nos van a seguir mirando tanto, al menos traigan paraguas y asiento en {stadium} 👀' },
      { id: 'rep-bnt-4', text: 'Guardemos el hilo que después la tabla de {division} suele acomodar los discursos.' },
      { id: 'rep-bnt-5', text: 'Me encanta el folclore del campus. Nosotros respondemos con fútbol y presión alta.' },
      { id: 'rep-bnt-6', text: '¿Ya empezaron las excusas? Mejor entrenen la marca que {sigla} llega con ganas 🔥' },
      { id: 'rep-bnt-7', text: 'Que sigan hablando de {club}, señal de que algo estamos haciendo bien esta temporada.' },
      { id: 'rep-bnt-8', text: 'Tomen nota tranquilos, el próximo duelo va a estar entretenido para la galería.' },
      { id: 'rep-bnt-9', text: 'Se agradece la publicidad gratis para la previa en {stadium} 😉' },
      { id: 'rep-bnt-10', text: 'Menos teoría en redes y más piernas para aguantar el ritmo de {sigla} en el segundo tiempo.' },
      { id: 'rep-bnt-11', text: 'Si nos estudian tanto en video, ojalá hayan anotado también las rotaciones nuevas 🔥' },
    ],
  },
  deny_rumor: {
    label: 'Desmentir el rumor',
    hint: '+3 Moral · +1 Hinchada',
    accent: 'sky',
    fanDelta: 1,
    moraleDelta: 3,
    repDelta: 0,
    rivalHeatDelta: 0,
    templates: [
      { id: 'rep-dny-1', text: 'Puro humo de pasillo: {player} sigue siendo pieza clave de nuestro proyecto en {sigla}.' },
      { id: 'rep-dny-2', text: 'Desmiento tajantemente esa versión. No hay ninguna conversación abierta por jugadores del plantel.' },
      { id: 'rep-dny-3', text: 'Cero drama: hablamos todos los días en el camarín y la prioridad de {club} es el próximo partido.' },
      { id: 'rep-dny-4', text: 'Buen intento de agenda, pero en {sigla} no vendemos titulares baratos. El grupo sigue intacto.' },
      { id: 'rep-dny-5', text: 'A la gente de {fanClub}: tranquilidad. Nuestros referentes están comprometidos al 100% con el club.' },
      { id: 'rep-dny-6', text: 'No sé de dónde salió ese rumor, pero {player} está feliz entrenando con nosotros esta semana.' },
      { id: 'rep-dny-7', text: 'Mientras nosotros nos enfocamos en {playStyle}, afuera inventan novelas. Siguiente tema.' },
      { id: 'rep-dny-8', text: 'Falso de principio a fin. Nuestro foco está en la tabla de {division}, no en especulaciones.' },
      { id: 'rep-dny-9', text: 'Hoy {player} entrenó con la misma entrega de siempre. No hay nada que aclarar.' },
      { id: 'rep-dny-10', text: 'Cero movimientos cerrados ni en carpeta. La cabeza está puesta en el fin de semana.' },
      { id: 'rep-dny-11', text: 'Desmiento la versión con respeto. Si hay novedades oficiales, las comunicará el club.' },
    ],
  },
  open_door: {
    label: 'Abrir la puerta',
    hint: '+1 Rep · -1 Moral · +Hinchada',
    accent: 'amber',
    fanDelta: 1,
    moraleDelta: -1,
    repDelta: 1,
    rivalHeatDelta: 6,
    templates: [
      { id: 'rep-opn-1', text: 'En el mercado nadie es intransferible si llega una propuesta justa que le sirva al club y al jugador.' },
      { id: 'rep-opn-2', text: 'Si hay clubes mirando nuestro plantel es porque trabajamos bien. Todo se evalúa con la directiva.' },
      { id: 'rep-opn-3', text: 'Las puertas de {club} están siempre abiertas para conversar con respeto y seriedad.' },
      { id: 'rep-opn-4', text: 'Siempre queremos lo mejor para el crecimiento deportivo. Si existe una oferta real, la revisaremos.' },
      { id: 'rep-opn-5', text: 'El fútbol universitario es dinámico: estamos atentos tanto a salidas como a oportunidades para mejorar.' },
      { id: 'rep-opn-6', text: 'No cierro ninguna puerta en época de movimiento, pero el listón de {sigla} es alto.' },
      { id: 'rep-opn-7', text: 'Si alguien quiere llevarse talento de {club}, tendrá que sentarse a negociar en serio.' },
      { id: 'rep-opn-8', text: 'Escuchamos todo lo que aporte al futuro financiero y deportivo de la carrera.' },
      { id: 'rep-opn-9', text: 'Siempre tenemos la puerta abierta para dialogar con clubes serios de {division}.' },
      { id: 'rep-opn-10', text: 'También nos interesa potenciar el Filial B, así que evaluamos cada alternativa con calma.' },
      { id: 'rep-opn-11', text: 'Nada está cerrado en época de mercado, pero primero protegemos el equilibrio deportivo.' },
    ],
  },
  play_along: {
    label: 'Seguir el meme',
    hint: '+4 Hinchada · +1 Moral',
    accent: 'emerald',
    fanDelta: 4,
    moraleDelta: 1,
    repDelta: 0,
    rivalHeatDelta: 0,
    templates: [
      { id: 'rep-mem-1', text: 'Confirmo la parte de priorizar la pizarra sobre los apuntes... pero no le digan a mi profe 😂' },
      { id: 'rep-mem-2', text: 'Me descubrieron: el verdadero parcial difícil es armar el once titular del finde 😅' },
      { id: 'rep-mem-3', text: 'Aprobado por el cuerpo técnico de {sigla}. Eso sí, el que llegue tarde paga el té del casino.' },
      { id: 'rep-mem-4', text: '10/10 el meme, pero igual los quiero corriendo a todos el próximo partido 😂💪' },
      { id: 'rep-mem-5', text: 'Si el partido lo jugamos con la misma creatividad que esta cuenta, salimos campeones invictos.' },
      { id: 'rep-mem-6', text: 'Prometo que en el camarín ya estamos haciendo el sticker de esto para el grupo de WhatsApp.' },
      { id: 'rep-mem-7', text: 'Qué buen ambiente tiene este campus. Salud por {fanClub} y por un buen humor entre fechas.' },
      { id: 'rep-mem-8', text: 'Acepto el reto del meme: si ganamos la próxima fecha, prometo foto épica en {stadium} 🤣' },
      { id: 'rep-mem-9', text: 'Me reí fuerte en pleno vestuario. Que nunca falte el ingenio en esta comunidad.' },
      { id: 'rep-mem-10', text: 'Cuando el arquero sale jugando así, yo también sudo frío desde la línea 😂' },
      { id: 'rep-mem-11', text: 'Ojalá pongan la misma precisión para estudiar que para editar estos memes jaja.' },
    ],
  },
  defend_player: {
    label: 'Blindar al jugador',
    hint: '+4 Moral · +1 Hinchada',
    accent: 'indigo',
    fanDelta: 1,
    moraleDelta: 4,
    repDelta: 0,
    rivalHeatDelta: 0,
    templates: [
      { id: 'rep-def-1', text: 'Dejen tranquilo a {player}. Dentro de la cancha responde con creces y tiene mi total respaldo.' },
      { id: 'rep-def-2', text: 'Es fácil opinar desde afuera con un video cortado. Yo valoro la entrega diaria de {player}.' },
      { id: 'rep-def-3', text: 'Acá no se toca a ninguno de los nuestros. {player} es fundamental para este grupo.' },
      { id: 'rep-def-4', text: 'Los errores y roces son parte del deporte. Si alguien quiere discutir algo, que hable conmigo.' },
      { id: 'rep-def-5', text: 'Todo mi apoyo para {player}. Sabemos la clase de futbolista y compañero que es en {sigla}.' },
      { id: 'rep-def-6', text: 'No vamos a permitir que una jugada aislada tape el enorme semestre que viene haciendo.' },
      { id: 'rep-def-7', text: 'Que sigan las dudas afuera; adentro {player} tiene el puesto respaldado por trabajo y actitud.' },
      { id: 'rep-def-8', text: 'Blindado por el cuerpo técnico y por el camarín. A seguir demostrando en {stadium}.' },
      { id: 'rep-def-9', text: 'Conozco el esfuerzo que hace {player} para compatibilizar estudio y cancha. Mi apoyo es total.' },
      { id: 'rep-def-10', text: 'Cuando toca defender a un compañero, este cuerpo técnico siempre va al frente.' },
      { id: 'rep-def-11', text: 'No juzgamos por una acción aislada; {player} aporta muchísimo más de lo que muestra un clip.' },
    ],
  },
  self_critique: {
    label: 'Autocrítica serena',
    hint: '+2 Hinchada · +1 Moral · +1 Rep',
    accent: 'sky',
    fanDelta: 2,
    moraleDelta: 1,
    repDelta: 1,
    rivalHeatDelta: 0,
    templates: [
      { id: 'rep-slf-1', text: 'Acepto la crítica con humildad: tenemos cosas por corregir y la responsabilidad parte por mí.' },
      { id: 'rep-slf-2', text: 'No nos escondemos cuando toca ajustar detalles. Ya estamos trabajando la pizarra para mejorar.' },
      { id: 'rep-slf-3', text: 'Siempre se puede jugar mejor. Agradezco el análisis y vamos a dar la respuesta en el próximo cruce.' },
      { id: 'rep-slf-4', text: 'Sabemos que en {division} no alcanza con intenciones. Nos toca pulir definición y concentración.' },
      { id: 'rep-slf-5', text: 'Me hago cargo de lo táctico. Este cuerpo técnico escucha, estudia y corrige cada semana.' },
      { id: 'rep-slf-6', text: 'Buen punto para reflexionar. La meta de {club} es crecer fecha a fecha sin excusas.' },
      { id: 'rep-slf-7', text: 'Los detalles defensivos nos enseñaron la lección. Volveremos más sólidos en {stadium}.' },
      { id: 'rep-slf-8', text: 'Autocrítica total en el camarín y enfoque limpio para lo que viene. Seguimos creciendo.' },
      { id: 'rep-slf-9', text: 'Estamos puliendo las coberturas y el juego vertical para ser más consistentes.' },
      { id: 'rep-slf-10', text: 'Tiene sentido la observación. Escuchamos y ajustamos desde la práctica de esta semana.' },
      { id: 'rep-slf-11', text: 'Reconocer dónde fallamos es el primer paso para dar un salto de calidad en {division}.' },
    ],
  },
  play_down: {
    label: 'Bajar el perfil',
    hint: '+2 Moral · Estabilidad',
    accent: 'sky',
    fanDelta: 0,
    moraleDelta: 2,
    repDelta: 0,
    rivalHeatDelta: -4,
    templates: [
      { id: 'rep-pld-1', text: 'Cabeza fría. Nosotros solo pensamos en entrenar bien mañana y respetar a cada rival.' },
      { id: 'rep-pld-2', text: 'No nos enganchamos en el ruido de redes. Lo único que importa son los 40 minutos en {stadium}.' },
      { id: 'rep-pld-3', text: 'Tranquilidad y perfil bajo. En {club} preferimos hablar cuando termina el campeonato.' },
      { id: 'rep-pld-4', text: 'Sin dramatizar ni exagerar. Paso a paso, cuidando el vestuario y el estudio de los muchachos.' },
      { id: 'rep-pld-5', text: 'Son temas externos que no suman puntos. Nuestro foco sigue intacto en la práctica.' },
      { id: 'rep-pld-6', text: 'Gracias por la consulta, pero hoy solo tenemos la cabeza en recuperar piernas y afinar la idea.' },
      { id: 'rep-pld-7', text: 'El ruido pasa rápido; el orden táctico es lo que sostiene un proceso en {division}.' },
      { id: 'rep-pld-8', text: 'Mente serena y pies en la tierra. Que el trabajo silencioso haga la diferencia.' },
      { id: 'rep-pld-9', text: 'Agradecemos la atención, pero en {sigla} vamos partido a partido sin creernos más que nadie.' },
      { id: 'rep-pld-10', text: 'Falta mucho semestre todavía. Conservar la calma es clave para llegar firmes al cierre.' },
      { id: 'rep-pld-11', text: 'Sin sobresaltos ni euforia anticipada: lo mejor se demuestra corriendo en la cancha.' },
    ],
  },
  respectful: {
    label: 'Responder con respeto',
    hint: '+2 Hinchada · +1 Rep',
    accent: 'emerald',
    fanDelta: 2,
    moraleDelta: 1,
    repDelta: 1,
    rivalHeatDelta: -5,
    templates: [
      { id: 'rep-rsp-1', text: 'Agradezco las palabras y el respeto. {rival} es un rival durísimo y siempre saca nuestra mejor versión.' },
      { id: 'rep-rsp-2', text: 'Admiración mutua entre cuerpos técnicos del campus. Será un gusto medirnos lealmente en cancha.' },
      { id: 'rep-rsp-3', text: 'El fútbol universitario gana cuando competimos con nivel y respeto. Éxito en el resto del torneo.' },
      { id: 'rep-rsp-4', text: 'Gran trabajo el que vienen haciendo en {rivalSigla}. Ojalá salga un partidazo limpio para toda la hinchada.' },
      { id: 'rep-rsp-5', text: 'Se valora el fair play dentro y fuera de la cancha. Un saludo respetuoso a todo su plantel.' },
      { id: 'rep-rsp-6', text: 'Enfrentar a equipos bien trabajados como {rival} obliga a prepararnos al máximo. Será una linda prueba.' },
      { id: 'rep-rsp-7', text: 'Que el respeto y la competencia sana sean siempre el ejemplo en {division}. ¡Nos vemos en el campo!' },
      { id: 'rep-rsp-8', text: 'Recibimos el saludo con humildad. A dar un buen espectáculo para quienes llenan la tribuna.' },
      { id: 'rep-rsp-9', text: 'Muchas gracias, {rivalDt}. Admiramos igual la seriedad y el juego que construyen en {rival}.' },
      { id: 'rep-rsp-10', text: 'Palabras así enaltecen nuestro torneo universitario. Un abrazo respetuoso para todo {rivalSigla}.' },
      { id: 'rep-rsp-11', text: 'El respeto es mutuo. Cuando se enfrentan dos proyectos trabajados, siempre gana el fútbol.' },
      { id: 'rep-rsp-12', text: 'Se agradece de corazón la caballerosidad. Mucho éxito en la temporada, salvo cuando toque cruzarnos con humildad en cancha.' },
      { id: 'rep-rsp-13', text: 'Totalmente recíproco el aprecio hacia el plantel y la hinchada de {rival}. Que sea una gran campaña para ambos.' },
    ],
  },
  challenge_rival: {
    label: 'Desafiar al rival',
    hint: '+4 Hinchada · +3 Moral · +Rivalidad',
    accent: 'rose',
    fanDelta: 4,
    moraleDelta: 3,
    repDelta: 1,
    rivalHeatDelta: 18,
    templates: [
      { id: 'rep-chl-1', text: 'Anotado el recado de {rivalSigla}. Cuando toque cruzar en {stadium} veremos quién sostiene el ritmo 🔥' },
      { id: 'rep-chl-2', text: 'Si creen que saben frenar a {sigla}, los espero con la pizarra lista y la pelota rodando.' },
      { id: 'rep-chl-3', text: 'Me gustan los desafíos frente a frente. En {club} no nos achicamos ante ningún nombre.' },
      { id: 'rep-chl-4', text: 'Que {rivalDt} prepare bien el retroceso porque nuestra gente nos va a empujar desde el minuto uno.' },
      { id: 'rep-chl-5', text: 'Aceptamos el guante. Menos pizarra de entrevista y más fútbol real en el choque entre ambos.' },
      { id: 'rep-chl-6', text: 'Buena charla previa. Igual acuérdense de cuidar el marcador cuando {sigla} apriete arriba.' },
      { id: 'rep-chl-7', text: 'Estos son los partidos que le dan sabor al torneo. Vamos a salir a buscar los tres puntos sin dudas.' },
      { id: 'rep-chl-8', text: 'Que quede guardado este comentario. Nos vemos en la cancha para definir quién manda en {division}.' },
      { id: 'rep-chl-9', text: 'Bienvenido el desafío. Nosotros preparamos la presión alta y las transiciones para ir al frente.' },
      { id: 'rep-chl-10', text: 'A hablar con goles y carácter cuando suene el silbato en {stadium}.' },
      { id: 'rep-chl-11', text: 'Si nos quieren frenar, van a tener que correr los 40 minutos sin descanso.' },
    ],
  },
};

// ---------------------------------------------------------------------------
// 4. FOLLOW-UP COUNTER-REPLIES (triggered right after the DT comments!)
// ---------------------------------------------------------------------------

interface FollowUpRule {
  role: DtNewsAuthorRole;
  useRivalDt?: boolean;
  useOwnPlayer?: boolean;
  useJournalist?: boolean;
  useFanClub?: boolean;
  templates: TemplateEntry[];
}

const FOLLOW_UP_RULES_BY_STANCE: Record<FeedReplyStance, FollowUpRule[]> = {
  thank: [
    {
      role: 'HINCHADA',
      useFanClub: true,
      templates: [
        { id: 'fu-thk-1', text: '¡Eso profe! Con usted hasta el final de semestre 🙌🔥' },
        { id: 'fu-thk-2', text: 'El próximo partido llenamos la reja el doble, palabra de {fanClub}.' },
        { id: 'fu-thk-3', text: 'Qué bueno tener un DT que siente la camiseta igual que nosotros.' },
        { id: 'fu-thk-4', text: 'A preparar las banderas entonces, {sigla} no camina solo.' },
      ],
    },
    {
      role: 'ESTUDIANTE',
      templates: [
        { id: 'fu-thk-5', text: 'Así da gusto seguir la campaña de {club} este año.' },
        { id: 'fu-thk-6', text: 'El mejor ambiente del campus sin discusión alguna.' },
        { id: 'fu-thk-7', text: 'Ahí estaremos con el termo y el aguante firme desde la previa.' },
        { id: 'fu-thk-8', text: 'Un cuerpo técnico cercano siempre marca diferencia en la galería.' },
        { id: 'fu-thk-9', text: 'Humildad y cercanía total. ¡Vamos {sigla}!' },
      ],
    },
  ],
  back_squad: [
    {
      role: 'JUGADOR',
      useOwnPlayer: true,
      templates: [
        { id: 'fu-bck-1', text: '¡Siempre con usted profe! El grupo se deja todo en la cancha 💪' },
        { id: 'fu-bck-2', text: 'Se siente ese respaldo en el camarín, vamos con todo por {sigla}.' },
        { id: 'fu-bck-3', text: 'Gracias por la confianza míster, a responder entrenando al 200%.' },
        { id: 'fu-bck-4', text: 'Unidos de principio a fin. ¡Vamos {club}!' },
      ],
    },
    {
      role: 'HINCHADA',
      useFanClub: true,
      templates: [
        { id: 'fu-bck-5', text: 'Un vestuario respaldado siempre rinde más. Vamos muchachos.' },
        { id: 'fu-bck-6', text: 'Me encanta ese liderazgo, banco a muerte al equipo.' },
        { id: 'fu-bck-7', text: 'Con esa unión no hay racha mala que dure mucho.' },
        { id: 'fu-bck-8', text: '¡Grande profe y grande todo el plantel de {club}!' },
      ],
    },
  ],
  banter: [
    {
      role: 'DT_RIVAL',
      useRivalDt: true,
      templates: [
        { id: 'fu-bnt-1', text: 'Guardado este comentario, {manager}. Nos vemos en la cancha con {rivalSigla} 👀🔥' },
        { id: 'fu-bnt-2', text: 'Buena frase para redes, pero acá hablamos cuando pite el árbitro.' },
        { id: 'fu-bnt-3', text: 'Veremos si mantienen la misma sonrisa en los últimos diez minutos del partido.' },
        { id: 'fu-bnt-4', text: 'Con nosotros en {rivalSigla} no les va a alcanzar solo con declaraciones.' },
      ],
    },
    {
      role: 'MEME',
      templates: [
        { id: 'fu-bnt-5', text: 'Alguien traiga cabritas que se puso buenísimo este hilo 🍿' },
        { id: 'fu-bnt-6', text: 'Ya tenemos material para memes toda la semana 😂' },
        { id: 'fu-bnt-7', text: 'El DT despertó en modo villano, me encanta este torneo.' },
      ],
    },
  ],
  deny_rumor: [
    {
      role: 'INSIDER',
      useJournalist: true,
      templates: [
        { id: 'fu-dny-1', text: 'Desmentido oficial del DT de {sigla}. Seguiremos monitoreando si llega algo formal.' },
        { id: 'fu-dny-2', text: 'Por ahora se enfría la pista, pero en este mercado nunca hay que decir nunca.' },
        { id: 'fu-dny-3', text: 'Tomamos nota del cierre de filas de {manager}. Carpeta en pausa.' },
      ],
    },
    {
      role: 'JUGADOR',
      useOwnPlayer: true,
      templates: [
        { id: 'fu-dny-4', text: 'Tal cual profe, la cabeza puesta 100% en {sigla} y en lo que viene 🙌' },
        { id: 'fu-dny-5', text: 'Aclarado el tema. A entrenar fuerte y dejar el ruido afuera.' },
      ],
    },
  ],
  open_door: [
    {
      role: 'INSIDER',
      useJournalist: true,
      templates: [
        { id: 'fu-opn-1', text: '¡Alerta en el mercado! El DT de {sigla} no cierra la puerta a escuchar propuestas.' },
        { id: 'fu-opn-2', text: 'Esta frase ya encendió los teléfonos de varios clubes de {division}.' },
        { id: 'fu-opn-3', text: 'Se viene una ventana movida si llegan ofertas formales en los próximos días.' },
      ],
    },
    {
      role: 'HINCHADA',
      useFanClub: true,
      templates: [
        { id: 'fu-opn-4', text: 'Si sale alguien que sea solo por una oferta gigante y con reemplazo listo...' },
        { id: 'fu-opn-5', text: 'Ojo profe, no nos desarme el plantel a mitad de semestre.' },
      ],
    },
  ],
  play_along: [
    {
      role: 'MEME',
      templates: [
        { id: 'fu-mem-1', text: 'No puede ser, nos respondió el propio DT. Ídolo absoluto del campus 🏆' },
        { id: 'fu-mem-2', text: 'Pantallazo directo al salón de la fama de @memeros.ufro 🤣' },
        { id: 'fu-mem-3', text: 'El mejor técnico y ahora también community manager oficial.' },
        { id: 'fu-mem-4', text: 'Ahora sí no podemos perder el próximo partido, hay mística.' },
      ],
    },
    {
      role: 'ESTUDIANTE',
      templates: [
        { id: 'fu-mem-5', text: 'Necesitamos más DTs con este sentido del humor en {division} 😂' },
        { id: 'fu-mem-6', text: 'Me caía bien {sigla}, ahora soy fan oficial.' },
        { id: 'fu-mem-7', text: 'El profe entendió completamente el espíritu del campus.' },
        { id: 'fu-mem-8', text: 'Top 3 mejores respuestas de DT en la historia del torneo.' },
      ],
    },
  ],
  defend_player: [
    {
      role: 'JUGADOR',
      useOwnPlayer: true,
      templates: [
        { id: 'fu-def-1', text: 'Gracias míster por salir a bancarme. El finde me mato corriendo por esta camiseta 💪' },
        { id: 'fu-def-2', text: 'Tener un DT así te hace jugar con otra confianza. ¡Vamos {sigla}!' },
        { id: 'fu-def-3', text: 'No voy a fallar. Toda la gratitud al cuerpo técnico y al grupo.' },
      ],
    },
    {
      role: 'HINCHADA',
      useFanClub: true,
      templates: [
        { id: 'fu-def-4', text: 'Así se defiende a los nuestros. ¡Grande {manager}!' },
        { id: 'fu-def-5', text: 'Todo {fanClub} respalda al plantel contra las críticas de afuera.' },
      ],
    },
  ],
  self_critique: [
    {
      role: 'DEBATE',
      useJournalist: true,
      templates: [
        { id: 'fu-slf-1', text: 'Valorable madurez del cuerpo técnico de {sigla}: la autocrítica suele traer saltos de nivel.' },
        { id: 'fu-slf-2', text: 'Interesante postura de {manager}. Veremos los ajustes tácticos en la próxima fecha.' },
      ],
    },
    {
      role: 'ESTUDIANTE',
      templates: [
        { id: 'fu-slf-3', text: 'Bien dicho profe, así es como se crece fecha a fecha 👏' },
        { id: 'fu-slf-4', text: 'Cuando hay humildad los resultados terminan llegando. Vamos {sigla}.' },
        { id: 'fu-slf-5', text: 'Me gusta cuando no se buscan excusas y se trabaja el doble.' },
        { id: 'fu-slf-6', text: 'Se nota que el cuerpo técnico estudia cada detalle táctico.' },
      ],
    },
  ],
  play_down: [
    {
      role: 'PRENSA',
      useJournalist: true,
      templates: [
        { id: 'fu-pld-1', text: 'Perfil bajo y cabeza fría en {club}. No quieren distracciones innecesarias.' },
        { id: 'fu-pld-2', text: '{manager} baja las revoluciones y enfoca todo al trabajo semanal.' },
      ],
    },
    {
      role: 'ESTUDIANTE',
      templates: [
        { id: 'fu-pld-3', text: 'Prudencia total. Mejor guardar energías para los 40 minutos reales.' },
        { id: 'fu-pld-4', text: 'Cero humo y puro foco. Así me gusta que se maneje {club}.' },
        { id: 'fu-pld-5', text: 'Perfil bajo afuera y hambre adentro de la cancha.' },
      ],
    },
  ],
  respectful: [
    {
      role: 'DT_RIVAL',
      useRivalDt: true,
      templates: [
        { id: 'fu-rsp-1', text: 'Un abrazo colegiado, {manager}. Que gane el que juegue mejor fútbol en cancha.' },
        { id: 'fu-rsp-2', text: 'Respeto recíproco desde {rivalSigla}. Nos vemos para brindar un lindo partido.' },
        { id: 'fu-rsp-3', text: 'Da gusto competir con técnicos que cuidan el fair play del torneo.' },
        { id: 'fu-rsp-5', text: 'Qué bueno leer esto entre colegas. ¡Éxito en todo lo que viene, {manager}!' },
        { id: 'fu-rsp-6', text: 'Ojalá ambos planteles lleguen al cien por ciento para un gran espectáculo.' },
      ],
    },
    {
      role: 'PRENSA',
      useJournalist: true,
      templates: [
        { id: 'fu-rsp-4', text: 'Clima de respeto total entre ambos banquillos antes del choque.' },
        { id: 'fu-rsp-7', text: 'Señorial intercambio entre DTs: gran ejemplo para toda la {division}.' },
        { id: 'fu-rsp-8', text: 'Ambos cuerpos técnicos elevan la vara con respeto y competencia leal.' },
      ],
    },
  ],
  challenge_rival: [
    {
      role: 'DT_RIVAL',
      useRivalDt: true,
      templates: [
        { id: 'fu-chl-1', text: 'Trato hecho, {manager}. Ahí nos vemos con {rivalSigla} y sin excusas después 🔥' },
        { id: 'fu-chl-2', text: 'Me encanta cuando se juegan las previas así. Preparen bien la defensa.' },
        { id: 'fu-chl-3', text: 'Acá no nos guardamos nada. La cancha va a dar su veredicto muy pronto.' },
      ],
    },
    {
      role: 'MEME',
      templates: [
        { id: 'fu-chl-4', text: '¡Se picó mal esto! Denle el premio a la previa del año 🍿🔥' },
        { id: 'fu-chl-5', text: 'Ya necesito que sea día de partido después de leer este cruce.' },
      ],
    },
    {
      role: 'HINCHADA',
      useFanClub: true,
      templates: [
        { id: 'fu-chl-6', text: '¡Con personalidad profe! {fanClub} va a hacer sentir la localía 💪' },
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// 5. CLASSIFICATION & CONTEXTUAL TONE SELECTION
// ---------------------------------------------------------------------------

export function inferPostArchetype(post: DtNewsPost): DtNewsArchetype {
  if (post.archetype) return post.archetype;
  const tag = (post.tag ?? '').toUpperCase();
  const handle = (post.handle ?? '').toLowerCase();
  const title = (post.title ?? '').toLowerCase();
  if (tag.includes('RUMOR') || tag.includes('MERCADO') || tag.includes('BOMBA') || tag.includes('FICHA') || handle.includes('mercado')) {
    return 'TRANSFER_RUMOR';
  }
  if (tag.includes('POLÉM') || tag.includes('POLEM') || tag.includes('VAR') || tag.includes('CRÍTICA') || tag.includes('TENSIÓN')) {
    return 'CONTROVERSY';
  }
  if (tag.includes('MEME') || tag.includes('HUMOR') || tag.includes('VIRAL') || handle.includes('meme')) {
    return 'CAMPUS_MEME';
  }
  if (tag.includes('CANTERA') || tag.includes('MECH')) {
    return 'YOUTH_ACADEMY';
  }
  if (tag.includes('TOTY') || tag.includes('GALA') || tag.includes('PREMIO')) {
    return 'AWARDS';
  }
  if (post.rivalClubId && (post.rivalDtName || handle.startsWith('@dt.'))) {
    return 'RIVAL_DT';
  }
  if (post.rivalClubId && (title.includes('avisan') || tag.includes('CHICANA') || tag.includes('PICANTE'))) {
    return 'RIVAL_BANTER';
  }
  if (post.relatedPlayerId || tag.includes('VESTUARIO')) {
    return 'PLAYER_VOICE';
  }
  if (post.type === 'COMENTARIO' || tag.includes('TRIBUNA') || tag.includes('CÁBALA')) {
    return 'FAN_CAMPUS';
  }
  if (tag.includes('PREVIA') || tag.includes('CLÁSICO') || tag.includes('CLASICO')) {
    return 'MATCH_PREVIEW';
  }
  return 'OFFICIAL';
}

export function classifyFeedCategory(post: DtNewsPost): DtNewsFeedCategory {
  if (post.feedCategory) return post.feedCategory;
  const archetype = inferPostArchetype(post);
  if (
    archetype === 'TRANSFER_RUMOR' ||
    archetype === 'CONTROVERSY' ||
    archetype === 'MEDIA_DEBATE'
  ) {
    return 'RUMORES';
  }
  if (archetype === 'CAMPUS_MEME' || archetype === 'FAN_CAMPUS') {
    return 'MEMES_HINCHADA';
  }
  if (
    archetype === 'PLAYER_VOICE' ||
    archetype === 'RIVAL_BANTER' ||
    archetype === 'RIVAL_DT'
  ) {
    return 'JUGADORES_DTS';
  }
  if (post.rivalClubId) return 'JUGADORES_DTS';
  if (post.type === 'COMENTARIO') return 'MEMES_HINCHADA';
  return 'RUMORES';
}

function toToneOption(stance: FeedReplyStance, labelOverride?: string, hintOverride?: string): FeedToneOption {
  const cfg = DT_REPLY_TONE_CATALOG[stance];
  return {
    stance,
    label: labelOverride ?? cfg.label,
    hint: hintOverride ?? cfg.hint,
    accent: cfg.accent,
  };
}

export function inferPostSentiment(post: DtNewsPost): DtNewsSentiment {
  if (post.sentiment) return post.sentiment;

  const text = `${post.tag ?? ''} ${post.title ?? ''} ${post.body ?? ''}`.toLowerCase();
  const archetype = inferPostArchetype(post);

  if (
    text.includes('respeta') ||
    text.includes('elogia') ||
    text.includes('felicita') ||
    text.includes('serios del campus') ||
    text.includes('marca la diferencia') ||
    text.includes('ejemplo') ||
    text.includes('fair play') ||
    text.includes('aplaud') ||
    text.includes('reconocimiento') ||
    text.includes('saludo de colega') ||
    text.includes('atmósfera única') ||
    text.includes('identidad real') ||
    text.includes('más entretenido')
  ) {
    return 'PRAISE';
  }

  if (
    text.includes('dardo') ||
    text.includes('avisan') ||
    text.includes('picante') ||
    text.includes('chicana') ||
    text.includes('frenarlo') ||
    text.includes('hablan más de la prensa') ||
    text.includes('desafía') ||
    text.includes('se habla mucho de') ||
    text.includes('anota mi nombre') ||
    text.includes('previa caliente')
  ) {
    return 'PROVOKE';
  }

  if (
    archetype === 'TRANSFER_RUMOR' ||
    text.includes('rumor') ||
    text.includes('sondeo') ||
    text.includes('bomba de mercado') ||
    text.includes('trueque') ||
    text.includes('pre-contrato')
  ) {
    return 'RUMOR';
  }

  if (
    archetype === 'CONTROVERSY' ||
    text.includes('autocrítica') ||
    text.includes('polémica') ||
    text.includes('crítica') ||
    text.includes('encontrón') ||
    text.includes('lupa arbitral') ||
    text.includes('molestia') ||
    text.includes('reclamo') ||
    text.includes('faltó cabeza fría')
  ) {
    return 'CRITIC';
  }

  if (archetype === 'CAMPUS_MEME' || text.includes('meme') || text.includes('humor')) {
    return 'HUMOR';
  }

  if (archetype === 'FAN_CAMPUS' || archetype === 'PLAYER_VOICE') {
    return 'SUPPORT';
  }

  return 'NEUTRAL';
}

export function getReplyToneOptionsForPost(post: DtNewsPost): FeedToneOption[] {
  const archetype = inferPostArchetype(post);
  const sentiment = inferPostSentiment(post);

  // Strict sentiment matching so compliments NEVER trigger hostile challenges or mockery
  if (sentiment === 'PRAISE') {
    const isRivalVoice = archetype === 'RIVAL_DT' || archetype === 'RIVAL_BANTER' || Boolean(post.rivalClubId);
    return isRivalVoice
      ? [
          toToneOption('respectful', 'Responder con respeto', '+2 Hinchada · +1 Rep · Fair play'),
          toToneOption('thank', 'Agradecer el gesto', '+3 Hinchada · +1 Moral'),
          toToneOption('back_squad', 'Dar crédito al plantel', '+2 Moral · +1 Hinchada'),
          toToneOption('play_down', 'Perfil bajo y humildad', '+2 Moral · Estabilidad'),
        ]
      : [
          toToneOption('thank', 'Agradecer el elogio', '+3 Hinchada · +1 Moral'),
          toToneOption('back_squad', 'Dar crédito al plantel', '+2 Moral · +1 Hinchada'),
          toToneOption('respectful', 'Responder con respeto', '+2 Hinchada · +1 Rep'),
          toToneOption('play_down', 'Mantener la humildad', '+2 Moral · Estabilidad'),
        ];
  }

  if (sentiment === 'PROVOKE') {
    return [
      toToneOption('challenge_rival', 'Aceptar el desafío'),
      toToneOption('banter', 'Responder con picardía'),
      toToneOption('respectful', 'Responder con clase'),
      toToneOption('play_down', 'Bajar el perfil'),
    ];
  }

  if (sentiment === 'RUMOR') {
    return [
      toToneOption('deny_rumor'),
      toToneOption('open_door'),
      toToneOption('play_down'),
      toToneOption('back_squad'),
    ];
  }

  if (sentiment === 'CRITIC') {
    if (archetype === 'PLAYER_VOICE') {
      return [
        toToneOption('back_squad'),
        toToneOption('defend_player'),
        toToneOption('self_critique'),
        toToneOption('play_down'),
      ];
    }
    return [
      toToneOption('self_critique'),
      toToneOption('defend_player'),
      toToneOption('play_down'),
      ...(archetype === 'CONTROVERSY' ? [toToneOption('banter', 'Responder con picardía')] : [toToneOption('back_squad')]),
    ];
  }

  if (sentiment === 'HUMOR') {
    return [
      toToneOption('play_along'),
      toToneOption('thank'),
      toToneOption('back_squad'),
    ];
  }

  if (sentiment === 'SUPPORT') {
    if (archetype === 'PLAYER_VOICE') {
      return [
        toToneOption('back_squad'),
        toToneOption('defend_player'),
        toToneOption('thank'),
      ];
    }
    return [
      toToneOption('thank'),
      toToneOption('back_squad'),
      toToneOption('play_along'),
    ];
  }

  // NEUTRAL tactical/analytical debates
  return [
    toToneOption('respectful', 'Aportar con respeto'),
    toToneOption('self_critique'),
    toToneOption('back_squad'),
    toToneOption('play_down'),
  ];
}

// ---------------------------------------------------------------------------
// 6. RESOLVE DT REPLY + CHAINED FOLLOW-UP REACTIONS + EFFECTS
// ---------------------------------------------------------------------------

export interface ResolvedDtReplyResult {
  dtComment: DtNewsComment;
  followUpComments: DtNewsComment[];
  fanDelta: number;
  moraleDelta: number;
  repDelta: number;
  rivalHeatDelta: number;
  effectLabel: string;
  usedReplyTemplateId: string;
  usedCommentTemplateIds: string[];
}

export function resolveDtFeedReply(params: {
  state: DtCareerState;
  post: DtNewsPost;
  userClub: DtClub;
  stance: FeedReplyStance;
  rivalClub?: DtClub;
  rivalDt?: { name: string; handle: string } | null;
}): ResolvedDtReplyResult {
  const { state, post, userClub, stance, rivalClub, rivalDt } = params;
  const cfg = DT_REPLY_TONE_CATALOG[stance] ?? DT_REPLY_TONE_CATALOG.thank;
  const seed = hashSeed(`${post.id}-${stance}-${state.currentDateISO}-${(state.interactionsMeta?.usedReplyTemplateIds ?? []).length}`);
  const forcedPlayer = post.relatedPlayerId
    ? state.players.find((p) => p.id === post.relatedPlayerId)
    : undefined;

  const { ctx, featuredPlayer } = buildContext({
    manager: state.manager,
    userClub,
    allClubs: state.clubs,
    players: state.players,
    matches: state.matches,
    seasonYear: state.seasonYear,
    seed,
    forcedRival: rivalClub,
    forcedPlayer,
  });

  const usedReplyIds = state.interactionsMeta?.usedReplyTemplateIds ?? [];
  const usedCommentIds = state.interactionsMeta?.usedCommentTemplateIds ?? [];

  const chosenReplyTpl = pickNonRepeating(cfg.templates, usedReplyIds, seed);
  const dtHandle = `@dt.${slugifyHandle(state.manager.name.split(' ')[0], 'ufro')}`;
  const dtComment: DtNewsComment = {
    id: `cm-dt-${post.id}-${seed % 9999}`,
    handle: dtHandle,
    text: interpolate(chosenReplyTpl.text, ctx),
    likes: 11 + (seed % 19),
    role: 'DT',
    isDtReply: true,
    templateId: chosenReplyTpl.id,
  };

  // Pick 1-3 coherent follow-up reactions
  const rules = FOLLOW_UP_RULES_BY_STANCE[stance] ?? FOLLOW_UP_RULES_BY_STANCE.thank;
  const followUpComments: DtNewsComment[] = [];
  const addedCommentTplIds: string[] = [];
  const targetFollowUps = stance === 'challenge_rival' || stance === 'banter' ? Math.min(3, rules.length) : Math.min(2, rules.length);

  for (let i = 0; i < targetFollowUps; i++) {
    const rule = rules[i];
    if (!rule) continue;
    // Skip rival DT reaction if post doesn't involve a rival club (preserve existing banter invariant)
    if (rule.useRivalDt && !rivalClub) continue;

    const chosenFollow = pickNonRepeating(
      rule.templates,
      [...usedCommentIds, ...addedCommentTplIds],
      seed + i * 31
    );
    addedCommentTplIds.push(chosenFollow.id);

    let handle = CAMPUS_STUDENT_HANDLES[(seed + i * 7) % CAMPUS_STUDENT_HANDLES.length];
    if (rule.useRivalDt && rivalClub) {
      handle =
        post.archetype === 'RIVAL_DT' && post.handle.startsWith('@dt.')
          ? post.handle
          : rivalDt?.handle && rivalDt.handle.includes('.')
            ? rivalDt.handle
            : `@dt.${slugifyHandle(rivalClub.sigla)}`;
    } else if (rule.useOwnPlayer && featuredPlayer) {
      handle = `@${slugifyHandle(featuredPlayer.name)}.f7`;
    } else if (rule.useJournalist) {
      const jp = JOURNALIST_PERSONAS[(seed + i * 5) % JOURNALIST_PERSONAS.length];
      handle = jp.handle;
    } else if (rule.useFanClub) {
      handle = `@barra.${slugifyHandle(userClub.fanClubName, userClub.sigla)}`;
    } else if (rule.role === 'MEME') {
      const mp = MEME_AND_FAN_PERSONAS[(seed + i * 3) % MEME_AND_FAN_PERSONAS.length];
      handle = mp.handle;
    }

    followUpComments.push({
      id: `cm-fu-${post.id}-${i}-${seed % 9999}`,
      handle,
      text: interpolate(chosenFollow.text, ctx),
      likes: 7 + ((seed + i * 11) % 24),
      role: rule.role,
      isFollowUp: true,
      templateId: chosenFollow.id,
    });
  }

  // Slight rival bonus on banter/challenge when directed at a rival club
  const effectiveFanDelta =
    stance === 'banter' && rivalClub ? Math.min(4, cfg.fanDelta + 1) : cfg.fanDelta;
  const effectiveMoraleDelta =
    stance === 'banter' && rivalClub ? Math.min(4, cfg.moraleDelta + 2) : cfg.moraleDelta;
  const effectiveRivalHeat = rivalClub ? cfg.rivalHeatDelta : 0;

  const parts: string[] = [];
  if (effectiveFanDelta !== 0) {
    parts.push(`${effectiveFanDelta > 0 ? '+' : ''}${effectiveFanDelta} Hinchada`);
  }
  if (effectiveMoraleDelta !== 0) {
    parts.push(`${effectiveMoraleDelta > 0 ? '+' : ''}${effectiveMoraleDelta} Moral`);
  }
  if (cfg.repDelta !== 0) {
    parts.push(`${cfg.repDelta > 0 ? '+' : ''}${cfg.repDelta} Reputación`);
  }
  if (effectiveRivalHeat > 0) {
    parts.push('¡Rivalidad encendida!');
  } else if (effectiveRivalHeat < 0) {
    parts.push('Tensión calmada');
  }

  return {
    dtComment,
    followUpComments,
    fanDelta: effectiveFanDelta,
    moraleDelta: effectiveMoraleDelta,
    repDelta: cfg.repDelta,
    rivalHeatDelta: effectiveRivalHeat,
    effectLabel: parts.join(' · ') || 'Respuesta publicada',
    usedReplyTemplateId: chosenReplyTpl.id,
    usedCommentTemplateIds: addedCommentTplIds,
  };
}

// ---------------------------------------------------------------------------
// 7. POST GENERATORS (Initial Career Feed & Ongoing Calendar Pulse)
// ---------------------------------------------------------------------------

function buildPostFromTemplate(params: {
  template: PostTemplate;
  id: string;
  dateISO: string;
  manager: DtManagerProfile;
  userClub: DtClub;
  allClubs: DtClub[];
  players: DtPlayer[];
  matches: DtCareerState['matches'];
  seasonYear: number;
  usedCommentIds: string[];
  seed: number;
}): { post: DtNewsPost; usedCommentTemplateIds: string[] } {
  const { template, id, dateISO, manager, userClub, allClubs, players, matches, seasonYear, usedCommentIds, seed } = params;
  const { ctx, rivalClub, featuredPlayer } = buildContext({
    manager,
    userClub,
    allClubs,
    players,
    matches,
    seasonYear,
    seed,
  });

  const resolvedHandle =
    typeof template.handle === 'function' ? template.handle(ctx, userClub) : template.handle;
  const resolvedAuthorLabel =
    typeof template.authorLabel === 'function'
      ? template.authorLabel(ctx, userClub)
      : template.authorLabel;

  const likesSpan = template.likesRange[1] - template.likesRange[0];
  const likes = template.likesRange[0] + (seed % Math.max(1, likesSpan));
  const cmSpan = template.commentsBaseRange[1] - template.commentsBaseRange[0];
  const commentsCount = template.commentsBaseRange[0] + (seed % Math.max(1, cmSpan));

  const cmPool = INITIAL_COMMENTS_BY_CATEGORY[template.category];
  const numComments = 2 + (seed % 2); // 2 or 3 rich starting comments per post
  const comments: DtNewsComment[] = [];
  const addedCmIds: string[] = [];

  for (let i = 0; i < numComments; i++) {
    const picked = pickNonRepeating(cmPool, [...usedCommentIds, ...addedCmIds], seed + i * 19);
    addedCmIds.push(picked.id);
    const cmLikeSpan = picked.likesRange[1] - picked.likesRange[0];
    const studentHandle = CAMPUS_STUDENT_HANDLES[(seed + i * 5) % CAMPUS_STUDENT_HANDLES.length];
    let cmHandle = studentHandle;
    if (picked.role === 'HINCHADA') {
      cmHandle = `@barra.${slugifyHandle(userClub.fanClubName, userClub.sigla)}`;
    } else if (picked.role === 'MEME') {
      cmHandle = MEME_AND_FAN_PERSONAS[(seed + i) % MEME_AND_FAN_PERSONAS.length].handle;
    } else if (picked.role === 'PRENSA' || picked.role === 'DEBATE') {
      cmHandle = JOURNALIST_PERSONAS[(seed + i * 2) % JOURNALIST_PERSONAS.length].handle;
    } else if (picked.role === 'RIVAL' && rivalClub) {
      cmHandle = `@hincha.${slugifyHandle(rivalClub.sigla)}`;
    }
    comments.push({
      id: `cm-init-${id}-${i}`,
      handle: cmHandle,
      text: interpolate(picked.text, ctx),
      likes: picked.likesRange[0] + ((seed + i * 7) % Math.max(1, cmLikeSpan)),
      role: picked.role,
      templateId: picked.id,
    });
  }

  const post: DtNewsPost = {
    id,
    type: template.type,
    handle: resolvedHandle,
    authorLabel: resolvedAuthorLabel,
    title: interpolate(template.title, ctx),
    body: interpolate(template.body, ctx),
    dateISO,
    likes,
    commentsCount: Math.max(commentsCount, comments.length),
    tag: template.tag,
    archetype: template.archetype,
    sentiment: template.sentiment,
    authorRole: template.authorRole,
    feedCategory: template.category,
    templateId: template.id,
    relatedPlayerId: template.usesPlayer ? featuredPlayer?.id : undefined,
    rivalClubId: template.usesRival ? rivalClub?.id : undefined,
    rivalDtName:
      template.archetype === 'RIVAL_DT' && rivalClub ? ctx.rivalDt : undefined,
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      ...(template.includeRivalVisual && rivalClub
        ? {
            rivalSigla: rivalClub.sigla,
            rivalEscudo: rivalClub.escudo,
          }
        : {}),
      ...(template.statHighlight
        ? { statHighlight: interpolate(template.statHighlight, ctx) }
        : {}),
    },
    comments,
  };

  return { post, usedCommentTemplateIds: addedCmIds };
}

/**
 * Generates a balanced starter batch of rich social posts covering all 3 user-chosen
 * categories (rumors/controversies, campus memes/fans, players/rivals/other DTs) so the
 * Central feed immediately feels vibrant from Day 1.
 */
export function buildInitialRichCampusPosts(params: {
  manager: DtManagerProfile;
  userClub: DtClub;
  allClubs: DtClub[];
  players: DtPlayer[];
  startDateISO: string;
  seasonYear: number;
}): DtNewsPost[] {
  const { manager, userClub, allClubs, players, startDateISO, seasonYear } = params;
  const categories: DtNewsFeedCategory[] = ['RUMORES', 'MEMES_HINCHADA', 'JUGADORES_DTS'];
  const usedNewsIds: string[] = [];
  const usedCommentIds: string[] = [];
  const result: DtNewsPost[] = [];
  const baseSeed = hashSeed(`${userClub.id}-${manager.name}-${startDateISO}`);

  // 2 posts per category = 6 varied starter posts
  for (let round = 0; round < 2; round++) {
    for (let cIdx = 0; cIdx < categories.length; cIdx++) {
      const cat = categories[cIdx];
      const pool = SOCIAL_POST_TEMPLATES.filter((t) => t.category === cat);
      const picked = pickNonRepeating(pool, usedNewsIds, baseSeed + round * 53 + cIdx * 17);
      usedNewsIds.push(picked.id);
      const { post, usedCommentTemplateIds } = buildPostFromTemplate({
        template: picked,
        id: `news-social-init-${cat.toLowerCase()}-${round}-${startDateISO}`,
        dateISO: startDateISO,
        manager,
        userClub,
        allClubs,
        players,
        matches: [],
        seasonYear,
        usedCommentIds,
        seed: baseSeed + round * 97 + cIdx * 29,
      });
      usedCommentIds.push(...usedCommentTemplateIds);
      result.push(post);
    }
  }

  return result;
}

/**
 * Generates fresh non-repeating campus social posts during calendar progression,
 * balancing across journalists/rumors/controversies, memes/fans, and players/rivals/DTs.
 */
export function buildRichCampusPulsePosts(
  state: DtCareerState,
  count = 1,
  preferredCategory?: DtNewsFeedCategory
): {
  posts: DtNewsPost[];
  usedNewsTemplateIds: string[];
  usedCommentTemplateIds: string[];
} {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) {
    return { posts: [], usedNewsTemplateIds: [], usedCommentTemplateIds: [] };
  }

  const baseSeed = hashSeed(`${state.currentDateISO}-${state.userClubId}-${state.newsFeed.length}`);
  const categories: DtNewsFeedCategory[] = ['RUMORES', 'MEMES_HINCHADA', 'JUGADORES_DTS'];
  const usedNews = [...(state.interactionsMeta?.usedNewsTemplateIds ?? [])];
  const usedCm = [...(state.interactionsMeta?.usedCommentTemplateIds ?? [])];
  const newlyUsedNews: string[] = [];
  const newlyUsedCm: string[] = [];
  const posts: DtNewsPost[] = [];

  for (let i = 0; i < count; i++) {
    const cat = preferredCategory ?? categories[(baseSeed + i) % categories.length];
    const pool = SOCIAL_POST_TEMPLATES.filter((t) => t.category === cat);
    const picked = pickNonRepeating(pool, usedNews, baseSeed + i * 41);
    usedNews.push(picked.id);
    newlyUsedNews.push(picked.id);

    const { post, usedCommentTemplateIds } = buildPostFromTemplate({
      template: picked,
      id: `news-pulse-${picked.id}-${state.currentDateISO}-${i}`,
      dateISO: state.currentDateISO,
      manager: state.manager,
      userClub,
      allClubs: state.clubs,
      players: state.players,
      matches: state.matches,
      seasonYear: state.seasonYear,
      usedCommentIds: usedCm,
      seed: baseSeed + i * 73,
    });
    usedCm.push(...usedCommentTemplateIds);
    newlyUsedCm.push(...usedCommentTemplateIds);
    posts.push(post);
  }

  return {
    posts,
    usedNewsTemplateIds: newlyUsedNews,
    usedCommentTemplateIds: newlyUsedCm,
  };
}
