import type { SportType } from '../../types/tournament';

export type SlotRoleGroup = 'GK' | 'DEF' | 'MID' | 'FWD';
export type InstructionCategory = 'PORTERO' | 'DEFENSA' | 'MEDIOCAMPO' | 'ATAQUE' | 'GENERAL';

export interface FormationSlotCoordinate {
  /** Normalized pitch coordinate on a 0..100 vertical pitch (for tactics board & modal). */
  x: number;
  y: number;
  /** Alias for vertical tactics board X/Y (0..100). */
  pitchX?: number;
  pitchY?: number;
  /** Horizontal 2D match simulation X/Y (0..100, home defends left, attacks right). */
  simX?: number;
  simY?: number;
  /** Expected tactical role label shown on the pitch slot. */
  label: string;
  /** Canonical position group for matching & OVR/stat role checks. */
  roleGroup: SlotRoleGroup;
}

export interface PlayerInstructionOption {
  id: string;
  label: string;
  shortLabel: string;
  category: InstructionCategory;
  description: string;
  /** Gameplay modifiers directly consumed by matchSimEngine.ts */
  effects: {
    /** Shift along attacking direction in 0..100 field units (+ pushes forward, - holds deeper) */
    attackXShift: number;
    /** Shift along defending direction (+ pushes higher to press, - sits deeper in block) */
    defenseXShift: number;
    /** Lateral width push (+ widens toward touchline, - tucks centrally) */
    widthBias: number;
    /** Multiplier on shot probability & finishing accuracy */
    shotBonus: number;
    /** Multiplier on progressive/key pass accuracy & assist priority */
    passBonus: number;
    /** Multiplier on interception / tackle / pressing recovery chance */
    defendBonus: number;
    /** Multiplier on goalkeeper save probability (for GK instructions) */
    saveBonus: number;
    /** Multiplier on stamina/fitness drain (1.0 = normal, >1 = higher effort) */
    staminaCost: number;
    /** When true, defender shadows the opponent's highest-OVR attacker */
    manMarkStar?: boolean;
    /** When true, forward/mid drops to link play & trigger wall passes */
    dropToLink?: boolean;
    /** When true, player distributes long directly to attackers/opposite flank */
    longDistribution?: boolean;
    /** When true, defender holds defensive line and does not cross past midfield */
    holdLine?: boolean;
    /** When true, wide player cuts/tucks inside during possession */
    invertInside?: boolean;
    /** When true, attacker stays high near halfway line for rapid counter-attacks */
    stayForwardCounter?: boolean;
    /** When true, goalkeeper pushes out aggressively as an extra field player in possession */
    joinAttack?: boolean;
  };
}

export const FORMATION_SLOTS: Record<string, FormationSlotCoordinate[]> = {
  // Fútbol 7 (7 starters) — vertical orientation: own goal at bottom (y=88), attacking upward (y=14)
  '1-2-2-2': [
    { x: 50, y: 88, label: 'POR', roleGroup: 'GK' },
    { x: 30, y: 69, label: 'DEF I', roleGroup: 'DEF' },
    { x: 70, y: 69, label: 'DEF D', roleGroup: 'DEF' },
    { x: 28, y: 45, label: 'MED I', roleGroup: 'MID' },
    { x: 72, y: 45, label: 'MED D', roleGroup: 'MID' },
    { x: 34, y: 20, label: 'DEL I', roleGroup: 'FWD' },
    { x: 66, y: 20, label: 'DEL D', roleGroup: 'FWD' },
  ],
  '1-3-2-1': [
    { x: 50, y: 88, label: 'POR', roleGroup: 'GK' },
    { x: 20, y: 67, label: 'LAT I', roleGroup: 'DEF' },
    { x: 50, y: 72, label: 'CIERRE', roleGroup: 'DEF' },
    { x: 80, y: 67, label: 'LAT D', roleGroup: 'DEF' },
    { x: 34, y: 43, label: 'VOL I', roleGroup: 'MID' },
    { x: 66, y: 43, label: 'VOL D', roleGroup: 'MID' },
    { x: 50, y: 18, label: '9 REF', roleGroup: 'FWD' },
  ],
  '1-2-3-1': [
    { x: 50, y: 88, label: 'POR', roleGroup: 'GK' },
    { x: 32, y: 71, label: 'DEF I', roleGroup: 'DEF' },
    { x: 68, y: 71, label: 'DEF D', roleGroup: 'DEF' },
    { x: 18, y: 44, label: 'EXT I', roleGroup: 'MID' },
    { x: 50, y: 48, label: 'PIVOTE', roleGroup: 'MID' },
    { x: 82, y: 44, label: 'EXT D', roleGroup: 'MID' },
    { x: 50, y: 18, label: 'DEL', roleGroup: 'FWD' },
  ],
  '1-3-1-2': [
    { x: 50, y: 88, label: 'POR', roleGroup: 'GK' },
    { x: 20, y: 68, label: 'LAT I', roleGroup: 'DEF' },
    { x: 50, y: 73, label: 'CIERRE', roleGroup: 'DEF' },
    { x: 80, y: 68, label: 'LAT D', roleGroup: 'DEF' },
    { x: 50, y: 46, label: 'PIVOTE', roleGroup: 'MID' },
    { x: 34, y: 20, label: 'DEL I', roleGroup: 'FWD' },
    { x: 66, y: 20, label: 'DEL D', roleGroup: 'FWD' },
  ],

  // Básquetbol 5v5
  '2-1-2 Zona': [
    { x: 32, y: 74, label: 'BASE', roleGroup: 'MID' },
    { x: 68, y: 74, label: 'ESC', roleGroup: 'MID' },
    { x: 50, y: 50, label: 'ALERO', roleGroup: 'FWD' },
    { x: 30, y: 26, label: 'A-PIV', roleGroup: 'DEF' },
    { x: 70, y: 26, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  '1-2-2 Presión': [
    { x: 50, y: 78, label: 'BASE', roleGroup: 'MID' },
    { x: 26, y: 54, label: 'ESC', roleGroup: 'MID' },
    { x: 74, y: 54, label: 'ALERO', roleGroup: 'FWD' },
    { x: 32, y: 26, label: 'A-PIV', roleGroup: 'DEF' },
    { x: 68, y: 26, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  '5-Out Abierto': [
    { x: 50, y: 80, label: 'BASE', roleGroup: 'MID' },
    { x: 18, y: 58, label: 'ESC', roleGroup: 'MID' },
    { x: 82, y: 58, label: 'ALERO', roleGroup: 'FWD' },
    { x: 24, y: 24, label: 'A-PIV', roleGroup: 'FWD' },
    { x: 76, y: 24, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  '1-3-1 Trampa': [
    { x: 50, y: 80, label: 'BASE', roleGroup: 'MID' },
    { x: 20, y: 50, label: 'ESC', roleGroup: 'MID' },
    { x: 50, y: 50, label: 'ALERO', roleGroup: 'MID' },
    { x: 80, y: 50, label: 'A-PIV', roleGroup: 'DEF' },
    { x: 50, y: 22, label: 'PÍVOT', roleGroup: 'DEF' },
  ],

  // Básquetbol 3x3
  'Triángulo 1-2': [
    { x: 50, y: 74, label: 'BASE', roleGroup: 'MID' },
    { x: 28, y: 34, label: 'ALERO', roleGroup: 'FWD' },
    { x: 72, y: 34, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  'Aislamiento 2-1': [
    { x: 30, y: 70, label: 'BASE', roleGroup: 'MID' },
    { x: 70, y: 70, label: 'ALERO', roleGroup: 'FWD' },
    { x: 50, y: 28, label: 'PÍVOT', roleGroup: 'DEF' },
  ],
  'Pick & Roll': [
    { x: 42, y: 72, label: 'BASE', roleGroup: 'MID' },
    { x: 58, y: 46, label: 'PÍVOT', roleGroup: 'DEF' },
    { x: 24, y: 32, label: 'ALERO', roleGroup: 'FWD' },
  ],

  // Voleibol 6v6
  '5-1 Clásico': [
    { x: 22, y: 30, label: 'PUNT I', roleGroup: 'FWD' },
    { x: 50, y: 26, label: 'CENT', roleGroup: 'DEF' },
    { x: 78, y: 30, label: 'OPU', roleGroup: 'FWD' },
    { x: 22, y: 70, label: 'LÍB', roleGroup: 'GK' },
    { x: 50, y: 74, label: 'PUNT D', roleGroup: 'MID' },
    { x: 78, y: 70, label: 'ARM', roleGroup: 'MID' },
  ],
  '4-2 Ofensivo': [
    { x: 24, y: 28, label: 'PUNT', roleGroup: 'FWD' },
    { x: 50, y: 26, label: 'CENT', roleGroup: 'DEF' },
    { x: 76, y: 28, label: 'ARM 1', roleGroup: 'MID' },
    { x: 24, y: 70, label: 'ARM 2', roleGroup: 'MID' },
    { x: 50, y: 74, label: 'LÍB', roleGroup: 'GK' },
    { x: 76, y: 70, label: 'OPU', roleGroup: 'FWD' },
  ],
  '6-2 Rotación': [
    { x: 22, y: 28, label: 'PUNT I', roleGroup: 'FWD' },
    { x: 50, y: 26, label: 'CENT', roleGroup: 'DEF' },
    { x: 78, y: 28, label: 'PUNT D', roleGroup: 'FWD' },
    { x: 24, y: 72, label: 'LÍB', roleGroup: 'GK' },
    { x: 50, y: 72, label: 'ARM', roleGroup: 'MID' },
    { x: 76, y: 72, label: 'OPU', roleGroup: 'MID' },
  ],
};

export interface ResolvedFormationSlot extends FormationSlotCoordinate {
  pitchX: number;
  pitchY: number;
  simX: number;
  simY: number;
}

export function getFormationSlots(
  sportType: SportType,
  formation: string
): ResolvedFormationSlot[] {
  const base =
    FORMATION_SLOTS[formation] ??
    (sportType === 'futbol7'
      ? FORMATION_SLOTS['1-2-2-2']
      : sportType === 'basquetbol'
        ? FORMATION_SLOTS['2-1-2 Zona']
        : sportType === 'basquetbol3x3'
          ? FORMATION_SLOTS['Triángulo 1-2']
          : FORMATION_SLOTS['5-1 Clásico']);

  return base.map((slot) => ({
    ...slot,
    pitchX: slot.x,
    pitchY: slot.y,
    simX: Math.max(7, Math.min(47, Math.round((100 - slot.y) * 0.56))),
    simY: slot.x,
  }));
}

export const PLAYER_INSTRUCTIONS_BY_SPORT: Record<SportType, PlayerInstructionOption[]> = {
  futbol7: [
    // ======================= PORTERO (9 instrucciones) =======================
    {
      id: 'gk_line',
      label: 'Bajo los Tres Palos',
      shortLabel: 'Bajo Palos',
      category: 'PORTERO',
      description: 'Prioriza reflejos puros sobre la línea y seguridad ante remates cercanos.',
      effects: {
        attackXShift: -3,
        defenseXShift: -2,
        widthBias: 0,
        shotBonus: 0,
        passBonus: -0.02,
        defendBonus: 0.05,
        saveBonus: 0.13,
        staminaCost: 0.92,
      },
    },
    {
      id: 'gk_sweeper',
      label: 'Portero Líbero (Salida con Pies)',
      shortLabel: 'Líbero',
      category: 'PORTERO',
      description: 'Se adelanta fuera del área para cortar pases largos y dar salida limpia.',
      effects: {
        attackXShift: 11,
        defenseXShift: 5,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.18,
        defendBonus: 0.14,
        saveBonus: 0.02,
        staminaCost: 1.12,
      },
    },
    {
      id: 'gk_long',
      label: 'Saque Largo al Pivote',
      shortLabel: 'Saque Largo',
      category: 'PORTERO',
      description: 'Lanza directo a los delanteros para saltar la presión rival y activar contras.',
      effects: {
        attackXShift: 2,
        defenseXShift: 0,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.14,
        defendBonus: 0.02,
        saveBonus: 0.05,
        staminaCost: 1.0,
        longDistribution: true,
      },
    },
    {
      id: 'gk_short_build',
      label: 'Salida en Corto Asociada',
      shortLabel: 'Salida Corta',
      category: 'PORTERO',
      description: 'Asegura el primer pase raso al cierre o laterales para iniciar con posesión.',
      effects: {
        attackXShift: 5,
        defenseXShift: 0,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.22,
        defendBonus: 0.04,
        saveBonus: 0.04,
        staminaCost: 1.0,
      },
    },
    {
      id: 'gk_rusher',
      label: 'Achique Agresivo 1 vs 1',
      shortLabel: 'Achique 1v1',
      category: 'PORTERO',
      description: 'Sale veloz a cerrar ángulo cuando un atacante rival rompe la última línea.',
      effects: {
        attackXShift: 6,
        defenseXShift: 7,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.02,
        defendBonus: 0.16,
        saveBonus: 0.1,
        staminaCost: 1.1,
      },
    },
    {
      id: 'gk_quick_counter',
      label: 'Contragolpe Relámpago',
      shortLabel: 'Saque Rápido',
      category: 'PORTERO',
      description: 'Apenas ataja lanza inmediatamente al extremo o delantero desmarcado.',
      effects: {
        attackXShift: 3,
        defenseXShift: 1,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.17,
        defendBonus: 0.03,
        saveBonus: 0.07,
        staminaCost: 1.04,
        longDistribution: true,
      },
    },
    {
      id: 'gk_aerial_boss',
      label: 'Dueño del Área Chica',
      shortLabel: 'Dueño Área',
      category: 'PORTERO',
      description: 'Domina centros cruzados y balones divididos protegiendo el punto penal.',
      effects: {
        attackXShift: 1,
        defenseXShift: 3,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.04,
        defendBonus: 0.12,
        saveBonus: 0.11,
        staminaCost: 1.02,
      },
    },
    {
      id: 'gk_seventh_man',
      label: 'Arquero Jugador (7° de Campo)',
      shortLabel: '7° Jugador',
      category: 'PORTERO',
      description: 'Se adelanta hasta tres cuartos en ataque posicional generando superioridad numérica.',
      effects: {
        attackXShift: 20,
        defenseXShift: 4,
        widthBias: 0,
        shotBonus: 0.08,
        passBonus: 0.2,
        defendBonus: 0.06,
        saveBonus: -0.05,
        staminaCost: 1.24,
        joinAttack: true,
      },
    },
    {
      id: 'gk_organizer',
      label: 'Voz de Mando Defensiva',
      shortLabel: 'Organizador',
      category: 'PORTERO',
      description: 'Ordena las marcas en bloque bajo y evita rebotes peligrosos en el área.',
      effects: {
        attackXShift: -1,
        defenseXShift: -1,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.06,
        defendBonus: 0.14,
        saveBonus: 0.09,
        staminaCost: 0.96,
      },
    },

    // ======================= DEFENSA (9 instrucciones) =======================
    {
      id: 'def_anchor',
      label: 'Cierre Fijo (Último Hombre)',
      shortLabel: 'Cierre Fijo',
      category: 'DEFENSA',
      description: 'Mantiene posición retrasada sin cruzar el mediocampo, protegiendo espaldas.',
      effects: {
        attackXShift: -10,
        defenseXShift: -7,
        widthBias: -9,
        shotBonus: -0.08,
        passBonus: 0.06,
        defendBonus: 0.24,
        saveBonus: 0,
        staminaCost: 0.9,
        holdLine: true,
      },
    },
    {
      id: 'def_wingback',
      label: 'Carrilero con Proyección',
      shortLabel: 'Carrilero',
      category: 'DEFENSA',
      description: 'Sube por la banda en ataque doblando al volante para tirar centros rasos.',
      effects: {
        attackXShift: 16,
        defenseXShift: 3,
        widthBias: 18,
        shotBonus: 0.06,
        passBonus: 0.15,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.25,
      },
    },
    {
      id: 'def_ballplaying',
      label: 'Central con Salida Limpia',
      shortLabel: 'Salida Limpia',
      category: 'DEFENSA',
      description: 'Rompe la primera presión rival filtrando pases verticales al mediocampo.',
      effects: {
        attackXShift: 6,
        defenseXShift: -1,
        widthBias: -4,
        shotBonus: 0.02,
        passBonus: 0.22,
        defendBonus: 0.08,
        saveBonus: 0,
        staminaCost: 1.05,
      },
    },
    {
      id: 'def_manmark',
      label: 'Marca Personal a la Figura',
      shortLabel: 'Marca Personal',
      category: 'DEFENSA',
      description: 'Persigue sombra a sombra al atacante de mayor OVR rival para anularlo.',
      effects: {
        attackXShift: -5,
        defenseXShift: 5,
        widthBias: 0,
        shotBonus: -0.06,
        passBonus: -0.02,
        defendBonus: 0.25,
        saveBonus: 0,
        staminaCost: 1.22,
        manMarkStar: true,
      },
    },
    {
      id: 'def_stopper',
      label: 'Defensor Anticipador (Stopper)',
      shortLabel: 'Anticipador',
      category: 'DEFENSA',
      description: 'Salta agresivamente a cortar pases antes de que el delantero pueda girar.',
      effects: {
        attackXShift: 1,
        defenseXShift: 9,
        widthBias: -4,
        shotBonus: 0,
        passBonus: 0.04,
        defendBonus: 0.22,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'def_inverted',
      label: 'Lateral Invertido (Interior)',
      shortLabel: 'Lat. Invertido',
      category: 'DEFENSA',
      description: 'En posesión se cierra al centro formando doble pivote junto al mediocampo.',
      effects: {
        attackXShift: 9,
        defenseXShift: 0,
        widthBias: -15,
        shotBonus: 0.03,
        passBonus: 0.18,
        defendBonus: 0.12,
        saveBonus: 0,
        staminaCost: 1.14,
        invertInside: true,
      },
    },
    {
      id: 'def_sweeper_cover',
      label: 'Cobertura Diagonal (Escoba)',
      shortLabel: 'Cobertura',
      category: 'DEFENSA',
      description: 'Bascula detrás de su compañero para barrer balones filtrados a la espalda.',
      effects: {
        attackXShift: -8,
        defenseXShift: -5,
        widthBias: -6,
        shotBonus: -0.05,
        passBonus: 0.08,
        defendBonus: 0.21,
        saveBonus: 0,
        staminaCost: 0.98,
        holdLine: true,
      },
    },
    {
      id: 'def_overlap_shooter',
      label: 'Lateral con Remate Exterior',
      shortLabel: 'Remate Ext.',
      category: 'DEFENSA',
      description: 'Acompaña la jugada por fuera y busca perfil cambiado para rematar de media distancia.',
      effects: {
        attackXShift: 13,
        defenseXShift: 1,
        widthBias: 10,
        shotBonus: 0.16,
        passBonus: 0.08,
        defendBonus: -0.02,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'def_long_switch',
      label: 'Cambio de Frente Largo',
      shortLabel: 'Cambio Frente',
      category: 'DEFENSA',
      description: 'Lanza pases cruzados largos desde el fondo hacia el costado libre.',
      effects: {
        attackXShift: -3,
        defenseXShift: -3,
        widthBias: 4,
        shotBonus: 0,
        passBonus: 0.2,
        defendBonus: 0.12,
        saveBonus: 0,
        staminaCost: 1.0,
        longDistribution: true,
      },
    },

    // ======================= MEDIOCAMPO (9 instrucciones) =======================
    {
      id: 'mid_pivot',
      label: 'Pivote Equilibrio / Destructor',
      shortLabel: 'Pivote',
      category: 'MEDIOCAMPO',
      description: 'Sostiene el triángulo central, corta contras y asegura la primera entrega.',
      effects: {
        attackXShift: -6,
        defenseXShift: -5,
        widthBias: -11,
        shotBonus: -0.04,
        passBonus: 0.13,
        defendBonus: 0.23,
        saveBonus: 0,
        staminaCost: 1.06,
      },
    },
    {
      id: 'mid_playmaker',
      label: 'Armador Libre (Enganche)',
      shortLabel: 'Armador',
      category: 'MEDIOCAMPO',
      description: 'Flota entre líneas buscando paredes y pases filtrados decisivos al área.',
      effects: {
        attackXShift: 9,
        defenseXShift: 1,
        widthBias: -6,
        shotBonus: 0.08,
        passBonus: 0.27,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.04,
      },
    },
    {
      id: 'mid_boxtobox',
      label: 'Box-to-Box (Ida y Vuelta)',
      shortLabel: 'Box-to-Box',
      category: 'MEDIOCAMPO',
      description: 'Acompaña todas las jugadas: pisa el área rival y repliega a toda velocidad.',
      effects: {
        attackXShift: 12,
        defenseXShift: -4,
        widthBias: 0,
        shotBonus: 0.13,
        passBonus: 0.09,
        defendBonus: 0.13,
        saveBonus: 0,
        staminaCost: 1.28,
      },
    },
    {
      id: 'mid_winger',
      label: 'Extremo Abierto / Diagonal',
      shortLabel: 'Extremo',
      category: 'MEDIOCAMPO',
      description: 'Estira la cancha pegado a la línea y recorta en diagonal hacia el área.',
      effects: {
        attackXShift: 14,
        defenseXShift: 4,
        widthBias: 18,
        shotBonus: 0.15,
        passBonus: 0.11,
        defendBonus: -0.06,
        saveBonus: 0,
        staminaCost: 1.16,
      },
    },
    {
      id: 'mid_regista',
      label: 'Organizador Retrasado (Regista)',
      shortLabel: 'Regista',
      category: 'MEDIOCAMPO',
      description: 'Desciende junto a los defensas para dictar el ritmo y lanzar pases precisos.',
      effects: {
        attackXShift: -7,
        defenseXShift: -3,
        widthBias: -8,
        shotBonus: 0.02,
        passBonus: 0.26,
        defendBonus: 0.08,
        saveBonus: 0,
        staminaCost: 1.0,
        dropToLink: true,
      },
    },
    {
      id: 'mid_mezzala',
      label: 'Interior de Ruptura (Mezzala)',
      shortLabel: 'Mezzala',
      category: 'MEDIOCAMPO',
      description: 'Ataca el pasillo intermedio entre central y lateral generando superioridades.',
      effects: {
        attackXShift: 11,
        defenseXShift: 2,
        widthBias: 11,
        shotBonus: 0.12,
        passBonus: 0.16,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'mid_ballwinner',
      label: 'Recuperador en Presión',
      shortLabel: 'Recuperador',
      category: 'MEDIOCAMPO',
      description: 'Persigue agresivamente al poseedor rival en zona media para robar rápido.',
      effects: {
        attackXShift: 2,
        defenseXShift: 11,
        widthBias: -3,
        shotBonus: -0.02,
        passBonus: 0.05,
        defendBonus: 0.26,
        saveBonus: 0,
        staminaCost: 1.26,
      },
    },
    {
      id: 'mid_shadow_striker',
      label: 'Llegador de Segunda Línea',
      shortLabel: 'Llegador',
      category: 'MEDIOCAMPO',
      description: 'Aprovecha los huecos que abre el delantero para llegar al área y definir.',
      effects: {
        attackXShift: 16,
        defenseXShift: 2,
        widthBias: -5,
        shotBonus: 0.21,
        passBonus: 0.06,
        defendBonus: -0.05,
        saveBonus: 0,
        staminaCost: 1.15,
      },
    },
    {
      id: 'mid_wall_pass',
      label: 'Especialista en Paredes Cortas',
      shortLabel: 'Paredes',
      category: 'MEDIOCAMPO',
      description: 'Teje triangulaciones rápidas a un toque en F7 para romper bloques cerrados.',
      effects: {
        attackXShift: 5,
        defenseXShift: 0,
        widthBias: -4,
        shotBonus: 0.06,
        passBonus: 0.23,
        defendBonus: 0.06,
        saveBonus: 0,
        staminaCost: 1.1,
      },
    },

    // ======================= ATAQUE (9 instrucciones) =======================
    {
      id: 'fwd_poacher',
      label: 'Cazagoles / Desmarque al Área',
      shortLabel: 'Cazagoles',
      category: 'ATAQUE',
      description: 'Fija a los centrales cerca del área y define al primer toque.',
      effects: {
        attackXShift: 14,
        defenseXShift: 11,
        widthBias: -6,
        shotBonus: 0.25,
        passBonus: -0.04,
        defendBonus: -0.08,
        saveBonus: 0,
        staminaCost: 0.96,
      },
    },
    {
      id: 'fwd_false9',
      label: 'Falso 9 (Apoyo y Paredes)',
      shortLabel: 'Falso 9',
      category: 'ATAQUE',
      description: 'Desciende al mediocampo para asociarse, atraer marcas y habilitar volantes.',
      effects: {
        attackXShift: -8,
        defenseXShift: 2,
        widthBias: -5,
        shotBonus: 0.05,
        passBonus: 0.25,
        defendBonus: 0.06,
        saveBonus: 0,
        staminaCost: 1.08,
        dropToLink: true,
      },
    },
    {
      id: 'fwd_press',
      label: 'Presión Alta en Salida',
      shortLabel: 'Presión Alta',
      category: 'ATAQUE',
      description: 'Asfixia al arquero y cierre rival para forzar robos cerca del área contraria.',
      effects: {
        attackXShift: 9,
        defenseXShift: 16,
        widthBias: 0,
        shotBonus: 0.11,
        passBonus: 0.04,
        defendBonus: 0.22,
        saveBonus: 0,
        staminaCost: 1.3,
      },
    },
    {
      id: 'fwd_target',
      label: 'Pivote Ofensivo (De Espaldas)',
      shortLabel: 'Pivote 9',
      category: 'ATAQUE',
      description: 'Recibe de espaldas al arco, aguanta la marca física y descarga de frente.',
      effects: {
        attackXShift: 7,
        defenseXShift: 5,
        widthBias: -9,
        shotBonus: 0.14,
        passBonus: 0.18,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.04,
        dropToLink: true,
      },
    },
    {
      id: 'fwd_inside_cut',
      label: 'Extremo a Pierna Cambiada',
      shortLabel: 'Diagonal Int.',
      category: 'ATAQUE',
      description: 'Parte abierto por banda y recorta hacia el eje buscando tiro colocado.',
      effects: {
        attackXShift: 12,
        defenseXShift: 6,
        widthBias: 15,
        shotBonus: 0.21,
        passBonus: 0.08,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.16,
        invertInside: true,
      },
    },
    {
      id: 'fwd_channel_runner',
      label: 'Ruptura a la Espalda',
      shortLabel: 'Al Espacio',
      category: 'ATAQUE',
      description: 'Pica constantemente al espacio vacío detrás de la defensa en transición.',
      effects: {
        attackXShift: 17,
        defenseXShift: 12,
        widthBias: 7,
        shotBonus: 0.2,
        passBonus: 0.04,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.22,
      },
    },
    {
      id: 'fwd_complete',
      label: 'Delantero Completo (Libre)',
      shortLabel: 'Completo',
      category: 'ATAQUE',
      description: 'Alterna apoyos asociativos con desmarques al área leyendo el espacio libre.',
      effects: {
        attackXShift: 8,
        defenseXShift: 5,
        widthBias: 0,
        shotBonus: 0.17,
        passBonus: 0.14,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.14,
      },
    },
    {
      id: 'fwd_counter_spear',
      label: 'Punta de Contragolpe',
      shortLabel: 'Contragolpe',
      category: 'ATAQUE',
      description: 'Queda descolgado cerca de mitad de cancha listo para explotar cada robo.',
      effects: {
        attackXShift: 15,
        defenseXShift: 15,
        widthBias: 0,
        shotBonus: 0.22,
        passBonus: 0.05,
        defendBonus: -0.1,
        saveBonus: 0,
        staminaCost: 0.9,
        stayForwardCounter: true,
      },
    },
    {
      id: 'fwd_wide_support',
      label: 'Segundo Punta Asociativo',
      shortLabel: '2° Punta',
      category: 'ATAQUE',
      description: 'Conecta mediocampo y área rival ofreciendo pared y remate de media distancia.',
      effects: {
        attackXShift: 3,
        defenseXShift: 3,
        widthBias: 6,
        shotBonus: 0.15,
        passBonus: 0.19,
        defendBonus: 0.05,
        saveBonus: 0,
        staminaCost: 1.12,
      },
    },
  ],
  basquetbol: [
    {
      id: 'bk_floor_general',
      label: 'Base Organizador',
      shortLabel: 'Organizador',
      category: 'MEDIOCAMPO',
      description: 'Controla el ritmo del balón y genera tiros abiertos para sus compañeros.',
      effects: {
        attackXShift: -4,
        defenseXShift: 2,
        widthBias: 0,
        shotBonus: 0.04,
        passBonus: 0.24,
        defendBonus: 0.08,
        saveBonus: 0,
        staminaCost: 1.04,
      },
    },
    {
      id: 'bk_combo_guard',
      label: 'Escolta Anotador (Pick & Pop)',
      shortLabel: 'Combo Guard',
      category: 'MEDIOCAMPO',
      description: 'Alterna creación con tiros tras bote saliendo de cortinas indirectas.',
      effects: {
        attackXShift: 4,
        defenseXShift: 2,
        widthBias: 8,
        shotBonus: 0.16,
        passBonus: 0.14,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.12,
      },
    },
    {
      id: 'bk_sharpshooter',
      label: 'Tirador de Perímetro (3 pts)',
      shortLabel: 'Triplero',
      category: 'ATAQUE',
      description: 'Busca salidas por cortinas para castigar desde el arco de tres puntos.',
      effects: {
        attackXShift: 6,
        defenseXShift: 0,
        widthBias: 16,
        shotBonus: 0.23,
        passBonus: 0.02,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.05,
      },
    },
    {
      id: 'bk_slasher',
      label: 'Penetrador al Aro',
      shortLabel: 'Penetrador',
      category: 'ATAQUE',
      description: 'Ataca el aro en velocidad generando puntos en la pintura y descargas.',
      effects: {
        attackXShift: 12,
        defenseXShift: 4,
        widthBias: -4,
        shotBonus: 0.19,
        passBonus: 0.1,
        defendBonus: 0.02,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'bk_two_way_wing',
      label: 'Alero 3&D (Triple y Defensa)',
      shortLabel: 'Alero 3&D',
      category: 'ATAQUE',
      description: 'Abre la cancha en las esquinas y marca fuerte al perimetral rival.',
      effects: {
        attackXShift: 5,
        defenseXShift: 6,
        widthBias: 14,
        shotBonus: 0.14,
        passBonus: 0.06,
        defendBonus: 0.16,
        saveBonus: 0,
        staminaCost: 1.16,
      },
    },
    {
      id: 'bk_lockdown',
      label: 'Defensor Perimetral (Marca)',
      shortLabel: 'Marca Férrea',
      category: 'DEFENSA',
      description: 'Asfixia al anotador rival y roba líneas de pase.',
      effects: {
        attackXShift: -2,
        defenseXShift: 8,
        widthBias: 0,
        shotBonus: -0.04,
        passBonus: 0.04,
        defendBonus: 0.24,
        saveBonus: 0,
        staminaCost: 1.2,
        manMarkStar: true,
      },
    },
    {
      id: 'bk_rim_protector',
      label: 'Protector del Aro y Rebotes',
      shortLabel: 'Protector Aro',
      category: 'DEFENSA',
      description: 'Asegura la tabla defensiva y tapona ingresos a la pintura.',
      effects: {
        attackXShift: -5,
        defenseXShift: -8,
        widthBias: -10,
        shotBonus: 0.06,
        passBonus: 0.02,
        defendBonus: 0.22,
        saveBonus: 0.12,
        staminaCost: 1.02,
      },
    },
    {
      id: 'bk_post_scorer',
      label: 'Pívot Dominante en Pintura',
      shortLabel: 'Poste Bajo',
      category: 'DEFENSA',
      description: 'Sella en el poste bajo buscando canastas de alto porcentaje y rebotes ofensivos.',
      effects: {
        attackXShift: 10,
        defenseXShift: -5,
        widthBias: -10,
        shotBonus: 0.2,
        passBonus: 0.06,
        defendBonus: 0.14,
        saveBonus: 0.06,
        staminaCost: 1.12,
      },
    },
  ],
  basquetbol3x3: [
    {
      id: 'bk3_pickroll',
      label: 'Maestro del Pick & Roll',
      shortLabel: 'Pick & Roll',
      category: 'MEDIOCAMPO',
      description: 'Juega cortinas constantes para liberar tiros de 2 puntos o caídas al aro.',
      effects: {
        attackXShift: 4,
        defenseXShift: 2,
        widthBias: 0,
        shotBonus: 0.12,
        passBonus: 0.2,
        defendBonus: 0.06,
        saveBonus: 0,
        staminaCost: 1.12,
      },
    },
    {
      id: 'bk3_iso_creator',
      label: 'Creador en 1 vs 1',
      shortLabel: 'Aislamiento',
      category: 'MEDIOCAMPO',
      description: 'Rompe a su marca desde el drible forzando ayudas para asistir o definir.',
      effects: {
        attackXShift: 9,
        defenseXShift: 3,
        widthBias: 4,
        shotBonus: 0.18,
        passBonus: 0.14,
        defendBonus: 0.02,
        saveBonus: 0,
        staminaCost: 1.18,
      },
    },
    {
      id: 'bk3_sniper',
      label: 'Especialista Arco de 2 pts',
      shortLabel: 'Tirador 2pts',
      category: 'ATAQUE',
      description: 'Abre la media cancha para castigar de larga distancia.',
      effects: {
        attackXShift: 2,
        defenseXShift: 0,
        widthBias: 15,
        shotBonus: 0.23,
        passBonus: 0.04,
        defendBonus: -0.02,
        saveBonus: 0,
        staminaCost: 1.04,
      },
    },
    {
      id: 'bk3_cutter',
      label: 'Cortador Backdoor al Aro',
      shortLabel: 'Corte Aro',
      category: 'ATAQUE',
      description: 'Corta sin balón por la línea de fondo para bandejas limpias.',
      effects: {
        attackXShift: 12,
        defenseXShift: 4,
        widthBias: -4,
        shotBonus: 0.19,
        passBonus: 0.08,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.16,
      },
    },
    {
      id: 'bk3_stopper',
      label: 'Defensa Físico + Rebotes',
      shortLabel: 'Defensa/Reb',
      category: 'DEFENSA',
      description: 'Domina el contacto cerca del aro y asegura segundas oportunidades.',
      effects: {
        attackXShift: 6,
        defenseXShift: -6,
        widthBias: -8,
        shotBonus: 0.08,
        passBonus: 0.02,
        defendBonus: 0.24,
        saveBonus: 0.1,
        staminaCost: 1.15,
        manMarkStar: true,
      },
    },
    {
      id: 'bk3_glass_cleaner',
      label: 'Reboteador y Salida Rápida',
      shortLabel: 'Reboteador',
      category: 'DEFENSA',
      description: 'Asegura cada rebote defensivo y despeja de inmediato fuera del arco.',
      effects: {
        attackXShift: 3,
        defenseXShift: -8,
        widthBias: -6,
        shotBonus: 0.06,
        passBonus: 0.14,
        defendBonus: 0.2,
        saveBonus: 0.08,
        staminaCost: 1.08,
      },
    },
  ],
  voleibol: [
    {
      id: 'vb_fast_setter',
      label: 'Armado Rápido en 1° Tiempo',
      shortLabel: 'Armado Rápido',
      category: 'MEDIOCAMPO',
      description: 'Acelera la distribución para desarmar el bloqueo rival.',
      effects: {
        attackXShift: 2,
        defenseXShift: 0,
        widthBias: 0,
        shotBonus: 0.04,
        passBonus: 0.25,
        defendBonus: 0.06,
        saveBonus: 0,
        staminaCost: 1.05,
      },
    },
    {
      id: 'vb_setter_dump',
      label: 'Armador con Toque Sorpresa',
      shortLabel: 'Toque Red',
      category: 'MEDIOCAMPO',
      description: 'Engaña al bloqueo rival definiendo de segundo toque cuando hay hueco.',
      effects: {
        attackXShift: 6,
        defenseXShift: 2,
        widthBias: 0,
        shotBonus: 0.14,
        passBonus: 0.18,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.1,
      },
    },
    {
      id: 'vb_power_spike',
      label: 'Remate Potente en Diagonal',
      shortLabel: 'Remate Diag.',
      category: 'ATAQUE',
      description: 'Busca potencia máxima sobre el bloqueo para cerrar puntos rápido.',
      effects: {
        attackXShift: 8,
        defenseXShift: 2,
        widthBias: 8,
        shotBonus: 0.24,
        passBonus: -0.02,
        defendBonus: 0.02,
        saveBonus: 0,
        staminaCost: 1.16,
      },
    },
    {
      id: 'vb_pipe_attack',
      label: 'Ataque Zaguero (Pipe)',
      shortLabel: 'Ataque Pipe',
      category: 'ATAQUE',
      description: 'Sorprende atacando desde segunda línea por el centro de la cancha.',
      effects: {
        attackXShift: 5,
        defenseXShift: -2,
        widthBias: -4,
        shotBonus: 0.2,
        passBonus: 0.06,
        defendBonus: 0.08,
        saveBonus: 0,
        staminaCost: 1.14,
      },
    },
    {
      id: 'vb_ace_serve',
      label: 'Saque Agresivo (Caza Aces)',
      shortLabel: 'Saque Ace',
      category: 'ATAQUE',
      description: 'Arriesga en el servicio buscando puntos directos y desarmar la recepción.',
      effects: {
        attackXShift: 5,
        defenseXShift: 0,
        widthBias: 4,
        shotBonus: 0.18,
        passBonus: 0.06,
        defendBonus: 0.04,
        saveBonus: 0,
        staminaCost: 1.08,
      },
    },
    {
      id: 'vb_wall_block',
      label: 'Muro en la Red (Bloqueo)',
      shortLabel: 'Bloqueo Red',
      category: 'DEFENSA',
      description: 'Prioriza lectura y cierre en la red para frenar remates rivales.',
      effects: {
        attackXShift: 4,
        defenseXShift: 6,
        widthBias: -4,
        shotBonus: 0.06,
        passBonus: 0.02,
        defendBonus: 0.24,
        saveBonus: 0.12,
        staminaCost: 1.1,
      },
    },
    {
      id: 'vb_quick_middle',
      label: 'Central de Primer Tiempo',
      shortLabel: '1° Tiempo',
      category: 'DEFENSA',
      description: 'Fija al central rival atacando pelotas cortas y doblando bloqueos en puntas.',
      effects: {
        attackXShift: 7,
        defenseXShift: 5,
        widthBias: -2,
        shotBonus: 0.16,
        passBonus: 0.04,
        defendBonus: 0.18,
        saveBonus: 0.08,
        staminaCost: 1.15,
      },
    },
    {
      id: 'vb_libero_cover',
      label: 'Cobertura y Defensa Total',
      shortLabel: 'Cobertura',
      category: 'PORTERO',
      description: 'Protege la zona trasera levantando remates imposibles y asegurando recepción.',
      effects: {
        attackXShift: -5,
        defenseXShift: -6,
        widthBias: 0,
        shotBonus: -0.06,
        passBonus: 0.18,
        defendBonus: 0.22,
        saveBonus: 0.14,
        staminaCost: 1.04,
      },
    },
  ],
};

const LEGACY_INSTRUCTION_MAP: Record<string, string> = {
  'Presión alta constante': 'fwd_press',
  'Quedarse atrás al atacar': 'def_anchor',
  'Llegar al área como sorpresa': 'mid_boxtobox',
  'Lanzador de tiros libres / penales': 'fwd_poacher',
  'Referente ofensivo principal': 'fwd_poacher',
  'Marca personal a la figura rival': 'def_manmark',
};

/**
 * Strictly checks whether a raw position string refers to a real Goalkeeper.
 * Explicitly avoids matching substrings like "Por definir" or "Deportista".
 */
export function isGoalkeeperPositionText(rawPos?: string | null): boolean {
  const up = (rawPos || '').trim().toUpperCase();
  if (!up || up.includes('POR DEFINIR') || up.includes('DEPORTISTA')) return false;
  return (
    up === 'POR' ||
    up === 'GK' ||
    up === 'ARQ' ||
    /^PORTER[OA]\b/.test(up) ||
    /\bARQUER[OA]\b/.test(up) ||
    /\bGUARDAMETA\b/.test(up) ||
    /\bGOALKEEPER\b/.test(up)
  );
}

/**
 * Maps a slot roleGroup (authoritative when on the pitch) or player position string
 * to its canonical instruction category.
 */
export function getInstructionCategoryForPosition(
  sportType: SportType,
  position?: string,
  slotRoleGroup?: SlotRoleGroup,
  slotIndex: number = -1
): InstructionCategory {
  if (sportType === 'futbol7') {
    if (slotRoleGroup === 'GK') return 'PORTERO';
    if (slotRoleGroup === 'DEF') return 'DEFENSA';
    if (slotRoleGroup === 'MID') return 'MEDIOCAMPO';
    if (slotRoleGroup === 'FWD') return 'ATAQUE';
    if (slotIndex === 0) return 'PORTERO';

    const up = (position || '').trim().toUpperCase();
    if (isGoalkeeperPositionText(up)) return 'PORTERO';
    if (
      up === 'DEF' ||
      up.includes('DEFENSA') ||
      up.includes('LATERAL') ||
      up.includes('CENTRAL') ||
      up.includes('CIERRE') ||
      up.startsWith('LAT')
    ) {
      return 'DEFENSA';
    }
    if (
      up === 'MED' ||
      up.includes('MEDIO') ||
      up.includes('VOLANTE') ||
      up.includes('PIVOTE') ||
      up.includes('ENGANCHE') ||
      up.startsWith('VOL') ||
      up.startsWith('EXT')
    ) {
      return 'MEDIOCAMPO';
    }
    return 'ATAQUE';
  }

  if (sportType === 'voleibol') {
    if (slotRoleGroup === 'GK') return 'PORTERO';
    if (slotRoleGroup === 'DEF') return 'DEFENSA';
    if (slotRoleGroup === 'MID') return 'MEDIOCAMPO';
    if (slotRoleGroup === 'FWD') return 'ATAQUE';
    const up = (position || '').toUpperCase();
    if (up.includes('LÍB') || up.includes('LIB')) return 'PORTERO';
    if (up.includes('CENT')) return 'DEFENSA';
    if (up.includes('ARM')) return 'MEDIOCAMPO';
    return 'ATAQUE';
  }

  // Básquetbol 5v5 & 3x3
  if (slotRoleGroup === 'DEF') return 'DEFENSA';
  if (slotRoleGroup === 'MID') return 'MEDIOCAMPO';
  if (slotRoleGroup === 'FWD') return 'ATAQUE';
  const up = (position || '').toUpperCase();
  if (up.includes('PÍVOT') || up.includes('PIVOT') || up.includes('ALA')) return 'DEFENSA';
  if (up.includes('BASE') || up.includes('ESC')) return 'MEDIOCAMPO';
  return 'ATAQUE';
}

export function getCategoryDisplayLabel(
  sportType: SportType,
  category: InstructionCategory
): string {
  if (sportType === 'futbol7') {
    if (category === 'PORTERO') return 'Portero';
    if (category === 'DEFENSA') return 'Defensa';
    if (category === 'MEDIOCAMPO') return 'Mediocampo';
    if (category === 'ATAQUE') return 'Delantero';
  }
  if (sportType === 'voleibol') {
    if (category === 'PORTERO') return 'Líbero / Defensa';
    if (category === 'DEFENSA') return 'Central / Bloqueo';
    if (category === 'MEDIOCAMPO') return 'Armador';
    if (category === 'ATAQUE') return 'Punta / Opuesto';
  }
  if (category === 'DEFENSA') return 'Interior / Pívot';
  if (category === 'MEDIOCAMPO') return 'Base / Escolta';
  return 'Alero / Perímetro';
}

export function getDefaultInstructionForPosition(
  sportType: SportType,
  position: string,
  slotIndex: number = -1,
  slotRoleGroup?: SlotRoleGroup
): string {
  const category = getInstructionCategoryForPosition(sportType, position, slotRoleGroup, slotIndex);
  const idx = Math.max(0, slotIndex);

  if (sportType === 'futbol7') {
    if (category === 'PORTERO') return 'gk_line';
    if (category === 'DEFENSA') {
      const defaults = ['def_anchor', 'def_wingback', 'def_ballplaying'];
      return defaults[idx % defaults.length];
    }
    if (category === 'MEDIOCAMPO') {
      const defaults = ['mid_pivot', 'mid_playmaker', 'mid_boxtobox', 'mid_winger'];
      return defaults[idx % defaults.length];
    }
    const fwdDefaults = ['fwd_poacher', 'fwd_false9', 'fwd_press'];
    return fwdDefaults[idx % fwdDefaults.length];
  }

  if (sportType === 'basquetbol') {
    if (category === 'MEDIOCAMPO') return idx % 2 === 0 ? 'bk_floor_general' : 'bk_combo_guard';
    if (category === 'DEFENSA') return idx % 2 === 0 ? 'bk_rim_protector' : 'bk_post_scorer';
    return idx % 2 === 0 ? 'bk_sharpshooter' : 'bk_slasher';
  }
  if (sportType === 'basquetbol3x3') {
    if (category === 'MEDIOCAMPO') return 'bk3_pickroll';
    if (category === 'DEFENSA') return 'bk3_stopper';
    return 'bk3_sniper';
  }
  if (category === 'PORTERO') return 'vb_libero_cover';
  if (category === 'DEFENSA') return 'vb_wall_block';
  if (category === 'MEDIOCAMPO') return 'vb_fast_setter';
  return 'vb_power_spike';
}

/**
 * Returns the position-correlated instructions for a player/slot.
 * In Fútbol 7, strictly returns ONLY the 9 instructions belonging to the player's
 * slot/position category so outfielders never receive Goalkeeper instructions (and vice-versa).
 */
export function getSuggestedInstructionsForPosition(
  sportType: SportType,
  position: string,
  slotRoleGroup?: SlotRoleGroup,
  slotIndex: number = -1
): PlayerInstructionOption[] {
  const catalog = PLAYER_INSTRUCTIONS_BY_SPORT[sportType] ?? PLAYER_INSTRUCTIONS_BY_SPORT.futbol7;
  const primaryCat = getInstructionCategoryForPosition(
    sportType,
    position,
    slotRoleGroup,
    slotIndex
  );
  const matching = catalog.filter((c) => c.category === primaryCat);
  if (sportType === 'futbol7') {
    return matching;
  }
  return matching.length > 0
    ? [...matching, ...catalog.filter((c) => c.category !== primaryCat)]
    : catalog;
}

/**
 * Resolves a player's active instruction while enforcing strict position correlation:
 * in Fútbol 7, an outfield player can never resolve to a PORTERO instruction,
 * and a goalkeeper in slot 0 always resolves to a PORTERO instruction.
 */
export function resolvePlayerInstruction(
  sportType: SportType,
  rawInstruction?: string | null,
  fallbackPosition?: string,
  slotRoleGroup?: SlotRoleGroup,
  slotIndex: number = -1
): PlayerInstructionOption {
  const catalog = PLAYER_INSTRUCTIONS_BY_SPORT[sportType] ?? PLAYER_INSTRUCTIONS_BY_SPORT.futbol7;
  const expectedCat = getInstructionCategoryForPosition(
    sportType,
    fallbackPosition,
    slotRoleGroup,
    slotIndex
  );

  let found: PlayerInstructionOption | undefined;
  if (rawInstruction) {
    found = catalog.find(
      (opt) =>
        opt.id === rawInstruction ||
        opt.label === rawInstruction ||
        opt.shortLabel === rawInstruction
    );
    if (!found) {
      const mappedId = LEGACY_INSTRUCTION_MAP[rawInstruction];
      if (mappedId) {
        found = catalog.find((opt) => opt.id === mappedId);
      }
    }
  }

  // Enforce strict correlation in Fútbol 7 so outfielders NEVER keep GK instructions (or vice-versa)
  if (found && sportType === 'futbol7') {
    if (found.category === expectedCat) {
      return found;
    }
    // Mismatched category (e.g., player swapped between GK & outfield or legacy mis-assignment)
    const correctedId = getDefaultInstructionForPosition(
      sportType,
      fallbackPosition ?? '',
      slotIndex,
      slotRoleGroup
    );
    return catalog.find((opt) => opt.id === correctedId) ?? catalog.find((opt) => opt.category === expectedCat) ?? catalog[0];
  }

  if (found) return found;

  const fallbackId = getDefaultInstructionForPosition(
    sportType,
    fallbackPosition ?? '',
    slotIndex,
    slotRoleGroup
  );
  return catalog.find((opt) => opt.id === fallbackId) ?? catalog.find((opt) => opt.category === expectedCat) ?? catalog[0];
}
