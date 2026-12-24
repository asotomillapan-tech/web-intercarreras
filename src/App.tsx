import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Archive, ArrowLeft, BellRing, Trophy, X } from 'lucide-react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import type { PanelSubTab } from './components/AdminRefereeView';
import type { StandingsSubTab } from './components/StandingsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { InitialLoadSkeleton } from './components/InitialLoadSkeleton';
import { PageTransition } from './components/MotionPrimitives';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SectionLoadingFallback } from './components/SectionLoadingFallback';
import { isAdminOrModerator } from './domain/rbacEngine';
import {
  computeUpcomingReminderItems,
  loadReminderPreferences,
  saveReminderPreferences,
  type ReminderPreferences,
  type ScheduledReminderItem,
} from './domain/remindersEngine';
import {
  filterTournamentStateForSeason,
  getAvailableSeasons,
  resolveRecordSeason,
} from './domain/seasonArchiveEngine';
import { shouldShowPublicReadNotice } from './domain/syncHealthEngine';
import { isVotingSectionEnabled } from './domain/votingConfig';
import { useSheetsAutoSync } from './hooks/useSheetsAutoSync';
import { useTotySync } from './hooks/useTotySync';
import { useTournamentAuth } from './hooks/useTournamentAuth';
import {
  buildInitialBootSnapshot,
  useTournamentCoreData,
} from './hooks/useTournamentCoreData';
import { useTournamentMutations } from './hooks/useTournamentMutations';
import { useTournamentRouting } from './hooks/useTournamentRouting';
import type { DisciplineId, Player, TournamentState, UserRole } from './types/tournament';

// Code-split every secondary view & modal so the landing page ships only essential JS
const StandingsView = lazy(() =>
  import('./components/StandingsView').then((m) => ({ default: m.StandingsView }))
);
const TeamsView = lazy(() =>
  import('./components/TeamsView').then((m) => ({ default: m.TeamsView }))
);
const PlayersView = lazy(() =>
  import('./components/PlayersView').then((m) => ({ default: m.PlayersView }))
);
const VotationsView = lazy(() =>
  import('./components/VotationsView').then((m) => ({ default: m.VotationsView }))
);
const MinigamesView = lazy(() =>
  import('./components/MinigamesView').then((m) => ({ default: m.MinigamesView }))
);
const GalleryView = lazy(() =>
  import('./components/GalleryView').then((m) => ({ default: m.GalleryView }))
);
const RegistrationView = lazy(() =>
  import('./components/RegistrationView').then((m) => ({ default: m.RegistrationView }))
);
const TransfersView = lazy(() =>
  import('./components/TransfersView').then((m) => ({ default: m.TransfersView }))
);
const PublicTransfersView = lazy(() =>
  import('./components/PublicTransfersView').then((m) => ({ default: m.PublicTransfersView }))
);
const AccountView = lazy(() =>
  import('./components/AccountView').then((m) => ({ default: m.AccountView }))
);
const AdminRefereeView = lazy(() =>
  import('./components/AdminRefereeView').then((m) => ({ default: m.AdminRefereeView }))
);
const TotyRevealView = lazy(() =>
  import('./components/TotyRevealView').then((m) => ({ default: m.TotyRevealView }))
);
const PrivacyPolicyView = lazy(() =>
  import('./components/PrivacyPolicyView').then((m) => ({ default: m.PrivacyPolicyView }))
);
const BasesView = lazy(() =>
  import('./components/BasesView').then((m) => ({ default: m.BasesView }))
);
const DelegatePortalView = lazy(() =>
  import('./components/DelegatePortalView').then((m) => ({ default: m.DelegatePortalView }))
);
const KioskDisplayView = lazy(() =>
  import('./components/KioskDisplayView').then((m) => ({ default: m.KioskDisplayView }))
);
const NewsArticleModal = lazy(() =>
  import('./components/NewsArticleModal').then((m) => ({ default: m.NewsArticleModal }))
);
const TeamProfileModal = lazy(() =>
  import('./components/TeamProfileModal').then((m) => ({ default: m.TeamProfileModal }))
);
const MatchMvpModal = lazy(() =>
  import('./components/MatchMvpModal').then((m) => ({ default: m.MatchMvpModal }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const RemindersCenterModal = lazy(() =>
  import('./components/RemindersCenterModal').then((m) => ({ default: m.RemindersCenterModal }))
);
const FreeAgentsView = lazy(() =>
  import('./components/FreeAgentsView').then((m) => ({ default: m.FreeAgentsView }))
);
const MatchGraphicsStudioModal = lazy(() =>
  import('./components/MatchGraphicsStudioModal').then((m) => ({
    default: m.MatchGraphicsStudioModal,
  }))
);

function readSeasonQueryParam(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('temporada')?.trim() ?? '';
  return /^20\d{2}$/.test(raw) ? raw : null;
}

function AppContent() {
  const [initialBoot] = useState(buildInitialBootSnapshot);
  const [state, setState] = useState<TournamentState>(() => initialBoot.state);
  const [selectedDiscipline, setSelectedDiscipline] = useState<DisciplineId>('f7-h-1');
  const [panelInitialSubTab, setPanelInitialSubTab] = useState<PanelSubTab>('arbitro');
  const [standingsInitialTab, setStandingsInitialTab] = useState<StandingsSubTab>('grupos');
  const [focusedMatchId, setFocusedMatchId] = useState<string | null>(null);
  const initialUrlSeasonRef = useRef<string | null>(readSeasonQueryParam());
  const [viewingSeason, setViewingSeason] = useState<string>(
    () => initialUrlSeasonRef.current || initialBoot.state.temporada || '2026'
  );
  const [remindersModalOpen, setRemindersModalOpen] = useState(false);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(() =>
    loadReminderPreferences()
  );
  const [activeReminderToast, setActiveReminderToast] = useState<ScheduledReminderItem | null>(
    null
  );
  const [isPlayingMinigame, setIsPlayingMinigame] = useState(false);

  const stateRef = useRef(state);
  const currentUserRoleRef = useRef<UserRole | null>(null);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (initialUrlSeasonRef.current) return;
    setViewingSeason(state.temporada || '2026');
  }, [state.temporada]);

  const handleSelectSeason = useCallback(
    (nextSeason: string) => {
      initialUrlSeasonRef.current = null;
      setViewingSeason(nextSeason);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (nextSeason === stateRef.current.temporada) {
          url.searchParams.delete('temporada');
        } else {
          url.searchParams.set('temporada', nextSeason);
        }
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    },
    []
  );

  const [graphicsStudioState, setGraphicsStudioState] = useState<{
    open: boolean;
    matchId: string | null;
    teamId: string | null;
  }>({ open: false, matchId: null, teamId: null });

  const handleOpenGraphicsStudio = useCallback(
    (match?: { id: string } | null, teamId?: string) => {
      setGraphicsStudioState({
        open: true,
        matchId: match?.id ?? null,
        teamId: teamId ?? null,
      });
    },
    []
  );

  const handleUpdateReminderPrefs = useCallback((next: ReminderPreferences) => {
    setReminderPrefs(next);
    saveReminderPreferences(next);
  }, []);

  const availableSeasons = useMemo(() => getAvailableSeasons(state), [state]);
  const displayState = useMemo(
    () => filterTournamentStateForSeason(state, viewingSeason),
    [state, viewingSeason]
  );
  const activeSeasonState = useMemo(
    () => filterTournamentStateForSeason(state, state.temporada),
    [state]
  );
  const isViewingArchive = viewingSeason !== state.temporada;
  const availableArchiveSeason = useMemo(() => {
    if (viewingSeason !== state.temporada) return null;
    return availableSeasons.find((season) => season !== state.temporada) ?? null;
  }, [availableSeasons, viewingSeason, state.temporada]);

  // 1. Direct URL Routing & Deep-Links (/equipos/:id, /partidos/:id, /noticias/:id)
  const {
    activeSection,
    setActiveSection,
    inspectedPlayer,
    setInspectedPlayer,
    inspectedTeamId,
    inspectedTeam,
    openTeamModal,
    activeModalMatch,
    openMatchModal,
    activeNewsArticleId,
    activeNewsArticle,
    openNewsArticle,
    syncBrowserUrlForSection,
    handleNavigate,
  } = useTournamentRouting(state);

  // 2. Core Data Boot, Offline Cache & Section Lazy Loaders
  const {
    editorialPhotos,
    cloudError,
    setCloudError,
    clearCloudError,
    syncHealth,
    dismissedPublicNoticeKind,
    setDismissedPublicNoticeKind,
    initialSyncPhase,
    initialSyncErrorDetail,
    realtimeRetryNonce,
    adminFullPlayersLoadedRef,
    markPlayersStreamHealthy,
    reportCloudError,
    handleRetryInitialSync,
    handleLoadTeamPlayers,
    handleSearchPlayers,
  } = useTournamentCoreData({
    initialBoot,
    state,
    setState,
    stateRef,
    currentUserRoleRef,
    activeSection,
    selectedDiscipline,
    activeNewsArticleId,
  });

  // 3. Google Auth, Profile Hydration & Role Management
  const beforeSignOutRef = useRef<() => Promise<void>>(async () => undefined);
  const handleBeforeSignOut = useCallback(() => beforeSignOutRef.current(), []);

  const {
    currentUserUid,
    currentUser,
    authModalOpen,
    setAuthModalOpen,
    googleAuthLoading,
    googleAuthError,
    handleGoogleSignIn,
    handleSignOut,
    handleRefreshUsers,
    handleToggleFavoriteTeam,
    handleToggleNotifications,
    handleUpdateUserProfile,
    handleApplyLinkedUserUpdate,
    handleAdminChangeUserRole,
    handleAdminDeleteUser,
    handleAdminBulkDeleteUsers,
  } = useTournamentAuth({
    state,
    setState,
    stateRef,
    currentUserRoleRef,
    reportCloudError,
    clearCloudError,
    handleLoadTeamPlayers,
    onBeforeSignOut: handleBeforeSignOut,
  });

  const requireAuth = useCallback(() => setAuthModalOpen(true), [setAuthModalOpen]);

  // 4. TOTY Sync, Batched Ballot Queue, Countdown Deadline & Migration
  const {
    totyLastSyncAt,
    totyRealtimeActive,
    pendingTotyDisciplines,
    publicTotyRevealLineups,
    publicTotyRevealLoading,
    pendingTotyQueueRef,
    flushPendingTotyBallots,
    handleSubmitTotyBallot,
    handleSaveTotyConfig,
    handleResetTotyConfig,
    handleSaveTotyDeadline,
    handleSaveTotyRevealAt,
    handleSaveTotyRevealConfig,
    handleUploadTotyPlayerCard,
    handleDeleteTotyPlayerCard,
    handleMigrateTotyFromFirestore,
    handleImportLocalTotyBackup,
  } = useTotySync({
    initialBallots: initialBoot.state.totyBallots,
    initialCachedAtIso: initialBoot.totyCachedAtIso,
    activeSection,
    selectedDiscipline,
    totyRevealIsPublic: Boolean(state.totyRevealConfig?.isPublic),
    currentUser,
    currentUserUid,
    realtimeRetryNonce,
    stateRef,
    adminFullPlayersLoadedRef,
    setState,
    onRequireAuth: requireAuth,
    onPlayersStreamHealthy: markPlayersStreamHealthy,
    reportCloudError,
  });

  // 5. Bidirectional Master Google Sheets Sync
  const {
    autoSyncSessionApproved,
    setAutoSyncSessionApproved,
    pendingSyncKeys,
    deletedTombstones,
    setDeletedTombstones,
    autoSyncState,
    queueMasterSyncForDiscipline,
    handleClearDeletedTombstones,
    handleApplySheetImports,
    handleSaveMasterSheets,
    handleClearPendingSyncKeys,
    handleMarkSynced,
  } = useSheetsAutoSync({
    state,
    setState,
    stateRef,
    currentUser,
    reportCloudError,
  });

  beforeSignOutRef.current = async () => {
    if (pendingTotyQueueRef.current.length > 0) {
      await flushPendingTotyBallots();
    }
    setAutoSyncSessionApproved(false);
  };

  // 6. Tournament Domain Mutations
  const {
    handleVoteMvp,
    handleSaveAwardNominees,
    handleVoteChampionshipMvp,
    handleVotePositionAward,
    handleSaveLeyendasEntry,
    handleUpdatePlayer,
    handleAddPlayerToTeam,
    handleDeletePlayer,
    handleAdminAddTeam,
    handleUpdateTeam,
    handleBulkUpdateTeams,
    handleAdminDeleteTeam,
    handleAddPhoto,
    handleDeletePhoto,
    handleAddNews,
    handleUpdateNews,
    handleDeleteNews,
    handleSaveDriveRootFolder,
    handleUpdateMatch,
    handleAdminAddMatch,
    handleRegisterTeam,
    handleCreateTransferRequest,
    handleApproveTransferRequest,
    handleRejectTransferRequest,
    handleUpdateConfig,
    handleSaveHomeFeatured,
    handleSaveHomeBlocks,
    handleSaveVotingSections,
    handleSaveSeasonLaunchSettings,
    handleSaveOvrConfig,
  } = useTournamentMutations({
    state,
    setState,
    stateRef,
    currentUser,
    inspectedTeamId,
    activeNewsArticleId,
    onCloseInspectedTeam: () => openTeamModal(null),
    onSyncOpenNewsArticle: openNewsArticle,
    onRequireAuth: requireAuth,
    setDeletedTombstones,
    queueMasterSyncForDiscipline,
    reportCloudError,
  });

  // 7. Cross-section Panel & Player Deep Navigation Shortcuts
  const openPanelSubTab = useCallback(
    (subTab: PanelSubTab, matchId?: string) => {
      if (matchId !== undefined) setFocusedMatchId(matchId);
      setPanelInitialSubTab(subTab);
      setActiveSection('panel');
      syncBrowserUrlForSection('panel');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setActiveSection, syncBrowserUrlForSection]
  );

  const handleInspectPlayerFromHome = useCallback(
    (player: Player) => {
      openTeamModal(null);
      setInspectedPlayer(player);
      setActiveSection('jugadores');
      syncBrowserUrlForSection('jugadores');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [openTeamModal, setActiveSection, setInspectedPlayer, syncBrowserUrlForSection]
  );

  const handleOpenMatchInReferee = useCallback(
    (matchId: string) => {
      openMatchModal(null);
      openPanelSubTab('arbitro', matchId);
    },
    [openMatchModal, openPanelSubTab]
  );

  const handleAdminEditMatch = useCallback(
    (matchId: string) => {
      openTeamModal(null);
      openPanelSubTab('partidos', matchId);
    },
    [openPanelSubTab, openTeamModal]
  );

  // Foreground PWA reminder watcher (checks every 60s when enabled & tab visible)
  useEffect(() => {
    if (!reminderPrefs.enabled) return;
    const runCheck = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const favIds = Array.from(
        new Set([
          ...reminderPrefs.localFavoriteTeamIds,
          ...(currentUser?.favoriteTeamIds ?? []),
        ])
      );
      const dueItems = computeUpcomingReminderItems({
        state: activeSeasonState,
        favoriteTeamIds: favIds,
        minutesBefore: reminderPrefs.minutesBefore,
        notifyRegistrationWindows: reminderPrefs.notifyRegistrationWindows,
      }).filter((item) => item.isDueNow && !reminderPrefs.notifiedKeys.includes(item.key));

      if (dueItems.length === 0) return;
      const first = dueItems[0];
      setActiveReminderToast(first);

      const nextPrefs: ReminderPreferences = {
        ...reminderPrefs,
        notifiedKeys: [...reminderPrefs.notifiedKeys, first.key].slice(-100),
      };
      setReminderPrefs(nextPrefs);
      saveReminderPreferences(nextPrefs);

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(first.title, {
            body: first.detail,
            icon: '/pwa-192x192.png',
          });
        } catch {
          // Fallback already shown via in-app toast
        }
      }
    };

    runCheck();
    const timer = window.setInterval(runCheck, 60_000);
    return () => window.clearInterval(timer);
  }, [reminderPrefs, activeSeasonState, currentUser?.favoriteTeamIds]);

  const handleOpenPalmares = useCallback(() => {
    setStandingsInitialTab('palmares');
    handleNavigate('posiciones');
  }, [handleNavigate]);

  useEffect(() => {
    if (activeSection !== 'minijuegos' && isPlayingMinigame) {
      setIsPlayingMinigame(false);
    }
  }, [activeSection, isPlayingMinigame]);

  const isFullscreenView =
    activeSection === 'toty' ||
    activeSection === 'kiosco' ||
    (activeSection === 'minijuegos' && isPlayingMinigame);
  const showArchiveBanner =
    !isFullscreenView &&
    isViewingArchive &&
    activeSection !== 'panel' &&
    activeSection !== 'bases' &&
    activeSection !== 'minijuegos' &&
    activeSection !== 'privacidad';

  return (
    <div className="min-h-screen flex flex-col bg-[#050507] text-zinc-100">
      {!isFullscreenView && (
        <Navbar
          activeSection={activeSection}
          currentUser={currentUser}
          state={displayState}
          viewingSeason={viewingSeason}
          activeSeason={state.temporada}
          availableSeasons={availableSeasons}
          onSelectSeason={handleSelectSeason}
          onNavigate={(sec) => {
            if (sec === 'posiciones') setStandingsInitialTab('grupos');
            handleNavigate(sec);
          }}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenMatchModal={(match) => openMatchModal(match.id)}
          onInspectTeam={(teamId) => openTeamModal(teamId)}
          onInspectPlayer={handleInspectPlayerFromHome}
          onOpenReminders={() => setRemindersModalOpen(true)}
          remindersEnabled={reminderPrefs.enabled}
        />
      )}

      {showArchiveBanner && (
        <div
          role="status"
          className="bg-[#0d0e1a] border-b border-[#707ef9]/35 text-zinc-100 px-4 py-2.5 text-xs"
        >
          <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Archive className="w-4 h-4 text-[#a5b0ff] shrink-0" />
              <span className="font-medium text-white tabular-nums">
                Archivo Histórico · Temporada {viewingSeason}
              </span>
              <span className="hidden sm:inline text-zinc-400">
                Estás consultando los datos históricos de la temporada {viewingSeason} en modo lectura.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenPalmares}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-zinc-200 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-300" />
                <span>Ver Palmarés</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectSeason(state.temporada)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-[#050507] hover:bg-zinc-200 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver a Temporada {state.temporada}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!isFullscreenView &&
        !(activeSection === 'panel' && isAdminOrModerator(currentUser)) &&
        !(activeSection !== 'privacidad' && activeSection !== 'bases' && initialSyncPhase === 'error') &&
        shouldShowPublicReadNotice({
          summary: syncHealth,
          dismissedKind: dismissedPublicNoticeKind,
        }) && (
          <div
            data-testid="public-read-notice"
            role="status"
            className="bg-[#12100b]/95 border-b border-amber-400/25 text-amber-100/95 px-4 py-2.5 text-xs backdrop-blur-md"
          >
            <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-3">
              <span className="flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
                <span>{syncHealth.publicNoticeMessage}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  if (syncHealth.incident) {
                    setDismissedPublicNoticeKind(syncHealth.incident.kind);
                  }
                }}
                aria-label="Cerrar aviso de lectura"
                className="p-1 text-amber-200/75 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

      {cloudError && (
        <div
          role="alert"
          className="bg-red-950/60 border-b border-red-500/30 text-red-200 px-4 py-2.5 text-xs backdrop-blur-md"
        >
          <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{cloudError}</span>
            </span>
            <button
              type="button"
              onClick={() => setCloudError(null)}
              aria-label="Cerrar alerta"
              className="p-1 text-red-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeSection !== 'privacidad' && activeSection !== 'bases' && initialSyncPhase !== 'ready' ? (
          <InitialLoadSkeleton
            phase={initialSyncPhase}
            errorDetail={initialSyncErrorDetail}
            isQuotaOrReadIssue={syncHealth.hasReadIssues}
            isAdmin={isAdminOrModerator(currentUser)}
            onRetry={handleRetryInitialSync}
          />
        ) : (
          <Suspense fallback={<SectionLoadingFallback />}>
            <AnimatePresence mode="wait">
              <PageTransition key={activeSection}>
                {activeSection === 'inicio' && (
                  <HomeView
                    state={displayState}
                    allMatches={state.matches}
                    allTeams={state.teams}
                    currentUser={currentUser}
                    selectedDiscipline={selectedDiscipline}
                    editorialPhotos={editorialPhotos}
                    availableArchiveSeason={availableArchiveSeason}
                    onSelectArchiveSeason={handleSelectSeason}
                    onOpenReminders={() => setRemindersModalOpen(true)}
                    onOpenPalmares={handleOpenPalmares}
                    onSelectDiscipline={setSelectedDiscipline}
                    onNavigate={handleNavigate}
                    onInspectPlayer={handleInspectPlayerFromHome}
                    onInspectTeam={(teamId) => openTeamModal(teamId)}
                    onOpenMatchModal={(match) => openMatchModal(match.id)}
                    onOpenMatchInReferee={handleOpenMatchInReferee}
                    onOpenNewsArticle={openNewsArticle}
                    onOpenNewsManager={() => openPanelSubTab('noticias')}
                    onOpenFeaturedManager={() => openPanelSubTab('portada')}
                    onToggleFavoriteTeam={handleToggleFavoriteTeam}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeSection === 'posiciones' && (
                  <StandingsView
                    state={displayState}
                    fullState={state}
                    availableSeasons={availableSeasons}
                    viewingSeason={viewingSeason}
                    activeSeason={state.temporada}
                    onSelectSeason={handleSelectSeason}
                    initialSubTab={standingsInitialTab}
                    currentUser={currentUser}
                    selectedDiscipline={selectedDiscipline}
                    onSelectDiscipline={setSelectedDiscipline}
                    onInspectTeam={(teamId) => openTeamModal(teamId)}
                    onOpenMatchModal={(match) => openMatchModal(match.id)}
                    onToggleFavoriteTeam={handleToggleFavoriteTeam}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeSection === 'equipos' && (
                  <TeamsView
                    state={displayState}
                    selectedDiscipline={selectedDiscipline}
                    currentUser={currentUser}
                    onSelectDiscipline={setSelectedDiscipline}
                    onOpenTeamProfile={(team) => openTeamModal(team.id)}
                    onToggleFavoriteTeam={handleToggleFavoriteTeam}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeSection === 'jugadores' && (
                  <PlayersView
                    state={displayState}
                    currentUser={currentUser}
                    selectedPlayer={inspectedPlayer}
                    onSelectPlayer={setInspectedPlayer}
                    onInspectTeam={(teamId) => openTeamModal(teamId)}
                    onUpdatePlayer={handleUpdatePlayer}
                    onLoadTeamPlayers={handleLoadTeamPlayers}
                    onSearchPlayers={handleSearchPlayers}
                  />
                )}

                {activeSection === 'votaciones' && (
                  <VotationsView
                    state={displayState}
                    selectedDiscipline={selectedDiscipline}
                    currentUser={currentUser}
                    onSelectDiscipline={setSelectedDiscipline}
                    onOpenAuth={() => setAuthModalOpen(true)}
                    onOpenMatchMvp={(match) => openMatchModal(match.id)}
                    onVoteChampionshipMvp={handleVoteChampionshipMvp}
                    onVotePositionAward={handleVotePositionAward}
                    onSubmitTotyBallot={handleSubmitTotyBallot}
                    pendingTotyDisciplines={pendingTotyDisciplines}
                    onFlushTotyBatch={flushPendingTotyBallots}
                    onLoadTeamPlayers={handleLoadTeamPlayers}
                    onSearchPlayers={handleSearchPlayers}
                  />
                )}

                {activeSection === 'minijuegos' && (
                  <MinigamesView
                    state={state}
                    currentUser={currentUser}
                    onOpenAuth={() => setAuthModalOpen(true)}
                    onSaveLeyendasEntry={handleSaveLeyendasEntry}
                    onPlayingChange={setIsPlayingMinigame}
                  />
                )}

                {activeSection === 'galeria' && (
                  <GalleryView
                    state={displayState}
                    currentUser={currentUser}
                    onAddPhoto={handleAddPhoto}
                    onDeletePhoto={handleDeletePhoto}
                    onSaveDriveRootFolder={handleSaveDriveRootFolder}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeSection === 'bases' && (
                  <BasesView
                    activeSeason={state.temporada}
                    availableSeasons={availableSeasons}
                    currentUser={currentUser}
                    matches={displayState.matches}
                    teams={displayState.teams}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeSection === 'inscripciones' && (
                  <RegistrationView
                    state={displayState}
                    currentUser={currentUser}
                    onRegisterTeam={handleRegisterTeam}
                    onUpdateTeam={handleUpdateTeam}
                    onUpdatePlayer={handleUpdatePlayer}
                    onAddPlayerToTeam={handleAddPlayerToTeam}
                    onOpenSheetsSync={() => openPanelSubTab('sheets')}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeSection === 'transferencias' && (
                  <TransfersView
                    state={displayState}
                    currentUser={currentUser}
                    onCreateTransferRequest={handleCreateTransferRequest}
                    onApproveTransferRequest={handleApproveTransferRequest}
                    onRejectTransferRequest={handleRejectTransferRequest}
                    onNavigate={handleNavigate}
                    onOpenAuth={() => setAuthModalOpen(true)}
                    onLoadTeamPlayers={handleLoadTeamPlayers}
                  />
                )}

                {activeSection === 'transferencias-publicas' && (
                  <PublicTransfersView
                    state={displayState}
                    currentUser={currentUser}
                    onInspectTeam={(teamId) => openTeamModal(teamId)}
                    onNavigate={handleNavigate}
                  />
                )}

                {activeSection === 'delegado' && (
                  <DelegatePortalView
                    state={activeSeasonState}
                    currentUser={currentUser}
                    onOpenAuth={() => setAuthModalOpen(true)}
                    onNavigate={handleNavigate}
                    onOpenMatchModal={(match) => openMatchModal(match.id)}
                    onOpenGraphicsStudio={(match, teamId) => handleOpenGraphicsStudio(match, teamId)}
                    onUpdateMatch={handleUpdateMatch}
                    onLoadTeamPlayers={handleLoadTeamPlayers}
                  />
                )}

                {activeSection === 'bolsa' && (
                  <FreeAgentsView
                    state={activeSeasonState}
                    currentUser={currentUser}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeSection === 'kiosco' && (
                  <KioskDisplayView
                    state={displayState}
                    onExit={() => handleNavigate('inicio')}
                  />
                )}

                {activeSection === 'cuenta' && (
                  <AccountView
                    state={displayState}
                    currentUser={currentUser}
                    onOpenAuth={() => setAuthModalOpen(true)}
                    onToggleFavoriteTeam={handleToggleFavoriteTeam}
                    onToggleNotifications={handleToggleNotifications}
                    onUpdateUserProfile={handleUpdateUserProfile}
                    onUpdatePlayerProfile={handleUpdatePlayer}
                    onLinkedUserUpdated={handleApplyLinkedUserUpdate}
                    onInspectTeam={(teamId) => openTeamModal(teamId)}
                    onOpenMatchModal={(match) => openMatchModal(match.id)}
                    onNavigate={handleNavigate}
                  />
                )}

                {activeSection === 'panel' && (
                  <AdminRefereeView
                    state={activeSeasonState}
                    currentUser={currentUser}
                    editorialPhotos={editorialPhotos}
                    initialSubTab={panelInitialSubTab}
                    focusedMatchId={focusedMatchId}
                    pendingSyncKeys={pendingSyncKeys}
                    deletedIds={deletedTombstones}
                    autoSyncSessionApproved={autoSyncSessionApproved}
                    autoSyncState={autoSyncState}
                    onUpdateMatch={handleUpdateMatch}
                    onAddMatch={handleAdminAddMatch}
                    onAddTeam={handleAdminAddTeam}
                    onUpdateTeam={handleUpdateTeam}
                    onDeleteTeam={handleAdminDeleteTeam}
                    onBulkUpdateTeams={handleBulkUpdateTeams}
                    onAddPlayer={handleAddPlayerToTeam}
                    onUpdatePlayer={handleUpdatePlayer}
                    onDeletePlayer={handleDeletePlayer}
                    onAddNews={handleAddNews}
                    onUpdateNews={handleUpdateNews}
                    onDeleteNews={handleDeleteNews}
                    onAddPhoto={handleAddPhoto}
                    onDeletePhoto={handleDeletePhoto}
                    onSaveDriveRootFolder={handleSaveDriveRootFolder}
                    onUpdateConfig={handleUpdateConfig}
                    onSaveMasterSheets={handleSaveMasterSheets}
                    onApproveAutoSyncSession={setAutoSyncSessionApproved}
                    onClearPendingSyncKeys={handleClearPendingSyncKeys}
                    onClearDeletedTombstones={handleClearDeletedTombstones}
                    onApplySheetImports={handleApplySheetImports}
                    onMarkSynced={handleMarkSynced}
                    onAdminChangeUserRole={handleAdminChangeUserRole}
                    onAdminDeleteUser={handleAdminDeleteUser}
                    onAdminBulkDeleteUsers={handleAdminBulkDeleteUsers}
                    onSaveAwardNominees={handleSaveAwardNominees}
                    onSaveVotingSections={handleSaveVotingSections}
                    totyLastSyncAt={totyLastSyncAt}
                    totyRealtimeActive={totyRealtimeActive}
                    onSaveTotyConfig={handleSaveTotyConfig}
                    onResetTotyConfig={handleResetTotyConfig}
                    onSaveTotyDeadline={handleSaveTotyDeadline}
                    onSaveTotyRevealAt={handleSaveTotyRevealAt}
                    onSaveTotyRevealConfig={handleSaveTotyRevealConfig}
                    onUploadTotyPlayerCard={handleUploadTotyPlayerCard}
                    onDeleteTotyPlayerCard={handleDeleteTotyPlayerCard}
                    onOpenTotyReveal={() => handleNavigate('toty')}
                    onMigrateTotyFromFirestore={handleMigrateTotyFromFirestore}
                    onImportLocalTotyBackup={handleImportLocalTotyBackup}
                    onSaveHomeFeatured={handleSaveHomeFeatured}
                    onSaveHomeBlocks={handleSaveHomeBlocks}
                    onSaveSeasonLaunchSettings={handleSaveSeasonLaunchSettings}
                    onSaveOvrConfig={handleSaveOvrConfig}
                    onPreviewHome={() => handleNavigate('inicio')}
                    onOpenKiosk={() => handleNavigate('kiosco')}
                    onRefreshUsers={handleRefreshUsers}
                    syncHealth={syncHealth}
                    onRetryCloudSync={handleRetryInitialSync}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeSection === 'toty' && (
                  <TotyRevealView
                    state={displayState}
                    currentUser={currentUser}
                    publicLineups={publicTotyRevealLineups}
                    loadingPublicLineups={publicTotyRevealLoading}
                    onBackToPanel={() => openPanelSubTab('toty')}
                    onNavigate={handleNavigate}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {activeSection === 'privacidad' && (
                  <PrivacyPolicyView onNavigate={handleNavigate} temporada={state.temporada} />
                )}
              </PageTransition>
            </AnimatePresence>
          </Suspense>
        )}
      </main>

      {!isFullscreenView && (
        <Footer
          onNavigate={handleNavigate}
          temporada={state.temporada}
          hasOpenRegistrations={Object.values(state.configs).some(
            (c) => c.inscripcionesAbiertas
          )}
        />
      )}

      <OfflineIndicator />

      <Suspense fallback={null}>
        {activeNewsArticle && (
          <NewsArticleModal
            article={activeNewsArticle}
            onClose={() => openNewsArticle(null)}
          />
        )}

        {inspectedTeam && (() => {
          const teamSeason = resolveRecordSeason(inspectedTeam);
          const modalState =
            teamSeason === viewingSeason
              ? displayState
              : filterTournamentStateForSeason(state, teamSeason);
          return (
            <TeamProfileModal
              team={inspectedTeam}
              teams={modalState.teams}
              players={modalState.players}
              matches={modalState.matches}
              mvpVotes={modalState.mvpVotes}
              currentUser={currentUser}
              onClose={() => openTeamModal(null)}
              onToggleFavoriteTeam={handleToggleFavoriteTeam}
              onOpenMatchModal={(match) => openMatchModal(match.id)}
              onInspectPlayer={handleInspectPlayerFromHome}
              onAdminEditMatch={handleAdminEditMatch}
              onLoadTeamPlayers={handleLoadTeamPlayers}
            />
          );
        })()}

        {activeModalMatch && (() => {
          const matchSeason = resolveRecordSeason(activeModalMatch);
          const modalState =
            matchSeason === viewingSeason
              ? displayState
              : filterTournamentStateForSeason(state, matchSeason);
          return (
            <MatchMvpModal
              match={activeModalMatch}
              teams={modalState.teams}
              players={modalState.players}
              mvpVotes={modalState.mvpVotes}
              allSeasonMatches={state.matches}
              allSeasonTeams={state.teams}
              currentUser={currentUser}
              onClose={() => openMatchModal(null)}
              onVoteMvp={handleVoteMvp}
              onOpenAuth={() => setAuthModalOpen(true)}
              onOpenMatchInReferee={handleOpenMatchInReferee}
              onOpenGraphicsStudio={(m) => {
                openMatchModal(null);
                handleOpenGraphicsStudio(m);
              }}
              onToggleFavoriteTeam={handleToggleFavoriteTeam}
              onLoadTeamPlayers={handleLoadTeamPlayers}
              potmVotingEnabled={isVotingSectionEnabled(state.votingSections, 'potm')}
            />
          );
        })()}

        {graphicsStudioState.open && (
          <MatchGraphicsStudioModal
            open={graphicsStudioState.open}
            state={displayState}
            initialMatchId={graphicsStudioState.matchId}
            restrictToTeamId={graphicsStudioState.teamId}
            onClose={() => setGraphicsStudioState({ open: false, matchId: null, teamId: null })}
          />
        )}

        {authModalOpen && (
          <AuthModal
            open={authModalOpen}
            currentUser={currentUser}
            googleAuthLoading={googleAuthLoading}
            googleAuthError={googleAuthError}
            onClose={() => setAuthModalOpen(false)}
            onGoogleSignIn={handleGoogleSignIn}
            onSignOut={handleSignOut}
            onOpenAccountHub={() => handleNavigate('cuenta')}
            onOpenPrivacy={() => handleNavigate('privacidad')}
          />
        )}

        {remindersModalOpen && (
          <RemindersCenterModal
            open={remindersModalOpen}
            state={activeSeasonState}
            currentUser={currentUser}
            preferences={reminderPrefs}
            onUpdatePreferences={handleUpdateReminderPrefs}
            onToggleAccountFavoriteTeam={handleToggleFavoriteTeam}
            onClose={() => setRemindersModalOpen(false)}
          />
        )}
      </Suspense>

      {activeReminderToast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 max-w-sm rounded-2xl border border-[#707ef9]/45 bg-[#0e101c]/95 backdrop-blur-md p-4 shadow-2xl shadow-black/80 space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#c8ceff]">
              <BellRing className="w-4 h-4 shrink-0" />
              <span>Recordatorio Intercarreras</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveReminderToast(null)}
              aria-label="Cerrar recordatorio"
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-sm font-medium text-white">{activeReminderToast.title}</p>
          <p className="text-xs text-zinc-400">{activeReminderToast.detail}</p>
          {activeReminderToast.matchId && (
            <button
              type="button"
              onClick={() => {
                openMatchModal(activeReminderToast.matchId!);
                setActiveReminderToast(null);
              }}
              className="text-xs font-medium text-[#a5b0ff] hover:text-white cursor-pointer"
            >
              Ver ficha del partido →
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AppContent />
      </MotionConfig>
    </ErrorBoundary>
  );
}
