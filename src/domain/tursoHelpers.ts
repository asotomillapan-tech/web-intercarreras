import type {
  AppUserProfile,
  DisciplineId,
  DisciplineTotyConfig,
  Player,
  Team,
  TotyBallotRecord,
  TransferRecord,
  UserRole,
} from '../types/tournament';

export const PRIMARY_ADMIN_EMAILS = new Set<string>([
  'a.sotomillapan@gmail.com',
]);

export const VALID_DISCIPLINE_IDS = new Set<DisciplineId>([
  'f7-h-1',
  'f7-h-2',
  'f7-h-3',
  'f7-m',
  'basquet-h',
  'basquet-3x3-m',
  'voley-m',
  'voley-h',
]);

export const VALID_USER_ROLES = new Set<UserRole>([
  'tradicional',
  'jugador',
  'delegado',
  'arbitro',
  'jefe_arbitros_futbol',
  'jefe_arbitros_basquetbol',
  'jefe_arbitros_voleibol',
  'fotografo',
  'prensa',
  'moderador',
  'admin',
]);

export function isValidDisciplineId(value: unknown): value is DisciplineId {
  return typeof value === 'string' && VALID_DISCIPLINE_IDS.has(value as DisciplineId);
}

export function isValidUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && VALID_USER_ROLES.has(value as UserRole);
}

export function isValidEntityId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 160;
}

/**
 * Strips diacritics, lowercases, and collapses whitespace so Turso LIKE queries
 * match regardless of accents or capitalization.
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildPlayerSearchText(
  player: Pick<
    Player,
    'nombre' | 'apellidoPaterno' | 'apellidoMaterno' | 'carrera' | 'posicion' | 'dorsal'
  >
): string {
  const parts = [
    player.nombre || '',
    player.apellidoPaterno || '',
    player.apellidoMaterno || '',
    player.carrera || '',
    player.posicion || '',
    String(player.dorsal ?? ''),
  ];
  return normalizeSearchText(parts.join(' '));
}

/**
 * Strips private contact info from Team before returning in any public API route.
 */
export function stripTeamPrivateFields(team: Team): Team {
  const copy: Team = { ...team };
  delete copy.capitanCorreo;
  return copy;
}

/**
 * Guarantees student PII is never exposed on public player queries.
 */
export function stripPlayerPii(player: Player): Player {
  return {
    ...player,
    rut: '',
    numeroMatricula: '',
    correoInstitucional: '',
    fechaNacimiento: '',
  };
}

const SPANISH_AND_EN_MONTHS: Record<string, number> = {
  ene: 1,
  enero: 1,
  jan: 1,
  january: 1,
  feb: 2,
  febrero: 2,
  february: 2,
  mar: 3,
  marzo: 3,
  march: 3,
  abr: 4,
  abril: 4,
  apr: 4,
  april: 4,
  may: 5,
  mayo: 5,
  jun: 6,
  junio: 6,
  june: 6,
  jul: 7,
  julio: 7,
  july: 7,
  ago: 8,
  agosto: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  septiembre: 9,
  setiembre: 9,
  september: 9,
  oct: 10,
  octubre: 10,
  october: 10,
  nov: 11,
  noviembre: 11,
  november: 11,
  dic: 12,
  diciembre: 12,
  dec: 12,
  december: 12,
};

/**
 * Computes exact integer age in years from a registered `fechaNacimiento` string,
 * supporting ISO (`YYYY-MM-DD`, `YYYY/MM/DD`, `YYYY.MM.DD`, `YYYY-MM-DDTHH:mm...`),
 * Chilean (`DD/MM/YYYY`, `DD-MM-YYYY`, `DD.MM.YYYY`, optional timestamp, 2-digit year `DD/MM/YY`),
 * Google Sheets/Excel serial dates, Spanish/English month names, and 4-digit birth years.
 * Returns null if the input is blank, unparseable, or outside realistic bounds (15..65).
 */
export function calculateExactAgeFromDob(
  dob: string | undefined | null,
  referenceDate?: Date,
  timeZone?: string
): number | null {
  if (typeof dob !== 'string') return null;
  const trimmed = dob.trim();
  if (!trimmed) return null;

  let refYear: number;
  let refMonth: number;
  let refDay: number;
  if (referenceDate && !timeZone) {
    refYear = referenceDate.getFullYear();
    refMonth = referenceDate.getMonth() + 1;
    refDay = referenceDate.getDate();
  } else {
    const ref = referenceDate ?? new Date();
    const tz = timeZone ?? 'America/Santiago';
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(ref);
      refYear = Number(parts.find((p) => p.type === 'year')?.value ?? ref.getFullYear());
      refMonth = Number(parts.find((p) => p.type === 'month')?.value ?? ref.getMonth() + 1);
      refDay = Number(parts.find((p) => p.type === 'day')?.value ?? ref.getDate());
    } catch {
      refYear = ref.getFullYear();
      refMonth = ref.getMonth() + 1;
      refDay = ref.getDate();
    }
  }

  let year = 0;
  let month = 1;
  let day = 1;

  // Format 1: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD, or ISO timestamp YYYY-MM-DDTHH:mm:ss
  const isoMatch = /^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})(?:$|T|\s)/.exec(trimmed);
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    // Format 2: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (optional trailing time, auto-corrects MM/DD/YYYY if needed)
    const dmyMatch = /^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})(?:$|T|\s)/.exec(trimmed);
    if (dmyMatch) {
      let first = Number(dmyMatch[1]);
      let second = Number(dmyMatch[2]);
      year = Number(dmyMatch[3]);
      if (second > 12 && first <= 12) {
        // US MM/DD/YYYY fallback
        const tmp = first;
        first = second;
        second = tmp;
      }
      day = first;
      month = second;
    } else {
      // Format 3: 2-digit year DD/MM/YY, DD-MM-YY, DD.MM.YY
      const dmyShortMatch = /^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2})(?:$|T|\s)/.exec(trimmed);
      if (dmyShortMatch) {
        let first = Number(dmyShortMatch[1]);
        let second = Number(dmyShortMatch[2]);
        const yy = Number(dmyShortMatch[3]);
        year = yy <= refYear % 100 ? 2000 + yy : 1900 + yy;
        if (second > 12 && first <= 12) {
          const tmp = first;
          first = second;
          second = tmp;
        }
        day = first;
        month = second;
      } else {
        // Format 4: Excel / Google Sheets serial date number (e.g. "38153" -> 2004-06-15)
        const serialMatch = /^(\d{5})(?:[.,]\d+)?$/.exec(trimmed);
        if (serialMatch) {
          const serial = Number(serialMatch[1]);
          if (serial < 18000 || serial > 44000) return null;
          const decoded = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
          year = decoded.getUTCFullYear();
          month = decoded.getUTCMonth() + 1;
          day = decoded.getUTCDate();
        } else {
          // Format 5: Spanish/English text date ("15 de junio de 2004", "15-jun-2004", "3 abr. 2003")
          const normalizedText = normalizeSearchText(trimmed).replace(/\./g, '');
          const textDmyMatch =
            /^(\d{1,2})\s*(?:de\s+|[-/]\s*)?([a-z]{3,12})\s*(?:de\s+|del\s+|[-/]\s*)?(\d{2,4})$/.exec(
              normalizedText
            );
          const textMdyMatch =
            !textDmyMatch
              ? /^([a-z]{3,12})\s+(\d{1,2}),?\s+(\d{2,4})$/.exec(normalizedText)
              : null;

          if (textDmyMatch && SPANISH_AND_EN_MONTHS[textDmyMatch[2]]) {
            day = Number(textDmyMatch[1]);
            month = SPANISH_AND_EN_MONTHS[textDmyMatch[2]];
            const rawY = Number(textDmyMatch[3]);
            year = rawY < 100 ? (rawY <= refYear % 100 ? 2000 + rawY : 1900 + rawY) : rawY;
          } else if (textMdyMatch && SPANISH_AND_EN_MONTHS[textMdyMatch[1]]) {
            month = SPANISH_AND_EN_MONTHS[textMdyMatch[1]];
            day = Number(textMdyMatch[2]);
            const rawY = Number(textMdyMatch[3]);
            year = rawY < 100 ? (rawY <= refYear % 100 ? 2000 + rawY : 1900 + rawY) : rawY;
          } else {
            // Format 6: 4-digit birth year only
            const yearOnlyMatch = /^(\d{4})$/.exec(trimmed);
            if (yearOnlyMatch) {
              year = Number(yearOnlyMatch[1]);
              month = 1;
              day = 1;
            } else {
              // Format 7: General JS Date string fallback (e.g. "Tue Jun 15 2004 00:00:00 GMT-0400")
              const parsedMs = Date.parse(trimmed);
              if (Number.isNaN(parsedMs)) return null;
              const d = new Date(parsedMs);
              year = d.getUTCFullYear();
              month = d.getUTCMonth() + 1;
              day = d.getUTCDate();
            }
          }
        }
      }
    }
  }

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  let age = refYear - year;
  if (refMonth < month || (refMonth === month && refDay < day)) {
    age -= 1;
  }

  if (age < 15 || age > 65) return null;
  return age;
}

export interface PlayerPrivateDobRow {
  playerId: string;
  rut?: string;
  numeroMatricula?: string;
  correoInstitucional?: string;
  fechaNacimiento?: string;
}

export interface UserDobRow {
  linkedPlayerId?: string | null;
  email?: string;
  fechaNacimiento?: string;
}

function normalizeRutKey(raw: string | undefined | null): string {
  if (!raw) return '';
  const cleaned = raw.toUpperCase().replace(/[^0-9K]/g, '');
  return cleaned.length >= 7 ? cleaned : '';
}

function normalizeMatriculaKey(raw: string | undefined | null): string {
  if (!raw) return '';
  const cleaned = raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return cleaned.length >= 6 ? cleaned : '';
}

function normalizeEmailKey(raw: string | undefined | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().toLowerCase();
  return cleaned.includes('@') ? cleaned : '';
}

function buildStrictThreePartNameKey(p: {
  nombre?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
}): string {
  const n = normalizeSearchText(p.nombre || '');
  const ap = normalizeSearchText(p.apellidoPaterno || '');
  const am = normalizeSearchText(p.apellidoMaterno || '');
  if (!n || !ap || !am) return '';
  return `${n}|${ap}|${am}`;
}

/**
 * Resolves exact integer ages server-side for every player by combining:
 * 1) `player_private.fecha_nacimiento` (primary PII store in Turso),
 * 2) legacy unstripped `players.data_json.fechaNacimiento`,
 * 3) `users.fechaNacimiento` via `linked_player_id` or institutional email, and
 * 4) cross-discipline propagation for multi-sport UFRO students sharing RUT,
 *    matrícula, institutional email, or unambiguous 3-part full name.
 * Returns only non-PII integer ages (`Record<playerId, age>`).
 */
export function buildPlayerAgesById(params: {
  players: Array<
    Pick<Player, 'id' | 'nombre' | 'apellidoPaterno' | 'apellidoMaterno' | 'fechaNacimiento'>
  >;
  privateRows?: PlayerPrivateDobRow[];
  userRows?: UserDobRow[];
  referenceDate?: Date;
}): Record<string, number> {
  const { players, privateRows = [], userRows = [], referenceDate = new Date() } = params;

  const privateByPlayerId = new Map<string, PlayerPrivateDobRow>();
  for (const row of privateRows) {
    if (row.playerId) {
      privateByPlayerId.set(row.playerId, row);
    }
  }

  const userAgeByLinkedPlayerId = new Map<string, number>();
  const userAgeByEmail = new Map<string, number>();
  for (const u of userRows) {
    const age = calculateExactAgeFromDob(u.fechaNacimiento, referenceDate);
    if (age === null) continue;
    const linked = (u.linkedPlayerId || '').trim();
    if (linked && !userAgeByLinkedPlayerId.has(linked)) {
      userAgeByLinkedPlayerId.set(linked, age);
    }
    const emailKey = normalizeEmailKey(u.email);
    if (emailKey && !userAgeByEmail.has(emailKey)) {
      userAgeByEmail.set(emailKey, age);
    }
  }

  // Pass 1: direct resolution per playerId + build cross-discipline identity indices
  const directAges = new Map<string, number>();
  const ageByRut = new Map<string, number>();
  const ageByMatricula = new Map<string, number>();
  const ageByEmail = new Map<string, number>(userAgeByEmail);
  const agesByFullName = new Map<string, Set<number>>();

  for (const row of privateRows) {
    const age = calculateExactAgeFromDob(row.fechaNacimiento, referenceDate);
    if (age === null) continue;
    if (row.playerId) directAges.set(row.playerId, age);
    const rutKey = normalizeRutKey(row.rut);
    if (rutKey && !ageByRut.has(rutKey)) ageByRut.set(rutKey, age);
    const matKey = normalizeMatriculaKey(row.numeroMatricula);
    if (matKey && !ageByMatricula.has(matKey)) ageByMatricula.set(matKey, age);
    const emailKey = normalizeEmailKey(row.correoInstitucional);
    if (emailKey && !ageByEmail.has(emailKey)) ageByEmail.set(emailKey, age);
  }

  for (const p of players) {
    let age: number | null = directAges.get(p.id) ?? null;
    if (age === null) {
      age = calculateExactAgeFromDob(p.fechaNacimiento, referenceDate);
    }
    if (age === null) {
      age = userAgeByLinkedPlayerId.get(p.id) ?? null;
    }
    if (age === null) {
      const priv = privateByPlayerId.get(p.id);
      const emailKey = normalizeEmailKey(priv?.correoInstitucional);
      if (emailKey) {
        age = ageByEmail.get(emailKey) ?? null;
      }
    }

    if (age !== null) {
      directAges.set(p.id, age);
      const priv = privateByPlayerId.get(p.id);
      const rutKey = normalizeRutKey(priv?.rut);
      if (rutKey && !ageByRut.has(rutKey)) ageByRut.set(rutKey, age);
      const matKey = normalizeMatriculaKey(priv?.numeroMatricula);
      if (matKey && !ageByMatricula.has(matKey)) ageByMatricula.set(matKey, age);
      const emailKey = normalizeEmailKey(priv?.correoInstitucional);
      if (emailKey && !ageByEmail.has(emailKey)) ageByEmail.set(emailKey, age);

      const fullNameKey = buildStrictThreePartNameKey(p);
      if (fullNameKey) {
        let set = agesByFullName.get(fullNameKey);
        if (!set) {
          set = new Set<number>();
          agesByFullName.set(fullNameKey, set);
        }
        set.add(age);
      }
    }
  }

  // Pass 2: fill multi-discipline records whose second registration omitted fechaNacimiento
  const result: Record<string, number> = {};
  for (const p of players) {
    let age: number | null = directAges.get(p.id) ?? null;
    if (age === null) {
      const priv = privateByPlayerId.get(p.id);
      const rutKey = normalizeRutKey(priv?.rut);
      const matKey = normalizeMatriculaKey(priv?.numeroMatricula);
      const emailKey = normalizeEmailKey(priv?.correoInstitucional);
      if (rutKey && ageByRut.has(rutKey)) {
        age = ageByRut.get(rutKey)!;
      } else if (matKey && ageByMatricula.has(matKey)) {
        age = ageByMatricula.get(matKey)!;
      } else if (emailKey && ageByEmail.has(emailKey)) {
        age = ageByEmail.get(emailKey)!;
      } else {
        const fullNameKey = buildStrictThreePartNameKey(p);
        const nameAges = fullNameKey ? agesByFullName.get(fullNameKey) : undefined;
        if (nameAges && nameAges.size === 1) {
          age = Array.from(nameAges)[0];
        }
      }
    }
    if (age !== null) {
      result[p.id] = age;
    }
  }

  // Also include any direct player_private entries whose player_id wasn't in `players`
  for (const [pid, age] of directAges.entries()) {
    if (result[pid] === undefined) {
      result[pid] = age;
    }
  }

  return result;
}

export function isAdminOrModeratorRole(role: UserRole | null | undefined): boolean {
  return role === 'admin' || role === 'moderador';
}

export function isPressOrAdminRole(role: UserRole | null | undefined): boolean {
  return role === 'admin' || role === 'moderador' || role === 'prensa';
}

export function isPhotographerOrPressOrAdminRole(role: UserRole | null | undefined): boolean {
  return role === 'admin' || role === 'moderador' || role === 'prensa' || role === 'fotografo';
}

export function isRefereeOrAdminRole(role: UserRole | null | undefined): boolean {
  return (
    role === 'admin' ||
    role === 'moderador' ||
    role === 'arbitro' ||
    role === 'jefe_arbitros_futbol' ||
    role === 'jefe_arbitros_basquetbol' ||
    role === 'jefe_arbitros_voleibol'
  );
}

/**
 * Resolves the authoritative role on sign-in. Primary admin email is always
 * promoted to 'admin' if not already set; other users keep their stored role
 * or start as 'tradicional'.
 */
export function resolveBootstrapRole(email: string, existingRole?: UserRole): UserRole {
  const normalized = email.trim().toLowerCase();
  if (PRIMARY_ADMIN_EMAILS.has(normalized)) {
    return 'admin';
  }
  if (existingRole && isValidUserRole(existingRole)) {
    return existingRole;
  }
  return 'tradicional';
}

export function canActorReadPlayerPii(
  actor: Pick<AppUserProfile, 'role' | 'delegatedTeamId' | 'linkedPlayerId'> | null,
  playerId: string,
  playerTeamId: string
): boolean {
  if (!actor) return false;
  if (isAdminOrModeratorRole(actor.role)) return true;
  if (actor.role === 'delegado' && actor.delegatedTeamId && actor.delegatedTeamId === playerTeamId) {
    return true;
  }
  if (actor.linkedPlayerId && actor.linkedPlayerId === playerId) {
    return true;
  }
  return false;
}

export function canActorEditPlayer(
  actor: Pick<AppUserProfile, 'role' | 'delegatedTeamId' | 'linkedPlayerId'> | null,
  targetPlayer: { id: string; teamId: string },
  isNew: boolean,
  registrationsOpenForDiscipline = false
): { allowed: boolean; restrictStatsAndTeam: boolean } {
  if (!actor) return { allowed: false, restrictStatsAndTeam: true };
  if (isAdminOrModeratorRole(actor.role)) {
    return { allowed: true, restrictStatsAndTeam: false };
  }
  if (
    actor.role === 'delegado' &&
    actor.delegatedTeamId &&
    actor.delegatedTeamId === targetPlayer.teamId
  ) {
    return { allowed: true, restrictStatsAndTeam: true };
  }
  if (isNew && registrationsOpenForDiscipline) {
    return { allowed: true, restrictStatsAndTeam: true };
  }
  if (!isNew && actor.linkedPlayerId && actor.linkedPlayerId === targetPlayer.id) {
    return { allowed: true, restrictStatsAndTeam: true };
  }
  return { allowed: false, restrictStatsAndTeam: true };
}

export function canActorManageTransfer(
  actor: Pick<AppUserProfile, 'role' | 'delegatedTeamId'> | null,
  transfer: Pick<TransferRecord, 'fromTeamId' | 'toTeamId'>
): boolean {
  if (!actor) return false;
  if (isAdminOrModeratorRole(actor.role)) return true;
  if (
    actor.role === 'delegado' &&
    actor.delegatedTeamId &&
    (actor.delegatedTeamId === transfer.fromTeamId || actor.delegatedTeamId === transfer.toTeamId)
  ) {
    return true;
  }
  return false;
}

function sanitizeEnvSecret(value: string | undefined): string {
  if (!value) return '';
  return value.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

/**
 * Resolves Turso libSQL connection credentials from server environment variables,
 * stripping accidental surrounding quotes and supporting standard Turso/libSQL aliases.
 */
export function resolveTursoCredentialsFromEnv(
  env: Record<string, string | undefined>
): { url: string; authToken: string } {
  const directUrl =
    sanitizeEnvSecret(env.TURSO_DATABASE_URL) ||
    sanitizeEnvSecret(env.TURSO_DB_URL) ||
    sanitizeEnvSecret(env.LIBSQL_URL);

  const fallbackDbUrl = sanitizeEnvSecret(env.DATABASE_URL);
  const isFallbackLibsql =
    fallbackDbUrl.startsWith('libsql://') ||
    fallbackDbUrl.includes('.turso.io');

  const url = directUrl || (isFallbackLibsql ? fallbackDbUrl : '');
  const authToken =
    sanitizeEnvSecret(env.TURSO_AUTH_TOKEN) ||
    sanitizeEnvSecret(env.LIBSQL_AUTH_TOKEN) ||
    sanitizeEnvSecret(env.TURSO_TOKEN);

  return { url, authToken };
}

/**
 * Decodes a single Firestore REST v1 Value object into a plain JS value.
 */
export function decodeFirestoreRestValue(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return undefined;
  const v = raw as Record<string, unknown>;
  if ('nullValue' in v) return null;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('mapValue' in v && v.mapValue && typeof v.mapValue === 'object') {
    const fields = (v.mapValue as { fields?: Record<string, unknown> }).fields;
    const out: Record<string, unknown> = {};
    if (fields && typeof fields === 'object') {
      for (const [k, fv] of Object.entries(fields)) {
        out[k] = decodeFirestoreRestValue(fv);
      }
    }
    return out;
  }
  if ('arrayValue' in v && v.arrayValue && typeof v.arrayValue === 'object') {
    const values = (v.arrayValue as { values?: unknown[] }).values;
    return Array.isArray(values) ? values.map(decodeFirestoreRestValue) : [];
  }
  return undefined;
}

export function sanitizeAdminImportedTotyBallot(
  raw: unknown,
  fallbackNowIso: string
): TotyBallotRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const disciplineId = typeof obj.disciplineId === 'string' ? obj.disciplineId.trim() : '';
  const voterUid = typeof obj.voterUid === 'string' ? obj.voterUid.trim() : '';
  if (!isValidDisciplineId(disciplineId) || !isValidEntityId(voterUid)) return null;

  const selections: Record<string, string> = {};
  if (obj.selections && typeof obj.selections === 'object') {
    for (const [slotKey, playerId] of Object.entries(obj.selections as Record<string, unknown>).slice(
      0,
      16
    )) {
      if (typeof slotKey === 'string' && typeof playerId === 'string') {
        const cleanSlot = slotKey.trim().slice(0, 40);
        const cleanPlayer = playerId.trim().slice(0, 160);
        if (cleanSlot && cleanPlayer) {
          selections[cleanSlot] = cleanPlayer;
        }
      }
    }
  }
  if (Object.keys(selections).length === 0) return null;

  const temporada =
    typeof obj.temporada === 'string' && obj.temporada.trim()
      ? obj.temporada.trim().slice(0, 16)
      : '2026';
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
      ? obj.updatedAt.trim().slice(0, 40)
      : fallbackNowIso;

  return {
    id: `${disciplineId}_${voterUid}`,
    disciplineId,
    temporada,
    voterUid,
    selections,
    updatedAt,
  };
}

export function sanitizeAdminImportedTotyConfig(
  raw: unknown,
  fallbackNowIso: string
): DisciplineTotyConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const disciplineId = typeof obj.disciplineId === 'string' ? obj.disciplineId.trim() : '';
  if (!isValidDisciplineId(disciplineId)) return null;

  const positionCounts: Record<string, number> = {};
  if (obj.positionCounts && typeof obj.positionCounts === 'object') {
    for (const [posKey, countVal] of Object.entries(
      obj.positionCounts as Record<string, unknown>
    ).slice(0, 16)) {
      const cleanPos = posKey.trim().slice(0, 40);
      const n = Number(countVal);
      if (cleanPos && Number.isFinite(n) && n >= 0 && n <= 12) {
        positionCounts[cleanPos] = Math.trunc(n);
      }
    }
  }
  if (Object.keys(positionCounts).length === 0) return null;

  const temporada =
    typeof obj.temporada === 'string' && obj.temporada.trim()
      ? obj.temporada.trim().slice(0, 16)
      : '2026';
  const formationName =
    typeof obj.formationName === 'string' && obj.formationName.trim()
      ? obj.formationName.trim().slice(0, 60)
      : 'Personalizada';
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
      ? obj.updatedAt.trim().slice(0, 40)
      : fallbackNowIso;

  return {
    disciplineId,
    temporada,
    formationName,
    positionCounts,
    updatedAt,
  };
}

export function parseFirestoreTotyBallotDocument(
  doc: { name?: string; fields?: Record<string, unknown>; updateTime?: string },
  fallbackNowIso: string
): TotyBallotRecord | null {
  if (!doc || !doc.fields || typeof doc.fields !== 'object') return null;
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    decoded[k] = decodeFirestoreRestValue(v);
  }
  if (!decoded.updatedAt && typeof doc.updateTime === 'string') {
    decoded.updatedAt = doc.updateTime;
  }
  return sanitizeAdminImportedTotyBallot(decoded, fallbackNowIso);
}

export function parseFirestoreTotyConfigDocument(
  doc: { name?: string; fields?: Record<string, unknown>; updateTime?: string },
  fallbackNowIso: string
): DisciplineTotyConfig | null {
  if (!doc || !doc.fields || typeof doc.fields !== 'object') return null;
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    decoded[k] = decodeFirestoreRestValue(v);
  }
  if (!decoded.disciplineId && typeof doc.name === 'string') {
    const parts = doc.name.split('/');
    decoded.disciplineId = parts[parts.length - 1] || '';
  }
  if (!decoded.updatedAt && typeof doc.updateTime === 'string') {
    decoded.updatedAt = doc.updateTime;
  }
  return sanitizeAdminImportedTotyConfig(decoded, fallbackNowIso);
}


