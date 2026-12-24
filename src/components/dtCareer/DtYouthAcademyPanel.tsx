import { Award, GraduationCap, Shield, Trophy, TrendingUp } from 'lucide-react';
import type { DtCareerState } from '../../domain/dtCareer/types';

interface DtYouthAcademyPanelProps {
  state: DtCareerState;
  onPromoteYouth?: (prospectId: string) => { ok: boolean; reason?: string };
  onOpenMechones?: () => void;
  onNotice?: (msg: string, isError?: boolean) => void;
}

export function DtYouthAcademyPanel({
  state,
  onPromoteYouth,
  onOpenMechones,
  onNotice,
}: DtYouthAcademyPanelProps) {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;

  const isReserveEligible = userClub.divisionLevel === 1 || userClub.divisionLevel === 2;
  const prospects = state.youthAcademy ?? [];
  const reserveRows = state.reserveLeagueRows ?? [];
  const userReserveMatches = (state.reserveLeagueMatches ?? []).slice(0, 6);
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));

  return (
    <div className="space-y-5">
      {/* Status Banner: Competing in parallel Filial B (3rd Div) vs Training Only */}
      <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <Shield className={`w-4 h-4 ${isReserveEligible ? 'text-emerald-400' : 'text-amber-400'}`} />
            <h3 className="text-sm font-semibold text-white">
              {isReserveEligible
                ? `Filial B de ${userClub.nombre} · Compitiendo en 3ª División formativa`
                : `Cantera de ${userClub.nombre} · Solo entrenamiento y progreso`}
            </h3>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {isReserveEligible
              ? 'Como club de 1ª o 2ª División, tus canteranos juegan fecha a fecha en paralelo contra otras filiales B en 3ª División, sumando minutos, goles y crecimiento acelerado.'
              : 'Tu primer equipo milita en 3ª División, por lo que la cantera entrena cada semana para progresar y quedará habilitada para competir como Filial B en cuanto logres el ascenso.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <p className="text-[11px] text-zinc-500">Juveniles activos</p>
            <p className="text-lg font-mono font-semibold text-white tabular-nums">
              {prospects.length} / 8
            </p>
          </div>
          {onOpenMechones &&
            state.mechonesTrial &&
            state.mechonesTrial.signedCount < state.mechonesTrial.maxSignings && (
              <button
                type="button"
                onClick={onOpenMechones}
                className="min-h-[38px] px-4 rounded-lg bg-[#707ef9] hover:bg-[#5e6df2] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Pruebas de Mechones ({state.mechonesTrial.maxSignings - state.mechonesTrial.signedCount})
              </button>
            )}
        </div>
      </div>

      {/* Main grid: Prospects list + (if 1st/2nd div) Parallel Filial B Table */}
      <div className={`grid grid-cols-1 ${isReserveEligible ? 'xl:grid-cols-12' : ''} gap-5 items-start`}>
        <div className={`${isReserveEligible ? 'xl:col-span-7' : ''} rounded-xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden`}>
          <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
            <div>
              <h4 className="text-sm font-medium text-white">Plantel Juvenil</h4>
              <p className="text-[11px] text-zinc-500">
                Rangos de OVR y potencial que se afinan cada mes según tu Ojeador Jefe
              </p>
            </div>
            <span className="text-[11px] font-mono text-zinc-400">
              {isReserveEligible ? 'Compitiendo · Filial B' : 'Entrenamiento'}
            </span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {prospects.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                Tu ojeador jefe entregará nuevos prospectos juveniles el próximo mes lectivo.
              </div>
            ) : (
              prospects.map((y) => {
                const progress = y.trainingProgress ?? 0;
                const stats = y.reserveStats;
                return (
                  <div
                    key={y.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono text-[#c8ceff]">{y.position}</span>
                        <span className="font-medium text-white truncate">{y.name}</span>
                        <span className="text-zinc-500">·</span>
                        <span className="text-zinc-400 tabular-nums">{y.age} años</span>
                        <span className="text-zinc-500">·</span>
                        <span className="text-zinc-500 truncate">{y.career}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400 tabular-nums">
                        <span>
                          OVR est. <strong className="text-white font-mono">{y.ovrMin}–{y.ovrMax}</strong>
                        </span>
                        <span>
                          Pot. <strong className="text-[#a5b0ff] font-mono">{y.potMin}–{y.potMax}</strong>
                        </span>
                        {isReserveEligible && stats ? (
                          <span className="text-emerald-300/90 font-mono">
                            Filial B: {stats.pj} PJ · {stats.goals}G · {stats.assists}A · {stats.avgRating.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-amber-300/85 inline-flex items-center gap-1">
                            <TrendingUp className="w-3 h-3" /> Entrenando hacia +1 OVR
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-0.5 max-w-xs">
                        <div className="h-1 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-transform origin-left ${
                              isReserveEligible ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                          {progress}% sig. OVR
                        </span>
                      </div>
                    </div>

                    {onPromoteYouth && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = onPromoteYouth(y.id);
                          if (!res.ok) {
                            onNotice?.(res.reason ?? 'No se pudo promover al juvenil.', true);
                          } else {
                            onNotice?.(`${y.name} promovido al primer equipo.`);
                          }
                        }}
                        className="min-h-[36px] px-3.5 rounded-lg bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Award className="w-3.5 h-3.5" />
                        Promover
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Parallel Filial B Standings & Recent Results (Only for 1st/2nd Division clubs) */}
        {isReserveEligible && (
          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
                <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  Tabla Filial B · 3ª División
                </span>
                <span className="text-[11px] text-zinc-500">Paralela</span>
              </div>

              {reserveRows.length === 0 ? (
                <p className="p-5 text-xs text-zinc-500 text-center">
                  La tabla de filiales B se actualiza automáticamente cada viernes del calendario UFRO.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-[10px] font-mono text-zinc-500">
                        <th className="py-2 pl-4 text-left">#</th>
                        <th className="py-2 text-left">Filial</th>
                        <th className="py-2 text-right">PJ</th>
                        <th className="py-2 text-right">DG</th>
                        <th className="py-2 pr-4 text-right">PTS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {reserveRows.slice(0, 10).map((row, idx) => {
                        const isMine = row.clubId === userClub.id;
                        return (
                          <tr
                            key={row.clubId}
                            className={isMine ? 'bg-[#707ef9]/12 text-white' : 'text-zinc-300'}
                          >
                            <td className="py-2 pl-4 font-mono tabular-nums text-zinc-500">
                              {idx + 1}
                            </td>
                            <td className="py-2 truncate max-w-[140px]">
                              <span className={isMine ? 'font-semibold text-white' : ''}>
                                {row.clubName}
                              </span>
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums">{row.pj}</td>
                            <td className="py-2 text-right font-mono tabular-nums">
                              {row.gf - row.gc >= 0 ? `+${row.gf - row.gc}` : row.gf - row.gc}
                            </td>
                            <td className="py-2 pr-4 text-right font-mono font-semibold tabular-nums">
                              {row.pts}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {userReserveMatches.length > 0 && (
              <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] p-4 space-y-2.5">
                <p className="text-xs font-medium text-white">Últimos resultados Filial B</p>
                <div className="space-y-1.5">
                  {userReserveMatches.map((m) => {
                    const home = clubMap.get(m.homeClubId);
                    const away = clubMap.get(m.awayClubId);
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 text-[11px] py-1.5 border-b border-white/[0.05] last:border-b-0"
                      >
                        <span className="text-zinc-300 truncate">
                          {home?.sigla ?? 'LOC'}B vs {away?.sigla ?? 'VIS'}B
                        </span>
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {m.homeScore}–{m.awayScore}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
