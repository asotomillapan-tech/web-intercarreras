import {
  DT_DISCIPLINE_GROUP_MAP,
  EXPECTATION_LABELS,
  type DtCareerState,
  type DtChatThread,
  type DtClub,
  type DtManagerProfile,
  type DtMatch,
  type DtNewsComment,
  type DtNewsPost,
  type DtPendingTransfer,
  type DtPlayer,
  type DtPlayerPromise,
  type DtPlayerRole,
} from './types';
import {
  formatClp,
  getClubAverageOvr,
  getDivisionLabel,
  pickRealisticDorsal,
  reconcileClubLineup,
} from './clubValuation';
import { computeExpectedPlayerRole } from './playStyles';
import { getOpeningTransferWindowDates } from './ufroCalendar';
import {
  buildDtCareerSummaryText,
  buildDtScoreBreakdown,
  getChileWeekInfo,
} from '../weeklyRanking';
import type { DtCareerLeaderboardRecord } from '../../services/repositories/votingRepository';

export function buildSigningOfferLetter(
  managerName: string,
  club: DtClub
): {
  greeting: string;
  paragraphs: string[];
  closing: string;
  signatureLine: string;
} {
  const avgExp =
    (club.expectations.sporting + club.expectations.fans + club.expectations.financial) / 3;

  let expectationParagraph =
    'Sabemos que las exigencias del club son bastante grandes, pero confiamos plenamente en que puedas hacer un gran trabajo y dejar el nombre de nuestra carrera en lo más alto.';
  if (avgExp < 1.5) {
    expectationParagraph =
      'Nuestras exigencias iniciales son medidas y priorizamos construir un proyecto sólido paso a paso; confiamos en que con tu conducción daremos el salto competitivo.';
  } else if (avgExp < 2.6) {
    expectationParagraph =
      'Las exigencias del club son equilibradas y ambiciosas a la vez: la hinchada y la carrera esperan regularidad, compromiso y competir en cada fecha.';
  }

  return {
    greeting: `Hola, ${managerName}:`,
    paragraphs: [
      `Tras pensarlo detenidamente, en conjunto con la directiva y los involucrados, nos complace anunciarte que queremos ofrecerte el puesto de Director Técnico en ${club.nombre}.`,
      `Consideramos que tu visión se ajusta a nuestro objetivo y esperamos que el equipo coseche grandes éxitos bajo tu dirección durante la temporada 2027 del Campeonato Intercarreras UFRO.`,
      expectationParagraph,
      `Ponemos a tu disposición un presupuesto inicial de ${formatClp(club.budget)} y el respaldo institucional para planificar el plantel. Tenemos las puertas abiertas para ti.`,
    ],
    closing: 'Con cariño,',
    signatureLine: `Directiva de ${club.nombre}`,
  };
}

export function buildInitialThreads(
  manager: DtManagerProfile,
  club: DtClub,
  squad: DtPlayer[],
  startDateISO: string
): DtChatThread[] {
  const captain = [...squad].sort((a, b) => b.ovr - a.ovr)[0];
  const unsettledStars = squad.filter((p) => p.wantToLeave);

  const threads: DtChatThread[] = [
    {
      id: `thr-board-welcome-${startDateISO}`,
      senderRole: 'DIRECTIVA',
      senderName: `Directiva · ${club.sigla}`,
      subject: 'Bienvenida oficial y objetivos 2027',
      unread: true,
      resolved: true,
      messages: [
        {
          id: 'm-bw-1',
          sender: 'THEM',
          dateISO: startDateISO,
          text: `¡Bienvenido/a al banquillo, ${manager.name}! Te recordamos nuestras prioridades: Éxito deportivo (${EXPECTATION_LABELS[club.expectations.sporting]}), Devoción de la hinchada (${EXPECTATION_LABELS[club.expectations.fans]}) y Estabilidad económica (${EXPECTATION_LABELS[club.expectations.financial]}).`,
        },
        {
          id: 'm-bw-2',
          sender: 'THEM',
          dateISO: startDateISO,
          text: `Cuentas con ${formatClp(club.budget)} en caja para planificar el año. Recuerda respetar los cupos de externos y Seleccionados UFRO.`,
        },
      ],
    },
    {
      id: `thr-cap-welcome-${startDateISO}`,
      senderRole: 'CAPITAN',
      senderName: captain ? `${captain.name} (Capitán)` : 'Capitán del Plantel',
      subject: 'El camarín te da la bienvenida',
      relatedPlayerId: captain?.id,
      unread: true,
      resolved: true,
      messages: [
        {
          id: 'm-cw-1',
          sender: 'THEM',
          dateISO: startDateISO,
          text: `Profe ${manager.name}, en nombre del plantel de ${club.nombre} te damos la bienvenida. El grupo está motivado para el debut en el Intercarreras 2027. ¡A dejarlo todo en cancha!`,
        },
      ],
    },
  ];

  // If user swapped a top club to 2nd/3rd division, unsettled stars immediately message the DT!
  for (const star of unsettledStars.slice(0, 2)) {
    threads.push({
      id: `thr-div-unsettled-${star.id}`,
      senderRole: 'JUGADOR',
      senderName: `${star.name} (${star.position} · ${star.ovr})`,
      subject: 'Preocupación por jugar en esta división',
      relatedPlayerId: star.id,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-du-${star.id}`,
          sender: 'THEM',
          dateISO: startDateISO,
          text: `Profe, con todo respeto: por mi nivel siento que debería competir en Primera División. Si no hay un proyecto claro para ascender rápido o mejorar mi contrato, prefiero escuchar ofertas.`,
        },
      ],
      replyOptions: [
        {
          id: 'reassure',
          label: 'Prometer ascenso y rol protagonista',
          tone: 'friendly',
          previewText:
            'Eres pieza clave del proyecto. Vamos a pelear el título y volver a Primera juntos.',
        },
        {
          id: 'firm',
          label: 'Responder molesto (nadie está sobre el club)',
          tone: 'angry',
          previewText:
            'Aquí decido yo y el escudo está por encima de cualquiera. Si quieres salir, tráeme una oferta.',
        },
      ],
    });
  }

  return threads;
}

export function buildContinuityThreads(params: {
  manager: DtManagerProfile;
  club: DtClub;
  squad: DtPlayer[];
  startDateISO: string;
  seasonYear: number;
  seasonsAtClub: number;
  previousFinishPos?: number;
  previousPromoted?: boolean;
  previousRelegated?: boolean;
  previousTitles?: string[];
}): DtChatThread[] {
  const {
    manager,
    club,
    squad,
    startDateISO,
    seasonYear,
    seasonsAtClub,
    previousFinishPos,
    previousPromoted,
    previousRelegated,
    previousTitles = [],
  } = params;
  const captain = [...squad].sort((a, b) => b.ovr - a.ovr)[0];
  const unsettledStars = squad.filter((p) => p.wantToLeave);

  const lastSeasonLine = previousPromoted
    ? `El ascenso conseguido el año pasado dejó la vara alta y consolidó tu ciclo.`
    : previousRelegated
      ? `Tras el descenso del curso anterior, el objetivo inmediato es volver a subir con trabajo y autocrítica.`
      : previousTitles.length > 0
        ? `Venimos de celebrar ${previousTitles.join(', ')} y el club confía en tu continuidad para defender el prestigio.`
        : previousFinishPos
          ? `Cerramos el año pasado en el puesto #${previousFinishPos} y la directiva valoró tu proceso para renovar el proyecto.`
          : `La directiva ratifica tu proceso tras completar un año más al mando del club.`;

  const threads: DtChatThread[] = [
    {
      id: `thr-board-continuity-${seasonYear}-${startDateISO}`,
      senderRole: 'DIRECTIVA',
      senderName: `Directiva · ${club.sigla}`,
      subject: `Temporada ${seasonsAtClub} al mando · Planificación ${seasonYear}`,
      unread: true,
      resolved: true,
      messages: [
        {
          id: `m-bc-1-${seasonYear}`,
          sender: 'THEM',
          dateISO: startDateISO,
          text: `Profe ${manager.name}, arrancamos juntos tu temporada #${seasonsAtClub} en el banquillo de ${club.nombre}. ${lastSeasonLine}`,
        },
        {
          id: `m-bc-2-${seasonYear}`,
          sender: 'THEM',
          dateISO: startDateISO,
          text: `Metas ${seasonYear}: Éxito deportivo (${EXPECTATION_LABELS[club.expectations.sporting]}), Hinchada (${EXPECTATION_LABELS[club.expectations.fans]}) y Estabilidad económica (${EXPECTATION_LABELS[club.expectations.financial]}). Caja disponible: ${formatClp(club.budget)}.`,
        },
      ],
    },
    {
      id: `thr-cap-continuity-${seasonYear}-${startDateISO}`,
      senderRole: 'CAPITAN',
      senderName: captain ? `${captain.name} (Capitán)` : 'Capitán del Plantel',
      subject: `Vuelta a pretemporada ${seasonYear}`,
      relatedPlayerId: captain?.id,
      unread: true,
      resolved: true,
      messages: [
        {
          id: `m-cc-1-${seasonYear}`,
          sender: 'THEM',
          dateISO: startDateISO,
          text: `¡Qué bueno seguir con usted este año, profe ${manager.name}! Ya nos conocemos el camarín y la idea de juego. El grupo volvió enchufado tras las vacaciones para dejar a ${club.sigla} aún más arriba en ${seasonYear}.`,
        },
      ],
    },
  ];

  for (const star of unsettledStars.slice(0, 2)) {
    threads.push({
      id: `thr-div-unsettled-${star.id}-${seasonYear}`,
      senderRole: 'JUGADOR',
      senderName: `${star.name} (${star.position} · ${star.ovr})`,
      subject: 'Seguimiento de mi rol esta temporada',
      relatedPlayerId: star.id,
      unread: true,
      resolved: false,
      messages: [
        {
          id: `m-du-${star.id}-${seasonYear}`,
          sender: 'THEM',
          dateISO: startDateISO,
          text: `Profe, usted ya conoce lo que puedo dar en cancha. Sigo esperando un proyecto competitivo en ${seasonYear}; si no peleamos arriba, preferiría evaluar una salida.`,
        },
      ],
      replyOptions: [
        {
          id: 'reassure',
          label: 'Ratificar su peso en el once',
          tone: 'friendly',
          previewText: 'Ya conoces mi idea y cuentas con mi total confianza. Este año vamos a dar un salto juntos.',
        },
        {
          id: 'firm',
          label: 'Pedir compromiso o traer oferta',
          tone: 'angry',
          previewText: 'Nadie tiene el puesto regalado. Si quieres salir, tráeme una propuesta formal.',
        },
      ],
    });
  }

  return threads;
}

export function buildContinuityNewsFeed(params: {
  manager: DtManagerProfile;
  userClub: DtClub;
  allClubs: DtClub[];
  startDateISO: string;
  seasonYear: number;
  seasonsAtClub: number;
  previousFinishPos?: number;
  previousTitles?: string[];
}): DtNewsPost[] {
  const {
    manager,
    userClub,
    allClubs,
    startDateISO,
    seasonYear,
    seasonsAtClub,
    previousFinishPos,
    previousTitles = [],
  } = params;
  const topClub = [...allClubs].sort((a, b) => b.strengthOvr - a.strengthOvr)[0] ?? userClub;
  const userHandle = `@${slugifyHandle(userClub.sigla)}.ufro`;
  const fanHandle = slugifyFanClubHandle(userClub.fanClubName, userClub.sigla);
  const resumeLine = previousTitles.length > 0
    ? `Tras levantar ${previousTitles.join(', ')}, el cuerpo técnico renovó votos para el ${seasonYear}.`
    : previousFinishPos
      ? `Después de cerrar en el #${previousFinishPos} el año pasado, el proyecto busca dar un paso más.`
      : `Con la base del año pasado consolidada, el equipo vuelve a la cancha con ritmo y memoria táctica.`;

  return [
    {
      id: `news-cont-1-${seasonYear}-${startDateISO}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: 'NotiIntercarreras UFRO · Oficial',
      title: `${userClub.nombre} inicia su temporada #${seasonsAtClub} con ${manager.name} en el banquillo`,
      body: `Continuidad en el campus Andrés Bello: ${manager.name} arranca un nuevo año académico al frente de ${userClub.nombre} en NOT F.C ${seasonYear}. ${resumeLine}`,
      dateISO: startDateISO,
      likes: 238,
      commentsCount: 41,
      tag: 'CONTINUIDAD',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        statHighlight: `TEMP. #${seasonsAtClub} · ${userClub.fanClubName.toUpperCase()}`,
      },
      comments: [
        {
          handle: fanHandle,
          text: `¡Vamos profe, ya nos conocemos! Con continuidad los procesos dan frutos 💪🔥`,
          likes: 37,
        },
        {
          handle: STUDENT_HANDLES[1],
          text: `Ojo con ${userClub.sigla} este ${seasonYear}, ya tienen base armada desde el año pasado.`,
          likes: 18,
        },
      ],
    },
    {
      id: `news-cont-2-${seasonYear}-${startDateISO}`,
      type: 'INSTAGRAM',
      handle: userHandle,
      authorLabel: `${userClub.nombre} · Instagram`,
      title: `Vuelve la pelota a ${userClub.stadiumName}: pretemporada ${seasonYear} en marcha`,
      body: `Regreso a los entrenamientos de lunes a viernes con el plantel base y nuevos mechones integrándose al sistema de ${manager.name}. #Continuidad #NotFC${seasonYear}`,
      dateISO: startDateISO,
      likes: 312,
      commentsCount: 52,
      tag: 'PRETEMPORADA',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        rivalSigla: topClub.sigla,
        rivalEscudo: topClub.escudo,
      },
    },
    {
      id: `news-cont-3-${seasonYear}-${startDateISO}`,
      type: 'NOTICIA',
      handle: '@deportesufro',
      authorLabel: 'Coordinación de Deportes UFRO',
      title: `Calendario académico UFRO ${seasonYear} publicado: partidos lunes a viernes`,
      body: `La temporada oficial respetará estrictamente los días hábiles del calendario lectivo UFRO, incluyendo las 2 semanas de receso académico en cada semestre (4 semanas libres al año).`,
      dateISO: startDateISO,
      likes: 289,
      commentsCount: 39,
      tag: 'CALENDARIO UFRO',
      visualMeta: {
        statHighlight: 'LUNES A VIERNES · 4 SEMANAS DE RECESO',
      },
    },
  ];
}

const STUDENT_HANDLES = [
  '@nico.ingufro',
  '@cami.kine27',
  '@seba.edfisica',
  '@vale.derechoufro',
  '@mati.comercial',
  '@fefa.medufro',
  '@benja.informatica',
  '@antonia.psico',
  '@diego.agro27',
  '@fran.odonto',
  '@tomas.const',
  '@cata.enfermeria',
];

function slugifyHandle(sigla: string): string {
  return sigla.toLowerCase().replace(/[^a-z0-9]/g, '') || 'ufro';
}

export function slugifyFanClubHandle(fanClubName?: string, fallbackSigla?: string): string {
  const clean = (fanClubName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  if (clean.length >= 3) return `@${clean.slice(0, 22)}`;
  return `@barra.${slugifyHandle(fallbackSigla ?? 'ufro')}`;
}

export function buildInitialNewsFeed(
  manager: DtManagerProfile,
  userClub: DtClub,
  allClubs: DtClub[],
  startDateISO: string
): DtNewsPost[] {
  const sameDiv = allClubs.filter(
    (c) => c.id !== userClub.id && c.divisionLevel === userClub.divisionLevel
  );
  const rival1 = sameDiv[0] ?? allClubs[0];
  const rival2 = sameDiv[1] ?? allClubs[1] ?? rival1;
  const topClub = [...allClubs].sort((a, b) => b.strengthOvr - a.strengthOvr)[0] ?? userClub;
  const div2Leader = allClubs.find((c) => c.divisionLevel === 2);
  const div3Leader = allClubs.find((c) => c.divisionLevel === 3);

  const userHandle = `@${slugifyHandle(userClub.sigla)}.ufro`;
  const fanHandle = slugifyFanClubHandle(userClub.fanClubName, userClub.sigla);
  const rivalHandle = `@${slugifyHandle(rival1?.sigla ?? 'ufro')}.oficial`;
  const topHandle = `@${slugifyHandle(topClub.sigla)}.ufro`;

  const posts: DtNewsPost[] = [
    {
      id: `news-init-1-${startDateISO}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: 'NotiIntercarreras UFRO · Oficial',
      title: `${userClub.nombre} presenta a ${manager.name} ante la expectativa de ${userClub.fanClubName}`,
      body: `Movida de impacto en el campus Andrés Bello: ${userClub.nombre} oficializó a ${manager.name} (${manager.career}) como nuevo Director Técnico para NOT F.C 2027. La dirigencia y ${userClub.fanClubName} esperan un equipo protagonista en ${userClub.stadiumName} desde la Fecha 1.`,
      dateISO: startDateISO,
      likes: 214,
      commentsCount: 36,
      tag: 'ÚLTIMO MINUTO',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        statHighlight: `PRESENTACIÓN OFICIAL · ${userClub.fanClubName.toUpperCase()}`,
      },
      comments: [
        {
          handle: fanHandle,
          text: `¡Bienvenido profe ${manager.name}! ${userClub.fanClubName} va a copar ${userClub.stadiumName} desde la fecha 1. ${userClub.fanChant}`,
          likes: 32,
        },
        {
          handle: STUDENT_HANDLES[3],
          text: `Veremos si le da el cuero cuando toque enfrentar a ${rival1?.sigla ?? 'los punteros'} 👀`,
          likes: 11,
        },
      ],
    },
    {
      id: `news-init-2-${startDateISO}`,
      type: 'INSTAGRAM',
      handle: userHandle,
      authorLabel: `${userClub.nombre} · Instagram`,
      title: `¡Arranca la era ${manager.name} en ${userClub.stadiumName}!`,
      body: `Postales del primer entrenamiento bajo la nueva dirección técnica. Trabajo táctico, pelota detenida y ${userClub.fanClubName} ya afinando bombos y lienzos para el debut. #NotFC #Intercarreras2027`,
      dateISO: startDateISO,
      likes: 289,
      commentsCount: 48,
      tag: 'POST OFICIAL',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        statHighlight: `ENTRENAMIENTO #1 · ${userClub.fanClubName.toUpperCase()}`,
      },
      comments: [
        {
          handle: fanHandle,
          text: `¡Con todo este semestre! ${userClub.fanClubName} siempre presente en la galería 🙌`,
          likes: 29,
        },
        {
          handle: STUDENT_HANDLES[1],
          text: `¡Vamos ${userClub.sigla} con todo este semestre! Presente en la galería 🙌`,
          likes: 24,
        },
        {
          handle: STUDENT_HANDLES[6],
          text: `Qué buena camiseta se sacaron esta temporada, ojalá acompañen los resultados 💪`,
          likes: 14,
        },
      ],
    },
    {
      id: `news-init-3-${startDateISO}`,
      type: 'COMENTARIO',
      handle: '@barra.campus.ufro',
      authorLabel: 'Hilo del Campus · Opinión',
      title: `¿Quién es el verdadero candidato al título 2027?`,
      body: `"Ojo con ${userClub.sigla} esta temporada, trajeron DT de ${manager.career} y dicen que están entrenando tres veces por semana. Aunque para mí ${topClub.nombre} sigue teniendo el plantel más pesado del campeonato 👀🔥"`,
      dateISO: startDateISO,
      likes: 138,
      commentsCount: 44,
      tag: 'DEBATE UFRO',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        rivalSigla: topClub.sigla,
        rivalEscudo: topClub.escudo,
      },
      comments: [
        {
          handle: STUDENT_HANDLES[2],
          text: `Todos los años inflan a los mismos y en Playoffs siempre aparece la sorpresa 😂`,
          likes: 31,
        },
        {
          handle: STUDENT_HANDLES[4],
          text: `Cuando lleguen las solemnes de junio vamos a ver quién tiene banca larga 📚⚽`,
          likes: 42,
        },
      ],
    },
    {
      id: `news-init-4-${startDateISO}`,
      type: 'NOTICIA',
      handle: '@deportesufro',
      authorLabel: 'Coordinación de Deportes UFRO',
      title: 'Formato 2027 confirmado: 3 Niveles, Copa de Facultad, Playoffs y Liguilla',
      body: `El primer semestre disputará 6 fechas de Fase Liga bajo sistema por niveles más Copa de Facultad. En el segundo semestre, Top 4 pasa directo a Cuartos, 5° al 12° van a Repechaje y la zona baja define la permanencia en Liguilla.`,
      dateISO: startDateISO,
      likes: 342,
      commentsCount: 61,
      tag: 'REGLAMENTO',
      visualMeta: {
        statHighlight: 'TOP 4 CUARTOS · 5°–12° REPECHAJE · LIGUILLA ASCENSO/DESCENSO',
      },
      comments: [
        {
          handle: STUDENT_HANDLES[5],
          text: `Brutal el repechaje del 5° al 12°, nadie se puede relajar ni una fecha`,
          likes: 18,
        },
      ],
    },
    {
      id: `news-init-5-${startDateISO}`,
      type: 'INSTAGRAM',
      handle: rivalHandle,
      authorLabel: `${rival1?.nombre ?? 'Rival Directo'} · Instagram`,
      title: `Pretemporada cerrada y mira puesta en el debut`,
      body: `Desde ${rival1?.carrera ?? 'la facultad'} avisan que no regalarán ningún punto en casa. "Queremos meternos entre los cuatro mejores sin pasar por el repechaje", declaró su capitán en la previa. #UFRO2027`,
      dateISO: startDateISO,
      likes: 176,
      commentsCount: 23,
      tag: 'RIVALES',
      visualMeta: {
        clubSigla: rival1?.sigla,
        clubEscudo: rival1?.escudo,
        clubColor: rival1?.primaryColor ?? '#707ef9',
        statHighlight: `OVR ${rival1?.strengthOvr ?? 65} · ${rival1?.sigla ?? 'RIV'}`,
      },
      comments: [
        {
          handle: STUDENT_HANDLES[7],
          text: `Contra ${userClub.sigla} se va a armar tremendo clásico de campus 🔥`,
          likes: 15,
        },
      ],
    },
    {
      id: `news-init-6-${startDateISO}`,
      type: 'COMENTARIO',
      handle: '@confesiones.ufro.deportes',
      authorLabel: 'Confesiones Intercarreras',
      title: 'El rumor del mercado antes de la Fecha 1',
      body: `"Escuché en los pastos centrales que hay varios cracks con ganas de cambiar de camiseta apenas se abra la ventana de julio. Si un club pone plata sobre la mesa y promete titularidad, se arma el bombazo del año 💸"`,
      dateISO: startDateISO,
      likes: 164,
      commentsCount: 39,
      tag: 'RUMORES',
      comments: [
        {
          handle: STUDENT_HANDLES[8],
          text: `Ojo con los cupos de externos y seleccionados UFRO, que después te los bloquea planilla 😅`,
          likes: 27,
        },
        {
          handle: STUDENT_HANDLES[9],
          text: `Pon a vender a los suplentes que no usas y te haces tremenda caja para julio`,
          likes: 19,
        },
      ],
    },
    {
      id: `news-init-7-${startDateISO}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: 'NotiIntercarreras · Análisis',
      title: `Radiografía táctica: así llegan los favoritos del campeonato`,
      body: `Con ${topClub.nombre} (OVR ${topClub.strengthOvr}) encabezando las proyecciones y ${rival2?.nombre ?? 'los escoltas'} al acecho, la diferencia estará en la rotación durante los meses de pruebas solemnes y en el manejo del camarín.`,
      dateISO: startDateISO,
      likes: 198,
      commentsCount: 31,
      tag: 'ANÁLISIS',
      visualMeta: {
        clubSigla: topClub.sigla,
        clubEscudo: topClub.escudo,
        clubColor: topClub.primaryColor,
        rivalSigla: rival2?.sigla,
        rivalEscudo: rival2?.escudo,
        statHighlight: `${topClub.sigla} OVR ${topClub.strengthOvr} vs ${rival2?.sigla ?? 'RIV'} OVR ${rival2?.strengthOvr ?? 64}`,
      },
      comments: [
        {
          handle: STUDENT_HANDLES[10],
          text: `Faltó mencionar a ${userClub.sigla}, se van a llevar una sorpresa cuando arranque la liga`,
          likes: 22,
        },
      ],
    },
    {
      id: `news-init-8-${startDateISO}`,
      type: 'INSTAGRAM',
      handle: topHandle,
      authorLabel: `${topClub.nombre} · Instagram`,
      title: `Nueva indumentaria y lista de buena fe confirmada`,
      body: `Presentamos el plantel oficial 2027 para defender el escudo en cada fecha. Gracias a toda la carrera por sumarse al financiamiento del uniforme. ¡Nos vemos en la cancha! #IntercarrerasUFRO`,
      dateISO: startDateISO,
      likes: 312,
      commentsCount: 52,
      tag: 'PLANTEL 2027',
      visualMeta: {
        clubSigla: topClub.sigla,
        clubEscudo: topClub.escudo,
        clubColor: topClub.primaryColor,
        statHighlight: `LISTA OFICIAL · TEMPORADA 2027`,
      },
      comments: [
        {
          handle: STUDENT_HANDLES[11],
          text: `Tremendo equipo armaron, a ver si aguantan el ritmo todo el año`,
          likes: 13,
        },
      ],
    },
    {
      id: `news-init-9-${startDateISO}`,
      type: 'COMENTARIO',
      handle: '@tercer.tiempo.ufro',
      authorLabel: 'Tribuna Universitaria',
      title: 'Clima en las galerías antes del pitazo inicial',
      body: `"Nada le gana a una tarde de Intercarreras con la galería llena, mate en mano y la barra cantando desde el calentamiento. Este 2027 promete ser el mejor torneo de los últimos años 🙌🏟️"`,
      dateISO: startDateISO,
      likes: 221,
      commentsCount: 33,
      tag: 'AMBIENTE',
      comments: [
        {
          handle: STUDENT_HANDLES[0],
          text: `Confirmo, la ${userClub.fanClubName} ya está organizando el recibimiento`,
          likes: 29,
        },
      ],
    },
  ];

  if (div2Leader && div3Leader) {
    posts.push({
      id: `news-init-10-${startDateISO}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: 'NotiIntercarreras · Ascenso',
      title: `Foco en Segunda y Tercera: ${div2Leader.sigla} y ${div3Leader.sigla} sueñan con subir`,
      body: `Todas las divisiones de Fútbol 7 Varones se juegan en paralelo fecha a fecha. Tanto el título directo como las liguillas de ascenso 1ª/2ª y 2ª/3ª prometen dramatismo hasta noviembre.`,
      dateISO: startDateISO,
      likes: 167,
      commentsCount: 25,
      tag: 'ASCENSO',
      visualMeta: {
        clubSigla: div2Leader.sigla,
        clubEscudo: div2Leader.escudo,
        clubColor: div2Leader.primaryColor,
        rivalSigla: div3Leader.sigla,
        rivalEscudo: div3Leader.escudo,
        statHighlight: 'PRIMERA · SEGUNDA · TERCERA EN SIMULTÁNEO',
      },
      comments: [
        {
          handle: STUDENT_HANDLES[3],
          text: `Qué bueno que se siga igual de cerca el ascenso, Segunda está brava este año`,
          likes: 16,
        },
      ],
    });
  }

  return posts;
}

export function buildPostMatchNews(
  match: DtMatch,
  home: DtClub,
  away: DtClub,
  userClubId: string
): DtNewsPost[] {
  const pen = match.penaltyShootout;
  const winnerSide: 'home' | 'away' | null =
    match.homeScore > match.awayScore
      ? 'home'
      : match.awayScore > match.homeScore
        ? 'away'
        : pen?.winnerSide ?? null;
  const draw = winnerSide === null;
  const winner = winnerSide === 'away' ? away : home;
  const loser = winnerSide === 'away' ? home : away;
  const userWon =
    (winnerSide === 'home' && match.homeClubId === userClubId) ||
    (winnerSide === 'away' && match.awayClubId === userClubId);
  const penTag = pen ? ` (${pen.homeScore}-${pen.awayScore} pen.)` : '';
  const scoreLabel = `${match.homeScore} - ${match.awayScore}${penTag}`;

  const userClub = home.id === userClubId ? home : away;
  const fanName = userClub.fanClubName || `Barra ${userClub.sigla}`;
  const fanHandle = slugifyFanClubHandle(fanName, userClub.sigla);
  const fanChant = userClub.fanChant || `¡Vamos ${userClub.sigla}!`;
  const venue = home.stadiumName || 'el campus UFRO';

  const headline = pen
    ? `¡INFARTO EN PENALES! ${winner.nombre} supera a ${loser.sigla} ${match.homeScore}-${match.awayScore} (${pen.homeScore}-${pen.awayScore} pen.)`
    : draw
      ? `Reparto de puntos: ${home.sigla} ${match.homeScore}-${match.awayScore} ${away.sigla}`
      : userWon
        ? `${winner.nombre} festeja con ${fanName} tras imponerse ${match.homeScore}-${match.awayScore} ante ${loser.sigla}`
        : `${winner.nombre} se impone ${match.homeScore}-${match.awayScore} ante ${loser.sigla}`;

  const formalBody = pen
    ? `Dramática definición desde los doce pasos en ${match.roundLabel} ante ${match.attendance} personas en ${venue}, con ${fanName} alentando sin parar. Tras igualar ${match.homeScore}-${match.awayScore} en el tiempo reglamentario, ${winner.nombre} mantuvo la calma en la tanda (${pen.homeScore}-${pen.awayScore}${pen.suddenDeath ? ' en muerte súbita' : ''}).`
    : draw
      ? `En una intensa jornada de ${match.roundLabel} con ${match.attendance} asistentes en ${venue} y gran ambiente de ${fanName}, ${home.nombre} y ${away.nombre} igualaron ${match.homeScore}-${match.awayScore}.${match.mvpPlayerName ? ` La figura del encuentro fue ${match.mvpPlayerName}.` : ''}`
      : `${winner.nombre} golpeó en el momento justo para quedarse con el triunfo (${match.homeScore}-${match.awayScore}) en ${match.roundLabel} en ${venue}.${match.mvpPlayerName ? ` ${match.mvpPlayerName} se robó los aplausos como figura del compromiso.` : ''} ${userWon ? `${fanName} desató una verdadera fiesta en las galerías.` : `${fanName} despidió al plantel pidiendo revancha la próxima fecha.`}`;

  const igBody = draw
    ? `¡Final del partido en ${venue}! Empate ${scoreLabel} ante ${home.id === userClubId ? away.nombre : home.nombre} en un duelo sumamente parejo. Gracias a ${fanName} y las ${match.attendance} personas que acompañaron. #NotFC`
    : userWon
      ? pen
        ? `¡CLASIFICAMOS EN PENALES! 🧤🔥 Empatamos ${match.homeScore}-${match.awayScore} y lo ganamos ${pen.homeScore}-${pen.awayScore} desde el punto penal en ${match.roundLabel}. ¡Locura total con ${fanName}! ${fanChant}`
        : `¡TRIUNFAZO DE ${winner.sigla.toUpperCase()}! 🔥 Victoria ${scoreLabel} en ${match.roundLabel}. Gran entrega del plantel${match.mvpPlayerName ? ` con ${match.mvpPlayerName} desatado` : ''} y fiesta total junto a ${fanName}. ${fanChant}`
      : pen
        ? `Final cruel desde los penales (${scoreLabel}) frente a ${winner.nombre}. Dejamos todo en cancha y agradecemos a ${fanName} por alentar hasta el último disparo. #NotFC`
        : `Final en cancha (${scoreLabel}). No se nos dio hoy frente a ${winner.nombre}, pero levantamos cabeza de inmediato junto a ${fanName}. ¡Gracias por el aguante! #NotFC`;

  const informalBody = userWon
    ? pen
      ? `"NO APTO PARA CARDÍACOS 😱🔥 Qué definición por penales de ${winner.sigla}, ${fanName} hizo temblar ${venue} en el último remate. ¡A seguir soñando!"`
      : `"LOCURA TOTAL en ${venue} 🔥 ${winner.sigla} jugando a otro ritmo hoy, el profe dio en el clavo con la táctica${match.mvpPlayerName ? ` y ${match.mvpPlayerName} jugó desnudo` : ''}. ¡${fanName} ya sueña con la copa!"`
    : draw
      ? `"Partido durísimo hoy entre ${home.sigla} y ${away.sigla}, estuvo para cualquiera en el cierre 😅. ${fanName} no dejó de cantar un solo minuto."`
      : pen
        ? `"Qué manera más dura de quedar fuera en penales para ${loser.sigla} 😭. Igual ${fanName} aplaudió de pie al plantel."`
        : `"Duro tropiezo hoy para ${loser.sigla}... ${fanName} salió pidiendo más garra y cambios antes para la próxima fecha. Igual queda torneo para dar vuelta esto."`;

  const baseComments: DtNewsComment[] = userWon
    ? [
        {
          handle: fanHandle,
          text: `¡FIESTA TOTAL DE ${fanName.toUpperCase()}! ${fanChant} 🔥🏆`,
          likes: 34 + (match.attendance % 28),
        },
        {
          handle: STUDENT_HANDLES[match.attendance % STUDENT_HANDLES.length],
          text: `${match.mvpPlayerName ? `${match.mvpPlayerName} merece citación a la selección UFRO ya` : `Partidazo de ${winner.sigla}, así da gusto ir a la cancha`} 🔥`,
          likes: 18 + (match.attendance % 25),
        },
        {
          handle: STUDENT_HANDLES[(match.attendance + 3) % STUDENT_HANDLES.length],
          text: `Tremendo planteamiento del DT hoy y cómo empujó ${fanName} desde la tribuna 👏`,
          likes: 11 + (match.attendance % 15),
        },
      ]
    : draw
      ? [
          {
            handle: fanHandle,
            text: `¡Punto peleado! ${fanName} siempre firme en ${venue}. ${fanChant}`,
            likes: 24 + (match.attendance % 18),
          },
          {
            handle: STUDENT_HANDLES[match.attendance % STUDENT_HANDLES.length],
            text: `Qué partidazo más apretado, en el último minuto casi lo gana cualquiera 😱`,
            likes: 14 + (match.attendance % 18),
          },
        ]
      : [
          {
            handle: fanHandle,
            text: `Duele perder así, pero ${fanName} en las malas mucho más. ¡A despertar en la próxima fecha! 💪`,
            likes: 27 + (match.attendance % 20),
          },
          {
            handle: STUDENT_HANDLES[match.attendance % STUDENT_HANDLES.length],
            text: `Faltó piernas en el segundo tiempo, hay que meter cambios más temprano profe 😅`,
            likes: 15 + (match.attendance % 17),
          },
        ];

  return [
    {
      id: `news-pm-1-${match.id}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: 'NotiIntercarreras · Crónica',
      title: headline,
      body: formalBody,
      dateISO: match.dateISO,
      likes: 125 + (match.attendance % 190),
      commentsCount: 20 + (match.attendance % 35),
      tag: match.competition.replace('_', ' '),
      visualMeta: {
        clubSigla: home.sigla,
        clubEscudo: home.escudo,
        clubColor: winner.primaryColor,
        rivalSigla: away.sigla,
        rivalEscudo: away.escudo,
        scoreLabel,
        statHighlight: match.mvpPlayerName ? `MVP: ${match.mvpPlayerName}` : `${match.attendance} asistentes`,
      },
      comments: baseComments,
    },
    {
      id: `news-pm-ig-${match.id}`,
      type: 'INSTAGRAM',
      handle: `@${slugifyHandle(userClub.sigla)}.ufro`,
      authorLabel: `${userClub.nombre} · Instagram`,
      title: `Postal post-partido: ${home.sigla} ${scoreLabel} ${away.sigla}`,
      body: igBody,
      dateISO: match.dateISO,
      likes: 165 + (match.attendance % 210),
      commentsCount: 28 + (match.attendance % 32),
      tag: 'POST PARTIDO',
      visualMeta: {
        clubSigla: home.sigla,
        clubEscudo: home.escudo,
        clubColor: userClub.primaryColor,
        rivalSigla: away.sigla,
        rivalEscudo: away.escudo,
        scoreLabel,
        statHighlight: `${fanName.toUpperCase()} · ${match.roundLabel.toUpperCase()}`,
      },
      comments: [
        {
          handle: fanHandle,
          text: userWon
            ? `¡Vamos ${userClub.sigla} carajo! ${fanName} nunca deja de creer 🙌`
            : `${fanName} sigue firme apoyando desde la galería, vamos equipo 💙`,
          likes: 31 + (match.attendance % 19),
        },
      ],
    },
    {
      id: `news-pm-2-${match.id}`,
      type: 'COMENTARIO',
      handle: '@memes.intercarreras',
      authorLabel: 'Reacciones en Redes UFRO',
      title: `Lo que dejó el ${home.sigla} vs ${away.sigla}`,
      body: informalBody,
      dateISO: match.dateISO,
      likes: 98 + (match.attendance % 165),
      commentsCount: 24 + (match.attendance % 30),
      tag: 'REDES UFRO',
      visualMeta: {
        clubSigla: home.sigla,
        clubEscudo: home.escudo,
        clubColor: winner.primaryColor,
        rivalSigla: away.sigla,
        rivalEscudo: away.escudo,
        scoreLabel,
      },
      comments: baseComments,
    },
  ];
}

/**
 * Generates organic daily/matchday campus buzz across ALL divisions:
 * big AI match upsets, top scorers, title race, relegation tension, transfer talk,
 * and humorous campus comments so the Central feed feels alive every week.
 */
export function buildDailyCampusPulsePost(
  state: DtCareerState,
  recentAiMatches: DtMatch[] = []
): DtNewsPost | null {
  const dateISO = state.currentDateISO;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;

  const seed =
    dateISO.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) +
    state.newsFeed.length * 13;

  // 1. Highlight a notable AI match from today (especially blowouts or other divisions)
  if (recentAiMatches.length > 0) {
    const standout = [...recentAiMatches].sort(
      (a, b) =>
        Math.abs(b.homeScore - b.awayScore) +
        (b.homeScore + b.awayScore) * 0.4 -
        (Math.abs(a.homeScore - a.awayScore) + (a.homeScore + a.awayScore) * 0.4)
    )[0];
    const h = state.clubs.find((c) => c.id === standout.homeClubId);
    const a = state.clubs.find((c) => c.id === standout.awayClubId);
    if (h && a) {
      const winner = standout.homeScore >= standout.awayScore ? h : a;
      const divTag = standout.divisionLevel
        ? getDivisionLabel(standout.divisionLevel, state.disciplineGroup === 'f7-h')
        : standout.competition;
      const scoreLabel = `${standout.homeScore} - ${standout.awayScore}`;
      return {
        id: `news-ai-${standout.id}`,
        type: seed % 2 === 0 ? 'NOTICIA' : 'INSTAGRAM',
        handle: seed % 2 === 0 ? '@notintercarreras' : `@${slugifyHandle(winner.sigla)}.ufro`,
        authorLabel:
          seed % 2 === 0
            ? `NotiIntercarreras · ${divTag}`
            : `${winner.nombre} · Instagram`,
        title:
          standout.homeScore === standout.awayScore
            ? `Empate eléctrico en ${divTag}: ${h.sigla} ${scoreLabel} ${a.sigla}`
            : `Golpe en ${divTag}: ${winner.nombre} festejó (${scoreLabel})`,
        body:
          standout.homeScore === standout.awayScore
            ? `En duelo paralelo de ${standout.roundLabel}, ${h.nombre} y ${a.nombre} repartieron puntos en un partido de ida y vuelta.${standout.mvpPlayerName ? ` Destacó ${standout.mvpPlayerName}.` : ''}`
            : `${winner.nombre} sumó un resultado clave en ${standout.roundLabel} y mete presión en la tabla de ${divTag}.${standout.mvpPlayerName ? ` Figura: ${standout.mvpPlayerName}.` : ''}`,
        dateISO,
        likes: 104 + (seed % 140),
        commentsCount: 16 + (seed % 29),
        tag: divTag.toUpperCase(),
        visualMeta: {
          clubSigla: h.sigla,
          clubEscudo: h.escudo,
          clubColor: winner.primaryColor,
          rivalSigla: a.sigla,
          rivalEscudo: a.escudo,
          scoreLabel,
          statHighlight: standout.roundLabel.toUpperCase(),
        },
        comments: [
          {
            handle: STUDENT_HANDLES[seed % STUDENT_HANDLES.length],
            text: `Tremendo resultado de ${winner.sigla}, se está poniendo buenísima la tabla 🔥`,
            likes: 12 + (seed % 18),
          },
          {
            handle: STUDENT_HANDLES[(seed + 4) % STUDENT_HANDLES.length],
            text: `Ojo con ${winner.sigla} si llega así a los Playoffs 👀`,
            likes: 8 + (seed % 14),
          },
        ],
      };
    }
  }

  // 2. General campus chatter, top scorer spotlight, transfer-listed rumors, or fan banter
  const topScorer = [...state.players]
    .filter((p) => p.teamId !== 'FREE_AGENT' && p.stats.goalsOrPoints > 0)
    .sort((a, b) => b.stats.goalsOrPoints - a.stats.goalsOrPoints)[0];

  const listedUserPlayer = state.players.find(
    (p) => p.teamId === userClub.id && p.transferListed
  );

  const variant = seed % 4;

  if (variant === 0 && listedUserPlayer) {
    return {
      id: `news-rumor-${listedUserPlayer.id}-${dateISO}`,
      type: 'NOTICIA',
      handle: '@mercado.intercarreras',
      authorLabel: 'Mercado UFRO · Rumores',
      title: `Varios clubes preguntan condiciones por ${listedUserPlayer.name}`,
      body: `Tras aparecer en la lista transferible de ${userClub.nombre}, representantes de clubes rivales ya consultan por la situación de ${listedUserPlayer.name} (${listedUserPlayer.position}, OVR ${listedUserPlayer.ovr}). Podrían llegar ofertas formales a la bandeja de notificaciones en los próximos días.`,
      dateISO,
      likes: 143 + (seed % 90),
      commentsCount: 27 + (seed % 21),
      tag: 'MERCADO',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        statHighlight: `${listedUserPlayer.name} · OVR ${listedUserPlayer.ovr} · ${formatClp(listedUserPlayer.marketValue)}`,
      },
      comments: [
        {
          handle: STUDENT_HANDLES[seed % STUDENT_HANDLES.length],
          text: `Si lo venden bien se arman un equipazo para la segunda rueda 💸`,
          likes: 17,
        },
      ],
    };
  }

  if (variant === 1 && topScorer) {
    const scorerClub = state.clubs.find((c) => c.id === topScorer.teamId);
    return {
      id: `news-scorer-${topScorer.id}-${dateISO}`,
      type: 'INSTAGRAM',
      handle: '@notintercarreras',
      authorLabel: 'NotiIntercarreras · Figuras',
      title: `${topScorer.name} lidera las estadísticas ofensivas del torneo`,
      body: `El referente de ${scorerClub?.nombre ?? 'la UFRO'} acumula ${topScorer.stats.goalsOrPoints} anotaciones en ${topScorer.stats.pj} partidos y suena fuerte como candidato al premio MVP del Campeonato Intercarreras ${state.seasonYear}.`,
      dateISO,
      likes: 205 + (seed % 110),
      commentsCount: 34 + (seed % 25),
      tag: 'FIGURA DEL TORNEO',
      visualMeta: {
        clubSigla: scorerClub?.sigla,
        clubEscudo: scorerClub?.escudo,
        clubColor: scorerClub?.primaryColor ?? '#707ef9',
        statHighlight: `${topScorer.stats.goalsOrPoints} ANOT. EN ${topScorer.stats.pj} PJ · OVR ${topScorer.ovr}`,
      },
      comments: [
        {
          handle: STUDENT_HANDLES[(seed + 1) % STUDENT_HANDLES.length],
          text: `Imparable ${topScorer.name.split(' ')[0]}, cuando agarra ritmo no lo frena nadie 🔥`,
          likes: 26,
        },
        {
          handle: STUDENT_HANDLES[(seed + 5) % STUDENT_HANDLES.length],
          text: `A marcarlo doble la próxima fecha jajaja`,
          likes: 14,
        },
      ],
    };
  }

  const fanHandle = slugifyFanClubHandle(userClub.fanClubName, userClub.sigla);
  const chatterTemplates = [
    {
      handle: fanHandle,
      authorLabel: `${userClub.fanClubName} · Barra Oficial`,
      title: `${userClub.fanClubName} calienta la previa en ${userClub.stadiumName}`,
      body: `"Entre bombos, papel picado y cánticos bajo la lluvia de Temuco, ${userClub.fanClubName} se roba todas las miradas en NOT F.C ${state.seasonYear}. ${userClub.fanChant}"`,
      tag: 'HINCHADA',
      c1: `Con lluvia en Temuco es cuando mejor se juega, nada de suspender 🌧️⚽`,
      c2: `${userClub.fanClubName} nunca falla, llueva o truene en ${userClub.stadiumName}`,
    },
    {
      handle: '@confesiones.ufro.deportes',
      authorLabel: 'Confesiones del Campus',
      title: 'Semana de solemnes vs entrenamientos nocturnos',
      body: `"El verdadero reto de ser DT en la UFRO no es la táctica: es lograr que lleguen todos a entrenar cuando hay prueba de Cálculo y Anatomía al día siguiente 😂📚"`,
      tag: 'VIDA UFRO',
      c1: `Real, en junio se nota altiro quién tiene el plantel más largo 😅`,
      c2: `Desde ${userClub.fanClubName} llevamos café y aguante al entrenamiento jajaja`,
    },
    {
      handle: '@barra.campus.ufro',
      authorLabel: 'Foro Intercarreras',
      title: `Expectativa de ${userClub.fanClubName} por el próximo cruce de ${userClub.sigla}`,
      body: `"Dicen que ${state.manager.name} estuvo probando variantes tácticas e instrucciones personalizadas toda la semana con ${userClub.nombre}. En ${userClub.stadiumName} ya se siente clima de definición."`,
      tag: 'PREVIA',
      c1: `Mientras el profe meta los ajustes tácticos a tiempo, confiamos 🙌`,
      c2: `${userClub.fanClubName} ya agotó entradas simbólicas para alentar a ${userClub.sigla} 🔥`,
    },
  ];
  const tpl = chatterTemplates[seed % chatterTemplates.length];

  return {
    id: `news-pulse-${dateISO}-${seed % 99}`,
    type: 'COMENTARIO',
    handle: tpl.handle,
    authorLabel: tpl.authorLabel,
    title: tpl.title,
    body: tpl.body,
    dateISO,
    likes: 88 + (seed % 140),
    commentsCount: 19 + (seed % 32),
    tag: tpl.tag,
    visualMeta: {
      clubSigla: userClub.sigla,
      clubEscudo: userClub.escudo,
      clubColor: userClub.primaryColor,
    },
    comments: [
      {
        handle: fanHandle,
        text: tpl.c2,
        likes: 22 + (seed % 18),
      },
      {
        handle: STUDENT_HANDLES[seed % STUDENT_HANDLES.length],
        text: tpl.c1,
        likes: 15 + (seed % 21),
      },
    ],
  };
}

export function applyChatReplyToState(
  state: DtCareerState,
  threadId: string,
  optionId: string,
  customCounterFee?: number
): DtCareerState {
  const thread = state.threads.find((t) => t.id === threadId);
  if (!thread || thread.resolved || !thread.replyOptions) return state;
  const chosen = thread.replyOptions.find((o) => o.id === optionId);
  if (!chosen) return state;

  let nextPlayers = [...state.players];
  let nextClubs = [...state.clubs];
  let nextNews = [...state.newsFeed];
  let nextPendingTransfers = [...state.pendingTransfers];
  let nextPromises: DtPlayerPromise[] = [...(state.promises ?? [])];
  let responseText = 'Entendido, profe. Quedo atento a las próximas decisiones.';
  let dtMessageText = chosen.previewText;
  let keepThreadOpen = false;
  let updatedOfferFee = thread.transferOfferFee;
  let updatedOfferRound = thread.transferOfferRound ?? 1;
  let updatedReplyOptions = thread.replyOptions;
  let nextManager = { ...state.manager };
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = nextClubs.find((c) => c.id === state.userClubId);

  // Incoming player loan request handling (Approve loan for minutes / Deny with promise / Deny firmly)
  if (thread.loanRequestClubId && thread.relatedPlayerId && userClub) {
    const loanPlayerIdx = nextPlayers.findIndex(
      (p) => p.id === thread.relatedPlayerId && p.teamId === userClub.id
    );
    const destClub = nextClubs.find((c) => c.id === thread.loanRequestClubId);
    if (loanPlayerIdx >= 0 && destClub) {
      const loanPlayer = nextPlayers[loanPlayerIdx];
      if (optionId === 'approve-loan') {
        const seasons = thread.loanRequestSeasons ?? 1;
        nextPlayers[loanPlayerIdx] = {
          ...loanPlayer,
          teamId: destClub.id,
          loanOriginClubId: userClub.id,
          loanedToClubId: destClub.id,
          loanSeasonsLeft: seasons,
          morale: Math.min(100, loanPlayer.morale + 10),
        };
        nextClubs = nextClubs.map((c) => {
          if (c.id === userClub.id) {
            const sq = nextPlayers.filter((p) => p.teamId === c.id);
            return {
              ...c,
              strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
              tactics: reconcileClubLineup(c.tactics, sq, state.disciplineGroup),
            };
          }
          if (c.id === destClub.id) {
            const sq = nextPlayers.filter((p) => p.teamId === c.id);
            return {
              ...c,
              strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
              tactics: reconcileClubLineup(c.tactics, sq, state.disciplineGroup),
            };
          }
          return c;
        });
        responseText = `¡Muchas gracias, profe! Voy a aprovechar cada minuto en ${destClub.nombre} para volver listo a pelear un puesto.`;
      } else if (optionId === 'deny-loan-minutes') {
        nextPlayers[loanPlayerIdx] = {
          ...loanPlayer,
          morale: Math.min(100, loanPlayer.morale + 3),
        };
        const deadlineDate = new Date(`${state.currentDateISO}T12:00:00Z`);
        deadlineDate.setUTCDate(deadlineDate.getUTCDate() + 35);
        nextPromises.push({
          id: `prom-loan-${loanPlayer.id}-${state.currentDateISO}`,
          playerId: loanPlayer.id,
          playerName: loanPlayer.name,
          type: 'KEY_MINUTES',
          label: 'Sumar minutos tras rechazar cesión',
          createdAtISO: state.currentDateISO,
          deadlineISO: deadlineDate.toISOString().slice(0, 10),
          targetStarts: 1,
          deliveredStarts: 0,
          targetAppearances: 2,
          deliveredAppearances: 0,
          status: 'ACTIVE',
        });
        responseText = 'Perfecto, profe. Confío en su palabra y voy a estar preparado cuando me toque entrar.';
      } else {
        nextPlayers[loanPlayerIdx] = {
          ...loanPlayer,
          morale: Math.max(15, loanPlayer.morale - 10),
        };
        responseText = 'Entiendo su decisión, aunque sigo pensando que salir a jugar me habría ayudado mucho.';
      }
      return {
        ...state,
        players: nextPlayers,
        clubs: nextClubs,
        promises: nextPromises,
        threads: state.threads.map((t) =>
          t.id === threadId
            ? {
                ...t,
                unread: false,
                resolved: true,
                messages: [
                  ...t.messages,
                  { id: `m-dt-${Date.now()}`, sender: 'DT', text: dtMessageText, dateISO: state.currentDateISO },
                  { id: `m-th-${Date.now() + 1}`, sender: 'THEM', text: responseText, dateISO: state.currentDateISO },
                ],
              }
            : t
        ),
      };
    }
  }

  // Incoming transfer offer handling (Accept / Dynamic Multi-Round Counter-Offer / Reject)
  if (
    thread.transferOfferClubId &&
    thread.transferOfferFee &&
    thread.relatedPlayerId &&
    userClub
  ) {
    const targetPlayer = nextPlayers.find(
      (p) => p.id === thread.relatedPlayerId && p.teamId === userClub.id
    );
    const buyerClub = nextClubs.find((c) => c.id === thread.transferOfferClubId);
    const fanHandle = slugifyFanClubHandle(userClub.fanClubName, userClub.sigla);
    const alreadyPendingSale = nextPendingTransfers.some(
      (tr) => !tr.completed && (tr.playerId === thread.relatedPlayerId || tr.swapPlayerId === thread.relatedPlayerId)
    );

    if (targetPlayer && buyerClub && !alreadyPendingSale) {
      const completeSale = (finalFee: number): { immediate: boolean; joinsOnDateISO: string } => {
        const openingWin = getOpeningTransferWindowDates(state.seasonYear);
        const openingStart = state.openingTransferWindowStartISO ?? openingWin.startISO;
        const openingEnd = state.openingTransferWindowEndISO ?? openingWin.endISO;
        const inOpening =
          state.currentDateISO >= openingStart && state.currentDateISO <= openingEnd;
        const inMidYear =
          state.currentDateISO >= state.transferWindowStartISO &&
          state.currentDateISO <= state.transferWindowEndISO;
        const inWindow = inOpening || inMidYear;

        if (!inWindow) {
          const joinsOnDateISO =
            state.currentDateISO < openingStart
              ? openingStart
              : state.currentDateISO < state.transferWindowStartISO
                ? state.transferWindowStartISO
                : getOpeningTransferWindowDates(state.seasonYear + 1).startISO;

          // Clear transferListed/wantToLeave while keeping player in squad until window opens
          nextPlayers = nextPlayers.map((p) =>
            p.id === targetPlayer.id
              ? {
                  ...p,
                  transferListed: false,
                  wantToLeave: false,
                }
              : p
          );

          nextClubs = nextClubs.map((c) => {
            if (c.id === userClub.id) {
              return { ...c, budget: c.budget + finalFee };
            }
            if (c.id === buyerClub.id) {
              return { ...c, budget: Math.max(0, c.budget - finalFee) };
            }
            return c;
          });

          const pendingSale: DtPendingTransfer = {
            id: `tr-sale-${Date.now()}-${targetPlayer.id}`,
            playerId: targetPlayer.id,
            playerName: targetPlayer.name,
            fromClubId: userClub.id,
            fromClubName: userClub.nombre,
            toClubId: buyerClub.id,
            toClubName: buyerClub.nombre,
            fee: finalFee,
            salary: targetPlayer.salary,
            role: targetPlayer.role,
            contractYears: 2,
            joinsOnDateISO,
            completed: false,
          };
          nextPendingTransfers = [...nextPendingTransfers, pendingSale];

          const preSalePost: DtNewsPost = {
            id: `news-presale-${targetPlayer.id}-${state.currentDateISO}`,
            type: 'INSTAGRAM',
            handle: '@notintercarreras',
            authorLabel: 'Mercado de Pases UFRO · Preacuerdo',
            title: `¡PREACUERDO DE VENTA! ${targetPlayer.name} pasará a ${buyerClub.sigla}`,
            body: `${userClub.nombre} acordó la venta de ${targetPlayer.name} (${targetPlayer.position}, OVR ${targetPlayer.ovr}) hacia ${buyerClub.nombre} por ${formatClp(finalFee)}. Seguirá jugando en ${userClub.sigla} hasta la apertura de la ventana de traspasos (${joinsOnDateISO}).`,
            dateISO: state.currentDateISO,
            likes: 176,
            commentsCount: 29,
            tag: 'PREACUERDO',
            visualMeta: {
              clubSigla: userClub.sigla,
              clubEscudo: userClub.escudo,
              clubColor: buyerClub.primaryColor,
              rivalSigla: buyerClub.sigla,
              rivalEscudo: buyerClub.escudo,
              statHighlight: `PARTE EL ${joinsOnDateISO} · ${formatClp(finalFee)}`,
            },
            comments: [
              {
                handle: fanHandle,
                text: `Buen negocio de ${userClub.sigla}, al menos lo disfrutamos hasta la ventana y ${userClub.fanClubName} ya pide reemplazo 💸`,
                likes: 24,
              },
            ],
          };
          nextNews = [preSalePost, ...nextNews].slice(0, 40);
          return { immediate: false, joinsOnDateISO };
        }

        // Inside Transfer Window: execute immediately and auto-replace departed starter in tactics
        const buyerDorsals = new Set(
          nextPlayers.filter((p) => p.teamId === buyerClub.id).map((p) => p.dorsal)
        );
        const nextDorsal = pickRealisticDorsal(targetPlayer.position, buyerDorsals, targetPlayer.dorsal);

        nextPlayers = nextPlayers.map((p) =>
          p.id === targetPlayer.id
            ? {
                ...p,
                teamId: buyerClub.id,
                dorsal: nextDorsal,
                isExternal: p.career !== buyerClub.carrera,
                transferListed: false,
                wantToLeave: false,
                morale: 84,
                contractYearsLeft: 2,
              }
            : p
        );

        nextClubs = nextClubs.map((c) => {
          if (c.id === userClub.id) {
            const updatedSquad = nextPlayers.filter((p) => p.teamId === c.id);
            return {
              ...c,
              budget: c.budget + finalFee,
              strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
              tactics: reconcileClubLineup(c.tactics, updatedSquad, state.disciplineGroup),
            };
          }
          if (c.id === buyerClub.id) {
            const updatedSquad = nextPlayers.filter((p) => p.teamId === c.id);
            return {
              ...c,
              budget: Math.max(0, c.budget - finalFee),
              strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
              tactics: reconcileClubLineup(c.tactics, updatedSquad, state.disciplineGroup),
            };
          }
          return c;
        });

        const salePost: DtNewsPost = {
          id: `news-sale-${targetPlayer.id}-${state.currentDateISO}`,
          type: 'INSTAGRAM',
          handle: '@notintercarreras',
          authorLabel: 'Mercado de Pases UFRO · Oficial',
          title: `¡VENTA CERRADA! ${targetPlayer.name} parte a ${buyerClub.sigla}`,
          body: `${userClub.nombre} concretó la transferencia de ${targetPlayer.name} (${targetPlayer.position}, OVR ${targetPlayer.ovr}) hacia ${buyerClub.nombre} por ${formatClp(finalFee)}. ${userClub.fanClubName} ya debate en redes a quién fichar con ese ingreso.`,
          dateISO: state.currentDateISO,
          likes: 192,
          commentsCount: 34,
          tag: 'TRASPASO OFICIAL',
          visualMeta: {
            clubSigla: userClub.sigla,
            clubEscudo: userClub.escudo,
            clubColor: buyerClub.primaryColor,
            rivalSigla: buyerClub.sigla,
            rivalEscudo: buyerClub.escudo,
            statHighlight: `TRASPASO: ${formatClp(finalFee)}`,
          },
          comments: [
            {
              handle: fanHandle,
              text: `Tremenda caja hizo ${userClub.sigla} con esa venta, desde ${userClub.fanClubName} esperamos un refuerzo de jerarquía 💸`,
              likes: 28,
            },
          ],
        };
        nextNews = [salePost, ...nextNews].slice(0, 40);
        return { immediate: true, joinsOnDateISO: state.currentDateISO };
      };

      if (chosen.tone === 'accept-offer') {
        const saleOutcome = completeSale(thread.transferOfferFee);
        responseText = saleOutcome.immediate
          ? `¡Trato cerrado! Hemos transferido ${formatClp(thread.transferOfferFee)} a la caja de ${userClub.nombre} y ${targetPlayer.name} ya se sumó a ${buyerClub.nombre}.`
          : `¡Preacuerdo cerrado! Transferimos ${formatClp(thread.transferOfferFee)} a la caja de ${userClub.nombre}. ${targetPlayer.name} seguirá en tu plantel y pasará a ${buyerClub.nombre} al abrir la ventana de traspasos (${saleOutcome.joinsOnDateISO}).`;
      } else if (chosen.tone === 'counter-offer') {
        const requestedFee = Math.max(
          thread.transferOfferFee + 5_000,
          Math.round(
            (customCounterFee ?? thread.transferOfferFee * 1.15) / 5_000
          ) * 5_000
        );
        dtMessageText = `Valoramos mucho a ${targetPlayer.name}. Solo aceptaríamos soltarlo si suben la oferta a ${formatClp(requestedFee)}.`;

        const buyerMaxWilling = Math.max(
          thread.transferOfferFee,
          Math.round(
            Math.min(
              Math.max(buyerClub.budget * 0.92, targetPlayer.marketValue * 1.24),
              targetPlayer.marketValue * 1.38
            ) / 5_000
          ) * 5_000
        );

        if (requestedFee <= buyerMaxWilling) {
          const saleOutcome = completeSale(requestedFee);
          responseText = saleOutcome.immediate
            ? `Negociación intensa, pero aceptamos tu contraoferta de ${formatClp(requestedFee)}. El dinero ya fue acreditado a ${userClub.nombre} y ${targetPlayer.name} es nuestro nuevo refuerzo.`
            : `Negociación intensa, pero aceptamos tu contraoferta de ${formatClp(requestedFee)}. Acreditamos el pago y ${targetPlayer.name} se sumará a ${buyerClub.nombre} en la ventana de traspasos (${saleOutcome.joinsOnDateISO}).`;
        } else if (updatedOfferRound < 3 && requestedFee <= buyerMaxWilling * 1.28) {
          // Buyer makes a genuine counter-bid halfway up!
          const raisedBid =
            Math.round(
              Math.min(
                buyerMaxWilling,
                (thread.transferOfferFee + requestedFee) / 2
              ) / 5_000
            ) * 5_000;
          const nextOffer = Math.max(thread.transferOfferFee + 5_000, raisedBid);
          keepThreadOpen = true;
          updatedOfferFee = nextOffer;
          updatedOfferRound += 1;
          updatedReplyOptions = [
            {
              id: `offer-acc-r${updatedOfferRound}`,
              label: `Aceptar nueva oferta (${formatClp(nextOffer)})`,
              tone: 'accept-offer',
              previewText: `Aceptamos la oferta mejorada de ${formatClp(nextOffer)} por ${targetPlayer.name}.`,
            },
            {
              id: `offer-cnt-r${updatedOfferRound}`,
              label: `Contraofertar nuevamente`,
              tone: 'counter-offer',
              previewText: `Pedimos una mejora adicional por ${targetPlayer.name}.`,
            },
            {
              id: `offer-rej-r${updatedOfferRound}`,
              label: 'Rechazar y retirar de la mesa',
              tone: 'reject-offer',
              previewText: `Gracias por mejorar la oferta, pero ${targetPlayer.name} se queda en ${userClub.nombre}.`,
            },
          ];
          responseText = `${formatClp(requestedFee)} se escapa un poco de nuestro tope, pero hacemos un esfuerzo: subimos nuestra oferta a ${formatClp(nextOffer)} (Ronda ${updatedOfferRound}/3). ¿Cerramos el trato?`;
        } else {
          responseText = `${formatClp(requestedFee)} excede nuestro presupuesto actual. Retiramos la oferta por ${targetPlayer.name}, aunque seguiremos atentos al mercado.`;
        }
      } else if (chosen.tone === 'reject-offer') {
        if (targetPlayer.wantToLeave) {
          nextPlayers = nextPlayers.map((p) =>
            p.id === targetPlayer.id
              ? { ...p, morale: Math.max(20, p.morale - 8) }
              : p
          );
        }
        responseText = `Respetamos la decisión de ${userClub.nombre}. Retiramos nuestra propuesta por ${targetPlayer.name}.`;
      }
    } else {
      responseText = 'El jugador ya no forma parte del plantel, por lo que cerramos esta negociación.';
    }
  } else if (chosen.effects && userClub) {
    const fx = chosen.effects;
    const costNeeded = fx.budgetDelta && fx.budgetDelta < 0 ? Math.abs(fx.budgetDelta) : 0;
    const canAfford = costNeeded === 0 || userClub.budget >= costNeeded;

    if (!canAfford) {
      responseText = `Revisamos la caja del club y hoy no alcanzamos a cubrir los ${formatClp(costNeeded)} requeridos (${formatClp(userClub.budget)} disponibles). Buscaremos una alternativa austera para no descuadrar el presupuesto.`;
      nextClubs = nextClubs.map((c) =>
        c.id === userClub.id
          ? {
              ...c,
              boardSatisfaction: Math.min(100, c.boardSatisfaction + 1),
            }
          : c
      );
    } else {
      if (
        fx.budgetDelta ||
        fx.boardDelta ||
        fx.fanDelta
      ) {
        nextClubs = nextClubs.map((c) =>
          c.id === userClub.id
            ? {
                ...c,
                budget: Math.max(0, c.budget + (fx.budgetDelta ?? 0)),
                boardSatisfaction: Math.max(
                  5,
                  Math.min(100, c.boardSatisfaction + (fx.boardDelta ?? 0))
                ),
                fanSatisfaction: Math.max(
                  5,
                  Math.min(100, c.fanSatisfaction + (fx.fanDelta ?? 0))
                ),
              }
            : c
        );
      }

      if (fx.reputationDelta) {
        nextManager = {
          ...nextManager,
          reputation: Math.max(10, Math.min(100, nextManager.reputation + fx.reputationDelta)),
        };
      }

      const hasPlayerEffect = Boolean(
        fx.squadMoraleDelta ||
          fx.squadFitnessDelta ||
          fx.playerMoraleDelta ||
          fx.playerFitnessDelta ||
          fx.playerOvrDelta ||
          fx.playerInjuredDaysDelta ||
          (fx.secondaryPlayerId && fx.secondaryPlayerMoraleDelta)
      );

      if (hasPlayerEffect) {
        nextPlayers = nextPlayers.map((p) => {
          if (p.teamId !== userClub.id) return p;
          let morale = p.morale;
          let fitness = p.fitness;
          let ovr = p.ovr;
          let injuredDaysRemaining = p.injuredDaysRemaining;

          if (fx.squadMoraleDelta) {
            morale = Math.max(15, Math.min(99, morale + fx.squadMoraleDelta));
          }
          if (fx.squadFitnessDelta) {
            fitness = Math.max(40, Math.min(100, fitness + fx.squadFitnessDelta));
          }
          if (thread.relatedPlayerId && p.id === thread.relatedPlayerId) {
            if (fx.playerMoraleDelta) {
              morale = Math.max(15, Math.min(99, morale + fx.playerMoraleDelta));
            }
            if (fx.playerFitnessDelta) {
              fitness = Math.max(40, Math.min(100, fitness + fx.playerFitnessDelta));
            }
            if (fx.playerOvrDelta) {
              ovr = Math.max(45, Math.min(Math.max(p.ovr, p.potential), p.ovr + fx.playerOvrDelta));
            }
            if (fx.playerInjuredDaysDelta) {
              injuredDaysRemaining = Math.max(0, injuredDaysRemaining + fx.playerInjuredDaysDelta);
            }
          }
          if (fx.secondaryPlayerId && p.id === fx.secondaryPlayerId && fx.secondaryPlayerMoraleDelta) {
            morale = Math.max(15, Math.min(99, morale + fx.secondaryPlayerMoraleDelta));
          }

          return {
            ...p,
            morale,
            fitness,
            ovr,
            injuredDaysRemaining,
          };
        });

        if (fx.playerOvrDelta) {
          nextClubs = nextClubs.map((c) =>
            c.id === userClub.id
              ? { ...c, strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount) }
              : c
          );
        }
      }

      if (fx.publishNews) {
        const fanHandle = slugifyFanClubHandle(userClub.fanClubName, userClub.sigla);
        const post: DtNewsPost = {
          id: `news-evt-${thread.id}-${chosen.id}`,
          type: fx.publishNews.type ?? 'NOTICIA',
          handle: '@notintercarreras',
          authorLabel: `${userClub.nombre} · Pulso UFRO`,
          title: fx.publishNews.title,
          body: fx.publishNews.body,
          dateISO: state.currentDateISO,
          likes: 118,
          commentsCount: 19,
          tag: fx.publishNews.tag,
          visualMeta: {
            clubSigla: userClub.sigla,
            clubEscudo: userClub.escudo,
            clubColor: userClub.primaryColor,
            statHighlight: fx.publishNews.statHighlight ?? `${userClub.sigla} · CAMPUS UFRO`,
          },
          comments: [
            {
              handle: fanHandle,
              text: `Atentos a las decisiones del cuerpo técnico en ${userClub.nombre} 👀`,
              likes: 17,
            },
          ],
        };
        nextNews = [post, ...nextNews].slice(0, 42);
      }

      responseText =
        fx.responseText ??
        'Recibido, profe. Tomamos nota de tu decisión y la aplicamos de inmediato en el club.';
    }
  } else if (thread.senderRole === 'JUGADOR' && thread.relatedPlayerId) {
    const target = nextPlayers.find((p) => p.id === thread.relatedPlayerId);
    if (target) {
      if (chosen.tone === 'friendly') {
        nextPlayers = nextPlayers.map((p) =>
          p.id === target.id
            ? { ...p, morale: Math.min(98, p.morale + 14), wantToLeave: false }
            : p
        );
        // When the DT promises minutes in a minutes-concern thread, create a real tracked promise
        const alreadyHasPromise = nextPromises.some(
          (pr) => pr.playerId === target.id && pr.status === 'ACTIVE'
        );
        if (thread.id.startsWith('thr-mins-') && !alreadyHasPromise) {
          const [y, m, d] = state.currentDateISO.split('-').map(Number);
          const dt = new Date(Date.UTC(y || 2027, (m || 1) - 1, d || 1));
          dt.setUTCDate(dt.getUTCDate() + 30);
          const deadlineISO = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
          const newPromise: DtPlayerPromise = {
            id: `prom-inbox-${target.id}-${state.currentDateISO}`,
            playerId: target.id,
            playerName: target.name,
            type: 'STARTER_STREAK',
            label: '2 titularidades este mes',
            createdAtISO: state.currentDateISO,
            deadlineISO,
            targetStarts: 2,
            deliveredStarts: 0,
            targetAppearances: 2,
            deliveredAppearances: 0,
            status: 'ACTIVE',
          };
          nextPromises = [newPromise, ...nextPromises].slice(0, 30);
          responseText =
            'Gracias por la confianza, profe. Tomo tu palabra (2 titularidades este mes) y voy a entrenar el doble para responder en cancha.';
        } else {
          responseText =
            'Gracias por la confianza, profe. Voy a entrenar el doble para responder en la cancha.';
        }
      } else if (chosen.tone === 'angry') {
        nextPlayers = nextPlayers.map((p) =>
          p.id === target.id
            ? { ...p, morale: Math.max(15, p.morale - 22), wantToLeave: true, transferListed: true }
            : p
        );
        responseText =
          'Si así son las cosas, prefiero buscar minutos en otro club. Pido que escuchen ofertas por mí.';
      } else if (chosen.tone === 'keep') {
        nextPlayers = nextPlayers.map((p) =>
          p.id === target.id
            ? {
                ...p,
                isSeleccionadoUfro: false,
                ufroCallupConflict: false,
                morale: Math.max(35, p.morale - 10),
              }
            : p
        );
        responseText =
          'Me duele bajarme de la selección UFRO este semestre, pero respeto mi compromiso con el club y me quedo.';
      } else if (chosen.tone === 'release') {
        nextPlayers = nextPlayers.map((p) =>
          p.id === target.id
            ? {
                ...p,
                teamId: 'FREE_AGENT',
                ufroCallupConflict: false,
                contractYearsLeft: 0,
              }
            : p
        );
        if (userClub) {
          nextClubs = nextClubs.map((c) => {
            if (c.id !== userClub.id) return c;
            const updatedSquad = nextPlayers.filter((p) => p.teamId === c.id);
            return {
              ...c,
              strengthOvr: getClubAverageOvr(nextPlayers, c.id, meta.startersCount),
              tactics: reconcileClubLineup(c.tactics, updatedSquad, state.disciplineGroup),
            };
          });
        }
        responseText =
          'Gracias por entender mi sueño de representar a la UFRO. Quedo como agente libre y les deseo lo mejor.';
      } else if (chosen.tone === 'exam-allow') {
        nextPlayers = nextPlayers.map((p) =>
          p.id === target.id
            ? {
                ...p,
                morale: Math.min(99, p.morale + 14),
                fitness: Math.min(100, p.fitness + 8),
                injuredDaysRemaining: Math.max(p.injuredDaysRemaining, 3),
              }
            : p
        );
        responseText =
          '¡Muchas gracias, profe! Se pasó de buena onda. Me saco un 6,5 en el certamen y el próximo partido corro por dos.';
      } else if (chosen.tone === 'exam-hybrid') {
        nextPlayers = nextPlayers.map((p) =>
          p.id === target.id
            ? {
                ...p,
                morale: Math.min(98, p.morale + 6),
                fitness: Math.max(60, p.fitness - 4),
              }
            : p
        );
        responseText =
          'Súper justo, profe. Paso un rato a repasar la táctica y sigo disponible para el fin de semana.';
      } else if (chosen.tone === 'exam-demand') {
        nextPlayers = nextPlayers.map((p) =>
          p.id === target.id
            ? {
                ...p,
                morale: Math.max(20, p.morale - 14),
                fitness: Math.max(48, p.fitness - 12),
              }
            : p
        );
        responseText =
          'Voy a ir igual porque estoy comprometido con el equipo, pero voy a llegar trasnochado y con poca energía.';
      }
    }
  } else if (thread.senderRole === 'BARRA' && userClub) {
    if (chosen.tone === 'friendly') {
      nextClubs = nextClubs.map((c) =>
        c.id === userClub.id
          ? { ...c, fanSatisfaction: Math.min(100, c.fanSatisfaction + 9) }
          : c
      );
      responseText = `¡Esa es la actitud, profe! El próximo partido ${userClub.fanClubName} revienta ${userClub.stadiumName} apoyando al equipo. ${userClub.fanChant}`;
    } else if (chosen.tone === 'angry') {
      nextClubs = nextClubs.map((c) =>
        c.id === userClub.id
          ? { ...c, fanSatisfaction: Math.max(10, c.fanSatisfaction - 14) }
          : c
      );
      responseText = `Ojalá los resultados te respalden, porque ${userClub.fanClubName} no perdona la soberbia.`;
    } else {
      nextClubs = nextClubs.map((c) =>
        c.id === userClub.id
          ? {
              ...c,
              fanSatisfaction: Math.min(100, c.fanSatisfaction + 3),
              boardSatisfaction: Math.min(100, c.boardSatisfaction + 3),
            }
          : c
      );
      responseText = `Respetamos tu postura, profe. Igual desde ${userClub.fanClubName} vamos a estar mirando de cerca el rendimiento en ${userClub.stadiumName}.`;
    }
  }

  const nextThreads = state.threads.map((t) => {
    if (t.id !== threadId) return t;
    return {
      ...t,
      unread: false,
      resolved: !keepThreadOpen,
      transferOfferFee: updatedOfferFee,
      transferOfferRound: updatedOfferRound,
      replyOptions: keepThreadOpen ? updatedReplyOptions : undefined,
      messages: [
        ...t.messages,
        {
          id: `m-dt-${Date.now()}`,
          sender: 'DT' as const,
          text: dtMessageText,
          dateISO: state.currentDateISO,
        },
        {
          id: `m-rep-${Date.now() + 1}`,
          sender: 'THEM' as const,
          text: responseText,
          dateISO: state.currentDateISO,
        },
      ],
    };
  });

  return {
    ...state,
    manager: nextManager,
    clubs: nextClubs,
    players: nextPlayers,
    pendingTransfers: nextPendingTransfers,
    promises: nextPromises,
    threads: nextThreads,
    newsFeed: nextNews,
  };
}

export interface ClubNegotiationResponse {
  accepted: boolean;
  rejectedForever: boolean;
  counterFee?: number;
  fairAsking?: number;
  patienceLeft?: number;
  message: string;
}

export function evaluateClubTransferOffer(params: {
  player: DtPlayer;
  sellingClub: DtClub;
  buyingClub: DtClub;
  offeredFee: number;
  sellOnPct?: number;
  bonusFee?: number;
  swapPlayer?: DtPlayer | null;
  round: number;
}): ClubNegotiationResponse {
  const {
    player,
    sellingClub,
    buyingClub,
    offeredFee,
    sellOnPct = 0,
    bonusFee = 0,
    swapPlayer = null,
    round,
  } = params;

  if (player.releaseClause && offeredFee >= player.releaseClause) {
    return {
      accepted: true,
      rejectedForever: false,
      patienceLeft: Math.max(0, 4 - round),
      message: `Han cubierto la cláusula de rescisión (${formatClp(player.releaseClause)}). No podemos retener a ${player.name}; pueden negociar directamente con el jugador.`,
    };
  }

  const importanceMult =
    player.role === 'Estrella'
      ? 1.32
      : player.role === 'Titular'
        ? 1.12
        : player.transferListed
          ? 0.82
          : 0.96;
  const divisionPremium =
    sellingClub.divisionLevel < buyingClub.divisionLevel ? 1.24 : 1.0;
  const fairAsking =
    Math.round((player.marketValue * importanceMult * divisionPremium) / 5_000) * 5_000;

  // Dynamic deal sweeteners: swap player, sell-on clause & performance bonus add perceived value for seller
  const swapValue = swapPlayer ? Math.round((swapPlayer.marketValue * 0.92) / 5_000) * 5_000 : 0;
  const sellOnValue = Math.round(fairAsking * (Math.min(25, Math.max(0, sellOnPct)) * 0.0065));
  const bonusValue = Math.round(Math.max(0, bonusFee) * 0.55);
  const effectiveOffer = offeredFee + swapValue + sellOnValue + bonusValue;
  const patienceLeft = Math.max(0, 4 - round);

  if (effectiveOffer >= fairAsking * 0.93) {
    const parts: string[] = [];
    if (swapPlayer) parts.push(`trueque por ${swapPlayer.name} (OVR ${swapPlayer.ovr})`);
    if (sellOnPct > 0) parts.push(`${sellOnPct}% futura venta`);
    if (bonusFee > 0) parts.push(`bono ${formatClp(bonusFee)}`);
    const extrasText = parts.length > 0 ? ` junto a ${parts.join(' + ')}` : '';
    return {
      accepted: true,
      rejectedForever: false,
      fairAsking,
      patienceLeft,
      message: `Aceptamos la propuesta de ${formatClp(offeredFee)}${extrasText} por ${player.name}. Tienen autorización para negociar su contrato.`,
    };
  }

  if (round >= 4 || effectiveOffer < fairAsking * 0.5) {
    return {
      accepted: false,
      rejectedForever: true,
      fairAsking,
      patienceLeft: 0,
      message: `La oferta está demasiado lejos de nuestra valoración (${formatClp(fairAsking)}). Damos por cerradas las conversaciones por ${player.name}.`,
    };
  }

  const remainingCashGap = Math.max(0, fairAsking - swapValue - sellOnValue - bonusValue);
  const counterFee = Math.max(
    offeredFee + 5_000,
    Math.round((((remainingCashGap + offeredFee) / 2) + fairAsking * 0.06) / 5_000) * 5_000
  );
  return {
    accepted: false,
    rejectedForever: false,
    counterFee,
    fairAsking,
    patienceLeft,
    message: `${player.name} es pieza clave en ${sellingClub.nombre}. ${
      swapPlayer || sellOnPct > 0 || bonusFee > 0
        ? 'Valoramos el paquete incluido, pero necesitamos'
        : 'No lo soltaremos por esa cifra; podríamos cerrar en'
    } ${formatClp(counterFee)} en efectivo (o incluir un jugador en trueque / % de futura venta).`,
  };
}

export interface PlayerNegotiationResponse {
  accepted: boolean;
  rejectedForever: boolean;
  counterSalary?: number;
  desiredRole?: DtPlayerRole;
  desiredYears?: number;
  patienceLeft?: number;
  message: string;
}

export function evaluatePlayerContractOffer(params: {
  player: DtPlayer;
  fromClubDivision: 1 | 2 | 3 | null;
  targetClub: DtClub;
  offeredSalary: number;
  offeredRole: DtPlayerRole;
  contractYears?: number;
  signingBonus?: number;
  releaseClause?: number;
  playoffsBonus?: number;
  titleBonus?: number;
  round: number;
  isRenewal: boolean;
}): PlayerNegotiationResponse {
  const {
    player,
    fromClubDivision,
    targetClub,
    offeredSalary,
    offeredRole,
    contractYears = 2,
    signingBonus = 0,
    releaseClause,
    playoffsBonus = 0,
    titleBonus = 0,
    round,
    isRenewal,
  } = params;

  const divisionDrop =
    fromClubDivision !== null && targetClub.divisionLevel > fromClubDivision;
  const desiredYears = player.age <= 20 ? 3 : player.age >= 24 ? 1 : 2;
  const patienceLeft = Math.max(0, 4 - round);

  const roleRank: Record<DtPlayerRole, number> = {
    Promesa: 1,
    Rotación: 2,
    Titular: 3,
    Estrella: 4,
  };
  const expectedRole: DtPlayerRole = computeExpectedPlayerRole({
    player,
    targetClub,
  });

  // Signing bonus & performance clauses (Playoffs / Title) offset semester salary demands directly
  const bonusSalaryCredit =
    Math.round(Math.max(0, signingBonus) * 0.36) +
    Math.round(Math.max(0, playoffsBonus) * 0.28) +
    Math.round(Math.max(0, titleBonus) * 0.18);
  const effectiveSalary = offeredSalary + bonusSalaryCredit;

  if (
    !isRenewal &&
    divisionDrop &&
    player.ovr >= targetClub.strengthOvr + 4 &&
    effectiveSalary < player.salary * 1.42
  ) {
    if (round >= 3) {
      return {
        accepted: false,
        rejectedForever: true,
        patienceLeft: 0,
        message: `Respeto a ${targetClub.nombre}, pero no quiero bajar de división en este momento de mi carrera universitaria.`,
      };
    }
    const demanded = Math.round((player.salary * 1.5) / 2_500) * 2_500;
    const dropRole: DtPlayerRole = player.age <= 20 && player.ovr < 70 ? 'Titular' : 'Estrella';
    return {
      accepted: false,
      rejectedForever: false,
      counterSalary: demanded,
      desiredRole: dropRole,
      desiredYears,
      patienceLeft,
      message: `Bajar de división es un riesgo para mí. Solo lo pensaría con rol de ${dropRole}, ${desiredYears} año(s) y ${formatClp(demanded)} (o un buen bono de firma / cláusulas por objetivos).`,
    };
  }

  const roleDiff = roleRank[offeredRole] - roleRank[expectedRole];
  const roleMult = roleDiff >= 1 ? 0.91 : roleDiff === 0 ? 1.0 : roleDiff === -1 ? 1.22 : 1.45;
  const yearsDiff = Math.abs(contractYears - desiredYears);
  const yearsMult =
    yearsDiff === 0
      ? 0.96
      : player.age >= 24 && contractYears >= 3
        ? 1.12
        : player.age <= 20 && contractYears >= 3
          ? 0.94
          : 1 + yearsDiff * 0.04;
  const clauseMult =
    releaseClause && releaseClause > Math.max(player.marketValue, 50_000) * 2.4 ? 1.07 : 1.0;
  const moraleFactor = isRenewal && player.wantToLeave ? 1.25 : 1.0;

  const expectedSalary =
    Math.round(
      (Math.max(player.salary, 20_000) *
        roleMult *
        yearsMult *
        clauseMult *
        moraleFactor *
        (divisionDrop ? 1.26 : 1.03)) /
        2_500
    ) * 2_500;

  if (effectiveSalary >= expectedSalary * 0.93 && roleDiff >= -1) {
    const extras: string[] = [];
    if (signingBonus > 0) extras.push(`bono firma ${formatClp(signingBonus)}`);
    if (playoffsBonus > 0) extras.push(`bono Playoffs ${formatClp(playoffsBonus)}`);
    if (titleBonus > 0) extras.push(`bono título ${formatClp(titleBonus)}`);
    const bonusNote = extras.length > 0 ? ` + ${extras.join(' · ')}` : '';
    return {
      accepted: true,
      rejectedForever: false,
      patienceLeft,
      message: isRenewal
        ? `¡Trato hecho, profe! Feliz de renovar con ${targetClub.nombre} por ${contractYears} temporada(s) como ${offeredRole} (${formatClp(offeredSalary)}${bonusNote}).`
        : `Me convence el proyecto de ${targetClub.nombre} y el ambiente de ${targetClub.fanClubName}. Acepto firmar por ${contractYears} año(s) como ${offeredRole} (${formatClp(offeredSalary)}${bonusNote}).`,
    };
  }

  if (round >= 4 || effectiveSalary < expectedSalary * 0.56) {
    return {
      accepted: false,
      rejectedForever: true,
      patienceLeft: 0,
      message: `No llegamos a acuerdo tras varias rondas. Siento que las condiciones no reflejan lo que puedo aportar al equipo.`,
    };
  }

  const counterSalary = Math.max(
    15_000,
    Math.round((expectedSalary - bonusSalaryCredit * 0.5) / 2_500) * 2_500
  );
  const roleHint =
    roleDiff < 0 ? ` un rol de ${expectedRole},` : '';
  const yearsHint =
    yearsDiff >= 2 ? ` idealmente ${desiredYears} año(s) de contrato,` : '';

  return {
    accepted: false,
    rejectedForever: false,
    counterSalary,
    desiredRole: expectedRole,
    desiredYears,
    patienceLeft,
    message: `Estamos cerca, pero busco${roleHint}${yearsHint} y al menos ${formatClp(counterSalary)} por semestre (puedes compensar mejorando el rol o agregando bonos por Playoffs/Título).`,
  };
}

export function buildFarewellLetter(state: DtCareerState): {
  title: string;
  body: string[];
  legacyRank: string;
} {
  const club = state.clubs.find((c) => c.id === state.userClubId);
  const m = state.manager;
  const totalMatches = m.totalWins + m.totalDraws + m.totalLosses;
  const winPct = totalMatches > 0 ? Math.round((m.totalWins / totalMatches) * 100) : 0;

  const legacyRank =
    m.titles.length >= 4 || winPct >= 72
      ? 'Leyenda Histórica de los Banquillos UFRO'
      : m.titles.length >= 2 || winPct >= 58
        ? 'Estratega Consagrado del Campus'
        : m.titles.length >= 1
          ? 'Director Técnico Campeón Intercarreras'
          : 'Referente Formativo Universitario';

  return {
    title: `Carta de Despedida — ${m.name}`,
    legacyRank,
    body: [
      `Estimado/a ${m.name}:`,
      `Al cerrar tu etapa académica en ${m.career} tras ${m.seasonsCompleted} temporada(s) en los banquillos del Campeonato Intercarreras UFRO, toda la comunidad de ${club?.nombre ?? 'tu club'} quiere agradecerte por tu entrega, liderazgo y pasión.`,
      `Bajo tu dirección se disputaron ${totalMatches} partidos oficiales (${m.totalWins} victorias, ${m.totalDraws} empates y ${m.totalLosses} derrotas — ${winPct}% de triunfos), conquistando ${m.titles.length} título(s) oficial(es) y dejando huella en ${m.clubsManaged.join(', ')}.`,
      `El partido de despedida frente a ${m.name} FC simboliza el cariño de los jugadores y las hinchadas que marcaron tu historia. Las canchas de la UFRO siempre serán tu casa.`,
    ],
  };
}

export function calculateCareerLeaderboardScore(state: DtCareerState): number {
  const m = state.manager;
  const club = state.clubs.find((c) => c.id === state.userClubId);
  const totalMatches = m.totalWins + m.totalDraws + m.totalLosses;
  const winRate = totalMatches > 0 ? Math.round((m.totalWins / totalMatches) * 100) : 0;

  const awardsBonus = (state.awardsHistory ?? []).reduce(
    (sum, a) => sum + (a.userAwardBonusPoints || 0),
    0
  );

  return buildDtScoreBreakdown({
    titlesCount: m.titles.length,
    wins: m.totalWins,
    draws: m.totalDraws,
    losses: m.totalLosses,
    winRate,
    reputation: m.reputation,
    seasonsCompleted: m.seasonsCompleted,
    boardSatisfaction: club?.boardSatisfaction ?? 60,
    awardsBonusPoints: awardsBonus,
  }).score;
}

export function getIsoWeekKey(date: Date = new Date()): string {
  return getChileWeekInfo(date).weekKey;
}

export function buildDtLeaderboardRecord(
  state: DtCareerState,
  uid: string,
  now: Date = new Date()
): DtCareerLeaderboardRecord {
  const m = state.manager;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const totalMatches = m.totalWins + m.totalDraws + m.totalLosses;
  const winRate = totalMatches > 0 ? Math.round((m.totalWins / totalMatches) * 100) : 0;
  const seasonsCompleted = Math.max(1, m.seasonsCompleted);

  const awardsWon: Array<{ seasonYear: number; label: string; recipient: string }> = [];
  let awardsBonusPoints = 0;
  for (const a of state.awardsHistory ?? []) {
    awardsBonusPoints += a.userAwardBonusPoints || 0;
    if (a.mvp?.isUserClub) {
      awardsWon.push({ seasonYear: a.seasonYear, label: 'MVP de la Temporada', recipient: a.mvp.playerName });
    }
    if (a.topScorer?.isUserClub) {
      awardsWon.push({ seasonYear: a.seasonYear, label: 'Goleador/a', recipient: a.topScorer.playerName });
    }
    if (a.bestDefender?.isUserClub) {
      awardsWon.push({ seasonYear: a.seasonYear, label: 'Mejor Defensa', recipient: a.bestDefender.playerName });
    }
    if (a.bestYoungster?.isUserClub) {
      awardsWon.push({ seasonYear: a.seasonYear, label: 'Mejor Joven', recipient: a.bestYoungster.playerName });
    }
    if (a.bestManagerName && a.bestManagerName.toLowerCase() === m.name.toLowerCase()) {
      awardsWon.push({ seasonYear: a.seasonYear, label: 'Mejor DT del Año', recipient: m.name });
    }
    const userToty = (a.toty ?? []).filter((t) => t.isUserClub);
    if (userToty.length > 0) {
      awardsWon.push({
        seasonYear: a.seasonYear,
        label: `${userToty.length} en el XI Ideal TOTY`,
        recipient: userToty.map((t) => t.playerName).join(', ').slice(0, 80),
      });
    }
  }

  const indexResult = buildDtScoreBreakdown({
    titlesCount: m.titles.length,
    wins: m.totalWins,
    draws: m.totalDraws,
    losses: m.totalLosses,
    winRate,
    reputation: m.reputation,
    seasonsCompleted: m.seasonsCompleted,
    boardSatisfaction: userClub?.boardSatisfaction ?? 60,
    awardsBonusPoints,
    awardsCount: awardsWon.length,
  });

  const goalsFor = (state.seasonHistory ?? []).reduce((sum, s) => sum + (s.goalsFor || 0), 0);
  const goalsAgainst = (state.seasonHistory ?? []).reduce((sum, s) => sum + (s.goalsAgainst || 0), 0);
  const week = getChileWeekInfo(now);

  const summaryText = buildDtCareerSummaryText({
    managerName: m.name,
    clubName: userClub?.nombre ?? 'Club UFRO',
    disciplineLabel: meta.label,
    seasonsCompleted,
    titlesCount: m.titles.length,
    wins: m.totalWins,
    draws: m.totalDraws,
    losses: m.totalLosses,
    winRate,
    reputation: m.reputation,
    clubsCount: m.clubsManaged.length,
  });

  return {
    id: state.id,
    uid,
    managerName: m.name.slice(0, 60),
    gender: m.gender.slice(0, 24),
    career: m.career.slice(0, 90),
    disciplineKey: state.disciplineGroup,
    disciplineLabel: meta.label,
    clubName: (userClub?.nombre ?? 'Club UFRO').slice(0, 80),
    clubSigla: (userClub?.sigla ?? 'UFRO').slice(0, 8),
    clubEscudo: userClub?.escudo ?? '',
    seasonsCompleted,
    titlesCount: m.titles.length,
    wins: m.totalWins,
    draws: m.totalDraws,
    losses: m.totalLosses,
    winRate,
    reputation: m.reputation,
    score: indexResult.score,
    careerIndex: indexResult.careerIndex,
    indexTier: indexResult.indexTier,
    scoreBreakdown: indexResult.breakdown,
    summaryText: summaryText.slice(0, 420),
    boardSatisfaction: userClub?.boardSatisfaction ?? 60,
    awardsBonusPoints,
    awardsCount: awardsWon.length,
    titles: m.titles.slice(0, 40).map((t) => ({
      id: t.id.slice(0, 60),
      name: t.title.slice(0, 100),
      year: t.seasonYear,
      clubName: t.clubName.slice(0, 80),
    })),
    clubsManaged: m.clubsManaged.slice(0, 15).map((c) => c.slice(0, 80)),
    awardsWon: awardsWon.slice(0, 24),
    goalsFor,
    goalsAgainst,
    scenarioId: state.scenarioId,
    seasonHistory: (state.seasonHistory ?? []).slice(-12).map((s) => ({
      seasonYear: s.seasonYear,
      clubName: s.clubName.slice(0, 80),
      clubSigla: s.clubSigla.slice(0, 8),
      divisionLevel: s.divisionLevel,
      leaguePosition: s.leaguePosition,
      wins: s.wins,
      draws: s.draws,
      losses: s.losses,
      titlesWon: (s.titlesWon ?? []).slice(0, 5).map((t) => t.slice(0, 80)),
      promoted: Boolean(s.promoted),
      relegated: Boolean(s.relegated),
    })),
    weekKey: week.weekKey,
    createdAt: now.toISOString(),
  };
}
