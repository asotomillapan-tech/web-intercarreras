import { useMemo, useState } from 'react';
import { Briefcase, CheckCircle2, Star, Target, TrendingUp, Users, XCircle } from 'lucide-react';
import type {
  DtCareerState,
  DtExternalClubCandidate,
  DtJobApplicationResult,
  DtStaffRole,
} from '../../../domain/dtCareer/types';
import {
  buildDefaultStaff,
  evaluateBoardObjectives,
  STAFF_ROLE_LABELS,
} from '../../../domain/dtCareer/fc27Features';
import { ClubStars } from '../ClubStars';

interface DtFc27ManagementPanelProps {
  state: DtCareerState;
  allF7Candidates: DtExternalClubCandidate[];
  onUpgradeStaff: (role: DtStaffRole) => { ok: boolean; reason?: string };
  onApplyCrossBranchClub: (target: DtExternalClubCandidate) => DtJobApplicationResult;
}

export function DtFc27ManagementPanel({
  state,
  allF7Candidates,
  onUpgradeStaff,
  onApplyCrossBranchClub,
}: DtFc27ManagementPanelProps) {
  const [branchFilter, setBranchFilter] = useState<'ALL' | 'f7-h-1' | 'f7-h-2' | 'f7-h-3' | 'f7-m'>('ALL');
  const [staffFeedback, setStaffFeedback] = useState<string | null>(null);
  const [appResult, setAppResult] = useState<DtJobApplicationResult | null>(
    state.lastJobApplicationResult ?? null
  );

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const staff = state.staff?.length
    ? state.staff
    : buildDefaultStaff(userClub?.divisionLevel ?? 1);
  const objectives = state.boardObjectives?.length
    ? state.boardObjectives
    : evaluateBoardObjectives(state);

  const filteredCandidates = useMemo(() => {
    return allF7Candidates.filter((c) => {
      if (c.isCurrentClub) return false;
      if (branchFilter === 'ALL') return true;
      if (branchFilter === 'f7-m') return c.disciplineGroup === 'f7-m';
      const div = Number(branchFilter.slice(-1));
      return c.disciplineGroup === 'f7-h' && c.divisionLevel === div;
    });
  }, [allF7Candidates, branchFilter]);

  return (
    <div className="space-y-6">
      {/* Live Board Objectives */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#a5b0ff]" />
            <h3 className="text-sm font-semibold text-white">Objetivos de la Directiva</h3>
          </div>
          <span className="text-xs font-mono text-zinc-400 tabular-nums">
            Confianza: {userClub?.boardSatisfaction ?? 60}%
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {objectives.map((obj) => (
            <div key={obj.id} className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{obj.title}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                    obj.status === 'CUMPLIDO'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : obj.status === 'EN_RIESGO' || obj.status === 'FALLADO'
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-[#707ef9]/20 text-[#c8ceff]'
                  }`}
                >
                  {obj.status === 'CUMPLIDO' ? 'Cumplido' : obj.status === 'EN_RIESGO' ? 'En riesgo' : obj.status === 'FALLADO' ? 'Fallado' : 'En curso'}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full ${obj.status === 'CUMPLIDO' ? 'bg-emerald-400' : obj.status === 'EN_RIESGO' ? 'bg-rose-400' : 'bg-[#707ef9]'}`}
                  style={{ width: `${Math.max(4, obj.progressPct)}%` }}
                />
              </div>
              <p className="text-[11px] text-zinc-400">{obj.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Coaching Staff (★1–★5) */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#a5b0ff]" />
            <h3 className="text-sm font-semibold text-white">Cuerpo Técnico (Staff ★1–★5)</h3>
          </div>
          <span className="text-xs font-mono text-emerald-300 tabular-nums">
            Caja: ${(userClub?.budget ?? 0).toLocaleString('es-CL')}
          </span>
        </div>

        {staffFeedback && (
          <p className="text-xs px-3 py-2 rounded-xl bg-white/[0.06] text-zinc-200 border border-white/[0.1]">
            {staffFeedback}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {staff.map((m) => (
            <div key={m.id} className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-[0.06em] text-[#a5b0ff]">
                  {STAFF_ROLE_LABELS[m.role]}
                </p>
                <p className="text-xs font-semibold text-white">{m.name}</p>
                <div className="flex items-center gap-0.5 pt-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${s <= m.stars ? 'text-amber-300 fill-amber-300' : 'text-zinc-700'}`}
                    />
                  ))}
                </div>
                <p className="text-[11px] text-zinc-400 leading-snug pt-1">{m.specialty}</p>
              </div>
              {m.stars < 5 ? (
                <button
                  type="button"
                  onClick={() => {
                    const res = onUpgradeStaff(m.role);
                    setStaffFeedback(
                      res.ok
                        ? `${STAFF_ROLE_LABELS[m.role]} ascendido a ★${m.stars + 1}.`
                        : res.reason ?? 'No se pudo mejorar.'
                    );
                  }}
                  className="w-full py-2 rounded-lg bg-white hover:bg-zinc-200 text-[#050507] text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  Mejorar · ${m.upgradeCostClp.toLocaleString('es-CL')}
                </button>
              ) : (
                <span className="text-center text-[11px] font-medium text-emerald-300 py-1.5">
                  Nivel máximo ★5
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Cross-Branch F7 Job Market (1°, 2°, 3° División & Mujeres) */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#a5b0ff]" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Mercado de DTs · Solicitar trabajo en Fútbol 7
              </h3>
              <p className="text-[11px] text-zinc-400">
                Postula a cualquier club de 1°, 2°, 3° División Varones o Fútbol 7 Mujeres.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-zinc-300 tabular-nums">
            Reputación: {state.manager.reputation} · Títulos: {state.manager.titles.length}
          </span>
        </div>

        {appResult && (
          <div
            className={`rounded-xl p-3 border text-xs flex items-start gap-2 ${
              appResult.accepted
                ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
            }`}
          >
            {appResult.accepted ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{appResult.message}</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'ALL', label: 'Todos F7' },
            { id: 'f7-h-1', label: '1° División' },
            { id: 'f7-h-2', label: '2° División' },
            { id: 'f7-h-3', label: '3° División' },
            { id: 'f7-m', label: 'F7 Mujeres' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBranchFilter(tab.id as typeof branchFilter)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                branchFilter === tab.id
                  ? 'bg-white text-[#050507] border-white'
                  : 'bg-[#111117] text-zinc-300 border-white/[0.08] hover:border-white/25'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[360px] overflow-y-auto pr-1">
          {filteredCandidates.map((club) => {
            const label =
              club.disciplineGroup === 'f7-m'
                ? 'F7 Mujeres'
                : `${club.divisionLevel}° División`;
            return (
              <div
                key={club.id}
                className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{club.nombre}</p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400 mt-0.5">
                    <span>{label}</span>
                    <span aria-hidden="true">·</span>
                    <ClubStars
                      strengthOvr={club.strengthOvr}
                      allClubs={allF7Candidates.length > 0 ? allF7Candidates : state.clubs}
                      size="xs"
                      showNumeric
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const result = onApplyCrossBranchClub(club);
                    setAppResult(result);
                  }}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  Postular
                </button>
              </div>
            );
          })}
          {filteredCandidates.length === 0 && (
            <p className="text-xs text-zinc-500 col-span-full py-4 text-center">
              No hay clubes disponibles en esta categoría.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-zinc-500 pt-1">
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Al cambiar de club se reinicia tu ciclo (Temporada #1) y vuelven las interacciones de bienvenida.</span>
        </div>
      </div>
    </div>
  );
}
