import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Clock,
  Cloud,
  CloudCheck,
  CloudDownload,
  Crown,
  HardDrive,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trophy,
  User,
} from 'lucide-react';
import { LOGO_LIGHT_SVG, UFRO_CAREERS } from '../../data/ufroSeed';
import type { DtCareerLeaderboardRecord } from '../../services/repositories/votingRepository';
import type { ManagerGender } from '../../domain/dtCareer/types';
import { getCareerYearsTotal } from '../../domain/dtCareer/clubValuation';
import {
  buildDtCareerSummaryText,
  buildDtScoreBreakdown,
  type WeeklyPodiumWeek,
} from '../../domain/weeklyRanking';
import {
  CareerRankingSummaryModal,
  getIndexTierBadgeClass,
} from '../CareerRankingSummaryModal';
import { WeeklyPodiumsStrip } from '../WeeklyPodiumsStrip';
import { TeamCrest } from '../TeamCrest';
import { EDITORIAL_EASE, SectionKicker } from '../MotionPrimitives';

export type DtSaveSlotIndex = 1 | 2 | 3;
export type DtSlotStorageStatus = 'synced' | 'local' | 'cloud';

export interface DtSaveSlotSummary {
  slot: DtSaveSlotIndex;
  managerName: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  disciplineLabel: string;
  seasonYear: number;
  dateLabel: string;
  recordLabel: string;
  storageStatus?: DtSlotStorageStatus;
  updatedAt?: number;
}

interface DtSetupViewProps {
  initialName: string;
  initialCareer: string;
  selectedNewSlot: DtSaveSlotIndex;
  onSelectNewSlot: (slot: DtSaveSlotIndex) => void;
  slotSummaries: Record<DtSaveSlotIndex, DtSaveSlotSummary | null>;
  isAuthenticated: boolean;
  cloudSyncing: boolean;
  loadingSlot: DtSaveSlotIndex | null;
  cloudNotice?: string | null;
  onRefreshCloud: () => void;
  onOpenAuth: () => void;
  leaderboard: DtCareerLeaderboardRecord[];
  leaderboardLoading: boolean;
  previousPodiums?: WeeklyPodiumWeek[];
  previousPodiumEntries?: DtCareerLeaderboardRecord[];
  weeklyChampionUids?: string[];
  weekKey: string;
  weekLabel?: string;
  dateRangeLabel?: string;
  countdownLabel?: string;
  rankingScope?: 'week' | 'all';
  onChangeRankingScope?: (scope: 'week' | 'all') => void;
  onResumeSlot: (slot: DtSaveSlotIndex) => void;
  onDeleteSlot: (slot: DtSaveSlotIndex) => void;
  onContinueToTeamSelect: (data: {
    name: string;
    gender: ManagerGender;
    career: string;
    facultad: string;
  }) => void;
  onBackToHub: () => void;
}

function resolveDtDisplayIndex(entry: DtCareerLeaderboardRecord) {
  if (
    typeof entry.careerIndex === 'number' &&
    entry.indexTier &&
    Array.isArray(entry.scoreBreakdown) &&
    entry.scoreBreakdown.length > 0
  ) {
    return {
      careerIndex: entry.careerIndex,
      indexTier: entry.indexTier,
      breakdown: entry.scoreBreakdown,
    };
  }
  const computed = buildDtScoreBreakdown({
    titlesCount: entry.titlesCount,
    wins: entry.wins,
    draws: entry.draws,
    losses: entry.losses,
    winRate: entry.winRate,
    reputation: entry.reputation,
    seasonsCompleted: entry.seasonsCompleted,
    boardSatisfaction: entry.boardSatisfaction ?? 60,
    awardsBonusPoints: entry.awardsBonusPoints ?? 0,
    awardsCount: entry.awardsCount ?? entry.awardsWon?.length ?? 0,
  });
  return {
    careerIndex: entry.careerIndex ?? computed.careerIndex,
    indexTier: entry.indexTier ?? computed.indexTier,
    breakdown: computed.breakdown,
  };
}

export function DtSetupView({
  initialName,
  initialCareer,
  selectedNewSlot,
  onSelectNewSlot,
  slotSummaries,
  isAuthenticated,
  cloudSyncing,
  loadingSlot,
  cloudNotice,
  onRefreshCloud,
  onOpenAuth,
  leaderboard,
  leaderboardLoading,
  previousPodiums = [],
  previousPodiumEntries = [],
  weeklyChampionUids = [],
  weekKey,
  weekLabel,
  dateRangeLabel,
  countdownLabel,
  rankingScope = 'week',
  onChangeRankingScope,
  onResumeSlot,
  onDeleteSlot,
  onContinueToTeamSelect,
  onBackToHub,
}: DtSetupViewProps) {
  const [name, setName] = useState(initialName);
  const [gender, setGender] = useState<ManagerGender>('Masculino');
  const [inspectedEntry, setInspectedEntry] = useState<DtCareerLeaderboardRecord | null>(null);
  const [career, setCareer] = useState(
    UFRO_CAREERS.some((c) => c.carrera === initialCareer)
      ? initialCareer
      : UFRO_CAREERS[0].carrera
  );
  const [error, setError] = useState<string | null>(null);

  const selectedCareerObj =
    UFRO_CAREERS.find((c) => c.carrera === career) ?? UFRO_CAREERS[0];
  const yearsTotal = getCareerYearsTotal(selectedCareerObj.carrera);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Ingresa un nombre de al menos 2 caracteres para tu Director Técnico.');
      return;
    }
    setError(null);
    onContinueToTeamSelect({
      name: trimmed,
      gender,
      career: selectedCareerObj.carrera,
      facultad: selectedCareerObj.facultad,
    });
  };

  const slotList: DtSaveSlotIndex[] = [1, 2, 3];
  const anySaved = slotList.some((s) => Boolean(slotSummaries[s]));

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
      className="min-h-[82vh] bg-[#050507] text-zinc-100 pb-16"
    >
      {/* Header */}
      <div className="border-b border-white/[0.08] bg-[#08080c]/70 backdrop-blur-md">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver a Minijuegos</span>
            </button>
            <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
              NOT <span className="font-editorial text-[#c8ceff]">F.C</span>{' '}
              <span className="text-zinc-500 font-normal text-lg sm:text-xl">· Modo Carrera</span>
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <img
              src={LOGO_LIGHT_SVG}
              alt="Intercarreras UFRO"
              className="h-6 w-auto opacity-85"
            />
            <span className="text-xs text-zinc-400 font-mono tabular-nums">
              TEMPORADA 2027
            </span>
          </div>
        </div>
      </div>

      {/* Main Split: Left Manager Data | Right Global Weekly Rankings */}
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: 3-Slot Save Manager + Manager creation form */}
          <div className="lg:col-span-5 space-y-5">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
              className="obsidian-card rounded-2xl border-[#707ef9]/35 p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <SectionKicker
                  index="01"
                  label={anySaved ? 'Ranuras de Carrera (3 Slots)' : '3 Ranuras de Guardado'}
                />
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400 tabular-nums">
                  <HardDrive className="w-3 h-3 text-[#a5b0ff]" />
                  <span>Destino: Slot {selectedNewSlot}</span>
                </span>
              </div>

              {/* Cloud Sync Strip */}
              <div className="rounded-xl bg-[#0d0e16] border border-white/[0.07] px-3 py-2 flex items-center justify-between gap-2">
                {isAuthenticated ? (
                  <>
                    <div className="flex items-center gap-2 min-w-0 text-[11px] text-zinc-300">
                      {cloudSyncing ? (
                        <Loader2 className="w-3.5 h-3.5 text-[#a5b0ff] animate-spin shrink-0" />
                      ) : (
                        <CloudCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                      <span className="truncate">
                        {cloudSyncing
                          ? 'Sincronizando respaldo en la nube...'
                          : 'Respaldo automático en la nube activo'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onRefreshCloud}
                      disabled={cloudSyncing}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#c8ceff] hover:text-white disabled:opacity-50 shrink-0 cursor-pointer"
                      title="Actualizar ranuras desde la nube"
                    >
                      <RefreshCw className={`w-3 h-3 ${cloudSyncing ? 'animate-spin' : ''}`} />
                      <span>Sincronizar</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0 text-[11px] text-zinc-400">
                      <Cloud className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
                      <span className="truncate">
                        Guarda y recupera tus partidas desde cualquier dispositivo
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="text-[11px] font-medium text-[#c8ceff] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Conectar Google
                    </button>
                  </>
                )}
              </div>

              {cloudNotice && (
                <p className="text-[11px] text-amber-300/90 px-1">{cloudNotice}</p>
              )}

              <div className="space-y-2.5">
                {slotList.map((slotNum) => {
                  const summary = slotSummaries[slotNum];
                  const isTarget = selectedNewSlot === slotNum;
                  const isDownloading = loadingSlot === slotNum;
                  if (summary) {
                    const storageStatus = summary.storageStatus ?? 'local';
                    return (
                      <div
                        key={slotNum}
                        className={`rounded-xl border p-3.5 transition-colors ${
                          isTarget
                            ? 'bg-[#121320] border-[#707ef9]/55'
                            : 'bg-[#0e0e14] border-white/[0.08]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TeamCrest
                              escudo={summary.clubEscudo}
                              sigla={summary.clubSigla}
                              nombre={summary.clubName}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                                  Ranura {slotNum}
                                </span>
                                <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                                  · {summary.seasonYear} · {summary.recordLabel}
                                </span>
                                {storageStatus === 'synced' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300/90"
                                    title="Guardada en este dispositivo y respaldada en la nube"
                                  >
                                    <CloudCheck className="w-3 h-3" />
                                    <span>Nube</span>
                                  </span>
                                )}
                                {storageStatus === 'cloud' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-mono text-[#c8ceff]"
                                    title="Disponible en tu cuenta en la nube"
                                  >
                                    <CloudDownload className="w-3 h-3" />
                                    <span>En la nube</span>
                                  </span>
                                )}
                                {storageStatus === 'local' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-500"
                                    title="Guardada en este dispositivo"
                                  >
                                    <HardDrive className="w-2.5 h-2.5" />
                                    <span>Local</span>
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-medium text-white truncate">
                                {summary.managerName} · {summary.clubName}
                              </p>
                              <p className="text-[11px] text-zinc-400 truncate">
                                {summary.disciplineLabel} · {summary.dateLabel}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mt-3">
                          <motion.button
                            type="button"
                            id={`btn-dt-resume-slot-${slotNum}`}
                            disabled={isDownloading}
                            whileTap={{ scale: 0.985 }}
                            onClick={() => onResumeSlot(slotNum)}
                            className="flex-1 min-h-[38px] rounded-full bg-white hover:bg-zinc-200 disabled:opacity-60 text-[#050507] text-xs font-medium px-4 py-1.5 flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                          >
                            {isDownloading ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Cargando...</span>
                              </>
                            ) : storageStatus === 'cloud' ? (
                              <>
                                <CloudDownload className="w-3.5 h-3.5" />
                                <span>Cargar de la nube</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Continuar</span>
                              </>
                            )}
                          </motion.button>
                          <button
                            type="button"
                            onClick={() => onSelectNewSlot(slotNum)}
                            className={`min-h-[38px] rounded-full border text-[11px] font-medium px-3 py-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                              isTarget
                                ? 'border-[#707ef9] bg-[#707ef9]/20 text-[#dbe0ff]'
                                : 'border-white/[0.1] text-zinc-400 hover:text-white'
                            }`}
                            title="Usar esta ranura para la nueva carrera"
                          >
                            {isTarget ? 'Sobrescribir aquí' : 'Usar slot'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSlot(slotNum)}
                            className="min-h-[38px] rounded-full border border-white/[0.1] hover:border-red-500/40 text-zinc-400 hover:text-red-300 text-xs font-medium px-3 py-1.5 flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
                            title={`Borrar ranura ${slotNum}`}
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Borrar</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={slotNum}
                      type="button"
                      onClick={() => onSelectNewSlot(slotNum)}
                      className={`w-full rounded-xl border px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isTarget
                          ? 'bg-[#707ef9]/15 border-[#707ef9] text-white'
                          : 'bg-[#0e0e14] border-dashed border-white/[0.12] text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isTarget
                              ? 'bg-[#707ef9] text-white'
                              : 'bg-white/[0.05] text-zinc-500'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium">Ranura {slotNum} · Disponible</p>
                          <p className="text-[11px] text-zinc-500">
                            {isTarget
                              ? 'Seleccionada para tu nueva carrera'
                              : 'Toca para guardar una nueva carrera aquí'}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono uppercase tracking-[0.08em] shrink-0 text-[#a5b0ff]">
                        {isTarget ? 'Activa' : 'Elegir'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>

            <form
              onSubmit={handleSubmit}
              className="obsidian-card rounded-2xl p-6 space-y-5"
            >
              <div className="space-y-1.5 border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.1em] text-[#a5b0ff]">
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Credencial de Entrenador</span>
                </div>
                <h2 className="text-xl font-medium text-white">
                  Datos del <span className="font-editorial text-[#c8ceff]">Director Técnico</span>
                </h2>
                <p className="text-xs text-zinc-400">
                  Tu carrera universitaria define cuántos años podrás dirigir en el Intercarreras (con opción de Postgrado).
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="dt-manager-name"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    Nombre del Entrenador
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="dt-manager-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={48}
                      placeholder="Ej. Matías Valenzuela"
                      className="w-full min-h-[44px] rounded-xl bg-[#111117] border border-white/[0.1] focus:border-[#707ef9] focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-zinc-300 mb-1.5">Género</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Masculino', 'Femenino', 'Otro'] as ManagerGender[]).map((g) => (
                      <motion.button
                        key={g}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setGender(g)}
                        className={`min-h-[42px] rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          gender === g
                            ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                            : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {g}
                      </motion.button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="dt-manager-career"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    Carrera UFRO
                  </label>
                  <select
                    id="dt-manager-career"
                    value={career}
                    onChange={(e) => setCareer(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#111117] border border-white/[0.1] focus:border-[#707ef9] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                  >
                    {UFRO_CAREERS.map((c) => (
                      <option key={c.carrera} value={c.carrera} className="bg-[#111117]">
                        {c.carrera}
                      </option>
                    ))}
                  </select>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span className="truncate">{selectedCareerObj.facultad}</span>
                    <span className="font-mono text-zinc-300 tabular-nums shrink-0">
                      Duración: {yearsTotal} años (+2 postgrado)
                    </span>
                  </div>
                </div>
              </div>

              {error && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/25 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <motion.button
                type="submit"
                id="btn-dt-to-team-select"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.985 }}
                className="w-full min-h-[48px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-6 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Elegir equipo</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </form>
          </div>

          {/* RIGHT: Global Weekly Rankings */}
          <div className="lg:col-span-7 obsidian-card rounded-2xl overflow-hidden">
            <div className="p-6 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-4 bg-[#0c0c10]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                  <span className="inline-flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5" />
                    {rankingScope === 'week'
                      ? `Ranking Semanal · ${weekLabel ?? `Semana ${weekKey}`}${dateRangeLabel ? ` (${dateRangeLabel})` : ''}`
                      : 'Histórico Global'}
                  </span>
                </div>
                <h2 className="text-xl font-medium text-white">
                  Mejores Carreras de <span className="font-editorial text-[#c8ceff]">NOT F.C</span>
                </h2>
                {rankingScope === 'week' && countdownLabel ? (
                  <p className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5 tabular-nums">
                    <Clock className="w-3 h-3 text-[#a5b0ff]" />
                    Reinicia lunes 00:00 (Chile) · {countdownLabel}
                  </p>
                ) : (
                  <p className="text-xs text-zinc-500">
                    Haz clic en cualquier DT para ver el resumen de su carrera y el desglose del índice.
                  </p>
                )}
              </div>

              {onChangeRankingScope && (
                <div className="inline-flex items-center gap-1 rounded-full bg-[#111117] border border-white/[0.08] p-1 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => onChangeRankingScope('week')}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                      rankingScope === 'week'
                        ? 'bg-white text-[#050507]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Esta semana
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeRankingScope('all')}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                      rankingScope === 'all'
                        ? 'bg-white text-[#050507]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Histórico
                  </button>
                </div>
              )}
            </div>

            {leaderboardLoading ? (
              <div className="p-8 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-12 rounded-xl bg-white/[0.04]"
                  />
                ))}
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Award className="w-8 h-8 text-zinc-600 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-zinc-200">
                    {rankingScope === 'week'
                      ? 'Aún no hay carreras registradas esta semana'
                      : 'Aún no hay carreras registradas'}
                  </p>
                  <p className="text-xs text-zinc-500 max-w-md mx-auto">
                    Completa tu trayectoria universitaria como Director Técnico y guarda tu carrera al
                    finalizar para liderar el ranking semanal. Se reinicia cada lunes a las 00:00 (Chile).
                  </p>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-[0.06em] text-zinc-500">
                      <th className="py-3 pl-5 pr-2 font-medium w-10">#</th>
                      <th className="py-3 px-2 font-medium">Director Técnico</th>
                      <th className="py-3 px-2 font-medium hidden sm:table-cell">
                        Club · Disciplina
                      </th>
                      <th className="py-3 px-2 font-medium text-right">Títulos</th>
                      <th className="py-3 px-2 font-medium text-right hidden sm:table-cell">
                        Récord
                      </th>
                      <th className="py-3 pl-2 pr-5 font-medium text-right">Índice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-xs">
                    {leaderboard.slice(0, 20).map((entry, idx) => {
                      const idxData = resolveDtDisplayIndex(entry);
                      return (
                        <tr
                          key={entry.id}
                          onClick={() => setInspectedEntry(entry)}
                          className="hover:bg-white/[0.04] cursor-pointer transition-colors"
                        >
                          <td className="py-3 pl-5 pr-2 font-mono text-[#a5b0ff] font-semibold tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p className="font-medium text-white truncate max-w-[155px]">
                                {entry.managerName}
                              </p>
                              {weeklyChampionUids.includes(entry.uid) && (
                                <span
                                  title="Campeón de una semana anterior"
                                  className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-200 shrink-0"
                                >
                                  <Crown className="w-2.5 h-2.5" />
                                  Camp.
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-500 truncate max-w-[170px]">
                              {entry.career}
                            </p>
                          </td>
                          <td className="py-3 px-2 hidden sm:table-cell">
                            <div className="flex items-center gap-2">
                              <TeamCrest
                                escudo={entry.clubEscudo}
                                sigla={entry.clubSigla}
                                nombre={entry.clubName}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <p className="text-zinc-200 truncate max-w-[160px]">
                                  {entry.clubName}
                                </p>
                                <p className="text-[11px] text-zinc-500 truncate">
                                  {entry.disciplineLabel}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-2 text-right font-mono text-amber-300 tabular-nums">
                            {entry.titlesCount}
                          </td>
                          <td className="py-3 px-2 text-right font-mono text-zinc-400 tabular-nums hidden sm:table-cell">
                            {entry.wins}G-{entry.draws}E-{entry.losses}P
                          </td>
                          <td className="py-3 pl-2 pr-5 text-right">
                            <div className="inline-flex flex-col items-end">
                              <span className="font-mono font-semibold text-sm text-[#c8ceff] tabular-nums leading-tight">
                                {idxData.careerIndex}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-full border mt-0.5 leading-none ${getIndexTierBadgeClass(idxData.indexTier)}`}
                              >
                                {idxData.indexTier}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="px-5 py-2.5 border-t border-white/[0.06] text-[11px] text-zinc-500 bg-[#09090d]">
                  Selecciona cualquier carrera para abrir su resumen, palmarés y desglose del Índice.
                </div>
              </div>
            )}

            <WeeklyPodiumsStrip
              podiums={previousPodiums}
              title="Podios semanales anteriores (NOT F.C)"
              onSelectEntryId={(id) => {
                const match =
                  leaderboard.find((e) => e.id === id) ??
                  previousPodiumEntries.find((e) => e.id === id);
                if (match) setInspectedEntry(match);
              }}
            />
          </div>
        </div>
      </div>

      {inspectedEntry && (() => {
        const idxData = resolveDtDisplayIndex(inspectedEntry);
        const summaryText =
          inspectedEntry.summaryText ||
          buildDtCareerSummaryText({
            managerName: inspectedEntry.managerName,
            clubName: inspectedEntry.clubName,
            disciplineLabel: inspectedEntry.disciplineLabel,
            seasonsCompleted: inspectedEntry.seasonsCompleted,
            titlesCount: inspectedEntry.titlesCount,
            wins: inspectedEntry.wins,
            draws: inspectedEntry.draws,
            losses: inspectedEntry.losses,
            winRate: inspectedEntry.winRate,
            reputation: inspectedEntry.reputation,
            clubsCount: inspectedEntry.clubsManaged?.length,
          });
        const clubsList =
          inspectedEntry.clubsManaged && inspectedEntry.clubsManaged.length > 0
            ? inspectedEntry.clubsManaged
            : [inspectedEntry.clubName];

        return (
          <CareerRankingSummaryModal
            open={true}
            ariaLabel={`Resumen de carrera DT de ${inspectedEntry.managerName}`}
            kicker={`Director Técnico · ${inspectedEntry.disciplineLabel}`}
            title={inspectedEntry.managerName}
            subtitle={`${inspectedEntry.clubName} · ${inspectedEntry.career}`}
            headerBadge={
              <TeamCrest
                escudo={inspectedEntry.clubEscudo}
                sigla={inspectedEntry.clubSigla}
                nombre={inspectedEntry.clubName}
                size="sm"
              />
            }
            careerIndex={idxData.careerIndex}
            indexTier={idxData.indexTier}
            rawScore={inspectedEntry.score}
            weekKey={inspectedEntry.weekKey}
            summaryText={summaryText}
            stats={[
              {
                label: 'Títulos',
                value: String(inspectedEntry.titlesCount),
                accent: 'amber',
              },
              {
                label: 'Récord',
                value: `${inspectedEntry.wins}G-${inspectedEntry.draws}E-${inspectedEntry.losses}P`,
              },
              {
                label: 'Efectividad',
                value: `${inspectedEntry.winRate}%`,
                accent: 'emerald',
              },
              {
                label: 'Reputación',
                value: `${inspectedEntry.reputation} / 100`,
                accent: 'primary',
              },
            ]}
            breakdown={idxData.breakdown}
            trophiesSection={
              inspectedEntry.titles && inspectedEntry.titles.length > 0 ? (
                <div className="space-y-2">
                  {inspectedEntry.titles.map((t) => (
                    <div
                      key={`${t.id}-${t.year}`}
                      className="flex items-start justify-between gap-2 text-xs text-white/80"
                    >
                      <span className="truncate">
                        <strong className="text-white font-medium">{t.name}</strong>
                        <span className="text-white/45"> · {t.clubName}</span>
                      </span>
                      <span className="font-mono text-white/45 tabular-nums shrink-0">
                        {t.year}
                      </span>
                    </div>
                  ))}
                </div>
              ) : inspectedEntry.titlesCount > 0 ? (
                <p className="text-xs text-white/65">
                  Conquistó {inspectedEntry.titlesCount} título
                  {inspectedEntry.titlesCount === 1 ? '' : 's'} oficial
                  {inspectedEntry.titlesCount === 1 ? '' : 'es'} (carrera registrada antes del
                  detalle histórico).
                </p>
              ) : (
                <p className="text-xs text-white/45">Sin títulos oficiales registrados.</p>
              )
            }
            awardsSection={
              inspectedEntry.awardsWon && inspectedEntry.awardsWon.length > 0 ? (
                <div className="space-y-2">
                  {inspectedEntry.awardsWon.map((a, i) => (
                    <div
                      key={`${a.seasonYear}-${a.label}-${i}`}
                      className="flex items-start justify-between gap-2 text-xs text-white/80"
                    >
                      <span className="truncate">
                        <strong className="text-white font-medium">{a.label}</strong>
                        {a.recipient && (
                          <span className="text-white/45"> · {a.recipient}</span>
                        )}
                      </span>
                      <span className="font-mono text-white/45 tabular-nums shrink-0">
                        {a.seasonYear}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-white/45">
                  Sin galardones individuales detallados.
                </p>
              )
            }
            trajectorySection={
              inspectedEntry.seasonHistory && inspectedEntry.seasonHistory.length > 0 ? (
                <div className="space-y-2 text-xs">
                  {inspectedEntry.seasonHistory.map((s) => (
                    <div
                      key={`${s.seasonYear}-${s.clubName}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b border-white/[0.05] last:border-b-0"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-[#a5b0ff] mr-2 tabular-nums">
                          {s.seasonYear}
                        </span>
                        <span className="font-medium text-white/90">{s.clubName}</span>
                        <span className="text-white/45 ml-1.5">
                          ({s.divisionLevel}ª Div · {s.leaguePosition}º)
                        </span>
                        {s.promoted && (
                          <span className="ml-2 text-[10px] text-emerald-300 font-medium">
                            Ascenso
                          </span>
                        )}
                        {s.relegated && (
                          <span className="ml-2 text-[10px] text-rose-300 font-medium">
                            Descenso
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-white/55 tabular-nums">
                        {s.wins}G-{s.draws}E-{s.losses}P
                        {s.titlesWon.length > 0 ? ` · ${s.titlesWon.length} 🏆` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 text-xs">
                  {clubsList.map((clubName, idx) => (
                    <span
                      key={`${clubName}-${idx}`}
                      className="px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/[0.08] text-white/80"
                    >
                      {clubName}
                    </span>
                  ))}
                  <span className="text-white/45 self-center ml-1">
                    · {inspectedEntry.seasonsCompleted} temp.
                  </span>
                </div>
              )
            }
            onClose={() => setInspectedEntry(null)}
          />
        );
      })()}
    </motion.div>
  );
}
