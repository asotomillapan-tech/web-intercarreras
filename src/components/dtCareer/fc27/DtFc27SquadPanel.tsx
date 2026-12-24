import { useState } from 'react';
import { Flame, ShieldAlert, Sparkles, Trash2, UserPlus } from 'lucide-react';
import type { DtCareerState, DtDevelopmentPlanId } from '../../../domain/dtCareer/types';
import {
  DEVELOPMENT_PLAN_CATALOG,
  getSharpnessOvrDelta,
  getSharpnessValue,
} from '../../../domain/dtCareer/fc27Features';

interface DtFc27SquadPanelProps {
  state: DtCareerState;
  onAssignDevelopmentPlan: (playerId: string, planId: DtDevelopmentPlanId) => void;
  onPromoteProspect: (prospectId: string) => { ok: boolean; reason?: string };
  onReleaseProspect: (prospectId: string) => void;
}

export function DtFc27SquadPanel({
  state,
  onAssignDevelopmentPlan,
  onPromoteProspect,
  onReleaseProspect,
}: DtFc27SquadPanelProps) {
  const [academyMsg, setAcademyMsg] = useState<string | null>(null);
  const squad = state.players
    .filter((p) => p.teamId === state.userClubId)
    .sort((a, b) => b.ovr - a.ovr);
  const prospects = state.youthAcademy ?? [];

  return (
    <div className="space-y-5">
      {/* Sharpness, Discipline Cards & Development Plans */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-300" />
            <h3 className="text-sm font-semibold text-white">
              Ritmo, Disciplina y Planes de Desarrollo
            </h3>
          </div>
          <span className="text-[11px] text-zinc-400">
            3 amarillas = 1 fecha de suspensión · Ritmo ajusta OVR (-3 a +3)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
          {squad.map((p) => {
            const sharp = getSharpnessValue(p);
            const delta = getSharpnessOvrDelta(p);
            const yellows = p.yellowCardsSeason ?? 0;
            const susp = p.suspendedMatchesRemaining ?? 0;
            return (
              <div
                key={p.id}
                className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      #{p.dorsal} {p.name}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {p.position} · OVR {p.ovr} · Pot {p.potential}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                        delta > 0
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : delta < 0
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-white/[0.06] text-zinc-300'
                      }`}
                    >
                      Ritmo {sharp} ({delta >= 0 ? `+${delta}` : delta})
                    </span>
                    {yellows > 0 && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300">
                        {yellows} TA
                      </span>
                    )}
                    {susp > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                        <ShieldAlert className="w-3 h-3" /> {susp}F
                      </span>
                    )}
                  </div>
                </div>
                <select
                  value={p.developmentPlan?.id ?? 'BALANCEADO'}
                  onChange={(e) =>
                    onAssignDevelopmentPlan(p.id, e.target.value as DtDevelopmentPlanId)
                  }
                  className="w-full rounded-lg bg-[#0c0c10] border border-white/[0.1] px-2.5 py-1.5 text-[11px] text-zinc-200 focus:border-[#707ef9] focus:outline-none"
                >
                  {DEVELOPMENT_PLAN_CATALOG.map((plan) => (
                    <option key={plan.id} value={plan.id} className="bg-[#0c0c10]">
                      Plan: {plan.label} ({plan.weeks} sem.)
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </div>

      {/* Continuous Youth Academy */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#a5b0ff]" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Cantera Continua · Academia de Mechones
              </h3>
              <p className="text-[11px] text-zinc-400">
                Reportes mensuales que afinan el rango de OVR y potencial antes de promover.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-zinc-400">
            {prospects.length} prospecto(s)
          </span>
        </div>

        {academyMsg && (
          <p className="text-xs px-3 py-2 rounded-xl bg-white/[0.06] text-zinc-200 border border-white/[0.1]">
            {academyMsg}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {prospects.map((y) => (
            <div
              key={y.id}
              className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-2.5"
            >
              <div>
                <p className="text-xs font-semibold text-white">{y.name}</p>
                <p className="text-[11px] text-zinc-400">
                  {y.position} · {y.age} años · {y.career}
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                <span className="px-2 py-0.5 rounded bg-white/[0.06] text-zinc-200">
                  OVR {y.ovrMin}–{y.ovrMax}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#707ef9]/20 text-[#c8ceff]">
                  POT {y.potMin}–{y.potMax}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const res = onPromoteProspect(y.id);
                    setAcademyMsg(
                      res.ok
                        ? `${y.name} promovido al primer equipo.`
                        : res.reason ?? 'No se pudo promover.'
                    );
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-[#050507] text-[11px] font-semibold cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" /> Promover
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onReleaseProspect(y.id);
                    setAcademyMsg(`${y.name} liberado de la cantera.`);
                  }}
                  aria-label={`Liberar a ${y.name}`}
                  className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
          {prospects.length === 0 && (
            <p className="text-xs text-zinc-500 col-span-full py-3 text-center">
              Sin prospectos por ahora. Avanza un mes en el calendario para recibir el nuevo informe de ojeadores.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
