/**
 * Calendario académico UFRO para NOT F.C (Fútbol 7).
 * - Solo días hábiles: lunes a viernes.
 * - 4 semanas de receso académico al año (2 en el Semestre 1 y 2 en el Semestre 2).
 * - Amistosos de pretemporada programados en días hábiles antes de la Fecha 1.
 */

export interface UfroRecessPeriod {
  id: string;
  semester: 1 | 2;
  startISO: string; // Lunes
  endISO: string;   // Viernes
  label: string;
  detail: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseISODateUTC(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y || 2027, (m || 1) - 1, d || 1));
}

export function formatISODateUTC(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function addCalendarDaysUTC(iso: string, days: number): string {
  const d = parseISODateUTC(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return formatISODateUTC(d);
}

/** 0 = domingo, 1 = lunes, ..., 5 = viernes, 6 = sábado. */
export function getWeekdayUTC(iso: string): number {
  return parseISODateUTC(iso).getUTCDay();
}

export function isWeekdayISO(iso: string): boolean {
  const day = getWeekdayUTC(iso);
  return day >= 1 && day <= 5;
}

/** Encuentra el lunes de la semana ISO dada. */
function mondayOfWeek(iso: string): string {
  const day = getWeekdayUTC(iso);
  const diff = day === 0 ? 1 : day === 6 ? 2 : 1 - day;
  return addCalendarDaysUTC(iso, diff);
}

/**
 * Genera exactamente 4 semanas de receso académico (lunes a viernes):
 * - Semestre 1: 1 semana de pausa lectiva en mayo + 1 semana de receso de término de semestre en julio.
 * - Semestre 2: 1 semana de Fiestas Patrias en septiembre + 1 semana de pausa lectiva en octubre.
 */
export function getUfroRecessPeriods(seasonYear: number): UfroRecessPeriod[] {
  const s1Break1Start = mondayOfWeek(`${seasonYear}-05-10`);
  const s1Break2Start = mondayOfWeek(`${seasonYear}-07-12`);
  const s2Break1Start = mondayOfWeek(`${seasonYear}-09-13`);
  const s2Break2Start = mondayOfWeek(`${seasonYear}-10-25`);

  return [
    {
      id: `recess-s1-1-${seasonYear}`,
      semester: 1,
      startISO: s1Break1Start,
      endISO: addCalendarDaysUTC(s1Break1Start, 4),
      label: 'Receso Académico S1 (Semana 1)',
      detail: 'Pausa lectiva UFRO — Sin programación de partidos.',
    },
    {
      id: `recess-s1-2-${seasonYear}`,
      semester: 1,
      startISO: s1Break2Start,
      endISO: addCalendarDaysUTC(s1Break2Start, 4),
      label: 'Receso Académico S1 (Semana 2)',
      detail: 'Pausa de término de Semestre 1 — Sin programación de partidos.',
    },
    {
      id: `recess-s2-1-${seasonYear}`,
      semester: 2,
      startISO: s2Break1Start,
      endISO: addCalendarDaysUTC(s2Break1Start, 4),
      label: 'Receso Académico S2 (Fiestas Patrias)',
      detail: 'Receso universitario de septiembre — Sin programación de partidos.',
    },
    {
      id: `recess-s2-2-${seasonYear}`,
      semester: 2,
      startISO: s2Break2Start,
      endISO: addCalendarDaysUTC(s2Break2Start, 4),
      label: 'Receso Académico S2 (Semana 2)',
      detail: 'Pausa lectiva UFRO de octubre — Sin programación de partidos.',
    },
  ];
}

export function getUfroRecessForDate(iso: string): UfroRecessPeriod | null {
  const year = Number(iso.slice(0, 4));
  if (!Number.isFinite(year)) return null;
  const periods = getUfroRecessPeriods(year);
  return periods.find((p) => iso >= p.startISO && iso <= p.endISO) ?? null;
}

export function isUfroRecessDate(iso: string): boolean {
  return getUfroRecessForDate(iso) !== null;
}

export function isValidUfroMatchday(iso: string): boolean {
  return isWeekdayISO(iso) && !isUfroRecessDate(iso);
}

/**
 * Ajusta cualquier fecha al día hábil lectivo UFRO más cercano (lunes–viernes, fuera de las 4 semanas de receso).
 */
export function snapToUfroMatchday(
  iso: string,
  preferredDir: 1 | -1 = 1
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  if (isValidUfroMatchday(iso)) return iso;
  let candidate = iso;
  for (let i = 0; i < 45; i++) {
    candidate = addCalendarDaysUTC(candidate, preferredDir);
    if (isValidUfroMatchday(candidate)) return candidate;
  }
  // Fallback opposite direction
  candidate = iso;
  for (let i = 0; i < 45; i++) {
    candidate = addCalendarDaysUTC(candidate, preferredDir === 1 ? -1 : 1);
    if (isValidUfroMatchday(candidate)) return candidate;
  }
  return iso;
}

/** Avanza N días hábiles lectivos (saltando fines de semana y recesos). */
export function addUfroMatchdays(iso: string, count: number): string {
  const dir = count >= 0 ? 1 : -1;
  let remaining = Math.abs(count);
  let cursor = iso;
  while (remaining > 0) {
    cursor = addCalendarDaysUTC(cursor, dir);
    if (isValidUfroMatchday(cursor)) remaining -= 1;
  }
  return cursor;
}

/** Fechas de pretemporada (3 amistosos opcionales en lunes–viernes antes de la Fecha 1). */
export function getPreseasonFriendlyDates(seasonYear: number): string[] {
  const f1 = snapToUfroMatchday(`${seasonYear}-03-03`, 1);
  const f2 = snapToUfroMatchday(`${seasonYear}-03-05`, 1);
  const f3 = snapToUfroMatchday(`${seasonYear}-03-09`, 1);
  const unique = Array.from(new Set([f1, f2, f3])).sort();
  return unique.length >= 3
    ? unique
    : [f1, addUfroMatchdays(f1, 2), addUfroMatchdays(f1, 4)];
}

export function getWeekdayShortLabelEs(iso: string): string {
  const day = getWeekdayUTC(iso);
  const labels = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return labels[day] ?? '';
}

export function isWeekendISO(iso: string): boolean {
  return !isWeekdayISO(iso);
}

/**
 * Ventana de transferencias de inicio de año (pretemporada):
 * abre al inicio de la temporada y cierra exactamente 1 semana antes de la Fecha 1.
 */
export function getOpeningTransferWindowDates(seasonYear: number): {
  startISO: string;
  endISO: string;
  leagueKickoffISO: string;
} {
  const startISO = snapToUfroMatchday(`${seasonYear}-03-01`, 1);
  const leagueKickoffISO = snapToUfroMatchday(`${seasonYear}-03-15`, 1);
  const rawEnd = addCalendarDaysUTC(leagueKickoffISO, -7);
  return {
    startISO,
    endISO: rawEnd >= startISO ? rawEnd : startISO,
    leagueKickoffISO,
  };
}

