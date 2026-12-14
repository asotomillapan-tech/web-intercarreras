import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Check,
  Clock,
  Lock,
  Mail,
  Plus,
  Search,
  Send,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DISCIPLINES, DISCIPLINE_MAP } from '../data/ufroSeed';
import { isAdminOrModerator } from '../domain/rbacEngine';
import {
  createTeamVacancy,
  deleteMyFreeAgentListing,
  deleteTeamVacancy,
  fetchFreeAgentInvitations,
  fetchFreeAgentsCatalog,
  inviteFreeAgent,
  respondFreeAgentInvitation,
  saveMyFreeAgentListing,
} from '../services/repositories/tournamentFeaturesRepository';
import type {
  AppUserProfile,
  DisciplineId,
  FreeAgentInvitation,
  FreeAgentListing,
  FreeAgentStatus,
  TeamVacancy,
  TournamentState,
} from '../types/tournament';

interface FreeAgentsViewProps {
  state: TournamentState;
  currentUser: AppUserProfile | null;
  onOpenAuth: () => void;
}

type BolsaTab = 'jugadores' | 'vacantes' | 'mi_ficha';

const POSITION_SUGGESTIONS = [
  'Arquero/a',
  'Defensa',
  'Lateral',
  'Mediocampista',
  'Extremo',
  'Delantero/a',
  'Base',
  'Escolta',
  'Alero',
  'Pívot',
  'Armador/a',
  'Central',
  'Punta',
  'Líbero',
];

export const FreeAgentsView: React.FC<FreeAgentsViewProps> = ({
  state,
  currentUser,
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<BolsaTab>('jugadores');
  const [listings, setListings] = useState<FreeAgentListing[]>([]);
  const [vacancies, setVacancies] = useState<TeamVacancy[]>([]);
  const [myListing, setMyListing] = useState<FreeAgentListing | null>(null);
  const [invitations, setInvitations] = useState<FreeAgentInvitation[]>([]);
  const [canViewContact, setCanViewContact] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [disciplineFilter, setDisciplineFilter] = useState<DisciplineId | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);

  // My Free Agent Form
  const [carrera, setCarrera] = useState<string>('');
  const [facultad, setFacultad] = useState<string>('');
  const [selectedDisciplines, setSelectedDisciplines] = useState<DisciplineId[]>([
    'f7-h-1',
  ]);
  const [positionsInput, setPositionsInput] = useState<string>('');
  const [availability, setAvailability] = useState<string>('Tardes y viernes');
  const [bio, setBio] = useState<string>('');
  const [contactInfo, setContactInfo] = useState<string>('');
  const [esSeleccionadoUfro, setEsSeleccionadoUfro] = useState<boolean>(false);
  const [listingStatus, setListingStatus] = useState<FreeAgentStatus>('disponible');
  const [savingListing, setSavingListing] = useState<boolean>(false);

  // Delegate Invite Modal/Inline State
  const [invitingListingId, setInvitingListingId] = useState<string | null>(null);
  const [inviteTeamId, setInviteTeamId] = useState<string>('');
  const [inviteMessage, setInviteMessage] = useState<string>('');
  const [sendingInvite, setSendingInvite] = useState<boolean>(false);

  // Delegate Vacancy Form
  const [showVacancyForm, setShowVacancyForm] = useState<boolean>(false);
  const [vacancyTeamId, setVacancyTeamId] = useState<string>('');
  const [vacancyPositions, setVacancyPositions] = useState<string>('');
  const [vacancySlots, setVacancySlots] = useState<number>(2);
  const [vacancyReq, setVacancyReq] = useState<string>('');
  const [vacancySchedule, setVacancySchedule] = useState<string>('');
  const [savingVacancy, setSavingVacancy] = useState<boolean>(false);

  const isAdminOrMod = isAdminOrModerator(currentUser);
  const isDelegate = currentUser?.role === 'delegado';
  const canRecruit = Boolean(isAdminOrMod || (isDelegate && currentUser?.delegatedTeamId));

  const recruitableTeams = useMemo(() => {
    if (isAdminOrMod) return state.teams;
    if (isDelegate && currentUser?.delegatedTeamId) {
      return state.teams.filter((t) => t.id === currentUser.delegatedTeamId);
    }
    return [];
  }, [isAdminOrMod, isDelegate, currentUser?.delegatedTeamId, state.teams]);

  useEffect(() => {
    if (recruitableTeams.length > 0) {
      setInviteTeamId((prev) => prev || recruitableTeams[0].id);
      setVacancyTeamId((prev) => prev || recruitableTeams[0].id);
    }
  }, [recruitableTeams]);

  const hydrateMyForm = useCallback((item: FreeAgentListing | null) => {
    if (!item) {
      setCarrera('');
      setFacultad('');
      setSelectedDisciplines(['f7-h-1']);
      setPositionsInput('');
      setAvailability('Tardes y viernes');
      setBio('');
      setContactInfo('');
      setEsSeleccionadoUfro(false);
      setListingStatus('disponible');
      return;
    }
    setCarrera(item.carrera || '');
    setFacultad(item.facultad || '');
    setSelectedDisciplines(
      item.disciplines.length > 0 ? item.disciplines : ['f7-h-1']
    );
    setPositionsInput(item.positions.join(', '));
    setAvailability(item.availability || '');
    setBio(item.bio || '');
    setContactInfo(item.contactInfo || '');
    setEsSeleccionadoUfro(Boolean(item.esSeleccionadoUfro));
    setListingStatus(item.status || 'disponible');
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const catalog = await fetchFreeAgentsCatalog();
      setListings(catalog.listings);
      setVacancies(catalog.vacancies);
      setMyListing(catalog.myListing);
      setCanViewContact(catalog.canViewContact);
      hydrateMyForm(catalog.myListing);
      if (currentUser) {
        const invs = await fetchFreeAgentInvitations().catch(() => []);
        setInvitations(invs);
      } else {
        setInvitations([]);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo cargar la bolsa de jugadores.'
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser, hydrateMyForm]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings.filter((item) => {
      if (disciplineFilter !== 'ALL' && !item.disciplines.includes(disciplineFilter)) {
        return false;
      }
      if (verifiedOnly && !item.linkedPlayerId) return false;
      if (!q) return true;
      const hay = [
        item.displayName,
        item.carrera,
        item.facultad,
        item.positions.join(' '),
        item.bio,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [listings, disciplineFilter, searchQuery, verifiedOnly]);

  const filteredVacancies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vacancies.filter((vac) => {
      if (disciplineFilter !== 'ALL' && vac.disciplineId !== disciplineFilter) return false;
      if (!q) return true;
      const hay = [
        vac.teamName,
        vac.carrera,
        vac.positionsNeeded.join(' '),
        vac.requirements || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [vacancies, disciplineFilter, searchQuery]);

  const pendingIncomingCount = useMemo(
    () =>
      invitations.filter(
        (inv) => inv.studentUid === currentUser?.uid && inv.status === 'pendiente'
      ).length,
    [invitations, currentUser?.uid]
  );

  const toggleDiscipline = (discId: DisciplineId) => {
    setSelectedDisciplines((prev) =>
      prev.includes(discId)
        ? prev.length > 1
          ? prev.filter((d) => d !== discId)
          : prev
        : [...prev, discId]
    );
  };

  const handleSaveMyListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const positions = positionsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!carrera.trim() || positions.length === 0) {
      setErrorMsg('Completa tu carrera y al menos una posición (separadas por coma).');
      return;
    }
    setSavingListing(true);
    try {
      const saved = await saveMyFreeAgentListing({
        carrera: carrera.trim(),
        facultad: facultad.trim() || 'UFRO',
        disciplines: selectedDisciplines,
        positions,
        availability: availability.trim() || 'Por coordinar',
        bio: bio.trim(),
        esSeleccionadoUfro,
        contactInfo: contactInfo.trim(),
        status: listingStatus,
        active: listingStatus !== 'fichado',
      });
      setMyListing(saved);
      setSuccessMsg('Tu ficha en la Bolsa de Jugadores Libres fue guardada.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar tu ficha.');
    } finally {
      setSavingListing(false);
    }
  };

  const handleDeleteMyListing = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteMyFreeAgentListing();
      setMyListing(null);
      setSuccessMsg('Tu ficha fue retirada de la bolsa.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo retirar tu ficha.');
    }
  };

  const handleSendInvite = async (listingId: string) => {
    if (!inviteMessage.trim()) {
      setErrorMsg('Escribe un mensaje breve con detalles de prueba o entrenamiento.');
      return;
    }
    setSendingInvite(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await inviteFreeAgent(listingId, {
        teamId: inviteTeamId || undefined,
        message: inviteMessage.trim(),
      });
      setInvitingListingId(null);
      setInviteMessage('');
      setSuccessMsg('Invitación enviada. El estudiante recibirá una notificación en su campana.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo enviar la invitación.');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRespondInvitation = async (
    invitationId: string,
    action: 'accept' | 'decline' | 'cancel'
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await respondFreeAgentInvitation(invitationId, { action });
      setSuccessMsg(
        action === 'accept'
          ? '¡Invitación aceptada! Tu ficha pasó a estado Fichado y se notificó al delegado.'
          : action === 'decline'
          ? 'Invitación rechazada.'
          : 'Invitación cancelada.'
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar la invitación.');
    }
  };

  const handleCreateVacancy = async (e: React.FormEvent) => {
    e.preventDefault();
    const posList = vacancyPositions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (posList.length === 0) {
      setErrorMsg('Indica al menos una posición buscada.');
      return;
    }
    setSavingVacancy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await createTeamVacancy({
        teamId: vacancyTeamId || undefined,
        positionsNeeded: posList,
        slotsAvailable: vacancySlots,
        requirements: vacancyReq.trim() || undefined,
        scheduleNote: vacancySchedule.trim() || undefined,
      });
      setShowVacancyForm(false);
      setVacancyPositions('');
      setVacancyReq('');
      setVacancySchedule('');
      setSuccessMsg('Vacante de equipo publicada correctamente.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo publicar la vacante.');
    } finally {
      setSavingVacancy(false);
    }
  };

  const handleDeleteVacancy = async (vacancyId: string) => {
    setErrorMsg(null);
    try {
      await deleteTeamVacancy(vacancyId);
      setSuccessMsg('Vacante eliminada.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar la vacante.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#a5b0ff]">
            Mercado Deportivo UFRO · Intercarreras {state.temporada}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Bolsa de Jugadores Libres y Vacantes
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Conecta estudiantes que buscan equipo con delegados de carrera. Los datos de contacto privado solo son visibles para delegados acreditados y Administración.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentUser ? (
            <button
              type="button"
              onClick={() => setActiveTab('mi_ficha')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#707ef9] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#5e6df0]"
            >
              <UserPlus className="h-4 w-4" />
              {myListing ? 'Editar mi ficha libre' : 'Publicarme como libre'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 rounded-lg bg-[#707ef9] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#5e6df0]"
            >
              <UserPlus className="h-4 w-4" />
              Iniciar sesión para postular
            </button>
          )}
        </div>
      </header>

      {/* Tabs + Quick Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0c0d13] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('jugadores')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'jugadores'
                ? 'bg-white/[0.1] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Jugadores libres
            <span className="tabular-nums text-[11px] text-slate-400">({listings.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vacantes')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'vacantes'
                ? 'bg-white/[0.1] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            Vacantes de equipos
            <span className="tabular-nums text-[11px] text-slate-400">({vacancies.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mi_ficha')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'mi_ficha'
                ? 'bg-white/[0.1] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            Mi ficha e invitaciones
            {pendingIncomingCount > 0 && (
              <span className="rounded-md bg-[#707ef9] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {pendingIncomingCount}
              </span>
            )}
          </button>
        </div>

        {(activeTab === 'jugadores' || activeTab === 'vacantes') && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar carrera, posición o nombre…"
                className="w-56 rounded-lg border border-white/[0.1] bg-[#0c0d13] py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#707ef9] focus:outline-none"
              />
            </div>
            <select
              value={disciplineFilter}
              onChange={(e) => setDisciplineFilter(e.target.value as DisciplineId | 'ALL')}
              className="rounded-lg border border-white/[0.1] bg-[#0c0d13] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
            >
              <option value="ALL">Todas las disciplinas</option>
              {DISCIPLINES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
            {activeTab === 'jugadores' && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0c0d13] px-3 py-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="accent-[#707ef9]"
                />
                Solo verificados
              </label>
            )}
          </div>
        )}
      </div>

      {/* Feedback banners */}
      {errorMsg && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {successMsg}
        </div>
      )}

      {/* TAB 1: FREE AGENTS DIRECTORY */}
      {activeTab === 'jugadores' && (
        <>
          {canViewContact && (
            <div className="flex items-center gap-2 rounded-lg border border-[#707ef9]/25 bg-[#707ef9]/10 px-3.5 py-2 text-xs text-[#d6dbff]">
              <Shield className="h-3.5 w-3.5 shrink-0 text-[#a5b0ff]" />
              <span>
                Modo delegado/oficial activo: tienes acceso al contacto directo de los jugadores y puedes enviar invitaciones oficiales.
              </span>
            </div>
          )}
          {loading ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0d13] p-10 text-center text-xs text-slate-400">
              Cargando jugadores disponibles…
            </div>
          ) : filteredListings.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0d13] p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-white">
                No hay jugadores libres con los filtros actuales
              </p>
              <p className="text-xs text-slate-400">
                Si buscas equipo para Intercarreras {state.temporada}, publica tu perfil para que los delegados te contacten.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredListings.map((item) => {
                const isOwn = currentUser?.uid === item.userUid;
                const isInvitingThis = invitingListingId === item.id;
                return (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0c0d13] p-5 space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-base font-bold text-white truncate">
                              {item.displayName}
                            </h3>
                            {item.linkedPlayerId && (
                              <span
                                className="inline-flex items-center gap-1 rounded-md border border-[#707ef9]/35 bg-[#707ef9]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#c7ceff]"
                                title="Cuenta vinculada a ficha oficial Intercarreras"
                              >
                                <BadgeCheck className="h-3 w-3" />
                                Ficha verificada
                              </span>
                            )}
                            {item.esSeleccionadoUfro && (
                              <span className="rounded-md border border-amber-400/35 bg-amber-400/12 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                Seleccionado UFRO
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {item.carrera} · {item.facultad}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            item.status === 'disponible'
                              ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300'
                              : 'border-amber-500/30 bg-amber-500/12 text-amber-300'
                          }`}
                        >
                          {item.status === 'disponible' ? 'Disponible' : 'En prueba'}
                        </span>
                      </div>

                      {/* Disciplines & Positions */}
                      <div className="space-y-1.5 text-xs">
                        <div className="flex flex-wrap gap-1.5">
                          {item.disciplines.map((discId) => (
                            <span
                              key={discId}
                              className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-200"
                            >
                              {DISCIPLINE_MAP[discId]?.nombreCorto ?? discId}
                            </span>
                          ))}
                        </div>
                        <p className="text-slate-300">
                          <span className="text-slate-500">Posiciones:</span>{' '}
                          {item.positions.join(' · ')}
                        </p>
                        <p className="flex items-center gap-1.5 text-slate-400">
                          <Clock className="h-3.5 w-3.5 text-slate-500" />
                          Disponibilidad: {item.availability}
                        </p>
                      </div>

                      {item.bio && (
                        <p className="text-xs leading-relaxed text-slate-300">{item.bio}</p>
                      )}

                      {/* Verified stats strip */}
                      {item.verifiedStats && (
                        <div className="grid grid-cols-4 gap-2 rounded-lg border border-white/[0.07] bg-black/30 p-2.5 text-center tabular-nums">
                          <div>
                            <div className="text-sm font-bold text-white">
                              {item.verifiedStats.partidosJugados}
                            </div>
                            <div className="text-[10px] text-slate-500">PJ</div>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-white">
                              {item.verifiedStats.goles || item.verifiedStats.puntos}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {item.verifiedStats.puntos > 0 && item.verifiedStats.goles === 0
                                ? 'Pts'
                                : 'Goles'}
                            </div>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-white">
                              {item.verifiedStats.asistencias}
                            </div>
                            <div className="text-[10px] text-slate-500">Asist.</div>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-amber-300">
                              {item.verifiedStats.mvpAwards}
                            </div>
                            <div className="text-[10px] text-slate-500">MVP</div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Footer: Contact Privacy + Delegate Invite */}
                    <div className="border-t border-white/[0.07] pt-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        {item.contactInfo ? (
                          <span className="text-slate-300">
                            <span className="text-slate-500">Contacto:</span> {item.contactInfo}
                          </span>
                        ) : item.hasContactInfo ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                            <Lock className="h-3 w-3" />
                            Contacto privado (solo delegados acreditados)
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            Contacto vía invitación interna
                          </span>
                        )}

                        {canRecruit && !isOwn && (
                          <button
                            type="button"
                            onClick={() => {
                              setInvitingListingId(isInvitingThis ? null : item.id);
                              setInviteMessage(
                                `Hola ${item.displayName}, te invitamos a probar con nuestro equipo para Intercarreras ${state.temporada}.`
                              );
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#707ef9] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5e6df0]"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Invitar a equipo
                          </button>
                        )}
                      </div>

                      {isInvitingThis && (
                        <div className="rounded-lg border border-[#707ef9]/35 bg-[#08090f] p-3 space-y-2.5">
                          {recruitableTeams.length > 1 && (
                            <select
                              value={inviteTeamId}
                              onChange={(e) => setInviteTeamId(e.target.value)}
                              className="w-full rounded-md border border-white/[0.1] bg-[#0c0d13] px-2.5 py-1.5 text-xs text-white"
                            >
                              {recruitableTeams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.nombre} ({DISCIPLINE_MAP[t.disciplineId]?.nombreCorto})
                                </option>
                              ))}
                            </select>
                          )}
                          <textarea
                            rows={2}
                            maxLength={320}
                            value={inviteMessage}
                            onChange={(e) => setInviteMessage(e.target.value)}
                            placeholder="Indica día de entrenamiento, cancha o contacto del delegado…"
                            className="w-full rounded-md border border-white/[0.1] bg-[#0c0d13] p-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setInvitingListingId(null)}
                              className="rounded-md px-2.5 py-1 text-xs text-slate-400 hover:text-white"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={sendingInvite}
                              onClick={() => void handleSendInvite(item.id)}
                              className="rounded-md bg-[#707ef9] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e6df0] disabled:opacity-60"
                            >
                              {sendingInvite ? 'Enviando…' : 'Confirmar invitación'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: TEAM VACANCIES */}
      {activeTab === 'vacantes' && (
        <div className="space-y-4">
          {canRecruit && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowVacancyForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#707ef9]/40 bg-[#707ef9]/15 px-3.5 py-2 text-xs font-semibold text-[#c7ceff] transition hover:bg-[#707ef9]/25"
              >
                <Plus className="h-3.5 w-3.5" />
                {showVacancyForm ? 'Cerrar formulario' : 'Publicar vacante de mi equipo'}
              </button>
            </div>
          )}

          {showVacancyForm && canRecruit && (
            <form
              onSubmit={(e) => void handleCreateVacancy(e)}
              className="rounded-xl border border-white/[0.1] bg-[#0c0d13] p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-white">Nueva Vacante de Equipo</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                {recruitableTeams.length > 0 && (
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-400">Equipo</span>
                    <select
                      value={vacancyTeamId}
                      onChange={(e) => setVacancyTeamId(e.target.value)}
                      disabled={!isAdminOrMod}
                      className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white"
                    >
                      {recruitableTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nombre} ({DISCIPLINE_MAP[t.disciplineId]?.nombreCorto})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Posiciones buscadas (separadas por coma)
                  </span>
                  <input
                    type="text"
                    required
                    value={vacancyPositions}
                    onChange={(e) => setVacancyPositions(e.target.value)}
                    placeholder="Ej: Arquero, Defensa central"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Cupos disponibles</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={vacancySlots}
                    onChange={(e) => setVacancySlots(Number(e.target.value))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white tabular-nums"
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Requisitos / carrera (opcional)
                  </span>
                  <input
                    type="text"
                    maxLength={240}
                    value={vacancyReq}
                    onChange={(e) => setVacancyReq(e.target.value)}
                    placeholder="Ej: Estudiante de Ingeniería o cupo alianza"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Horario habitual de partidos / pruebas
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={vacancySchedule}
                    onChange={(e) => setVacancySchedule(e.target.value)}
                    placeholder="Ej: Miércoles 18:00 en Cancha Sintética"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingVacancy}
                  className="rounded-lg bg-[#707ef9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5e6df0] disabled:opacity-60"
                >
                  {savingVacancy ? 'Publicando…' : 'Publicar vacante'}
                </button>
              </div>
            </form>
          )}

          {filteredVacancies.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0d13] p-10 text-center text-xs text-slate-400">
              Aún no hay vacantes abiertas para esta disciplina.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredVacancies.map((vac) => {
                const canDelete =
                  isAdminOrMod ||
                  (isDelegate && currentUser?.delegatedTeamId === vac.teamId);
                return (
                  <article
                    key={vac.id}
                    className="rounded-xl border border-white/[0.08] bg-[#0c0d13] p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a5b0ff]">
                          {DISCIPLINE_MAP[vac.disciplineId]?.nombre ?? vac.disciplineId}
                        </span>
                        <h3 className="mt-0.5 text-base font-bold text-white">{vac.teamName}</h3>
                        <p className="text-xs text-slate-400">{vac.carrera}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-1 text-[11px] font-semibold text-white tabular-nums">
                          {vac.slotsAvailable} {vac.slotsAvailable === 1 ? 'cupo' : 'cupos'}
                        </span>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteVacancy(vac.id)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                            title="Eliminar vacante"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-slate-200">
                      <span className="text-slate-500">Busca:</span>{' '}
                      {vac.positionsNeeded.join(' · ')}
                    </div>
                    {vac.requirements && (
                      <p className="text-xs text-slate-400">{vac.requirements}</p>
                    )}
                    {vac.scheduleNote && (
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Clock className="h-3.5 w-3.5 text-slate-500" />
                        {vac.scheduleNote}
                      </p>
                    )}
                    <div className="border-t border-white/[0.07] pt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Publicado por {vac.createdByName}</span>
                      {!canRecruit && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!currentUser) onOpenAuth();
                            else setActiveTab('mi_ficha');
                          }}
                          className="font-semibold text-[#a5b0ff] hover:underline"
                        >
                          Publicar mi ficha para postular
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MY PROFILE & INVITATIONS */}
      {activeTab === 'mi_ficha' && (
        <>
          {!currentUser ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0d13] p-10 text-center space-y-3">
              <Shield className="mx-auto h-7 w-7 text-[#a5b0ff]" />
              <p className="text-sm font-semibold text-white">
                Inicia sesión para gestionar tu ficha libre e invitaciones
              </p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-lg bg-[#707ef9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5e6df0]"
              >
                Iniciar sesión
              </button>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
              {/* Student Free Agent Form */}
              <form
                onSubmit={(e) => void handleSaveMyListing(e)}
                className="rounded-xl border border-white/[0.08] bg-[#0c0d13] p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">Mi Ficha de Jugador Libre</h3>
                    <p className="text-xs text-slate-400">
                      {currentUser.linkedPlayerId
                        ? 'Tu ficha se enriquecerá automáticamente con tus estadísticas oficiales verificadas.'
                        : 'Si vinculas tu cuenta a tu ficha oficial en Mi Cuenta, aparecerás con insignia verificada.'}
                    </p>
                  </div>
                  {myListing && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteMyListing()}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3 w-3" />
                      Retirar
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-400">Carrera UFRO *</span>
                    <input
                      type="text"
                      required
                      maxLength={90}
                      value={carrera}
                      onChange={(e) => setCarrera(e.target.value)}
                      placeholder="Ej: Ingeniería Civil Industrial"
                      className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-400">Facultad</span>
                    <input
                      type="text"
                      maxLength={90}
                      value={facultad}
                      onChange={(e) => setFacultad(e.target.value)}
                      placeholder="Ej: Ingeniería y Ciencias"
                      className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Disciplinas en las que buscas equipo *
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DISCIPLINES.map((d) => {
                      const active = selectedDisciplines.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => toggleDiscipline(d.id)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? 'border-[#707ef9] bg-[#707ef9]/20 text-white'
                              : 'border-white/[0.08] bg-[#06070b] text-slate-400 hover:text-white'
                          }`}
                        >
                          {d.nombreCorto}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-400">
                      Posiciones (separadas por coma) *
                    </span>
                    <input
                      type="text"
                      required
                      value={positionsInput}
                      onChange={(e) => setPositionsInput(e.target.value)}
                      placeholder="Ej: Mediocampista, Lateral derecho"
                      className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {POSITION_SUGGESTIONS.slice(0, 8).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => {
                          const existing = positionsInput
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          if (!existing.includes(pos)) {
                            setPositionsInput([...existing, pos].join(', '));
                          }
                        }}
                        className="rounded border border-white/[0.07] bg-white/[0.02] px-2 py-0.5 text-[10px] text-slate-400 hover:text-white"
                      >
                        + {pos}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-400">Disponibilidad horaria</span>
                    <input
                      type="text"
                      maxLength={140}
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value)}
                      placeholder="Ej: Lunes a viernes desde 17:30"
                      className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-400">Estado de búsqueda</span>
                    <select
                      value={listingStatus}
                      onChange={(e) => setListingStatus(e.target.value as FreeAgentStatus)}
                      className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white"
                    >
                      <option value="disponible">Disponible</option>
                      <option value="en_prueba">En pruebas</option>
                      <option value="fichado">Ya fichado (ocultar)</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Experiencia y perfil deportivo
                  </span>
                  <textarea
                    rows={3}
                    maxLength={380}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Cuenta brevemente tu experiencia en torneos anteriores, pierna hábil o altura…"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] p-2.5 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Contacto privado (Instagram, WhatsApp o correo UFRO — solo visible para delegados)
                  </span>
                  <input
                    type="text"
                    maxLength={140}
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder="Ej: @tu_usuario o +56 9 XXXX XXXX"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={esSeleccionadoUfro}
                    onChange={(e) => setEsSeleccionadoUfro(e.target.checked)}
                    className="accent-[#707ef9]"
                  />
                  Soy Seleccionado/a Universitario UFRO (importante para cupos por equipo)
                </label>

                <button
                  type="submit"
                  disabled={savingListing}
                  className="w-full rounded-lg bg-[#707ef9] py-2.5 text-xs font-semibold text-white transition hover:bg-[#5e6df0] disabled:opacity-60"
                >
                  {savingListing ? 'Guardando ficha…' : 'Guardar y publicar ficha'}
                </button>
              </form>

              {/* Invitations Box */}
              <div className="rounded-xl border border-white/[0.08] bg-[#0c0d13] p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-white">Invitaciones</h3>
                  <p className="text-xs text-slate-400">
                    Invitaciones recibidas de equipos o enviadas desde tu delegación.
                  </p>
                </div>

                {invitations.length === 0 ? (
                  <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-6 text-center text-xs text-slate-400">
                    Aún no tienes invitaciones registradas.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {invitations.map((inv) => {
                      const isIncoming = inv.studentUid === currentUser.uid;
                      return (
                        <div
                          key={inv.id}
                          className="rounded-lg border border-white/[0.08] bg-[#08090f] p-3.5 space-y-2.5 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-white">
                                {isIncoming
                                  ? `${inv.teamName} te invitó`
                                  : `Enviada a ${inv.studentName}`}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {DISCIPLINE_MAP[inv.disciplineId]?.nombreCorto} ·{' '}
                                {isIncoming ? `De ${inv.invitedByName}` : inv.teamName}
                              </div>
                            </div>
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                inv.status === 'aceptada'
                                  ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300'
                                  : inv.status === 'pendiente'
                                  ? 'border-[#707ef9]/35 bg-[#707ef9]/15 text-[#c7ceff]'
                                  : 'border-white/[0.1] bg-white/[0.04] text-slate-400'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </div>

                          <p className="text-slate-300">“{inv.message}”</p>

                          {inv.status === 'pendiente' && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {isIncoming ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleRespondInvitation(inv.id, 'accept')}
                                    className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    Aceptar invitación
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleRespondInvitation(inv.id, 'decline')}
                                    className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.08]"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                    Declinar
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleRespondInvitation(inv.id, 'cancel')}
                                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-400 hover:text-white"
                                >
                                  Cancelar invitación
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
          )}
        </>
      )}
    </div>
  );
};
