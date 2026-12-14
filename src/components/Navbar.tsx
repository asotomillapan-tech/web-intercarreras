import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Archive, Bell, BookOpen, Calendar, LogIn, Menu, Search, Shield, User, Users, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DISCIPLINE_MAP, LOGO_LIGHT_SVG } from '../data/ufroSeed';
import {
  getSectionPath,
  HEADER_NAV_ITEMS,
  isPrimarySpaNavigationClick,
  type NavSection,
} from '../domain/navigationRoutes';
import {
  buildFavoriteNotifications,
  canAccessAdminPanel,
  canAccessDelegateTransfers,
  getOfficialPanelButtonLabel,
  ROLE_META,
} from '../domain/rbacEngine';
import { getDelegateTransferActionRole } from '../domain/transfersEngine';
import {
  fetchUserNotifications,
  markAllUserNotificationsRead,
  markUserNotificationRead,
} from '../services/repositories/tournamentFeaturesRepository';
import type {
  AppUserProfile,
  Match,
  Player,
  TournamentState,
  UserNotificationItem,
} from '../types/tournament';
import { EDITORIAL_EASE } from './MotionPrimitives';
import { PWAInstallButton } from './PWAInstallButton';
import { TeamCrest } from './TeamCrest';

export type { NavSection };

interface NavbarProps {
  activeSection: NavSection;
  currentUser: AppUserProfile | null;
  state: TournamentState;
  viewingSeason?: string;
  activeSeason?: string;
  availableSeasons?: string[];
  onSelectSeason?: (season: string) => void;
  onNavigate: (section: NavSection) => void;
  onOpenAuth: () => void;
  onOpenMatchModal: (match: Match) => void;
  onInspectTeam?: (teamId: string) => void;
  onInspectPlayer?: (player: Player) => void;
  onOpenReminders?: () => void;
  remindersEnabled?: boolean;
}

export function Navbar({
  activeSection,
  currentUser,
  state,
  viewingSeason,
  activeSeason,
  availableSeasons,
  onSelectSeason,
  onNavigate,
  onOpenAuth,
  onOpenMatchModal,
  onInspectTeam,
  onInspectPlayer,
  onOpenReminders,
  remindersEnabled,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [inboxItems, setInboxItems] = useState<UserNotificationItem[]>([]);
  const [inboxUnreadCount, setInboxUnreadCount] = useState<number>(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!currentUser) {
      setInboxItems([]);
      setInboxUnreadCount(0);
      return;
    }
    let cancelled = false;
    const refreshInbox = async () => {
      try {
        const res = await fetchUserNotifications();
        if (!cancelled) {
          setInboxItems(res.notifications);
          setInboxUnreadCount(res.unreadCount);
        }
      } catch {
        // Non-blocking background inbox fetch
      }
    };
    void refreshInbox();
    const intervalId = window.setInterval(() => {
      void refreshInbox();
    }, 90_000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!notifOpen || !currentUser) return;
    let cancelled = false;
    void fetchUserNotifications()
      .then((res) => {
        if (!cancelled) {
          setInboxItems(res.notifications);
          setInboxUnreadCount(res.unreadCount);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [notifOpen, currentUser?.uid]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        if (notifOpen) setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, notifOpen]);

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (e: globalThis.MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [notifOpen]);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    } else {
      setSearchQuery('');
    }
  }, [searchOpen]);

  const notifications = useMemo(
    () => buildFavoriteNotifications(currentUser, state.matches, state.teams, state.mvpVotes),
    [currentUser, state.matches, state.teams, state.mvpVotes]
  );

  const totalNotifBadgeCount = inboxUnreadCount + notifications.length;
  const visibleInboxItems = useMemo(
    () => (notifFilter === 'unread' ? inboxItems.filter((item) => !item.isRead) : inboxItems),
    [inboxItems, notifFilter]
  );

  const handleClickInboxNotification = (item: UserNotificationItem) => {
    if (!item.isRead) {
      setInboxItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setInboxUnreadCount((c) => Math.max(0, c - 1));
      void markUserNotificationRead(item.id).catch(() => {});
    }
    setNotifOpen(false);
    const validSections = new Set<NavSection>([
      'inicio',
      'posiciones',
      'equipos',
      'jugadores',
      'votaciones',
      'minijuegos',
      'galeria',
      'bases',
      'bolsa',
      'inscripciones',
      'transferencias',
      'delegado',
      'cuenta',
      'panel',
    ]);
    if (item.actionSection && validSections.has(item.actionSection as NavSection)) {
      onNavigate(item.actionSection as NavSection);
    }
  };

  const handleMarkAllInboxRead = () => {
    setInboxItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setInboxUnreadCount(0);
    void markAllUserNotificationsRead().catch(() => {});
  };

  const teamMap = useMemo(
    () => new Map(state.teams.map((t) => [t.id, t])),
    [state.teams]
  );

  const matchMap = useMemo(
    () => new Map(state.matches.map((m) => [m.id, m])),
    [state.matches]
  );

  const globalSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) {
      return { teams: [], players: [], matches: [] };
    }
    const teams = state.teams
      .filter(
        (t) =>
          t.nombre.toLowerCase().includes(q) ||
          t.sigla.toLowerCase().includes(q) ||
          t.carrera.toLowerCase().includes(q) ||
          DISCIPLINE_MAP[t.disciplineId].nombreCorto.toLowerCase().includes(q)
      )
      .slice(0, 5);
    const players = state.players
      .filter((p) => {
        const tm = teamMap.get(p.teamId);
        const full = `${p.nombre} ${p.apellidoPaterno} ${p.apellidoMaterno} ${p.carrera} ${tm?.nombre ?? ''}`.toLowerCase();
        return full.includes(q);
      })
      .slice(0, 6);
    const matches = state.matches
      .filter((m) => {
        const h = teamMap.get(m.homeTeamId)?.nombre ?? '';
        const a = teamMap.get(m.awayTeamId)?.nombre ?? '';
        const d = DISCIPLINE_MAP[m.disciplineId]?.nombreCorto ?? '';
        return `${h} ${a} ${d} ${m.cancha} ${m.fecha}`.toLowerCase().includes(q);
      })
      .slice(0, 5);
    return { teams, players, matches };
  }, [searchQuery, state.teams, state.players, state.matches, teamMap]);

  const handleSelect = (section: NavSection) => {
    onNavigate(section);
    setMobileOpen(false);
    setNotifOpen(false);
    setSearchOpen(false);
  };

  const handleLinkClick = (event: MouseEvent<HTMLAnchorElement>, section: NavSection) => {
    if (!isPrimarySpaNavigationClick(event)) return;
    event.preventDefault();
    handleSelect(section);
  };

  const hasOfficialAccess = canAccessAdminPanel(currentUser);
  const officialPanelLabel = getOfficialPanelButtonLabel(currentUser);
  const isDelegadoUser = canAccessDelegateTransfers(currentUser);
  const hasOpenRegistrations = useMemo(
    () => Object.values(state.configs).some((cfg) => cfg.inscripcionesAbiertas),
    [state.configs]
  );

  const visibleNavItems = useMemo(() => {
    const baseItems = hasOpenRegistrations
      ? [...HEADER_NAV_ITEMS]
      : HEADER_NAV_ITEMS.filter((item) => item.id !== 'inscripciones');

    return isDelegadoUser
      ? [
          ...baseItems,
          {
            id: 'delegado' as NavSection,
            label: 'Mi Equipo',
            href: getSectionPath('delegado'),
          },
          {
            id: 'transferencias' as NavSection,
            label: 'Transferencias',
            href: getSectionPath('transferencias'),
          },
        ]
      : baseItems;
  }, [hasOpenRegistrations, isDelegadoUser]);

  const pendingDelegateTransferCount = useMemo(() => {
    if (!isDelegadoUser) return 0;
    return state.transfers.filter(
      (t) => getDelegateTransferActionRole(currentUser, t) === 'CAN_APPROVE'
    ).length;
  }, [isDelegadoUser, currentUser, state.transfers]);

  return (
    <header className="pwa-mobile-header sticky top-0 z-40 bg-[#050507]/80 backdrop-blur-xl border-b border-white/[0.06] text-zinc-100">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 md:h-18 flex items-center justify-between gap-4">
        {/* Brand Lockup (Primary route: /) */}
        <a
          href={getSectionPath('inicio')}
          aria-current={activeSection === 'inicio' ? 'page' : undefined}
          onClick={(e) => handleLinkClick(e, 'inicio')}
          className="flex items-center gap-2.5 py-2 md:py-0 text-left whitespace-nowrap shrink-0 cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#707ef9]"
        >
          <img
            src={LOGO_LIGHT_SVG}
            alt="Isotipo Campeonato Intercarreras UFRO"
            className="h-7 w-auto shrink-0 transition-transform duration-300 group-hover:scale-105"
            referrerPolicy="no-referrer"
          />
          <span className="text-[17px] font-medium tracking-[-0.02em] text-white">
            Inter<span className="font-editorial text-[19px] text-zinc-300">carreras</span>
          </span>
        </a>

        {/* Centered floating glass navigation capsule (Artfolio reference rhythm) */}
        <nav
          aria-label="Navegación principal"
          className="hidden lg:flex items-center min-w-0 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden p-1 rounded-full bg-white/[0.03] border border-white/[0.08]"
        >
          {visibleNavItems.map((item) => {
            const isActive = activeSection === item.id;
            const showPendingCount =
              item.id === 'transferencias' && pendingDelegateTransferCount > 0;
            return (
              <a
                key={item.id}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, item.id)}
                className={`relative px-2.5 xl:px-3.5 py-1.5 rounded-full text-[12px] xl:text-[13px] font-normal transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#707ef9] ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active-capsule"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white/[0.09] border border-white/[0.15]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span>{item.label}</span>
                  {showPendingCount && (
                    <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-[#707ef9] text-white text-[10px] font-semibold tabular-nums inline-flex items-center justify-center">
                      {pendingDelegateTransferCount}
                    </span>
                  )}
                </span>
              </a>
            );
          })}
        </nav>

        {/* Right Controls: Season Switcher + Global Search + Install PWA + Notifications + Account / Login + Panel */}
        <div className="flex items-center gap-2 shrink-0">
          {availableSeasons && availableSeasons.length > 1 && onSelectSeason && viewingSeason && (
            <div className="hidden md:flex items-center relative">
              <Archive
                className={`w-3.5 h-3.5 absolute left-3 pointer-events-none ${
                  activeSeason && viewingSeason !== activeSeason
                    ? 'text-[#a5b0ff]'
                    : 'text-zinc-400'
                }`}
              />
              <select
                aria-label="Seleccionar temporada o archivo histórico"
                value={viewingSeason}
                onChange={(e) => onSelectSeason(e.target.value)}
                className={`h-9 pl-8 pr-3 rounded-full border text-xs font-medium tabular-nums cursor-pointer focus:outline-none focus:border-[#707ef9] transition-colors ${
                  activeSeason && viewingSeason !== activeSeason
                    ? 'bg-[#707ef9]/15 border-[#707ef9]/45 text-[#d8ddff]'
                    : 'bg-white/[0.03] border-white/[0.1] hover:border-white/25 text-zinc-200'
                }`}
              >
                {availableSeasons.map((season) => (
                  <option key={season} value={season} className="bg-[#0e0e14] text-zinc-100">
                    {activeSeason && season !== activeSeason
                      ? `Archivo ${season}`
                      : `Temporada ${season}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Buscar equipos, jugadores y partidos (Ctrl+K)"
            className="inline-flex items-center gap-2 h-11 md:h-9 px-3 md:px-3 rounded-full bg-white/[0.03] border border-white/[0.1] hover:border-white/25 text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline text-xs text-zinc-400">Buscar</span>
            <kbd className="hidden xl:inline-block px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.1] text-[10px] font-mono text-zinc-400">
              ⌘K
            </kbd>
          </button>
          <PWAInstallButton variant="navbar" />
          {currentUser ? (
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Abrir notificaciones de equipos favoritos"
                aria-expanded={notifOpen}
                className="relative inline-flex items-center justify-center w-11 h-11 md:w-9 md:h-9 rounded-full bg-white/[0.03] border border-white/[0.1] hover:border-white/25 text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {totalNotifBadgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#707ef9] text-white text-[10px] font-semibold tabular-nums flex items-center justify-center">
                    {totalNotifBadgeCount > 99 ? '99+' : totalNotifBadgeCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                    className="absolute right-0 mt-2.5 w-80 sm:w-[400px] rounded-2xl bg-[#0e0e13] text-zinc-100 border border-white/[0.1] shadow-2xl shadow-black/80 overflow-hidden z-50"
                  >
                    <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.02]">
                      <span className="text-xs font-semibold text-zinc-100">
                        Bandeja de avisos
                      </span>
                      <div className="flex items-center gap-3">
                        {inboxUnreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllInboxRead}
                            className="text-[11px] text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
                          >
                            Marcar leídas
                          </button>
                        )}
                        {onOpenReminders && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onOpenReminders();
                            }}
                            className="text-xs text-[#c8ceff] hover:text-white transition-colors cursor-pointer"
                          >
                            Recordatorios
                          </button>
                        )}
                        <a
                          href={getSectionPath('cuenta')}
                          onClick={(e) => handleLinkClick(e, 'cuenta')}
                          className="text-xs text-[#9aa5ff] hover:text-white transition-colors cursor-pointer"
                        >
                          Gestionar
                        </a>
                      </div>
                    </div>

                    <div className="px-3.5 py-2 flex items-center gap-1.5 border-b border-white/[0.06] bg-black/25">
                      <button
                        type="button"
                        onClick={() => setNotifFilter('all')}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                          notifFilter === 'all'
                            ? 'bg-white/[0.12] text-white'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        Todas ({inboxItems.length + notifications.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotifFilter('unread')}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                          notifFilter === 'unread'
                            ? 'bg-white/[0.12] text-white'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        No leídas ({inboxUnreadCount})
                      </button>
                    </div>

                    <div className="max-h-96 overflow-y-auto divide-y divide-white/[0.06]">
                      {visibleInboxItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleClickInboxNotification(item)}
                          className={`w-full text-left p-3.5 hover:bg-white/[0.05] transition-colors block cursor-pointer ${
                            !item.isRead ? 'bg-[#707ef9]/[0.07]' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                              {!item.isRead && (
                                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#707ef9] shrink-0" />
                              )}
                              <span>{item.title}</span>
                            </p>
                            <span className="text-[10px] text-zinc-500 shrink-0 tabular-nums">
                              {new Date(item.createdAt).toLocaleDateString('es-CL', {
                                day: '2-digit',
                                month: 'short',
                              })}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{item.body}</p>
                          {item.actionLabel && (
                            <span className="inline-block mt-1.5 text-[11px] font-medium text-[#a5b0ff]">
                              {item.actionLabel} →
                            </span>
                          )}
                        </button>
                      ))}

                      {notifFilter === 'all' &&
                        notifications.slice(0, 6).map((n) => {
                          const m = matchMap.get(n.matchId);
                          return (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                if (m) onOpenMatchModal(m);
                              }}
                              className="w-full text-left p-3.5 hover:bg-white/[0.04] transition-colors block cursor-pointer"
                            >
                              <p
                                className={`text-xs font-medium ${
                                  n.isLiveMvp ? 'text-[#9aa5ff]' : 'text-white'
                                }`}
                              >
                                {n.title}
                              </p>
                              <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{n.detail}</p>
                            </button>
                          );
                        })}

                      {visibleInboxItems.length === 0 &&
                        (notifFilter === 'unread' || notifications.length === 0) && (
                          <p className="p-5 text-center text-xs text-zinc-500">
                            {notifFilter === 'unread'
                              ? 'Estás al día: no tienes avisos sin leer.'
                              : 'Sin avisos todavía. Sigue equipos favoritos o recibe novedades de tus solicitudes aquí.'}
                          </p>
                        )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            onOpenReminders && (
              <button
                type="button"
                onClick={onOpenReminders}
                aria-label="Configurar recordatorios de partidos e inscripciones"
                className={`relative inline-flex items-center justify-center w-11 h-11 md:w-9 md:h-9 rounded-full border transition-colors cursor-pointer ${
                  remindersEnabled
                    ? 'bg-[#707ef9]/20 border-[#707ef9]/45 text-[#d8ddff]'
                    : 'bg-white/[0.03] border-white/[0.1] hover:border-white/25 text-zinc-300 hover:text-white'
                }`}
              >
                <Bell className="w-4 h-4" />
                {remindersEnabled && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400" />
                )}
              </button>
            )
          )}

          {currentUser ? (
            <>
              <a
                href={getSectionPath('cuenta')}
                aria-current={activeSection === 'cuenta' ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, 'cuenta')}
                className={`hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSection === 'cuenta'
                    ? 'bg-white text-[#050507] border-white'
                    : 'bg-white/[0.03] border-white/[0.12] text-zinc-200 hover:border-white/30 hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5 text-[#707ef9] shrink-0" />
                <span className="max-w-[100px] truncate">
                  {currentUser.displayName.split(' ')[0]}
                </span>
                <span className="text-[11px] text-zinc-400">
                  {ROLE_META[currentUser.role].shortLabel}
                </span>
              </a>

              {hasOfficialAccess && (
                <a
                  href={getSectionPath('panel')}
                  aria-current={activeSection === 'panel' ? 'page' : undefined}
                  onClick={(e) => handleLinkClick(e, 'panel')}
                  className={`hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeSection === 'panel'
                      ? 'bg-white text-[#050507]'
                      : 'bg-[#707ef9] text-white hover:bg-[#5f6ef5]'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>{officialPanelLabel}</span>
                </a>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.14] hover:border-white/30 text-zinc-100 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-[#9aa5ff]" />
              <span>Iniciar Sesión</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/[0.03] border border-white/[0.08] text-zinc-200 hover:text-white transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            aria-label="Navegación móvil"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
            className="lg:hidden overflow-hidden bg-[#08080c] border-t border-white/[0.08]"
          >
            <div className="pwa-mobile-drawer px-4 py-4 space-y-1">
              {availableSeasons && availableSeasons.length > 1 && onSelectSeason && viewingSeason && (
                <div className="pb-3 mb-2 border-b border-white/[0.08] space-y-2">
                  <p className="px-1 text-[11px] font-mono uppercase tracking-[0.16em] text-zinc-500 flex items-center gap-1.5">
                    <Archive className="w-3 h-3 text-[#a5b0ff]" />
                    <span>Temporada y archivo histórico</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {availableSeasons.map((season) => {
                      const isSelected = viewingSeason === season;
                      const isArchive = Boolean(activeSeason && season !== activeSeason);
                      return (
                        <button
                          key={season}
                          type="button"
                          onClick={() => {
                            onSelectSeason(season);
                            setMobileOpen(false);
                          }}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                            isSelected
                              ? isArchive
                                ? 'bg-[#707ef9]/20 border-[#707ef9]/50 text-[#e0e4ff]'
                                : 'bg-white text-[#050507] border-white'
                              : 'bg-white/[0.03] border-white/[0.1] text-zinc-300 hover:text-white'
                          }`}
                        >
                          {isArchive ? `Archivo ${season}` : `Temporada ${season}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {visibleNavItems.map((item) => {
                const isActive = activeSection === item.id;
                const showPendingCount =
                  item.id === 'transferencias' && pendingDelegateTransferCount > 0;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(e) => handleLinkClick(e, item.id)}
                    className={`w-full text-left px-4 py-3 rounded-xl text-sm font-normal transition-colors flex items-center justify-between cursor-pointer ${
                      isActive
                        ? 'text-white bg-white/[0.08] border border-white/[0.12]'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.03]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {showPendingCount && (
                      <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#707ef9] text-white text-[10px] font-semibold tabular-nums inline-flex items-center justify-center">
                        {pendingDelegateTransferCount}
                      </span>
                    )}
                  </a>
                );
              })}

              <div className="pt-3 mt-2 space-y-2 border-t border-white/[0.08]">
                <PWAInstallButton variant="mobile-menu" />
                {currentUser ? (
                  <>
                    <a
                      href={getSectionPath('cuenta')}
                      onClick={(e) => handleLinkClick(e, 'cuenta')}
                      className="w-full py-3 px-4 rounded-xl border border-white/[0.12] bg-white/[0.03] text-white text-left text-xs font-medium flex items-center justify-between"
                    >
                      <span>Mi Cuenta · {currentUser.displayName}</span>
                      <span className="text-[#9aa5ff]">{ROLE_META[currentUser.role].shortLabel}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        onOpenAuth();
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-white/[0.06] text-zinc-200 font-medium text-xs cursor-pointer"
                    >
                      Cambiar cuenta / Cerrar sesión
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth();
                    }}
                    className="w-full py-3 rounded-full bg-white text-[#050507] font-medium text-sm cursor-pointer"
                  >
                    Iniciar Sesión UFRO
                  </button>
                )}

                {hasOfficialAccess && (
                  <a
                    href={getSectionPath('panel')}
                    onClick={(e) => handleLinkClick(e, 'panel')}
                    className="block w-full py-3 rounded-full bg-[#707ef9] text-white text-center font-medium text-sm"
                  >
                    {officialPanelLabel === 'Prensa'
                      ? 'Panel de Prensa'
                      : officialPanelLabel === 'Arbitraje'
                      ? 'Panel de Arbitraje'
                      : 'Panel Oficial'}
                  </a>
                )}
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>

      {/* Global Search Modal */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Buscador global del campeonato"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSearchOpen(false);
            }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-start justify-center p-4 sm:pt-20"
          >
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
              className="w-full max-w-2xl rounded-3xl bg-[#0d0d13] border border-white/[0.12] shadow-2xl shadow-black/90 overflow-hidden"
            >
              <div className="flex items-center gap-3 px-5 py-4 border-b border-white/[0.08]">
                <Search className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar equipos, jugadores, partidos o disciplinas..."
                  className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Cerrar buscador global"
                  className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-[65vh] overflow-y-auto p-4 space-y-5">
                {searchQuery.trim().length < 2 ? (
                  <div className="py-6 text-center space-y-3">
                    <p className="text-xs text-zinc-400">
                      Escribe al menos 2 caracteres para buscar en todo Intercarreras UFRO.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleSelect('equipos')}
                        className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer"
                      >
                        Explorar clubes
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelect('jugadores')}
                        className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer"
                      >
                        Padrón de jugadores
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelect('posiciones')}
                        className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer"
                      >
                        Tablas y Playoffs
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelect('bases')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3 text-[#a5b0ff]" />
                        <span>Bases y NotBot</span>
                      </button>
                    </div>
                  </div>
                ) : globalSearchResults.teams.length === 0 &&
                  globalSearchResults.players.length === 0 &&
                  globalSearchResults.matches.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    Sin resultados para &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  <>
                    {globalSearchResults.teams.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="px-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 flex items-center gap-1.5">
                          <Users className="w-3 h-3 text-[#a5b0ff]" />
                          <span>Equipos ({globalSearchResults.teams.length})</span>
                        </p>
                        {globalSearchResults.teams.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              if (onInspectTeam) onInspectTeam(t.id);
                              else onNavigate('equipos');
                            }}
                            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/[0.05] flex items-center justify-between gap-3 cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <TeamCrest
                                escudo={t.escudo}
                                sigla={t.sigla}
                                nombre={t.nombre}
                                size="xs"
                                surface="dark"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-white truncate">{t.nombre}</p>
                                <p className="text-xs text-zinc-500 truncate">
                                  {DISCIPLINE_MAP[t.disciplineId].nombreCorto} · {t.carrera}
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] text-[#a5b0ff] shrink-0">Ver club →</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {globalSearchResults.players.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="px-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 flex items-center gap-1.5">
                          <User className="w-3 h-3 text-[#a5b0ff]" />
                          <span>Jugadores ({globalSearchResults.players.length})</span>
                        </p>
                        {globalSearchResults.players.map((p) => {
                          const tm = teamMap.get(p.teamId);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                if (onInspectPlayer) onInspectPlayer(p);
                                else onNavigate('jugadores');
                              }}
                              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/[0.05] flex items-center justify-between gap-3 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-white truncate">
                                  {p.nombre} {p.apellidoPaterno}
                                </p>
                                <p className="text-xs text-zinc-500 truncate">
                                  {tm?.nombre ?? p.teamId} · {p.posicion} ·{' '}
                                  {DISCIPLINE_MAP[p.disciplineId].nombreCorto}
                                </p>
                              </div>
                              <span className="text-[11px] text-[#a5b0ff] shrink-0">Perfil →</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {globalSearchResults.matches.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="px-2 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 flex items-center gap-1.5">
                          <Calendar className="w-3 h-3 text-[#a5b0ff]" />
                          <span>Partidos ({globalSearchResults.matches.length})</span>
                        </p>
                        {globalSearchResults.matches.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              onOpenMatchModal(m);
                            }}
                            className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/[0.05] flex items-center justify-between gap-3 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate">
                                {teamMap.get(m.homeTeamId)?.nombre ?? m.homeTeamId} vs{' '}
                                {teamMap.get(m.awayTeamId)?.nombre ?? m.awayTeamId}
                              </p>
                              <p className="text-xs text-zinc-500 truncate tabular-nums">
                                {DISCIPLINE_MAP[m.disciplineId].nombreCorto} · {m.fecha} · {m.hora}
                              </p>
                            </div>
                            <span className="text-[11px] text-[#a5b0ff] shrink-0">Ficha →</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
