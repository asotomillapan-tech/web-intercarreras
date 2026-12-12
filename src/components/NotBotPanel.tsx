import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  FileWarning,
  Gavel,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  getRegulationScopeShortLabel,
  REGULATION_SCOPE_OPTIONS,
} from '../domain/regulationsEngine';
import { askNotBot } from '../services/repositories/regulationsRepository';
import type {
  NotBotCitation,
  NotBotResponse,
  RegulationDocument,
  RegulationScope,
} from '../types/tournament';

interface NotBotChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: 'consulta' | 'situacion';
  verdict?: string;
  citedSections?: NotBotCitation[];
  confidence?: NotBotResponse['confidence'];
  needsOfficialConfirmation?: boolean;
  documentsConsulted?: number;
  isError?: boolean;
}

interface NotBotPanelProps {
  temporada: string;
  publishedDocuments: RegulationDocument[];
  activeDocumentScope?: RegulationScope;
  prefillRequest?: { nonce: number; prompt: string; mode: 'consulta' | 'situacion' } | null;
  onJumpToCitation?: (citation: NotBotCitation) => void;
  onCreateClaimFromVerdict?: (payload: {
    verdict: string;
    citedArticle: string;
    description: string;
  }) => void;
}

const CONSULTA_PROMPTS = [
  '¿Cuánto tiempo de espera hay antes de decretar W.O.?',
  '¿Cuántos cambios se permiten en Fútbol 7 y cómo se hacen?',
  '¿Cómo se desempatan los puntos en fase de grupos?',
];

const SITUACION_PROMPTS = [
  'Un equipo llegó 12 minutos tarde y solo tenía 4 jugadores en cancha, ¿qué corresponde?',
  'Un jugador acumuló 3 tarjetas amarillas y jugó igual la fecha siguiente, ¿se puede reclamar?',
  'Empatamos la semifinal de Fútbol 7 al terminar el tiempo, ¿hay alargue o penales?',
];

export function NotBotPanel({
  temporada,
  publishedDocuments,
  activeDocumentScope,
  prefillRequest,
  onJumpToCitation,
  onCreateClaimFromVerdict,
}: NotBotPanelProps) {
  const [mode, setMode] = useState<'consulta' | 'situacion'>('consulta');
  const [scope, setScope] = useState<RegulationScope | 'ALL'>('ALL');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<NotBotChatMessage[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const lastHandledNonceRef = useRef<number | null>(null);
  const msgSeqRef = useRef<number>(0);

  useEffect(() => {
    if (!prefillRequest || !prefillRequest.prompt) return;
    if (lastHandledNonceRef.current === prefillRequest.nonce) return;
    lastHandledNonceRef.current = prefillRequest.nonce;

    setMode(prefillRequest.mode);
    setInput(prefillRequest.prompt);
    if (activeDocumentScope) {
      setScope(activeDocumentScope);
    }
    const timerId = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timerId);
  }, [prefillRequest, activeDocumentScope]);

  useEffect(() => {
    if (messages.length > 0) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, loading]);

  const availableScopes = REGULATION_SCOPE_OPTIONS.filter((opt) =>
    publishedDocuments.some((d) => d.scope === opt.value)
  );
  const hasPublishedBases = publishedDocuments.length > 0;

  const handleSubmit = async (overrideQuestion?: string, overrideMode?: 'consulta' | 'situacion') => {
    const question = (overrideQuestion ?? input).trim();
    const effectiveMode = overrideMode ?? mode;
    if (question.length < 3 || loading) return;

    msgSeqRef.current += 1;
    const userMsg: NotBotChatMessage = {
      id: `u-${Date.now()}-${msgSeqRef.current}`,
      role: 'user',
      text: question,
      mode: effectiveMode,
    };

    const history = messages
      .filter((m) => !m.isError)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideQuestion) {
      setInput('');
    }
    setLoading(true);

    try {
      const reply = await askNotBot({
        question,
        mode: effectiveMode,
        temporada,
        scope,
        history,
      });

      msgSeqRef.current += 1;
      const botMsg: NotBotChatMessage = {
        id: `a-${Date.now()}-${msgSeqRef.current}`,
        role: 'assistant',
        text: reply.answer,
        verdict: reply.verdict,
        citedSections: reply.citedSections,
        confidence: reply.confidence,
        needsOfficialConfirmation: reply.needsOfficialConfirmation,
        documentsConsulted: reply.documentsConsulted,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err: unknown) {
      msgSeqRef.current += 1;
      const errorText =
        err instanceof Error ? err.message : 'No se pudo obtener respuesta de NotBot.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}-${msgSeqRef.current}`,
          role: 'assistant',
          text: errorText,
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = mode === 'situacion' ? SITUACION_PROMPTS : CONSULTA_PROMPTS;

  return (
    <aside
      aria-label="Asistente reglamentario NotBot"
      className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-white/[0.08] space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#707ef9]/15 border border-[#707ef9]/35 flex items-center justify-center shrink-0">
              <Bot className="w-4.5 h-4.5 text-[#c8ceff]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-medium text-white tracking-[-0.015em]">NotBot</h2>
                <span className="text-[11px] text-[#a5b0ff] font-medium">
                  Asistente Reglamentario
                </span>
              </div>
              <p className="text-xs text-zinc-400 truncate">
                Responde y resuelve casos según las bases publicadas ({publishedDocuments.length}{' '}
                {publishedDocuments.length === 1 ? 'documento' : 'documentos'})
              </p>
            </div>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Nueva consulta"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/[0.08] hover:border-white/20 text-[11px] text-zinc-400 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpiar</span>
            </button>
          )}
        </div>

        {/* Mode Switcher + Scope Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#050507] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setMode('consulta')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'consulta'
                  ? 'bg-white text-[#050507]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Consultar bases</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('situacion')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'situacion'
                  ? 'bg-[#707ef9] text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Gavel className="w-3.5 h-3.5" />
              <span>Resolver situación</span>
            </button>
          </div>

          {availableScopes.length > 1 && (
            <select
              aria-label="Filtrar ámbito reglamentario para NotBot"
              value={scope}
              onChange={(e) => setScope(e.target.value as RegulationScope | 'ALL')}
              className="rounded-xl bg-[#050507] border border-white/[0.1] px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#707ef9]"
            >
              <option value="ALL">Todas las bases</option>
              {availableScopes.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {getRegulationScopeShortLabel(opt.value)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Conversation Area */}
      <div className="p-4 sm:p-5 space-y-4 min-h-[300px] max-h-[520px] overflow-y-auto bg-[#07080d]/60">
        {messages.length === 0 ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-zinc-200">
                {mode === 'situacion'
                  ? 'Describe un caso real de cancha o escritorio'
                  : 'Pregunta por cualquier artículo o sección'}
              </p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {mode === 'situacion'
                  ? 'NotBot evalúa tu escenario paso a paso, entrega un criterio basado en el reglamento publicado y cita los artículos exactos.'
                  : 'Consulta sobre W.O., cambios, tarjetas, elegibilidad UFRO, transferencias o criterios de desempate.'}
              </p>
            </div>

            {!hasPublishedBases ? (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-3 text-xs text-zinc-400 leading-relaxed">
                Aún no hay bases publicadas para consultar. En cuanto la Organización UFRO publique
                los reglamentos vigentes, podrás consultar artículos y resolver casos con NotBot.
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                  Ejemplos rápidos
                </p>
                <div className="space-y-1.5">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={loading}
                      onClick={() => void handleSubmit(prompt, mode)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl bg-white/[0.025] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/[0.18] text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-[#707ef9]/20 border border-[#707ef9]/35 px-4 py-3 space-y-1">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#c8ceff]">
                      {msg.mode === 'situacion' ? 'Situación planteada' : 'Consulta'}
                    </p>
                    <p className="text-xs sm:text-sm text-white leading-relaxed whitespace-pre-wrap">
                      {msg.text}
                    </p>
                  </div>
                </div>
              ) : msg.isError ? (
                <div
                  key={msg.id}
                  role="alert"
                  className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-200 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{msg.text}</span>
                </div>
              ) : (
                <div
                  key={msg.id}
                  className="rounded-2xl rounded-tl-sm bg-[#10121b] border border-white/[0.09] px-4 py-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-white/[0.07] pb-2.5">
                    <div className="space-y-0.5">
                      <p className="text-[10px] uppercase tracking-[0.16em] text-[#a5b0ff] flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3" />
                        <span>NotBot · Criterio Reglamentario</span>
                      </p>
                      {msg.verdict && (
                        <p className="text-sm font-medium text-white leading-snug">{msg.verdict}</p>
                      )}
                    </div>
                    {msg.confidence && (
                      <span
                        className={`text-[10px] uppercase tracking-[0.14em] shrink-0 ${
                          msg.confidence === 'alta'
                            ? 'text-emerald-400'
                            : msg.confidence === 'media'
                            ? 'text-[#a5b0ff]'
                            : 'text-amber-300'
                        }`}
                      >
                        Respaldo {msg.confidence}
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap">
                    {msg.text}
                  </p>

                  {msg.citedSections && msg.citedSections.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-white/[0.07]">
                      <p className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                        Artículos citados
                      </p>
                      <div className="divide-y divide-white/[0.06]">
                        {msg.citedSections.map((cit, idx) => (
                          <button
                            key={`${msg.id}-cit-${idx}`}
                            type="button"
                            onClick={() => onJumpToCitation?.(cit)}
                            className="w-full text-left py-2 hover:bg-white/[0.03] transition-colors cursor-pointer rounded-lg px-2 -mx-2"
                          >
                            <p className="text-xs font-medium text-[#c8ceff]">
                              {cit.sectionHeading}
                              {cit.documentTitle ? (
                                <span className="text-zinc-500 font-normal">
                                  {' '}
                                  · {cit.documentTitle}
                                </span>
                              ) : null}
                            </p>
                            {cit.quote && (
                              <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2">
                                “{cit.quote}”
                              </p>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.needsOfficialConfirmation && (
                    <p className="text-[11px] text-amber-200/90 border-t border-white/[0.07] pt-2.5 leading-relaxed">
                      Nota: Para casos no contemplados expresamente en las bases publicadas, la
                      decisión final corresponde a la Organización o Comisión Disciplinaria UFRO.
                    </p>
                  )}

                  {onCreateClaimFromVerdict && (
                    <div className="pt-2 border-t border-white/[0.07] flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const firstCitation = msg.citedSections?.[0];
                          const citedArticle = firstCitation
                            ? `${firstCitation.sectionHeading}${
                                firstCitation.documentTitle
                                  ? ` (${firstCitation.documentTitle})`
                                  : ''
                              }`
                            : '';
                          const msgIndex = messages.findIndex((m) => m.id === msg.id);
                          const prevUserMsg =
                            msgIndex > 0 && messages[msgIndex - 1]?.role === 'user'
                              ? messages[msgIndex - 1].text
                              : '';
                          onCreateClaimFromVerdict({
                            verdict: msg.verdict || 'Criterio NotBot',
                            citedArticle,
                            description: prevUserMsg || msg.text,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-[#707ef9]/20 border border-white/[0.1] hover:border-[#707ef9]/45 text-[11px] font-medium text-zinc-200 hover:text-white transition-colors cursor-pointer"
                      >
                        <FileWarning className="w-3 h-3 text-[#a5b0ff]" />
                        <span>Ingresar reclamo formal con este criterio</span>
                      </button>
                    </div>
                  )}
                </div>
              )
            )}

            {loading && (
              <div className="rounded-2xl bg-[#10121b] border border-white/[0.08] px-4 py-3.5 flex items-center gap-2.5 text-xs text-zinc-300">
                <Loader2 className="w-4 h-4 text-[#a5b0ff] animate-spin shrink-0" />
                <span>NotBot está revisando los artículos vigentes...</span>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
        className="p-4 border-t border-white/[0.08] bg-[#0b0c12] space-y-2.5"
      >
        <div className="relative">
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder={
              mode === 'situacion'
                ? 'Describe la situación ocurrida en el partido o inscripción...'
                : 'Pregunta a NotBot por una regla, artículo o sanción...'
            }
            maxLength={1200}
            className="w-full rounded-xl bg-[#050507] border border-white/[0.12] focus:border-[#707ef9] px-3.5 py-2.5 pr-12 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none resize-none"
          />
          <button
            type="submit"
            disabled={loading || input.trim().length < 3}
            aria-label="Enviar consulta a NotBot"
            className="absolute right-2 bottom-2 inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#707ef9] hover:bg-[#5f6ef5] text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[11px] text-zinc-500 flex items-center justify-between gap-2">
          <span>Basado exclusivamente en los reglamentos oficiales publicados.</span>
          <span className="tabular-nums shrink-0">{input.length}/1200</span>
        </p>
      </form>
    </aside>
  );
}
