import type { LeyendasLeaderboardEntry } from '../types/tournament';
import type { LeyendasCareerState, LeyendasSportKey } from './leyendasEngine';
import { countTotyAwards, isTotyAwardTitle, type LeyendasTotySelection } from './leyendasToty';
import type { LeyendasTraitId } from './leyendasTraits';

export interface LeyendasWeeklyChallenge {
  id: string;
  title: string;
  description: string;
  category: 'TOTY' | 'ASCENSO' | 'ACADEMICO' | 'COPAS' | 'LEGADO';
  rewardPoints: number;
  checkCompleted: (career: LeyendasCareerState) => boolean;
}

export interface LeyendasAlbumTotyCard {
  id: string;
  year: number;
  playerName: string;
  sportKey: LeyendasSportKey;
  sportLabel: string;
  formationLabel: string;
  positionCode: string;
  positionLabel: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  playerOvr: number;
  individualRating: number;
  communityVoteShare: number;
  statHighlight: string;
  wonWithoutTitle: boolean;
  unlockedAt: string;
}

export interface LeyendasUserAlbum {
  userKey: string;
  careersCompleted: number;
  bestOvr: number;
  bestScore: number;
  totyCards: LeyendasAlbumTotyCard[];
  unlockedTrophies: Array<{ title: string; count: number; lastYear: number; lastTeam: string }>;
  unlockedTraits: LeyendasTraitId[];
  completedChallengesByWeek: Record<string, string[]>;
  updatedAt: string;
}

const DEFENSIVE_TOTY_POSITIONS = new Set(['DEF', 'ARQ', 'PIV', 'CEN', 'LIB']);

export const ALL_WEEKLY_CHALLENGES: LeyendasWeeklyChallenge[] = [
  {
    id: 'ch-ascenso-epico',
    title: 'Ascenso Épico de 3ª a 1ª',
    description: 'Parte en 3ª División, sube hasta 1ª División y conquista al menos un título.',
    category: 'ASCENSO',
    rewardPoints: 500,
    checkCompleted: (c) => c.climbedFromThirdToFirst && c.trophies.length >= 1,
  },
  {
    id: 'ch-muralla-toty',
    title: 'Muralla TOTY',
    description: 'Gana un premio TOTY jugando como Defensa, Arquero/a, Pívot, Central o Líbero.',
    category: 'TOTY',
    rewardPoints: 450,
    checkCompleted: (c) => DEFENSIVE_TOTY_POSITIONS.has(c.pos) && countTotyAwards(c.awards) >= 1,
  },
  {
    id: 'ch-toty-sin-titulo',
    title: 'Brillo Individual Puro',
    description: 'Entra al Team of the Year (TOTY) en una carrera con rendimiento élite aunque no ganes el campeonato.',
    category: 'TOTY',
    rewardPoints: 400,
    checkCompleted: (c) =>
      countTotyAwards(c.awards) >= 1 &&
      (c.lastSemesterCelebration?.totySelection?.wonWithoutTitle === true ||
        c.trophies.filter((t) => t.title.includes('Campeón Intercarreras')).length === 0),
  },
  {
    id: 'ch-doble-facultad',
    title: 'Rey de la Facultad',
    description: 'Gana una Copa de Facultad en S1 y corona el Campeonato Interfacultad UFRO en S2.',
    category: 'COPAS',
    rewardPoints: 420,
    checkCompleted: (c) =>
      c.trophies.some((t) => /Copa Facultad/i.test(t.title)) &&
      c.trophies.some((t) => /Interfacultad/i.test(t.title)),
  },
  {
    id: 'ch-carrera-larga-85',
    title: 'Hazaña en Carrera Exigente',
    description: 'Alcanza 85+ Max OVR estudiando una carrera de 6 o 7 años (Medicina, Ingenierías, Derecho u Odontología).',
    category: 'ACADEMICO',
    rewardPoints: 380,
    checkCompleted: (c) => c.totalSemesters >= 12 && c.maxOvr >= 85,
  },
  {
    id: 'ch-un-solo-escudo',
    title: 'Fidelidad de un Solo Escudo',
    description: 'Juega al menos 8 semestres en un mismo club sin cambiar de camiseta y gana 2+ títulos.',
    category: 'LEGADO',
    rewardPoints: 400,
    checkCompleted: (c) =>
      new Set(c.stints.map((s) => s.team)).size === 1 &&
      c.semestersPlayed >= 8 &&
      c.trophies.length >= 2,
  },
  {
    id: 'ch-multi-toty',
    title: 'Coleccionista de TOTYs',
    description: 'Logra al menos 2 selecciones en el Team of the Year UFRO en una misma carrera.',
    category: 'TOTY',
    rewardPoints: 480,
    checkCompleted: (c) => countTotyAwards(c.awards) >= 2,
  },
  {
    id: 'ch-seleccion-nacional',
    title: 'Orgullo Selección UFRO',
    description: 'Acumula 8 o más partidos oficiales con la Selección UFRO en clasificatorios, LDES y CNU FENAUDE.',
    category: 'COPAS',
    rewardPoints: 390,
    checkCompleted: (c) => c.caps >= 8,
  },
];

function hashWeekKey(weekKey: string): number {
  let hash = 0;
  for (let i = 0; i < weekKey.length; i++) {
    hash = (hash * 31 + weekKey.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Returns 4 deterministic rotating weekly challenges for the active Chile ISO week.
 */
export function getWeeklyChallenges(weekKey: string): LeyendasWeeklyChallenge[] {
  const seed = hashWeekKey(weekKey || '2026-W01');
  const total = ALL_WEEKLY_CHALLENGES.length;
  const picked: LeyendasWeeklyChallenge[] = [];
  const used = new Set<number>();

  for (let i = 0; i < 4; i++) {
    let idx = (seed + i * 3) % total;
    while (used.has(idx)) {
      idx = (idx + 1) % total;
    }
    used.add(idx);
    picked.push(ALL_WEEKLY_CHALLENGES[idx]);
  }
  return picked;
}

export function evaluateWeeklyChallengesForCareer(
  career: LeyendasCareerState,
  weekKey: string
): string[] {
  const active = getWeeklyChallenges(weekKey);
  return active.filter((ch) => ch.checkCompleted(career)).map((ch) => ch.id);
}

const ALBUM_STORAGE_PREFIX = 'intercarreras_leyendas_album_v1_';

export function createEmptyAlbum(userKey: string): LeyendasUserAlbum {
  return {
    userKey,
    careersCompleted: 0,
    bestOvr: 0,
    bestScore: 0,
    totyCards: [],
    unlockedTrophies: [],
    unlockedTraits: [],
    completedChallengesByWeek: {},
    updatedAt: new Date().toISOString(),
  };
}

export function loadLeyendasAlbum(
  userKey: string,
  leaderboardEntries: LeyendasLeaderboardEntry[] = []
): LeyendasUserAlbum {
  let album = createEmptyAlbum(userKey);
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${ALBUM_STORAGE_PREFIX}${userKey}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LeyendasUserAlbum>;
        if (parsed && typeof parsed === 'object') {
          album = {
            ...album,
            ...parsed,
            totyCards: Array.isArray(parsed.totyCards) ? parsed.totyCards : [],
            unlockedTrophies: Array.isArray(parsed.unlockedTrophies) ? parsed.unlockedTrophies : [],
            unlockedTraits: Array.isArray(parsed.unlockedTraits) ? parsed.unlockedTraits : [],
            completedChallengesByWeek:
              parsed.completedChallengesByWeek && typeof parsed.completedChallengesByWeek === 'object'
                ? parsed.completedChallengesByWeek
                : {},
          };
        }
      }
    } catch {
      // Ignore corrupt storage
    }
  }

  // Hydrate any synced remote leaderboard runs owned by this user
  if (userKey !== 'guest' && leaderboardEntries.length > 0) {
    const owned = leaderboardEntries.filter((e) => e.uid === userKey);
    if (owned.length > 0) {
      album = mergeLeaderboardEntriesIntoAlbum(album, owned);
    }
  }

  return album;
}

export function mergeLeaderboardEntriesIntoAlbum(
  album: LeyendasUserAlbum,
  entries: LeyendasLeaderboardEntry[]
): LeyendasUserAlbum {
  let bestOvr = album.bestOvr;
  let bestScore = album.bestScore;
  const trophyMap = new Map(album.unlockedTrophies.map((t) => [t.title, { ...t }]));
  const totyMap = new Map(album.totyCards.map((c) => [c.id, c]));

  for (const entry of entries) {
    bestOvr = Math.max(bestOvr, entry.maxOvr);
    bestScore = Math.max(bestScore, entry.score);
    for (const tr of entry.trophies ?? []) {
      const prev = trophyMap.get(tr.title);
      if (!prev) {
        trophyMap.set(tr.title, {
          title: tr.title,
          count: 1,
          lastYear: tr.year,
          lastTeam: tr.team,
        });
      }
    }
    for (const aw of entry.awards ?? []) {
      if (!isTotyAwardTitle(aw.title)) continue;
      const cardId = `lb-${entry.id}-${aw.id}`;
      if (!totyMap.has(cardId)) {
        totyMap.set(cardId, {
          id: cardId,
          year: aw.year,
          playerName: entry.playerName,
          sportKey: entry.sportKey,
          sportLabel:
            entry.sportKey === 'futbol'
              ? 'Fútbol 7'
              : entry.sportKey === 'basquet'
              ? 'Básquetbol'
              : 'Voleibol',
          formationLabel:
            entry.sportKey === 'futbol'
              ? '1-2-2-2'
              : entry.sportKey === 'basquet'
              ? 'Quinteto Ideal'
              : '6 + Líbero',
          positionCode: entry.pos,
          positionLabel: entry.pos,
          clubName: entry.finalTeam,
          clubSigla: entry.finalTeam.slice(0, 3).toUpperCase(),
          clubEscudo: entry.finalTeamEscudo,
          playerOvr: entry.maxOvr,
          individualRating: 8.8,
          communityVoteShare: 62,
          statHighlight: aw.title,
          wonWithoutTitle: (entry.titlesCount ?? 0) === 0,
          unlockedAt: entry.createdAt,
        });
      }
    }
  }

  return {
    ...album,
    careersCompleted: Math.max(album.careersCompleted, entries.length),
    bestOvr,
    bestScore,
    totyCards: Array.from(totyMap.values()).sort((a, b) => b.year - a.year || b.playerOvr - a.playerOvr),
    unlockedTrophies: Array.from(trophyMap.values()).sort((a, b) => b.count - a.count),
  };
}

export function saveLeyendasAlbum(album: LeyendasUserAlbum): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${ALBUM_STORAGE_PREFIX}${album.userKey}`,
      JSON.stringify(album)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function recordTotyIntoAlbum(
  album: LeyendasUserAlbum,
  selection: LeyendasTotySelection,
  playerName: string
): LeyendasUserAlbum {
  const id = `${playerName.toLowerCase()}-${selection.year}-${selection.clubName.toLowerCase()}-${selection.positionCode}`;
  const card: LeyendasAlbumTotyCard = {
    id,
    year: selection.year,
    playerName,
    sportKey: selection.sportKey,
    sportLabel: selection.sportLabel,
    formationLabel: selection.formationLabel,
    positionCode: selection.positionCode,
    positionLabel: selection.positionLabel,
    clubName: selection.clubName,
    clubSigla: selection.clubSigla,
    clubEscudo: selection.clubEscudo,
    playerOvr: selection.playerOvr,
    individualRating: selection.individualRating,
    communityVoteShare: selection.communityVoteShare,
    statHighlight: selection.statHighlight,
    wonWithoutTitle: selection.wonWithoutTitle,
    unlockedAt: new Date().toISOString(),
  };

  const nextCards = [card, ...album.totyCards.filter((c) => c.id !== id)].slice(0, 36);
  const next: LeyendasUserAlbum = {
    ...album,
    totyCards: nextCards,
    bestOvr: Math.max(album.bestOvr, selection.playerOvr),
    updatedAt: new Date().toISOString(),
  };
  saveLeyendasAlbum(next);
  return next;
}

export function recordCareerProgressIntoAlbum(params: {
  album: LeyendasUserAlbum;
  career: LeyendasCareerState;
  weekKey: string;
  score?: number;
  countAsCompleted?: boolean;
}): { nextAlbum: LeyendasUserAlbum; newlyCompletedChallengeIds: string[] } {
  const { album, career, weekKey } = params;
  const completedNow = evaluateWeeklyChallengesForCareer(career, weekKey);
  const prevWeekCompleted = new Set(album.completedChallengesByWeek[weekKey] ?? []);
  const newlyCompletedChallengeIds = completedNow.filter((id) => !prevWeekCompleted.has(id));
  completedNow.forEach((id) => prevWeekCompleted.add(id));

  const traitSet = new Set<LeyendasTraitId>([
    ...album.unlockedTraits,
    ...(career.traits ?? []),
  ]);

  const trophyMap = new Map(album.unlockedTrophies.map((t) => [t.title, { ...t }]));
  if (params.countAsCompleted) {
    for (const tr of career.trophies) {
      const existing = trophyMap.get(tr.title);
      if (existing) {
        existing.count += 1;
        existing.lastYear = tr.year;
        existing.lastTeam = tr.team;
      } else {
        trophyMap.set(tr.title, {
          title: tr.title,
          count: 1,
          lastYear: tr.year,
          lastTeam: tr.team,
        });
      }
    }
  }

  let nextAlbum: LeyendasUserAlbum = {
    ...album,
    careersCompleted: album.careersCompleted + (params.countAsCompleted ? 1 : 0),
    bestOvr: Math.max(album.bestOvr, career.maxOvr),
    bestScore: Math.max(album.bestScore, params.score ?? 0),
    unlockedTraits: Array.from(traitSet),
    unlockedTrophies: Array.from(trophyMap.values()).sort((a, b) => b.count - a.count),
    completedChallengesByWeek: {
      ...album.completedChallengesByWeek,
      [weekKey]: Array.from(prevWeekCompleted),
    },
    updatedAt: new Date().toISOString(),
  };

  if (career.lastSemesterCelebration?.totySelection) {
    nextAlbum = recordTotyIntoAlbum(
      nextAlbum,
      career.lastSemesterCelebration.totySelection,
      career.playerName
    );
  } else {
    saveLeyendasAlbum(nextAlbum);
  }

  return { nextAlbum, newlyCompletedChallengeIds };
}
