import {
  EXPECTATION_LABELS,
  type DtCareerState,
  type DtChatThread,
  type DtClub,
  type DtManagerProfile,
  type DtMatch,
  type DtNewsComment,
  type DtNewsPost,
  type DtPlayer,
  type DtPlayerRole,
} from './types';
import { formatClp, getDivisionLabel } from './clubValuation';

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
  const rivalHandle = `@${slugifyHandle(rival1?.sigla ?? 'ufro')}.oficial`;
  const topHandle = `@${slugifyHandle(topClub.sigla)}.ufro`;

  const posts: DtNewsPost[] = [
    {
      id: `news-init-1-${startDateISO}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: 'NotiIntercarreras UFRO · Oficial',
      title: `${userClub.nombre} presenta oficialmente a ${manager.name} en el banquillo`,
      body: `Movida de impacto en el campus Andrés Bello: ${userClub.nombre} oficializó a ${manager.name} (${manager.career}) como nuevo Director Técnico para el Intercarreras 2027. La dirigencia espera un equipo protagonista desde la Fecha 1.`,
      dateISO: startDateISO,
      likes: 214,
      commentsCount: 36,
      tag: 'ÚLTIMO MINUTO',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        statHighlight: `OVR ${userClub.strengthOvr} · Presupuesto ${formatClp(userClub.budget)}`,
      },
      comments: [
        {
          handle: STUDENT_HANDLES[0],
          text: `Por fin le meten seriedad al banquillo de ${userClub.sigla}, este año se pelea arriba 🔥`,
          likes: 19,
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
      title: `¡Arranca la era ${manager.name} en la cancha sintética!`,
      body: `Postales del primer entrenamiento bajo la nueva dirección técnica. Trabajo táctico, pelota detenida y la ${userClub.fanClubName} ya afinando bombos y lienzos para el debut. #Intercarreras2027 #UFRO`,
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

  const headline = pen
    ? `¡INFARTO EN PENALES! ${winner.nombre} supera a ${loser.sigla} ${match.homeScore}-${match.awayScore} (${pen.homeScore}-${pen.awayScore} pen.)`
    : draw
      ? `Reparto de puntos: ${home.sigla} ${match.homeScore}-${match.awayScore} ${away.sigla}`
      : `${winner.nombre} se impone ${match.homeScore}-${match.awayScore} ante ${loser.sigla}`;

  const formalBody = pen
    ? `Dramática definición desde los doce pasos en ${match.roundLabel} ante ${match.attendance} personas en la UFRO. Tras igualar ${match.homeScore}-${match.awayScore} en el tiempo reglamentario, ${winner.nombre} mantuvo la calma en la tanda (${pen.homeScore}-${pen.awayScore}${pen.suddenDeath ? ' en muerte súbita' : ''}) para avanzar de fase.`
    : draw
      ? `En una intensa jornada de ${match.roundLabel} con ${match.attendance} asistentes en las galerías de la UFRO, ${home.nombre} y ${away.nombre} igualaron ${match.homeScore}-${match.awayScore}.${match.mvpPlayerName ? ` La figura del encuentro fue ${match.mvpPlayerName}.` : ''}`
      : `${winner.nombre} golpeó en el momento justo para quedarse con el triunfo (${match.homeScore}-${match.awayScore}) en ${match.roundLabel}.${match.mvpPlayerName ? ` ${match.mvpPlayerName} se robó los aplausos como figura del compromiso.` : ''}`;

  const igBody = draw
    ? `¡Final del partido en la UFRO! Empate ${scoreLabel} ante ${home.id === userClubId ? away.nombre : home.nombre} en un duelo sumamente parejo. Gracias a las ${match.attendance} personas que acompañaron. #Intercarreras2027`
    : userWon
      ? pen
        ? `¡CLASIFICAMOS EN PENALES! 🧤🔥 Empatamos ${match.homeScore}-${match.awayScore} y lo ganamos ${pen.homeScore}-${pen.awayScore} desde el punto penal en ${match.roundLabel}. ¡Locura total en la UFRO! #VamosUFRO`
        : `¡TRIUNFAZO DE ${winner.sigla.toUpperCase()}! 🔥 Victoria ${scoreLabel} en ${match.roundLabel}. Gran entrega del plantel${match.mvpPlayerName ? ` con ${match.mvpPlayerName} desatado` : ''} y fiesta total con la hinchada. #VamosUFRO`
      : pen
        ? `Final cruel desde los penales (${scoreLabel}) frente a ${winner.nombre}. Dejamos todo en cancha y agradecemos a la barra por alentar hasta el último disparo. #Intercarreras`
        : `Final en cancha (${scoreLabel}). No se nos dio hoy frente a ${winner.nombre}, pero levantamos cabeza de inmediato pensando en la próxima fecha. ¡Gracias por el aguante! #Intercarreras`;

  const informalBody = userWon
    ? pen
      ? `"NO APTO PARA CARDÍACOS 😱🔥 Qué definición por penales de ${winner.sigla}, la galería se vino abajo en el último remate. ¡A seguir soñando!"`
      : `"LOCURA TOTAL en la cancha 🔥 ${winner.sigla} jugando a otro ritmo hoy, el profe dio en el clavo con la táctica${match.mvpPlayerName ? ` y ${match.mvpPlayerName} jugó desnudo` : ''}. ¡Se ilusiona la carrera entera!"`
    : draw
      ? `"Partido durísimo hoy entre ${home.sigla} y ${away.sigla}, estuvo para cualquiera en el cierre 😅. Cada punto va a valer oro cuando se cierre la tabla."`
      : pen
        ? `"Qué manera más dura de quedar fuera en penales para ${loser.sigla} 😭. Igual dejaron el alma en la cancha."`
        : `"Duro tropiezo hoy para ${loser.sigla}... la barra salió pidiendo más garra y cambios antes para la próxima fecha. Igual queda torneo para dar vuelta esto."`;

  const baseComments: DtNewsComment[] = userWon
    ? [
        {
          handle: STUDENT_HANDLES[match.attendance % STUDENT_HANDLES.length],
          text: `${match.mvpPlayerName ? `${match.mvpPlayerName} merece citación a la selección UFRO ya` : `Partidazo de ${winner.sigla}, así da gusto ir a la cancha`} 🔥`,
          likes: 18 + (match.attendance % 25),
        },
        {
          handle: STUDENT_HANDLES[(match.attendance + 3) % STUDENT_HANDLES.length],
          text: `Tremendo planteamiento del DT hoy, neutralizaron todo lo de ${loser.sigla} 👏`,
          likes: 11 + (match.attendance % 15),
        },
      ]
    : draw
      ? [
          {
            handle: STUDENT_HANDLES[match.attendance % STUDENT_HANDLES.length],
            text: `Qué partidazo más apretado, en el último minuto casi lo gana cualquiera 😱`,
            likes: 14 + (match.attendance % 18),
          },
          {
            handle: STUDENT_HANDLES[(match.attendance + 5) % STUDENT_HANDLES.length],
            text: `Con este empate se prende toda la tabla de posiciones`,
            likes: 9 + (match.attendance % 12),
          },
        ]
      : [
          {
            handle: STUDENT_HANDLES[match.attendance % STUDENT_HANDLES.length],
            text: `Faltó piernas en el segundo tiempo, hay que meter cambios más temprano profe 😅`,
            likes: 15 + (match.attendance % 17),
          },
          {
            handle: STUDENT_HANDLES[(match.attendance + 4) % STUDENT_HANDLES.length],
            text: `A no bajar los brazos ${loser.sigla}, en la vuelta se cobra revancha 💪`,
            likes: 12 + (match.attendance % 14),
          },
        ];

  const userClub = home.id === userClubId ? home : away;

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
        statHighlight: match.roundLabel.toUpperCase(),
      },
      comments: [
        {
          handle: STUDENT_HANDLES[(match.attendance + 2) % STUDENT_HANDLES.length],
          text: userWon
            ? `¡Vamos ${userClub.sigla} carajo! Gran victoria hoy 🙌`
            : `Seguimos firmes apoyando desde la galería, vamos equipo 💙`,
          likes: 21 + (match.attendance % 19),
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

  const chatterTemplates = [
    {
      handle: '@tercer.tiempo.ufro',
      authorLabel: 'Comentarios del Campus',
      title: '¿Quién tiene la mejor barra del Intercarreras?',
      body: `"Entre bombos, papel picado y cánticos bajo la lluvia de Temuco, la ${userClub.fanClubName} se ha robado varias postales este semestre. ¡Se nota cuando un equipo juega con su carrera detrás!"`,
      tag: 'HINCHADA',
      c1: `Con lluvia en Temuco es cuando mejor se juega, nada de suspender 🌧️⚽`,
      c2: `La ${userClub.fanClubName} nunca falla, llueva o truene`,
    },
    {
      handle: '@confesiones.ufro.deportes',
      authorLabel: 'Confesiones del Campus',
      title: 'Semana de solemnes vs entrenamientos nocturnos',
      body: `"El verdadero reto de ser DT en la UFRO no es la táctica: es lograr que lleguen todos a entrenar cuando hay prueba de Cálculo y Anatomía al día siguiente 😂📚"`,
      tag: 'VIDA UFRO',
      c1: `Real, en junio se nota altiro quién tiene el plantel más largo 😅`,
      c2: `Primero el partido, después se trasnocha estudiando jajaja`,
    },
    {
      handle: '@barra.campus.ufro',
      authorLabel: 'Foro Intercarreras',
      title: `Expectativa por el próximo cruce de ${userClub.sigla}`,
      body: `"Dicen que ${state.manager.name} estuvo probando variantes tácticas toda la semana con ${userClub.nombre}. En las canchas del campus ya se siente clima de definición."`,
      tag: 'PREVIA',
      c1: `Mientras no saquen al goleador al descanso todo bien 🙌`,
      c2: `Se viene partidazo este fin de semana en el campus`,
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
        handle: STUDENT_HANDLES[seed % STUDENT_HANDLES.length],
        text: tpl.c1,
        likes: 15 + (seed % 21),
      },
      {
        handle: STUDENT_HANDLES[(seed + 6) % STUDENT_HANDLES.length],
        text: tpl.c2,
        likes: 11 + (seed % 16),
      },
    ],
  };
}

export function applyChatReplyToState(
  state: DtCareerState,
  threadId: string,
  optionId: string
): DtCareerState {
  const thread = state.threads.find((t) => t.id === threadId);
  if (!thread || thread.resolved || !thread.replyOptions) return state;
  const chosen = thread.replyOptions.find((o) => o.id === optionId);
  if (!chosen) return state;

  let nextPlayers = [...state.players];
  let nextClubs = [...state.clubs];
  let nextNews = [...state.newsFeed];
  let responseText = 'Entendido, profe. Quedo atento a las próximas decisiones.';
  const userClub = nextClubs.find((c) => c.id === state.userClubId);

  // Incoming transfer offer handling (Accept / Counter +15% / Reject)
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

    if (targetPlayer && buyerClub) {
      const completeSale = (finalFee: number) => {
        const buyerDorsals = new Set(
          nextPlayers.filter((p) => p.teamId === buyerClub.id).map((p) => p.dorsal)
        );
        let nextDorsal = targetPlayer.dorsal;
        while (buyerDorsals.has(nextDorsal)) nextDorsal = (nextDorsal % 99) + 1;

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
            return {
              ...c,
              budget: c.budget + finalFee,
              tactics: {
                ...c.tactics,
                starterIds: c.tactics.starterIds.filter((id) => id !== targetPlayer.id),
                benchIds: c.tactics.benchIds.filter((id) => id !== targetPlayer.id),
              },
            };
          }
          if (c.id === buyerClub.id) {
            return {
              ...c,
              budget: Math.max(0, c.budget - finalFee),
              tactics: {
                ...c.tactics,
                benchIds: c.tactics.benchIds.includes(targetPlayer.id)
                  ? c.tactics.benchIds
                  : [...c.tactics.benchIds, targetPlayer.id],
              },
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
          body: `${userClub.nombre} concretó la transferencia de ${targetPlayer.name} (${targetPlayer.position}, OVR ${targetPlayer.ovr}) hacia ${buyerClub.nombre} por ${formatClp(finalFee)}. El monto ya ingresó a las arcas del club.`,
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
              handle: STUDENT_HANDLES[2],
              text: `Tremenda caja hizo ${userClub.sigla} con esa venta, ahora a traer un refuerzo 💸`,
              likes: 19,
            },
          ],
        };
        nextNews = [salePost, ...nextNews].slice(0, 40);
      };

      if (chosen.tone === 'accept-offer') {
        completeSale(thread.transferOfferFee);
        responseText = `¡Trato cerrado! Hemos transferido ${formatClp(thread.transferOfferFee)} a la caja de ${userClub.nombre} y ${targetPlayer.name} ya se sumó a ${buyerClub.nombre}.`;
      } else if (chosen.tone === 'counter-offer') {
        const counterFee =
          Math.round((thread.transferOfferFee * 1.15) / 5_000) * 5_000;
        const canAfford = buyerClub.budget >= counterFee * 0.75 || counterFee <= targetPlayer.marketValue * 1.12;
        if (canAfford) {
          completeSale(counterFee);
          responseText = `Negociación dura, pero aceptamos tu contraoferta de ${formatClp(counterFee)}. El dinero ya fue acreditado a ${userClub.nombre} y ${targetPlayer.name} es nuestro nuevo refuerzo.`;
        } else {
          responseText = `${formatClp(counterFee)} se escapa de nuestro presupuesto actual. Retiramos la oferta por ${targetPlayer.name}, aunque seguiremos atentos al mercado.`;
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
  } else if (thread.senderRole === 'JUGADOR' && thread.relatedPlayerId) {
    const target = nextPlayers.find((p) => p.id === thread.relatedPlayerId);
    if (target) {
      if (chosen.tone === 'friendly') {
        nextPlayers = nextPlayers.map((p) =>
          p.id === target.id
            ? { ...p, morale: Math.min(98, p.morale + 14), wantToLeave: false }
            : p
        );
        responseText =
          'Gracias por la confianza, profe. Voy a entrenar el doble para responder en la cancha.';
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
          nextClubs = nextClubs.map((c) =>
            c.id === userClub.id
              ? {
                  ...c,
                  tactics: {
                    ...c.tactics,
                    starterIds: c.tactics.starterIds.filter((id) => id !== target.id),
                    benchIds: c.tactics.benchIds.filter((id) => id !== target.id),
                  },
                }
              : c
          );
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
      responseText =
        '¡Esa es la actitud, profe! El próximo partido reventamos la galería apoyando al equipo.';
    } else if (chosen.tone === 'angry') {
      nextClubs = nextClubs.map((c) =>
        c.id === userClub.id
          ? { ...c, fanSatisfaction: Math.max(10, c.fanSatisfaction - 14) }
          : c
      );
      responseText =
        'Ojalá los resultados te respalden, porque la hinchada no perdona la soberbia.';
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
      responseText =
        'Respetamos tu postura, profe. Igual vamos a estar mirando de cerca el rendimiento en cancha.';
    }
  }

  const nextThreads = state.threads.map((t) => {
    if (t.id !== threadId) return t;
    return {
      ...t,
      unread: false,
      resolved: true,
      replyOptions: undefined,
      messages: [
        ...t.messages,
        {
          id: `m-dt-${Date.now()}`,
          sender: 'DT' as const,
          text: chosen.previewText,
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
    clubs: nextClubs,
    players: nextPlayers,
    threads: nextThreads,
    newsFeed: nextNews,
  };
}

export interface ClubNegotiationResponse {
  accepted: boolean;
  rejectedForever: boolean;
  counterFee?: number;
  message: string;
}

export function evaluateClubTransferOffer(params: {
  player: DtPlayer;
  sellingClub: DtClub;
  buyingClub: DtClub;
  offeredFee: number;
  round: number;
}): ClubNegotiationResponse {
  const { player, sellingClub, buyingClub, offeredFee, round } = params;

  if (player.releaseClause && offeredFee >= player.releaseClause) {
    return {
      accepted: true,
      rejectedForever: false,
      message: `Han cubierto la cláusula de rescisión (${formatClp(player.releaseClause)}). No podemos retener a ${player.name}; pueden negociar directamente con el jugador.`,
    };
  }

  const importanceMult =
    player.role === 'Estrella' ? 1.32 : player.role === 'Titular' ? 1.12 : player.transferListed ? 0.82 : 0.96;
  const divisionPremium =
    sellingClub.divisionLevel < buyingClub.divisionLevel ? 1.25 : 1.0;
  const fairAsking = Math.round((player.marketValue * importanceMult * divisionPremium) / 5_000) * 5_000;

  if (offeredFee >= fairAsking * 0.94) {
    return {
      accepted: true,
      rejectedForever: false,
      message: `Aceptamos la propuesta de ${formatClp(offeredFee)} por ${player.name}. Tienen autorización para negociar su contrato.`,
    };
  }

  if (round >= 3 || offeredFee < fairAsking * 0.55) {
    return {
      accepted: false,
      rejectedForever: true,
      message: `La cifra está demasiado lejos de nuestra valoración (${formatClp(fairAsking)}). Damos por cerradas las conversaciones por ${player.name}.`,
    };
  }

  const counterFee = Math.round(((fairAsking + offeredFee) / 2 + fairAsking * 0.08) / 5_000) * 5_000;
  return {
    accepted: false,
    rejectedForever: false,
    counterFee,
    message: `${player.name} es importante para ${sellingClub.nombre}. No lo soltaremos por ${formatClp(offeredFee)}, pero podríamos cerrar el acuerdo en ${formatClp(counterFee)}.`,
  };
}

export interface PlayerNegotiationResponse {
  accepted: boolean;
  rejectedForever: boolean;
  counterSalary?: number;
  desiredRole?: DtPlayerRole;
  message: string;
}

export function evaluatePlayerContractOffer(params: {
  player: DtPlayer;
  fromClubDivision: 1 | 2 | 3 | null;
  targetClub: DtClub;
  offeredSalary: number;
  offeredRole: DtPlayerRole;
  round: number;
  isRenewal: boolean;
}): PlayerNegotiationResponse {
  const { player, fromClubDivision, targetClub, offeredSalary, offeredRole, round, isRenewal } = params;

  const divisionDrop =
    fromClubDivision !== null && targetClub.divisionLevel > fromClubDivision;

  if (!isRenewal && divisionDrop && player.ovr >= 74 && offeredSalary < player.salary * 1.45) {
    if (round >= 2) {
      return {
        accepted: false,
        rejectedForever: true,
        message: `Respeto a ${targetClub.nombre}, pero no quiero bajar de división en este momento de mi carrera universitaria.`,
      };
    }
    const demanded = Math.round((player.salary * 1.55) / 2_500) * 2_500;
    return {
      accepted: false,
      rejectedForever: false,
      counterSalary: demanded,
      desiredRole: 'Estrella',
      message: `Bajar de división es un riesgo para mí. Solo lo pensaría con rol de Estrella y un salario de ${formatClp(demanded)}.`,
    };
  }

  const roleRank: Record<DtPlayerRole, number> = {
    Promesa: 1,
    Rotación: 2,
    Titular: 3,
    Estrella: 4,
  };
  const expectedRole: DtPlayerRole =
    player.ovr >= 73 ? 'Estrella' : player.ovr >= 64 ? 'Titular' : player.age <= 19 ? 'Promesa' : 'Rotación';

  const rolePenalty = roleRank[offeredRole] < roleRank[expectedRole] ? 1.25 : 1.0;
  const moraleFactor = isRenewal && player.wantToLeave ? 1.28 : 1.0;
  const expectedSalary =
    Math.round((Math.max(player.salary, 20_000) * rolePenalty * moraleFactor * (divisionDrop ? 1.3 : 1.04)) / 2_500) *
    2_500;

  if (offeredSalary >= expectedSalary * 0.94 && roleRank[offeredRole] >= roleRank[expectedRole] - 1) {
    return {
      accepted: true,
      rejectedForever: false,
      message: isRenewal
        ? `¡Trato hecho, profe! Feliz de renovar con ${targetClub.nombre} como ${offeredRole} por ${formatClp(offeredSalary)}.`
        : `Me convence el proyecto de ${targetClub.nombre}. Acepto el rol de ${offeredRole} y el salario de ${formatClp(offeredSalary)}.`,
    };
  }

  if (round >= 3 || offeredSalary < expectedSalary * 0.6) {
    return {
      accepted: false,
      rejectedForever: true,
      message: `No llegamos a acuerdo. Siento que no valoran lo que puedo aportar al equipo.`,
    };
  }

  return {
    accepted: false,
    rejectedForever: false,
    counterSalary: expectedSalary,
    desiredRole: expectedRole,
    message: `Busco un rol de ${expectedRole} y al menos ${formatClp(expectedSalary)} por semestre para firmar tranquilo.`,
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

  return Math.round(
    m.titles.length * 450 +
      m.totalWins * 32 +
      m.totalDraws * 10 +
      m.reputation * 12 +
      winRate * 5 +
      m.seasonsCompleted * 120 +
      Math.round((club?.boardSatisfaction ?? 60) * 2) +
      awardsBonus
  );
}

export function getIsoWeekKey(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}
