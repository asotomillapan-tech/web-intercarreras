import type { SportType } from '../../types/tournament';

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
  roleGroup: 'GK' | 'DEF' | 'MID' | 'FWD';
}

export interface PlayerInstructionOption {
  id: string;
  label: string;
  shortLabel: string;
  category: 'PORTERO' | 'DEFENSA' | 'MEDIOCAMPO' | 'ATAQUE' | 'GENERAL';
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
    /** When true, forward drops to link play & trigger wall passes */
    dropToLink?: boolean;
    /** When true, GK distributes long directly to attackers */
    longDistribution?: boolean;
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
    // Portero
    {
      id: 'gk_sweeper',
      label: 'Portero Líbero (Salida con pies)',
      shortLabel: 'Líbero',
      category: 'PORTERO',
      description: 'Se adelanta para cortar pases largos y ofrecer apoyo en la salida en corto.',
      effects: {
        attackXShift: 9,
        defenseXShift: 5,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.16,
        defendBonus: 0.12,
        saveBonus: 0.02,
        staminaCost: 1.08,
      },
    },
    {
      id: 'gk_line',
      label: 'Bajo los Tres Palos',
      shortLabel: 'Bajo Palos',
      category: 'PORTERO',
      description: 'Prioriza reflejos en la línea y achique seguro dentro del área chica.',
      effects: {
        attackXShift: -3,
        defenseXShift: -2,
        widthBias: 0,
        shotBonus: 0,
        passBonus: -0.02,
        defendBonus: 0.04,
        saveBonus: 0.11,
        staminaCost: 0.94,
      },
    },
    {
      id: 'gk_long',
      label: 'Saque Largo al Pivote',
      shortLabel: 'Saque Largo',
      category: 'PORTERO',
      description: 'Lanza directo hacia los delanteros para saltar la presión rival y activar contras.',
      effects: {
        attackXShift: 2,
        defenseXShift: 0,
        widthBias: 0,
        shotBonus: 0,
        passBonus: 0.12,
        defendBonus: 0.02,
        saveBonus: 0.04,
        staminaCost: 1.0,
        longDistribution: true,
      },
    },
    // Defensa
    {
      id: 'def_anchor',
      label: 'Cierre Fijo (Último Hombre)',
      shortLabel: 'Cierre Fijo',
      category: 'DEFENSA',
      description: 'Mantiene posición retrasada protegiendo el eje central y cubriendo espaldas.',
      effects: {
        attackXShift: -8,
        defenseXShift: -6,
        widthBias: -8,
        shotBonus: -0.08,
        passBonus: 0.06,
        defendBonus: 0.22,
        saveBonus: 0,
        staminaCost: 0.92,
      },
    },
    {
      id: 'def_wingback',
      label: 'Carrilero con Proyección',
      shortLabel: 'Carrilero',
      category: 'DEFENSA',
      description: 'Sube por la banda en ataque para doblar al volante y tirar centros rasos.',
      effects: {
        attackXShift: 15,
        defenseXShift: 4,
        widthBias: 16,
        shotBonus: 0.06,
        passBonus: 0.14,
        defendBonus: -0.04,
        saveBonus: 0,
        staminaCost: 1.24,
      },
    },
    {
      id: 'def_ballplaying',
      label: 'Central con Salida Limpia',
      shortLabel: 'Salida Limpia',
      category: 'DEFENSA',
      description: 'Rompe la primera línea rival filtrando pases verticales al mediocampo.',
      effects: {
        attackXShift: 5,
        defenseXShift: -1,
        widthBias: -3,
        shotBonus: 0.02,
        passBonus: 0.2,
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
      description: 'Persigue de cerca al jugador rival de mayor OVR para anular sus recepciones.',
      effects: {
        attackXShift: -4,
        defenseXShift: 4,
        widthBias: 0,
        shotBonus: -0.06,
        passBonus: -0.02,
        defendBonus: 0.24,
        saveBonus: 0,
        staminaCost: 1.22,
        manMarkStar: true,
      },
    },
    // Mediocampo
    {
      id: 'mid_pivot',
      label: 'Pivote Equilibrio / Destructor',
      shortLabel: 'Pivote',
      category: 'MEDIOCAMPO',
      description: 'Sostiene el triángulo central, corta contragolpes y asegura la primera entrega.',
      effects: {
        attackXShift: -6,
        defenseXShift: -4,
        widthBias: -10,
        shotBonus: -0.04,
        passBonus: 0.12,
        defendBonus: 0.22,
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
        attackXShift: 8,
        defenseXShift: 2,
        widthBias: -6,
        shotBonus: 0.08,
        passBonus: 0.26,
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
      description: 'Acompaña todas las jugadas: llega al área rival y repliega rápido en defensa.',
      effects: {
        attackXShift: 11,
        defenseXShift: -3,
        widthBias: 0,
        shotBonus: 0.12,
        passBonus: 0.08,
        defendBonus: 0.12,
        saveBonus: 0,
        staminaCost: 1.28,
      },
    },
    {
      id: 'mid_winger',
      label: 'Extremo Abierto / Diagonal',
      shortLabel: 'Extremo',
      category: 'MEDIOCAMPO',
      description: 'Estira la cancha por fuera y traza diagonales al área para rematar cruzado.',
      effects: {
        attackXShift: 13,
        defenseXShift: 5,
        widthBias: 18,
        shotBonus: 0.14,
        passBonus: 0.11,
        defendBonus: -0.06,
        saveBonus: 0,
        staminaCost: 1.16,
      },
    },
    // Ataque
    {
      id: 'fwd_poacher',
      label: 'Cazagoles / Desmarque al Área',
      shortLabel: 'Cazagoles',
      category: 'ATAQUE',
      description: 'Fija a los defensas rivales y ataca el espacio al primer toque para definir.',
      effects: {
        attackXShift: 12,
        defenseXShift: 10,
        widthBias: -6,
        shotBonus: 0.24,
        passBonus: -0.05,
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
      description: 'Desciende al mediocampo para asociarse en pared y abrir huecos a los volantes.',
      effects: {
        attackXShift: -9,
        defenseXShift: 2,
        widthBias: -4,
        shotBonus: 0.04,
        passBonus: 0.24,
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
      description: 'Ahoga al cierre y al portero rival para forzar robos cerca del área contraria.',
      effects: {
        attackXShift: 8,
        defenseXShift: 16,
        widthBias: 0,
        shotBonus: 0.1,
        passBonus: 0.04,
        defendBonus: 0.2,
        saveBonus: 0,
        staminaCost: 1.3,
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
      id: 'bk_sharpshooter',
      label: 'Tirador de Perímetro (3 pts)',
      shortLabel: 'Triplero',
      category: 'ATAQUE',
      description: 'Busca salidas por cortinas para castigar desde el arco de tres puntos.',
      effects: {
        attackXShift: 6,
        defenseXShift: 0,
        widthBias: 14,
        shotBonus: 0.22,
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
        shotBonus: 0.18,
        passBonus: 0.1,
        defendBonus: 0.02,
        saveBonus: 0,
        staminaCost: 1.18,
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
      id: 'bk3_sniper',
      label: 'Especialista Arco de 2 pts',
      shortLabel: 'Tirador 2pts',
      category: 'ATAQUE',
      description: 'Abre la media cancha para castigar de larga distancia.',
      effects: {
        attackXShift: 2,
        defenseXShift: 0,
        widthBias: 15,
        shotBonus: 0.22,
        passBonus: 0.04,
        defendBonus: -0.02,
        saveBonus: 0,
        staminaCost: 1.04,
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
        passBonus: 0.24,
        defendBonus: 0.06,
        saveBonus: 0,
        staminaCost: 1.05,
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

export function resolvePlayerInstruction(
  sportType: SportType,
  rawInstruction?: string | null,
  fallbackPosition?: string
): PlayerInstructionOption {
  const catalog = PLAYER_INSTRUCTIONS_BY_SPORT[sportType] ?? PLAYER_INSTRUCTIONS_BY_SPORT.futbol7;
  if (rawInstruction) {
    const direct = catalog.find(
      (opt) => opt.id === rawInstruction || opt.label === rawInstruction || opt.shortLabel === rawInstruction
    );
    if (direct) return direct;
    const mappedId = LEGACY_INSTRUCTION_MAP[rawInstruction];
    if (mappedId) {
      const mapped = catalog.find((opt) => opt.id === mappedId);
      if (mapped) return mapped;
    }
  }
  const fallbackId = getDefaultInstructionForPosition(sportType, fallbackPosition ?? '', 0);
  return catalog.find((opt) => opt.id === fallbackId) ?? catalog[0];
}

export function getSuggestedInstructionsForPosition(
  sportType: SportType,
  position: string
): PlayerInstructionOption[] {
  const catalog = PLAYER_INSTRUCTIONS_BY_SPORT[sportType] ?? PLAYER_INSTRUCTIONS_BY_SPORT.futbol7;
  if (sportType !== 'futbol7') return catalog;
  const up = position.toUpperCase();
  const primaryCat: PlayerInstructionOption['category'] =
    up.includes('POR') || up.includes('ARQ')
      ? 'PORTERO'
      : up.includes('DEF') || up.includes('LAT') || up.includes('CIERRE')
        ? 'DEFENSA'
        : up.includes('MED') || up.includes('VOL') || up.includes('PIV') || up.includes('EXT')
          ? 'MEDIOCAMPO'
          : 'ATAQUE';
  return [
    ...catalog.filter((c) => c.category === primaryCat),
    ...catalog.filter((c) => c.category !== primaryCat),
  ];
}

export function getDefaultInstructionForPosition(
  sportType: SportType,
  position: string,
  slotIndex: number
): string {
  if (sportType === 'futbol7') {
    const up = position.toUpperCase();
    if (up.includes('POR') || up.includes('ARQ') || slotIndex === 0) return 'gk_line';
    if (up.includes('DEF')) return slotIndex === 1 ? 'def_anchor' : 'def_wingback';
    if (up.includes('MED') || up.includes('VOL')) return slotIndex % 2 === 0 ? 'mid_playmaker' : 'mid_pivot';
    return slotIndex % 2 === 0 ? 'fwd_poacher' : 'fwd_false9';
  }
  if (sportType === 'basquetbol') {
    const up = position.toUpperCase();
    if (up.includes('BASE')) return 'bk_floor_general';
    if (up.includes('PÍVOT') || up.includes('ALA')) return 'bk_rim_protector';
    return 'bk_sharpshooter';
  }
  if (sportType === 'basquetbol3x3') {
    if (slotIndex === 0) return 'bk3_pickroll';
    if (slotIndex === 1) return 'bk3_sniper';
    return 'bk3_stopper';
  }
  if (position.toUpperCase().includes('ARM')) return 'vb_fast_setter';
  if (position.toUpperCase().includes('LÍB')) return 'vb_libero_cover';
  if (position.toUpperCase().includes('CENT')) return 'vb_wall_block';
  return 'vb_power_spike';
}
