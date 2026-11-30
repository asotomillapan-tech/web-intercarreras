import type { LeyendasSportKey } from './leyendasEngine';
import type { LeyendasTraitId } from './leyendasTraits';

export type LeyendasWeatherKind =
  | 'LLUVIA_TEMUCO'
  | 'FRIO_NOCTURNO'
  | 'VIENTO_SUR'
  | 'SOL_PRIMAVERA'
  | 'CANCHA_REPLETA'
  | 'GIMNASIO_LLENO'
  | 'HUMEDAD_TEMUCO'
  | 'NOCHE_PLAYOFFS'
  | 'PISO_OPTIMO';

export interface LeyendasMatchCondition {
  kind: LeyendasWeatherKind;
  label: string;
  venue: string;
  description: string;
  effectLabel: string;
  speedDelta: number;
  sweetSpotDelta: number;
  bonusXp: number;
  fatigueDelta: number; // percentage points (0..6)
  visualAtmosphere: 'rain' | 'night' | 'wind' | 'clear' | 'crowd';
}

const OUTDOOR_S1_POOL: LeyendasMatchCondition[] = [
  {
    kind: 'LLUVIA_TEMUCO',
    label: 'Lluvia intensa de Temuco',
    venue: 'Cancha 1 · Complejo Deportivo UFRO',
    description: 'Césped rápido y balón jabonoso bajo el clásico temporal de otoño-invierno en Temuco.',
    effectLabel: 'Medidor más rápido · +12 XP épico',
    speedDelta: 0.07,
    sweetSpotDelta: -1.5,
    bonusXp: 12,
    fatigueDelta: 4,
    visualAtmosphere: 'rain',
  },
  {
    kind: 'FRIO_NOCTURNO',
    label: 'Frío nocturno · 20:00 hrs',
    venue: 'Cancha Sintética UFRO (Focos)',
    description: 'Noche helada en Avenida Francisco Salazar con neblina baja sobre el campo.',
    effectLabel: 'Exigencia física · +8 XP',
    speedDelta: 0.03,
    sweetSpotDelta: -0.5,
    bonusXp: 8,
    fatigueDelta: 4,
    visualAtmosphere: 'night',
  },
  {
    kind: 'VIENTO_SUR',
    label: 'Viento sur cruzado',
    venue: 'Cancha 2 · Campus Andrés Bello',
    description: 'Ráfagas fuertes desvían los remates elevados y obligan a precisar el impacto.',
    effectLabel: 'Curva exigente · +9 XP',
    speedDelta: 0.04,
    sweetSpotDelta: -1,
    bonusXp: 9,
    fatigueDelta: 2,
    visualAtmosphere: 'wind',
  },
  {
    kind: 'SOL_PRIMAVERA',
    label: 'Tarde despejada en el Campus',
    venue: 'Cancha 1 · Complejo Deportivo UFRO',
    description: 'Piso impecable y visibilidad perfecta para lucir técnica pura.',
    effectLabel: 'Condiciones ideales · +1% zona óptima',
    speedDelta: -0.02,
    sweetSpotDelta: 1,
    bonusXp: 4,
    fatigueDelta: 0,
    visualAtmosphere: 'clear',
  },
];

const OUTDOOR_S2_POOL: LeyendasMatchCondition[] = [
  {
    kind: 'CANCHA_REPLETA',
    label: 'Cancha 1 repleta de barras',
    venue: 'Cancha 1 · Complejo Deportivo UFRO',
    description: 'Cientos de estudiantes de ambas carreras rodean la reja con bombos y banderas.',
    effectLabel: 'Presión de clásico · +15 XP adrenalina',
    speedDelta: 0.06,
    sweetSpotDelta: -1,
    bonusXp: 15,
    fatigueDelta: 2,
    visualAtmosphere: 'crowd',
  },
  {
    kind: 'LLUVIA_TEMUCO',
    label: 'Chubasco primaveral en Temuco',
    venue: 'Cancha 1 · Complejo Deportivo UFRO',
    description: 'Lluvia sorpresa en plenos playoffs que convierte cada jugada en épica.',
    effectLabel: 'Cancha rápida · +14 XP épico',
    speedDelta: 0.06,
    sweetSpotDelta: -1,
    bonusXp: 14,
    fatigueDelta: 3,
    visualAtmosphere: 'rain',
  },
  {
    kind: 'SOL_PRIMAVERA',
    label: 'Atardecer de Playoffs UFRO',
    venue: 'Cancha 1 · Complejo Deportivo UFRO',
    description: 'Clima perfecto de primavera en La Araucanía para definir el semestre.',
    effectLabel: 'Control óptimo · +1.5% zona óptima',
    speedDelta: -0.02,
    sweetSpotDelta: 1.5,
    bonusXp: 6,
    fatigueDelta: 0,
    visualAtmosphere: 'clear',
  },
];

const INDOOR_POOL: LeyendasMatchCondition[] = [
  {
    kind: 'GIMNASIO_LLENO',
    label: 'Gimnasio Olímpico repleto',
    venue: 'Gimnasio Olímpico UFRO',
    description: 'Galerías colmadas de estudiantes alentando sin parar en cada posesión.',
    effectLabel: 'Ambiente eléctrico · +14 XP adrenalina',
    speedDelta: 0.05,
    sweetSpotDelta: -0.5,
    bonusXp: 14,
    fatigueDelta: 2,
    visualAtmosphere: 'crowd',
  },
  {
    kind: 'HUMEDAD_TEMUCO',
    label: 'Humedad de lluvia exterior',
    venue: 'Gimnasio Olímpico UFRO',
    description: 'Llueve fuerte afuera en Temuco y el tabloncillo exige frenos cortos y equilibrio.',
    effectLabel: 'Ritmo tenso · +9 XP',
    speedDelta: 0.04,
    sweetSpotDelta: -1,
    bonusXp: 9,
    fatigueDelta: 3,
    visualAtmosphere: 'rain',
  },
  {
    kind: 'NOCHE_PLAYOFFS',
    label: 'Noche estelar en el Olímpico',
    venue: 'Gimnasio Olímpico UFRO',
    description: 'Luces altas, mesa de control y cámara de Deportes UFRO en primera fila.',
    effectLabel: 'Foco estelar · +10 XP · +1% zona óptima',
    speedDelta: 0.01,
    sweetSpotDelta: 1,
    bonusXp: 10,
    fatigueDelta: 1,
    visualAtmosphere: 'night',
  },
  {
    kind: 'PISO_OPTIMO',
    label: 'Tabloncillo impecable',
    venue: 'Gimnasio Olímpico UFRO',
    description: 'Cancha recién limpiada y ritmo ideal para ejecutar la jugada ensayada.',
    effectLabel: 'Condiciones ideales · +1.5% zona óptima',
    speedDelta: -0.02,
    sweetSpotDelta: 1.5,
    bonusXp: 4,
    fatigueDelta: 0,
    visualAtmosphere: 'clear',
  },
];

/**
 * Picks an authentic Temuco weather / UFRO venue condition for a decisive play.
 * Players with IRON_LUNGS resist the negative speed/fatigue impact of harsh weather.
 */
export function pickTemucoMatchCondition(params: {
  sportKey: LeyendasSportKey;
  semester: 1 | 2;
  traits?: LeyendasTraitId[];
  rng?: () => number;
}): LeyendasMatchCondition {
  const rng = params.rng ?? Math.random;
  const pool =
    params.sportKey === 'futbol'
      ? params.semester === 1
        ? OUTDOOR_S1_POOL
        : OUTDOOR_S2_POOL
      : INDOOR_POOL;

  const base = pool[Math.floor(rng() * pool.length)] ?? pool[0];
  const hasIronLungs = (params.traits ?? []).includes('IRON_LUNGS');

  if (!hasIronLungs) {
    return base;
  }

  // IRON_LUNGS softens harsh Temuco rain/cold/humidity penalties
  return {
    ...base,
    speedDelta: base.speedDelta > 0 ? Number((base.speedDelta * 0.55).toFixed(2)) : base.speedDelta,
    fatigueDelta: Math.max(0, base.fatigueDelta - 2),
    effectLabel:
      base.speedDelta > 0
        ? `${base.effectLabel} (mitigado por Pulmón)`
        : base.effectLabel,
  };
}
