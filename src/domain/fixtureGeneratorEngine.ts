import type { DisciplineId, Match, Team } from '../types/tournament.ts';

export type FixtureGroupMode = 'keep_existing' | 'single_league' | 'reshuffle_groups';

export interface FixtureGeneratorOptions {
  disciplineId: DisciplineId;
  temporada: string;
  teams: Team[];
  existingMatches: Match[];
  groupMode: FixtureGroupMode;
  numGroups: number;
  legs: 1 | 2;
  startDate: string; // YYYY-MM-DD
  allowedWeekdays: number[]; // 0=Sun..6=Sat
  timeSlots: string[]; // ['17:30', '18:30', ...]
  courts: string[];
  minDaysBetweenTeamMatches: number;
  seedOffset?: number;
}

export interface FixtureGenerationResult {
  matches: Match[];
  teamGroupAssignments: Record<string, string>;
  unscheduledCount: number;
  conflictsCount: number;
  totalRounds: number;
}

function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoUtc(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (!match) {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

/**
 * Generates balanced round-robin rounds using the Berger circle algorithm.
 * Handles odd counts cleanly via a rotating BYE slot.
 */
function buildRoundRobinRounds(teamIds: string[], legs: 1 | 2): Array<Array<[string, string]>> {
  const list = [...teamIds];
  if (list.length < 2) return [];
  const hasBye = list.length % 2 === 1;
  if (hasBye) list.push('__BYE__');

  const n = list.length;
  const half = n / 2;
  const firstLeg: Array<Array<[string, string]>> = [];
  const rot = list.slice(1);

  for (let round = 0; round < n - 1; round++) {
    const current = [list[0], ...rot];
    const pairings: Array<[string, string]> = [];
    for (let i = 0; i < half; i++) {
      const a = current[i];
      const b = current[n - 1 - i];
      if (a === '__BYE__' || b === '__BYE__') continue;
      // Alternate home/away for fairness
      if ((round + i) % 2 === 0) pairings.push([a, b]);
      else pairings.push([b, a]);
    }
    firstLeg.push(pairings);
    // Rotate clockwise
    const last = rot.pop();
    if (last !== undefined) rot.unshift(last);
  }

  if (legs === 1) return firstLeg;
  const secondLeg = firstLeg.map((round) => round.map(([h, a]): [string, string] => [a, h]));
  return [...firstLeg, ...secondLeg];
}

/**
 * Distributes teams across N groups while spreading teams from the same career/faculty
 * into different groups whenever possible.
 */
function assignBalancedGroups(
  teams: Team[],
  numGroups: number,
  seedOffset = 0
): Record<string, string> {
  const count = Math.max(1, Math.min(8, Math.trunc(numGroups)));
  const groupNames = Array.from({ length: count }, (_, idx) => `Grupo ${String.fromCharCode(65 + idx)}`);

  // Group teams by career first so duplicate careers spread evenly across groups
  const sorted = [...teams].sort((a, b) => {
    const cCmp = (a.carrera || '').localeCompare(b.carrera || '', 'es');
    if (cCmp !== 0) return cCmp;
    return a.nombre.localeCompare(b.nombre, 'es');
  });

  // Deterministic rotation by seedOffset so user can "Re-sortear" cleanly
  const offset = sorted.length > 0 ? ((seedOffset % sorted.length) + sorted.length) % sorted.length : 0;
  const rotated = [...sorted.slice(offset), ...sorted.slice(0, offset)];

  const assignments: Record<string, string> = {};
  rotated.forEach((team, idx) => {
    // Snake draft across groups for balanced group sizes & career spread
    const band = Math.floor(idx / count);
    const pos = idx % count;
    const groupIdx = band % 2 === 0 ? pos : count - 1 - pos;
    assignments[team.id] = groupNames[groupIdx];
  });
  return assignments;
}

/**
 * Generates a complete, format-adjustable fixture avoiding court/time collisions
 * against existing matches across ALL disciplines and enforcing team rest days.
 */
export function generateConflictFreeFixture(
  options: FixtureGeneratorOptions
): FixtureGenerationResult {
  const {
    disciplineId,
    temporada,
    teams,
    existingMatches,
    groupMode,
    numGroups,
    legs,
    startDate,
    allowedWeekdays,
    timeSlots,
    courts,
    minDaysBetweenTeamMatches,
    seedOffset = 0,
  } = options;

  const cleanWeekdays =
    allowedWeekdays.length > 0 ? new Set(allowedWeekdays) : new Set([1, 2, 3, 4, 5]);
  const cleanSlots = timeSlots.length > 0 ? timeSlots : ['18:00', '19:00', '20:00'];
  const cleanCourts = courts.length > 0 ? courts : ['Cancha 1 UFRO'];
  const restDays = Math.max(0, Math.min(14, Math.trunc(minDaysBetweenTeamMatches)));

  // 1. Resolve team -> groupName mapping according to selected format mode
  const teamGroupAssignments: Record<string, string> = {};
  if (groupMode === 'single_league') {
    for (const t of teams) teamGroupAssignments[t.id] = 'Liga Única';
  } else if (groupMode === 'reshuffle_groups') {
    Object.assign(teamGroupAssignments, assignBalancedGroups(teams, numGroups, seedOffset));
  } else {
    for (const t of teams) teamGroupAssignments[t.id] = t.groupName || 'Grupo A';
  }

  // 2. Build pairings per group & interleave by round (Jornada)
  const teamsByGroup = new Map<string, string[]>();
  for (const t of teams) {
    const g = teamGroupAssignments[t.id];
    const list = teamsByGroup.get(g) ?? [];
    list.push(t.id);
    teamsByGroup.set(g, list);
  }

  const groupNames = Array.from(teamsByGroup.keys()).sort();
  const groupRounds = new Map<string, Array<Array<[string, string]>>>();
  let maxRounds = 0;
  for (const g of groupNames) {
    const rounds = buildRoundRobinRounds(teamsByGroup.get(g) ?? [], legs);
    groupRounds.set(g, rounds);
    if (rounds.length > maxRounds) maxRounds = rounds.length;
  }

  // 3. Index existing busy slots across ALL disciplines
  const busyCourtSlots = new Set<string>();
  const teamBusyDays = new Map<string, Set<number>>(); // teamId -> set of UTC day integers

  const dayInt = (iso: string) => Math.floor(parseIsoUtc(iso).getTime() / 86_400_000);
  const addTeamDay = (teamId: string, dInt: number) => {
    const s = teamBusyDays.get(teamId) ?? new Set<number>();
    s.add(dInt);
    teamBusyDays.set(teamId, s);
  };

  for (const m of existingMatches) {
    if (m.status === 'FINALIZADO') continue;
    const f = (m.fecha || '').trim();
    const h = (m.hora || '').trim();
    const c = (m.cancha || '').trim().toLowerCase();
    if (f && h && c) {
      busyCourtSlots.add(`${f}|${h}|${c}`);
    }
    if (f) {
      const d = dayInt(f);
      addTeamDay(m.homeTeamId, d);
      addTeamDay(m.awayTeamId, d);
    }
  }

  const teamCanPlayOnDay = (teamId: string, candidateDay: number): boolean => {
    const days = teamBusyDays.get(teamId);
    if (!days) return true;
    for (const usedDay of days) {
      if (Math.abs(candidateDay - usedDay) < Math.max(1, restDays)) {
        return false;
      }
    }
    return true;
  };

  // 4. Allocate conflict-free (date, time, court) slots round by round
  const baseDate = parseIsoUtc(startDate);
  const baseDayInt = Math.floor(baseDate.getTime() / 86_400_000);
  const generatedMatches: Match[] = [];
  let unscheduledCount = 0;
  let conflictsCount = 0;
  let seq = 1;

  for (let rIdx = 0; rIdx < maxRounds; rIdx++) {
    const jornada = rIdx + 1;
    // Slight progression baseline per round so rounds distribute across weeks naturally
    const roundStartOffset = rIdx * Math.max(1, restDays);

    for (const g of groupNames) {
      const pairings = groupRounds.get(g)?.[rIdx] ?? [];
      for (const [homeTeamId, awayTeamId] of pairings) {
        let assignedFecha = '';
        let assignedHora = '';
        let assignedCancha = '';

        // Search up to 120 calendar days ahead for the earliest conflict-free slot
        outer: for (let offset = roundStartOffset; offset < roundStartOffset + 120; offset++) {
          const candDate = new Date((baseDayInt + offset) * 86_400_000);
          if (!cleanWeekdays.has(candDate.getUTCDay())) continue;

          const candDayInt = baseDayInt + offset;
          if (!teamCanPlayOnDay(homeTeamId, candDayInt) || !teamCanPlayOnDay(awayTeamId, candDayInt)) {
            continue;
          }

          const iso = formatIsoDate(candDate);
          for (const slot of cleanSlots) {
            for (const court of cleanCourts) {
              const key = `${iso}|${slot}|${court.trim().toLowerCase()}`;
              if (!busyCourtSlots.has(key)) {
                assignedFecha = iso;
                assignedHora = slot;
                assignedCancha = court.trim();
                busyCourtSlots.add(key);
                addTeamDay(homeTeamId, candDayInt);
                addTeamDay(awayTeamId, candDayInt);
                break outer;
              }
            }
          }
        }

        if (!assignedFecha) {
          unscheduledCount += 1;
          conflictsCount += 1;
          assignedFecha = formatIsoDate(new Date((baseDayInt + roundStartOffset) * 86_400_000));
          assignedHora = cleanSlots[0];
          assignedCancha = cleanCourts[0];
        }

        generatedMatches.push({
          id: `fx_${temporada}_${disciplineId}_j${jornada}_${seq}_${Date.now().toString(36).slice(-4)}`,
          temporada,
          disciplineId,
          groupName: g,
          fase: 'Grupos',
          jornada,
          fecha: assignedFecha,
          hora: assignedHora,
          cancha: assignedCancha,
          homeTeamId,
          awayTeamId,
          homeScore: 0,
          awayScore: 0,
          status: 'PROGRAMADO',
          periodLabel: '1T',
          clock: '00:00',
          periods: [],
          fouls: { home: 0, away: 0 },
          timeouts: { home: 0, away: 0 },
          events: [],
          refereeId: '',
        });
        seq += 1;
      }
    }
  }

  return {
    matches: generatedMatches,
    teamGroupAssignments,
    unscheduledCount,
    conflictsCount,
    totalRounds: maxRounds,
  };
}
