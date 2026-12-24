import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Crown,
  Flame,
  GraduationCap,
  Image as ImageIcon,
  Medal,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { UFRO_CAREERS } from '../data/ufroSeed';
import {
  ALL_WEEKLY_CHALLENGES,
  applyForSportsScholarship,
  applyOvrXpDelta,
  buildCareerTryoutList,
  buildDailyBlitzScenario,
  buildLeaderboardEntryFromCareer,
  buildLeyendasTeamsFromTournament,
  buildPlayoffGauntlet,
  buildShootoutConfig,
  buildTotyAnnualLineup,
  buildWeeklyLeaderboardViews,
  calculateCareerLeaderboardScore,
  canApplyForSportsScholarship,
  clampCampusHype,
  computeCreativeLegacyBanner,
  countTotyAwards,
  createInitialCareerState,
  createSeededRng,
  drawSemesterFocusCards,
  evaluateAndApplyBrokenRecords,
  evaluateWeeklyChallengesForCareer,
  formatWeeklyCountdown,
  generateMidSemesterDilemma,
  generateRivalInterview,
  getAcademicNarrativeHint,
  getApproachingRecordAlerts,
  getCampusHypeTier,
  getChileWeekInfo,
  getOvrCapForCareer,
  getOvrProgressPercent,
  getOvrTierLabel,
  getPlayerAge,
  getSportPositions,
  getTrialAcceptanceChance,
  getVisualMiniGameScenario,
  getXpRequiredForNextOvr,
  inferCareerYears,
  isTotyAwardTitle,
  legacyOvrDeltaToXp,
  LEYENDAS_TRAIT_CATALOG,
  loadDailyBlitzEntries,
  loadLeyendasAlbum,
  loadRecordsBook,
  pickRealTeammates,
  pickSemesterEvent,
  pickSquadOrFanbaseEvent,
  RANDOM_NAMES_FEMALE,
  RANDOM_NAMES_MALE,
  recordCareerProgressIntoAlbum,
  resolveMidSemesterOption,
  resolveRivalInterview,
  saveDailyBlitzEntry,
  shouldTriggerMidSemesterDilemma,
  shouldTriggerPlayoffGauntlet,
  shouldTriggerRivalInterview,
  shouldTriggerShootout,
  simulateSemesterFull,
  SPORT_CONFIG,
  type LeyendasBranch,
  type LeyendasBrokenRecordNotice,
  type LeyendasCareerState,
  type LeyendasClub,
  type LeyendasDailyBlitzEntry,
  type LeyendasEventOption,
  type LeyendasFocusCard,
  type LeyendasGameEvent,
  type LeyendasGauntletResult,
  type LeyendasHistoricalRecord,
  type LeyendasInterviewOutcome,
  type LeyendasInterviewTone,
  type LeyendasMidSemesterDilemma,
  type LeyendasMidSemesterOption,
  type LeyendasMidSemesterResolution,
  type LeyendasMiniGameKind,
  type LeyendasMiniGameOutcome,
  type LeyendasMiniGameScenario,
  type LeyendasPlayoffGauntlet,
  type LeyendasRankingCategory,
  type LeyendasRivalInterview,
  type LeyendasShootoutConfig,
  type LeyendasSportKey,
  type LeyendasUserAlbum,
} from '../domain/leyendasEngine';
import type {
  AppUserProfile,
  LeyendasLeaderboardEntry,
  TournamentState,
} from '../types/tournament';
import { LeyendasMiniGame } from './LeyendasMiniGame';
import { LeyendasPlayoffGauntlet as LeyendasPlayoffGauntletView } from './LeyendasPlayoffGauntlet';
import { LeyendasPosterModal } from './LeyendasPosterModal';
import { LeyendasTrophyIcon } from './LeyendasTrophyIcon';
import { TeamCrest } from './TeamCrest';
import { TotyCrestBadge } from './TotyVisuals';
import { LeyendasAlbumPanel } from './leyendas/LeyendasAlbumPanel';
import { LeyendasCreateScreen, type LocalHofEntry } from './leyendas/LeyendasCreateScreen';
import { LeyendasPressInterviewCard } from './leyendas/LeyendasPressInterviewCard';
import { LeyendasRivalDossier } from './leyendas/LeyendasRivalDossier';
import { LeyendasSeasonBoard } from './leyendas/LeyendasSeasonBoard';
import { LeyendasShootoutMiniGame } from './leyendas/LeyendasShootoutMiniGame';
import { LeyendasTotyAwardCard } from './leyendas/LeyendasTotyAwardCard';
import { LeyendasTotyLineupModal } from './leyendas/LeyendasTotyLineupModal';
import { LeyendasTryoutsScreen } from './leyendas/LeyendasTryoutsScreen';
import { LeyendasWeeklyRankingSection } from './leyendas/LeyendasWeeklyRankingSection';
import {
  buildPreviousWeeklyPodiums,
  LEYENDAS_INDEX_MAX_REF,
} from '../domain/weeklyRanking';

const LOCAL_HOF_KEY = 'ufro_leyendas_hof_v1';

interface LeyendasGameProps {
  state: TournamentState;
  currentUser: AppUserProfile | null;
  onOpenAuth: () => void;
  onSaveLeyendasEntry: (entry: LeyendasLeaderboardEntry) => Promise<void>;
  onBackToHub: () => void;
}

type GameScreen = 'create' | 'tryouts' | 'career';
type SemesterPhase =
  | 'FOCUS'
  | 'EVENT'
  | 'MIDSEMESTER'
  | 'INTERVIEW'
  | 'MOMENT'
  | 'SHOOTOUT'
  | 'GAUNTLET'
  | 'CELEBRATION'
  | 'LOAN'
  | 'RELEASED'
  | 'TRANSFER'
  | 'POSTGRAD';



interface OvrFeedbackToast {
  id: number;
  label: string;
  tone: 'levelup' | 'xp' | 'down';
}

function loadLocalHof(): LocalHofEntry[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_HOF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveLocalHof(entry: LocalHofEntry): LocalHofEntry[] {
  const prev = loadLocalHof().filter((item) => item.id !== entry.id);
  const next = [entry, ...prev].sort((a, b) => b.score - a.score).slice(0, 5);
  try {
    window.localStorage.setItem(LOCAL_HOF_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

function getMomentumDisplay(momentum: number): { label: string; colorClass: string } {
  if (momentum >= 3) return { label: 'En llamas (+18% XP)', colorClass: 'text-amber-300' };
  if (momentum === 2) return { label: 'Gran racha (+12% XP)', colorClass: 'text-emerald-300' };
  if (momentum === 1) return { label: 'Buen ritmo (+6% XP)', colorClass: 'text-[#a5b0ff]' };
  if (momentum <= -2) return { label: 'Bache anímico', colorClass: 'text-rose-300' };
  if (momentum === -1) return { label: 'Presión alta', colorClass: 'text-amber-200' };
  return { label: 'Estable', colorClass: 'text-white/65' };
}

export function LeyendasGame({
  state,
  currentUser,
  onOpenAuth,
  onSaveLeyendasEntry,
  onBackToHub,
}: LeyendasGameProps) {
  const allClubs = useMemo(
    () => buildLeyendasTeamsFromTournament(state.teams, state.matches),
    [state.teams, state.matches]
  );

  const realClubCount = useMemo(
    () => allClubs.filter((c) => c.isRealTeam).length,
    [allClubs]
  );

  // Screen & Creation State
  const [screen, setScreen] = useState<GameScreen>('create');
  const [playerName, setPlayerName] = useState<string>(
    currentUser?.displayName?.split(' ').slice(0, 2).join(' ') || ''
  );
  const [sportKey, setSportKey] = useState<LeyendasSportKey>('futbol');
  const [branch, setBranch] = useState<LeyendasBranch>('hombre');
  const [pos, setPos] = useState<string>('DEL');
  const [selectedCareer, setSelectedCareer] = useState<string>(
    currentUser?.carrera && UFRO_CAREERS.some((c) => c.carrera === currentUser.carrera)
      ? currentUser.carrera
      : 'Ingeniería Civil Industrial'
  );
  const [creationError, setCreationError] = useState<string | null>(null);

  // Tryouts State
  const [careerTryoutClubs, setCareerTryoutClubs] = useState<LeyendasClub[]>([]);
  const [otherCampusClubs, setOtherCampusClubs] = useState<LeyendasClub[]>([]);
  const [showOtherCampusTryouts, setShowOtherCampusTryouts] = useState(false);
  const [rejectedClubIds, setRejectedClubIds] = useState<string[]>([]);
  const [tryoutNotice, setTryoutNotice] = useState<string | null>(null);
  const [previewOvr, setPreviewOvr] = useState<number>(66);

  // Active Career Loop State
  const [career, setCareer] = useState<LeyendasCareerState | null>(null);
  const [displayedOvr, setDisplayedOvr] = useState<number>(66);
  const [ovrToast, setOvrToast] = useState<OvrFeedbackToast | null>(null);
  const [semPhase, setSemPhase] = useState<SemesterPhase>('FOCUS');
  const [focusCards, setFocusCards] = useState<LeyendasFocusCard[]>([]);
  const [chosenFocus, setChosenFocus] = useState<LeyendasFocusCard | null>(null);
  const [activeEvent, setActiveEvent] = useState<LeyendasGameEvent | null>(null);
  const [eventResult, setEventResult] = useState<{
    ovrDelta: number;
    gpaDelta: number;
    statBonus: number;
    teamOvrBoost?: number;
    extraSemester?: boolean;
    injuryTriggered?: boolean;
    rehabCompleted?: boolean;
    narrative: string;
  } | null>(null);

  // Dynamic Mid-Semester Crossroads, Rare Deportes UFRO Interview & Playoff Gauntlet State
  const [activeMidDilemma, setActiveMidDilemma] = useState<LeyendasMidSemesterDilemma | null>(null);
  const [midResolution, setMidResolution] = useState<LeyendasMidSemesterResolution | null>(null);
  const [activeInterview, setActiveInterview] = useState<LeyendasRivalInterview | null>(null);
  const [interviewOutcome, setInterviewOutcome] = useState<LeyendasInterviewOutcome | null>(null);
  const [activeGauntlet, setActiveGauntlet] = useState<LeyendasPlayoffGauntlet | null>(null);
  const [activeShootout, setActiveShootout] = useState<LeyendasShootoutConfig | null>(null);

  const [activeMiniGame, setActiveMiniGame] = useState<LeyendasMiniGameScenario | null>(null);
  const [lastMiniGameKind, setLastMiniGameKind] = useState<LeyendasMiniGameKind | null>(null);
  const [momentNarrative, setMomentNarrative] = useState<string | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);

  // Poster, Ranking, Album, Records Book, Rival Dossier & Daily Blitz State
  const albumUserKey = currentUser?.uid ?? 'guest';
  const [userAlbum, setUserAlbum] = useState<LeyendasUserAlbum>(() =>
    loadLeyendasAlbum(albumUserKey, state.leyendasLeaderboard)
  );
  const [recordsBook, setRecordsBook] = useState<LeyendasHistoricalRecord[]>(() =>
    loadRecordsBook(state.leyendasLeaderboard)
  );
  const [brokenRecordsThisSem, setBrokenRecordsThisSem] = useState<LeyendasBrokenRecordNotice[]>([]);
  const [showAlbumModal, setShowAlbumModal] = useState(false);
  const [albumInitialTab, setAlbumInitialTab] = useState<'album' | 'records'>('album');
  const [showRivalModal, setShowRivalModal] = useState(false);
  const [scholarshipFeedback, setScholarshipFeedback] = useState<{
    approved: boolean;
    headline: string;
    detail: string;
  } | null>(null);
  const [showTotyLineupModal, setShowTotyLineupModal] = useState(false);
  const [newlyCompletedChallenges, setNewlyCompletedChallenges] = useState<string[]>([]);
  const [showPoster, setShowPoster] = useState(false);
  const [submittingGlobal, setSubmittingGlobal] = useState(false);
  const [submittedGlobal, setSubmittedGlobal] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const autoPublishAttemptedKeyRef = useRef<string | null>(null);
  const dailyRngRef = useRef<(() => number) | null>(null);
  const [rankingTab, setRankingTab] = useState<LeyendasRankingCategory>('general');
  const [rankingScope, setRankingScope] = useState<'week' | 'all'>('week');
  const [inspectedEntry, setInspectedEntry] = useState<LeyendasLeaderboardEntry | null>(null);
  const [localHof, setLocalHof] = useState<LocalHofEntry[]>(() => loadLocalHof());
  const [weekInfo, setWeekInfo] = useState(() => getChileWeekInfo(new Date()));

  const dailyScenario = useMemo(() => buildDailyBlitzScenario(allClubs), [allClubs]);
  const [dailyEntries, setDailyEntries] = useState<LeyendasDailyBlitzEntry[]>(() =>
    dailyScenario ? loadDailyBlitzEntries(dailyScenario.dayKey) : []
  );

  useEffect(() => {
    if (dailyScenario) {
      setDailyEntries(loadDailyBlitzEntries(dailyScenario.dayKey));
    }
  }, [dailyScenario]);

  useEffect(() => {
    setUserAlbum(loadLeyendasAlbum(albumUserKey, state.leyendasLeaderboard));
    setRecordsBook(loadRecordsBook(state.leyendasLeaderboard));
  }, [albumUserKey, state.leyendasLeaderboard]);

  const getActiveRng = () => dailyRngRef.current ?? Math.random;

  const realTeammates = useMemo(
    () =>
      career
        ? pickRealTeammates({
            team: career.team,
            players: state.players,
            playerName: career.playerName,
            count: 3,
          })
        : [],
    [career, state.players]
  );

  const activeCareerCompletedChallenges = useMemo(
    () => (career ? evaluateWeeklyChallengesForCareer(career, weekInfo.weekKey) : []),
    [career, weekInfo.weekKey]
  );

  const approachingRecordAlerts = useMemo(
    () => (career && !career.finished ? getApproachingRecordAlerts(career, recordsBook) : []),
    [career, recordsBook]
  );

  const totyFullLineup = useMemo(() => {
    const sel = career?.lastSemesterCelebration?.totySelection;
    if (!career || !sel) return [];
    return buildTotyAnnualLineup({
      selection: sel,
      playerName: career.playerName,
      branch: career.branch,
      allClubs,
      realPlayers: state.players,
      matches: state.matches,
      rivalCandidate: career.rival
        ? {
            name: career.rival.name,
            clubName: career.rival.clubName,
            clubSigla: career.rival.clubSigla,
            clubEscudo: career.rival.clubEscudo,
            ovr: career.rival.ovr,
          }
        : null,
    });
  }, [career, allClubs, state.players, state.matches]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWeekInfo(getChileWeekInfo(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [screen]);

  // Smooth step-by-step animated OVR counter
  useEffect(() => {
    if (!career) return;
    if (displayedOvr === career.ovr) return;
    const step = career.ovr > displayedOvr ? 1 : -1;
    const timer = window.setInterval(() => {
      setDisplayedOvr((curr) => {
        if (curr === career.ovr) return curr;
        return curr + step;
      });
    }, 95);
    return () => window.clearInterval(timer);
  }, [career, displayedOvr]);

  // Keep position valid when sport changes
  const sportPositions = useMemo(() => getSportPositions(sportKey), [sportKey]);
  useEffect(() => {
    if (!sportPositions.some((p) => p.code === pos)) {
      setPos(sportPositions[0]?.code ?? 'DEL');
    }
  }, [sportPositions, pos]);

  const weeklyRanking = useMemo(
    () =>
      buildWeeklyLeaderboardViews(
        state.leyendasLeaderboard,
        weekInfo.weekKey,
        rankingTab,
        rankingScope
      ),
    [state.leyendasLeaderboard, weekInfo.weekKey, rankingTab, rankingScope]
  );

  const { podiums: previousPodiums, championUids: weeklyChampionUids } = useMemo(
    () =>
      buildPreviousWeeklyPodiums(
        state.leyendasLeaderboard,
        weekInfo.weekKey,
        (entry) => ({
          name: entry.playerName,
          clubName: entry.finalTeam,
          subtitle: `${entry.career} · ${SPORT_CONFIG[entry.sportKey]?.shortName ?? entry.sportKey}`,
        }),
        LEYENDAS_INDEX_MAX_REF,
        4
      ),
    [state.leyendasLeaderboard, weekInfo.weekKey]
  );

  // Auto-save finished career to local Hall of Fame (and Daily Blitz board if applicable) once
  useEffect(() => {
    if (!career || !career.finished) return;
    const legacy = computeCreativeLegacyBanner(career);
    const score = calculateCareerLeaderboardScore(career);
    const entry: LocalHofEntry = {
      id: `${career.playerName}-${career.startYear}-${career.semestersPlayed}-${score}`,
      playerName: career.playerName,
      career: career.career,
      sportKey: career.sportKey,
      maxOvr: career.maxOvr,
      score,
      titlesCount: career.trophies.length,
      legacyTitle: legacy.title,
      finalTeam: career.team.name,
      savedAt: new Date().toISOString(),
    };
    setLocalHof(saveLocalHof(entry));

    if (career.isDailyBlitz && career.dailyBlitzDayKey) {
      const updatedDaily = saveDailyBlitzEntry({
        id: `daily-${career.dailyBlitzDayKey}-${career.playerName}-${score}`,
        dayKey: career.dailyBlitzDayKey,
        playerName: career.playerName,
        score,
        maxOvr: career.maxOvr,
        titlesCount: career.trophies.length,
        wonToty: countTotyAwards(career.awards) > 0,
        completedAt: new Date().toISOString(),
      });
      setDailyEntries(updatedDaily);
    }
  }, [career]);

  const triggerOvrFeedback = (ovrDelta: number, appliedXp: number) => {
    if (ovrDelta !== 0) {
      setOvrToast({
        id: Date.now() + Math.random(),
        label: ovrDelta > 0 ? `+${ovrDelta} OVR` : `${ovrDelta} OVR`,
        tone: ovrDelta > 0 ? 'levelup' : 'down',
      });
    } else if (appliedXp !== 0) {
      setOvrToast({
        id: Date.now() + Math.random(),
        label: appliedXp > 0 ? `+${appliedXp} XP` : `${appliedXp} XP`,
        tone: appliedXp > 0 ? 'xp' : 'down',
      });
    }
  };

  const applyIncrementalOvrXp = (
    baseCareer: LeyendasCareerState,
    xpDelta: number
  ): LeyendasCareerState => {
    const cap = getOvrCapForCareer({
      trophiesCount: baseCareer.trophies.length,
      gauntletsWon: baseCareer.gauntletsWon ?? 0,
      ovr: baseCareer.ovr,
    });
    const res = applyOvrXpDelta({
      currentOvr: baseCareer.ovr,
      currentProgress: baseCareer.ovrProgress ?? 0,
      xpDelta,
      ovrCap: cap,
      semestersPlayed: baseCareer.semestersPlayed,
      momentum: baseCareer.momentum ?? 0,
    });
    triggerOvrFeedback(res.ovrDelta, res.appliedXp);
    return {
      ...baseCareer,
      ovr: res.nextOvr,
      ovrProgress: res.nextProgress,
      maxOvr: Math.max(baseCareer.maxOvr, res.nextOvr),
      lastOvrDelta: res.ovrDelta,
    };
  };

  const handleRandomName = () => {
    const pool = branch === 'mujer' ? RANDOM_NAMES_FEMALE : RANDOM_NAMES_MALE;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setPlayerName(picked);
    setCreationError(null);
  };

  const launchCareerWithClub = (club: LeyendasClub) => {
    dailyRngRef.current = null;
    const nextCareer = createInitialCareerState({
      playerName: playerName.trim() || 'Leyenda UFRO',
      careerName: selectedCareer,
      sportKey,
      branch,
      pos,
      team: club,
      allClubs,
    });
    setCareer(nextCareer);
    setDisplayedOvr(nextCareer.ovr);
    setOvrToast(null);
    setFocusCards(drawSemesterFocusCards());
    setChosenFocus(null);
    setActiveEvent(null);
    setEventResult(null);
    setActiveMidDilemma(null);
    setMidResolution(null);
    setActiveInterview(null);
    setInterviewOutcome(null);
    setActiveGauntlet(null);
    setActiveShootout(null);
    setActiveMiniGame(null);
    setLastMiniGameKind(null);
    setMomentNarrative(null);
    setBrokenRecordsThisSem([]);
    setScholarshipFeedback(null);
    setSemPhase('FOCUS');
    setSubmittedGlobal(false);
    setSubmitError(null);
    autoPublishAttemptedKeyRef.current = null;
    setConfirmRestart(false);
    setScreen('career');
  };

  const handleStartDailyBlitz = () => {
    if (!dailyScenario) return;
    const trimmed =
      playerName.trim() ||
      (dailyScenario.branch === 'mujer' ? RANDOM_NAMES_FEMALE[0] : RANDOM_NAMES_MALE[0]);
    if (!playerName.trim()) setPlayerName(trimmed);
    setCreationError(null);

    const seeded = createSeededRng(dailyScenario.seed);
    dailyRngRef.current = seeded;

    const nextCareer = createInitialCareerState({
      playerName: trimmed,
      careerName: dailyScenario.careerName,
      sportKey: dailyScenario.sportKey,
      branch: dailyScenario.branch,
      pos: dailyScenario.pos,
      team: dailyScenario.club,
      allClubs,
      totalSemestersOverride: dailyScenario.totalSemesters,
      startOvrOverride: dailyScenario.startOvr,
      isDailyBlitz: true,
      dailyBlitzDayKey: dailyScenario.dayKey,
      rng: seeded,
    });
    setCareer(nextCareer);
    setDisplayedOvr(nextCareer.ovr);
    setOvrToast(null);
    setFocusCards(drawSemesterFocusCards(seeded));
    setChosenFocus(null);
    setActiveEvent(null);
    setEventResult(null);
    setActiveMidDilemma(null);
    setMidResolution(null);
    setActiveInterview(null);
    setInterviewOutcome(null);
    setActiveGauntlet(null);
    setActiveShootout(null);
    setActiveMiniGame(null);
    setLastMiniGameKind(null);
    setMomentNarrative(null);
    setBrokenRecordsThisSem([]);
    setScholarshipFeedback(null);
    setSemPhase('FOCUS');
    setSubmittedGlobal(false);
    setSubmitError(null);
    autoPublishAttemptedKeyRef.current = null;
    setConfirmRestart(false);
    setScreen('career');
  };

  const handleApplyScholarship = () => {
    if (!career || career.finished) return;
    const eligibility = canApplyForSportsScholarship({
      ovr: career.ovr,
      gpa: career.gpa,
      hasScholarship: career.hasScholarship,
      appliedThisYear: career.scholarshipStatus?.appliedThisYear,
    });
    if (!eligibility.eligible) return;

    const result = applyForSportsScholarship({
      ovr: career.ovr,
      gpa: career.gpa,
      caps: career.caps,
      rng: getActiveRng(),
    });
    setScholarshipFeedback({
      approved: result.approved,
      headline: result.headline,
      detail: result.detail,
    });
    setCareer({
      ...career,
      hasScholarship: result.approved ? true : career.hasScholarship,
      campusHype: clampCampusHype((career.campusHype ?? 28) + result.hypeDelta),
      scholarshipStatus: {
        active: result.approved,
        appliedThisYear: true,
        warningStrikes: 0,
        obligationSummary:
          career.scholarshipStatus?.obligationSummary ??
          'Exige mantener notas ≥ 4.8 y OVR ≥ 76 o representar a la UFRO en LDES/CNU.',
      },
      timeline: [
        {
          id: `tl-beca-${career.year}-${career.semester}`,
          year: career.year,
          semester: career.semester,
          badge: result.approved ? 'BECA UFRO' : 'POSTULACIÓN',
          title: result.headline,
          detail: result.detail,
          tone: result.approved ? 'gold' : 'neutral',
        },
        ...career.timeline,
      ],
    });
  };

  const handleGoToTryouts = () => {
    const trimmed = playerName.trim();
    if (trimmed.length < 2) {
      setCreationError('Ingresa tu nombre deportivo o usa el botón de Nombre Aleatorio.');
      return;
    }
    setCreationError(null);
    const isEgg = trimmed.toLowerCase() === 'mathias bello';
    setPreviewOvr(isEgg ? 90 : 66);
    const directory = buildCareerTryoutList(allClubs, sportKey, branch, selectedCareer);
    setCareerTryoutClubs(directory.careerClubs);
    setOtherCampusClubs(directory.otherCampusClubs);
    setShowOtherCampusTryouts(false);
    setRejectedClubIds([]);
    setTryoutNotice(null);
    setScreen('tryouts');
  };

  const handleQuickRandomDebut = () => {
    const trimmed =
      playerName.trim() || (branch === 'mujer' ? RANDOM_NAMES_FEMALE[0] : RANDOM_NAMES_MALE[0]);
    if (!playerName.trim()) setPlayerName(trimmed);
    setCreationError(null);
    const directory = buildCareerTryoutList(allClubs, sportKey, branch, selectedCareer);
    const pool =
      directory.careerClubs.length > 0 ? directory.careerClubs : directory.otherCampusClubs;
    const chosen = pool[Math.floor(Math.random() * pool.length)] ?? allClubs[0];
    if (chosen) {
      launchCareerWithClub(chosen);
    }
  };

  const handleAttemptTryout = (club: LeyendasClub, guaranteed = false) => {
    const isOwnCareer =
      club.carrera.toLowerCase().trim() === selectedCareer.toLowerCase().trim();
    const chance = guaranteed ? 100 : getTrialAcceptanceChance(previewOvr, club.ovr, isOwnCareer);
    if (Math.random() * 100 <= chance) {
      launchCareerWithClub(club);
    } else {
      const nextRejected = rejectedClubIds.includes(club.id)
        ? rejectedClubIds
        : [...rejectedClubIds, club.id];
      setRejectedClubIds(nextRejected);

      const remainingCareerClubs = careerTryoutClubs.filter((c) => !nextRejected.includes(c.id));
      if (remainingCareerClubs.length > 0) {
        setTryoutNotice(
          `${club.name} (${club.ovr} OVR) agradeció tu prueba mechona, pero por ahora no hubo cupo en ese plantel. Aún puedes seguir probándote en los otros ${remainingCareerClubs.length} equipo(s) de tu carrera.`
        );
      } else {
        setTryoutNotice(
          `Completaste las pruebas en todos los equipos de ${selectedCareer}. Puedes usar tu Segunda Oportunidad (Repesca garantizada) en un club de tu carrera o explorar otros clubes del campus.`
        );
      }
    }
  };

  // Helper to route to Rare Deportes UFRO Press Interview, Playoff Gauntlet, Sudden-Death Shootout, or Decisive Mini-Game
  const routeToDecisiveStage = (
    currentCareer: LeyendasCareerState,
    resolvedInterview?: LeyendasInterviewOutcome | null
  ) => {
    const rng = getActiveRng();

    if (
      resolvedInterview === undefined &&
      shouldTriggerRivalInterview({
        hasRival: Boolean(currentCareer.rival),
        hasActiveInjury: Boolean(currentCareer.activeInjury),
        semestersPlayed: currentCareer.semestersPlayed,
        lastInterviewYear: currentCareer.lastInterviewYear ?? null,
        year: currentCareer.year,
        rng,
      })
    ) {
      const interview = generateRivalInterview({ career: currentCareer, rng });
      setActiveInterview(interview);
      setInterviewOutcome(null);
      setActiveGauntlet(null);
      setActiveShootout(null);
      setActiveMiniGame(null);
      setMomentNarrative(null);
      setSemPhase('INTERVIEW');
      return;
    }

    const triggerGauntlet = shouldTriggerPlayoffGauntlet({
      semester: currentCareer.semester,
      year: currentCareer.year,
      lastGauntletYear: currentCareer.lastGauntletYear ?? null,
      hasActiveInjury: Boolean(currentCareer.activeInjury),
      ovr: currentCareer.ovr,
      momentum: currentCareer.momentum ?? 0,
      rng,
    });

    const currentTeammates = pickRealTeammates({
      team: currentCareer.team,
      players: state.players,
      playerName: currentCareer.playerName,
      count: 3,
    });

    if (triggerGauntlet) {
      const gauntlet = buildPlayoffGauntlet({
        year: currentCareer.year,
        sportKey: currentCareer.sportKey,
        branch: currentCareer.branch,
        pos: currentCareer.pos,
        playerOvr: currentCareer.ovr,
        team: currentCareer.team,
        allClubs,
        rng,
        buildScenario: (rivalName, prevKind, speedBump) =>
          getVisualMiniGameScenario(currentCareer, rng, prevKind, {
            rivalName,
            speedBump: speedBump + (resolvedInterview?.speedDelta ?? 0),
            teammates: currentTeammates,
          }),
      });
      setActiveGauntlet(gauntlet);
      setActiveShootout(null);
      setActiveMiniGame(null);
      setMomentNarrative(null);
      setSemPhase('GAUNTLET');
      return;
    }

    // Tied S2 Final Shootout / Sudden Death (Penales Fútbol, Últimos 20s Básquet, Tie-Break Vóley)
    if (
      shouldTriggerShootout({
        semester: currentCareer.semester,
        hasActiveInjury: Boolean(currentCareer.activeInjury),
        ovr: currentCareer.ovr,
        isDailyBlitz: currentCareer.isDailyBlitz,
        rng,
      })
    ) {
      const hypeTier = getCampusHypeTier(currentCareer.campusHype ?? 28, currentCareer.sportKey);
      const shootoutConfig = buildShootoutConfig({
        year: currentCareer.year,
        sportKey: currentCareer.sportKey,
        teamName: currentCareer.team.name,
        rivalName: currentCareer.rival?.clubName ?? 'Clásico Rival UFRO',
        playerOvr: currentCareer.ovr,
        hypeSweetSpotBonus: hypeTier.sweetSpotBonus,
        hypeTierLabel: (currentCareer.campusHype ?? 28) >= 65 ? hypeTier.label : undefined,
      });
      setActiveShootout(shootoutConfig);
      setActiveGauntlet(null);
      setActiveMiniGame(null);
      setMomentNarrative(null);
      setSemPhase('SHOOTOUT');
      return;
    }

    const baseMiniGame = getVisualMiniGameScenario(currentCareer, rng, lastMiniGameKind, {
      rivalName: resolvedInterview ? currentCareer.rival?.clubName : undefined,
      speedBump: resolvedInterview?.speedDelta ?? 0,
      teammates: currentTeammates,
    });
    const nextMiniGame: LeyendasMiniGameScenario = resolvedInterview
      ? {
          ...baseMiniGame,
          sweetSpotWidth: Math.max(
            8,
            Math.min(28, Math.round(baseMiniGame.sweetSpotWidth + resolvedInterview.sweetSpotDelta))
          ),
          goodZoneWidth: Math.max(
            20,
            Math.min(50, Math.round(baseMiniGame.goodZoneWidth + resolvedInterview.sweetSpotDelta * 1.5))
          ),
          speedMultiplier: Math.max(0.82, Math.min(1.5, baseMiniGame.speedMultiplier)),
        }
      : baseMiniGame;

    setLastMiniGameKind(nextMiniGame.kind);
    setActiveMiniGame(nextMiniGame);
    setActiveGauntlet(null);
    setActiveShootout(null);
    setMomentNarrative(null);
    setSemPhase('MOMENT');
  };

  // --- Gameplay Step Handlers (Balanced Hardcore OVR XP Progression) ---

  const handleChooseFocus = (card: LeyendasFocusCard) => {
    if (!career) return;
    const rng = getActiveRng();
    const focusXp = card.ovrXpDelta ?? legacyOvrDeltaToXp(card.ovrDelta);
    const updated = applyIncrementalOvrXp(career, focusXp);
    const teammates = pickRealTeammates({
      team: updated.team,
      players: state.players,
      playerName: updated.playerName,
      count: 3,
    });
    const squadOrFanbaseEvent = pickSquadOrFanbaseEvent({
      career: updated,
      teammates,
      rng,
    });
    setCareer(updated);
    setChosenFocus(card);
    setActiveEvent(squadOrFanbaseEvent ?? pickSemesterEvent(updated, rng));
    setEventResult(null);
    setActiveMidDilemma(null);
    setMidResolution(null);
    setActiveInterview(null);
    setInterviewOutcome(null);
    setActiveGauntlet(null);
    setActiveShootout(null);
    setSemPhase('EVENT');
  };

  const handleChooseEventOption = (opt: LeyendasEventOption) => {
    if (!career || !chosenFocus) return;
    const rng = getActiveRng();
    const roll = rng();
    const succeeded = opt.successChance === undefined ? true : roll <= opt.successChance;
    const ovrDelta = succeeded ? opt.ovrDelta : opt.altOvrDelta ?? 0;
    const gpaDelta = succeeded ? opt.gpaDelta : opt.altGpaDelta ?? 0;
    const extraSemester = !succeeded && Boolean(opt.extraSemester);
    const rehabCompleted = activeEvent?.category === 'LESION' && opt.id === 'opt-rehab-segura';
    const injuryProb = rehabCompleted
      ? 0
      : Math.max(
          0,
          (opt.injuryChance ?? 0) +
            (chosenFocus.injuryRiskDelta > 0 ? chosenFocus.injuryRiskDelta * 0.5 : 0)
        );
    const injuryTriggered = injuryProb > 0 && rng() < injuryProb;
    const narrative =
      (succeeded ? opt.outcomeSuccess : opt.outcomeFail || opt.outcomeSuccess) +
      (injuryTriggered
        ? ' Además sufriste una lesión que afectará tu continuidad.'
        : '');

    const updated = applyIncrementalOvrXp(career, legacyOvrDeltaToXp(ovrDelta));
    setCareer(updated);
    setEventResult({
      ovrDelta,
      gpaDelta,
      statBonus: succeeded ? opt.statBonus : 0,
      teamOvrBoost: succeeded ? opt.teamOvrBoost : 0,
      extraSemester,
      injuryTriggered,
      rehabCompleted,
      narrative,
    });

    // Dynamic Mid-Semester Crossroads (Selección UFRO vs Pase de Fase)
    const shouldMid = shouldTriggerMidSemesterDilemma({
      semestersPlayed: updated.semestersPlayed,
      semester: updated.semester,
      ovr: updated.ovr,
      hasActiveInjury: Boolean(updated.activeInjury) || injuryTriggered,
    });

    if (shouldMid) {
      const dilemma = generateMidSemesterDilemma({
        year: updated.year,
        semester: updated.semester,
        ovr: updated.ovr,
        teamName: updated.team.name,
        teamDiv: updated.team.div,
        sportName: SPORT_CONFIG[updated.sportKey].shortName,
        rivalClubName: updated.rival?.clubName ?? 'Clásico Rival UFRO',
        gpa: updated.gpa,
        injuryRisk: updated.injuryRisk,
        hasActiveInjury: Boolean(updated.activeInjury) || injuryTriggered,
        qualifiedForCnuThisYear: updated.qualifiedForCnuYear === updated.year,
      });
      setActiveMidDilemma(dilemma);
      setMidResolution(null);
      setSemPhase('MIDSEMESTER');
      return;
    }

    routeToDecisiveStage(updated);
  };

  const handleChooseMidSemesterOption = (option: LeyendasMidSemesterOption) => {
    if (!career || !activeMidDilemma || option.disabled) return;
    const resolution = resolveMidSemesterOption({
      dilemma: activeMidDilemma,
      option,
      playerOvr: career.ovr,
    });
    const updated = applyIncrementalOvrXp(career, resolution.xpDelta);
    setCareer(updated);
    setMidResolution(resolution);
    routeToDecisiveStage(updated);
  };

  const handleSelectInterviewTone = (tone: LeyendasInterviewTone) => {
    if (!career || !activeInterview || interviewOutcome) return;
    const outcome = resolveRivalInterview({
      interview: activeInterview,
      tone,
      career,
    });
    const updated = applyIncrementalOvrXp(career, outcome.playerXpDelta);
    setCareer(updated);
    setInterviewOutcome(outcome);
  };

  const handleContinueAfterInterview = () => {
    if (!career) return;
    routeToDecisiveStage(career, interviewOutcome ?? null);
  };

  const handleCompleteMiniGame = (outcome: LeyendasMiniGameOutcome) => {
    if (!career || !chosenFocus || !eventResult) return;
    const rng = getActiveRng();
    setMomentNarrative(`${outcome.headline} — ${outcome.narrative}`);
    const momentXp = outcome.ovrXpDelta ?? legacyOvrDeltaToXp(outcome.ovrDelta);
    const afterMomentOvr = applyIncrementalOvrXp(career, momentXp);

    const nextCareer = simulateSemesterFull({
      career: afterMomentOvr,
      allClubs,
      focusCard: chosenFocus,
      eventDelta: eventResult,
      momentDelta: {
        ovrDelta: outcome.ovrDelta,
        ovrXpDelta: momentXp,
        statBoost: outcome.statBoost,
        success: outcome.success,
      },
      midSemesterImpact: midResolution,
      interviewOutcome,
      weatherFatigueDelta: activeMiniGame?.weather?.fatigueDelta ?? 0,
      momentPerfect: outcome.tier === 'PERFECT',
      wonInterviewMindGame:
        interviewOutcome?.rivalConfidence === 'INTIMIDADO' ||
        interviewOutcome?.rivalConfidence === 'EXCESO_CONFIANZA',
      incrementalOvrAlreadyApplied: true,
      rng,
    });
    if (nextCareer.ovr !== afterMomentOvr.ovr) {
      triggerOvrFeedback(nextCareer.ovr - afterMomentOvr.ovr, 0);
    }
    const albumRes = recordCareerProgressIntoAlbum({
      album: userAlbum,
      career: nextCareer,
      weekKey: weekInfo.weekKey,
      score: nextCareer.finished ? calculateCareerLeaderboardScore(nextCareer) : undefined,
      countAsCompleted: nextCareer.finished,
    });
    const recEval = evaluateAndApplyBrokenRecords({
      career: nextCareer,
      records: recordsBook,
      lastSemesterGoals: Math.max(0, nextCareer.stats.g - career.stats.g),
      wonDiv1TitleThisSemester: Boolean(
        nextCareer.lastSemesterCelebration?.trophiesWon.some((t) => {
          const low = t.title.toLowerCase();
          return low.includes('1ª') || low.includes('primera') || low.includes('intercarreras');
        }) && career.team.div === '1ª División'
      ),
      playerAge: getPlayerAge(nextCareer.startYear, career.year),
    });
    setRecordsBook(recEval.nextRecords);
    setBrokenRecordsThisSem(recEval.broken);
    setUserAlbum(albumRes.nextAlbum);
    setNewlyCompletedChallenges(albumRes.newlyCompletedChallengeIds);
    setShowTotyLineupModal(false);
    setActiveShootout(null);
    setCareer(nextCareer);
    setSemPhase('CELEBRATION');
  };

  const handleCompleteGauntlet = (result: LeyendasGauntletResult) => {
    if (!career || !chosenFocus || !eventResult) return;
    const rng = getActiveRng();
    setMomentNarrative(`${result.headline} — ${result.narrative}`);
    const afterGauntletOvr = applyIncrementalOvrXp(career, result.totalXpEarned);

    const nextCareer = simulateSemesterFull({
      career: afterGauntletOvr,
      allClubs,
      focusCard: chosenFocus,
      eventDelta: eventResult,
      momentDelta: {
        ovrDelta: result.wonChampionship ? 2 : 0,
        ovrXpDelta: result.totalXpEarned,
        statBoost: result.totalStatBoost,
        success: result.wonChampionship,
      },
      midSemesterImpact: midResolution,
      gauntletResult: result,
      interviewOutcome,
      momentPerfect: result.wonChampionship,
      wonInterviewMindGame:
        interviewOutcome?.rivalConfidence === 'INTIMIDADO' ||
        interviewOutcome?.rivalConfidence === 'EXCESO_CONFIANZA',
      incrementalOvrAlreadyApplied: true,
      rng,
    });
    if (nextCareer.ovr !== afterGauntletOvr.ovr) {
      triggerOvrFeedback(nextCareer.ovr - afterGauntletOvr.ovr, 0);
    }
    const albumRes = recordCareerProgressIntoAlbum({
      album: userAlbum,
      career: nextCareer,
      weekKey: weekInfo.weekKey,
      score: nextCareer.finished ? calculateCareerLeaderboardScore(nextCareer) : undefined,
      countAsCompleted: nextCareer.finished,
    });
    const recEval = evaluateAndApplyBrokenRecords({
      career: nextCareer,
      records: recordsBook,
      lastSemesterGoals: Math.max(0, nextCareer.stats.g - career.stats.g),
      wonDiv1TitleThisSemester: Boolean(
        result.wonChampionship && career.team.div === '1ª División'
      ),
      playerAge: getPlayerAge(nextCareer.startYear, career.year),
    });
    setRecordsBook(recEval.nextRecords);
    setBrokenRecordsThisSem(recEval.broken);
    setUserAlbum(albumRes.nextAlbum);
    setNewlyCompletedChallenges(albumRes.newlyCompletedChallengeIds);
    setShowTotyLineupModal(false);
    setCareer(nextCareer);
    setActiveGauntlet(null);
    setSemPhase('CELEBRATION');
  };

  const handleContinueAfterCelebration = () => {
    if (!career) return;
    if (career.finished) return;
    if (career.pendingPostgradOption) {
      setSemPhase('POSTGRAD');
      return;
    }
    if (career.pendingLoanOffers.length > 0) {
      setSemPhase('LOAN');
      return;
    }
    if (career.pendingReleaseNotice) {
      setSemPhase('RELEASED');
      return;
    }
    if (career.pendingTransferOffers.length > 0) {
      setSemPhase('TRANSFER');
      return;
    }
    startNextSemesterCycle();
  };

  const startNextSemesterCycle = () => {
    setFocusCards(drawSemesterFocusCards(getActiveRng()));
    setChosenFocus(null);
    setActiveEvent(null);
    setEventResult(null);
    setActiveMidDilemma(null);
    setMidResolution(null);
    setActiveInterview(null);
    setInterviewOutcome(null);
    setActiveGauntlet(null);
    setActiveShootout(null);
    setActiveMiniGame(null);
    setMomentNarrative(null);
    setBrokenRecordsThisSem([]);
    setScholarshipFeedback(null);
    setSemPhase('FOCUS');
  };

  const handleLoanDecision = (loanClub: LeyendasClub | null) => {
    if (!career) return;
    if (loanClub) {
      setCareer({
        ...career,
        homeClub: career.team,
        team: loanClub,
        onLoan: true,
        pendingLoanOffers: [],
        timeline: [
          {
            id: `tl-loan-${career.year}`,
            year: career.year,
            semester: 2,
            badge: 'PRÉSTAMO',
            title: `Préstamo a ${loanClub.name} para Playoffs`,
            detail: `Te sumas como refuerzo temporal en ${loanClub.div} buscando el título.`,
            tone: 'accent',
          },
          ...career.timeline,
        ],
      });
    } else {
      setCareer({ ...career, pendingLoanOffers: [] });
    }
    startNextSemesterCycle();
  };

  const handleTransferDecision = (newClub: LeyendasClub | null) => {
    if (!career) return;
    if (newClub) {
      const matchedOffer = career.pendingTransferOffers.find((o) => o.club.id === newClub.id);
      const leftOwnCareerClub =
        career.team.carrera.toLowerCase().trim() === career.career.toLowerCase().trim() &&
        newClub.carrera.toLowerCase().trim() !== career.career.toLowerCase().trim();
      const isBetrayal = matchedOffer?.tag === 'TRAICIÓN' || leftOwnCareerClub;

      const nextStints = [
        ...career.stints,
        {
          team: newClub.name,
          teamId: newClub.realTeamId,
          sigla: newClub.sigla,
          escudo: newClub.escudo,
          div: newClub.div,
          years: String(career.year),
        },
      ];
      const wasReleased = Boolean(career.pendingReleaseNotice);
      setCareer({
        ...career,
        team: newClub,
        stints: nextStints,
        betrayedOwnCareer: career.betrayedOwnCareer || isBetrayal,
        activeContractPromise: matchedOffer?.contractPromise ?? null,
        campusHype: isBetrayal
          ? clampCampusHype((career.campusHype ?? 28) - 24)
          : career.campusHype ?? 28,
        pendingTransferOffers: [],
        pendingReleaseNotice: null,
        timeline: [
          {
            id: `tl-tr-${career.year}`,
            year: career.year,
            semester: 1,
            badge: isBetrayal ? 'TRAICIÓN' : wasReleased ? 'NUEVO COMIENZO' : 'FICHAJE',
            title: isBetrayal
              ? `Traspaso polémico a ${newClub.name} (${newClub.div})`
              : `Nuevo refuerzo de ${newClub.name} (${newClub.div})`,
            detail: isBetrayal
              ? `Dejaste el club de tu carrera para fichar por un rival directo (-24 Hinchada). La barra de ${career.career} no lo olvidará.`
              : matchedOffer?.contractPromise
              ? `${matchedOffer.contractPromise.label}: ${matchedOffer.contractPromise.conditionText}`
              : wasReleased
              ? `Firmaste como agente libre para relanzar tu carrera universitaria.`
              : `Cambiaste de camiseta para el nuevo año universitario.`,
            tone: isBetrayal ? 'danger' : 'accent',
          },
          ...career.timeline,
        ],
      });
    } else {
      setCareer({ ...career, pendingTransferOffers: [], pendingReleaseNotice: null });
    }
    startNextSemesterCycle();
  };

  const handlePostgradDecision = (accept: boolean) => {
    if (!career || !career.pendingPostgradOption) return;
    if (!accept) {
      const finishedCareer: LeyendasCareerState = {
        ...career,
        pendingPostgradOption: null,
        finished: true,
      };
      const albumRes = recordCareerProgressIntoAlbum({
        album: userAlbum,
        career: finishedCareer,
        weekKey: weekInfo.weekKey,
        score: calculateCareerLeaderboardScore(finishedCareer),
        countAsCompleted: true,
      });
      setUserAlbum(albumRes.nextAlbum);
      setCareer(finishedCareer);
      return;
    }
    const nextStage = career.pendingPostgradOption;
    const extraSemesters = nextStage === 'MAGISTER' ? 4 : 6;
    setCareer({
      ...career,
      postgradStage: nextStage,
      totalSemesters: career.totalSemesters + extraSemesters,
      year: career.year + 1,
      semester: 1,
      pendingPostgradOption: null,
      timeline: [
        {
          id: `tl-pg-${nextStage}-${career.year}`,
          year: career.year + 1,
          semester: 1,
          badge: nextStage,
          title:
            nextStage === 'MAGISTER'
              ? '¡Aceptado en Magíster UFRO! (+2 años)'
              : '¡Aceptado en Doctorado UFRO! (+3 años)',
          detail: 'Extiendes tu elegibilidad universitaria para seguir agrandando tu legado.',
          tone: 'gold',
        },
        ...career.timeline,
      ],
    });
    startNextSemesterCycle();
  };

  const handleSubmitToGlobalRanking = useCallback(async () => {
    if (!career || !currentUser || submittingGlobal || submittedGlobal) return;
    setSubmittingGlobal(true);
    setSubmitError(null);
    try {
      const entry = buildLeaderboardEntryFromCareer(career, currentUser.uid, new Date());
      await onSaveLeyendasEntry(entry);
      setSubmittedGlobal(true);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : 'No se pudo guardar en el Top Global Semanal.'
      );
    } finally {
      setSubmittingGlobal(false);
    }
  }, [career, currentUser, submittingGlobal, submittedGlobal, onSaveLeyendasEntry]);

  // Auto-publish completed career to Firestore Weekly Global Ranking when signed in
  useEffect(() => {
    if (!career || !career.finished || !currentUser || submittedGlobal || submittingGlobal) return;
    const key = `${career.playerName}-${career.startYear}-${career.semestersPlayed}-${career.maxOvr}-${currentUser.uid}`;
    if (autoPublishAttemptedKeyRef.current === key) return;
    autoPublishAttemptedKeyRef.current = key;
    void handleSubmitToGlobalRanking();
  }, [career, currentUser, submittedGlobal, submittingGlobal, handleSubmitToGlobalRanking]);

  const handleResetToCreation = () => {
    dailyRngRef.current = null;
    setCareer(null);
    setScreen('create');
    setConfirmRestart(false);
    setSubmittedGlobal(false);
    setSubmitError(null);
    setLastMiniGameKind(null);
    setActiveMidDilemma(null);
    setMidResolution(null);
    setActiveInterview(null);
    setInterviewOutcome(null);
    setActiveGauntlet(null);
    setActiveShootout(null);
    setBrokenRecordsThisSem([]);
    setScholarshipFeedback(null);
    setShowRivalModal(false);
    autoPublishAttemptedKeyRef.current = null;
  };

  const academicHint = career ? getAcademicNarrativeHint(career.gpa, career.hasScholarship) : null;
  const legacyBanner = career && career.finished ? computeCreativeLegacyBanner(career) : null;
  const finalScore = career && career.finished ? calculateCareerLeaderboardScore(career) : 0;
  const campusHypeTier = career
    ? getCampusHypeTier(career.campusHype ?? 28, career.sportKey)
    : null;
  const scholarshipCheck = career
    ? canApplyForSportsScholarship({
        ovr: career.ovr,
        gpa: career.gpa,
        hasScholarship: career.hasScholarship,
        appliedThisYear: career.scholarshipStatus?.appliedThisYear,
      })
    : null;

  const ovrCap = career
    ? getOvrCapForCareer({
        trophiesCount: career.trophies.length,
        gauntletsWon: career.gauntletsWon ?? 0,
        ovr: career.ovr,
      })
    : 99;
  const ovrXpReq = career ? getXpRequiredForNextOvr(career.ovr) : 72;
  const ovrXpPct = career ? getOvrProgressPercent(career.ovr, career.ovrProgress ?? 0, ovrCap) : 0;
  const ovrTier = career ? getOvrTierLabel(career.ovr) : null;
  const momentumInfo = career ? getMomentumDisplay(career.momentum ?? 0) : null;

  const semesterStepIndex =
    semPhase === 'FOCUS'
      ? 1
      : semPhase === 'EVENT'
      ? 2
      : semPhase === 'MIDSEMESTER' || semPhase === 'INTERVIEW'
      ? 3
      : semPhase === 'MOMENT' || semPhase === 'GAUNTLET' || semPhase === 'SHOOTOUT'
      ? 4
      : 5;

  return (
    <div className="min-h-screen bg-[#050507] text-white pb-24">
      {/* Top Obsidian Editorial Header */}
      <section className="relative overflow-hidden border-b border-white/[0.08] bg-gradient-to-b from-[#0f1022]/85 via-[#08080e] to-[#050507]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-[#707ef9]/15 blur-3xl"
        />
        <div className="relative max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#a5b0ff]" />
              <span>Volver a Minijuegos</span>
            </button>

            <div className="flex flex-wrap items-center gap-4 text-xs text-white/60">
              <span className="text-[#a5b0ff]">
                {realClubCount > 0
                  ? `${realClubCount} equipos reales UFRO integrados`
                  : 'Clubes oficiales de carreras UFRO activos'}
              </span>
              {career &&
                (confirmRestart ? (
                  <span className="inline-flex items-center gap-2.5 rounded-full bg-white/[0.06] border border-white/[0.1] px-3.5 py-1">
                    <span className="text-white/80">¿Reiniciar carrera?</span>
                    <button
                      type="button"
                      onClick={handleResetToCreation}
                      className="text-rose-300 hover:text-white font-medium cursor-pointer"
                    >
                      Sí, reiniciar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestart(false)}
                      className="text-white/60 hover:text-white cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(true)}
                    className="inline-flex items-center gap-1.5 text-white/65 hover:text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Nueva carrera</span>
                  </button>
                ))}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-1.5">
              <p className="text-xs text-[#a5b0ff]">
                Simulador de carrera universitaria · Intercarreras UFRO
              </p>
              <h1 className="text-4xl sm:text-5xl font-medium tracking-[-0.04em] text-white leading-[1.02]">
                Leyendas{' '}
                <span className="font-editorial text-[#c8ceff]">UFRO</span>
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
              <button
                type="button"
                onClick={() => {
                  setAlbumInitialTab('album');
                  setShowAlbumModal(true);
                }}
                className="rounded-2xl bg-[#111328] hover:bg-[#191d3b] border border-[#707ef9]/35 px-4 py-3 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="text-xs">
                  <p className="font-medium text-white">Desafíos y Álbum</p>
                  <p className="text-white/55 tabular-nums mt-0.5">
                    {userAlbum.totyCards.length} TOTY · {userAlbum.unlockedTraits.length} rasgos
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-testid="btn-open-records-book"
                onClick={() => {
                  setAlbumInitialTab('records');
                  setShowAlbumModal(true);
                }}
                className="rounded-2xl bg-[#111117] hover:bg-[#181822] border border-amber-400/30 px-4 py-3 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="text-xs">
                  <p className="font-medium text-white">Libro de Récords</p>
                  <p className="text-white/55 tabular-nums mt-0.5">
                    {recordsBook.filter((r) => r.isUserBroken).length}/{recordsBook.length} batidos
                  </p>
                </div>
              </button>

              <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] px-4 py-3 flex items-center gap-3">
                <Clock className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                <div className="text-xs">
                  <p className="text-white/45">Top global · {weekInfo.label}</p>
                  <p className="font-medium text-white tabular-nums mt-0.5">
                    Cierre semanal: {formatWeeklyCountdown(weekInfo.msRemaining)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-10">
        {/* ==================== STEP 1A: CHARACTER CREATION ==================== */}
        {screen === 'create' && (
          <LeyendasCreateScreen
            playerName={playerName}
            sportKey={sportKey}
            branch={branch}
            pos={pos}
            selectedCareer={selectedCareer}
            creationError={creationError}
            sportPositions={sportPositions}
            localHof={localHof}
            dailyScenario={dailyScenario}
            dailyEntries={dailyEntries}
            onStartDailyBlitz={handleStartDailyBlitz}
            onPlayerNameChange={setPlayerName}
            onClearError={() => setCreationError(null)}
            onRandomName={handleRandomName}
            onSelectSport={setSportKey}
            onSelectBranch={setBranch}
            onSelectPos={setPos}
            onSelectCareer={setSelectedCareer}
            onGoToTryouts={handleGoToTryouts}
            onQuickRandomDebut={handleQuickRandomDebut}
          />
        )}

        {/* ==================== STEP 1B: PRUEBAS MECHONAS ==================== */}
        {screen === 'tryouts' && (
          <LeyendasTryoutsScreen
            sportKey={sportKey}
            selectedCareer={selectedCareer}
            playerName={playerName}
            pos={pos}
            previewOvr={previewOvr}
            careerTryoutClubs={careerTryoutClubs}
            otherCampusClubs={otherCampusClubs}
            showOtherCampusTryouts={showOtherCampusTryouts}
            rejectedClubIds={rejectedClubIds}
            tryoutNotice={tryoutNotice}
            onBackToCreate={() => setScreen('create')}
            onToggleOtherCampus={setShowOtherCampusTryouts}
            onAttemptTryout={handleAttemptTryout}
          />
        )}

        {/* ==================== STEP 2 & 3: ACTIVE CAREER OR RETIRED LEGACY ==================== */}
        {screen === 'career' && career && (
          <div className="space-y-8">
            {/* Obsidian Editorial Player HUD */}
            <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-5 sm:p-7 space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                {/* Identity + Crest */}
                <div className="lg:col-span-6 flex items-center gap-4 min-w-0">
                  <TeamCrest
                    escudo={career.team.escudo}
                    sigla={career.team.sigla}
                    nombre={career.team.name}
                    size="lg"
                  />
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-white/55 leading-relaxed tabular-nums">
                      <span className="text-[#a5b0ff] font-medium">
                        {career.year} · Semestre {career.semester}
                      </span>
                      {career.isDailyBlitz && (
                        <span className="text-amber-300 font-semibold"> · Reto Diario Relámpago</span>
                      )}
                      {' · '}
                      {getPlayerAge(career.startYear, career.year)} años
                      {' · '}
                      {career.postgradStage === 'PREGRADO'
                        ? 'Pregrado'
                        : career.postgradStage === 'MAGISTER'
                        ? 'Magíster'
                        : 'Doctorado'}
                      {career.onLoan && ' · A préstamo'}
                      {career.hasScholarship && ' · Beca deportiva'}
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white truncate">
                      {career.playerName}
                    </h2>
                    <p className="text-xs text-white/60 leading-relaxed">
                      {career.team.name} ({career.team.div} · OVR {career.team.ovr}) · {career.pos}{' '}
                      · <span className="text-white/90 font-medium">{career.role}</span> ·{' '}
                      {career.career}
                    </p>
                  </div>
                </div>

                {/* Right HUD Metrics with Animated OVR + XP Progress */}
                <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div
                    key={`ovr-box-${ovrToast?.id ?? 'static'}`}
                    className={`relative rounded-2xl p-3.5 border text-center ${
                      displayedOvr >= 99
                        ? 'bg-gradient-to-b from-amber-400/25 to-amber-500/10 border-amber-400/50'
                        : 'bg-[#111117] border-white/[0.08]'
                    } ${ovrToast ? 'leyendas-ovr-pop' : ''}`}
                  >
                    {ovrToast && (
                      <span
                        key={ovrToast.id}
                        className={`leyendas-delta-float absolute -top-3 right-2 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                          ovrToast.tone === 'levelup'
                            ? 'bg-amber-300 text-[#050507]'
                            : ovrToast.tone === 'xp'
                            ? 'bg-emerald-400 text-[#050507]'
                            : 'bg-rose-500 text-white'
                        }`}
                      >
                        {ovrToast.label}
                      </span>
                    )}
                    <p className="text-[11px] text-white/50">
                      {ovrTier?.label ?? 'OVR actual'}
                    </p>
                    <p
                      className={`text-3xl sm:text-4xl font-semibold tabular-nums leading-none mt-1 ${
                        displayedOvr >= 99 ? 'text-amber-300' : 'text-white'
                      }`}
                    >
                      {displayedOvr}
                    </p>
                    {/* Live OVR XP Progress Bar */}
                    <div className="mt-2.5 space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            displayedOvr >= 99
                              ? 'bg-amber-300'
                              : 'bg-gradient-to-r from-[#707ef9] to-[#a5b0ff]'
                          }`}
                          style={{ width: `${ovrXpPct}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-white/45 tabular-nums">
                        {career.ovr >= ovrCap
                          ? `Techo ${ovrCap}`
                          : `${career.ovrProgress ?? 0}/${ovrXpReq} XP`}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-3.5 text-center flex flex-col justify-center">
                    <p className="text-[11px] text-white/50">Avance</p>
                    <p className="text-2xl sm:text-3xl font-semibold text-white tabular-nums leading-none mt-1.5">
                      {career.semestersPlayed}/{career.totalSemesters}
                    </p>
                    <p className="text-[11px] text-white/45 mt-1.5">semestres</p>
                  </div>

                  <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-3.5 text-center flex flex-col justify-center">
                    <p className="text-[11px] text-white/50">Palmarés</p>
                    <p className="text-2xl sm:text-3xl font-semibold text-amber-300 tabular-nums leading-none mt-1.5">
                      {career.trophies.length}
                    </p>
                    <p className="text-[11px] text-white/45 mt-1.5 tabular-nums flex items-center justify-center gap-1.5">
                      <span>{career.awards.length} premios</span>
                      {countTotyAwards(career.awards) > 0 && (
                        <span className="inline-flex items-center gap-1 text-[#9ec8ff] font-medium">
                          · <TotyCrestBadge className="h-3.5 w-auto" />
                          {countTotyAwards(career.awards)}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-3.5 text-center flex flex-col justify-center">
                    <p className="text-[11px] text-white/50">Sel. UFRO</p>
                    <p className="text-2xl sm:text-3xl font-semibold text-[#c8ceff] tabular-nums leading-none mt-1.5">
                      {career.caps}
                    </p>
                    <p className="text-[11px] text-white/45 mt-1.5">partidos</p>
                  </div>
                </div>
              </div>

              {/* Active Injury Alert Strip */}
              {career.activeInjury && (
                <div className="rounded-2xl bg-rose-500/[0.1] border border-rose-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5 text-rose-200">
                    <Activity className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>
                      <strong className="text-white font-medium">
                        Lesión activa ({career.activeInjury.severity}): {career.activeInjury.name}
                      </strong>{' '}
                      — {career.activeInjury.description}
                    </span>
                  </div>
                  <span className="text-rose-300">Clínica Kinesiológica UFRO</span>
                </div>
              )}

              {/* Active S2 Cup Qualifications Strip (Copa Facultad -> Interfacultad S2 / Zonal -> CNU S2) */}
              {!career.finished &&
                career.semester === 2 &&
                (career.qualifiedForInterfacultadYear === career.year ||
                  career.qualifiedForCnuYear === career.year) && (
                  <div className="rounded-2xl bg-amber-500/[0.08] border border-amber-400/30 px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    {career.qualifiedForInterfacultadYear === career.year && (
                      <span className="inline-flex items-center gap-1.5 text-amber-200">
                        <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>Cupo activo: Campeonato Interfacultad UFRO S2 (Campeón Copa Facultad)</span>
                      </span>
                    )}
                    {career.qualifiedForCnuYear === career.year && (
                      <span className="inline-flex items-center gap-1.5 text-[#c8ceff]">
                        <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
                        <span>Selección UFRO clasificada al CNU FENAUDE S2</span>
                      </span>
                    )}
                  </div>
                )}

              {/* Live Approaching Record Alerts Strip */}
              {approachingRecordAlerts.length > 0 && (
                <div
                  data-testid="leyendas-approaching-records"
                  className="rounded-2xl bg-amber-500/[0.08] border border-amber-400/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-amber-200">
                    {approachingRecordAlerts.map((al) => (
                      <span key={al.recordId} className="inline-flex items-center gap-1.5">
                        <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>
                          <strong className="text-white font-medium">{al.title}:</strong>{' '}
                          {al.remainingText}
                        </span>
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAlbumInitialTab('records');
                      setShowAlbumModal(true);
                    }}
                    className="text-amber-300 hover:text-amber-100 underline underline-offset-2 shrink-0 cursor-pointer"
                  >
                    Ver Libro de Récords
                  </button>
                </div>
              )}

              {/* Active Contract Promise Strip */}
              {!career.finished && career.activeContractPromise?.status === 'ACTIVA' && (
                <div
                  data-testid="leyendas-active-contract-promise"
                  className="rounded-2xl bg-[#707ef9]/[0.09] border border-[#707ef9]/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 text-white/85 min-w-0">
                    <Shield className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
                    <span className="truncate">
                      <strong className="text-white font-medium">
                        {career.activeContractPromise.label}:
                      </strong>{' '}
                      {career.activeContractPromise.conditionText}
                    </span>
                  </div>
                  <span className="text-[#c8ceff] font-medium shrink-0">
                    {career.activeContractPromise.rewardText}
                  </span>
                </div>
              )}

              {/* Scholarship Application Feedback */}
              {scholarshipFeedback && (
                <div
                  className={`rounded-2xl px-4 py-3 border text-xs flex items-start justify-between gap-3 ${
                    scholarshipFeedback.approved
                      ? 'bg-emerald-500/[0.1] border-emerald-400/35 text-emerald-100'
                      : 'bg-amber-500/[0.08] border-amber-400/30 text-amber-100'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-white">{scholarshipFeedback.headline}</p>
                    <p className="text-white/75 mt-0.5">{scholarshipFeedback.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScholarshipFeedback(null)}
                    aria-label="Cerrar aviso de beca"
                    className="text-white/55 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Bottom HUD Strip: Academic + Beca, Physical, Hinchada UFRO, Momentum & Interactive Rival Generacional */}
              <div className="pt-4 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
                {academicHint && (
                  <div className="flex items-start gap-2.5">
                    <GraduationCap
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        academicHint.tone === 'good'
                          ? 'text-emerald-400'
                          : academicHint.tone === 'warn'
                          ? 'text-amber-300'
                          : academicHint.tone === 'danger'
                          ? 'text-rose-400'
                          : 'text-[#a5b0ff]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="font-medium text-white">Académico · {academicHint.label}</p>
                      <p className="text-white/50 mt-0.5 leading-snug">{academicHint.detail}</p>
                      {!career.finished && scholarshipCheck?.eligible && (
                        <button
                          type="button"
                          data-testid="btn-apply-scholarship"
                          onClick={handleApplyScholarship}
                          className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-400/35 text-[11px] font-medium text-emerald-200 transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Postular Beca Deportiva</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-2.5">
                  <Activity
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      career.activeInjury
                        ? 'text-rose-400'
                        : career.injuryRisk >= 45
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                    }`}
                  />
                  <div>
                    <p className="font-medium text-white">
                      Físico ·{' '}
                      {career.activeInjury
                        ? `Lesionado (${career.activeInjury.severity})`
                        : career.injuryRisk >= 45
                        ? 'Fatiga alta'
                        : career.injuryRisk >= 25
                        ? 'Carga media'
                        : 'Óptimo'}
                    </p>
                    <p className="text-white/50 mt-0.5 tabular-nums">
                      Carga: {career.injuryRisk}% · Lesiones: {career.injuriesCount}
                    </p>
                  </div>
                </div>

                {campusHypeTier && (
                  <div data-testid="hud-campus-hype" className="flex items-start gap-2.5">
                    <Megaphone
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        campusHypeTier.tone === 'gold'
                          ? 'text-amber-300'
                          : campusHypeTier.tone === 'emerald'
                          ? 'text-emerald-400'
                          : campusHypeTier.tone === 'accent'
                          ? 'text-[#a5b0ff]'
                          : 'text-white/50'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-white truncate">
                          Hinchada · {campusHypeTier.label}
                        </p>
                        <span className="text-[11px] text-amber-300 font-semibold tabular-nums shrink-0">
                          {career.campusHype ?? 28}/100
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden mt-1.5">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            campusHypeTier.tone === 'gold'
                              ? 'bg-amber-300'
                              : campusHypeTier.tone === 'emerald'
                              ? 'bg-emerald-400'
                              : 'bg-[#707ef9]'
                          }`}
                          style={{ width: `${career.campusHype ?? 28}%` }}
                        />
                      </div>
                      {campusHypeTier.sweetSpotBonus > 0 && (
                        <p className="text-[10px] text-white/45 mt-1 tabular-nums">
                          +{campusHypeTier.sweetSpotBonus}% precisión · +{campusHypeTier.totyVoteBonus}% votos TOTY
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {momentumInfo && (
                  <div className="flex items-start gap-2.5">
                    <Flame className={`w-4 h-4 shrink-0 mt-0.5 ${momentumInfo.colorClass}`} />
                    <div>
                      <p className="font-medium text-white">Momento actual</p>
                      <p className={`mt-0.5 ${momentumInfo.colorClass}`}>{momentumInfo.label}</p>
                    </div>
                  </div>
                )}

                {career.rival && (
                  <button
                    type="button"
                    data-testid="btn-open-rival-dossier"
                    onClick={() => setShowRivalModal(true)}
                    className="flex items-start gap-2.5 text-left rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.06] hover:border-[#707ef9]/45 px-2.5 py-2 -m-1.5 transition-colors cursor-pointer group"
                  >
                    <Swords className="w-4 h-4 text-[#a5b0ff] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-medium text-white group-hover:text-[#c8ceff] truncate">
                        Rival · {career.rival.name}
                      </p>
                      <p className="text-white/50 mt-0.5 tabular-nums truncate">
                        {career.rival.clubName} ({career.rival.ovr}) · {career.rival.h2hWins}G–
                        {career.rival.h2hLosses}P
                      </p>
                      <p className="text-[10px] text-[#a5b0ff] mt-0.5">Ver historial cara a cara →</p>
                    </div>
                  </button>
                )}
              </div>

              {/* Active Unlockable Gameplay Traits Strip */}
              {career.traits && career.traits.length > 0 && (
                <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-white/45 mr-1">
                    Rasgos activos:
                  </span>
                  {career.traits.map((traitId) => {
                    const meta = LEYENDAS_TRAIT_CATALOG[traitId];
                    if (!meta) return null;
                    return (
                      <span
                        key={traitId}
                        title={`${meta.name}: ${meta.effectSummary}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400/10 border border-amber-400/30 text-[11px] font-medium text-amber-200"
                      >
                        <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                        {meta.shortLabel}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* MAIN CAREER STAGE OR FINAL LEGACY SUMMARY */}
            {career.finished && legacyBanner ? (
              <div className="space-y-8">
                <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.1] p-6 sm:p-8 space-y-6">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-white/[0.08] pb-6">
                    <div className="space-y-2">
                      <span className="inline-flex items-center gap-1.5 text-xs text-amber-300">
                        {career.isDailyBlitz ? (
                          <Zap className="w-4 h-4" />
                        ) : (
                          <Crown className="w-4 h-4" />
                        )}
                        <span>
                          {career.isDailyBlitz
                            ? `Reto Diario Relámpago completado · ${career.dailyBlitzDayKey ?? 'Hoy'}`
                            : `Legado final · Categoría ${legacyBanner.tier}`}
                        </span>
                      </span>
                      <h3 className="text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-white">
                        {legacyBanner.title}
                      </h3>
                      <p className="text-sm text-white/65 max-w-2xl leading-relaxed">
                        {legacyBanner.subtitle}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-[#111117] border border-white/[0.1] px-6 py-4 text-center shrink-0">
                      <p className="text-xs text-[#a5b0ff]">Puntaje oficial semanal</p>
                      <p className="text-4xl font-semibold text-white tabular-nums mt-1">
                        {finalScore.toLocaleString('es-CL')}
                      </p>
                      <p className="text-xs text-white/45 mt-1 tabular-nums">
                        Max OVR {career.maxOvr} · {career.semestersPlayed} semestres
                      </p>
                    </div>
                  </div>

                  {/* Global Ranking Submission + Poster + Replay */}
                  <div className="flex flex-wrap items-center gap-3">
                    {currentUser ? (
                      <button
                        type="button"
                        onClick={handleSubmitToGlobalRanking}
                        disabled={submittingGlobal || submittedGlobal}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#707ef9] hover:bg-[#5e6df5] text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {submittedGlobal
                            ? 'Guardado en el Top Global Semanal'
                            : submittingGlobal
                            ? 'Guardando en ranking semanal...'
                            : submitError
                            ? 'Reintentar guardado en Top Global'
                            : 'Publicar en Top Global Semanal'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#707ef9] hover:bg-[#5e6df5] text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Inicia sesión con Google para guardar en el Top Global</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowPoster(true)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4 text-[#a5b0ff]" />
                      <span>Tarjeta final PNG (1080×1920)</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetToCreation}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-white/80 hover:text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Jugar otra carrera</span>
                    </button>
                  </div>

                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-2xl bg-rose-500/[0.1] border border-rose-400/35 px-4 py-3 text-xs text-rose-200"
                    >
                      {submitError}
                    </div>
                  )}

                  {/* Trophy Cabinet + Individual Awards + Stints */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2">
                    <div className="rounded-2xl border border-white/[0.08] bg-[#111117] p-5 space-y-3">
                      <h4 className="text-base font-medium text-white flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-amber-300" />
                        <span>Vitrina de títulos ({career.trophies.length})</span>
                      </h4>
                      {career.trophies.length === 0 ? (
                        <p className="text-xs text-white/45">Sin títulos colectivos en esta carrera.</p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {career.trophies.map((t) => (
                            <div
                              key={t.id}
                              className="rounded-xl bg-[#09090d] border border-white/[0.06] p-2.5 flex items-center gap-2.5 text-xs"
                            >
                              <LeyendasTrophyIcon title={t.title} kind="trophy" size="sm" />
                              <div className="min-w-0">
                                <p className="font-medium text-white truncate">{t.title}</p>
                                <p className="text-white/45 truncate">
                                  {t.year} · {t.team}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#111117] p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-base font-medium text-white flex items-center gap-2">
                          <Award className="w-4 h-4 text-[#a5b0ff]" />
                          <span>Premios individuales ({career.awards.length})</span>
                        </h4>
                        {countTotyAwards(career.awards) > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#b8dcff] tabular-nums">
                            <TotyCrestBadge className="h-4 w-auto" />
                            <span>{countTotyAwards(career.awards)}× TOTY</span>
                          </span>
                        )}
                      </div>
                      {career.awards.length === 0 ? (
                        <p className="text-xs text-white/45">Sin premios individuales registrados.</p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {career.awards.map((a) => {
                            const isToty = isTotyAwardTitle(a.title);
                            return (
                              <div
                                key={a.id}
                                className={
                                  isToty
                                    ? 'toty-collector-card rounded-xl p-2.5 flex items-center gap-2.5 text-xs'
                                    : 'rounded-xl bg-[#09090d] border border-white/[0.06] p-2.5 flex items-center gap-2.5 text-xs'
                                }
                              >
                                <LeyendasTrophyIcon title={a.title} kind="award" size="sm" />
                                <div className="min-w-0">
                                  <p
                                    className={`font-medium truncate ${
                                      isToty ? 'text-[#dbeeff]' : 'text-white'
                                    }`}
                                  >
                                    {a.title}
                                  </p>
                                  <p
                                    className={
                                      isToty ? 'text-[#9ec8ff]/80' : 'text-white/45'
                                    }
                                  >
                                    {isToty
                                      ? `Team of the Year · Temporada ${a.year}`
                                      : `Temporada ${a.year}`}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-white/[0.08] bg-[#111117] p-5 space-y-3">
                      <h4 className="text-base font-medium text-white flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#a5b0ff]" />
                        <span>Clubes defendidos ({career.stints.length})</span>
                      </h4>
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {career.stints.map((s, idx) => (
                          <div
                            key={`${s.team}-${idx}`}
                            className="rounded-xl bg-[#09090d] border border-white/[0.06] p-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-white truncate">{s.team}</p>
                              <p className="text-white/45">{s.div}</p>
                            </div>
                            <span className="text-[11px] text-[#a5b0ff] tabular-nums shrink-0">
                              {s.years}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Resumen de Rivalidad Histórica al retiro */}
                {career.rival && (
                  <LeyendasRivalDossier
                    rival={career.rival}
                    playerName={career.playerName}
                    playerOvr={career.maxOvr}
                    sportKey={career.sportKey}
                    mode="summary"
                  />
                )}
              </div>
            ) : (
              /* ACTIVE SEMESTER LOOP + SIDEBAR */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Main Interactive Stage (8 cols) */}
                <div className="lg:col-span-8 space-y-5">
                  {/* Clean Semester Stepper Indicator */}
                  {[
                    'FOCUS',
                    'EVENT',
                    'MIDSEMESTER',
                    'INTERVIEW',
                    'MOMENT',
                    'SHOOTOUT',
                    'GAUNTLET',
                    'CELEBRATION',
                  ].includes(semPhase) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/40 px-1">
                      {[
                        { step: 1, label: 'Enfoque' },
                        { step: 2, label: 'Evento campus' },
                        {
                          step: 3,
                          label: semPhase === 'INTERVIEW' ? 'Entrevista prensa' : 'Medio semestre',
                        },
                        {
                          step: 4,
                          label:
                            semPhase === 'GAUNTLET'
                              ? 'Ruta playoffs'
                              : semPhase === 'SHOOTOUT'
                              ? 'Muerte súbita'
                              : 'Jugada clave',
                        },
                        { step: 5, label: 'Balance' },
                      ].map((item, idx) => (
                        <span key={item.step} className="inline-flex items-center gap-2">
                          {idx > 0 && <span className="text-white/20">·</span>}
                          <span
                            className={
                              semesterStepIndex === item.step
                                ? 'text-[#c8ceff] font-medium'
                                : semesterStepIndex > item.step
                                ? 'text-white/65'
                                : 'text-white/35'
                            }
                          >
                            {item.step}. {item.label}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* PHASE 1: FOCUS CARDS */}
                  {semPhase === 'FOCUS' && (
                    <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 space-y-6">
                      <div className="border-b border-white/[0.08] pb-5 space-y-1.5">
                        <p className="text-xs text-[#a5b0ff]">
                          {career.year} · Semestre {career.semester} · Planificación
                        </p>
                        <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                          Elige tu enfoque de{' '}
                          <span className="font-editorial text-[#c8ceff]">semestre</span>
                        </h3>
                        <p className="text-sm text-white/60">
                          Reparte tu energía entre entrenamiento en cancha, ramos universitarios y
                          carga física para llegar entero a las definiciones.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {focusCards.map((card, idx) => {
                          const xpGain = card.ovrXpDelta ?? legacyOvrDeltaToXp(card.ovrDelta);
                          const isEspecial = card.tier === 'ESPECIAL';
                          const isOro = card.tier === 'ORO';
                          const isPlata = card.tier === 'PLATA';

                          const cardBorderClass = isEspecial
                            ? 'border-fuchsia-400/60 hover:border-amber-300/80 bg-gradient-to-br from-[#231238] via-[#151326] to-[#1d1810] hover:from-[#2b1546] hover:to-[#241c11]'
                            : isOro
                            ? 'border-amber-400/35 hover:border-amber-300/75 bg-gradient-to-br from-[#19150e] to-[#111117] hover:bg-[#191610]'
                            : isPlata
                            ? 'border-[#707ef9]/25 hover:border-[#707ef9]/65 bg-[#111117] hover:bg-[#151520]'
                            : 'border-white/[0.08] hover:border-white/25 bg-[#111117] hover:bg-[#15151c]';

                          return (
                            <button
                              key={`${career.year}-${career.semester}-${card.id}`}
                              type="button"
                              data-focus-tier={card.tier}
                              onClick={() => handleChooseFocus(card)}
                              style={{ animationDelay: `${idx * 55}ms` }}
                              className={`leyendas-card-deal text-left rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer group ${cardBorderClass}`}
                            >
                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span
                                    className={
                                      isEspecial
                                        ? 'inline-flex items-center gap-1.5 text-fuchsia-200 font-semibold'
                                        : isOro
                                        ? 'text-amber-300 font-medium'
                                        : isPlata
                                        ? 'text-[#a5b0ff] font-medium'
                                        : 'text-orange-200/70'
                                    }
                                  >
                                    {isEspecial && <Sparkles className="w-3.5 h-3.5 text-amber-300" />}
                                    <span>
                                      {isEspecial
                                        ? 'ESPECIAL · Ultra rara'
                                        : isOro
                                        ? 'ORO · Enfoque de élite'
                                        : isPlata
                                        ? 'PLATA · Enfoque equilibrado'
                                        : 'BRONCE · Enfoque base'}
                                    </span>
                                  </span>
                                  <span
                                    className={`tabular-nums font-medium ${
                                      isEspecial ? 'text-amber-300' : 'text-emerald-300'
                                    }`}
                                  >
                                    {xpGain > 0 ? `+${xpGain} XP` : 'Foco estudio'}
                                    {card.teamOvrBoost ? ` · +${card.teamOvrBoost} Eq.` : ''}
                                  </span>
                                </div>
                                <h4
                                  className={`text-lg font-medium transition-colors ${
                                    isEspecial
                                      ? 'text-white group-hover:text-amber-200'
                                      : 'text-white group-hover:text-[#c8ceff]'
                                  }`}
                                >
                                  {card.title}
                                </h4>
                                <p className="text-xs text-white/60">{card.subtitle}</p>
                              </div>
                              <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2 text-[11px] text-white/50">
                                <span>{card.flair}</span>
                                <ArrowRight className="w-3.5 h-3.5 shrink-0 text-white/35 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* PHASE 2: CAMPUS / CAREER / INJURY EVENT */}
                  {semPhase === 'EVENT' && activeEvent && (
                    <div
                      key={activeEvent.id}
                      className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 space-y-6 leyendas-card-deal"
                    >
                      <div className="border-b border-white/[0.08] pb-5 space-y-2">
                        <p
                          className={`text-xs font-medium ${
                            activeEvent.category === 'LESION'
                              ? 'text-rose-300'
                              : activeEvent.category === 'CARRERA'
                              ? 'text-[#a5b0ff]'
                              : 'text-amber-300'
                          }`}
                        >
                          {activeEvent.tag}
                        </p>
                        <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                          {activeEvent.title}
                        </h3>
                        <p className="text-sm text-white/65 leading-relaxed">
                          {activeEvent.description}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-3">
                        {activeEvent.options.map((opt, idx) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleChooseEventOption(opt)}
                            style={{ animationDelay: `${idx * 55}ms` }}
                            className="leyendas-card-deal text-left p-5 rounded-2xl bg-[#111117] hover:bg-[#161620] border border-white/[0.08] hover:border-[#707ef9]/60 transition-all cursor-pointer flex items-center justify-between gap-4 group"
                          >
                            <div className="space-y-1">
                              <p className="text-base font-medium text-white group-hover:text-[#c8ceff] transition-colors">
                                {opt.label}
                              </p>
                              <p className="text-xs text-[#a5b0ff]/90">{opt.hint}</p>
                            </div>
                            <ArrowRight className="w-4 h-4 text-white/35 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* PHASE 2B: MID-SEMESTER DYNAMIC CROSSROADS (SELECCIÓN UFRO VS PASE DE FASE) */}
                  {semPhase === 'MIDSEMESTER' && activeMidDilemma && (
                    <div
                      key={activeMidDilemma.id}
                      className="rounded-3xl bg-[#0c0c10] border border-[#707ef9]/35 p-6 sm:p-8 space-y-6 leyendas-card-deal"
                      data-midsemester-kind={activeMidDilemma.kind}
                    >
                      {eventResult && (
                        <div className="rounded-2xl bg-[#111117] border border-white/[0.06] px-4 py-3 text-xs text-white/65">
                          <span className="text-white/90 font-medium">Evento anterior:</span>{' '}
                          {eventResult.narrative}
                        </div>
                      )}

                      <div className="border-b border-white/[0.08] pb-5 space-y-2">
                        <div className="flex items-center gap-2 text-xs text-amber-300">
                          <Compass className="w-3.5 h-3.5 shrink-0" />
                          <span>{activeMidDilemma.kicker}</span>
                        </div>
                        <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                          {activeMidDilemma.title}
                        </h3>
                        <p className="text-sm text-white/70 leading-relaxed">
                          {activeMidDilemma.description}
                        </p>
                        <p className="text-xs text-[#a5b0ff]">{activeMidDilemma.stakesLabel}</p>
                      </div>

                      <div className="grid grid-cols-1 gap-3.5">
                        {activeMidDilemma.options.map((opt, idx) => {
                          const tagColor =
                            opt.riskTag === 'SELECCIÓN'
                              ? 'text-[#a5b0ff]'
                              : opt.riskTag === 'DOBLE FRENTE'
                              ? 'text-amber-300'
                              : opt.riskTag === 'CLUB'
                              ? 'text-emerald-300'
                              : 'text-white/70';

                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={opt.disabled}
                              onClick={() => handleChooseMidSemesterOption(opt)}
                              style={{ animationDelay: `${idx * 60}ms` }}
                              className={`leyendas-card-deal text-left p-5 rounded-2xl border transition-all flex flex-col gap-3 ${
                                opt.disabled
                                  ? 'bg-[#09090d] border-white/[0.05] opacity-55 cursor-not-allowed'
                                  : 'bg-[#111117] hover:bg-[#161622] border-white/[0.08] hover:border-[#707ef9]/65 cursor-pointer group'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className={`font-medium ${tagColor}`}>{opt.badge}</span>
                                <span className="text-white/55 tabular-nums">
                                  Éxito +{opt.successXp} XP
                                  {opt.capsGainSuccess > 0 ? ` · +${opt.capsGainSuccess} caps` : ''}
                                  {opt.injuryRiskDelta > 0
                                    ? ` · +${opt.injuryRiskDelta}% carga`
                                    : ''}
                                </span>
                              </div>
                              <div>
                                <p className="text-base font-medium text-white group-hover:text-[#c8ceff] transition-colors">
                                  {opt.label}
                                </p>
                                <p className="text-xs text-white/60 mt-1 leading-relaxed">
                                  {opt.summary}
                                </p>
                              </div>
                              {opt.disabled && opt.disabledReason && (
                                <p className="text-xs text-rose-300">{opt.disabledReason}</p>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* PHASE 2C: RARE DEPORTES UFRO PRESS INTERVIEW VS RIVAL */}
                  {semPhase === 'INTERVIEW' && activeInterview && (
                    <LeyendasPressInterviewCard
                      interview={activeInterview}
                      outcome={interviewOutcome}
                      onSelectTone={handleSelectInterviewTone}
                      onContinue={handleContinueAfterInterview}
                    />
                  )}

                  {/* PHASE 3A: STANDARD VISUAL MINI-GAME */}
                  {semPhase === 'MOMENT' && activeMiniGame && (
                    <div className="space-y-4">
                      {midResolution ? (
                        <div
                          className={`rounded-2xl border px-4 py-3.5 text-xs leading-relaxed leyendas-card-deal ${
                            midResolution.success
                              ? 'bg-emerald-500/[0.08] border-emerald-400/30 text-emerald-100'
                              : 'bg-rose-500/[0.08] border-rose-400/30 text-rose-100'
                          }`}
                        >
                          <p className="font-medium text-white">{midResolution.headline}</p>
                          <p className="text-white/70 mt-0.5">{midResolution.narrative}</p>
                        </div>
                      ) : (
                        eventResult && (
                          <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] px-4 py-3.5 text-xs text-white/65 leyendas-card-deal">
                            <span className="text-white font-medium">Resultado del evento:</span>{' '}
                            {eventResult.narrative}
                          </div>
                        )
                      )}

                      <LeyendasMiniGame
                        scenario={activeMiniGame}
                        onComplete={handleCompleteMiniGame}
                      />
                    </div>
                  )}

                  {/* PHASE 3B: RARE SPECIAL LONG ACTIVITY — PLAYOFF ELIMINATION GAUNTLET */}
                  {semPhase === 'GAUNTLET' && activeGauntlet && (
                    <div className="space-y-4">
                      {midResolution && (
                        <div
                          className={`rounded-2xl border px-4 py-3.5 text-xs leading-relaxed leyendas-card-deal ${
                            midResolution.success
                              ? 'bg-emerald-500/[0.08] border-emerald-400/30 text-emerald-100'
                              : 'bg-rose-500/[0.08] border-rose-400/30 text-rose-100'
                          }`}
                        >
                          <p className="font-medium text-white">{midResolution.headline}</p>
                          <p className="text-white/70 mt-0.5">{midResolution.narrative}</p>
                        </div>
                      )}

                      <LeyendasPlayoffGauntletView
                        gauntlet={activeGauntlet}
                        onComplete={handleCompleteGauntlet}
                      />
                    </div>
                  )}

                  {/* PHASE 3C: TANDA DE PENALES / MUERTE SÚBITA (S2 TIED FINAL) */}
                  {semPhase === 'SHOOTOUT' && activeShootout && (
                    <div className="space-y-4">
                      {midResolution && (
                        <div
                          className={`rounded-2xl border px-4 py-3.5 text-xs leading-relaxed leyendas-card-deal ${
                            midResolution.success
                              ? 'bg-emerald-500/[0.08] border-emerald-400/30 text-emerald-100'
                              : 'bg-rose-500/[0.08] border-rose-400/30 text-rose-100'
                          }`}
                        >
                          <p className="font-medium text-white">{midResolution.headline}</p>
                          <p className="text-white/70 mt-0.5">{midResolution.narrative}</p>
                        </div>
                      )}

                      <LeyendasShootoutMiniGame
                        config={activeShootout}
                        onComplete={handleCompleteMiniGame}
                      />
                    </div>
                  )}

                  {/* PHASE 4: SEMESTER CELEBRATION & SUMMARY */}
                  {semPhase === 'CELEBRATION' && career.lastSemesterCelebration && (
                    <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 space-y-6 leyendas-card-deal">
                      {momentNarrative && (
                        <div className="rounded-2xl bg-[#111117] border border-white/[0.06] px-4 py-3.5 text-xs text-white/70 leading-relaxed">
                          <span className="text-white font-medium">Jugada decisiva:</span>{' '}
                          {momentNarrative}
                        </div>
                      )}

                      <div
                        className={`rounded-2xl p-6 space-y-3 border ${
                          career.lastSemesterCelebration.trophiesWon.length > 0
                            ? 'bg-gradient-to-br from-amber-500/[0.12] via-[#111117] to-[#707ef9]/[0.1] border-amber-400/40'
                            : 'bg-[#111117] border-white/[0.08]'
                        }`}
                      >
                        <p className="text-xs text-[#a5b0ff]">
                          Cierre de semestre · Balance oficial
                          {career.lastSemesterCelebration.gauntletBadge
                            ? ` · ${career.lastSemesterCelebration.gauntletBadge}`
                            : ''}
                        </p>
                        <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                          {career.lastSemesterCelebration.headline}
                        </h3>
                        <p className="text-sm text-white/70 leading-relaxed">
                          {career.lastSemesterCelebration.subheadline}
                        </p>

                        <div className="space-y-1.5 pt-1 text-xs">
                          {career.lastSemesterCelebration.injuryNote && (
                            <p className="text-rose-300 font-medium">
                              ✚ {career.lastSemesterCelebration.injuryNote}
                            </p>
                          )}
                          {career.lastSemesterCelebration.copaFacultadNote && (
                            <p className="text-amber-300 font-medium">
                              ★ {career.lastSemesterCelebration.copaFacultadNote}
                            </p>
                          )}
                          {career.lastSemesterCelebration.interfacultadNote && (
                            <p className="text-amber-200 font-medium">
                              ★ {career.lastSemesterCelebration.interfacultadNote}
                            </p>
                          )}
                          {career.lastSemesterCelebration.promoted && (
                            <p className="text-emerald-300 font-medium">
                              ↑ {career.lastSemesterCelebration.promoted}
                            </p>
                          )}
                          {career.lastSemesterCelebration.relegated && (
                            <p className="text-rose-300 font-medium">
                              ↓ {career.lastSemesterCelebration.relegated}
                            </p>
                          )}
                          {career.lastSemesterCelebration.seleccionUfro && (
                            <p className="text-[#c8ceff] font-medium">
                              ★ {career.lastSemesterCelebration.seleccionUfro}
                            </p>
                          )}
                          {career.lastSemesterCelebration.contractPromiseNote && (
                            <p className="text-emerald-300 font-medium">
                              ◆ {career.lastSemesterCelebration.contractPromiseNote}
                            </p>
                          )}
                          {career.lastSemesterCelebration.scholarshipNote && (
                            <p className="text-amber-200 font-medium">
                              ◆ {career.lastSemesterCelebration.scholarshipNote}
                            </p>
                          )}
                          {career.lastSemesterCelebration.rivalHighlightNote && (
                            <p className="text-[#c8ceff] font-medium">
                              ⚔ {career.lastSemesterCelebration.rivalHighlightNote}
                            </p>
                          )}
                          {typeof career.lastSemesterCelebration.hypeDelta === 'number' &&
                            career.lastSemesterCelebration.hypeDelta !== 0 && (
                              <p
                                className={`font-medium tabular-nums ${
                                  career.lastSemesterCelebration.hypeDelta > 0
                                    ? 'text-amber-300'
                                    : 'text-rose-300'
                                }`}
                              >
                                Hinchada en el campus:{' '}
                                {career.lastSemesterCelebration.hypeDelta > 0
                                  ? `+${career.lastSemesterCelebration.hypeDelta}`
                                  : career.lastSemesterCelebration.hypeDelta}{' '}
                                ({career.campusHype ?? 28}/100)
                              </p>
                            )}
                        </div>
                      </div>

                      {/* Newly Broken UFRO Historical Records Celebration */}
                      {brokenRecordsThisSem.length > 0 && (
                        <div
                          data-testid="leyendas-broken-records-banner"
                          className="rounded-2xl border border-amber-400/45 bg-gradient-to-r from-amber-500/[0.14] via-amber-400/[0.08] to-transparent p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                              <Crown className="w-4 h-4 shrink-0" />
                              <span>¡Nuevo Récord Histórico UFRO registrado!</span>
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setAlbumInitialTab('records');
                                setShowAlbumModal(true);
                              }}
                              className="text-[11px] text-amber-200 hover:text-white underline underline-offset-2 cursor-pointer"
                            >
                              Abrir Libro de Récords
                            </button>
                          </div>
                          <div className="space-y-1.5">
                            {brokenRecordsThisSem.map((br) => (
                              <p key={br.recordId} className="text-xs text-white/90 tabular-nums">
                                <strong className="text-white">{br.title}:</strong> nueva marca de{' '}
                                <span className="text-amber-300 font-semibold">
                                  {br.newValue} {br.unit}
                                </span>{' '}
                                (superó los {br.previousValue} de {br.previousHolder}).
                              </p>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Official Team of the Year (TOTY) Showcase Banner */}
                      {career.lastSemesterCelebration.totySelection && (
                        <LeyendasTotyAwardCard
                          selection={career.lastSemesterCelebration.totySelection}
                          playerName={career.playerName}
                          onOpenFullLineup={() => setShowTotyLineupModal(true)}
                        />
                      )}

                      {/* Newly Unlocked Gameplay Traits Callout */}
                      {career.lastSemesterCelebration.newlyUnlockedTraits &&
                        career.lastSemesterCelebration.newlyUnlockedTraits.length > 0 && (
                          <div className="rounded-2xl border border-amber-400/35 bg-amber-500/[0.08] p-4 space-y-2">
                            <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 shrink-0" />
                              <span>¡Nuevo rasgo de jugador desbloqueado!</span>
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {career.lastSemesterCelebration.newlyUnlockedTraits.map((traitId) => {
                                const meta = LEYENDAS_TRAIT_CATALOG[traitId];
                                if (!meta) return null;
                                return (
                                  <div
                                    key={traitId}
                                    className="rounded-xl bg-black/35 border border-amber-400/20 px-3 py-2"
                                  >
                                    <p className="text-xs font-semibold text-white">{meta.name}</p>
                                    <p className="text-[11px] text-amber-100/80 mt-0.5">
                                      {meta.effectSummary}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                      {/* Newly Completed Weekly Challenges Callout */}
                      {newlyCompletedChallenges.length > 0 && (
                        <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>¡Desafío semanal completado!</span>
                            </p>
                            <p className="text-xs text-white/80">
                              {newlyCompletedChallenges
                                .map((id) => ALL_WEEKLY_CHALLENGES.find((c) => c.id === id)?.title ?? id)
                                .join(' · ')}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAlbumModal(true)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/35 text-xs font-medium text-emerald-100 cursor-pointer"
                          >
                            Ver álbum
                          </button>
                        </div>
                      )}

                      {/* Visual S1 Group Table OR S2 Playoff Knockout Bracket */}
                      <LeyendasSeasonBoard
                        groupTable={career.lastSemesterCelebration.groupTable}
                        playoffBracket={career.lastSemesterCelebration.playoffBracket}
                      />

                      {(career.lastSemesterCelebration.trophiesWon.length > 0 ||
                        career.lastSemesterCelebration.awardsWon.some(
                          (a) =>
                            !career.lastSemesterCelebration?.totySelection ||
                            a.id !== career.lastSemesterCelebration.totySelection.awardRecord.id
                        )) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {career.lastSemesterCelebration.trophiesWon.map((t) => (
                            <div
                              key={t.id}
                              className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.08] p-4 flex items-center gap-3"
                            >
                              <LeyendasTrophyIcon title={t.title} kind="trophy" size="md" />
                              <div>
                                <p className="text-[11px] text-amber-300 font-medium">
                                  Nuevo título
                                </p>
                                <p className="text-sm font-medium text-white">{t.title}</p>
                              </div>
                            </div>
                          ))}
                          {career.lastSemesterCelebration.awardsWon
                            .filter(
                              (a) =>
                                !career.lastSemesterCelebration?.totySelection ||
                                a.id !== career.lastSemesterCelebration.totySelection.awardRecord.id
                            )
                            .map((a) => (
                              <div
                                key={a.id}
                                className="rounded-2xl border border-[#707ef9]/35 bg-[#707ef9]/[0.09] p-4 flex items-center gap-3"
                              >
                                <LeyendasTrophyIcon title={a.title} kind="award" size="md" />
                                <div>
                                  <p className="text-[11px] text-[#a5b0ff] font-medium">
                                    Premio individual
                                  </p>
                                  <p className="text-sm font-medium text-white">{a.title}</p>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}

                      <button
                        type="button"
                        id="btn-celebration-continue"
                        onClick={handleContinueAfterCelebration}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#707ef9] hover:bg-[#5e6df5] text-white text-sm font-medium transition-colors cursor-pointer"
                      >
                        <span>
                          {career.pendingPostgradOption
                            ? 'Revisar opción de postgrado'
                            : career.pendingLoanOffers.length > 0
                            ? 'Ver ofertas de préstamo S2'
                            : career.pendingReleaseNotice
                            ? 'Reunión con el DT'
                            : career.pendingTransferOffers.length > 0
                            ? 'Abrir mercado de pases'
                            : 'Avanzar al siguiente semestre'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* PHASE 5: LOAN CHOICE */}
                  {semPhase === 'LOAN' && (
                    <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 space-y-6 leyendas-card-deal">
                      <div className="border-b border-white/[0.08] pb-5 space-y-1.5">
                        <p className="text-xs text-[#a5b0ff]">
                          Ventana especial · Préstamo de playoffs
                        </p>
                        <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                          Clubes clasificados te buscan a préstamo
                        </h3>
                        <p className="text-sm text-white/60">
                          Puedes jugar el Semestre 2 a préstamo con un candidato al título y volver
                          a {career.team.name} al finalizar el año.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {career.pendingLoanOffers.map((club) => (
                          <div
                            key={club.id}
                            className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 space-y-4"
                          >
                            <div className="flex items-center gap-3">
                              <TeamCrest
                                escudo={club.escudo}
                                sigla={club.sigla}
                                nombre={club.name}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="text-base font-medium text-white truncate">
                                  {club.name}
                                </p>
                                <p className="text-xs text-white/50">
                                  {club.div} · OVR {club.ovr}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleLoanDecision(club)}
                              className="w-full py-2.5 rounded-full bg-[#707ef9] hover:bg-[#5e6df5] text-white text-xs font-medium transition-colors cursor-pointer"
                            >
                              Aceptar préstamo S2
                            </button>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleLoanDecision(null)}
                        className="px-5 py-2.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-xs font-medium text-white/80 cursor-pointer"
                      >
                        Quedarme entrenando en {career.team.name}
                      </button>
                    </div>
                  )}

                  {/* PHASE 5B: COACH NON-RENEWAL */}
                  {semPhase === 'RELEASED' && career.pendingReleaseNotice && (
                    <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 space-y-6 leyendas-card-deal">
                      <div className="rounded-2xl bg-rose-500/[0.08] border border-rose-400/35 p-6 space-y-3 leyendas-shake">
                        <div className="flex items-center gap-2 text-xs text-rose-300">
                          <AlertTriangle className="w-4 h-4" />
                          <span>Decisión del cuerpo técnico · {career.team.name}</span>
                        </div>
                        <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                          El DT no cuenta contigo para la próxima temporada
                        </h3>
                        <p className="text-sm text-white/80 italic">
                          {career.pendingReleaseNotice.coachQuote}
                        </p>
                        <p className="text-xs text-white/55 pt-1">
                          — <strong className="text-white">{career.pendingReleaseNotice.coachName}</strong>{' '}
                          · {career.pendingReleaseNotice.reason}
                        </p>
                      </div>

                      <div className="space-y-3">
                        <div className="border-b border-white/[0.08] pb-3">
                          <h4 className="text-xl font-medium text-white">
                            Agente libre · Elige tu nuevo club
                          </h4>
                          <p className="text-xs text-white/55 mt-0.5">
                            Firma con uno de estos equipos interesados para disputar la temporada{' '}
                            {career.year}.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-3">
                          {career.pendingTransferOffers.map((offer, idx) => (
                            <div
                              key={offer.id}
                              style={{ animationDelay: `${idx * 55}ms` }}
                              className="leyendas-card-deal rounded-2xl bg-[#111117] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <TeamCrest
                                  escudo={offer.club.escudo}
                                  sigla={offer.club.sigla}
                                  nombre={offer.club.name}
                                  size="md"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs text-[#a5b0ff]">
                                    {offer.tag} · {offer.club.div} · OVR {offer.club.ovr}
                                  </p>
                                  <h4 className="text-lg font-medium text-white truncate">
                                    {offer.club.name}
                                  </h4>
                                  <p className="text-xs text-white/55">{offer.pitch}</p>
                                  {offer.contractPromise && (
                                    <p className="text-[11px] text-emerald-300/90 mt-1">
                                      <strong>{offer.contractPromise.label}:</strong>{' '}
                                      {offer.contractPromise.conditionText} ({offer.contractPromise.rewardText})
                                    </p>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleTransferDecision(offer.club)}
                                className="px-4 py-2.5 rounded-full bg-[#707ef9] hover:bg-[#5e6df5] text-white text-xs font-medium shrink-0 cursor-pointer"
                              >
                                Firmar ({offer.rolePromise})
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* PHASE 6: TRANSFER MARKET */}
                  {semPhase === 'TRANSFER' && (
                    <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 space-y-6 leyendas-card-deal">
                      <div className="border-b border-white/[0.08] pb-5 space-y-1">
                        <p className="text-xs text-[#a5b0ff]">
                          Mercado de pases Intercarreras · Temporada {career.year}
                        </p>
                        <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                          Ofertas sobre la mesa
                        </h3>
                        <p className="text-sm text-white/60">
                          Puedes aceptar un traspaso o renovar lealtad con {career.team.name}.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-3">
                        {career.pendingTransferOffers.map((offer, idx) => (
                          <div
                            key={offer.id}
                            style={{ animationDelay: `${idx * 55}ms` }}
                            className="leyendas-card-deal rounded-2xl bg-[#111117] border border-white/[0.08] hover:border-[#707ef9]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <TeamCrest
                                escudo={offer.club.escudo}
                                sigla={offer.club.sigla}
                                nombre={offer.club.name}
                                size="md"
                              />
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-medium ${
                                    offer.tag === 'TRAICIÓN'
                                      ? 'text-rose-300'
                                      : offer.tag === 'SALTO DE DIVISIÓN'
                                      ? 'text-emerald-300'
                                      : 'text-[#a5b0ff]'
                                  }`}
                                >
                                  {offer.tag} · {offer.club.div} · OVR {offer.club.ovr}
                                </p>
                                <h4 className="text-lg font-medium text-white truncate">
                                  {offer.club.name}
                                </h4>
                                <p className="text-xs text-white/55">{offer.pitch}</p>
                                {offer.contractPromise && (
                                  <p className="text-[11px] text-emerald-300/90 mt-1">
                                    <strong>{offer.contractPromise.label}:</strong>{' '}
                                    {offer.contractPromise.conditionText} ({offer.contractPromise.rewardText})
                                  </p>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleTransferDecision(offer.club)}
                              className="px-4 py-2.5 rounded-full bg-[#707ef9] hover:bg-[#5e6df5] text-white text-xs font-medium shrink-0 cursor-pointer"
                            >
                              Fichar ({offer.rolePromise})
                            </button>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleTransferDecision(null)}
                        className="px-5 py-2.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-xs font-medium text-white/85 cursor-pointer"
                      >
                        Renovar en {career.team.name} (Lealtad al club)
                      </button>
                    </div>
                  )}

                  {/* PHASE 7: POSTGRAD EXTENSION */}
                  {semPhase === 'POSTGRAD' && career.pendingPostgradOption && (
                    <div className="rounded-3xl bg-[#0c0c10] border border-amber-400/35 p-6 sm:p-8 space-y-6 leyendas-card-deal">
                      <div className="space-y-2">
                        <p className="text-xs text-amber-300">Ceremonia de egreso UFRO</p>
                        <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                          {career.pendingPostgradOption === 'MAGISTER'
                            ? '¡Clasificaste a Magíster UFRO (+2 años)!'
                            : '¡Beca de Doctorado UFRO disponible (+3 años)!'}
                        </h3>
                        <p className="text-sm text-white/65 leading-relaxed">
                          Tu rendimiento académico y deportivo te permite extender tu carrera
                          universitaria para seguir persiguiendo títulos y acercarte al límite de OVR.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => handlePostgradDecision(true)}
                          className="px-5 py-3.5 rounded-full bg-[#707ef9] hover:bg-[#5e6df5] text-white text-sm font-medium cursor-pointer"
                        >
                          Continuar con {career.pendingPostgradOption}
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePostgradDecision(false)}
                          className="px-5 py-3.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-white text-sm font-medium cursor-pointer"
                        >
                          Retirarme y ver legado final
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Sidebar: Live Stats + Timeline (4 cols) */}
                <div className="lg:col-span-4 space-y-6">
                  <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-5 sm:p-6 space-y-4">
                    <h4 className="text-base font-medium text-white border-b border-white/[0.08] pb-3">
                      Estadísticas de carrera
                    </h4>
                    <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                      <div className="rounded-2xl bg-[#111117] border border-white/[0.06] p-3">
                        <p className="text-[11px] text-white/45">PJ</p>
                        <p className="text-2xl font-semibold text-white mt-0.5">{career.stats.m}</p>
                      </div>
                      {career.sportKey === 'futbol' ? (
                        <>
                          <div className="rounded-2xl bg-[#111117] border border-white/[0.06] p-3">
                            <p className="text-[11px] text-white/45">Goles</p>
                            <p className="text-2xl font-semibold text-[#c8ceff] mt-0.5">
                              {career.stats.g}
                            </p>
                          </div>
                          <div className="rounded-2xl bg-[#111117] border border-white/[0.06] p-3">
                            <p className="text-[11px] text-white/45">Asist.</p>
                            <p className="text-2xl font-semibold text-white mt-0.5">
                              {career.stats.a}
                            </p>
                          </div>
                        </>
                      ) : career.sportKey === 'basquet' ? (
                        <>
                          <div className="rounded-2xl bg-[#111117] border border-white/[0.06] p-3">
                            <p className="text-[11px] text-white/45">Pts</p>
                            <p className="text-2xl font-semibold text-[#c8ceff] mt-0.5">
                              {career.stats.pts}
                            </p>
                          </div>
                          <div className="rounded-2xl bg-[#111117] border border-white/[0.06] p-3">
                            <p className="text-[11px] text-white/45">Reb/Ast</p>
                            <p className="text-lg font-semibold text-white mt-1">
                              {career.stats.reb}/{career.stats.ast}
                            </p>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="rounded-2xl bg-[#111117] border border-white/[0.06] p-3">
                            <p className="text-[11px] text-white/45">Pts</p>
                            <p className="text-2xl font-semibold text-[#c8ceff] mt-0.5">
                              {career.stats.pts}
                            </p>
                          </div>
                          <div className="rounded-2xl bg-[#111117] border border-white/[0.06] p-3">
                            <p className="text-[11px] text-white/45">Blq/Ace</p>
                            <p className="text-lg font-semibold text-white mt-1">
                              {career.stats.blk}/{career.stats.ace}
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Socios en cancha (Real Registered Teammates) */}
                  {realTeammates.length > 0 && (
                    <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-5 sm:p-6 space-y-3.5">
                      <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                        <h4 className="text-base font-medium text-white flex items-center gap-2">
                          <Users className="w-4 h-4 text-[#a5b0ff]" />
                          <span>Socios en cancha</span>
                        </h4>
                        <span className="text-[11px] text-white/45">{career.team.sigla}</span>
                      </div>
                      <div className="space-y-2">
                        {realTeammates.map((mate) => (
                          <div
                            key={mate.name}
                            className="flex items-center justify-between gap-2 rounded-xl bg-[#111117] border border-white/[0.06] px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-white truncate">
                                {mate.dorsal ? `#${mate.dorsal} ` : ''}
                                {mate.name}
                              </p>
                              <p className="text-[11px] text-white/45 truncate">{mate.posicion}</p>
                            </div>
                            <span
                              className={`text-[10px] font-mono uppercase tracking-wider shrink-0 ${
                                mate.isRealPlayer ? 'text-emerald-300' : 'text-white/40'
                              }`}
                            >
                              {mate.isRealPlayer ? 'Plantel UFRO' : 'Compañero'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bitácora Cronológica */}
                  <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-5 sm:p-6 space-y-4">
                    <h4 className="text-base font-medium text-white border-b border-white/[0.08] pb-3">
                      Bitácora de carrera
                    </h4>
                    <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                      {career.timeline.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-white/[0.06] bg-[#111117] p-3.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className={
                                item.tone === 'gold'
                                  ? 'text-amber-300 font-medium'
                                  : item.tone === 'danger'
                                  ? 'text-rose-300 font-medium'
                                  : 'text-[#a5b0ff] font-medium'
                              }
                            >
                              {item.badge}
                            </span>
                            <span className="text-white/40 tabular-nums">
                              {item.year} · S{item.semester}
                            </span>
                          </div>
                          <p className="font-medium text-white">{item.title}</p>
                          <p className="text-white/55 leading-snug">{item.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TOP GLOBAL SEMANAL ==================== */}
        <LeyendasWeeklyRankingSection
          weekLabel={weekInfo.label}
          dateRangeLabel={weekInfo.dateRangeLabel}
          countdownLabel={formatWeeklyCountdown(weekInfo.msRemaining)}
          rankingScope={rankingScope}
          onChangeScope={setRankingScope}
          rankingTab={rankingTab}
          weeklyRanking={weeklyRanking}
          previousPodiums={previousPodiums}
          weeklyChampionUids={weeklyChampionUids}
          allEntriesForPodium={state.leyendasLeaderboard}
          inspectedEntry={inspectedEntry}
          onSelectTab={setRankingTab}
          onInspectEntry={setInspectedEntry}
        />
      </div>

      {/* Poster PNG Modal */}
      {showPoster && career && (
        <LeyendasPosterModal career={career} onClose={() => setShowPoster(false)} />
      )}

      {/* Official Gala TOTY Full Formation Modal */}
      {showTotyLineupModal && career?.lastSemesterCelebration?.totySelection && (
        <LeyendasTotyLineupModal
          selection={career.lastSemesterCelebration.totySelection}
          lineup={totyFullLineup}
          playerName={career.playerName}
          onClose={() => setShowTotyLineupModal(false)}
        />
      )}

      {/* Weekly Challenges, Account Achievement Album & UFRO Records Book Modal */}
      {showAlbumModal && (
        <LeyendasAlbumPanel
          album={userAlbum}
          weekKey={weekInfo.weekKey}
          weekRangeLabel={weekInfo.label}
          activeCareerCompletedIds={activeCareerCompletedChallenges}
          recordsBook={recordsBook}
          initialTab={albumInitialTab}
          mode="modal"
          onClose={() => setShowAlbumModal(false)}
        />
      )}

      {/* Generational Rival Interactive Dossier Modal */}
      {showRivalModal && career?.rival && (
        <LeyendasRivalDossier
          rival={career.rival}
          playerName={career.playerName}
          playerOvr={career.ovr}
          sportKey={career.sportKey}
          mode="modal"
          onClose={() => setShowRivalModal(false)}
        />
      )}
    </div>
  );
}
