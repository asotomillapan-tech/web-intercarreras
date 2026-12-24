import { AlertTriangle, Award, Bookmark, Eye, Play, ShieldAlert, Star, Target, Users } from 'lucide-react';
import type { DtCareerState, DtHubTab, DtMatch } from '../../../domain/dtCareer/types';
import {
  evaluateBoardObjectives,
  getShortlistAlerts,
  isPlayerSuspended,
  STAFF_ROLE_LABELS,
} from '../../../domain/dtCareer/fc27Features';

interface DtFc27CentralWidgetsProps {
  state: DtCareerState;
  nextMatch: DtMatch | null;
  onNavigateTab: (tab: DtHubTab) => void;
  onPlayKeyMoments: (matchId: string) => void;
}

export function DtFc27CentralWidgets({
  state,
  nextMatch,
  onNavigateTab,
  onPlayKeyMoments,
}: DtFc27CentralWidgetsProps) {
  const objectives = state.boardObjectives?.length
    ? state.boardObjectives
    : evaluateBoardObjectives(state);
  const userSquad = state.players.filter((p) => p.teamId === state.userClubId);
  const suspendedCount = userSquad.filter((p) => isPlayerSuspended(p)).length;
  const activeScouts = (state.scoutingAssignments ?? []).filter((a) => !a.completed);
  const shortlistAlerts = getShortlistAlerts(state);
  const seasonsAtClub = state.seasonsAtCurrentClub ?? 1;
  const staff = state.staff ?? [];
  const midOffers = state.midSeasonJobOffers ?? [];

  return (
    <div className="space-y-4">
      {/* Row 1: Tenure + Quick Momentos Clave + Alerts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Tenure & Club Status */}
        <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-[0.08em] text-[#a5b0ff] font-medium">
              Ciclo actual
            </span>
            <Award className="w-4 h-4 text-[#a5b0ff]" />
          </div>
          <div>
            <p className="text-xl font-semibold text-white tabular-nums">
              Temporada #{seasonsAtClub}
            </p>
            <p className="text-[11px] text-zinc-400">
              {seasonsAtClub === 1
                ? 'Primer año al mando del banquillo'
                : `Continuidad consolidada (${seasonsAtClub} años en el club)`}
            </p>
          </div>
        </div>

        {/* Play the Moments launcher */}
        <div className="rounded-2xl bg-[#707ef9]/12 border border-[#707ef9]/35 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-[0.08em] text-[#c8ceff] font-medium">
              Simulación rápida FC 27
            </span>
            <Play className="w-4 h-4 text-[#c8ceff]" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-white">Momentos Clave</p>
              <p className="text-[11px] text-zinc-300">
                {nextMatch ? nextMatch.roundLabel : 'Sin partido pendiente'}
              </p>
            </div>
            {nextMatch && (
              <button
                type="button"
                onClick={() => onPlayKeyMoments(nextMatch.id)}
                className="shrink-0 px-3 py-2 rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-[11px] font-bold transition-colors cursor-pointer"
              >
                Jugar
              </button>
            )}
          </div>
        </div>

        {/* Pending Alerts tile */}
        <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-[0.08em] text-amber-300 font-medium">
              Alertas pendientes
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-300" />
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {suspendedCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('plantilla')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 cursor-pointer"
              >
                <ShieldAlert className="w-3 h-3" /> {suspendedCount} susp.
              </button>
            )}
            {activeScouts.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('traspasos')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-200 cursor-pointer"
              >
                <Eye className="w-3 h-3" /> {activeScouts.length} ojeos
              </button>
            )}
            {shortlistAlerts.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('traspasos')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-200 cursor-pointer"
              >
                <Bookmark className="w-3 h-3" /> {shortlistAlerts.length} presec.
              </button>
            )}
            {midOffers.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('gestion')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 cursor-pointer"
              >
                <Users className="w-3 h-3" /> {midOffers.length} oferta(s) DT
              </button>
            )}
            {suspendedCount === 0 && activeScouts.length === 0 && shortlistAlerts.length === 0 && midOffers.length === 0 && (
              <span className="text-zinc-500">Todo en orden en el plantel.</span>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Live Board Objectives progress strip */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#a5b0ff]" />
            <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-white">
              Objetivos de Directiva en vivo
            </h4>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('gestion')}
            className="text-[11px] text-[#a5b0ff] hover:text-white transition-colors cursor-pointer"
          >
            Ver gestión y staff →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {objectives.slice(0, 4).map((obj) => {
            const barColor =
              obj.status === 'CUMPLIDO'
                ? 'bg-emerald-400'
                : obj.status === 'EN_RIESGO' || obj.status === 'FALLADO'
                  ? 'bg-rose-400'
                  : 'bg-[#707ef9]';
            return (
              <div
                key={obj.id}
                className="rounded-xl bg-[#111117] border border-white/[0.06] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-white truncate">{obj.title}</span>
                  <span className="text-[10px] font-mono tabular-nums text-zinc-400">
                    {obj.progressPct}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${Math.max(4, obj.progressPct)}%` }}
                  />
                </div>
                <p className="text-[10px] text-zinc-400 truncate">{obj.detail}</p>
              </div>
            );
          })}
        </div>

        {staff.length > 0 && (
          <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
            <span className="text-zinc-500">Cuerpo técnico:</span>
            {staff.map((m) => (
              <span key={m.id} className="inline-flex items-center gap-1 text-zinc-300">
                <span>{STAFF_ROLE_LABELS[m.role]}</span>
                <span className="inline-flex items-center text-amber-300 font-mono">
                  <Star className="w-3 h-3 fill-amber-300 mr-0.5" />
                  {m.stars}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
