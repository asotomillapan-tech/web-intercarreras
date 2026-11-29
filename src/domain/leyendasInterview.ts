import type { LeyendasCareerState, LeyendasSportKey } from './leyendasEngine';

export type LeyendasInterviewTone = 'BURLESCO' | 'ARROGANTE' | 'HUMILDE' | 'ESTRATEGICO';

export type LeyendasRivalConfidenceState =
  | 'INTIMIDADO'
  | 'EXCESO_CONFIANZA'
  | 'MOTIVADO'
  | 'ENFOCADO';

export interface LeyendasInterviewOption {
  tone: LeyendasInterviewTone;
  badge: string;
  label: string;
  quote: string;
  riskHint: string;
}

export interface LeyendasRivalInterview {
  id: string;
  journalist: string;
  outlet: string;
  contextTag: string;
  question: string;
  rivalName: string;
  rivalClubName: string;
  rivalOvr: number;
  playerOvr: number;
  h2hLabel: string;
  options: LeyendasInterviewOption[];
}

export interface LeyendasInterviewOutcome {
  tone: LeyendasInterviewTone;
  rivalConfidence: LeyendasRivalConfidenceState;
  rivalConfidenceLabel: string;
  headline: string;
  summary: string;
  rivalReactionQuote: string;
  playerXpDelta: number;
  momentumDelta: number;
  perfRollBonus: number;
  h2hBonus: number;
  sweetSpotDelta: number;
  speedDelta: number;
  timelineDetail: string;
}

const JOURNALISTS = [
  'Camila Paredes · Deportes UFRO TV',
  'Matías Riquelme · Prensa Deportes UFRO',
  'Javiera Huenchullán · Micrófono de Cancha UFRO',
  'Tomás Leiva · Resumen Intercarreras UFRO',
];

function sportVenueNoun(sportKey: LeyendasSportKey): string {
  if (sportKey === 'basquet') return 'en el Gimnasio Olímpico';
  if (sportKey === 'voley') return 'bajo la red del Gimnasio UFRO';
  return 'en la Cancha 1 del Estadio UFRO';
}

export function shouldTriggerRivalInterview(params: {
  hasRival: boolean;
  hasActiveInjury: boolean;
  semestersPlayed: number;
  lastInterviewYear: number | null;
  year: number;
  rng?: () => number;
}): boolean {
  if (!params.hasRival || params.hasActiveInjury) return false;
  if (params.semestersPlayed < 1) return false;
  if (params.lastInterviewYear !== null && params.year - params.lastInterviewYear < 1) {
    return false;
  }
  const rng = params.rng ?? Math.random;
  // Rare occasion (~25% per eligible semester when facing rival)
  return rng() < 0.25;
}

export function generateRivalInterview(params: {
  career: LeyendasCareerState;
  rng?: () => number;
}): LeyendasRivalInterview {
  const rng = params.rng ?? Math.random;
  const { career } = params;
  const rival = career.rival ?? {
    name: 'Nicolás Soto',
    clubId: 'rival-fallback',
    clubName: 'Clásico Rival UFRO',
    ovr: career.ovr,
    h2hWins: 0,
    h2hLosses: 0,
  };
  const journalist = JOURNALISTS[Math.floor(rng() * JOURNALISTS.length)];
  const venue = sportVenueNoun(career.sportKey);
  const h2hTotal = rival.h2hWins + rival.h2hLosses;
  const h2hLabel =
    h2hTotal > 0 ? `Historial ${rival.h2hWins}G - ${rival.h2hLosses}P` : 'Primer gran cruce oficial';

  const question =
    career.semester === 2
      ? `¡Hola ${career.playerName.split(' ')[0]}! Estamos grabando la previa para Deportes UFRO antes del choque ante ${rival.clubName} ${venue}. ${rival.name} viene hablando fuerte en redes, ¿cómo ves este duelo personal en plena recta decisiva?`
      : `El equipo periodístico de Deportes UFRO te pide una nota rápida rumbo al cruce contra ${rival.clubName} ${venue}. Todos miran tu mano a mano con ${rival.name} (${rival.ovr} OVR). ¿Qué mensaje le dejas en cámara?`;

  return {
    id: `interview-${career.year}-s${career.semester}`,
    journalist,
    outlet: 'Deportes UFRO · Nota de Previa',
    contextTag: `Previa vs ${rival.clubName} · ${h2hLabel}`,
    question,
    rivalName: rival.name,
    rivalClubName: rival.clubName,
    rivalOvr: rival.ovr,
    playerOvr: career.ovr,
    h2hLabel,
    options: [
      {
        tone: 'BURLESCO',
        badge: 'Burlesco',
        label: 'Tirar una talla irónica frente a la cámara',
        quote: `"¿${rival.name}? Que traiga cámara también, porque cada vez que nos cruzamos le toca ver nuestra celebración desde atrás."`,
        riskHint:
          'Si llegas mejor que él, lo descolocas; si viene en racha, lo enciendes al máximo.',
      },
      {
        tone: 'ARROGANTE',
        badge: 'Arrogante',
        label: 'Marcar jerarquía y desafiarlo abiertamente',
        quote: `"Con todo respeto, hoy estamos en otro escalón. Mientras yo esté en cancha con ${career.team.name}, este partido tiene un solo dueño."`,
        riskHint:
          'Máxima recompensa en XP e intimidación si tu OVR y momento lo respaldan; duro rebote si no.',
      },
      {
        tone: 'HUMILDE',
        badge: 'Humilde',
        label: 'Elogiar su nivel y mantener perfil bajo',
        quote: `"${rival.name} es un tremendo competidor y ${rival.clubName} exige respeto. Nosotros preferimos hablar dentro de la cancha con trabajo."`,
        riskHint:
          'Puede hacer que tu rival salga confiado de más y te deje espacios, sin riesgo de escándalo.',
      },
      {
        tone: 'ESTRATEGICO',
        badge: 'Analítico',
        label: 'Responder frío y apuntar a su punto débil táctico',
        quote: `"Ya revisamos sus últimos partidos con el DT. Sabemos exactamente dónde sufre ${rival.clubName} cuando le subimos el ritmo."`,
        riskHint:
          'Presión psicológica medida: si tu historial y lectura acompañan, desarma su confianza.',
      },
    ],
  };
}

export function resolveRivalInterview(params: {
  interview: LeyendasRivalInterview;
  tone: LeyendasInterviewTone;
  career: LeyendasCareerState;
  rng?: () => number;
}): LeyendasInterviewOutcome {
  const rng = params.rng ?? Math.random;
  const { interview, tone, career } = params;
  const rival = career.rival;
  const ovrDiff = career.ovr - interview.rivalOvr;
  const h2hDiff = rival ? rival.h2hWins - rival.h2hLosses : 0;
  const momentum = career.momentum ?? 0;

  // Composite dominance score based on player form vs rival, H2H, and current season momentum
  const formScore = ovrDiff * 1.4 + h2hDiff * 3.5 + momentum * 2.5 + (rng() * 6 - 3);

  if (tone === 'BURLESCO') {
    if (formScore >= 4) {
      return {
        tone,
        rivalConfidence: 'INTIMIDADO',
        rivalConfidenceLabel: `${interview.rivalName} salió picado y nervioso`,
        headline: 'La chicana se volvió viral en el campus y descolocó a tu rival',
        summary: `Tu momento respaldó la broma: ${interview.rivalName} entró acelerado, cometió errores forzados y perdió la calma ante la galería.`,
        rivalReactionQuote: `"No tenía para qué reírse en cámara..." — ${interview.rivalName} jugó visiblemente alterado.`,
        playerXpDelta: 34,
        momentumDelta: 1,
        perfRollBonus: 4,
        h2hBonus: 5,
        sweetSpotDelta: 2,
        speedDelta: -0.05,
        timelineDetail: `Nota viral en Deportes UFRO (tono burlesco): descolocaste a ${interview.rivalName} antes del clásico.`,
      };
    }
    return {
      tone,
      rivalConfidence: 'MOTIVADO',
      rivalConfidenceLabel: `${interview.rivalName} salió hiper motivado y confiado`,
      headline: 'La talla encendió el camarín rival',
      summary: `Como ${interview.rivalName} llegaba en mejor pie, pegó tu clip en el camarín de ${interview.rivalClubName}. Salió con máxima confianza a taparte la boca.`,
      rivalReactionQuote: `"Gracias por la motivación gratis, nos vemos en cancha." — ${interview.rivalName} salió agrandado.`,
      playerXpDelta: -10,
      momentumDelta: -1,
      perfRollBonus: -4,
      h2hBonus: -5,
      sweetSpotDelta: -2,
      speedDelta: 0.08,
      timelineDetail: `Nota en Deportes UFRO (tono burlesco): tu chicana motivó de más a ${interview.rivalName}.`,
    };
  }

  if (tone === 'ARROGANTE') {
    if (formScore >= 2 && career.ovr >= 74) {
      return {
        tone,
        rivalConfidence: 'INTIMIDADO',
        rivalConfidenceLabel: `${interview.rivalName} salió con dudas y respeto excesivo`,
        headline: 'Declaración de crack: impusiste jerarquía antes del pitazo',
        summary: `Tu presente deportivo y tus números pesaron en la previa. ${interview.rivalName} salió más contenido y cedió la iniciativa desde el arranque.`,
        rivalReactionQuote: `"Viene en un nivel enorme, no podemos regalarle ni un metro." — ${interview.rivalName} retrocedió líneas.`,
        playerXpDelta: 40,
        momentumDelta: 1,
        perfRollBonus: 5,
        h2hBonus: 6,
        sweetSpotDelta: 2,
        speedDelta: -0.04,
        timelineDetail: `Nota en Deportes UFRO (tono arrogante): impusiste respeto e intimidaste a ${interview.rivalName}.`,
      };
    }
    return {
      tone,
      rivalConfidence: 'MOTIVADO',
      rivalConfidenceLabel: `${interview.rivalName} salió con confianza total a desafiarte`,
      headline: 'Demasiado ruido para tu presente: el rival olió sangre',
      summary: `${interview.rivalName} aprovechó tu declaración para quitarse presión y salir confiado a demostrar que hoy manda ${interview.rivalClubName}.`,
      rivalReactionQuote: `"Hablar antes de ganar es fácil; hoy se juega con hechos." — ${interview.rivalName} brilló con confianza.`,
      playerXpDelta: -14,
      momentumDelta: -1,
      perfRollBonus: -5,
      h2hBonus: -6,
      sweetSpotDelta: -2.5,
      speedDelta: 0.1,
      timelineDetail: `Nota en Deportes UFRO (tono arrogante): la declaración se volvió en contra y agrandó a ${interview.rivalName}.`,
    };
  }

  if (tone === 'HUMILDE') {
    if (ovrDiff <= 1 || rng() < 0.55) {
      return {
        tone,
        rivalConfidence: 'EXCESO_CONFIANZA',
        rivalConfidenceLabel: `${interview.rivalName} salió con exceso de confianza`,
        headline: 'Perfil bajo maestro: tu rival se relajó de más',
        summary: `Al cederle el favoritismo en Deportes UFRO, ${interview.rivalName} bajó la guardia creyendo que tenía el cruce resuelto y te dejó espacios clave.`,
        rivalReactionQuote: `"Parece que ya nos tienen demasiado respeto..." — ${interview.rivalName} subestimó a ${career.team.name}.`,
        playerXpDelta: 24,
        momentumDelta: 1,
        perfRollBonus: 3,
        h2hBonus: 4,
        sweetSpotDelta: 1.5,
        speedDelta: -0.04,
        timelineDetail: `Nota en Deportes UFRO (tono humilde): ${interview.rivalName} pecó de exceso de confianza.`,
      };
    }
    return {
      tone,
      rivalConfidence: 'ENFOCADO',
      rivalConfidenceLabel: `${interview.rivalName} salió enfocado y sereno`,
      headline: 'Respeto deportivo: duelo limpio de alto nivel',
      summary: `La comunidad UFRO valoró tu madurez. Ambos planteles entraron concentrados en un partido de gran nivel técnico.`,
      rivalReactionQuote: `"Da gusto jugar estos clásicos con respeto." — ${interview.rivalName}.`,
      playerXpDelta: 18,
      momentumDelta: 0,
      perfRollBonus: 1,
      h2hBonus: 1,
      sweetSpotDelta: 0.5,
      speedDelta: 0,
      timelineDetail: `Nota en Deportes UFRO (tono humilde): previa respetuosa y profesional ante ${interview.rivalName}.`,
    };
  }

  // ESTRATEGICO / ANALITICO
  if (formScore >= -1) {
    return {
      tone,
      rivalConfidence: 'INTIMIDADO',
      rivalConfidenceLabel: `${interview.rivalName} dudó de su plan de juego`,
      headline: 'Golpe táctico en la previa: sembraste dudas en el rival',
      summary: `Tu lectura precisa sobre el juego de ${interview.rivalClubName} inquietó al cuerpo técnico rival; ${interview.rivalName} salió menos confiado de lo habitual.`,
      rivalReactionQuote: `"¿Cómo sabían ese ajuste? Nos leyeron las salidas." — ${interview.rivalName} perdió soltura.`,
      playerXpDelta: 30,
      momentumDelta: 1,
      perfRollBonus: 4,
      h2hBonus: 4,
      sweetSpotDelta: 2,
      speedDelta: -0.05,
      timelineDetail: `Nota en Deportes UFRO (tono analítico): desestabilizaste el plan táctico de ${interview.rivalName}.`,
    };
  }

  return {
    tone,
    rivalConfidence: 'ENFOCADO',
    rivalConfidenceLabel: `${interview.rivalName} ajustó su esquema y salió firme`,
    headline: 'Ajedrez en la previa: tu rival tomó nota y ajustó marcas',
    summary: `Revelar tus cartas tácticas puso en alerta a ${interview.rivalName}, que preparó una marca escalonada con mucha concentración.`,
    rivalReactionQuote: `"Sabíamos que nos estudiaron, así que cambiamos el plan." — ${interview.rivalName}.`,
    playerXpDelta: 14,
    momentumDelta: 0,
    perfRollBonus: -1,
    h2hBonus: -1,
    sweetSpotDelta: -0.5,
    speedDelta: 0.03,
    timelineDetail: `Nota en Deportes UFRO (tono analítico): duelo táctico cerrado ante ${interview.rivalName}.`,
  };
}
