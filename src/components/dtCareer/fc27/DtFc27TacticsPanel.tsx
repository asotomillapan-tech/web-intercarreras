import { AlertTriangle, Cpu, Sparkles } from 'lucide-react';
import type { DtCareerState, DtFcIqRole, DtPlayer, DtPlayerAttributes } from '../../../domain/dtCareer/types';
import {
  computeRoleAffinity,
  computeTacticalFamiliarity,
  getDefaultRoleForPlayer,
  getRolesForPosition,
  getStaffStars,
  isPlayerSuspended,
  positionToGroup,
} from '../../../domain/dtCareer/fc27Features';

interface DtFc27TacticsPanelProps {
  state: DtCareerState;
  onAssignRole: (playerId: string, role: DtFcIqRole) => void;
  onBatchAssignRoles?: (assignments: Array<{ playerId: string; role: DtFcIqRole }>) => void;
}

const ATTR_SHORT: Record<keyof DtPlayerAttributes, string> = {
  pace: 'RIT',
  shooting: 'TIR',
  passing: 'PAS',
  dribbling: 'REG',
  defending: 'DEF',
  physical: 'FIS',
};

const GROUP_BADGE: Record<'ARQ' | 'DEF' | 'MED' | 'DEL', string> = {
  ARQ: 'bg-amber-500/15 text-amber-200 border-amber-400/35',
  DEF: 'bg-sky-500/15 text-sky-200 border-sky-400/35',
  MED: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35',
  DEL: 'bg-rose-500/15 text-rose-200 border-rose-400/35',
};

export function DtFc27TacticsPanel({
  state,
  onAssignRole,
  onBatchAssignRoles,
}: DtFc27TacticsPanelProps) {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;

  const starters = userClub.tactics.starterIds
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const assistantStars = getStaffStars(state, 'ASISTENTE');
  const familiarity = computeTacticalFamiliarity(userClub, starters, assistantStars);
  const suspendedStarters = starters.filter((p) => isPlayerSuspended(p));

  const roleStats = starters.reduce(
    (acc, p) => {
      const roles = getRolesForPosition(p.position);
      const validSaved =
        p.assignedRole && roles.some((r) => r.id === p.assignedRole)
          ? p.assignedRole
          : getDefaultRoleForPlayer(p);
      const { affinity } = computeRoleAffinity(p, validSaved);
      if (affinity === '++') acc.plusPlus += 1;
      else if (affinity === '+') acc.plus += 1;
      return acc;
    },
    { plusPlus: 0, plus: 0 }
  );

  const handleOptimizeAllRoles = () => {
    const assignments = starters.map((p) => ({
      playerId: p.id,
      role: getDefaultRoleForPlayer(p),
    }));
    if (onBatchAssignRoles) {
      onBatchAssignRoles(assignments);
    } else {
      for (const a of assignments) onAssignRole(a.playerId, a.role);
    }
  };

  const goalkeeper = starters.find((p) => positionToGroup(p.position) === 'ARQ') ?? null;
  const outfield = goalkeeper ? starters.filter((p) => p.id !== goalkeeper.id) : starters;

  const renderRoleCard = (p: DtPlayer, wide = false) => {
    const group = positionToGroup(p.position);
    const roles = getRolesForPosition(p.position);
    const hasMismatchSaved = Boolean(p.assignedRole && !roles.some((r) => r.id === p.assignedRole));
    const currentRole =
      p.assignedRole && !hasMismatchSaved ? p.assignedRole : getDefaultRoleForPlayer(p);
    const activeAff = computeRoleAffinity(p, currentRole);
    const activeBadgeClass =
      activeAff.affinity === '++'
        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
        : activeAff.affinity === '+'
          ? 'bg-[#707ef9]/20 text-[#c8ceff] border-[#707ef9]/40'
          : 'bg-white/[0.06] text-zinc-300 border-white/[0.12]';

    return (
      <div
        key={p.id}
        className={`rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-2.5 ${
          wide ? 'flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:space-y-0' : ''
        }`}
      >
        <div className={`flex items-center justify-between gap-2 ${wide ? 'sm:min-w-[230px]' : ''}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${GROUP_BADGE[group]}`}
            >
              {group === 'ARQ' ? 'POR' : group}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                #{p.dorsal} {p.name}
              </p>
              <p className="text-[11px] text-zinc-400 tabular-nums">
                {p.position} · OVR {p.ovr}
                {hasMismatchSaved && (
                  <span className="ml-1.5 text-amber-300">· Rol corregido</span>
                )}
              </p>
            </div>
          </div>
          <span
            className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${activeBadgeClass}`}
          >
            {activeAff.label}
          </span>
        </div>

        {/* Interactive Role Selector Buttons */}
        <div
          className={`grid gap-1.5 ${
            wide
              ? 'grid-cols-2 sm:w-[360px]'
              : roles.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-3'
          }`}
        >
          {roles.map((r) => {
            const isSelected = currentRole === r.id;
            const aff = computeRoleAffinity(p, r.id);
            const attrHint = r.keyAttrs.map((k) => ATTR_SHORT[k]).join('·');
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onAssignRole(p.id, r.id)}
                className={`rounded-lg px-2 py-2 border text-left transition-all cursor-pointer ${
                  isSelected
                    ? aff.affinity === '++'
                      ? 'bg-emerald-500/18 border-emerald-400/55 text-white'
                      : 'bg-[#707ef9]/22 border-[#707ef9] text-white'
                    : 'bg-[#09090d] border-white/[0.08] text-zinc-400 hover:text-zinc-200 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold truncate">{r.label}</span>
                  <span
                    className={`text-[9px] font-mono font-bold shrink-0 ${
                      aff.affinity === '++'
                        ? 'text-emerald-300'
                        : aff.affinity === '+'
                          ? 'text-[#c8ceff]'
                          : 'text-zinc-500'
                    }`}
                  >
                    {aff.affinity === '++' ? '++' : aff.affinity === '+' ? '+' : '—'}
                  </span>
                </div>
                <p className="text-[9px] font-mono text-zinc-500 mt-0.5 truncate">{attrHint}</p>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#707ef9]/15 border border-[#707ef9]/35 flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4 text-[#a5b0ff]" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">
              Roles Tácticos y Familiaridad
            </h3>
            <p className="text-[11px] text-zinc-400">
              Un clic asigna el rol de cada titular ·{' '}
              <span className="text-emerald-300 font-medium">{roleStats.plusPlus} Rol++</span> ·{' '}
              <span className="text-[#c8ceff] font-medium">{roleStats.plus} Rol+</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 min-w-[190px]">
            <span className="text-[11px] text-zinc-400">Familiaridad</span>
            <div className="flex-1 h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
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

          <button
            type="button"
            onClick={handleOptimizeAllRoles}
            className="min-h-[34px] px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
            <span>Optimizar roles ++</span>
          </button>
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

      {/* Goalkeeper featured strip + symmetric 3x2 outfield grid */}
      <div className="space-y-2.5">
        {goalkeeper && renderRoleCard(goalkeeper, true)}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {outfield.map((p) => renderRoleCard(p, false))}
        </div>
      </div>
    </div>
  );
}
