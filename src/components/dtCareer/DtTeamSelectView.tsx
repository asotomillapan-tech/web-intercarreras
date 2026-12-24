import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
import { LOGO_LIGHT_SVG } from '../../data/ufroSeed';
import {
  DT_DISCIPLINE_GROUP_MAP,
  EXPECTATION_LABELS,
  VISIBLE_DT_DISCIPLINE_GROUPS,
  type ClubExpectations,
  type DtClub,
  type DtDisciplineGroup,
  type DtPlayer,
  type DtStartScenarioId,
  type ExpectationLevel,
} from '../../domain/dtCareer/types';
import { DT_SCENARIOS } from '../../domain/dtCareer/fc27Features';
import {
  applyDivisionSwap,
  buildDisciplineUniverse,
  clampExpectation,
  formatClp,
  getDivisionLabel,
  type DtValuationAwardsContext,
} from '../../domain/dtCareer/clubValuation';
import { TeamCrest } from '../TeamCrest';
import { ClubStars } from './ClubStars';
import { computeClubStarRating, formatStarRatingLabel } from '../../domain/dtCareer/playStyles';
import {
  EDITORIAL_EASE,
  ModalBackdrop,
  SectionKicker,
} from '../MotionPrimitives';

interface DtTeamSelectViewProps {
  managerName: string;
  allTeams: Team[];
  allPlayers: Player[];
  allMatches: Match[];
  awardsContext?: DtValuationAwardsContext;
  onBack: () => void;
  onSignClub: (payload: {
    disciplineGroup: DtDisciplineGroup;
    clubs: DtClub[];
    players: DtPlayer[];
    selectedClubId: string;
    customBudget: number;
    customExpectations: ClubExpectations;
    scenarioId?: DtStartScenarioId;
  }) => void;
}

export function DtTeamSelectView({
  managerName,
  allTeams,
  allPlayers,
  allMatches,
  awardsContext,
  onBack,
  onSignClub,
}: DtTeamSelectViewProps) {
  const [disciplineGroup, setDisciplineGroup] = useState<DtDisciplineGroup>('f7-h');
  const [selectedDivision, setSelectedDivision] = useState<1 | 2 | 3>(1);
  const [teamIndex, setTeamIndex] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [scenarioId, setScenarioId] = useState<DtStartScenarioId>('STANDARD');

  const [universeCache, setUniverseCache] = useState<
    Partial<Record<DtDisciplineGroup, { clubs: DtClub[]; players: DtPlayer[] }>>
  >({});

  useEffect(() => {
    setUniverseCache({});
  }, [allPlayers, awardsContext]);

  const currentUniverse = useMemo(() => {
    const cached = universeCache[disciplineGroup];
    if (cached) return cached;
    return buildDisciplineUniverse(
      disciplineGroup,
      allTeams,
      allPlayers,
      allMatches,
      awardsContext
    );
  }, [universeCache, disciplineGroup, allTeams, allPlayers, allMatches, awardsContext]);

  const meta = DT_DISCIPLINE_GROUP_MAP[disciplineGroup];

  const visibleClubs = useMemo(() => {
    const div = meta.hasDivisions ? selectedDivision : 1;
    return currentUniverse.clubs.filter((c) => c.divisionLevel === div);
  }, [currentUniverse.clubs, meta.hasDivisions, selectedDivision]);

  const safeIdx =
    visibleClubs.length > 0
      ? ((teamIndex % visibleClubs.length) + visibleClubs.length) % visibleClubs.length
      : 0;
  const activeClub = visibleClubs[safeIdx] ?? currentUniverse.clubs[0];

  const [showConfigDrawer, setShowConfigDrawer] = useState(false);
  const [budgetOverride, setBudgetOverride] = useState<Record<string, number>>({});
  const [expOverride, setExpOverride] = useState<Record<string, ClubExpectations>>({});

  // Division Swap Modal (F7 Varones — enabled for Primera, Segunda AND Tercera!)
  const [showSwapModal, setShowSwapModal] = useState(false);
  const [swapTargetDiv, setSwapTargetDiv] = useState<1 | 2 | 3>(2);
  const [swapReplacementId, setSwapReplacementId] = useState<string>('');

  const effectiveBudget = activeClub
    ? budgetOverride[activeClub.id] ?? activeClub.budget
    : 100_000;
  const effectiveExp: ClubExpectations = activeClub
    ? expOverride[activeClub.id] ?? activeClub.expectations
    : { sporting: 2, fans: 2, financial: 2 };

  const availableSwapDivisions = useMemo<Array<1 | 2 | 3>>(() => {
    if (!meta.hasDivisions || !activeClub) return [];
    return ([1, 2, 3] as Array<1 | 2 | 3>).filter((d) => d !== activeClub.divisionLevel);
  }, [meta.hasDivisions, activeClub]);

  const swapCandidates = useMemo(() => {
    if (!meta.hasDivisions || !activeClub) return [];
    return currentUniverse.clubs.filter((c) => c.divisionLevel === swapTargetDiv);
  }, [currentUniverse.clubs, meta.hasDivisions, activeClub, swapTargetDiv]);

  const handleSelectDiscipline = (group: DtDisciplineGroup) => {
    setDisciplineGroup(group);
    setSelectedDivision(1);
    setTeamIndex(0);
    setShowConfigDrawer(false);
  };

  const handleCycleDivision = (dir: -1 | 1) => {
    if (!meta.hasDivisions) return;
    setSlideDir(dir);
    const next = ((((selectedDivision - 1 + dir) % 3) + 3) % 3 + 1) as 1 | 2 | 3;
    setSelectedDivision(next);
    setTeamIndex(0);
  };

  const handleCycleTeam = (dir: -1 | 1) => {
    if (visibleClubs.length <= 1) return;
    setSlideDir(dir);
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

  const handleOpenSwapModal = () => {
    if (!meta.hasDivisions || !activeClub) return;
    const otherDivs = ([1, 2, 3] as Array<1 | 2 | 3>).filter(
      (d) => d !== activeClub.divisionLevel
    );
    const defaultTarget = otherDivs[0] ?? 1;
    setSwapTargetDiv(defaultTarget);
    const firstCandidate = currentUniverse.clubs.find((c) => c.divisionLevel === defaultTarget);
    setSwapReplacementId(firstCandidate?.id ?? '');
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
      scenarioId,
    });
  };

  const renderExpectationRow = (label: string, value: ExpectationLevel) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-zinc-300 font-medium">{label}</span>
        <span className="text-[#c8ceff] font-medium">{EXPECTATION_LABELS[value]}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[0, 1, 2, 3, 4].map((step) => (
          <motion.div
            key={step}
            layout
            transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
            className={`h-1.5 rounded-full transition-colors duration-200 ${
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

  const isMovingUp = activeClub ? swapTargetDiv < activeClub.divisionLevel : false;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: EDITORIAL_EASE }}
      className="min-h-[82vh] bg-[#050507] text-zinc-100 pb-16"
    >
      {/* Top Bar aligned with site identity */}
      <div className="border-b border-white/[0.08] bg-[#08080c]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Editar perfil de {managerName}</span>
            </button>
            <div className="flex items-center gap-3">
              <img
                src={LOGO_LIGHT_SVG}
                alt="Intercarreras UFRO"
                className="w-6 h-6 opacity-90 shrink-0"
              />
              <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                NOT F.C · <span className="font-editorial text-[#c8ceff]">Selección de Equipo</span>
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <SectionKicker index="02" label="OVR Calibrados 2026" />
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-zinc-300">
              {visibleClubs.length} clubes disponibles
            </span>
          </div>
        </div>

        {/* Top Disciplines Selector */}
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {VISIBLE_DT_DISCIPLINE_GROUPS.map((g) => {
              const active = g.id === disciplineGroup;
              return (
                <motion.button
                  key={g.id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleSelectDiscipline(g.id)}
                  className={`shrink-0 whitespace-nowrap min-h-[40px] px-4 py-2 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#050507] border-white'
                      : 'bg-[#0c0c10] text-zinc-300 border-white/[0.08] hover:border-white/25 hover:text-white'
                  }`}
                >
                  {g.label}
                </motion.button>
              );
            })}
            <span className="ml-auto hidden sm:inline text-[11px] text-zinc-500">
              1°, 2°, 3° División & Mujeres · Calendario Lun–Vie UFRO
            </span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Starting Scenario Selector */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {DT_SCENARIOS.map((sc) => {
            const active = scenarioId === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setScenarioId(sc.id);
                  if (sc.id === 'FEMENINO' && disciplineGroup !== 'f7-m') {
                    handleSelectDiscipline('f7-m');
                  }
                }}
                className={`text-left rounded-2xl p-3.5 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#707ef9]/18 border-[#707ef9] text-white'
                    : 'bg-[#0c0c10] border-white/[0.08] text-zinc-300 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{sc.title}</span>
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${active ? 'bg-[#707ef9] text-white' : 'bg-white/[0.06] text-zinc-400'}`}>
                    {sc.badge}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2 leading-snug">
                  {sc.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {activeClub ? (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Club Selector Carousel */}
              <div className="lg:col-span-6 obsidian-card rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-between gap-6 overflow-hidden">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`hdr-${activeClub.id}`}
                    initial={{ opacity: 0, x: slideDir * 22 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: slideDir * -22 }}
                    transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                    className="text-center space-y-1 min-h-[64px]"
                  >
                    <p className="text-xs text-zinc-400">
                      {activeClub.carrera}
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-white text-balance">
                      {activeClub.nombre}
                    </h2>
                  </motion.div>
                </AnimatePresence>

                {/* Crest flanked by arrows */}
                <div className="w-full flex items-center justify-center gap-6 sm:gap-10 py-2">
                  <motion.button
                    type="button"
                    id="btn-dt-prev-club"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => handleCycleTeam(-1)}
                    aria-label="Equipo anterior"
                    className="w-12 h-12 rounded-full bg-[#111117] border border-white/[0.1] hover:border-[#707ef9] text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </motion.button>

                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={`crest-${activeClub.id}`}
                      initial={{ opacity: 0, scale: 0.92, x: slideDir * 24 }}
                      animate={{ opacity: 1, scale: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.92, x: slideDir * -24 }}
                      transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
                      className="flex flex-col items-center gap-2.5"
                    >
                      <TeamCrest
                        escudo={activeClub.escudo}
                        sigla={activeClub.sigla}
                        nombre={activeClub.nombre}
                        size="xl"
                        className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border border-white/[0.12] bg-[#111117] p-2.5 shadow-2xl"
                      />
                      <div className="text-center space-y-1">
                        <div className="flex items-center justify-center">
                          <ClubStars
                            strengthOvr={activeClub.strengthOvr}
                            allClubs={currentUniverse.clubs}
                            size="sm"
                            showNumeric
                          />
                        </div>
                        <span className="text-[11px] font-mono text-zinc-400 tabular-nums block">
                          Club {safeIdx + 1} de {visibleClubs.length}
                        </span>
                        {activeClub.stage2026Label && (
                          <span className="text-[11px] font-mono text-[#c8ceff] block">
                            {activeClub.stage2026Label}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  <motion.button
                    type="button"
                    id="btn-dt-next-club"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => handleCycleTeam(1)}
                    aria-label="Equipo siguiente"
                    className="w-12 h-12 rounded-full bg-[#111117] border border-white/[0.1] hover:border-[#707ef9] text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </motion.button>
                </div>

                {/* Division Display (with arrows ONLY for Fútbol 7 Varones) */}
                <div className="flex items-center justify-center gap-3 pt-4 border-t border-white/[0.08] w-full">
                  {meta.hasDivisions && (
                    <motion.button
                      type="button"
                      id="btn-dt-prev-div"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => handleCycleDivision(-1)}
                      aria-label="División anterior"
                      className="w-9 h-9 rounded-full bg-[#111117] border border-white/[0.1] hover:border-[#707ef9] text-zinc-300 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </motion.button>
                  )}
                  <div className="text-center min-w-[175px]">
                    <p className="text-[11px] text-zinc-500">Categoría</p>
                    <p className="text-sm font-medium text-[#c8ceff]">
                      {getDivisionLabel(activeClub.divisionLevel, meta.hasDivisions)}
                    </p>
                  </div>
                  {meta.hasDivisions && (
                    <motion.button
                      type="button"
                      id="btn-dt-next-div"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => handleCycleDivision(1)}
                      aria-label="División siguiente"
                      className="w-9 h-9 rounded-full bg-[#111117] border border-white/[0.1] hover:border-[#707ef9] text-zinc-300 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </motion.button>
                  )}
                </div>
              </div>

              {/* Club Expectations + Budget & Value */}
              <div className="lg:col-span-6 obsidian-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  <div className="border-b border-white/[0.08] pb-3.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-zinc-500">Directiva y Carrera</p>
                      <h3 className="text-xl font-medium text-white mt-0.5">
                        Exigencias del <span className="font-editorial text-[#c8ceff]">Club</span>
                      </h3>
                    </div>
                    <span className="text-xs font-mono text-zinc-400">
                      {activeClub.sigla}
                    </span>
                  </div>

                  <div className="space-y-4">
                    {renderExpectationRow('Éxito deportivo', effectiveExp.sporting)}
                    {renderExpectationRow('Devoción de la Hinchada', effectiveExp.fans)}
                    {renderExpectationRow('Estabilidad económica', effectiveExp.financial)}
                  </div>
                </div>

                {/* Budget & Club Value */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/[0.08]">
                  <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4">
                    <p className="text-xs text-zinc-400">Presupuesto inicial</p>
                    <p className="text-xl font-mono font-semibold text-emerald-400 tabular-nums mt-1">
                      {formatClp(effectiveBudget)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4">
                    <p className="text-xs text-zinc-400">Valor del club</p>
                    <p className="text-xl font-mono font-semibold text-white tabular-nums mt-1">
                      {formatClp(activeClub.clubValue)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom 3 Action Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <motion.button
                type="button"
                id="btn-dt-swap-division"
                whileTap={{ scale: 0.98 }}
                disabled={!meta.hasDivisions}
                onClick={handleOpenSwapModal}
                className="min-h-[48px] rounded-full px-5 py-3 text-sm font-medium border flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer bg-[#0c0c10] border-white/[0.1] hover:border-[#707ef9] text-zinc-200 hover:text-white"
              >
                <ArrowLeftRight className="w-4 h-4 shrink-0" />
                <span className="truncate">Inicia en otra división</span>
              </motion.button>

              <motion.button
                type="button"
                id="btn-dt-config-expectations"
                whileTap={{ scale: 0.98 }}
                onClick={() => setShowConfigDrawer((v) => !v)}
                className="min-h-[48px] rounded-full px-5 py-3 text-sm font-medium border flex items-center justify-center gap-2 transition-colors cursor-pointer bg-[#0c0c10] border-white/[0.1] hover:border-[#707ef9] text-zinc-200 hover:text-white"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span className="truncate">Configurar exigencias y presupuesto</span>
                {showConfigDrawer ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </motion.button>

              <motion.button
                type="button"
                id="btn-dt-sign-club"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleSign}
                className="min-h-[48px] rounded-full px-6 py-3 text-sm font-medium bg-white hover:bg-zinc-200 text-[#050507] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <PenLine className="w-4 h-4 shrink-0" />
                <span>Firmar por este equipo</span>
              </motion.button>
            </div>

            {/* Animated Collapsible Configurator Panel */}
            <AnimatePresence>
              {showConfigDrawer && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
                  className="obsidian-card rounded-3xl border-[#707ef9]/35 p-6 space-y-5"
                >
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
                    <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs text-zinc-400">Presupuesto inicial</p>
                        <p className="text-xl font-mono font-semibold text-emerald-400 tabular-nums mt-0.5">
                          {formatClp(effectiveBudget)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <motion.button
                          type="button"
                          id="btn-dt-budget-minus"
                          whileTap={{ scale: 0.92 }}
                          onClick={() => adjustBudget(-50_000)}
                          className="w-11 h-11 rounded-full bg-[#0c0c10] border border-white/[0.12] hover:border-white/30 text-white flex items-center justify-center cursor-pointer"
                          aria-label="Restar $50.000"
                        >
                          <Minus className="w-4 h-4" />
                        </motion.button>
                        <motion.button
                          type="button"
                          id="btn-dt-budget-plus"
                          whileTap={{ scale: 0.92 }}
                          onClick={() => adjustBudget(50_000)}
                          className="w-11 h-11 rounded-full bg-[#0c0c10] border border-white/[0.12] hover:border-white/30 text-white flex items-center justify-center cursor-pointer"
                          aria-label="Sumar $50.000"
                        >
                          <Plus className="w-4 h-4" />
                        </motion.button>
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
                          className="rounded-2xl bg-[#111117] border border-white/[0.08] px-4 py-2.5 flex items-center justify-between gap-3"
                        >
                          <span className="text-xs text-zinc-300">{label}</span>
                          <div className="flex items-center gap-2">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.9 }}
                              onClick={() => adjustExpectation(key, -1)}
                              disabled={effectiveExp[key] === 0}
                              className="w-8 h-8 rounded-full bg-[#0c0c10] border border-white/[0.1] disabled:opacity-30 flex items-center justify-center text-zinc-200 cursor-pointer"
                              aria-label={`Bajar exigencia de ${label}`}
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </motion.button>
                            <span className="text-xs font-medium text-[#c8ceff] min-w-[110px] text-center">
                              {EXPECTATION_LABELS[effectiveExp[key]]}
                            </span>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.9 }}
                              onClick={() => adjustExpectation(key, 1)}
                              disabled={effectiveExp[key] === 4}
                              className="w-8 h-8 rounded-full bg-[#0c0c10] border border-white/[0.1] disabled:opacity-30 flex items-center justify-center text-zinc-200 cursor-pointer"
                              aria-label={`Subir exigencia de ${label}`}
                            >
                              <ChevronRight className="w-4 h-4" />
                            </motion.button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        ) : (
          <div className="obsidian-card rounded-3xl p-10 text-center text-sm text-zinc-400">
            No se encontraron clubes en esta categoría.
          </div>
        )}
      </div>

      {/* Division Swap Modal — Works for Primera, Segunda AND Tercera in Fútbol 7 Varones */}
      <AnimatePresence>
        {showSwapModal && activeClub && (
          <ModalBackdrop
            onClose={() => setShowSwapModal(false)}
            ariaLabel={`Iniciar en otra división para ${activeClub.nombre}`}
          >
            <div className="w-full max-w-lg obsidian-card rounded-3xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div>
                  <p className="text-xs text-[#a5b0ff]">
                    Actual: {getDivisionLabel(activeClub.divisionLevel, true)}
                  </p>
                  <h3 className="text-base font-medium text-white mt-0.5">
                    Iniciar en otra división · {activeClub.nombre}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                    {isMovingUp
                      ? `Sube a ${activeClub.nombre} a ${getDivisionLabel(swapTargetDiv, true)} intercambiando su cupo con otro club. Tu plantel ganará motivación por competir arriba.`
                      : `Desplaza a ${activeClub.nombre} a ${getDivisionLabel(swapTargetDiv, true)} reemplazando a otro club. Ten en cuenta que tus figuras de alto OVR podrían pedir salir.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSwapModal(false)}
                  aria-label="Cerrar ventana"
                  className="text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {availableSwapDivisions.map((div) => (
                  <button
                    key={div}
                    type="button"
                    onClick={() => {
                      setSwapTargetDiv(div);
                      const first = currentUniverse.clubs.find((c) => c.divisionLevel === div);
                      setSwapReplacementId(first?.id ?? '');
                    }}
                    className={`min-h-[44px] rounded-2xl text-xs font-medium border transition-colors cursor-pointer ${
                      swapTargetDiv === div
                        ? 'bg-[#707ef9]/20 border-[#707ef9] text-white'
                        : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {getDivisionLabel(div, true)}
                  </button>
                ))}
              </div>

              <div>
                <label
                  htmlFor="dt-swap-club-select"
                  className="block text-xs text-zinc-400 mb-1.5"
                >
                  Equipo de {getDivisionLabel(swapTargetDiv, true)} que pasará a{' '}
                  {getDivisionLabel(activeClub.divisionLevel, true)}
                </label>
                <select
                  id="dt-swap-club-select"
                  value={swapReplacementId}
                  onChange={(e) => setSwapReplacementId(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl bg-[#111117] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white focus:border-[#707ef9] focus:outline-none"
                >
                  {swapCandidates.map((c) => (
                    <option key={c.id} value={c.id} className="bg-[#111117]">
                      {c.nombre} ({formatStarRatingLabel(computeClubStarRating(c.strengthOvr, currentUniverse.clubs))})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSwapModal(false)}
                  className="min-h-[42px] rounded-full px-4 py-2 text-xs font-medium border border-white/[0.1] text-zinc-300 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <motion.button
                  type="button"
                  id="btn-dt-confirm-swap"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleConfirmSwap}
                  className="min-h-[42px] rounded-full px-5 py-2 text-xs font-medium bg-white hover:bg-zinc-200 text-[#050507] cursor-pointer"
                >
                  Confirmar intercambio
                </motion.button>
              </div>
            </div>
          </ModalBackdrop>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
