import type { Team } from '../../types/tournament';
import type {
  DtBoardObjective,
  DtCareerState,
  DtClub,
  DtDevelopmentPlanId,
  DtExternalClubCandidate,
  DtFcIqRole,
  DtJobApplicationResult,
  DtJobOffer,
  DtKeyMoment,
  DtKeyMomentOption,
  DtMatch,
  DtPlayer,
  DtPlayerAttributes,
  DtPlayerDevelopmentPlan,
  DtScoutAssignment,
  DtStaffMember,
  DtStaffRole,
  DtStartScenarioId,
  DtYouthProspect,
} from './types';
import { addCalendarDaysUTC, snapToUfroMatchday } from './ufroCalendar';

// ──────────────────────────────────────────────────────────────────────────
// 1. Escenarios de inicio de carrera
// ──────────────────────────────────────────────────────────────────────────

export interface DtScenarioMeta {
  id: DtStartScenarioId;
  title: string;
  subtitle: string;
  badge: string;
  budgetMult: number;
  boardDelta: number;
  fanDelta: number;
  reputationDelta: number;
  defaultDiscipline: 'f7-h' | 'f7-m';
  extraYouthProspects: number;
}

export const DT_SCENARIOS: DtScenarioMeta[] = [
  {
    id: 'STANDARD',
    title: 'Estándar UFRO',
    subtitle: 'Arranque equilibrado con el presupuesto y plantilla real de tu carrera.',
    badge: 'Clásico',
    budgetMult: 1,
    boardDelta: 0,
    fanDelta: 0,
    reputationDelta: 0,
    defaultDiscipline: 'f7-h',
    extraYouthProspects: 0,
  },
  {
    id: 'CRISIS',
    title: 'Club en crisis',
    subtitle: 'Directiva tensa, -30% presupuesto y vestuario golpeado. Si salvas la categoría, disparas tu reputación.',
    badge: 'Difícil',
    budgetMult: 0.7,
    boardDelta: -22,
    fanDelta: -18,
    reputationDelta: 6,
    defaultDiscipline: 'f7-h',
    extraYouthProspects: 0,
  },
  {
    id: 'CANTERA',
    title: 'Cantera pura',
    subtitle: 'Presupuesto ajustado pero academia reforzada con 4 mechones élite listos para debutar.',
    badge: 'Proyecto',
    budgetMult: 0.82,
    boardDelta: 4,
    fanDelta: 8,
    reputationDelta: 2,
    defaultDiscipline: 'f7-h',
    extraYouthProspects: 3,
  },
  {
    id: 'FEMENINO',
    title: 'Proyecto F7 Mujeres',
    subtitle: 'Impulsa el plantel femenino con respaldo de la facultad y foco en potenciar figuras jóvenes.',
    badge: 'F7 Mujeres',
    budgetMult: 1.15,
    boardDelta: 10,
    fanDelta: 12,
    reputationDelta: 3,
    defaultDiscipline: 'f7-m',
    extraYouthProspects: 2,
  },
];

export function getScenarioMeta(id?: DtStartScenarioId): DtScenarioMeta {
  return DT_SCENARIOS.find((s) => s.id === id) ?? DT_SCENARIOS[0];
}

// ──────────────────────────────────────────────────────────────────────────
// 2. Cuerpo Técnico (Staff ★1–★5)
// ──────────────────────────────────────────────────────────────────────────

const STAFF_NAMES_BY_ROLE: Record<DtStaffRole, string[]> = {
  FISICO: ['Prof. Diego Valenzuela', 'Prof. Camila Muñoz', 'Prof. Rodrigo Paredes', 'Prof. Javiera Soto', 'Prof. Nicolás Fuentes'],
  ASISTENTE: ['AT Matías Reyes', 'AT Valentina Araya', 'AT Sebastián Lagos', 'AT Fernanda Bravo', 'AT Cristóbal Tapia'],
  KINESIOLOGO: ['Klgo. Lucas Herrera', 'Klga. Sofía Riquelme', 'Klgo. Benjamín Castro', 'Klga. Martina Vera', 'Klgo. Tomás Sepúlveda'],
  OJEADOR: ['Scout Esteban Molina', 'Scout Antonia Vargas', 'Scout Ignacio Silva', 'Scout Daniela Núñez', 'Scout Gabriel Ortiz'],
};

const STAFF_SPECIALTY_BY_ROLE: Record<DtStaffRole, string> = {
  FISICO: 'Recupera Ritmo y Energía entre semanas',
  ASISTENTE: 'Sube Familiaridad Táctica y sinergia de roles',
  KINESIOLOGO: 'Reduce días de lesión y riesgo de fatiga',
  OJEADOR: 'Acelera informes de mercado y mejora la cantera',
};

const STAFF_UPGRADE_COSTS: Record<number, number> = {
  1: 110_000,
  2: 220_000,
  3: 390_000,
  4: 640_000,
  5: 0,
};

export const STAFF_ROLE_LABELS: Record<DtStaffRole, string> = {
  FISICO: 'Preparador Físico',
  ASISTENTE: 'Asistente Táctico',
  KINESIOLOGO: 'Kinesiólogo',
  OJEADOR: 'Ojeador Jefe',
};

export function buildDefaultStaff(divisionLevel: 1 | 2 | 3 = 1): DtStaffMember[] {
  const baseStars: 1 | 2 | 3 = divisionLevel === 1 ? 2 : divisionLevel === 2 ? 2 : 1;
  const roles: DtStaffRole[] = ['FISICO', 'ASISTENTE', 'KINESIOLOGO', 'OJEADOR'];
  return roles.map((role, idx) => ({
    id: `staff-${role.toLowerCase()}`,
    role,
    name: STAFF_NAMES_BY_ROLE[role][Math.min(baseStars - 1, 4)],
    stars: idx === 1 && divisionLevel === 1 ? (3 as const) : baseStars,
    specialty: STAFF_SPECIALTY_BY_ROLE[role],
    upgradeCostClp: STAFF_UPGRADE_COSTS[idx === 1 && divisionLevel === 1 ? 3 : baseStars] ?? 180_000,
  }));
}

export function getStaffStars(state: Pick<DtCareerState, 'staff'>, role: DtStaffRole): number {
  const member = state.staff?.find((s) => s.role === role);
  return member?.stars ?? 1;
}

export function upgradeStaffMember(
  state: DtCareerState,
  role: DtStaffRole
): { ok: boolean; reason?: string; state: DtCareerState } {
  const staff = state.staff?.length ? [...state.staff] : buildDefaultStaff(
    state.clubs.find((c) => c.id === state.userClubId)?.divisionLevel ?? 1
  );
  const idx = staff.findIndex((s) => s.role === role);
  if (idx < 0) return { ok: false, reason: 'Cargo técnico no encontrado.', state };
  const current = staff[idx];
  if (current.stars >= 5) {
    return { ok: false, reason: `${STAFF_ROLE_LABELS[role]} ya está al nivel máximo (★5).`, state };
  }
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return { ok: false, reason: 'Club no encontrado.', state };
  const cost = current.upgradeCostClp || STAFF_UPGRADE_COSTS[current.stars] || 200_000;
  if (userClub.budget < cost) {
    return { ok: false, reason: `Presupuesto insuficiente (requiere $${cost.toLocaleString('es-CL')}).`, state };
  }

  const nextStars = (current.stars + 1) as 1 | 2 | 3 | 4 | 5;
  staff[idx] = {
    ...current,
    stars: nextStars,
    name: STAFF_NAMES_BY_ROLE[role][nextStars - 1],
    upgradeCostClp: STAFF_UPGRADE_COSTS[nextStars] ?? 0,
  };

  return {
    ok: true,
    state: {
      ...state,
      staff,
      clubs: state.clubs.map((c) =>
        c.id === userClub.id ? { ...c, budget: Math.max(0, c.budget - cost) } : c
      ),
    },
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 3. Roles Tácticos, Afinidad y Familiaridad
// ──────────────────────────────────────────────────────────────────────────

export interface DtRoleMeta {
  id: DtFcIqRole;
  label: string;
  shortLabel: string;
  group: 'ARQ' | 'DEF' | 'MED' | 'DEL';
  keyAttrs: Array<keyof DtPlayerAttributes>;
}

export const FC_IQ_ROLES: DtRoleMeta[] = [
  { id: 'SHOT_STOPPER', label: 'Atajador', shortLabel: 'ATJ', group: 'ARQ', keyAttrs: ['defending', 'physical'] },
  { id: 'SWEEPER_KEEPER', label: 'Arquero Líbero', shortLabel: 'LIB', group: 'ARQ', keyAttrs: ['defending', 'passing'] },
  { id: 'STOPPER', label: 'Cierre Fuerte', shortLabel: 'CIE', group: 'DEF', keyAttrs: ['defending', 'physical'] },
  { id: 'BALL_PLAYING_DEF', label: 'Defensa Salida', shortLabel: 'SAL', group: 'DEF', keyAttrs: ['defending', 'passing'] },
  { id: 'WING_BACK', label: 'Carrilero', shortLabel: 'CAR', group: 'DEF', keyAttrs: ['pace', 'dribbling'] },
  { id: 'HOLDING_MID', label: 'Contención', shortLabel: 'CON', group: 'MED', keyAttrs: ['defending', 'passing'] },
  { id: 'BOX_TO_BOX', label: 'Todocampista', shortLabel: 'B2B', group: 'MED', keyAttrs: ['physical', 'passing'] },
  { id: 'PLAYMAKER', label: 'Enganche', shortLabel: 'ENG', group: 'MED', keyAttrs: ['passing', 'dribbling'] },
  { id: 'INSIDE_FORWARD', label: 'Extremo Interior', shortLabel: 'EXT', group: 'DEL', keyAttrs: ['pace', 'dribbling'] },
  { id: 'FALSE_NINE', label: 'Falso 9', shortLabel: 'F9', group: 'DEL', keyAttrs: ['passing', 'shooting'] },
  { id: 'POACHER', label: 'Goleador de Área', shortLabel: 'GOL', group: 'DEL', keyAttrs: ['shooting', 'pace'] },
  { id: 'TARGET_FORWARD', label: 'Pívot de Área', shortLabel: 'PIV', group: 'DEL', keyAttrs: ['shooting', 'physical'] },
];

export const FC_IQ_ROLE_MAP: Record<DtFcIqRole, DtRoleMeta> = FC_IQ_ROLES.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<DtFcIqRole, DtRoleMeta>
);

export function positionToGroup(position: string): 'ARQ' | 'DEF' | 'MED' | 'DEL' {
  const p = position.trim().toLowerCase();
  if (p === 'por' || p === 'po' || p.includes('arq') || p.includes('port') || p === 'gk') return 'ARQ';
  if (p.includes('def') || p.includes('cier') || p.includes('lat') || p === 'df' || p === 'cb') return 'DEF';
  if (p.includes('del') || p.includes('piv') || p.includes('ata') || p.includes('ext') || p === 'fw' || p === 'st') return 'DEL';
  return 'MED';
}

export function getRolesForPosition(position: string): DtRoleMeta[] {
  const group = positionToGroup(position);
  return FC_IQ_ROLES.filter((r) => r.group === group);
}

export function getDefaultRoleForPlayer(player: Pick<DtPlayer, 'position' | 'attributes'>): DtFcIqRole {
  const options = getRolesForPosition(player.position);
  if (!player.attributes || options.length === 0) return options[0]?.id ?? 'BOX_TO_BOX';
  let best = options[0];
  let bestScore = -1;
  for (const r of options) {
    const score = r.keyAttrs.reduce((s, k) => s + (player.attributes?.[k] ?? 60), 0);
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best.id;
}

export type DtRoleAffinity = '++' | '+' | 'NEUTRAL' | 'MISMATCH';

export function computeRoleAffinity(
  player: Pick<DtPlayer, 'position' | 'attributes' | 'assignedRole'>,
  roleOverride?: DtFcIqRole
): { affinity: DtRoleAffinity; ovrDelta: number; label: string } {
  const roleId = roleOverride ?? player.assignedRole ?? getDefaultRoleForPlayer(player);
  const role = FC_IQ_ROLE_MAP[roleId];
  if (!role) return { affinity: 'NEUTRAL', ovrDelta: 0, label: 'Estándar' };

  const playerGroup = positionToGroup(player.position);
  if (playerGroup !== role.group) {
    return { affinity: 'MISMATCH', ovrDelta: -2.2, label: 'Fuera de rol' };
  }

  const bestRole = getDefaultRoleForPlayer({ position: player.position, attributes: player.attributes });
  const attrAvg = player.attributes
    ? role.keyAttrs.reduce((s, k) => s + (player.attributes?.[k] ?? 60), 0) / role.keyAttrs.length
    : 65;

  if (roleId === bestRole || attrAvg >= 74) {
    return { affinity: '++', ovrDelta: 2.0, label: 'Rol++' };
  }
  if (attrAvg >= 62) {
    return { affinity: '+', ovrDelta: 1.0, label: 'Rol+' };
  }
  return { affinity: 'NEUTRAL', ovrDelta: 0, label: 'Estándar' };
}

export function computeTacticalFamiliarity(
  club: DtClub,
  starters: DtPlayer[],
  assistantStars: number = 2
): number {
  if (starters.length === 0) return 45;
  const matchedRoles = starters.reduce((sum, p) => {
    const { affinity } = computeRoleAffinity(p);
    return sum + (affinity === '++' ? 1 : affinity === '+' ? 0.78 : affinity === 'NEUTRAL' ? 0.55 : 0.25);
  }, 0);
  const roleRatio = matchedRoles / starters.length;
  const pairEntries = Object.values(club.pairChemistry ?? {});
  const totalPairsPlayed = pairEntries.reduce((s, v) => s + v, 0);
  const cohesion = Math.min(1, totalPairsPlayed / Math.max(12, starters.length * 4));
  const staffBonus = (assistantStars - 1) * 4;
  return Math.max(30, Math.min(100, Math.round(roleRatio * 55 + cohesion * 35 + staffBonus)));
}

// ──────────────────────────────────────────────────────────────────────────
// 4. Ritmo de partido (Sharpness), Sanciones por tarjetas y Planes de desarrollo
// ──────────────────────────────────────────────────────────────────────────

export function getSharpnessValue(player: Pick<DtPlayer, 'sharpness' | 'fitness'>): number {
  if (typeof player.sharpness === 'number' && Number.isFinite(player.sharpness)) {
    return Math.max(0, Math.min(100, Math.round(player.sharpness)));
  }
  // Safe default derived lightly from fitness for legacy saves
  return Math.max(45, Math.min(82, Math.round(player.fitness * 0.85)));
}

/** Match Sharpness effect on effective OVR (-3..+3). */
export function getSharpnessOvrDelta(player: Pick<DtPlayer, 'sharpness' | 'fitness'>): number {
  const s = getSharpnessValue(player);
  if (s >= 90) return 3;
  if (s >= 78) return 2;
  if (s >= 65) return 1;
  if (s >= 50) return 0;
  if (s >= 35) return -1;
  if (s >= 20) return -2;
  return -3;
}

export function isPlayerSuspended(player: Pick<DtPlayer, 'suspendedMatchesRemaining'>): boolean {
  return (player.suspendedMatchesRemaining ?? 0) > 0;
}

export const DEVELOPMENT_PLAN_CATALOG: Array<{
  id: DtDevelopmentPlanId;
  label: string;
  weeks: number;
  targetRole?: DtFcIqRole;
  boostAttrs: Array<keyof DtPlayerAttributes>;
  desc: string;
}> = [
  { id: 'BALANCEADO', label: 'Balanceado', weeks: 6, boostAttrs: ['passing', 'physical'], desc: 'Mejora pareja y sostenible.' },
  { id: 'ATAJADOR_MODERNO', label: 'Arquero Líbero', weeks: 5, targetRole: 'SWEEPER_KEEPER', boostAttrs: ['defending', 'passing'], desc: 'Reflejos y salida limpia.' },
  { id: 'DEFENSA_CONSTRUCTOR', label: 'Defensa Salida', weeks: 5, targetRole: 'BALL_PLAYING_DEF', boostAttrs: ['defending', 'passing'], desc: 'Anticipo y primer pase.' },
  { id: 'MOTOR_CANCHA', label: 'Todocampista', weeks: 6, targetRole: 'BOX_TO_BOX', boostAttrs: ['physical', 'passing'], desc: 'Pulmón y despliegue total.' },
  { id: 'ENGANCHE_CREATIVO', label: 'Enganche Creativo', weeks: 5, targetRole: 'PLAYMAKER', boostAttrs: ['passing', 'dribbling'], desc: 'Último pase y control.' },
  { id: 'DELANTERO_LETAL', label: 'Goleador de Área', weeks: 5, targetRole: 'POACHER', boostAttrs: ['shooting', 'pace'], desc: 'Definición rápida y desmarque.' },
  { id: 'VELOCISTA_BANDA', label: 'Extremo Interior', weeks: 5, targetRole: 'INSIDE_FORWARD', boostAttrs: ['pace', 'dribbling'], desc: 'Explosión y 1v1 en banda.' },
];

export function assignDevelopmentPlan(
  player: DtPlayer,
  planId: DtDevelopmentPlanId
): DtPlayer {
  const meta = DEVELOPMENT_PLAN_CATALOG.find((p) => p.id === planId) ?? DEVELOPMENT_PLAN_CATALOG[0];
  const plan: DtPlayerDevelopmentPlan = {
    id: meta.id,
    label: meta.label,
    weeksRemaining: meta.weeks,
    totalWeeks: meta.weeks,
    targetRole: meta.targetRole,
  };
  return {
    ...player,
    developmentPlan: plan,
    assignedRole: meta.targetRole ?? player.assignedRole ?? getDefaultRoleForPlayer(player),
  };
}

export function applyPostMatchDisciplineAndSharpness(
  players: DtPlayer[],
  teamClubId: string,
  starterIds: string[],
  matchHighlights: Array<{ teamId: string; playerId?: string; type: string }>,
  physicalCoachStars: number,
  isFriendly: boolean
): { players: DtPlayer[]; newSuspensions: Array<{ playerName: string; matches: number; reason: string }> } {
  const starterSet = new Set(starterIds);
  const newSuspensions: Array<{ playerName: string; matches: number; reason: string }> = [];

  const yellowsByPlayer = new Map<string, number>();
  const redsByPlayer = new Map<string, number>();
  if (!isFriendly) {
    for (const h of matchHighlights) {
      if (h.teamId !== teamClubId || !h.playerId) continue;
      if (h.type === 'YELLOW_CARD') {
        yellowsByPlayer.set(h.playerId, (yellowsByPlayer.get(h.playerId) ?? 0) + 1);
      } else if (h.type === 'RED_CARD') {
        redsByPlayer.set(h.playerId, (redsByPlayer.get(h.playerId) ?? 0) + 1);
      }
    }
  }

  const nextPlayers = players.map((p) => {
    if (p.teamId !== teamClubId) return p;

    const curSharp = getSharpnessValue(p);
    const played = starterSet.has(p.id);
    const sharpGain = played
      ? 7 + Math.floor(physicalCoachStars / 2)
      : isFriendly
        ? 4
        : -3;
    const nextSharp = Math.max(15, Math.min(100, curSharp + sharpGain));

    let yellowCardsSeason = p.yellowCardsSeason ?? 0;
    let suspended = p.suspendedMatchesRemaining ?? 0;

    if (!isFriendly) {
      // Serve 1 match of existing suspension if sidelined this official match
      if (suspended > 0 && !played) {
        suspended = Math.max(0, suspended - 1);
      }

      const addedReds = redsByPlayer.get(p.id) ?? 0;
      const addedYellows = yellowsByPlayer.get(p.id) ?? 0;

      if (addedYellows > 0) {
        const prevThreshold = Math.floor(yellowCardsSeason / 3);
        yellowCardsSeason += addedYellows;
        const nextThreshold = Math.floor(yellowCardsSeason / 3);
        if (nextThreshold > prevThreshold) {
          suspended += 1;
          newSuspensions.push({
            playerName: p.name,
            matches: 1,
            reason: `Acumulación de amarillas (${yellowCardsSeason} TA)`,
          });
        }
      }

      if (addedReds > 0) {
        const redBan = addedReds > 1 ? 2 : 1;
        suspended += redBan;
        newSuspensions.push({
          playerName: p.name,
          matches: redBan,
          reason: 'Tarjeta roja directa',
        });
      }
    }

    return {
      ...p,
      sharpness: nextSharp,
      yellowCardsSeason,
      suspendedMatchesRemaining: suspended,
    };
  });

  return { players: nextPlayers, newSuspensions };
}

// ──────────────────────────────────────────────────────────────────────────
// 5. Red de Ojeadores (Fog of War) + Preselección (Shortlist)
// ──────────────────────────────────────────────────────────────────────────

export function getPlayerScoutLevel(
  state: Pick<DtCareerState, 'userClubId' | 'scoutedPlayerIds' | 'scoutingAssignments'>,
  player: DtPlayer
): 0 | 1 | 2 {
  if (player.teamId === state.userClubId) return 2;
  if (player.scoutedLevel === 2 || state.scoutedPlayerIds?.includes(player.id)) return 2;
  if (player.scoutedLevel === 1) return 1;
  const donePartial = state.scoutingAssignments?.some(
    (a) => a.playerId === player.id && a.completed && a.targetLevel >= 1
  );
  if (donePartial) return 1;
  return 0;
}

export interface ScoutedDisplayInfo {
  level: 0 | 1 | 2;
  ovrLabel: string;
  potLabel: string;
  exact: boolean;
  inProgress: boolean;
  daysRemaining?: number;
}

export function getPlayerScoutDisplay(
  state: Pick<DtCareerState, 'userClubId' | 'scoutedPlayerIds' | 'scoutingAssignments'>,
  player: DtPlayer
): ScoutedDisplayInfo {
  const level = getPlayerScoutLevel(state, player);
  const active = state.scoutingAssignments?.find(
    (a) => a.playerId === player.id && !a.completed
  );
  if (level === 2) {
    return {
      level,
      ovrLabel: String(player.ovr),
      potLabel: String(player.potential),
      exact: true,
      inProgress: false,
    };
  }
  const spread = level === 1 ? 2 : 5;
  const seedOffset = ((player.name.charCodeAt(0) + player.dorsal) % 3) - 1;
  const ovrLow = Math.max(40, player.ovr - spread + seedOffset);
  const ovrHigh = Math.min(96, player.ovr + spread + seedOffset);
  const potLow = Math.max(ovrLow, player.potential - spread - 1);
  const potHigh = Math.min(99, player.potential + spread + 1);
  return {
    level,
    ovrLabel: `${ovrLow}–${ovrHigh}`,
    potLabel: `${potLow}–${potHigh}`,
    exact: false,
    inProgress: Boolean(active),
    daysRemaining: active?.daysRemaining,
  };
}

export function startScoutAssignment(
  state: DtCareerState,
  playerId: string
): { ok: boolean; reason?: string; state: DtCareerState } {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.teamId === state.userClubId) {
    return { ok: false, reason: 'No es necesario ojear a un jugador de tu plantel.', state };
  }
  if (getPlayerScoutLevel(state, player) === 2) {
    return { ok: false, reason: 'Este jugador ya tiene informe completo.', state };
  }
  const currentAssignments = [...(state.scoutingAssignments ?? [])];
  if (currentAssignments.some((a) => a.playerId === playerId && !a.completed)) {
    return { ok: false, reason: 'Ya tienes un ojeador siguiendo a este jugador.', state };
  }
  const activeCount = currentAssignments.filter((a) => !a.completed).length;
  const scoutStars = getStaffStars(state, 'OJEADOR');
  const maxActive = 2 + Math.floor(scoutStars / 2); // 2..4 parallel assignments
  if (activeCount >= maxActive) {
    return { ok: false, reason: `Cupo de ojeadores lleno (${activeCount}/${maxActive}). Mejora al Ojeador Jefe para ampliar.`, state };
  }

  const totalDays = Math.max(5, 16 - scoutStars * 2); // 6..14 days
  const clubName =
    player.teamId === 'FREE_AGENT'
      ? 'Jugador Libre'
      : state.clubs.find((c) => c.id === player.teamId)?.nombre ?? 'Otro club';

  const assignment: DtScoutAssignment = {
    id: `scout-${playerId}-${state.currentDateISO}`,
    playerId,
    playerName: player.name,
    clubName,
    position: player.position,
    startedAtISO: state.currentDateISO,
    daysRemaining: totalDays,
    totalDays,
    targetLevel: 2,
    completed: false,
  };

  return {
    ok: true,
    state: {
      ...state,
      scoutingAssignments: [assignment, ...currentAssignments].slice(0, 20),
    },
  };
}

export function advanceScoutingOneDay(state: DtCareerState): {
  scoutingAssignments: DtScoutAssignment[];
  scoutedPlayerIds: string[];
  players: DtPlayer[];
  completedNames: string[];
} {
  const assignments = state.scoutingAssignments ?? [];
  if (assignments.length === 0) {
    return {
      scoutingAssignments: [],
      scoutedPlayerIds: state.scoutedPlayerIds ?? [],
      players: state.players,
      completedNames: [],
    };
  }

  const scoutedIds = new Set(state.scoutedPlayerIds ?? []);
  const newlyCompleted = new Set<string>();
  const completedNames: string[] = [];

  const nextAssignments = assignments.map((a) => {
    if (a.completed) return a;
    const daysLeft = Math.max(0, a.daysRemaining - 1);
    if (daysLeft === 0) {
      scoutedIds.add(a.playerId);
      newlyCompleted.add(a.playerId);
      completedNames.push(a.playerName);
      return { ...a, daysRemaining: 0, completed: true };
    }
    return { ...a, daysRemaining: daysLeft };
  });

  const nextPlayers = newlyCompleted.size
    ? state.players.map((p) =>
        newlyCompleted.has(p.id) ? { ...p, scoutedLevel: 2 as const } : p
      )
    : state.players;

  return {
    scoutingAssignments: nextAssignments,
    scoutedPlayerIds: Array.from(scoutedIds),
    players: nextPlayers,
    completedNames,
  };
}

export interface ShortlistAlert {
  playerId: string;
  playerName: string;
  kind: 'EXPIRING' | 'LISTED' | 'SCOUTED';
  label: string;
}

export function getShortlistAlerts(state: DtCareerState): ShortlistAlert[] {
  const ids = state.shortlistPlayerIds ?? [];
  if (!ids.length) return [];
  const alerts: ShortlistAlert[] = [];
  for (const id of ids) {
    const p = state.players.find((pl) => pl.id === id);
    if (!p || p.teamId === state.userClubId) continue;
    if (p.contractYearsLeft <= 1) {
      alerts.push({ playerId: p.id, playerName: p.name, kind: 'EXPIRING', label: 'Contrato por vencer' });
    } else if (p.transferListed) {
      alerts.push({ playerId: p.id, playerName: p.name, kind: 'LISTED', label: 'Transferible / Rebajado' });
    } else if (getPlayerScoutLevel(state, p) === 2) {
      alerts.push({ playerId: p.id, playerName: p.name, kind: 'SCOUTED', label: `Informe listo (OVR ${p.ovr})` });
    }
  }
  return alerts;
}

// ──────────────────────────────────────────────────────────────────────────
// 6. Cantera continua (Academia de Mechones mensual)
// ──────────────────────────────────────────────────────────────────────────

const YOUTH_FIRST_NAMES_M = ['Benjamín', 'Tomás', 'Joaquín', 'Vicente', 'Agustín', 'Matías', 'Martín', 'Ignacio', 'Diego', 'Cristóbal', 'Alonso', 'Bastián', 'Lucas', 'Emiliano'];
const YOUTH_FIRST_NAMES_F = ['Valentina', 'Sofía', 'Camila', 'Javiera', 'Antonia', 'Fernanda', 'Martina', 'Catalina', 'Florencia', 'Isidora', 'Constanza', 'Daniela', 'Trinidad', 'Josefa'];
const YOUTH_LAST_NAMES = ['Riquelme', 'Sepúlveda', 'Paredes', 'Vargas', 'Muñoz', 'Fuentes', 'Araya', 'Lagos', 'Reyes', 'Castro', 'Molina', 'Bravo', 'Tapia', 'Carrasco', 'Salinas', 'Sandoval'];
const YOUTH_CAREERS = ['Ingeniería Civil', 'Medicina', 'Kinesiología', 'Educación Física', 'Derecho', 'Agronomía', 'Psicología', 'Periodismo', 'Arquitectura', 'Nutrición'];
const YOUTH_POSITIONS = ['Arquero', 'Defensa', 'Mediocampista', 'Delantero'];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateYouthProspect(
  disciplineGroup: DtCareerState['disciplineGroup'],
  seasonYear: number,
  monthKey: string,
  scoutStars: number,
  index: number,
  boostQuality: boolean = false
): DtYouthProspect {
  const seed = hashSeed(`${disciplineGroup}-${seasonYear}-${monthKey}-${index}`);
  const isWomen = disciplineGroup === 'f7-m';
  const firstList = isWomen ? YOUTH_FIRST_NAMES_F : YOUTH_FIRST_NAMES_M;
  const name = `${firstList[seed % firstList.length]} ${YOUTH_LAST_NAMES[(seed >> 4) % YOUTH_LAST_NAMES.length]}`;
  const position = YOUTH_POSITIONS[index % YOUTH_POSITIONS.length];
  const age = 18 + (seed % 2);
  const career = YOUTH_CAREERS[(seed >> 6) % YOUTH_CAREERS.length];
  const qualityBonus = scoutStars * 2 + (boostQuality ? 5 : 0);
  const trueOvr = Math.min(72, 50 + (seed % 8) + Math.floor(qualityBonus * 0.55));
  const truePotential = Math.min(91, trueOvr + 11 + (seed % 9) + Math.floor(qualityBonus * 0.45));
  const spread = Math.max(2, 6 - scoutStars);

  const attrs: DtPlayerAttributes = {
    pace: Math.min(88, Math.max(46, trueOvr + ((seed >> 2) % 10) - 3)),
    shooting: Math.min(85, Math.max(42, trueOvr + (position === 'Delantero' ? 6 : -5))),
    passing: Math.min(85, Math.max(44, trueOvr + (position === 'Mediocampista' ? 6 : 0))),
    dribbling: Math.min(85, Math.max(44, trueOvr + ((seed >> 3) % 8) - 2)),
    defending: Math.min(86, Math.max(40, trueOvr + (position === 'Defensa' || position === 'Arquero' ? 7 : -6))),
    physical: Math.min(84, Math.max(45, trueOvr + ((seed >> 5) % 9) - 4)),
  };

  return {
    id: `youth-${seasonYear}-${monthKey}-${index}-${seed % 997}`,
    name,
    position,
    age,
    career,
    facultad: 'UFRO Campus Temuco',
    ovrMin: Math.max(40, trueOvr - spread),
    ovrMax: Math.min(92, trueOvr + spread),
    potMin: Math.max(trueOvr + 4, truePotential - spread - 1),
    potMax: Math.min(96, truePotential + spread + 1),
    trueOvr,
    truePotential,
    scoutedMonths: 1,
    discoveredAtISO: `${monthKey}-05`,
    assignedRole: getDefaultRoleForPlayer({ position, attributes: attrs }),
    attributes: attrs,
  };
}

export function buildInitialYouthAcademy(
  disciplineGroup: DtCareerState['disciplineGroup'],
  seasonYear: number,
  currentDateISO: string,
  extraCount: number = 0
): DtYouthProspect[] {
  const monthKey = currentDateISO.slice(0, 7);
  const count = 3 + extraCount;
  return Array.from({ length: count }, (_, i) =>
    generateYouthProspect(disciplineGroup, seasonYear, monthKey, 2, i, extraCount > 0 && i < 2)
  );
}

export function advanceMonthlyYouthAcademy(state: DtCareerState): {
  youthAcademy: DtYouthProspect[];
  youthLastReportMonth: string;
  addedCount: number;
} {
  const monthKey = state.currentDateISO.slice(0, 7);
  const existing = state.youthAcademy ?? [];
  if (state.youthLastReportMonth === monthKey && existing.length > 0) {
    return { youthAcademy: existing, youthLastReportMonth: monthKey, addedCount: 0 };
  }
  const scoutStars = getStaffStars(state, 'OJEADOR');
  // Tighten existing ranges each month
  const tightened = existing.map((y) => {
    const nextMonths = y.scoutedMonths + 1;
    const spread = Math.max(1, 5 - scoutStars - Math.floor(nextMonths / 2));
    return {
      ...y,
      scoutedMonths: nextMonths,
      ovrMin: Math.max(40, y.trueOvr - spread),
      ovrMax: Math.min(92, y.trueOvr + spread),
      potMin: Math.max(y.trueOvr + 2, y.truePotential - spread),
      potMax: Math.min(96, y.truePotential + spread),
    };
  });
  let addedCount = 0;
  if (tightened.length < 8) {
    const fresh = generateYouthProspect(
      state.disciplineGroup,
      state.seasonYear,
      monthKey,
      scoutStars,
      tightened.length + 1
    );
    tightened.unshift(fresh);
    addedCount = 1;
  }
  return { youthAcademy: tightened.slice(0, 8), youthLastReportMonth: monthKey, addedCount };
}

export function promoteYouthProspect(
  state: DtCareerState,
  prospectId: string
): { ok: boolean; reason?: string; state: DtCareerState } {
  const prospect = (state.youthAcademy ?? []).find((y) => y.id === prospectId);
  if (!prospect) return { ok: false, reason: 'Prospecto no encontrado.', state };
  const userSquad = state.players.filter((p) => p.teamId === state.userClubId);
  if (userSquad.length >= 16) {
    return { ok: false, reason: 'Plantel lleno (máx. 16 jugadores). Libera o vende un cupo primero.', state };
  }
  const usedDorsals = new Set(userSquad.map((p) => p.dorsal));
  let dorsal = 20;
  while (usedDorsals.has(dorsal)) dorsal += 1;

  const newPlayer: DtPlayer = {
    id: `pl-youth-${prospect.id}`,
    name: prospect.name,
    teamId: state.userClubId,
    disciplineGroup: state.disciplineGroup,
    position: prospect.position,
    dorsal,
    age: prospect.age,
    career: prospect.career,
    facultad: prospect.facultad,
    ovr: prospect.trueOvr,
    potential: prospect.truePotential,
    attributes: prospect.attributes,
    marketValue: Math.max(25_000, prospect.trueOvr * 1_600),
    salary: 8_000,
    contractYearsLeft: 4,
    role: 'Promesa',
    morale: 84,
    fitness: 96,
    sharpness: 68,
    yellowCardsSeason: 0,
    suspendedMatchesRemaining: 0,
    isSeleccionadoUfro: false,
    isExternal: false,
    transferListed: false,
    wantToLeave: false,
    injuredDaysRemaining: 0,
    yearsToGraduate: 4,
    assignedRole: prospect.assignedRole,
    scoutedLevel: 2,
    training: { focus: 'NINGUNO', weeksRemaining: 0, totalWeeks: 0 },
    stats: {
      pj: 0,
      goalsOrPoints: 0,
      assistsOrRebounds: 0,
      blocksOrAces: 0,
      cleanSheets: 0,
      ratingSum: 0,
      minutesPlayed: 0,
    },
  };

  return {
    ok: true,
    state: {
      ...state,
      players: [...state.players, newPlayer],
      youthAcademy: (state.youthAcademy ?? []).filter((y) => y.id !== prospectId),
    },
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 7. Objetivos de Directiva en vivo y Riesgo real de Despido
// ──────────────────────────────────────────────────────────────────────────

function computeClubStandingsRank(matches: DtMatch[], clubId: string, div: 1 | 2 | 3): { pos: number; pj: number; pts: number; wins: number; gf: number } {
  const table = new Map<string, { pts: number; dg: number; gf: number; pj: number; wins: number }>();
  for (const m of matches) {
    if (!m.played || m.competition !== 'LIGA' || (m.divisionLevel ?? div) !== div) continue;
    const h = table.get(m.homeClubId) ?? { pts: 0, dg: 0, gf: 0, pj: 0, wins: 0 };
    const a = table.get(m.awayClubId) ?? { pts: 0, dg: 0, gf: 0, pj: 0, wins: 0 };
    h.pj += 1; a.pj += 1;
    h.gf += m.homeScore; a.gf += m.awayScore;
    h.dg += m.homeScore - m.awayScore; a.dg += m.awayScore - m.homeScore;
    if (m.homeScore > m.awayScore) { h.pts += 3; h.wins += 1; }
    else if (m.awayScore > m.homeScore) { a.pts += 3; a.wins += 1; }
    else { h.pts += 1; a.pts += 1; }
    table.set(m.homeClubId, h);
    table.set(m.awayClubId, a);
  }
  const rows = Array.from(table.entries()).sort(([, x], [, y]) => y.pts - x.pts || y.dg - x.dg || y.gf - x.gf);
  const idx = rows.findIndex(([id]) => id === clubId);
  const own = table.get(clubId) ?? { pts: 0, dg: 0, gf: 0, pj: 0, wins: 0 };
  return { pos: idx >= 0 ? idx + 1 : 4, pj: own.pj, pts: own.pts, wins: own.wins, gf: own.gf };
}

export function evaluateBoardObjectives(state: DtCareerState): DtBoardObjective[] {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return [];
  const div = userClub.divisionLevel;
  const rank = computeClubStandingsRank(state.matches, userClub.id, div);
  const userSquad = state.players.filter((p) => p.teamId === userClub.id);
  const youthMinutes = userSquad.filter((p) => p.age <= 20).reduce((s, p) => s + (p.stats.pj ?? 0), 0);
  const totalYellows = userSquad.reduce((s, p) => s + (p.yellowCardsSeason ?? 0), 0);

  const targetPos = userClub.expectations.sporting >= 3 ? 2 : userClub.expectations.sporting === 2 ? 4 : 6;
  const targetWins = userClub.expectations.sporting >= 3 ? 4 : 2;
  const targetBudget = Math.max(80_000, Math.round((userClub.initialBudget ?? userClub.budget) * 0.45));
  const targetYouthPj = state.scenarioId === 'CANTERA' ? 8 : 4;

  const posProgress = rank.pj === 0 ? 50 : Math.max(0, Math.min(100, Math.round(((8 - rank.pos) / (8 - targetPos)) * 100)));
  const winsProgress = Math.min(100, Math.round((rank.wins / Math.max(1, targetWins)) * 100));
  const youthProgress = Math.min(100, Math.round((youthMinutes / Math.max(1, targetYouthPj)) * 100));
  const financeProgress = Math.min(100, Math.round((userClub.budget / Math.max(1, targetBudget)) * 100));
  const discMax = 8;
  const discProgress = Math.max(0, Math.min(100, Math.round(((discMax - totalYellows) / discMax) * 100)));

  const list: DtBoardObjective[] = [
    {
      id: 'obj-liga',
      category: 'LIGA',
      title: targetPos <= 2 ? 'Pelear el liderato' : `Clasificar Top ${targetPos}`,
      detail: rank.pj === 0 ? 'Aún sin debut oficial en Liga.' : `Posición actual: #${rank.pos} (${rank.pts} pts).`,
      importance: 'CRITICO',
      currentValue: rank.pos,
      targetValue: targetPos,
      progressPct: posProgress,
      status: rank.pj === 0 ? 'EN_CURSO' : rank.pos <= targetPos ? 'CUMPLIDO' : rank.pos >= targetPos + 3 ? 'EN_RIESGO' : 'EN_CURSO',
    },
    {
      id: 'obj-wins',
      category: 'COPA',
      title: `Lograr ${targetWins} triunfos en Liga`,
      detail: `${rank.wins} de ${targetWins} victorias completadas.`,
      importance: 'ALTO',
      currentValue: rank.wins,
      targetValue: targetWins,
      progressPct: winsProgress,
      status: rank.wins >= targetWins ? 'CUMPLIDO' : rank.pj >= 4 && rank.wins === 0 ? 'EN_RIESGO' : 'EN_CURSO',
    },
    {
      id: 'obj-youth',
      category: 'JUVENTUD',
      title: `Rodaje sub-20 (${targetYouthPj} PJ)`,
      detail: `${youthMinutes} apariciones acumuladas de mechones/sub-20.`,
      importance: state.scenarioId === 'CANTERA' ? 'CRITICO' : 'MEDIO',
      currentValue: youthMinutes,
      targetValue: targetYouthPj,
      progressPct: youthProgress,
      status: youthMinutes >= targetYouthPj ? 'CUMPLIDO' : 'EN_CURSO',
    },
    {
      id: 'obj-finanzas',
      category: 'FINANZAS',
      title: `Mantener caja ≥ $${targetBudget.toLocaleString('es-CL')}`,
      detail: `Caja actual: $${userClub.budget.toLocaleString('es-CL')}.`,
      importance: userClub.expectations.financial >= 3 ? 'ALTO' : 'MEDIO',
      currentValue: userClub.budget,
      targetValue: targetBudget,
      progressPct: financeProgress,
      status: userClub.budget >= targetBudget ? 'CUMPLIDO' : userClub.budget < targetBudget * 0.5 ? 'EN_RIESGO' : 'EN_CURSO',
    },
    {
      id: 'obj-disc',
      category: 'DISCIPLINA',
      title: `Juego limpio (≤ ${discMax} TA)`,
      detail: `${totalYellows} amarillas acumuladas esta temporada.`,
      importance: 'MEDIO',
      currentValue: totalYellows,
      targetValue: discMax,
      progressPct: discProgress,
      status: totalYellows > discMax ? 'FALLADO' : totalYellows >= 6 ? 'EN_RIESGO' : 'CUMPLIDO',
    },
  ];
  return list.slice(0, 4);
}

export function shouldTriggerSacking(state: DtCareerState): { sacked: boolean; reason?: string } {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return { sacked: false };
  const playedLeague = state.matches.filter(
    (m) => m.isUserMatch && m.played && m.competition === 'LIGA'
  ).length;
  if (playedLeague < 4) return { sacked: false };
  if (userClub.boardSatisfaction <= 18) {
    return {
      sacked: true,
      reason: `La directiva de ${userClub.nombre} perdió la confianza tras caer al ${userClub.boardSatisfaction}% de aprobación.`,
    };
  }
  return { sacked: false };
}

// ──────────────────────────────────────────────────────────────────────────
// 8. Mercado de DTs cruzado (Fútbol 7 1°, 2°, 3° y Mujeres)
// ──────────────────────────────────────────────────────────────────────────

export function buildAllF7CandidatesFromTeams(
  teams: Team[],
  currentClubs: DtClub[],
  currentClubId: string
): DtExternalClubCandidate[] {
  const currentById = new Map(currentClubs.map((c) => [c.id, c]));
  const f7Ids = new Set(['f7-h-1', 'f7-h-2', 'f7-h-3', 'f7-m']);

  const fromTeams: DtExternalClubCandidate[] = teams
    .filter((t) => f7Ids.has(t.disciplineId))
    .map((t) => {
      const live = currentById.get(t.id);
      const isWomen = t.disciplineId === 'f7-m';
      const div: 1 | 2 | 3 =
        live?.divisionLevel ??
        (t.disciplineId === 'f7-h-1' || isWomen ? 1 : t.disciplineId === 'f7-h-2' ? 2 : 3);
      return {
        id: t.id,
        nombre: live?.nombre ?? t.nombre,
        sigla: live?.sigla ?? (t.sigla || t.nombre.slice(0, 3).toUpperCase()),
        escudo: live?.escudo ?? t.escudo,
        carrera: live?.carrera ?? t.carrera ?? t.nombre,
        facultad: live?.facultad ?? t.facultad ?? 'UFRO',
        disciplineGroup: isWomen ? 'f7-m' : 'f7-h',
        disciplineId: t.disciplineId,
        divisionLevel: div,
        strengthOvr: live?.strengthOvr ?? (div === 1 ? 72 : div === 2 ? 66 : 60),
        budget: live?.budget ?? (div === 1 ? 520_000 : div === 2 ? 320_000 : 190_000),
        primaryColor: live?.primaryColor ?? '#707ef9',
        awayColor: live?.awayColor ?? '#f1f5f9',
        kitPattern: live?.kitPattern ?? 'solid',
        isCurrentClub: t.id === currentClubId,
      };
    });

  // Fallback if teams array didn't include some current clubs
  const seen = new Set(fromTeams.map((c) => c.id));
  for (const c of currentClubs) {
    if (seen.has(c.id)) continue;
    if (c.disciplineId !== 'f7-h-1' && c.disciplineId !== 'f7-h-2' && c.disciplineId !== 'f7-h-3' && c.disciplineId !== 'f7-m') {
      continue;
    }
    fromTeams.push({
      id: c.id,
      nombre: c.nombre,
      sigla: c.sigla,
      escudo: c.escudo,
      carrera: c.carrera,
      facultad: c.facultad,
      disciplineGroup: c.disciplineId === 'f7-m' ? 'f7-m' : 'f7-h',
      disciplineId: c.disciplineId,
      divisionLevel: c.divisionLevel,
      strengthOvr: c.strengthOvr,
      budget: c.budget,
      primaryColor: c.primaryColor,
      awayColor: c.awayColor,
      kitPattern: c.kitPattern,
      isCurrentClub: c.id === currentClubId,
    });
  }

  return fromTeams.sort((a, b) => {
    if (a.disciplineGroup !== b.disciplineGroup) return a.disciplineGroup === 'f7-h' ? -1 : 1;
    if (a.divisionLevel !== b.divisionLevel) return a.divisionLevel - b.divisionLevel;
    return b.strengthOvr - a.strengthOvr;
  });
}

export function evaluateJobApplication(params: {
  state: DtCareerState;
  target: DtExternalClubCandidate;
}): DtJobApplicationResult {
  const { state, target } = params;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const totalGames = state.manager.totalWins + state.manager.totalDraws + state.manager.totalLosses;
  const winRate = totalGames > 0 ? state.manager.totalWins / totalGames : 0.45;
  const titles = state.manager.titles.length;
  const currentDiv = userClub?.divisionLevel ?? 3;
  const boardSat = userClub?.boardSatisfaction ?? 60;

  let base = 42;
  // Reputación y rendimiento
  base += (state.manager.reputation - 45) * 1.15;
  base += (winRate - 0.45) * 55;
  base += titles * 14;
  base += (boardSat - 55) * 0.45;
  if ((state.seasonsAtCurrentClub ?? 1) >= 2) base += 6;

  // Exigencia según división del club objetivo
  if (target.disciplineGroup === 'f7-h') {
    if (target.divisionLevel === 1) base -= 24;
    else if (target.divisionLevel === 2) base -= 6;
    else base += 18;
    // Salto de división grande
    if (currentDiv === 3 && target.divisionLevel === 1 && titles === 0) base -= 16;
  } else {
    // F7 Mujeres evalúa reputación y respeto deportivo
    base += target.strengthOvr >= 74 ? -12 : 4;
  }

  // Factor club top
  if (target.strengthOvr >= 76) base -= 12;

  const approvalChancePct = Math.max(8, Math.min(96, Math.round(base)));
  const roll = hashSeed(`${state.id}-${target.id}-${state.currentDateISO}-${state.manager.totalWins}`) % 100;
  const accepted = roll < approvalChancePct;

  const branchLabel =
    target.disciplineGroup === 'f7-m'
      ? 'Fútbol 7 Mujeres'
      : `Fútbol 7 ${target.divisionLevel}° División`;

  const message = accepted
    ? `¡Aceptado! La directiva de ${target.nombre} (${branchLabel}) aprobó tu proyecto deportivo (${approvalChancePct}% afinidad).`
    : `Solicitud rechazada por ${target.nombre} (${branchLabel}). Tu perfil actual alcanzó ${approvalChancePct}% de respaldo; suma triunfos, reputación o títulos para volver a postular.`;

  return {
    accepted,
    targetClubId: target.id,
    targetClubName: target.nombre,
    targetDisciplineGroup: target.disciplineGroup,
    targetDivisionLevel: target.divisionLevel,
    approvalChancePct,
    message,
    appliedAtISO: state.currentDateISO,
  };
}

export function maybeGenerateMidSeasonJobOffer(
  state: DtCareerState,
  allCandidates: DtExternalClubCandidate[]
): DtJobOffer | null {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;
  const playedOfficial = state.matches.filter(
    (m) => m.isUserMatch && m.played && m.competition === 'LIGA'
  ).length;
  if (playedOfficial < 3) return null;
  if ((state.midSeasonJobOffers ?? []).length >= 2) return null;

  const totalGames = state.manager.totalWins + state.manager.totalDraws + state.manager.totalLosses;
  const winRate = totalGames > 0 ? state.manager.totalWins / totalGames : 0;
  if (winRate < 0.58 && state.manager.reputation < 56) return null;

  const pool = allCandidates.filter(
    (c) =>
      !c.isCurrentClub &&
      !(state.midSeasonJobOffers ?? []).some((o) => o.clubId === c.id) &&
      (c.divisionLevel <= userClub.divisionLevel || c.disciplineGroup !== state.disciplineGroup)
  );
  if (pool.length === 0) return null;
  const seed = hashSeed(`mid-offer-${state.seasonYear}-${state.currentDateISO}-${state.userClubId}`);
  if (seed % 5 !== 0) return null;
  const chosen = pool[seed % pool.length];
  return {
    id: `mid-offer-${chosen.id}-${state.currentDateISO}`,
    clubId: chosen.id,
    clubName: chosen.nombre,
    disciplineGroup: chosen.disciplineGroup,
    divisionLevel: chosen.divisionLevel,
    budget: chosen.budget,
    midSeason: true,
    expiresDateISO: snapToUfroMatchday(addCalendarDaysUTC(state.currentDateISO, 10), 1),
    message: `Oferta en plena temporada desde ${chosen.nombre} (${chosen.disciplineGroup === 'f7-m' ? 'F7 Mujeres' : `${chosen.divisionLevel}° Div.`}). Valoran tu rendimiento actual.`,
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 9. Momentos Clave interactivos ("Play the Moments")
// ──────────────────────────────────────────────────────────────────────────

export interface KeyMomentContext {
  starName?: string;
  starRoleLabel?: string;
  duoLabel?: string;
  keeperName?: string;
  sharpnessAvg?: number;
  roleBonus?: number; // -0.08..+0.08 probability bonus
}

export function generateKeyMomentsForMatch(
  userClubName: string,
  oppClubName: string,
  seedKey: string,
  ctx?: KeyMomentContext
): DtKeyMoment[] {
  const s = hashSeed(seedKey);
  const star = ctx?.starName ? ctx.starName.split(' ')[0] : 'Tu delantero';
  const roleTag = ctx?.starRoleLabel ? ` (${ctx.starRoleLabel})` : '';
  const duoText = ctx?.duoLabel ? ` Gran conexión ${ctx.duoLabel}` : '';
  const keeper = ctx?.keeperName ? ctx.keeperName.split(' ')[0] : 'tu arquero';

  const templates: Array<Omit<DtKeyMoment, 'id' | 'minute' | 'period'>> = [
    {
      kind: 'CHANCE_FOR',
      title: ctx?.duoLabel ? `Contra letal: ${ctx.duoLabel}` : 'Contragolpe 3 contra 2',
      description: `${userClubName} recupera con ${oppClubName} mal parado.${duoText} ${star}${roleTag} pica al espacio.`,
      options: [
        { id: 'through-ball', label: `Pase filtrado para ${star}`, description: 'Busca el mano a mano rápido.', riskLabel: 'Equilibrado', style: 'ATTACK' },
        { id: 'shot-outside', label: 'Remate colocado de afuera', description: 'Sorprende al arquero adelantado.', riskLabel: 'Audaz', style: 'SET_PIECE' },
        { id: 'recycle', label: 'Pausa y apertura lateral', description: 'Asegura posesión y superioridad.', riskLabel: 'Seguro', style: 'CONTROL' },
      ],
    },
    {
      kind: 'COUNTER_AGAINST',
      title: 'Rival se lanza en transición',
      description: `${oppClubName} rompe líneas por banda y exige a ${keeper} en el área chica.`,
      options: [
        { id: 'high-press', label: 'Presión inmediata al portador', description: 'Intenta cortar antes del centro.', riskLabel: 'Audaz', style: 'ATTACK' },
        { id: 'compact-box', label: 'Repliegue y cierre interior', description: `Protege el arco de ${keeper} y fuerza corner.`, riskLabel: 'Seguro', style: 'DEFEND' },
        { id: 'tactical-foul', label: 'Falta táctica controlada', description: 'Corta la jugada (riesgo de amarilla).', riskLabel: 'Equilibrado', style: 'DEFEND' },
      ],
    },
    {
      kind: 'SET_PIECE',
      title: 'Tiro libre peligroso al borde del área',
      description: `Perfil ideal para ${star}${roleTag} o una jugada preparada de laboratorio.`,
      options: [
        { id: 'direct-shot', label: `Disparo directo de ${star}`, description: 'Potencia al ángulo superior.', riskLabel: 'Audaz', style: 'SET_PIECE' },
        { id: 'routine', label: 'Jugada preparada en corto', description: 'Busca el pase atrás al punto penal.', riskLabel: 'Equilibrado', style: 'CONTROL' },
        { id: 'cross', label: 'Centro tenso al segundo palo', description: 'Asegura cabezazo o rebote.', riskLabel: 'Seguro', style: 'ATTACK' },
      ],
    },
    {
      kind: 'PRESSURE_SWING',
      title: 'Cierre de infarto',
      description: `Quedan pocos minutos${ctx?.sharpnessAvg && ctx.sharpnessAvg >= 72 ? ' y el plantel llega con gran ritmo físico' : ''}: la barra exige una decisión.`,
      options: [
        { id: 'all-out', label: 'Adelantar líneas y presionar arriba', description: 'A todo o nada por el triunfo.', riskLabel: 'Audaz', style: 'ATTACK' },
        { id: 'keep-ball', label: 'Dormir el partido con pases cortos', description: 'Enfría el ritmo del rival.', riskLabel: 'Seguro', style: 'CONTROL' },
        { id: 'block-low', label: 'Cerrojo defensivo y despeje', description: 'Cierra espacios para sostener el arco.', riskLabel: 'Equilibrado', style: 'DEFEND' },
      ],
    },
  ];

  const minutes = [
    8 + (s % 6),
    19 + ((s >> 2) % 6),
    31 + ((s >> 4) % 6),
    42 + ((s >> 6) % 6),
  ];

  return templates.map((t, idx) => ({
    ...t,
    id: `km-${idx}-${minutes[idx]}`,
    minute: minutes[idx],
    period: minutes[idx] <= 25 ? 1 : 2,
  }));
}

export interface KeyMomentOutcome {
  userGoalsDelta: number;
  oppGoalsDelta: number;
  userXgDelta: number;
  oppXgDelta: number;
  yellowCardUser: boolean;
  narration: string;
  momentumShift: number; // -35..+35
}

export function resolveKeyMomentChoice(
  moment: DtKeyMoment,
  option: DtKeyMomentOption,
  userOvr: number,
  oppOvr: number,
  seedKey: string,
  ctx?: KeyMomentContext
): KeyMomentOutcome {
  const roleBoost = Math.max(-0.08, Math.min(0.08, ctx?.roleBonus ?? 0));
  const edge = (userOvr - oppOvr) / 30 + roleBoost; // ~ -0.5..+0.58
  const r = (hashSeed(`${seedKey}-${moment.id}-${option.id}`) % 100) / 100;
  const star = ctx?.starName ? ctx.starName.split(' ')[0] : null;
  const keeper = ctx?.keeperName ? ctx.keeperName.split(' ')[0] : null;

  if (moment.kind === 'CHANCE_FOR' || moment.kind === 'SET_PIECE') {
    const scoreProb =
      option.riskLabel === 'Audaz'
        ? 0.44 + edge * 0.25
        : option.riskLabel === 'Equilibrado'
          ? 0.36 + edge * 0.22
          : 0.28 + edge * 0.18;
    const xg = option.riskLabel === 'Audaz' ? 0.42 : option.riskLabel === 'Equilibrado' ? 0.31 : 0.2;
    if (r < scoreProb) {
      const roleNote = ctx?.starRoleLabel ? ` aprovechando su rol ${ctx.starRoleLabel}` : '';
      return {
        userGoalsDelta: 1,
        oppGoalsDelta: 0,
        userXgDelta: xg,
        oppXgDelta: 0,
        yellowCardUser: false,
        momentumShift: 28,
        narration: star
          ? `¡GOLAZO de ${star}! Tu indicación (${option.label}) desarmó a la defensa${roleNote}.`
          : `¡GOLAZO! Tu indicación (${option.label}) desarmó a la defensa rival.`,
      };
    }
    const concedeCounter = option.riskLabel === 'Audaz' && r > 0.84;
    if (concedeCounter) {
      return {
        userGoalsDelta: 0,
        oppGoalsDelta: 1,
        userXgDelta: xg,
        oppXgDelta: 0.38,
        yellowCardUser: false,
        momentumShift: -24,
        narration: 'El intento salió alto y el rival aprovechó el espacio en la contra.',
      };
    }
    return {
      userGoalsDelta: 0,
      oppGoalsDelta: 0,
      userXgDelta: xg,
      oppXgDelta: 0,
      yellowCardUser: false,
      momentumShift: 10,
      narration: 'Gran ocasión generada, aunque el arquero respondió con firmeza.',
    };
  }

  if (moment.kind === 'COUNTER_AGAINST') {
    const isFoul = option.id === 'tactical-foul';
    const concedeProb =
      option.riskLabel === 'Seguro'
        ? 0.16 - edge * 0.1
        : option.riskLabel === 'Equilibrado'
          ? 0.22 - edge * 0.12
          : 0.34 - edge * 0.15;
    if (isFoul) {
      return {
        userGoalsDelta: 0,
        oppGoalsDelta: 0,
        userXgDelta: 0,
        oppXgDelta: 0.08,
        yellowCardUser: r < 0.65,
        momentumShift: -6,
        narration: r < 0.65
          ? 'Falta táctica oportuna que corta la contra. El árbitro muestra tarjeta amarilla.'
          : 'Corte limpio en mitad de cancha. Neutralizaste el peligro sin tarjeta.',
      };
    }
    if (r < concedeProb) {
      return {
        userGoalsDelta: 0,
        oppGoalsDelta: 1,
        userXgDelta: 0,
        oppXgDelta: 0.41,
        yellowCardUser: false,
        momentumShift: -28,
        narration: 'El rival definió cruzado antes de que el bloque alcanzara a recomponerse.',
      };
    }
    return {
      userGoalsDelta: 0,
      oppGoalsDelta: 0,
      userXgDelta: 0.12,
      oppXgDelta: 0.15,
      yellowCardUser: false,
      momentumShift: 14,
      narration: keeper
        ? `Gran cierre defensivo y seguridad de ${keeper}. Tu equipo recuperó la iniciativa.`
        : 'Gran cierre defensivo. Tu equipo controló la transición y recuperó la iniciativa.',
    };
  }

  // PRESSURE_SWING
  if (option.style === 'ATTACK') {
    if (r < 0.42 + edge * 0.2) {
      return {
        userGoalsDelta: 1,
        oppGoalsDelta: 0,
        userXgDelta: 0.39,
        oppXgDelta: 0.05,
        yellowCardUser: false,
        momentumShift: 30,
        narration: star
          ? `¡La presión alta dio frutos! ${star} sella un gol clave en el cierre.`
          : '¡La presión alta dio frutos en el cierre! Gol clave para tu equipo.',
      };
    }
    if (r > 0.78) {
      return {
        userGoalsDelta: 0,
        oppGoalsDelta: 1,
        userXgDelta: 0.22,
        oppXgDelta: 0.36,
        yellowCardUser: false,
        momentumShift: -26,
        narration: 'Con el equipo adelantado, el rival filtró una contra letal.',
      };
    }
  }
  return {
    userGoalsDelta: 0,
    oppGoalsDelta: 0,
    userXgDelta: 0.15,
    oppXgDelta: 0.11,
    yellowCardUser: false,
    momentumShift: 12,
    narration: 'Control emocional en los minutos finales. El plan táctico mantuvo el orden.',
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 10. Migración automática de partidas antiguas
// ──────────────────────────────────────────────────────────────────────────

export function migrateLoadedCareerState(
  state: DtCareerState,
  snapDateFn: (iso: string, dir?: 1 | -1) => string
): DtCareerState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);

  // 1. Corregir roles incompatibles (ej. POR guardado como CON) y asegurar sharpness inicial
  const players = state.players.map((p) => {
    const validRoles = getRolesForPosition(p.position);
    const hasInvalidRole = Boolean(
      p.assignedRole && !validRoles.some((r) => r.id === p.assignedRole)
    );
    const needsRole = !p.assignedRole || hasInvalidRole;
    const nextRole = needsRole ? getDefaultRoleForPlayer(p) : p.assignedRole;
    const nextSharpness = typeof p.sharpness === 'number' ? p.sharpness : 65;
    if (!needsRole && typeof p.sharpness === 'number') return p;
    return {
      ...p,
      assignedRole: nextRole,
      sharpness: nextSharpness,
    };
  });

  // 2. Reajustar fecha actual y partidos futuros NO jugados a días hábiles UFRO (Lun-Vie sin receso)
  const currentDateISO = snapDateFn(state.currentDateISO, 1);
  const matches = state.matches.map((m) => {
    if (m.played) return m;
    const snapped = snapDateFn(m.dateISO, 1);
    return snapped === m.dateISO ? m : { ...m, dateISO: snapped };
  });

  const calendarEvents = (state.calendarEvents ?? []).map((ev) => {
    const snapped = snapDateFn(ev.dateISO, 1);
    return snapped === ev.dateISO ? ev : { ...ev, dateISO: snapped };
  });

  // 3. Asegurar staff, continuidad y objetivos básicos si es una partida antigua
  const staff =
    state.staff && state.staff.length > 0
      ? state.staff
      : buildDefaultStaff(userClub?.divisionLevel ?? 1);
  const seasonsAtCurrentClub =
    typeof state.seasonsAtCurrentClub === 'number' ? state.seasonsAtCurrentClub : 1;

  const migrated: DtCareerState = {
    ...state,
    currentDateISO,
    players,
    matches,
    calendarEvents,
    staff,
    seasonsAtCurrentClub,
  };

  if (!migrated.boardObjectives || migrated.boardObjectives.length === 0) {
    migrated.boardObjectives = evaluateBoardObjectives(migrated);
  }

  return migrated;
}
