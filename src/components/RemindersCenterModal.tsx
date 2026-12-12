import { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import {
  buildIcsCalendarContent,
  computeUpcomingReminderItems,
  triggerIcsDownload,
  type ReminderPreferences,
} from '../domain/remindersEngine';
import type { AppUserProfile, TournamentState } from '../types/tournament';
import { TeamCrest } from './TeamCrest';

interface RemindersCenterModalProps {
  open: boolean;
  state: TournamentState;
  currentUser: AppUserProfile | null;
  preferences: ReminderPreferences;
  onUpdatePreferences: (next: ReminderPreferences) => void;
  onToggleAccountFavoriteTeam?: (teamId: string) => void;
  onClose: () => void;
}

export function RemindersCenterModal({
  open,
  state,
  currentUser,
  preferences,
  onUpdatePreferences,
  onToggleAccountFavoriteTeam,
  onClose,
}: RemindersCenterModalProps) {
  const [teamSearch, setTeamSearch] = useState('');
  const [permissionState, setPermissionState] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const [testSent, setTestSent] = useState(false);

  const mergedFavoriteIds = useMemo(() => {
    const set = new Set<string>(preferences.localFavoriteTeamIds);
    for (const id of currentUser?.favoriteTeamIds ?? []) set.add(id);
    return Array.from(set);
  }, [preferences.localFavoriteTeamIds, currentUser?.favoriteTeamIds]);

  const upcomingReminders = useMemo(
    () =>
      computeUpcomingReminderItems({
        state,
        favoriteTeamIds: mergedFavoriteIds,
        minutesBefore: preferences.minutesBefore,
        notifyRegistrationWindows: preferences.notifyRegistrationWindows,
      }),
    [state, mergedFavoriteIds, preferences.minutesBefore, preferences.notifyRegistrationWindows]
  );

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    const list = state.teams.filter((t) => {
      if (!q) return true;
      return `${t.nombre} ${t.sigla} ${t.carrera} ${DISCIPLINE_MAP[t.disciplineId]?.nombreCorto ?? ''}`
        .toLowerCase()
        .includes(q);
    });
    return list.slice(0, 18);
  }, [state.teams, teamSearch]);

  if (!open) return null;

  const handleEnableBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onUpdatePreferences({ ...preferences, enabled: true });
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermissionState(result);
      onUpdatePreferences({ ...preferences, enabled: true });
      if (result === 'granted') {
        try {
          new Notification(`Recordatorios Intercarreras ${state.temporada} activados`, {
            body: `Te avisaremos ${preferences.minutesBefore} minutos antes de los partidos de tus equipos favoritos.`,
            icon: '/pwa-192x192.png',
          });
          setTestSent(true);
          window.setTimeout(() => setTestSent(false), 3000);
        } catch {
          // ServiceWorker-only browsers fall back cleanly to in-app alerts
        }
      }
    } catch {
      onUpdatePreferences({ ...preferences, enabled: true });
    }
  };

  const handleToggleTeam = (teamId: string) => {
    if (currentUser && onToggleAccountFavoriteTeam) {
      onToggleAccountFavoriteTeam(teamId);
    }
    const exists = preferences.localFavoriteTeamIds.includes(teamId);
    const nextIds = exists
      ? preferences.localFavoriteTeamIds.filter((id) => id !== teamId)
      : [...preferences.localFavoriteTeamIds, teamId];
    onUpdatePreferences({ ...preferences, localFavoriteTeamIds: nextIds });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Centro de recordatorios de partidos e inscripciones"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[88vh] rounded-3xl bg-[#0c0d13] border border-white/[0.12] shadow-2xl shadow-black/90 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#a5b0ff] flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5" />
              <span>Avisos PWA y Calendario · Temporada {state.temporada}</span>
            </p>
            <h2 className="text-xl font-medium text-white">
              Recordatorios de Partidos e Inscripciones
            </h2>
            <p className="text-xs text-zinc-400">
              Recibe alertas antes de los partidos de tus equipos favoritos y al abrir ventanas de
              inscripción o transferencias.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar recordatorios"
            className="p-2 rounded-full border border-white/[0.1] text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Activation & Timing Controls */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#08090f] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-white">Alertas automáticas activas</p>
                <p className="text-xs text-zinc-400">
                  {permissionState === 'granted'
                    ? 'Notificaciones del navegador autorizadas y avisos en pantalla activos.'
                    : permissionState === 'denied'
                    ? 'Permiso de notificación bloqueado en el navegador; recibirás avisos dentro de la app y puedes exportar al calendario (.ics).'
                    : 'Activa notificaciones para recibir avisos previos en tu teléfono o computador.'}
                </p>
              </div>
              {preferences.enabled ? (
                <button
                  type="button"
                  onClick={() => onUpdatePreferences({ ...preferences, enabled: false })}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs font-medium cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{testSent ? 'Aviso de prueba enviado' : 'Activados (Pausar)'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleEnableBrowserNotifications()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-xs font-medium cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Activar recordatorios</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/[0.07]">
              <div className="space-y-1.5">
                <p className="text-xs text-zinc-400">Anticipación antes del partido</p>
                <div className="flex items-center gap-1.5">
                  {([15, 30, 60] as const).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        onUpdatePreferences({ ...preferences, minutesBefore: mins })
                      }
                      className={`px-3 py-1.5 rounded-full text-xs font-medium tabular-nums border cursor-pointer transition-colors ${
                        preferences.minutesBefore === mins
                          ? 'bg-white text-[#050507] border-white'
                          : 'bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-white'
                      }`}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer self-end pb-1">
                <input
                  type="checkbox"
                  checked={preferences.notifyRegistrationWindows}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...preferences,
                      notifyRegistrationWindows: e.target.checked,
                    })
                  }
                  className="rounded border-white/20 bg-[#050507] text-[#707ef9]"
                />
                <span>Avisar apertura/cierre de inscripciones y lanzamiento {state.temporada}</span>
              </label>
            </div>
          </div>

          {/* Upcoming Reminders + 1-Tap .ics Calendar Export */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#a5b0ff]" />
                <span>Próximos avisos programados ({upcomingReminders.length})</span>
              </h3>
            </div>

            {upcomingReminders.length === 0 ? (
              <p className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 text-xs text-zinc-400">
                No hay partidos programados en los próximos 14 días para tus equipos seleccionados.
                Apenas se fije el calendario {state.temporada}, tus avisos aparecerán aquí.
              </p>
            ) : (
              <div className="space-y-2">
                {upcomingReminders.slice(0, 6).map((item) => (
                  <div
                    key={item.key}
                    className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-zinc-400 truncate">{item.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const ics = buildIcsCalendarContent({
                          uid: item.key,
                          title: item.title,
                          description: `${item.detail} · Campeonato Intercarreras UFRO`,
                          location: item.location,
                          startsAtMs: item.startsAtMs,
                          alarmMinutesBefore: preferences.minutesBefore,
                        });
                        triggerIcsDownload(
                          `intercarreras-${item.kind}-${state.temporada}.ics`,
                          ics
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/[0.14] hover:bg-white/[0.08] text-[11px] text-zinc-200 cursor-pointer shrink-0"
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-[#a5b0ff]" />
                      <span>Guardar en calendario (.ics)</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Favorite Teams Selector */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-white flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-300" />
                <span>Equipos favoritos ({mergedFavoriteIds.length})</span>
              </h3>
              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder="Buscar equipo o carrera..."
                  className="w-full rounded-full bg-[#050507] border border-white/[0.1] pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]"
                />
              </div>
            </div>

            {filteredTeams.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No hay equipos registrados en la temporada activa aún. Puedes activar el aviso de
                apertura de inscripciones arriba.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {filteredTeams.map((team) => {
                  const isFav = mergedFavoriteIds.includes(team.id);
                  return (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() => handleToggleTeam(team.id)}
                      className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        isFav
                          ? 'bg-[#707ef9]/15 border-[#707ef9]/45 text-white'
                          : 'bg-white/[0.02] border-white/[0.08] text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <TeamCrest
                          escudo={team.escudo}
                          sigla={team.sigla}
                          nombre={team.nombre}
                          size="xs"
                          surface="dark"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{team.nombre}</p>
                          <p className="text-[10px] text-zinc-500 truncate">
                            {DISCIPLINE_MAP[team.disciplineId]?.nombreCorto}
                          </p>
                        </div>
                      </div>
                      <Star
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isFav ? 'text-amber-300 fill-amber-300' : 'text-zinc-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
