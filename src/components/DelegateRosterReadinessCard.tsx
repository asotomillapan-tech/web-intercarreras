import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  computeTeamRosterReadiness,
  type ReadinessTrafficLight,
} from '../domain/rosterReadinessEngine';
import type {
  DisciplineFormatConfig,
  Match,
  Player,
  Team,
} from '../types/tournament';

interface DelegateRosterReadinessCardProps {
  team: Team;
  teamPlayers: Player[];
  seasonMatches: Match[];
  disciplineConfig?: DisciplineFormatConfig;
  onSelectPlayerToEdit?: (player: Player) => void;
}

type ReadinessFilter = 'all' | 'red' | 'yellow' | 'green';

const STATUS_META: Record<
  ReadinessTrafficLight,
  { label: string; dotClass: string; badgeClass: string; textClass: string }
> = {
  green: {
    label: 'Habilitado',
    dotClass: 'bg-emerald-400',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300',
    textClass: 'text-emerald-300',
  },
  yellow: {
    label: 'Con pendientes',
    dotClass: 'bg-amber-400',
    badgeClass: 'border-amber-500/30 bg-amber-500/12 text-amber-300',
    textClass: 'text-amber-300',
  },
  red: {
    label: 'Bloqueado',
    dotClass: 'bg-rose-400',
    badgeClass: 'border-rose-500/30 bg-rose-500/12 text-rose-300',
    textClass: 'text-rose-300',
  },
};

export const DelegateRosterReadinessCard: React.FC<DelegateRosterReadinessCardProps> = ({
  team,
  teamPlayers,
  seasonMatches,
  disciplineConfig,
  onSelectPlayerToEdit,
}) => {
  const [filter, setFilter] = useState<ReadinessFilter>('all');

  const report = useMemo(
    () =>
      computeTeamRosterReadiness({
        team,
        teamPlayers,
        seasonMatches,
        disciplineConfig,
      }),
    [team, teamPlayers, seasonMatches, disciplineConfig]
  );

  const playerMap = useMemo(
    () => new Map(teamPlayers.map((p) => [p.id, p])),
    [teamPlayers]
  );

  const visiblePlayers = useMemo(() => {
    if (filter === 'all') return report.players;
    return report.players.filter((p) => p.status === filter);
  }, [report.players, filter]);

  const overallMeta = STATUS_META[report.overallStatus];

  return (
    <section className="rounded-xl border border-white/[0.08] bg-[#0c0d13] p-5 space-y-4">
      {/* Header & traffic light summary */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            {report.overallStatus === 'green' ? (
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            ) : report.overallStatus === 'yellow' ? (
              <AlertTriangle className="h-4 w-4 text-amber-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-rose-400" />
            )}
            <h3 className="text-sm font-bold text-white">
              Semáforo de Habilitación Pre-Torneo
            </h3>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${overallMeta.badgeClass}`}
            >
              {report.overallStatus === 'green'
                ? 'Plantel listo'
                : report.overallStatus === 'yellow'
                ? 'Revisar observaciones'
                : 'Requisitos pendientes'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Revisión automática de RUT, fecha de nacimiento, correo UFRO, dorsal único, foto para QR y sanciones vigentes.
          </p>
        </div>

        <div className="flex items-center gap-4 text-right">
          <div>
            <div className="text-[11px] text-slate-400">Seleccionados UFRO</div>
            <div
              className={`text-sm font-bold tabular-nums ${
                report.seleccionadosCount > report.maxSeleccionados
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {report.seleccionadosCount} / {report.maxSeleccionados}
            </div>
          </div>
          <div className="h-7 w-px bg-white/[0.08]" />
          <div>
            <div className="text-[11px] text-slate-400">Habilitación total</div>
            <div className={`text-lg font-extrabold tabular-nums ${overallMeta.textClass}`}>
              {report.readinessPct}%
            </div>
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="space-y-1.5">
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06] flex">
          {report.totalPlayers > 0 && (
            <>
              <div
                className="h-full bg-emerald-400 transition-all"
                style={{ width: `${(report.readyCount / report.totalPlayers) * 100}%` }}
              />
              <div
                className="h-full bg-amber-400 transition-all"
                style={{ width: `${(report.warningCount / report.totalPlayers) * 100}%` }}
              />
              <div
                className="h-full bg-rose-500 transition-all"
                style={{ width: `${(report.blockedCount / report.totalPlayers) * 100}%` }}
              />
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
          <span>
            <strong className="text-emerald-300">{report.readyCount}</strong> listos ·{' '}
            <strong className="text-amber-300">{report.warningCount}</strong> con observaciones ·{' '}
            <strong className="text-rose-300">{report.blockedCount}</strong> bloqueados (de{' '}
            {report.totalPlayers})
          </span>
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'all', label: `Todos (${report.totalPlayers})` },
                { id: 'red', label: `Bloqueados (${report.blockedCount})` },
                { id: 'yellow', label: `Obs. (${report.warningCount})` },
                { id: 'green', label: `Listos (${report.readyCount})` },
              ] as Array<{ id: ReadinessFilter; label: string }>
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                  filter === btn.id
                    ? 'bg-white/[0.12] text-white'
                    : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Team-level blockers/warnings */}
      {(report.teamBlockers.length > 0 || report.teamWarnings.length > 0) && (
        <div className="space-y-1.5 rounded-lg border border-white/[0.08] bg-[#08090f] p-3 text-xs">
          {report.teamBlockers.map((msg) => (
            <div key={msg} className="flex items-start gap-2 text-rose-300">
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{msg}</span>
            </div>
          ))}
          {report.teamWarnings.map((msg) => (
            <div key={msg} className="flex items-start gap-2 text-amber-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{msg}</span>
            </div>
          ))}
        </div>
      )}

      {/* Player checklist */}
      {visiblePlayers.length === 0 ? (
        <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-4 text-center text-xs text-slate-400">
          {report.totalPlayers === 0
            ? 'Aún no hay jugadores registrados en este plantel.'
            : 'No hay jugadores en esta categoría del semáforo.'}
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.06] rounded-lg border border-white/[0.07] bg-[#08090f]">
          {visiblePlayers.map((item) => {
            const meta = STATUS_META[item.status];
            const originalPlayer = playerMap.get(item.playerId);
            return (
              <div
                key={item.playerId}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`} />
                  <span className="w-7 shrink-0 font-mono text-[11px] font-bold text-slate-400 tabular-nums">
                    #{item.dorsal || '–'}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <span className="truncate">{item.fullName}</span>
                      {!item.hasPhoto && (
                        <span title="Sin foto oficial" className="inline-flex">
                          <Camera className="h-3 w-3 shrink-0 text-amber-400" />
                        </span>
                      )}
                    </div>
                    {item.blockers.length > 0 || item.warnings.length > 0 ? (
                      <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px]">
                        {item.blockers.map((b) => (
                          <span key={b} className="text-rose-300">
                            • {b}
                          </span>
                        ))}
                        {item.warnings.map((w) => (
                          <span key={w} className="text-amber-300">
                            • {w}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        Documentación y dorsal completos
                      </div>
                    )}
                  </div>
                </div>

                {onSelectPlayerToEdit && originalPlayer && item.status !== 'green' && (
                  <button
                    type="button"
                    onClick={() => onSelectPlayerToEdit(originalPlayer)}
                    className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-[#707ef9] hover:text-white"
                  >
                    Completar
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
