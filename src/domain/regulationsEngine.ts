import type {
  DisciplineId,
  RegulationDocument,
  RegulationRevision,
  RegulationScope,
} from '../types/tournament.ts';

export const REGULATION_SCOPE_OPTIONS: ReadonlyArray<{
  value: RegulationScope;
  label: string;
  shortLabel: string;
}> = [
  { value: 'general', label: 'Bases Generales del Campeonato', shortLabel: 'Generales' },
  { value: 'futbol7', label: 'Reglamento Técnico · Fútbol 7', shortLabel: 'Fútbol 7' },
  { value: 'basquetbol', label: 'Reglamento Técnico · Básquetbol (5x5 y 3x3)', shortLabel: 'Básquetbol' },
  { value: 'voleibol', label: 'Reglamento Técnico · Voleibol', shortLabel: 'Voleibol' },
  { value: 'f7-h-1', label: 'Fútbol 7 Hombres · 1ra División', shortLabel: 'F7 H · 1ra' },
  { value: 'f7-h-2', label: 'Fútbol 7 Hombres · 2da División', shortLabel: 'F7 H · 2da' },
  { value: 'f7-h-3', label: 'Fútbol 7 Hombres · 3ra División', shortLabel: 'F7 H · 3ra' },
  { value: 'f7-m', label: 'Fútbol 7 Mujeres', shortLabel: 'F7 Mujeres' },
  { value: 'basquet-h', label: 'Básquetbol Hombres 5x5', shortLabel: 'Básquet 5x5' },
  { value: 'basquet-3x3-m', label: 'Básquetbol Mujeres 3x3', shortLabel: 'Básquet 3x3' },
  { value: 'voley-m', label: 'Voleibol Mujeres', shortLabel: 'Vóley Mujeres' },
  { value: 'voley-h', label: 'Voleibol Hombres', shortLabel: 'Vóley Hombres' },
];

export const VALID_REGULATION_SCOPES = new Set<string>(
  REGULATION_SCOPE_OPTIONS.map((o) => o.value)
);

export function isValidRegulationScope(value: unknown): value is RegulationScope {
  return typeof value === 'string' && VALID_REGULATION_SCOPES.has(value);
}

export function getRegulationScopeLabel(scope: RegulationScope): string {
  return REGULATION_SCOPE_OPTIONS.find((o) => o.value === scope)?.label ?? 'Bases Generales';
}

export function getRegulationScopeShortLabel(scope: RegulationScope): string {
  return REGULATION_SCOPE_OPTIONS.find((o) => o.value === scope)?.shortLabel ?? 'Generales';
}

export interface ParsedRegulationSection {
  id: string;
  level: 2 | 3;
  heading: string;
  bodyLines: string[];
  rawText: string;
}

function slugifyHeading(input: string, index: number): string {
  const base = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base ? `${base}-${index + 1}` : `seccion-${index + 1}`;
}

/**
 * Splits structured regulation text (with `##` chapter and `###` article headings)
 * into navigable, searchable sections for the reader and NotBot citations.
 */
export function parseRegulationSections(content: string): ParsedRegulationSection[] {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const sections: ParsedRegulationSection[] = [];

  let currentHeading = 'Disposiciones Iniciales';
  let currentLevel: 2 | 3 = 2;
  let currentBody: string[] = [];

  const flush = () => {
    const trimmedBody = currentBody.join('\n').trim();
    if (!trimmedBody && sections.length === 0 && currentHeading === 'Disposiciones Iniciales') {
      return;
    }
    const idx = sections.length;
    sections.push({
      id: slugifyHeading(currentHeading, idx),
      level: currentLevel,
      heading: currentHeading,
      bodyLines: currentBody,
      rawText: `${currentHeading}\n${trimmedBody}`.trim(),
    });
  };

  for (const line of lines) {
    const h3 = /^###\s+(.+)$/.exec(line.trim());
    const h2 = /^##\s+(.+)$/.exec(line.trim());
    if (h2 || h3) {
      flush();
      currentLevel = h3 ? 3 : 2;
      currentHeading = (h3 ? h3[1] : h2![1]).trim();
      currentBody = [];
    } else {
      currentBody.push(line);
    }
  }
  flush();

  return sections;
}

export function normalizeRegulationSearch(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function sanitizeRegulationPdfUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  return trimmed.slice(0, 1000);
}

export function validateRegulationPayload(raw: unknown):
  | {
      ok: true;
      data: {
        temporada: string;
        title: string;
        scope: RegulationScope;
        version: string;
        summary: string;
        content: string;
        published: boolean;
        pdfUrl?: string;
        changeNote?: string;
      };
    }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Datos de reglamento inválidos.' };
  }
  const obj = raw as Record<string, unknown>;
  const temporada = String(obj.temporada ?? '').trim();
  const yearNum = Number(temporada);
  if (!/^20\d{2}$/.test(temporada) || !Number.isInteger(yearNum) || yearNum < 2024 || yearNum > 2035) {
    return { ok: false, error: 'Temporada inválida para el reglamento.' };
  }
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 160) : '';
  if (title.length < 4) {
    return { ok: false, error: 'El título de las bases debe tener al menos 4 caracteres.' };
  }
  const scope = isValidRegulationScope(obj.scope) ? obj.scope : 'general';
  const version =
    typeof obj.version === 'string' && obj.version.trim()
      ? obj.version.trim().slice(0, 32)
      : 'v1.0';
  const summary =
    typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 420) : '';
  const content =
    typeof obj.content === 'string' ? obj.content.trim().slice(0, 80_000) : '';
  if (content.length < 20) {
    return { ok: false, error: 'El contenido del reglamento debe tener al menos 20 caracteres.' };
  }
  const published = typeof obj.published === 'boolean' ? obj.published : true;

  const rawPdf = typeof obj.pdfUrl === 'string' ? obj.pdfUrl.trim() : '';
  if (rawPdf && !/^https?:\/\//i.test(rawPdf)) {
    return { ok: false, error: 'El enlace del documento PDF debe comenzar con https:// o http://.' };
  }

  const changeNote =
    typeof obj.changeNote === 'string' && obj.changeNote.trim()
      ? obj.changeNote.trim().slice(0, 260)
      : undefined;

  return {
    ok: true,
    data: {
      temporada,
      title,
      scope,
      version,
      summary,
      content,
      published,
      pdfUrl: sanitizeRegulationPdfUrl(rawPdf),
      changeNote,
    },
  };
}

export interface RegulationSectionDiffItem {
  heading: string;
  status: 'added' | 'removed' | 'modified' | 'unchanged';
  beforeText: string;
  afterText: string;
}

/**
 * Computes a clean section-by-section comparison between two regulation versions
 * so delegates and captains can immediately see added, modified, or removed articles.
 */
export function computeRegulationSectionDiff(
  previousContent: string,
  currentContent: string
): RegulationSectionDiffItem[] {
  const prevSections = parseRegulationSections(previousContent);
  const nextSections = parseRegulationSections(currentContent);

  const prevByKey = new Map<string, ParsedRegulationSection>();
  for (const s of prevSections) {
    prevByKey.set(normalizeRegulationSearch(s.heading), s);
  }
  const nextByKey = new Map<string, ParsedRegulationSection>();
  for (const s of nextSections) {
    nextByKey.set(normalizeRegulationSearch(s.heading), s);
  }

  const items: RegulationSectionDiffItem[] = [];
  const seenKeys = new Set<string>();

  for (const nextSec of nextSections) {
    const key = normalizeRegulationSearch(nextSec.heading);
    seenKeys.add(key);
    const prevSec = prevByKey.get(key);
    const afterBody = nextSec.bodyLines.join('\n').trim();
    if (!prevSec) {
      items.push({
        heading: nextSec.heading,
        status: 'added',
        beforeText: '',
        afterText: afterBody,
      });
    } else {
      const beforeBody = prevSec.bodyLines.join('\n').trim();
      items.push({
        heading: nextSec.heading,
        status: beforeBody === afterBody ? 'unchanged' : 'modified',
        beforeText: beforeBody,
        afterText: afterBody,
      });
    }
  }

  for (const prevSec of prevSections) {
    const key = normalizeRegulationSearch(prevSec.heading);
    if (!seenKeys.has(key)) {
      items.push({
        heading: prevSec.heading,
        status: 'removed',
        beforeText: prevSec.bodyLines.join('\n').trim(),
        afterText: '',
      });
    }
  }

  return items;
}

/**
 * Appends the previous version of a regulation to its revision history when its content
 * or version label changes, capping stored history at 12 snapshots.
 */
export function appendRegulationRevision(
  existing: RegulationDocument | null,
  nextContent: string,
  nextVersion: string
): RegulationRevision[] {
  const prevHistory = Array.isArray(existing?.revisions) ? existing.revisions : [];
  if (!existing) return [];
  const changed =
    existing.content.trim() !== nextContent.trim() ||
    existing.version.trim() !== nextVersion.trim();
  if (!changed) return prevHistory.slice(0, 12);

  const snapshot: RegulationRevision = {
    version: existing.version || 'v1.0',
    summary: existing.summary || '',
    content: existing.content,
    updatedAt: existing.updatedAt || existing.createdAt,
    updatedBy: existing.authorName || 'Organización UFRO',
    changeNote: existing.changeNote,
  };
  return [snapshot, ...prevHistory].slice(0, 12);
}

/**
 * Selects the most relevant sections from published regulations to fit comfortably
 * inside NotBot's prompt context while keeping full fidelity to the official articles.
 */
export function buildRegulationContextForNotBot(
  documents: readonly RegulationDocument[],
  query: string,
  preferredScope?: RegulationScope | 'ALL',
  maxChars = 42_000
): { contextText: string; includedDocs: RegulationDocument[] } {
  const publishedDocs = documents.filter((d) => d.published);
  if (publishedDocs.length === 0) {
    return { contextText: '', includedDocs: [] };
  }

  const scopeMatches = (doc: RegulationDocument): boolean => {
    if (!preferredScope || preferredScope === 'ALL') return true;
    if (doc.scope === 'general' || doc.scope === preferredScope) return true;
    // Also include parent sport rules when asking about a specific discipline
    if (
      preferredScope.startsWith('f7-') &&
      doc.scope === 'futbol7'
    ) {
      return true;
    }
    if (
      preferredScope.startsWith('basquet') &&
      doc.scope === 'basquetbol'
    ) {
      return true;
    }
    if (
      preferredScope.startsWith('voley') &&
      doc.scope === 'voleibol'
    ) {
      return true;
    }
    return false;
  };

  const candidates = publishedDocs.filter(scopeMatches);
  const ordered = candidates.length > 0 ? candidates : publishedDocs;

  const fullLength = ordered.reduce((acc, d) => acc + d.content.length + d.title.length + 120, 0);
  if (fullLength <= maxChars) {
    const contextText = ordered
      .map(
        (doc) =>
          `=== DOCUMENTO: ${doc.title} (Temporada ${doc.temporada} · ${getRegulationScopeLabel(doc.scope)} · ${doc.version}) ===\n${doc.content}`
      )
      .join('\n\n');
    return { contextText, includedDocs: ordered };
  }

  // If total regulations exceed context budget, rank sections by keyword overlap with query
  const tokens = normalizeRegulationSearch(query)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const scoredSections: Array<{
    doc: RegulationDocument;
    section: ParsedRegulationSection;
    score: number;
  }> = [];

  for (const doc of ordered) {
    const sections = parseRegulationSections(doc.content);
    for (const section of sections) {
      const hay = normalizeRegulationSearch(section.rawText);
      let score = doc.scope === preferredScope ? 3 : doc.scope === 'general' ? 1 : 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 2;
      }
      scoredSections.push({ doc, section, score });
    }
  }

  scoredSections.sort((a, b) => b.score - a.score);

  const pickedChunks: string[] = [];
  const docSet = new Set<RegulationDocument>();
  let usedChars = 0;

  for (const item of scoredSections) {
    const chunk = `[${item.doc.title} · ${getRegulationScopeShortLabel(item.doc.scope)} · ${item.section.heading}]\n${item.section.bodyLines.join('\n').trim()}`;
    if (usedChars + chunk.length + 4 > maxChars) continue;
    pickedChunks.push(chunk);
    docSet.add(item.doc);
    usedChars += chunk.length + 4;
  }

  return {
    contextText: pickedChunks.join('\n\n'),
    includedDocs: Array.from(docSet),
  };
}

export function buildDefault2027BasesTemplates(
  temporada = '2027'
): Array<Omit<RegulationDocument, 'id' | 'createdAt' | 'updatedAt'>> {
  return [
    {
      temporada,
      title: `Bases Generales · Campeonato Intercarreras UFRO ${temporada}`,
      scope: 'general',
      version: 'v1.0',
      summary:
        'Marco oficial de participación estudiantil, elegibilidad UFRO, puntualidad y W.O., sanciones disciplinarias, mercado de transferencias y resolución de reclamos.',
      published: true,
      content: `## Capítulo I · Elegibilidad e Inscripciones UFRO
### Artículo 1 · Requisitos de participación
Podrán participar estudiantes regulares de pregrado y postgrado de la Universidad de La Frontera con matrícula vigente en el semestre correspondiente a la Temporada ${temporada}.
- Cada estudiante deberá estar registrado en la plataforma oficial con nombre completo, RUT, matrícula y correo institucional @ufromail.cl.
- Un jugador o jugadora solo podrá representar a un equipo dentro de una misma disciplina durante la temporada, salvo transferencia aprobada en ventana oficial.

### Artículo 2 · Cierre de nóminas y delegados
Cada equipo deberá designar un delegado o capitana titular responsable de las comunicaciones oficiales, la verificación de carnets universitarios en mesa de control y la gestión de transferencias.
- Cualquier alineación de un estudiante no inscrito o con matrícula suspendida se considerará inscripción antirreglamentaria y conllevará la pérdida del encuentro por W.O.

## Capítulo II · Programación, Puntualidad y Walkover (W.O.)
### Artículo 3 · Tiempo de espera reglamentario
Los equipos deberán presentarse en cancha y registrar a sus jugadores en mesa de control antes de la hora programada.
- Se otorgará un tiempo máximo de tolerancia de **10 minutos** desde la hora oficial fijada en el calendario.
- Pasados los 10 minutos sin completar el mínimo reglamentario de jugadores en cancha, el árbitro decretará **Walkover (W.O.)** en contra del equipo infractor.

### Artículo 4 · Marcador por W.O. y reincidencia
- En Fútbol 7 el marcador oficial por W.O. será **3-0** a favor del equipo presente.
- En Básquetbol 5x5 será **20-0** y en Básquetbol 3x3 será **11-0**.
- En Voleibol será **2-0 en sets** (25-0, 25-0).
- La acumulación de **2 W.O. injustificados** en una misma temporada faculta a la Organización para evaluar la marginación del equipo de la competencia.

## Capítulo III · Disciplina, Tarjetas y Comisión de Ética
### Artículo 5 · Acumulación de tarjetas y expulsiones
- La expulsión por **tarjeta roja directa** (o falta descalificante en Básquetbol/Voleibol) implica suspensión automática de al menos **1 fecha**, pudiendo ampliarse según informe arbitral y gravedad de la falta.
- La acumulación de **3 tarjetas amarillas** en distintos partidos conlleva **1 fecha de suspensión automática**.
- Agresiones físicas, insultos discriminatorios o invasión de cancha serán remitidos a la Comisión Disciplinaria Intercarreras UFRO, con sanciones que van desde 3 fechas hasta la expulsión del campeonato.

## Capítulo IV · Transferencias y Reclamos Oficiales
### Artículo 6 · Ventana de transferencias
Las transferencias entre equipos de la misma disciplina solo serán válidas cuando cuenten con la aprobación explícita del delegado de origen, del delegado de destino y la validación dentro de la plataforma oficial antes del cierre de ventana.

### Artículo 7 · Plazo para reclamos formales
Todo reclamo por presunta infracción reglamentaria (suplantación, jugador suspendido o error de planilla) deberá ser presentado por el delegado del equipo mediante la organización dentro de las **24 horas hábiles** posteriores al término del partido, adjuntando antecedentes verificables.`,
    },
    {
      temporada,
      title: `Reglamento Técnico · Fútbol 7 Intercarreras ${temporada}`,
      scope: 'futbol7',
      version: 'v1.0',
      summary:
        'Normativa específica de cancha, duración de tiempos, cambios ilimitados, mínimo de jugadores, criterios de desempate y definición a penales en playoffs.',
      published: true,
      content: `## Capítulo I · Plantel en Cancha y Duración
### Artículo 1 · Jugadores en cancha y mínimo reglamentario
- Cada equipo juega con **7 jugadores** en cancha (1 arquero y 6 jugadores de campo).
- El mínimo reglamentario para iniciar o continuar un partido es de **5 jugadores**. Si un equipo queda con 4 o menos por lesiones o expulsiones, el encuentro se dará por finalizado con derrota reglamentaria.

### Artículo 2 · Duración del partido y sustituciones
- Se disputarán **2 tiempos de 25 minutos** corridos con 5 minutos de entretiempo.
- Los cambios son **ilimitados y con reingreso**, debiendo realizarse exclusivamente por la zona central con autorización del árbitro y con el balón detenido.

## Capítulo II · Reglas Técnicas Específicas
### Artículo 3 · Fuera de juego, laterales y barridas
- **No existe posición de fuera de juego (offside)** en Fútbol 7 Intercarreras.
- Los saques laterales se ejecutan con el pie (balón detenido sobre la línea) y no es válido el gol directo de lateral sin toque previo.
- Queda estrictamente prohibida la barrida con riesgo hacia el rival; su ejecución se sancionará como tiro libre directo y amonestación según criterio arbitral.

## Capítulo III · Puntaje y Criterios de Desempate
### Artículo 4 · Tabla de posiciones y Playoffs
- Victoria: **3 puntos** · Empate: **1 punto** · Derrota: **0 puntos**.
- En caso de igualdad en puntos en fase de grupos, se desempatará por: 1) Diferencia de goles (DG), 2) Goles a favor (GF), 3) Resultado en enfrentamiento directo, 4) Fair Play (menor puntaje disciplinario).
- En llaves de Playoffs, si el encuentro termina empatado al cabo del tiempo reglamentario, se definirá directamente mediante **tanda de 3 penales** por equipo (y luego muerte súbita 1 a 1).`,
    },
  ];
}

export type RegulationScopeOrAll = 'ALL' | RegulationScope;

export function isDisciplineRegulationScope(scope: RegulationScope): scope is DisciplineId {
  return (
    scope !== 'general' &&
    scope !== 'futbol7' &&
    scope !== 'basquetbol' &&
    scope !== 'voleibol'
  );
}
