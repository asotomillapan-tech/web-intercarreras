import type { LeyendasLeaderboardEntry } from '../types/tournament';
import type { LeyendasCareerState, LeyendasSportKey } from './leyendasEngine';
import { countTotyAwards } from './leyendasToty';

export type LeyendasRecordId =
  | 'max_career_goals'
  | 'max_career_points'
  | 'max_semester_output'
  | 'longest_unbeaten_streak'
  | 'consecutive_toty'
  | 'most_career_trophies'
  | 'youngest_div1_champion'
  | 'highest_ovr_campus';

export interface LeyendasHistoricalRecord {
  id: LeyendasRecordId;
  title: string;
  description: string;
  sportScope: 'ALL' | 'futbol' | 'basquet_voley';
  unit: string;
  lowerIsBetter?: boolean;
  value: number;
  holderName: string;
  holderClub: string;
  year: number;
  isUserBroken: boolean;
}

export interface LeyendasRecordAlert {
  recordId: LeyendasRecordId;
  title: string;
  currentValue: number;
  recordValue: number;
  remainingText: string;
  unit: string;
}

export interface LeyendasBrokenRecordNotice {
  recordId: LeyendasRecordId;
  title: string;
  newValue: number;
  previousValue: number;
  previousHolder: string;
  unit: string;
}

const RECORDS_STORAGE_KEY = 'ufro_leyendas_records_book_v1';

export const BASELINE_UFRO_RECORDS: LeyendasHistoricalRecord[] = [
  {
    id: 'max_career_goals',
    title: 'Goleador Histórico Intercarreras',
    description: 'Más goles anotados en una carrera universitaria completa de Fútbol 7.',
    sportScope: 'futbol',
    unit: 'goles',
    value: 38,
    holderName: 'Rodrigo Alarcón',
    holderClub: 'Ing. Civil Industrial FC',
    year: 2024,
    isUserBroken: false,
  },
  {
    id: 'max_career_points',
    title: 'Máximo Anotador Histórico (Básquet/Vóley)',
    description: 'Mayor acumulado de puntos totales en Gimnasio Olímpico.',
    sportScope: 'basquet_voley',
    unit: 'pts',
    value: 520,
    holderName: 'Camila Sepúlveda',
    holderClub: 'Medicina Basket UFRO',
    year: 2024,
    isUserBroken: false,
  },
  {
    id: 'max_semester_output',
    title: 'Explosión Ofensiva en un Semestre',
    description: 'Más goles en un solo semestre (Fútbol 7) o marca de puntos equivalente.',
    sportScope: 'futbol',
    unit: 'goles/sem',
    value: 11,
    holderName: 'Matías Valdivia',
    holderClub: 'Efiorentina UFRO',
    year: 2025,
    isUserBroken: false,
  },
  {
    id: 'longest_unbeaten_streak',
    title: 'Racha Invicta en Jugadas Decisivas',
    description: 'Más semestres consecutivos resolviendo con éxito el momento decisivo.',
    sportScope: 'ALL',
    unit: 'semestres',
    value: 6,
    holderName: 'Catalina Riquelme',
    holderClub: 'Kinesiología Vóley',
    year: 2025,
    isUserBroken: false,
  },
  {
    id: 'consecutive_toty',
    title: 'Dinastía TOTY Consecutiva',
    description: 'Más temporadas seguidas entrando al Team of the Year oficial.',
    sportScope: 'ALL',
    unit: 'TOTYs seguidos',
    value: 3,
    holderName: 'Joaquín Fuentealba',
    holderClub: 'Derecho Fútbol 7',
    year: 2025,
    isUserBroken: false,
  },
  {
    id: 'most_career_trophies',
    title: 'Vitrina Más Grande del Campus',
    description: 'Mayor cantidad de títulos oficiales levantados en una sola carrera.',
    sportScope: 'ALL',
    unit: 'títulos',
    value: 5,
    holderName: 'Valentina Millapán',
    holderClub: 'Enfermería UFRO',
    year: 2024,
    isUserBroken: false,
  },
  {
    id: 'youngest_div1_champion',
    title: 'Campeón Más Joven en 1ª División',
    description: 'Menor edad al levantar el título oficial de 1ª División Intercarreras.',
    sportScope: 'ALL',
    unit: 'años',
    lowerIsBetter: true,
    value: 20,
    holderName: 'Bastián Carrasco',
    holderClub: 'Ing. Informática FC',
    year: 2025,
    isUserBroken: false,
  },
  {
    id: 'highest_ovr_campus',
    title: 'Techo Histórico de OVR UFRO',
    description: 'Mayor valoración individual OVR registrada en la historia de Leyendas.',
    sportScope: 'ALL',
    unit: 'OVR',
    value: 95,
    holderName: 'Ignacio Riffo',
    holderClub: 'Agronomía UFRO',
    year: 2025,
    isUserBroken: false,
  },
];

export function loadRecordsBook(
  leaderboard: LeyendasLeaderboardEntry[] = []
): LeyendasHistoricalRecord[] {
  let records: LeyendasHistoricalRecord[] = BASELINE_UFRO_RECORDS.map((r) => ({ ...r }));

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(RECORDS_STORAGE_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        if (Array.isArray(stored)) {
          const byId = new Map<string, LeyendasHistoricalRecord>(
            stored.map((item: LeyendasHistoricalRecord) => [item.id, item])
          );
          records = records.map((base) => {
            const saved = byId.get(base.id);
            if (!saved || typeof saved.value !== 'number') return base;
            const better = base.lowerIsBetter
              ? saved.value <= base.value
              : saved.value >= base.value;
            return better ? { ...base, ...saved } : base;
          });
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  // Hydrate against global leaderboard so community best marks also raise the bar
  for (const entry of leaderboard) {
    const updateIfBetter = (
      id: LeyendasRecordId,
      val: number,
      yearVal: number
    ) => {
      const idx = records.findIndex((r) => r.id === id);
      if (idx === -1) return;
      const cur = records[idx];
      const isBetter = cur.lowerIsBetter ? val > 0 && val < cur.value : val > cur.value;
      if (isBetter) {
        records[idx] = {
          ...cur,
          value: val,
          holderName: entry.playerName,
          holderClub: entry.finalTeam,
          year: yearVal,
          isUserBroken: true,
        };
      }
    };

    const yearFromDate = Number(entry.createdAt?.slice(0, 4)) || 2026;
    if (entry.sportKey === 'futbol' && entry.stats?.g) {
      updateIfBetter('max_career_goals', entry.stats.g, yearFromDate);
    }
    if ((entry.sportKey === 'basquet' || entry.sportKey === 'voley') && entry.stats?.pts) {
      updateIfBetter('max_career_points', entry.stats.pts, yearFromDate);
    }
    if (entry.titlesCount) {
      updateIfBetter('most_career_trophies', entry.titlesCount, yearFromDate);
    }
    if (entry.maxOvr) {
      updateIfBetter('highest_ovr_campus', entry.maxOvr, yearFromDate);
    }
  }

  return records;
}

export function saveRecordsBook(records: LeyendasHistoricalRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
}

function isRecordRelevantToSport(
  scope: LeyendasHistoricalRecord['sportScope'],
  sportKey: LeyendasSportKey
): boolean {
  if (scope === 'ALL') return true;
  if (scope === 'futbol') return sportKey === 'futbol';
  return sportKey === 'basquet' || sportKey === 'voley';
}

export function getApproachingRecordAlerts(
  career: LeyendasCareerState,
  records: LeyendasHistoricalRecord[]
): LeyendasRecordAlert[] {
  const alerts: LeyendasRecordAlert[] = [];
  const totyStreak = career.consecutiveTotyStreak ?? countTotyAwards(career.awards);
  const unbeaten = career.unbeatenClutchStreak ?? 0;

  for (const rec of records) {
    if (!isRecordRelevantToSport(rec.sportScope, career.sportKey)) continue;

    if (rec.id === 'max_career_goals' && career.sportKey === 'futbol') {
      const diff = rec.value - career.stats.g;
      if (diff >= 0 && diff <= 6) {
        alerts.push({
          recordId: rec.id,
          title: rec.title,
          currentValue: career.stats.g,
          recordValue: rec.value,
          remainingText:
            diff === 0
              ? '¡Igualaste el récord! 1 gol más y haces historia'
              : `A ${diff + 1} goles de batir el récord (${rec.value})`,
          unit: rec.unit,
        });
      }
    } else if (rec.id === 'max_career_points' && career.sportKey !== 'futbol') {
      const diff = rec.value - career.stats.pts;
      if (diff >= 0 && diff <= 75) {
        alerts.push({
          recordId: rec.id,
          title: rec.title,
          currentValue: career.stats.pts,
          recordValue: rec.value,
          remainingText:
            diff === 0
              ? '¡Empataste la marca histórica de puntos!'
              : `A ${diff + 1} pts del récord histórico (${rec.value})`,
          unit: rec.unit,
        });
      }
    } else if (rec.id === 'longest_unbeaten_streak') {
      const diff = rec.value - unbeaten;
      if (unbeaten >= 3 && diff >= 0 && diff <= 2) {
        alerts.push({
          recordId: rec.id,
          title: rec.title,
          currentValue: unbeaten,
          recordValue: rec.value,
          remainingText:
            diff === 0
              ? '¡Igualaste la racha invicta! Un semestre más y es tuya'
              : `A ${diff + 1} semestres invicto del récord (${rec.value})`,
          unit: rec.unit,
        });
      }
    } else if (rec.id === 'consecutive_toty') {
      const diff = rec.value - totyStreak;
      if (totyStreak >= 1 && diff >= 0 && diff <= 1) {
        alerts.push({
          recordId: rec.id,
          title: rec.title,
          currentValue: totyStreak,
          recordValue: rec.value,
          remainingText:
            diff === 0
              ? '¡Igualaste la dinastía TOTY! Uno más y rompes la marca'
              : `A ${diff + 1} TOTY seguido del récord (${rec.value})`,
          unit: rec.unit,
        });
      }
    } else if (rec.id === 'most_career_trophies') {
      const diff = rec.value - career.trophies.length;
      if (career.trophies.length >= 2 && diff >= 0 && diff <= 1) {
        alerts.push({
          recordId: rec.id,
          title: rec.title,
          currentValue: career.trophies.length,
          recordValue: rec.value,
          remainingText:
            diff === 0
              ? '¡Empataste la vitrina más grande del campus!'
              : `A ${diff + 1} título de la vitrina histórica (${rec.value})`,
          unit: rec.unit,
        });
      }
    } else if (rec.id === 'highest_ovr_campus') {
      const diff = rec.value - career.maxOvr;
      if (career.maxOvr >= 88 && diff >= 0 && diff <= 3) {
        alerts.push({
          recordId: rec.id,
          title: rec.title,
          currentValue: career.maxOvr,
          recordValue: rec.value,
          remainingText:
            diff === 0
              ? '¡Empataste el techo histórico de OVR!'
              : `A ${diff + 1} OVR de romper el récord del campus (${rec.value})`,
          unit: rec.unit,
        });
      }
    }
  }

  return alerts.slice(0, 2);
}

/**
 * Evaluates a career after a semester update against the persistent UFRO Records Book,
 * updating any newly broken records and returning celebration notices.
 */
export function evaluateAndApplyBrokenRecords(params: {
  career: LeyendasCareerState;
  records: LeyendasHistoricalRecord[];
  lastSemesterGoals?: number;
  wonDiv1TitleThisSemester?: boolean;
  playerAge?: number;
}): {
  nextRecords: LeyendasHistoricalRecord[];
  broken: LeyendasBrokenRecordNotice[];
} {
  const { career } = params;
  const nextRecords = params.records.map((r) => ({ ...r }));
  const broken: LeyendasBrokenRecordNotice[] = [];

  const checkAndBreak = (id: LeyendasRecordId, candidateValue: number) => {
    const idx = nextRecords.findIndex((r) => r.id === id);
    if (idx === -1) return;
    const rec = nextRecords[idx];
    if (!isRecordRelevantToSport(rec.sportScope, career.sportKey)) return;

    const brokeIt = rec.lowerIsBetter
      ? candidateValue > 0 && candidateValue < rec.value
      : candidateValue > rec.value;

    if (brokeIt) {
      broken.push({
        recordId: rec.id,
        title: rec.title,
        newValue: candidateValue,
        previousValue: rec.value,
        previousHolder: rec.holderName,
        unit: rec.unit,
      });
      nextRecords[idx] = {
        ...rec,
        value: candidateValue,
        holderName: career.playerName,
        holderClub: career.team.name,
        year: career.year,
        isUserBroken: true,
      };
    }
  };

  if (career.sportKey === 'futbol') {
    checkAndBreak('max_career_goals', career.stats.g);
    if (typeof params.lastSemesterGoals === 'number') {
      checkAndBreak('max_semester_output', params.lastSemesterGoals);
    }
  } else {
    checkAndBreak('max_career_points', career.stats.pts);
  }

  checkAndBreak('longest_unbeaten_streak', career.unbeatenClutchStreak ?? 0);
  checkAndBreak('consecutive_toty', career.consecutiveTotyStreak ?? 0);
  checkAndBreak('most_career_trophies', career.trophies.length);
  checkAndBreak('highest_ovr_campus', career.maxOvr);

  if (params.wonDiv1TitleThisSemester && typeof params.playerAge === 'number') {
    checkAndBreak('youngest_div1_champion', params.playerAge);
  }

  if (broken.length > 0) {
    saveRecordsBook(nextRecords);
  }

  return { nextRecords, broken };
}
