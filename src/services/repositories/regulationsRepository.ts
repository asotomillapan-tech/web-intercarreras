import type {
  ClaimCategory,
  ClaimStatus,
  DisciplineId,
  NotBotResponse,
  RegulationDocument,
  RegulationScope,
  TournamentClaim,
} from '../../types/tournament';
import { getFirebaseIdToken } from '../firebaseAuth';
import { tursoRequest } from '../tursoApiClient';

export async function fetchRegulations(params?: {
  temporada?: string;
  includeDrafts?: boolean;
}): Promise<RegulationDocument[]> {
  const qs = new URLSearchParams();
  if (params?.temporada) qs.set('temporada', params.temporada);
  if (params?.includeDrafts) qs.set('includeDrafts', '1');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await tursoRequest<{ regulations?: RegulationDocument[] }>(
    `/regulations${suffix}`,
    {
      requiresAuth: Boolean(params?.includeDrafts),
    }
  );
  return Array.isArray(res.regulations) ? res.regulations : [];
}

export async function saveRegulationDocument(doc: {
  id: string;
  temporada: string;
  title: string;
  scope: RegulationScope;
  version: string;
  summary: string;
  content: string;
  published: boolean;
  pdfUrl?: string;
  changeNote?: string;
}): Promise<RegulationDocument> {
  const res = await tursoRequest<{ ok: boolean; regulation: RegulationDocument }>(
    `/regulations/${encodeURIComponent(doc.id)}`,
    {
      method: 'PUT',
      requiresAuth: true,
      body: doc,
    }
  );
  return res.regulation;
}

export async function deleteRegulationDocument(id: string): Promise<void> {
  await tursoRequest(`/regulations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requiresAuth: true,
  });
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF seleccionado.'));
    reader.readAsDataURL(file);
  });
}

export async function extractRegulationFromPdf(file: File): Promise<{
  suggestedTitle: string;
  suggestedSummary: string;
  markdownContent: string;
}> {
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('El PDF supera el tamaño máximo de 8 MB.');
  }
  const token = await getFirebaseIdToken();
  if (!token) {
    throw new Error('Tu sesión de administración expiró. Vuelve a iniciar sesión.');
  }
  const pdfBase64 = await readFileAsBase64(file);
  const res = await fetch('/api/ai/extract-regulation-pdf', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      pdfBase64,
      fileName: file.name,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    suggestedTitle?: string;
    suggestedSummary?: string;
    markdownContent?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Error ${res.status} al extraer el PDF.`);
  }
  return {
    suggestedTitle: data.suggestedTitle || '',
    suggestedSummary: data.suggestedSummary || '',
    markdownContent: data.markdownContent || '',
  };
}

export async function askNotBot(payload: {
  question: string;
  mode: 'consulta' | 'situacion';
  temporada?: string;
  scope?: RegulationScope | 'ALL';
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<NotBotResponse> {
  const res = await fetch('/api/ai/notbot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<NotBotResponse> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Error ${res.status} consultando a NotBot.`);
  }
  return {
    verdict: data.verdict || 'Respuesta reglamentaria',
    answer: data.answer || '',
    citedSections: Array.isArray(data.citedSections) ? data.citedSections : [],
    confidence:
      data.confidence === 'alta' ||
      data.confidence === 'media' ||
      data.confidence === 'insuficiente'
        ? data.confidence
        : 'media',
    needsOfficialConfirmation: Boolean(data.needsOfficialConfirmation),
    documentsConsulted: Number(data.documentsConsulted) || 0,
  };
}

export async function fetchClaims(temporada?: string): Promise<TournamentClaim[]> {
  const qs = temporada ? `?temporada=${encodeURIComponent(temporada)}` : '';
  const res = await tursoRequest<{ claims?: TournamentClaim[] }>(`/claims${qs}`, {
    requiresAuth: true,
  });
  return Array.isArray(res.claims) ? res.claims : [];
}

export async function submitTournamentClaim(payload: {
  temporada: string;
  disciplineId?: DisciplineId | 'general';
  matchId?: string;
  matchLabel?: string;
  teamId?: string;
  teamName?: string;
  category: ClaimCategory;
  title: string;
  description: string;
  citedArticle?: string;
  notBotVerdict?: string;
  withinWindow24h: boolean;
}): Promise<TournamentClaim> {
  const res = await tursoRequest<{ ok: boolean; claim: TournamentClaim }>('/claims', {
    method: 'POST',
    requiresAuth: true,
    body: payload,
  });
  return res.claim;
}

export async function resolveTournamentClaim(
  id: string,
  payload: { status: ClaimStatus; resolutionNote?: string }
): Promise<TournamentClaim> {
  const res = await tursoRequest<{ ok: boolean; claim: TournamentClaim }>(
    `/claims/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      requiresAuth: true,
      body: payload,
    }
  );
  return res.claim;
}
