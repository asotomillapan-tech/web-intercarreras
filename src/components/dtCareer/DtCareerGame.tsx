import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bell,
  Briefcase,
  Calendar,
  ClipboardList,
  Home,
  Settings,
  Users,
} from 'lucide-react';
import { LOGO_LIGHT_SVG } from '../../data/ufroSeed';
import { EDITORIAL_EASE } from '../MotionPrimitives';
import type { AppUserProfile, Player, TournamentState } from '../../types/tournament';
import {
  fetchDtCareerValuationContext,
  fetchWeeklyDtCareerLeaderboardBundle,
  saveDtCareerLeaderboardEntry,
  type DtCareerAwardsSummary,
  type DtCareerLeaderboardRecord,
} from '../../services/repositories/votingRepository';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type ClubExpectations,
  type DtCareerState,
  type DtClub,
  type DtDisciplineGroup,
  type DtExternalClubCandidate,
  type DtHubTab,
  type DtJobApplicationResult,
  type DtPlayer,
  type DtSettings,
  type DtStartScenarioId,
  type DtTactics,
  type DtTrainingFocus,
  type ManagerGender,
} from '../../domain/dtCareer/types';
import {
  assignDevelopmentPlan,
  buildAllF7CandidatesFromTeams,
  buildDefaultStaff,
  evaluateBoardObjectives,
  evaluateJobApplication,
  migrateLoadedCareerState,
  promoteYouthProspect,
  startScoutAssignment,
  upgradeStaffMember,
} from '../../domain/dtCareer/fc27Features';
import { buildInitialNewsFeed, buildInitialThreads } from '../../domain/dtCareer/narrativeEngine';
import { DtFc27CentralWidgets } from './fc27/DtFc27CentralWidgets';
import { DtFc27ManagementPanel } from './fc27/DtFc27ManagementPanel';
import { DtFc27SquadPanel } from './fc27/DtFc27SquadPanel';
import { DtFc27KeyMomentsModal } from './fc27/DtFc27KeyMomentsModal';
import { snapToUfroMatchday } from '../../domain/dtCareer/ufroCalendar';
import {
  advanceToNextEvent,
  applyMatchResultToState,
  assignPlayerTraining,
  createNewCareerState,
  prepareFarewellMatch,
  registerTransferDeal,
  simulateUntilDate,
  startNextSeason,
} from '../../domain/dtCareer/seasonEngine';
import {
  applyChatReplyToState,
  buildDtLeaderboardRecord,
} from '../../domain/dtCareer/narrativeEngine';
import {
  formatWeeklyCountdown,
  getChileWeekInfo,
  type WeeklyPodiumWeek,
} from '../../domain/weeklyRanking';
import {
  CURRENT_OVR_CALIBRATION_VERSION,
  buildDisciplineUniverse,
  formatClp,
  getClubAverageOvr,
  isGenericPositionText,
  recalibrateCareerSaveOvrs,
  reconcileClubLineup,
  syncCareerRealPlayerAges,
  type DtValuationAwardsContext,
} from '../../domain/dtCareer/clubValuation';
import {
  applyPostMatchPressReply,
  computeSeasonAwards,
  loanPlayerToLowerDivision,
  runClubFundraiser,
  selectSeasonSponsor,
  signMechonCandidate,
  type PressTone,
} from '../../domain/dtCareer/careerExtras';
import {
  applyPlayerOneOnOneTalk,
  applyPreMatchPress,
  applyRecoverySession,
  applyTeamMeeting,
  createPlayerPromise,
  dismissDeadlineDay,
  replyToNewsPostAsDt,
  resolveDeadlineDayDeal,
  setWeeklyTrainingLoad,
  toggleNewsCommentLike,
  toggleNewsPostLike,
} from '../../domain/dtCareer/interactionsEngine';
import { voteNewsPoll } from '../../domain/dtCareer/feedEnhancements';
import { quickSimMatch, type LiveMatchSimState } from '../../domain/dtCareer/matchSimEngine';
import {
  buildCompactSlotSummary,
  type DtCompactSlotSummary,
} from '../../domain/dtCareer/saveStorage';
import { sendPlayerToCantera } from '../../domain/dtCareer/transfersAndAcademy';
import {
  deleteCloudCareerSlot,
  downloadCloudCareerSlot,
  fetchCloudCareerSlotSummaries,
  flushCareerSlotSyncBackup,
  loadAllLocalCareerSlotsAsync,
  loadSyncSlotSummaries,
  persistCareerSlotLocal,
  uploadCareerSlotToCloud,
  type CloudSlotMeta,
} from '../../services/dtCareerStorage';
import { TeamCrest } from '../TeamCrest';
import {
  DtSetupView,
  type DtSaveSlotIndex,
  type DtSaveSlotSummary,
} from './DtSetupView';
import { DtTeamSelectView } from './DtTeamSelectView';
import { DtSigningLetterView } from './DtSigningLetterView';
import { DtCentralTab } from './DtCentralTab';
import { DtNotificationsTab } from './DtNotificationsTab';
import { DtSquadTab } from './DtSquadTab';
import { DtTacticsTab } from './DtTacticsTab';
import { DtTransfersTab } from './DtTransfersTab';
import { DtManagementTab } from './DtManagementTab';
import { DtCalendarTab } from './DtCalendarTab';
import { DtSettingsTab } from './DtSettingsTab';
import { DtMatchdayView } from './DtMatchdayView';
import { DtFarewellView } from './DtFarewellView';
import { DtTotyGalaModal } from './DtTotyGalaModal';

const CLOUD_SYNC_DEBOUNCE_MS = 3500;

interface DtCareerGameProps {
  state: TournamentState;
  currentUser: AppUserProfile | null;
  onOpenAuth: () => void;
  onBackToHub: () => void;
}

export function DtCareerGame({
  state,
  currentUser,
  onOpenAuth,
  onBackToHub,
}: DtCareerGameProps) {
  const isAuthenticated = Boolean(currentUser && currentUser.authSource === 'google');

  const [syncSummaries, setSyncSummaries] = useState<
    Record<DtSaveSlotIndex, DtCompactSlotSummary | null>
  >(() => loadSyncSlotSummaries());
  const [savedSlots, setSavedSlots] = useState<
    Record<DtSaveSlotIndex, DtCareerState | null>
  >({ 1: null, 2: null, 3: null });
  const [localMeta, setLocalMeta] = useState<
    Record<DtSaveSlotIndex, { updatedAt: number; checksum: string } | null>
  >({ 1: null, 2: null, 3: null });
  const [localLoaded, setLocalLoaded] = useState(false);

  const [activeSlot, setActiveSlot] = useState<DtSaveSlotIndex>(() => {
    const initial = loadSyncSlotSummaries();
    if (!initial[1]) return 1;
    if (!initial[2]) return 2;
    if (!initial[3]) return 3;
    return 1;
  });
  const [career, setCareer] = useState<DtCareerState | null>(null);
  const [setupDraft, setSetupDraft] = useState<{
    name: string;
    gender: ManagerGender;
    career: string;
    facultad: string;
  } | null>(null);
  const [screen, setScreen] = useState<'setup' | 'team-select' | 'active'>('setup');
  const [manualGalaYear, setManualGalaYear] = useState<number | null>(null);

  const [cloudSlotsMeta, setCloudSlotsMeta] = useState<
    Record<DtSaveSlotIndex, CloudSlotMeta | null>
  >({ 1: null, 2: null, 3: null });
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'idle' | 'saving' | 'synced' | 'error'
  >('idle');
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(null);
  const [loadingSlot, setLoadingSlot] = useState<DtSaveSlotIndex | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [keyMomentsMatchId, setKeyMomentsMatchId] = useState<string | null>(null);

  const careerRef = useRef<DtCareerState | null>(null);
  const activeSlotRef = useRef<DtSaveSlotIndex>(activeSlot);
  const userPickedSlotRef = useRef(false);
  const lastCloudChecksumRef = useRef<Record<DtSaveSlotIndex, string | null>>({
    1: null,
    2: null,
    3: null,
  });
  const cloudDebounceTimerRef = useRef<number | null>(null);
  const initialCloudReconciledForUidRef = useRef<string | null>(null);
  const liveTeamsRef = useRef(state.teams);
  liveTeamsRef.current = state.teams;
  activeSlotRef.current = activeSlot;
  careerRef.current = career;

  const [valuationPlayers, setValuationPlayers] = useState<Player[] | null>(null);
  const [valuationAwardsSummary, setValuationAwardsSummary] =
    useState<DtCareerAwardsSummary | null>(null);
  const [valuationLoaded, setValuationLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetchDtCareerValuationContext()
      .then((ctx) => {
        if (!active) return;
        if (ctx.players.length > 0) setValuationPlayers(ctx.players);
        setValuationAwardsSummary(ctx.awardsSummary);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setValuationLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const effectivePlayers = useMemo<Player[]>(() => {
    if (!valuationPlayers || valuationPlayers.length === 0) return state.players;
    const byId = new Map<string, Player>();
    for (const p of valuationPlayers) byId.set(p.id, p);
    for (const p of state.players) {
      const existing = byId.get(p.id);
      byId.set(
        p.id,
        existing
          ? {
              ...existing,
              ...p,
              fechaNacimiento: p.fechaNacimiento || existing.fechaNacimiento,
              posicion:
                p.posicion && !isGenericPositionText(p.posicion)
                  ? p.posicion
                  : existing.posicion || p.posicion,
              esSeleccionadoUfro: Boolean(existing.esSeleccionadoUfro || p.esSeleccionadoUfro),
            }
          : p
      );
    }
    return Array.from(byId.values());
  }, [valuationPlayers, state.players]);

  const awardsContext = useMemo<DtValuationAwardsContext>(
    () => ({
      totyBallots: state.totyBallots,
      totyConfigs: state.totyConfigs,
      mvpVotes: state.mvpVotes,
      championshipMvpVotes: state.championshipMvpVotes,
      positionAwardVotes: state.positionAwardVotes,
      totyPlayerCards: state.totyPlayerCards,
      awardsSummary: valuationAwardsSummary ?? undefined,
      ovrConfig: state.ovrConfig,
    }),
    [
      state.totyBallots,
      state.totyConfigs,
      state.mvpVotes,
      state.championshipMvpVotes,
      state.positionAwardVotes,
      state.totyPlayerCards,
      valuationAwardsSummary,
      state.ovrConfig,
    ]
  );

  // Load full local saves asynchronously from IndexedDB (+ localStorage fallback/migration)
  useEffect(() => {
    let active = true;
    loadAllLocalCareerSlotsAsync(liveTeamsRef.current)
      .then((loaded) => {
        if (!active) return;
        setSavedSlots({
          1: loaded[1]?.career ?? null,
          2: loaded[2]?.career ?? null,
          3: loaded[3]?.career ?? null,
        });
        setLocalMeta({
          1: loaded[1]
            ? { updatedAt: loaded[1].updatedAt, checksum: loaded[1].checksum }
            : null,
          2: loaded[2]
            ? { updatedAt: loaded[2].updatedAt, checksum: loaded[2].checksum }
            : null,
          3: loaded[3]
            ? { updatedAt: loaded[3].updatedAt, checksum: loaded[3].checksum }
            : null,
        });
        setSyncSummaries({
          1: loaded[1]?.summary ?? null,
          2: loaded[2]?.summary ?? null,
          3: loaded[3]?.summary ?? null,
        });
        if (!userPickedSlotRef.current && !careerRef.current) {
          const firstEmpty: DtSaveSlotIndex = !loaded[1]
            ? 1
            : !loaded[2]
              ? 2
              : !loaded[3]
                ? 3
                : 1;
          activeSlotRef.current = firstEmpty;
          setActiveSlot(firstEmpty);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLocalLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshCloudSlots = useCallback(async () => {
    if (!isAuthenticated) return;
    setCloudSyncing(true);
    setCloudNotice(null);
    try {
      const remote = await fetchCloudCareerSlotSummaries();
      setCloudSlotsMeta(remote);
      lastCloudChecksumRef.current = {
        1: remote[1]?.checksum ?? null,
        2: remote[2]?.checksum ?? null,
        3: remote[3]?.checksum ?? null,
      };
      setCloudLoaded(true);
      setCloudSyncStatus((prev) => (prev === 'error' ? 'idle' : prev));
    } catch {
      setCloudNotice(
        'No se pudo sincronizar con la nube ahora; tus partidas guardadas en este dispositivo siguen disponibles.'
      );
      setCloudSyncStatus('error');
    } finally {
      setCloudSyncing(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setCloudSlotsMeta({ 1: null, 2: null, 3: null });
      setCloudLoaded(false);
      setCloudSyncStatus('idle');
      setLastCloudSyncAt(null);
      setCloudNotice(null);
      lastCloudChecksumRef.current = { 1: null, 2: null, 3: null };
      initialCloudReconciledForUidRef.current = null;
      return;
    }
    void refreshCloudSlots();
  }, [isAuthenticated, currentUser?.uid, refreshCloudSlots]);

  const syncSlotToCloud = useCallback(
    async (
      slot: DtSaveSlotIndex,
      targetCareer: DtCareerState,
      updatedAt: number = Date.now(),
      force = false
    ) => {
      if (!isAuthenticated) return;
      setCloudSyncStatus('saving');
      try {
        const res = await uploadCareerSlotToCloud(slot, targetCareer, updatedAt);
        if (!force && res.checksum === lastCloudChecksumRef.current[slot] && res.skipped) {
          setCloudSyncStatus('synced');
          setLastCloudSyncAt(Date.now());
          return;
        }
        lastCloudChecksumRef.current[slot] = res.checksum;
        setCloudSlotsMeta((prev) => ({
          ...prev,
          [slot]: {
            slot,
            careerId: targetCareer.id,
            encoding: 'gzip-base64',
            checksum: res.checksum,
            byteSize: res.byteSize,
            summary: res.summary,
            updatedAt: res.updatedAt,
          },
        }));
        setLastCloudSyncAt(Date.now());
        setCloudSyncStatus('synced');
        setCloudNotice(null);
      } catch {
        setCloudSyncStatus('error');
      }
    },
    [isAuthenticated]
  );

  const scheduleCloudSync = useCallback(
    (slot: DtSaveSlotIndex, targetCareer: DtCareerState, updatedAt: number) => {
      if (!isAuthenticated) return;
      if (cloudDebounceTimerRef.current !== null) {
        window.clearTimeout(cloudDebounceTimerRef.current);
      }
      cloudDebounceTimerRef.current = window.setTimeout(() => {
        cloudDebounceTimerRef.current = null;
        void syncSlotToCloud(slot, targetCareer, updatedAt);
      }, CLOUD_SYNC_DEBOUNCE_MS);
    },
    [isAuthenticated, syncSlotToCloud]
  );

  // One-time per signed-in session reconciliation: upload local-only or newer local slots to cloud
  useEffect(() => {
    if (!isAuthenticated || !localLoaded || !cloudLoaded || !currentUser?.uid) return;
    if (initialCloudReconciledForUidRef.current === currentUser.uid) return;
    initialCloudReconciledForUidRef.current = currentUser.uid;

    const slotsToUpload: Array<{ slot: DtSaveSlotIndex; data: DtCareerState; ts: number }> = [];
    for (const slotNum of [1, 2, 3] as DtSaveSlotIndex[]) {
      const localCareer = savedSlots[slotNum];
      const localInfo = localMeta[slotNum];
      const cloudInfo = cloudSlotsMeta[slotNum];
      if (!localCareer) continue;
      if (
        !cloudInfo ||
        (localInfo &&
          localInfo.updatedAt > cloudInfo.updatedAt + 2000 &&
          localInfo.checksum !== cloudInfo.checksum)
      ) {
        slotsToUpload.push({
          slot: slotNum,
          data: localCareer,
          ts: localInfo?.updatedAt || Date.now(),
        });
      }
    }
    if (slotsToUpload.length === 0) return;
    void (async () => {
      for (const item of slotsToUpload) {
        await syncSlotToCloud(item.slot, item.data, item.ts);
      }
    })();
  }, [
    isAuthenticated,
    localLoaded,
    cloudLoaded,
    currentUser?.uid,
    savedSlots,
    localMeta,
    cloudSlotsMeta,
    syncSlotToCloud,
  ]);

  // Flush active save synchronously on tab close / visibility hidden + clean timer on unmount
  useEffect(() => {
    const flushNow = () => {
      const current = careerRef.current;
      if (current) {
        flushCareerSlotSyncBackup(activeSlotRef.current, current);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (cloudDebounceTimerRef.current !== null) {
        window.clearTimeout(cloudDebounceTimerRef.current);
        cloudDebounceTimerRef.current = null;
      }
    };
  }, []);

  // Automatically upgrade pre-v7 saves (only once authoritative valuation data actually arrived)
  // and continuously reconcile exact real database ages onto all local, active, and cloud-resumed careers.
  useEffect(() => {
    if (!valuationLoaded || !localLoaded) return;
    const hasAuthoritativeValuation = valuationAwardsSummary !== null;

    const targetOvrRevision = state.ovrConfig?.revision ?? 0;
    const upgradeAndSyncCareer = (target: DtCareerState): DtCareerState => {
      let next = target;
      if (
        hasAuthoritativeValuation &&
        (next.ovrCalibrationVersion !== CURRENT_OVR_CALIBRATION_VERSION ||
          (next.ovrConfigRevision ?? 0) !== targetOvrRevision)
      ) {
        next = recalibrateCareerSaveOvrs(
          next,
          state.teams,
          effectivePlayers,
          state.matches,
          awardsContext
        );
      }
      return syncCareerRealPlayerAges(next, effectivePlayers, awardsContext);
    };

    let changed = false;
    const nextSlots: Record<DtSaveSlotIndex, DtCareerState | null> = { ...savedSlots };
    const upgradedSlots: Array<{ slot: DtSaveSlotIndex; data: DtCareerState }> = [];
    for (const slotNum of [1, 2, 3] as DtSaveSlotIndex[]) {
      const slotCareer = savedSlots[slotNum];
      if (!slotCareer) continue;
      const upgraded = upgradeAndSyncCareer(slotCareer);
      if (upgraded !== slotCareer) {
        nextSlots[slotNum] = upgraded;
        upgradedSlots.push({ slot: slotNum, data: upgraded });
        changed = true;
      }
    }
    if (changed) {
      setSavedSlots(nextSlots);
      for (const item of upgradedSlots) {
        const now = Date.now();
        const summary = buildCompactSlotSummary(item.slot, item.data, now);
        if (summary) {
          setSyncSummaries((prev) => ({ ...prev, [item.slot]: summary }));
        }
        void persistCareerSlotLocal(item.slot, item.data, now).then((res) => {
          if (res.ok) {
            setLocalMeta((prev) => ({
              ...prev,
              [item.slot]: { updatedAt: res.updatedAt, checksum: res.checksum },
            }));
          }
        });
      }
    }
    if (career) {
      const upgraded = upgradeAndSyncCareer(career);
      if (upgraded !== career) {
        const now = Date.now();
        careerRef.current = upgraded;
        setCareer(upgraded);
        setSavedSlots((prev) => ({ ...prev, [activeSlot]: upgraded }));
        void persistCareerSlotLocal(activeSlot, upgraded, now);
        if (isAuthenticated) {
          scheduleCloudSync(activeSlot, upgraded, now);
        }
      }
    }
  }, [
    valuationLoaded,
    valuationAwardsSummary,
    localLoaded,
    savedSlots,
    career,
    activeSlot,
    isAuthenticated,
    scheduleCloudSync,
    state.teams,
    effectivePlayers,
    state.matches,
    awardsContext,
    state.ovrConfig?.revision,
  ]);

  // Weekly global leaderboard state (strictly anchored to Monday 00:00 America/Santiago)
  const [weekInfo, setWeekInfo] = useState(() => getChileWeekInfo(new Date()));
  const [rankingScope, setRankingScope] = useState<'week' | 'all'>('week');
  const [leaderboard, setLeaderboard] = useState<DtCareerLeaderboardRecord[]>([]);
  const [previousPodiums, setPreviousPodiums] = useState<WeeklyPodiumWeek[]>([]);
  const [previousPodiumEntries, setPreviousPodiumEntries] = useState<DtCareerLeaderboardRecord[]>([]);
  const [weeklyChampionUids, setWeeklyChampionUids] = useState<string[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);

  useEffect(() => {
    if (screen !== 'setup' && career) return;
    setWeekInfo(getChileWeekInfo(new Date()));
    const timer = window.setInterval(() => {
      setWeekInfo(getChileWeekInfo(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [screen, career]);

  useEffect(() => {
    let active = true;
    setLeaderboardLoading(true);
    fetchWeeklyDtCareerLeaderboardBundle(
      rankingScope === 'week' ? weekInfo.weekKey : undefined,
      50,
      rankingScope
    )
      .then((bundle) => {
        if (!active) return;
        setLeaderboard(bundle.entries);
        setPreviousPodiums(bundle.previousPodiums ?? []);
        setPreviousPodiumEntries(bundle.previousPodiumEntries ?? []);
        setWeeklyChampionUids(bundle.weeklyChampionUids ?? []);
      })
      .catch(() => {
        if (!active) return;
        setLeaderboard([]);
      })
      .finally(() => {
        if (active) setLeaderboardLoading(false);
      });
    return () => {
      active = false;
    };
  }, [weekInfo.weekKey, rankingScope]);

  // Snap viewport cleanly to top whenever moving between screens, phases, or tabs
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [screen, career?.phase, career?.activeTab]);

  const slotSummaries = useMemo<Record<DtSaveSlotIndex, DtSaveSlotSummary | null>>(() => {
    const teamCrestByName = new Map<string, string>();
    const teamCrestBySigla = new Map<string, string>();
    for (const t of state.teams) {
      if (t.escudo) {
        teamCrestByName.set(t.nombre.toLowerCase(), t.escudo);
        teamCrestBySigla.set(t.sigla.toLowerCase(), t.escudo);
      }
    }

    const resolveSlot = (slotNum: DtSaveSlotIndex): DtSaveSlotSummary | null => {
      const localCareer = savedSlots[slotNum];
      const localTs = localMeta[slotNum]?.updatedAt ?? syncSummaries[slotNum]?.updatedAt ?? 0;
      const localSummary = localCareer
        ? buildCompactSlotSummary(slotNum, localCareer, localTs)
        : syncSummaries[slotNum];
      const cloudMeta = cloudSlotsMeta[slotNum];
      const cloudSummary = cloudMeta?.summary ?? null;

      if (!localSummary && !cloudSummary) return null;

      let chosen: DtCompactSlotSummary;
      let storageStatus: 'synced' | 'local' | 'cloud';
      if (localSummary && cloudSummary) {
        const cloudTs = cloudMeta?.updatedAt ?? cloudSummary.updatedAt ?? 0;
        chosen = cloudTs > localTs + 1500 ? cloudSummary : localSummary;
        storageStatus = 'synced';
      } else if (cloudSummary) {
        chosen = cloudSummary;
        storageStatus = 'cloud';
      } else {
        chosen = localSummary!;
        storageStatus = 'local';
      }

      const hydratedEscudo =
        chosen.clubEscudo ||
        teamCrestByName.get(chosen.clubName.toLowerCase()) ||
        teamCrestBySigla.get(chosen.clubSigla.toLowerCase()) ||
        undefined;

      return {
        slot: slotNum,
        managerName: chosen.managerName,
        clubName: chosen.clubName,
        clubSigla: chosen.clubSigla,
        clubEscudo: hydratedEscudo,
        disciplineLabel: chosen.disciplineLabel,
        seasonYear: chosen.seasonYear,
        dateLabel: chosen.dateLabel,
        recordLabel: chosen.recordLabel,
        storageStatus,
        updatedAt: chosen.updatedAt,
      };
    };

    return {
      1: resolveSlot(1),
      2: resolveSlot(2),
      3: resolveSlot(3),
    };
  }, [savedSlots, localMeta, syncSummaries, cloudSlotsMeta, state.teams]);

  const commitCareer = useCallback(
    (
      slot: DtSaveSlotIndex,
      nextCareer: DtCareerState,
      options?: { immediateCloud?: boolean }
    ) => {
      const now = Date.now();
      careerRef.current = nextCareer;
      activeSlotRef.current = slot;
      setCareer(nextCareer);
      setSavedSlots((prev) => ({ ...prev, [slot]: nextCareer }));

      const nextSummary = buildCompactSlotSummary(slot, nextCareer, now);
      if (nextSummary) {
        setSyncSummaries((prev) => ({ ...prev, [slot]: nextSummary }));
      }

      void persistCareerSlotLocal(slot, nextCareer, now).then((res) => {
        if (res.ok) {
          setLocalMeta((prev) => ({
            ...prev,
            [slot]: { updatedAt: res.updatedAt, checksum: res.checksum },
          }));
        }
      });

      if (isAuthenticated) {
        if (options?.immediateCloud) {
          if (cloudDebounceTimerRef.current !== null) {
            window.clearTimeout(cloudDebounceTimerRef.current);
            cloudDebounceTimerRef.current = null;
          }
          void syncSlotToCloud(slot, nextCareer, now);
        } else {
          scheduleCloudSync(slot, nextCareer, now);
        }
      }
    },
    [isAuthenticated, scheduleCloudSync, syncSlotToCloud]
  );

  const updateCareer = useCallback(
    (
      updater: (prev: DtCareerState) => DtCareerState,
      options?: { immediateCloud?: boolean }
    ) => {
      const current = careerRef.current;
      if (!current) return;
      const next = updater(current);
      if (next === current) return;
      commitCareer(activeSlotRef.current, next, options);
    },
    [commitCareer]
  );

  const handleSelectSlot = (slot: DtSaveSlotIndex) => {
    userPickedSlotRef.current = true;
    activeSlotRef.current = slot;
    setActiveSlot(slot);
  };

  const handleResumeSlot = async (slot: DtSaveSlotIndex) => {
    const localCareer = savedSlots[slot];
    const localInfo = localMeta[slot];
    const cloudInfo = cloudSlotsMeta[slot];

    const shouldFetchCloud =
      isAuthenticated &&
      Boolean(cloudInfo) &&
      (!localCareer ||
        ((cloudInfo?.updatedAt ?? 0) > (localInfo?.updatedAt ?? 0) + 1500 &&
          cloudInfo?.checksum !== localInfo?.checksum));

    if (shouldFetchCloud) {
      setLoadingSlot(slot);
      setCloudNotice(null);
      try {
        const downloaded = await downloadCloudCareerSlot(slot, liveTeamsRef.current);
        if (downloaded) {
          const migratedCloud = migrateLoadedCareerState(downloaded.career, snapToUfroMatchday);
          userPickedSlotRef.current = true;
          activeSlotRef.current = slot;
          careerRef.current = migratedCloud;
          setActiveSlot(slot);
          setCareer(migratedCloud);
          setSavedSlots((prev) => ({ ...prev, [slot]: migratedCloud }));
          setSyncSummaries((prev) => ({ ...prev, [slot]: downloaded.meta.summary }));
          setLocalMeta((prev) => ({
            ...prev,
            [slot]: {
              updatedAt: downloaded.meta.updatedAt,
              checksum: downloaded.meta.checksum,
            },
          }));
          lastCloudChecksumRef.current[slot] = downloaded.meta.checksum;
          setCloudSyncStatus('synced');
          setLastCloudSyncAt(Date.now());
          void persistCareerSlotLocal(slot, migratedCloud, downloaded.meta.updatedAt);
          setScreen('active');
          return;
        }
      } catch {
        setCloudNotice(
          localCareer
            ? 'No se pudo descargar la versión en la nube; cargando tu copia local.'
            : 'No se pudo descargar la partida desde la nube. Reintenta en unos segundos.'
        );
      } finally {
        setLoadingSlot(null);
      }
    }

    let resolvedLocal = localCareer;
    if (!resolvedLocal) {
      setLoadingSlot(slot);
      try {
        const freshLocal = await loadAllLocalCareerSlotsAsync(liveTeamsRef.current);
        const found = freshLocal[slot];
        if (found) {
          resolvedLocal = found.career;
          setSavedSlots((prev) => ({ ...prev, [slot]: found.career }));
          setSyncSummaries((prev) => ({ ...prev, [slot]: found.summary }));
          setLocalMeta((prev) => ({
            ...prev,
            [slot]: { updatedAt: found.updatedAt, checksum: found.checksum },
          }));
        }
      } finally {
        setLoadingSlot(null);
      }
    }

    if (!resolvedLocal) return;
    const migratedLocal = migrateLoadedCareerState(resolvedLocal, snapToUfroMatchday);
    userPickedSlotRef.current = true;
    activeSlotRef.current = slot;
    careerRef.current = migratedLocal;
    setActiveSlot(slot);
    setCareer(migratedLocal);
    if (migratedLocal !== resolvedLocal) {
      setSavedSlots((prev) => ({ ...prev, [slot]: migratedLocal }));
    }
    setScreen('active');
  };

  const handleDeleteSlot = (slot: DtSaveSlotIndex) => {
    if (activeSlotRef.current === slot && cloudDebounceTimerRef.current !== null) {
      window.clearTimeout(cloudDebounceTimerRef.current);
      cloudDebounceTimerRef.current = null;
    }
    setSavedSlots((prev) => ({ ...prev, [slot]: null }));
    setSyncSummaries((prev) => ({ ...prev, [slot]: null }));
    setLocalMeta((prev) => ({ ...prev, [slot]: null }));
    setCloudSlotsMeta((prev) => ({ ...prev, [slot]: null }));
    lastCloudChecksumRef.current[slot] = null;

    void persistCareerSlotLocal(slot, null);
    if (isAuthenticated) {
      void deleteCloudCareerSlot(slot).catch(() => undefined);
    }

    if (activeSlotRef.current === slot && careerRef.current) {
      careerRef.current = null;
      setCareer(null);
      setScreen('setup');
    }
  };

  const handleManualCloudSync = () => {
    const current = careerRef.current;
    if (!current || !isAuthenticated) return;
    if (cloudDebounceTimerRef.current !== null) {
      window.clearTimeout(cloudDebounceTimerRef.current);
      cloudDebounceTimerRef.current = null;
    }
    void syncSlotToCloud(activeSlotRef.current, current, Date.now(), true);
  };

  const handleExitToHub = () => {
    const current = careerRef.current;
    if (current) {
      const slot = activeSlotRef.current;
      flushCareerSlotSyncBackup(slot, current);
      if (isAuthenticated) {
        if (cloudDebounceTimerRef.current !== null) {
          window.clearTimeout(cloudDebounceTimerRef.current);
          cloudDebounceTimerRef.current = null;
        }
        void syncSlotToCloud(slot, current, Date.now());
      }
    }
    onBackToHub();
  };

  const handleContinueToTeamSelect = (draft: {
    name: string;
    gender: ManagerGender;
    career: string;
    facultad: string;
  }) => {
    setSetupDraft(draft);
    setScreen('team-select');
  };

  const handleSignClub = (payload: {
    disciplineGroup: DtDisciplineGroup;
    clubs: DtClub[];
    players: DtPlayer[];
    selectedClubId: string;
    customBudget: number;
    customExpectations: ClubExpectations;
    scenarioId?: DtStartScenarioId;
  }) => {
    if (!setupDraft) return;
    const newCareer = syncCareerRealPlayerAges(
      createNewCareerState({
        managerName: setupDraft.name,
        gender: setupDraft.gender,
        career: setupDraft.career,
        facultad: setupDraft.facultad,
        disciplineGroup: payload.disciplineGroup,
        clubs: payload.clubs,
        players: payload.players,
        selectedClubId: payload.selectedClubId,
        customBudget: payload.customBudget,
        customExpectations: payload.customExpectations,
        scenarioId: payload.scenarioId,
      }),
      effectivePlayers,
      awardsContext
    );
    userPickedSlotRef.current = true;
    commitCareer(activeSlotRef.current, newCareer, { immediateCloud: true });
    setScreen('active');
  };

  const allF7Candidates = useMemo(
    () =>
      career
        ? buildAllF7CandidatesFromTeams(state.teams, career.clubs, career.userClubId)
        : [],
    [state.teams, career]
  );

  const handleApplyCrossBranchClub = (target: DtExternalClubCandidate): DtJobApplicationResult => {
    if (!career) {
      return {
        accepted: false,
        targetClubId: target.id,
        targetClubName: target.nombre,
        targetDisciplineGroup: target.disciplineGroup,
        targetDivisionLevel: target.divisionLevel,
        approvalChancePct: 0,
        message: 'No hay una carrera activa.',
        appliedAtISO: '',
      };
    }
    const result = evaluateJobApplication({ state: career, target });
    if (!result.accepted) {
      updateCareer((prev) => ({
        ...prev,
        lastJobApplicationResult: result,
      }));
      return result;
    }

    // Accepted! Switch club — rebuild universe if crossing between f7-h <-> f7-m
    const switchingBranch = target.disciplineGroup !== career.disciplineGroup;
    if (switchingBranch) {
      const rebuilt = buildDisciplineUniverse(
        target.disciplineGroup,
        state.teams,
        effectivePlayers,
        state.matches,
        awardsContext
      );
      const nextTargetClub =
        rebuilt.clubs.find((c) => c.id === target.id) ?? rebuilt.clubs[0];
      if (!nextTargetClub) return result;
      const freshCareer = createNewCareerState({
        managerName: career.manager.name,
        gender: career.manager.gender,
        career: career.manager.career,
        facultad: career.manager.facultad,
        disciplineGroup: target.disciplineGroup,
        clubs: rebuilt.clubs,
        players: rebuilt.players,
        selectedClubId: nextTargetClub.id,
        scenarioId: career.scenarioId,
      });
      updateCareer((prev) => ({
        ...freshCareer,
        id: prev.id,
        phase: 'hub',
        activeTab: 'central',
        seasonYear: prev.seasonYear,
        manager: {
          ...prev.manager,
          clubsManaged: prev.manager.clubsManaged.includes(nextTargetClub.nombre)
            ? prev.manager.clubsManaged
            : [...prev.manager.clubsManaged, nextTargetClub.nombre],
        },
        seasonsAtCurrentClub: 1,
        lastClubChangeDateISO: freshCareer.currentDateISO,
        lastJobApplicationResult: result,
        careerRecords: prev.careerRecords,
        seasonHistory: prev.seasonHistory,
        awardsHistory: prev.awardsHistory,
        isSacked: false,
        sackedReason: undefined,
      }));
    } else {
      // Same branch (F7 1°, 2°, 3°): swap club, reset seasonsAtCurrentClub = 1, re-trigger welcome!
      updateCareer((prev) => {
        const nextClub = prev.clubs.find((c) => c.id === target.id);
        if (!nextClub) return prev;
        const squad = prev.players.filter((p) => p.teamId === nextClub.id);
        const startISO = snapToUfroMatchday(prev.currentDateISO, 1);
        const updated: DtCareerState = {
          ...prev,
          userClubId: nextClub.id,
          seasonsAtCurrentClub: 1,
          lastClubChangeDateISO: startISO,
          isSacked: false,
          sackedReason: undefined,
          staff: buildDefaultStaff(nextClub.divisionLevel),
          lastJobApplicationResult: result,
          settings: {
            ...prev.settings,
            primaryColor: nextClub.primaryColor,
            awayColor: nextClub.awayColor,
            kitPattern: nextClub.kitPattern,
            fanClubName: nextClub.fanClubName,
            fanChant: nextClub.fanChant ?? `¡Vamos ${nextClub.sigla}!`,
            stadiumName: nextClub.stadiumName ?? 'Complejo Deportivo UFRO',
          },
          manager: {
            ...prev.manager,
            clubsManaged: prev.manager.clubsManaged.includes(nextClub.nombre)
              ? prev.manager.clubsManaged
              : [...prev.manager.clubsManaged, nextClub.nombre],
          },
          matches: prev.matches.map((m) => ({
            ...m,
            isUserMatch: m.homeClubId === nextClub.id || m.awayClubId === nextClub.id,
          })),
          threads: buildInitialThreads(prev.manager, nextClub, squad, startISO),
          newsFeed: buildInitialNewsFeed(prev.manager, nextClub, prev.clubs, startISO),
        };
        return {
          ...updated,
          boardObjectives: evaluateBoardObjectives(updated),
        };
      });
    }
    return result;
  };

  const handleQuickSimUserMatch = (matchId: string) => {
    updateCareer((prev) => {
      const m = prev.matches.find((item) => item.id === matchId);
      if (!m) return prev;
      const home = prev.clubs.find((c) => c.id === m.homeClubId);
      const away = prev.clubs.find((c) => c.id === m.awayClubId);
      if (!home || !away) return prev;
      const meta = DT_DISCIPLINE_GROUP_MAP[prev.disciplineGroup];
      const pickStarters = (club: DtClub) => {
        const squad = prev.players.filter((p) => p.teamId === club.id);
        const list: DtPlayer[] = [];
        for (const id of club.tactics.starterIds) {
          const found = squad.find((p) => p.id === id && p.injuredDaysRemaining === 0);
          if (found && list.length < meta.startersCount) list.push(found);
        }
        const sortedHealthy = [...squad]
          .filter((p) => p.injuredDaysRemaining === 0)
          .sort((a, b) => b.ovr - a.ovr);
        for (const p of sortedHealthy) {
          if (list.length >= meta.startersCount) break;
          if (!list.some((x) => x.id === p.id)) list.push(p);
        }
        for (const p of squad) {
          if (list.length >= meta.startersCount) break;
          if (!list.some((x) => x.id === p.id)) list.push(p);
        }
        return list;
      };
      const sim = quickSimMatch({
        match: m,
        sportType: meta.sportType,
        homeClub: home,
        awayClub: away,
        homeStarters: pickStarters(home),
        awayStarters: pickStarters(away),
        allowDraw: m.competition === 'LIGA' || m.competition === 'LIGUILLA' || m.competition === 'DESPEDIDA',
      });
      return applyMatchResultToState(prev, matchId, sim);
    });
  };

  const handleFinishLiveMatch = (
    matchId: string,
    finalSim: LiveMatchSimState,
    pressTone?: PressTone
  ) => {
    updateCareer(
      (prev) => {
        let updated = applyMatchResultToState(prev, matchId, finalSim);
        if (pressTone) {
          updated = applyPostMatchPressReply(updated, matchId, pressTone);
        }
        const wasFarewell = prev.farewellMatchId === matchId;
        return {
          ...updated,
          phase: wasFarewell ? 'farewell' : 'hub',
          activeMatchId: null,
        };
      },
      { immediateCloud: true }
    );
  };

  const handleSaveToLeaderboard = async () => {
    if (!career || !currentUser) return;
    const record = buildDtLeaderboardRecord(career, currentUser.uid, new Date());
    await saveDtCareerLeaderboardEntry(record);
    updateCareer((prev) => ({ ...prev, savedToLeaderboard: true }));
    const refreshed = await fetchWeeklyDtCareerLeaderboardBundle(
      rankingScope === 'week' ? weekInfo.weekKey : undefined,
      50,
      rankingScope
    ).catch(() => null);
    if (refreshed) {
      setLeaderboard(refreshed.entries);
      setPreviousPodiums(refreshed.previousPodiums ?? []);
      setPreviousPodiumEntries(refreshed.previousPodiumEntries ?? []);
      setWeeklyChampionUids(refreshed.weeklyChampionUids ?? []);
    }
  };

  const handleCompleteSigning = useCallback(() => {
    updateCareer(
      (prev) => ({ ...prev, phase: 'hub', activeTab: 'central' }),
      { immediateCloud: true }
    );
  }, [updateCareer]);

  // SCREEN 1: SETUP
  if (screen === 'setup' || screen === 'team-select' || !career) {
    if (screen === 'team-select' && setupDraft) {
      return (
        <DtTeamSelectView
          managerName={setupDraft.name}
          allTeams={state.teams}
          allPlayers={effectivePlayers}
          allMatches={state.matches}
          awardsContext={awardsContext}
          onBack={() => setScreen('setup')}
          onSignClub={handleSignClub}
        />
      );
    }

    return (
      <DtSetupView
        initialName={currentUser?.displayName || ''}
        initialCareer={currentUser?.carrera || ''}
        selectedNewSlot={activeSlot}
        onSelectNewSlot={handleSelectSlot}
        slotSummaries={slotSummaries}
        isAuthenticated={isAuthenticated}
        cloudSyncing={cloudSyncing}
        loadingSlot={loadingSlot}
        cloudNotice={cloudNotice}
        onRefreshCloud={() => void refreshCloudSlots()}
        onOpenAuth={onOpenAuth}
        leaderboard={leaderboard}
        previousPodiums={previousPodiums}
        previousPodiumEntries={previousPodiumEntries}
        weeklyChampionUids={weeklyChampionUids}
        leaderboardLoading={leaderboardLoading}
        weekKey={weekInfo.weekKey}
        weekLabel={weekInfo.label}
        dateRangeLabel={weekInfo.dateRangeLabel}
        countdownLabel={formatWeeklyCountdown(weekInfo.msRemaining)}
        rankingScope={rankingScope}
        onChangeRankingScope={setRankingScope}
        onResumeSlot={(slot) => void handleResumeSlot(slot)}
        onDeleteSlot={handleDeleteSlot}
        onContinueToTeamSelect={handleContinueToTeamSelect}
        onBackToHub={handleExitToHub}
      />
    );
  }

  const userClub = career.clubs.find((c) => c.id === career.userClubId) ?? career.clubs[0];

  // SCREEN 3: FORMAL SIGNING LETTER
  if (career.phase === 'signing' && userClub) {
    return (
      <DtSigningLetterView
        managerName={career.manager.name}
        club={userClub}
        onBack={() => setScreen(setupDraft ? 'team-select' : 'setup')}
        onCompleteSigning={handleCompleteSigning}
      />
    );
  }

  // SCREEN 4: MATCHDAY PRE-MATCH & LIVE 2D SIMULATOR
  if (career.phase === 'matchday' && career.activeMatchId) {
    const activeMatch = career.matches.find((m) => m.id === career.activeMatchId);
    if (activeMatch) {
      return (
        <DtMatchdayView
          state={career}
          match={activeMatch}
          onFinishMatch={handleFinishLiveMatch}
          onCancelBack={() =>
            updateCareer((prev) => ({
              ...prev,
              phase: prev.farewellMatchId === activeMatch.id ? 'farewell' : 'hub',
              activeMatchId: null,
            }))
          }
        />
      );
    }
  }

  // SCREEN 5: FAREWELL MATCH & LETTER
  if (career.phase === 'farewell') {
    return (
      <DtFarewellView
        state={career}
        isAuthenticated={Boolean(currentUser && currentUser.authSource === 'google')}
        onOpenAuth={onOpenAuth}
        onPlayFarewellMatch={(matchId) =>
          updateCareer((prev) => ({
            ...prev,
            phase: 'matchday',
            activeMatchId: matchId,
          }))
        }
        onQuickSimFarewellMatch={handleQuickSimUserMatch}
        onSaveCareerToLeaderboard={handleSaveToLeaderboard}
        onStartNewCareer={() => handleDeleteSlot(activeSlot)}
      />
    );
  }

  // SCREEN 6: MAIN 8-TAB CAREER HUB
  const unreadCount = career.threads.filter((t) => t.unread).length;
  const meta = DT_DISCIPLINE_GROUP_MAP[career.disciplineGroup];

  const TABS: Array<{ id: DtHubTab; label: string; icon: typeof Home; badge?: number }> = [
    { id: 'central', label: 'Central', icon: Home },
    { id: 'notificaciones', label: 'Notificaciones', icon: Bell, badge: unreadCount },
    { id: 'plantilla', label: 'Plantilla', icon: Users },
    { id: 'tactica', label: 'Táctica', icon: ClipboardList },
    { id: 'traspasos', label: 'Traspasos', icon: ArrowLeftRight },
    { id: 'gestion', label: 'Gestión', icon: Briefcase },
    { id: 'calendario', label: 'Calendario', icon: Calendar },
    { id: 'ajustes', label: 'Ajustes', icon: Settings },
  ];

  return (
    <div className="min-h-[85vh] bg-[#050507] text-zinc-100 pb-16">
      {/* Top Club & Manager Header */}
      <header className="border-b border-white/[0.08] bg-[#08080c]/90 backdrop-blur-md">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={handleExitToHub}
              className="w-9 h-9 rounded-full bg-[#111117] border border-white/[0.1] hover:border-white/25 text-zinc-300 flex items-center justify-center shrink-0 cursor-pointer"
              title="Salir a Minijuegos (progreso guardado)"
              aria-label="Salir a Minijuegos"
            >
              <ArrowLeft className="w-4 h-4" />
            </motion.button>
            {userClub && (
              <TeamCrest
                escudo={userClub.escudo}
                sigla={userClub.sigla}
                nombre={userClub.nombre}
                size="sm"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-medium text-white truncate">
                  {userClub?.nombre}
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#707ef9]/20 border border-[#707ef9]/40 text-[10px] font-mono tracking-[0.08em] text-[#c8ceff] shrink-0">
                  NOT F.C
                </span>
                <img
                  src={LOGO_LIGHT_SVG}
                  alt="UFRO"
                  className="hidden md:block h-4 w-auto opacity-75 shrink-0"
                />
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                DT {career.manager.name} · {meta.shortLabel} · Temporada {career.seasonYear}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
            <div className="text-right">
              <p className="text-[10px] text-zinc-500 uppercase">Presupuesto</p>
              <p className="text-emerald-400 font-semibold">
                {formatClp(userClub?.budget ?? 0)}
              </p>
            </div>
            <div className="h-7 w-px bg-white/[0.08]" />
            <div className="text-right">
              <p className="text-[10px] text-zinc-500 uppercase">Récord</p>
              <p className="text-zinc-200">
                {career.manager.totalWins}G-{career.manager.totalDraws}E-{career.manager.totalLosses}P
              </p>
            </div>
          </div>
        </div>

        {/* 8-Tab Navigation Bar */}
        <nav
          aria-label="Navegación NOT F.C"
          className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 border-t border-white/[0.06]"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto py-2.5">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = career.activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  id={`dt-tab-${tab.id}`}
                  onClick={() => updateCareer((prev) => ({ ...prev, activeTab: tab.id }))}
                  className={`relative shrink-0 whitespace-nowrap min-h-[38px] px-4 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#050507]'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="dt-hub-active-tab"
                      transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
                      className="absolute inset-0 rounded-full bg-white"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  <span className="relative z-10">{tab.label}</span>
                  {tab.badge && tab.badge > 0 ? (
                    <span
                      className={`relative z-10 px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                        active
                          ? 'bg-[#050507] text-white'
                          : 'bg-[#707ef9] text-white'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Active Tab Content */}
      <main className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={career.activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
          >
        {career.isSacked && (
          <div className="mb-5 rounded-2xl bg-rose-500/15 border border-rose-400/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
                Despido confirmado
              </p>
              <p className="text-sm text-rose-100 mt-0.5">
                {career.sackedReason ?? 'La directiva decidió dar por terminado tu ciclo.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateCareer((prev) => ({ ...prev, activeTab: 'gestion' }))}
              className="px-4 py-2 rounded-xl bg-white text-[#050507] text-xs font-bold cursor-pointer"
            >
              Buscar nuevo club F7
            </button>
          </div>
        )}
        {career.activeTab === 'central' && (
          <div className="space-y-5">
            <DtCentralTab
              state={career}
              onContinue={() => updateCareer((prev) => advanceToNextEvent(prev))}
              onPlayMatch={(matchId) =>
                updateCareer((prev) => ({
                  ...prev,
                  phase: 'matchday',
                  activeMatchId: matchId,
                }))
              }
              onQuickSimMatch={handleQuickSimUserMatch}
              onOpenSeasonSummary={() =>
                updateCareer((prev) => ({ ...prev, activeTab: 'gestion' }))
              }
              onTeamMeeting={(tone) => {
                let out: { captainReply?: string; summary?: string; error?: string } = {};
                updateCareer((prev) => {
                  const res = applyTeamMeeting(prev, tone);
                  out = {
                    captainReply: res.captainReply,
                    summary: res.summary,
                    error: res.error,
                  };
                  return res.state;
                });
                return out;
              }}
              onRecoverySession={() => {
                let out: { summary?: string; error?: string } = {};
                updateCareer((prev) => {
                  const res = applyRecoverySession(prev);
                  out = { summary: res.summary, error: res.error };
                  return res.state;
                });
                return out;
              }}
              onPreMatchPress={(matchId, stance) => {
                let out: { summary?: string; error?: string } = {};
                updateCareer((prev) => {
                  const res = applyPreMatchPress(prev, matchId, stance);
                  out = { summary: res.summary, error: res.error };
                  return res.state;
                });
                return out;
              }}
              onToggleLike={(postId) =>
                updateCareer((prev) => toggleNewsPostLike(prev, postId))
              }
              onToggleCommentLike={(postId, commentIdx) =>
                updateCareer((prev) => toggleNewsCommentLike(prev, postId, commentIdx))
              }
              onReplyNewsPost={(postId, stance) => {
                let out: { effectLabel?: string; error?: string } = {};
                updateCareer((prev) => {
                  const res = replyToNewsPostAsDt(prev, postId, stance);
                  out = { effectLabel: res.effectLabel, error: res.error };
                  return res.state;
                });
                return out;
              }}
              onSetWeeklyLoad={(load) =>
                updateCareer((prev) => setWeeklyTrainingLoad(prev, load))
              }
              onSetPreseasonPlan={(planId) =>
                updateCareer((prev) => ({ ...prev, preseasonPlanId: planId }))
              }
              onVotePoll={(postId, optionId) => {
                let out: { summary?: string; error?: string } = {};
                updateCareer((prev) => {
                  const res = voteNewsPoll(prev, postId, optionId);
                  out = { summary: res.summary, error: res.error };
                  return res.state;
                });
                return out;
              }}
              onResolveDeadlineDeal={(dealId, accept) => {
                let out: { message?: string; error?: string } = {};
                updateCareer((prev) => {
                  const res = resolveDeadlineDayDeal(prev, dealId, accept);
                  out = { message: res.message, error: res.error };
                  return res.state;
                });
                return out;
              }}
              onDismissDeadlineDay={() =>
                updateCareer((prev) => dismissDeadlineDay(prev))
              }
            />
            <DtFc27CentralWidgets
              state={career}
              nextMatch={
                career.matches
                  .filter((m) => m.isUserMatch && !m.played)
                  .sort((a, b) => a.dateISO.localeCompare(b.dateISO))[0] ?? null
              }
              onNavigateTab={(tab) => updateCareer((prev) => ({ ...prev, activeTab: tab }))}
              onPlayKeyMoments={(matchId) => setKeyMomentsMatchId(matchId)}
            />
          </div>
        )}

        {career.activeTab === 'notificaciones' && (
          <DtNotificationsTab
            state={career}
            onMarkRead={(threadId) =>
              updateCareer((prev) => ({
                ...prev,
                threads: prev.threads.map((t) =>
                  t.id === threadId ? { ...t, unread: false } : t
                ),
              }))
            }
            onReply={(threadId, optionId, customCounterFee) =>
              updateCareer((prev) =>
                applyChatReplyToState(prev, threadId, optionId, customCounterFee)
              )
            }
          />
        )}

        {career.activeTab === 'plantilla' && (
          <>
          <DtSquadTab
            state={career}
            onAssignTraining={(playerId, focus: DtTrainingFocus, targetPos?: string) =>
              updateCareer((prev) =>
                assignPlayerTraining(prev, playerId, focus, targetPos)
              )
            }
            onToggleTransferList={(playerId) =>
              updateCareer((prev) => ({
                ...prev,
                players: prev.players.map((p) =>
                  p.id === playerId ? { ...p, transferListed: !p.transferListed } : p
                ),
              }))
            }
            onChangeDorsal={(playerId, newDorsal) =>
              updateCareer((prev) => ({
                ...prev,
                players: prev.players.map((p) =>
                  p.id === playerId ? { ...p, dorsal: newDorsal } : p
                ),
              }))
            }
            onRenewContract={(playerId, payload) =>
              updateCareer((prev) => {
                const targetP = prev.players.find((p) => p.id === playerId);
                const pBonus = Math.max(0, payload.playoffsBonus ?? 0);
                const tBonus = Math.max(0, payload.titleBonus ?? 0);
                const existingClauses = prev.performanceClauses ?? [];
                const nextClauses =
                  targetP && (pBonus > 0 || tBonus > 0)
                    ? [
                        ...existingClauses.filter(
                          (cl) => !(cl.playerId === playerId && cl.seasonYear === prev.seasonYear)
                        ),
                        {
                          id: `cl-ren-${playerId}-${prev.seasonYear}`,
                          playerId,
                          playerName: targetP.name,
                          seasonYear: prev.seasonYear,
                          playoffsBonus: pBonus,
                          titleBonus: tBonus,
                          playoffsPaid: false,
                          titlePaid: false,
                        },
                      ]
                    : existingClauses;
                return {
                  ...prev,
                  performanceClauses: nextClauses,
                  clubs: prev.clubs.map((c) =>
                    c.id === prev.userClubId
                      ? { ...c, budget: Math.max(0, c.budget - (payload.signingBonus || 0)) }
                      : c
                  ),
                  players: prev.players.map((p) =>
                    p.id === playerId
                      ? {
                          ...p,
                          salary: payload.salary,
                          role: payload.role,
                          contractYearsLeft: payload.contractYears,
                          morale: Math.min(98, p.morale + 14),
                          wantToLeave: false,
                        }
                      : p
                  ),
                };
              })
            }
            onReleasePlayer={(playerId) =>
              updateCareer((prev) => {
                const hasPendingTransfer = prev.pendingTransfers.some(
                  (t) =>
                    !t.completed &&
                    (t.playerId === playerId || t.swapPlayerId === playerId)
                );
                if (hasPendingTransfer) return prev;
                const nextPlayers = prev.players.map((p) =>
                  p.id === playerId
                    ? { ...p, teamId: 'FREE_AGENT', contractYearsLeft: 0 }
                    : p
                );
                return {
                  ...prev,
                  players: nextPlayers,
                  clubs: prev.clubs.map((c) => {
                    if (c.id !== prev.userClubId) return c;
                    const clubSquad = nextPlayers.filter((p) => p.teamId === c.id);
                    const meta = DT_DISCIPLINE_GROUP_MAP[prev.disciplineGroup];
                    return {
                      ...c,
                      strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
                      tactics: reconcileClubLineup(
                        c.tactics,
                        clubSquad,
                        prev.disciplineGroup
                      ),
                    };
                  }),
                };
              })
            }
            onLoanPlayer={(playerId) => {
              let out: { message: string; error?: string } = { message: '' };
              updateCareer((prev) => {
                const res = loanPlayerToLowerDivision(prev, playerId);
                out = {
                  message: res.destinationClubName
                    ? `Préstamo confirmado hacia ${res.destinationClubName} por 1 temporada.`
                    : '',
                  error: res.error,
                };
                return res.state;
              });
              return out;
            }}
            onSendToCantera={(playerId) => {
              let out: { ok: boolean; reason?: string } = { ok: false };
              updateCareer((prev) => {
                const res = sendPlayerToCantera(prev, playerId);
                out = { ok: res.ok, reason: res.reason };
                return res.state;
              });
              return out;
            }}
            onSignMechon={(candidateId, destination) => {
              let out: { error?: string } = {};
              updateCareer((prev) => {
                const res = signMechonCandidate(prev, candidateId, destination);
                out = { error: res.error };
                return res.state;
              });
              return out;
            }}
            onPlayerTalk={(playerId, topic) => {
              let out: {
                dtText?: string;
                playerReply?: string;
                effectLabel?: string;
                error?: string;
              } = {};
              updateCareer((prev) => {
                const res = applyPlayerOneOnOneTalk(prev, playerId, topic);
                out = {
                  dtText: res.dtText,
                  playerReply: res.playerReply,
                  effectLabel: res.effectLabel,
                  error: res.error,
                };
                return res.state;
              });
              return out;
            }}
            onCreatePromise={(playerId, type) => {
              let out: { playerReply?: string; error?: string } = {};
              updateCareer((prev) => {
                const res = createPlayerPromise(prev, playerId, type);
                out = { playerReply: res.playerReply, error: res.error };
                return res.state;
              });
              return out;
            }}
          />
          <div className="mt-5">
            <DtFc27SquadPanel
              state={career}
              onAssignDevelopmentPlan={(playerId, planId) =>
                updateCareer((prev) => ({
                  ...prev,
                  players: prev.players.map((p) =>
                    p.id === playerId ? assignDevelopmentPlan(p, planId) : p
                  ),
                }))
              }
              onPromoteProspect={(prospectId) => {
                let out: { ok: boolean; reason?: string } = { ok: false };
                updateCareer((prev) => {
                  const res = promoteYouthProspect(prev, prospectId);
                  out = { ok: res.ok, reason: res.reason };
                  return res.state;
                });
                return out;
              }}
              onReleaseProspect={(prospectId) =>
                updateCareer((prev) => ({
                  ...prev,
                  youthAcademy: (prev.youthAcademy ?? []).filter((y) => y.id !== prospectId),
                }))
              }
            />
          </div>
          </>
        )}

        {career.activeTab === 'tactica' && (
          <DtTacticsTab
            state={career}
            onUpdateTactics={(nextTactics: DtTactics) =>
              updateCareer((prev) => ({
                ...prev,
                clubs: prev.clubs.map((c) =>
                  c.id === prev.userClubId ? { ...c, tactics: nextTactics } : c
                ),
              }))
            }
            onAssignRole={(playerId, role) =>
              updateCareer((prev) => ({
                ...prev,
                players: prev.players.map((p) =>
                  p.id === playerId ? { ...p, assignedRole: role } : p
                ),
              }))
            }
            onBatchAssignRoles={(assignments) =>
              updateCareer((prev) => {
                const map = new Map(assignments.map((a) => [a.playerId, a.role]));
                return {
                  ...prev,
                  players: prev.players.map((p) =>
                    map.has(p.id) ? { ...p, assignedRole: map.get(p.id)! } : p
                  ),
                };
              })
            }
          />
        )}

        {career.activeTab === 'traspasos' && (
          <DtTransfersTab
            state={career}
            onStartScout={(playerId) => {
              let out: { ok: boolean; reason?: string } = { ok: false };
              updateCareer((prev) => {
                const res = startScoutAssignment(prev, playerId);
                out = { ok: res.ok, reason: res.reason };
                return res.state;
              });
              return out;
            }}
            onToggleShortlist={(playerId) =>
              updateCareer((prev) => {
                const cur = prev.shortlistPlayerIds ?? [];
                const next = cur.includes(playerId)
                  ? cur.filter((id) => id !== playerId)
                  : [...cur, playerId];
                return { ...prev, shortlistPlayerIds: next };
              })
            }
            onUpdateScoutInstructions={(nextInstructions) =>
              updateCareer((prev) => ({
                ...prev,
                scoutInstructions: nextInstructions,
              }))
            }
            onPromoteYouth={(prospectId) => {
              let out: { ok: boolean; reason?: string } = { ok: false };
              updateCareer((prev) => {
                const res = promoteYouthProspect(prev, prospectId);
                out = { ok: res.ok, reason: res.reason };
                return res.state;
              });
              return out;
            }}
            onCompleteTransfer={(payload) => {
              let out: { error?: string; immediate: boolean } = { immediate: false };
              updateCareer((prev) => {
                const res = registerTransferDeal({
                  state: prev,
                  playerId: payload.playerId,
                  fee: payload.fee,
                  salary: payload.salary,
                  role: payload.role,
                  contractYears: payload.contractYears,
                  signingBonus: payload.signingBonus,
                  releaseClause: payload.releaseClause,
                  sellOnPct: payload.sellOnPct,
                  swapPlayerId: payload.swapPlayerId,
                  playoffsBonus: payload.playoffsBonus,
                  titleBonus: payload.titleBonus,
                  isPreContract: payload.isPreContract,
                  destination: payload.destination,
                });
                out = { error: res.error, immediate: res.immediate };
                return res.state;
              });
              return out;
            }}
            onOpenMechones={() =>
              updateCareer((prev) => ({ ...prev, activeTab: 'plantilla' }))
            }
          />
        )}

        {career.activeTab === 'gestion' && (
          <div className="space-y-6">
            <DtFc27ManagementPanel
              state={career}
              allF7Candidates={allF7Candidates}
              onUpgradeStaff={(role) => {
                let out: { ok: boolean; reason?: string } = { ok: false };
                updateCareer((prev) => {
                  const res = upgradeStaffMember(prev, role);
                  out = { ok: res.ok, reason: res.reason };
                  return res.state;
                });
                return out;
              }}
              onApplyCrossBranchClub={handleApplyCrossBranchClub}
            />
            <DtManagementTab
            state={career}
            onApplyToClub={(targetClubId) => {
              const target = career.clubs.find((c) => c.id === targetClubId);
              if (!target) {
                return { accepted: false, message: 'Club no disponible.' };
              }
              const requiredRep = target.divisionLevel === 1 ? 58 : target.divisionLevel === 2 ? 48 : 35;
              if (career.manager.reputation < requiredRep) {
                return {
                  accepted: false,
                  message: `La directiva de ${target.nombre} agradece tu postulación, pero exige al menos reputación ${requiredRep} (actual: ${career.manager.reputation}).`,
                };
              }
              updateCareer((prev) => ({
                ...prev,
                userClubId: target.id,
                settings: {
                  ...prev.settings,
                  primaryColor: target.primaryColor,
                  awayColor: target.awayColor,
                  kitPattern: target.kitPattern,
                  fanClubName: target.fanClubName,
                  fanChant: target.fanChant ?? `¡Vamos ${target.sigla}, hoy se gana en la UFRO!`,
                  stadiumName: target.stadiumName ?? 'Complejo Deportivo UFRO',
                },
                manager: {
                  ...prev.manager,
                  clubsManaged: prev.manager.clubsManaged.includes(target.nombre)
                    ? prev.manager.clubsManaged
                    : [...prev.manager.clubsManaged, target.nombre],
                },
                matches: prev.matches.map((m) => ({
                  ...m,
                  isUserMatch:
                    m.homeClubId === target.id || m.awayClubId === target.id,
                })),
              }));
              return {
                accepted: true,
                message: `¡Aceptado! Ahora eres el nuevo Director Técnico de ${target.nombre}.`,
              };
            }}
            onStartNextSeason={(targetClubId, enrollPostgrado) =>
              updateCareer((prev) =>
                startNextSeason(prev, targetClubId, enrollPostgrado)
              )
            }
            onTriggerFarewell={() =>
              updateCareer((prev) => prepareFarewellMatch(prev))
            }
            onOpenTotyGala={(yr) => setManualGalaYear(yr ?? career.seasonYear)}
            onSelectSponsor={(sponsorId) => {
              let out: { message: string; error?: string } = { message: '' };
              updateCareer((prev) => {
                const res = selectSeasonSponsor(prev, sponsorId);
                out = {
                  message: res.error
                    ? ''
                    : `¡Convenio firmado con ${res.state.activeSponsor?.name ?? 'auspiciador'}!`,
                  error: res.error,
                };
                return res.state;
              });
              return out;
            }}
            onRunFundraiser={(type) => {
              let out: { amountRaised: number; message: string; error?: string } = {
                amountRaised: 0,
                message: '',
              };
              updateCareer((prev) => {
                const res = runClubFundraiser(prev, type);
                out = {
                  amountRaised: res.amountRaised,
                  message: res.message,
                  error: res.error,
                };
                return res.state;
              });
              return out;
            }}
          />
          </div>
        )}

        {career.activeTab === 'calendario' && (
          <DtCalendarTab
            state={career}
            onSimulateUntilDate={(targetDateISO) =>
              updateCareer((prev) => simulateUntilDate(prev, targetDateISO))
            }
            onOpenTotyGala={(yr) => setManualGalaYear(yr ?? career.seasonYear)}
          />
        )}

        {career.activeTab === 'ajustes' && (
          <DtSettingsTab
            state={career}
            activeSlot={activeSlot}
            slotSummaries={slotSummaries}
            isAuthenticated={isAuthenticated}
            cloudSyncStatus={cloudSyncStatus}
            lastCloudSyncAt={lastCloudSyncAt}
            onManualCloudSync={handleManualCloudSync}
            onOpenAuth={onOpenAuth}
            onUpdateSettings={(nextSettings: DtSettings) =>
              updateCareer((prev) => ({
                ...prev,
                settings: nextSettings,
                clubs: prev.clubs.map((c) =>
                  c.id === prev.userClubId
                    ? {
                        ...c,
                        primaryColor: nextSettings.primaryColor,
                        awayColor: nextSettings.awayColor,
                        kitPattern: nextSettings.kitPattern,
                        fanClubName: nextSettings.fanClubName,
                        fanChant: nextSettings.fanChant,
                        stadiumName: nextSettings.stadiumName,
                      }
                    : c
                ),
              }))
            }
            onSwitchSlot={(slot) => void handleResumeSlot(slot)}
            onCreateInSlot={(slot) => {
              handleSelectSlot(slot);
              careerRef.current = null;
              setCareer(null);
              setScreen('setup');
            }}
            onResetCareer={() => handleDeleteSlot(activeSlot)}
          />
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Annual Interactive TOTY Gala Reveal Modal */}
      {(() => {
        const galaYear = career.totyGalaPendingYear ?? manualGalaYear;
        if (!galaYear) return null;
        const galaAwards =
          career.awardsHistory?.find((a) => a.seasonYear === galaYear) ??
          (career.seasonSummary?.awards?.seasonYear === galaYear
            ? career.seasonSummary.awards
            : computeSeasonAwards(career));
        return (
          <DtTotyGalaModal
            awards={galaAwards}
            userClub={userClub}
            disciplineLabel={meta.label}
            isFootball={meta.sportType === 'futbol7'}
            onClose={() => {
              setManualGalaYear(null);
              if (career.totyGalaPendingYear) {
                updateCareer((prev) => ({
                  ...prev,
                  totyGalaPendingYear: null,
                }));
              }
            }}
          />
        );
      })()}

      {/* Interactive Key Moments (Play the Moments) Modal */}
      {keyMomentsMatchId && (() => {
        const kmMatch = career.matches.find((m) => m.id === keyMomentsMatchId);
        if (!kmMatch || kmMatch.played) return null;
        return (
          <DtFc27KeyMomentsModal
            state={career}
            match={kmMatch}
            onClose={() => setKeyMomentsMatchId(null)}
            onCommitResult={(matchId, simResult) => {
              updateCareer((prev) => applyMatchResultToState(prev, matchId, simResult));
              setKeyMomentsMatchId(null);
            }}
          />
        );
      })()}
    </div>
  );
}
