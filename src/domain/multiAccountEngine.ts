import { BOOTSTRAPPED_ADMIN_EMAIL } from './rbacEngine.ts';
import type { AppUserProfile, UserRole } from '../types/tournament';

export interface UserActivitySummary {
  totyBallots: number;
  mvpVotes: number;
  championshipMvpVotes: number;
  positionAwardVotes: number;
  totalVotes: number;
}

export const EMPTY_USER_ACTIVITY: UserActivitySummary = {
  totyBallots: 0,
  mvpVotes: 0,
  championshipMvpVotes: 0,
  positionAwardVotes: 0,
  totalVotes: 0,
};

export type MultiAccountConfidence = 'alta' | 'media';

export type MultiAccountReasonCode =
  | 'canonical_email'
  | 'cross_domain_local'
  | 'linked_player'
  | 'same_phone'
  | 'same_name'
  | 'same_name_and_profile'
  | 'personal_email_suffix';

export interface MultiAccountReason {
  code: MultiAccountReasonCode;
  label: string;
  confidence: MultiAccountConfidence;
}

export interface MultiAccountMember {
  user: AppUserProfile;
  isRecommendedKeep: boolean;
  canDelete: boolean;
  deleteBlockedReason?: string;
  activity: UserActivitySummary;
}

export interface MultiAccountGroup {
  id: string;
  confidence: MultiAccountConfidence;
  reasons: MultiAccountReason[];
  recommendedKeepUid: string;
  members: MultiAccountMember[];
  removableUids: string[];
  duplicateVotesCount: number;
}

export interface MultiAccountDetectionResult {
  groups: MultiAccountGroup[];
  flaggedUidSet: Set<string>;
  groupIdByUid: Map<string, string>;
  suggestedDuplicateUids: string[];
  summary: {
    totalGroups: number;
    highConfidenceGroups: number;
    mediumConfidenceGroups: number;
    totalFlaggedAccounts: number;
    totalSuggestedDuplicates: number;
    totalDuplicateVotes: number;
  };
}

const GENERIC_DISPLAY_NAMES = new Set([
  'usuario',
  'usuario ufro',
  'invitado',
  'admin',
  'administrador',
  'jugador',
  'jugador ufro',
  'test',
  'prueba',
]);

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'hotmail.com',
  'hotmail.cl',
  'outlook.com',
  'outlook.cl',
  'live.com',
  'live.cl',
  'yahoo.com',
  'yahoo.es',
  'icloud.com',
]);

const INSTITUTIONAL_UFRO_DOMAINS = new Set(['ufromail.cl', 'ufrontera.cl']);

function stripAccents(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function isInstitutionalUfroEmail(email: string): boolean {
  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2) return false;
  return INSTITUTIONAL_UFRO_DOMAINS.has(parts[1]);
}

/**
 * Normalizes an email address into its canonical equivalence form.
 * For Gmail / Googlemail, dots and "+tag" suffixes in the local part are ignored
 * because Google delivers all of them to the same underlying inbox.
 */
export function normalizeCanonicalEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx <= 0) return trimmed;

  let local = trimmed.slice(0, atIdx);
  let domain = trimmed.slice(atIdx + 1);

  if (domain === 'googlemail.com') {
    domain = 'gmail.com';
  }
  if (domain === 'gmail.com') {
    const plusIdx = local.indexOf('+');
    if (plusIdx !== -1) local = local.slice(0, plusIdx);
    local = local.replace(/\./g, '');
  }

  return `${local}@${domain}`;
}

/**
 * Extracts a normalized local-part key (without +tag or punctuation) ONLY when
 * long enough (>= 6 chars) to avoid short-handle collisions. Preserves digits so
 * distinct UFRO student handles like `j.perez01` vs `j.perez02` are never merged.
 */
export function extractExactLocalKey(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx <= 0) return null;

  let local = trimmed.slice(0, atIdx);
  const plusIdx = local.indexOf('+');
  if (plusIdx !== -1) local = local.slice(0, plusIdx);

  const cleaned = local.replace(/[._-]/g, '');
  if (cleaned.length < 6) return null;
  return cleaned;
}

/**
 * Extracts a personal-domain email stem with trailing digits stripped (e.g.
 * `juanperez2@gmail.com` -> `juanperez`). Strictly restricted to personal domains
 * (never institutional UFRO addresses) and stems >= 6 alphabetic characters.
 */
export function extractPersonalEmailNumericStem(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx <= 0) return null;

  let local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  if (!PERSONAL_EMAIL_DOMAINS.has(domain)) return null;

  const plusIdx = local.indexOf('+');
  if (plusIdx !== -1) local = local.slice(0, plusIdx);
  const cleaned = local.replace(/[._-]/g, '');
  const stem = cleaned.replace(/\d+$/, '');
  if (stem.length < 6) return null;
  // Must actually have letters (not purely symbols)
  if (!/^[a-z]{6,}$/.test(stem)) return null;
  return stem;
}

export function normalizeDisplayNameKey(displayName: string): string | null {
  const cleaned = stripAccents(displayName).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned || GENERIC_DISPLAY_NAMES.has(cleaned)) return null;
  const words = cleaned.split(' ').filter((w) => w.length >= 2);
  if (words.length < 2 || cleaned.length < 6) return null;
  return words.join(' ');
}

export function normalizePhoneKey(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;
  // Normalize Chilean +56 / 56 prefix by comparing last 8 digits
  return digits.slice(-8);
}

/**
 * Strict server + client authorization guard for permanently deleting a user account.
 * - Only full Administrators (`role === 'admin'`) can delete user accounts.
 * - Self-deletion is always blocked.
 * - The bootstrapped primary administrator can never be deleted.
 * - Other `admin` accounts must be demoted first before deletion to prevent accidental lockout.
 */
export function validateUserDeletion(
  actor: Pick<AppUserProfile, 'uid' | 'role'> | null | undefined,
  targetUser: Pick<AppUserProfile, 'uid' | 'email' | 'role'>
): { allowed: boolean; error?: string } {
  if (!actor || actor.role !== 'admin') {
    return {
      allowed: false,
      error: 'Solo un Administrador general puede eliminar cuentas de usuario.',
    };
  }
  if (actor.uid === targetUser.uid) {
    return {
      allowed: false,
      error: 'No puedes eliminar tu propia cuenta mientras tienes sesión iniciada.',
    };
  }
  if (targetUser.email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
    return {
      allowed: false,
      error: 'La cuenta administradora principal está protegida y no puede eliminarse.',
    };
  }
  if (targetUser.role === 'admin') {
    return {
      allowed: false,
      error: 'Cambia primero el rol de este administrador antes de eliminar su cuenta.',
    };
  }
  return { allowed: true };
}

function getRoleKeepPriority(role: UserRole, email: string): number {
  if (email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) return 100;
  switch (role) {
    case 'admin':
      return 90;
    case 'moderador':
      return 80;
    case 'jefe_arbitros_futbol':
    case 'jefe_arbitros_basquetbol':
    case 'jefe_arbitros_voleibol':
      return 70;
    case 'arbitro':
    case 'delegado':
    case 'prensa':
    case 'fotografo':
      return 60;
    case 'jugador':
      return 50;
    default:
      return 10;
  }
}

function getProfileCompletenessScore(user: AppUserProfile): number {
  let score = 0;
  if (user.carrera?.trim()) score += 1;
  if (user.facultad?.trim()) score += 1;
  if (user.telefono?.trim()) score += 1;
  if (user.fechaNacimiento?.trim()) score += 1;
  if (user.linkedPlayerId?.trim()) score += 2;
  if (user.delegatedTeamId?.trim()) score += 2;
  if (user.favoriteTeamIds.length > 0) score += 1;
  return score;
}

function compareRecommendedKeep(a: AppUserProfile, b: AppUserProfile): number {
  const roleDiff =
    getRoleKeepPriority(b.role, b.email) - getRoleKeepPriority(a.role, a.email);
  if (roleDiff !== 0) return roleDiff;

  const ufroDiff =
    Number(isInstitutionalUfroEmail(b.email)) - Number(isInstitutionalUfroEmail(a.email));
  if (ufroDiff !== 0) return ufroDiff;

  const timeA = Date.parse(a.createdAt || '') || Number.MAX_SAFE_INTEGER;
  const timeB = Date.parse(b.createdAt || '') || Number.MAX_SAFE_INTEGER;
  if (timeA !== timeB) return timeA - timeB;

  const compDiff = getProfileCompletenessScore(b) - getProfileCompletenessScore(a);
  if (compDiff !== 0) return compDiff;

  return a.uid.localeCompare(b.uid);
}

interface EdgeEvidence {
  uidA: string;
  uidB: string;
  reason: MultiAccountReason;
}

class UnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    const p = this.parent.get(x);
    if (!p || p === x) {
      this.parent.set(x, x);
      return x;
    }
    const root = this.find(p);
    this.parent.set(x, root);
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }
}

function shareAnyNameToken(a: AppUserProfile, b: AppUserProfile): boolean {
  const tokensA = new Set(
    stripAccents(a.displayName)
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(' ')
      .filter((t) => t.length >= 3)
  );
  if (tokensA.size === 0) return false;
  const tokensB = stripAccents(b.displayName)
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(' ')
    .filter((t) => t.length >= 3);
  return tokensB.some((t) => tokensA.has(t));
}

function createdWithinHours(a: AppUserProfile, b: AppUserProfile, hours: number): boolean {
  const tA = Date.parse(a.createdAt || '');
  const tB = Date.parse(b.createdAt || '');
  if (!Number.isFinite(tA) || !Number.isFinite(tB)) return false;
  return Math.abs(tA - tB) <= hours * 3_600_000;
}

/**
 * Analyzes all registered accounts and clusters suspected multi-accounts (multicuentas)
 * using deterministic identity signals:
 *  - High confidence: canonical Gmail/email alias, exact same email local handle across domains,
 *    same normalized phone number, same linked player, or identical full name + matching profile metadata.
 *  - Medium confidence: identical normalized full name across distinct emails, or personal email
 *    stems differing only by numeric suffix (e.g. `juanperez@gmail.com` & `juanperez2@gmail.com`)
 *    when sharing a name token or created in a 24h burst.
 */
export function detectMultiAccountGroups(
  users: AppUserProfile[],
  options?: {
    actor?: Pick<AppUserProfile, 'uid' | 'role'> | null;
    activityByUid?: Record<string, UserActivitySummary>;
  }
): MultiAccountDetectionResult {
  const actor = options?.actor ?? null;
  const activityByUid = options?.activityByUid ?? {};
  const uf = new UnionFind();
  const edges: EdgeEvidence[] = [];

  const connectBucket = (
    bucket: Map<string, AppUserProfile[]>,
    reason: MultiAccountReason,
    pairFilter?: (a: AppUserProfile, b: AppUserProfile) => boolean
  ) => {
    for (const members of bucket.values()) {
      if (members.length < 2) continue;
      for (let i = 0; i < members.length; i += 1) {
        for (let j = i + 1; j < members.length; j += 1) {
          const a = members[i];
          const b = members[j];
          if (pairFilter && !pairFilter(a, b)) continue;
          uf.union(a.uid, b.uid);
          edges.push({ uidA: a.uid, uidB: b.uid, reason });
        }
      }
    }
  };

  // 1. Canonical email (exact or Gmail dot/+alias equivalence)
  const byCanonicalEmail = new Map<string, AppUserProfile[]>();
  // 2. Exact local handle across different domains (e.g. juan.perez@ufromail.cl & juan.perez@gmail.com)
  const byExactLocal = new Map<string, AppUserProfile[]>();
  // 3. Same linked player ID
  const byLinkedPlayer = new Map<string, AppUserProfile[]>();
  // 4. Same normalized phone number
  const byPhone = new Map<string, AppUserProfile[]>();
  // 5. Same normalized display name (2+ words)
  const byDisplayName = new Map<string, AppUserProfile[]>();
  // 6. Personal email numeric stem (e.g. juanperez@gmail.com & juanperez2@gmail.com)
  const byPersonalStem = new Map<string, AppUserProfile[]>();

  const pushToMap = (map: Map<string, AppUserProfile[]>, key: string | null, u: AppUserProfile) => {
    if (!key) return;
    const arr = map.get(key) ?? [];
    arr.push(u);
    map.set(key, arr);
  };

  for (const user of users) {
    const canon = normalizeCanonicalEmail(user.email || '');
    if (canon.includes('@')) pushToMap(byCanonicalEmail, canon, user);
    pushToMap(byExactLocal, extractExactLocalKey(user.email || ''), user);
    if (user.linkedPlayerId?.trim()) {
      pushToMap(byLinkedPlayer, user.linkedPlayerId.trim(), user);
    }
    pushToMap(byPhone, normalizePhoneKey(user.telefono), user);
    pushToMap(byDisplayName, normalizeDisplayNameKey(user.displayName || ''), user);
    pushToMap(byPersonalStem, extractPersonalEmailNumericStem(user.email || ''), user);
  }

  connectBucket(byCanonicalEmail, {
    code: 'canonical_email',
    label: 'Mismo correo o alias de Gmail',
    confidence: 'alta',
  });

  connectBucket(
    byExactLocal,
    {
      code: 'cross_domain_local',
      label: 'Mismo usuario en distinto dominio',
      confidence: 'alta',
    },
    (a, b) => normalizeCanonicalEmail(a.email) !== normalizeCanonicalEmail(b.email)
  );

  connectBucket(byLinkedPlayer, {
    code: 'linked_player',
    label: 'Mismo jugador vinculado',
    confidence: 'alta',
  });

  connectBucket(byPhone, {
    code: 'same_phone',
    label: 'Mismo teléfono registrado',
    confidence: 'alta',
  });

  // Same normalized full display name: upgrade to 'alta' if carrera or fechaNacimiento also matches
  for (const members of byDisplayName.values()) {
    if (members.length < 2) continue;
    for (let i = 0; i < members.length; i += 1) {
      for (let j = i + 1; j < members.length; j += 1) {
        const a = members[i];
        const b = members[j];
        const sameCarrera = Boolean(
          a.carrera?.trim() &&
            b.carrera?.trim() &&
            stripAccents(a.carrera) === stripAccents(b.carrera)
        );
        const sameBirth = Boolean(
          a.fechaNacimiento?.trim() &&
            b.fechaNacimiento?.trim() &&
            a.fechaNacimiento.trim() === b.fechaNacimiento.trim()
        );
        uf.union(a.uid, b.uid);
        edges.push({
          uidA: a.uid,
          uidB: b.uid,
          reason:
            sameCarrera || sameBirth
              ? {
                  code: 'same_name_and_profile',
                  label: 'Mismo nombre y datos de perfil',
                  confidence: 'alta',
                }
              : {
                  code: 'same_name',
                  label: 'Mismo nombre completo',
                  confidence: 'media',
                },
        });
      }
    }
  }

  connectBucket(
    byPersonalStem,
    {
      code: 'personal_email_suffix',
      label: 'Correos personales similares con sufijo numérico',
      confidence: 'media',
    },
    (a, b) =>
      normalizeCanonicalEmail(a.email) !== normalizeCanonicalEmail(b.email) &&
      (shareAnyNameToken(a, b) || createdWithinHours(a, b, 24))
  );

  // Build connected components that actually have at least 1 edge
  const userByUid = new Map(users.map((u) => [u.uid, u]));
  const componentUids = new Map<string, Set<string>>();
  const componentReasons = new Map<string, Map<MultiAccountReasonCode, MultiAccountReason>>();

  for (const edge of edges) {
    const root = uf.find(edge.uidA);
    let uidSet = componentUids.get(root);
    if (!uidSet) {
      uidSet = new Set<string>();
      componentUids.set(root, uidSet);
    }
    uidSet.add(edge.uidA);
    uidSet.add(edge.uidB);

    let rMap = componentReasons.get(root);
    if (!rMap) {
      rMap = new Map<MultiAccountReasonCode, MultiAccountReason>();
      componentReasons.set(root, rMap);
    }
    rMap.set(edge.reason.code, edge.reason);
  }

  const groups: MultiAccountGroup[] = [];

  for (const [root, uidSet] of componentUids.entries()) {
    if (uidSet.size < 2) continue;
    const rawMembers = Array.from(uidSet)
      .map((uid) => userByUid.get(uid))
      .filter((u): u is AppUserProfile => Boolean(u));
    if (rawMembers.length < 2) continue;

    rawMembers.sort(compareRecommendedKeep);
    const recommendedKeepUid = rawMembers[0].uid;

    const reasons = Array.from(componentReasons.get(root)?.values() ?? []).sort((a, b) => {
      if (a.confidence !== b.confidence) return a.confidence === 'alta' ? -1 : 1;
      return a.label.localeCompare(b.label, 'es');
    });

    const confidence: MultiAccountConfidence = reasons.some((r) => r.confidence === 'alta')
      ? 'alta'
      : 'media';

    const members: MultiAccountMember[] = rawMembers.map((user) => {
      const isRecommendedKeep = user.uid === recommendedKeepUid;
      const check = validateUserDeletion(actor, user);
      const activity = activityByUid[user.uid] ?? EMPTY_USER_ACTIVITY;
      return {
        user,
        isRecommendedKeep,
        canDelete: check.allowed,
        deleteBlockedReason: check.allowed ? undefined : check.error,
        activity,
      };
    });

    const removableMembers = members.filter((m) => !m.isRecommendedKeep && m.canDelete);
    const removableUids = removableMembers.map((m) => m.user.uid);
    const duplicateVotesCount = removableMembers.reduce(
      (sum, m) => sum + m.activity.totalVotes,
      0
    );

    groups.push({
      id: `mc-${recommendedKeepUid}`,
      confidence,
      reasons,
      recommendedKeepUid,
      members,
      removableUids,
      duplicateVotesCount,
    });
  }

  groups.sort((a, b) => {
    if (a.confidence !== b.confidence) return a.confidence === 'alta' ? -1 : 1;
    if (b.members.length !== a.members.length) return b.members.length - a.members.length;
    if (b.duplicateVotesCount !== a.duplicateVotesCount) {
      return b.duplicateVotesCount - a.duplicateVotesCount;
    }
    return a.id.localeCompare(b.id);
  });

  const flaggedUidSet = new Set<string>();
  const groupIdByUid = new Map<string, string>();
  const suggestedDuplicateUids: string[] = [];
  let totalDuplicateVotes = 0;

  for (const group of groups) {
    for (const m of group.members) {
      flaggedUidSet.add(m.user.uid);
      groupIdByUid.set(m.user.uid, group.id);
    }
    suggestedDuplicateUids.push(...group.removableUids);
    totalDuplicateVotes += group.duplicateVotesCount;
  }

  const highConfidenceGroups = groups.filter((g) => g.confidence === 'alta').length;
  const mediumConfidenceGroups = groups.length - highConfidenceGroups;

  return {
    groups,
    flaggedUidSet,
    groupIdByUid,
    suggestedDuplicateUids,
    summary: {
      totalGroups: groups.length,
      highConfidenceGroups,
      mediumConfidenceGroups,
      totalFlaggedAccounts: flaggedUidSet.size,
      totalSuggestedDuplicates: suggestedDuplicateUids.length,
      totalDuplicateVotes,
    },
  };
}
