import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  Archive,
  ArrowLeftRight,
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  ChevronDown,
  ClipboardList,
  Gamepad2,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Menu,
  Search,
  Shield,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DISCIPLINE_MAP, LOGO_LIGHT_SVG } from '../data/ufroSeed';
import {
  getSectionPath,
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

type OpenDropdown = 'torneo' | 'comunidad' | 'gestion' | 'notif' | 'profile' | null;

interface DropdownNavLink {
  id: NavSection;
  label: string;
  description: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  badgeCount?: number;
}

function getUserInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return displayName.trim().slice(0, 2).toUpperCase() || 'UF';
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
  const [openMenu, setOpenMenu] = useState<OpenDropdown>(null);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [inboxItems, setInboxItems] = useState<UserNotificationItem[]>([]);
  const [inboxUnreadCount, setInboxUnreadCount] = useState<number>(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  const notifOpen = openMenu === 'notif';
  const hasMultipleSeasons = Boolean(
    availableSeasons && availableSeasons.length > 1 && onSelectSeason && viewingSeason
  );
  const isViewingArchive = Boolean(
    hasMultipleSeasons && activeSeason && viewingSeason && viewingSeason !== activeSeason
  );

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
        setOpenMenu(null);
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        if (openMenu) setOpenMenu(null);
        if (mobileOpen) setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, openMenu, mobileOpen]);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: globalThis.MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [openMenu]);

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
    setOpenMenu(null);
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

  const teamMap = useMemo(() => new Map(state.teams.map((t) => [t.id, t])), [state.teams]);
  const matchMap = useMemo(() => new Map(state.matches.map((m) => [m.id, m])), [state.matches]);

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
    setOpenMenu(null);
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
  const hasManagementAccess = isDelegadoUser || hasOfficialAccess;
  const hasOpenRegistrations = useMemo(
    () => Object.values(state.configs).some((cfg) => cfg.inscripcionesAbiertas),
    [state.configs]
  );

  const pendingDelegateTransferCount = useMemo(() => {
    if (!isDelegadoUser) return 0;
    return state.transfers.filter(
      (t) => getDelegateTransferActionRole(currentUser, t) === 'CAN_APPROVE'
    ).length;
  }, [isDelegadoUser, currentUser, state.transfers]);

  const torneoLinks = useMemo<DropdownNavLink[]>(() => {
    const items: DropdownNavLink[] = [
      {
        id: 'posiciones',
        label: 'Posiciones y Fixture',
        description: 'Tablas, calendario y llaves de playoffs',
        href: getSectionPath('posiciones'),
        icon: Trophy,
      },
      {
        id: 'equipos',
        label: 'Equipos',
        description: 'Clubes por carrera, planteles y escudos',
        href: getSectionPath('equipos'),
        icon: Users,
      },
      {
        id: 'jugadores',
        label: 'Jugadores',
        description: 'Padrón oficial, goleadores y estadísticas',
        href: getSectionPath('jugadores'),
        icon: User,
      },
    ];
    if (hasOpenRegistrations) {
      items.push({
        id: 'inscripciones',
        label: 'Inscripciones',
        description: 'Registro oficial de equipos y nóminas',
        href: getSectionPath('inscripciones'),
        icon: ClipboardList,
      });
    }
    return items;
  }, [hasOpenRegistrations]);

  const comunidadLinks = useMemo<DropdownNavLink[]>(
    () => [
      {
        id: 'votaciones',
        label: 'Votaciones',
        description: 'MVP, Jugador del Mes y TOTY',
        href: getSectionPath('votaciones'),
        icon: Award,
      },
      {
        id: 'minijuegos',
        label: 'Minijuegos',
        description: 'Leyendas UFRO y Modo Carrera DT',
        href: getSectionPath('minijuegos'),
        icon: Gamepad2,
      },
      {
        id: 'galeria',
        label: 'Galería',
        description: 'Fotografía oficial de las jornadas',
        href: getSectionPath('galeria'),
        icon: ImageIcon,
      },
      {
        id: 'bolsa',
        label: 'Bolsa de Jugadores',
        description: 'Jugadores libres y vacantes de equipos',
        href: getSectionPath('bolsa'),
        icon: Briefcase,
      },
    ],
    []
  );

  const gestionLinks = useMemo<DropdownNavLink[]>(() => {
    const items: DropdownNavLink[] = [];
    if (isDelegadoUser) {
      items.push(
        {
          id: 'delegado',
          label: 'Mi Equipo',
          description: 'Portal del delegado, semáforo y horarios',
          href: getSectionPath('delegado'),
          icon: ClipboardList,
        },
        {
          id: 'transferencias',
          label: 'Transferencias',
          description: 'Fichajes y pases entre equipos',
          href: getSectionPath('transferencias'),
          icon: ArrowLeftRight,
          badgeCount: pendingDelegateTransferCount,
        }
      );
    }
    if (hasOfficialAccess) {
      items.push({
        id: 'panel',
        label:
          officialPanelLabel === 'Prensa'
            ? 'Panel de Prensa'
            : officialPanelLabel === 'Arbitraje'
            ? 'Panel de Arbitraje'
            : 'Panel Oficial',
        description: 'Administración, prensa y arbitraje',
        href: getSectionPath('panel'),
        icon: Shield,
      });
    }
    return items;
  }, [isDelegadoUser, hasOfficialAccess, officialPanelLabel, pendingDelegateTransferCount]);

  const isTorneoActive = torneoLinks.some((item) => item.id === activeSection);
  const isComunidadActive = comunidadLinks.some((item) => item.id === activeSection);
  const isBasesActive = activeSection === 'bases';
  const isGestionActive = gestionLinks.some((item) => item.id === activeSection);

  const toggleMenu = (menu: Exclude<OpenDropdown, null>) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  const renderDropdownPanel = (
    items: DropdownNavLink[],
    footer?: ReactNode
  ) => (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 4, scale: 0.98 }}
      transition={{ duration: 0.16, ease: EDITORIAL_EASE }}
      className="absolute left-0 top-full mt-2.5 w-72 rounded-2xl bg-[#0e0e14]/98 backdrop-blur-xl border border-white/[0.1] shadow-2xl shadow-black/85 p-1.5 z-50"
    >
      <div className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <a
              key={item.id}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              onClick={(e) => handleLinkClick(e, item.id)}
              className={`flex items-start gap-3 px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                active
                  ? 'bg-white/[0.09] text-white'
                  : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <span
                className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  active
                    ? 'bg-[#707ef9]/25 text-[#c8ceff]'
                    : 'bg-white/[0.04] text-zinc-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2 text-xs font-medium leading-tight">
                  <span>{item.label}</span>
                  {item.badgeCount && item.badgeCount > 0 ? (
                    <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#707ef9] text-white text-[10px] font-semibold tabular-nums inline-flex items-center justify-center">
                      {item.badgeCount}
                    </span>
                  ) : null}
                </span>
                <span className="block text-[11px] text-zinc-500 mt-0.5 leading-snug">
                  {item.description}
                </span>
              </span>
            </a>
          );
        })}
      </div>
      {footer}
    </motion.div>
  );

  return (
    <header
      ref={headerRef}
      className="pwa-mobile-header sticky top-0 z-40 bg-[#050507]/82 backdrop-blur-xl border-b border-white/[0.06] text-zinc-100"
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-[60px] flex items-center justify-between gap-4">
        {/* Left: Brand Lockup */}
        <a
          href={getSectionPath('inicio')}
          aria-current={activeSection === 'inicio' ? 'page' : undefined}
          onClick={(e) => handleLinkClick(e, 'inicio')}
          className="flex items-center gap-2.5 py-1.5 text-left whitespace-nowrap shrink-0 cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#707ef9]"
        >
          <img
            src={LOGO_LIGHT_SVG}
            alt="Isotipo Campeonato Intercarreras UFRO"
            className="h-6 w-auto shrink-0 transition-transform duration-300 group-hover:scale-105"
            referrerPolicy="no-referrer"
          />
          <span className="text-[16px] font-medium tracking-[-0.02em] text-white">
            Inter<span className="font-editorial text-[18px] text-zinc-300">carreras</span>
          </span>
          {isViewingArchive && viewingSeason && (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#707ef9]/18 border border-[#707ef9]/40 text-[10px] font-medium text-[#d3d9ff] tabular-nums">
              {viewingSeason}
            </span>
          )}
        </a>

        {/* Center: Simplified 3-4 Item Glass Navigation Capsule (Option A) */}
        <nav
          aria-label="Navegación principal"
          className="hidden lg:flex items-center gap-0.5 p-1 rounded-full bg-white/[0.03] border border-white/[0.08]"
        >
          {/* 1. Torneo ▾ */}
          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === 'torneo'}
              onClick={() => toggleMenu('torneo')}
              className={`relative inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[13px] font-normal transition-colors whitespace-nowrap cursor-pointer ${
                isTorneoActive || openMenu === 'torneo'
                  ? 'text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {isTorneoActive && (
                <motion.span
                  layoutId="nav-active-capsule"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-white/[0.09] border border-white/[0.15]"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1">
                <span>Torneo</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-200 ${
                    openMenu === 'torneo' ? 'rotate-180 text-white' : ''
                  }`}
                />
              </span>
            </button>

            <AnimatePresence>
              {openMenu === 'torneo' &&
                renderDropdownPanel(
                  torneoLinks,
                  hasMultipleSeasons && availableSeasons && onSelectSeason && viewingSeason ? (
                    <div className="mt-1.5 pt-2 px-2 pb-1 border-t border-white/[0.08]">
                      <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500 mb-1.5 flex items-center gap-1.5">
                        <Archive className="w-3 h-3 text-[#a5b0ff]" />
                        <span>Temporada</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {availableSeasons.map((season) => {
                          const isSelected = viewingSeason === season;
                          const isArch = Boolean(activeSeason && season !== activeSeason);
                          return (
                            <button
                              key={season}
                              type="button"
                              onClick={() => {
                                onSelectSeason(season);
                                setOpenMenu(null);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#707ef9] text-white'
                                  : 'bg-white/[0.04] text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                              }`}
                            >
                              {isArch ? `Archivo ${season}` : season}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : undefined
                )}
            </AnimatePresence>
          </div>

          {/* 2. Comunidad ▾ */}
          <div className="relative">
            <button
              type="button"
              aria-expanded={openMenu === 'comunidad'}
              onClick={() => toggleMenu('comunidad')}
              className={`relative inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[13px] font-normal transition-colors whitespace-nowrap cursor-pointer ${
                isComunidadActive || openMenu === 'comunidad'
                  ? 'text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {isComunidadActive && (
                <motion.span
                  layoutId="nav-active-capsule"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-white/[0.09] border border-white/[0.15]"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1">
                <span>Comunidad</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-200 ${
                    openMenu === 'comunidad' ? 'rotate-180 text-white' : ''
                  }`}
                />
              </span>
            </button>

            <AnimatePresence>
              {openMenu === 'comunidad' && renderDropdownPanel(comunidadLinks)}
            </AnimatePresence>
          </div>

          {/* 3. Bases (Direct Link) */}
          <a
            href={getSectionPath('bases')}
            aria-current={isBasesActive ? 'page' : undefined}
            onClick={(e) => handleLinkClick(e, 'bases')}
            className={`relative px-3.5 py-1.5 rounded-full text-[13px] font-normal transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#707ef9] ${
              isBasesActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {isBasesActive && (
              <motion.span
                layoutId="nav-active-capsule"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute inset-0 rounded-full bg-white/[0.09] border border-white/[0.15]"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">Bases</span>
          </a>

          {/* 4. Gestión ▾ (Only for Delegates or Official Staff) */}
          {hasManagementAccess && (
            <div className="relative">
              <button
                type="button"
                aria-expanded={openMenu === 'gestion'}
                onClick={() => toggleMenu('gestion')}
                className={`relative inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[13px] font-normal transition-colors whitespace-nowrap cursor-pointer ${
                  isGestionActive || openMenu === 'gestion'
                    ? 'text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {isGestionActive && (
                  <motion.span
                    layoutId="nav-active-capsule"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white/[0.09] border border-white/[0.15]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span>Gestión</span>
                  {pendingDelegateTransferCount > 0 && (
                    <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#707ef9] text-white text-[10px] font-semibold tabular-nums inline-flex items-center justify-center">
                      {pendingDelegateTransferCount}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-200 ${
                      openMenu === 'gestion' ? 'rotate-180 text-white' : ''
                    }`}
                  />
                </span>
              </button>

              <AnimatePresence>
                {openMenu === 'gestion' && renderDropdownPanel(gestionLinks)}
              </AnimatePresence>
            </div>
          )}
        </nav>

        {/* Right Controls: 3 Clean Controls (Search Icon + Bell + Profile Avatar / Entrar) */}
        <div className="flex items-center gap-2 shrink-0">
          {/* 1. Search Icon Only */}
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setSearchOpen(true);
            }}
            title="Buscar (⌘K)"
            aria-label="Buscar equipos, jugadores y partidos (Ctrl+K)"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/[0.03] border border-white/[0.1] hover:border-white/25 text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* 2. Notifications Bell */}
          {currentUser ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('notif')}
                aria-label="Abrir bandeja de avisos"
                aria-expanded={notifOpen}
                className={`relative inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors cursor-pointer ${
                  notifOpen
                    ? 'bg-white/[0.1] border-white/25 text-white'
                    : 'bg-white/[0.03] border-white/[0.1] hover:border-white/25 text-zinc-300 hover:text-white'
                }`}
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
                    className="absolute right-0 mt-2.5 w-80 sm:w-[390px] rounded-2xl bg-[#0e0e13] text-zinc-100 border border-white/[0.1] shadow-2xl shadow-black/80 overflow-hidden z-50"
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
                              setOpenMenu(null);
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
                                setOpenMenu(null);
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
                title="Recordatorios"
                aria-label="Configurar recordatorios de partidos e inscripciones"
                className={`relative inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors cursor-pointer ${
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

          {/* 3. Unified Profile Avatar Menu (or Compact Entrar) */}
          {currentUser ? (
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => toggleMenu('profile')}
                aria-label="Abrir menú de cuenta y opciones"
                aria-expanded={openMenu === 'profile'}
                className={`inline-flex items-center gap-1.5 h-9 pl-1 pr-2.5 rounded-full border transition-colors cursor-pointer ${
                  openMenu === 'profile' || activeSection === 'cuenta' || activeSection === 'panel'
                    ? 'bg-white/[0.12] border-white/30 text-white'
                    : 'bg-white/[0.04] border-white/[0.12] hover:border-white/25 text-zinc-200 hover:text-white'
                }`}
              >
                <span className="w-7 h-7 rounded-full bg-[#707ef9]/25 border border-[#707ef9]/45 text-[11px] font-semibold text-[#e0e4ff] flex items-center justify-center shrink-0">
                  {getUserInitials(currentUser.displayName)}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-200 ${
                    openMenu === 'profile' ? 'rotate-180 text-white' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {openMenu === 'profile' && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: EDITORIAL_EASE }}
                    className="absolute right-0 mt-2.5 w-64 rounded-2xl bg-[#0e0e14]/98 backdrop-blur-xl border border-white/[0.1] shadow-2xl shadow-black/85 overflow-hidden z-50"
                  >
                    <div className="px-4 py-3 border-b border-white/[0.08] bg-white/[0.02]">
                      <p className="text-xs font-semibold text-white truncate">
                        {currentUser.displayName}
                      </p>
                      <p className="text-[11px] text-[#a5b0ff] mt-0.5">
                        {ROLE_META[currentUser.role].shortLabel}
                      </p>
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      <a
                        href={getSectionPath('cuenta')}
                        onClick={(e) => handleLinkClick(e, 'cuenta')}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                          activeSection === 'cuenta'
                            ? 'bg-white/[0.09] text-white font-medium'
                            : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        <User className="w-3.5 h-3.5 text-[#a5b0ff]" />
                        <span>Mi Cuenta y Perfil</span>
                      </a>

                      {isDelegadoUser && (
                        <>
                          <a
                            href={getSectionPath('delegado')}
                            onClick={(e) => handleLinkClick(e, 'delegado')}
                            className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                              activeSection === 'delegado'
                                ? 'bg-white/[0.09] text-white font-medium'
                                : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                            }`}
                          >
                            <ClipboardList className="w-3.5 h-3.5 text-[#a5b0ff]" />
                            <span>Mi Equipo (Delegado)</span>
                          </a>
                          <a
                            href={getSectionPath('transferencias')}
                            onClick={(e) => handleLinkClick(e, 'transferencias')}
                            className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              activeSection === 'transferencias'
                                ? 'bg-white/[0.09] text-white font-medium'
                                : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <ArrowLeftRight className="w-3.5 h-3.5 text-[#a5b0ff]" />
                              <span>Transferencias</span>
                            </span>
                            {pendingDelegateTransferCount > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#707ef9] text-white text-[10px] font-semibold tabular-nums inline-flex items-center justify-center">
                                {pendingDelegateTransferCount}
                              </span>
                            )}
                          </a>
                        </>
                      )}

                      {hasOfficialAccess && (
                        <a
                          href={getSectionPath('panel')}
                          onClick={(e) => handleLinkClick(e, 'panel')}
                          className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                            activeSection === 'panel'
                              ? 'bg-[#707ef9] text-white font-medium'
                              : 'text-[#d3d9ff] hover:text-white hover:bg-[#707ef9]/20'
                          }`}
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>
                            {officialPanelLabel === 'Prensa'
                              ? 'Panel de Prensa'
                              : officialPanelLabel === 'Arbitraje'
                              ? 'Panel de Arbitraje'
                              : 'Panel Oficial'}
                          </span>
                        </a>
                      )}
                    </div>

                    {hasMultipleSeasons && availableSeasons && onSelectSeason && viewingSeason && (
                      <div className="px-3.5 py-2.5 border-t border-white/[0.08] space-y-1.5">
                        <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500 flex items-center gap-1.5">
                          <Archive className="w-3 h-3 text-[#a5b0ff]" />
                          <span>Temporada</span>
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {availableSeasons.map((season) => {
                            const isSelected = viewingSeason === season;
                            const isArch = Boolean(activeSeason && season !== activeSeason);
                            return (
                              <button
                                key={season}
                                type="button"
                                onClick={() => {
                                  onSelectSeason(season);
                                  setOpenMenu(null);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#707ef9] text-white'
                                    : 'bg-white/[0.04] text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                                }`}
                              >
                                {isArch ? `Archivo ${season}` : season}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="p-1.5 border-t border-white/[0.08] space-y-0.5">
                      <PWAInstallButton variant="menu-item" />
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          onOpenAuth();
                        }}
                        className="w-full px-3 py-2 rounded-xl text-left text-xs text-zinc-400 hover:text-white hover:bg-white/[0.06] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Cambiar cuenta / Salir</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.14] hover:border-white/30 text-zinc-100 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-[#9aa5ff]" />
              <span>Entrar</span>
            </button>
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setMobileOpen((prev) => !prev);
            }}
            aria-label={mobileOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/[0.03] border border-white/[0.1] text-zinc-200 hover:text-white transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer (Grouped by same Option A categories) */}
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
            <div className="pwa-mobile-drawer px-4 py-4 space-y-4 max-h-[82vh] overflow-y-auto">
              {hasMultipleSeasons && availableSeasons && onSelectSeason && viewingSeason && (
                <div className="pb-3 border-b border-white/[0.08] space-y-2">
                  <p className="px-1 text-[11px] font-mono uppercase tracking-[0.16em] text-zinc-500 flex items-center gap-1.5">
                    <Archive className="w-3 h-3 text-[#a5b0ff]" />
                    <span>Temporada y archivo</span>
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

              {/* Group: Torneo */}
              <div className="space-y-1">
                <p className="px-2 text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-500">
                  Torneo
                </p>
                {torneoLinks.map((item) => {
                  const active = activeSection === item.id;
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={(e) => handleLinkClick(e, item.id)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm transition-colors flex items-center gap-3 cursor-pointer ${
                        active
                          ? 'text-white bg-white/[0.08] border border-white/[0.12]'
                          : 'text-zinc-300 hover:text-white hover:bg-white/[0.03]'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                      <span>{item.label}</span>
                    </a>
                  );
                })}
              </div>

              {/* Group: Comunidad */}
              <div className="space-y-1">
                <p className="px-2 text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-500">
                  Comunidad
                </p>
                {comunidadLinks.map((item) => {
                  const active = activeSection === item.id;
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={(e) => handleLinkClick(e, item.id)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm transition-colors flex items-center gap-3 cursor-pointer ${
                        active
                          ? 'text-white bg-white/[0.08] border border-white/[0.12]'
                          : 'text-zinc-300 hover:text-white hover:bg-white/[0.03]'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                      <span>{item.label}</span>
                    </a>
                  );
                })}
                <a
                  href={getSectionPath('bases')}
                  aria-current={isBasesActive ? 'page' : undefined}
                  onClick={(e) => handleLinkClick(e, 'bases')}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm transition-colors flex items-center gap-3 cursor-pointer ${
                    isBasesActive
                      ? 'text-white bg-white/[0.08] border border-white/[0.12]'
                      : 'text-zinc-300 hover:text-white hover:bg-white/[0.03]'
                  }`}
                >
                  <BookOpen className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                  <span>Bases y NotBot</span>
                </a>
              </div>

              {/* Group: Gestión */}
              {hasManagementAccess && (
                <div className="space-y-1">
                  <p className="px-2 text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-500">
                    Gestión
                  </p>
                  {gestionLinks.map((item) => {
                    const active = activeSection === item.id;
                    const Icon = item.icon;
                    return (
                      <a
                        key={item.id}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        onClick={(e) => handleLinkClick(e, item.id)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm transition-colors flex items-center justify-between cursor-pointer ${
                          active
                            ? 'text-white bg-white/[0.08] border border-white/[0.12]'
                            : 'text-zinc-300 hover:text-white hover:bg-white/[0.03]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                          <span>{item.label}</span>
                        </span>
                        {item.badgeCount && item.badgeCount > 0 ? (
                          <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#707ef9] text-white text-[10px] font-semibold tabular-nums inline-flex items-center justify-center">
                            {item.badgeCount}
                          </span>
                        ) : null}
                      </a>
                    );
                  })}
                </div>
              )}

              {/* Account & Install Footer */}
              <div className="pt-3 space-y-2 border-t border-white/[0.08]">
                <PWAInstallButton variant="mobile-menu" />
                {currentUser ? (
                  <>
                    <a
                      href={getSectionPath('cuenta')}
                      onClick={(e) => handleLinkClick(e, 'cuenta')}
                      className="w-full py-3 px-4 rounded-xl border border-white/[0.12] bg-white/[0.03] text-white text-left text-xs font-medium flex items-center justify-between"
                    >
                      <span>Mi Cuenta · {currentUser.displayName}</span>
                      <span className="text-[#9aa5ff]">
                        {ROLE_META[currentUser.role].shortLabel}
                      </span>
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
