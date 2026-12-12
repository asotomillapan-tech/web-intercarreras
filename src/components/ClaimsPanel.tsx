import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileWarning,
  Gavel,
  Loader2,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { DISCIPLINES, DISCIPLINE_MAP } from '../data/ufroSeed';
import { isAdminOrModerator, isRefereeChief } from '../domain/rbacEngine';
import {
  fetchClaims,
  resolveTournamentClaim,
  submitTournamentClaim,
} from '../services/repositories/regulationsRepository';
import type {
  AppUserProfile,
  ClaimCategory,
  ClaimStatus,
  DisciplineId,
  Match,
  Team,
  TournamentClaim,
} from '../types/tournament';

export interface ClaimPrefillPayload {
  nonce: number;
  title?: string;
  description?: string;
  citedArticle?: string;
  notBotVerdict?: string;
  category?: ClaimCategory;
}

interface ClaimsPanelProps {
  temporada: string;
  currentUser: AppUserProfile | null;
  matches: Match[];
  teams: Team[];
  prefill?: ClaimPrefillPayload | null;
  onOpenAuth?: () => void;
  compact?: boolean;
}

const CLAIM_CATEGORIES: ReadonlyArray<{ value: ClaimCategory; label: string }> = [
  { value: 'jugador_suspendido', label: 'Alineación de jugador suspendido' },
  { value: 'suplantacion', label: 'Suplantación o jugador no inscrito' },
  { value: 'error_planilla', label: 'Error de planilla o marcador' },
  { value: 'walkover', label: 'Reclamo por Walkover (W.O.)' },
  { value: 'conducta', label: 'Conducta antideportiva / Comisión de Ética' },
  { value: 'otro', label: 'Otra infracción reglamentaria' },
];

const CLAIM_STATUS_META: Record<
  ClaimStatus,
  { label: string; badgeCls: string }
> = {
  pendiente: {
    label: 'Pendiente',
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  en_revision: {
    label: 'En revisión',
    badgeCls: 'bg-[#707ef9]/20 text-[#c8ceff] border-[#707ef9]/40',
  },
  acogido: {
    label: 'Acogido',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  rechazado: {
    label: 'Rechazado',
    badgeCls: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
};

function isMatchWithin24hWindow(match: Match | undefined): boolean {
  if (!match?.fecha) return true;
  const iso = match.fecha.trim();
  let parsedMs = Date.parse(`${iso}T${match.hora || '23:59'}:00`);
  if (!Number.isFinite(parsedMs)) {
    const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(iso);
    if (dmy) {
      parsedMs = Date.parse(
        `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}T${match.hora || '23:59'}:00`
      );
    }
  }
  if (!Number.isFinite(parsedMs)) return true;
  const elapsedHours = (Date.now() - parsedMs) / (1000 * 60 * 60);
  // Allow upcoming/in-progress matches or up to 30h margin (24h hábiles)
  return elapsedHours <= 30;
}

export function ClaimsPanel({
  temporada,
  currentUser,
  matches,
  teams,
  prefill,
  onOpenAuth,
  compact = false,
}: ClaimsPanelProps) {
  const canManage = isAdminOrModerator(currentUser);
  const canSubmit = Boolean(
    currentUser &&
      (canManage ||
        currentUser.role === 'delegado' ||
        currentUser.role === 'arbitro' ||
        isRefereeChief(currentUser))
  );

  const [claims, setClaims] = useState<TournamentClaim[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Submit form state
  const [formOpen, setFormOpen] = useState(false);
  const [category, setCategory] = useState<ClaimCategory>('jugador_suspendido');
  const [disciplineId, setDisciplineId] = useState<DisciplineId | 'general'>('general');
  const [matchId, setMatchId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [citedArticle, setCitedArticle] = useState('');
  const [notBotVerdict, setNotBotVerdict] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Resolution state (admin/mod)
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionDrafts, setResolutionDrafts] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<'ALL' | ClaimStatus>('ALL');

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const recentMatches = useMemo(() => {
    const filtered =
      disciplineId === 'general'
        ? matches
        : matches.filter((m) => m.disciplineId === disciplineId);
    return filtered.slice(0, 60);
  }, [matches, disciplineId]);

  const selectedMatch = useMemo(
    () => matches.find((m) => m.id === matchId),
    [matches, matchId]
  );

  const withinWindow24h = useMemo(
    () => isMatchWithin24hWindow(selectedMatch),
    [selectedMatch]
  );

  useEffect(() => {
    if (!prefill) return;
    setFormOpen(true);
    if (prefill.category) setCategory(prefill.category);
    if (prefill.title) setTitle(prefill.title);
    if (prefill.description) setDescription(prefill.description);
    if (prefill.citedArticle) setCitedArticle(prefill.citedArticle);
    if (prefill.notBotVerdict) setNotBotVerdict(prefill.notBotVerdict);
  }, [prefill]);

  const loadClaims = async () => {
    if (!currentUser) {
      setClaims([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await fetchClaims(temporada);
      setClaims(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los reclamos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClaims();
  }, [currentUser?.uid, temporada]);

  const handleSubmit = async () => {
    setFeedback(null);
    setSubmitting(true);
    try {
      const matchLabel = selectedMatch
        ? `${teamMap.get(selectedMatch.homeTeamId)?.nombre ?? selectedMatch.homeTeamId} vs ${
            teamMap.get(selectedMatch.awayTeamId)?.nombre ?? selectedMatch.awayTeamId
          } (${selectedMatch.fecha})`
        : undefined;
      const delegatedTeam = currentUser?.delegatedTeamId
        ? teamMap.get(currentUser.delegatedTeamId)
        : undefined;

      const created = await submitTournamentClaim({
        temporada,
        disciplineId: selectedMatch?.disciplineId ?? disciplineId,
        matchId: selectedMatch?.id,
        matchLabel,
        teamId: delegatedTeam?.id ?? currentUser?.delegatedTeamId,
        teamName: delegatedTeam?.nombre,
        category,
        title,
        description,
        citedArticle: citedArticle.trim() || undefined,
        notBotVerdict: notBotVerdict.trim() || undefined,
        withinWindow24h,
      });

      setClaims((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      setCitedArticle('');
      setNotBotVerdict('');
      setMatchId('');
      setFormOpen(false);
      setFeedback({
        type: 'ok',
        text: 'Reclamo formal ingresado correctamente. La Comisión Disciplinaria y Mesa Oficial ya pueden revisarlo.',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo enviar el reclamo.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (claimId: string, nextStatus: ClaimStatus) => {
    setResolvingId(claimId);
    setFeedback(null);
    try {
      const updated = await resolveTournamentClaim(claimId, {
        status: nextStatus,
        resolutionNote: resolutionDrafts[claimId] ?? undefined,
      });
      setClaims((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setFeedback({
        type: 'ok',
        text: `Reclamo actualizado a estado "${CLAIM_STATUS_META[nextStatus].label}".`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el reclamo.',
      });
    } finally {
      setResolvingId(null);
    }
  };

  const visibleClaims = useMemo(
    () =>
      statusFilter === 'ALL' ? claims : claims.filter((c) => c.status === statusFilter),
    [claims, statusFilter]
  );

  const inputCls =
    'w-full rounded-xl bg-[#050507] border border-white/[0.12] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]';

  return (
    <div className={compact ? 'space-y-5' : 'space-y-6'}>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#a5b0ff] font-medium">
            <Gavel className="w-4 h-4" />
            <span>Comisión Disciplinaria y Mesa Arbitral · Temporada {temporada}</span>
          </div>
          <h3 className="text-lg font-medium text-white">
            Centro de Reclamos Formales (Plazo 24 h hábiles)
          </h3>
          <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
            Los delegados y árbitros pueden ingresar reclamos por infracciones reglamentarias con
            el artículo citado por NotBot. Administración y Comisión Disciplinaria resuelven cada caso aquí.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!currentUser ? (
            onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
              >
                Iniciar sesión UFRO
              </button>
            )
          ) : canSubmit ? (
            <button
              type="button"
              onClick={() => setFormOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-xs font-medium transition-colors cursor-pointer"
            >
              {formOpen ? <X className="w-3.5 h-3.5" /> : <FileWarning className="w-3.5 h-3.5" />}
              <span>{formOpen ? 'Cerrar formulario' : 'Ingresar reclamo formal'}</span>
            </button>
          ) : (
            <span className="text-xs text-zinc-400 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08]">
              Solo delegados, árbitros u organización pueden ingresar reclamos
            </span>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-red-500/10 border-red-500/30 text-red-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-zinc-300 hover:text-white cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {canSubmit && formOpen && (
        <div className="rounded-2xl border border-[#707ef9]/35 bg-[#0e1019] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#a5b0ff]">
                Nuevo expediente reglamentario
              </p>
              <h4 className="text-base font-medium text-white">Registrar reclamo formal</h4>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border ${
                withinWindow24h
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-200'
              }`}
            >
              <Clock className="w-3 h-3" />
              {withinWindow24h ? 'Dentro de ventana 24 h' : 'Fuera de plazo estándar (revisión excepcional)'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4 space-y-1.5">
              <label htmlFor="claim-cat" className="block text-xs text-zinc-400">
                Tipo de infracción
              </label>
              <select
                id="claim-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ClaimCategory)}
                className={inputCls}
              >
                {CLAIM_CATEGORIES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 space-y-1.5">
              <label htmlFor="claim-disc" className="block text-xs text-zinc-400">
                Disciplina
              </label>
              <select
                id="claim-disc"
                value={disciplineId}
                onChange={(e) => {
                  setDisciplineId(e.target.value as DisciplineId | 'general');
                  setMatchId('');
                }}
                className={inputCls}
              >
                <option value="general">General / Varias</option>
                {DISCIPLINES.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 space-y-1.5">
              <label htmlFor="claim-match" className="block text-xs text-zinc-400">
                Partido vinculado (opcional)
              </label>
              <select
                id="claim-match"
                value={matchId}
                onChange={(e) => setMatchId(e.target.value)}
                className={inputCls}
              >
                <option value="">Sin partido específico</option>
                {recentMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {(teamMap.get(m.homeTeamId)?.sigla ?? m.homeTeamId)} vs{' '}
                    {(teamMap.get(m.awayTeamId)?.sigla ?? m.awayTeamId)} · {m.fecha}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-6 space-y-1.5">
              <label htmlFor="claim-title" className="block text-xs text-zinc-400">
                Asunto del reclamo
              </label>
              <input
                id="claim-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: Alineación de jugador con 3 amarillas acumuladas"
                className={inputCls}
              />
            </div>

            <div className="md:col-span-6 space-y-1.5">
              <label htmlFor="claim-article" className="block text-xs text-zinc-400">
                Artículo citado (autocompletado desde NotBot o manual)
              </label>
              <input
                id="claim-article"
                type="text"
                value={citedArticle}
                onChange={(e) => setCitedArticle(e.target.value)}
                placeholder="Ej: Artículo 5 · Acumulación de tarjetas y expulsiones"
                className={inputCls}
              />
            </div>

            {notBotVerdict && (
              <div className="md:col-span-12 rounded-xl border border-[#707ef9]/30 bg-[#707ef9]/10 px-3.5 py-2.5 text-xs text-[#d8ddff]">
                <strong className="font-medium text-white">Referencia NotBot adjunta:</strong>{' '}
                {notBotVerdict}
              </div>
            )}

            <div className="md:col-span-12 space-y-1.5">
              <label htmlFor="claim-desc" className="block text-xs text-zinc-400">
                Antecedentes verificables (minuto, jugador, dorsal, pruebas o testigos en mesa)
              </label>
              <textarea
                id="claim-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe detalladamente lo ocurrido, el jugador o equipo involucrado y qué solicitas revisar..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-full border border-white/[0.12] text-xs text-zinc-300 hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={submitting || title.trim().length < 5 || description.trim().length < 15}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-xs font-medium cursor-pointer disabled:opacity-45"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>Enviar a Comisión</span>
            </button>
          </div>
        </div>
      )}

      {/* Status filters for officials */}
      {currentUser && claims.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'pendiente', 'en_revision', 'acogido', 'rechazado'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-white text-[#050507] border-white'
                  : 'bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-white'
              }`}
            >
              {st === 'ALL' ? `Todos (${claims.length})` : CLAIM_STATUS_META[st].label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3.5 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!currentUser ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-8 text-center text-xs text-zinc-400">
          Inicia sesión con tu cuenta UFRO para revisar el estado de tus reclamos o ingresar uno nuevo.
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-8 flex items-center justify-center gap-2.5 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#a5b0ff]" />
          <span>Cargando expedientes de reclamos...</span>
        </div>
      ) : visibleClaims.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-8 text-center space-y-2">
          <ShieldAlert className="w-7 h-7 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-200">Sin reclamos registrados en esta vista</p>
          <p className="text-xs text-zinc-400">
            Cuando se ingrese un reclamo formal desde Bases o NotBot, aparecerá aquí con su seguimiento oficial.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleClaims.map((claim) => {
            const stMeta = CLAIM_STATUS_META[claim.status];
            const discLabel =
              claim.disciplineId && claim.disciplineId !== 'general'
                ? DISCIPLINE_MAP[claim.disciplineId]?.nombreCorto ?? claim.disciplineId
                : 'General';
            return (
              <div
                key={claim.id}
                className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                      <span
                        className={`px-2 py-0.5 rounded-full border font-medium ${stMeta.badgeCls}`}
                      >
                        {stMeta.label}
                      </span>
                      <span>{discLabel}</span>
                      <span>·</span>
                      <span>
                        {CLAIM_CATEGORIES.find((c) => c.value === claim.category)?.label ??
                          claim.category}
                      </span>
                      {!claim.withinWindow24h && (
                        <>
                          <span>·</span>
                          <span className="text-amber-300">Fuera de ventana 24 h</span>
                        </>
                      )}
                    </div>
                    <h4 className="text-base font-medium text-white">{claim.title}</h4>
                    <p className="text-xs text-zinc-400">
                      Ingresado por <strong className="text-zinc-200">{claim.submittedByName}</strong>
                      {claim.teamName ? ` (${claim.teamName})` : ''} ·{' '}
                      {new Date(claim.createdAt).toLocaleString('es-CL')}
                    </p>
                  </div>
                </div>

                {claim.matchLabel && (
                  <p className="text-xs text-[#c8ceff] bg-white/[0.03] border border-white/[0.07] rounded-xl px-3 py-2">
                    Partido: {claim.matchLabel}
                  </p>
                )}

                {claim.citedArticle && (
                  <p className="text-xs text-zinc-300">
                    <span className="text-zinc-500">Artículo citado:</span>{' '}
                    <span className="text-[#c8ceff] font-medium">{claim.citedArticle}</span>
                  </p>
                )}

                <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap">
                  {claim.description}
                </p>

                {claim.resolutionNote && (
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5 space-y-1">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-emerald-300">
                      Resolución oficial {claim.resolvedByName ? `· ${claim.resolvedByName}` : ''}
                    </p>
                    <p className="text-xs text-zinc-200 leading-relaxed">{claim.resolutionNote}</p>
                  </div>
                )}

                {canManage && (
                  <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
                    <input
                      type="text"
                      value={resolutionDrafts[claim.id] ?? claim.resolutionNote ?? ''}
                      onChange={(e) =>
                        setResolutionDrafts((prev) => ({ ...prev, [claim.id]: e.target.value }))
                      }
                      placeholder="Nota de resolución oficial o sanción aplicada..."
                      className={inputCls}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      {(['en_revision', 'acogido', 'rechazado'] as ClaimStatus[]).map((target) => (
                        <button
                          key={target}
                          type="button"
                          disabled={resolvingId === claim.id}
                          onClick={() => void handleResolve(claim.id, target)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                            target === 'acogido'
                              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/25'
                              : target === 'rechazado'
                              ? 'bg-red-500/15 border-red-500/35 text-red-200 hover:bg-red-500/25'
                              : 'bg-[#707ef9]/15 border-[#707ef9]/35 text-[#d8ddff] hover:bg-[#707ef9]/25'
                          }`}
                        >
                          Marcar {CLAIM_STATUS_META[target].label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
