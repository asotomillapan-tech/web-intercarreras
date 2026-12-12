import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Calculator, Minus, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import {
  computePlayoffCalculatorSimulation,
  type SimulatedScoreOverride,
} from '../domain/pickemEngine';
import type {
  DisciplineFormatConfig,
  DisciplineId,
  Match,
  Team,
} from '../types/tournament';
import { TeamCrest } from './TeamCrest';

interface PlayoffCalculatorPanelProps {
  disciplineId: DisciplineId;
  config: DisciplineFormatConfig;
  teams: Team[];
  matches: Match[];
  onInspectTeam?: (teamId: string) => void;
}

export function PlayoffCalculatorPanel({
  disciplineId,
  config,
  teams,
  matches,
  onInspectTeam,
}: PlayoffCalculatorPanelProps) {
  const [overrides, setOverrides] = useState<Record<string, SimulatedScoreOverride>>({});
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');

  const meta = DISCIPLINE_MAP[disciplineId];
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const groups = useMemo(
    () => Array.from(new Set(teams.map((t) => t.groupName))).sort(),
    [teams]
  );

  const pendingGroupMatches = useMemo(
    () =>
      matches
        .filter((m) => m.fase === 'Grupos' && m.status !== 'FINALIZADO')
        .sort((a, b) => a.jornada - b.jornada || a.fecha.localeCompare(b.fecha)),
    [matches]
  );

  const filteredPending = useMemo(() => {
    if (selectedGroup === 'ALL') return pendingGroupMatches;
    return pendingGroupMatches.filter((m) => m.groupName === selectedGroup);
  }, [pendingGroupMatches, selectedGroup]);

  const simulation = useMemo(
    () =>
      computePlayoffCalculatorSimulation({
        disciplineId,
        config,
        teams,
        matches,
        overrides,
      }),
    [disciplineId, config, teams, matches, overrides]
  );

  const displayedGroups =
    selectedGroup === 'ALL' || !groups.includes(selectedGroup) ? groups : [selectedGroup];

  const handleScoreChange = (matchId: string, side: 'homeScore' | 'awayScore', raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[matchId];
        return next;
      });
      return;
    }
    const parsed = Math.max(0, Math.min(200, Math.trunc(Number(trimmed))));
    if (!Number.isFinite(parsed)) return;
    setOverrides((prev) => {
      const current = prev[matchId] ?? { homeScore: 0, awayScore: 0 };
      return {
        ...prev,
        [matchId]: {
          ...current,
          [side]: parsed,
        },
      };
    });
  };

  const handleSimulateHomeWins = () => {
    const defaultWin = meta.sportType === 'basquetbol' ? 58 : meta.sportType === 'voleibol' ? 2 : 2;
    const defaultLoss = meta.sportType === 'basquetbol' ? 49 : meta.sportType === 'voleibol' ? 0 : 1;
    const next: Record<string, SimulatedScoreOverride> = { ...overrides };
    for (const m of filteredPending) {
      if (!next[m.id]) {
        next[m.id] = { homeScore: defaultWin, awayScore: defaultLoss };
      }
    }
    setOverrides(next);
  };

  const handleReset = () => setOverrides({});

  const isVolley = meta.sportType === 'voleibol';
  const isBasket = meta.sportType === 'basquetbol' || meta.sportType === 'basquetbol3x3';

  return (
    <div className="space-y-8">
      {/* Header & Controls */}
      <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[#a5b0ff] font-medium">
            <Calculator className="w-4 h-4 shrink-0" />
            <span>Simulador local · Sin modificar datos oficiales</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-white">
            Calculadora de <span className="font-editorial text-[#c8ceff]">Playoffs</span>
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Ingresa marcadores hipotéticos en los partidos pendientes de {meta.nombre} y mira al instante cómo cambian las tablas y los cruces de Top {config.formatoPlayoff}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {filteredPending.length > 0 && (
            <button
              type="button"
              onClick={handleSimulateHomeWins}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-zinc-100 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Completar localías</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            disabled={simulation.simulatedCount === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#050507] hover:bg-zinc-200 disabled:opacity-40 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restablecer ({simulation.simulatedCount})</span>
          </button>
        </div>
      </div>

      {/* Group Filter */}
      {groups.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedGroup('ALL')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
              selectedGroup === 'ALL'
                ? 'bg-white text-[#050507]'
                : 'bg-white/[0.04] text-zinc-400 hover:text-white'
            }`}
          >
            Todos los grupos
          </button>
          {groups.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGroup(g)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                selectedGroup === g
                  ? 'bg-white text-[#050507]'
                  : 'bg-white/[0.04] text-zinc-400 hover:text-white'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      )}

      {/* Main Split: Pending Match Inputs + Recalculated Standings */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Pending matches to simulate */}
        <div className="xl:col-span-5 rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Partidos pendientes de grupo</h3>
              <p className="text-xs text-zinc-400 tabular-nums mt-0.5">
                {filteredPending.length} encuentros disponibles · {simulation.simulatedCount} simulados
              </p>
            </div>
          </div>

          {filteredPending.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400 space-y-2">
              <p className="text-zinc-200 font-medium">No hay partidos de fase de grupos pendientes.</p>
              <p>
                Cuando se programen encuentros de {meta.nombre} en esta temporada, podrás simular sus marcadores aquí.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] max-h-[560px] overflow-y-auto">
              {filteredPending.map((m) => {
                const home = teamMap.get(m.homeTeamId);
                const away = teamMap.get(m.awayTeamId);
                const ov = overrides[m.id];
                return (
                  <div
                    key={m.id}
                    className={`px-4 py-3.5 space-y-2 transition-colors ${
                      ov ? 'bg-[#707ef9]/[0.07]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                      <span>
                        {m.groupName} · J{m.jornada} · {m.fecha || 'Por definir'}
                      </span>
                      {ov && (
                        <button
                          type="button"
                          onClick={() =>
                            setOverrides((prev) => {
                              const next = { ...prev };
                              delete next[m.id];
                              return next;
                            })
                          }
                          className="text-[#a5b0ff] hover:underline cursor-pointer"
                        >
                          Limpiar
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                      <div className="flex items-center justify-end gap-2 min-w-0">
                        <span className="text-xs font-medium text-zinc-100 truncate text-right">
                          {home?.sigla ?? home?.nombre ?? 'LOC'}
                        </span>
                        <TeamCrest
                          escudo={home?.escudo}
                          sigla={home?.sigla ?? 'LOC'}
                          nombre={home?.nombre ?? 'Local'}
                          size="xs"
                          surface="dark"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={200}
                          aria-label={`Marcador simulado local ${home?.nombre ?? 'Local'}`}
                          value={ov ? ov.homeScore : ''}
                          placeholder="—"
                          onChange={(e) => handleScoreChange(m.id, 'homeScore', e.target.value)}
                          className="w-12 py-1.5 rounded-lg bg-[#14141c] border border-white/[0.12] text-center text-xs font-mono font-semibold text-white tabular-nums focus:outline-none focus:border-[#707ef9]"
                        />
                        <span className="text-zinc-600 text-xs">:</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={200}
                          aria-label={`Marcador simulado visita ${away?.nombre ?? 'Visita'}`}
                          value={ov ? ov.awayScore : ''}
                          placeholder="—"
                          onChange={(e) => handleScoreChange(m.id, 'awayScore', e.target.value)}
                          className="w-12 py-1.5 rounded-lg bg-[#14141c] border border-white/[0.12] text-center text-xs font-mono font-semibold text-white tabular-nums focus:outline-none focus:border-[#707ef9]"
                        />
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <TeamCrest
                          escudo={away?.escudo}
                          sigla={away?.sigla ?? 'VIS'}
                          nombre={away?.nombre ?? 'Visita'}
                          size="xs"
                          surface="dark"
                        />
                        <span className="text-xs font-medium text-zinc-100 truncate">
                          {away?.sigla ?? away?.nombre ?? 'VIS'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Simulated Group Standings + Projected Playoff Matchups */}
        <div className="xl:col-span-7 space-y-6">
          {displayedGroups.map((groupName) => {
            const rows = simulation.standingsByGroup[groupName] ?? [];
            return (
              <div
                key={groupName}
                className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">{groupName} · Tabla proyectada</h3>
                  <span className="text-xs text-zinc-400 tabular-nums">
                    Clasifican Top {config.clasificadosPorGrupo}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-zinc-500 text-left">
                        <th className="py-2.5 pl-4 pr-2 font-medium w-10">#</th>
                        <th className="py-2.5 px-2 font-medium">Equipo</th>
                        <th className="py-2.5 px-2 font-medium text-right">PJ</th>
                        <th className="py-2.5 px-2 font-medium text-right">PG</th>
                        <th className="py-2.5 px-2 font-medium text-right">
                          {isVolley ? 'Dif Sets' : isBasket ? 'Dif Pts' : 'DG'}
                        </th>
                        <th className="py-2.5 pl-2 pr-4 font-medium text-right">PTS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {rows.map((row, idx) => {
                        const team = teamMap.get(row.teamId);
                        const isCutoff = idx + 1 === config.clasificadosPorGrupo;
                        return (
                          <tr
                            key={row.teamId}
                            className={`${
                              row.qualifies ? 'bg-emerald-500/[0.04]' : ''
                            } ${isCutoff ? 'border-b-2 border-[#707ef9]/50' : ''}`}
                          >
                            <td className="py-2.5 pl-4 pr-2 font-mono tabular-nums text-zinc-300">
                              <div className="inline-flex items-center gap-1">
                                <span>{idx + 1}</span>
                                {row.positionDelta > 0 ? (
                                  <ArrowUp className="w-3 h-3 text-emerald-400" aria-label="Sube posiciones" />
                                ) : row.positionDelta < 0 ? (
                                  <ArrowDown className="w-3 h-3 text-red-400" aria-label="Baja posiciones" />
                                ) : (
                                  <Minus className="w-2.5 h-2.5 text-zinc-600" aria-hidden="true" />
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-2">
                              <button
                                type="button"
                                onClick={() => onInspectTeam?.(row.teamId)}
                                className="flex items-center gap-2 text-left hover:text-[#c8ceff] cursor-pointer"
                              >
                                <TeamCrest
                                  escudo={team?.escudo}
                                  sigla={team?.sigla ?? 'EQ'}
                                  nombre={row.teamName}
                                  size="xs"
                                  surface="dark"
                                />
                                <span className="font-medium text-white truncate max-w-[180px]">
                                  {row.teamName}
                                </span>
                                {row.qualifies && (
                                  <span className="text-[10px] text-emerald-400 font-medium">
                                    Clasifica
                                  </span>
                                )}
                              </button>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-zinc-400">
                              {row.pj}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-zinc-300">
                              {row.pg}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-zinc-300">
                              {row.diferencia > 0 ? `+${row.diferencia}` : row.diferencia}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums font-semibold text-white">
                              {row.puntos}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}

          {/* Projected First Playoff Round */}
          {simulation.bracket.rounds.length > 0 && (
            <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#a5b0ff]" />
                  <h3 className="text-sm font-semibold text-white">
                    Cruces proyectados · {simulation.bracket.rounds[0].title}
                  </h3>
                </div>
                <span className="text-xs text-zinc-400">Top {config.formatoPlayoff}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {simulation.bracket.rounds[0].slots.map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#101016] p-3.5 space-y-2 text-xs"
                  >
                    <p className="text-[11px] text-zinc-500">
                      {slot.round} · Llave {slot.slot}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-white truncate">
                        {slot.homeTeamName || slot.homeSeed}
                      </span>
                      <span className="text-[11px] text-zinc-500 font-mono">{slot.homeSeed}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06]">
                      <span className="font-medium text-white truncate">
                        {slot.awayTeamName || slot.awaySeed}
                      </span>
                      <span className="text-[11px] text-zinc-500 font-mono">{slot.awaySeed}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
