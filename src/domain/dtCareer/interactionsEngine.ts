import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtChatThread,
  type DtNewsPost,
  type DtPlayer,
} from './types';
import { formatClp, getPlayerFormInfo } from './clubValuation';

export type TeamMeetingTone = 'motivate' | 'demand' | 'relax';
export type PreMatchPressStance = 'respect' | 'heat' | 'focused';
export type PlayerTalkTopic = 'praise' | 'support' | 'demand' | 'motivate';
export type FeedReplyStance = 'thank' | 'back_squad' | 'banter';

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

  const pressPost: DtNewsPost = {
    id: `news-prepress-${match.id}`,
    type: 'NOTICIA',
    handle: '@notintercarreras',
    authorLabel: 'Previa Oficial · @notintercarreras',
    title,
    body,
    dateISO: state.currentDateISO,
    likes: 132,
    commentsCount: 21,
    tag: 'PREVIA DT',
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
      rivalSigla: rivalClub?.sigla,
      rivalEscudo: rivalClub?.escudo,
      statHighlight: `PREVIA ${match.roundLabel.toUpperCase()}`,
    },
    comments: [
      {
        handle: fanHandle,
        text: fanComment,
        likes: 26,
      },
    ],
  };

  return {
    summary,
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
      newsFeed: [pressPost, ...state.newsFeed].slice(0, 42),
      interactionsMeta: {
        ...(state.interactionsMeta ?? {}),
        preMatchPressMatchIds: [
          ...(state.interactionsMeta?.preMatchPressMatchIds ?? []),
          match.id,
        ].slice(-30),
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
  const exists = state.newsFeed.some((p) => p.id === postId);
  if (!exists) return state;
  return {
    ...state,
    newsFeed: state.newsFeed.map((p) => {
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

export function replyToNewsPostAsDt(
  state: DtCareerState,
  postId: string,
  stance: FeedReplyStance
): { state: DtCareerState; effectLabel?: string; error?: string } {
  const post = state.newsFeed.find((p) => p.id === postId);
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!post || !userClub) return { state, error: 'Publicación no encontrada.' };
  if (post.dtReplied) return { state, error: 'Ya comentaste esta publicación.' };

  const dtHandle = slugifyHandle(`dt.${state.manager.name.split(' ')[0]}`, 'dt.ufro');
  let commentText = '';
  let fanDelta = 0;
  let moraleDelta = 0;
  let repDelta = 0;
  let effectLabel = '';

  if (stance === 'thank') {
    commentText = `¡Gracias por el aguante constante a ${userClub.fanClubName} y a toda la carrera! Seguimos trabajando paso a paso 💪`;
    fanDelta = 3;
    effectLabel = '+3 Hinchada';
  } else if (stance === 'back_squad') {
    commentText = `Orgulloso del compromiso de este plantel dentro y fuera de la cancha. ¡Vamos ${userClub.sigla}! 👏`;
    moraleDelta = 2;
    fanDelta = 1;
    effectLabel = '+2 Moral del plantel · +1 Hinchada';
  } else {
    commentText = `Que siga hablando la cancha en el Campus Andrés Bello... ${userClub.sigla} siempre da pelea 🔥`;
    fanDelta = 2;
    repDelta = 1;
    effectLabel = '+2 Hinchada · +1 Reputación';
  }

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  void meta;

  const nextFeed: DtNewsPost[] = state.newsFeed.map((p) => {
    if (p.id !== postId) return p;
    return {
      ...p,
      dtReplied: true,
      commentsCount: p.commentsCount + 1,
      comments: [
        ...(p.comments ?? []),
        {
          handle: dtHandle,
          text: commentText,
          likes: 12,
        },
      ],
    };
  });

  return {
    effectLabel,
    state: {
      ...state,
      newsFeed: nextFeed,
      manager: {
        ...state.manager,
        reputation: Math.max(10, Math.min(100, state.manager.reputation + repDelta)),
      },
      clubs: state.clubs.map((c) =>
        c.id === userClub.id
          ? {
              ...c,
              fanSatisfaction: Math.max(5, Math.min(100, c.fanSatisfaction + fanDelta)),
            }
          : c
      ),
      players:
        moraleDelta !== 0
          ? state.players.map((p) =>
              p.teamId === userClub.id
                ? { ...p, morale: Math.max(15, Math.min(99, p.morale + moraleDelta)) }
                : p
            )
          : state.players,
    },
  };
}
