import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import { DISCIPLINES, DISCIPLINE_MAP } from '../data/ufroSeed';
import {
  generateConflictFreeFixture,
  type FixtureGroupMode,
} from '../domain/fixtureGeneratorEngine';
import {
  fetchScheduleProposals,
  respondScheduleProposal,
} from '../services/repositories/tournamentFeaturesRepository';
import type {
  DisciplineId,
  Match,
  MatchScheduleProposal,
  Team,
  TournamentState,
} from '../types/tournament';

interface FixtureGeneratorPanelProps {
  state: TournamentState;
  onAddMatch: (match: Match) => void;
  onUpdateMatch: (match: Match) => void;
  onUpdateTeam?: (team: Team) => void;
}

const WEEKDAY_OPTIONS = [
  { idx: 1, label: 'Lun' },
  { idx: 2, label: 'Mar' },
  { idx: 3, label: 'Mié' },
  { idx: 4, label: 'Jue' },
  { idx: 5, label: 'Vie' },
  { idx: 6, label: 'Sáb' },
  { idx: 0, label: 'Dom' },
];

export function FixtureGeneratorPanel({
  state,
  onAddMatch,
  onUpdateMatch,
  onUpdateTeam,
}: FixtureGeneratorPanelProps) {
  const [disciplineId, setDisciplineId] = useState<DisciplineId>('f7-h-1');
  const config = state.configs[disciplineId];
  const meta = DISCIPLINE_MAP[disciplineId];

  const [groupMode, setGroupMode] = useState<FixtureGroupMode>('keep_existing');
  const [numGroups, setNumGroups] = useState<number>(config.numGrupos || 2);
  const [legs, setLegs] = useState<1 | 2>(1);
  const [startDate, setStartDate] = useState<string>(() => {
    const base = state.seasonLaunchDateISO?.slice(0, 10);
    return base && /^\d{4}-\d{2}-\d{2}$/.test(base) ? base : `${state.temporada || '2027'}-04-12`;
  });
  const [allowedWeekdays, setAllowedWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [timeSlotsText, setTimeSlotsText] = useState('17:30, 18:30, 19:30, 20:30');
  const [courtsText, setCourtsText] = useState(meta.sedePrincipal || 'Cancha 1 UFRO');
  const [minRestDays, setMinRestDays] = useState<number>(2);
  const [seedOffset, setSeedOffset] = useState<number>(0);

  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Delegate schedule proposals inbox (admin view)
  const [proposals, setProposals] = useState<MatchScheduleProposal[]>([]);
  const [loadingProposals, setLoadingProposals] = useState(false);
  const [busyProposalId, setBusyProposalId] = useState<string | null>(null);

  useEffect(() => {
    setNumGroups(state.configs[disciplineId]?.numGrupos || 2);
    setCourtsText(DISCIPLINE_MAP[disciplineId]?.sedePrincipal || 'Cancha 1 UFRO');
  }, [disciplineId, state.configs]);

  useEffect(() => {
    let active = true;
    setLoadingProposals(true);
    fetchScheduleProposals(state.temporada)
      .then((list) => {
        if (active) setProposals(list);
      })
      .catch(() => {
        if (active) setProposals([]);
      })
      .finally(() => {
        if (active) setLoadingProposals(false);
      });
    return () => {
      active = false;
    };
  }, [state.temporada]);

  const teamMap = useMemo(() => new Map(state.teams.map((t) => [t.id, t])), [state.teams]);
  const disciplineTeams = useMemo(
    () => state.teams.filter((t) => t.disciplineId === disciplineId),
    [state.teams, disciplineId]
  );

  const timeSlots = useMemo(
    () =>
      timeSlotsText
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^\d{2}:\d{2}$/.test(s)),
    [timeSlotsText]
  );
  const courts = useMemo(
    () =>
      courtsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [courtsText]
  );

  const preview = useMemo(
    () =>
      generateConflictFreeFixture({
        disciplineId,
        temporada: state.temporada,
        teams: disciplineTeams,
        existingMatches: state.matches,
        groupMode,
        numGroups,
        legs,
        startDate,
        allowedWeekdays,
        timeSlots,
        courts,
        minDaysBetweenTeamMatches: minRestDays,
        seedOffset,
      }),
    [
      disciplineId,
      state.temporada,
      disciplineTeams,
      state.matches,
      groupMode,
      numGroups,
      legs,
      startDate,
      allowedWeekdays,
      timeSlots,
      courts,
      minRestDays,
      seedOffset,
    ]
  );

  const toggleWeekday = (idx: number) => {
    setAllowedWeekdays((prev) =>
      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort()
    );
  };

  const handlePublishFixture = async () => {
    if (preview.matches.length === 0) return;
    setPublishing(true);
    setFeedback(null);
    try {
      if (groupMode !== 'keep_existing' && onUpdateTeam) {
        for (const team of disciplineTeams) {
          const nextGroup = preview.teamGroupAssignments[team.id];
          if (nextGroup && nextGroup !== team.groupName) {
            onUpdateTeam({ ...team, groupName: nextGroup });
          }
        }
      }
      for (const m of preview.matches) {
        onAddMatch(m);
      }
      setFeedback({
        type: 'ok',
        text: `Se publicaron ${preview.matches.length} partidos sin conflictos para ${meta.nombre} (${preview.totalRounds} jornadas).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo publicar el fixture.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleRespondProposal = async (
    proposalId: string,
    action: 'accept' | 'reject'
  ) => {
    setBusyProposalId(proposalId);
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
            ? 'Propuesta aprobada y horario del partido actualizado oficialmente.'
            : 'Propuesta rechazada.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo responder la propuesta.',
      });
    } finally {
      setBusyProposalId(null);
    }
  };

  const pendingProposals = proposals.filter((p) => p.status === 'pendiente');

  return (
    <div className="space-y-8">
      {/* SECTION 1: FORMAT-ADJUSTABLE FIXTURE GENERATOR */}
      <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#a5b0ff] font-medium">
              <Sparkles className="w-4 h-4" />
              <span>Generador adaptable al formato de cada temporada</span>
            </div>
            <h2 className="font-display text-2xl font-medium text-white mt-1">
              Generador automático de fixture sin choques
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Ajusta modalidad de grupos, ruedas, días, canchas y descanso. Verifica conflictos de cancha y carrera contra todas las disciplinas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {groupMode === 'reshuffle_groups' && (
              <button
                type="button"
                onClick={() => setSeedOffset((s) => s + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-zinc-200 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Re-sortear grupos</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePublishFixture}
              disabled={publishing || preview.matches.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#050507] hover:bg-zinc-200 disabled:opacity-40 text-xs font-semibold cursor-pointer transition-colors"
            >
              {publishing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CalendarPlus className="w-4 h-4" />
              )}
              <span>Publicar {preview.matches.length} partidos</span>
            </button>
          </div>
        </div>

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

        {/* Controls Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="fx-disc" className="block text-xs text-zinc-400 mb-1.5">
              Disciplina
            </label>
            <select
              id="fx-disc"
              value={disciplineId}
              onChange={(e) => setDisciplineId(e.target.value as DisciplineId)}
              className="w-full rounded-xl bg-[#12121a] border border-white/[0.12] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#707ef9]"
            >
              {DISCIPLINES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fx-mode" className="block text-xs text-zinc-400 mb-1.5">
              Formato de fase regular
            </label>
            <select
              id="fx-mode"
              value={groupMode}
              onChange={(e) => setGroupMode(e.target.value as FixtureGroupMode)}
              className="w-full rounded-xl bg-[#12121a] border border-white/[0.12] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#707ef9]"
            >
              <option value="keep_existing">Usar grupos actuales</option>
              <option value="reshuffle_groups">Sortear grupos balanceados</option>
              <option value="single_league">Liga única (todos vs todos)</option>
            </select>
          </div>

          <div>
            <label htmlFor="fx-groups" className="block text-xs text-zinc-400 mb-1.5">
              Cantidad de grupos / Ruedas
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                id="fx-groups"
                type="number"
                min={1}
                max={8}
                disabled={groupMode !== 'reshuffle_groups'}
                value={numGroups}
                onChange={(e) => setNumGroups(Math.max(1, Math.min(8, Number(e.target.value) || 1)))}
                className="rounded-xl bg-[#12121a] border border-white/[0.12] px-3 py-2 text-xs text-white font-mono tabular-nums disabled:opacity-45"
              />
              <select
                aria-label="Cantidad de ruedas"
                value={legs}
                onChange={(e) => setLegs(Number(e.target.value) === 2 ? 2 : 1)}
                className="rounded-xl bg-[#12121a] border border-white/[0.12] px-2.5 py-2 text-xs text-white"
              >
                <option value={1}>1 rueda</option>
                <option value={2}>Ida y vuelta</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fx-start" className="block text-xs text-zinc-400 mb-1.5">
              Fecha inicio / Descanso (días)
            </label>
            <div className="grid grid-cols-3 gap-2">
              <input
                id="fx-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="col-span-2 rounded-xl bg-[#12121a] border border-white/[0.12] px-2.5 py-2 text-xs text-white tabular-nums"
              />
              <input
                aria-label="Días mínimos de descanso"
                type="number"
                min={0}
                max={14}
                value={minRestDays}
                onChange={(e) => setMinRestDays(Math.max(0, Math.min(14, Number(e.target.value) || 0)))}
                className="rounded-xl bg-[#12121a] border border-white/[0.12] px-2.5 py-2 text-xs text-white font-mono text-center tabular-nums"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="fx-courts" className="block text-xs text-zinc-400 mb-1.5">
              Canchas / Sedes disponibles (separadas por coma)
            </label>
            <input
              id="fx-courts"
              type="text"
              value={courtsText}
              onChange={(e) => setCourtsText(e.target.value)}
              placeholder="Cancha 1 UFRO, Cancha 2 UFRO"
              className="w-full rounded-xl bg-[#12121a] border border-white/[0.12] px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label htmlFor="fx-times" className="block text-xs text-zinc-400 mb-1.5">
              Bloques horarios (HH:MM)
            </label>
            <input
              id="fx-times"
              type="text"
              value={timeSlotsText}
              onChange={(e) => setTimeSlotsText(e.target.value)}
              placeholder="17:30, 18:30, 19:30"
              className="w-full rounded-xl bg-[#12121a] border border-white/[0.12] px-3 py-2 text-xs text-white font-mono"
            />
          </div>

          <div>
            <span className="block text-xs text-zinc-400 mb-1.5">Días habilitados</span>
            <div className="flex flex-wrap gap-1">
              {WEEKDAY_OPTIONS.map((d) => {
                const active = allowedWeekdays.includes(d.idx);
                return (
                  <button
                    key={d.idx}
                    type="button"
                    onClick={() => toggleWeekday(d.idx)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#707ef9] text-white'
                        : 'bg-white/[0.04] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Preview summary strip */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#101016] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-4 text-zinc-300">
            <span>
              Equipos: <strong className="text-white">{disciplineTeams.length}</strong>
            </span>
            <span>
              Partidos generados: <strong className="text-white">{preview.matches.length}</strong>
            </span>
            <span>
              Jornadas: <strong className="text-white">{preview.totalRounds}</strong>
            </span>
          </div>
          {preview.conflictsCount === 0 ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              0 conflictos detectados en todo el campus
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
              <AlertTriangle className="w-3.5 h-3.5" />
              {preview.conflictsCount} partido(s) sin cupo libre — agrega horarios o canchas
            </span>
          )}
        </div>

        {/* Preview list */}
        {disciplineTeams.length < 2 ? (
          <p className="text-xs text-zinc-400 py-4 text-center">
            Se necesitan al menos 2 equipos inscritos en {meta.nombre} ({state.temporada}) para generar un fixture.
          </p>
        ) : (
          <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.05] rounded-2xl border border-white/[0.07] bg-[#0e0e14]">
            {preview.matches.slice(0, 40).map((m) => {
              const home = teamMap.get(m.homeTeamId);
              const away = teamMap.get(m.awayTeamId);
              return (
                <div
                  key={m.id}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] text-[#a5b0ff] w-8 shrink-0">
                      J{m.jornada}
                    </span>
                    <span className="text-zinc-500 text-[11px] shrink-0">{m.groupName}</span>
                    <span className="font-medium text-white truncate">
                      {home?.nombre ?? m.homeTeamId} vs {away?.nombre ?? m.awayTeamId}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-zinc-400 tabular-nums shrink-0">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-zinc-500" />
                      {m.fecha} · {m.hora}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-zinc-500" />
                      {m.cancha}
                    </span>
                  </div>
                </div>
              );
            })}
            {preview.matches.length > 40 && (
              <div className="px-4 py-2.5 text-center text-[11px] text-zinc-500">
                Mostrando los primeros 40 de {preview.matches.length} partidos generados.
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 2: DELEGATE SCHEDULE PROPOSALS INBOX */}
      <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              Programación acordada por delegados ({pendingProposals.length} pendientes)
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Los delegados pueden proponer horarios desde su Portal; aquí puedes supervisar, aprobar o rechazar solicitudes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoadingProposals(true);
              fetchScheduleProposals(state.temporada)
                .then(setProposals)
                .catch(() => undefined)
                .finally(() => setLoadingProposals(false));
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] text-xs text-zinc-300 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingProposals ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        {proposals.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4">
            No hay solicitudes de programación registradas en la temporada {state.temporada}.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#0e0e14]">
            {proposals.map((p) => {
              const home = teamMap.get(p.homeTeamId);
              const away = teamMap.get(p.awayTeamId);
              return (
                <div
                  key={p.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-medium text-white">
                      {home?.nombre ?? p.homeTeamId} vs {away?.nombre ?? p.awayTeamId}
                    </p>
                    <p className="text-zinc-400 tabular-nums">
                      Propuesto: <strong className="text-zinc-200">{p.proposedFecha} · {p.proposedHora}</strong> · {p.proposedCancha}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Enviado por {p.proposedByName} · Estado:{' '}
                      <span className="text-zinc-300 font-medium capitalize">{p.status}</span>
                      {p.note ? ` · "${p.note}"` : ''}
                    </p>
                  </div>

                  {p.status === 'pendiente' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyProposalId === p.id}
                        onClick={() => handleRespondProposal(p.id, 'accept')}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#050507] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Aprobar</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyProposalId === p.id}
                        onClick={() => handleRespondProposal(p.id, 'reject')}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-red-500/20 text-zinc-300 hover:text-red-200 cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Rechazar</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
