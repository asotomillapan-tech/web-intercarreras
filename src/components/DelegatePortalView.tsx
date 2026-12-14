import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FileText,
  FileWarning,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Send,
  ShieldAlert,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import { formatDorsalLabel } from '../domain/attendanceEngine';
import { computeMatchDisciplineAlerts } from '../domain/disciplineAlertsEngine';
import { sortMatchesChronologically } from '../domain/matchFilterEngine';
import {
  buildRosterCsv,
  downloadCsvFile,
  printOfficialRosterPdf,
} from '../domain/officialExportEngine';
import { isAdminOrModerator } from '../domain/rbacEngine';
import { computeStandings } from '../domain/tournamentEngine';
import { fetchClaims } from '../services/repositories/regulationsRepository';
import { loadAuthorizedPlayerPrivateMap } from '../services/repositories/rosterRepository';
import {
  createScheduleProposal,
  fetchMatchEvaluations,
  fetchScheduleProposals,
  respondScheduleProposal,
} from '../services/repositories/tournamentFeaturesRepository';
import type {
  AppUserProfile,
  Match,
  MatchScheduleProposal,
  TournamentClaim,
  TournamentState,
} from '../types/tournament';
import { DelegateMatchEvaluationCard } from './DelegateMatchEvaluationCard';
import { DelegateRosterReadinessCard } from './DelegateRosterReadinessCard';
import { RevealSection, SectionKicker } from './MotionPrimitives';
import type { NavSection } from './Navbar';
import { PlayerAvatarIdentity } from './PlayerAvatarIdentity';
import { PlayerLinkRequestsPanel } from './PlayerLinkRequestsPanel';
import { TeamCrest } from './TeamCrest';

interface DelegatePortalViewProps {
  state: TournamentState;
  currentUser: AppUserProfile | null;
  onOpenAuth: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenMatchModal: (match: Match) => void;
  onOpenGraphicsStudio?: (match?: Match | null, teamId?: string) => void;
  onUpdateMatch: (match: Match) => void;
  onLoadTeamPlayers?: (teamId: string) => Promise<unknown>;
}

export function DelegatePortalView({
  state,
  currentUser,
  onOpenAuth,
  onNavigate,
  onOpenMatchModal,
  onOpenGraphicsStudio,
  onUpdateMatch,
  onLoadTeamPlayers,
}: DelegatePortalViewProps) {
  const isOfficial = isAdminOrModerator(currentUser);
  const isDelegate = currentUser?.role === 'delegado';
  const canAccess = Boolean(currentUser && (isDelegate || isOfficial));

  const [adminPreviewTeamId, setAdminPreviewTeamId] = useState<string>('');
  const activeTeamId = isDelegate
    ? currentUser?.delegatedTeamId ?? ''
    : adminPreviewTeamId || state.teams[0]?.id || '';

  const teamMap = useMemo(() => new Map(state.teams.map((t) => [t.id, t])), [state.teams]);
  const activeTeam = activeTeamId ? teamMap.get(activeTeamId) : undefined;
  const activeDisc = activeTeam ? DISCIPLINE_MAP[activeTeam.disciplineId] : undefined;

  useEffect(() => {
    if (activeTeamId && onLoadTeamPlayers) {
      void onLoadTeamPlayers(activeTeamId);
    }
  }, [activeTeamId, onLoadTeamPlayers]);

  const roster = useMemo(
    () =>
      state.players
        .filter((p) => p.teamId === activeTeamId)
        .sort((a, b) => (a.dorsal || 999) - (b.dorsal || 999)),
    [state.players, activeTeamId]
  );

  const [privatePlayerMap, setPrivatePlayerMap] = useState<
    Record<
      string,
      { rut: string; numeroMatricula: string; correoInstitucional: string; fechaNacimiento: string }
    >
  >({});

  useEffect(() => {
    if (!canAccess || !currentUser || !activeTeamId) {
      setPrivatePlayerMap({});
      return;
    }
    let active = true;
    void loadAuthorizedPlayerPrivateMap(currentUser, roster)
      .then((map) => {
        if (active) setPrivatePlayerMap(map);
      })
      .catch(() => {
        if (active) setPrivatePlayerMap({});
      });
    return () => {
      active = false;
    };
  }, [canAccess, currentUser, activeTeamId, roster.length]);

  const enrichedRoster = useMemo(
    () =>
      roster.map((p) => {
        const priv = privatePlayerMap[p.id];
        if (!priv) return p;
        return {
          ...p,
          rut: priv.rut || p.rut,
          numeroMatricula: priv.numeroMatricula || p.numeroMatricula,
          correoInstitucional: priv.correoInstitucional || p.correoInstitucional,
          fechaNacimiento: priv.fechaNacimiento || p.fechaNacimiento,
        };
      }),
    [roster, privatePlayerMap]
  );

  const teamMatches = useMemo(() => {
    if (!activeTeamId) return [];
    return sortMatchesChronologically(
      state.matches.filter((m) => m.homeTeamId === activeTeamId || m.awayTeamId === activeTeamId),
      'oldest'
    );
  }, [state.matches, activeTeamId]);

  const upcomingMatches = useMemo(
    () => teamMatches.filter((m) => m.status === 'PROGRAMADO' || m.status === 'EN_VIVO'),
    [teamMatches]
  );
  const finalizedMatches = useMemo(
    () =>
      [...teamMatches]
        .filter((m) => m.status === 'FINALIZADO')
        .reverse(),
    [teamMatches]
  );
  const nextMatch = upcomingMatches[0] ?? null;

  // Standing position in group
  const groupStandingInfo = useMemo(() => {
    if (!activeTeam || !activeDisc) return null;
    const gTeams = state.teams.filter(
      (t) => t.disciplineId === activeTeam.disciplineId && t.groupName === activeTeam.groupName
    );
    const gMatches = state.matches.filter(
      (m) => m.disciplineId === activeTeam.disciplineId && m.groupName === activeTeam.groupName
    );
    const rows = computeStandings(activeDisc.sportType, gTeams, gMatches);
    const idx = rows.findIndex((r) => r.teamId === activeTeam.id);
    if (idx < 0) return null;
    return { position: idx + 1, total: rows.length, row: rows[idx] };
  }, [activeTeam, activeDisc, state.teams, state.matches]);

  // Disciplinary alerts for next match (or synthetic upcoming match)
  const disciplineAlerts = useMemo(() => {
    if (!activeTeam) return { alerts: [], byPlayerId: {} };
    const syntheticTarget: Match = nextMatch ?? {
      id: '__delegate_check__',
      disciplineId: activeTeam.disciplineId,
      groupName: activeTeam.groupName,
      fase: 'Grupos',
      jornada: 99,
      fecha: '2099-12-31',
      hora: '23:59',
      cancha: '',
      homeTeamId: activeTeam.id,
      awayTeamId: '__rival__',
      homeScore: 0,
      awayScore: 0,
      status: 'PROGRAMADO',
      periodLabel: '1T',
      clock: '00:00',
      periods: [],
      fouls: { home: 0, away: 0 },
      timeouts: { home: 0, away: 0 },
      events: [],
      refereeId: '',
    };
    return computeMatchDisciplineAlerts({
      targetMatch: syntheticTarget,
      seasonMatches: state.matches,
      matchPlayers: roster,
    });
  }, [activeTeam, nextMatch, state.matches, roster]);

  const suspendedCount = disciplineAlerts.alerts.filter((a) => a.severity === 'suspended').length;
  const warningCount = disciplineAlerts.alerts.filter((a) => a.severity === 'warning').length;
  const missingPhotoCount = roster.filter((p) => !p.fotografia).length;

  const pendingTransfers = useMemo(
    () =>
      state.transfers.filter(
        (t) =>
          t.estado === 'PENDIENTE' &&
          (t.fromTeamId === activeTeamId || t.toTeamId === activeTeamId)
      ),
    [state.transfers, activeTeamId]
  );

  // Schedule proposals, claims & evaluations loaded from backend
  const [proposals, setProposals] = useState<MatchScheduleProposal[]>([]);
  const [claims, setClaims] = useState<TournamentClaim[]>([]);
  const [submittedEvalIds, setSubmittedEvalIds] = useState<Set<string>>(() => new Set());
  const [loadingRemote, setLoadingRemote] = useState(false);

  // Proposal form state
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [propFecha, setPropFecha] = useState('');
  const [propHora, setPropHora] = useState('18:30');
  const [propCancha, setPropCancha] = useState('');
  const [propNote, setPropNote] = useState('');
  const [submittingProp, setSubmittingProp] = useState(false);
  const [busyPropId, setBusyPropId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!canAccess) return;
    let active = true;
    setLoadingRemote(true);
    Promise.all([
      fetchScheduleProposals(state.temporada).catch(() => []),
      fetchClaims(state.temporada).catch(() => []),
      fetchMatchEvaluations(state.temporada).catch(() => ({ submittedMatchIds: [] })),
    ])
      .then(([propList, claimList, evalRes]) => {
        if (!active) return;
        setProposals(propList);
        setClaims(claimList);
        if (Array.isArray(evalRes.submittedMatchIds)) {
          setSubmittedEvalIds(new Set(evalRes.submittedMatchIds));
        }
      })
      .finally(() => {
        if (active) setLoadingRemote(false);
      });
    return () => {
      active = false;
    };
  }, [canAccess, state.temporada]);

  const teamProposals = useMemo(
    () =>
      proposals.filter(
        (p) => p.homeTeamId === activeTeamId || p.awayTeamId === activeTeamId
      ),
    [proposals, activeTeamId]
  );

  const teamClaims = useMemo(
    () =>
      claims.filter(
        (c) =>
          c.teamId === activeTeamId ||
          (currentUser && c.submittedByUid === currentUser.uid)
      ),
    [claims, activeTeamId, currentUser]
  );

  const handleOpenProposeForm = (m: Match) => {
    setEditingMatchId(m.id);
    setPropFecha(/^\d{4}-\d{2}-\d{2}$/.test(m.fecha) ? m.fecha : `${state.temporada}-04-15`);
    setPropHora(/^\d{2}:\d{2}$/.test(m.hora) ? m.hora : '18:30');
    setPropCancha(m.cancha || activeDisc?.sedePrincipal || 'Cancha 1 UFRO');
    setPropNote('');
    setFeedback(null);
  };

  const handleSubmitProposal = async (matchId: string) => {
    setSubmittingProp(true);
    setFeedback(null);
    try {
      const created = await createScheduleProposal({
        temporada: state.temporada,
        matchId,
        proposedFecha: propFecha,
        proposedHora: propHora,
        proposedCancha: propCancha,
        note: propNote || undefined,
      });
      setProposals((prev) => [created, ...prev]);
      setEditingMatchId(null);
      setFeedback({
        type: 'ok',
        text: 'Propuesta de horario enviada al delegado rival. Cuando la confirme, el partido quedará programado automáticamente.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo enviar la propuesta de horario.',
      });
    } finally {
      setSubmittingProp(false);
    }
  };

  const handleRespondProposal = async (
    proposalId: string,
    action: 'accept' | 'reject' | 'cancel'
  ) => {
    setBusyPropId(proposalId);
    setFeedback(null);
    try {
      const res = await respondScheduleProposal(proposalId, { action });
      setProposals((prev) => prev.map((p) => (p.id === proposalId ? res.proposal : p)));
      if (res.updatedMatch) {
        onUpdateMatch(res.updatedMatch);
      }
      setFeedback({
        type: 'ok',
        text:
          action === 'accept'
            ? 'Horario confirmado por ambos equipos: el calendario oficial fue actualizado.'
            : action === 'reject'
            ? 'Propuesta rechazada. Puedes enviar una contrapropuesta desde el partido.'
            : 'Propuesta cancelada.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo procesar la respuesta.',
      });
    } finally {
      setBusyPropId(null);
    }
  };

  if (!currentUser) {
    return (
      <div className="bg-[#050507] text-zinc-100 min-h-[75vh] flex items-center justify-center p-6">
        <RevealSection className="max-w-lg w-full rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-8 sm:p-10 text-center space-y-5">
          <div className="flex justify-center">
            <SectionKicker index="01" label="Portal del Delegado" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-white">
            Gestión oficial de <span className="font-editorial text-[#c8ceff]">equipos</span>
          </h1>
          <p className="text-sm text-zinc-400">
            Inicia sesión con tu cuenta de delegado para administrar nómina, alertas disciplinarias y programación de partidos.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-7 py-3 rounded-full bg-white text-[#050507] hover:bg-zinc-200 font-medium text-sm transition-colors cursor-pointer"
          >
            Iniciar sesión
          </button>
        </RevealSection>
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div className="bg-[#050507] text-zinc-100 min-h-[75vh] flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-medium text-white">
            Acceso exclusivo para Delegados
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Tu cuenta actual no tiene el rol de delegado asignado. Si representas a una carrera UFRO, solicita la asignación a la organización.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('cuenta')}
            className="px-5 py-2.5 rounded-full bg-white text-[#050507] text-xs font-medium cursor-pointer"
          >
            Ir a Mi Cuenta
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#050507] text-zinc-100 min-h-[75vh] pb-20">
      {/* Header */}
      <section className="border-b border-white/[0.06]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2.5">
              <SectionKicker index="01" label={`Portal del Delegado · ${state.temporada}`} />
              <div className="flex items-center gap-3.5">
                {activeTeam && (
                  <TeamCrest
                    escudo={activeTeam.escudo}
                    sigla={activeTeam.sigla}
                    nombre={activeTeam.nombre}
                    size="md"
                    surface="dark"
                  />
                )}
                <div>
                  <h1 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.03em] text-white">
                    {activeTeam ? activeTeam.nombre : 'Sin equipo asignado'}
                  </h1>
                  {activeTeam && activeDisc && (
                    <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                      {activeDisc.nombre} · {activeTeam.groupName} · {activeTeam.carrera}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOfficial && state.teams.length > 0 && (
                <select
                  aria-label="Seleccionar equipo a inspeccionar"
                  value={activeTeamId}
                  onChange={(e) => setAdminPreviewTeamId(e.target.value)}
                  className="rounded-full bg-[#111118] border border-white/[0.12] px-4 py-2 text-xs text-white focus:outline-none focus:border-[#707ef9]"
                >
                  {state.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre} ({DISCIPLINE_MAP[t.disciplineId]?.nombreCorto})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => onNavigate('inscripciones')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#050507] hover:bg-zinc-200 text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Inscripciones y nómina</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('transferencias')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-medium text-zinc-100 cursor-pointer whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#a5b0ff]" />
                <span>Transferencias ({pendingTransfers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('bases')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-medium text-zinc-100 cursor-pointer whitespace-nowrap"
              >
                <FileWarning className="w-3.5 h-3.5 text-[#a5b0ff]" />
                <span>Bases y Reclamos</span>
              </button>
            </div>
          </div>

          {/* 4-Column Operational KPI Strip */}
          {activeTeam && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-white/[0.06] text-xs">
              <div>
                <p className="text-zinc-500">Posición en {activeTeam.groupName}</p>
                <p className="font-mono text-2xl font-semibold text-white tabular-nums mt-1">
                  {groupStandingInfo ? `${groupStandingInfo.position}° / ${groupStandingInfo.total}` : '—'}
                </p>
                <p className="text-zinc-400 mt-0.5 tabular-nums">
                  {groupStandingInfo
                    ? `${groupStandingInfo.row.puntos} pts · ${groupStandingInfo.row.pj} PJ`
                    : 'Sin partidos jugados'}
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Nómina habilitada</p>
                <p className="font-mono text-2xl font-semibold text-white tabular-nums mt-1">
                  {roster.length}
                </p>
                <p className="text-zinc-400 mt-0.5">
                  {missingPhotoCount === 0
                    ? 'Todos con foto para check-in QR'
                    : `${missingPhotoCount} sin foto para check-in`}
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Alertas disciplinarias</p>
                <p
                  className={`font-mono text-2xl font-semibold tabular-nums mt-1 ${
                    suspendedCount > 0
                      ? 'text-red-400'
                      : warningCount > 0
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }`}
                >
                  {suspendedCount} susp. / {warningCount} capilla
                </p>
                <p className="text-zinc-400 mt-0.5">Evaluado para la próxima fecha</p>
              </div>
              <div>
                <p className="text-zinc-500">Gestiones activas</p>
                <p className="font-mono text-2xl font-semibold text-white tabular-nums mt-1">
                  {teamProposals.filter((p) => p.status === 'pendiente').length +
                    pendingTransfers.length +
                    teamClaims.filter((c) => c.status === 'pendiente').length}
                </p>
                <p className="text-zinc-400 mt-0.5">
                  Horarios · Fichajes · Reclamos
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {!activeTeam ? (
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-10 text-center text-sm text-zinc-400">
            Aún no tienes un equipo vinculado en la temporada {state.temporada}. Registra tu equipo desde Inscripciones o solicita la vinculación a Administración.
          </div>
        </div>
      ) : (
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
          {feedback && (
            <div
              role={feedback.type === 'err' ? 'alert' : 'status'}
              className={`rounded-2xl px-4 py-3 text-xs border flex items-center gap-2.5 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-200'
                  : 'bg-red-500/12 border-red-500/30 text-red-200'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          {/* QUICK DELEGATE TOOLS BAR */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0c0c10] px-5 py-3.5">
            <p className="text-xs text-zinc-400">
              Herramientas del delegado para <strong className="text-white">{activeTeam.nombre}</strong>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('bolsa')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-[#707ef9] hover:text-white cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#a5b0ff]" />
                Bolsa de Jugadores / Vacantes
              </button>
              {onOpenGraphicsStudio && (
                <button
                  type="button"
                  onClick={() => onOpenGraphicsStudio(upcomingMatches[0] ?? null, activeTeam.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#707ef9]/20 border border-[#707ef9]/40 px-3 py-1.5 text-xs font-semibold text-[#d3d8ff] transition hover:bg-[#707ef9]/30 hover:text-white cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Editor de Gráficas (9:16 / 3:4)
                </button>
              )}
            </div>
          </div>

          {/* PRE-TOURNAMENT ROSTER READINESS TRAFFIC LIGHT */}
          <DelegateRosterReadinessCard
            team={activeTeam}
            teamPlayers={enrichedRoster}
            seasonMatches={state.matches}
            disciplineConfig={state.configs[activeTeam.disciplineId]}
          />

          {/* SECTION 1: DELEGATE MATCH SCHEDULING & UPCOMING MATCHES */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden">
              <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CalendarClock className="w-4 h-4 text-[#a5b0ff]" />
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Programación de mis partidos
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Propón fecha, hora y cancha disponible; al aceptar el delegado rival se fija el partido sin choques.
                    </p>
                  </div>
                </div>
              </div>

              {upcomingMatches.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-400">
                  No tienes partidos pendientes por programar en esta temporada.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {upcomingMatches.map((m) => {
                    const home = teamMap.get(m.homeTeamId);
                    const away = teamMap.get(m.awayTeamId);
                    const isEditing = editingMatchId === m.id;
                    return (
                      <div key={m.id} className="p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <p className="text-[11px] text-[#a5b0ff] font-medium">
                              {m.fase} · J{m.jornada} · {m.status === 'EN_VIVO' ? 'En vivo' : 'Programado'}
                            </p>
                            <p className="text-sm font-semibold text-white">
                              {home?.nombre ?? m.homeTeamId} vs {away?.nombre ?? m.awayTeamId}
                            </p>
                            <p className="text-xs text-zinc-400 tabular-nums flex flex-wrap items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-zinc-500" />
                                {m.fecha || 'Por definir'} · {m.hora || 'Por definir'}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                                {m.cancha || 'Cancha por definir'}
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenMatchModal(m)}
                              className="px-3.5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs text-zinc-200 cursor-pointer"
                            >
                              Previa y H2H
                            </button>
                            {m.status === 'PROGRAMADO' && (
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing ? setEditingMatchId(null) : handleOpenProposeForm(m)
                                }
                                className="px-3.5 py-2 rounded-full bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                              >
                                {isEditing ? 'Cerrar' : 'Programar horario'}
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditing && (
                          <div className="rounded-2xl border border-white/[0.1] bg-[#11121a] p-4 space-y-3">
                            <p className="text-xs font-medium text-white">
                              Proponer nuevo horario y cancha al rival
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">Fecha</label>
                                <input
                                  type="date"
                                  value={propFecha}
                                  onChange={(e) => setPropFecha(e.target.value)}
                                  className="w-full rounded-xl bg-[#0a0a10] border border-white/[0.12] px-3 py-2 text-xs text-white tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">Hora</label>
                                <input
                                  type="time"
                                  value={propHora}
                                  onChange={(e) => setPropHora(e.target.value)}
                                  className="w-full rounded-xl bg-[#0a0a10] border border-white/[0.12] px-3 py-2 text-xs text-white tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">Cancha / Sede</label>
                                <input
                                  type="text"
                                  value={propCancha}
                                  onChange={(e) => setPropCancha(e.target.value)}
                                  placeholder="Cancha 1 UFRO"
                                  className="w-full rounded-xl bg-[#0a0a10] border border-white/[0.12] px-3 py-2 text-xs text-white"
                                />
                              </div>
                            </div>
                            <input
                              type="text"
                              value={propNote}
                              onChange={(e) => setPropNote(e.target.value)}
                              maxLength={400}
                              placeholder="Nota opcional para el delegado rival (ej: evitamos choque con solemne)..."
                              className="w-full rounded-xl bg-[#0a0a10] border border-white/[0.12] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMatchId(null)}
                                className="px-3.5 py-1.5 rounded-full bg-white/[0.06] text-xs text-zinc-300 cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={submittingProp}
                                onClick={() => handleSubmitProposal(m.id)}
                                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-[#050507] hover:bg-zinc-200 disabled:opacity-50 text-xs font-semibold cursor-pointer"
                              >
                                {submittingProp ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Send className="w-3.5 h-3.5" />
                                )}
                                <span>Enviar propuesta</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Incoming & Outgoing Schedule Proposals */}
            <div className="lg:col-span-5 rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden">
              <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  Solicitudes de horario ({teamProposals.length})
                </h2>
                {loadingRemote && <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />}
              </div>

              {teamProposals.length === 0 ? (
                <div className="p-6 text-xs text-zinc-500">
                  No hay propuestas de programación activas para tu equipo.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] max-h-[420px] overflow-y-auto">
                  {teamProposals.map((p) => {
                    const home = teamMap.get(p.homeTeamId);
                    const away = teamMap.get(p.awayTeamId);
                    const isMine = p.proposedByTeamId === activeTeamId;
                    const canConfirm = p.status === 'pendiente' && (!isMine || isOfficial);
                    const canCancel = p.status === 'pendiente' && (isMine || isOfficial);
                    return (
                      <div key={p.id} className="p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-white truncate">
                            {home?.sigla ?? 'LOC'} vs {away?.sigla ?? 'VIS'}
                          </span>
                          <span
                            className={`text-[11px] font-medium capitalize ${
                              p.status === 'aprobada'
                                ? 'text-emerald-300'
                                : p.status === 'pendiente'
                                ? 'text-amber-300'
                                : 'text-zinc-500'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <p className="text-zinc-300 tabular-nums">
                          {p.proposedFecha} · {p.proposedHora} · {p.proposedCancha}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {isMine ? 'Propuesto por tu equipo' : `Propuesto por ${p.proposedByName}`}
                          {p.note ? ` · "${p.note}"` : ''}
                        </p>

                        {p.status === 'pendiente' && (
                          <div className="flex items-center gap-2 pt-1">
                            {canConfirm && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyPropId === p.id}
                                  onClick={() => handleRespondProposal(p.id, 'accept')}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#050507] font-semibold cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Aceptar horario</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyPropId === p.id}
                                  onClick={() => handleRespondProposal(p.id, 'reject')}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-red-500/20 text-zinc-300 hover:text-red-200 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>Rechazar</span>
                                </button>
                              </>
                            )}
                            {canCancel && !canConfirm && (
                              <button
                                type="button"
                                disabled={busyPropId === p.id}
                                onClick={() => handleRespondProposal(p.id, 'cancel')}
                                className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 cursor-pointer"
                              >
                                Cancelar solicitud
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* SECTION 2: ROSTER DISCIPLINE & CHECK-IN READINESS */}
          <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-[#a5b0ff]" />
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Nómina oficial, disciplina y preparación para check-in QR ({roster.length})
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Revisa jugadores suspendidos, en capilla y quiénes aún deben cargar su fotografía.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {suspendedCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-300 mr-1">
                    <ShieldAlert className="w-4 h-4" />
                    {suspendedCount} suspendido(s)
                  </span>
                )}
                {activeTeam && roster.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        printOfficialRosterPdf({
                          team: activeTeam,
                          players: enrichedRoster,
                          disciplineName: activeDisc?.nombre ?? activeTeam.disciplineId,
                          temporada: state.temporada,
                          disciplineAlertsByPlayerId: disciplineAlerts.byPlayerId,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs text-zinc-200 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#a5b0ff]" />
                      <span>Nómina PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const csv = buildRosterCsv({
                          team: activeTeam,
                          players: enrichedRoster,
                          disciplineName: activeDisc?.nombre ?? activeTeam.disciplineId,
                          temporada: state.temporada,
                          disciplineAlertsByPlayerId: disciplineAlerts.byPlayerId,
                        });
                        const slug = activeTeam.nombre.replace(/[^a-zA-Z0-9-_]/g, '_');
                        downloadCsvFile(`nomina-${slug}-${state.temporada}.csv`, csv);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs text-zinc-200 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Excel (.csv)</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {roster.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                No hay jugadores inscritos en este plantel todavía.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-zinc-500 text-left">
                      <th className="py-3 pl-5 pr-2 font-medium">Jugador</th>
                      <th className="py-3 px-2 font-medium">Dorsal / Pos</th>
                      <th className="py-3 px-2 font-medium text-right">TA / TR</th>
                      <th className="py-3 px-2 font-medium">Foto Check-in</th>
                      <th className="py-3 pl-2 pr-5 font-medium">Estado Disciplinario</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {roster.map((p) => {
                      const alert = disciplineAlerts.byPlayerId[p.id];
                      const fullName = `${p.nombre} ${p.apellidoPaterno}`.trim();
                      return (
                        <tr key={p.id} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 pl-5 pr-2">
                            <div className="flex items-center gap-3">
                              <PlayerAvatarIdentity
                                src={p.fotografia}
                                playerName={fullName}
                                dorsal={p.dorsal}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="font-medium text-white truncate">{fullName}</p>
                                <p className="text-[11px] text-zinc-500 truncate">{p.carrera}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-mono tabular-nums text-zinc-300">
                            {formatDorsalLabel(p.dorsal)} · {p.posicion || '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-zinc-300">
                            {p.stats.tarjetasAmarillas} / {p.stats.tarjetasRojas}
                          </td>
                          <td className="py-2.5 px-2">
                            {p.fotografia ? (
                              <span className="text-emerald-300">Foto lista</span>
                            ) : (
                              <span className="text-amber-300">Pendiente</span>
                            )}
                          </td>
                          <td className="py-2.5 pl-2 pr-5">
                            {alert ? (
                              <span
                                className={`font-medium ${
                                  alert.severity === 'suspended' ? 'text-red-300' : 'text-amber-300'
                                }`}
                              >
                                {alert.shortBadge}
                              </span>
                            ) : (
                              <span className="text-emerald-300">Habilitado</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* SECTION 3: CLAIMS SUMMARY */}
          {teamClaims.length > 0 && (
            <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  Reclamos formales del equipo ({teamClaims.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('bases')}
                  className="text-xs text-[#a5b0ff] hover:underline cursor-pointer"
                >
                  Gestionar en Bases →
                </button>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {teamClaims.slice(0, 5).map((c) => (
                  <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-white">{c.title}</p>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {c.citedArticle ? `${c.citedArticle} · ` : ''}
                        {c.resolutionNote || c.description.slice(0, 120)}
                      </p>
                    </div>
                    <span className="text-[11px] font-medium capitalize text-zinc-300 shrink-0">
                      {c.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECTION 4: PLAYER ACCOUNT LINK REQUESTS FOR THIS TEAM */}
          {activeTeamId && <PlayerLinkRequestsPanel teamIdFilter={activeTeamId} />}

          {/* SECTION 5: PRIVATE POST-MATCH DELEGATE EVALUATIONS */}
          <DelegateMatchEvaluationCard
            finalizedMatches={finalizedMatches}
            teamMap={teamMap}
            submittedMatchIds={submittedEvalIds}
            onSubmitted={(matchId) =>
              setSubmittedEvalIds((prev) => {
                const next = new Set(prev);
                next.add(matchId);
                return next;
              })
            }
          />
        </div>
      )}
    </div>
  );
}
