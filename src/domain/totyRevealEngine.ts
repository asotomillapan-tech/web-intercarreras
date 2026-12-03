import type {
  AppUserProfile,
  DisciplineId,
  DisciplineTotyConfig,
  Match,
  Player,
  SportType,
  Team,
  TotyBallotRecord,
  TotyRevealBlankCard,
  TotyRevealCardAccent,
  TotyRevealConfig,
} from '../types/tournament';
import { computeCommunityToty } from './awardsEngine.ts';
import {
  computeCrestContentHash,
  MAX_STORED_CREST_DATA_URL_LENGTH,
  parseCrestDataUrl,
} from './crestUrlEngine.ts';
import { isAdminOrModerator } from './rbacEngine.ts';
import { computeStandings } from './tournamentEngine.ts';

export const MIN_TOTY_REVEAL_BLANK_CARDS = 1;
export const MAX_TOTY_REVEAL_BLANK_CARDS = 8;

const VALID_ACCENT_TONES = new Set<TotyRevealCardAccent>(['ice', 'cobalt', 'gold', 'obsidian']);
const SAFE_CARD_ID_REGEX = /^[a-zA-Z0-9_-]{1,48}$/;

export const DEFAULT_TOTY_REVEAL_BLANK_CARDS: ReadonlyArray<TotyRevealBlankCard> = [
  {
    id: 'toty-blank-arq',
    label: 'ARQ · 2026',
    subtitle: 'Muralla del Torneo',
    positionTag: 'ARQ',
    accentTone: 'ice',
  },
  {
    id: 'toty-blank-def',
    label: 'DEF · 2026',
    subtitle: 'Línea Defensiva',
    positionTag: 'DEF',
    accentTone: 'cobalt',
  },
  {
    id: 'toty-blank-med',
    label: 'MED · 2026',
    subtitle: 'Motor del Mediocampo',
    positionTag: 'MED',
    accentTone: 'ice',
  },
  {
    id: 'toty-blank-del',
    label: 'DEL · 2026',
    subtitle: 'Goleador de Élite',
    positionTag: 'DEL',
    accentTone: 'gold',
  },
  {
    id: 'toty-blank-bsk',
    label: 'QUINTETO',
    subtitle: 'Básquetbol UFRO',
    positionTag: 'MVP',
    accentTone: 'cobalt',
  },
  {
    id: 'toty-blank-vol',
    label: 'SEXTETO',
    subtitle: 'Voleibol Intercarreras',
    positionTag: 'TOTY',
    accentTone: 'obsidian',
  },
];

export const DEFAULT_TOTY_REVEAL_CONFIG: TotyRevealConfig = {
  introEnabled: true,
  headline: 'Temporada 2026 · Equipo del Año',
  ctaLabel: 'REVELAR',
  blankCards: DEFAULT_TOTY_REVEAL_BLANK_CARDS.map((card) => ({ ...card })),
};

/**
 * Strictly restricts the `/toty` preview route to admins and moderators while
 * the reveal experience is being prepared in private.
 */
export function canAccessTotyRevealPreview(user: AppUserProfile | null | undefined): boolean {
  return isAdminOrModerator(user ?? null);
}

/**
 * Checks whether a card image URL points to our own backend binary proxy endpoint.
 */
export function isTotyRevealCardProxyUrl(url: string | undefined | null): boolean {
  if (typeof url !== 'string') return false;
  return /^\/api\/db\/toty\/reveal-card\/[^/?#]+(?:\?.*)?$/i.test(url.trim());
}

/**
 * Checks whether an image source string is safe to render inside a TOTY blank card.
 */
export function isRenderableRevealCardImage(url: string | undefined | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('data:image/') ||
    /^https?:\/\//i.test(trimmed) ||
    isTotyRevealCardProxyUrl(trimmed)
  );
}

export function buildTotyRevealCardApiUrl(cardId: string, rawDataUrl: string): string {
  const hash = computeCrestContentHash(rawDataUrl);
  return `/api/db/toty/reveal-card/${encodeURIComponent(cardId.trim())}?v=${hash}`;
}

function sanitizeShortText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const collapsed = value.replace(/\s+/g, ' ').trim();
  if (!collapsed) return fallback;
  return collapsed.slice(0, maxLen);
}

function sanitizeCardId(value: unknown, index: number): string {
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48);
    if (SAFE_CARD_ID_REGEX.test(cleaned)) {
      return cleaned;
    }
  }
  return `toty-card-${index + 1}`;
}

function sanitizeAccentTone(value: unknown): TotyRevealCardAccent {
  if (typeof value === 'string' && VALID_ACCENT_TONES.has(value as TotyRevealCardAccent)) {
    return value as TotyRevealCardAccent;
  }
  return 'ice';
}

/**
 * Normalizes any persisted or partial TOTY reveal config into a clean, bounded structure.
 */
export function normalizeTotyRevealConfig(
  raw: Partial<TotyRevealConfig> | null | undefined
): TotyRevealConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_TOTY_REVEAL_CONFIG,
      blankCards: DEFAULT_TOTY_REVEAL_BLANK_CARDS.map((card) => ({ ...card })),
    };
  }

  const rawCards = Array.isArray(raw.blankCards) ? raw.blankCards : [];
  const seenIds = new Set<string>();
  const normalizedCards: TotyRevealBlankCard[] = [];

  for (let i = 0; i < rawCards.length && normalizedCards.length < MAX_TOTY_REVEAL_BLANK_CARDS; i++) {
    const item = rawCards[i];
    if (!item || typeof item !== 'object') continue;
    let id = sanitizeCardId(item.id, i);
    while (seenIds.has(id)) {
      id = `${id.slice(0, 42)}-${i + 1}`;
    }
    seenIds.add(id);

    const customImageUrl =
      typeof item.customImageUrl === 'string' && isRenderableRevealCardImage(item.customImageUrl)
        ? item.customImageUrl.trim()
        : undefined;

    normalizedCards.push({
      id,
      label: sanitizeShortText(item.label, `TOTY · ${i + 1}`, 40),
      subtitle: sanitizeShortText(item.subtitle, 'Carta Oficial TOTY', 60),
      positionTag: sanitizeShortText(item.positionTag, 'TOTY', 12).toUpperCase(),
      accentTone: sanitizeAccentTone(item.accentTone),
      ...(customImageUrl ? { customImageUrl } : {}),
    });
  }

  const finalCards =
    normalizedCards.length >= MIN_TOTY_REVEAL_BLANK_CARDS
      ? normalizedCards
      : DEFAULT_TOTY_REVEAL_BLANK_CARDS.map((card) => ({ ...card }));

  return {
    introEnabled: typeof raw.introEnabled === 'boolean' ? raw.introEnabled : true,
    headline: sanitizeShortText(raw.headline, DEFAULT_TOTY_REVEAL_CONFIG.headline, 90),
    ctaLabel: sanitizeShortText(raw.ctaLabel, DEFAULT_TOTY_REVEAL_CONFIG.ctaLabel, 24).toUpperCase(),
    blankCards: finalCards,
    ...(typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
      ? { updatedAt: raw.updatedAt.trim() }
      : {}),
  };
}

/**
 * Rewrites any inline `data:image/...` card artwork to cache-busted proxy URLs
 * before returning settings in `GET /api/db/core` so the core payload stays lightweight.
 */
export function toPublicTotyRevealConfig(
  raw: Partial<TotyRevealConfig> | null | undefined
): TotyRevealConfig {
  const normalized = normalizeTotyRevealConfig(raw);
  return {
    ...normalized,
    blankCards: normalized.blankCards.map((card) => {
      if (card.customImageUrl && card.customImageUrl.startsWith('data:image/')) {
        return {
          ...card,
          customImageUrl: buildTotyRevealCardApiUrl(card.id, card.customImageUrl),
        };
      }
      return card;
    }),
  };
}

/**
 * Validates and resolves an incoming `totyRevealConfig` payload during `PUT /api/db/settings`.
 * Preserves existing stored `data:image/...` when a client echoes back a proxy URL.
 */
export function resolveTotyRevealConfigOnSave(
  incomingRaw: unknown,
  existingRaw: Partial<TotyRevealConfig> | null | undefined
): { ok: true; config: TotyRevealConfig } | { ok: false; error: string } {
  if (!incomingRaw || typeof incomingRaw !== 'object' || Array.isArray(incomingRaw)) {
    return { ok: false, error: 'La configuración de revelación TOTY tiene un formato inválido.' };
  }

  const incoming = incomingRaw as Record<string, unknown>;
  if (!Array.isArray(incoming.blankCards) || incoming.blankCards.length < MIN_TOTY_REVEAL_BLANK_CARDS) {
    return {
      ok: false,
      error: 'Debes configurar al menos 1 carta vacía para la animación de inicio TOTY.',
    };
  }

  if (incoming.blankCards.length > MAX_TOTY_REVEAL_BLANK_CARDS) {
    return {
      ok: false,
      error: `Puedes configurar como máximo ${MAX_TOTY_REVEAL_BLANK_CARDS} cartas vacías en la animación de inicio.`,
    };
  }

  const existingById = new Map<string, TotyRevealBlankCard>();
  const normalizedExisting = existingRaw ? normalizeTotyRevealConfig(existingRaw) : null;
  if (normalizedExisting) {
    for (const card of normalizedExisting.blankCards) {
      existingById.set(card.id, card);
    }
  }

  const seenIds = new Set<string>();
  const resolvedCards: TotyRevealBlankCard[] = [];

  for (let i = 0; i < incoming.blankCards.length; i++) {
    const rawCard = incoming.blankCards[i];
    if (!rawCard || typeof rawCard !== 'object' || Array.isArray(rawCard)) {
      return { ok: false, error: `La carta #${i + 1} tiene un formato inválido.` };
    }
    const record = rawCard as Record<string, unknown>;
    let id = sanitizeCardId(record.id, i);
    while (seenIds.has(id)) {
      id = `${id.slice(0, 42)}-${i + 1}`;
    }
    seenIds.add(id);

    const existingCard = existingById.get(id);
    let resolvedImageUrl: string | undefined;

    if (typeof record.customImageUrl === 'string' && record.customImageUrl.trim().length > 0) {
      const trimmedUrl = record.customImageUrl.trim();
      if (isTotyRevealCardProxyUrl(trimmedUrl)) {
        resolvedImageUrl = existingCard?.customImageUrl;
      } else if (trimmedUrl.startsWith('data:image/')) {
        if (trimmedUrl.length > MAX_STORED_CREST_DATA_URL_LENGTH) {
          return {
            ok: false,
            error: `La imagen de la carta "${sanitizeShortText(record.label, `#${i + 1}`, 30)}" supera el peso máximo permitido.`,
          };
        }
        const parsed = parseCrestDataUrl(trimmedUrl);
        if (!parsed) {
          return {
            ok: false,
            error: `La imagen de la carta "${sanitizeShortText(record.label, `#${i + 1}`, 30)}" no es un PNG, WebP, JPG o SVG válido.`,
          };
        }
        resolvedImageUrl = trimmedUrl;
      } else if (/^https?:\/\//i.test(trimmedUrl)) {
        if (trimmedUrl.length > 2048) {
          return { ok: false, error: 'La URL de imagen de carta es demasiado larga.' };
        }
        resolvedImageUrl = trimmedUrl;
      } else {
        return {
          ok: false,
          error: 'Las imágenes personalizadas de cartas TOTY deben ser PNG, WebP, JPG, SVG o URL HTTPS.',
        };
      }
    }

    resolvedCards.push({
      id,
      label: sanitizeShortText(record.label, `TOTY · ${i + 1}`, 40),
      subtitle: sanitizeShortText(record.subtitle, 'Carta Oficial TOTY', 60),
      positionTag: sanitizeShortText(record.positionTag, 'TOTY', 12).toUpperCase(),
      accentTone: sanitizeAccentTone(record.accentTone),
      ...(resolvedImageUrl ? { customImageUrl: resolvedImageUrl } : {}),
    });
  }

  return {
    ok: true,
    config: {
      introEnabled: typeof incoming.introEnabled === 'boolean' ? incoming.introEnabled : true,
      headline: sanitizeShortText(incoming.headline, DEFAULT_TOTY_REVEAL_CONFIG.headline, 90),
      ctaLabel: sanitizeShortText(incoming.ctaLabel, DEFAULT_TOTY_REVEAL_CONFIG.ctaLabel, 24).toUpperCase(),
      blankCards: resolvedCards,
      updatedAt: new Date().toISOString(),
    },
  };
}

export interface TotyRevealStatItem {
  key: string;
  label: string;
  value: string;
  highlight?: boolean;
}

export interface TotyRevealTeamStanding {
  rank: number;
  totalInGroup: number;
  groupName: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  puntos: number;
  favor: number;
  contra: number;
  diferencia: number;
}

export interface TotyRevealCardItem {
  slotKey: string;
  positionKey: string;
  positionLabel: string;
  shortCode: string;
  awardTitle: string;
  row: number;
  rowLabel: string;
  player: Player | null;
  team: Team | null;
  votes: number;
  voteSharePct: number;
  directPositionVotes: number;
  crossPositionVotes: number;
  isTiedWithRunnerUp: boolean;
  runnerUpName: string | null;
  runnerUpVotes: number;
  stats: TotyRevealStatItem[];
  teamStanding: TotyRevealTeamStanding | null;
}

export interface TotyRevealDisciplineLineup {
  disciplineId: DisciplineId;
  sportType: SportType;
  formationName: string;
  formationSummary: string;
  totalBallots: number;
  cards: TotyRevealCardItem[];
  filledCount: number;
}

/**
 * Formats sport-specific player stats cleanly for the TOTY reveal spotlight panel.
 */
export function buildPlayerRevealStats(player: Player, sportType: SportType): TotyRevealStatItem[] {
  const s = player.stats;
  const pj = s?.partidosJugados ?? 0;

  if (sportType === 'futbol7') {
    const goles = s?.goles ?? 0;
    const asistencias = s?.asistencias ?? 0;
    const participaciones = goles + asistencias;
    return [
      { key: 'pj', label: 'Partidos', value: String(pj) },
      { key: 'goles', label: 'Goles', value: String(goles), highlight: true },
      { key: 'asistencias', label: 'Asistencias', value: String(asistencias) },
      { key: 'ga', label: 'G + A', value: String(participaciones), highlight: participaciones > 0 },
    ];
  }

  if (sportType === 'basquetbol' || sportType === 'basquetbol3x3') {
    const puntos = s?.puntos ?? 0;
    const rebotes = s?.rebotes ?? 0;
    const triples = s?.triples ?? 0;
    const avgPts = pj > 0 ? (puntos / pj).toFixed(1) : '0.0';
    return [
      { key: 'pj', label: 'Partidos', value: String(pj) },
      { key: 'puntos', label: 'Puntos', value: String(puntos), highlight: true },
      { key: 'rebotes', label: 'Rebotes', value: String(rebotes) },
      { key: 'triples', label: 'Triples', value: String(triples) },
      { key: 'ppg', label: 'Pts / PJ', value: avgPts, highlight: puntos > 0 },
    ];
  }

  // voleibol
  const puntos = s?.puntos ?? 0;
  const aces = s?.aces ?? 0;
  const bloqueos = s?.bloqueos ?? 0;
  return [
    { key: 'pj', label: 'Partidos', value: String(pj) },
    { key: 'puntos', label: 'Puntos', value: String(puntos), highlight: true },
    { key: 'aces', label: 'Aces', value: String(aces) },
    { key: 'bloqueos', label: 'Bloqueos', value: String(bloqueos) },
  ];
}

/**
 * Computes a team's live group standing within its discipline so the TOTY spotlight
 * displays both player performance and their squad's competitive rank.
 */
export function computeTeamStandingForReveal(
  team: Team | null,
  disciplineTeams: Team[],
  disciplineMatches: Match[],
  sportType: SportType
): TotyRevealTeamStanding | null {
  if (!team) return null;

  const targetGroup = (team.groupName || '').trim();
  const sameGroupTeams = targetGroup
    ? disciplineTeams.filter((t) => (t.groupName || '').trim() === targetGroup)
    : disciplineTeams;

  const scopedTeams = sameGroupTeams.length > 0 ? sameGroupTeams : [team];
  const scopedTeamIds = new Set(scopedTeams.map((t) => t.id));
  const groupMatches = disciplineMatches.filter(
    (m) =>
      m.disciplineId === team.disciplineId &&
      m.fase === 'Grupos' &&
      scopedTeamIds.has(m.homeTeamId) &&
      scopedTeamIds.has(m.awayTeamId)
  );

  const standings = computeStandings(sportType, scopedTeams, groupMatches);
  const idx = standings.findIndex((row) => row.teamId === team.id);
  if (idx === -1) return null;

  const row = standings[idx];
  return {
    rank: idx + 1,
    totalInGroup: standings.length,
    groupName: targetGroup || 'Tabla General',
    pj: row.pj,
    pg: row.pg,
    pe: row.pe,
    pp: row.pp,
    puntos: row.puntos,
    favor: row.favor,
    contra: row.contra,
    diferencia: row.diferencia,
  };
}

/**
 * Builds the full interactive TOTY reveal lineup for a single division, combining:
 * - Cross-position consolidated TOTY winners (`computeCommunityToty`)
 * - Sport-specific player statistics
 * - Live team standing & division group position
 */
export function buildTotyRevealLineupForDiscipline(params: {
  disciplineId: DisciplineId;
  sportType: SportType;
  ballots: TotyBallotRecord[];
  players: Player[];
  teams: Team[];
  matches: Match[];
  totyConfig?: DisciplineTotyConfig | null;
}): TotyRevealDisciplineLineup {
  const { disciplineId, sportType, ballots, players, teams, matches, totyConfig } = params;

  const community = computeCommunityToty(
    disciplineId,
    sportType,
    ballots,
    players,
    teams,
    totyConfig,
    { consolidateOutOfPositionVotes: true }
  );

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const disciplineTeams = teams.filter((t) => t.disciplineId === disciplineId);
  const disciplineMatches = matches.filter((m) => m.disciplineId === disciplineId);
  const standingCache = new Map<string, TotyRevealTeamStanding | null>();

  const getStanding = (team: Team | null): TotyRevealTeamStanding | null => {
    if (!team) return null;
    if (standingCache.has(team.id)) {
      return standingCache.get(team.id) ?? null;
    }
    const computed = computeTeamStandingForReveal(team, disciplineTeams, disciplineMatches, sportType);
    standingCache.set(team.id, computed);
    return computed;
  };

  const cards: TotyRevealCardItem[] = community.slots.map((slotResult) => {
    const winner = slotResult.winner;
    const player = winner ? playerMap.get(winner.playerId) ?? null : null;
    const team = winner
      ? teamMap.get(winner.teamId) ?? (player ? teamMap.get(player.teamId) ?? null : null)
      : null;
    const topRunnerUp = slotResult.runnerUps[0] ?? null;

    return {
      slotKey: slotResult.slot.slotKey,
      positionKey: slotResult.slot.positionKey,
      positionLabel: slotResult.position.label,
      shortCode: slotResult.slot.shortCode,
      awardTitle: slotResult.position.awardTitle,
      row: slotResult.slot.row,
      rowLabel: slotResult.slot.rowLabel,
      player,
      team,
      votes: winner?.votes ?? 0,
      voteSharePct: winner?.percentage ?? 0,
      directPositionVotes: winner?.directVotes ?? winner?.votes ?? 0,
      crossPositionVotes: winner?.crossPositionVotes ?? 0,
      isTiedWithRunnerUp: slotResult.isTiedWithRunnerUp,
      runnerUpName: topRunnerUp ? topRunnerUp.playerName : null,
      runnerUpVotes: topRunnerUp?.votes ?? 0,
      stats: player ? buildPlayerRevealStats(player, sportType) : [],
      teamStanding: getStanding(team),
    };
  });

  return {
    disciplineId,
    sportType,
    formationName: community.formation.formationName,
    formationSummary: community.formation.summaryText,
    totalBallots: community.totalBallots,
    cards,
    filledCount: cards.filter((c) => c.player !== null).length,
  };
}
