import type { Player } from '../types/tournament';
import type {
  LeyendasCareerState,
  LeyendasClub,
  LeyendasGameEvent,
} from './leyendasEngine';

export interface LeyendasTeammateProfile {
  name: string;
  dorsal?: number;
  posicion: string;
  isRealPlayer: boolean;
}

const FALLBACK_TEAMMATES_MALE = [
  'Sebastián Alarcón',
  'Diego Fuentealba',
  'Cristóbal Morales',
  'Tomás Sepúlveda',
  'Felipe Orellana',
  'Bastián Carrasco',
];

const FALLBACK_TEAMMATES_FEMALE = [
  'Catalina Figueroa',
  'Valentina Riquelme',
  'Sofía Alarcón',
  'Javiera Morales',
  'Antonia Paredes',
  'Fernanda Muñoz',
];

/**
 * Resolves real registered teammates from the platform's Player roster for the player's current club,
 * falling back cleanly to authentic UFRO student names if the club has no registered players yet.
 */
export function pickRealTeammates(params: {
  team: LeyendasClub;
  players: Player[];
  playerName: string;
  count?: number;
}): LeyendasTeammateProfile[] {
  const count = params.count ?? 3;
  const selfNorm = params.playerName.trim().toLowerCase();

  const realMatches = params.team.realTeamId
    ? params.players
        .filter(
          (p) =>
            p.teamId === params.team.realTeamId &&
            `${p.nombre} ${p.apellidoPaterno}`.trim().toLowerCase() !== selfNorm
        )
        .slice(0, count)
        .map<LeyendasTeammateProfile>((p) => ({
          name: `${p.nombre} ${p.apellidoPaterno}`.trim(),
          dorsal: p.dorsal,
          posicion: p.posicion || 'Titular',
          isRealPlayer: true,
        }))
    : [];

  if (realMatches.length >= count) {
    return realMatches;
  }

  const fallbackPool =
    params.team.branch === 'mujer' ? FALLBACK_TEAMMATES_FEMALE : FALLBACK_TEAMMATES_MALE;
  const used = new Set(realMatches.map((m) => m.name.toLowerCase()));
  used.add(selfNorm);

  const result = [...realMatches];
  for (const name of fallbackPool) {
    if (result.length >= count) break;
    if (used.has(name.toLowerCase())) continue;
    used.add(name.toLowerCase());
    result.push({
      name,
      posicion: 'Plantel UFRO',
      isRealPlayer: false,
    });
  }
  return result;
}

/**
 * Generates either a Career Fanbase Betrayal backlash event (if the player signed for a rival
 * after leaving their own career's team) OR a real-teammate locker room / on-pitch synergy event.
 */
export function pickSquadOrFanbaseEvent(params: {
  career: LeyendasCareerState;
  teammates: LeyendasTeammateProfile[];
  rng?: () => number;
}): LeyendasGameEvent | null {
  const rng = params.rng ?? Math.random;
  const { career, teammates } = params;
  const mate1 = teammates[0];
  const mate2 = teammates[1] ?? mate1;

  // 1. Career fanbase betrayal storyline (high priority when active!)
  if (career.betrayedOwnCareer && rng() < 0.55) {
    const roll = rng();
    if (roll < 0.5) {
      return {
        id: `ev-betrayal-boos-${career.year}-${career.semester}`,
        category: 'RIVAL',
        tag: `HINCHADA DE ${career.career.slice(0, 22).toUpperCase()}`,
        title: 'Recibimiento hostil de tu propia carrera',
        description: `Al entrar a cancha con la camiseta de ${career.team.name}, tus compañeros de ${career.career} cuelgan un lienzo y te pifian cada vez que tocas la pelota.`,
        options: [
          {
            id: 'opt-betrayal-silence',
            label: 'Responder con un partidazo y callar la galería',
            hint: '65% éxito: +2 OVR · +3 stats · Falla: -1 OVR',
            ovrDelta: 2,
            gpaDelta: 0,
            statBonus: 3,
            successChance: 0.65,
            altOvrDelta: -1,
            outcomeSuccess: `Jugaste con hielo en las venas en ${career.team.name} y terminaste silenciando las pifias de tu propia facultad.`,
            outcomeFail: 'La presión de la barra de tu carrera te sacó de partido en los minutos clave.',
          },
          {
            id: 'opt-betrayal-respect',
            label: 'Saludar con respeto a tu ex barra antes del pitazo',
            hint: '+1 OVR · Calma el ambiente · +0.15 GPA',
            ovrDelta: 1,
            gpaDelta: 0.15,
            statBonus: 1,
            outcomeSuccess: 'El gesto bajó la tensión en la tribuna y pudiste competir con la cabeza fría.',
          },
        ],
      };
    }

    return {
      id: `ev-betrayal-hallway-${career.year}-${career.semester}`,
      category: 'RIVAL',
      tag: 'CLÁSICO CON MORBO · CAMPUS',
      title: 'Cruce picante en los pasillos de tu facultad',
      description: `Antes de entrar a clases en ${career.career}, ex compañeros del plantel te recuerdan el traspaso a ${career.team.name} justo la semana previa a la fecha clave.`,
      options: [
        {
          id: 'opt-betrayal-focus',
          label: 'Dejar que la cancha hable y entrenar doble turno',
          hint: '+2 OVR · +2 stats · 12% carga física',
          ovrDelta: 2,
          gpaDelta: -0.05,
          statBonus: 2,
          injuryChance: 0.12,
          outcomeSuccess: 'Transformaste el morbo en combustible puro y llegaste afiladísimo al partido.',
        },
        {
          id: 'opt-betrayal-banter',
          label: 'Tomarlo con humor y enfocarte en las pruebas',
          hint: '+1 OVR · +0.25 GPA · Sin desgaste',
          ovrDelta: 1,
          gpaDelta: 0.25,
          statBonus: 1,
          outcomeSuccess: 'Descomprimiste el ambiente con tus compañeros de clase sin perder foco deportivo.',
        },
      ],
    };
  }

  // 2. Real-teammate on-pitch synergy or starting-spot duel (~34% chance when not injured)
  if (!mate1 || career.activeInjury || rng() > 0.34) {
    return null;
  }

  const dorsalTag = mate1.dorsal ? ` (#${mate1.dorsal})` : '';
  const roll = rng();

  if (roll < 0.5) {
    return {
      id: `ev-teammate-duo-${career.year}-${career.semester}`,
      category: 'CAMPUS',
      tag: `SOCIEDAD EN ${career.team.sigla}`,
      title: `Sociedad letal con ${mate1.name}${dorsalTag}`,
      description: `Durante los entrenamientos de ${career.team.name}, empezaste a entenderte de memoria con ${mate1.name} (${mate1.posicion}). El DT propone armar una jugada preparada exclusiva entre ambos.`,
      options: [
        {
          id: 'opt-duo-drill',
          label: `Quedarse tras la práctica ensayando con ${mate1.name}`,
          hint: '+2 OVR · +2 stats · +1 OVR al equipo',
          ovrDelta: 2,
          gpaDelta: -0.05,
          statBonus: 2,
          teamOvrBoost: 1,
          outcomeSuccess: `La conexión con ${mate1.name} desarmó a las defensas rivales y elevó el nivel colectivo de ${career.team.name}.`,
        },
        {
          id: 'opt-duo-team',
          label: `Integrar también a ${mate2?.name ?? 'el plantel'} en la rotación`,
          hint: '+1 OVR · +1 OVR equipo · +0.15 GPA',
          ovrDelta: 1,
          gpaDelta: 0.15,
          statBonus: 1,
          teamOvrBoost: 1,
          outcomeSuccess: `El circuito colectivo de ${career.team.name} funcionó como reloj y consolidó el camarín.`,
        },
      ],
    };
  }

  return {
    id: `ev-teammate-duel-${career.year}-${career.semester}`,
    category: 'CAMPUS',
    tag: `CAMARÍN · ${career.team.name.toUpperCase()}`,
    title: `Disputa sana por minutos con ${mate1.name}${dorsalTag}`,
    description: `${mate1.name} viene rindiendo en gran nivel en los entrenamientos de ${career.team.name} y el cuerpo técnico subió la competencia interna para definir el equipo estelar.`,
    options: [
      {
        id: 'opt-duel-compete',
        label: 'Subir la intensidad y ganarte el puesto en cancha',
        hint: '75% éxito: +2 OVR · +2 stats · Falla: +0 OVR',
        ovrDelta: 2,
        gpaDelta: -0.05,
        statBonus: 2,
        successChance: 0.75,
        altOvrDelta: 0,
        outcomeSuccess: `La competencia interna con ${mate1.name} sacó tu mejor versión y el DT te ratificó como pieza clave.`,
        outcomeFail: `${mate1.name} estuvo intratable en las prácticas y compartiste minutos durante el semestre.`,
      },
      {
        id: 'opt-duel-mentor',
        label: `Entrenar en dupla con ${mate1.name} para potenciarse`,
        hint: '+1 OVR · +1 OVR equipo · Cero desgaste',
        ovrDelta: 1,
        gpaDelta: 0.1,
        statBonus: 1,
        teamOvrBoost: 1,
        outcomeSuccess: `En lugar de dividir el camarín, potenciaste a ${mate1.name} y ${career.team.name} ganó profundidad real.`,
      },
    ],
  };
}

/**
 * Enriches a decisive mini-game context with a real teammate pass/assist credit.
 */
export function enrichScenarioContextWithTeammate(
  baseContext: string,
  teammates: LeyendasTeammateProfile[],
  sportKey: 'futbol' | 'basquet' | 'voley'
): string {
  const mate = teammates[0];
  if (!mate) return baseContext;
  const dorsal = mate.dorsal ? ` (#${mate.dorsal})` : '';
  if (sportKey === 'futbol') {
    return `${mate.name}${dorsal} te deja servido el balón en la acción clave. ${baseContext}`;
  }
  if (sportKey === 'basquet') {
    return `${mate.name}${dorsal} rompe la marca y descarga el pase justo a tus manos. ${baseContext}`;
  }
  return `${mate.name}${dorsal} levanta la jugada exacta sobre la red. ${baseContext}`;
}
