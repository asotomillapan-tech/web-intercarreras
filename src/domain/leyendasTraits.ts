import type { LeyendasCareerState, LeyendasMiniGameKind } from './leyendasEngine';
import { countTotyAwards } from './leyendasToty';

export type LeyendasTraitId =
  | 'SET_PIECE_SPECIALIST'
  | 'CLUTCH_FINISHER'
  | 'PLAYOFF_WALL'
  | 'LOCKER_ROOM_CAPTAIN'
  | 'TOTY_MAGNET'
  | 'IRON_LUNGS'
  | 'PRESS_DARLING'
  | 'GIANT_SLAYER';

export interface LeyendasTraitMeta {
  id: LeyendasTraitId;
  name: string;
  shortLabel: string;
  description: string;
  effectSummary: string;
  tone: 'gold' | 'ice' | 'emerald' | 'violet';
}

export const LEYENDAS_TRAIT_CATALOG: Record<LeyendasTraitId, LeyendasTraitMeta> = {
  SET_PIECE_SPECIALIST: {
    id: 'SET_PIECE_SPECIALIST',
    name: 'Especialista en Pelota Parada',
    shortLabel: 'Pelota Parada',
    description: 'Clavaste jugadas decisivas con precisión quirúrgica.',
    effectSummary: '+2.5% zona óptima en tiros libres, penales, libres y saques',
    tone: 'violet',
  },
  CLUTCH_FINISHER: {
    id: 'CLUTCH_FINISHER',
    name: 'Clutch de Último Segundo',
    shortLabel: 'Clutch S2',
    description: 'Brillas cuando el reloj aprieta y se definen llaves.',
    effectSummary: '+2% zona óptima y medidor más controlable en playoffs S2',
    tone: 'gold',
  },
  PLAYOFF_WALL: {
    id: 'PLAYOFF_WALL',
    name: 'Muro en Playoffs',
    shortLabel: 'Muro Playoffs',
    description: 'Referente defensivo o de arco/red que sostiene al equipo.',
    effectSummary: '+3.5 pts nota TOTY individual y +2 rendimiento en S2',
    tone: 'emerald',
  },
  LOCKER_ROOM_CAPTAIN: {
    id: 'LOCKER_ROOM_CAPTAIN',
    name: 'Capitán del Camarín',
    shortLabel: 'Capitán',
    description: 'Liderazgo sostenido defendiendo el escudo temporada tras temporada.',
    effectSummary: '+1 OVR de sinergia al plantel y +8% XP cada semestre',
    tone: 'gold',
  },
  TOTY_MAGNET: {
    id: 'TOTY_MAGNET',
    name: 'Imán de los TOTYs',
    shortLabel: 'Imán TOTY',
    description: 'La comunidad y la prensa UFRO siguen de cerca tu rendimiento.',
    effectSummary: '+3 pts base en votación TOTY y mejor clima en entrevistas',
    tone: 'ice',
  },
  IRON_LUNGS: {
    id: 'IRON_LUNGS',
    name: 'Pulmón Inagotable',
    shortLabel: 'Pulmón',
    description: 'Resistencia probada completando semestres al hilo sin lesiones.',
    effectSummary: '-6% carga física y resistencia ante lluvia/frío de Temuco',
    tone: 'emerald',
  },
  PRESS_DARLING: {
    id: 'PRESS_DARLING',
    name: 'Dueño de los Micrófonos',
    shortLabel: 'Prensa UFRO',
    description: 'Dominaste los duelos psicológicos ante Deportes UFRO.',
    effectSummary: '+15 XP extra y mayor calma bajo presión ante tu rival',
    tone: 'violet',
  },
  GIANT_SLAYER: {
    id: 'GIANT_SLAYER',
    name: 'Matagigantes UFRO',
    shortLabel: 'Matagigantes',
    description: 'Ganaste galones enfrentando rivales superiores o subiendo desde abajo.',
    effectSummary: '+2.5 rendimiento colectivo ante equipos de mayor OVR',
    tone: 'gold',
  },
};

export interface LeyendasTraitContext {
  career: LeyendasCareerState;
  perfectMomentsCount: number;
  wonInterviewMindGame?: boolean;
  wonTotyNow?: boolean;
  wonTitleInLowerDiv?: boolean;
}

const DEFENSIVE_POSITIONS = new Set(['DEF', 'ARQ', 'PIV', 'CEN', 'LIB']);

/**
 * Evaluates newly unlocked traits based on authentic in-career milestones.
 * Returns the deduplicated updated trait list plus any traits unlocked on this step.
 */
export function evaluateUnlockedTraits(ctx: LeyendasTraitContext): {
  allTraits: LeyendasTraitId[];
  newlyUnlocked: LeyendasTraitId[];
} {
  const existing = new Set<LeyendasTraitId>(ctx.career.traits ?? []);
  const newlyUnlocked: LeyendasTraitId[] = [];

  const grant = (id: LeyendasTraitId) => {
    if (!existing.has(id)) {
      existing.add(id);
      newlyUnlocked.push(id);
    }
  };

  if (ctx.perfectMomentsCount >= 2) {
    grant('SET_PIECE_SPECIALIST');
  }

  if (
    ctx.perfectMomentsCount >= 3 ||
    (ctx.career.gauntletsWon ?? 0) >= 1 ||
    (ctx.career.momentum >= 3 && ctx.career.semestersPlayed >= 2)
  ) {
    grant('CLUTCH_FINISHER');
  }

  if (
    (DEFENSIVE_POSITIONS.has(ctx.career.pos) && ctx.career.ovr >= 78) ||
    (ctx.career.trophies.length >= 1 && DEFENSIVE_POSITIONS.has(ctx.career.pos))
  ) {
    grant('PLAYOFF_WALL');
  }

  const maxClubSemesters = Math.max(
    0,
    ...Object.values(ctx.career.clubSemesters ?? {})
  );
  if (
    maxClubSemesters >= 4 ||
    ctx.career.role === 'Capitán Leyenda'
  ) {
    grant('LOCKER_ROOM_CAPTAIN');
  }

  if (ctx.wonTotyNow || countTotyAwards(ctx.career.awards) >= 1) {
    grant('TOTY_MAGNET');
  }

  if (ctx.career.semestersPlayed >= 4 && ctx.career.injuriesCount === 0) {
    grant('IRON_LUNGS');
  }

  if (ctx.wonInterviewMindGame) {
    grant('PRESS_DARLING');
  }

  if (
    ctx.wonTitleInLowerDiv ||
    ctx.career.climbedFromThirdToFirst ||
    (ctx.career.rival && ctx.career.rival.h2hWins >= 3 && ctx.career.rival.ovr >= ctx.career.ovr)
  ) {
    grant('GIANT_SLAYER');
  }

  return {
    allTraits: Array.from(existing),
    newlyUnlocked,
  };
}

export interface TraitMiniGameModifiers {
  sweetSpotBonus: number;
  speedDelta: number;
  activeTraitNames: string[];
}

const SET_PIECE_KINDS = new Set<LeyendasMiniGameKind>([
  'penalty_kick',
  'free_kick',
  'free_throw_clutch',
  'volleyball_serve',
  'penalty_save',
]);

export function getTraitMiniGameModifiers(params: {
  traits: LeyendasTraitId[];
  kind: LeyendasMiniGameKind;
  semester: 1 | 2;
  isRivalClash?: boolean;
}): TraitMiniGameModifiers {
  const set = new Set(params.traits);
  let sweetSpotBonus = 0;
  let speedDelta = 0;
  const activeTraitNames: string[] = [];

  if (set.has('SET_PIECE_SPECIALIST') && SET_PIECE_KINDS.has(params.kind)) {
    sweetSpotBonus += 2.5;
    activeTraitNames.push(LEYENDAS_TRAIT_CATALOG.SET_PIECE_SPECIALIST.shortLabel);
  }

  if (set.has('CLUTCH_FINISHER') && params.semester === 2) {
    sweetSpotBonus += 2;
    speedDelta -= 0.05;
    activeTraitNames.push(LEYENDAS_TRAIT_CATALOG.CLUTCH_FINISHER.shortLabel);
  }

  if (set.has('PRESS_DARLING') && params.isRivalClash) {
    sweetSpotBonus += 1.5;
    speedDelta -= 0.03;
    activeTraitNames.push(LEYENDAS_TRAIT_CATALOG.PRESS_DARLING.shortLabel);
  }

  return { sweetSpotBonus, speedDelta, activeTraitNames };
}
