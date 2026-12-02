export type VotingSectionKey = 'toty' | 'potm' | 'mvp' | 'posiciones';

export interface VotingSectionsConfig {
  toty: boolean;
  potm: boolean;
  mvp: boolean;
  posiciones: boolean;
}

export const VOTING_SECTION_ORDER: readonly VotingSectionKey[] = [
  'toty',
  'potm',
  'mvp',
  'posiciones',
] as const;

/**
 * Default visibility for voting sections:
 * TOTYs, POTM and Championship MVP stay enabled;
 * position-by-position voting stays hidden by default to avoid confusion.
 */
export const DEFAULT_VOTING_SECTIONS: VotingSectionsConfig = {
  toty: true,
  potm: true,
  mvp: true,
  posiciones: false,
};

export interface VotingSectionMeta {
  key: VotingSectionKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const VOTING_SECTION_META: readonly VotingSectionMeta[] = [
  {
    key: 'toty',
    label: 'TOTYs (Equipo del Año)',
    shortLabel: 'TOTYs',
    description: 'Formación ideal votada por la comunidad en cada disciplina.',
  },
  {
    key: 'mvp',
    label: 'MVP del Campeonato',
    shortLabel: 'MVP Torneo',
    description: 'Votación oficial entre los 5 nominados al mejor jugador de la temporada.',
  },
  {
    key: 'potm',
    label: 'POTM (Jugador del Partido)',
    shortLabel: 'POTM',
    description: 'Elección del jugador más valioso en cada partido con ventana abierta.',
  },
  {
    key: 'posiciones',
    label: 'Votación por Posición',
    shortLabel: 'Por posición',
    description: 'Premios individuales abiertos por rol en cancha (oculto por defecto).',
  },
] as const;

export function normalizeVotingSections(
  raw?: Partial<VotingSectionsConfig> | Record<string, unknown> | null
): VotingSectionsConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_VOTING_SECTIONS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    toty: typeof obj.toty === 'boolean' ? obj.toty : DEFAULT_VOTING_SECTIONS.toty,
    potm: typeof obj.potm === 'boolean' ? obj.potm : DEFAULT_VOTING_SECTIONS.potm,
    mvp: typeof obj.mvp === 'boolean' ? obj.mvp : DEFAULT_VOTING_SECTIONS.mvp,
    posiciones:
      typeof obj.posiciones === 'boolean' ? obj.posiciones : DEFAULT_VOTING_SECTIONS.posiciones,
  };
}

export function parseVotingSectionsPayload(raw: unknown): VotingSectionsConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  for (const key of VOTING_SECTION_ORDER) {
    if (key in obj && typeof obj[key] !== 'boolean') {
      return null;
    }
  }
  return normalizeVotingSections(obj);
}

export function isVotingSectionEnabled(
  config: Partial<VotingSectionsConfig> | null | undefined,
  section: VotingSectionKey
): boolean {
  return normalizeVotingSections(config)[section];
}

export function getEnabledVotingSections(
  config?: Partial<VotingSectionsConfig> | null
): VotingSectionKey[] {
  const normalized = normalizeVotingSections(config);
  return VOTING_SECTION_ORDER.filter((key) => normalized[key]);
}

export function resolveActiveVotingTab(
  currentTab: VotingSectionKey,
  config?: Partial<VotingSectionsConfig> | null
): VotingSectionKey | null {
  const normalized = normalizeVotingSections(config);
  if (normalized[currentTab]) return currentTab;
  const enabled = getEnabledVotingSections(normalized);
  return enabled[0] ?? null;
}

export function buildVotingHeaderSubtitle(
  config?: Partial<VotingSectionsConfig> | null,
  options?: { totyClosed?: boolean }
): string {
  const normalized = normalizeVotingSections(config);
  const parts: string[] = [];
  if (normalized.toty) {
    parts.push(options?.totyClosed ? 'sigue la revelación de los TOTYs' : 'arma tus TOTYs');
  }
  if (normalized.potm) parts.push('elige al POTM de cada partido');
  if (normalized.mvp) parts.push('vota al MVP del campeonato');
  if (normalized.posiciones) parts.push('escoge al mejor por posición');

  if (parts.length === 0) {
    return 'Las votaciones de la comunidad se encuentran temporalmente pausadas por la organización.';
  }
  if (parts.length === 1) {
    const [only] = parts;
    return `${only.charAt(0).toUpperCase()}${only.slice(1)}.`;
  }
  const last = parts[parts.length - 1];
  const head = parts.slice(0, -1).join(', ');
  const combined = `${head} y ${last}`;
  return `${combined.charAt(0).toUpperCase()}${combined.slice(1)}.`;
}
