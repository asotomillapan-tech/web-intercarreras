import type {
  LeyendasBranch,
  LeyendasClub,
  LeyendasRival,
  LeyendasSportKey,
} from './leyendasEngine';

export interface LeyendasRivalHistoryEntry {
  year: number;
  semester: 1 | 2;
  kind: 'DUELO' | 'FINAL' | 'TOTY' | 'SELECCION';
  winner: 'PLAYER' | 'RIVAL' | 'COOP';
  headline: string;
  detail: string;
}

export interface LeyendasRivalProfile extends LeyendasRival {
  archetype: string;
  clubSigla: string;
  clubEscudo?: string;
  finalsWonByPlayer: number;
  finalsWonByRival: number;
  totyWonByPlayer: number;
  totyWonByRival: number;
  seleccionCoopMatches: number;
  lastDuelNote: string;
  history: LeyendasRivalHistoryEntry[];
}

const ARCHETYPES_BY_SPORT: Record<LeyendasSportKey, string[]> = {
  futbol: [
    'Goleador frío de clásicos',
    'Cerebro táctico del mediocampo',
    'Capitán implacable de área',
    'Extremo eléctrico de Cancha 1',
  ],
  basquet: [
    'Francotirador de últimos segundos',
    'Base director de ritmo',
    'Torre dominante en la pintura',
    'Alero imparable en transición',
  ],
  voley: [
    'Remachador de potencia pura',
    'Muro infranqueable en la red',
    'Armador de lectura quirúrgica',
    'Líbero incansable de playoffs',
  ],
};

export function createGenerationalRival(params: {
  baseRival: LeyendasRival;
  rivalClub: LeyendasClub;
  sportKey: LeyendasSportKey;
  rng?: () => number;
}): LeyendasRivalProfile {
  const rng = params.rng ?? Math.random;
  const pool = ARCHETYPES_BY_SPORT[params.sportKey];
  const archetype = pool[Math.floor(rng() * pool.length)] ?? pool[0];

  return {
    ...params.baseRival,
    archetype,
    clubSigla: params.rivalClub.sigla,
    clubEscudo: params.rivalClub.escudo,
    finalsWonByPlayer: 0,
    finalsWonByRival: 0,
    totyWonByPlayer: 0,
    totyWonByRival: 0,
    seleccionCoopMatches: 0,
    lastDuelNote: `Debutaron el mismo año en el campus. ${params.baseRival.name} lidera a ${params.rivalClub.name}.`,
    history: [],
  };
}

export function normalizeRivalProfile(
  rival: LeyendasRival | LeyendasRivalProfile | null,
  sportKey: LeyendasSportKey
): LeyendasRivalProfile | null {
  if (!rival) return null;
  const r = rival as Partial<LeyendasRivalProfile>;
  return {
    name: rival.name,
    clubId: rival.clubId,
    clubName: rival.clubName,
    ovr: rival.ovr,
    h2hWins: rival.h2hWins,
    h2hLosses: rival.h2hLosses,
    archetype: r.archetype ?? ARCHETYPES_BY_SPORT[sportKey][0],
    clubSigla: r.clubSigla ?? rival.clubName.slice(0, 3).toUpperCase(),
    clubEscudo: r.clubEscudo,
    finalsWonByPlayer: r.finalsWonByPlayer ?? 0,
    finalsWonByRival: r.finalsWonByRival ?? 0,
    totyWonByPlayer: r.totyWonByPlayer ?? 0,
    totyWonByRival: r.totyWonByRival ?? 0,
    seleccionCoopMatches: r.seleccionCoopMatches ?? 0,
    lastDuelNote:
      r.lastDuelNote ??
      `Rivalidad activa frente a ${rival.name} (${rival.clubName}).`,
    history: Array.isArray(r.history) ? r.history : [],
  };
}

export interface EvolveRivalSemesterParams {
  rival: LeyendasRival | LeyendasRivalProfile;
  sportKey: LeyendasSportKey;
  year: number;
  semester: 1 | 2;
  playerOvr: number;
  playerTeamName: string;
  interviewH2hBonus?: number;
  playerWonChampionship: boolean;
  playerWasFinalist: boolean;
  playerWonToty: boolean;
  playerCalledToSeleccion: boolean;
  rng?: () => number;
}

export interface EvolveRivalSemesterResult {
  nextRival: LeyendasRivalProfile;
  wonH2h: boolean;
  facedInFinal: boolean;
  coopedInSeleccion: boolean;
  rivalWonTotyRace: boolean;
  timelineNote: {
    badge: string;
    title: string;
    detail: string;
    tone: 'accent' | 'gold' | 'danger' | 'neutral';
  } | null;
}

/**
 * Evolves the Generational Rival in parallel with the player:
 * - Parallel OVR growth keeping the rivalry competitive across the entire university career
 * - Direct head-to-head result (influenced by Deportes UFRO interview mind-games)
 * - Occasional Finals showdown in S2
 * - Annual TOTY race in S2
 * - Occasional Selección UFRO co-op chemistry when both reach elite level
 */
export function evolveGenerationalRival(
  params: EvolveRivalSemesterParams
): EvolveRivalSemesterResult {
  const rng = params.rng ?? Math.random;
  const current = normalizeRivalProfile(params.rival, params.sportKey)!;

  // Parallel OVR evolution: rivals stay within striking distance of the player's trajectory
  const ovrGap = params.playerOvr - current.ovr;
  let rivalGrowth = rng() < 0.52 ? 1 : 0;
  if (ovrGap >= 5 && rng() < 0.72) rivalGrowth += 1;
  if (ovrGap <= -6 && rng() < 0.35) rivalGrowth = 0;
  const nextRivalOvr = Math.max(68, Math.min(97, current.ovr + rivalGrowth));

  const wonH2h =
    params.playerOvr + (params.interviewH2hBonus ?? 0) + (rng() * 14 - 7) >= nextRivalOvr;

  const history = [...current.history];
  let finalsWonByPlayer = current.finalsWonByPlayer;
  let finalsWonByRival = current.finalsWonByRival;
  let totyWonByPlayer = current.totyWonByPlayer;
  let totyWonByRival = current.totyWonByRival;
  let seleccionCoopMatches = current.seleccionCoopMatches;
  let lastDuelNote = wonH2h
    ? `Superaste a ${current.name} en el cruce directo del ${params.year} S${params.semester}.`
    : `${current.name} inclinó la balanza a favor de ${current.clubName} en el ${params.year} S${params.semester}.`;

  let timelineNote: EvolveRivalSemesterResult['timelineNote'] = null;
  let facedInFinal = false;
  let coopedInSeleccion = false;
  let rivalWonTotyRace = false;

  // 1. Finals Clash (Semester 2 when player reaches final)
  if (params.semester === 2 && (params.playerWonChampionship || params.playerWasFinalist) && rng() < 0.42) {
    facedInFinal = true;
    if (params.playerWonChampionship) {
      finalsWonByPlayer += 1;
      lastDuelNote = `¡Le ganaste la Gran Final ${params.year} a ${current.name} (${current.clubName})!`;
      history.unshift({
        year: params.year,
        semester: 2,
        kind: 'FINAL',
        winner: 'PLAYER',
        headline: `Final ${params.year} ganada ante ${current.name}`,
        detail: `Levantaste la copa frente a tu archienemigo de ${current.clubName}.`,
      });
      timelineNote = {
        badge: 'CLÁSICO FINAL',
        title: `Derrotaste a ${current.name} en la Final ${params.year}`,
        detail: `Duelo generacional inolvidable: ${params.playerTeamName} se impuso sobre ${current.clubName}.`,
        tone: 'gold',
      };
    } else {
      finalsWonByRival += 1;
      lastDuelNote = `${current.name} te arrebató la Final ${params.year} en un cierre dramático.`;
      history.unshift({
        year: params.year,
        semester: 2,
        kind: 'FINAL',
        winner: 'RIVAL',
        headline: `${current.name} se llevó la Final ${params.year}`,
        detail: `Tu rival generacional festejó con ${current.clubName}. La revancha queda pendiente.`,
      });
      timelineNote = {
        badge: 'CLÁSICO FINAL',
        title: `${current.name} te venció en la Final ${params.year}`,
        detail: `Tu rival histórico ganó el mano a mano decisivo del campeonato.`,
        tone: 'danger',
      };
    }
  } else {
    history.unshift({
      year: params.year,
      semester: params.semester,
      kind: 'DUELO',
      winner: wonH2h ? 'PLAYER' : 'RIVAL',
      headline: wonH2h
        ? `Triunfo frente a ${current.name} (${params.year} S${params.semester})`
        : `Caída frente a ${current.name} (${params.year} S${params.semester})`,
      detail: lastDuelNote,
    });
  }

  // 2. Annual TOTY Race in Semester 2
  if (params.semester === 2) {
    if (params.playerWonToty) {
      totyWonByPlayer += 1;
      history.unshift({
        year: params.year,
        semester: 2,
        kind: 'TOTY',
        winner: 'PLAYER',
        headline: `Ganaste la carrera TOTY ${params.year}`,
        detail: `Tu rendimiento individual superó la campaña de ${current.name} en las votaciones.`,
      });
    } else if (nextRivalOvr >= 80 && rng() < 0.45) {
      totyWonByRival += 1;
      rivalWonTotyRace = true;
      history.unshift({
        year: params.year,
        semester: 2,
        kind: 'TOTY',
        winner: 'RIVAL',
        headline: `${current.name} entró al TOTY ${params.year}`,
        detail: `Tu archienemigo se quedó con el foco individual del año (${nextRivalOvr} OVR).`,
      });
    }
  }

  // 3. Rare Selección UFRO Co-op Partnership (enemies become teammates!)
  if (params.playerCalledToSeleccion && nextRivalOvr >= 78 && rng() < 0.48) {
    coopedInSeleccion = true;
    seleccionCoopMatches += 2;
    lastDuelNote = `Rivales en Intercarreras, socios en la Selección UFRO: compartiste cancha con ${current.name}.`;
    history.unshift({
      year: params.year,
      semester: params.semester,
      kind: 'SELECCION',
      winner: 'COOP',
      headline: `Dupla en Selección UFRO junto a ${current.name}`,
      detail: `Dejaron la rivalidad de clubes de lado para defender juntos la camiseta de la UFRO (+2 partidos juntos).`,
    });
    if (!timelineNote) {
      timelineNote = {
        badge: 'SOCIOS UFRO',
        title: `Jugaste junto a tu rival ${current.name} en la Selección UFRO`,
        detail: `Una sociedad inesperada: las dos grandes figuras de la generación compartieron vestuario por la UFRO.`,
        tone: 'accent',
      };
    }
  }

  return {
    nextRival: {
      ...current,
      ovr: nextRivalOvr,
      h2hWins: current.h2hWins + (wonH2h ? 1 : 0),
      h2hLosses: current.h2hLosses + (wonH2h ? 0 : 1),
      finalsWonByPlayer,
      finalsWonByRival,
      totyWonByPlayer,
      totyWonByRival,
      seleccionCoopMatches,
      lastDuelNote,
      history: history.slice(0, 12),
    },
    wonH2h,
    facedInFinal,
    coopedInSeleccion,
    rivalWonTotyRace,
    timelineNote,
  };
}

export function buildRivalrySummary(
  rival: LeyendasRival | LeyendasRivalProfile | null,
  playerName: string,
  sportKey: LeyendasSportKey
): {
  verdictLabel: string;
  verdictTone: 'gold' | 'accent' | 'danger' | 'neutral';
  headline: string;
  narrative: string;
  profile: LeyendasRivalProfile;
} | null {
  const profile = normalizeRivalProfile(rival, sportKey);
  if (!profile) return null;

  const totalDuels = profile.h2hWins + profile.h2hLosses;
  const diff = profile.h2hWins - profile.h2hLosses;

  let verdictLabel = 'Rivalidad Pareja';
  let verdictTone: 'gold' | 'accent' | 'danger' | 'neutral' = 'accent';
  let headline = `${playerName} vs. ${profile.name}: una era inolvidable`;

  if (diff >= 3 || profile.finalsWonByPlayer > profile.finalsWonByRival) {
    verdictLabel = 'Dominio Histórico';
    verdictTone = 'gold';
    headline = `${playerName} impuso su ley sobre ${profile.name}`;
  } else if (diff >= 1) {
    verdictLabel = 'Ventaja en el Clásico';
    verdictTone = 'accent';
    headline = `${playerName} cerró arriba el cara a cara ante ${profile.name}`;
  } else if (diff <= -2) {
    verdictLabel = 'Espina Histórica';
    verdictTone = 'danger';
    headline = `${profile.name} dominó el mano a mano generacional`;
  }

  const parts: string[] = [
    `Disputaron ${totalDuels} cruces oficiales (${profile.h2hWins}G–${profile.h2hLosses}P) con ${profile.name} llegando a ${profile.ovr} OVR en ${profile.clubName}.`,
  ];
  if (profile.finalsWonByPlayer + profile.finalsWonByRival > 0) {
    parts.push(
      `En finales directas: ${profile.finalsWonByPlayer} ganadas por ti y ${profile.finalsWonByRival} por tu rival.`
    );
  }
  if (profile.totyWonByPlayer + profile.totyWonByRival > 0) {
    parts.push(
      `Carrera anual TOTY: ${profile.totyWonByPlayer}–${profile.totyWonByRival}.`
    );
  }
  if (profile.seleccionCoopMatches > 0) {
    parts.push(
      `Incluso compartieron ${profile.seleccionCoopMatches} partidos como dupla en la Selección UFRO.`
    );
  }

  return {
    verdictLabel,
    verdictTone,
    headline,
    narrative: parts.join(' '),
    profile,
  };
}

export function getRivalOvrBonusForClub(branch: LeyendasBranch, clubOvr: number): number {
  return Math.min(94, Math.max(70, clubOvr + (branch === 'mujer' ? 2 : 3)));
}
