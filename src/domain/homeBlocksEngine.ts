import type {
  HomeBlockConfig,
  HomeBlockCtaSection,
  HomeBlockId,
  HomeBlocksConfig,
} from '../types/tournament.ts';

export const HOME_BLOCK_IDS: readonly HomeBlockId[] = [
  'hero',
  'launch2027',
  'toty',
  'news',
  'calendar',
  'transfers',
  'matches',
  'panorama',
  'disciplines',
  'sponsors',
] as const;

export const DEFAULT_SEASON_2027_LAUNCH_ISO = '2027-03-15T12:00:00.000Z';

export const HOME_BLOCK_CTA_SECTIONS: readonly HomeBlockCtaSection[] = [
  'posiciones',
  'equipos',
  'jugadores',
  'votaciones',
  'toty',
  'bases',
  'galeria',
  'inscripciones',
  'transferencias-publicas',
  'minijuegos',
  'noticias',
] as const;

export const HOME_BLOCK_CTA_OPTIONS: ReadonlyArray<{
  value: HomeBlockCtaSection;
  label: string;
}> = [
  { value: 'posiciones', label: 'Tablas y Playoffs' },
  { value: 'equipos', label: 'Equipos Inscritos' },
  { value: 'jugadores', label: 'Directorio de Jugadores' },
  { value: 'votaciones', label: 'Centro de Votaciones' },
  { value: 'toty', label: 'Revelación TOTY' },
  { value: 'bases', label: 'Bases y NotBot' },
  { value: 'galeria', label: 'Galería Fotográfica' },
  { value: 'transferencias-publicas', label: 'Mercado de Transferencias' },
  { value: 'inscripciones', label: 'Inscripciones' },
  { value: 'minijuegos', label: 'Minijuegos UFRO' },
  { value: 'noticias', label: 'Noticias en portada' },
];

export interface HomeBlockMeta {
  id: HomeBlockId;
  adminLabel: string;
  adminDescription: string;
  hasTitleAccent: boolean;
  hasTitleSuffix?: boolean;
  titlePlaceholder?: string;
  hasPrimaryCta: boolean;
  primaryCtaHasDestination: boolean;
  primaryCtaFieldLabel?: string;
  hasSecondaryCta: boolean;
  hasMetricsToggle?: boolean;
  hasFeaturedCard?: boolean;
  hasHeroBackground?: boolean;
}

export const HOME_BLOCK_META: Record<HomeBlockId, HomeBlockMeta> = {
  hero: {
    id: 'hero',
    adminLabel: 'Portada Hero',
    adminDescription: 'Titular principal, imagen de fondo, botones destacados, tarjeta superior y franja de métricas.',
    hasTitleAccent: true,
    hasTitleSuffix: true,
    hasPrimaryCta: true,
    primaryCtaHasDestination: true,
    hasSecondaryCta: true,
    hasMetricsToggle: true,
    hasFeaturedCard: true,
    hasHeroBackground: true,
  },
  launch2027: {
    id: 'launch2027',
    adminLabel: 'Lanzamiento Intercarreras 2027',
    adminDescription:
      'Cuenta regresiva en vivo al puntapié inicial 2027 y accesos directos a inscripciones, bases oficiales y NotBot.',
    hasTitleAccent: true,
    hasPrimaryCta: true,
    primaryCtaHasDestination: true,
    hasSecondaryCta: true,
  },
  toty: {
    id: 'toty',
    adminLabel: 'Revelación TOTY',
    adminDescription: 'Vitrina oficial del Equipo del Año. Si defines un título aquí, prevalece sobre el titular base de la pestaña TOTY.',
    hasTitleAccent: true,
    hasPrimaryCta: true,
    primaryCtaHasDestination: true,
    hasSecondaryCta: false,
  },
  news: {
    id: 'news',
    adminLabel: 'Noticias del Campeonato',
    adminDescription: 'Artículos publicados por Prensa UFRO con lectura en modal.',
    hasTitleAccent: true,
    hasPrimaryCta: true,
    primaryCtaHasDestination: false,
    primaryCtaFieldLabel: 'Etiqueta de botón en tarjetas',
    hasSecondaryCta: false,
  },
  calendar: {
    id: 'calendar',
    adminLabel: 'Calendario de Partidos',
    adminDescription: 'Programación por disciplina, fecha, horario y cancha.',
    hasTitleAccent: true,
    hasPrimaryCta: false,
    primaryCtaHasDestination: false,
    hasSecondaryCta: false,
  },
  transfers: {
    id: 'transfers',
    adminLabel: 'Últimas Transferencias',
    adminDescription: 'Movimientos aprobados del mercado oficial entre equipos.',
    hasTitleAccent: true,
    hasPrimaryCta: true,
    primaryCtaHasDestination: true,
    hasSecondaryCta: false,
  },
  matches: {
    id: 'matches',
    adminLabel: 'Resultados y Votación MVP',
    adminDescription: 'Marcadores recientes, encuentros en curso y votación de figura del partido.',
    hasTitleAccent: true,
    hasPrimaryCta: false,
    primaryCtaHasDestination: false,
    hasSecondaryCta: false,
  },
  panorama: {
    id: 'panorama',
    adminLabel: 'Panorama de Disciplina',
    adminDescription: 'Top 5 de tabla de posiciones y ranking de goleadores por disciplina.',
    hasTitleAccent: false,
    titlePlaceholder: 'Dejar vacío para mostrar el nombre de la disciplina activa',
    hasPrimaryCta: true,
    primaryCtaHasDestination: true,
    hasSecondaryCta: true,
  },
  disciplines: {
    id: 'disciplines',
    adminLabel: 'Las 8 Disciplinas',
    adminDescription: 'Tarjetas resumen con acceso directo a la tabla de cada categoría.',
    hasTitleAccent: true,
    hasPrimaryCta: true,
    primaryCtaHasDestination: false,
    primaryCtaFieldLabel: 'Etiqueta de enlace en cada tarjeta',
    hasSecondaryCta: false,
  },
  sponsors: {
    id: 'sponsors',
    adminLabel: 'Auspiciadores y Beneficios UFRO',
    adminDescription: 'Vitrina configurable de colaboradores, convenios y premios para deportistas inscritos.',
    hasTitleAccent: true,
    hasPrimaryCta: false,
    primaryCtaHasDestination: false,
    hasSecondaryCta: false,
  },
};

const DEFAULT_BLOCKS_BY_ID: Record<HomeBlockId, HomeBlockConfig> = {
  hero: {
    id: 'hero',
    visible: true,
    kicker: 'UFRO · Temporada {temporada}',
    title: 'Campeonato',
    titleAccent: 'Intercarreras',
    titleSuffix: 'UFRO',
    subtitle:
      'Ocho disciplinas. Fase de grupos, llaves eliminatorias, estadísticas oficiales y votación MVP por encuentro.',
    primaryCtaLabel: 'Tablas y playoffs',
    primaryCtaSection: 'posiciones',
    secondaryCtaLabel: 'Galería oficial',
    secondaryCtaSection: 'galeria',
    showMetricsStrip: true,
  },
  launch2027: {
    id: 'launch2027',
    visible: true,
    kicker: 'Rumbo a Intercarreras 2027',
    title: 'Temporada',
    titleAccent: '2027',
    subtitle:
      'Cuenta regresiva oficial en Campus Andrés Bello: 8 disciplinas universitarias, bases renovadas con asistente NotBot y estadísticas verificadas fecha a fecha.',
    primaryCtaLabel: 'Inscribir equipo',
    primaryCtaSection: 'inscripciones',
    secondaryCtaLabel: 'Bases y NotBot',
    secondaryCtaSection: 'bases',
  },
  toty: {
    id: 'toty',
    visible: true,
    kicker: 'Revelación Oficial · TOTY',
    title: 'Equipo del Año',
    titleAccent: 'UFRO',
    subtitle:
      'Descubre a las figuras elegidas por la comunidad universitaria, disciplina por disciplina, con cartas oficiales y alineación titular.',
    primaryCtaLabel: 'Ver revelación TOTY',
    primaryCtaSection: 'toty',
  },
  news: {
    id: 'news',
    visible: true,
    kicker: 'Sala de Prensa',
    title: 'Noticias del',
    titleAccent: 'campeonato',
    subtitle: '',
    primaryCtaLabel: 'Leer más',
  },
  calendar: {
    id: 'calendar',
    visible: true,
    kicker: 'Programación {temporada}',
    title: 'Calendario de',
    titleAccent: 'partidos',
    subtitle: '',
  },
  transfers: {
    id: 'transfers',
    visible: true,
    kicker: 'Mercado Oficial',
    title: 'Últimas',
    titleAccent: 'transferencias',
    subtitle: '',
    primaryCtaLabel: 'Ver todas',
    primaryCtaSection: 'transferencias-publicas',
  },
  matches: {
    id: 'matches',
    visible: true,
    kicker: 'Centro de Encuentros',
    title: 'Resultados y',
    titleAccent: 'votación MVP',
    subtitle: 'Marcadores al finalizar · Votación MVP abierta durante el partido.',
  },
  panorama: {
    id: 'panorama',
    visible: true,
    kicker: 'Panorama',
    title: '',
    subtitle: '',
    primaryCtaLabel: 'Ver tablas completas',
    primaryCtaSection: 'posiciones',
    secondaryCtaLabel: 'Directorio',
    secondaryCtaSection: 'jugadores',
  },
  disciplines: {
    id: 'disciplines',
    visible: true,
    kicker: 'Categorías',
    title: 'Las 8',
    titleAccent: 'disciplinas',
    subtitle: 'Fase de grupos todos contra todos y llave directa de playoffs.',
    primaryCtaLabel: 'Ver tabla',
  },
  sponsors: {
    id: 'sponsors',
    visible: true,
    kicker: 'Convenios y Colaboradores',
    title: 'Auspiciadores y',
    titleAccent: 'beneficios UFRO',
    subtitle: 'Alianzas, premios y descuentos exclusivos para deportistas y comunidad Intercarreras.',
  },
};

export const DEFAULT_HOME_BLOCKS_CONFIG: HomeBlocksConfig = {
  blocks: HOME_BLOCK_IDS.map((id) => ({ ...DEFAULT_BLOCKS_BY_ID[id] })),
};

export function getDefaultHomeBlock(id: HomeBlockId): HomeBlockConfig {
  return { ...DEFAULT_BLOCKS_BY_ID[id] };
}

export function isValidHomeBlockId(value: unknown): value is HomeBlockId {
  return typeof value === 'string' && (HOME_BLOCK_IDS as readonly string[]).includes(value);
}

export function isValidHomeBlockCtaSection(value: unknown): value is HomeBlockCtaSection {
  return (
    typeof value === 'string' && (HOME_BLOCK_CTA_SECTIONS as readonly string[]).includes(value)
  );
}

function sanitizeTextField(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  return raw.trim().slice(0, maxLen);
}

function sanitizeBlockEntry(raw: unknown, id: HomeBlockId): HomeBlockConfig {
  const def = DEFAULT_BLOCKS_BY_ID[id];
  const meta = HOME_BLOCK_META[id];
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  const block: HomeBlockConfig = {
    id,
    visible: typeof obj.visible === 'boolean' ? obj.visible : def.visible,
    kicker: sanitizeTextField(obj.kicker, def.kicker ?? '', 80),
    title: sanitizeTextField(obj.title, def.title ?? '', 120),
    subtitle: sanitizeTextField(obj.subtitle, def.subtitle ?? '', 280),
  };

  if (meta.hasTitleAccent) {
    block.titleAccent = sanitizeTextField(obj.titleAccent, def.titleAccent ?? '', 120);
  }
  if (meta.hasTitleSuffix) {
    block.titleSuffix = sanitizeTextField(obj.titleSuffix, def.titleSuffix ?? '', 80);
  }
  if (meta.hasPrimaryCta) {
    block.primaryCtaLabel = sanitizeTextField(
      obj.primaryCtaLabel,
      def.primaryCtaLabel ?? '',
      60
    );
    if (meta.primaryCtaHasDestination) {
      block.primaryCtaSection = isValidHomeBlockCtaSection(obj.primaryCtaSection)
        ? obj.primaryCtaSection
        : def.primaryCtaSection;
    }
  }
  if (meta.hasSecondaryCta) {
    block.secondaryCtaLabel = sanitizeTextField(
      obj.secondaryCtaLabel,
      def.secondaryCtaLabel ?? '',
      60
    );
    block.secondaryCtaSection = isValidHomeBlockCtaSection(obj.secondaryCtaSection)
      ? obj.secondaryCtaSection
      : def.secondaryCtaSection;
  }
  if (meta.hasMetricsToggle) {
    block.showMetricsStrip =
      typeof obj.showMetricsStrip === 'boolean'
        ? obj.showMetricsStrip
        : def.showMetricsStrip ?? true;
  }
  if (meta.hasHeroBackground && typeof obj.heroBackgroundUrl === 'string') {
    const trimmed = obj.heroBackgroundUrl.trim();
    if (
      trimmed &&
      (/^https?:\/\//i.test(trimmed) ||
        trimmed.startsWith('/assets/') ||
        trimmed.startsWith('data:image/'))
    ) {
      block.heroBackgroundUrl = trimmed.slice(0, 700_000);
    }
  }

  return block;
}

/**
 * Always returns all homepage blocks in saved order, appending any missing default blocks
 * and discarding duplicates or unknown block IDs.
 */
export function normalizeHomeBlocksConfig(raw: unknown): HomeBlocksConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawList = Array.isArray(obj.blocks) ? obj.blocks : [];

  const seen = new Set<HomeBlockId>();
  const normalized: HomeBlockConfig[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const candidateId = (item as Record<string, unknown>).id;
    if (!isValidHomeBlockId(candidateId) || seen.has(candidateId)) continue;
    seen.add(candidateId);
    normalized.push(sanitizeBlockEntry(item, candidateId));
  }

  for (const id of HOME_BLOCK_IDS) {
    if (!seen.has(id)) {
      normalized.push(getDefaultHomeBlock(id));
    }
  }

  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.trim().length > 0
      ? obj.updatedAt.trim().slice(0, 64)
      : undefined;

  return updatedAt ? { blocks: normalized, updatedAt } : { blocks: normalized };
}

export type HomeBlocksValidationResult =
  | { ok: true; config: HomeBlocksConfig }
  | { ok: false; error: string };

/**
 * Strict server-side validation for PUT /api/db/settings homeBlocks payloads.
 */
export function validateHomeBlocksConfigOnSave(raw: unknown): HomeBlocksValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'La configuración de bloques de portada es inválida.' };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.blocks) || obj.blocks.length === 0) {
    return {
      ok: false,
      error: 'Debes incluir la lista de bloques de la página principal.',
    };
  }
  if (obj.blocks.length > HOME_BLOCK_IDS.length) {
    return {
      ok: false,
      error: 'La configuración contiene demasiados bloques de portada.',
    };
  }

  const seen = new Set<HomeBlockId>();
  for (const entry of obj.blocks) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, error: 'Uno de los bloques de portada tiene un formato inválido.' };
    }
    const rec = entry as Record<string, unknown>;
    if (!isValidHomeBlockId(rec.id)) {
      return { ok: false, error: `Identificador de bloque desconocido: ${String(rec.id ?? '')}` };
    }
    if (seen.has(rec.id)) {
      return { ok: false, error: `Bloque de portada duplicado: ${rec.id}` };
    }
    seen.add(rec.id);

    if (typeof rec.visible !== 'boolean') {
      return {
        ok: false,
        error: `El estado visible del bloque ${rec.id} debe ser booleano.`,
      };
    }

    const meta = HOME_BLOCK_META[rec.id];
    if (
      meta.hasPrimaryCta &&
      meta.primaryCtaHasDestination &&
      rec.primaryCtaSection !== undefined &&
      !isValidHomeBlockCtaSection(rec.primaryCtaSection)
    ) {
      return {
        ok: false,
        error: `Destino de botón principal inválido en el bloque ${rec.id}.`,
      };
    }
    if (
      meta.hasSecondaryCta &&
      rec.secondaryCtaSection !== undefined &&
      !isValidHomeBlockCtaSection(rec.secondaryCtaSection)
    ) {
      return {
        ok: false,
        error: `Destino de botón secundario inválido en el bloque ${rec.id}.`,
      };
    }
  }

  const normalized = normalizeHomeBlocksConfig({
    blocks: obj.blocks,
    updatedAt: new Date().toISOString(),
  });

  if (!normalized.blocks.some((b) => b.visible)) {
    return {
      ok: false,
      error: 'Debe quedar al menos un bloque visible en la página principal.',
    };
  }

  return { ok: true, config: normalized };
}

/**
 * Formats a zero-based visible index into editorial two-digit numbering ('01', '02', ...).
 */
export function formatBlockIndex(zeroBasedIndex: number): string {
  const safe = Number.isFinite(zeroBasedIndex) && zeroBasedIndex >= 0 ? Math.floor(zeroBasedIndex) : 0;
  return String(safe + 1).padStart(2, '0');
}

/**
 * Replaces dynamic tokens such as `{temporada}` in editable homepage block copy.
 */
export function resolveHomeBlockText(text: string | undefined, temporada: string): string {
  if (!text) return '';
  return text.replace(/\{temporada\}/gi, temporada);
}

/**
 * Pure helper to reorder a block up or down in the list without mutating input.
 */
export function moveHomeBlock(
  blocks: readonly HomeBlockConfig[],
  blockId: HomeBlockId,
  direction: 'up' | 'down'
): HomeBlockConfig[] {
  const idx = blocks.findIndex((b) => b.id === blockId);
  if (idx === -1) return [...blocks];
  const target = direction === 'up' ? idx - 1 : idx + 1;
  if (target < 0 || target >= blocks.length) return [...blocks];
  const next = [...blocks];
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  return next;
}

export interface SeasonLaunchCountdownSnapshot {
  targetIso: string;
  targetMs: number;
  isLive: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function resolveSeasonLaunchIso(rawIso?: string | null): string {
  if (typeof rawIso === 'string' && rawIso.trim()) {
    const parsed = Date.parse(rawIso.trim());
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return DEFAULT_SEASON_2027_LAUNCH_ISO;
}

export function computeSeasonLaunchCountdown(
  targetIso?: string | null,
  nowMs: number = Date.now()
): SeasonLaunchCountdownSnapshot {
  const normalizedIso = resolveSeasonLaunchIso(targetIso);
  const targetMs = Date.parse(normalizedIso);
  const diffMs = Math.max(0, targetMs - nowMs);
  if (diffMs === 0) {
    return {
      targetIso: normalizedIso,
      targetMs,
      isLive: true,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }
  const totalSeconds = Math.floor(diffMs / 1000);
  return {
    targetIso: normalizedIso,
    targetMs,
    isLive: false,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

export type LaunchRoadmapStageStatus = 'completada' | 'en_curso' | 'proxima';

export interface LaunchRoadmapStage {
  index: string;
  id: 'convocatoria' | 'inscripciones' | 'fase_regular' | 'playoffs';
  title: string;
  windowLabel: string;
  detail: string;
  status: LaunchRoadmapStageStatus;
  statusLabel: string;
}

export function buildLaunch2027Roadmap(params: {
  nowMs: number;
  openRegCount: number;
  totalDisciplines: number;
  has2027Matches: boolean;
  launchTargetMs: number;
}): LaunchRoadmapStage[] {
  const { nowMs, openRegCount, totalDisciplines, has2027Matches, launchTargetMs } = params;
  const seasonStarted = has2027Matches || nowMs >= launchTargetMs;
  const regOpen = openRegCount > 0;

  const convocatoriaStatus: LaunchRoadmapStageStatus =
    seasonStarted || regOpen ? 'completada' : 'en_curso';
  const inscripcionesStatus: LaunchRoadmapStageStatus = seasonStarted
    ? 'completada'
    : regOpen
    ? 'en_curso'
    : 'proxima';
  const faseRegularStatus: LaunchRoadmapStageStatus = seasonStarted ? 'en_curso' : 'proxima';
  const playoffsStatus: LaunchRoadmapStageStatus = 'proxima';

  const statusText = (s: LaunchRoadmapStageStatus): string =>
    s === 'completada' ? 'Completada' : s === 'en_curso' ? 'En curso' : 'Próxima';

  return [
    {
      index: '01.',
      id: 'convocatoria',
      title: 'Convocatoria y bases 2027',
      windowLabel: 'Diciembre 2026 – Febrero 2027',
      detail: 'Publicación de bases técnicas, cupos por rama y actualización de planteles universitarios.',
      status: convocatoriaStatus,
      statusLabel: statusText(convocatoriaStatus),
    },
    {
      index: '02.',
      id: 'inscripciones',
      title: 'Inscripciones y sorteo de grupos',
      windowLabel: 'Febrero – Marzo 2027',
      detail: regOpen
        ? `${openRegCount} de ${totalDisciplines} disciplinas con registro habilitado para capitanías y carreras.`
        : `Validación de nóminas UFRO y sorteo de llaves para las ${totalDisciplines} categorías oficiales.`,
      status: inscripcionesStatus,
      statusLabel: statusText(inscripcionesStatus),
    },
    {
      index: '03.',
      id: 'fase_regular',
      title: 'Fase regular y mercado de pases',
      windowLabel: 'Marzo – Septiembre 2027',
      detail: 'Fechas semanales en Campus Andrés Bello, estadísticas verificadas, MVP en vivo y ventana de transferencias.',
      status: faseRegularStatus,
      statusLabel: statusText(faseRegularStatus),
    },
    {
      index: '04.',
      id: 'playoffs',
      title: 'Playoffs y Gala TOTY 2027',
      windowLabel: 'Octubre – Diciembre 2027',
      detail: 'Llaves directas eliminatorias, finales universitarias y elección del Equipo del Año UFRO.',
      status: playoffsStatus,
      statusLabel: statusText(playoffsStatus),
    },
  ];
}

export function buildIntercarreras2027PresetBlocks(
  currentBlocks: readonly HomeBlockConfig[]
): HomeBlockConfig[] {
  const normalized = normalizeHomeBlocksConfig({ blocks: [...currentBlocks] }).blocks;
  const heroDefault = getDefaultHomeBlock('hero');
  const launchDefault = getDefaultHomeBlock('launch2027');

  const updated = normalized.map((block) => {
    if (block.id === 'hero') {
      return {
        ...block,
        visible: true,
        kicker: 'UFRO · Lanzamiento Temporada {temporada}',
        title: 'Campeonato',
        titleAccent: 'Intercarreras',
        titleSuffix: '2027',
        subtitle:
          'Nueva temporada universitaria en Temuco: 8 disciplinas oficiales, planteles actualizados, votación MVP en vivo y seguimiento completo desde la fecha 1.',
        primaryCtaLabel: 'Inscribir equipo',
        primaryCtaSection: 'inscripciones' as HomeBlockCtaSection,
        secondaryCtaLabel: 'Tablas y archivo',
        secondaryCtaSection: 'posiciones' as HomeBlockCtaSection,
        showMetricsStrip: heroDefault.showMetricsStrip,
      };
    }
    if (block.id === 'launch2027') {
      return {
        ...launchDefault,
        visible: true,
      };
    }
    return { ...block };
  });

  // Ensure launch2027 sits immediately after hero for maximum visibility
  const heroIdx = updated.findIndex((b) => b.id === 'hero');
  const launchIdx = updated.findIndex((b) => b.id === 'launch2027');
  if (heroIdx !== -1 && launchIdx !== -1 && launchIdx !== heroIdx + 1) {
    const [launchBlock] = updated.splice(launchIdx, 1);
    const nextHeroIdx = updated.findIndex((b) => b.id === 'hero');
    updated.splice(nextHeroIdx + 1, 0, launchBlock);
  }
  return updated;
}

export function normalizeSeasonYearInput(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const trimmed = String(raw).trim();
  if (!/^20\d{2}$/.test(trimmed)) return null;
  const yearNum = Number(trimmed);
  if (!Number.isInteger(yearNum) || yearNum < 2024 || yearNum > 2035) return null;
  return String(yearNum);
}

