import { getFirebaseIdToken } from '../firebaseAuth';
import type {
  DisciplineId,
  Match,
  MatchScheduleProposal,
  PickEmEntry,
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
