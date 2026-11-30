import {
  EXPECTATION_LABELS,
  type DtCareerState,
  type DtChatThread,
  type DtClub,
  type DtManagerProfile,
  type DtMatch,
  type DtNewsPost,
  type DtPlayer,
  type DtPlayerRole,
} from './types';
import { formatClp } from './clubValuation';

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

export function buildInitialNewsFeed(
  manager: DtManagerProfile,
  userClub: DtClub,
  allClubs: DtClub[],
  startDateISO: string
): DtNewsPost[] {
  const rival =
    allClubs.find(
      (c) => c.id !== userClub.id && c.divisionLevel === userClub.divisionLevel
    ) ?? allClubs[0];

  const handleSlug = userClub.sigla.toLowerCase().replace(/[^a-z0-9]/g, '') || 'ufro';

  return [
    {
      id: `news-init-1-${startDateISO}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: 'NotiIntercarreras UFRO · Oficial',
      title: `${userClub.nombre} presenta a ${manager.name} como nuevo DT`,
      body: `Oficial en el campus Andrés Bello: ${userClub.nombre} cerró la llegada de ${manager.name} (${manager.career}) para liderar el desafío Intercarreras 2027. La directiva fijó metas claras desde la Fecha 1.`,
      dateISO: startDateISO,
      likes: 184,
      commentsCount: 29,
      tag: 'ÚLTIMO MINUTO',
    },
    {
      id: `news-init-2-${startDateISO}`,
      type: 'INSTAGRAM',
      handle: `@${handleSlug}.ufro`,
      authorLabel: `${userClub.nombre} · Instagram`,
      title: `¡Arranca la era ${manager.name}!`,
      body: `Postales del primer entrenamiento bajo el mando de la nueva dirección técnica. Se siente la energía en la cancha y la ${userClub.fanClubName} ya prepara el lienzo para el debut. #Intercarreras2027 #UFRO`,
      dateISO: startDateISO,
      likes: 246,
      commentsCount: 41,
      tag: 'POST OFICIAL',
    },
    {
      id: `news-init-3-${startDateISO}`,
      type: 'COMENTARIO',
      handle: '@barra.campus.ufro',
      authorLabel: 'Comentarios del Campus',
      title: 'Debate en redes por el nuevo formato por niveles',
      body: `"Ojo con ${userClub.sigla} esta temporada, trajeron DT de ${manager.career} y dicen que vienen con todo. Igual contra ${rival?.nombre ?? 'los punteros'} se va a ver de qué están hechos 👀🔥"`,
      dateISO: startDateISO,
      likes: 92,
      commentsCount: 17,
      tag: 'COMUNIDAD',
    },
    {
      id: `news-init-4-${startDateISO}`,
      type: 'NOTICIA',
      handle: '@deportesufro',
      authorLabel: 'Coordinación de Deportes UFRO',
      title: 'Calendario 2027 confirmado: Liga, Copa de Facultad y Playoffs',
      body: `El primer semestre enfrentará a todos los equipos bajo sistema de 3 niveles (2 rivales por nivel) más Copa de Facultad en paralelo. Antes de Playoffs abrirá una ventana de traspasos de una semana.`,
      dateISO: startDateISO,
      likes: 315,
      commentsCount: 54,
      tag: 'REGLAMENTO',
    },
  ];
}

export function buildPostMatchNews(
  match: DtMatch,
  home: DtClub,
  away: DtClub,
  userClubId: string
): DtNewsPost[] {
  const userWon =
    (match.homeClubId === userClubId && match.homeScore > match.awayScore) ||
    (match.awayClubId === userClubId && match.awayScore > match.homeScore);
  const draw = match.homeScore === match.awayScore;
  const winner = match.homeScore >= match.awayScore ? home : away;
  const loser = match.homeScore >= match.awayScore ? away : home;

  const headline = draw
    ? `Reparto de puntos: ${home.sigla} ${match.homeScore}-${match.awayScore} ${away.sigla}`
    : `${winner.nombre} se impone ${match.homeScore}-${match.awayScore} ante ${loser.sigla}`;

  const formalBody = draw
    ? `En una intensa jornada de ${match.roundLabel} con ${match.attendance} asistentes, ${home.nombre} y ${away.nombre} igualaron ${match.homeScore}-${match.awayScore}.${match.mvpPlayerName ? ` La figura del encuentro fue ${match.mvpPlayerName}.` : ''}`
    : `${winner.nombre} golpeó en el momento justo para quedarse con el triunfo (${match.homeScore}-${match.awayScore}) en ${match.roundLabel}.${match.mvpPlayerName ? ` ${match.mvpPlayerName} se robó los aplausos como figura.` : ''}`;

  const informalBody = userWon
    ? `"LOCURA TOTAL en la cancha 🔥 ${winner.sigla} jugando a otro ritmo hoy, el profe dio en el clavo con la táctica. ¡Se ilusiona la carrera entera!"`
    : draw
      ? `"Partido durísimo hoy entre ${home.sigla} y ${away.sigla}, estuvo para cualquiera en el cierre 😅. Se viene apretadísima la tabla."`
      : `"Duro tropiezo hoy para ${loser.sigla}... la barra salió pidiendo más garra para la próxima fecha. A dar vuelta la página rápido."`;

  return [
    {
      id: `news-pm-1-${match.id}`,
      type: 'NOTICIA',
      handle: '@notintercarreras',
      authorLabel: 'NotiIntercarreras · Crónica',
      title: headline,
      body: formalBody,
      dateISO: match.dateISO,
      likes: 110 + (match.attendance % 190),
      commentsCount: 18 + (match.attendance % 35),
      tag: match.competition.replace('_', ' '),
    },
    {
      id: `news-pm-2-${match.id}`,
      type: 'COMENTARIO',
      handle: '@memes.intercarreras',
      authorLabel: 'Reacciones en Instagram',
      title: `Lo que dejó el ${home.sigla} vs ${away.sigla}`,
      body: informalBody,
      dateISO: match.dateISO,
      likes: 85 + (match.attendance % 160),
      commentsCount: 22 + (match.attendance % 28),
      tag: 'REDES UFRO',
    },
  ];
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
  let responseText = 'Entendido, profe. Quedo atento a las próximas decisiones.';
  const userClub = nextClubs.find((c) => c.id === state.userClubId);

  if (thread.senderRole === 'JUGADOR' && thread.relatedPlayerId) {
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
        // Resolve >4 UFRO selection callup by asking player to decline callup and stay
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
        // Release player to free agents so club stays <= 4 Seleccionados UFRO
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

  // Release clause auto-accept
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

  // Higher division star resisting drop to 2nd/3rd division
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

  return Math.round(
    m.titles.length * 450 +
      m.totalWins * 32 +
      m.totalDraws * 10 +
      m.reputation * 12 +
      winRate * 5 +
      m.seasonsCompleted * 120 +
      Math.round((club?.boardSatisfaction ?? 60) * 2)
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
