import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import type { Client, InValue } from '@libsql/client';
import { ensureTursoSchema, isTursoConfigured } from './tursoClient.ts';
import {
  buildPlayerAgesById,
  buildPlayerSearchText,
  canActorEditPlayer,
  canActorManageTransfer,
  canActorReadPlayerPii,
  isAdminOrModeratorRole,
  isPhotographerOrPressOrAdminRole,
  isPressOrAdminRole,
  isRefereeOrAdminRole,
  isValidDisciplineId,
  isValidEntityId,
  isValidUserRole,
  normalizeSearchText,
  parseFirestoreTotyBallotDocument,
  parseFirestoreTotyConfigDocument,
  resolveBootstrapRole,
  sanitizeAdminImportedTotyBallot,
  sanitizeAdminImportedTotyConfig,
  stripPlayerPii,
  stripTeamPrivateFields,
} from '../src/domain/tursoHelpers.ts';
import {
  isRefereeChiefRole,
  REFEREE_CHIEF_DISCIPLINES,
  type RefereeChiefRole,
} from '../src/domain/rbacEngine.ts';
import {
  isTotyVotingClosed,
  parseTotyDeadlineMs,
  validateTotyRevealSchedule,
} from '../src/domain/totyCountdown.ts';
import {
  isVotingSectionEnabled,
  normalizeVotingSections,
  parseVotingSectionsPayload,
  type VotingSectionKey,
} from '../src/domain/votingConfig.ts';
import {
  normalizeOvrCalibrationConfig,
  validateOvrCalibrationConfig,
} from '../src/domain/dtCareer/ovrCalibrationConfig.ts';
import {
  validateUserDeletion,
  type UserActivitySummary,
} from '../src/domain/multiAccountEngine.ts';
import {
  computeCrestContentHash,
  parseCrestDataUrl,
  resolveTeamEscudoOnSave,
  toPublicTeamCrestUrl,
} from '../src/domain/crestUrlEngine.ts';
import {
  buildTotyPlayerCardApiUrl,
  buildTotyRevealLineupForDiscipline,
  isTotyRevealPublic,
  normalizeTotyRevealConfig,
  parseTotyPlayerCardDataUrl,
  resolveTotyRevealConfigOnSave,
  toPublicTotyRevealConfig,
  type TotyRevealDisciplineLineup,
} from '../src/domain/totyRevealEngine.ts';
import { computeCommunityToty } from '../src/domain/awardsEngine.ts';
import {
  normalizeHomeBlocksConfig,
  validateHomeBlocksConfigOnSave,
} from '../src/domain/homeBlocksEngine.ts';
import {
  appendRegulationRevision,
  validateRegulationPayload,
} from '../src/domain/regulationsEngine.ts';
import {
  buildPreviousWeeklyPodiums,
  DT_INDEX_MAX_REF,
  getChileWeekInfo,
  LEYENDAS_INDEX_MAX_REF,
} from '../src/domain/weeklyRanking.ts';
import type {
  AppUserProfile,
  ChampionshipMvpVoteRecord,
  ClaimCategory,
  ClaimStatus,
  DisciplineFormatConfig,
  DisciplineId,
  DisciplineTotyConfig,
  FreeAgentInvitation,
  FreeAgentInvitationStatus,
  FreeAgentListing,
  FreeAgentStatus,
  FreeAgentVerifiedStats,
  LeyendasLeaderboardEntry,
  Match,
  MatchDelegateEvaluation,
  MatchScheduleProposal,
  MvpVoteRecord,
  NewsArticle,
  PhotoEntry,
  PickEmEntry,
  PlayerLinkRequest,
  PlayerLinkRequestStatus,
  SponsorBenefitItem,
  TeamVacancy,
  TournamentClaim,
  Player,
  PlayerStats,
  PositionAwardVoteRecord,
  RefereeRosterEntry,
  RegulationDocument,
  SportType,
  Team,
  TotyBallotRecord,
  TournamentState,
  TransferRecord,
  UserNotificationCategory,
  UserNotificationItem,
  UserRole,
} from '../src/types/tournament';

async function pushUserNotification(
  client: Client,
  params: {
    userUid: string;
    category: UserNotificationCategory;
    title: string;
    body: string;
    actionSection?: string;
    actionLabel?: string;
    relatedId?: string;
  }
): Promise<void> {
  const targetUid = String(params.userUid || '').trim();
  if (!targetUid) return;
  try {
    const now = new Date().toISOString();
    const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const item: UserNotificationItem = {
      id,
      userUid: targetUid,
      category: params.category,
      title: String(params.title || '').trim().slice(0, 120),
      body: String(params.body || '').trim().slice(0, 360),
      actionSection: params.actionSection ? String(params.actionSection).slice(0, 40) : undefined,
      actionLabel: params.actionLabel ? String(params.actionLabel).slice(0, 48) : undefined,
      relatedId: params.relatedId ? String(params.relatedId).slice(0, 80) : undefined,
      isRead: false,
      createdAt: now,
    };
    await client.execute({
      sql: `INSERT INTO user_notifications (id, user_uid, category, is_read, data_json, created_at)
            VALUES (?, ?, ?, 0, ?, ?)`,
      args: [id, targetUid, item.category, JSON.stringify(item), now],
    });
  } catch (err) {
    console.warn('[Turso] pushUserNotification warning:', err);
  }
}

async function notifyTeamDelegates(
  client: Client,
  teamId: string,
  excludeUid: string | null,
  payload: Omit<Parameters<typeof pushUserNotification>[1], 'userUid'>
): Promise<void> {
  if (!teamId) return;
  try {
    const rs = await client.execute({
      sql: 'SELECT uid FROM users WHERE delegated_team_id = ? LIMIT 10',
      args: [teamId],
    });
    for (const row of rs.rows) {
      const uid = String(row.uid || '').trim();
      if (!uid || (excludeUid && uid === excludeUid)) continue;
      await pushUserNotification(client, { ...payload, userUid: uid });
    }
  } catch (err) {
    console.warn('[Turso] notifyTeamDelegates warning:', err);
  }
}

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

export type AuthedRequest = Request & { firebaseUser?: VerifiedFirebaseUser };

export interface TursoRouterDeps {
  verifyFirebaseIdToken: (idToken: string) => Promise<VerifiedFirebaseUser>;
  requireFirebaseAuth: (req: Request, res: Response, next: NextFunction) => Promise<void>;
  onRegulationsMutated?: () => void;
}

const ALL_DISCIPLINE_IDS: DisciplineId[] = [
  'f7-h-1',
  'f7-h-2',
  'f7-h-3',
  'f7-m',
  'basquet-h',
  'basquet-3x3-m',
  'voley-m',
  'voley-h',
];

const DISCIPLINE_SPORT_TYPE_MAP: Record<DisciplineId, SportType> = {
  'f7-h-1': 'futbol7',
  'f7-h-2': 'futbol7',
  'f7-h-3': 'futbol7',
  'f7-m': 'futbol7',
  'basquet-h': 'basquetbol',
  'basquet-3x3-m': 'basquetbol3x3',
  'voley-m': 'voleibol',
  'voley-h': 'voleibol',
};

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface FirestoreAppletMeta {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

function loadFirestoreAppletMeta(): FirestoreAppletMeta | null {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '..', 'firebase-applet-config.json'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf-8')) as Partial<FirestoreAppletMeta>;
        if (parsed.projectId && parsed.firestoreDatabaseId && parsed.apiKey) {
          return {
            projectId: parsed.projectId,
            firestoreDatabaseId: parsed.firestoreDatabaseId,
            apiKey: parsed.apiKey,
          };
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

async function fetchAllFirestoreRestCollection(params: {
  meta: FirestoreAppletMeta;
  collectionName: 'toty_ballots' | 'toty_configs';
  authHeader?: string;
}): Promise<{
  quotaExceeded: boolean;
  errorStatus?: number;
  errorMessage?: string;
  documents: Array<{ name?: string; fields?: Record<string, unknown>; updateTime?: string }>;
}> {
  const { meta, collectionName, authHeader } = params;
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(meta.projectId)}/databases/${encodeURIComponent(meta.firestoreDatabaseId)}/documents/${collectionName}`;
  const documents: Array<{ name?: string; fields?: Record<string, unknown>; updateTime?: string }> = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 60; page += 1) {
    const qs = new URLSearchParams({
      pageSize: '200',
      key: meta.apiKey,
    });
    if (pageToken) qs.set('pageToken', pageToken);

    const headers: Record<string, string> = {};
    if (authHeader && authHeader.startsWith('Bearer ')) {
      headers.Authorization = authHeader;
    }

    const res = await fetch(`${baseUrl}?${qs.toString()}`, { headers });
    const body = (await res.json().catch(() => ({}))) as {
      documents?: Array<{ name?: string; fields?: Record<string, unknown>; updateTime?: string }>;
      nextPageToken?: string;
      error?: { status?: string; message?: string };
    };

    if (!res.ok) {
      const errMsg = body.error?.message || `HTTP ${res.status}`;
      const isQuota =
        res.status === 429 ||
        body.error?.status === 'RESOURCE_EXHAUSTED' ||
        /quota/i.test(errMsg);
      return {
        quotaExceeded: isQuota,
        errorStatus: res.status,
        errorMessage: errMsg,
        documents,
      };
    }

    if (Array.isArray(body.documents) && body.documents.length > 0) {
      documents.push(...body.documents);
    }

    if (!body.nextPageToken) break;
    pageToken = body.nextPageToken;
  }

  return { quotaExceeded: false, documents };
}

async function upsertTotyRecordsInTurso(
  client: Client,
  ballots: TotyBallotRecord[],
  configs: DisciplineTotyConfig[]
): Promise<void> {
  const stmts: Array<{ sql: string; args: InValue[] }> = [];

  for (const b of ballots) {
    stmts.push({
      sql: `INSERT INTO toty_ballots (id, discipline_id, voter_uid, data_json, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              data_json = excluded.data_json,
              updated_at = excluded.updated_at`,
      args: [b.id, b.disciplineId, b.voterUid, JSON.stringify(b), b.updatedAt],
    });
  }

  const fallbackNow = new Date().toISOString();
  for (const cfg of configs) {
    const updatedAt = cfg.updatedAt || fallbackNow;
    stmts.push({
      sql: `INSERT INTO toty_configs (discipline_id, data_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(discipline_id) DO UPDATE SET
              data_json = excluded.data_json,
              updated_at = excluded.updated_at`,
      args: [cfg.disciplineId, JSON.stringify({ ...cfg, updatedAt }), updatedAt],
    });
  }

  for (let i = 0; i < stmts.length; i += 80) {
    await client.batch(stmts.slice(i, i + 80), 'write');
  }
}

async function getDbOrRespond(res: Response): Promise<Client | null> {
  if (!isTursoConfigured()) {
    res.status(503).json({
      error:
        'La base de datos Turso no está configurada todavía (falta TURSO_DATABASE_URL en el servidor).',
    });
    return null;
  }
  try {
    return await ensureTursoSchema();
  } catch (err) {
    console.error('[Turso] Schema/connection error:', err);
    res.status(503).json({
      error: 'No se pudo conectar con la base de datos Turso en este momento.',
    });
    return null;
  }
}

async function fetchUserProfile(client: Client, uid: string): Promise<AppUserProfile | null> {
  const rs = await client.execute({
    sql: 'SELECT data_json FROM users WHERE uid = ? LIMIT 1',
    args: [uid],
  });
  if (rs.rows.length === 0) return null;
  return safeParseJson<AppUserProfile | null>(rs.rows[0].data_json, null);
}

async function resolveActorProfile(
  client: Client,
  firebaseUser?: VerifiedFirebaseUser
): Promise<AppUserProfile | null> {
  if (!firebaseUser?.uid) return null;
  const existing = await fetchUserProfile(client, firebaseUser.uid);
  if (existing) {
    // Keep primary admin bootstrap consistent even if DB row was edited
    const authoritativeRole = resolveBootstrapRole(firebaseUser.email || existing.email, existing.role);
    if (authoritativeRole !== existing.role) {
      return { ...existing, role: authoritativeRole };
    }
    return existing;
  }
  if (firebaseUser.email) {
    const role = resolveBootstrapRole(firebaseUser.email);
    const now = new Date().toISOString();
    return {
      uid: firebaseUser.uid,
      displayName: firebaseUser.name || firebaseUser.email.split('@')[0] || 'Usuario UFRO',
      email: firebaseUser.email,
      photoURL: firebaseUser.picture,
      role,
      favoriteTeamIds: [],
      notificationsEnabled: true,
      authSource: 'google',
      createdAt: now,
      updatedAt: now,
    };
  }
  return null;
}

async function tryOptionalAuth(
  req: Request,
  verifyFirebaseIdToken: (token: string) => Promise<VerifiedFirebaseUser>
): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    return await verifyFirebaseIdToken(token);
  } catch {
    return null;
  }
}

export function createTursoRouter({
  verifyFirebaseIdToken,
  requireFirebaseAuth,
  onRegulationsMutated,
}: TursoRouterDeps): express.Router {
  const router = express.Router();

  // -------------------------------------------------------------------------
  // 0. Health Check (does not expose secrets or raw connection details)
  // -------------------------------------------------------------------------
  router.get('/health', async (_req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      await client.execute({ sql: 'SELECT 1 AS ok', args: [] });
      res.json({ ok: true, engine: 'turso-libsql' });
    } catch (err) {
      console.error('[Turso] Health check failed:', err);
      res.status(503).json({ ok: false, error: 'Turso health check failed.' });
    }
  });

  // -------------------------------------------------------------------------
  // 1. Core Public Tournament Snapshot (settings, configs, teams, matches)
  // -------------------------------------------------------------------------
  router.get('/core', async (_req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const [settingsRs, configsRs, teamsRs, matchesRs, playerCardsRs] = await client.batch(
        [
          { sql: 'SELECT data_json FROM settings WHERE id = ? LIMIT 1', args: ['tournament'] },
          { sql: 'SELECT discipline_id, data_json FROM configs', args: [] },
          { sql: 'SELECT data_json FROM teams ORDER BY nombre ASC', args: [] },
          { sql: 'SELECT data_json FROM matches', args: [] },
          { sql: 'SELECT player_id, content_hash FROM toty_player_cards', args: [] },
        ],
        'read'
      );

      const rawSettings =
        settingsRs.rows.length > 0
          ? safeParseJson<Partial<TournamentState>>(settingsRs.rows[0].data_json, {})
          : {};
      const settings: Partial<TournamentState> = {
        ...rawSettings,
        votingSections: normalizeVotingSections(rawSettings.votingSections),
        totyRevealConfig: toPublicTotyRevealConfig(rawSettings.totyRevealConfig),
        homeBlocks: normalizeHomeBlocksConfig(rawSettings.homeBlocks),
        ovrConfig: normalizeOvrCalibrationConfig(rawSettings.ovrConfig),
      };

      const configs: Partial<Record<DisciplineId, DisciplineFormatConfig>> = {};
      for (const row of configsRs.rows) {
        const discId = String(row.discipline_id);
        if (isValidDisciplineId(discId)) {
          const parsed = safeParseJson<DisciplineFormatConfig | null>(row.data_json, null);
          if (parsed) configs[discId] = parsed;
        }
      }

      const teams: Team[] = teamsRs.rows
        .map((row) => safeParseJson<Team | null>(row.data_json, null))
        .filter((t): t is Team => Boolean(t))
        .map((t) => {
          const pub = stripTeamPrivateFields(t);
          return {
            ...pub,
            escudo: toPublicTeamCrestUrl(pub.id, pub.escudo),
          };
        });

      const matches: Match[] = matchesRs.rows
        .map((row) => safeParseJson<Match | null>(row.data_json, null))
        .filter((m): m is Match => Boolean(m));

      const totyPlayerCards: Record<string, string> = {};
      for (const row of playerCardsRs.rows) {
        const pid = String(row.player_id || '').trim();
        const hash = String(row.content_hash || '').trim();
        if (pid && hash) {
          totyPlayerCards[pid] = buildTotyPlayerCardApiUrl(pid, hash);
        }
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        settings,
        configs: Object.keys(configs).length > 0 ? configs : undefined,
        teams,
        matches,
        totyPlayerCards,
      });
    } catch (err) {
      console.error('[Turso] GET /core failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar los datos principales del torneo.' });
    }
  });

  // Dedicated public cached binary endpoint for team crests (escudos)
  router.get('/teams/:teamId/crest', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const teamId = String(req.params.teamId || '').trim();
    if (!isValidEntityId(teamId)) {
      res.status(400).end();
      return;
    }
    try {
      const rs = await client.execute({
        sql: 'SELECT data_json FROM teams WHERE id = ? LIMIT 1',
        args: [teamId],
      });
      if (rs.rows.length === 0) {
        res.status(404).end();
        return;
      }
      const team = safeParseJson<Team | null>(rs.rows[0].data_json, null);
      const rawEscudo = typeof team?.escudo === 'string' ? team.escudo.trim() : '';
      if (!rawEscudo) {
        res.status(404).end();
        return;
      }

      if (/^https?:\/\//i.test(rawEscudo)) {
        res.redirect(302, rawEscudo);
        return;
      }

      const parsed = parseCrestDataUrl(rawEscudo);
      if (!parsed) {
        res.status(404).end();
        return;
      }

      const etag = `"crest-${computeCrestContentHash(rawEscudo)}"`;
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return;
      }

      res.setHeader('Content-Type', parsed.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('ETag', etag);
      if (parsed.mimeType === 'image/svg+xml') {
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; style-src 'unsafe-inline'; sandbox"
        );
      }
      const hasVersionTag = typeof req.query.v === 'string' && req.query.v.trim().length > 0;
      res.setHeader(
        'Cache-Control',
        hasVersionTag
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=300, stale-while-revalidate=86400'
      );
      res.send(Buffer.from(parsed.bytes));
    } catch (err) {
      console.error('[Turso] GET /teams/:teamId/crest failed:', err);
      res.status(500).end();
    }
  });

  // Dedicated cached binary endpoint for custom TOTY reveal intro blank card artwork
  router.get('/toty/reveal-card/:cardId', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const cardId = String(req.params.cardId || '').trim();
    if (!isValidEntityId(cardId)) {
      res.status(400).end();
      return;
    }
    try {
      const rs = await client.execute({
        sql: 'SELECT data_json FROM settings WHERE id = ? LIMIT 1',
        args: ['tournament'],
      });
      if (rs.rows.length === 0) {
        res.status(404).end();
        return;
      }
      const settings = safeParseJson<Partial<TournamentState>>(rs.rows[0].data_json, {});
      const revealConfig = normalizeTotyRevealConfig(settings.totyRevealConfig);
      const card = revealConfig.blankCards.find((c) => c.id === cardId);
      const rawImg = typeof card?.customImageUrl === 'string' ? card.customImageUrl.trim() : '';
      if (!rawImg) {
        res.status(404).end();
        return;
      }
      if (/^https?:\/\//i.test(rawImg)) {
        res.redirect(302, rawImg);
        return;
      }
      const parsed = parseCrestDataUrl(rawImg);
      if (!parsed) {
        res.status(404).end();
        return;
      }

      const etag = `"toty-card-${computeCrestContentHash(rawImg)}"`;
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return;
      }

      res.setHeader('Content-Type', parsed.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('ETag', etag);
      if (parsed.mimeType === 'image/svg+xml') {
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; style-src 'unsafe-inline'; sandbox"
        );
      }
      const hasVersionTag = typeof req.query.v === 'string' && req.query.v.trim().length > 0;
      res.setHeader(
        'Cache-Control',
        hasVersionTag
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=300, stale-while-revalidate=86400'
      );
      res.send(Buffer.from(parsed.bytes));
    } catch (err) {
      console.error('[Turso] GET /toty/reveal-card/:cardId failed:', err);
      res.status(500).end();
    }
  });

  // Dedicated lightweight index of per-player custom TOTY card URLs
  router.get('/toty/player-cards', async (_req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const rs = await client.execute({
        sql: 'SELECT player_id, content_hash FROM toty_player_cards',
        args: [],
      });
      const cards: Record<string, string> = {};
      for (const row of rs.rows) {
        const pid = String(row.player_id || '').trim();
        const hash = String(row.content_hash || '').trim();
        if (pid && hash) {
          cards[pid] = buildTotyPlayerCardApiUrl(pid, hash);
        }
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ cards });
    } catch (err) {
      console.error('[Turso] GET /toty/player-cards failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el índice de cartas TOTY personalizadas.' });
    }
  });

  // Dedicated cached binary endpoint for a single player's custom transparent TOTY card
  router.get('/toty/player-card/:playerId', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const playerId = String(req.params.playerId || '').trim();
    if (!isValidEntityId(playerId)) {
      res.status(400).end();
      return;
    }
    try {
      const rs = await client.execute({
        sql: 'SELECT image_data, content_hash FROM toty_player_cards WHERE player_id = ? LIMIT 1',
        args: [playerId],
      });
      if (rs.rows.length === 0) {
        res.status(404).end();
        return;
      }
      const rawImg = typeof rs.rows[0].image_data === 'string' ? rs.rows[0].image_data.trim() : '';
      const contentHash =
        typeof rs.rows[0].content_hash === 'string' && rs.rows[0].content_hash.trim()
          ? rs.rows[0].content_hash.trim()
          : computeCrestContentHash(rawImg);

      if (!rawImg) {
        res.status(404).end();
        return;
      }
      if (/^https?:\/\//i.test(rawImg)) {
        res.redirect(302, rawImg);
        return;
      }
      const parsed = parseTotyPlayerCardDataUrl(rawImg);
      if (!parsed) {
        res.status(404).end();
        return;
      }

      const etag = `"toty-player-card-${contentHash}"`;
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return;
      }

      res.setHeader('Content-Type', parsed.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('ETag', etag);
      if (parsed.mimeType === 'image/svg+xml') {
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; style-src 'unsafe-inline'; sandbox"
        );
      }
      const hasVersionTag = typeof req.query.v === 'string' && req.query.v.trim().length > 0;
      res.setHeader(
        'Cache-Control',
        hasVersionTag
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=300, stale-while-revalidate=86400'
      );
      res.send(Buffer.from(parsed.bytes));
    } catch (err) {
      console.error('[Turso] GET /toty/player-card/:playerId failed:', err);
      res.status(500).end();
    }
  });

  // Upload or replace a single player's custom TOTY card (Admin/Moderator only)
  router.put(
    '/toty/player-card/:playerId',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const client = await getDbOrRespond(res);
      if (!client) return;
      const playerId = String(req.params.playerId || '').trim();
      if (!isValidEntityId(playerId)) {
        res.status(400).json({ error: 'ID de jugador inválido.' });
        return;
      }
      try {
        const actor = await resolveActorProfile(client, req.firebaseUser);
        if (!actor || !isAdminOrModeratorRole(actor.role)) {
          res.status(403).json({
            error: 'Solo administración puede subir cartas TOTY personalizadas.',
          });
          return;
        }
        const imageDataUrl =
          typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';
        if (!imageDataUrl) {
          res.status(400).json({ error: 'Debes adjuntar la imagen de la carta personalizada.' });
          return;
        }
        const parsed = parseTotyPlayerCardDataUrl(imageDataUrl);
        if (!parsed) {
          res.status(400).json({
            error:
              'La carta debe ser una imagen PNG, WebP, JPG o SVG válida (máximo ~500 KB optimizados).',
          });
          return;
        }
        const contentHash = computeCrestContentHash(imageDataUrl);
        const now = new Date().toISOString();
        await client.execute({
          sql: `INSERT INTO toty_player_cards (player_id, image_data, content_hash, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(player_id) DO UPDATE SET
                  image_data = excluded.image_data,
                  content_hash = excluded.content_hash,
                  updated_at = excluded.updated_at`,
          args: [playerId, imageDataUrl, contentHash, now],
        });
        res.json({
          ok: true,
          playerId,
          imageUrl: buildTotyPlayerCardApiUrl(playerId, contentHash),
        });
      } catch (err) {
        console.error('[Turso] PUT /toty/player-card/:playerId failed:', err);
        res.status(500).json({ error: 'No se pudo guardar la carta personalizada en la nube.' });
      }
    }
  );

  // Remove a player's custom TOTY card so it reverts to TOTY_VACIO base (Admin/Moderator only)
  router.delete(
    '/toty/player-card/:playerId',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const client = await getDbOrRespond(res);
      if (!client) return;
      const playerId = String(req.params.playerId || '').trim();
      if (!isValidEntityId(playerId)) {
        res.status(400).json({ error: 'ID de jugador inválido.' });
        return;
      }
      try {
        const actor = await resolveActorProfile(client, req.firebaseUser);
        if (!actor || !isAdminOrModeratorRole(actor.role)) {
          res.status(403).json({
            error: 'Solo administración puede quitar cartas TOTY personalizadas.',
          });
          return;
        }
        await client.execute({
          sql: 'DELETE FROM toty_player_cards WHERE player_id = ?',
          args: [playerId],
        });
        res.json({ ok: true, playerId });
      } catch (err) {
        console.error('[Turso] DELETE /toty/player-card/:playerId failed:', err);
        res.status(500).json({ error: 'No se pudo eliminar la carta personalizada.' });
      }
    }
  );

  // -------------------------------------------------------------------------
  // 2. Public Players (Bounded preview, single-team roster, partial search, by ID)
  // -------------------------------------------------------------------------
  router.get('/players/preview', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const rawLimit = Number(req.query.limit ?? 10);
      const safeLimit = Number.isFinite(rawLimit)
        ? Math.max(1, Math.min(25, Math.trunc(rawLimit)))
        : 10;
      const discParam = typeof req.query.disciplineId === 'string' ? req.query.disciplineId : '';

      const rs = isValidDisciplineId(discParam)
        ? await client.execute({
            sql: 'SELECT data_json FROM players WHERE discipline_id = ? ORDER BY nombre ASC, apellido_paterno ASC LIMIT ?',
            args: [discParam, safeLimit],
          })
        : await client.execute({
            sql: 'SELECT data_json FROM players ORDER BY nombre ASC, apellido_paterno ASC LIMIT ?',
            args: [safeLimit],
          });

      const players = rs.rows
        .map((row) => safeParseJson<Player | null>(row.data_json, null))
        .filter((p): p is Player => Boolean(p))
        .map(stripPlayerPii);

      res.json({ players });
    } catch (err) {
      console.error('[Turso] GET /players/preview failed:', err);
      res.status(500).json({ error: 'No se pudo cargar la vista previa de jugadores.' });
    }
  });

  router.get('/players/public', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const discParam = typeof req.query.disciplineId === 'string' ? req.query.disciplineId : '';
      const rs = isValidDisciplineId(discParam)
        ? await client.execute({
            sql: 'SELECT data_json FROM players WHERE discipline_id = ? ORDER BY apellido_paterno ASC, nombre ASC',
            args: [discParam],
          })
        : await client.execute({
            sql: 'SELECT data_json FROM players ORDER BY apellido_paterno ASC, nombre ASC',
            args: [],
          });

      const players = rs.rows
        .map((row) => safeParseJson<Player | null>(row.data_json, null))
        .filter((p): p is Player => Boolean(p))
        .map((p) => {
          const stripped = stripPlayerPii(p);
          // Avoid bloating the bulk public directory with inline base64 data URIs
          if (stripped.fotografia && stripped.fotografia.startsWith('data:')) {
            return { ...stripped, fotografia: '' };
          }
          return stripped;
        });

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      res.json({ players, totalCount: players.length });
    } catch (err) {
      console.error('[Turso] GET /players/public failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el padrón público de jugadores.' });
    }
  });

  router.get('/players/by-team/:teamId', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const teamId = String(req.params.teamId || '').trim();
    if (!isValidEntityId(teamId)) {
      res.status(400).json({ error: 'ID de equipo inválido.' });
      return;
    }
    try {
      const discParam = typeof req.query.disciplineId === 'string' ? req.query.disciplineId : '';
      const rs = isValidDisciplineId(discParam)
        ? await client.execute({
            sql: 'SELECT data_json FROM players WHERE team_id = ? AND discipline_id = ? ORDER BY dorsal ASC, apellido_paterno ASC LIMIT 60',
            args: [teamId, discParam],
          })
        : await client.execute({
            sql: 'SELECT data_json FROM players WHERE team_id = ? ORDER BY dorsal ASC, apellido_paterno ASC LIMIT 60',
            args: [teamId],
          });

      const players = rs.rows
        .map((row) => safeParseJson<Player | null>(row.data_json, null))
        .filter((p): p is Player => Boolean(p))
        .map(stripPlayerPii);

      res.json({ players });
    } catch (err) {
      console.error('[Turso] GET /players/by-team failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el plantel del equipo.' });
    }
  });

  router.get('/players/search', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
    const norm = normalizeSearchText(rawQ);
    if (norm.length < 2) {
      res.json({ players: [] });
      return;
    }
    const tokens = norm.split(' ').filter((t) => t.length >= 1).slice(0, 4);
    const discParam = typeof req.query.disciplineId === 'string' ? req.query.disciplineId : '';

    try {
      const clauses: string[] = [];
      const args: InValue[] = [];
      if (isValidDisciplineId(discParam)) {
        clauses.push('discipline_id = ?');
        args.push(discParam);
      }
      for (const tok of tokens) {
        clauses.push('search_text LIKE ?');
        args.push(`%${tok}%`);
      }
      args.push(30);

      const rs = await client.execute({
        sql: `SELECT data_json FROM players WHERE ${clauses.join(' AND ')} ORDER BY nombre ASC, apellido_paterno ASC LIMIT ?`,
        args,
      });

      const players = rs.rows
        .map((row) => safeParseJson<Player | null>(row.data_json, null))
        .filter((p): p is Player => Boolean(p))
        .map(stripPlayerPii);

      res.json({ players });
    } catch (err) {
      console.error('[Turso] GET /players/search failed:', err);
      res.status(500).json({ error: 'No se pudo realizar la búsqueda de jugadores.' });
    }
  });

  router.get('/players/admin-all', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administradores o moderadores pueden descargar el padrón completo.' });
        return;
      }
      const rs = await client.execute({
        sql: 'SELECT data_json FROM players ORDER BY apellido_paterno ASC, nombre ASC',
        args: [],
      });
      const players = rs.rows
        .map((row) => safeParseJson<Player | null>(row.data_json, null))
        .filter((p): p is Player => Boolean(p))
        .map(stripPlayerPii);
      res.json({ players });
    } catch (err) {
      console.error('[Turso] GET /players/admin-all failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el padrón completo de jugadores.' });
    }
  });

  router.post('/players/private', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Usuario no autenticado.' });
        return;
      }

      let rows: Array<Record<string, unknown>> = [];
      if (isAdminOrModeratorRole(actor.role)) {
        const rs = await client.execute({
          sql: 'SELECT player_id, team_id, rut, numero_matricula, correo_institucional, fecha_nacimiento FROM player_private',
          args: [],
        });
        rows = rs.rows as unknown as Array<Record<string, unknown>>;
      } else {
        const collected: Array<Record<string, unknown>> = [];
        const seenIds = new Set<string>();
        if (actor.role === 'delegado' && actor.delegatedTeamId) {
          const rs = await client.execute({
            sql: 'SELECT player_id, team_id, rut, numero_matricula, correo_institucional, fecha_nacimiento FROM player_private WHERE team_id = ?',
            args: [actor.delegatedTeamId],
          });
          for (const r of rs.rows as unknown as Array<Record<string, unknown>>) {
            const pid = String(r.player_id || '');
            if (pid && !seenIds.has(pid)) {
              seenIds.add(pid);
              collected.push(r);
            }
          }
        }
        if (actor.linkedPlayerId && !seenIds.has(actor.linkedPlayerId)) {
          const rs = await client.execute({
            sql: 'SELECT player_id, team_id, rut, numero_matricula, correo_institucional, fecha_nacimiento FROM player_private WHERE player_id = ? LIMIT 1',
            args: [actor.linkedPlayerId],
          });
          for (const r of rs.rows as unknown as Array<Record<string, unknown>>) {
            const pid = String(r.player_id || '');
            if (pid && !seenIds.has(pid)) {
              seenIds.add(pid);
              collected.push(r);
            }
          }
        }
        rows = collected;
      }

      const privateMap: Record<
        string,
        {
          rut: string;
          numeroMatricula: string;
          correoInstitucional: string;
          fechaNacimiento: string;
        }
      > = {};

      for (const row of rows) {
        const pid = String(row.player_id || '');
        const tid = String(row.team_id || '');
        if (!pid || !canActorReadPlayerPii(actor, pid, tid)) continue;
        privateMap[pid] = {
          rut: String(row.rut || ''),
          numeroMatricula: String(row.numero_matricula || ''),
          correoInstitucional: String(row.correo_institucional || ''),
          fechaNacimiento: String(row.fecha_nacimiento || ''),
        };
      }

      res.json({ privateMap });
    } catch (err) {
      console.error('[Turso] POST /players/private failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar los datos privados autorizados.' });
    }
  });

  router.get('/players/:playerId', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const playerId = String(req.params.playerId || '').trim();
    if (!isValidEntityId(playerId)) {
      res.status(400).json({ error: 'ID de jugador inválido.' });
      return;
    }
    try {
      const rs = await client.execute({
        sql: 'SELECT data_json FROM players WHERE id = ? LIMIT 1',
        args: [playerId],
      });
      if (rs.rows.length === 0) {
        res.json({ player: null });
        return;
      }
      const parsed = safeParseJson<Player | null>(rs.rows[0].data_json, null);
      res.json({ player: parsed ? stripPlayerPii(parsed) : null });
    } catch (err) {
      console.error('[Turso] GET /players/:playerId failed:', err);
      res.status(500).json({ error: 'No se pudo cargar la ficha del jugador.' });
    }
  });

  // -------------------------------------------------------------------------
  // 3. Public Bounded Sections (News, Photos, Approved Transfers, Leyendas, Voting)
  // -------------------------------------------------------------------------
  router.get('/news', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const rawLimit = Number(req.query.limit ?? 25);
    const safeLimit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.trunc(rawLimit))) : 25;
    try {
      const rs = await client.execute({
        sql: 'SELECT data_json FROM news WHERE published = 1 ORDER BY created_at DESC LIMIT ?',
        args: [safeLimit],
      });
      const news = rs.rows
        .map((r) => safeParseJson<NewsArticle | null>(r.data_json, null))
        .filter((n): n is NewsArticle => Boolean(n));
      res.json({ news });
    } catch (err) {
      console.error('[Turso] GET /news failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las noticias.' });
    }
  });

  router.get('/news/all', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isPressOrAdminRole(actor.role)) {
        res.status(403).json({ error: 'Permisos insuficientes para leer borradores de noticias.' });
        return;
      }
      const rs = await client.execute({
        sql: 'SELECT data_json FROM news ORDER BY created_at DESC',
        args: [],
      });
      const news = rs.rows
        .map((r) => safeParseJson<NewsArticle | null>(r.data_json, null))
        .filter((n): n is NewsArticle => Boolean(n));
      res.json({ news });
    } catch (err) {
      console.error('[Turso] GET /news/all failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar todas las noticias.' });
    }
  });

  router.get('/photos', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const rawLimit = Number(req.query.limit ?? 60);
    const safeLimit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.trunc(rawLimit))) : 60;
    try {
      const rs = await client.execute({
        sql: 'SELECT data_json FROM photos ORDER BY created_at DESC LIMIT ?',
        args: [safeLimit],
      });
      const photos = rs.rows
        .map((r) => safeParseJson<PhotoEntry | null>(r.data_json, null))
        .filter((p): p is PhotoEntry => Boolean(p));
      res.json({ photos });
    } catch (err) {
      console.error('[Turso] GET /photos failed:', err);
      res.status(500).json({ error: 'No se pudo cargar la galería.' });
    }
  });

  router.get('/transfers/approved', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const rawLimit = Number(req.query.limit ?? 60);
    const safeLimit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.trunc(rawLimit))) : 60;
    try {
      const rs = await client.execute({
        sql: 'SELECT data_json FROM transfers WHERE estado = ? ORDER BY fecha DESC LIMIT ?',
        args: ['APROBADA', safeLimit],
      });
      const transfers = rs.rows
        .map((r) => safeParseJson<TransferRecord | null>(r.data_json, null))
        .filter((t): t is TransferRecord => Boolean(t))
        .map((t) => ({ ...t, playerRut: undefined }));
      res.json({ transfers });
    } catch (err) {
      console.error('[Turso] GET /transfers/approved failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las transferencias.' });
    }
  });

  router.get('/transfers/delegate', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Autenticación requerida.' });
        return;
      }
      const teamId = isAdminOrModeratorRole(actor.role)
        ? String(req.query.teamId || actor.delegatedTeamId || '').trim()
        : actor.delegatedTeamId || '';
      if (!teamId) {
        res.json({ transfers: [] });
        return;
      }
      const rs = await client.execute({
        sql: 'SELECT data_json FROM transfers WHERE from_team_id = ? OR to_team_id = ? ORDER BY fecha DESC',
        args: [teamId, teamId],
      });
      const transfers = rs.rows
        .map((r) => safeParseJson<TransferRecord | null>(r.data_json, null))
        .filter((t): t is TransferRecord => Boolean(t));
      res.json({ transfers });
    } catch (err) {
      console.error('[Turso] GET /transfers/delegate failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las solicitudes de transferencia.' });
    }
  });

  router.get('/transfers/all', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Permisos insuficientes para ver todas las transferencias.' });
        return;
      }
      const rs = await client.execute({
        sql: 'SELECT data_json FROM transfers ORDER BY fecha DESC',
        args: [],
      });
      const transfers = rs.rows
        .map((r) => safeParseJson<TransferRecord | null>(r.data_json, null))
        .filter((t): t is TransferRecord => Boolean(t));
      res.json({ transfers });
    } catch (err) {
      console.error('[Turso] GET /transfers/all failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las transferencias.' });
    }
  });

  router.get('/leyendas', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const rawLimit = Number(req.query.limit ?? 50);
    const safeLimit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.trunc(rawLimit))) : 50;
    const scope = typeof req.query.scope === 'string' ? req.query.scope.trim() : '';
    const rawWeek = typeof req.query.weekKey === 'string' ? req.query.weekKey.trim() : '';
    const currentWeek = getChileWeekInfo(new Date());
    const targetWeek = /^[0-9]{4}-W[0-9]{2}$/.test(rawWeek) ? rawWeek : currentWeek.weekKey;
    try {
      const [rs, prevRs] = await Promise.all([
        scope === 'all'
          ? client.execute({
              sql: 'SELECT data_json FROM leyendas_leaderboard ORDER BY score DESC LIMIT ?',
              args: [safeLimit],
            })
          : client.execute({
              sql: 'SELECT data_json FROM leyendas_leaderboard WHERE week_key = ? ORDER BY score DESC LIMIT ?',
              args: [targetWeek, safeLimit],
            }),
        client.execute({
          sql: 'SELECT data_json FROM leyendas_leaderboard WHERE week_key < ? ORDER BY week_key DESC, score DESC LIMIT 120',
          args: [currentWeek.weekKey],
        }),
      ]);
      const entries = rs.rows
        .map((r) => safeParseJson<LeyendasLeaderboardEntry | null>(r.data_json, null))
        .filter((e): e is LeyendasLeaderboardEntry => Boolean(e));
      const prevEntries = prevRs.rows
        .map((r) => safeParseJson<LeyendasLeaderboardEntry | null>(r.data_json, null))
        .filter((e): e is LeyendasLeaderboardEntry => Boolean(e));
      const { podiums: previousPodiums, championUids: weeklyChampionUids } =
        buildPreviousWeeklyPodiums(
          prevEntries,
          currentWeek.weekKey,
          (e) => ({
            name: e.playerName,
            clubName: e.finalTeam,
            subtitle: e.legacyTitle,
          }),
          LEYENDAS_INDEX_MAX_REF,
          4
        );
      res.json({
        entries,
        weekKey: currentWeek.weekKey,
        weekLabel: currentWeek.label,
        dateRangeLabel: currentWeek.dateRangeLabel,
        resetsAtISO: currentWeek.resetsAtISO,
        msRemaining: currentWeek.msRemaining,
        previousPodiums,
        weeklyChampionUids,
      });
    } catch (err) {
      console.error('[Turso] GET /leyendas failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el ranking de Leyendas UFRO.' });
    }
  });

  router.get('/dt-career/leaderboard', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const rawLimit = Number(req.query.limit ?? 50);
    const safeLimit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.trunc(rawLimit))) : 50;
    const scope = typeof req.query.scope === 'string' ? req.query.scope.trim() : '';
    const rawWeek = typeof req.query.weekKey === 'string' ? req.query.weekKey.trim() : '';
    const currentWeek = getChileWeekInfo(new Date());
    const targetWeek = /^[0-9]{4}-W[0-9]{2}$/.test(rawWeek) ? rawWeek : currentWeek.weekKey;
    try {
      const [rs, prevRs] = await Promise.all([
        scope === 'all'
          ? client.execute({
              sql: 'SELECT data_json FROM dt_career_leaderboard ORDER BY score DESC LIMIT ?',
              args: [safeLimit],
            })
          : client.execute({
              sql: 'SELECT data_json FROM dt_career_leaderboard WHERE week_key = ? ORDER BY score DESC LIMIT ?',
              args: [targetWeek, safeLimit],
            }),
        client.execute({
          sql: 'SELECT data_json FROM dt_career_leaderboard WHERE week_key < ? ORDER BY week_key DESC, score DESC LIMIT 120',
          args: [currentWeek.weekKey],
        }),
      ]);
      const entries = rs.rows
        .map((r) => safeParseJson<Record<string, unknown> | null>(r.data_json, null))
        .filter((e): e is Record<string, unknown> => Boolean(e));
      const prevEntries = prevRs.rows
        .map((r) =>
          safeParseJson<{
            id: string;
            uid: string;
            managerName: string;
            clubName: string;
            disciplineLabel: string;
            score: number;
            careerIndex?: number;
            indexTier?: 'Leyenda UFRO' | 'Élite' | 'Referente' | 'Consolidado' | 'Promesa';
            titlesCount: number;
            weekKey: string;
          } | null>(r.data_json, null)
        )
        .filter((e): e is NonNullable<typeof e> => Boolean(e));
      const { podiums: previousPodiums, championUids: weeklyChampionUids } =
        buildPreviousWeeklyPodiums(
          prevEntries,
          currentWeek.weekKey,
          (e) => ({
            name: e.managerName,
            clubName: e.clubName,
            subtitle: e.disciplineLabel,
          }),
          DT_INDEX_MAX_REF,
          4
        );
      const podiumIdSet = new Set(
        previousPodiums.flatMap((wk) => wk.entries.map((entry) => entry.id))
      );
      const previousPodiumEntries = prevEntries.filter((e) => podiumIdSet.has(e.id));
      res.json({
        entries,
        weekKey: currentWeek.weekKey,
        weekLabel: currentWeek.label,
        dateRangeLabel: currentWeek.dateRangeLabel,
        resetsAtISO: currentWeek.resetsAtISO,
        msRemaining: currentWeek.msRemaining,
        previousPodiums,
        previousPodiumEntries,
        weeklyChampionUids,
      });
    } catch (err) {
      console.error('[Turso] GET /dt-career/leaderboard failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el ranking global de Modo Carrera DT.' });
    }
  });

  router.get('/dt-career/valuation-context', async (_req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const [
        playersRs,
        playerPrivateRs,
        usersRs,
        teamsRs,
        ballotsRs,
        configsRs,
        playerCardsRs,
        mvpRs,
        champMvpRs,
        posAwardRs,
      ] = await client.batch(
        [
          { sql: 'SELECT data_json FROM players ORDER BY apellido_paterno ASC, nombre ASC', args: [] },
          {
            sql: 'SELECT player_id, rut, numero_matricula, correo_institucional, fecha_nacimiento FROM player_private',
            args: [],
          },
          { sql: 'SELECT linked_player_id, email, data_json FROM users', args: [] },
          { sql: 'SELECT data_json FROM teams', args: [] },
          { sql: 'SELECT data_json FROM toty_ballots', args: [] },
          { sql: 'SELECT discipline_id, data_json FROM toty_configs', args: [] },
          { sql: 'SELECT player_id FROM toty_player_cards', args: [] },
          { sql: 'SELECT data_json FROM mvp_votes', args: [] },
          { sql: 'SELECT data_json FROM championship_mvp_votes', args: [] },
          { sql: 'SELECT data_json FROM position_award_votes', args: [] },
        ],
        'read'
      );

      const rawPlayers = playersRs.rows
        .map((row) => safeParseJson<Player | null>(row.data_json, null))
        .filter((p): p is Player => Boolean(p));

      const privateRows = playerPrivateRs.rows.map((row) => ({
        playerId: String(row.player_id || ''),
        rut: String(row.rut || ''),
        numeroMatricula: String(row.numero_matricula || ''),
        correoInstitucional: String(row.correo_institucional || ''),
        fechaNacimiento: String(row.fecha_nacimiento || ''),
      }));

      const userRows = usersRs.rows.map((row) => {
        const parsed = safeParseJson<AppUserProfile | null>(row.data_json, null);
        return {
          linkedPlayerId:
            (row.linked_player_id ? String(row.linked_player_id) : parsed?.linkedPlayerId) ?? null,
          email: String(row.email || parsed?.email || ''),
          fechaNacimiento: typeof parsed?.fechaNacimiento === 'string' ? parsed.fechaNacimiento : '',
        };
      });

      // Compute exact current age from registered fechaNacimiento across player_private, players, and users
      // strictly server-side — raw DOB/RUT/email PII is NEVER returned in the public payload.
      const now = new Date();
      const playerAgesById = buildPlayerAgesById({
        players: rawPlayers,
        privateRows,
        userRows,
        referenceDate: now,
      });

      const players = rawPlayers.map((p) => {
        const stripped = stripPlayerPii(p);
        if (stripped.fotografia && stripped.fotografia.startsWith('data:')) {
          return { ...stripped, fotografia: '' };
        }
        return stripped;
      });

      const teams = teamsRs.rows
        .map((row) => safeParseJson<Team | null>(row.data_json, null))
        .filter((t): t is Team => Boolean(t))
        .map(stripTeamPrivateFields);

      const ballots = ballotsRs.rows
        .map((row) => safeParseJson<TotyBallotRecord | null>(row.data_json, null))
        .filter((b): b is TotyBallotRecord => Boolean(b));

      const configs: Partial<Record<DisciplineId, DisciplineTotyConfig>> = {};
      for (const row of configsRs.rows) {
        const d = String(row.discipline_id);
        if (isValidDisciplineId(d)) {
          const parsed = safeParseJson<DisciplineTotyConfig | null>(row.data_json, null);
          if (parsed) configs[d] = parsed;
        }
      }

      const totyWinnerIds = new Set<string>();
      const totyRunnerUpIds = new Set<string>();
      const totyVoteCounts: Record<string, number> = {};
      const totyWinnerPositionsByPlayerId: Record<string, string> = {};
      const totyVotedPositionBest = new Map<string, { positionKey: string; votes: number }>();

      for (const ballot of ballots) {
        const seen = new Set<string>();
        for (const pid of Object.values(ballot.selections ?? {})) {
          if (!pid || seen.has(pid)) continue;
          seen.add(pid);
          totyVoteCounts[pid] = (totyVoteCounts[pid] ?? 0) + 1;
        }
      }

      for (const discId of ALL_DISCIPLINE_IDS) {
        const community = computeCommunityToty(
          discId,
          DISCIPLINE_SPORT_TYPE_MAP[discId],
          ballots,
          players,
          teams,
          configs[discId] ?? null,
          { consolidateOutOfPositionVotes: true }
        );
        for (const slot of community.slots) {
          if (slot.winner && slot.winner.votes > 0) {
            totyWinnerIds.add(slot.winner.playerId);
            if (slot.slot.positionKey) {
              totyWinnerPositionsByPlayerId[slot.winner.playerId] = slot.slot.positionKey;
            }
          }
          for (const runner of slot.runnerUps.slice(0, 2)) {
            if (runner.votes > 0 && !totyWinnerIds.has(runner.playerId)) {
              totyRunnerUpIds.add(runner.playerId);
            }
          }
        }
        for (const breakdown of community.positionBreakdowns) {
          const posKey = breakdown.position?.key;
          if (!posKey) continue;
          for (const cand of breakdown.candidates) {
            if (!cand.playerId || cand.votes <= 0) continue;
            const prev = totyVotedPositionBest.get(cand.playerId);
            if (!prev || cand.votes > prev.votes) {
              totyVotedPositionBest.set(cand.playerId, {
                positionKey: posKey,
                votes: cand.votes,
              });
            }
          }
        }
      }

      const customTotyCardPlayerIds = playerCardsRs.rows
        .map((r) => String(r.player_id || '').trim())
        .filter(Boolean);

      const matchMvpCounts: Record<string, number> = {};
      for (const row of mvpRs.rows) {
        const v = safeParseJson<MvpVoteRecord | null>(row.data_json, null);
        if (v?.playerId) {
          matchMvpCounts[v.playerId] = (matchMvpCounts[v.playerId] ?? 0) + 1;
        }
      }

      const championshipMvpCounts: Record<string, number> = {};
      for (const row of champMvpRs.rows) {
        const v = safeParseJson<ChampionshipMvpVoteRecord | null>(row.data_json, null);
        if (v?.playerId) {
          championshipMvpCounts[v.playerId] = (championshipMvpCounts[v.playerId] ?? 0) + 1;
        }
      }

      const positionAwardCounts: Record<string, number> = {};
      const posAwardVotesByPlayer = new Map<string, Map<string, number>>();
      for (const row of posAwardRs.rows) {
        const v = safeParseJson<PositionAwardVoteRecord | null>(row.data_json, null);
        if (v?.playerId) {
          positionAwardCounts[v.playerId] = (positionAwardCounts[v.playerId] ?? 0) + 1;
          if (v.positionKey) {
            let byPos = posAwardVotesByPlayer.get(v.playerId);
            if (!byPos) {
              byPos = new Map<string, number>();
              posAwardVotesByPlayer.set(v.playerId, byPos);
            }
            byPos.set(v.positionKey, (byPos.get(v.positionKey) ?? 0) + 1);
          }
        }
      }

      const totyVotedPositionsByPlayerId: Record<string, string> = {};
      for (const [pid, info] of totyVotedPositionBest.entries()) {
        totyVotedPositionsByPlayerId[pid] = info.positionKey;
      }
      for (const [pid, byPos] of posAwardVotesByPlayer.entries()) {
        if (totyVotedPositionsByPlayerId[pid]) continue;
        let bestPos = '';
        let bestCount = 0;
        for (const [posKey, count] of byPos.entries()) {
          if (count > bestCount) {
            bestCount = count;
            bestPos = posKey;
          }
        }
        if (bestPos) {
          totyVotedPositionsByPlayerId[pid] = bestPos;
        }
      }

      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      res.json({
        players,
        awardsSummary: {
          totyWinnerIds: Array.from(totyWinnerIds),
          totyRunnerUpIds: Array.from(totyRunnerUpIds),
          totyVoteCounts,
          championshipMvpCounts,
          positionAwardCounts,
          matchMvpCounts,
          customTotyCardPlayerIds,
          playerAgesById,
          totyWinnerPositionsByPlayerId,
          totyVotedPositionsByPlayerId,
        },
      });
    } catch (err) {
      console.error('[Turso] GET /dt-career/valuation-context failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el contexto de valoración 2026.' });
    }
  });

  router.get('/voting/:disciplineId', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const discId = String(req.params.disciplineId || '');
    if (!isValidDisciplineId(discId)) {
      res.status(400).json({ error: 'Disciplina inválida.' });
      return;
    }
    try {
      const [nomineesRs, mvpRs, champRs, posRs] = await client.batch(
        [
          { sql: 'SELECT discipline_id, nominees_json FROM award_nominees', args: [] },
          {
            sql: 'SELECT data_json FROM mvp_votes WHERE discipline_id = ? LIMIT 300',
            args: [discId],
          },
          {
            sql: 'SELECT data_json FROM championship_mvp_votes WHERE discipline_id = ? LIMIT 300',
            args: [discId],
          },
          {
            sql: 'SELECT data_json FROM position_award_votes WHERE discipline_id = ? LIMIT 400',
            args: [discId],
          },
        ],
        'read'
      );

      const awardNominees: Partial<Record<DisciplineId, string[]>> = {};
      for (const row of nomineesRs.rows) {
        const d = String(row.discipline_id);
        if (isValidDisciplineId(d)) {
          awardNominees[d] = safeParseJson<string[]>(row.nominees_json, []);
        }
      }

      const idsForDisc = (awardNominees[discId] || []).filter(isValidEntityId).slice(0, 15);
      let nominatedPlayers: Player[] = [];
      if (idsForDisc.length > 0) {
        const placeholders = idsForDisc.map(() => '?').join(', ');
        const pRs = await client.execute({
          sql: `SELECT data_json FROM players WHERE id IN (${placeholders})`,
          args: idsForDisc,
        });
        nominatedPlayers = pRs.rows
          .map((r) => safeParseJson<Player | null>(r.data_json, null))
          .filter((p): p is Player => Boolean(p))
          .map(stripPlayerPii);
      }

      res.json({
        awardNominees,
        mvpVotes: mvpRs.rows
          .map((r) => safeParseJson<MvpVoteRecord | null>(r.data_json, null))
          .filter((v): v is MvpVoteRecord => Boolean(v)),
        championshipMvpVotes: champRs.rows
          .map((r) => safeParseJson<ChampionshipMvpVoteRecord | null>(r.data_json, null))
          .filter((v): v is ChampionshipMvpVoteRecord => Boolean(v)),
        positionAwardVotes: posRs.rows
          .map((r) => safeParseJson<PositionAwardVoteRecord | null>(r.data_json, null))
          .filter((v): v is PositionAwardVoteRecord => Boolean(v)),
        nominatedPlayers,
      });
    } catch (err) {
      console.error('[Turso] GET /voting/:disciplineId failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las votaciones de la disciplina.' });
    }
  });

  // Public Write-Only TOTY Config + Caller's Own Ballot (never exposes live public tally)
  router.get('/toty/public/:disciplineId', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const discId = String(req.params.disciplineId || '');
    if (!isValidDisciplineId(discId)) {
      res.status(400).json({ error: 'Disciplina inválida.' });
      return;
    }
    try {
      const authed = await tryOptionalAuth(req, verifyFirebaseIdToken);
      const [configRs, settingsRs] = await Promise.all([
        client.execute({
          sql: 'SELECT data_json FROM toty_configs WHERE discipline_id = ? LIMIT 1',
          args: [discId],
        }),
        client.execute({
          sql: "SELECT data_json FROM settings WHERE id = 'tournament' LIMIT 1",
          args: [],
        }),
      ]);
      const config =
        configRs.rows.length > 0
          ? safeParseJson<DisciplineTotyConfig | null>(configRs.rows[0].data_json, null)
          : null;
      const settingsObj =
        settingsRs.rows.length > 0
          ? safeParseJson<{ totyVotingDeadline?: string; totyRevealAt?: string }>(
              settingsRs.rows[0].data_json,
              {}
            )
          : {};
      const totyVotingDeadline =
        typeof settingsObj.totyVotingDeadline === 'string' && settingsObj.totyVotingDeadline.trim()
          ? settingsObj.totyVotingDeadline
          : null;
      const totyRevealAt =
        typeof settingsObj.totyRevealAt === 'string' && settingsObj.totyRevealAt.trim()
          ? settingsObj.totyRevealAt
          : null;

      let ownBallot: TotyBallotRecord | null = null;
      if (authed?.uid) {
        const ballotId = `${discId}_${authed.uid}`;
        const ballotRs = await client.execute({
          sql: 'SELECT data_json FROM toty_ballots WHERE id = ? LIMIT 1',
          args: [ballotId],
        });
        if (ballotRs.rows.length > 0) {
          ownBallot = safeParseJson<TotyBallotRecord | null>(ballotRs.rows[0].data_json, null);
        }
      }

      res.json({ config, ownBallot, totyVotingDeadline, totyRevealAt });
    } catch (err) {
      console.error('[Turso] GET /toty/public failed:', err);
      res.status(500).json({ error: 'No se pudo cargar la configuración de TOTYs.' });
    }
  });

  // Public TOTY Reveal payload (strictly gated until admin enables isPublic; never exposes voter UIDs or player PII)
  router.get('/toty/reveal-public', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const settingsRs = await client.execute({
        sql: "SELECT data_json FROM settings WHERE id = 'tournament' LIMIT 1",
        args: [],
      });
      const settingsObj =
        settingsRs.rows.length > 0
          ? safeParseJson<{ totyRevealConfig?: Partial<TournamentState['totyRevealConfig']> }>(
              settingsRs.rows[0].data_json,
              {}
            )
          : {};
      const revealIsPublic = isTotyRevealPublic(settingsObj.totyRevealConfig);

      if (!revealIsPublic) {
        const authed = await tryOptionalAuth(req, verifyFirebaseIdToken);
        const actor = authed ? await resolveActorProfile(client, authed) : null;
        if (!actor || !isAdminOrModeratorRole(actor.role)) {
          res.setHeader('Cache-Control', 'no-store');
          res.status(403).json({
            error: 'La revelación oficial de los TOTYs aún no ha sido publicada.',
            isPublic: false,
          });
          return;
        }
      }

      const [ballotsRs, configsRs, playerCardsRs, teamsRs, matchesRs, playersRs] = await client.batch(
        [
          { sql: 'SELECT data_json FROM toty_ballots ORDER BY updated_at DESC', args: [] },
          { sql: 'SELECT discipline_id, data_json FROM toty_configs', args: [] },
          { sql: 'SELECT player_id, content_hash FROM toty_player_cards', args: [] },
          { sql: 'SELECT data_json FROM teams', args: [] },
          { sql: 'SELECT data_json FROM matches', args: [] },
          { sql: 'SELECT data_json FROM players', args: [] },
        ],
        'read'
      );

      const ballots = ballotsRs.rows
        .map((r) => safeParseJson<TotyBallotRecord | null>(r.data_json, null))
        .filter((b): b is TotyBallotRecord => Boolean(b));

      const configs: Partial<Record<DisciplineId, DisciplineTotyConfig>> = {};
      for (const row of configsRs.rows) {
        const d = String(row.discipline_id);
        if (isValidDisciplineId(d)) {
          const parsed = safeParseJson<DisciplineTotyConfig | null>(row.data_json, null);
          if (parsed) configs[d] = parsed;
        }
      }

      const playerCards: Record<string, string> = {};
      for (const row of playerCardsRs.rows) {
        const pid = String(row.player_id || '').trim();
        const hash = String(row.content_hash || '').trim();
        if (pid && hash) {
          playerCards[pid] = buildTotyPlayerCardApiUrl(pid, hash);
        }
      }

      const teams = teamsRs.rows
        .map((r) => safeParseJson<Team | null>(r.data_json, null))
        .filter((t): t is Team => Boolean(t))
        .map((t) => {
          const clean = stripTeamPrivateFields(t);
          const publicEscudo = toPublicTeamCrestUrl(clean.id, clean.escudo);
          return publicEscudo ? { ...clean, escudo: publicEscudo } : { ...clean, escudo: undefined };
        });

      const matches = matchesRs.rows
        .map((r) => safeParseJson<Match | null>(r.data_json, null))
        .filter((m): m is Match => Boolean(m));

      const players = playersRs.rows
        .map((r) => safeParseJson<Player | null>(r.data_json, null))
        .filter((p): p is Player => Boolean(p))
        .map((p) => {
          const stripped = stripPlayerPii(p);
          if (stripped.fotografia && stripped.fotografia.startsWith('data:')) {
            return { ...stripped, fotografia: '' };
          }
          return stripped;
        });

      const lineups = {} as Record<DisciplineId, TotyRevealDisciplineLineup>;
      for (const discId of ALL_DISCIPLINE_IDS) {
        lineups[discId] = buildTotyRevealLineupForDiscipline({
          disciplineId: discId,
          sportType: DISCIPLINE_SPORT_TYPE_MAP[discId],
          ballots,
          players,
          teams,
          matches,
          totyConfig: configs[discId] ?? null,
          playerCardImages: playerCards,
        });
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        isPublic: revealIsPublic,
        revealConfig: toPublicTotyRevealConfig(settingsObj.totyRevealConfig),
        playerCards,
        lineups,
      });
    } catch (err) {
      console.error('[Turso] GET /toty/reveal-public failed:', err);
      res.status(500).json({ error: 'No se pudo cargar la revelación oficial de los TOTYs.' });
    }
  });

  router.get('/toty/admin-all', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede ver el recuento completo de TOTYs.' });
        return;
      }
      const [ballotsRs, configsRs, playerCardsRs] = await client.batch(
        [
          { sql: 'SELECT data_json FROM toty_ballots ORDER BY updated_at DESC', args: [] },
          { sql: 'SELECT discipline_id, data_json FROM toty_configs', args: [] },
          { sql: 'SELECT player_id, content_hash FROM toty_player_cards', args: [] },
        ],
        'read'
      );
      const ballots = ballotsRs.rows
        .map((r) => safeParseJson<TotyBallotRecord | null>(r.data_json, null))
        .filter((b): b is TotyBallotRecord => Boolean(b));
      const configs: Partial<Record<DisciplineId, DisciplineTotyConfig>> = {};
      for (const row of configsRs.rows) {
        const d = String(row.discipline_id);
        if (isValidDisciplineId(d)) {
          const parsed = safeParseJson<DisciplineTotyConfig | null>(row.data_json, null);
          if (parsed) configs[d] = parsed;
        }
      }
      const playerCards: Record<string, string> = {};
      for (const row of playerCardsRs.rows) {
        const pid = String(row.player_id || '').trim();
        const hash = String(row.content_hash || '').trim();
        if (pid && hash) {
          playerCards[pid] = buildTotyPlayerCardApiUrl(pid, hash);
        }
      }
      res.json({ ballots, configs, playerCards });
    } catch (err) {
      console.error('[Turso] GET /toty/admin-all failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el panel TOTY.' });
    }
  });

  // -------------------------------------------------------------------------
  // 4. Auth Profile Sync, Preferences, Users & Referee Roster
  // -------------------------------------------------------------------------
  router.post('/auth/sync', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const uid = req.firebaseUser.uid;
      const email = (req.firebaseUser.email || '').trim().toLowerCase();
      const bodyName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
      const bodyPhoto = typeof req.body?.photoURL === 'string' ? req.body.photoURL.trim() : '';
      const now = new Date().toISOString();

      const existing = await fetchUserProfile(client, uid);
      const authoritativeRole = resolveBootstrapRole(email, existing?.role);

      const profile: AppUserProfile = existing
        ? {
            ...existing,
            uid,
            email: email || existing.email,
            displayName: existing.displayName || bodyName || req.firebaseUser.name || 'Usuario UFRO',
            photoURL: bodyPhoto || req.firebaseUser.picture || existing.photoURL,
            role: authoritativeRole,
            authSource: 'google',
            updatedAt: now,
          }
        : {
            uid,
            displayName: bodyName || req.firebaseUser.name || email.split('@')[0] || 'Usuario UFRO',
            email,
            photoURL: bodyPhoto || req.firebaseUser.picture || undefined,
            role: authoritativeRole,
            favoriteTeamIds: [],
            notificationsEnabled: true,
            authSource: 'google',
            createdAt: now,
            updatedAt: now,
          };

      await client.execute({
        sql: `INSERT INTO users (uid, email, display_name, role, delegated_team_id, linked_player_id, data_json, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(uid) DO UPDATE SET
                email = excluded.email,
                display_name = excluded.display_name,
                role = excluded.role,
                delegated_team_id = excluded.delegated_team_id,
                linked_player_id = excluded.linked_player_id,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [
          profile.uid,
          profile.email,
          profile.displayName,
          profile.role,
          profile.delegatedTeamId ?? null,
          profile.linkedPlayerId ?? null,
          JSON.stringify(profile),
          profile.createdAt,
          now,
        ],
      });

      res.json({ profile });
    } catch (err) {
      console.error('[Turso] POST /auth/sync failed:', err);
      res.status(500).json({ error: 'No se pudo sincronizar el perfil de usuario.' });
    }
  });

  router.patch('/auth/preferences', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const existing = await resolveActorProfile(client, req.firebaseUser);
      if (!existing) {
        res.status(404).json({ error: 'Perfil no encontrado.' });
        return;
      }
      const patch = req.body || {};
      const now = new Date().toISOString();
      const updated: AppUserProfile = {
        ...existing,
        favoriteTeamIds: Array.isArray(patch.favoriteTeamIds)
          ? patch.favoriteTeamIds.filter((x: unknown) => typeof x === 'string').slice(0, 40)
          : existing.favoriteTeamIds,
        notificationsEnabled:
          typeof patch.notificationsEnabled === 'boolean'
            ? patch.notificationsEnabled
            : existing.notificationsEnabled,
        displayName:
          typeof patch.displayName === 'string' && patch.displayName.trim()
            ? patch.displayName.trim().slice(0, 120)
            : existing.displayName,
        fechaNacimiento:
          typeof patch.fechaNacimiento === 'string'
            ? patch.fechaNacimiento.trim().slice(0, 20)
            : existing.fechaNacimiento,
        carrera:
          typeof patch.carrera === 'string' ? patch.carrera.trim().slice(0, 120) : existing.carrera,
        facultad:
          typeof patch.facultad === 'string' ? patch.facultad.trim().slice(0, 120) : existing.facultad,
        telefono:
          typeof patch.telefono === 'string' ? patch.telefono.trim().slice(0, 30) : existing.telefono,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO users (uid, email, display_name, role, delegated_team_id, linked_player_id, data_json, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(uid) DO UPDATE SET
                display_name = excluded.display_name,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [
          updated.uid,
          updated.email,
          updated.displayName,
          updated.role,
          updated.delegatedTeamId ?? null,
          updated.linkedPlayerId ?? null,
          JSON.stringify(updated),
          updated.createdAt,
          now,
        ],
      });

      res.json({ profile: updated });
    } catch (err) {
      console.error('[Turso] PATCH /auth/preferences failed:', err);
      res.status(500).json({ error: 'No se pudieron guardar tus preferencias.' });
    }
  });

  router.get('/users', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede listar usuarios.' });
        return;
      }
      const rs = await client.execute({
        sql: 'SELECT data_json FROM users ORDER BY display_name ASC',
        args: [],
      });
      const users = rs.rows
        .map((r) => safeParseJson<AppUserProfile | null>(r.data_json, null))
        .filter((u): u is AppUserProfile => Boolean(u));
      res.json({ users });
    } catch (err) {
      console.error('[Turso] GET /users failed:', err);
      res.status(500).json({ error: 'No se pudo cargar la lista de usuarios.' });
    }
  });

  router.get('/referee-roster', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isRefereeOrAdminRole(actor.role)) {
        res.status(403).json({ error: 'Permisos insuficientes para consultar el padrón arbitral.' });
        return;
      }
      const rs = await client.execute({
        sql: `SELECT uid, display_name, role, updated_at FROM users
              WHERE role IN ('arbitro', 'jefe_arbitros_futbol', 'jefe_arbitros_basquetbol', 'jefe_arbitros_voleibol')
              ORDER BY display_name ASC`,
        args: [],
      });
      const roster: RefereeRosterEntry[] = rs.rows.map((r) => ({
        uid: String(r.uid),
        displayName: String(r.display_name || 'Árbitro UFRO'),
        role: String(r.role) as RefereeRosterEntry['role'],
        updatedAt: String(r.updated_at || ''),
      }));
      res.json({ roster });
    } catch (err) {
      console.error('[Turso] GET /referee-roster failed:', err);
      res.status(500).json({ error: 'No se pudo cargar el padrón arbitral.' });
    }
  });

  router.patch('/users/:uid/role', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const targetUid = String(req.params.uid || '').trim();
    if (!isValidEntityId(targetUid)) {
      res.status(400).json({ error: 'UID de usuario inválido.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administradores o moderadores pueden modificar roles.' });
        return;
      }
      const nextRole = req.body?.role;
      if (!isValidUserRole(nextRole)) {
        res.status(400).json({ error: 'Rol de usuario inválido.' });
        return;
      }
      if (actor.role === 'moderador' && (nextRole === 'admin' || nextRole === 'moderador')) {
        res.status(403).json({ error: 'Un moderador no puede asignar roles de administrador o moderador.' });
        return;
      }
      const existing = await fetchUserProfile(client, targetUid);
      if (!existing) {
        res.status(404).json({ error: 'Usuario destino no encontrado.' });
        return;
      }
      if (actor.role === 'moderador' && existing.role === 'admin') {
        res.status(403).json({ error: 'No puedes modificar el rol de un administrador.' });
        return;
      }

      const now = new Date().toISOString();
      const delegatedTeamId =
        nextRole === 'delegado' && typeof req.body?.delegatedTeamId === 'string' && req.body.delegatedTeamId.trim()
          ? req.body.delegatedTeamId.trim()
          : undefined;
      const linkedPlayerId =
        typeof req.body?.linkedPlayerId === 'string'
          ? req.body.linkedPlayerId.trim() || undefined
          : existing.linkedPlayerId;

      const updated: AppUserProfile = {
        ...existing,
        role: nextRole as UserRole,
        delegatedTeamId,
        linkedPlayerId,
        updatedAt: now,
      };

      await client.execute({
        sql: `UPDATE users SET role = ?, delegated_team_id = ?, linked_player_id = ?, data_json = ?, updated_at = ? WHERE uid = ?`,
        args: [
          updated.role,
          updated.delegatedTeamId ?? null,
          updated.linkedPlayerId ?? null,
          JSON.stringify(updated),
          now,
          targetUid,
        ],
      });

      res.json({ profile: updated });
    } catch (err) {
      console.error('[Turso] PATCH /users/:uid/role failed:', err);
      res.status(500).json({ error: 'No se pudo actualizar el rol del usuario.' });
    }
  });

  router.get('/users/activity', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede consultar la actividad de usuarios.' });
        return;
      }

      const [totyRs, mvpRs, champRs, posRs] = await client.batch(
        [
          { sql: 'SELECT voter_uid, COUNT(*) AS cnt FROM toty_ballots GROUP BY voter_uid', args: [] },
          { sql: 'SELECT voter_uid, COUNT(*) AS cnt FROM mvp_votes GROUP BY voter_uid', args: [] },
          { sql: 'SELECT voter_uid, COUNT(*) AS cnt FROM championship_mvp_votes GROUP BY voter_uid', args: [] },
          { sql: 'SELECT voter_uid, COUNT(*) AS cnt FROM position_award_votes GROUP BY voter_uid', args: [] },
        ],
        'read'
      );

      const activityByUid: Record<string, UserActivitySummary> = {};
      const ensureEntry = (uid: string): UserActivitySummary => {
        if (!activityByUid[uid]) {
          activityByUid[uid] = {
            totyBallots: 0,
            mvpVotes: 0,
            championshipMvpVotes: 0,
            positionAwardVotes: 0,
            totalVotes: 0,
          };
        }
        return activityByUid[uid];
      };

      const mergeRows = (
        rows: Array<Record<string, unknown>>,
        field: keyof Omit<UserActivitySummary, 'totalVotes'>
      ) => {
        for (const row of rows) {
          const uid = String(row.voter_uid || '').trim();
          const cnt = Number(row.cnt || 0);
          if (!uid || !Number.isFinite(cnt) || cnt <= 0) continue;
          const entry = ensureEntry(uid);
          entry[field] = Math.trunc(cnt);
          entry.totalVotes =
            entry.totyBallots +
            entry.mvpVotes +
            entry.championshipMvpVotes +
            entry.positionAwardVotes;
        }
      };

      mergeRows(totyRs.rows as unknown as Array<Record<string, unknown>>, 'totyBallots');
      mergeRows(mvpRs.rows as unknown as Array<Record<string, unknown>>, 'mvpVotes');
      mergeRows(champRs.rows as unknown as Array<Record<string, unknown>>, 'championshipMvpVotes');
      mergeRows(posRs.rows as unknown as Array<Record<string, unknown>>, 'positionAwardVotes');

      res.json({ activityByUid });
    } catch (err) {
      console.error('[Turso] GET /users/activity failed:', err);
      res.status(500).json({ error: 'No se pudo consultar la actividad de votación por usuario.' });
    }
  });

  router.delete('/users/:uid', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const targetUid = String(req.params.uid || '').trim();
    if (!isValidEntityId(targetUid)) {
      res.status(400).json({ error: 'UID de usuario inválido.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || actor.role !== 'admin') {
        res.status(403).json({ error: 'Solo un Administrador general puede eliminar usuarios.' });
        return;
      }
      const existing = await fetchUserProfile(client, targetUid);
      if (!existing) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }
      const check = validateUserDeletion(actor, existing);
      if (!check.allowed) {
        res.status(403).json({ error: check.error || 'No se puede eliminar este usuario.' });
        return;
      }

      const purgeVotes =
        req.body?.purgeVotes !== false &&
        req.query.purgeVotes !== '0' &&
        req.query.purgeVotes !== 'false';

      const stmts: Array<{ sql: string; args: InValue[] }> = [
        { sql: 'DELETE FROM users WHERE uid = ?', args: [targetUid] },
      ];
      if (purgeVotes) {
        stmts.push(
          { sql: 'DELETE FROM toty_ballots WHERE voter_uid = ?', args: [targetUid] },
          { sql: 'DELETE FROM mvp_votes WHERE voter_uid = ?', args: [targetUid] },
          { sql: 'DELETE FROM championship_mvp_votes WHERE voter_uid = ?', args: [targetUid] },
          { sql: 'DELETE FROM position_award_votes WHERE voter_uid = ?', args: [targetUid] }
        );
      }

      await client.batch(stmts, 'write');
      res.json({ ok: true, deletedUid: targetUid, purgedVotes: purgeVotes });
    } catch (err) {
      console.error('[Turso] DELETE /users/:uid failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar el usuario.' });
    }
  });

  router.post('/users/bulk-delete', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || actor.role !== 'admin') {
        res.status(403).json({ error: 'Solo un Administrador general puede limpiar cuentas.' });
        return;
      }
      const rawUids = Array.isArray(req.body?.uids) ? (req.body.uids as unknown[]) : [];
      const uniqueUids = Array.from(
        new Set(
          rawUids
            .filter((u): u is string => typeof u === 'string')
            .map((u) => u.trim())
            .filter(isValidEntityId)
        )
      ).slice(0, 100);

      if (uniqueUids.length === 0) {
        res.status(400).json({ error: 'Debes seleccionar al menos una cuenta válida para eliminar.' });
        return;
      }

      const purgeVotes = req.body?.purgeVotes !== false;
      const placeholders = uniqueUids.map(() => '?').join(', ');
      const existingRs = await client.execute({
        sql: `SELECT uid, data_json FROM users WHERE uid IN (${placeholders})`,
        args: uniqueUids,
      });

      const foundByUid = new Map<string, AppUserProfile>();
      for (const row of existingRs.rows) {
        const parsed = safeParseJson<AppUserProfile | null>(row.data_json, null);
        if (parsed?.uid) foundByUid.set(parsed.uid, parsed);
      }

      const deletedUids: string[] = [];
      const skippedUids: string[] = [];

      for (const uid of uniqueUids) {
        const target = foundByUid.get(uid);
        if (!target) {
          skippedUids.push(uid);
          continue;
        }
        const check = validateUserDeletion(actor, target);
        if (!check.allowed) {
          skippedUids.push(uid);
          continue;
        }
        deletedUids.push(uid);
      }

      if (deletedUids.length === 0) {
        res.status(400).json({
          error: 'Ninguna de las cuentas seleccionadas pudo eliminarse (cuentas protegidas o inexistentes).',
          deletedUids: [],
          skippedUids,
        });
        return;
      }

      const stmts: Array<{ sql: string; args: InValue[] }> = [];
      for (const uid of deletedUids) {
        stmts.push({ sql: 'DELETE FROM users WHERE uid = ?', args: [uid] });
        if (purgeVotes) {
          stmts.push(
            { sql: 'DELETE FROM toty_ballots WHERE voter_uid = ?', args: [uid] },
            { sql: 'DELETE FROM mvp_votes WHERE voter_uid = ?', args: [uid] },
            { sql: 'DELETE FROM championship_mvp_votes WHERE voter_uid = ?', args: [uid] },
            { sql: 'DELETE FROM position_award_votes WHERE voter_uid = ?', args: [uid] }
          );
        }
      }

      for (let i = 0; i < stmts.length; i += 60) {
        await client.batch(stmts.slice(i, i + 60), 'write');
      }

      res.json({
        ok: true,
        deletedUids,
        skippedUids,
        purgedVotes: purgeVotes,
      });
    } catch (err) {
      console.error('[Turso] POST /users/bulk-delete failed:', err);
      res.status(500).json({ error: 'No se pudo completar la limpieza de cuentas.' });
    }
  });

  // -------------------------------------------------------------------------
  // 5. Settings & Discipline Configs (Admin/Moderator)
  // -------------------------------------------------------------------------
  router.put('/settings', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede actualizar la configuración del torneo.' });
        return;
      }
      const existingRs = await client.execute({
        sql: 'SELECT data_json FROM settings WHERE id = ? LIMIT 1',
        args: ['tournament'],
      });
      const existing =
        existingRs.rows.length > 0
          ? safeParseJson<Record<string, unknown>>(existingRs.rows[0].data_json, {})
          : {};
      const incomingBody = (req.body || {}) as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...existing, ...incomingBody };
      if ('temporada' in incomingBody) {
        const rawSeason = String(incomingBody.temporada ?? '').trim();
        const seasonNum = Number(rawSeason);
        if (!/^20\d{2}$/.test(rawSeason) || !Number.isInteger(seasonNum) || seasonNum < 2024 || seasonNum > 2035) {
          res.status(400).json({ error: 'Temporada inválida. Usa un año de 4 dígitos (por ejemplo 2026 o 2027).' });
          return;
        }
        merged.temporada = rawSeason;
      }
      if ('seasonLaunchDateISO' in incomingBody) {
        const rawLaunch = incomingBody.seasonLaunchDateISO;
        if (rawLaunch === null || rawLaunch === '') {
          delete merged.seasonLaunchDateISO;
        } else if (typeof rawLaunch === 'string' && Number.isFinite(Date.parse(rawLaunch.trim()))) {
          merged.seasonLaunchDateISO = new Date(Date.parse(rawLaunch.trim())).toISOString();
        } else {
          res.status(400).json({ error: 'Fecha y hora de lanzamiento de temporada inválida.' });
          return;
        }
      }
      if ('totyVotingDeadline' in incomingBody) {
        const rawDeadline = incomingBody.totyVotingDeadline;
        if (rawDeadline === null || rawDeadline === '') {
          delete merged.totyVotingDeadline;
        } else if (typeof rawDeadline === 'string' && parseTotyDeadlineMs(rawDeadline) !== null) {
          merged.totyVotingDeadline = new Date(parseTotyDeadlineMs(rawDeadline)!).toISOString();
        } else {
          res.status(400).json({ error: 'Fecha y hora de cierre TOTY inválida.' });
          return;
        }
      }
      if ('totyRevealAt' in incomingBody) {
        const rawReveal = incomingBody.totyRevealAt;
        if (rawReveal === null || rawReveal === '') {
          delete merged.totyRevealAt;
        } else if (typeof rawReveal === 'string') {
          const check = validateTotyRevealSchedule(
            rawReveal,
            typeof merged.totyVotingDeadline === 'string' ? merged.totyVotingDeadline : null
          );
          if (!check.valid || !check.normalizedIso) {
            res.status(400).json({ error: check.error || 'Fecha y hora de revelación TOTY inválida.' });
            return;
          }
          merged.totyRevealAt = check.normalizedIso;
        } else {
          res.status(400).json({ error: 'Fecha y hora de revelación TOTY inválida.' });
          return;
        }
      }
      if ('votingSections' in incomingBody) {
        const parsedSections = parseVotingSectionsPayload(incomingBody.votingSections);
        if (!parsedSections) {
          res.status(400).json({ error: 'Configuración de secciones de votación inválida.' });
          return;
        }
        merged.votingSections = parsedSections;
      }
      if ('totyRevealConfig' in incomingBody) {
        const resolvedReveal = resolveTotyRevealConfigOnSave(
          incomingBody.totyRevealConfig,
          existing.totyRevealConfig as Partial<TournamentState['totyRevealConfig']> | undefined
        );
        if (!resolvedReveal.ok) {
          res.status(400).json({ error: resolvedReveal.error });
          return;
        }
        merged.totyRevealConfig = resolvedReveal.config;
      }
      if ('homeBlocks' in incomingBody) {
        const checkedBlocks = validateHomeBlocksConfigOnSave(incomingBody.homeBlocks);
        if (!checkedBlocks.ok) {
          res.status(400).json({ error: checkedBlocks.error });
          return;
        }
        merged.homeBlocks = checkedBlocks.config;
      }
      const now = new Date().toISOString();
      if ('ovrConfig' in incomingBody) {
        const checkedOvr = validateOvrCalibrationConfig(incomingBody.ovrConfig);
        if (!checkedOvr.ok) {
          res.status(400).json({ error: checkedOvr.error });
          return;
        }
        const prevOvr = normalizeOvrCalibrationConfig(
          existing.ovrConfig as Partial<TournamentState['ovrConfig']> | undefined
        );
        merged.ovrConfig = {
          ...checkedOvr.config,
          revision: prevOvr.revision + 1,
          updatedAt: now,
        };
      }

      await client.execute({
        sql: `INSERT INTO settings (id, data_json, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
        args: ['tournament', JSON.stringify(merged), now],
      });
      res.json({
        ok: true,
        ...(typeof merged.temporada === 'string' ? { temporada: merged.temporada } : {}),
        seasonLaunchDateISO:
          typeof merged.seasonLaunchDateISO === 'string' ? merged.seasonLaunchDateISO : null,
        ...(merged.totyRevealConfig
          ? {
              totyRevealConfig: toPublicTotyRevealConfig(
                merged.totyRevealConfig as Partial<TournamentState['totyRevealConfig']>
              ),
            }
          : {}),
        ...(merged.homeBlocks
          ? {
              homeBlocks: normalizeHomeBlocksConfig(merged.homeBlocks),
            }
          : {}),
        ...(merged.ovrConfig
          ? {
              ovrConfig: normalizeOvrCalibrationConfig(
                merged.ovrConfig as Partial<TournamentState['ovrConfig']>
              ),
            }
          : {}),
        ...(merged.homeFeatured ? { homeFeatured: merged.homeFeatured } : {}),
      });
    } catch (err) {
      console.error('[Turso] PUT /settings failed:', err);
      res.status(500).json({ error: 'No se pudo guardar la configuración.' });
    }
  });

  router.put('/configs/:disciplineId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const discId = String(req.params.disciplineId || '');
    if (!isValidDisciplineId(discId)) {
      res.status(400).json({ error: 'Disciplina inválida.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede modificar el formato de disciplina.' });
        return;
      }
      const config = { ...(req.body || {}), disciplineId: discId };
      const now = new Date().toISOString();
      await client.execute({
        sql: `INSERT INTO configs (discipline_id, data_json, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(discipline_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
        args: [discId, JSON.stringify(config), now],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PUT /configs failed:', err);
      res.status(500).json({ error: 'No se pudo guardar la configuración de disciplina.' });
    }
  });

  router.post('/configs/ensure', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede inicializar configuraciones.' });
        return;
      }
      const incoming = (req.body?.configs || {}) as Record<string, DisciplineFormatConfig>;
      const existingRs = await client.execute({ sql: 'SELECT discipline_id FROM configs', args: [] });
      const existingSet = new Set(existingRs.rows.map((r) => String(r.discipline_id)));
      const now = new Date().toISOString();
      const stmts = ALL_DISCIPLINE_IDS.filter((id) => !existingSet.has(id) && incoming[id]).map((id) => ({
        sql: `INSERT OR IGNORE INTO configs (discipline_id, data_json, updated_at) VALUES (?, ?, ?)`,
        args: [id, JSON.stringify({ ...incoming[id], disciplineId: id }), now],
      }));
      if (stmts.length > 0) {
        await client.batch(stmts, 'write');
      }
      res.json({ ok: true, created: stmts.length });
    } catch (err) {
      console.error('[Turso] POST /configs/ensure failed:', err);
      res.status(500).json({ error: 'No se pudieron inicializar las configuraciones.' });
    }
  });

  // -------------------------------------------------------------------------
  // 6. Teams CRUD & Bulk Update
  // -------------------------------------------------------------------------
  router.put('/teams/:teamId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const teamId = String(req.params.teamId || '').trim();
    const team = req.body?.team as Team | undefined;
    const isNew = Boolean(req.body?.isNew);
    if (!isValidEntityId(teamId) || !team || !isValidDisciplineId(team.disciplineId)) {
      res.status(400).json({ error: 'Datos de equipo inválidos.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Autenticación requerida.' });
        return;
      }

      const existingTeamRs = await client.execute({
        sql: 'SELECT data_json, created_by_uid FROM teams WHERE id = ? LIMIT 1',
        args: [teamId],
      });
      const existingTeam =
        existingTeamRs.rows.length > 0
          ? safeParseJson<Team | null>(existingTeamRs.rows[0].data_json, null)
          : null;
      const existingCreatedByUid =
        existingTeamRs.rows.length > 0
          ? String(existingTeamRs.rows[0].created_by_uid || existingTeam?.createdByUid || '')
          : '';

      let allowed = isAdminOrModeratorRole(actor.role);
      if (
        !allowed &&
        actor.role === 'delegado' &&
        (actor.delegatedTeamId === teamId ||
          (existingCreatedByUid !== '' && existingCreatedByUid === actor.uid))
      ) {
        allowed = true;
      }
      if (!allowed && isNew && existingTeamRs.rows.length === 0) {
        const cfgRs = await client.execute({
          sql: 'SELECT data_json FROM configs WHERE discipline_id = ? LIMIT 1',
          args: [team.disciplineId],
        });
        const cfg =
          cfgRs.rows.length > 0
            ? safeParseJson<DisciplineFormatConfig | null>(cfgRs.rows[0].data_json, null)
            : null;
        if (cfg?.inscripcionesAbiertas) allowed = true;
      }
      if (!allowed) {
        res.status(403).json({ error: 'No tienes permisos para crear o editar este equipo.' });
        return;
      }

      const escudoResolution = resolveTeamEscudoOnSave(team.escudo, existingTeam?.escudo, {
        allowClear: true,
      });
      if (!escudoResolution.ok) {
        res.status(400).json({ error: escudoResolution.error });
        return;
      }

      const now = new Date().toISOString();
      const sanitizedTeam: Team = {
        ...existingTeam,
        ...team,
        id: teamId,
        nombre: String(team.nombre || '').trim().slice(0, 120),
        sigla: String(team.sigla || '').trim().toUpperCase().slice(0, 8),
        escudo: escudoResolution.escudo,
        createdByUid: existingCreatedByUid || team.createdByUid || actor.uid,
      };
      if (sanitizedTeam.escudo === undefined) {
        delete sanitizedTeam.escudo;
      }

      await client.execute({
        sql: `INSERT INTO teams (id, discipline_id, nombre, data_json, created_by_uid, updated_at)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                discipline_id = excluded.discipline_id,
                nombre = excluded.nombre,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [
          sanitizedTeam.id,
          sanitizedTeam.disciplineId,
          sanitizedTeam.nombre,
          JSON.stringify(sanitizedTeam),
          sanitizedTeam.createdByUid || actor.uid,
          now,
        ],
      });
      res.json({
        ok: true,
        escudo: toPublicTeamCrestUrl(sanitizedTeam.id, sanitizedTeam.escudo) ?? null,
      });
    } catch (err) {
      console.error('[Turso] PUT /teams/:teamId failed:', err);
      res.status(500).json({ error: 'No se pudo guardar el equipo.' });
    }
  });

  router.post('/teams/batch', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede importar equipos por lote.' });
        return;
      }
      const incomingTeams = Array.isArray(req.body?.teams) ? (req.body.teams as Team[]) : [];
      if (incomingTeams.length === 0) {
        res.json({ ok: true, savedCount: 0, skippedCount: 0 });
        return;
      }
      if (incomingTeams.length > 150) {
        res.status(400).json({ error: 'Máximo 150 equipos por lote.' });
        return;
      }

      const validIds = Array.from(
        new Set(
          incomingTeams
            .map((t) => String(t?.id || '').trim())
            .filter((id) => isValidEntityId(id))
        )
      );
      const existingById = new Map<string, Team>();
      if (validIds.length > 0) {
        const placeholders = validIds.map(() => '?').join(', ');
        const existingRs = await client.execute({
          sql: `SELECT id, data_json FROM teams WHERE id IN (${placeholders})`,
          args: validIds,
        });
        for (const row of existingRs.rows) {
          const parsed = safeParseJson<Team | null>(row.data_json, null);
          if (parsed?.id) existingById.set(parsed.id, parsed);
        }
      }

      const now = new Date().toISOString();
      const stmts: Array<{ sql: string; args: InValue[] }> = [];
      let skippedCount = 0;

      for (const team of incomingTeams) {
        const teamId = String(team?.id || '').trim();
        if (!isValidEntityId(teamId) || !isValidDisciplineId(team?.disciplineId)) {
          skippedCount++;
          continue;
        }
        const existingTeam = existingById.get(teamId);
        const escudoRes = resolveTeamEscudoOnSave(team.escudo, existingTeam?.escudo, {
          allowClear: false,
        });
        const resolvedEscudo = escudoRes.ok ? escudoRes.escudo : existingTeam?.escudo;

        const sanitizedTeam: Team = {
          ...existingTeam,
          ...team,
          id: teamId,
          nombre: String(team.nombre || '').trim().slice(0, 120),
          sigla: String(team.sigla || '').trim().toUpperCase().slice(0, 8),
          escudo: resolvedEscudo,
          createdByUid: existingTeam?.createdByUid || team.createdByUid || actor.uid,
        };
        if (sanitizedTeam.escudo === undefined) {
          delete sanitizedTeam.escudo;
        }
        stmts.push({
          sql: `INSERT INTO teams (id, discipline_id, nombre, data_json, created_by_uid, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  discipline_id = excluded.discipline_id,
                  nombre = excluded.nombre,
                  data_json = excluded.data_json,
                  updated_at = excluded.updated_at`,
          args: [
            sanitizedTeam.id,
            sanitizedTeam.disciplineId,
            sanitizedTeam.nombre,
            JSON.stringify(sanitizedTeam),
            sanitizedTeam.createdByUid || actor.uid,
            now,
          ],
        });
      }

      for (let i = 0; i < stmts.length; i += 80) {
        await client.batch(stmts.slice(i, i + 80), 'write');
      }

      res.json({ ok: true, savedCount: stmts.length, skippedCount });
    } catch (err) {
      console.error('[Turso] POST /teams/batch failed:', err);
      res.status(500).json({ error: 'No se pudo guardar el lote de equipos.' });
    }
  });

  router.post('/teams/bulk', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede actualizar equipos masivamente.' });
        return;
      }
      const teams = Array.isArray(req.body?.teams) ? (req.body.teams as Team[]) : [];
      const clearLogros = Boolean(req.body?.clearLogros);
      const clearAnioFundacion = Boolean(req.body?.clearAnioFundacion);
      const clubName = typeof req.body?.clubName === 'string' ? req.body.clubName : undefined;
      if (teams.length === 0) {
        res.json({ updatedCount: 0 });
        return;
      }

      const validTeams = teams.filter((t) => isValidEntityId(t.id) && isValidDisciplineId(t.disciplineId));
      const existingById = new Map<string, Team>();
      if (validTeams.length > 0) {
        const ids = Array.from(new Set(validTeams.map((t) => t.id)));
        const placeholders = ids.map(() => '?').join(', ');
        const existingRs = await client.execute({
          sql: `SELECT id, data_json FROM teams WHERE id IN (${placeholders})`,
          args: ids,
        });
        for (const row of existingRs.rows) {
          const parsed = safeParseJson<Team | null>(row.data_json, null);
          if (parsed?.id) existingById.set(parsed.id, parsed);
        }
      }

      const now = new Date().toISOString();
      const stmts = validTeams.map((team) => {
        const existingTeam = existingById.get(team.id);
        const escudoRes = resolveTeamEscudoOnSave(team.escudo, existingTeam?.escudo, {
          allowClear: false,
        });
        const resolvedEscudo = escudoRes.ok ? escudoRes.escudo : existingTeam?.escudo;
        const nextTeam: Team = {
          ...existingTeam,
          ...team,
          escudo: resolvedEscudo,
          ...(clearLogros ? { logrosAnteriores: '' } : {}),
          ...(clearAnioFundacion ? { anioFundacion: undefined } : {}),
          ...(clubName !== undefined ? { clubName: clubName.trim().slice(0, 120) } : {}),
        };
        if (nextTeam.escudo === undefined) {
          delete nextTeam.escudo;
        }
        return {
          sql: `INSERT INTO teams (id, discipline_id, nombre, data_json, created_by_uid, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  discipline_id = excluded.discipline_id,
                  nombre = excluded.nombre,
                  data_json = excluded.data_json,
                  updated_at = excluded.updated_at`,
          args: [
            nextTeam.id,
            nextTeam.disciplineId,
            nextTeam.nombre,
            JSON.stringify(nextTeam),
            existingTeam?.createdByUid || nextTeam.createdByUid || actor.uid,
            now,
          ] as InValue[],
        };
      });
      for (let i = 0; i < stmts.length; i += 80) {
        await client.batch(stmts.slice(i, i + 80), 'write');
      }
      res.json({ updatedCount: stmts.length });
    } catch (err) {
      console.error('[Turso] POST /teams/bulk failed:', err);
      res.status(500).json({ error: 'No se pudo completar la actualización masiva de equipos.' });
    }
  });

  router.delete('/teams/:teamId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const teamId = String(req.params.teamId || '').trim();
    if (!isValidEntityId(teamId)) {
      res.status(400).json({ error: 'ID de equipo inválido.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede eliminar equipos.' });
        return;
      }
      const stmts: Array<{ sql: string; args: InValue[] }> = [
        { sql: 'DELETE FROM teams WHERE id = ?', args: [teamId] },
        { sql: 'DELETE FROM player_private WHERE team_id = ?', args: [teamId] },
        { sql: 'DELETE FROM players WHERE team_id = ?', args: [teamId] },
        { sql: 'DELETE FROM matches WHERE home_team_id = ? OR away_team_id = ?', args: [teamId, teamId] },
      ];
      const extraPlayerIds = Array.isArray(req.body?.playerIds)
        ? (req.body.playerIds as unknown[]).filter(isValidEntityId).slice(0, 120)
        : [];
      const extraMatchIds = Array.isArray(req.body?.matchIds)
        ? (req.body.matchIds as unknown[]).filter(isValidEntityId).slice(0, 200)
        : [];
      for (const pid of extraPlayerIds) {
        stmts.push({ sql: 'DELETE FROM players WHERE id = ?', args: [pid] });
        stmts.push({ sql: 'DELETE FROM player_private WHERE player_id = ?', args: [pid] });
      }
      for (const mid of extraMatchIds) {
        stmts.push({ sql: 'DELETE FROM matches WHERE id = ?', args: [mid] });
      }
      await client.batch(stmts, 'write');
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] DELETE /teams/:teamId failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar el equipo.' });
    }
  });

  // -------------------------------------------------------------------------
  // 7. Players CRUD, Stats Update & Isolated PII Storage
  // -------------------------------------------------------------------------
  router.post('/players/batch', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede importar jugadores por lote.' });
        return;
      }
      const incomingPlayers = Array.isArray(req.body?.players)
        ? (req.body.players as Player[])
        : [];
      if (incomingPlayers.length === 0) {
        res.json({ ok: true, savedCount: 0, skippedCount: 0 });
        return;
      }
      if (incomingPlayers.length > 150) {
        res.status(400).json({ error: 'Máximo 150 jugadores por lote.' });
        return;
      }

      const now = new Date().toISOString();
      const stmts: Array<{ sql: string; args: InValue[] }> = [];
      let savedCount = 0;
      let skippedCount = 0;

      for (const incoming of incomingPlayers) {
        const playerId = String(incoming?.id || '').trim();
        const teamId = String(incoming?.teamId || '').trim();
        if (
          !isValidEntityId(playerId) ||
          !isValidEntityId(teamId) ||
          !isValidDisciplineId(incoming?.disciplineId)
        ) {
          skippedCount++;
          continue;
        }

        const publicPlayer: Player = stripPlayerPii({
          ...incoming,
          id: playerId,
          teamId,
        });
        const searchText = buildPlayerSearchText(publicPlayer);

        stmts.push({
          sql: `INSERT INTO players (id, team_id, discipline_id, dorsal, nombre, apellido_paterno, search_text, data_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  team_id = excluded.team_id,
                  discipline_id = excluded.discipline_id,
                  dorsal = excluded.dorsal,
                  nombre = excluded.nombre,
                  apellido_paterno = excluded.apellido_paterno,
                  search_text = excluded.search_text,
                  data_json = excluded.data_json,
                  updated_at = excluded.updated_at`,
          args: [
            publicPlayer.id,
            publicPlayer.teamId,
            publicPlayer.disciplineId,
            Number(publicPlayer.dorsal) || 0,
            publicPlayer.nombre || '',
            publicPlayer.apellidoPaterno || '',
            searchText,
            JSON.stringify(publicPlayer),
            now,
          ],
        });

        const rut = (incoming.rut || '').trim();
        const matricula = (incoming.numeroMatricula || '').trim();
        const correo = (incoming.correoInstitucional || '').trim();
        const fechaNac = (incoming.fechaNacimiento || '').trim();

        if (rut || matricula || correo || fechaNac) {
          stmts.push({
            sql: `INSERT INTO player_private (player_id, team_id, rut, numero_matricula, correo_institucional, fecha_nacimiento, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?)
                  ON CONFLICT(player_id) DO UPDATE SET
                    team_id = excluded.team_id,
                    rut = CASE WHEN excluded.rut != '' THEN excluded.rut ELSE player_private.rut END,
                    numero_matricula = CASE WHEN excluded.numero_matricula != '' THEN excluded.numero_matricula ELSE player_private.numero_matricula END,
                    correo_institucional = CASE WHEN excluded.correo_institucional != '' THEN excluded.correo_institucional ELSE player_private.correo_institucional END,
                    fecha_nacimiento = CASE WHEN excluded.fecha_nacimiento != '' THEN excluded.fecha_nacimiento ELSE player_private.fecha_nacimiento END,
                    updated_at = excluded.updated_at`,
            args: [
              publicPlayer.id,
              publicPlayer.teamId,
              rut.slice(0, 20),
              matricula.slice(0, 30),
              correo.slice(0, 160),
              fechaNac.slice(0, 20),
              now,
            ],
          });
        }
        savedCount++;
      }

      for (let i = 0; i < stmts.length; i += 80) {
        await client.batch(stmts.slice(i, i + 80), 'write');
      }

      res.json({ ok: true, savedCount, skippedCount });
    } catch (err) {
      console.error('[Turso] POST /players/batch failed:', err);
      res.status(500).json({ error: 'No se pudo guardar el lote de jugadores.' });
    }
  });

  router.put('/players/:playerId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const playerId = String(req.params.playerId || '').trim();
    const incoming = req.body?.player as Player | undefined;
    const isNew = Boolean(req.body?.isNew);
    if (!isValidEntityId(playerId) || !incoming || !isValidDisciplineId(incoming.disciplineId)) {
      res.status(400).json({ error: 'Datos de jugador inválidos.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      let regOpen = false;
      if (isNew) {
        const cfgRs = await client.execute({
          sql: 'SELECT data_json FROM configs WHERE discipline_id = ? LIMIT 1',
          args: [incoming.disciplineId],
        });
        const cfg =
          cfgRs.rows.length > 0
            ? safeParseJson<DisciplineFormatConfig | null>(cfgRs.rows[0].data_json, null)
            : null;
        regOpen = Boolean(cfg?.inscripcionesAbiertas);
      }

      const existingRs = await client.execute({
        sql: 'SELECT data_json FROM players WHERE id = ? LIMIT 1',
        args: [playerId],
      });
      const existingPlayer =
        existingRs.rows.length > 0
          ? safeParseJson<Player | null>(existingRs.rows[0].data_json, null)
          : null;

      const effectiveTeamId = existingPlayer?.teamId || incoming.teamId;
      const authz = canActorEditPlayer(
        actor,
        { id: playerId, teamId: effectiveTeamId },
        !existingPlayer,
        regOpen
      );
      if (!authz.allowed) {
        res.status(403).json({ error: 'No tienes permisos para modificar este jugador.' });
        return;
      }

      const isSelfPlayerOnly =
        Boolean(existingPlayer) &&
        authz.restrictStatsAndTeam &&
        !(actor?.role === 'delegado' && actor.delegatedTeamId === existingPlayer?.teamId);

      const publicPlayer: Player = stripPlayerPii({
        ...incoming,
        id: playerId,
        teamId: authz.restrictStatsAndTeam && existingPlayer ? existingPlayer.teamId : incoming.teamId,
        disciplineId:
          isSelfPlayerOnly && existingPlayer ? existingPlayer.disciplineId : incoming.disciplineId,
        esSeleccionadoUfro:
          isSelfPlayerOnly && existingPlayer
            ? existingPlayer.esSeleccionadoUfro
            : incoming.esSeleccionadoUfro,
        stats: authz.restrictStatsAndTeam && existingPlayer ? existingPlayer.stats : incoming.stats,
      });

      const searchText = buildPlayerSearchText(publicPlayer);
      const now = new Date().toISOString();

      const stmts: Array<{ sql: string; args: InValue[] }> = [
        {
          sql: `INSERT INTO players (id, team_id, discipline_id, dorsal, nombre, apellido_paterno, search_text, data_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  team_id = excluded.team_id,
                  discipline_id = excluded.discipline_id,
                  dorsal = excluded.dorsal,
                  nombre = excluded.nombre,
                  apellido_paterno = excluded.apellido_paterno,
                  search_text = excluded.search_text,
                  data_json = excluded.data_json,
                  updated_at = excluded.updated_at`,
          args: [
            publicPlayer.id,
            publicPlayer.teamId,
            publicPlayer.disciplineId,
            Number(publicPlayer.dorsal) || 0,
            publicPlayer.nombre || '',
            publicPlayer.apellidoPaterno || '',
            searchText,
            JSON.stringify(publicPlayer),
            now,
          ],
        },
      ];

      const rut = (incoming.rut || '').trim();
      const matricula = (incoming.numeroMatricula || '').trim();
      const correo = (incoming.correoInstitucional || '').trim();
      const fechaNac = (incoming.fechaNacimiento || '').trim();

      if (rut || matricula || correo || fechaNac) {
        stmts.push({
          sql: `INSERT INTO player_private (player_id, team_id, rut, numero_matricula, correo_institucional, fecha_nacimiento, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(player_id) DO UPDATE SET
                  team_id = excluded.team_id,
                  rut = CASE WHEN excluded.rut != '' THEN excluded.rut ELSE player_private.rut END,
                  numero_matricula = CASE WHEN excluded.numero_matricula != '' THEN excluded.numero_matricula ELSE player_private.numero_matricula END,
                  correo_institucional = CASE WHEN excluded.correo_institucional != '' THEN excluded.correo_institucional ELSE player_private.correo_institucional END,
                  fecha_nacimiento = CASE WHEN excluded.fecha_nacimiento != '' THEN excluded.fecha_nacimiento ELSE player_private.fecha_nacimiento END,
                  updated_at = excluded.updated_at`,
          args: [
            publicPlayer.id,
            publicPlayer.teamId,
            rut.slice(0, 20),
            matricula.slice(0, 30),
            correo.slice(0, 160),
            fechaNac.slice(0, 20),
            now,
          ],
        });
      }

      await client.batch(stmts, 'write');
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PUT /players/:playerId failed:', err);
      res.status(500).json({ error: 'No se pudo guardar el jugador.' });
    }
  });

  router.patch('/players/:playerId/stats', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const playerId = String(req.params.playerId || '').trim();
    const stats = req.body?.stats as PlayerStats | undefined;
    if (!isValidEntityId(playerId) || !stats) {
      res.status(400).json({ error: 'Datos de estadísticas inválidos.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isRefereeOrAdminRole(actor.role)) {
        res.status(403).json({ error: 'Solo árbitros o administración pueden actualizar estadísticas.' });
        return;
      }
      const existingRs = await client.execute({
        sql: 'SELECT data_json FROM players WHERE id = ? LIMIT 1',
        args: [playerId],
      });
      if (existingRs.rows.length === 0) {
        res.status(404).json({ error: 'Jugador no encontrado.' });
        return;
      }
      const existing = safeParseJson<Player | null>(existingRs.rows[0].data_json, null);
      if (!existing) {
        res.status(404).json({ error: 'Jugador no encontrado.' });
        return;
      }
      const updated: Player = stripPlayerPii({ ...existing, stats });
      await client.execute({
        sql: 'UPDATE players SET data_json = ?, updated_at = ? WHERE id = ?',
        args: [JSON.stringify(updated), new Date().toISOString(), playerId],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PATCH /players/:playerId/stats failed:', err);
      res.status(500).json({ error: 'No se pudieron actualizar las estadísticas del jugador.' });
    }
  });

  router.delete('/players/:playerId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const playerId = String(req.params.playerId || '').trim();
    if (!isValidEntityId(playerId)) {
      res.status(400).json({ error: 'ID de jugador inválido.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede eliminar jugadores.' });
        return;
      }
      await client.batch(
        [
          { sql: 'DELETE FROM players WHERE id = ?', args: [playerId] },
          { sql: 'DELETE FROM player_private WHERE player_id = ?', args: [playerId] },
        ],
        'write'
      );
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] DELETE /players/:playerId failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar el jugador.' });
    }
  });

  // -------------------------------------------------------------------------
  // 8. Matches CRUD
  // -------------------------------------------------------------------------
  router.post('/matches/batch', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede importar partidos por lote.' });
        return;
      }
      const incomingMatches = Array.isArray(req.body?.matches)
        ? (req.body.matches as Match[])
        : [];
      if (incomingMatches.length === 0) {
        res.json({ ok: true, savedCount: 0, skippedCount: 0 });
        return;
      }
      if (incomingMatches.length > 150) {
        res.status(400).json({ error: 'Máximo 150 partidos por lote.' });
        return;
      }

      const now = new Date().toISOString();
      const stmts: Array<{ sql: string; args: InValue[] }> = [];
      let skippedCount = 0;

      for (const match of incomingMatches) {
        const matchId = String(match?.id || '').trim();
        const homeTeamId = String(match?.homeTeamId || '').trim();
        const awayTeamId = String(match?.awayTeamId || '').trim();
        if (
          !isValidEntityId(matchId) ||
          !isValidDisciplineId(match?.disciplineId) ||
          !isValidEntityId(homeTeamId) ||
          !isValidEntityId(awayTeamId)
        ) {
          skippedCount++;
          continue;
        }
        const sanitized: Match = { ...match, id: matchId, homeTeamId, awayTeamId };
        stmts.push({
          sql: `INSERT INTO matches (id, discipline_id, home_team_id, away_team_id, status, data_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  discipline_id = excluded.discipline_id,
                  home_team_id = excluded.home_team_id,
                  away_team_id = excluded.away_team_id,
                  status = excluded.status,
                  data_json = excluded.data_json,
                  updated_at = excluded.updated_at`,
          args: [
            sanitized.id,
            sanitized.disciplineId,
            sanitized.homeTeamId,
            sanitized.awayTeamId,
            sanitized.status,
            JSON.stringify(sanitized),
            now,
          ],
        });
      }

      for (let i = 0; i < stmts.length; i += 80) {
        await client.batch(stmts.slice(i, i + 80), 'write');
      }

      res.json({ ok: true, savedCount: stmts.length, skippedCount });
    } catch (err) {
      console.error('[Turso] POST /matches/batch failed:', err);
      res.status(500).json({ error: 'No se pudo guardar el lote de partidos.' });
    }
  });

  router.put('/matches/:matchId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const matchId = String(req.params.matchId || '').trim();
    const match = req.body?.match as Match | undefined;
    if (!isValidEntityId(matchId) || !match || !isValidDisciplineId(match.disciplineId)) {
      res.status(400).json({ error: 'Datos de partido inválidos.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isRefereeOrAdminRole(actor.role)) {
        res.status(403).json({ error: 'Solo árbitros o administración pueden modificar partidos.' });
        return;
      }
      const sanitized: Match = { ...match, id: matchId };
      const now = new Date().toISOString();
      await client.execute({
        sql: `INSERT INTO matches (id, discipline_id, home_team_id, away_team_id, status, data_json, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                discipline_id = excluded.discipline_id,
                home_team_id = excluded.home_team_id,
                away_team_id = excluded.away_team_id,
                status = excluded.status,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [
          sanitized.id,
          sanitized.disciplineId,
          sanitized.homeTeamId,
          sanitized.awayTeamId,
          sanitized.status,
          JSON.stringify(sanitized),
          now,
        ],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PUT /matches/:matchId failed:', err);
      res.status(500).json({ error: 'No se pudo guardar el partido.' });
    }
  });

  router.delete('/matches/batch', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede eliminar partidos.' });
        return;
      }
      const matchIds = Array.isArray(req.body?.matchIds)
        ? (req.body.matchIds as unknown[]).filter(isValidEntityId)
        : [];
      if (matchIds.length === 0) {
        res.json({ ok: true, deleted: 0 });
        return;
      }
      const stmts = matchIds.map((id) => ({
        sql: 'DELETE FROM matches WHERE id = ?',
        args: [id] as InValue[],
      }));
      for (let i = 0; i < stmts.length; i += 100) {
        await client.batch(stmts.slice(i, i + 100), 'write');
      }
      res.json({ ok: true, deleted: stmts.length });
    } catch (err) {
      console.error('[Turso] DELETE /matches/batch failed:', err);
      res.status(500).json({ error: 'No se pudieron eliminar los partidos.' });
    }
  });

  // -------------------------------------------------------------------------
  // 9. Transfers (Create, Approve atomically moving player, Reject)
  // -------------------------------------------------------------------------
  router.post('/transfers', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const transfer = req.body?.transfer as TransferRecord | undefined;
    if (!transfer || !isValidEntityId(transfer.id) || !isValidDisciplineId(transfer.disciplineId)) {
      res.status(400).json({ error: 'Datos de transferencia inválidos.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      const existingTransferRs = await client.execute({
        sql: 'SELECT data_json FROM transfers WHERE id = ? LIMIT 1',
        args: [transfer.id],
      });
      if (existingTransferRs.rows.length > 0) {
        const existingTransfer = safeParseJson<TransferRecord | null>(
          existingTransferRs.rows[0].data_json,
          null
        );
        if (existingTransfer && !canActorManageTransfer(actor, existingTransfer)) {
          res.status(403).json({ error: 'No tienes permisos para modificar esta transferencia.' });
          return;
        }
      }
      if (!canActorManageTransfer(actor, transfer)) {
        res.status(403).json({ error: 'No tienes permisos para solicitar esta transferencia.' });
        return;
      }
      const now = new Date().toISOString();
      const record: TransferRecord = {
        ...transfer,
        createdByUid: actor!.uid,
        updatedAt: now,
      };
      await client.execute({
        sql: `INSERT INTO transfers (id, discipline_id, estado, from_team_id, to_team_id, fecha, data_json, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                estado = excluded.estado,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [
          record.id,
          record.disciplineId,
          record.estado,
          record.fromTeamId,
          record.toTeamId,
          record.fecha || now.slice(0, 10),
          JSON.stringify(record),
          now,
        ],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] POST /transfers failed:', err);
      res.status(500).json({ error: 'No se pudo registrar la solicitud de transferencia.' });
    }
  });

  router.patch('/transfers/:id/approve', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const transferId = String(req.params.id || '').trim();
    const updatedTransfer = req.body?.transfer as TransferRecord | undefined;
    if (!isValidEntityId(transferId) || !updatedTransfer) {
      res.status(400).json({ error: 'Datos de transferencia inválidos.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      const existingRs = await client.execute({
        sql: 'SELECT data_json FROM transfers WHERE id = ? LIMIT 1',
        args: [transferId],
      });
      const existingTransfer =
        existingRs.rows.length > 0
          ? safeParseJson<TransferRecord | null>(existingRs.rows[0].data_json, null)
          : null;

      if (!existingTransfer && (!actor || !isAdminOrModeratorRole(actor.role))) {
        res.status(404).json({ error: 'Transferencia no encontrada.' });
        return;
      }

      const authTarget = existingTransfer || updatedTransfer;
      if (!canActorManageTransfer(actor, authTarget)) {
        res.status(403).json({ error: 'No tienes permisos para aprobar esta transferencia.' });
        return;
      }

      const now = new Date().toISOString();
      const record: TransferRecord = existingTransfer && !isAdminOrModeratorRole(actor!.role)
        ? {
            ...existingTransfer,
            ...updatedTransfer,
            id: transferId,
            playerId: existingTransfer.playerId,
            fromTeamId: existingTransfer.fromTeamId,
            toTeamId: existingTransfer.toTeamId,
            disciplineId: existingTransfer.disciplineId,
            updatedAt: now,
          }
        : { ...updatedTransfer, id: transferId, updatedAt: now };

      const stmts: Array<{ sql: string; args: InValue[] }> = [
        {
          sql: `INSERT INTO transfers (id, discipline_id, estado, from_team_id, to_team_id, fecha, data_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  estado = excluded.estado,
                  data_json = excluded.data_json,
                  updated_at = excluded.updated_at`,
          args: [
            record.id,
            record.disciplineId,
            record.estado,
            record.fromTeamId,
            record.toTeamId,
            record.fecha || now.slice(0, 10),
            JSON.stringify(record),
            now,
          ],
        },
      ];

      if (record.estado === 'APROBADA' && isValidEntityId(record.playerId)) {
        const pRs = await client.execute({
          sql: 'SELECT data_json FROM players WHERE id = ? LIMIT 1',
          args: [record.playerId],
        });
        if (pRs.rows.length > 0) {
          const existingP = safeParseJson<Player | null>(pRs.rows[0].data_json, null);
          if (existingP) {
            const moved = stripPlayerPii({ ...existingP, teamId: record.toTeamId });
            stmts.push({
              sql: 'UPDATE players SET team_id = ?, data_json = ?, updated_at = ? WHERE id = ?',
              args: [record.toTeamId, JSON.stringify(moved), now, record.playerId],
            });
          }
        }
        stmts.push({
          sql: 'UPDATE player_private SET team_id = ?, updated_at = ? WHERE player_id = ?',
          args: [record.toTeamId, now, record.playerId],
        });
      }

      await client.batch(stmts, 'write');
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PATCH /transfers/:id/approve failed:', err);
      res.status(500).json({ error: 'No se pudo aprobar la transferencia.' });
    }
  });

  router.patch('/transfers/:id/reject', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const transferId = String(req.params.id || '').trim();
    if (!isValidEntityId(transferId)) {
      res.status(400).json({ error: 'ID de transferencia inválido.' });
      return;
    }
    try {
      const existingRs = await client.execute({
        sql: 'SELECT data_json FROM transfers WHERE id = ? LIMIT 1',
        args: [transferId],
      });
      if (existingRs.rows.length === 0) {
        res.status(404).json({ error: 'Transferencia no encontrada.' });
        return;
      }
      const existingTransfer = safeParseJson<TransferRecord | null>(existingRs.rows[0].data_json, null);
      if (!existingTransfer) {
        res.status(404).json({ error: 'Transferencia no encontrada.' });
        return;
      }
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!canActorManageTransfer(actor, existingTransfer)) {
        res.status(403).json({ error: 'No tienes permisos para rechazar esta transferencia.' });
        return;
      }
      const now = new Date().toISOString();
      const record: TransferRecord = {
        ...existingTransfer,
        id: transferId,
        estado: 'RECHAZADA',
        rejectedByUid: actor!.uid,
        rejectedAt: now,
        updatedAt: now,
      };
      await client.execute({
        sql: 'UPDATE transfers SET estado = ?, data_json = ?, updated_at = ? WHERE id = ?',
        args: ['RECHAZADA', JSON.stringify(record), now, transferId],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PATCH /transfers/:id/reject failed:', err);
      res.status(500).json({ error: 'No se pudo rechazar la transferencia.' });
    }
  });

  // -------------------------------------------------------------------------
  // 10. News & Gallery Photos CRUD
  // -------------------------------------------------------------------------
  router.put('/news/:newsId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const newsId = String(req.params.newsId || '').trim();
    const article = req.body?.article as NewsArticle | undefined;
    if (!isValidEntityId(newsId) || !article) {
      res.status(400).json({ error: 'Datos de noticia inválidos.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isPressOrAdminRole(actor.role)) {
        res.status(403).json({ error: 'Solo prensa o administración pueden publicar noticias.' });
        return;
      }
      const now = new Date().toISOString();
      const record: NewsArticle = {
        ...article,
        id: newsId,
        authorUid: article.authorUid || actor.uid,
        createdAt: article.createdAt || now,
        updatedAt: now,
      };
      await client.execute({
        sql: `INSERT INTO news (id, published, created_at, data_json, updated_at)
              VALUES (?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                published = excluded.published,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [record.id, record.published ? 1 : 0, record.createdAt, JSON.stringify(record), now],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PUT /news/:newsId failed:', err);
      res.status(500).json({ error: 'No se pudo guardar la noticia.' });
    }
  });

  router.delete('/news/:newsId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const newsId = String(req.params.newsId || '').trim();
    if (!isValidEntityId(newsId)) {
      res.status(400).json({ error: 'ID de noticia inválido.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isPressOrAdminRole(actor.role)) {
        res.status(403).json({ error: 'Solo prensa o administración pueden eliminar noticias.' });
        return;
      }
      await client.execute({ sql: 'DELETE FROM news WHERE id = ?', args: [newsId] });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] DELETE /news/:newsId failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar la noticia.' });
    }
  });

  router.put('/photos/:photoId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const photoId = String(req.params.photoId || '').trim();
    const photo = req.body?.photo as PhotoEntry | undefined;
    if (!isValidEntityId(photoId) || !photo) {
      res.status(400).json({ error: 'Datos de fotografía inválidos.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isPhotographerOrPressOrAdminRole(actor.role)) {
        res.status(403).json({ error: 'Solo fotógrafos, prensa o administración pueden subir fotos.' });
        return;
      }
      const now = new Date().toISOString();
      const record: PhotoEntry = {
        ...photo,
        id: photoId,
        photographerUid: actor.uid,
        createdAt: photo.createdAt || now,
      };
      await client.execute({
        sql: `INSERT INTO photos (id, discipline_id, source, created_at, data_json)
              VALUES (?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                discipline_id = excluded.discipline_id,
                source = excluded.source,
                data_json = excluded.data_json`,
        args: [
          record.id,
          String(record.disciplineId || 'general'),
          record.source || 'upload',
          record.createdAt,
          JSON.stringify(record),
        ],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PUT /photos/:photoId failed:', err);
      res.status(500).json({ error: 'No se pudo guardar la fotografía.' });
    }
  });

  router.delete('/photos/:photoId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const photoId = String(req.params.photoId || '').trim();
    if (!isValidEntityId(photoId)) {
      res.status(400).json({ error: 'ID de foto inválido.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isPhotographerOrPressOrAdminRole(actor.role)) {
        res.status(403).json({ error: 'No tienes permisos para eliminar fotografías.' });
        return;
      }
      if (!isPressOrAdminRole(actor.role)) {
        const photoRs = await client.execute({
          sql: 'SELECT data_json FROM photos WHERE id = ? LIMIT 1',
          args: [photoId],
        });
        const existingPhoto =
          photoRs.rows.length > 0
            ? safeParseJson<PhotoEntry | null>(photoRs.rows[0].data_json, null)
            : null;
        if (existingPhoto && existingPhoto.photographerUid && existingPhoto.photographerUid !== actor.uid) {
          res.status(403).json({ error: 'Solo puedes eliminar fotografías subidas por tu cuenta.' });
          return;
        }
      }
      await client.execute({ sql: 'DELETE FROM photos WHERE id = ?', args: [photoId] });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] DELETE /photos/:photoId failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar la fotografía.' });
    }
  });

  // -------------------------------------------------------------------------
  // 11. Votes (Match MVP, Award Nominees, Championship MVP, Position Awards, TOTY, Leyendas)
  // -------------------------------------------------------------------------
  router.post('/votes/mvp', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const body = req.body || {};
    if (!isValidEntityId(body.matchId) || !isValidDisciplineId(body.disciplineId) || !isValidEntityId(body.playerId)) {
      res.status(400).json({ error: 'Datos de voto MVP inválidos.' });
      return;
    }
    try {
      const settingsRs = await client.execute({
        sql: 'SELECT data_json FROM settings WHERE id = ? LIMIT 1',
        args: ['tournament'],
      });
      const currentSettings =
        settingsRs.rows.length > 0
          ? safeParseJson<Partial<TournamentState>>(settingsRs.rows[0].data_json, {})
          : {};
      if (!isVotingSectionEnabled(currentSettings.votingSections, 'potm' as VotingSectionKey)) {
        res.status(403).json({ error: 'La votación POTM se encuentra desactivada por administración.' });
        return;
      }
      const voterUid = req.firebaseUser.uid;
      const id = `${body.matchId}_${voterUid}`;
      const now = new Date().toISOString();
      const record: MvpVoteRecord = {
        id,
        matchId: body.matchId,
        disciplineId: body.disciplineId,
        playerId: body.playerId,
        playerName: String(body.playerName || '').slice(0, 120),
        teamId: String(body.teamId || ''),
        voterUid,
        voterName: String(body.voterName || req.firebaseUser.name || 'Estudiante UFRO').slice(0, 120),
        createdAt: now,
      };
      await client.execute({
        sql: `INSERT INTO mvp_votes (id, match_id, discipline_id, voter_uid, data_json, created_at)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, created_at = excluded.created_at`,
        args: [id, record.matchId, record.disciplineId, voterUid, JSON.stringify(record), now],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] POST /votes/mvp failed:', err);
      res.status(500).json({ error: 'No se pudo registrar tu voto MVP.' });
    }
  });

  router.put('/award-nominees/:disciplineId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const discId = String(req.params.disciplineId || '');
    if (!isValidDisciplineId(discId)) {
      res.status(400).json({ error: 'Disciplina inválida.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede definir nominados.' });
        return;
      }
      const nominees = Array.isArray(req.body?.mvpNomineeIds)
        ? (req.body.mvpNomineeIds as unknown[]).filter(isValidEntityId).slice(0, 5)
        : [];
      const temporada = String(req.body?.temporada || '2026').slice(0, 16);
      const now = new Date().toISOString();
      await client.execute({
        sql: `INSERT INTO award_nominees (discipline_id, temporada, nominees_json, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(discipline_id) DO UPDATE SET
                temporada = excluded.temporada,
                nominees_json = excluded.nominees_json,
                updated_at = excluded.updated_at`,
        args: [discId, temporada, JSON.stringify(nominees), now],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PUT /award-nominees failed:', err);
      res.status(500).json({ error: 'No se pudieron guardar los nominados.' });
    }
  });

  router.post('/votes/championship-mvp', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const body = req.body || {};
    if (!isValidDisciplineId(body.disciplineId) || !isValidEntityId(body.playerId)) {
      res.status(400).json({ error: 'Datos de voto MVP del campeonato inválidos.' });
      return;
    }
    try {
      const settingsRs = await client.execute({
        sql: 'SELECT data_json FROM settings WHERE id = ? LIMIT 1',
        args: ['tournament'],
      });
      const currentSettings =
        settingsRs.rows.length > 0
          ? safeParseJson<Partial<TournamentState>>(settingsRs.rows[0].data_json, {})
          : {};
      if (!isVotingSectionEnabled(currentSettings.votingSections, 'mvp' as VotingSectionKey)) {
        res.status(403).json({
          error: 'La votación al MVP del campeonato se encuentra desactivada por administración.',
        });
        return;
      }
      const voterUid = req.firebaseUser.uid;
      const id = `${body.disciplineId}_${voterUid}`;
      const now = new Date().toISOString();
      const record: ChampionshipMvpVoteRecord = {
        id,
        disciplineId: body.disciplineId,
        temporada: String(body.temporada || '2026').slice(0, 16),
        voterUid,
        playerId: body.playerId,
        playerName: String(body.playerName || '').slice(0, 120),
        teamId: String(body.teamId || ''),
        createdAt: now,
        updatedAt: now,
      };
      await client.execute({
        sql: `INSERT INTO championship_mvp_votes (id, discipline_id, voter_uid, data_json, updated_at)
              VALUES (?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
        args: [id, record.disciplineId, voterUid, JSON.stringify(record), now],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] POST /votes/championship-mvp failed:', err);
      res.status(500).json({ error: 'No se pudo registrar tu voto al MVP del campeonato.' });
    }
  });

  router.post('/votes/position-award', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const body = req.body || {};
    if (
      !isValidDisciplineId(body.disciplineId) ||
      !isValidEntityId(body.positionKey) ||
      !isValidEntityId(body.playerId)
    ) {
      res.status(400).json({ error: 'Datos de voto por posición inválidos.' });
      return;
    }
    try {
      const settingsRs = await client.execute({
        sql: 'SELECT data_json FROM settings WHERE id = ? LIMIT 1',
        args: ['tournament'],
      });
      const currentSettings =
        settingsRs.rows.length > 0
          ? safeParseJson<Partial<TournamentState>>(settingsRs.rows[0].data_json, {})
          : {};
      if (!isVotingSectionEnabled(currentSettings.votingSections, 'posiciones' as VotingSectionKey)) {
        res.status(403).json({
          error: 'La votación por posición se encuentra desactivada por administración.',
        });
        return;
      }
      const voterUid = req.firebaseUser.uid;
      const id = `${body.disciplineId}_${body.positionKey}_${voterUid}`;
      const now = new Date().toISOString();
      const record: PositionAwardVoteRecord = {
        id,
        disciplineId: body.disciplineId,
        temporada: String(body.temporada || '2026').slice(0, 16),
        positionKey: String(body.positionKey).slice(0, 60),
        positionLabel: String(body.positionLabel || body.positionKey).slice(0, 80),
        voterUid,
        playerId: body.playerId,
        playerName: String(body.playerName || '').slice(0, 120),
        teamId: String(body.teamId || ''),
        createdAt: now,
        updatedAt: now,
      };
      await client.execute({
        sql: `INSERT INTO position_award_votes (id, discipline_id, position_key, voter_uid, data_json, updated_at)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
        args: [id, record.disciplineId, record.positionKey, voterUid, JSON.stringify(record), now],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] POST /votes/position-award failed:', err);
      res.status(500).json({ error: 'No se pudo registrar tu voto por posición.' });
    }
  });

  router.post('/toty/ballots/batch', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      res.json({ committed: 0 });
      return;
    }
    try {
      const settingsRs = await client.execute({
        sql: 'SELECT data_json FROM settings WHERE id = ? LIMIT 1',
        args: ['tournament'],
      });
      const currentSettings =
        settingsRs.rows.length > 0
          ? safeParseJson<Partial<TournamentState>>(settingsRs.rows[0].data_json, {})
          : {};
      if (!isVotingSectionEnabled(currentSettings.votingSections, 'toty' as VotingSectionKey)) {
        res.status(403).json({
          error: 'La votación de los TOTYs se encuentra desactivada por administración.',
        });
        return;
      }
      if (isTotyVotingClosed(currentSettings.totyVotingDeadline)) {
        res.status(403).json({
          error: 'El plazo de votación para los TOTYs ha finalizado.',
        });
        return;
      }

      const voterUid = req.firebaseUser.uid;
      const now = new Date().toISOString();
      const stmts: Array<{ sql: string; args: InValue[] }> = [];

      for (const item of rawItems.slice(0, 16)) {
        const ballot = item?.ballot as TotyBallotRecord | undefined;
        if (!ballot || !isValidDisciplineId(ballot.disciplineId)) continue;
        const id = `${ballot.disciplineId}_${voterUid}`;
        const sanitizedSelections: Record<string, string> = {};
        if (ballot.selections && typeof ballot.selections === 'object') {
          for (const [k, v] of Object.entries(ballot.selections).slice(0, 12)) {
            if (typeof k === 'string' && typeof v === 'string' && v.trim()) {
              sanitizedSelections[k.trim().slice(0, 40)] = v.trim().slice(0, 160);
            }
          }
        }
        const record: TotyBallotRecord = {
          id,
          disciplineId: ballot.disciplineId,
          temporada: String(ballot.temporada || '2026').slice(0, 16),
          voterUid,
          selections: sanitizedSelections,
          updatedAt: now,
        };
        stmts.push({
          sql: `INSERT INTO toty_ballots (id, discipline_id, voter_uid, data_json, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
          args: [id, record.disciplineId, voterUid, JSON.stringify(record), now],
        });
      }

      if (stmts.length > 0) {
        await client.batch(stmts, 'write');
      }
      res.json({ committed: stmts.length });
    } catch (err) {
      console.error('[Turso] POST /toty/ballots/batch failed:', err);
      res.status(500).json({ error: 'No se pudieron guardar tus papeletas de TOTYs.' });
    }
  });

  router.put('/toty/config/:disciplineId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const discId = String(req.params.disciplineId || '');
    if (!isValidDisciplineId(discId)) {
      res.status(400).json({ error: 'Disciplina inválida.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede editar la formación TOTY.' });
        return;
      }
      const now = new Date().toISOString();
      const config: DisciplineTotyConfig = {
        ...(req.body?.config || {}),
        disciplineId: discId,
        updatedAt: now,
      };
      await client.execute({
        sql: `INSERT INTO toty_configs (discipline_id, data_json, updated_at)
              VALUES (?, ?, ?)
              ON CONFLICT(discipline_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
        args: [discId, JSON.stringify(config), now],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PUT /toty/config failed:', err);
      res.status(500).json({ error: 'No se pudo guardar la configuración TOTY.' });
    }
  });

  router.delete('/toty/config/:disciplineId', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    const discId = String(req.params.disciplineId || '');
    if (!isValidDisciplineId(discId)) {
      res.status(400).json({ error: 'Disciplina inválida.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede restablecer la formación TOTY.' });
        return;
      }
      await client.execute({
        sql: 'DELETE FROM toty_configs WHERE discipline_id = ?',
        args: [discId],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] DELETE /toty/config failed:', err);
      res.status(500).json({ error: 'No se pudo restablecer la configuración TOTY.' });
    }
  });

  router.post(
    '/toty/migrate-from-firestore',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const client = await getDbOrRespond(res);
      if (!client) return;
      try {
        const actor = await resolveActorProfile(client, req.firebaseUser);
        if (!actor || !isAdminOrModeratorRole(actor.role)) {
          res.status(403).json({
            error: 'Solo administradores o moderadores pueden migrar papeletas desde Firestore.',
          });
          return;
        }

        const meta = loadFirestoreAppletMeta();
        if (!meta) {
          res.status(500).json({
            error: 'No se encontró la configuración del proyecto Firestore para leer las papeletas.',
          });
          return;
        }

        const authHeader = req.headers.authorization;
        const [ballotsRes, configsRes] = await Promise.all([
          fetchAllFirestoreRestCollection({
            meta,
            collectionName: 'toty_ballots',
            authHeader,
          }),
          fetchAllFirestoreRestCollection({
            meta,
            collectionName: 'toty_configs',
            authHeader,
          }),
        ]);

        if (ballotsRes.quotaExceeded || configsRes.quotaExceeded) {
          res.status(429).json({
            quotaExceeded: true,
            error:
              'La cuota diaria gratuita de lecturas de Firestore aún sigue agotada hoy. Cuando Google la reinicie mañana, vuelve a presionar este botón para copiar todas las papeletas a Turso automáticamente.',
          });
          return;
        }

        if (ballotsRes.errorStatus || configsRes.errorStatus) {
          res.status(502).json({
            error:
              ballotsRes.errorMessage ||
              configsRes.errorMessage ||
              'No se pudieron leer las papeletas desde Firestore.',
          });
          return;
        }

        const now = new Date().toISOString();
        const ballots = ballotsRes.documents
          .map((d) => parseFirestoreTotyBallotDocument(d, now))
          .filter((b): b is TotyBallotRecord => Boolean(b));
        const configs = configsRes.documents
          .map((d) => parseFirestoreTotyConfigDocument(d, now))
          .filter((c): c is DisciplineTotyConfig => Boolean(c));

        await upsertTotyRecordsInTurso(client, ballots, configs);

        const [allBallotsRs, allConfigsRs] = await client.batch(
          [
            { sql: 'SELECT data_json FROM toty_ballots ORDER BY updated_at DESC', args: [] },
            { sql: 'SELECT discipline_id, data_json FROM toty_configs', args: [] },
          ],
          'read'
        );

        const allBallots = allBallotsRs.rows
          .map((r) => safeParseJson<TotyBallotRecord | null>(r.data_json, null))
          .filter((b): b is TotyBallotRecord => Boolean(b));
        const allConfigs: Partial<Record<DisciplineId, DisciplineTotyConfig>> = {};
        for (const row of allConfigsRs.rows) {
          const d = String(row.discipline_id);
          if (isValidDisciplineId(d)) {
            const parsed = safeParseJson<DisciplineTotyConfig | null>(row.data_json, null);
            if (parsed) allConfigs[d] = parsed;
          }
        }

        res.json({
          ok: true,
          migratedBallots: ballots.length,
          migratedConfigs: configs.length,
          ballots: allBallots,
          configs: allConfigs,
        });
      } catch (err) {
        console.error('[Turso] POST /toty/migrate-from-firestore failed:', err);
        res.status(500).json({ error: 'No se pudo completar la migración de papeletas desde Firestore.' });
      }
    }
  );

  router.post(
    '/toty/import-admin',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const client = await getDbOrRespond(res);
      if (!client) return;
      try {
        const actor = await resolveActorProfile(client, req.firebaseUser);
        if (!actor || !isAdminOrModeratorRole(actor.role)) {
          res.status(403).json({
            error: 'Solo administradores o moderadores pueden importar papeletas de usuarios.',
          });
          return;
        }

        const now = new Date().toISOString();
        const rawBallots = Array.isArray(req.body?.ballots) ? req.body.ballots.slice(0, 5000) : [];
        const rawConfigsObj =
          req.body?.configs && typeof req.body.configs === 'object'
            ? (req.body.configs as Record<string, unknown>)
            : {};

        const ballots = rawBallots
          .map((item: unknown) => sanitizeAdminImportedTotyBallot(item, now))
          .filter((b: TotyBallotRecord | null): b is TotyBallotRecord => Boolean(b));

        const configs = Object.values(rawConfigsObj)
          .slice(0, 16)
          .map((item: unknown) => sanitizeAdminImportedTotyConfig(item, now))
          .filter((c: DisciplineTotyConfig | null): c is DisciplineTotyConfig => Boolean(c));

        await upsertTotyRecordsInTurso(client, ballots, configs);

        const [allBallotsRs, allConfigsRs] = await client.batch(
          [
            { sql: 'SELECT data_json FROM toty_ballots ORDER BY updated_at DESC', args: [] },
            { sql: 'SELECT discipline_id, data_json FROM toty_configs', args: [] },
          ],
          'read'
        );

        const allBallots = allBallotsRs.rows
          .map((r) => safeParseJson<TotyBallotRecord | null>(r.data_json, null))
          .filter((b): b is TotyBallotRecord => Boolean(b));
        const allConfigs: Partial<Record<DisciplineId, DisciplineTotyConfig>> = {};
        for (const row of allConfigsRs.rows) {
          const d = String(row.discipline_id);
          if (isValidDisciplineId(d)) {
            const parsed = safeParseJson<DisciplineTotyConfig | null>(row.data_json, null);
            if (parsed) allConfigs[d] = parsed;
          }
        }

        res.json({
          ok: true,
          importedBallots: ballots.length,
          importedConfigs: configs.length,
          ballots: allBallots,
          configs: allConfigs,
        });
      } catch (err) {
        console.error('[Turso] POST /toty/import-admin failed:', err);
        res.status(500).json({ error: 'No se pudieron importar las papeletas a Turso.' });
      }
    }
  );

  router.post('/leyendas', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const entry = req.body?.entry as LeyendasLeaderboardEntry | undefined;
    if (!entry || !isValidEntityId(entry.id)) {
      res.status(400).json({ error: 'Datos de partida de Leyendas UFRO inválidos.' });
      return;
    }
    try {
      const uid = req.firebaseUser.uid;
      const existingRs = await client.execute({
        sql: 'SELECT uid FROM leyendas_leaderboard WHERE id = ? LIMIT 1',
        args: [entry.id],
      });
      if (existingRs.rows.length > 0 && String(existingRs.rows[0].uid || '') !== uid) {
        res.status(403).json({ error: 'No puedes sobrescribir el puntaje de otro usuario.' });
        return;
      }
      const nowDate = new Date();
      const now = nowDate.toISOString();
      const authoritativeWeek = getChileWeekInfo(nowDate).weekKey;
      const safeNum = (v: unknown, min: number, max: number) => {
        const n = Number(v);
        if (!Number.isFinite(n)) return min;
        return Math.max(min, Math.min(max, Math.round(n)));
      };
      const safeBreakdown = Array.isArray(entry.scoreBreakdown)
        ? entry.scoreBreakdown.slice(0, 12).map((b) => ({
            key: String(b?.key ?? '').slice(0, 32),
            label: String(b?.label ?? '').slice(0, 60),
            valueLabel: String(b?.valueLabel ?? '').slice(0, 60),
            points: safeNum(b?.points, 0, 100000),
            weightPct: safeNum(b?.weightPct, 0, 100),
            category: (['titles', 'performance', 'awards', 'progression', 'milestones'].includes(
              String(b?.category)
            )
              ? b.category
              : 'milestones') as 'titles' | 'performance' | 'awards' | 'progression' | 'milestones',
          }))
        : undefined;
      const record: LeyendasLeaderboardEntry = {
        ...entry,
        uid,
        score: safeNum(entry.score, 0, 100000),
        careerIndex: entry.careerIndex != null ? safeNum(entry.careerIndex, 0, 1000) : undefined,
        scoreBreakdown: safeBreakdown,
        summaryText: typeof entry.summaryText === 'string' ? entry.summaryText.slice(0, 420) : undefined,
        weekKey: authoritativeWeek,
        createdAt: now,
      };
      await client.execute({
        sql: `INSERT INTO leyendas_leaderboard (id, sport_key, week_key, score, uid, data_json, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                week_key = excluded.week_key,
                score = excluded.score,
                data_json = excluded.data_json`,
        args: [
          record.id,
          record.sportKey,
          authoritativeWeek,
          record.score,
          uid,
          JSON.stringify(record),
          record.createdAt,
        ],
      });
      res.json({ ok: true, weekKey: authoritativeWeek });
    } catch (err) {
      console.error('[Turso] POST /leyendas failed:', err);
      res.status(500).json({ error: 'No se pudo registrar tu puntaje en Leyendas UFRO.' });
    }
  });

  router.post('/dt-career/leaderboard', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const rawEntry = req.body?.entry as Record<string, unknown> | undefined;
    const entryId = typeof rawEntry?.id === 'string' ? rawEntry.id.trim() : '';
    if (!rawEntry || !isValidEntityId(entryId)) {
      res.status(400).json({ error: 'Datos de carrera DT inválidos.' });
      return;
    }
    try {
      const uid = req.firebaseUser.uid;
      const existingRs = await client.execute({
        sql: 'SELECT uid FROM dt_career_leaderboard WHERE id = ? LIMIT 1',
        args: [entryId],
      });
      if (existingRs.rows.length > 0 && String(existingRs.rows[0].uid || '') !== uid) {
        res.status(403).json({ error: 'No puedes sobrescribir el puntaje de otro usuario.' });
        return;
      }
      const nowDate = new Date();
      const now = nowDate.toISOString();
      const authoritativeWeek = getChileWeekInfo(nowDate).weekKey;
      const safeStr = (v: unknown, max: number, fallback = '') =>
        typeof v === 'string' ? v.trim().slice(0, max) : fallback;
      const safeNum = (v: unknown, min: number, max: number) => {
        const n = Number(v);
        if (!Number.isFinite(n)) return min;
        return Math.max(min, Math.min(max, Math.round(n)));
      };
      const score = safeNum(rawEntry.score, 0, 1_000_000);
      const disciplineKey = safeStr(rawEntry.disciplineKey, 32, 'f7-h');
      const allowedTiers = ['Leyenda UFRO', 'Élite', 'Referente', 'Consolidado', 'Promesa'];
      const allowedCats = ['titles', 'performance', 'awards', 'progression', 'milestones'];

      const safeBreakdown = Array.isArray(rawEntry.scoreBreakdown)
        ? rawEntry.scoreBreakdown.slice(0, 12).map((b) => {
            const obj = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
            const catRaw = safeStr(obj.category, 24, 'milestones');
            return {
              key: safeStr(obj.key, 32, 'item'),
              label: safeStr(obj.label, 60, 'Logro'),
              valueLabel: safeStr(obj.valueLabel, 60, ''),
              points: safeNum(obj.points, 0, 1_000_000),
              weightPct: safeNum(obj.weightPct, 0, 100),
              category: allowedCats.includes(catRaw) ? catRaw : 'milestones',
            };
          })
        : undefined;

      const safeTitles = Array.isArray(rawEntry.titles)
        ? rawEntry.titles.slice(0, 40).map((t) => {
            const obj = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>;
            return {
              id: safeStr(obj.id, 60, ''),
              name: safeStr(obj.name, 100, 'Título'),
              year: safeNum(obj.year, 2000, 2100),
              clubName: safeStr(obj.clubName, 80, 'Club UFRO'),
              divisionLevel: obj.divisionLevel != null ? safeNum(obj.divisionLevel, 1, 3) : undefined,
            };
          })
        : undefined;

      const safeClubsManaged = Array.isArray(rawEntry.clubsManaged)
        ? rawEntry.clubsManaged
            .slice(0, 15)
            .map((c) => safeStr(c, 80, ''))
            .filter(Boolean)
        : undefined;

      const safeAwardsWon = Array.isArray(rawEntry.awardsWon)
        ? rawEntry.awardsWon.slice(0, 24).map((a) => {
            const obj = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>;
            return {
              seasonYear: safeNum(obj.seasonYear, 2000, 2100),
              label: safeStr(obj.label, 80, 'Distinción'),
              recipient: safeStr(obj.recipient, 80, ''),
            };
          })
        : undefined;

      const safeSeasonHistory = Array.isArray(rawEntry.seasonHistory)
        ? rawEntry.seasonHistory.slice(-12).map((s) => {
            const obj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
            return {
              seasonYear: safeNum(obj.seasonYear, 2000, 2100),
              clubName: safeStr(obj.clubName, 80, 'Club UFRO'),
              clubSigla: safeStr(obj.clubSigla, 8, 'UFRO'),
              divisionLevel: safeNum(obj.divisionLevel, 1, 3),
              leaguePosition: safeNum(obj.leaguePosition, 1, 32),
              wins: safeNum(obj.wins, 0, 200),
              draws: safeNum(obj.draws, 0, 200),
              losses: safeNum(obj.losses, 0, 200),
              titlesWon: Array.isArray(obj.titlesWon)
                ? obj.titlesWon.slice(0, 5).map((t) => safeStr(t, 80, '')).filter(Boolean)
                : [],
              promoted: Boolean(obj.promoted),
              relegated: Boolean(obj.relegated),
            };
          })
        : undefined;

      const tierRaw = safeStr(rawEntry.indexTier, 24, '');
      const record = {
        id: entryId,
        uid,
        managerName: safeStr(rawEntry.managerName, 60, 'DT UFRO'),
        gender: safeStr(rawEntry.gender, 24, 'Otro'),
        career: safeStr(rawEntry.career, 90, 'UFRO'),
        disciplineKey,
        disciplineLabel: safeStr(rawEntry.disciplineLabel, 60, 'Fútbol 7 Varones'),
        clubName: safeStr(rawEntry.clubName, 80, 'Club UFRO'),
        clubSigla: safeStr(rawEntry.clubSigla, 8, 'UFRO'),
        clubEscudo: safeStr(rawEntry.clubEscudo, 500, ''),
        seasonsCompleted: safeNum(rawEntry.seasonsCompleted, 0, 20),
        titlesCount: safeNum(rawEntry.titlesCount, 0, 100),
        wins: safeNum(rawEntry.wins, 0, 2000),
        draws: safeNum(rawEntry.draws, 0, 2000),
        losses: safeNum(rawEntry.losses, 0, 2000),
        winRate: safeNum(rawEntry.winRate, 0, 100),
        reputation: safeNum(rawEntry.reputation, 0, 100),
        score,
        careerIndex: rawEntry.careerIndex != null ? safeNum(rawEntry.careerIndex, 0, 1000) : undefined,
        indexTier: allowedTiers.includes(tierRaw) ? tierRaw : undefined,
        scoreBreakdown: safeBreakdown,
        summaryText: safeStr(rawEntry.summaryText, 420, '') || undefined,
        boardSatisfaction:
          rawEntry.boardSatisfaction != null ? safeNum(rawEntry.boardSatisfaction, 0, 100) : undefined,
        awardsBonusPoints:
          rawEntry.awardsBonusPoints != null ? safeNum(rawEntry.awardsBonusPoints, 0, 100000) : undefined,
        awardsCount: rawEntry.awardsCount != null ? safeNum(rawEntry.awardsCount, 0, 100) : undefined,
        titles: safeTitles,
        clubsManaged: safeClubsManaged,
        awardsWon: safeAwardsWon,
        goalsFor: rawEntry.goalsFor != null ? safeNum(rawEntry.goalsFor, 0, 5000) : undefined,
        goalsAgainst: rawEntry.goalsAgainst != null ? safeNum(rawEntry.goalsAgainst, 0, 5000) : undefined,
        scenarioId: safeStr(rawEntry.scenarioId, 40, '') || undefined,
        seasonHistory: safeSeasonHistory,
        weekKey: authoritativeWeek,
        createdAt: now,
      };
      await client.execute({
        sql: `INSERT INTO dt_career_leaderboard (id, discipline_key, week_key, score, uid, data_json, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                week_key = excluded.week_key,
                score = excluded.score,
                data_json = excluded.data_json`,
        args: [
          record.id,
          record.disciplineKey,
          authoritativeWeek,
          record.score,
          uid,
          JSON.stringify(record),
          record.createdAt,
        ],
      });
      res.json({ ok: true, entry: record, weekKey: authoritativeWeek });
    } catch (err) {
      console.error('[Turso] POST /dt-career/leaderboard failed:', err);
      res.status(500).json({ error: 'No se pudo registrar tu carrera DT en el ranking global.' });
    }
  });

  // -------------------------------------------------------------------------
  // NOT F.C Cloud Saves (3 per-user compressed slots, metadata-only listing)
  // -------------------------------------------------------------------------
  const parseSaveSlotParam = (raw: string | undefined): 1 | 2 | 3 | null => {
    if (raw === '1') return 1;
    if (raw === '2') return 2;
    if (raw === '3') return 3;
    return null;
  };

  router.get('/dt-career/saves', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const uid = req.firebaseUser.uid;
      const rs = await client.execute({
        sql: `SELECT slot, career_id, encoding, checksum, byte_size, summary_json, updated_at
              FROM dt_career_saves
              WHERE uid = ?
              ORDER BY slot ASC`,
        args: [uid],
      });
      const slots = rs.rows
        .map((row) => {
          const slotNum = Number(row.slot);
          if (slotNum !== 1 && slotNum !== 2 && slotNum !== 3) return null;
          const summary = safeParseJson<Record<string, unknown> | null>(row.summary_json, null);
          if (!summary) return null;
          return {
            slot: slotNum as 1 | 2 | 3,
            careerId: String(row.career_id || ''),
            encoding: row.encoding === 'json' ? 'json' : 'gzip-base64',
            checksum: String(row.checksum || ''),
            byteSize: Number(row.byte_size || 0),
            summary,
            updatedAt: Number(row.updated_at || 0),
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item));
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ slots });
    } catch (err) {
      console.error('[Turso] GET /dt-career/saves failed:', err);
      res.status(500).json({ error: 'No se pudieron consultar tus partidas en la nube.' });
    }
  });

  router.get('/dt-career/saves/:slot', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const slot = parseSaveSlotParam(String(req.params.slot || ''));
    if (!slot) {
      res.status(400).json({ error: 'Ranura inválida (debe ser 1, 2 o 3).' });
      return;
    }
    try {
      const uid = req.firebaseUser.uid;
      const rs = await client.execute({
        sql: `SELECT slot, career_id, encoding, checksum, byte_size, summary_json, payload_data, updated_at
              FROM dt_career_saves
              WHERE uid = ? AND slot = ?
              LIMIT 1`,
        args: [uid, slot],
      });
      if (rs.rows.length === 0) {
        res.setHeader('Cache-Control', 'private, no-store');
        res.json({ save: null });
        return;
      }
      const row = rs.rows[0];
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({
        save: {
          slot,
          careerId: String(row.career_id || ''),
          encoding: row.encoding === 'json' ? 'json' : 'gzip-base64',
          checksum: String(row.checksum || ''),
          byteSize: Number(row.byte_size || 0),
          summary: safeParseJson<Record<string, unknown> | null>(row.summary_json, null),
          payload: String(row.payload_data || ''),
          updatedAt: Number(row.updated_at || 0),
        },
      });
    } catch (err) {
      console.error('[Turso] GET /dt-career/saves/:slot failed:', err);
      res.status(500).json({ error: 'No se pudo descargar la partida desde la nube.' });
    }
  });

  router.put('/dt-career/saves/:slot', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const slot = parseSaveSlotParam(String(req.params.slot || ''));
    if (!slot) {
      res.status(400).json({ error: 'Ranura inválida (debe ser 1, 2 o 3).' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const encoding = body.encoding === 'json' ? 'json' : body.encoding === 'gzip-base64' ? 'gzip-base64' : null;
    const payload = typeof body.payload === 'string' ? body.payload : '';
    const careerId = typeof body.careerId === 'string' ? body.careerId.trim().slice(0, 80) : '';
    const rawChecksum = typeof body.checksum === 'string' ? body.checksum.trim().slice(0, 64) : '';
    const rawSummary = body.summary as Record<string, unknown> | undefined;

    if (!encoding || !payload || payload.length > 450_000 || !careerId || !rawSummary || typeof rawSummary !== 'object') {
      res.status(400).json({ error: 'Paquete de guardado inválido o excede el tamaño máximo permitido.' });
      return;
    }
    if (rawChecksum && !/^[a-zA-Z0-9_-]{1,64}$/.test(rawChecksum)) {
      res.status(400).json({ error: 'Checksum de guardado inválido.' });
      return;
    }

    const safeStr = (v: unknown, max: number, fallback = '') =>
      typeof v === 'string' ? v.trim().slice(0, max) : fallback;
    const rawEscudo = safeStr(rawSummary.clubEscudo, 320, '');
    const safeEscudo =
      rawEscudo && !rawEscudo.toLowerCase().startsWith('data:') && !rawEscudo.toLowerCase().startsWith('javascript:')
        ? rawEscudo
        : undefined;
    const nowMs = Date.now();
    const clientUpdatedAt = Number(body.updatedAt);
    const updatedAt =
      Number.isFinite(clientUpdatedAt) && clientUpdatedAt > 1_600_000_000_000 && clientUpdatedAt <= nowMs + 60_000
        ? Math.trunc(clientUpdatedAt)
        : nowMs;

    const sanitizedSummary = {
      slot,
      careerId,
      managerName: safeStr(rawSummary.managerName, 60, 'DT UFRO'),
      clubName: safeStr(rawSummary.clubName, 80, 'Club UFRO'),
      clubSigla: safeStr(rawSummary.clubSigla, 12, 'UFRO'),
      ...(safeEscudo ? { clubEscudo: safeEscudo } : {}),
      disciplineLabel: safeStr(rawSummary.disciplineLabel, 40, 'Fútbol 7'),
      seasonYear: Number.isFinite(Number(rawSummary.seasonYear))
        ? Math.max(2026, Math.min(2100, Math.trunc(Number(rawSummary.seasonYear))))
        : 2027,
      dateLabel: safeStr(rawSummary.dateLabel, 40, ''),
      recordLabel: safeStr(rawSummary.recordLabel, 24, '0G-0E-0P'),
      updatedAt,
    };

    try {
      const uid = req.firebaseUser.uid;
      if (rawChecksum) {
        const existing = await client.execute({
          sql: 'SELECT checksum, updated_at FROM dt_career_saves WHERE uid = ? AND slot = ? LIMIT 1',
          args: [uid, slot],
        });
        if (existing.rows.length > 0 && String(existing.rows[0].checksum || '') === rawChecksum) {
          res.json({
            ok: true,
            skipped: true,
            slot,
            checksum: rawChecksum,
            updatedAt: Number(existing.rows[0].updated_at || updatedAt),
          });
          return;
        }
      }

      await client.execute({
        sql: `INSERT INTO dt_career_saves (uid, slot, career_id, encoding, checksum, byte_size, summary_json, payload_data, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(uid, slot) DO UPDATE SET
                career_id = excluded.career_id,
                encoding = excluded.encoding,
                checksum = excluded.checksum,
                byte_size = excluded.byte_size,
                summary_json = excluded.summary_json,
                payload_data = excluded.payload_data,
                updated_at = excluded.updated_at`,
        args: [
          uid,
          slot,
          careerId,
          encoding,
          rawChecksum,
          payload.length,
          JSON.stringify(sanitizedSummary),
          payload,
          updatedAt,
        ],
      });

      res.json({
        ok: true,
        skipped: false,
        slot,
        checksum: rawChecksum,
        byteSize: payload.length,
        updatedAt,
      });
    } catch (err) {
      console.error('[Turso] PUT /dt-career/saves/:slot failed:', err);
      res.status(500).json({ error: 'No se pudo guardar tu partida en la nube.' });
    }
  });

  router.delete('/dt-career/saves/:slot', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const slot = parseSaveSlotParam(String(req.params.slot || ''));
    if (!slot) {
      res.status(400).json({ error: 'Ranura inválida (debe ser 1, 2 o 3).' });
      return;
    }
    try {
      const uid = req.firebaseUser.uid;
      await client.execute({
        sql: 'DELETE FROM dt_career_saves WHERE uid = ? AND slot = ?',
        args: [uid, slot],
      });
      res.json({ ok: true, slot });
    } catch (err) {
      console.error('[Turso] DELETE /dt-career/saves/:slot failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar la partida de la nube.' });
    }
  });

  // -------------------------------------------------------------------------
  // 16. Official Regulations ("Bases") CRUD (Public reads, Admin/Mod writes)
  // -------------------------------------------------------------------------
  router.get('/regulations', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const seasonQuery =
        typeof req.query.temporada === 'string' && /^20\d{2}$/.test(req.query.temporada.trim())
          ? req.query.temporada.trim()
          : null;
      const wantsDrafts = req.query.includeDrafts === '1' || req.query.includeDrafts === 'true';

      let canSeeDrafts = false;
      if (wantsDrafts) {
        const fbUser = await tryOptionalAuth(req, verifyFirebaseIdToken);
        if (fbUser) {
          const actor = await resolveActorProfile(client, fbUser);
          canSeeDrafts = Boolean(actor && isAdminOrModeratorRole(actor.role));
        }
      }

      const conditions: string[] = [];
      const args: InValue[] = [];
      if (!canSeeDrafts) {
        conditions.push('published = 1');
      }
      if (seasonQuery) {
        conditions.push('temporada = ?');
        args.push(seasonQuery);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rs = await client.execute({
        sql: `SELECT data_json FROM regulations ${whereClause} ORDER BY temporada DESC, CASE WHEN scope = 'general' THEN 0 ELSE 1 END, updated_at DESC`,
        args,
      });

      const regulations: RegulationDocument[] = rs.rows
        .map((row) => safeParseJson<RegulationDocument | null>(row.data_json, null))
        .filter((doc): doc is RegulationDocument => Boolean(doc && doc.id && doc.title));

      res.setHeader(
        'Cache-Control',
        canSeeDrafts ? 'no-store' : 'public, max-age=60, stale-while-revalidate=300'
      );
      res.json({ regulations });
    } catch (err) {
      console.error('[Turso] GET /regulations failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las bases del campeonato.' });
    }
  });

  router.put('/regulations/:id', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const id = String(req.params.id || '').trim();
    if (!isValidEntityId(id)) {
      res.status(400).json({ error: 'Identificador de reglamento inválido.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({
          error: 'Solo administración puede publicar o editar las bases oficiales.',
        });
        return;
      }
      const checked = validateRegulationPayload(req.body);
      if (!checked.ok) {
        res.status(400).json({ error: checked.error });
        return;
      }

      const existingRs = await client.execute({
        sql: 'SELECT data_json FROM regulations WHERE id = ? LIMIT 1',
        args: [id],
      });
      const existing =
        existingRs.rows.length > 0
          ? safeParseJson<RegulationDocument | null>(existingRs.rows[0].data_json, null)
          : null;

      const now = new Date().toISOString();
      const revisions = appendRegulationRevision(
        existing,
        checked.data.content,
        checked.data.version
      );
      const doc: RegulationDocument = {
        id,
        ...checked.data,
        revisions,
        authorUid: existing?.authorUid || actor.uid,
        authorName: actor.displayName || existing?.authorName || 'Organización UFRO',
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO regulations (id, temporada, scope, published, data_json, updated_at)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                temporada = excluded.temporada,
                scope = excluded.scope,
                published = excluded.published,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [id, doc.temporada, doc.scope, doc.published ? 1 : 0, JSON.stringify(doc), now],
      });

      onRegulationsMutated?.();
      res.json({ ok: true, regulation: doc });
    } catch (err) {
      console.error('[Turso] PUT /regulations/:id failed:', err);
      res.status(500).json({ error: 'No se pudo guardar el reglamento.' });
    }
  });

  router.delete('/regulations/:id', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const id = String(req.params.id || '').trim();
    if (!isValidEntityId(id)) {
      res.status(400).json({ error: 'Identificador de reglamento inválido.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administración puede eliminar reglamentos.' });
        return;
      }
      await client.execute({
        sql: 'DELETE FROM regulations WHERE id = ?',
        args: [id],
      });
      onRegulationsMutated?.();
      res.json({ ok: true, id });
    } catch (err) {
      console.error('[Turso] DELETE /regulations/:id failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar el reglamento.' });
    }
  });

  // -------------------------------------------------------------------------
  // 16. Official Formal Claims (Reclamos conectados a Bases, NotBot y Mesa Arbitral)
  // -------------------------------------------------------------------------
  const VALID_CLAIM_CATEGORIES = new Set<ClaimCategory>([
    'suplantacion',
    'jugador_suspendido',
    'error_planilla',
    'walkover',
    'conducta',
    'otro',
  ]);
  const VALID_CLAIM_STATUSES = new Set<ClaimStatus>([
    'pendiente',
    'en_revision',
    'acogido',
    'rechazado',
  ]);

  router.get('/claims', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(403).json({ error: 'Debes iniciar sesión con un perfil válido.' });
        return;
      }
      const isOfficial =
        isAdminOrModeratorRole(actor.role) || isRefereeChiefRole(actor.role);
      const temporada =
        typeof req.query.temporada === 'string' && /^20\d{2}$/.test(req.query.temporada.trim())
          ? req.query.temporada.trim()
          : '';

      const where: string[] = [];
      const args: InValue[] = [];
      if (temporada) {
        where.push('temporada = ?');
        args.push(temporada);
      }
      if (!isOfficial) {
        if (actor.delegatedTeamId) {
          where.push('(submitted_by_uid = ? OR team_id = ?)');
          args.push(actor.uid, actor.delegatedTeamId);
        } else {
          where.push('submitted_by_uid = ?');
          args.push(actor.uid);
        }
      }

      const sql = `SELECT data_json FROM claims ${
        where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
      } ORDER BY created_at DESC LIMIT 200`;
      const rs = await client.execute({ sql, args });
      const claims: TournamentClaim[] = rs.rows
        .map((row) => safeParseJson<TournamentClaim | null>(row.data_json, null))
        .filter((c): c is TournamentClaim => Boolean(c && c.id && c.title));

      res.setHeader('Cache-Control', 'no-store');
      res.json({ claims });
    } catch (err) {
      console.error('[Turso] GET /claims failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar los reclamos oficiales.' });
    }
  });

  router.post('/claims', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      const allowedSubmitter =
        actor &&
        (isAdminOrModeratorRole(actor.role) ||
          actor.role === 'delegado' ||
          actor.role === 'arbitro' ||
          isRefereeChiefRole(actor.role));
      if (!actor || !allowedSubmitter) {
        res.status(403).json({
          error:
            'Solo delegados, árbitros y organización pueden ingresar reclamos formales.',
        });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const temporada = String(body.temporada ?? '2027').trim();
      if (!/^20\d{2}$/.test(temporada)) {
        res.status(400).json({ error: 'Temporada inválida para el reclamo.' });
        return;
      }
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
      const description =
        typeof body.description === 'string' ? body.description.trim().slice(0, 2400) : '';
      if (title.length < 5 || description.length < 15) {
        res.status(400).json({
          error: 'Completa un título (mín. 5 caracteres) y detalle verificable (mín. 15 caracteres).',
        });
        return;
      }

      const rawCategory = String(body.category ?? 'otro') as ClaimCategory;
      const category: ClaimCategory = VALID_CLAIM_CATEGORIES.has(rawCategory)
        ? rawCategory
        : 'otro';

      const rawDisc = typeof body.disciplineId === 'string' ? body.disciplineId.trim() : '';
      const disciplineId: DisciplineId | 'general' =
        rawDisc && isValidDisciplineId(rawDisc) ? rawDisc : 'general';

      const matchId =
        typeof body.matchId === 'string' && isValidEntityId(body.matchId.trim())
          ? body.matchId.trim()
          : undefined;
      const matchLabel =
        typeof body.matchLabel === 'string' ? body.matchLabel.trim().slice(0, 160) : undefined;
      const teamId =
        typeof body.teamId === 'string' && isValidEntityId(body.teamId.trim())
          ? body.teamId.trim()
          : actor.delegatedTeamId || undefined;
      const teamName =
        typeof body.teamName === 'string' ? body.teamName.trim().slice(0, 120) : undefined;
      const citedArticle =
        typeof body.citedArticle === 'string'
          ? body.citedArticle.trim().slice(0, 220)
          : undefined;
      const notBotVerdict =
        typeof body.notBotVerdict === 'string'
          ? body.notBotVerdict.trim().slice(0, 260)
          : undefined;
      const withinWindow24h = Boolean(body.withinWindow24h ?? true);

      const now = new Date().toISOString();
      const id = `claim-${temporada}-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;

      const claim: TournamentClaim = {
        id,
        temporada,
        disciplineId,
        matchId,
        matchLabel: matchLabel || undefined,
        teamId,
        teamName: teamName || undefined,
        category,
        title,
        description,
        citedArticle: citedArticle || undefined,
        notBotVerdict: notBotVerdict || undefined,
        withinWindow24h,
        status: 'pendiente',
        submittedByUid: actor.uid,
        submittedByName: actor.displayName || actor.email || 'Delegado UFRO',
        submittedByRole: actor.role,
        createdAt: now,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO claims (id, temporada, status, submitted_by_uid, team_id, match_id, data_json, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          claim.id,
          claim.temporada,
          claim.status,
          claim.submittedByUid,
          claim.teamId ?? null,
          claim.matchId ?? null,
          JSON.stringify(claim),
          now,
          now,
        ],
      });

      res.status(201).json({ ok: true, claim });
    } catch (err) {
      console.error('[Turso] POST /claims failed:', err);
      res.status(500).json({ error: 'No se pudo registrar el reclamo formal.' });
    }
  });

  router.patch('/claims/:id', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    const id = String(req.params.id || '').trim();
    if (!isValidEntityId(id)) {
      res.status(400).json({ error: 'Identificador de reclamo inválido.' });
      return;
    }
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({
          error: 'Solo la Organización o Comisión Disciplinaria puede resolver reclamos.',
        });
        return;
      }

      const existingRs = await client.execute({
        sql: 'SELECT data_json FROM claims WHERE id = ? LIMIT 1',
        args: [id],
      });
      if (existingRs.rows.length === 0) {
        res.status(404).json({ error: 'Reclamo no encontrado.' });
        return;
      }
      const existing = safeParseJson<TournamentClaim | null>(existingRs.rows[0].data_json, null);
      if (!existing) {
        res.status(404).json({ error: 'Registro de reclamo dañado.' });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const rawStatus = String(body.status ?? existing.status) as ClaimStatus;
      if (!VALID_CLAIM_STATUSES.has(rawStatus)) {
        res.status(400).json({ error: 'Estado de reclamo inválido.' });
        return;
      }
      const resolutionNote =
        typeof body.resolutionNote === 'string'
          ? body.resolutionNote.trim().slice(0, 1200)
          : existing.resolutionNote;

      const now = new Date().toISOString();
      const updated: TournamentClaim = {
        ...existing,
        status: rawStatus,
        resolutionNote: resolutionNote || undefined,
        resolvedByUid: actor.uid,
        resolvedByName: actor.displayName || actor.email || 'Organización UFRO',
        resolvedAt: rawStatus === 'acogido' || rawStatus === 'rechazado' ? now : existing.resolvedAt,
        updatedAt: now,
      };

      await client.execute({
        sql: 'UPDATE claims SET status = ?, data_json = ?, updated_at = ? WHERE id = ?',
        args: [updated.status, JSON.stringify(updated), now, id],
      });

      if (updated.submittedByUid && updated.submittedByUid !== actor.uid) {
        const statusText =
          updated.status === 'acogido'
            ? 'fue acogido'
            : updated.status === 'rechazado'
            ? 'fue rechazado'
            : updated.status === 'en_revision'
            ? 'pasó a revisión'
            : 'fue actualizado';
        await pushUserNotification(client, {
          userUid: updated.submittedByUid,
          category: 'claim',
          title: `Tu reclamo ${statusText}`,
          body: updated.resolutionNote
            ? `Resolución: ${updated.resolutionNote}`
            : `La Organización actualizó el estado de tu reclamo (${updated.category || 'Reclamo oficial'}).`,
          actionSection: 'delegado',
          actionLabel: 'Ver estado en Portal',
          relatedId: updated.id,
        });
      }

      res.json({ ok: true, claim: updated });
    } catch (err) {
      console.error('[Turso] PATCH /claims/:id failed:', err);
      res.status(500).json({ error: 'No se pudo actualizar la resolución del reclamo.' });
    }
  });

  // ============================================================================
  // PICK'EM INTERCARRERAS UFRO (Pronósticos por temporada y disciplina)
  // ============================================================================
  const readPickEmLocks = async (client: Client): Promise<Record<string, boolean>> => {
    const rs = await client.execute({
      sql: 'SELECT data_json FROM settings WHERE id = ? LIMIT 1',
      args: ['pickem_locks'],
    });
    if (rs.rows.length === 0) return {};
    return safeParseJson<Record<string, boolean>>(rs.rows[0].data_json, {});
  };

  router.get('/pickem', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const temporada = String(req.query.temporada ?? '2027').trim();
      const disciplineId = String(req.query.disciplineId ?? '').trim();
      if (!/^20\d{2}$/.test(temporada) || !isValidDisciplineId(disciplineId)) {
        res.status(400).json({ error: 'Temporada o disciplina inválida.' });
        return;
      }

      const [entriesRs, locks] = await Promise.all([
        client.execute({
          sql: 'SELECT data_json FROM pickem_entries WHERE temporada = ? AND discipline_id = ? ORDER BY updated_at DESC LIMIT 300',
          args: [temporada, disciplineId],
        }),
        readPickEmLocks(client),
      ]);

      const entries: PickEmEntry[] = entriesRs.rows
        .map((row) => safeParseJson<PickEmEntry | null>(row.data_json, null))
        .filter((e): e is PickEmEntry => Boolean(e && e.id && e.userUid));

      const lockKey = `${temporada}:${disciplineId}`;
      res.setHeader('Cache-Control', 'no-store');
      res.json({ entries, locked: Boolean(locks[lockKey]) });
    } catch (err) {
      console.error('[Turso] GET /pickem failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar los pronósticos del Pick’Em.' });
    }
  });

  router.put('/pickem', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(403).json({ error: 'Debes iniciar sesión para guardar tu Pick’Em.' });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const temporada = String(body.temporada ?? '2027').trim();
      const disciplineId = String(body.disciplineId ?? '').trim();
      if (!/^20\d{2}$/.test(temporada) || !isValidDisciplineId(disciplineId)) {
        res.status(400).json({ error: 'Temporada o disciplina inválida.' });
        return;
      }

      const locks = await readPickEmLocks(client);
      const lockKey = `${temporada}:${disciplineId}`;
      if (locks[lockKey] && !isAdminOrModeratorRole(actor.role)) {
        res.status(423).json({
          error: 'El Pick’Em para esta disciplina ya está cerrado por la organización.',
        });
        return;
      }

      // Sanitize groupRankings & playoffWinners
      const rawGroupRankings =
        body.groupRankings && typeof body.groupRankings === 'object'
          ? (body.groupRankings as Record<string, unknown>)
          : {};
      const groupRankings: Record<string, string[]> = {};
      for (const [groupKey, rawList] of Object.entries(rawGroupRankings).slice(0, 12)) {
        const cleanGroup = groupKey.trim().slice(0, 32);
        if (!cleanGroup || !Array.isArray(rawList)) continue;
        const cleanIds = rawList
          .filter((item): item is string => typeof item === 'string' && isValidEntityId(item.trim()))
          .map((item) => item.trim())
          .slice(0, 24);
        if (cleanIds.length > 0) groupRankings[cleanGroup] = cleanIds;
      }

      const rawPlayoffs =
        body.playoffWinners && typeof body.playoffWinners === 'object'
          ? (body.playoffWinners as Record<string, unknown>)
          : {};
      const playoffWinners: Record<string, string> = {};
      for (const [slotKey, rawTeam] of Object.entries(rawPlayoffs).slice(0, 32)) {
        const cleanSlot = slotKey.trim().slice(0, 24);
        if (
          cleanSlot &&
          typeof rawTeam === 'string' &&
          isValidEntityId(rawTeam.trim())
        ) {
          playoffWinners[cleanSlot] = rawTeam.trim();
        }
      }

      const championTeamId =
        typeof body.championTeamId === 'string' && isValidEntityId(body.championTeamId.trim())
          ? body.championTeamId.trim()
          : playoffWinners['FINAL'] ?? '';

      if (Object.keys(groupRankings).length === 0 && !championTeamId) {
        res.status(400).json({
          error: 'Completa al menos las posiciones de un grupo o tu campeón antes de guardar.',
        });
        return;
      }

      const now = new Date().toISOString();
      const id = `pickem_${temporada}_${disciplineId}_${actor.uid}`;
      const existingRs = await client.execute({
        sql: 'SELECT data_json FROM pickem_entries WHERE id = ? LIMIT 1',
        args: [id],
      });
      const prev =
        existingRs.rows.length > 0
          ? safeParseJson<PickEmEntry | null>(existingRs.rows[0].data_json, null)
          : null;

      const entry: PickEmEntry = {
        id,
        temporada,
        disciplineId,
        userUid: actor.uid,
        displayName: (actor.displayName || actor.email || 'Estudiante UFRO').slice(0, 80),
        groupRankings,
        playoffWinners,
        championTeamId,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO pickem_entries (id, temporada, discipline_id, user_uid, display_name, data_json, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                display_name = excluded.display_name,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [
          entry.id,
          entry.temporada,
          entry.disciplineId,
          entry.userUid,
          entry.displayName,
          JSON.stringify(entry),
          now,
        ],
      });

      res.json({ ok: true, entry });
    } catch (err) {
      console.error('[Turso] PUT /pickem failed:', err);
      res.status(500).json({ error: 'No se pudo guardar tu pronóstico Pick’Em.' });
    }
  });

  router.patch('/pickem/lock', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo Administración puede abrir o cerrar el Pick’Em.' });
        return;
      }
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const temporada = String(body.temporada ?? '2027').trim();
      const disciplineId = String(body.disciplineId ?? '').trim();
      if (!/^20\d{2}$/.test(temporada) || !isValidDisciplineId(disciplineId)) {
        res.status(400).json({ error: 'Temporada o disciplina inválida.' });
        return;
      }
      const locked = Boolean(body.locked);
      const locks = await readPickEmLocks(client);
      locks[`${temporada}:${disciplineId}`] = locked;
      const now = new Date().toISOString();
      await client.execute({
        sql: `INSERT INTO settings (id, data_json, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
        args: ['pickem_locks', JSON.stringify(locks), now],
      });
      res.json({ ok: true, locked });
    } catch (err) {
      console.error('[Turso] PATCH /pickem/lock failed:', err);
      res.status(500).json({ error: 'No se pudo actualizar el estado del Pick’Em.' });
    }
  });

  // ============================================================================
  // PROGRAMACIÓN DE PARTIDOS POR DELEGADOS (ACUERDO DE FECHA/HORA/CANCHA)
  // ============================================================================
  router.get('/schedule-proposals', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(403).json({ error: 'Debes iniciar sesión para ver propuestas de programación.' });
        return;
      }
      const isOfficial =
        isAdminOrModeratorRole(actor.role) || isRefereeChiefRole(actor.role);
      if (!isOfficial && actor.role !== 'delegado') {
        res.status(403).json({ error: 'Solo delegados y organización pueden gestionar horarios.' });
        return;
      }

      const temporada =
        typeof req.query.temporada === 'string' && /^20\d{2}$/.test(req.query.temporada.trim())
          ? req.query.temporada.trim()
          : '';

      const where: string[] = [];
      const args: InValue[] = [];
      if (temporada) {
        where.push('temporada = ?');
        args.push(temporada);
      }
      if (!isOfficial) {
        if (!actor.delegatedTeamId) {
          res.json({ proposals: [] });
          return;
        }
        where.push('(home_team_id = ? OR away_team_id = ?)');
        args.push(actor.delegatedTeamId, actor.delegatedTeamId);
      }

      const sql = `SELECT data_json FROM schedule_proposals ${
        where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
      } ORDER BY created_at DESC LIMIT 200`;
      const rs = await client.execute({ sql, args });
      const proposals: MatchScheduleProposal[] = rs.rows
        .map((row) => safeParseJson<MatchScheduleProposal | null>(row.data_json, null))
        .filter((p): p is MatchScheduleProposal => Boolean(p && p.id && p.matchId));

      res.setHeader('Cache-Control', 'no-store');
      res.json({ proposals });
    } catch (err) {
      console.error('[Turso] GET /schedule-proposals failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las propuestas de programación.' });
    }
  });

  router.post('/schedule-proposals', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      const isOfficial = actor && isAdminOrModeratorRole(actor.role);
      if (!actor || (!isOfficial && actor.role !== 'delegado')) {
        res.status(403).json({
          error: 'Solo delegados asignados y Administración pueden proponer horarios de partido.',
        });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const matchId = typeof body.matchId === 'string' ? body.matchId.trim() : '';
      const proposedFecha = typeof body.proposedFecha === 'string' ? body.proposedFecha.trim() : '';
      const proposedHora = typeof body.proposedHora === 'string' ? body.proposedHora.trim() : '';
      const proposedCancha =
        typeof body.proposedCancha === 'string' ? body.proposedCancha.trim().slice(0, 80) : '';
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 400) : undefined;

      if (!isValidEntityId(matchId)) {
        res.status(400).json({ error: 'Partido inválido.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(proposedFecha) || !/^\d{2}:\d{2}$/.test(proposedHora)) {
        res.status(400).json({ error: 'Ingresa una fecha (YYYY-MM-DD) y hora (HH:MM) válidas.' });
        return;
      }
      if (proposedCancha.length < 2) {
        res.status(400).json({ error: 'Especifica una cancha o recinto válido.' });
        return;
      }

      // Verify match exists & is PROGRAMADO
      const matchRs = await client.execute({
        sql: 'SELECT data_json FROM matches WHERE id = ? LIMIT 1',
        args: [matchId],
      });
      if (matchRs.rows.length === 0) {
        res.status(404).json({ error: 'Encuentro no encontrado.' });
        return;
      }
      const targetMatch = safeParseJson<Match | null>(matchRs.rows[0].data_json, null);
      if (!targetMatch) {
        res.status(404).json({ error: 'Datos del encuentro no disponibles.' });
        return;
      }
      if (targetMatch.status !== 'PROGRAMADO') {
        res.status(400).json({
          error: 'Solo se puede reprogramar un encuentro que aún esté en estado PROGRAMADO.',
        });
        return;
      }

      if (
        !isOfficial &&
        actor.delegatedTeamId !== targetMatch.homeTeamId &&
        actor.delegatedTeamId !== targetMatch.awayTeamId
      ) {
        res.status(403).json({
          error: 'Solo puedes proponer horarios para encuentros donde participa tu equipo.',
        });
        return;
      }

      // Check for court + date + time collision with other active matches
      const otherMatchesRs = await client.execute({
        sql: "SELECT id, data_json FROM matches WHERE id != ? AND status != 'FINALIZADO'",
        args: [matchId],
      });
      const normCancha = proposedCancha.toLowerCase();
      for (const row of otherMatchesRs.rows) {
        const other = safeParseJson<Match | null>(row.data_json, null);
        if (!other) continue;
        if (
          (other.fecha || '').trim() === proposedFecha &&
          (other.hora || '').trim() === proposedHora &&
          (other.cancha || '').trim().toLowerCase() === normCancha
        ) {
          res.status(409).json({
            error: `Conflicto de cancha: ya existe otro partido programado en ${proposedCancha} el ${proposedFecha} a las ${proposedHora}.`,
          });
          return;
        }
      }

      const now = new Date().toISOString();
      const temporada =
        typeof body.temporada === 'string' && /^20\d{2}$/.test(body.temporada.trim())
          ? body.temporada.trim()
          : targetMatch.temporada || '2027';

      const proposedByTeamId =
        actor.delegatedTeamId &&
        (actor.delegatedTeamId === targetMatch.homeTeamId ||
          actor.delegatedTeamId === targetMatch.awayTeamId)
          ? actor.delegatedTeamId
          : targetMatch.homeTeamId;

      const proposal: MatchScheduleProposal = {
        id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        temporada,
        matchId: targetMatch.id,
        disciplineId: targetMatch.disciplineId,
        homeTeamId: targetMatch.homeTeamId,
        awayTeamId: targetMatch.awayTeamId,
        proposedByUid: actor.uid,
        proposedByName: (actor.displayName || actor.email || 'Delegado UFRO').slice(0, 80),
        proposedByTeamId,
        proposedFecha,
        proposedHora,
        proposedCancha,
        note: note || undefined,
        status: 'pendiente',
        createdAt: now,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO schedule_proposals (
                id, temporada, match_id, discipline_id, home_team_id, away_team_id,
                status, proposed_by_uid, proposed_by_team_id, data_json, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          proposal.id,
          proposal.temporada,
          proposal.matchId,
          proposal.disciplineId,
          proposal.homeTeamId,
          proposal.awayTeamId,
          proposal.status,
          proposal.proposedByUid,
          proposal.proposedByTeamId,
          JSON.stringify(proposal),
          now,
          now,
        ],
      });

      const counterpartTeamId =
        proposal.proposedByTeamId === proposal.homeTeamId
          ? proposal.awayTeamId
          : proposal.homeTeamId;
      await notifyTeamDelegates(client, counterpartTeamId, actor.uid, {
        category: 'schedule_proposal',
        title: 'Nueva propuesta de programación',
        body: `${proposal.proposedByName} propuso jugar el ${proposal.proposedFecha} a las ${proposal.proposedHora} en ${proposal.proposedCancha}.`,
        actionSection: 'delegado',
        actionLabel: 'Responder propuesta',
        relatedId: proposal.id,
      });

      res.status(201).json({ ok: true, proposal });
    } catch (err) {
      console.error('[Turso] POST /schedule-proposals failed:', err);
      res.status(500).json({ error: 'No se pudo registrar la propuesta de horario.' });
    }
  });

  router.patch('/schedule-proposals/:id', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      const isOfficial = actor && isAdminOrModeratorRole(actor.role);
      if (!actor || (!isOfficial && actor.role !== 'delegado')) {
        res.status(403).json({ error: 'Sin permisos para responder propuestas de horario.' });
        return;
      }

      const id = String(req.params.id ?? '').trim();
      if (!isValidEntityId(id)) {
        res.status(400).json({ error: 'ID de propuesta inválido.' });
        return;
      }

      const propRs = await client.execute({
        sql: 'SELECT data_json FROM schedule_proposals WHERE id = ? LIMIT 1',
        args: [id],
      });
      if (propRs.rows.length === 0) {
        res.status(404).json({ error: 'Propuesta no encontrada.' });
        return;
      }
      const existing = safeParseJson<MatchScheduleProposal | null>(propRs.rows[0].data_json, null);
      if (!existing) {
        res.status(404).json({ error: 'Registro de propuesta dañado.' });
        return;
      }
      if (existing.status !== 'pendiente') {
        res.status(400).json({ error: 'Esta propuesta ya fue resuelta anteriormente.' });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const action = String(body.action ?? '').trim();
      const responseNote =
        typeof body.responseNote === 'string' ? body.responseNote.trim().slice(0, 400) : undefined;

      const isHomeDelegate = actor.delegatedTeamId === existing.homeTeamId;
      const isAwayDelegate = actor.delegatedTeamId === existing.awayTeamId;
      const isCounterpartDelegate =
        (isHomeDelegate || isAwayDelegate) &&
        actor.delegatedTeamId !== existing.proposedByTeamId;
      const isProposer = actor.uid === existing.proposedByUid || actor.delegatedTeamId === existing.proposedByTeamId;

      if (action === 'cancel') {
        if (!isOfficial && !isProposer) {
          res.status(403).json({ error: 'Solo quien creó la propuesta puede cancelarla.' });
          return;
        }
      } else if (action === 'accept' || action === 'reject') {
        if (!isOfficial && !isCounterpartDelegate) {
          res.status(403).json({
            error:
              'La confirmación o rechazo debe realizarla el delegado del equipo rival o Administración.',
          });
          return;
        }
      } else {
        res.status(400).json({ error: 'Acción inválida (usa accept, reject o cancel).' });
        return;
      }

      const now = new Date().toISOString();
      let updatedMatch: Match | undefined;

      if (action === 'accept') {
        const matchRs = await client.execute({
          sql: 'SELECT data_json FROM matches WHERE id = ? LIMIT 1',
          args: [existing.matchId],
        });
        const targetMatch =
          matchRs.rows.length > 0
            ? safeParseJson<Match | null>(matchRs.rows[0].data_json, null)
            : null;
        if (!targetMatch || targetMatch.status !== 'PROGRAMADO') {
          res.status(400).json({
            error: 'El partido ya no está disponible para reprogramación.',
          });
          return;
        }

        // Re-check court conflict right before committing
        const otherMatchesRs = await client.execute({
          sql: "SELECT id, data_json FROM matches WHERE id != ? AND status != 'FINALIZADO'",
          args: [targetMatch.id],
        });
        const normCancha = existing.proposedCancha.toLowerCase();
        for (const row of otherMatchesRs.rows) {
          const other = safeParseJson<Match | null>(row.data_json, null);
          if (!other) continue;
          if (
            (other.fecha || '').trim() === existing.proposedFecha &&
            (other.hora || '').trim() === existing.proposedHora &&
            (other.cancha || '').trim().toLowerCase() === normCancha
          ) {
            res.status(409).json({
              error: `Esa cancha y horario (${existing.proposedFecha} ${existing.proposedHora}) ya fue tomada por otro encuentro.`,
            });
            return;
          }
        }

        updatedMatch = {
          ...targetMatch,
          fecha: existing.proposedFecha,
          hora: existing.proposedHora,
          cancha: existing.proposedCancha,
        };
        await client.execute({
          sql: 'UPDATE matches SET data_json = ?, updated_at = ? WHERE id = ?',
          args: [JSON.stringify(updatedMatch), now, updatedMatch.id],
        });
      }

      const nextStatus =
        action === 'accept' ? 'aprobada' : action === 'reject' ? 'rechazada' : 'cancelada';
      const updatedProposal: MatchScheduleProposal = {
        ...existing,
        status: nextStatus,
        respondedByUid: actor.uid,
        respondedByName: (actor.displayName || actor.email || 'Delegado UFRO').slice(0, 80),
        responseNote: responseNote || undefined,
        updatedAt: now,
      };

      await client.execute({
        sql: 'UPDATE schedule_proposals SET status = ?, data_json = ?, updated_at = ? WHERE id = ?',
        args: [updatedProposal.status, JSON.stringify(updatedProposal), now, id],
      });

      if (existing.proposedByUid && existing.proposedByUid !== actor.uid) {
        const verdict =
          action === 'accept'
            ? 'fue aprobada y el partido quedó reprogramado'
            : action === 'reject'
            ? 'fue rechazada'
            : 'fue cancelada';
        await pushUserNotification(client, {
          userUid: existing.proposedByUid,
          category: 'schedule_proposal',
          title: `Propuesta de horario ${action === 'accept' ? 'confirmada' : 'actualizada'}`,
          body: `Tu propuesta (${existing.proposedFecha} ${existing.proposedHora}, ${existing.proposedCancha}) ${verdict}.${responseNote ? ` Nota: ${responseNote}` : ''}`,
          actionSection: 'delegado',
          actionLabel: 'Ir al Portal Delegado',
          relatedId: updatedProposal.id,
        });
      }

      res.json({ ok: true, proposal: updatedProposal, updatedMatch });
    } catch (err) {
      console.error('[Turso] PATCH /schedule-proposals/:id failed:', err);
      res.status(500).json({ error: 'No se pudo responder la propuesta de programación.' });
    }
  });

  // =========================================================================
  // PLAYER ACCOUNT LINKING (Instant verification via RUT/Email + Approval flow)
  // =========================================================================
  const normalizeRutComparable = (raw: string): string =>
    raw
      .toUpperCase()
      .replace(/[^0-9K]/g, '')
      .trim();

  const isSafeExternalUrl = (raw: string, allowRelativeAssets = false): boolean => {
    const trimmed = raw.trim();
    if (!trimmed) return true;
    if (allowRelativeAssets && (trimmed.startsWith('/assets/') || trimmed.startsWith('data:image/'))) {
      return true;
    }
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  async function hydratePlayerWithPrivate(client: Client, playerId: string): Promise<Player | null> {
    const [pRs, privRs] = await Promise.all([
      client.execute({
        sql: 'SELECT data_json FROM players WHERE id = ? LIMIT 1',
        args: [playerId],
      }),
      client.execute({
        sql: 'SELECT rut, numero_matricula, correo_institucional, fecha_nacimiento FROM player_private WHERE player_id = ? LIMIT 1',
        args: [playerId],
      }),
    ]);
    if (pRs.rows.length === 0) return null;
    const base = safeParseJson<Player | null>(pRs.rows[0].data_json, null);
    if (!base) return null;
    if (privRs.rows.length === 0) return base;
    const priv = privRs.rows[0];
    return {
      ...base,
      rut: String(priv.rut || base.rut || ''),
      numeroMatricula: String(priv.numero_matricula || base.numeroMatricula || ''),
      correoInstitucional: String(priv.correo_institucional || base.correoInstitucional || ''),
      fechaNacimiento: String(priv.fecha_nacimiento || base.fechaNacimiento || ''),
    };
  }

  async function linkUserToPlayerAtomic(
    client: Client,
    targetUid: string,
    playerId: string
  ): Promise<{ user: AppUserProfile; player: Player } | { error: string; status: number }> {
    const [userProfile, playerObj] = await Promise.all([
      fetchUserProfile(client, targetUid),
      hydratePlayerWithPrivate(client, playerId),
    ]);
    if (!userProfile) {
      return { error: 'Cuenta de usuario no encontrada.', status: 404 };
    }
    if (!playerObj) {
      return { error: 'La ficha de jugador ya no existe.', status: 404 };
    }

    // Ensure no OTHER user already holds this linked_player_id
    const ownerRs = await client.execute({
      sql: 'SELECT uid, display_name FROM users WHERE linked_player_id = ? AND uid != ? LIMIT 1',
      args: [playerId, targetUid],
    });
    if (ownerRs.rows.length > 0) {
      return {
        error: 'Esta ficha de jugador ya se encuentra enlazada a otra cuenta oficial.',
        status: 409,
      };
    }

    const now = new Date().toISOString();
    const nextRole: UserRole =
      userProfile.role === 'tradicional' ? 'jugador' : userProfile.role;
    const updatedUser: AppUserProfile = {
      ...userProfile,
      role: nextRole,
      linkedPlayerId: playerId,
      updatedAt: now,
    };

    await client.execute({
      sql: 'UPDATE users SET role = ?, linked_player_id = ?, data_json = ?, updated_at = ? WHERE uid = ?',
      args: [updatedUser.role, playerId, JSON.stringify(updatedUser), now, targetUid],
    });

    return { user: updatedUser, player: playerObj };
  }

  router.post('/player-link/verify', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Debes iniciar sesión para vincular tu ficha.' });
        return;
      }

      const rawRut = String(req.body?.rut || '').trim();
      const rawCorreo = String(req.body?.correoInstitucional || '').trim().toLowerCase();
      const rawMatricula = String(req.body?.numeroMatricula || '').trim();
      const actorEmail = (actor.email || req.firebaseUser?.email || '').trim().toLowerCase();
      const candidateEmail =
        rawCorreo ||
        (actorEmail.endsWith('@ufromail.cl') || actorEmail.endsWith('@ufrontera.cl')
          ? actorEmail
          : '');

      const normRut = normalizeRutComparable(rawRut);
      const normMatricula = rawMatricula.replace(/[^0-9A-Za-z-]/g, '').toUpperCase();

      if (!normRut && !candidateEmail && !normMatricula) {
        res.status(400).json({
          error: 'Ingresa tu RUT, tu matrícula o tu correo institucional UFRO para verificar tu ficha.',
        });
        return;
      }

      const privRs = await client.execute({
        sql: 'SELECT player_id, rut, numero_matricula, correo_institucional FROM player_private',
        args: [],
      });

      const matchedPlayerIds: string[] = [];
      for (const row of privRs.rows) {
        const pid = String(row.player_id || '');
        if (!pid) continue;
        const rowRut = normalizeRutComparable(String(row.rut || ''));
        const rowEmail = String(row.correo_institucional || '').trim().toLowerCase();
        const rowMat = String(row.numero_matricula || '')
          .replace(/[^0-9A-Za-z-]/g, '')
          .toUpperCase();

        const rutMatch = Boolean(normRut && normRut.length >= 7 && rowRut && rowRut === normRut);
        const emailMatch = Boolean(candidateEmail && rowEmail && rowEmail === candidateEmail);
        const matMatch = Boolean(normMatricula && normMatricula.length >= 5 && rowMat && rowMat === normMatricula);

        if (rutMatch || emailMatch || matMatch) {
          matchedPlayerIds.push(pid);
        }
      }

      if (matchedPlayerIds.length === 0) {
        res.json({
          ok: true,
          linked: false,
          message:
            'No encontramos una coincidencia automática en los registros privados. Puedes buscar tu ficha y enviar una solicitud de aprobación a tu delegado u organización.',
        });
        return;
      }

      // Prefer the first playerId not already owned by another account
      let chosenPlayerId: string | null = null;
      for (const pid of matchedPlayerIds) {
        const ownerRs = await client.execute({
          sql: 'SELECT uid FROM users WHERE linked_player_id = ? AND uid != ? LIMIT 1',
          args: [pid, actor.uid],
        });
        if (ownerRs.rows.length === 0) {
          chosenPlayerId = pid;
          break;
        }
      }

      if (!chosenPlayerId) {
        res.status(409).json({
          error:
            'La ficha coincidente ya está enlazada a otra cuenta. Si crees que es un error, contacta a tu delegado o a la organización.',
        });
        return;
      }

      const result = await linkUserToPlayerAtomic(client, actor.uid, chosenPlayerId);
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.json({
        ok: true,
        linked: true,
        user: result.user,
        player: result.player,
      });
    } catch (err) {
      console.error('[Turso] POST /player-link/verify failed:', err);
      res.status(500).json({ error: 'No se pudo verificar tu ficha de jugador.' });
    }
  });

  router.post('/player-link/requests', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Debes iniciar sesión para solicitar vinculación.' });
        return;
      }

      const playerId = String(req.body?.playerId || '').trim();
      const note = String(req.body?.note || '').trim().slice(0, 300);
      if (!isValidEntityId(playerId)) {
        res.status(400).json({ error: 'Ficha de jugador inválida.' });
        return;
      }

      const playerRs = await client.execute({
        sql: 'SELECT data_json FROM players WHERE id = ? LIMIT 1',
        args: [playerId],
      });
      if (playerRs.rows.length === 0) {
        res.status(404).json({ error: 'Jugador no encontrado.' });
        return;
      }
      const player = safeParseJson<Player | null>(playerRs.rows[0].data_json, null);
      if (!player) {
        res.status(404).json({ error: 'Ficha de jugador corrupta o inexistente.' });
        return;
      }

      // Check if player already linked to another user
      const ownerRs = await client.execute({
        sql: 'SELECT uid FROM users WHERE linked_player_id = ? LIMIT 1',
        args: [playerId],
      });
      if (ownerRs.rows.length > 0) {
        const ownerUid = String(ownerRs.rows[0].uid || '');
        if (ownerUid === actor.uid) {
          res.status(400).json({ error: 'Ya tienes esta ficha vinculada a tu cuenta.' });
          return;
        }
        res.status(409).json({
          error: 'Esta ficha ya se encuentra vinculada a otra cuenta oficial.',
        });
        return;
      }

      // Prevent duplicate pending request from same user for same player
      const dupRs = await client.execute({
        sql: "SELECT id FROM player_link_requests WHERE user_uid = ? AND player_id = ? AND status = 'pendiente' LIMIT 1",
        args: [actor.uid, playerId],
      });
      if (dupRs.rows.length > 0) {
        res.status(409).json({
          error: 'Ya tienes una solicitud pendiente para vincular esta ficha.',
        });
        return;
      }

      const teamRs = await client.execute({
        sql: 'SELECT nombre FROM teams WHERE id = ? LIMIT 1',
        args: [player.teamId],
      });
      const teamName = teamRs.rows.length > 0 ? String(teamRs.rows[0].nombre || '') : player.teamId;

      const now = new Date().toISOString();
      const id = `plink-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const requestRecord: PlayerLinkRequest = {
        id,
        userUid: actor.uid,
        userEmail: actor.email || req.firebaseUser?.email || '',
        userDisplayName: (actor.displayName || actor.email || 'Usuario UFRO').slice(0, 80),
        playerId: player.id,
        playerName: `${player.nombre} ${player.apellidoPaterno}`.trim(),
        teamId: player.teamId,
        teamName,
        disciplineId: player.disciplineId,
        status: 'pendiente',
        note: note || undefined,
        createdAt: now,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO player_link_requests (id, user_uid, player_id, team_id, status, data_json, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          requestRecord.id,
          requestRecord.userUid,
          requestRecord.playerId,
          requestRecord.teamId,
          requestRecord.status,
          JSON.stringify(requestRecord),
          now,
          now,
        ],
      });

      res.status(201).json({ ok: true, request: requestRecord });
    } catch (err) {
      console.error('[Turso] POST /player-link/requests failed:', err);
      res.status(500).json({ error: 'No se pudo enviar la solicitud de vinculación.' });
    }
  });

  router.get('/player-link/requests', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Debes iniciar sesión.' });
        return;
      }

      let rs;
      if (isAdminOrModeratorRole(actor.role)) {
        rs = await client.execute({
          sql: 'SELECT data_json FROM player_link_requests ORDER BY created_at DESC LIMIT 200',
          args: [],
        });
      } else if (actor.role === 'delegado' && actor.delegatedTeamId) {
        rs = await client.execute({
          sql: 'SELECT data_json FROM player_link_requests WHERE team_id = ? OR user_uid = ? ORDER BY created_at DESC LIMIT 120',
          args: [actor.delegatedTeamId, actor.uid],
        });
      } else {
        rs = await client.execute({
          sql: 'SELECT data_json FROM player_link_requests WHERE user_uid = ? ORDER BY created_at DESC LIMIT 40',
          args: [actor.uid],
        });
      }

      const requests = rs.rows
        .map((r) => safeParseJson<PlayerLinkRequest | null>(r.data_json, null))
        .filter((x): x is PlayerLinkRequest => Boolean(x));

      res.json({ ok: true, requests });
    } catch (err) {
      console.error('[Turso] GET /player-link/requests failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las solicitudes de vinculación.' });
    }
  });

  router.patch('/player-link/requests/:id', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Debes iniciar sesión.' });
        return;
      }

      const id = String(req.params.id || '').trim();
      const action = String(req.body?.action || '').trim();
      const reviewNote = String(req.body?.reviewNote || '').trim().slice(0, 260);
      if (!isValidEntityId(id) || (action !== 'approve' && action !== 'reject')) {
        res.status(400).json({ error: 'Acción de revisión inválida.' });
        return;
      }

      const rs = await client.execute({
        sql: 'SELECT data_json FROM player_link_requests WHERE id = ? LIMIT 1',
        args: [id],
      });
      if (rs.rows.length === 0) {
        res.status(404).json({ error: 'Solicitud no encontrada.' });
        return;
      }
      const existing = safeParseJson<PlayerLinkRequest | null>(rs.rows[0].data_json, null);
      if (!existing) {
        res.status(404).json({ error: 'Solicitud corrupta.' });
        return;
      }

      const isAllowedReviewer =
        isAdminOrModeratorRole(actor.role) ||
        (actor.role === 'delegado' && actor.delegatedTeamId === existing.teamId);

      if (!isAllowedReviewer) {
        res.status(403).json({ error: 'No tienes permisos para revisar esta solicitud.' });
        return;
      }

      if (existing.status !== 'pendiente') {
        res.status(400).json({ error: 'Esta solicitud ya fue resuelta.' });
        return;
      }

      const now = new Date().toISOString();
      if (action === 'approve') {
        const linkRes = await linkUserToPlayerAtomic(client, existing.userUid, existing.playerId);
        if ('error' in linkRes) {
          res.status(linkRes.status).json({ error: linkRes.error });
          return;
        }
        // Reject any competing pending requests for the same player
        const compRs = await client.execute({
          sql: "SELECT id, data_json FROM player_link_requests WHERE player_id = ? AND id != ? AND status = 'pendiente'",
          args: [existing.playerId, existing.id],
        });
        for (const row of compRs.rows) {
          const comp = safeParseJson<PlayerLinkRequest | null>(row.data_json, null);
          if (!comp) continue;
          const rejectedComp: PlayerLinkRequest = {
            ...comp,
            status: 'rechazada',
            reviewedByUid: actor.uid,
            reviewedByName: (actor.displayName || actor.email || 'Revisor UFRO').slice(0, 80),
            reviewNote: 'La ficha fue aprobada para otra cuenta.',
            updatedAt: now,
          };
          await client.execute({
            sql: 'UPDATE player_link_requests SET status = ?, data_json = ?, updated_at = ? WHERE id = ?',
            args: ['rechazada', JSON.stringify(rejectedComp), now, comp.id],
          });
        }
      }

      const nextStatus: PlayerLinkRequestStatus = action === 'approve' ? 'aprobada' : 'rechazada';
      const updatedRequest: PlayerLinkRequest = {
        ...existing,
        status: nextStatus,
        reviewedByUid: actor.uid,
        reviewedByName: (actor.displayName || actor.email || 'Revisor UFRO').slice(0, 80),
        reviewNote: reviewNote || undefined,
        updatedAt: now,
      };

      await client.execute({
        sql: 'UPDATE player_link_requests SET status = ?, data_json = ?, updated_at = ? WHERE id = ?',
        args: [updatedRequest.status, JSON.stringify(updatedRequest), now, existing.id],
      });

      await pushUserNotification(client, {
        userUid: existing.userUid,
        category: 'player_link',
        title:
          action === 'approve'
            ? '¡Cuenta vinculada a tu ficha oficial!'
            : 'Solicitud de vinculación rechazada',
        body:
          action === 'approve'
            ? `Se aprobó la vinculación con la ficha de ${existing.playerName}. Ya puedes ver tus estadísticas y editar tu perfil.`
            : `Tu solicitud para vincular la ficha de ${existing.playerName} fue rechazada.${reviewNote ? ` Motivo: ${reviewNote}` : ''}`,
        actionSection: 'cuenta',
        actionLabel: 'Abrir Mi Cuenta',
        relatedId: existing.id,
      });

      res.json({ ok: true, request: updatedRequest });
    } catch (err) {
      console.error('[Turso] PATCH /player-link/requests/:id failed:', err);
      res.status(500).json({ error: 'No se pudo procesar la solicitud de vinculación.' });
    }
  });

  router.delete('/player-link', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Debes iniciar sesión.' });
        return;
      }
      const now = new Date().toISOString();
      const updatedUser: AppUserProfile = {
        ...actor,
        linkedPlayerId: undefined,
        updatedAt: now,
      };
      await client.execute({
        sql: 'UPDATE users SET linked_player_id = NULL, data_json = ?, updated_at = ? WHERE uid = ?',
        args: [JSON.stringify(updatedUser), now, actor.uid],
      });
      res.json({ ok: true, user: updatedUser });
    } catch (err) {
      console.error('[Turso] DELETE /player-link failed:', err);
      res.status(500).json({ error: 'No se pudo desvincular tu perfil de jugador.' });
    }
  });

  // =========================================================================
  // PRIVATE POST-MATCH DELEGATE EVALUATIONS
  // =========================================================================
  router.post('/match-evaluations', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Debes iniciar sesión para evaluar un partido.' });
        return;
      }

      const matchId = String(req.body?.matchId || '').trim();
      const punctualityRating = Math.round(Number(req.body?.punctualityRating));
      const courtRating = Math.round(Number(req.body?.courtRating));
      const refereeRating = Math.round(Number(req.body?.refereeRating));
      const comment = String(req.body?.comment || '').trim().slice(0, 600);

      if (
        !isValidEntityId(matchId) ||
        !(punctualityRating >= 1 && punctualityRating <= 5) ||
        !(courtRating >= 1 && courtRating <= 5) ||
        !(refereeRating >= 1 && refereeRating <= 5)
      ) {
        res.status(400).json({
          error: 'Debes asignar puntajes de 1 a 5 en Puntualidad, Cancha y Arbitraje.',
        });
        return;
      }

      const matchRs = await client.execute({
        sql: 'SELECT data_json FROM matches WHERE id = ? LIMIT 1',
        args: [matchId],
      });
      if (matchRs.rows.length === 0) {
        res.status(404).json({ error: 'Partido no encontrado.' });
        return;
      }
      const match = safeParseJson<Match | null>(matchRs.rows[0].data_json, null);
      if (!match) {
        res.status(404).json({ error: 'Registro de partido inválido.' });
        return;
      }
      if (match.status !== 'FINALIZADO') {
        res.status(400).json({ error: 'Solo se pueden evaluar partidos finalizados.' });
        return;
      }

      const isAdmin = isAdminOrModeratorRole(actor.role);
      const isParticipatingDelegate =
        actor.role === 'delegado' &&
        Boolean(actor.delegatedTeamId) &&
        (actor.delegatedTeamId === match.homeTeamId || actor.delegatedTeamId === match.awayTeamId);

      if (!isAdmin && !isParticipatingDelegate) {
        res.status(403).json({
          error: 'Solo los delegados de los equipos participantes pueden evaluar este encuentro.',
        });
        return;
      }

      const evalTeamId =
        isParticipatingDelegate && actor.delegatedTeamId
          ? actor.delegatedTeamId
          : String(req.body?.teamId || match.homeTeamId).trim();

      const now = new Date().toISOString();
      const temporada = (match.temporada || '2026').trim();
      const id = `meval-${match.id}-${evalTeamId}`;

      const evaluation: MatchDelegateEvaluation = {
        id,
        temporada,
        matchId: match.id,
        disciplineId: match.disciplineId,
        cancha: match.cancha || '',
        refereeUid: match.assignedRefereeUid || undefined,
        refereeName: match.assignedRefereeName || undefined,
        teamId: evalTeamId,
        submittedByUid: actor.uid,
        punctualityRating,
        courtRating,
        refereeRating,
        comment: comment || undefined,
        createdAt: now,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO match_evaluations (id, temporada, match_id, discipline_id, team_id, referee_uid, data_json, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(match_id, team_id) DO UPDATE SET
                data_json = excluded.data_json,
                referee_uid = excluded.referee_uid,
                updated_at = excluded.updated_at`,
        args: [
          evaluation.id,
          evaluation.temporada,
          evaluation.matchId,
          evaluation.disciplineId,
          evaluation.teamId,
          evaluation.refereeUid || null,
          JSON.stringify(evaluation),
          now,
          now,
        ],
      });

      res.json({ ok: true, matchId: match.id });
    } catch (err) {
      console.error('[Turso] POST /match-evaluations failed:', err);
      res.status(500).json({ error: 'No se pudo registrar la evaluación del partido.' });
    }
  });

  router.get('/match-evaluations', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Debes iniciar sesión.' });
        return;
      }

      const temporada = String(req.query.temporada || '').trim();
      const isAdmin = isAdminOrModeratorRole(actor.role);
      const isRefChief = isRefereeChiefRole(actor.role);

      // Delegates only see which matchIds their team already evaluated
      if (!isAdmin && !isRefChief) {
        if (actor.role === 'delegado' && actor.delegatedTeamId) {
          const rs = await client.execute({
            sql: temporada
              ? 'SELECT match_id FROM match_evaluations WHERE team_id = ? AND temporada = ?'
              : 'SELECT match_id FROM match_evaluations WHERE team_id = ?',
            args: temporada ? [actor.delegatedTeamId, temporada] : [actor.delegatedTeamId],
          });
          res.json({
            ok: true,
            submittedMatchIds: rs.rows.map((r) => String(r.match_id)),
          });
          return;
        }
        res.status(403).json({ error: 'No tienes permisos para ver evaluaciones privadas.' });
        return;
      }

      const allowedDiscs: DisciplineId[] | null = isAdmin
        ? null
        : REFEREE_CHIEF_DISCIPLINES[actor.role as RefereeChiefRole] || [];

      const rs = await client.execute({
        sql: temporada
          ? 'SELECT data_json FROM match_evaluations WHERE temporada = ? ORDER BY updated_at DESC LIMIT 500'
          : 'SELECT data_json FROM match_evaluations ORDER BY updated_at DESC LIMIT 500',
        args: temporada ? [temporada] : [],
      });

      const allEvals = rs.rows
        .map((r) => safeParseJson<MatchDelegateEvaluation | null>(r.data_json, null))
        .filter((x): x is MatchDelegateEvaluation => Boolean(x))
        .filter((ev) => !allowedDiscs || allowedDiscs.includes(ev.disciplineId));

      const total = allEvals.length;
      const avg = (vals: number[]) =>
        vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : 0;

      const byDisciplineMap = new Map<
        DisciplineId,
        { count: number; p: number[]; c: number[]; r: number[] }
      >();
      const byCourtMap = new Map<string, { count: number; c: number[]; p: number[] }>();

      for (const ev of allEvals) {
        const dEntry = byDisciplineMap.get(ev.disciplineId) || { count: 0, p: [], c: [], r: [] };
        dEntry.count += 1;
        dEntry.p.push(ev.punctualityRating);
        dEntry.c.push(ev.courtRating);
        dEntry.r.push(ev.refereeRating);
        byDisciplineMap.set(ev.disciplineId, dEntry);

        const courtKey = (ev.cancha || 'Sin cancha registrada').trim();
        const cEntry = byCourtMap.get(courtKey) || { count: 0, c: [], p: [] };
        cEntry.count += 1;
        cEntry.c.push(ev.courtRating);
        cEntry.p.push(ev.punctualityRating);
        byCourtMap.set(courtKey, cEntry);
      }

      // Anonymize submitter & teamId so delegate feedback remains strictly confidential
      const anonymized = allEvals.map((ev) => ({
        id: ev.id,
        temporada: ev.temporada,
        matchId: ev.matchId,
        disciplineId: ev.disciplineId,
        cancha: ev.cancha,
        refereeName: ev.refereeName,
        punctualityRating: ev.punctualityRating,
        courtRating: ev.courtRating,
        refereeRating: ev.refereeRating,
        comment: ev.comment,
        updatedAt: ev.updatedAt,
      }));

      res.json({
        ok: true,
        summary: {
          total,
          avgPunctuality: avg(allEvals.map((e) => e.punctualityRating)),
          avgCourt: avg(allEvals.map((e) => e.courtRating)),
          avgReferee: avg(allEvals.map((e) => e.refereeRating)),
          byDiscipline: Array.from(byDisciplineMap.entries()).map(([disciplineId, d]) => ({
            disciplineId,
            count: d.count,
            avgPunctuality: avg(d.p),
            avgCourt: avg(d.c),
            avgReferee: avg(d.r),
          })),
          byCourt: Array.from(byCourtMap.entries())
            .map(([cancha, c]) => ({
              cancha,
              count: c.count,
              avgCourt: avg(c.c),
              avgPunctuality: avg(c.p),
            }))
            .sort((a, b) => b.count - a.count),
        },
        evaluations: anonymized,
      });
    } catch (err) {
      console.error('[Turso] GET /match-evaluations failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las evaluaciones de calidad.' });
    }
  });

  // =========================================================================
  // CONFIGURABLE SPONSORS & UFRO STUDENT BENEFITS SHOWCASE
  // =========================================================================
  router.get('/sponsors', async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const wantAll = String(req.query.includeInactive || '') === 'true';
      let isAdmin = false;
      if (wantAll) {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
          try {
            const decoded = await verifyFirebaseIdToken(authHeader.slice(7).trim());
            const actor = await resolveActorProfile(client, decoded);
            isAdmin = Boolean(actor && isAdminOrModeratorRole(actor.role));
          } catch {
            isAdmin = false;
          }
        }
      }

      const rs = await client.execute({
        sql: isAdmin
          ? 'SELECT data_json, clicks, active, sort_order FROM sponsors ORDER BY sort_order ASC, created_at DESC LIMIT 80'
          : 'SELECT data_json, clicks, active, sort_order FROM sponsors WHERE active = 1 ORDER BY sort_order ASC, created_at DESC LIMIT 40',
        args: [],
      });

      const sponsors: SponsorBenefitItem[] = [];
      for (const row of rs.rows) {
        const parsed = safeParseJson<SponsorBenefitItem | null>(row.data_json, null);
        if (!parsed) continue;
        sponsors.push({
          ...parsed,
          active: Number(row.active) === 1,
          sortOrder: Number(row.sort_order) || parsed.sortOrder || 100,
          clicks: isAdmin ? Number(row.clicks) || 0 : 0,
        });
      }

      res.json({ ok: true, sponsors });
    } catch (err) {
      console.error('[Turso] GET /sponsors failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar los auspiciadores.' });
    }
  });

  router.put('/sponsors/:id', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administradores pueden gestionar auspiciadores.' });
        return;
      }

      const id = String(req.params.id || '').trim();
      const body = (req.body?.sponsor || req.body || {}) as Partial<SponsorBenefitItem>;
      const name = String(body.name || '').trim().slice(0, 80);
      const category = String(body.category || 'Convenio UFRO').trim().slice(0, 50);
      const benefitSummary = String(body.benefitSummary || '').trim().slice(0, 220);
      const badgeText = String(body.badgeText || '').trim().slice(0, 40);
      const websiteUrl = String(body.websiteUrl || '').trim().slice(0, 320);
      const logoUrl = String(body.logoUrl || '').trim();
      const active = body.active !== false;
      const sortOrder = Math.max(0, Math.min(9999, Math.round(Number(body.sortOrder) || 100)));

      if (!isValidEntityId(id) || !name || !benefitSummary) {
        res.status(400).json({
          error: 'Nombre y descripción del beneficio son obligatorios.',
        });
        return;
      }
      if (!isSafeExternalUrl(websiteUrl, false)) {
        res.status(400).json({
          error: 'El enlace del auspiciador debe comenzar con https:// o http://.',
        });
        return;
      }
      if (logoUrl && !isSafeExternalUrl(logoUrl, true)) {
        res.status(400).json({ error: 'URL de logo no permitida.' });
        return;
      }
      if (logoUrl.length > 350_000) {
        res.status(400).json({ error: 'La imagen del logo excede el tamaño permitido.' });
        return;
      }

      const existingRs = await client.execute({
        sql: 'SELECT clicks, created_at FROM sponsors WHERE id = ? LIMIT 1',
        args: [id],
      });
      const prevClicks = existingRs.rows.length > 0 ? Number(existingRs.rows[0].clicks) || 0 : 0;
      const createdAt =
        existingRs.rows.length > 0
          ? String(existingRs.rows[0].created_at || new Date().toISOString())
          : new Date().toISOString();
      const now = new Date().toISOString();

      const item: SponsorBenefitItem = {
        id,
        name,
        category,
        benefitSummary,
        badgeText: badgeText || undefined,
        logoUrl: logoUrl || undefined,
        websiteUrl: websiteUrl || undefined,
        active,
        sortOrder,
        clicks: prevClicks,
        createdAt,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO sponsors (id, active, sort_order, clicks, data_json, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                active = excluded.active,
                sort_order = excluded.sort_order,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [id, active ? 1 : 0, sortOrder, prevClicks, JSON.stringify(item), createdAt, now],
      });

      res.json({ ok: true, sponsor: item });
    } catch (err) {
      console.error('[Turso] PUT /sponsors/:id failed:', err);
      res.status(500).json({ error: 'No se pudo guardar el auspiciador.' });
    }
  });

  router.delete('/sponsors/:id', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor || !isAdminOrModeratorRole(actor.role)) {
        res.status(403).json({ error: 'Solo administradores pueden eliminar auspiciadores.' });
        return;
      }
      const id = String(req.params.id || '').trim();
      if (!isValidEntityId(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      await client.execute({
        sql: 'DELETE FROM sponsors WHERE id = ?',
        args: [id],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] DELETE /sponsors/:id failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar el auspiciador.' });
    }
  });

  router.post('/sponsors/:id/click', async (req: Request, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const id = String(req.params.id || '').trim();
      if (!isValidEntityId(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }
      await client.execute({
        sql: 'UPDATE sponsors SET clicks = clicks + 1 WHERE id = ? AND active = 1',
        args: [id],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] POST /sponsors/:id/click failed:', err);
      res.status(500).json({ error: 'No se pudo registrar la visita.' });
    }
  });

  // =========================================================================
  // PERSISTENT USER NOTIFICATIONS INBOX
  // =========================================================================
  router.get('/notifications', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const uid = req.firebaseUser.uid;
      const rs = await client.execute({
        sql: `SELECT id, is_read, data_json, created_at
              FROM user_notifications
              WHERE user_uid = ?
              ORDER BY created_at DESC
              LIMIT 60`,
        args: [uid],
      });
      const notifications: UserNotificationItem[] = [];
      let unreadCount = 0;
      for (const row of rs.rows) {
        const parsed = safeParseJson<UserNotificationItem | null>(row.data_json, null);
        if (!parsed) continue;
        const isRead = Number(row.is_read) === 1;
        if (!isRead) unreadCount += 1;
        notifications.push({
          ...parsed,
          id: String(row.id || parsed.id),
          isRead,
          createdAt: String(row.created_at || parsed.createdAt),
        });
      }
      res.json({ ok: true, notifications, unreadCount });
    } catch (err) {
      console.error('[Turso] GET /notifications failed:', err);
      res.status(500).json({ error: 'No se pudieron cargar las notificaciones.' });
    }
  });

  router.patch('/notifications/:id/read', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const id = String(req.params.id || '').trim();
      if (!isValidEntityId(id)) {
        res.status(400).json({ error: 'ID de notificación inválido.' });
        return;
      }
      const uid = req.firebaseUser.uid;
      await client.execute({
        sql: 'UPDATE user_notifications SET is_read = 1 WHERE id = ? AND user_uid = ?',
        args: [id, uid],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] PATCH /notifications/:id/read failed:', err);
      res.status(500).json({ error: 'No se pudo marcar como leída.' });
    }
  });

  router.post('/notifications/read-all', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      await client.execute({
        sql: 'UPDATE user_notifications SET is_read = 1 WHERE user_uid = ? AND is_read = 0',
        args: [req.firebaseUser.uid],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] POST /notifications/read-all failed:', err);
      res.status(500).json({ error: 'No se pudieron actualizar las notificaciones.' });
    }
  });

  // =========================================================================
  // FREE AGENTS EXCHANGE ("BOLSA DE JUGADORES LIBRES & VACANTES")
  // =========================================================================
  const VALID_FREE_AGENT_STATUSES = new Set<FreeAgentStatus>(['disponible', 'en_prueba', 'fichado']);

  async function resolveOptionalActor(
    client: Client,
    req: AuthedRequest
  ): Promise<AppUserProfile | null> {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    try {
      const decoded = await verifyFirebaseIdToken(authHeader.slice(7).trim());
      return await resolveActorProfile(client, decoded);
    } catch {
      return null;
    }
  }

  async function enrichVerifiedPlayerStats(
    client: Client,
    linkedPlayerId?: string
  ): Promise<FreeAgentVerifiedStats | undefined> {
    if (!linkedPlayerId) return undefined;
    try {
      const pRs = await client.execute({
        sql: 'SELECT team_id, discipline_id, data_json FROM players WHERE id = ? LIMIT 1',
        args: [linkedPlayerId],
      });
      if (pRs.rows.length === 0) return undefined;
      const player = safeParseJson<Player | null>(pRs.rows[0].data_json, null);
      if (!player) return undefined;
      let teamName: string | undefined;
      if (player.teamId) {
        const tRs = await client.execute({
          sql: 'SELECT nombre FROM teams WHERE id = ? LIMIT 1',
          args: [player.teamId],
        });
        if (tRs.rows.length > 0) teamName = String(tRs.rows[0].nombre || '');
      }
      return {
        playerId: player.id,
        teamName,
        disciplineId: player.disciplineId,
        partidosJugados: player.stats?.partidosJugados ?? 0,
        goles: player.stats?.goles ?? 0,
        asistencias: player.stats?.asistencias ?? 0,
        puntos: player.stats?.puntos ?? 0,
        mvpAwards: 0,
      };
    } catch {
      return undefined;
    }
  }

  router.get('/free-agents', async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client) return;
    try {
      const actor = await resolveOptionalActor(client, req);
      const canViewContact = Boolean(
        actor && (actor.role === 'delegado' || isAdminOrModeratorRole(actor.role))
      );

      const [listingsRs, vacanciesRs] = await Promise.all([
        client.execute({
          sql: 'SELECT data_json, active, status, user_uid FROM free_agent_listings ORDER BY updated_at DESC LIMIT 200',
          args: [],
        }),
        client.execute({
          sql: 'SELECT data_json FROM team_vacancies WHERE active = 1 ORDER BY updated_at DESC LIMIT 120',
          args: [],
        }),
      ]);

      const listings: FreeAgentListing[] = [];
      let myListing: FreeAgentListing | null = null;

      for (const row of listingsRs.rows) {
        const parsed = safeParseJson<FreeAgentListing | null>(row.data_json, null);
        if (!parsed) continue;
        const isActive = Number(row.active) === 1;
        const isOwner = Boolean(actor && actor.uid === parsed.userUid);
        const sanitized: FreeAgentListing = {
          ...parsed,
          active: isActive,
          status: (String(row.status || parsed.status || 'disponible') as FreeAgentStatus),
          hasContactInfo: Boolean(parsed.contactInfo && parsed.contactInfo.trim().length > 0),
          contactInfo: canViewContact || isOwner ? parsed.contactInfo : undefined,
        };
        if (isOwner) {
          myListing = sanitized;
        }
        if (isActive) {
          listings.push(sanitized);
        }
      }

      const vacancies: TeamVacancy[] = [];
      for (const row of vacanciesRs.rows) {
        const parsed = safeParseJson<TeamVacancy | null>(row.data_json, null);
        if (parsed && parsed.active !== false) {
          vacancies.push(parsed);
        }
      }

      res.json({ ok: true, listings, vacancies, myListing, canViewContact });
    } catch (err) {
      console.error('[Turso] GET /free-agents failed:', err);
      res.status(500).json({ error: 'No se pudo cargar la bolsa de jugadores libres.' });
    }
  });

  router.put('/free-agents/me', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      if (!actor) {
        res.status(401).json({ error: 'Debes iniciar sesión para publicar tu ficha.' });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const carrera = String(body.carrera || '').trim().slice(0, 90);
      const facultad = String(body.facultad || '').trim().slice(0, 90);
      const rawDisciplines = Array.isArray(body.disciplines) ? body.disciplines : [];
      const disciplines = Array.from(
        new Set(
          rawDisciplines
            .map((d) => String(d || '').trim())
            .filter((d): d is DisciplineId => isValidDisciplineId(d))
        )
      ).slice(0, 8);
      const rawPositions = Array.isArray(body.positions) ? body.positions : [];
      const positions = Array.from(
        new Set(
          rawPositions
            .map((p) => String(p || '').trim().slice(0, 40))
            .filter(Boolean)
        )
      ).slice(0, 6);
      const availability = String(body.availability || '').trim().slice(0, 140);
      const bio = String(body.bio || '').trim().slice(0, 400);
      const contactInfo = String(body.contactInfo || '').trim().slice(0, 140);
      const esSeleccionadoUfro = Boolean(body.esSeleccionadoUfro);
      const rawStatus = String(body.status || 'disponible').trim() as FreeAgentStatus;
      const status: FreeAgentStatus = VALID_FREE_AGENT_STATUSES.has(rawStatus)
        ? rawStatus
        : 'disponible';
      const active = body.active !== false;

      if (!carrera || disciplines.length === 0 || positions.length === 0) {
        res.status(400).json({
          error: 'Debes indicar tu carrera, al menos una disciplina y una posición.',
        });
        return;
      }

      const existingRs = await client.execute({
        sql: 'SELECT id, created_at FROM free_agent_listings WHERE user_uid = ? LIMIT 1',
        args: [actor.uid],
      });
      const now = new Date().toISOString();
      const id =
        existingRs.rows.length > 0
          ? String(existingRs.rows[0].id)
          : `fa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const createdAt =
        existingRs.rows.length > 0 ? String(existingRs.rows[0].created_at || now) : now;

      const verifiedStats = await enrichVerifiedPlayerStats(client, actor.linkedPlayerId);

      const listing: FreeAgentListing = {
        id,
        userUid: actor.uid,
        displayName: (actor.displayName || actor.email?.split('@')[0] || 'Estudiante UFRO').slice(
          0,
          80
        ),
        carrera,
        facultad: facultad || 'UFRO',
        disciplines,
        positions,
        availability: availability || 'Por coordinar',
        bio,
        esSeleccionadoUfro,
        contactInfo: contactInfo || undefined,
        hasContactInfo: Boolean(contactInfo),
        photoUrl: actor.photoURL,
        linkedPlayerId: actor.linkedPlayerId,
        verifiedStats,
        status,
        active,
        createdAt,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO free_agent_listings (id, user_uid, active, status, data_json, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(user_uid) DO UPDATE SET
                active = excluded.active,
                status = excluded.status,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at`,
        args: [id, actor.uid, active ? 1 : 0, status, JSON.stringify(listing), createdAt, now],
      });

      res.json({ ok: true, listing });
    } catch (err) {
      console.error('[Turso] PUT /free-agents/me failed:', err);
      res.status(500).json({ error: 'No se pudo guardar tu ficha de jugador libre.' });
    }
  });

  router.delete('/free-agents/me', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      await client.execute({
        sql: 'DELETE FROM free_agent_listings WHERE user_uid = ?',
        args: [req.firebaseUser.uid],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] DELETE /free-agents/me failed:', err);
      res.status(500).json({ error: 'No se pudo retirar tu ficha.' });
    }
  });

  router.post('/team-vacancies', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      const isOfficial = Boolean(actor && isAdminOrModeratorRole(actor.role));
      if (!actor || (!isOfficial && actor.role !== 'delegado')) {
        res.status(403).json({
          error: 'Solo delegados de equipo o Administración pueden publicar vacantes.',
        });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const targetTeamId = isOfficial
        ? String(body.teamId || actor.delegatedTeamId || '').trim()
        : String(actor.delegatedTeamId || '').trim();
      if (!targetTeamId || !isValidEntityId(targetTeamId)) {
        res.status(400).json({
          error: 'Tu cuenta debe tener un equipo asignado para publicar vacantes.',
        });
        return;
      }

      const teamRs = await client.execute({
        sql: 'SELECT data_json FROM teams WHERE id = ? LIMIT 1',
        args: [targetTeamId],
      });
      if (teamRs.rows.length === 0) {
        res.status(404).json({ error: 'Equipo no encontrado.' });
        return;
      }
      const team = safeParseJson<Team | null>(teamRs.rows[0].data_json, null);
      if (!team) {
        res.status(404).json({ error: 'Datos de equipo no disponibles.' });
        return;
      }

      const rawPos = Array.isArray(body.positionsNeeded) ? body.positionsNeeded : [];
      const positionsNeeded = Array.from(
        new Set(rawPos.map((p) => String(p || '').trim().slice(0, 40)).filter(Boolean))
      ).slice(0, 6);
      const slotsAvailable = Math.max(1, Math.min(10, Math.round(Number(body.slotsAvailable) || 1)));
      const requirements = String(body.requirements || '').trim().slice(0, 260);
      const scheduleNote = String(body.scheduleNote || '').trim().slice(0, 140);

      if (positionsNeeded.length === 0) {
        res.status(400).json({ error: 'Indica al menos una posición que busca tu equipo.' });
        return;
      }

      const now = new Date().toISOString();
      const id = `vac_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const vacancy: TeamVacancy = {
        id,
        teamId: team.id,
        teamName: team.nombre,
        carrera: team.carrera || team.nombre,
        disciplineId: team.disciplineId,
        positionsNeeded,
        slotsAvailable,
        requirements: requirements || undefined,
        scheduleNote: scheduleNote || undefined,
        createdByUid: actor.uid,
        createdByName: (actor.displayName || actor.email || 'Delegado UFRO').slice(0, 80),
        active: true,
        createdAt: now,
        updatedAt: now,
      };

      await client.execute({
        sql: `INSERT INTO team_vacancies (id, team_id, discipline_id, active, data_json, created_at, updated_at)
              VALUES (?, ?, ?, 1, ?, ?, ?)`,
        args: [id, team.id, team.disciplineId, JSON.stringify(vacancy), now, now],
      });

      res.status(201).json({ ok: true, vacancy });
    } catch (err) {
      console.error('[Turso] POST /team-vacancies failed:', err);
      res.status(500).json({ error: 'No se pudo publicar la vacante.' });
    }
  });

  router.delete('/team-vacancies/:id', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const client = await getDbOrRespond(res);
    if (!client || !req.firebaseUser) return;
    try {
      const actor = await resolveActorProfile(client, req.firebaseUser);
      const isOfficial = Boolean(actor && isAdminOrModeratorRole(actor.role));
      if (!actor || (!isOfficial && actor.role !== 'delegado')) {
        res.status(403).json({ error: 'Sin permisos para eliminar vacantes.' });
        return;
      }
      const id = String(req.params.id || '').trim();
      if (!isValidEntityId(id)) {
        res.status(400).json({ error: 'ID de vacante inválido.' });
        return;
      }
      const existingRs = await client.execute({
        sql: 'SELECT team_id FROM team_vacancies WHERE id = ? LIMIT 1',
        args: [id],
      });
      if (existingRs.rows.length === 0) {
        res.status(404).json({ error: 'Vacante no encontrada.' });
        return;
      }
      const ownerTeamId = String(existingRs.rows[0].team_id || '');
      if (!isOfficial && actor.delegatedTeamId !== ownerTeamId) {
        res.status(403).json({ error: 'Solo puedes eliminar vacantes de tu propio equipo.' });
        return;
      }
      await client.execute({
        sql: 'DELETE FROM team_vacancies WHERE id = ?',
        args: [id],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Turso] DELETE /team-vacancies/:id failed:', err);
      res.status(500).json({ error: 'No se pudo eliminar la vacante.' });
    }
  });

  router.post(
    '/free-agents/:listingId/invite',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const client = await getDbOrRespond(res);
      if (!client || !req.firebaseUser) return;
      try {
        const actor = await resolveActorProfile(client, req.firebaseUser);
        const isOfficial = Boolean(actor && isAdminOrModeratorRole(actor.role));
        if (!actor || (!isOfficial && actor.role !== 'delegado')) {
          res.status(403).json({
            error: 'Solo delegados de equipo o Administración pueden invitar jugadores.',
          });
          return;
        }
        const listingId = String(req.params.listingId || '').trim();
        if (!isValidEntityId(listingId)) {
          res.status(400).json({ error: 'ID de ficha inválido.' });
          return;
        }
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
          string,
          unknown
        >;
        const targetTeamId = isOfficial
          ? String(body.teamId || actor.delegatedTeamId || '').trim()
          : String(actor.delegatedTeamId || '').trim();
        const message = String(body.message || '').trim().slice(0, 360);
        if (!targetTeamId || !isValidEntityId(targetTeamId)) {
          res.status(400).json({ error: 'Debes indicar un equipo válido para enviar la invitación.' });
          return;
        }
        if (message.length < 6) {
          res.status(400).json({ error: 'Escribe un mensaje breve de invitación para el jugador.' });
          return;
        }

        const [listingRs, teamRs] = await Promise.all([
          client.execute({
            sql: 'SELECT data_json, active FROM free_agent_listings WHERE id = ? LIMIT 1',
            args: [listingId],
          }),
          client.execute({
            sql: 'SELECT data_json FROM teams WHERE id = ? LIMIT 1',
            args: [targetTeamId],
          }),
        ]);
        if (listingRs.rows.length === 0 || Number(listingRs.rows[0].active) !== 1) {
          res.status(404).json({ error: 'La ficha de jugador libre ya no está disponible.' });
          return;
        }
        if (teamRs.rows.length === 0) {
          res.status(404).json({ error: 'Equipo no encontrado.' });
          return;
        }
        const listing = safeParseJson<FreeAgentListing | null>(listingRs.rows[0].data_json, null);
        const team = safeParseJson<Team | null>(teamRs.rows[0].data_json, null);
        if (!listing || !team) {
          res.status(404).json({ error: 'No se pudo leer la ficha o el equipo.' });
          return;
        }
        if (listing.userUid === actor.uid) {
          res.status(400).json({ error: 'No puedes enviarte una invitación a ti mismo.' });
          return;
        }

        const dupRs = await client.execute({
          sql: "SELECT id FROM free_agent_invitations WHERE listing_id = ? AND team_id = ? AND status = 'pendiente' LIMIT 1",
          args: [listing.id, team.id],
        });
        if (dupRs.rows.length > 0) {
          res.status(409).json({
            error: 'Tu equipo ya tiene una invitación pendiente para este jugador.',
          });
          return;
        }

        const now = new Date().toISOString();
        const id = `fainv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const invitation: FreeAgentInvitation = {
          id,
          listingId: listing.id,
          studentUid: listing.userUid,
          studentName: listing.displayName,
          teamId: team.id,
          teamName: team.nombre,
          disciplineId: team.disciplineId,
          invitedByUid: actor.uid,
          invitedByName: (actor.displayName || actor.email || 'Delegado UFRO').slice(0, 80),
          message,
          status: 'pendiente',
          createdAt: now,
          updatedAt: now,
        };

        await client.execute({
          sql: `INSERT INTO free_agent_invitations
                (id, listing_id, student_uid, team_id, status, data_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'pendiente', ?, ?, ?)`,
          args: [id, listing.id, listing.userUid, team.id, JSON.stringify(invitation), now, now],
        });

        await pushUserNotification(client, {
          userUid: listing.userUid,
          category: 'free_agent',
          title: `${team.nombre} te invitó a probar/jugar`,
          body: `${invitation.invitedByName}: "${message}"`,
          actionSection: 'bolsa',
          actionLabel: 'Ver invitación en Bolsa',
          relatedId: invitation.id,
        });

        res.status(201).json({ ok: true, invitation });
      } catch (err) {
        console.error('[Turso] POST /free-agents/:listingId/invite failed:', err);
        res.status(500).json({ error: 'No se pudo enviar la invitación.' });
      }
    }
  );

  router.get(
    '/free-agents/invitations',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const client = await getDbOrRespond(res);
      if (!client || !req.firebaseUser) return;
      try {
        const actor = await resolveActorProfile(client, req.firebaseUser);
        if (!actor) {
          res.status(401).json({ error: 'Debes iniciar sesión.' });
          return;
        }
        const isOfficial = isAdminOrModeratorRole(actor.role);
        let rs;
        if (isOfficial) {
          rs = await client.execute({
            sql: 'SELECT data_json FROM free_agent_invitations ORDER BY created_at DESC LIMIT 120',
            args: [],
          });
        } else if (actor.role === 'delegado' && actor.delegatedTeamId) {
          rs = await client.execute({
            sql: `SELECT data_json FROM free_agent_invitations
                  WHERE student_uid = ? OR team_id = ?
                  ORDER BY created_at DESC LIMIT 80`,
            args: [actor.uid, actor.delegatedTeamId],
          });
        } else {
          rs = await client.execute({
            sql: `SELECT data_json FROM free_agent_invitations
                  WHERE student_uid = ?
                  ORDER BY created_at DESC LIMIT 60`,
            args: [actor.uid],
          });
        }

        const invitations: FreeAgentInvitation[] = [];
        for (const row of rs.rows) {
          const parsed = safeParseJson<FreeAgentInvitation | null>(row.data_json, null);
          if (parsed) invitations.push(parsed);
        }
        res.json({ ok: true, invitations });
      } catch (err) {
        console.error('[Turso] GET /free-agents/invitations failed:', err);
        res.status(500).json({ error: 'No se pudieron cargar las invitaciones.' });
      }
    }
  );

  router.patch(
    '/free-agents/invitations/:id',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const client = await getDbOrRespond(res);
      if (!client || !req.firebaseUser) return;
      try {
        const actor = await resolveActorProfile(client, req.firebaseUser);
        if (!actor) {
          res.status(401).json({ error: 'Debes iniciar sesión.' });
          return;
        }
        const id = String(req.params.id || '').trim();
        if (!isValidEntityId(id)) {
          res.status(400).json({ error: 'ID de invitación inválido.' });
          return;
        }

        const rs = await client.execute({
          sql: 'SELECT data_json FROM free_agent_invitations WHERE id = ? LIMIT 1',
          args: [id],
        });
        if (rs.rows.length === 0) {
          res.status(404).json({ error: 'Invitación no encontrada.' });
          return;
        }
        const existing = safeParseJson<FreeAgentInvitation | null>(rs.rows[0].data_json, null);
        if (!existing || existing.status !== 'pendiente') {
          res.status(400).json({ error: 'Esta invitación ya fue resuelta.' });
          return;
        }

        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
          string,
          unknown
        >;
        const action = String(body.action || '').trim();
        const responseNote =
          typeof body.responseNote === 'string' ? body.responseNote.trim().slice(0, 260) : undefined;
        const isOfficial = isAdminOrModeratorRole(actor.role);
        const isStudent = actor.uid === existing.studentUid;
        const isTeamSide =
          isOfficial || actor.uid === existing.invitedByUid || actor.delegatedTeamId === existing.teamId;

        if ((action === 'accept' || action === 'decline') && !isStudent) {
          res.status(403).json({ error: 'Solo el jugador invitado puede aceptar o rechazar.' });
          return;
        }
        if (action === 'cancel' && !isTeamSide) {
          res.status(403).json({ error: 'Solo el delegado del equipo o Administración puede cancelar.' });
          return;
        }
        if (action !== 'accept' && action !== 'decline' && action !== 'cancel') {
          res.status(400).json({ error: 'Acción inválida (accept, decline o cancel).' });
          return;
        }

        const now = new Date().toISOString();
        const nextStatus: FreeAgentInvitationStatus =
          action === 'accept' ? 'aceptada' : action === 'decline' ? 'rechazada' : 'cancelada';
        const updated: FreeAgentInvitation = {
          ...existing,
          status: nextStatus,
          responseNote: responseNote || undefined,
          updatedAt: now,
        };

        await client.execute({
          sql: 'UPDATE free_agent_invitations SET status = ?, data_json = ?, updated_at = ? WHERE id = ?',
          args: [updated.status, JSON.stringify(updated), now, id],
        });

        if (action === 'accept') {
          const listingRs = await client.execute({
            sql: 'SELECT data_json FROM free_agent_listings WHERE id = ? LIMIT 1',
            args: [existing.listingId],
          });
          if (listingRs.rows.length > 0) {
            const listing = safeParseJson<FreeAgentListing | null>(listingRs.rows[0].data_json, null);
            if (listing) {
              const updatedListing: FreeAgentListing = {
                ...listing,
                status: 'fichado',
                active: false,
                updatedAt: now,
              };
              await client.execute({
                sql: "UPDATE free_agent_listings SET active = 0, status = 'fichado', data_json = ?, updated_at = ? WHERE id = ?",
                args: [JSON.stringify(updatedListing), now, listing.id],
              });
            }
          }
        }

        if (action === 'accept' || action === 'decline') {
          await pushUserNotification(client, {
            userUid: existing.invitedByUid,
            category: 'free_agent',
            title:
              action === 'accept'
                ? `${existing.studentName} aceptó tu invitación`
                : `${existing.studentName} declinó tu invitación`,
            body:
              action === 'accept'
                ? `Ya puedes coordinar su incorporación a ${existing.teamName} desde el Portal Delegado.${responseNote ? ` Nota: ${responseNote}` : ''}`
                : `${existing.studentName} no podrá sumarse a ${existing.teamName} por ahora.${responseNote ? ` Nota: ${responseNote}` : ''}`,
            actionSection: 'bolsa',
            actionLabel: 'Abrir Bolsa',
            relatedId: updated.id,
          });
        } else {
          await pushUserNotification(client, {
            userUid: existing.studentUid,
            category: 'free_agent',
            title: `Invitación de ${existing.teamName} cancelada`,
            body: `El equipo ${existing.teamName} canceló la invitación enviada anteriormente.`,
            actionSection: 'bolsa',
            actionLabel: 'Ver Bolsa',
            relatedId: updated.id,
          });
        }

        res.json({ ok: true, invitation: updated });
      } catch (err) {
        console.error('[Turso] PATCH /free-agents/invitations/:id failed:', err);
        res.status(500).json({ error: 'No se pudo responder la invitación.' });
      }
    }
  );

  return router;
}
