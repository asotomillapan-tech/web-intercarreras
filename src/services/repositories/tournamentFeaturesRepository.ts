import { getFirebaseIdToken } from '../firebaseAuth';
import type {
  AppUserProfile,
  DisciplineId,
  Match,
  MatchScheduleProposal,
  PickEmEntry,
  Player,
  PlayerLinkRequest,
  SponsorBenefitItem,
} from '../../types/tournament';

async function authHeaders(required = true): Promise<Record<string, string>> {
  const token = await getFirebaseIdToken();
  if (!token && required) {
    throw new Error('Debes iniciar sesión para realizar esta acción.');
  }
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function fetchPickEmEntries(params: {
  temporada: string;
  disciplineId: DisciplineId;
}): Promise<{ entries: PickEmEntry[]; locked: boolean }> {
  const qs = new URLSearchParams({
    temporada: params.temporada,
    disciplineId: params.disciplineId,
  });
  const res = await fetch(`/api/db/pickem?${qs.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as {
    entries?: PickEmEntry[];
    locked?: boolean;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar los pronósticos del Pick’Em.');
  }
  return {
    entries: Array.isArray(data.entries) ? data.entries : [],
    locked: Boolean(data.locked),
  };
}

export async function savePickEmEntry(payload: {
  temporada: string;
  disciplineId: DisciplineId;
  groupRankings: Record<string, string[]>;
  playoffWinners: Record<string, string>;
  championTeamId: string;
}): Promise<PickEmEntry> {
  const res = await fetch('/api/db/pickem', {
    method: 'PUT',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    entry?: PickEmEntry;
    error?: string;
  };
  if (!res.ok || !data.entry) {
    throw new Error(data.error || 'No se pudo guardar tu Pick’Em.');
  }
  return data.entry;
}

export async function setPickEmLockState(payload: {
  temporada: string;
  disciplineId: DisciplineId;
  locked: boolean;
}): Promise<boolean> {
  const res = await fetch('/api/db/pickem/lock', {
    method: 'PATCH',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    locked?: boolean;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo actualizar el bloqueo del Pick’Em.');
  }
  return Boolean(data.locked);
}

export async function fetchScheduleProposals(
  temporada: string
): Promise<MatchScheduleProposal[]> {
  const qs = new URLSearchParams({ temporada });
  const res = await fetch(`/api/db/schedule-proposals?${qs.toString()}`, {
    headers: await authHeaders(true),
  });
  const data = (await res.json().catch(() => ({}))) as {
    proposals?: MatchScheduleProposal[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar las propuestas de programación.');
  }
  return Array.isArray(data.proposals) ? data.proposals : [];
}

export async function createScheduleProposal(payload: {
  temporada: string;
  matchId: string;
  proposedFecha: string;
  proposedHora: string;
  proposedCancha: string;
  note?: string;
}): Promise<MatchScheduleProposal> {
  const res = await fetch('/api/db/schedule-proposals', {
    method: 'POST',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    proposal?: MatchScheduleProposal;
    error?: string;
  };
  if (!res.ok || !data.proposal) {
    throw new Error(data.error || 'No se pudo enviar la propuesta de programación.');
  }
  return data.proposal;
}

export async function respondScheduleProposal(
  proposalId: string,
  payload: {
    action: 'accept' | 'reject' | 'cancel';
    responseNote?: string;
  }
): Promise<{ proposal: MatchScheduleProposal; updatedMatch?: Match }> {
  const res = await fetch(`/api/db/schedule-proposals/${encodeURIComponent(proposalId)}`, {
    method: 'PATCH',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    proposal?: MatchScheduleProposal;
    updatedMatch?: Match;
    error?: string;
  };
  if (!res.ok || !data.proposal) {
    throw new Error(data.error || 'No se pudo responder la propuesta de programación.');
  }
  return { proposal: data.proposal, updatedMatch: data.updatedMatch };
}

// =========================================================================
// PLAYER ACCOUNT LINKING
// =========================================================================
export async function verifyAndLinkPlayerAccount(payload: {
  rut?: string;
  correoInstitucional?: string;
  numeroMatricula?: string;
}): Promise<{
  linked: boolean;
  user?: AppUserProfile;
  player?: Player;
  message?: string;
}> {
  const res = await fetch('/api/db/player-link/verify', {
    method: 'POST',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    linked?: boolean;
    user?: AppUserProfile;
    player?: Player;
    message?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo verificar tu ficha oficial.');
  }
  return {
    linked: Boolean(data.linked),
    user: data.user,
    player: data.player,
    message: data.message,
  };
}

export async function createPlayerLinkRequest(payload: {
  playerId: string;
  note?: string;
}): Promise<PlayerLinkRequest> {
  const res = await fetch('/api/db/player-link/requests', {
    method: 'POST',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    request?: PlayerLinkRequest;
    error?: string;
  };
  if (!res.ok || !data.request) {
    throw new Error(data.error || 'No se pudo enviar la solicitud de vinculación.');
  }
  return data.request;
}

export async function fetchPlayerLinkRequests(): Promise<PlayerLinkRequest[]> {
  const res = await fetch('/api/db/player-link/requests', {
    headers: await authHeaders(true),
  });
  const data = (await res.json().catch(() => ({}))) as {
    requests?: PlayerLinkRequest[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar las solicitudes de vinculación.');
  }
  return Array.isArray(data.requests) ? data.requests : [];
}

export async function reviewPlayerLinkRequest(
  requestId: string,
  payload: { action: 'approve' | 'reject'; reviewNote?: string }
): Promise<PlayerLinkRequest> {
  const res = await fetch(`/api/db/player-link/requests/${encodeURIComponent(requestId)}`, {
    method: 'PATCH',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    request?: PlayerLinkRequest;
    error?: string;
  };
  if (!res.ok || !data.request) {
    throw new Error(data.error || 'No se pudo procesar la solicitud.');
  }
  return data.request;
}

export async function unlinkPlayerAccount(): Promise<AppUserProfile> {
  const res = await fetch('/api/db/player-link', {
    method: 'DELETE',
    headers: await authHeaders(true),
  });
  const data = (await res.json().catch(() => ({}))) as {
    user?: AppUserProfile;
    error?: string;
  };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'No se pudo desvincular tu perfil de jugador.');
  }
  return data.user;
}

// =========================================================================
// PRIVATE POST-MATCH DELEGATE EVALUATIONS
// =========================================================================
export interface AnonymizedMatchEvaluation {
  id: string;
  temporada: string;
  matchId: string;
  disciplineId: DisciplineId;
  cancha?: string;
  refereeName?: string;
  punctualityRating: number;
  courtRating: number;
  refereeRating: number;
  comment?: string;
  updatedAt: string;
}

export interface MatchEvaluationsSummaryResponse {
  submittedMatchIds?: string[];
  summary?: {
    total: number;
    avgPunctuality: number;
    avgCourt: number;
    avgReferee: number;
    byDiscipline: Array<{
      disciplineId: DisciplineId;
      count: number;
      avgPunctuality: number;
      avgCourt: number;
      avgReferee: number;
    }>;
    byCourt: Array<{
      cancha: string;
      count: number;
      avgCourt: number;
      avgPunctuality: number;
    }>;
  };
  evaluations?: AnonymizedMatchEvaluation[];
}

export async function submitMatchEvaluation(payload: {
  matchId: string;
  punctualityRating: number;
  courtRating: number;
  refereeRating: number;
  comment?: string;
}): Promise<void> {
  const res = await fetch('/api/db/match-evaluations', {
    method: 'POST',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo enviar la evaluación.');
  }
}

export async function fetchMatchEvaluations(
  temporada?: string
): Promise<MatchEvaluationsSummaryResponse> {
  const qs = temporada ? `?${new URLSearchParams({ temporada }).toString()}` : '';
  const res = await fetch(`/api/db/match-evaluations${qs}`, {
    headers: await authHeaders(true),
  });
  const data = (await res.json().catch(() => ({}))) as MatchEvaluationsSummaryResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar las evaluaciones.');
  }
  return data;
}

// =========================================================================
// SPONSORS & UFRO BENEFITS SHOWCASE
// =========================================================================
export async function fetchSponsors(includeInactive = false): Promise<SponsorBenefitItem[]> {
  const qs = includeInactive ? '?includeInactive=true' : '';
  const headers: Record<string, string> = includeInactive
    ? await authHeaders(false)
    : { Accept: 'application/json' };
  const res = await fetch(`/api/db/sponsors${qs}`, { headers });
  const data = (await res.json().catch(() => ({}))) as {
    sponsors?: SponsorBenefitItem[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar los auspiciadores.');
  }
  return Array.isArray(data.sponsors) ? data.sponsors : [];
}

export async function saveSponsor(sponsor: SponsorBenefitItem): Promise<SponsorBenefitItem> {
  const res = await fetch(`/api/db/sponsors/${encodeURIComponent(sponsor.id)}`, {
    method: 'PUT',
    headers: await authHeaders(true),
    body: JSON.stringify({ sponsor }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    sponsor?: SponsorBenefitItem;
    error?: string;
  };
  if (!res.ok || !data.sponsor) {
    throw new Error(data.error || 'No se pudo guardar el auspiciador.');
  }
  return data.sponsor;
}

export async function deleteSponsor(sponsorId: string): Promise<void> {
  const res = await fetch(`/api/db/sponsors/${encodeURIComponent(sponsorId)}`, {
    method: 'DELETE',
    headers: await authHeaders(true),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo eliminar el auspiciador.');
  }
}

export function trackSponsorClick(sponsorId: string): void {
  try {
    void fetch(`/api/db/sponsors/${encodeURIComponent(sponsorId)}/click`, {
      method: 'POST',
      keepalive: true,
    });
  } catch {
    // Non-blocking analytics ping
  }
}

// =========================================================================
// FREE AGENTS EXCHANGE ("BOLSA DE JUGADORES LIBRES & VACANTES")
// =========================================================================
export interface FreeAgentsCatalogResponse {
  listings: import('../../types/tournament').FreeAgentListing[];
  vacancies: import('../../types/tournament').TeamVacancy[];
  myListing: import('../../types/tournament').FreeAgentListing | null;
  canViewContact: boolean;
}

export async function fetchFreeAgentsCatalog(): Promise<FreeAgentsCatalogResponse> {
  const headers = await authHeaders(false);
  const res = await fetch('/api/db/free-agents', { headers });
  const data = (await res.json().catch(() => ({}))) as Partial<FreeAgentsCatalogResponse> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo cargar la bolsa de jugadores libres.');
  }
  return {
    listings: Array.isArray(data.listings) ? data.listings : [],
    vacancies: Array.isArray(data.vacancies) ? data.vacancies : [],
    myListing: data.myListing ?? null,
    canViewContact: Boolean(data.canViewContact),
  };
}

export async function saveMyFreeAgentListing(payload: {
  carrera: string;
  facultad: string;
  disciplines: DisciplineId[];
  positions: string[];
  availability: string;
  bio: string;
  esSeleccionadoUfro: boolean;
  contactInfo?: string;
  status?: import('../../types/tournament').FreeAgentStatus;
  active?: boolean;
}): Promise<import('../../types/tournament').FreeAgentListing> {
  const res = await fetch('/api/db/free-agents/me', {
    method: 'PUT',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    listing?: import('../../types/tournament').FreeAgentListing;
    error?: string;
  };
  if (!res.ok || !data.listing) {
    throw new Error(data.error || 'No se pudo guardar tu ficha de jugador libre.');
  }
  return data.listing;
}

export async function deleteMyFreeAgentListing(): Promise<void> {
  const res = await fetch('/api/db/free-agents/me', {
    method: 'DELETE',
    headers: await authHeaders(true),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo retirar tu ficha.');
  }
}

export async function createTeamVacancy(payload: {
  teamId?: string;
  positionsNeeded: string[];
  slotsAvailable: number;
  requirements?: string;
  scheduleNote?: string;
}): Promise<import('../../types/tournament').TeamVacancy> {
  const res = await fetch('/api/db/team-vacancies', {
    method: 'POST',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    vacancy?: import('../../types/tournament').TeamVacancy;
    error?: string;
  };
  if (!res.ok || !data.vacancy) {
    throw new Error(data.error || 'No se pudo publicar la vacante.');
  }
  return data.vacancy;
}

export async function deleteTeamVacancy(vacancyId: string): Promise<void> {
  const res = await fetch(`/api/db/team-vacancies/${encodeURIComponent(vacancyId)}`, {
    method: 'DELETE',
    headers: await authHeaders(true),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo eliminar la vacante.');
  }
}

export async function inviteFreeAgent(
  listingId: string,
  payload: { teamId?: string; message: string }
): Promise<import('../../types/tournament').FreeAgentInvitation> {
  const res = await fetch(`/api/db/free-agents/${encodeURIComponent(listingId)}/invite`, {
    method: 'POST',
    headers: await authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    invitation?: import('../../types/tournament').FreeAgentInvitation;
    error?: string;
  };
  if (!res.ok || !data.invitation) {
    throw new Error(data.error || 'No se pudo enviar la invitación.');
  }
  return data.invitation;
}

export async function fetchFreeAgentInvitations(): Promise<
  import('../../types/tournament').FreeAgentInvitation[]
> {
  const res = await fetch('/api/db/free-agents/invitations', {
    headers: await authHeaders(true),
  });
  const data = (await res.json().catch(() => ({}))) as {
    invitations?: import('../../types/tournament').FreeAgentInvitation[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar las invitaciones.');
  }
  return Array.isArray(data.invitations) ? data.invitations : [];
}

export async function respondFreeAgentInvitation(
  invitationId: string,
  payload: { action: 'accept' | 'decline' | 'cancel'; responseNote?: string }
): Promise<import('../../types/tournament').FreeAgentInvitation> {
  const res = await fetch(
    `/api/db/free-agents/invitations/${encodeURIComponent(invitationId)}`,
    {
      method: 'PATCH',
      headers: await authHeaders(true),
      body: JSON.stringify(payload),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    invitation?: import('../../types/tournament').FreeAgentInvitation;
    error?: string;
  };
  if (!res.ok || !data.invitation) {
    throw new Error(data.error || 'No se pudo actualizar la invitación.');
  }
  return data.invitation;
}

// =========================================================================
// PERSISTENT USER NOTIFICATIONS INBOX
// =========================================================================
export async function fetchUserNotifications(): Promise<{
  notifications: import('../../types/tournament').UserNotificationItem[];
  unreadCount: number;
}> {
  const res = await fetch('/api/db/notifications', {
    headers: await authHeaders(true),
  });
  const data = (await res.json().catch(() => ({}))) as {
    notifications?: import('../../types/tournament').UserNotificationItem[];
    unreadCount?: number;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron cargar las notificaciones.');
  }
  return {
    notifications: Array.isArray(data.notifications) ? data.notifications : [],
    unreadCount: Number(data.unreadCount) || 0,
  };
}

export async function markUserNotificationRead(notificationId: string): Promise<void> {
  const res = await fetch(`/api/db/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'PATCH',
    headers: await authHeaders(true),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'No se pudo marcar la notificación como leída.');
  }
}

export async function markAllUserNotificationsRead(): Promise<void> {
  const res = await fetch('/api/db/notifications/read-all', {
    method: 'POST',
    headers: await authHeaders(true),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'No se pudieron marcar todas como leídas.');
  }
}

