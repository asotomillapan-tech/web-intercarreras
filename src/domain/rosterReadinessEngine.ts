import { DISCIPLINE_MAP } from '../data/ufroSeed.ts';
import { computeMatchDisciplineAlerts } from './disciplineAlertsEngine.ts';
import type {
  DisciplineFormatConfig,
  Match,
  Player,
  Team,
} from '../types/tournament.ts';

export type ReadinessTrafficLight = 'green' | 'yellow' | 'red';

export interface PlayerReadinessItem {
  playerId: string;
  fullName: string;
  dorsal: number;
  fotoUrl?: string;
  esSeleccionadoUfro: boolean;
  status: ReadinessTrafficLight;
  blockers: string[];
  warnings: string[];
  hasPhoto: boolean;
  hasRut: boolean;
  hasBirthDate: boolean;
  hasInstitutionalEmail: boolean;
  hasValidUniqueDorsal: boolean;
}

export interface TeamRosterReadinessReport {
  teamId: string;
  teamName: string;
  totalPlayers: number;
  readyCount: number;
  warningCount: number;
  blockedCount: number;
  readinessPct: number;
  overallStatus: ReadinessTrafficLight;
  seleccionadosCount: number;
  maxSeleccionados: number;
  teamBlockers: string[];
  teamWarnings: string[];
  players: PlayerReadinessItem[];
}

function isLikelyUfroEmail(email?: string): boolean {
  const clean = (email || '').trim().toLowerCase();
  if (!clean || !clean.includes('@')) return false;
  return clean.endsWith('@ufromail.cl') || clean.endsWith('@ufro.cl');
}

function hasAnyEmail(email?: string): boolean {
  const clean = (email || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

/**
 * Evaluates a team's roster for pre-tournament eligibility ("Semáforo de Habilitación").
 * Checks per player: official photo, RUT, birth date, UFRO institutional email, unique valid dorsal,
 * and active disciplinary suspensions. Also validates team-level quotas (max seleccionados UFRO).
 */
export function computeTeamRosterReadiness(params: {
  team: Team;
  teamPlayers: Player[];
  seasonMatches: Match[];
  disciplineConfig?: DisciplineFormatConfig;
}): TeamRosterReadinessReport {
  const { team, teamPlayers, seasonMatches, disciplineConfig } = params;

  // Count dorsals to flag duplicates
  const dorsalCounts = new Map<number, number>();
  for (const p of teamPlayers) {
    const d = Number(p.dorsal);
    if (Number.isInteger(d) && d > 0) {
      dorsalCounts.set(d, (dorsalCounts.get(d) ?? 0) + 1);
    }
  }

  // Evaluate disciplinary suspensions using a synthetic upcoming match for this team
  const syntheticMatch: Match = {
    id: '__readiness_check__',
    disciplineId: team.disciplineId,
    groupName: team.groupName || 'Grupo A',
    fase: 'Grupos',
    jornada: 99,
    homeTeamId: team.id,
    awayTeamId: '__opponent__',
    homeScore: 0,
    awayScore: 0,
    status: 'PROGRAMADO',
    fecha: '2099-12-31',
    hora: '23:59',
    cancha: '',
    periodLabel: '',
    clock: '',
    periods: [],
    fouls: { home: 0, away: 0 },
    timeouts: { home: 0, away: 0 },
    refereeId: '',
    events: [],
  };
  const { byPlayerId: disciplineAlertsByPlayer } = computeMatchDisciplineAlerts({
    targetMatch: syntheticMatch,
    seasonMatches,
    matchPlayers: teamPlayers,
  });

  const players: PlayerReadinessItem[] = [];
  let readyCount = 0;
  let warningCount = 0;
  let blockedCount = 0;
  let seleccionadosCount = 0;

  for (const p of teamPlayers) {
    if (p.esSeleccionadoUfro) seleccionadosCount += 1;
    const blockers: string[] = [];
    const warnings: string[] = [];

    const hasPhoto = Boolean((p.fotografia || '').trim().length > 0);
    const hasRut = Boolean((p.rut || '').trim().length >= 7);
    const hasBirthDate = Boolean((p.fechaNacimiento || '').trim().length >= 8);
    const emailRaw = (p.correoInstitucional || '').trim();
    const hasEmail = hasAnyEmail(emailRaw);
    const hasUfroEmail = isLikelyUfroEmail(emailRaw);
    const dorsalNum = Number(p.dorsal);
    const dorsalValid = Number.isInteger(dorsalNum) && dorsalNum >= 1 && dorsalNum <= 99;
    const dorsalDuplicate = dorsalValid && (dorsalCounts.get(dorsalNum) ?? 0) > 1;
    const hasValidUniqueDorsal = dorsalValid && !dorsalDuplicate;

    if (!hasRut) blockers.push('Falta RUT');
    if (!hasBirthDate) blockers.push('Falta fecha de nacimiento');
    if (!hasEmail) {
      blockers.push('Falta correo institucional');
    } else if (!hasUfroEmail) {
      warnings.push('Correo no es @ufromail.cl / @ufro.cl');
    }
    if (!dorsalValid) {
      blockers.push('Dorsal inválido (1–99)');
    } else if (dorsalDuplicate) {
      blockers.push(`Dorsal #${dorsalNum} duplicado en el plantel`);
    }
    if (!hasPhoto) {
      warnings.push('Sin fotografía para verificación en cancha');
    }

    const discAlert = disciplineAlertsByPlayer[p.id];
    if (discAlert?.severity === 'suspended') {
      blockers.push(discAlert.shortBadge);
    } else if (discAlert?.severity === 'warning') {
      warnings.push(discAlert.shortBadge);
    }

    let status: ReadinessTrafficLight = 'green';
    if (blockers.length > 0) {
      status = 'red';
      blockedCount += 1;
    } else if (warnings.length > 0) {
      status = 'yellow';
      warningCount += 1;
    } else {
      readyCount += 1;
    }

    players.push({
      playerId: p.id,
      fullName: `${p.nombre} ${p.apellidoPaterno}`.trim(),
      dorsal: dorsalNum,
      fotoUrl: p.fotografia,
      esSeleccionadoUfro: Boolean(p.esSeleccionadoUfro),
      status,
      blockers,
      warnings,
      hasPhoto,
      hasRut,
      hasBirthDate,
      hasInstitutionalEmail: hasUfroEmail,
      hasValidUniqueDorsal,
    });
  }

  // Sort red first, then yellow, then green, then by dorsal
  const statusWeight: Record<ReadinessTrafficLight, number> = { red: 0, yellow: 1, green: 2 };
  players.sort((a, b) => {
    if (statusWeight[a.status] !== statusWeight[b.status]) {
      return statusWeight[a.status] - statusWeight[b.status];
    }
    return a.dorsal - b.dorsal;
  });

  const disciplineMeta = DISCIPLINE_MAP[disciplineConfig?.disciplineId ?? team.disciplineId];
  const maxSeleccionados = disciplineMeta?.maxSeleccionadosPorEquipo ?? 2;
  const minPlayers = disciplineMeta?.minJugadores ?? 5;
  const maxPlayers = disciplineMeta?.maxJugadores ?? 18;

  const teamBlockers: string[] = [];
  const teamWarnings: string[] = [];

  if (teamPlayers.length < minPlayers) {
    teamBlockers.push(
      `Plantel por debajo del mínimo reglamentario (${teamPlayers.length}/${minPlayers} jugadores).`
    );
  }
  if (teamPlayers.length > maxPlayers) {
    teamBlockers.push(
      `Plantel supera el máximo permitido (${teamPlayers.length}/${maxPlayers} jugadores).`
    );
  }
  if (seleccionadosCount > maxSeleccionados) {
    teamBlockers.push(
      `Excede cupo de Seleccionados UFRO (${seleccionadosCount}/${maxSeleccionados}).`
    );
  }
  if (blockedCount > 0) {
    teamWarnings.push(
      `${blockedCount} jugador${blockedCount === 1 ? '' : 'es'} con requisitos bloqueantes antes de jugar.`
    );
  }

  const totalPlayers = teamPlayers.length;
  const readinessPct =
    totalPlayers === 0 ? 0 : Math.round((readyCount / totalPlayers) * 100);

  let overallStatus: ReadinessTrafficLight = 'green';
  if (teamBlockers.length > 0 || blockedCount > 0 || totalPlayers === 0) {
    overallStatus = 'red';
  } else if (warningCount > 0 || teamWarnings.length > 0) {
    overallStatus = 'yellow';
  }

  return {
    teamId: team.id,
    teamName: team.nombre,
    totalPlayers,
    readyCount,
    warningCount,
    blockedCount,
    readinessPct,
    overallStatus,
    seleccionadosCount,
    maxSeleccionados,
    teamBlockers,
    teamWarnings,
    players,
  };
}
