import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  PenLine,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Match, Player, Team } from '../../types/tournament';
import {
  DT_DISCIPLINE_GROUPS,
  DT_DISCIPLINE_GROUP_MAP,
  EXPECTATION_LABELS,
  type ClubExpectations,
  type DtClub,
  type DtDisciplineGroup,
  type DtPlayer,
  type ExpectationLevel,
} from '../../domain/dtCareer/types';
import {
  applyDivisionSwap,
  buildDisciplineUniverse,
  clampExpectation,
  formatClp,
  getDivisionLabel,
} from '../../domain/dtCareer/clubValuation';
import { TeamCrest } from '../TeamCrest';

interface DtTeamSelectViewProps {
  managerName: string;
  allTeams: Team[];
  allPlayers: Player[];
  allMatches: Match[];
  onBack: () => void;
  onSignClub: (payload: {
    disciplineGroup: DtDisciplineGroup;
    clubs: DtClub[];
    players: DtPlayer[];
    selectedClubId: string;
    customBudget: number;
    customExpectations: ClubExpectations;
  }) => void;
}

export function DtTeamSelectView({
  managerName,
  allTeams,
  allPlayers,
  allMatches,
  onBack,
  onSignClub,
}: DtTeamSelectViewProps) {
  const [disciplineGroup, setDisciplineGroup] = useState<DtDisciplineGroup>('f7-h');
  const [selectedDivision, setSelectedDivision] = useState<1 | 2 | 3>(1);
  const [teamIndex, setTeamIndex] = useState(0);

  // Build universe per discipline lazily and allow division swap mutations
  const [universeCache, setUniverseCache] = useState<
    Partial<Record<DtDisciplineGroup, { clubs: DtClub[]; players: DtPlayer[] }>>
  >({});

  const currentUniverse = useMemo(() => {
    const cached = universeCache[disciplineGroup];
    if (cached) return cached;
    return buildDisciplineUniverse(disciplineGroup, allTeams, allPlayers, allMatches);
  }, [universeCache, disciplineGroup, allTeams, allPlayers, allMatches]);

  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];

  const visibleClubs = useMemo(() => {
    const div = meta.hasDivisions ? selectedDivision : 1;
    return currentUniverse.clubs.filter((c) => c.divisionLevel === div);
  }, [currentUniverse.clubs, meta.hasDivisions, selectedDivision]);

  const safeIdx = visibleClubs.length > 0 ? ((teamIndex % visibleClubs.length) + visibleClubs.length) % visibleClubs.length : 0;
  const activeClub = visibleClubs[safeIdx] ?? currentUniverse.clubs[0];

  // Customizer drawer state (per selected club overrides)
  const [showConfigDrawer, setShowConfigDrawer] = useState(false);
  const [budgetOverride, setBudgetOverride] = useState<Record<string, number>>({});
  const [expOverride, setExpOverride] = useState<Record<string, ClubExpectations>>({});

  // Division Swap Modal (F7 Varones only)
  const [showSwapModal, setShowSwapModal] = useState(false);
  const [swapTargetDiv, setSwapTargetDiv] = useState<2 | 3>(2);
  const [swapReplacementId, setSwapReplacementId] = useState<string>('');

  const effectiveBudget = activeClub
    ? budgetOverride[activeClub.id] ?? activeClub.budget
    : 100_000;
  const effectiveExp: ClubExpectations = activeClub
    ? expOverride[activeClub.id] ?? activeClub.expectations
    : { sporting: 2, fans: 2, financial: 2 };

  const handleSelectDiscipline = (group: DtDisciplineGroup) => {
    setDisciplineGroup(group);
    setSelectedDivision(1);
    setTeamIndex(0);
    setShowConfigDrawer(false);
  };

  const handleCycleDivision = (dir: -1 | 1) => {
    if (!meta.hasDivisions) return;
    const next = ((((selectedDivision - 1 + dir) % 3) + 3) % 3 + 1) as 1 | 2 | 3;
    setSelectedDivision(next);
    setTeamIndex(0);
  };

  const handleCycleTeam = (dir: -1 | 1) => {
    if (visibleClubs.length <= 1) return;
    setTeamIndex((prev) => (prev + dir + visibleClubs.length) % visibleClubs.length);
  };

  const adjustBudget = (delta: number) => {
    if (!activeClub) return;
    setBudgetOverride((prev) => ({
      ...prev,
      [activeClub.id]: Math.max(0, (prev[activeClub.id] ?? activeClub.budget) + delta),
    }));
  };

  const adjustExpectation = (key: keyof ClubExpectations, dir: -1 | 1) => {
    if (!activeClub) return;
    setExpOverride((prev) => {
      const cur = prev[activeClub.id] ?? activeClub.expectations;
      const nextLevel = clampExpectation(cur[key] + dir);
      return {
        ...prev,
        [activeClub.id]: { ...cur, [key]: nextLevel },
      };
    });
  };

  const swapCandidates = useMemo(() => {
    if (!meta.hasDivisions || !activeClub) return [];
    return currentUniverse.clubs.filter((c) => c.divisionLevel === swapTargetDiv);
  }, [currentUniverse.clubs, meta.hasDivisions, activeClub, swapTargetDiv]);

  const handleOpenSwapModal = () => {
    if (!meta.hasDivisions || !activeClub || activeClub.divisionLevel !== 1) return;
    setSwapTargetDiv(2);
    const firstDiv2 = currentUniverse.clubs.find((c) => c.divisionLevel === 2);
    setSwapReplacementId(firstDiv2?.id ?? '');
    setShowSwapModal(true);
  };

  const handleConfirmSwap = () => {
    if (!activeClub || !swapReplacementId) return;
    const swapped = applyDivisionSwap(
      currentUniverse.clubs,
      currentUniverse.players,
      activeClub.id,
      swapReplacementId
    );
    setUniverseCache((prev) => ({ ...prev, [disciplineGroup]: swapped }));
    setSelectedDivision(swapTargetDiv);
    const newDivClubs = swapped.clubs.filter((c) => c.divisionLevel === swapTargetDiv);
    const newIdx = newDivClubs.findIndex((c) => c.id === activeClub.id);
    setTeamIndex(Math.max(0, newIdx));
    setShowSwapModal(false);
  };

  const handleSign = () => {
    if (!activeClub) return;
    onSignClub({
      disciplineGroup,
      clubs: currentUniverse.clubs,
      players: currentUniverse.players,
      selectedClubId: activeClub.id,
      customBudget: effectiveBudget,
      customExpectations: effectiveExp,
    });
  };

  const renderExpectationRow = (
    label: string,
    key: keyof ClubExpectations,
    value: ExpectationLevel
  ) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-zinc-300 font-medium">{label}</span>
        <span className="text-[#c8ceff] font-medium">{EXPECTATION_LABELS[value]}</span>
      </div>
      <div className="grid grid-cols-5 gap-1">
        {[0, 1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              step <= value
                ? value >= 3
                  ? 'bg-amber-400'
                  : 'bg-[#707ef9]'
                : 'bg-white/[0.08]'
            }`}
          />
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-[82vh] bg-[#050507] text-zinc-100 pb-16">
      {/* Top Bar */}
      <div className="border-b border-white/[0.08]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Editar perfil de {managerName}</span>
            </button>
            <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white mt-1">
              Selección de <span className="font-editorial text-[#c8ceff]">Equipo</span>
            </h1>
          </div>
          <span className="text-xs text-zinc-400 font-mono tabular-nums">
            {visibleClubs.length} clubes disponibles
          </span>
        </div>

        {/* Top Disciplines Selector */}
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {DT_DISCIPLINE_GROUPS.map((g) => {
              const active = g.id === disciplineGroup;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleSelectDiscipline(g.id)}
                  className={`shrink-0 whitespace-nowrap min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#050507] border-white'
                      : 'bg-[#0c0c10] text-zinc-300 border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {activeClub ? (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Club Selector Carousel */}
              <div className="lg:col-span-6 rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 flex flex-col items-center justify-between gap-6">
                <div className="text-center space-y-1">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    {activeClub.carrera}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-white">
                    {activeClub.nombre}
                  </h2>
                </div>

                {/* Crest flanked by arrows */}
                <div className="w-full flex items-center justify-center gap-6 sm:gap-10 py-2">
                  <button
                    type="button"
                    id="btn-dt-prev-club"
                    onClick={() => handleCycleTeam(-1)}
                    aria-label="Equipo anterior"
                    className="w-12 h-12 rounded-xl bg-[#111117] border border-white/[0.1] hover:border-[#707ef9] text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div className="flex flex-col items-center gap-2">
                    <TeamCrest
                      escudo={activeClub.escudo}
                      sigla={activeClub.sigla}
                      nombre={activeClub.nombre}
                      size="xl"
                      className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border border-white/[0.12] bg-[#111117] p-2"
                    />
                    <span className="text-xs font-mono text-zinc-400 tabular-nums">
                      OVR {activeClub.strengthOvr} · {safeIdx + 1}/{visibleClubs.length}
                    </span>
                  </div>

                  <button
                    type="button"
                    id="btn-dt-next-club"
                    onClick={() => handleCycleTeam(1)}
                    aria-label="Equipo siguiente"
                    className="w-12 h-12 rounded-xl bg-[#111117] border border-white/[0.1] hover:border-[#707ef9] text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Division Display (with arrows ONLY for Fútbol 7 Varones) */}
                <div className="flex items-center justify-center gap-3 pt-2 border-t border-white/[0.08] w-full">
                  {meta.hasDivisions && (
                    <button
                      type="button"
                      id="btn-dt-prev-div"
                      onClick={() => handleCycleDivision(-1)}
                      aria-label="División anterior"
                      className="w-9 h-9 rounded-lg bg-[#111117] border border-white/[0.1] hover:border-[#707ef9] text-zinc-300 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}
                  <div className="text-center min-w-[160px]">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      Categoría
                    </p>
                    <p className="text-sm font-medium text-[#c8ceff]">
                      {getDivisionLabel(activeClub.divisionLevel, meta.hasDivisions)}
                    </p>
                  </div>
                  {meta.hasDivisions && (
                    <button
                      type="button"
                      id="btn-dt-next-div"
                      onClick={() => handleCycleDivision(1)}
                      aria-label="División siguiente"
                      className="w-9 h-9 rounded-lg bg-[#111117] border border-white/[0.1] hover:border-[#707ef9] text-zinc-300 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Club Expectations + Budget & Value */}
              <div className="lg:col-span-6 rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  <div className="border-b border-white/[0.08] pb-3">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                      Directiva y Carrera
                    </p>
                    <h3 className="text-lg font-medium text-white mt-0.5">
                      Exigencias del Club
                    </h3>
                  </div>

                  <div className="space-y-4">
                    {renderExpectationRow('Éxito deportivo', 'sporting', effectiveExp.sporting)}
                    {renderExpectationRow('Devoción de la Hinchada', 'fans', effectiveExp.fans)}
                    {renderExpectationRow(
                      'Estabilidad económica',
                      'financial',
                      effectiveExp.financial
                    )}
                  </div>
                </div>

                {/* Budget & Club Value */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/[0.08]">
                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4">
                    <p className="text-[11px] uppercase tracking-[0.08em] text-zinc-500">
                      Presupuesto inicial
                    </p>
                    <p className="text-xl font-mono font-semibold text-emerald-400 tabular-nums mt-1">
                      {formatClp(effectiveBudget)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4">
                    <p className="text-[11px] uppercase tracking-[0.08em] text-zinc-500">
                      Valor del club
                    </p>
                    <p className="text-xl font-mono font-semibold text-white tabular-nums mt-1">
                      {formatClp(activeClub.clubValue)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom 3 Action Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button
                type="button"
                id="btn-dt-swap-division"
                disabled={!meta.hasDivisions || activeClub.divisionLevel !== 1}
                onClick={handleOpenSwapModal}
                className="min-h-[48px] rounded-xl px-4 py-3 text-sm font-medium border flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer bg-[#0c0c10] border-white/[0.1] hover:border-[#707ef9] text-zinc-200"
              >
                <ArrowLeftRight className="w-4 h-4 shrink-0" />
                <span className="truncate">Inicia en otra división</span>
              </button>

              <button
                type="button"
                id="btn-dt-config-expectations"
                onClick={() => setShowConfigDrawer((v) => !v)}
                className="min-h-[48px] rounded-xl px-4 py-3 text-sm font-medium border flex items-center justify-center gap-2 transition-colors cursor-pointer bg-[#0c0c10] border-white/[0.1] hover:border-[#707ef9] text-zinc-200"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span className="truncate">Configurar exigencias y presupuesto</span>
                {showConfigDrawer ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              <button
                type="button"
                id="btn-dt-sign-club"
                onClick={handleSign}
                className="min-h-[48px] rounded-xl px-5 py-3 text-sm font-medium bg-white hover:bg-zinc-200 text-[#050507] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <PenLine className="w-4 h-4 shrink-0" />
                <span>Firmar por este equipo</span>
              </button>
            </div>

            {/* Collapsible Configurator Panel */}
            {showConfigDrawer && (
              <div className="rounded-2xl bg-[#0c0c10] border border-[#707ef9]/35 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                  <div>
                    <h4 className="text-sm font-medium text-white">
                      Ajustes personalizados de partida
                    </h4>
                    <p className="text-xs text-zinc-400">
                      Modifica el presupuesto en tramos de $50.000 y ajusta cada ámbito de exigencia directiva.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Budget ±$50.000 */}
                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-zinc-400">Presupuesto inicial</p>
                      <p className="text-xl font-mono font-semibold text-emerald-400 tabular-nums mt-0.5">
                        {formatClp(effectiveBudget)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        id="btn-dt-budget-minus"
                        onClick={() => adjustBudget(-50_000)}
                        className="w-11 h-11 rounded-xl bg-[#0c0c10] border border-white/[0.12] hover:border-white/30 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Restar $50.000"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        id="btn-dt-budget-plus"
                        onClick={() => adjustBudget(50_000)}
                        className="w-11 h-11 rounded-xl bg-[#0c0c10] border border-white/[0.12] hover:border-white/30 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Sumar $50.000"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Expectations Arrow Selectors */}
                  <div className="space-y-3">
                    {(
                      [
                        ['Éxito deportivo', 'sporting'],
                        ['Devoción de la Hinchada', 'fans'],
                        ['Estabilidad económica', 'financial'],
                      ] as Array<[string, keyof ClubExpectations]>
                    ).map(([label, key]) => (
                      <div
                        key={key}
                        className="rounded-xl bg-[#111117] border border-white/[0.08] px-4 py-2.5 flex items-center justify-between gap-3"
                      >
                        <span className="text-xs text-zinc-300">{label}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => adjustExpectation(key, -1)}
                            disabled={effectiveExp[key] === 0}
                            className="w-8 h-8 rounded-lg bg-[#0c0c10] border border-white/[0.1] disabled:opacity-30 flex items-center justify-center text-zinc-200 cursor-pointer"
                            aria-label={`Bajar exigencia de ${label}`}
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <span className="text-xs font-medium text-[#c8ceff] min-w-[108px] text-center">
                            {EXPECTATION_LABELS[effectiveExp[key]]}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustExpectation(key, 1)}
                            disabled={effectiveExp[key] === 4}
                            className="w-8 h-8 rounded-lg bg-[#0c0c10] border border-white/[0.1] disabled:opacity-30 flex items-center justify-center text-zinc-200 cursor-pointer"
                            aria-label={`Subir exigencia de ${label}`}
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-10 text-center text-sm text-zinc-400">
            No se encontraron clubes en esta categoría.
          </div>
        )}
      </div>

      {/* Division Swap Modal (Fútbol 7 Varones) */}
      {showSwapModal && activeClub && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0c0c10] border border-white/[0.12] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3">
              <div>
                <h3 className="text-base font-medium text-white">
                  Iniciar en otra división · {activeClub.nombre}
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Desplaza a este equipo de Primera a Segunda o Tercera reemplazando a otro club. Ten en cuenta que tus figuras de alto OVR podrían pedir salir.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSwapModal(false)}
                className="text-zinc-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {([2, 3] as Array<2 | 3>).map((div) => (
                <button
                  key={div}
                  type="button"
                  onClick={() => {
                    setSwapTargetDiv(div);
                    const first = currentUniverse.clubs.find((c) => c.divisionLevel === div);
                    setSwapReplacementId(first?.id ?? '');
                  }}
                  className={`min-h-[42px] rounded-xl text-xs font-medium border cursor-pointer ${
                    swapTargetDiv === div
                      ? 'bg-[#707ef9]/20 border-[#707ef9] text-white'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                  }`}
                >
                  {div === 2 ? 'Segunda División' : 'Tercera División'}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">
                Equipo que subirá a Primera en su lugar
              </label>
              <select
                value={swapReplacementId}
                onChange={(e) => setSwapReplacementId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#111117] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white"
              >
                {swapCandidates.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#111117]">
                    {c.nombre} (OVR {c.strengthOvr})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSwapModal(false)}
                className="min-h-[42px] rounded-xl px-4 py-2 text-xs font-medium border border-white/[0.1] text-zinc-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                id="btn-dt-confirm-swap"
                onClick={handleConfirmSwap}
                className="min-h-[42px] rounded-xl px-5 py-2 text-xs font-medium bg-white hover:bg-zinc-200 text-[#050507] cursor-pointer"
              >
                Confirmar intercambio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
