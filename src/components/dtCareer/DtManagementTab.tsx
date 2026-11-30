import { useState } from 'react';
import {
  Briefcase,
  Building2,
  GraduationCap,
  Heart,
  Trophy,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  EXPECTATION_LABELS,
  type DtCareerState,
} from '../../domain/dtCareer/types';
import {
  formatClp,
  getDivisionLabel,
} from '../../domain/dtCareer/clubValuation';
import { computeStandings } from '../../domain/dtCareer/seasonEngine';

interface DtManagementTabProps {
  state: DtCareerState;
  onApplyToClub: (clubId: string) => { accepted: boolean; message: string };
  onStartNextSeason: (targetClubId: string, enrollPostgrado: boolean) => void;
  onTriggerFarewell: () => void;
}

export function DtManagementTab({
  state,
  onApplyToClub,
  onStartNextSeason,
  onTriggerFarewell,
}: DtManagementTabProps) {
  const [jobMessage, setJobMessage] = useState<string | null>(null);
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;

  const standings = computeStandings(state.clubs, state.matches, userClub.divisionLevel);
  const squad = state.players.filter((p) => p.teamId === userClub.id);
  const payroll = squad.reduce((acc, p) => acc + p.salary, 0);

  const otherClubs = state.clubs
    .filter((c) => c.id !== userClub.id)
    .slice(0, 6);

  const summary = state.seasonSummary;

  return (
    <div className="space-y-6">
      {/* Season-End Decision Banner when season finishes */}
      {state.seasonStage === 'FIN_TEMPORADA' && summary && (
        <div className="rounded-2xl bg-[#0c0c10] border border-[#707ef9]/50 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#a5b0ff]">
                Balance Temporada {summary.seasonYear}
              </p>
              <h3 className="text-xl font-medium text-white">
                {summary.clubName} · Puesto #{summary.leaguePosition}
              </h3>
              <p className="text-xs text-zinc-300 max-w-2xl">{summary.verdictMessage}</p>
            </div>
            <div className="text-right font-mono text-xs text-zinc-400 tabular-nums">
              Año universitario {state.manager.currentYearIndex} / {state.manager.careerYearsTotal}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {summary.boardVerdict === 'RENOVADO' && (
              <button
                type="button"
                id="btn-dt-renew-next-season"
                onClick={() => onStartNextSeason(userClub.id, false)}
                className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
              >
                Renovar y comenzar temporada {state.seasonYear + 1}
              </button>
            )}

            {summary.boardVerdict === 'FIN_CARRERA' && !state.manager.postgradoUsed && (
              <button
                type="button"
                id="btn-dt-enroll-postgrado"
                onClick={() => onStartNextSeason(userClub.id, true)}
                className="min-h-[44px] px-5 rounded-xl bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Cursar Postgrado (+2 años de carrera)</span>
              </button>
            )}

            <button
              type="button"
              id="btn-dt-start-farewell"
              onClick={onTriggerFarewell}
              className="min-h-[44px] px-5 rounded-xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              <span>Cerrar carrera (Partido de Despedida)</span>
            </button>
          </div>

          {summary.jobOffers.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
              <p className="text-xs font-medium text-zinc-300">
                Ofertas de otros clubes para {state.seasonYear + 1}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {summary.jobOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-white">{offer.clubName}</p>
                      <p className="text-[11px] text-zinc-400">
                        {getDivisionLabel(offer.divisionLevel, meta.hasDivisions)} · Presupuesto{' '}
                        <span className="font-mono text-emerald-400">{formatClp(offer.budget)}</span>
                      </p>
                      <p className="text-[11px] text-zinc-500">{offer.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onStartNextSeason(
                          offer.clubId,
                          summary.boardVerdict === 'FIN_CARRERA' && !state.manager.postgradoUsed
                        )
                      }
                      className="min-h-[38px] rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
                    >
                      Aceptar oferta
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Directiva</span>
            <Building2 className="w-4 h-4 text-[#a5b0ff]" />
          </div>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums">
            {userClub.boardSatisfaction}%
          </p>
          <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full bg-[#707ef9]"
              style={{ width: `${userClub.boardSatisfaction}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Hinchada ({state.settings.fanClubName})</span>
            <Heart className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums">
            {userClub.fanSatisfaction}%
          </p>
          <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full bg-emerald-400"
              style={{ width: `${userClub.fanSatisfaction}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-1">
          <p className="text-xs text-zinc-400">Presupuesto disponible</p>
          <p className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums">
            {formatClp(userClub.budget)}
          </p>
          <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
            Sueldos sem.: {formatClp(payroll)}
          </p>
        </div>

        <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-1">
          <p className="text-xs text-zinc-400">Trayectoria DT</p>
          <p className="text-2xl font-mono font-semibold text-[#c8ceff] tabular-nums">
            Rep. {state.manager.reputation}
          </p>
          <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
            Año {state.manager.currentYearIndex}/{state.manager.careerYearsTotal} · {state.manager.titles.length} títulos
          </p>
        </div>
      </div>

      {/* Standings + Club Market Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Standings Table */}
        <div className="lg:col-span-8 rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium text-white">
                Tabla de Posiciones · {getDivisionLabel(userClub.divisionLevel, meta.hasDivisions)}
              </h3>
              <p className="text-[11px] text-zinc-500">
                Top 4 directo a Cuartos · 5° al 12° Repechaje · Último desciende directo
              </p>
            </div>
            <span className="text-xs font-mono text-zinc-400 tabular-nums">
              {standings.length} clubes
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] uppercase text-zinc-500">
                  <th className="py-3 pl-5 pr-2 font-medium w-10">#</th>
                  <th className="py-3 px-2 font-medium">Equipo</th>
                  <th className="py-3 px-2 font-medium text-right">PJ</th>
                  <th className="py-3 px-2 font-medium text-right">G</th>
                  <th className="py-3 px-2 font-medium text-right">E</th>
                  <th className="py-3 px-2 font-medium text-right">P</th>
                  <th className="py-3 px-2 font-medium text-right">DG</th>
                  <th className="py-3 pl-2 pr-5 font-medium text-right">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {standings.map((row, idx) => {
                  const isUser = row.clubId === userClub.id;
                  const pos = idx + 1;
                  const zoneColor =
                    pos <= 4
                      ? 'text-emerald-400'
                      : pos <= 12
                        ? 'text-[#c8ceff]'
                        : pos === standings.length
                          ? 'text-rose-400'
                          : 'text-amber-300';
                  return (
                    <tr
                      key={row.clubId}
                      className={isUser ? 'bg-[#707ef9]/15' : 'hover:bg-white/[0.02]'}
                    >
                      <td className={`py-3 pl-5 pr-2 font-mono font-semibold tabular-nums ${zoneColor}`}>
                        {pos}
                      </td>
                      <td className="py-3 px-2 font-medium text-white">
                        {row.clubName}
                        {isUser && (
                          <span className="ml-2 text-[10px] font-mono text-[#c8ceff]">TÚ</span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-zinc-400 tabular-nums">
                        {row.pj}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-zinc-300 tabular-nums">
                        {row.pg}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-zinc-400 tabular-nums">
                        {row.pe}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-zinc-400 tabular-nums">
                        {row.pp}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-zinc-300 tabular-nums">
                        {row.dg > 0 ? `+${row.dg}` : row.dg}
                      </td>
                      <td className="py-3 pl-2 pr-5 text-right font-mono font-semibold text-white tabular-nums">
                        {row.pts}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Expectations & Career Job Market */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-3">
            <h4 className="text-xs font-medium uppercase tracking-[0.08em] text-zinc-400">
              Exigencias Actuales
            </h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-400">Éxito deportivo</span>
                <span className="text-white font-medium">
                  {EXPECTATION_LABELS[userClub.expectations.sporting]}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Devoción hinchada</span>
                <span className="text-white font-medium">
                  {EXPECTATION_LABELS[userClub.expectations.fans]}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Estabilidad económica</span>
                <span className="text-white font-medium">
                  {EXPECTATION_LABELS[userClub.expectations.financial]}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <Briefcase className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Postular a otros banquillos</span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Si tu reputación cumple con la exigencia del club, puedes cambiar de banquillo.
            </p>
            {jobMessage && (
              <p className="text-xs text-[#c8ceff] bg-[#707ef9]/15 border border-[#707ef9]/30 rounded-xl p-3">
                {jobMessage}
              </p>
            )}
            <div className="space-y-2">
              {otherClubs.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl bg-[#111117] border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{c.nombre}</p>
                    <p className="text-[10px] text-zinc-500">
                      Div. {c.divisionLevel} · OVR {c.strengthOvr}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = onApplyToClub(c.id);
                      setJobMessage(res.message);
                    }}
                    className="shrink-0 min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer"
                  >
                    Postular
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Early Retirement / Farewell Trigger */}
          <button
            type="button"
            onClick={onTriggerFarewell}
            className="w-full min-h-[42px] rounded-xl border border-white/[0.1] hover:border-amber-400/40 text-xs text-zinc-300 hover:text-amber-200 px-4 py-2.5 transition-colors cursor-pointer"
          >
            Finalizar trayectoria y jugar Partido de Despedida
          </button>
        </div>
      </div>
    </div>
  );
}
