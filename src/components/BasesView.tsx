import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  FileUp,
  Gavel,
  GitCompare,
  History,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { isAdminOrModerator } from '../domain/rbacEngine';
import {
  buildDefault2027BasesTemplates,
  computeRegulationSectionDiff,
  getRegulationScopeLabel,
  getRegulationScopeShortLabel,
  normalizeRegulationSearch,
  parseRegulationSections,
  REGULATION_SCOPE_OPTIONS,
} from '../domain/regulationsEngine';
import {
  deleteRegulationDocument,
  extractRegulationFromPdf,
  fetchRegulations,
  saveRegulationDocument,
} from '../services/repositories/regulationsRepository';
import type {
  AppUserProfile,
  Match,
  NotBotCitation,
  RegulationDocument,
  RegulationScope,
  Team,
} from '../types/tournament';
import { ClaimsPanel, type ClaimPrefillPayload } from './ClaimsPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { RevealSection, SectionKicker } from './MotionPrimitives';
import { NotBotPanel } from './NotBotPanel';

interface BasesViewProps {
  activeSeason: string;
  availableSeasons: string[];
  currentUser: AppUserProfile | null;
  matches?: Match[];
  teams?: Team[];
  onOpenAuth?: () => void;
}

/**
 * Safely renders inline **bold** emphasis without raw HTML injection.
 */
function renderInlineBold(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderSectionBody(lines: string[]): ReactNode {
  const blocks: ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (keyPrefix: string) => {
    if (bulletBuffer.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyPrefix}`} className="space-y-2 pl-4 list-disc marker:text-[#707ef9]">
        {bulletBuffer.map((item, i) => (
          <li key={i} className="text-sm text-zinc-300 leading-relaxed">
            {renderInlineBold(item)}
          </li>
        ))}
      </ul>
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushBullets(String(idx));
      return;
    }
    if (/^[-•]\s+/.test(trimmed)) {
      bulletBuffer.push(trimmed.replace(/^[-•]\s+/, ''));
      return;
    }
    flushBullets(String(idx));
    blocks.push(
      <p key={`p-${idx}`} className="text-sm text-zinc-300 leading-relaxed">
        {renderInlineBold(trimmed)}
      </p>
    );
  });
  flushBullets('end');

  return <div className="space-y-3">{blocks}</div>;
}

function createDraftId(scope: RegulationScope, temporada: string): string {
  const randomSuffix = Math.random().toString(36).slice(2, 7);
  return `reg-${temporada}-${scope}-${randomSuffix}`;
}

export function BasesView({
  activeSeason,
  availableSeasons,
  currentUser,
  matches = [],
  teams = [],
  onOpenAuth,
}: BasesViewProps) {
  const canManage = isAdminOrModerator(currentUser);
  const [documents, setDocuments] = useState<RegulationDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'bases' | 'reclamos'>('bases');
  const [seasonFilter, setSeasonFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [highlightedSectionId, setHighlightedSectionId] = useState<string | null>(null);

  // Version history / diff viewer state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareTargetKey, setCompareTargetKey] = useState<string>('rev-0');

  // Admin publisher/editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftTemporada, setDraftTemporada] = useState(activeSeason || '2027');
  const [draftScope, setDraftScope] = useState<RegulationScope>('general');
  const [draftVersion, setDraftVersion] = useState('v1.0');
  const [draftChangeNote, setDraftChangeNote] = useState('');
  const [draftSummary, setDraftSummary] = useState('');
  const [draftPdfUrl, setDraftPdfUrl] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftPublished, setDraftPublished] = useState(true);
  const [importingPdf, setImportingPdf] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);
  const [seedingTemplates, setSeedingTemplates] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<RegulationDocument | null>(null);
  const [editorFeedback, setEditorFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // NotBot prefill handoff from article buttons
  const [notBotPrefill, setNotBotPrefill] = useState<{
    nonce: number;
    prompt: string;
    mode: 'consulta' | 'situacion';
  } | null>(null);

  // Formal claim prefill handoff from NotBot rulings
  const [claimPrefill, setClaimPrefill] = useState<ClaimPrefillPayload | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fetchSeqRef = useRef<number>(0);
  const scrollTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current !== null) {
        window.clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  const refreshDocuments = async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchRegulations({ includeDrafts: canManage });
      if (seq !== fetchSeqRef.current) return;
      setDocuments(list);
    } catch (err: unknown) {
      if (seq !== fetchSeqRef.current) return;
      setLoadError(
        err instanceof Error ? err.message : 'No se pudieron cargar las bases del campeonato.'
      );
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    void refreshDocuments();
  }, [canManage]);

  const seasonTabs = useMemo(() => {
    const set = new Set<string>([activeSeason, ...availableSeasons]);
    for (const doc of documents) set.add(doc.temporada);
    return Array.from(set)
      .filter((s) => /^20\d{2}$/.test(s))
      .sort((a, b) => Number(b) - Number(a));
  }, [activeSeason, availableSeasons, documents]);

  const filteredDocuments = useMemo(() => {
    const normQuery = normalizeRegulationSearch(searchQuery);
    return documents.filter((doc) => {
      if (seasonFilter !== 'ALL' && doc.temporada !== seasonFilter) return false;
      if (!normQuery) return true;
      const haystack = normalizeRegulationSearch(
        `${doc.title} ${doc.summary} ${doc.content} ${getRegulationScopeLabel(doc.scope)}`
      );
      return haystack.includes(normQuery);
    });
  }, [documents, seasonFilter, searchQuery]);

  const activeDoc = useMemo(() => {
    if (filteredDocuments.length === 0) return null;
    return filteredDocuments.find((d) => d.id === selectedDocId) ?? filteredDocuments[0];
  }, [filteredDocuments, selectedDocId]);

  const publishedDocuments = useMemo(
    () => documents.filter((d) => d.published),
    [documents]
  );

  const parsedSections = useMemo(
    () => (activeDoc ? parseRegulationSections(activeDoc.content) : []),
    [activeDoc]
  );

  const matchingSections = useMemo(() => {
    const normQuery = normalizeRegulationSearch(searchQuery);
    if (!normQuery) return parsedSections;
    const matched = parsedSections.filter((s) =>
      normalizeRegulationSearch(s.rawText).includes(normQuery)
    );
    return matched.length > 0 ? matched : parsedSections;
  }, [parsedSections, searchQuery]);

  const comparisonOptions = useMemo(() => {
    if (!activeDoc) return [];
    const options: Array<{
      key: string;
      label: string;
      updatedAt?: string;
      changeNote?: string;
      content: string;
    }> = [];
    const revs = Array.isArray(activeDoc.revisions) ? activeDoc.revisions : [];
    revs.forEach((rev, idx) => {
      options.push({
        key: `rev-${idx}`,
        label: `${rev.version} (${new Date(rev.updatedAt).toLocaleDateString('es-CL')})`,
        updatedAt: rev.updatedAt,
        changeNote: rev.changeNote,
        content: rev.content,
      });
    });
    const otherSeasonDocs = documents.filter(
      (d) =>
        d.id !== activeDoc.id &&
        d.scope === activeDoc.scope &&
        d.temporada !== activeDoc.temporada
    );
    for (const od of otherSeasonDocs) {
      options.push({
        key: `doc-${od.id}`,
        label: `Temporada ${od.temporada} · ${od.version}`,
        updatedAt: od.updatedAt,
        changeNote: od.summary,
        content: od.content,
      });
    }
    return options;
  }, [activeDoc, documents]);

  const activeComparison = useMemo(() => {
    if (!activeDoc || comparisonOptions.length === 0) return null;
    const picked =
      comparisonOptions.find((o) => o.key === compareTargetKey) ?? comparisonOptions[0];
    const diffItems = computeRegulationSectionDiff(picked.content, activeDoc.content);
    const counts = {
      added: diffItems.filter((i) => i.status === 'added').length,
      modified: diffItems.filter((i) => i.status === 'modified').length,
      removed: diffItems.filter((i) => i.status === 'removed').length,
    };
    return { picked, diffItems, counts };
  }, [activeDoc, comparisonOptions, compareTargetKey]);

  const openNewDocEditor = () => {
    setEditorFeedback(null);
    setEditingId(null);
    setDraftTitle('');
    setDraftTemporada(activeSeason || '2027');
    setDraftScope('general');
    setDraftVersion('v1.0');
    setDraftChangeNote('');
    setDraftSummary('');
    setDraftPdfUrl('');
    setDraftContent(
      '## Capítulo I · Disposiciones Generales\n### Artículo 1 · Objetivo\nRedacta aquí los artículos oficiales del reglamento.\n- Punto 1\n- Punto 2'
    );
    setDraftPublished(true);
    setEditorOpen(true);
  };

  const openEditDocEditor = (doc: RegulationDocument) => {
    setEditorFeedback(null);
    setEditingId(doc.id);
    setDraftTitle(doc.title);
    setDraftTemporada(doc.temporada);
    setDraftScope(doc.scope);
    const vMatch = /^v(\d+)\.(\d+)$/i.exec(doc.version.trim());
    setDraftVersion(vMatch ? `v${vMatch[1]}.${Number(vMatch[2]) + 1}` : doc.version);
    setDraftChangeNote('');
    setDraftSummary(doc.summary);
    setDraftPdfUrl(doc.pdfUrl ?? '');
    setDraftContent(doc.content);
    setDraftPublished(doc.published);
    setEditorOpen(true);
  };

  const handleImportDocumentFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditorFeedback(null);
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    try {
      if (isPdf) {
        setImportingPdf(true);
        const extracted = await extractRegulationFromPdf(file);
        if (extracted.markdownContent) {
          setDraftContent(extracted.markdownContent);
        }
        if (!draftTitle.trim()) {
          setDraftTitle(
            extracted.suggestedTitle || file.name.replace(/\.pdf$/i, '').slice(0, 140)
          );
        }
        if (!draftSummary.trim() && extracted.suggestedSummary) {
          setDraftSummary(extracted.suggestedSummary);
        }
        setEditorFeedback({
          type: 'ok',
          text: `PDF "${file.name}" procesado y estructurado por capítulos y artículos. Revisa el contenido y presiona Guardar.`,
        });
      } else {
        const text = await file.text();
        if (text.trim()) {
          setDraftContent(text.trim().slice(0, 80_000));
          if (!draftTitle.trim()) {
            setDraftTitle(file.name.replace(/\.(txt|md)$/i, '').slice(0, 140));
          }
          setEditorFeedback({
            type: 'ok',
            text: `Archivo "${file.name}" importado al editor. Revisa el formato y presiona Guardar.`,
          });
        }
      }
    } catch (err: unknown) {
      setEditorFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo leer el archivo seleccionado. Usa un archivo .pdf, .txt o .md.',
      });
    } finally {
      setImportingPdf(false);
      e.target.value = '';
    }
  };

  const handleSaveDoc = async () => {
    setEditorFeedback(null);
    setSavingDoc(true);
    try {
      const id = editingId || createDraftId(draftScope, draftTemporada || activeSeason || '2027');
      const saved = await saveRegulationDocument({
        id,
        temporada: draftTemporada || activeSeason || '2027',
        title: draftTitle,
        scope: draftScope,
        version: draftVersion,
        summary: draftSummary,
        content: draftContent,
        published: draftPublished,
        pdfUrl: draftPdfUrl.trim() || undefined,
        changeNote: draftChangeNote.trim() || undefined,
      });
      setDocuments((prev) => {
        const exists = prev.some((d) => d.id === saved.id);
        return exists ? prev.map((d) => (d.id === saved.id ? saved : d)) : [saved, ...prev];
      });
      setSelectedDocId(saved.id);
      setEditorOpen(false);
      setEditorFeedback({
        type: 'ok',
        text: saved.published
          ? 'Bases guardadas y publicadas. NotBot ya utiliza esta versión para responder consultas.'
          : 'Borrador guardado (visible solo para administración).',
      });
    } catch (err: unknown) {
      setEditorFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar el reglamento.',
      });
    } finally {
      setSavingDoc(false);
    }
  };

  const handlePublishDefaultTemplates = async () => {
    setEditorFeedback(null);
    setSeedingTemplates(true);
    try {
      const targetSeason = activeSeason || '2027';
      const templates = buildDefault2027BasesTemplates(targetSeason);
      const created: RegulationDocument[] = [];
      for (const tpl of templates) {
        const id = `reg-${targetSeason}-${tpl.scope}`;
        const saved = await saveRegulationDocument({
          id,
          ...tpl,
        });
        created.push(saved);
      }
      await refreshDocuments();
      if (created[0]) {
        setSelectedDocId(created[0].id);
      }
      setEditorFeedback({
        type: 'ok',
        text: `Se publicaron ${created.length} documentos base para la Temporada ${targetSeason}. Puedes editarlos en cualquier momento.`,
      });
    } catch (err: unknown) {
      setEditorFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudieron publicar las bases predeterminadas.',
      });
    } finally {
      setSeedingTemplates(false);
    }
  };

  const handleConfirmDeleteDoc = async () => {
    const doc = pendingDeleteDoc;
    if (!doc) return;
    setEditorFeedback(null);
    setDeletingDocId(doc.id);
    try {
      await deleteRegulationDocument(doc.id);
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      if (selectedDocId === doc.id) {
        setSelectedDocId(null);
      }
      setHighlightedSectionId(null);
      setPendingDeleteDoc(null);
      setEditorFeedback({
        type: 'ok',
        text: `Reglamento "${doc.title}" eliminado correctamente.`,
      });
    } catch (err: unknown) {
      setEditorFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo eliminar el reglamento.',
      });
    } finally {
      setDeletingDocId(null);
    }
  };

  const handleJumpToCitation = (citation: NotBotCitation) => {
    const normTitle = normalizeRegulationSearch(citation.documentTitle);
    const normHeading = normalizeRegulationSearch(citation.sectionHeading);

    const matchedDoc =
      documents.find(
        (d) =>
          normTitle &&
          (normalizeRegulationSearch(d.title).includes(normTitle) ||
            normTitle.includes(normalizeRegulationSearch(d.title)))
      ) ??
      documents.find((d) =>
        parseRegulationSections(d.content).some((s) =>
          normalizeRegulationSearch(s.heading).includes(normHeading)
        )
      );

    if (matchedDoc) {
      setSeasonFilter('ALL');
      setSearchQuery('');
      setSelectedDocId(matchedDoc.id);
      const sec = parseRegulationSections(matchedDoc.content).find(
        (s) =>
          normHeading &&
          (normalizeRegulationSearch(s.heading).includes(normHeading) ||
            normHeading.includes(normalizeRegulationSearch(s.heading)))
      );
      if (sec) {
        setHighlightedSectionId(sec.id);
        if (scrollTimeoutRef.current !== null) {
          window.clearTimeout(scrollTimeoutRef.current);
        }
        scrollTimeoutRef.current = window.setTimeout(() => {
          document.getElementById(`base-sec-${sec.id}`)?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
          scrollTimeoutRef.current = null;
        }, 120);
      }
    }
  };

  const inputCls =
    'w-full rounded-xl bg-[#050507] border border-white/[0.12] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]';

  return (
    <div className="bg-[#050507] text-zinc-100 min-h-[82vh]">
      {/* Editorial Obsidian Header */}
      <div className="border-b border-white/[0.08]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3">
              <SectionKicker index="01" label="Normativa Oficial · Universidad de La Frontera" />
              <h1 className="text-4xl sm:text-5xl font-medium tracking-[-0.035em] text-white text-balance">
                Bases y{' '}
                <span className="font-editorial italic font-normal text-[#c8ceff]">
                  reglamentos
                </span>
              </h1>
              <p className="text-sm sm:text-base text-zinc-400 max-w-2xl leading-relaxed">
                Lee las bases vigentes por disciplina o consulta a <strong className="text-zinc-200 font-medium">NotBot</strong> para ubicar artículos exactos y resolver situaciones de partido según el reglamento oficial.
              </p>
            </div>

            {canManage && (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {documents.length === 0 && (
                  <button
                    type="button"
                    onClick={() => void handlePublishDefaultTemplates()}
                    disabled={seedingTemplates}
                    className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-full border border-[#707ef9]/40 bg-[#707ef9]/14 hover:bg-[#707ef9]/24 text-xs font-medium text-[#d8ddff] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
                    <span>
                      {seedingTemplates
                        ? 'Publicando...'
                        : `Cargar plantilla Bases ${activeSeason || '2027'}`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={openNewDocEditor}
                  className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Publicar bases</span>
                </button>
              </div>
            )}
          </div>

          {/* View Switcher (Bases & NotBot vs Formal Claims) + Search + Season Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="inline-flex items-center p-1 rounded-full bg-white/[0.04] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setActiveTab('bases')}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'bases'
                    ? 'bg-white text-[#050507]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Bases y NotBot</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reclamos')}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'reclamos'
                    ? 'bg-[#707ef9] text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Gavel className="w-3.5 h-3.5" />
                <span>Reclamos formales</span>
              </button>
            </div>
          </div>

          {activeTab === 'bases' && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
              <div className="relative flex-1 max-w-xl">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por palabra clave (ej. walkover, cambios, tarjetas, penales)..."
                  className="w-full rounded-full bg-[#0b0c12] border border-white/[0.1] pl-10 pr-9 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSeasonFilter('ALL')}
                  className={`px-3.5 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
                    seasonFilter === 'ALL'
                      ? 'bg-white text-[#050507] border-white'
                      : 'bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-white'
                  }`}
                >
                  Todas las temporadas
                </button>
                {seasonTabs.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSeasonFilter(yr)}
                    className={`px-3.5 py-2 rounded-full text-xs font-medium tabular-nums transition-colors cursor-pointer border ${
                      seasonFilter === yr
                        ? 'bg-[#707ef9] text-white border-[#707ef9]'
                        : 'bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-white'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <RevealSection className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {editorFeedback && (
          <div
            role="status"
            className={`px-4 py-3 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
              editorFeedback.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-red-500/10 border-red-500/30 text-red-200'
            }`}
          >
            <span className="flex items-center gap-2">
              {editorFeedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{editorFeedback.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setEditorFeedback(null)}
              className="text-zinc-300 hover:text-white cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Admin Publisher / Editor Panel */}
        {canManage && editorOpen && (
          <div className="rounded-2xl border border-[#707ef9]/35 bg-[#0e1019] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#a5b0ff]">
                  Editor Oficial de Bases
                </p>
                <h2 className="text-xl font-medium text-white mt-0.5">
                  {editingId ? 'Editar documento reglamentario' : 'Publicar nuevas bases'}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                  onChange={(e) => void handleImportDocumentFile(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={importingPdf}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#707ef9]/40 bg-[#707ef9]/12 hover:bg-[#707ef9]/22 text-xs text-[#e0e4ff] cursor-pointer disabled:opacity-55"
                >
                  {importingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#a5b0ff]" />
                  ) : (
                    <FileUp className="w-3.5 h-3.5 text-[#a5b0ff]" />
                  )}
                  <span>{importingPdf ? 'Extrayendo PDF...' : 'Importar PDF / .txt / .md'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  aria-label="Cerrar editor de bases"
                  className="p-2 rounded-full border border-white/[0.1] text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-6 space-y-1.5">
                <label htmlFor="reg-title" className="block text-xs text-zinc-400">
                  Título del documento
                </label>
                <input
                  id="reg-title"
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Ej: Bases Generales · Intercarreras UFRO 2027"
                  className={inputCls}
                />
              </div>

              <div className="md:col-span-3 space-y-1.5">
                <label htmlFor="reg-scope" className="block text-xs text-zinc-400">
                  Ámbito / Disciplina
                </label>
                <select
                  id="reg-scope"
                  value={draftScope}
                  onChange={(e) => setDraftScope(e.target.value as RegulationScope)}
                  className={inputCls}
                >
                  {REGULATION_SCOPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label htmlFor="reg-season" className="block text-xs text-zinc-400">
                  Temporada
                </label>
                <input
                  id="reg-season"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={draftTemporada}
                  onChange={(e) =>
                    setDraftTemporada(e.target.value.replace(/[^\d]/g, '').slice(0, 4))
                  }
                  className={`${inputCls} tabular-nums`}
                />
              </div>

              <div className="md:col-span-1 space-y-1.5">
                <label htmlFor="reg-version" className="block text-xs text-zinc-400">
                  Versión
                </label>
                <input
                  id="reg-version"
                  type="text"
                  value={draftVersion}
                  onChange={(e) => setDraftVersion(e.target.value)}
                  placeholder="v1.0"
                  className={inputCls}
                />
              </div>

              <div className="md:col-span-7 space-y-1.5">
                <label htmlFor="reg-summary" className="block text-xs text-zinc-400">
                  Resumen breve (visible al inicio del documento)
                </label>
                <input
                  id="reg-summary"
                  type="text"
                  value={draftSummary}
                  onChange={(e) => setDraftSummary(e.target.value)}
                  placeholder="Breve descripción de lo que regula este documento..."
                  className={inputCls}
                />
              </div>

              <div className="md:col-span-5 space-y-1.5">
                <label htmlFor="reg-pdf" className="block text-xs text-zinc-400">
                  Enlace PDF oficial (opcional, Google Drive / Web)
                </label>
                <input
                  id="reg-pdf"
                  type="url"
                  value={draftPdfUrl}
                  onChange={(e) => setDraftPdfUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className={inputCls}
                />
              </div>

              {editingId && (
                <div className="md:col-span-12 space-y-1.5">
                  <label htmlFor="reg-changenote" className="block text-xs text-zinc-400">
                    Nota de cambio para historial de versiones (visible para delegados)
                  </label>
                  <input
                    id="reg-changenote"
                    type="text"
                    value={draftChangeNote}
                    onChange={(e) => setDraftChangeNote(e.target.value)}
                    placeholder="Ej: Se actualiza tiempo de espera a 10 minutos y se aclara desempate en playoffs"
                    className={inputCls}
                  />
                </div>
              )}

              <div className="md:col-span-12 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="reg-content" className="block text-xs text-zinc-400">
                    Contenido estructurado (usa <code className="text-zinc-200">## Capítulo</code>,{' '}
                    <code className="text-zinc-200">### Artículo</code>,{' '}
                    <code className="text-zinc-200">- punto</code> y{' '}
                    <code className="text-zinc-200">**negrita**</code>)
                  </label>
                  <span className="text-[11px] text-zinc-500 tabular-nums">
                    {draftContent.length.toLocaleString('es-CL')} caracteres
                  </span>
                </div>
                <textarea
                  id="reg-content"
                  rows={14}
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  className={`${inputCls} font-mono text-xs leading-relaxed`}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
              <label className="inline-flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draftPublished}
                  onChange={(e) => setDraftPublished(e.target.checked)}
                  className="rounded border-white/20 bg-[#050507] text-[#707ef9] focus:ring-[#707ef9]"
                />
                <span>
                  Publicar inmediatamente (visible para todos y disponible para consultas en NotBot)
                </span>
              </label>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2.5 rounded-full border border-white/[0.14] text-xs text-zinc-300 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveDoc()}
                  disabled={savingDoc}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingDoc ? 'Guardando...' : 'Guardar reglamento'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-xs text-red-200 flex items-center gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {activeTab === 'reclamos' ? (
          <ClaimsPanel
            temporada={seasonFilter === 'ALL' ? activeSeason : seasonFilter}
            currentUser={currentUser}
            matches={matches}
            teams={teams}
            prefill={claimPrefill}
            onOpenAuth={onOpenAuth}
          />
        ) : (
        /* Main Split Layout: Editorial Reader (7 cols) + Sticky NotBot (5 cols) */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          {/* Left: Structured Document Reader */}
          <div className="xl:col-span-7 space-y-6 min-w-0">
            {loading ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-12 flex items-center justify-center gap-3 text-sm text-zinc-400">
                <Loader2 className="w-4 h-4 animate-spin text-[#a5b0ff]" />
                <span>Cargando bases oficiales...</span>
              </div>
            ) : filteredDocuments.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-8 sm:p-10 text-center space-y-4">
                <BookOpen className="w-8 h-8 text-zinc-600 mx-auto" />
                <div className="space-y-1.5">
                  <h2 className="text-lg font-medium text-white">
                    {documents.length === 0
                      ? `Bases ${activeSeason || '2027'} en preparación`
                      : 'Sin coincidencias en las bases'}
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                    {documents.length === 0
                      ? 'La Organización UFRO publicará aquí las bases generales y reglamentos técnicos por disciplina.'
                      : 'Prueba con otro término de búsqueda o cambia el filtro de temporada.'}
                  </p>
                </div>
                {canManage && documents.length === 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => void handlePublishDefaultTemplates()}
                      disabled={seedingTemplates}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {seedingTemplates
                          ? 'Publicando...'
                          : `Publicar plantilla Bases ${activeSeason || '2027'}`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={openNewDocEditor}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/[0.14] text-zinc-200 hover:bg-white/[0.06] text-xs font-medium cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Redactar desde cero</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Document Selector Bar */}
                <div className="flex flex-wrap items-center gap-2">
                  {filteredDocuments.map((doc) => {
                    const isSelected = activeDoc?.id === doc.id;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => {
                          setSelectedDocId(doc.id);
                          setHighlightedSectionId(null);
                        }}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-white/[0.09] border-[#707ef9]/55 text-white'
                            : 'bg-[#0b0c12] border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/[0.18]'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
                        <span className="truncate max-w-[220px]">
                          {getRegulationScopeShortLabel(doc.scope)} · {doc.temporada}
                        </span>
                        {!doc.published && (
                          <span className="text-[10px] uppercase tracking-[0.12em] text-amber-300">
                            Borrador
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Active Document Reading Canvas */}
                {activeDoc && (
                  <article className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] overflow-hidden">
                    <div className="px-5 sm:px-7 py-6 border-b border-white/[0.08] space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                            <span className="text-[#a5b0ff] font-medium">
                              {getRegulationScopeLabel(activeDoc.scope)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">Temporada {activeDoc.temporada}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{activeDoc.version}</span>
                            {!activeDoc.published && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-300 font-medium">
                                  Borrador interno
                                </span>
                              </>
                            )}
                          </div>
                          <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-white text-balance">
                            {activeDoc.title}
                          </h2>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {comparisonOptions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setHistoryOpen((prev) => !prev)}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs transition-colors cursor-pointer ${
                                historyOpen
                                  ? 'bg-[#707ef9]/20 border-[#707ef9]/50 text-[#e0e4ff]'
                                  : 'border-white/[0.14] hover:bg-white/[0.06] text-zinc-200'
                              }`}
                            >
                              <History className="w-3.5 h-3.5 text-[#a5b0ff]" />
                              <span>Cambios ({comparisonOptions.length})</span>
                            </button>
                          )}
                          {activeDoc.pdfUrl && (
                            <a
                              href={activeDoc.pdfUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-white/[0.14] hover:bg-white/[0.06] text-xs text-zinc-200 transition-colors"
                            >
                              <span>Abrir PDF</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditDocEditor(activeDoc)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-white/[0.14] hover:bg-white/[0.06] text-xs text-zinc-200 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                disabled={deletingDocId === activeDoc.id}
                                onClick={() => setPendingDeleteDoc(activeDoc)}
                                aria-label="Eliminar reglamento"
                                className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-red-500/25 text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {activeDoc.changeNote && (
                        <p className="text-xs text-[#c8ceff] bg-[#707ef9]/10 border border-[#707ef9]/25 rounded-xl px-3.5 py-2">
                          <strong className="font-medium text-white">Último cambio ({activeDoc.version}):</strong>{' '}
                          {activeDoc.changeNote}
                        </p>
                      )}

                      {historyOpen && activeComparison && (
                        <div className="rounded-xl border border-[#707ef9]/30 bg-[#08090f] p-4 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-xs font-medium text-white">
                              <GitCompare className="w-4 h-4 text-[#a5b0ff]" />
                              <span>Comparador de versiones</span>
                            </div>
                            <select
                              aria-label="Seleccionar versión anterior para comparar"
                              value={activeComparison.picked.key}
                              onChange={(e) => setCompareTargetKey(e.target.value)}
                              className="rounded-lg bg-[#050507] border border-white/[0.12] px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#707ef9]"
                            >
                              {comparisonOptions.map((opt) => (
                                <option key={opt.key} value={opt.key}>
                                  Comparar vs {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px]">
                            <span className="text-emerald-300">
                              +{activeComparison.counts.added} agregadas
                            </span>
                            <span className="text-amber-300">
                              ~{activeComparison.counts.modified} modificadas
                            </span>
                            <span className="text-red-300">
                              -{activeComparison.counts.removed} eliminadas
                            </span>
                          </div>

                          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                            {activeComparison.diffItems.filter((d) => d.status !== 'unchanged')
                              .length === 0 ? (
                              <p className="text-xs text-zinc-400">
                                No se detectaron diferencias textuales entre estas dos versiones.
                              </p>
                            ) : (
                              activeComparison.diffItems
                                .filter((d) => d.status !== 'unchanged')
                                .map((item, idx) => (
                                  <div
                                    key={`${item.heading}-${idx}`}
                                    className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-xs font-medium text-white">
                                        {item.heading}
                                      </p>
                                      <span
                                        className={`text-[10px] uppercase tracking-[0.14em] font-medium ${
                                          item.status === 'added'
                                            ? 'text-emerald-400'
                                            : item.status === 'removed'
                                            ? 'text-red-400'
                                            : 'text-amber-300'
                                        }`}
                                      >
                                        {item.status === 'added'
                                          ? 'Nuevo'
                                          : item.status === 'removed'
                                          ? 'Eliminado'
                                          : 'Modificado'}
                                      </span>
                                    </div>
                                    {item.beforeText && (
                                      <div className="rounded-lg bg-red-500/[0.07] border border-red-500/20 px-3 py-2 text-[11px] text-red-200/90 whitespace-pre-wrap">
                                        <span className="block text-[10px] uppercase tracking-wider text-red-300 mb-1">
                                          Versión anterior
                                        </span>
                                        {item.beforeText}
                                      </div>
                                    )}
                                    {item.afterText && (
                                      <div className="rounded-lg bg-emerald-500/[0.07] border border-emerald-500/20 px-3 py-2 text-[11px] text-emerald-100 whitespace-pre-wrap">
                                        <span className="block text-[10px] uppercase tracking-wider text-emerald-300 mb-1">
                                          Versión vigente ({activeDoc.version})
                                        </span>
                                        {item.afterText}
                                      </div>
                                    )}
                                  </div>
                                ))
                            )}
                          </div>
                        </div>
                      )}

                      {activeDoc.summary && (
                        <p className="text-sm text-zinc-400 leading-relaxed">{activeDoc.summary}</p>
                      )}

                      {/* Quick Table of Contents */}
                      {parsedSections.length > 1 && (
                        <nav
                          aria-label="Índice de artículos"
                          className="pt-3 border-t border-white/[0.07] space-y-2"
                        >
                          <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                            Índice de secciones ({parsedSections.length})
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                            {parsedSections.map((sec) => (
                              <button
                                key={sec.id}
                                type="button"
                                onClick={() => {
                                  setHighlightedSectionId(sec.id);
                                  document
                                    .getElementById(`base-sec-${sec.id}`)
                                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                }}
                                className={`text-xs text-left transition-colors cursor-pointer ${
                                  highlightedSectionId === sec.id
                                    ? 'text-[#c8ceff] font-medium'
                                    : sec.level === 2
                                    ? 'text-zinc-200 hover:text-white font-medium'
                                    : 'text-zinc-400 hover:text-zinc-200'
                                }`}
                              >
                                {sec.heading}
                              </button>
                            ))}
                          </div>
                        </nav>
                      )}
                    </div>

                    {/* Structured Sections */}
                    <div className="divide-y divide-white/[0.07]">
                      {matchingSections.map((sec) => {
                        const isHighlighted = highlightedSectionId === sec.id;
                        return (
                          <section
                            key={sec.id}
                            id={`base-sec-${sec.id}`}
                            className={`px-5 sm:px-7 py-6 space-y-3 transition-colors ${
                              isHighlighted ? 'bg-[#707ef9]/[0.07]' : ''
                            }`}
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-3">
                              {sec.level === 2 ? (
                                <h3 className="text-lg sm:text-xl font-medium tracking-[-0.02em] text-white">
                                  {sec.heading}
                                </h3>
                              ) : (
                                <h4 className="text-base font-medium text-[#d8ddff]">
                                  {sec.heading}
                                </h4>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setNotBotPrefill({
                                    nonce: Date.now(),
                                    mode: 'consulta',
                                    prompt: `Explícame qué establece "${sec.heading}" de ${activeDoc.title} y dame un ejemplo práctico.`,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-[#c8ceff] transition-colors cursor-pointer shrink-0"
                              >
                                <MessageSquare className="w-3 h-3" />
                                <span>Consultar en NotBot</span>
                              </button>
                            </div>

                            {renderSectionBody(sec.bodyLines)}
                          </section>
                        );
                      })}
                    </div>
                  </article>
                )}
              </>
            )}
          </div>

          {/* Right: Sticky NotBot Regulations AI Panel */}
          <div className="xl:col-span-5 xl:sticky xl:top-24 min-w-0">
            <NotBotPanel
              temporada={seasonFilter === 'ALL' ? activeSeason : seasonFilter}
              publishedDocuments={publishedDocuments}
              activeDocumentScope={activeDoc?.scope}
              prefillRequest={notBotPrefill}
              onJumpToCitation={handleJumpToCitation}
              onCreateClaimFromVerdict={(payload) => {
                setClaimPrefill({
                  nonce: Date.now(),
                  title: payload.verdict.slice(0, 120),
                  citedArticle: payload.citedArticle,
                  notBotVerdict: payload.verdict,
                  description: payload.description,
                });
                setActiveTab('reclamos');
              }}
            />
          </div>
        </div>
        )}
      </RevealSection>

      <ConfirmDialog
        open={Boolean(pendingDeleteDoc)}
        title="Eliminar reglamento oficial"
        description={
          pendingDeleteDoc
            ? `¿Seguro que deseas eliminar "${pendingDeleteDoc.title}"? Esta acción quitará el documento del lector público y de la base de conocimiento de NotBot.`
            : ''
        }
        details={
          pendingDeleteDoc
            ? [
                `Ámbito: ${getRegulationScopeLabel(pendingDeleteDoc.scope)}`,
                `Temporada: ${pendingDeleteDoc.temporada} · ${pendingDeleteDoc.version}`,
              ]
            : []
        }
        confirmLabel="Eliminar reglamento"
        cancelLabel="Cancelar"
        loading={Boolean(deletingDocId)}
        onConfirm={() => void handleConfirmDeleteDoc()}
        onCancel={() => {
          if (!deletingDocId) setPendingDeleteDoc(null);
        }}
      />
    </div>
  );
}
