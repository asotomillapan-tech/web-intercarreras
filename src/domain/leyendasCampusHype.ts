import type { LeyendasSportKey } from './leyendasEngine';

export type CampusHypeTierId =
  | 'CANCHA_TRANQUILA'
  | 'APOYO_CARRERA'
  | 'TRIBUNA_ENCENDIDA'
  | 'ESTADIO_REPLETO';

export interface CampusHypeTierMeta {
  id: CampusHypeTierId;
  label: string;
  venueBanner: string;
  description: string;
  minHype: number;
  sweetSpotBonus: number; // +% wider optimal timing zone in decisive moments
  totyVoteBonus: number; // +% community vote share & annual TOTY score boost
  totyScoreBonus: number;
  tone: 'neutral' | 'accent' | 'emerald' | 'gold';
}

export function clampCampusHype(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function getCampusHypeTier(
  hype: number,
  sportKey: LeyendasSportKey = 'futbol'
): CampusHypeTierMeta {
  const venue =
    sportKey === 'futbol' ? 'Cancha 1 UFRO' : 'Gimnasio Olímpico UFRO';

  if (hype >= 85) {
    return {
      id: 'ESTADIO_REPLETO',
      label: sportKey === 'futbol' ? 'Cancha 1 Repleta' : 'Gimnasio Repleto',
      venueBanner: `${venue} al máximo · Banderas de tu facultad y ovación total`,
      description:
        'Tu nombre llena las galerías del campus: máxima calma bajo presión y gran arrastre comunitario en los TOTY.',
      minHype: 85,
      sweetSpotBonus: 3.5,
      totyVoteBonus: 8,
      totyScoreBonus: 3.5,
      tone: 'gold',
    };
  }
  if (hype >= 65) {
    return {
      id: 'TRIBUNA_ENCENDIDA',
      label: 'Tribuna Encendida',
      venueBanner: `Barra universitaria activa en ${venue}`,
      description:
        'Compañeros y otras carreras siguen tus partidos clave; sube tu precisión en definiciones y tu respaldo TOTY.',
      minHype: 65,
      sweetSpotBonus: 2,
      totyVoteBonus: 4,
      totyScoreBonus: 2,
      tone: 'emerald',
    };
  }
  if (hype >= 35) {
    return {
      id: 'APOYO_CARRERA',
      label: 'Apoyo de Carrera',
      venueBanner: 'Hinchada fiel de tu carrera acompañando la fecha',
      description:
        'Ya te reconocen en el campus y tu carrera alienta desde la orilla.',
      minHype: 35,
      sweetSpotBonus: 0.8,
      totyVoteBonus: 1,
      totyScoreBonus: 0.5,
      tone: 'accent',
    };
  }
  return {
    id: 'CANCHA_TRANQUILA',
    label: 'Cancha Tranquila',
    venueBanner: 'Ambiente habitual de fase regular en el campus',
    description:
      'Aún construyes tu reputación en la UFRO. Destaca en clásicos, entrevistas y playoffs para llenar las tribunas.',
    minHype: 0,
    sweetSpotBonus: 0,
    totyVoteBonus: 0,
    totyScoreBonus: 0,
    tone: 'neutral',
  };
}

export interface ComputeCampusHypeDeltaParams {
  currentHype: number;
  momentSuccess: boolean;
  momentPerfect?: boolean;
  trophiesWonCount: number;
  wonToty: boolean;
  stayedLoyalToOwnCareer: boolean;
  interviewMindGameWon?: boolean;
  interviewBackfired?: boolean;
  contractPromiseDelta?: number;
  betrayalPenalty?: boolean;
}

export function computeCampusHypeUpdate(
  params: ComputeCampusHypeDeltaParams
): {
  nextHype: number;
  delta: number;
} {
  let delta = 0;

  if (params.momentPerfect) delta += 10;
  else if (params.momentSuccess) delta += 5;
  else delta -= 3;

  if (params.trophiesWonCount > 0) {
    delta += Math.min(18, params.trophiesWonCount * 10);
  }
  if (params.wonToty) {
    delta += 12;
  }
  if (params.stayedLoyalToOwnCareer) {
    delta += 4;
  }
  if (params.interviewMindGameWon) {
    delta += 7;
  } else if (params.interviewBackfired) {
    delta -= 5;
  }
  if (params.contractPromiseDelta) {
    delta += params.contractPromiseDelta;
  }
  if (params.betrayalPenalty) {
    delta -= 24;
  }

  const nextHype = clampCampusHype(params.currentHype + delta);
  return {
    nextHype,
    delta: nextHype - params.currentHype,
  };
}
