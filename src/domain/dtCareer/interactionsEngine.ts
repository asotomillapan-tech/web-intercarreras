import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtChatThread,
  type DtClub,
  type DtDeadlineDayDeal,
  type DtDeadlineDayState,
  type DtMatch,
  type DtNewsPost,
  type DtPlayer,
  type DtPlayerPromise,
  type DtPromiseType,
  type DtWeeklyTrainingLoad,
} from './types';
import {
  formatClp,
  getClubAverageOvr,
  getPlayerFormInfo,
  pickRealisticDorsal,
  reconcileClubLineup,
} from './clubValuation';

import {
  pushUsedTemplateIds,
  resolveDtFeedReply,
  type FeedReplyStance,
} from './socialFeedCatalog';
import { buildAuthorCounterReply, getDisplayNewsFeed } from './feedEnhancements';

export { type FeedReplyStance } from './socialFeedCatalog';
export {
  AUTHOR_ROLE_LABELS,
  classifyFeedCategory,
  getReplyToneOptionsForPost,
  inferPostArchetype,
  type FeedToneOption,
} from './socialFeedCatalog';

export type TeamMeetingTone = 'motivate' | 'demand' | 'relax';
export type PreMatchPressStance = 'respect' | 'heat' | 'focused';
export type PlayerTalkTopic = 'praise' | 'support' | 'demand' | 'motivate';

export const RECOVERY_SESSION_COST_CLP = 25_000;
export const TEAM_MEETING_COOLDOWN_DAYS = 12;
export const RECOVERY_SESSION_COOLDOWN_DAYS = 10;
export const PLAYER_TALK_COOLDOWN_DAYS = 10;
export const DILEMMA_COOLDOWN_DAYS = 7;

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || 2027, (m || 1) - 1, d || 1));
}

function daysBetween(fromISO: string | undefined, toISO: string): number {
  if (!fromISO) return 999;
  return Math.round((parseISO(toISO).getTime() - parseISO(fromISO).getTime()) / 86_400_000);
}

function addDaysISO(iso: string, days: number): string {
  const dt = parseISO(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function slugifyHandle(text: string, fallback: string): string {
  const clean = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18);
  return `@${clean || fallback.toLowerCase()}`;
}

export function getTeamMeetingCooldownRemaining(state: DtCareerState): number {
  const last = state.interactionsMeta?.lastTeamMeetingISO;
  if (!last) return 0;
  return Math.max(0, TEAM_MEETING_COOLDOWN_DAYS - daysBetween(last, state.currentDateISO));
}

export function getRecoverySessionCooldownRemaining(state: DtCareerState): number {
  const last = state.interactionsMeta?.lastRecoverySessionISO;
  if (!last) return 0;
  return Math.max(0, RECOVERY_SESSION_COOLDOWN_DAYS - daysBetween(last, state.currentDateISO));
}

export function getPlayerTalkCooldownRemaining(state: DtCareerState, playerId: string): number {
  const last = state.interactionsMeta?.lastPlayerTalkByPlayerId?.[playerId];
  if (!last) return 0;
  return Math.max(0, PLAYER_TALK_COOLDOWN_DAYS - daysBetween(last, state.currentDateISO));
}

export function hasCompletedPreMatchPress(state: DtCareerState, matchId: string): boolean {
  return Boolean(state.interactionsMeta?.preMatchPressMatchIds?.includes(matchId));
}

function getSquadCaptain(state: DtCareerState, userSquad: DtPlayer[]): DtPlayer | null {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub || userSquad.length === 0) return null;
  if (userClub.tactics.captainId) {
    const cap = userSquad.find((p) => p.id === userClub.tactics.captainId);
    if (cap) return cap;
  }
  return [...userSquad].sort((a, b) => b.ovr - a.ovr || b.age - a.age)[0] ?? null;
}

// ---------------------------------------------------------------------------
// 1. DYNAMIC MULTI-ROLE CAMPUS DILEMMAS (ALL 7 ROLES)
// ---------------------------------------------------------------------------

export type DynamicEventKey =
  | 'CAPTAIN_ASADO'
  | 'CAPTAIN_CONFLICT'
  | 'CAPTAIN_DAY_OFF'
  | 'BOARD_VIDEO_ANALYSIS'
  | 'BOARD_MATCH_BONUS'
  | 'BOARD_SOLIDARITY_CLINIC'
  | 'MEDICAL_FAST_TRACK'
  | 'MEDICAL_FATIGUE_ALERT'
  | 'BARRA_BANDERAZO'
  | 'REFEREE_CONTROVERSY'
  | 'COORD_TEMUCO_RAIN'
  | 'PLAYER_MENTORSHIP';

export function maybeGenerateDynamicCampusEvent(
  state: DtCareerState,
  rng: () => number = Math.random,
  forceEventKey?: DynamicEventKey
): DtCareerState {
  if (state.seasonStage === 'FIN_TEMPORADA') return state;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const userSquad = state.players.filter((p) => p.teamId === userClub.id);
  if (userSquad.length === 0) return state;

  const meta = state.interactionsMeta ?? {};

  if (!forceEventKey) {
    // Respect spacing so inbox stays engaging, never overwhelming
    if (daysBetween(meta.lastDilemmaISO, state.currentDateISO) < DILEMMA_COOLDOWN_DAYS) {
      return state;
    }
    const openNonOfferDilemmas = state.threads.filter(
      (t) => !t.resolved && !t.transferOfferClubId && Boolean(t.replyOptions?.length)
    );
    if (openNonOfferDilemmas.length >= 2) return state;
    if (rng() > 0.28) return state;
  }

  const captain = getSquadCaptain(state, userSquad);
  const avgFitness = Math.round(
    userSquad.reduce((acc, p) => acc + p.fitness, 0) / Math.max(1, userSquad.length)
  );
  const injuredPlayer = [...userSquad]
    .filter((p) => p.injuredDaysRemaining >= 4)
    .sort((a, b) => b.ovr - a.ovr)[0];
  const youngProspect = [...userSquad]
    .filter(
      (p) =>
        p.id !== captain?.id &&
        p.age <= 20 &&
        p.ovr < p.potential &&
        p.injuredDaysRemaining === 0
    )
    .sort((a, b) => b.potential - a.potential)[0];

  const upcomingMatch = state.matches
    .filter((m) => m.isUserMatch && !m.played && m.dateISO >= state.currentDateISO)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO))[0];
  const daysToMatch = upcomingMatch ? daysBetween(state.currentDateISO, upcomingMatch.dateISO) : 99;
  const isBigMatchSoon = Boolean(
    upcomingMatch &&
      daysToMatch <= 6 &&
      (upcomingMatch.isClassic ||
        upcomingMatch.competition === 'PLAYOFFS' ||
        upcomingMatch.competition === 'FINAL_FOUR' ||
        upcomingMatch.competition === 'COPA_FACULTAD')
  );

  const lastPlayedUserMatch = state.matches
    .filter((m) => m.isUserMatch && m.played && m.competition !== 'DESPEDIDA')
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO))[0];
  const recentLossOrTight = Boolean(
    lastPlayedUserMatch &&
      daysBetween(lastPlayedUserMatch.dateISO, state.currentDateISO) <= 6 &&
      (() => {
        const isHome = lastPlayedUserMatch.homeClubId === userClub.id;
        const own = isHome ? lastPlayedUserMatch.homeScore : lastPlayedUserMatch.awayScore;
        const opp = isHome ? lastPlayedUserMatch.awayScore : lastPlayedUserMatch.homeScore;
        return own <= opp;
      })()
  );

  const recentKeys = new Set((meta.recentEventKeys ?? []).slice(-6));
  const candidates: DynamicEventKey[] = [];

  if (injuredPlayer) candidates.push('MEDICAL_FAST_TRACK');
  if (avgFitness < 79) candidates.push('MEDICAL_FATIGUE_ALERT');
  if (isBigMatchSoon) {
    candidates.push('BARRA_BANDERAZO', 'BOARD_MATCH_BONUS');
  }
  if (recentLossOrTight) candidates.push('REFEREE_CONTROVERSY');
  if (youngProspect && captain) candidates.push('PLAYER_MENTORSHIP');

  // Always-available contextual campus events
  candidates.push(
    'CAPTAIN_ASADO',
    'CAPTAIN_CONFLICT',
    'CAPTAIN_DAY_OFF',
    'BOARD_VIDEO_ANALYSIS',
    'BOARD_SOLIDARITY_CLINIC',
    'COORD_TEMUCO_RAIN'
  );

  let chosenKey: DynamicEventKey;
  if (forceEventKey) {
    chosenKey = forceEventKey;
  } else {
    const fresh = candidates.filter((k) => !recentKeys.has(k));
    const pool = fresh.length > 0 ? fresh : candidates;
    chosenKey = pool[Math.floor(rng() * pool.length)];
  }

  const dateISO = state.currentDateISO;
  let thread: DtChatThread | null = null;

  if (chosenKey === 'CAPTAIN_ASADO') {
    const capName = captain ? `${captain.name} (Capitán)` : 'Capitán del Plantel';
    thread = {
      id: `thr-evt-asado-${dateISO}`,
      senderRole: 'CAPITAN',
      senderName: capName,
      subject: 'Tercer tiempo y convivencia de camarín',
      relatedPlayerId: captain?.id,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-asado-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Profe, el grupo viene metiendo mucha intensidad entre clases y partidos. Con los muchachos queríamos organizar un tercer tiempo de camarín esta semana para afiatar a los nuevos. ¿Nos apoya el club con la cuota?`,
        },
      ],
      replyOptions: [
        {
          id: 'asado-fund',
          label: 'Financiar el tercer tiempo del plantel',
          tone: 'friendly',
          effectHint: '-$20.000 · +8 Moral grupal · +3 Hinchada',
          previewText:
            'Me parece excelente para la unión del grupo. El club pone $20.000 para la convivencia, disfrútenlo con responsabilidad.',
          effects: {
            budgetDelta: -20_000,
            squadMoraleDelta: 8,
            fanDelta: 3,
            responseText:
              '¡Buena profe! Eso habla tremendo del camarín que estamos armando. El grupo quedó motivadísimo para el próximo partido.',
            publishNews: {
              type: 'INSTAGRAM',
              title: `Camarín unido: ${userClub.sigla} comparte tercer tiempo antes de la fecha`,
              body: `El plantel de ${userClub.nombre} realizó una jornada de camaradería respaldada por el DT ${state.manager.name}. El ambiente interno llega al máximo para el siguiente desafío.`,
              tag: 'CAMARÍN',
              statHighlight: `UNIÓN DE PLANTEL · ${userClub.sigla}`,
            },
          },
        },
        {
          id: 'asado-potluck',
          label: 'Apoyar versión autogestionada ($0)',
          tone: 'firm',
          effectHint: '+4 Moral grupal · Sin gasto',
          previewText:
            'Cuentan con todo mi respaldo y voy un rato a compartir, pero cuidemos la caja del club y hagámoslo con cuota entre todos.',
          effects: {
            squadMoraleDelta: 4,
            boardDelta: 2,
            responseText:
              'Súper profe, entendemos que hay que cuidar el presupuesto. Con que vengas a compartir ya nos suma un montón.',
          },
        },
        {
          id: 'asado-skip',
          label: 'Posponer hasta después del próximo partido',
          tone: 'angry',
          effectHint: '+3 Directiva · -3 Moral grupal',
          previewText:
            'Prefiero que mantengamos la concentración total en la cancha. Celebramos cuando aseguremos los puntos.',
          effects: {
            boardDelta: 3,
            squadMoraleDelta: -3,
            responseText:
              'Entendido profe, lo dejamos para más adelante. Ojalá el triunfo nos dé un buen motivo pronto.',
          },
        },
      ],
    };
  } else if (chosenKey === 'CAPTAIN_CONFLICT') {
    const sorted = [...userSquad].sort((a, b) => b.ovr - a.ovr);
    const pA = sorted[0];
    const pB = sorted[Math.min(sorted.length - 1, Math.max(1, Math.floor(sorted.length / 2)))];
    const capName = captain ? `${captain.name} (Capitán)` : 'Capitán del Plantel';
    thread = {
      id: `thr-evt-conflict-${dateISO}`,
      senderRole: 'CAPITAN',
      senderName: capName,
      subject: `Tensión en el entrenamiento entre ${pA.name.split(' ')[0]} y ${pB.name.split(' ')[0]}`,
      relatedPlayerId: pA.id,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-conf-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Profe, hoy hubo un cruce fuerte en el reducido entre ${pA.name} y ${pB.name} por una pelota dividida. Se dijeron un par de cosas calientes y el camarín quedó algo tenso. ¿Cómo quieres manejarlo?`,
        },
      ],
      replyOptions: [
        {
          id: 'conf-mediate',
          label: 'Reunirlos en privado y limar asperezas',
          tone: 'friendly',
          effectHint: '+7 Moral a ambos · +2 Reputación',
          previewText:
            'Los voy a juntar ahora mismo para conversar como adultos. En este club tiramos todos para el mismo lado.',
          effects: {
            playerMoraleDelta: 7,
            secondaryPlayerId: pB.id,
            secondaryPlayerMoraleDelta: 7,
            reputationDelta: 2,
            responseText:
              'Resultó impecable, profe. Se dieron la mano apenas salieron de la charla y el camarín volvió a respirar tranquilo.',
          },
        },
        {
          id: 'conf-back-star',
          label: `Respaldar la exigencia de ${pA.name.split(' ')[0]}`,
          tone: 'firm',
          effectHint: `+9 Moral ${pA.name.split(' ')[0]} · -7 Moral ${pB.name.split(' ')[0]}`,
          previewText:
            `Le pedí a ${pA.name.split(' ')[0]} que mantenga la vara alta, necesitamos ese carácter competitivo en el equipo.`,
          effects: {
            playerMoraleDelta: 9,
            secondaryPlayerId: pB.id,
            secondaryPlayerMoraleDelta: -7,
            boardDelta: 2,
            responseText:
              `${pA.name.split(' ')[0]} valoró tu respaldo, aunque ${pB.name.split(' ')[0]} quedó algo molesto por sentir que le cargaron la mano.`,
          },
        },
        {
          id: 'conf-discipline',
          label: 'Imponer sanción interna pareja para ambos',
          tone: 'angry',
          effectHint: '+4 Directiva · +2 Reputación · -4 Moral a ambos',
          previewText:
            'Nadie está por sobre el grupo. Ambos corren extra al cierre de la práctica y queda zanjado el tema.',
          effects: {
            boardDelta: 4,
            reputationDelta: 2,
            playerMoraleDelta: -4,
            secondaryPlayerId: pB.id,
            secondaryPlayerMoraleDelta: -4,
            responseText:
              'Quedó clarísimo quién manda, profe. Les picó un poco el orgullo, pero el resto del plantel respetó tu autoridad.',
          },
        },
      ],
    };
  } else if (chosenKey === 'CAPTAIN_DAY_OFF') {
    const capName = captain ? `${captain.name} (Capitán)` : 'Capitán del Plantel';
    thread = {
      id: `thr-evt-dayoff-${dateISO}`,
      senderRole: 'CAPITAN',
      senderName: capName,
      subject: 'Semana cargada en la UFRO: ¿liberamos una práctica?',
      relatedPlayerId: captain?.id,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-dayoff-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Profe, varios compañeros vienen saliendo de laboratorios y entregas hasta tarde. Si liberamos el entrenamiento de mitad de semana llegamos mucho más frescos al partido. ¿Qué opinas?`,
        },
      ],
      replyOptions: [
        {
          id: 'dayoff-grant',
          label: 'Dar tarde libre de recuperación',
          tone: 'friendly',
          effectHint: '+9 Energía grupal · +5 Moral grupal',
          previewText:
            'Se lo han ganado por el esfuerzo. Tómense la tarde para descansar piernas y ponerse al día en la U.',
          effects: {
            squadFitnessDelta: 9,
            squadMoraleDelta: 5,
            responseText:
              '¡Gracias profe! El equipo agradeció un montón el gesto, el fin de semana vamos a volar en la cancha.',
          },
        },
        {
          id: 'dayoff-light',
          label: 'Sesión táctica liviana de 30 minutos',
          tone: 'firm',
          effectHint: '+4 Energía · +2 Moral · +2 Directiva',
          previewText:
            'Hagamos solo 30 minutos de pelota parada y elongación para no perder automatismos sin fundirlos.',
          effects: {
            squadFitnessDelta: 4,
            squadMoraleDelta: 2,
            boardDelta: 2,
            responseText:
              'Súper equilibrado, profe. Repasamos las jugadas clave y todos alcanzaron a descansar bien.',
          },
        },
        {
          id: 'dayoff-keep',
          label: 'Mantener entrenamiento normal',
          tone: 'angry',
          effectHint: '+3 Directiva · -5 Energía · -3 Moral',
          previewText:
            'No podemos regalar sesiones a esta altura del torneo. Entrenamos normal y demostramos el compromiso.',
          effects: {
            boardDelta: 3,
            squadFitnessDelta: -5,
            squadMoraleDelta: -3,
            responseText:
              'De acuerdo profe, nos presentamos todos igual, aunque varios andan con las piernas pesadas.',
          },
        },
      ],
    };
  } else if (chosenKey === 'BOARD_VIDEO_ANALYSIS') {
    thread = {
      id: `thr-evt-video-${dateISO}`,
      senderRole: 'DIRECTIVA',
      senderName: 'Directiva del Club',
      subject: 'Oportunidad: equipo de videoanálisis e implementos',
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-video-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Hola profe: un estudiante de Periodismo nos ofreció grabar nuestros partidos con cámara elevada y editar cortes tácticos de los rivales por $35.000, además de renovar conos y petos. ¿Aprobamos la inversión?`,
        },
      ],
      replyOptions: [
        {
          id: 'video-approve',
          label: 'Aprobar inversión en análisis táctico',
          tone: 'friendly',
          effectHint: '-$35.000 · +6 Directiva · +5 Moral · +2 Reputación',
          previewText:
            'Aprobado de inmediato. Profesionalizar la preparación nos dará una ventaja real sobre el resto de carreras.',
          effects: {
            budgetDelta: -35_000,
            boardDelta: 6,
            squadMoraleDelta: 5,
            reputationDelta: 2,
            responseText:
              '¡Excelente visión, profe! Ya coordinamos las grabaciones y el plantel quedó entusiasmado con el salto de calidad.',
            publishNews: {
              type: 'NOTICIA',
              title: `${userClub.sigla} incorpora videoanálisis táctico en el Intercarreras`,
              body: `El cuerpo técnico de ${userClub.nombre} sumó herramientas de análisis audiovisual para estudiar rivales y perfeccionar su juego colectivo en la UFRO.`,
              tag: 'GESTIÓN',
              statHighlight: `PROYECTO PROFESIONAL · ${userClub.sigla}`,
            },
          },
        },
        {
          id: 'video-defer',
          label: 'Cuidar caja para fichajes y salarios',
          tone: 'firm',
          effectHint: '+2 Directiva · Sin gasto',
          previewText:
            'Es una gran idea, pero hoy prefiero resguardar el presupuesto para refuerzos y renovaciones clave.',
          effects: {
            boardDelta: 2,
            responseText:
              'Responsable decisión financiera, profe. Dejamos el presupuesto intacto para el mercado.',
          },
        },
      ],
    };
  } else if (chosenKey === 'BOARD_MATCH_BONUS') {
    const rivalClub = upcomingMatch
      ? state.clubs.find(
          (c) =>
            c.id ===
            (upcomingMatch.homeClubId === userClub.id
              ? upcomingMatch.awayClubId
              : upcomingMatch.homeClubId)
        )
      : null;
    thread = {
      id: `thr-evt-bonus-${dateISO}`,
      senderRole: 'DIRECTIVA',
      senderName: 'Tesorería · Directiva',
      subject: `Incentivo especial ante ${rivalClub?.sigla ?? 'el próximo desafío'}`,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-bonus-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Profe, se viene un partido clave contra ${rivalClub?.nombre ?? 'un rival directo'}. Desde la directiva podemos destinar $30.000 de caja para un incentivo de camarín (hidratación, indumentaria y premio grupal). ¿Lo activamos?`,
        },
      ],
      replyOptions: [
        {
          id: 'bonus-activate',
          label: 'Activar incentivo para el plantel',
          tone: 'friendly',
          effectHint: '-$30.000 · +10 Moral grupal · +5 Hinchada',
          previewText:
            'Activémoslo hoy mismo. Quiero que el plantel sienta que todo el club respalda este partido decisivo.',
          effects: {
            budgetDelta: -30_000,
            squadMoraleDelta: 10,
            fanDelta: 5,
            responseText:
              '¡Listo profe! Apenas se supo en el camarín, el ánimo se fue a las nubes. Vamos con todo.',
          },
        },
        {
          id: 'bonus-hold',
          label: 'Mantener austeridad y apelar al orgullo',
          tone: 'firm',
          effectHint: '+4 Directiva · +2 Moral grupal',
          previewText:
            'Este partido se juega por la camiseta y el orgullo de la carrera, no hace falta gastar caja extra.',
          effects: {
            boardDelta: 4,
            squadMoraleDelta: 2,
            responseText:
              'Nos gusta esa mentalidad y el cuidado de las finanzas. El plantel está enfocado en ganar por la camiseta.',
          },
        },
      ],
    };
  } else if (chosenKey === 'BOARD_SOLIDARITY_CLINIC') {
    thread = {
      id: `thr-evt-clinic-${dateISO}`,
      senderRole: 'DIRECTIVA',
      senderName: 'Vinculación · Centro de Estudiantes',
      subject: 'Invitación a Clínica Deportiva Solidaria en la UFRO',
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-clinic-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Profe, nos invitaron a liderar una clínica deportiva gratuita con estudiantes de liceos de Temuco en las canchas del Campus Andrés Bello. Nos daría tremenda visibilidad en la universidad.`,
        },
      ],
      replyOptions: [
        {
          id: 'clinic-full',
          label: 'Participar con todo el plantel',
          tone: 'friendly',
          effectHint: '+8 Hinchada · +4 Reputación · -4 Energía',
          previewText:
            'Ahí estaremos con todo el equipo. El deporte universitario también es comunidad y ejemplo en Temuco.',
          effects: {
            fanDelta: 8,
            reputationDelta: 4,
            boardDelta: 4,
            squadFitnessDelta: -4,
            responseText:
              '¡Qué jornada inolvidable, profe! Decenas de estudiantes se sacaron fotos con el equipo y en redes nos llenaron de elogios.',
            publishNews: {
              type: 'INSTAGRAM',
              title: `${userClub.nombre} brilla en clínica deportiva solidaria del Campus Andrés Bello`,
              body: `El plantel dirigido por ${state.manager.name} compartió entrenamiento y valores deportivos con jóvenes de Temuco, ganándose el aplauso de toda la comunidad UFRO.`,
              tag: 'COMUNIDAD UFRO',
              statHighlight: `ORGULLO UNIVERSITARIO · ${userClub.sigla}`,
            },
          },
        },
        {
          id: 'clinic-small',
          label: 'Enviar al cuerpo técnico y 3 referentes',
          tone: 'firm',
          effectHint: '+4 Hinchada · +2 Reputación · Sin desgaste',
          previewText:
            'Participaremos con una delegación de referentes para representar al club sin sobrecargar al resto.',
          effects: {
            fanDelta: 4,
            reputationDelta: 2,
            boardDelta: 2,
            responseText:
              'Súper bien resuelto, profe. Cumplimos con la comunidad y mantuvimos fresco al grueso del plantel.',
          },
        },
        {
          id: 'clinic-decline',
          label: 'Declinar por foco competitivo',
          tone: 'angry',
          effectHint: '+3 Energía · -3 Hinchada · -2 Directiva',
          previewText:
            'Agradecemos la invitación, pero esta semana necesitamos cada hora para preparar nuestro campeonato.',
          effects: {
            squadFitnessDelta: 3,
            fanDelta: -3,
            boardDelta: -2,
            responseText:
              'Una lástima no poder sumarnos, profe. Quedará para una próxima oportunidad.',
          },
        },
      ],
    };
  } else if (chosenKey === 'MEDICAL_FAST_TRACK' && injuredPlayer) {
    thread = {
      id: `thr-evt-medfast-${injuredPlayer.id}-${dateISO}`,
      senderRole: 'MEDICO',
      senderName: 'Cuerpo Médico · Kinesiología UFRO',
      subject: `Plan de recuperación intensiva para ${injuredPlayer.name}`,
      relatedPlayerId: injuredPlayer.id,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-medfast-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Profe, a ${injuredPlayer.name} todavía le quedan ${injuredPlayer.injuredDaysRemaining} días de baja. Podemos aplicar un protocolo acelerado de fisioterapia y crioterapia en la clínica UFRO por $25.000 para recortar 4 días de recuperación. ¿Cómo procedemos?`,
        },
      ],
      replyOptions: [
        {
          id: 'med-fast',
          label: 'Aprobar protocolo acelerado de Kinesiología',
          tone: 'friendly',
          effectHint: '-$25.000 · -4 días de baja · +10 Energía jugador',
          previewText:
            `Invertimos los $25.000 sin dudar. Necesitamos a ${injuredPlayer.name} de vuelta en cancha lo antes posible.`,
          effects: {
            budgetDelta: -25_000,
            playerInjuredDaysDelta: -4,
            playerFitnessDelta: 10,
            playerMoraleDelta: 8,
            responseText:
              `Excelente respuesta al tratamiento, profe. ${injuredPlayer.name} redujo 4 días su plazo de baja y ya realiza trote regenerativo.`,
          },
        },
        {
          id: 'med-safe',
          label: 'Seguir recuperación natural sin apurar',
          tone: 'firm',
          effectHint: 'Sin gasto · +4 Moral jugador · +2 Directiva',
          previewText:
            'Prioricemos su salud a largo plazo y cuidemos la caja. Que cumpla sus plazos normales sin presión.',
          effects: {
            playerMoraleDelta: 4,
            boardDelta: 2,
            responseText:
              'Criterio médico impecable, profe. Seguimos el plan conservador para evitar cualquier recaída.',
          },
        },
      ],
    };
  } else if (chosenKey === 'MEDICAL_FATIGUE_ALERT') {
    thread = {
      id: `thr-evt-fatigue-${dateISO}`,
      senderRole: 'MEDICO',
      senderName: 'Cuerpo Médico · Kinesiología UFRO',
      subject: `Alerta física: desgaste acumulado (${avgFitness}% energía media)`,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-fatigue-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Profe, los controles muestran que la energía promedio del plantel cayó a ${avgFitness}%. Si no bajamos la carga muscular esta semana corremos riesgo de lesiones en partidos seguidos.`,
        },
      ],
      replyOptions: [
        {
          id: 'fat-kine',
          label: 'Contratar jornada de descarga y masoterapia',
          tone: 'friendly',
          effectHint: '-$20.000 · +11 Energía grupal · +4 Moral',
          previewText:
            'Cuidemos al plantel primero. Contratemos la sesión completa de descarga muscular con Kinesiología.',
          effects: {
            budgetDelta: -20_000,
            squadFitnessDelta: 11,
            squadMoraleDelta: 4,
            responseText:
              'Gran decisión preventiva, profe. Todo el grupo recuperó piernas frescas y bajó el riesgo de sobrecargas.',
          },
        },
        {
          id: 'fat-stretch',
          label: 'Reemplazar físico por elongación y video ($0)',
          tone: 'firm',
          effectHint: '+6 Energía grupal · Sin gasto',
          previewText:
            'Ajustemos las prácticas a trabajo regenerativo y pizarra para recuperar energía sin gastar caja.',
          effects: {
            squadFitnessDelta: 6,
            boardDelta: 1,
            responseText:
              'Perfecto profe, con dos días de carga baja los indicadores físicos ya empezaron a repuntar.',
          },
        },
        {
          id: 'fat-push',
          label: 'Mantener intensidad alta pese al desgaste',
          tone: 'angry',
          effectHint: '+2 Directiva · -4 Energía grupal',
          previewText:
            'El ritmo del torneo no perdona. Necesito que aguanten la exigencia física.',
          effects: {
            boardDelta: 2,
            squadFitnessDelta: -4,
            squadMoraleDelta: -2,
            responseText:
              'Dejamos constancia de la recomendación médica, profe. Estaremos atentos a cualquier molestia.',
          },
        },
      ],
    };
  } else if (chosenKey === 'BARRA_BANDERAZO') {
    thread = {
      id: `thr-evt-banderazo-${dateISO}`,
      senderRole: 'BARRA',
      senderName: `Jefe de ${userClub.fanClubName}`,
      subject: `¡Banderazo en ${userClub.stadiumName}!`,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-band-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Profe, desde ${userClub.fanClubName} queremos armar un recibimiento histórico con lienzos, bombos y papel picado para el próximo duelo. ¿El club nos puede apoyar con $20.000 para materiales?`,
        },
      ],
      replyOptions: [
        {
          id: 'band-fund',
          label: 'Apoyar el banderazo oficial de la barra',
          tone: 'friendly',
          effectHint: '-$20.000 · +10 Hinchada · +6 Moral grupal',
          previewText:
            `¡Con todo ${userClub.fanClubName}! El club aporta los $20.000 para que la galería sea una fiesta.`,
          effects: {
            budgetDelta: -20_000,
            fanDelta: 10,
            squadMoraleDelta: 6,
            responseText: `¡AGUANTE PROFE! ${userClub.fanChant} La galería va a explotar desde el minuto 1.`,
            publishNews: {
              type: 'INSTAGRAM',
              title: `¡FIESTA EN EL CAMPUS! ${userClub.fanClubName} prepara banderazo para ${userClub.sigla}`,
              body: `La hinchada oficial de ${userClub.nombre} anunció un recibimiento masivo en ${userClub.stadiumName} con el respaldo del cuerpo técnico.`,
              tag: 'TRIBUNA',
              statHighlight: `${userClub.fanClubName.toUpperCase()} · GALERÍA LLENA`,
            },
          },
        },
        {
          id: 'band-shoutout',
          label: 'Difundir convocatoria en redes sin gasto',
          tone: 'firm',
          effectHint: '+5 Hinchada · +2 Moral · Sin gasto',
          previewText:
            'Hoy cuidamos cada peso para refuerzos, pero el plantel graba un video invitando a toda la carrera al banderazo.',
          effects: {
            fanDelta: 5,
            squadMoraleDelta: 2,
            responseText:
              '¡Súper buena onda, profe! Con el video de los jugadores igual se llena la galería.',
          },
        },
        {
          id: 'band-quiet',
          label: 'Pedir calma y foco solo en la cancha',
          tone: 'angry',
          effectHint: '+3 Directiva · -5 Hinchada',
          previewText:
            'Prefiero evitar distracciones antes del partido. Demostremos todo en el marcador.',
          effects: {
            boardDelta: 3,
            fanDelta: -5,
            responseText:
              'Fome la respuesta profe, pero igual vamos a estar alentando desde el tablón.',
          },
        },
      ],
    };
  } else if (chosenKey === 'REFEREE_CONTROVERSY') {
    thread = {
      id: `thr-evt-ref-${dateISO}`,
      senderRole: 'ARBITROS',
      senderName: 'Comisión de Arbitraje UFRO',
      subject: 'Informe arbitral por reclamos desde la banca',
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-ref-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Estimado DT ${state.manager.name}: recibimos un informe por airados reclamos de tu banca en el último encuentro. Antes de resolver, te damos derecho a descargo formal.`,
        },
      ],
      replyOptions: [
        {
          id: 'ref-apologize',
          label: 'Ofrecer disculpas deportivas y cerrar el tema',
          tone: 'friendly',
          effectHint: '+4 Directiva · +2 Reputación · Sin multa',
          previewText:
            'Reconocemos que las pulsaciones estuvieron altas. Ofrecemos disculpas al cuerpo arbitral y reafirmamos el juego limpio.',
          effects: {
            boardDelta: 4,
            reputationDelta: 2,
            responseText:
              'Valoramos tu altura deportiva, profe. El expediente queda archivado sin sanción económica.',
          },
        },
        {
          id: 'ref-defend',
          label: 'Defender a tus jugadores y pedir revisión',
          tone: 'firm',
          effectHint: '-$15.000 multa · +7 Moral grupal · +4 Hinchada',
          previewText:
            'Respeto el arbitraje, pero hubo cobros evidentes que perjudicaron a mis jugadores y tenía que defenderlos.',
          effects: {
            budgetDelta: -15_000,
            squadMoraleDelta: 7,
            fanDelta: 4,
            responseText:
              'La Comisión aplicó una multa administrativa de $15.000 por el reclamo, aunque tu plantel y la hinchada celebraron que dieras la cara por ellos.',
          },
        },
        {
          id: 'ref-blast',
          label: 'Publicar reclamo duro en redes del torneo',
          tone: 'angry',
          effectHint: '-$25.000 multa · +9 Moral · +6 Hinchada · -5 Directiva',
          previewText:
            'No nos vamos a callar cuando nos perjudican en cancha. Que todo el campus vea las jugadas.',
          effects: {
            budgetDelta: -25_000,
            squadMoraleDelta: 9,
            fanDelta: 6,
            boardDelta: -5,
            responseText:
              'El reclamo encendió las redes del Intercarreras y generó una multa de $25.000, pero el camarín quedó más unido que nunca detrás tuyo.',
            publishNews: {
              type: 'COMENTARIO',
              title: `Polémica arbitral: DT de ${userClub.sigla} alza la voz tras el último encuentro`,
              body: `${state.manager.name} salió con todo en defensa de ${userClub.nombre} frente a la Comisión de Arbitraje. La tribuna debatió el tema todo el día en el campus.`,
              tag: 'POLÉMICA',
              statHighlight: `TENSIÓN EN EL TORNEO · ${userClub.sigla}`,
            },
          },
        },
      ],
    };
  } else if (chosenKey === 'COORD_TEMUCO_RAIN') {
    thread = {
      id: `thr-evt-rain-${dateISO}`,
      senderRole: 'COORDINACION',
      senderName: 'Coordinación de Deportes UFRO',
      subject: 'Frente de lluvia en Temuco: alternativa de gimnasio techado',
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-rain-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Hola profe: se pronostican lluvias intensas en Temuco durante los próximos días. Liberamos un bloque en gimnasio techado con aporte de $15.000, o pueden mantener su práctica en la cancha sintética bajo lluvia.`,
        },
      ],
      replyOptions: [
        {
          id: 'rain-indoor',
          label: 'Reservar bloque en gimnasio techado',
          tone: 'friendly',
          effectHint: '-$15.000 · +6 Energía grupal · +4 Moral',
          previewText:
            'Tomamos el gimnasio techado para cuidar al plantel de resfríos y trabajar precisión con balón.',
          effects: {
            budgetDelta: -15_000,
            squadFitnessDelta: 6,
            squadMoraleDelta: 4,
            responseText:
              'Bloque reservado, profe. Entrenaron seco, intenso y sin perder físico por el temporal.',
          },
        },
        {
          id: 'rain-grit',
          label: 'Entrenar bajo la lluvia sureña (templar carácter)',
          tone: 'firm',
          effectHint: '+6 Moral grupal · +3 Hinchada · -5 Energía',
          previewText:
            'En Temuco se juega con lluvia. Entrenamos en la sintética para acostumbrarnos a la cancha rápida.',
          effects: {
            squadMoraleDelta: 6,
            fanDelta: 3,
            squadFitnessDelta: -5,
            responseText:
              '¡Pura garra araucana! El plantel terminó empapado pero con el espíritu a tope.',
          },
        },
        {
          id: 'rain-rest',
          label: 'Suspender práctica y hacer sesión táctica online',
          tone: 'keep',
          effectHint: '+8 Energía grupal · -2 Directiva',
          previewText:
            'Evitemos resfríos y hagamos videollamada táctica desde casa para revisar movimientos.',
          effects: {
            squadFitnessDelta: 8,
            boardDelta: -2,
            responseText:
              'Recibido profe, liberamos la cancha y tu plantel ganó valioso descanso físico.',
          },
        },
      ],
    };
  } else if (chosenKey === 'PLAYER_MENTORSHIP' && youngProspect && captain) {
    thread = {
      id: `thr-evt-mentor-${youngProspect.id}-${dateISO}`,
      senderRole: 'JUGADOR',
      senderName: `${youngProspect.name} (${youngProspect.position})`,
      subject: `¿Puedo entrenar extra con ${captain.name.split(' ')[0]}?`,
      relatedPlayerId: youngProspect.id,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-evt-mentor-${dateISO}`,
          sender: 'THEM',
          dateISO,
          text: `Profe, quiero dar un salto esta temporada y ganarme un lugar fijo. Le pregunté a ${captain.name} si podemos quedarnos 30 minutos extra después de entrenar para pulir detalles técnicos. ¿Nos da el visto bueno?`,
        },
      ],
      replyOptions: [
        {
          id: 'mentor-approve',
          label: 'Aprobar mentoría directa con el capitán',
          tone: 'friendly',
          effectHint: `+1 OVR ${youngProspect.name.split(' ')[0]} · +8 Moral · +5 Moral capitán`,
          previewText:
            `¡Esa es la ambición que busco! Trabaja de cerca con ${captain.name.split(' ')[0]} y absorbe toda su experiencia.`,
          effects: {
            playerOvrDelta: 1,
            playerMoraleDelta: 8,
            playerFitnessDelta: -4,
            secondaryPlayerId: captain.id,
            secondaryPlayerMoraleDelta: 5,
            reputationDelta: 1,
            responseText:
              `¡Buenísimo profe! En pocas sesiones ya noté el cambio en mi toma de decisiones. Gracias por confiar en los más jóvenes.`,
          },
        },
        {
          id: 'mentor-balanced',
          label: 'Priorizar descanso y proceso gradual',
          tone: 'firm',
          effectHint: '+6 Energía jugador · +3 Moral jugador',
          previewText:
            'Me encanta tu actitud, pero no te sobreexijas. Sigue el plan grupal y tu oportunidad llegará fresca.',
          effects: {
            playerFitnessDelta: 6,
            playerMoraleDelta: 3,
            responseText:
              'Entendido profe, voy paso a paso para llegar al 100% cuando me toque entrar.',
          },
        },
      ],
    };
  }

  if (!thread) return state;

  const nextRecent = [...(meta.recentEventKeys ?? []), chosenKey].slice(-8);
  return {
    ...state,
    threads: [thread, ...state.threads].slice(0, 45),
    interactionsMeta: {
      ...meta,
      lastDilemmaISO: dateISO,
      recentEventKeys: nextRecent,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. PROACTIVE DT ACTIONS (TEAM MEETING, KINESIOLOGY, PRE-MATCH PRESS)
// ---------------------------------------------------------------------------

export function applyTeamMeeting(
  state: DtCareerState,
  tone: TeamMeetingTone
): { state: DtCareerState; captainReply?: string; summary?: string; error?: string } {
  const remaining = getTeamMeetingCooldownRemaining(state);
  if (remaining > 0) {
    return {
      state,
      error: `El camarín ya tuvo una reunión hace poco. Disponible en ${remaining} día(s).`,
    };
  }
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return { state, error: 'Club no encontrado.' };

  const userSquad = state.players.filter((p) => p.teamId === userClub.id);
  const captain = getSquadCaptain(state, userSquad);
  const avgMorale =
    userSquad.length > 0
      ? userSquad.reduce((a, p) => a + p.morale, 0) / userSquad.length
      : 70;

  let moraleDelta = 0;
  let fitnessDelta = 0;
  let boardDelta = 0;
  let fanDelta = 0;
  let captainReply = '';
  let summary = '';

  if (tone === 'motivate') {
    moraleDelta = avgMorale < 65 ? 8 : 5;
    fanDelta = 2;
    captainReply = `¡Vamos con todo, profe! El grupo necesitaba escuchar esa confianza, vamos a dejar la vida por ${userClub.sigla}.`;
    summary = `+${moraleDelta} Moral del plantel · +2 Hinchada`;
  } else if (tone === 'demand') {
    if (avgMorale < 50) {
      moraleDelta = -2;
      boardDelta = 5;
      captainReply =
        'El grupo está golpeado y sintió algo dura la exigencia, profe, pero asumimos la responsabilidad de revertir esto.';
      summary = `+5 Directiva · -2 Moral (camarín tenso)`;
    } else {
      moraleDelta = 4;
      boardDelta = 4;
      captainReply =
        'Mensaje fuerte y claro, profe. Nadie se relaja esta semana, el estándar en este club es competir arriba.';
      summary = `+4 Moral · +4 Directiva`;
    }
  } else {
    moraleDelta = 5;
    fitnessDelta = 4;
    captainReply =
      'Se agradece bajar un cambio y reírnos un rato entre entrenamientos, profe. El grupo soltó tensiones y se siente liviano.';
    summary = `+5 Moral · +4 Energía grupal`;
  }

  const nextPlayers = state.players.map((p) =>
    p.teamId === userClub.id
      ? {
          ...p,
          morale: Math.max(15, Math.min(99, p.morale + moraleDelta)),
          fitness: Math.max(40, Math.min(100, p.fitness + fitnessDelta)),
        }
      : p
  );

  const nextClubs = state.clubs.map((c) =>
    c.id === userClub.id
      ? {
          ...c,
          boardSatisfaction: Math.max(5, Math.min(100, c.boardSatisfaction + boardDelta)),
          fanSatisfaction: Math.max(5, Math.min(100, c.fanSatisfaction + fanDelta)),
        }
      : c
  );

  const thread: DtChatThread = {
    id: `thr-meeting-${state.currentDateISO}-${tone}`,
    senderRole: 'CAPITAN',
    senderName: captain ? `${captain.name} (Capitán)` : 'Camarín del Plantel',
    subject:
      tone === 'motivate'
        ? 'Reunión de camarín: mensaje motivador'
        : tone === 'demand'
          ? 'Reunión de camarín: exigencia al plantel'
          : 'Reunión de camarín: distensión grupal',
    relatedPlayerId: captain?.id,
    unread: false,
    resolved: true,
    messages: [
      {
        id: `m-meet-dt-${Date.now()}`,
        sender: 'DT',
        dateISO: state.currentDateISO,
        text:
          tone === 'motivate'
            ? 'Confío plenamente en la calidad de este plantel. Juguemos con personalidad y demostremos lo que somos en la UFRO.'
            : tone === 'demand'
              ? 'Tenemos que subir el nivel de concentración en cada pelota. No nos conformemos con menos que nuestro máximo.'
              : 'Sé que la semana universitaria estuvo pesada. Disfrutemos el juego, apoyémonos adentro y todo va a fluir.',
      },
      {
        id: `m-meet-cap-${Date.now() + 1}`,
        sender: 'THEM',
        dateISO: state.currentDateISO,
        text: captainReply,
      },
    ],
  };

  return {
    captainReply,
    summary,
    state: {
      ...state,
      players: nextPlayers,
      clubs: nextClubs,
      threads: [thread, ...state.threads].slice(0, 45),
      interactionsMeta: {
        ...(state.interactionsMeta ?? {}),
        lastTeamMeetingISO: state.currentDateISO,
      },
    },
  };
}

export function applyRecoverySession(
  state: DtCareerState
): { state: DtCareerState; summary?: string; error?: string } {
  const remaining = getRecoverySessionCooldownRemaining(state);
  if (remaining > 0) {
    return {
      state,
      error: `Kinesiología UFRO ya atendió al plantel hace poco. Disponible en ${remaining} día(s).`,
    };
  }
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return { state, error: 'Club no encontrado.' };
  if (userClub.budget < RECOVERY_SESSION_COST_CLP) {
    return {
      state,
      error: `Necesitas ${formatClp(RECOVERY_SESSION_COST_CLP)} para la sesión de recuperación (disponible: ${formatClp(userClub.budget)}).`,
    };
  }

  let healedCount = 0;
  const nextPlayers = state.players.map((p) => {
    if (p.teamId !== userClub.id) return p;
    const nextInj = p.injuredDaysRemaining > 0 ? Math.max(0, p.injuredDaysRemaining - 1) : 0;
    if (p.injuredDaysRemaining > 0) healedCount += 1;
    return {
      ...p,
      fitness: Math.min(100, p.fitness + 10),
      morale: Math.min(99, p.morale + 2),
      injuredDaysRemaining: nextInj,
    };
  });

  const nextClubs = state.clubs.map((c) =>
    c.id === userClub.id
      ? {
          ...c,
          budget: Math.max(0, c.budget - RECOVERY_SESSION_COST_CLP),
        }
      : c
  );

  return {
    summary: `+10 Energía al plantel · +2 Moral${healedCount > 0 ? ` · -1 día de baja a ${healedCount} lesionado(s)` : ''}`,
    state: {
      ...state,
      players: nextPlayers,
      clubs: nextClubs,
      interactionsMeta: {
        ...(state.interactionsMeta ?? {}),
        lastRecoverySessionISO: state.currentDateISO,
      },
    },
  };
}

export function applyPreMatchPress(
  state: DtCareerState,
  matchId: string,
  stance: PreMatchPressStance
): { state: DtCareerState; summary?: string; error?: string } {
  if (hasCompletedPreMatchPress(state, matchId)) {
    return { state, error: 'Ya diste declaraciones previas para este partido.' };
  }
  const match = state.matches.find((m) => m.id === matchId && !m.played && m.isUserMatch);
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!match || !userClub) return { state, error: 'Partido no disponible.' };

  const rivalId = match.homeClubId === userClub.id ? match.awayClubId : match.homeClubId;
  const rivalClub = state.clubs.find((c) => c.id === rivalId);
  const fanHandle = slugifyHandle(userClub.fanClubName, userClub.sigla);

  let moraleDelta = 0;
  let fanDelta = 0;
  let boardDelta = 0;
  let repDelta = 0;
  let title = '';
  let body = '';
  let fanComment = '';
  let summary = '';

  if (stance === 'heat') {
    moraleDelta = 5;
    fanDelta = 6;
    repDelta = 1;
    title = `¡Calienta la previa! DT de ${userClub.sigla} avisa a ${rivalClub?.sigla ?? 'su rival'}`;
    body = `"Venimos a imponer nuestro juego desde el primer minuto. Respetamos a ${rivalClub?.nombre ?? 'el rival'}, pero en la cancha mandamos nosotros", lanzó ${state.manager.name} en la previa de ${match.roundLabel}.`;
    fanComment = `¡ASÍ SE HABLA PROFE! ${userClub.fanChant} 🔥`;
    summary = '+5 Moral del plantel · +6 Hinchada · +1 Reputación';
  } else if (stance === 'respect') {
    boardDelta = 4;
    repDelta = 2;
    moraleDelta = 2;
    title = `${state.manager.name} elogia a ${rivalClub?.sigla ?? 'su rival'} en la previa de ${match.roundLabel}`;
    body = `"${rivalClub?.nombre ?? 'El rival'} tiene un gran plantel y será un examen exigente. Tendremos que jugar un partido inteligente y disciplinado", declaró el DT de ${userClub.nombre}.`;
    fanComment = `Perfil bajo y cabeza fría, así se ganan estos partidos clave 👏`;
    summary = '+4 Directiva · +2 Reputación · +2 Moral';
  } else {
    moraleDelta = 4;
    boardDelta = 3;
    fanDelta = 2;
    title = `Foco total en ${userClub.sigla}: "Solo dependemos de nuestro trabajo"`;
    body = `Sin entrar en polémicas antes de enfrentar a ${rivalClub?.nombre ?? 'su rival'}, ${state.manager.name} remarcó la preparación táctica y la unión del camarín de ${userClub.nombre}.`;
    fanComment = `Vamos ${userClub.sigla}, confianza total en el trabajo de la semana 💪`;
    summary = '+4 Moral · +3 Directiva · +2 Hinchada';
  }

  const rivalDt = rivalClub ? getRivalDtProfile(rivalClub) : null;
  const rivalComments = [
    {
      handle: fanHandle,
      text: fanComment,
      likes: 26,
    },
  ];
  let heatDelta = 0;
  let extraRivalPost: DtNewsPost | null = null;

  if (rivalClub && rivalDt) {
    if (stance === 'heat') {
      heatDelta = 20;
      rivalComments.push({
        handle: rivalDt.handle,
        text: `Que hable todo lo que quiera ${state.manager.name}. En la cancha ${rivalClub.sigla} responde jugando 🔥`,
        likes: 31,
      });
      extraRivalPost = {
        id: `news-rival-reply-${match.id}`,
        type: 'NOTICIA',
        handle: '@notintercarreras',
        authorLabel: `Réplica DT Rival · ${rivalClub.sigla}`,
        title: `${rivalDt.name} (${rivalClub.sigla}) le contesta a ${state.manager.name}: "Veremos quién manda en cancha"`,
        body: `El entrenador de ${rivalClub.nombre} no tardó en responder los dichos de ${userClub.nombre} antes de ${match.roundLabel}: "Las palabras no ganan partidos en el Campus Andrés Bello. Que se preparen".`,
        dateISO: state.currentDateISO,
        likes: 158,
        commentsCount: 34,
        tag: 'RIVALIDAD DT',
        rivalClubId: rivalClub.id,
        rivalDtName: rivalDt.name,
        visualMeta: {
          clubSigla: rivalClub.sigla,
          clubEscudo: rivalClub.escudo,
          clubColor: rivalClub.primaryColor,
          rivalSigla: userClub.sigla,
          rivalEscudo: userClub.escudo,
          statHighlight: `DUELO DE DTs · ${rivalClub.sigla} vs ${userClub.sigla}`,
        },
        comments: [
          {
            handle: slugifyHandle(rivalClub.fanClubName, rivalClub.sigla),
            text: `¡Con todo profe ${rivalDt.shortName}! A callar bocas este partido 🏟️`,
            likes: 22,
          },
        ],
      };
    } else if (stance === 'respect') {
      heatDelta = -5;
      rivalComments.push({
        handle: rivalDt.handle,
        text: `Se agradece el respeto, colega. ${userClub.nombre} también tiene un gran grupo, será un partidazo 👏`,
        likes: 19,
      });
    } else {
      heatDelta = 6;
      rivalComments.push({
        handle: rivalDt.handle,
        text: `Nosotros también hicimos la tarea táctica. Nos vemos en el pitazo inicial 👀`,
        likes: 15,
      });
    }
  }

  const pressPost: DtNewsPost = {
    id: `news-prepress-${match.id}`,
    type: 'NOTICIA',
    handle: '@notintercarreras',
    authorLabel: 'Previa Oficial · @notintercarreras',
    title,
    body,
    dateISO: state.currentDateISO,
    likes: 132,
    commentsCount: 21 + rivalComments.length,
    tag: 'PREVIA DT',
    rivalClubId: rivalClub?.id,
    rivalDtName: rivalDt?.name,
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      rivalSigla: rivalClub?.sigla,
      rivalEscudo: rivalClub?.escudo,
      statHighlight: `PREVIA ${match.roundLabel.toUpperCase()}`,
    },
    comments: rivalComments,
  };

  const prevHeatMap = state.interactionsMeta?.rivalHeatByClubId ?? {};
  const nextHeatMap =
    rivalClub && heatDelta !== 0
      ? {
          ...prevHeatMap,
          [rivalClub.id]: Math.max(0, Math.min(100, (prevHeatMap[rivalClub.id] ?? 0) + heatDelta)),
        }
      : prevHeatMap;

  const addedPosts = extraRivalPost ? [extraRivalPost, pressPost] : [pressPost];

  return {
    summary: extraRivalPost ? `${summary} · ¡DT rival respondió en redes!` : summary,
    state: {
      ...state,
      manager: {
        ...state.manager,
        reputation: Math.max(10, Math.min(100, state.manager.reputation + repDelta)),
      },
      clubs: state.clubs.map((c) =>
        c.id === userClub.id
          ? {
              ...c,
              boardSatisfaction: Math.max(5, Math.min(100, c.boardSatisfaction + boardDelta)),
              fanSatisfaction: Math.max(5, Math.min(100, c.fanSatisfaction + fanDelta)),
            }
          : c
      ),
      players: state.players.map((p) =>
        p.teamId === userClub.id
          ? { ...p, morale: Math.max(15, Math.min(99, p.morale + moraleDelta)) }
          : p
      ),
      newsFeed: [...addedPosts, ...state.newsFeed].slice(0, 42),
      interactionsMeta: {
        ...(state.interactionsMeta ?? {}),
        preMatchPressMatchIds: [
          ...(state.interactionsMeta?.preMatchPressMatchIds ?? []),
          match.id,
        ].slice(-30),
        rivalHeatByClubId: nextHeatMap,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// 3. 1-ON-1 PLAYER TALKS (FROM SQUAD TAB)
// ---------------------------------------------------------------------------

export function applyPlayerOneOnOneTalk(
  state: DtCareerState,
  playerId: string,
  topic: PlayerTalkTopic
): {
  state: DtCareerState;
  dtText?: string;
  playerReply?: string;
  effectLabel?: string;
  error?: string;
} {
  const remaining = getPlayerTalkCooldownRemaining(state, playerId);
  if (remaining > 0) {
    return {
      state,
      error: `Ya conversaste en privado con este jugador hace poco. Podrás hablar de nuevo en ${remaining} día(s).`,
    };
  }
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const player = state.players.find((p) => p.id === playerId && p.teamId === state.userClubId);
  if (!userClub || !player) {
    return { state, error: 'Jugador no encontrado en tu plantel.' };
  }

  const form = getPlayerFormInfo(player);
  const isStarter = userClub.tactics.starterIds.includes(player.id);
  let moraleDelta = 0;
  let fitnessDelta = 0;
  let clearWantToLeave = false;
  let dtText = '';
  let playerReply = '';

  if (topic === 'praise') {
    dtText =
      'Quería felicitarte por el nivel y la actitud que vienes mostrando. Estás siendo clave para el grupo.';
    if (form.state === 'EN_RACHA' || player.morale >= 60) {
      moraleDelta = 10;
      playerReply =
        '¡Muchas gracias, profe! Se valora un montón que reconozcas el esfuerzo. Voy a seguir con todo.';
    } else if (form.state === 'BAJO') {
      moraleDelta = 4;
      playerReply =
        'Sé que puedo dar todavía más que mis últimos partidos, profe, pero agradezco tu buena onda y respaldo.';
    } else {
      moraleDelta = 7;
      playerReply =
        'Gracias profe, me motiva caleta escuchar eso. A seguir metiéndole fuerte en la cancha.';
    }
  } else if (topic === 'support') {
    dtText =
      player.injuredDaysRemaining > 0
        ? 'Tranquilo con tu recuperación, no te apresures. Aquí te esperamos porque eres muy importante para el plantel.'
        : !isStarter
          ? 'Sé que quieres más minutos y valoro tu paciencia. Sigue trabajando así porque te tengo muy considerado.'
          : 'Aunque haya días difíciles en la U o en la cancha, tienes mi respaldo total como técnico.';
    moraleDelta = player.morale < 60 || player.injuredDaysRemaining > 0 ? 12 : 7;
    fitnessDelta = player.injuredDaysRemaining > 0 ? 5 : 2;
    clearWantToLeave = true;
    playerReply =
      player.injuredDaysRemaining > 0
        ? 'Gracias profe, me saca un peso de encima. Voy a meterle con todo a la kine para volver al 100%.'
        : 'Me deja súper tranquilo conversar esto directo contigo, profe. Cuenta conmigo para lo que necesite el equipo.';
  } else if (topic === 'demand') {
    dtText =
      'Sé el potencial que tienes y por eso te voy a exigir más. Quiero verte marcar la diferencia en entrenamientos y partidos.';
    if (player.morale >= 58 || player.age <= 21) {
      moraleDelta = 6;
      fitnessDelta = 3;
      playerReply =
        'Tienes toda la razón, profe. Acepto el desafío y desde el próximo entrenamiento voy a subir la intensidad.';
    } else {
      moraleDelta = -6;
      playerReply =
        'Siento que ya vengo dando todo lo que puedo, profe... me parece un poco injusto, aunque voy a intentar mejorar.';
    }
  } else {
    dtText =
      'Se viene una fecha importante y te necesito enchufado desde el pitazo inicial. Confío en que vas a ser figura.';
    moraleDelta = 8;
    playerReply =
      '¡Cuenta con eso, profe! Estoy prendido y listo para dejarlo todo en la cancha.';
  }

  const nextPlayers = state.players.map((p) =>
    p.id === player.id
      ? {
          ...p,
          morale: Math.max(15, Math.min(99, p.morale + moraleDelta)),
          fitness: Math.max(40, Math.min(100, p.fitness + fitnessDelta)),
          wantToLeave: clearWantToLeave ? false : p.wantToLeave,
        }
      : p
  );

  const effectParts: string[] = [];
  if (moraleDelta !== 0) {
    effectParts.push(`${moraleDelta > 0 ? '+' : ''}${moraleDelta} Moral`);
  }
  if (fitnessDelta > 0) {
    effectParts.push(`+${fitnessDelta} Energía`);
  }
  if (clearWantToLeave && player.wantToLeave) {
    effectParts.push('Descarta salir del club');
  }

  return {
    dtText,
    playerReply,
    effectLabel: effectParts.join(' · ') || 'Charla registrada',
    state: {
      ...state,
      players: nextPlayers,
      interactionsMeta: {
        ...(state.interactionsMeta ?? {}),
        lastPlayerTalkByPlayerId: {
          ...(state.interactionsMeta?.lastPlayerTalkByPlayerId ?? {}),
          [player.id]: state.currentDateISO,
        },
      },
    },
  };
}

// ---------------------------------------------------------------------------
// 4. INTERACTIVE CAMPUS SOCIAL FEED (PERSISTENT LIKES & DT REPLIES)
// ---------------------------------------------------------------------------

export function toggleNewsPostLike(state: DtCareerState, postId: string): DtCareerState {
  const baseFeed = state.newsFeed.some((p) => p.id === postId)
    ? state.newsFeed
    : getDisplayNewsFeed(state);
  const exists = baseFeed.some((p) => p.id === postId);
  if (!exists) return state;
  return {
    ...state,
    newsFeed: baseFeed.map((p) => {
      if (p.id !== postId) return p;
      const nextLiked = !p.likedByDt;
      return {
        ...p,
        likedByDt: nextLiked,
        likes: Math.max(0, p.likes + (nextLiked ? 1 : -1)),
      };
    }),
  };
}

export function toggleNewsCommentLike(
  state: DtCareerState,
  postId: string,
  commentIndex: number
): DtCareerState {
  const baseFeed = state.newsFeed.some((p) => p.id === postId)
    ? state.newsFeed
    : getDisplayNewsFeed(state);
  const post = baseFeed.find((p) => p.id === postId);
  if (!post || !post.comments || commentIndex < 0 || commentIndex >= post.comments.length) {
    return state;
  }
  return {
    ...state,
    newsFeed: baseFeed.map((p) => {
      if (p.id !== postId || !p.comments) return p;
      const nextComments = p.comments.map((cm, idx) => {
        if (idx !== commentIndex) return cm;
        const nextLiked = !cm.likedByDt;
        return {
          ...cm,
          likedByDt: nextLiked,
          likes: Math.max(0, cm.likes + (nextLiked ? 1 : -1)),
        };
      });
      return { ...p, comments: nextComments };
    }),
  };
}

export function replyToNewsPostAsDt(
  state: DtCareerState,
  postId: string,
  stance: FeedReplyStance
): { state: DtCareerState; effectLabel?: string; error?: string } {
  const baseFeed = state.newsFeed.some((p) => p.id === postId)
    ? state.newsFeed
    : getDisplayNewsFeed(state);
  const post = baseFeed.find((p) => p.id === postId);
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!post || !userClub) return { state, error: 'Publicación no encontrada.' };
  if (post.dtReplied) return { state, error: 'Ya comentaste esta publicación.' };

  const rivalClub = post.rivalClubId
    ? state.clubs.find((c) => c.id === post.rivalClubId)
    : undefined;
  const rivalDt = rivalClub ? getRivalDtProfile(rivalClub) : null;

  const resolved = resolveDtFeedReply({
    state,
    post,
    userClub,
    stance,
    rivalClub,
    rivalDt,
  });

  const alreadyHasAuthorReply = resolved.followUpComments.some(
    (cm) => cm.handle.toLowerCase() === post.handle.toLowerCase()
  );
  const authorCounterReply = alreadyHasAuthorReply
    ? null
    : buildAuthorCounterReply(state, post, stance);
  const added = [
    resolved.dtComment,
    ...(authorCounterReply ? [authorCounterReply] : []),
    ...resolved.followUpComments,
  ];

  const nextFeed: DtNewsPost[] = baseFeed.map((p) => {
    if (p.id !== postId) return p;
    return {
      ...p,
      dtReplied: true,
      replyEffectSummary: resolved.effectLabel,
      commentsCount: p.commentsCount + added.length,
      comments: [...(p.comments ?? []), ...added],
    };
  });

  const prevHeatMap = state.interactionsMeta?.rivalHeatByClubId ?? {};
  const nextHeatMap =
    rivalClub && resolved.rivalHeatDelta !== 0
      ? {
          ...prevHeatMap,
          [rivalClub.id]: Math.max(
            0,
            Math.min(100, (prevHeatMap[rivalClub.id] ?? 0) + resolved.rivalHeatDelta)
          ),
        }
      : prevHeatMap;

  const nextUsedReplies = pushUsedTemplateIds(
    state.interactionsMeta?.usedReplyTemplateIds,
    [resolved.usedReplyTemplateId],
    100
  );
  const nextUsedComments = pushUsedTemplateIds(
    state.interactionsMeta?.usedCommentTemplateIds,
    resolved.usedCommentTemplateIds,
    120
  );

  return {
    effectLabel: resolved.effectLabel,
    state: {
      ...state,
      newsFeed: nextFeed,
      manager: {
        ...state.manager,
        reputation: Math.max(
          10,
          Math.min(100, state.manager.reputation + resolved.repDelta)
        ),
      },
      clubs: state.clubs.map((c) =>
        c.id === userClub.id
          ? {
              ...c,
              fanSatisfaction: Math.max(
                5,
                Math.min(100, c.fanSatisfaction + resolved.fanDelta)
              ),
            }
          : c
      ),
      players:
        resolved.moraleDelta !== 0
          ? state.players.map((p) =>
              p.teamId === userClub.id
                ? {
                    ...p,
                    morale: Math.max(15, Math.min(99, p.morale + resolved.moraleDelta)),
                  }
                : p
            )
          : state.players,
      interactionsMeta: {
        ...(state.interactionsMeta ?? {}),
        ...(rivalClub && resolved.rivalHeatDelta !== 0
          ? { rivalHeatByClubId: nextHeatMap }
          : {}),
        usedReplyTemplateIds: nextUsedReplies,
        usedCommentTemplateIds: nextUsedComments,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// 5. WEEKLY SQUAD TRAINING LOAD (REGENERATIVA / EQUILIBRADA / ALTA)
// ---------------------------------------------------------------------------

export const WEEKLY_LOAD_META: Record<
  DtWeeklyTrainingLoad,
  {
    id: DtWeeklyTrainingLoad;
    label: string;
    shortLabel: string;
    desc: string;
    tags: string[];
    dailyFitnessRecovery: number;
    overloadRiskMultiplier: number;
  }
> = {
  REGENERATIVA: {
    id: 'REGENERATIVA',
    label: 'Carga Regenerativa',
    shortLabel: 'Regenerativa',
    desc: 'Prioriza recuperación física y estudio en semanas de certámenes o fechas seguidas.',
    tags: ['+6 Energía/día', '-50% riesgo sobrecarga', 'Ritmo suave'],
    dailyFitnessRecovery: 6,
    overloadRiskMultiplier: 0.5,
  },
  EQUILIBRADA: {
    id: 'EQUILIBRADA',
    label: 'Carga Equilibrada',
    shortLabel: 'Equilibrada',
    desc: 'Balance estándar UFRO entre intensidad táctica, físico y recuperación.',
    tags: ['+4 Energía/día', 'Riesgo normal', 'Progreso estándar'],
    dailyFitnessRecovery: 4,
    overloadRiskMultiplier: 1.0,
  },
  ALTA: {
    id: 'ALTA',
    label: 'Alta Intensidad',
    shortLabel: 'Alta',
    desc: 'Acelera entrenamientos especiales y potencia atributos físicos a cambio de mayor desgaste.',
    tags: ['+Bonus atributos', '+2 Energía/día', '+Riesgo si físico <68%'],
    dailyFitnessRecovery: 2,
    overloadRiskMultiplier: 1.45,
  },
};

export function setWeeklyTrainingLoad(
  state: DtCareerState,
  load: DtWeeklyTrainingLoad
): DtCareerState {
  return {
    ...state,
    weeklyTrainingLoad: load,
  };
}

// ---------------------------------------------------------------------------
// 6. PLAYER PROMISES WITH REAL TRACKING & CONSEQUENCES
// ---------------------------------------------------------------------------

export const PROMISE_TYPE_META: Record<
  DtPromiseType,
  {
    id: DtPromiseType;
    label: string;
    shortLabel: string;
    desc: string;
    daysWindow: number;
    targetStarts: number;
    targetAppearances: number;
  }
> = {
  NEXT_MATCH_START: {
    id: 'NEXT_MATCH_START',
    label: 'Titular en el próximo partido',
    shortLabel: 'Titular próximo partido',
    desc: 'Comprometes darle la titularidad en la siguiente fecha (plazo 14 días).',
    daysWindow: 14,
    targetStarts: 1,
    targetAppearances: 1,
  },
  STARTER_STREAK: {
    id: 'STARTER_STREAK',
    label: '2 titularidades este mes',
    shortLabel: '2 titularidades (30d)',
    desc: 'Prometes incluirlo desde el arranque en al menos 2 partidos dentro de 30 días.',
    daysWindow: 30,
    targetStarts: 2,
    targetAppearances: 2,
  },
  KEY_MINUTES: {
    id: 'KEY_MINUTES',
    label: 'Sumar minutos en 3 partidos',
    shortLabel: 'Minutos en 3 partidos',
    desc: 'Prometes darle rodaje real (titular o ingreso) en 3 partidos en los próximos 35 días.',
    daysWindow: 35,
    targetStarts: 0,
    targetAppearances: 3,
  },
};

export function getActivePromiseForPlayer(
  state: DtCareerState,
  playerId: string
): DtPlayerPromise | undefined {
  return (state.promises ?? []).find(
    (pr) => pr.playerId === playerId && pr.status === 'ACTIVE'
  );
}

export function createPlayerPromise(
  state: DtCareerState,
  playerId: string,
  type: DtPromiseType
): {
  state: DtCareerState;
  promise?: DtPlayerPromise;
  playerReply?: string;
  error?: string;
} {
  const player = state.players.find(
    (p) => p.id === playerId && p.teamId === state.userClubId
  );
  if (!player) return { state, error: 'Jugador no encontrado en tu plantel.' };
  if (player.injuredDaysRemaining > 7) {
    return {
      state,
      error: `${player.name} está lesionado por ${player.injuredDaysRemaining} días; espera a que esté cerca de volver para prometerle minutos.`,
    };
  }
  const existing = getActivePromiseForPlayer(state, playerId);
  if (existing) {
    return {
      state,
      error: `Ya tienes una promesa activa con ${player.name}: "${existing.label}".`,
    };
  }

  const meta = PROMISE_TYPE_META[type];
  const promise: DtPlayerPromise = {
    id: `prom-${player.id}-${state.currentDateISO}-${type}`,
    playerId: player.id,
    playerName: player.name,
    type,
    label: meta.label,
    createdAtISO: state.currentDateISO,
    deadlineISO: addDaysISO(state.currentDateISO, meta.daysWindow),
    targetStarts: meta.targetStarts,
    deliveredStarts: 0,
    targetAppearances: meta.targetAppearances,
    deliveredAppearances: 0,
    status: 'ACTIVE',
  };

  const playerReply =
    type === 'NEXT_MATCH_START'
      ? `¡De lujo, profe! Me preparo al 100% para salir de titular el próximo partido y responder a tu confianza.`
      : type === 'STARTER_STREAK'
        ? `Me deja tranquilo escucharlo directo de usted, profe. Voy a demostrar en cancha por qué merezco esas titularidades.`
        : `Perfecto, profe. Aprovecharé cada minuto que me toque entrar para aportar al equipo.`;

  return {
    promise,
    playerReply,
    state: {
      ...state,
      players: state.players.map((p) =>
        p.id === player.id
          ? {
              ...p,
              morale: Math.min(99, p.morale + 7),
              wantToLeave: false,
            }
          : p
      ),
      promises: [promise, ...(state.promises ?? [])].slice(0, 30),
    },
  };
}

export function evaluatePromisesAfterMatch(
  state: DtCareerState,
  match: DtMatch,
  starterIdsPlayed: string[],
  appearedIds: string[]
): DtCareerState {
  if (!match.isUserMatch || match.competition === 'DESPEDIDA') return state;
  const activePromises = (state.promises ?? []).filter((p) => p.status === 'ACTIVE');
  if (activePromises.length === 0) return state;

  const starterSet = new Set(starterIdsPlayed);
  const appearedSet = new Set(appearedIds);
  let nextPlayers = [...state.players];
  let nextThreads = [...state.threads];
  let nextManager = { ...state.manager };
  let changed = false;

  const nextPromises = (state.promises ?? []).map((pr) => {
    if (pr.status !== 'ACTIVE') return pr;
    const player = nextPlayers.find(
      (p) => p.id === pr.playerId && p.teamId === state.userClubId
    );
    if (!player) {
      changed = true;
      return { ...pr, status: 'KEPT' as const, resolvedAtISO: state.currentDateISO };
    }

    const didStart = starterSet.has(pr.playerId);
    const didAppear = didStart || appearedSet.has(pr.playerId);
    if (!didStart && !didAppear) return pr;

    changed = true;
    const deliveredStarts = pr.deliveredStarts + (didStart ? 1 : 0);
    const deliveredAppearances = pr.deliveredAppearances + (didAppear ? 1 : 0);

    const fulfilled =
      deliveredStarts >= pr.targetStarts &&
      deliveredAppearances >= pr.targetAppearances;

    if (!fulfilled) {
      return { ...pr, deliveredStarts, deliveredAppearances };
    }

    // Promise KEPT! Reward morale, reputation, and optional OVR spark
    const ovrBoost = player.ovr < player.potential ? 1 : 0;
    nextPlayers = nextPlayers.map((p) =>
      p.id === player.id
        ? {
            ...p,
            morale: Math.min(99, p.morale + 14),
            wantToLeave: false,
            ovr: Math.min(p.potential, p.ovr + ovrBoost),
          }
        : p
    );
    nextManager = {
      ...nextManager,
      reputation: Math.min(100, nextManager.reputation + 2),
    };
    const keptThread: DtChatThread = {
      id: `thr-prom-kept-${pr.id}`,
      senderRole: 'JUGADOR',
      senderName: `${player.name} (${player.position})`,
      subject: `¡Promesa cumplida! (${pr.label})`,
      relatedPlayerId: player.id,
      unread: true,
      resolved: true,
      messages: [
        {
          id: `m-pk-${pr.id}`,
          sender: 'THEM',
          dateISO: state.currentDateISO,
          text: `Profe, quería agradecerle por cumplir su palabra (${pr.label}). Me siento con toda la confianza del mundo en el plantel${ovrBoost ? ' y siento que subí mi nivel (+1 OVR)' : ''}.`,
        },
      ],
    };
    nextThreads = [keptThread, ...nextThreads].slice(0, 45);

    return {
      ...pr,
      deliveredStarts,
      deliveredAppearances,
      status: 'KEPT' as const,
      resolvedAtISO: state.currentDateISO,
    };
  });

  if (!changed) return state;

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const nextClubs = state.clubs.map((c) =>
    c.id === state.userClubId
      ? { ...c, strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount) }
      : c
  );

  return {
    ...state,
    players: nextPlayers,
    clubs: nextClubs,
    threads: nextThreads,
    manager: nextManager,
    promises: nextPromises,
  };
}

export function evaluateExpiredPromisesOnDay(state: DtCareerState): DtCareerState {
  const promises = state.promises ?? [];
  const hasDue = promises.some(
    (pr) => pr.status === 'ACTIVE' && state.currentDateISO > pr.deadlineISO
  );
  if (!hasDue) return state;

  let nextPlayers = [...state.players];
  let nextThreads = [...state.threads];
  let nextManager = { ...state.manager };
  let anyBroken = false;

  const nextPromises = promises.map((pr) => {
    if (pr.status !== 'ACTIVE' || state.currentDateISO <= pr.deadlineISO) return pr;
    const player = nextPlayers.find(
      (p) => p.id === pr.playerId && p.teamId === state.userClubId
    );
    if (!player) {
      return { ...pr, status: 'KEPT' as const, resolvedAtISO: state.currentDateISO };
    }
    // Fair rule: if the player is currently injured, extend deadline 10 days instead of breaking
    if (player.injuredDaysRemaining > 0) {
      return {
        ...pr,
        deadlineISO: addDaysISO(state.currentDateISO, 10),
      };
    }

    anyBroken = true;
    nextPlayers = nextPlayers.map((p) =>
      p.id === player.id
        ? {
            ...p,
            morale: Math.max(15, p.morale - 18),
            wantToLeave: true,
            transferListed: true,
          }
        : p
    );
    nextManager = {
      ...nextManager,
      reputation: Math.max(10, nextManager.reputation - 3),
    };
    const brokenThread: DtChatThread = {
      id: `thr-prom-broken-${pr.id}`,
      senderRole: 'JUGADOR',
      senderName: `${player.name} (${player.position})`,
      subject: `Promesa incumplida: ${pr.label}`,
      relatedPlayerId: player.id,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-pb-${pr.id}`,
          sender: 'THEM',
          dateISO: state.currentDateISO,
          text: `Profe, pasó el plazo y no cumplió con lo que acordamos (${pr.label}). Me siento pasado a llevar en el camarín y quiero que escuchen ofertas por mí.`,
        },
      ],
      replyOptions: [
        {
          id: `pb-apologize-${pr.id}`,
          label: 'Pedir disculpas y recuperar la relación',
          tone: 'friendly',
          previewText:
            'Tienes razón en molestarte, se me complicó la rotación. Te pido disculpas y vamos a corregir esto juntos.',
          effectHint: '+10 Moral jugador · Baja tensión',
          effects: {
            playerMoraleDelta: 10,
            squadMoraleDelta: 1,
            responseText:
              'Aprecio que al menos dé la cara, profe. Ojalá esta vez las palabras se vean en la formación.',
          },
        },
        {
          id: `pb-firm-${pr.id}`,
          label: 'Defender las decisiones tácticas del club',
          tone: 'firm',
          previewText:
            'El equipo siempre está por sobre los nombres propios. El puesto se gana semana a semana en la cancha.',
          effectHint: '+2 Directiva · -5 Moral jugador',
          effects: {
            boardDelta: 2,
            playerMoraleDelta: -5,
            responseText:
              'Entiendo su postura, profe, pero mantengo mi decisión de escuchar ofertas en el mercado.',
          },
        },
      ],
    };
    nextThreads = [brokenThread, ...nextThreads].slice(0, 45);

    return {
      ...pr,
      status: 'BROKEN' as const,
      resolvedAtISO: state.currentDateISO,
    };
  });

  if (anyBroken) {
    // Minor locker-room ripple when a promise is broken
    nextPlayers = nextPlayers.map((p) =>
      p.teamId === state.userClubId
        ? { ...p, morale: Math.max(15, p.morale - 3) }
        : p
    );
  }

  return {
    ...state,
    players: nextPlayers,
    threads: nextThreads,
    manager: nextManager,
    promises: nextPromises,
  };
}

// ---------------------------------------------------------------------------
// 7. RIVAL DT BANTER & RIVALRIES IN @notintercarreras
// ---------------------------------------------------------------------------

const RIVAL_DT_FIRST_NAMES = [
  'Rodrigo',
  'Camila',
  'Matías',
  'Fernanda',
  'Sebastián',
  'Valentina',
  'Cristián',
  'Javiera',
  'Gonzalo',
  'Catalina',
  'Felipe',
  'Antonia',
];

const RIVAL_DT_LAST_NAMES = [
  'Alarcón',
  'Fuentes',
  'Sandoval',
  'Riquelme',
  'Jara',
  'Carrasco',
  'Muñoz',
  'Paredes',
  'Vera',
  'Mellado',
  'Sepúlveda',
  'Navarrete',
];

export interface RivalDtProfile {
  name: string;
  shortName: string;
  handle: string;
  style: 'provocador' | 'estratega' | 'respetuoso';
}

export function getRivalDtProfile(club: DtClub): RivalDtProfile {
  const seed = hashSeed(`dt-${club.id}-${club.nombre}`);
  const first = RIVAL_DT_FIRST_NAMES[seed % RIVAL_DT_FIRST_NAMES.length];
  const last = RIVAL_DT_LAST_NAMES[Math.floor(seed / 7) % RIVAL_DT_LAST_NAMES.length];
  const styles: RivalDtProfile['style'][] = ['provocador', 'estratega', 'respetuoso'];
  const style = styles[seed % styles.length];
  return {
    name: `DT ${first} ${last}`,
    shortName: last,
    handle: slugifyHandle(`dt.${club.sigla}`, 'dt.rival'),
    style,
  };
}

export function maybeGenerateRivalDtPreMatchPost(state: DtCareerState): DtCareerState {
  if (state.seasonStage === 'FIN_TEMPORADA') return state;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const upcoming = state.matches.find((m) => {
    if (!m.isUserMatch || m.played) return false;
    const d = daysBetween(state.currentDateISO, m.dateISO);
    return d >= 1 && d <= 3;
  });
  if (!upcoming) return state;

  const alreadySent = state.interactionsMeta?.rivalBanterMatchIds ?? [];
  if (alreadySent.includes(upcoming.id)) return state;

  const rivalId =
    upcoming.homeClubId === userClub.id ? upcoming.awayClubId : upcoming.homeClubId;
  const rivalClub = state.clubs.find((c) => c.id === rivalId);
  if (!rivalClub) return state;

  const currentHeat = state.interactionsMeta?.rivalHeatByClubId?.[rivalClub.id] ?? 0;
  const isBigMatch =
    Boolean(upcoming.isClassic) ||
    upcoming.competition === 'PLAYOFFS' ||
    upcoming.competition === 'FINAL_FOUR' ||
    upcoming.competition === 'COPA_FACULTAD' ||
    upcoming.competition === 'INTERFACULTAD' ||
    currentHeat >= 15 ||
    hashSeed(`${upcoming.id}-${state.seasonYear}`) % 100 < 35;

  if (!isBigMatch) return state;

  const rivalDt = getRivalDtProfile(rivalClub);
  let title = '';
  let body = '';

  if (upcoming.isClassic || currentHeat >= 20 || rivalDt.style === 'provocador') {
    title = `¡Se calienta la previa! ${rivalDt.name} (${rivalClub.sigla}) desafía a ${state.manager.name}`;
    body = `"Conocemos perfecto cómo juega ${userClub.nombre} y ya les encontramos los espacios. En ${upcoming.roundLabel} vamos a salir a pasarles por encima", advirtió ${rivalDt.name} en la antesala del choque.`;
  } else if (rivalDt.style === 'estratega') {
    title = `Duelo de pizarras: ${rivalDt.name} analiza a ${userClub.sigla} antes de ${upcoming.roundLabel}`;
    body = `"Estudiamos el esquema de ${state.manager.name} toda la semana. Si cortamos su circuito de pases, ${rivalClub.nombre} se queda con los puntos en el Campus Andrés Bello", declaró el DT rival.`;
  } else {
    title = `${rivalDt.name} (${rivalClub.sigla}): "Enfrentar al ${userClub.sigla} de ${state.manager.name} exige perfección"`;
    body = `"Sabemos que ${userClub.nombre} viene trabajando serio, pero ${rivalClub.nombre} tiene hambre de protagonismo en ${upcoming.roundLabel}. Será una linda prueba", señaló el técnico de ${rivalClub.sigla}.`;
  }

  const post: DtNewsPost = {
    id: `news-rival-dt-pre-${upcoming.id}`,
    type: 'NOTICIA',
    handle: '@notintercarreras',
    authorLabel: `Declaración Rival · ${rivalDt.name}`,
    title,
    body,
    dateISO: state.currentDateISO,
    likes: 164 + (upcoming.isClassic ? 80 : 0),
    commentsCount: 28,
    tag: 'RIVALIDAD DT',
    rivalClubId: rivalClub.id,
    rivalDtName: rivalDt.name,
    visualMeta: {
      clubSigla: rivalClub.sigla,
      clubEscudo: rivalClub.escudo,
      clubColor: rivalClub.primaryColor,
      rivalSigla: userClub.sigla,
      rivalEscudo: userClub.escudo,
      statHighlight: `PREVIA ${rivalClub.sigla} vs ${userClub.sigla}`,
    },
    comments: [
      {
        handle: rivalDt.handle,
        text: `Todo listo por acá con ${rivalClub.sigla}. A dejarlo todo en cancha 💪`,
        likes: 24,
      },
      {
        handle: slugifyHandle(userClub.fanClubName, userClub.sigla),
        text: `Profe ${state.manager.name}, respóndale en la cancha (y acá en comentarios 👀) 🔥`,
        likes: 33,
      },
    ],
  };

  return {
    ...state,
    newsFeed: [post, ...state.newsFeed].slice(0, 42),
    interactionsMeta: {
      ...(state.interactionsMeta ?? {}),
      rivalBanterMatchIds: [...alreadySent, upcoming.id].slice(-40),
    },
  };
}

export function maybeGenerateRivalDtPostMatchPost(
  state: DtCareerState,
  match: DtMatch,
  won: boolean,
  draw: boolean
): DtNewsPost | null {
  if (!match.isUserMatch || match.competition === 'DESPEDIDA') return null;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const rivalId =
    match.homeClubId === state.userClubId ? match.awayClubId : match.homeClubId;
  const rivalClub = state.clubs.find((c) => c.id === rivalId);
  if (!userClub || !rivalClub) return null;

  const heat = state.interactionsMeta?.rivalHeatByClubId?.[rivalClub.id] ?? 0;
  const hadPreBanter =
    (state.interactionsMeta?.rivalBanterMatchIds ?? []).includes(match.id) ||
    (state.interactionsMeta?.preMatchPressMatchIds ?? []).includes(match.id);
  if (heat < 15 && !hadPreBanter) return null;

  const rivalDt = getRivalDtProfile(rivalClub);
  const score = `${match.homeScore}-${match.awayScore}`;

  const title = won
    ? `${rivalDt.name} (${rivalClub.sigla}) tras caer ante ${userClub.sigla}: "${heat >= 20 ? 'Habrá revancha' : 'Nos superaron en los detalles'}"`
    : draw
      ? `${rivalDt.name} valora el empate ${score} frente a ${state.manager.name}: "Quedó todo abierto"`
      : `¡Golpe en el duelo de DTs! ${rivalDt.name} festeja el triunfo de ${rivalClub.sigla} ante ${userClub.sigla}`;

  const body = won
    ? `Luego de la previa caliente, ${userClub.nombre} se impuso en la cancha (${score}). "${state.manager.name} nos ganó el duelo hoy, pero el campeonato es largo y en el próximo cruce vamos con todo", declaró ${rivalDt.name}.`
    : draw
      ? `Partido tenso y parejo (${score}) entre ${userClub.nombre} y ${rivalClub.nombre}. "${state.manager.name} planteó un juego bravo, pero demostramos que no le tememos a nadie", comentó ${rivalDt.name}.`
      : `${rivalClub.nombre} se quedó con el duelo (${score}) y ${rivalDt.name} no se guardó nada: "En la semana hablaron bastante, pero en el Campus Andrés Bello mandó ${rivalClub.sigla}".`;

  return {
    id: `news-rival-dt-post-${match.id}`,
    type: 'NOTICIA',
    handle: '@notintercarreras',
    authorLabel: `Post-Partido · ${rivalDt.name}`,
    title,
    body,
    dateISO: state.currentDateISO,
    likes: 194,
    commentsCount: 37,
    tag: 'RIVALIDAD DT',
    rivalClubId: rivalClub.id,
    rivalDtName: rivalDt.name,
    visualMeta: {
      clubSigla: won ? userClub.sigla : rivalClub.sigla,
      clubEscudo: won ? userClub.escudo : rivalClub.escudo,
      clubColor: won ? userClub.primaryColor : rivalClub.primaryColor,
      rivalSigla: won ? rivalClub.sigla : userClub.sigla,
      rivalEscudo: won ? rivalClub.escudo : userClub.escudo,
      scoreLabel: score,
      statHighlight: won ? `DUELO GANADO POR ${userClub.sigla}` : draw ? 'EMPATE TENSO' : `GOLPE DE ${rivalClub.sigla}`,
    },
    comments: [
      {
        handle: rivalDt.handle,
        text: won
          ? `Felicitaciones a ${userClub.sigla} por hoy. Nos vemos en la vuelta.`
          : `Gran victoria del equipo. ¡Vamos ${rivalClub.sigla}! 🔥`,
        likes: 27,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 8. TRANSFER DEADLINE DAY (DÍA DE CIERRE DE VENTANA)
// ---------------------------------------------------------------------------

export function triggerDeadlineDayEvent(state: DtCareerState): DtCareerState {
  const triggered = state.interactionsMeta?.triggeredDeadlineYears ?? [];
  if (triggered.includes(state.seasonYear)) return state;
  if (state.seasonStage === 'FIN_TEMPORADA') return state;

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userSquad = state.players.filter((p) => p.teamId === userClub.id);
  const otherClubs = state.clubs.filter((c) => c.id !== userClub.id);
  if (otherClubs.length === 0) return state;

  const deals: DtDeadlineDayDeal[] = [];
  const usedOutgoingIds = new Set<string>();
  const usedIncomingIds = new Set<string>();

  // 1. FLASH BID: Urgent +20% premium offer for a marketable user player
  if (userSquad.length > meta.startersCount + 1) {
    const bidCandidate =
      [...userSquad]
        .filter((p) => p.injuredDaysRemaining === 0)
        .sort((a, b) => {
          const scoreA = (a.transferListed ? 35 : 0) + a.ovr;
          const scoreB = (b.transferListed ? 35 : 0) + b.ovr;
          return scoreB - scoreA;
        })[0] ?? null;

    const buyer = [...otherClubs]
      .sort((a, b) => b.budget - a.budget)[0];

    if (bidCandidate && buyer) {
      usedOutgoingIds.add(bidCandidate.id);
      const premiumFee = Math.max(
        60_000,
        Math.round((bidCandidate.marketValue * 1.22) / 5_000) * 5_000
      );
      deals.push({
        id: `dd-bid-${state.seasonYear}-${bidCandidate.id}`,
        kind: 'FLASH_BID',
        title: `Oferta relámpago por ${bidCandidate.name}`,
        subtitle: `${buyer.nombre} sube un +22% su oferta sobre la hora para llevárselo hoy antes del cierre.`,
        otherClubId: buyer.id,
        otherClubName: buyer.nombre,
        otherClubSigla: buyer.sigla,
        otherClubEscudo: buyer.escudo,
        outgoingPlayerId: bidCandidate.id,
        outgoingPlayerName: bidCandidate.name,
        outgoingPlayerOvr: bidCandidate.ovr,
        outgoingPlayerPos: bidCandidate.position,
        cashDeltaClp: premiumFee,
        resolved: false,
      });
    }
  }

  // 2. FLASH SWAP: Urgent player-for-player swap (+ cash balance)
  const swapOutCandidate =
    userSquad.find(
      (p) => !usedOutgoingIds.has(p.id) && p.injuredDaysRemaining === 0 && p.ovr >= 62
    ) ?? null;

  if (swapOutCandidate) {
    const swapPartner = otherClubs.find((c) => {
      const cSquad = state.players.filter((p) => p.teamId === c.id);
      return cSquad.some(
        (p) =>
          !usedIncomingIds.has(p.id) &&
          p.ovr >= swapOutCandidate.ovr - 2 &&
          p.ovr <= swapOutCandidate.ovr + 4
      );
    });
    if (swapPartner) {
      const swapIn = state.players
        .filter(
          (p) =>
            p.teamId === swapPartner.id &&
            !usedIncomingIds.has(p.id) &&
            p.ovr >= swapOutCandidate.ovr - 2 &&
            p.ovr <= swapOutCandidate.ovr + 4
        )
        .sort((a, b) => b.ovr - a.ovr)[0];

      if (swapIn) {
        usedOutgoingIds.add(swapOutCandidate.id);
        usedIncomingIds.add(swapIn.id);
        const cashDiff = Math.round(((swapOutCandidate.marketValue - swapIn.marketValue) * 0.6) / 5_000) * 5_000;
        // Never force negative cash larger than user budget
        const safeCashDelta =
          cashDiff < 0 && Math.abs(cashDiff) > userClub.budget ? 0 : cashDiff;
        deals.push({
          id: `dd-swap-${state.seasonYear}-${swapOutCandidate.id}-${swapIn.id}`,
          kind: 'FLASH_SWAP',
          title: `Trueque de último minuto con ${swapPartner.sigla}`,
          subtitle: `Intercambio directo: ${swapIn.name} (${swapIn.position}, OVR ${swapIn.ovr}) llega por ${swapOutCandidate.name} (${swapOutCandidate.position}, OVR ${swapOutCandidate.ovr}).`,
          otherClubId: swapPartner.id,
          otherClubName: swapPartner.nombre,
          otherClubSigla: swapPartner.sigla,
          otherClubEscudo: swapPartner.escudo,
          outgoingPlayerId: swapOutCandidate.id,
          outgoingPlayerName: swapOutCandidate.name,
          outgoingPlayerOvr: swapOutCandidate.ovr,
          outgoingPlayerPos: swapOutCandidate.position,
          incomingPlayerId: swapIn.id,
          incomingPlayerName: swapIn.name,
          incomingPlayerOvr: swapIn.ovr,
          incomingPlayerPos: swapIn.position,
          cashDeltaClp: safeCashDelta,
          resolved: false,
        });
      }
    }
  }

  // 3. BARGAIN SIGNING: Discounted (-25%) immediate signing if user has room & budget
  if (userSquad.length < meta.maxSquadSize) {
    const curExternals = userSquad.filter((p) => p.isExternal).length;
    const curUfro = userSquad.filter((p) => p.isSeleccionadoUfro).length;
    const bargainTarget = state.players
      .filter((p) => {
        if (p.teamId === userClub.id || usedIncomingIds.has(p.id)) return false;
        const wouldBeExternal = p.career !== userClub.carrera;
        if (wouldBeExternal && curExternals >= meta.maxExternals) return false;
        if (p.isSeleccionadoUfro && curUfro >= meta.maxUfroSelected) return false;
        const discounted = Math.max(
          35_000,
          Math.round((p.marketValue * 0.75) / 5_000) * 5_000
        );
        return discounted <= userClub.budget && p.ovr >= Math.max(64, userClub.strengthOvr - 4);
      })
      .sort((a, b) => b.ovr - a.ovr)[0];

    if (bargainTarget) {
      const originClub = state.clubs.find((c) => c.id === bargainTarget.teamId);
      const bargainFee =
        bargainTarget.teamId === 'FREE_AGENT'
          ? 20_000
          : Math.max(35_000, Math.round((bargainTarget.marketValue * 0.75) / 5_000) * 5_000);
      deals.push({
        id: `dd-bargain-${state.seasonYear}-${bargainTarget.id}`,
        kind: 'BARGAIN_SIGNING',
        title: `Ganga de cierre: ${bargainTarget.name} (-25%)`,
        subtitle: originClub
          ? `${originClub.nombre} libera a ${bargainTarget.name} (${bargainTarget.position}, OVR ${bargainTarget.ovr}) con descuento exprés solo por hoy.`
          : `Agente libre destacado (${bargainTarget.position}, OVR ${bargainTarget.ovr}) listo para firmar hoy mismo por prima mínima.`,
        otherClubId: originClub?.id ?? 'FREE_AGENT',
        otherClubName: originClub?.nombre ?? 'Agente Libre UFRO',
        otherClubSigla: originClub?.sigla ?? 'LIBRE',
        otherClubEscudo: originClub?.escudo,
        incomingPlayerId: bargainTarget.id,
        incomingPlayerName: bargainTarget.name,
        incomingPlayerOvr: bargainTarget.ovr,
        incomingPlayerPos: bargainTarget.position,
        cashDeltaClp: -bargainFee,
        resolved: false,
      });
    }
  }

  if (deals.length === 0) return state;

  const deadlineDay: DtDeadlineDayState = {
    seasonYear: state.seasonYear,
    dateISO: state.currentDateISO,
    deals,
    dismissed: false,
  };

  const ddNews: DtNewsPost = {
    id: `news-deadline-day-${state.seasonYear}`,
    type: 'INSTAGRAM',
    handle: '@notintercarreras',
    authorLabel: 'ESPECIAL CIERRE DE MERCADO · EN VIVO',
    title: `¡DEADLINE DAY UFRO ${state.seasonYear}! Últimas horas antes del cierre`,
    body: `Explotan los teléfonos en el Campus Andrés Bello: ${userClub.nombre} tiene ${deals.length} operación(es) relámpago sobre la mesa antes de que la ventana cierre a medianoche.`,
    dateISO: state.currentDateISO,
    likes: 286,
    commentsCount: 52,
    tag: 'CIERRE MERCADO',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: '#f59e0b',
      statHighlight: `DEADLINE DAY · ${deals.length} OFERTAS EN VIVO`,
    },
    comments: [
      {
        handle: slugifyHandle(userClub.fanClubName, userClub.sigla),
        text: `¡ATENTO PROFE! Revise las ofertas de cierre antes de avanzar el día 🚨💸`,
        likes: 41,
      },
    ],
  };

  const ddThread: DtChatThread = {
    id: `thr-deadline-day-${state.seasonYear}`,
    senderRole: 'COORDINACION',
    senderName: 'Mesa de Traspasos UFRO · En Vivo',
    subject: `¡Día de Cierre de Mercado! ${deals.length} ofertas urgentes`,
    unread: true,
    resolved: true,
    messages: [
      {
        id: `m-dd-${state.seasonYear}`,
        sender: 'THEM',
        dateISO: state.currentDateISO,
        text: `Profe, hoy cierra definitivamente la ventana de traspasos ${state.seasonYear}. Tienes ${deals.length} propuestas relámpago activas en el panel de Cierre de Mercado en Central. Todo acuerdo aceptado hoy se ejecuta al instante.`,
      },
    ],
  };

  return {
    ...state,
    deadlineDay,
    newsFeed: [ddNews, ...state.newsFeed].slice(0, 42),
    threads: [ddThread, ...state.threads].slice(0, 45),
    interactionsMeta: {
      ...(state.interactionsMeta ?? {}),
      triggeredDeadlineYears: [...triggered, state.seasonYear],
    },
  };
}

export function resolveDeadlineDayDeal(
  state: DtCareerState,
  dealId: string,
  accept: boolean
): { state: DtCareerState; message?: string; error?: string } {
  const dd = state.deadlineDay;
  if (!dd) return { state, error: 'No hay un evento de Cierre de Mercado activo.' };
  const deal = dd.deals.find((d) => d.id === dealId);
  if (!deal || deal.resolved) return { state, error: 'Esta operación ya fue resuelta.' };

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return { state, error: 'Club no encontrado.' };

  if (!accept) {
    return {
      message: `Propuesta rechazada: ${deal.title}.`,
      state: {
        ...state,
        deadlineDay: {
          ...dd,
          deals: dd.deals.map((d) =>
            d.id === dealId ? { ...d, resolved: true, outcome: 'REJECTED' } : d
          ),
        },
      },
    };
  }

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  if (deal.cashDeltaClp < 0 && userClub.budget < Math.abs(deal.cashDeltaClp)) {
    return {
      state,
      error: `Presupuesto insuficiente (necesitas ${formatClp(Math.abs(deal.cashDeltaClp))}).`,
    };
  }

  let nextPlayers = [...state.players];
  let nextClubs = [...state.clubs];
  const pickFreeDorsal = (clubId: string, position: string, preferred: number) => {
    const used = new Set(nextPlayers.filter((p) => p.teamId === clubId).map((p) => p.dorsal));
    return pickRealisticDorsal(position, used, preferred);
  };

  const otherClub = nextClubs.find((c) => c.id === deal.otherClubId);
  let headlineTitle = '';
  let headlineBody = '';

  if (deal.kind === 'FLASH_BID' && deal.outgoingPlayerId && otherClub) {
    const outP = nextPlayers.find(
      (p) => p.id === deal.outgoingPlayerId && p.teamId === userClub.id
    );
    if (!outP) return { state, error: 'El jugador ya no pertenece a tu plantel.' };
    const nextDorsal = pickFreeDorsal(otherClub.id, outP.position, outP.dorsal);
    nextPlayers = nextPlayers.map((p) =>
      p.id === outP.id
        ? {
            ...p,
            teamId: otherClub.id,
            dorsal: nextDorsal,
            isExternal: p.career !== otherClub.carrera,
            transferListed: false,
            wantToLeave: false,
            morale: 84,
          }
        : p
    );
    headlineTitle = `¡BOMBAZO DE CIERRE! ${outP.name} vendido a ${otherClub.sigla} por ${formatClp(deal.cashDeltaClp)}`;
    headlineBody = `En los últimos minutos del Deadline Day, ${userClub.nombre} aceptó la oferta relámpago de ${otherClub.nombre} por ${outP.name} (${outP.position}, OVR ${outP.ovr}).`;
  } else if (
    deal.kind === 'FLASH_SWAP' &&
    deal.outgoingPlayerId &&
    deal.incomingPlayerId &&
    otherClub
  ) {
    const outP = nextPlayers.find(
      (p) => p.id === deal.outgoingPlayerId && p.teamId === userClub.id
    );
    const inP = nextPlayers.find(
      (p) => p.id === deal.incomingPlayerId && p.teamId === otherClub.id
    );
    if (!outP || !inP) {
      return { state, error: 'Uno de los jugadores del trueque ya no está disponible.' };
    }
    const outDorsal = pickFreeDorsal(otherClub.id, outP.position, outP.dorsal);
    const inDorsal = pickFreeDorsal(userClub.id, inP.position, inP.dorsal);
    nextPlayers = nextPlayers.map((p) => {
      if (p.id === outP.id) {
        return {
          ...p,
          teamId: otherClub.id,
          dorsal: outDorsal,
          isExternal: p.career !== otherClub.carrera,
          transferListed: false,
          wantToLeave: false,
          morale: 80,
        };
      }
      if (p.id === inP.id) {
        return {
          ...p,
          teamId: userClub.id,
          dorsal: inDorsal,
          isExternal: p.career !== userClub.carrera,
          transferListed: false,
          wantToLeave: false,
          morale: 86,
        };
      }
      return p;
    });
    headlineTitle = `¡TRUEQUE SOBRE LA HORA! ${inP.name} llega a ${userClub.sigla} por ${outP.name}`;
    headlineBody = `Operación relámpago cerrada entre ${userClub.nombre} y ${otherClub.nombre} antes del cierre del mercado.`;
  } else if (deal.kind === 'BARGAIN_SIGNING' && deal.incomingPlayerId) {
    const inP = nextPlayers.find(
      (p) => p.id === deal.incomingPlayerId && p.teamId !== userClub.id
    );
    if (!inP) return { state, error: 'El refuerzo ya fue fichado por otro club.' };
    const currentUserSquad = nextPlayers.filter((p) => p.teamId === userClub.id);
    if (currentUserSquad.length >= meta.maxSquadSize) {
      return { state, error: `Tu plantel ya alcanzó el cupo máximo (${meta.maxSquadSize}).` };
    }
    const inDorsal = pickFreeDorsal(userClub.id, inP.position, inP.dorsal);
    nextPlayers = nextPlayers.map((p) =>
      p.id === inP.id
        ? {
            ...p,
            teamId: userClub.id,
            dorsal: inDorsal,
            isExternal: p.career !== userClub.carrera,
            transferListed: false,
            wantToLeave: false,
            morale: 88,
            contractYearsLeft: 2,
          }
        : p
    );
    headlineTitle = `¡REFUERZO DE ÚLTIMO MINUTO! ${inP.name} ficha por ${userClub.sigla}`;
    headlineBody = `${userClub.nombre} aprovechó la ganga de cierre de mercado y aseguró a ${inP.name} (${inP.position}, OVR ${inP.ovr}) por ${formatClp(Math.abs(deal.cashDeltaClp))}.`;
  }

  // Update budgets, strengths, and reconcile lineups for involved clubs
  nextClubs = nextClubs.map((c) => {
    if (c.id === userClub.id) {
      const sq = nextPlayers.filter((p) => p.teamId === c.id);
      return {
        ...c,
        budget: Math.max(0, c.budget + deal.cashDeltaClp),
        strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
        tactics: reconcileClubLineup(c.tactics, sq, state.disciplineGroup),
      };
    }
    if (otherClub && c.id === otherClub.id) {
      const sq = nextPlayers.filter((p) => p.teamId === c.id);
      return {
        ...c,
        budget: Math.max(0, c.budget - deal.cashDeltaClp),
        strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
        tactics: reconcileClubLineup(c.tactics, sq, state.disciplineGroup),
      };
    }
    return c;
  });

  const confirmPost: DtNewsPost = {
    id: `news-dd-done-${deal.id}`,
    type: 'INSTAGRAM',
    handle: '@notintercarreras',
    authorLabel: 'CIERRE DE MERCADO · OFICIAL',
    title: headlineTitle || `Operación cerrada: ${deal.title}`,
    body: headlineBody || deal.subtitle,
    dateISO: state.currentDateISO,
    likes: 235,
    commentsCount: 41,
    tag: 'CIERRE MERCADO',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      rivalSigla: otherClub?.sigla,
      rivalEscudo: otherClub?.escudo,
      statHighlight: 'CERRADO EN DEADLINE DAY',
    },
  };

  return {
    message: headlineTitle || 'Operación concretada antes del cierre.',
    state: {
      ...state,
      players: nextPlayers,
      clubs: nextClubs,
      newsFeed: [confirmPost, ...state.newsFeed].slice(0, 42),
      deadlineDay: {
        ...dd,
        deals: dd.deals.map((d) =>
          d.id === dealId ? { ...d, resolved: true, outcome: 'ACCEPTED' } : d
        ),
      },
    },
  };
}

export function dismissDeadlineDay(state: DtCareerState): DtCareerState {
  if (!state.deadlineDay) return state;
  return {
    ...state,
    deadlineDay: {
      ...state.deadlineDay,
      dismissed: true,
    },
  };
}

