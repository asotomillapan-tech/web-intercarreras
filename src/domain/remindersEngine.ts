import { DISCIPLINES, DISCIPLINE_MAP } from '../data/ufroSeed.ts';
import type { Match, Team, TournamentState } from '../types/tournament.ts';

export const REMINDERS_STORAGE_KEY = 'ufro_intercarreras_reminders_v1';

export interface ReminderPreferences {
  enabled: boolean;
  minutesBefore: 15 | 30 | 60;
  notifyRegistrationWindows: boolean;
  localFavoriteTeamIds: string[];
  notifiedKeys: string[];
}

export const DEFAULT_REMINDER_PREFERENCES: ReminderPreferences = {
  enabled: false,
  minutesBefore: 30,
  notifyRegistrationWindows: true,
  localFavoriteTeamIds: [],
  notifiedKeys: [],
};

export interface ScheduledReminderItem {
  key: string;
  kind: 'match' | 'registration' | 'launch';
  title: string;
  detail: string;
  location: string;
  startsAtMs: number;
  minutesUntilStart: number;
  isDueNow: boolean;
  matchId?: string;
}

export function loadReminderPreferences(): ReminderPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_REMINDER_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_REMINDER_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<ReminderPreferences>;
    const minutesBefore =
      parsed.minutesBefore === 15 || parsed.minutesBefore === 30 || parsed.minutesBefore === 60
        ? parsed.minutesBefore
        : 30;
    return {
      enabled: Boolean(parsed.enabled),
      minutesBefore,
      notifyRegistrationWindows:
        typeof parsed.notifyRegistrationWindows === 'boolean'
          ? parsed.notifyRegistrationWindows
          : true,
      localFavoriteTeamIds: Array.isArray(parsed.localFavoriteTeamIds)
        ? parsed.localFavoriteTeamIds.filter((id): id is string => typeof id === 'string').slice(0, 40)
        : [],
      notifiedKeys: Array.isArray(parsed.notifiedKeys)
        ? parsed.notifiedKeys.filter((k): k is string => typeof k === 'string').slice(-100)
        : [],
    };
  } catch {
    return { ...DEFAULT_REMINDER_PREFERENCES };
  }
}

export function saveReminderPreferences(prefs: ReminderPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      REMINDERS_STORAGE_KEY,
      JSON.stringify({
        ...prefs,
        localFavoriteTeamIds: prefs.localFavoriteTeamIds.slice(0, 40),
        notifiedKeys: prefs.notifiedKeys.slice(-100),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function parseMatchStartMs(match: Pick<Match, 'fecha' | 'hora'>): number | null {
  const rawDate = (match.fecha || '').trim();
  if (!rawDate) return null;
  let isoDate = rawDate;
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(rawDate);
  if (dmy) {
    isoDate = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const timeMatch = /^(\d{1,2}):(\d{2})/.exec((match.hora || '').trim());
  const hhmm = timeMatch
    ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`
    : '18:00';
  const ms = Date.parse(`${isoDate}T${hhmm}:00`);
  return Number.isFinite(ms) ? ms : null;
}

export function computeUpcomingReminderItems(params: {
  state: TournamentState;
  favoriteTeamIds: string[];
  minutesBefore: number;
  notifyRegistrationWindows: boolean;
  nowMs?: number;
}): ScheduledReminderItem[] {
  const {
    state,
    favoriteTeamIds,
    minutesBefore,
    notifyRegistrationWindows,
    nowMs = Date.now(),
  } = params;

  const favSet = new Set(favoriteTeamIds);
  const teamMap = new Map<string, Team>(state.teams.map((t) => [t.id, t]));
  const items: ScheduledReminderItem[] = [];

  // 1. Upcoming matches for followed teams
  for (const m of state.matches) {
    if (m.status !== 'PROGRAMADO') continue;
    if (favSet.size > 0 && !favSet.has(m.homeTeamId) && !favSet.has(m.awayTeamId)) continue;
    const startMs = parseMatchStartMs(m);
    if (!startMs) continue;
    const diffMin = Math.round((startMs - nowMs) / 60000);
    if (diffMin < -10 || diffMin > 60 * 24 * 14) continue; // next 14 days

    const home = teamMap.get(m.homeTeamId)?.nombre ?? m.homeTeamId;
    const away = teamMap.get(m.awayTeamId)?.nombre ?? m.awayTeamId;
    const disc = DISCIPLINE_MAP[m.disciplineId]?.nombreCorto ?? m.disciplineId;

    items.push({
      key: `match:${m.id}:${m.fecha}:${m.hora}`,
      kind: 'match',
      title: `${home} vs ${away}`,
      detail: `${disc} · ${m.fecha} ${m.hora} · ${m.cancha}`,
      location: `${m.cancha}, Campus Andrés Bello UFRO, Temuco`,
      startsAtMs: startMs,
      minutesUntilStart: diffMin,
      isDueNow: diffMin >= 0 && diffMin <= minutesBefore,
      matchId: m.id,
    });
  }

  // 2. Open registration windows & season launch kickoff
  if (notifyRegistrationWindows) {
    const openDiscs = DISCIPLINES.filter((d) => state.configs[d.id]?.inscripcionesAbiertas);
    if (openDiscs.length > 0) {
      items.push({
        key: `reg-open:${state.temporada}:${openDiscs.length}`,
        kind: 'registration',
        title: `Inscripciones ${state.temporada} abiertas (${openDiscs.length} disciplinas)`,
        detail: `${openDiscs.map((d) => d.nombreCorto).slice(0, 4).join(', ')}${
          openDiscs.length > 4 ? ' y más' : ''
        }`,
        location: 'Plataforma Oficial Intercarreras UFRO',
        startsAtMs: nowMs,
        minutesUntilStart: 0,
        isDueNow: true,
      });
    }

    if (state.seasonLaunchDateISO) {
      const launchMs = Date.parse(state.seasonLaunchDateISO);
      if (Number.isFinite(launchMs) && launchMs > nowMs) {
        const diffMin = Math.round((launchMs - nowMs) / 60000);
        items.push({
          key: `launch:${state.temporada}:${state.seasonLaunchDateISO}`,
          kind: 'launch',
          title: `Lanzamiento Intercarreras UFRO ${state.temporada}`,
          detail: `Puntapié inicial programado · ${new Date(launchMs).toLocaleDateString('es-CL', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}`,
          location: 'Campus Andrés Bello, Universidad de La Frontera, Temuco',
          startsAtMs: launchMs,
          minutesUntilStart: diffMin,
          isDueNow: diffMin >= 0 && diffMin <= 60 * 24,
        });
      }
    }
  }

  items.sort((a, b) => a.startsAtMs - b.startsAtMs);
  return items;
}

function formatIcsUtcTimestamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function escapeIcsText(value: string): string {
  return (value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Generates an RFC 5545 .ics calendar invite with a built-in alarm so mobile users
 * receive native OS calendar reminders (works seamlessly on iOS Safari & Android).
 */
export function buildIcsCalendarContent(params: {
  uid: string;
  title: string;
  description: string;
  location: string;
  startsAtMs: number;
  durationMinutes?: number;
  alarmMinutesBefore?: number;
}): string {
  const durationMs = (params.durationMinutes ?? 60) * 60 * 1000;
  const alarmMin = Math.max(5, Math.min(180, params.alarmMinutesBefore ?? 30));
  const nowStr = formatIcsUtcTimestamp(Date.now());
  const startStr = formatIcsUtcTimestamp(params.startsAtMs);
  const endStr = formatIcsUtcTimestamp(params.startsAtMs + durationMs);

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Intercarreras UFRO//Recordatorios Oficiales//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(params.uid)}@intercarreras.ufro.cl`,
    `DTSTAMP:${nowStr}`,
    `DTSTART:${startStr}`,
    `DTEND:${endStr}`,
    `SUMMARY:${escapeIcsText(params.title)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    `LOCATION:${escapeIcsText(params.location)}`,
    'BEGIN:VALARM',
    `TRIGGER:-PT${alarmMin}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:Recordatorio Intercarreras UFRO: ${escapeIcsText(params.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function triggerIcsDownload(filename: string, content: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
