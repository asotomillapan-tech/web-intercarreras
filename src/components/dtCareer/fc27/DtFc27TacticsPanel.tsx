import { AlertTriangle, Cpu } from 'lucide-react';
import type { DtCareerState, DtFcIqRole } from '../../../domain/dtCareer/types';
import {
  computeRoleAffinity,
  computeTacticalFamiliarity,
  getDefaultRoleForPlayer,
  getRolesForPosition,
  getStaffStars,
  isPlayerSuspended,
} from '../../../domain/dtCareer/fc27Features';

interface DtFc27TacticsPanelProps {
  state: DtCareerState;
  onAssignRole: (playerId: string, role: DtFcIqRole) => void;
}

export function DtFc27TacticsPanel({ state, onAssignRole }: DtFc27TacticsPanelProps) {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;

  const starters = userClub.tactics.starterIds
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const assistantStars = getStaffStars(state, 'ASISTENTE');
  const familiarity = computeTacticalFamiliarity(userClub, starters, assistantStars);
  const suspendedStarters = starters.filter((p) => isPlayerSuspended(p));

  return (
    <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#a5b0ff]" />
          <div>
            <h3 className="text-sm font-semibold text-white">
              FC IQ · Roles Tácticos y Familiaridad
            </h3>
            <p className="text-[11px] text-zinc-400">
              Asigna roles ++ / + según el perfil real de cada titular para potenciar la simulación.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 min-w-[180px]">
          <span className="text-[11px] text-zinc-400">Familiaridad</span>
          <div className="flex-1 h-2 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className={`h-full rounded-full ${
                familiarity >= 80
                  ? 'bg-emerald-400'
                  : familiarity >= 58
                    ? 'bg-[#707ef9]'
                    : 'bg-amber-400'
              }`}
              style={{ width: `${familiarity}%` }}
            />
          </div>
          <span className="text-xs font-mono font-semibold text-white tabular-nums">
            {familiarity}%
          </span>
        </div>
      </div>

      {suspendedStarters.length > 0 && (
        <div className="rounded-xl bg-rose-500/12 border border-rose-400/35 px-3.5 py-2.5 flex items-center gap-2 text-xs text-rose-200">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Titular(es) suspendido(s) por tarjetas:{' '}
            <strong>{suspendedStarters.map((p) => p.name).join(', ')}</strong>. Reemplázalos en el once antes del partido.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {starters.map((p) => {
          const roles = getRolesForPosition(p.position);
          const currentRole = p.assignedRole ?? getDefaultRoleForPlayer(p);
          const { affinity, label } = computeRoleAffinity(p, currentRole);
          const badgeClass =
            affinity === '++'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
              : affinity === '+'
                ? 'bg-[#707ef9]/20 text-[#c8ceff] border-[#707ef9]/35'
                : affinity === 'MISMATCH'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-400/30'
                  : 'bg-white/[0.06] text-zinc-300 border-white/[0.1]';
          return (
            <div
              key={p.id}
              className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    #{p.dorsal} {p.name}
                  </p>
                  <p className="text-[11px] text-zinc-400">{p.position} · OVR {p.ovr}</p>
                </div>
                <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeClass}`}>
                  {label}
                </span>
              </div>
              <select
                value={currentRole}
                onChange={(e) => onAssignRole(p.id, e.target.value as DtFcIqRole)}
                className="w-full rounded-lg bg-[#0c0c10] border border-white/[0.1] px-2.5 py-1.5 text-[11px] text-zinc-200 focus:border-[#707ef9] focus:outline-none"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id} className="bg-[#0c0c10]">
                    {r.label} ({r.shortLabel})
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
    </div>
  );
}
