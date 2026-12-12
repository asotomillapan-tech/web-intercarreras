import type {
  NotBotResponse,
  RegulationDocument,
  RegulationScope,
} from '../../types/tournament';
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
