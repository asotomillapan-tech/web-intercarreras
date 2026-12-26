import type {
  DtCareerState,
  DtNewsComment,
  DtNewsPoll,
  DtNewsPost,
} from './types';
import type { FeedReplyStance } from './socialFeedCatalog';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates contextual fan polls so both new and existing career saves
 * have interactive polls ready in the social feed without cluttering it.
 */
export function buildCampusPollPosts(state: DtCareerState): DtNewsPost[] {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return [];

  const existingIds = new Set(state.newsFeed.map((p) => p.id));
  const squad = state.players
    .filter((p) => p.teamId === userClub.id)
    .sort((a, b) => b.ovr - a.ovr);

  const youthCandidate = squad
    .filter((p) => p.age <= 21 || p.role === 'Promesa')
    .sort((a, b) => b.potential - a.potential)[0];
  const vetCandidate = squad[1] ?? squad[0];
  const starPlayer = squad[0];

  const out: DtNewsPost[] = [];

  const poll1Id = `poll-lineup-${state.seasonYear}-${userClub.id}`;
  if (!existingIds.has(poll1Id) && starPlayer && vetCandidate) {
    const seed = stableHash(poll1Id);
    const youngName = (youthCandidate && youthCandidate.id !== vetCandidate.id
      ? youthCandidate.name
      : starPlayer.name
    ).split(' ')[0];
    const vetName = vetCandidate.name.split(' ')[0];
    const poll: DtNewsPoll = {
      question: `¿Qué decisión debería tomar el DT en ${userClub.sigla} para la próxima fecha?`,
      options: [
        {
          id: 'opt-youth',
          label: `Dar minutos de arranque a ${youngName}`,
          votes: 38 + (seed % 26),
          moraleDelta: 3,
          fanDelta: 1,
          effectHint: '+3 Moral · +1 Hinchada',
        },
        {
          id: 'opt-exp',
          label: `Apostar por la jerarquía de ${vetName}`,
          votes: 42 + ((seed >> 3) % 24),
          moraleDelta: 1,
          fanDelta: 2,
          effectHint: '+2 Hinchada · +1 Moral',
        },
        {
          id: 'opt-rotate',
          label: 'Rotar plantel para cuidar el físico',
          votes: 21 + ((seed >> 6) % 18),
          moraleDelta: 2,
          fanDelta: 0,
          effectHint: '+2 Moral grupal',
        },
      ],
    };

    out.push({
      id: poll1Id,
      type: 'COMENTARIO',
      handle: `@barra.${userClub.sigla.toLowerCase()}`,
      authorLabel: userClub.fanClubName || `Hinchada ${userClub.sigla}`,
      title: `Encuesta de la tribuna: ¿Cómo armamos el equipo de ${userClub.sigla}?`,
      body: `La galería de ${userClub.nombre} debate la pizarra antes de la jornada. Vota tu postura y hazle saber al cuerpo técnico qué espera la hinchada.`,
      dateISO: state.currentDateISO,
      likes: 44 + (seed % 32),
      commentsCount: 2,
      tag: 'ENCUESTA',
      authorRole: 'HINCHADA',
      feedCategory: 'MEMES_HINCHADA',
      sentiment: 'SUPPORT',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        badgeKind: 'POLL',
        metricLabel: 'Votación abierta',
        metricValue: 'Tribuna UFRO',
      },
      poll,
      comments: [
        {
          id: `cm-poll1-a-${seed % 999}`,
          handle: '@pasillo.tactico',
          text: 'Ojo con el desgaste acumulado antes de mitad de semana.',
          likes: 12 + (seed % 14),
          role: 'DEBATE',
        },
        {
          id: `cm-poll1-b-${seed % 999}`,
          handle: '@la.galeria.ufro',
          text: '¡Que jueguen los que mojan la camiseta en el pasto sintético!',
          likes: 19 + (seed % 11),
          role: 'HINCHADA',
        },
      ],
    });
  }

  const poll2Id = `poll-market-${state.seasonYear}-${userClub.id}`;
  if (!existingIds.has(poll2Id)) {
    const seed = stableHash(poll2Id);
    const poll: DtNewsPoll = {
      question: `¿Cuál debe ser la prioridad de ${userClub.nombre} en el mercado?`,
      options: [
        {
          id: 'opt-sign',
          label: 'Traer un refuerzo probado de otra carrera',
          votes: 49 + (seed % 28),
          fanDelta: 3,
          moraleDelta: 0,
          effectHint: '+3 Hinchada',
        },
        {
          id: 'opt-cantera',
          label: 'Promover canteranos Sub-21',
          votes: 36 + ((seed >> 2) % 24),
          moraleDelta: 3,
          fanDelta: 1,
          effectHint: '+3 Moral · +1 Hinchada',
        },
        {
          id: 'opt-renew',
          label: 'Asegurar renovaciones del plantel actual',
          votes: 29 + ((seed >> 5) % 20),
          moraleDelta: 2,
          fanDelta: 2,
          effectHint: '+2 Moral · +2 Hinchada',
        },
      ],
    };

    out.push({
      id: poll2Id,
      type: 'COMENTARIO',
      handle: '@mercado.ufro',
      authorLabel: 'Mercado UFRO · Encuestas',
      title: `Debate abierto: ¿Fichar estrella o potenciar la cantera de ${userClub.sigla}?`,
      body: `Los hinchas de ${userClub.nombre} opinan sobre el rumbo deportivo del proyecto para ${state.seasonYear}. Tu voto queda registrado en el feed.`,
      dateISO: state.currentDateISO,
      likes: 37 + (seed % 25),
      commentsCount: 1,
      tag: 'ENCUESTA',
      authorRole: 'INSIDER',
      feedCategory: 'RUMORES',
      sentiment: 'RUMOR',
      visualMeta: {
        clubSigla: userClub.sigla,
        clubEscudo: userClub.escudo,
        clubColor: userClub.primaryColor,
        badgeKind: 'POLL',
        metricLabel: 'Pulso del mercado',
        metricValue: `${state.seasonYear}`,
      },
      poll,
      comments: [
        {
          id: `cm-poll2-a-${seed % 999}`,
          handle: '@ojo.de.halcon.cl',
          text: 'Hay varios jugadores en último año de contrato que podrían llegar a costo cero.',
          likes: 16 + (seed % 9),
          role: 'INSIDER',
        },
      ],
    });
  }

  return out;
}

export function getDisplayNewsFeed(state: DtCareerState): DtNewsPost[] {
  const hasAnyPoll = state.newsFeed.some((p) => Boolean(p.poll));
  if (hasAnyPoll) return state.newsFeed;
  const generated = buildCampusPollPosts(state);
  if (generated.length === 0) return state.newsFeed;
  return [...state.newsFeed, ...generated];
}

export function voteNewsPoll(
  state: DtCareerState,
  postId: string,
  optionId: string
): { state: DtCareerState; summary?: string; error?: string } {
  const baseFeed = getDisplayNewsFeed(state);
  const post = baseFeed.find((p) => p.id === postId);
  if (!post || !post.poll) {
    return { state, error: 'Encuesta no encontrada.' };
  }
  if (post.poll.userVotedOptionId) {
    return { state, error: 'Ya emitiste tu voto en esta encuesta.' };
  }
  const chosen = post.poll.options.find((o) => o.id === optionId);
  if (!chosen) {
    return { state, error: 'Opción no válida.' };
  }

  const fanDelta = chosen.fanDelta ?? 1;
  const moraleDelta = chosen.moraleDelta ?? 1;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const reactionComment: DtNewsComment = {
    id: `cm-vote-${postId}-${optionId}`,
    handle: userClub ? `@barra.${userClub.sigla.toLowerCase()}` : '@la.galeria.ufro',
    text: `¡El DT se inclinó por "${chosen.label}"! La tribuna tomó nota en la encuesta.`,
    likes: 9,
    role: 'HINCHADA',
    isFollowUp: true,
  };

  const nextFeed = baseFeed.map((p) => {
    if (p.id !== postId || !p.poll) return p;
    return {
      ...p,
      poll: {
        ...p.poll,
        userVotedOptionId: optionId,
        options: p.poll.options.map((o) =>
          o.id === optionId ? { ...o, votes: o.votes + 1 } : o
        ),
      },
      commentsCount: p.commentsCount + 1,
      comments: [...(p.comments ?? []), reactionComment],
    };
  });

  const summaryParts: string[] = [];
  if (fanDelta !== 0) summaryParts.push(`${fanDelta > 0 ? '+' : ''}${fanDelta} Hinchada`);
  if (moraleDelta !== 0) summaryParts.push(`${moraleDelta > 0 ? '+' : ''}${moraleDelta} Moral`);

  return {
    summary: `Voto registrado (${summaryParts.join(' · ') || 'Sin cambios'}).`,
    state: {
      ...state,
      newsFeed: nextFeed,
      clubs: state.clubs.map((c) =>
        c.id === state.userClubId
          ? {
              ...c,
              fanSatisfaction: Math.max(5, Math.min(100, c.fanSatisfaction + fanDelta)),
            }
          : c
      ),
      players:
        moraleDelta !== 0
          ? state.players.map((p) =>
              p.teamId === state.userClubId
                ? { ...p, morale: Math.max(15, Math.min(99, p.morale + moraleDelta)) }
                : p
            )
          : state.players,
    },
  };
}

/**
 * Generates a guaranteed contextual counter-reply from the original post author
 * reacting to the DT's stance and the club's recent match form.
 */
export function buildAuthorCounterReply(
  state: DtCareerState,
  post: DtNewsPost,
  stance: FeedReplyStance
): DtNewsComment {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const sigla = userClub?.sigla ?? 'CLUB';

  const recentUserMatches = state.matches
    .filter((m) => m.isUserMatch && m.played && m.competition !== 'AMISTOSO')
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO))
    .slice(0, 3);

  let form: 'HOT' | 'COLD' | 'NEUTRAL' = 'NEUTRAL';
  if (recentUserMatches.length > 0) {
    let wins = 0;
    let losses = 0;
    for (const m of recentUserMatches) {
      const isHome = m.homeClubId === state.userClubId;
      const us = isHome ? m.homeScore : m.awayScore;
      const them = isHome ? m.awayScore : m.homeScore;
      if (us > them) wins += 1;
      else if (them > us) losses += 1;
    }
    if (wins >= 2) form = 'HOT';
    else if (losses >= 2) form = 'COLD';
  }

  const isRival = post.authorRole === 'DT_RIVAL' || post.authorRole === 'RIVAL';
  const isPress =
    post.authorRole === 'PRENSA' || post.authorRole === 'INSIDER' || post.authorRole === 'DEBATE';
  const isMeme = post.authorRole === 'MEME';

  let text = '';
  if (stance === 'challenge_rival' || stance === 'banter') {
    if (isRival) {
      text =
        form === 'HOT'
          ? `Vienen con buena racha en ${sigla}, pero en nuestra cancha las palabras se pagan caro. ¡Nos vemos en el próximo cruce!`
          : `Mucho micrófono para un equipo irregular, profe. El marcador del próximo partido va a hablar por nosotros.`;
    } else if (isMeme) {
      text = `¡Se picó el campus! Ya estoy preparando la captura de pantalla por si ${sigla} no gana la próxima fecha.`;
    } else {
      text = `Declaración con picante directo del banco de ${sigla}. Esto le pone sabor extra a la jornada.`;
    }
  } else if (stance === 'defend_player' || stance === 'back_squad') {
    text =
      form === 'COLD'
        ? `Bien ahí protegiendo al grupo en el momento difícil, profe. Ahora toca responder en el pasto sintético.`
        : `Respaldo total al camarín. Con ese ambiente interno ${sigla} se vuelve candidato serio.`;
  } else if (stance === 'deny_rumor' || stance === 'play_down') {
    text = isPress
      ? `Anotado el desmentido oficial desde ${sigla}. Igual seguiremos atentos a cualquier movimiento antes del cierre.`
      : `Veremos cuánto dura la calma… en el campus siempre se filtra algo antes de tiempo.`;
  } else if (stance === 'open_door') {
    text = `Ojo con esa puerta entreabierta. En las pasarelas de la UFRO ya empezaron a sacar cuentas para la próxima ventana.`;
  } else if (stance === 'respectful' || stance === 'thank') {
    text = isRival
      ? `Altura de miras, colega. Se agradece el respeto; igual vamos a salir a dejarlo todo cuando nos toque jugar.`
      : `Gracias por pasarte a comentar, profe. La hinchada de ${sigla} valora que el DT dé la cara.`;
  } else if (stance === 'self_critique') {
    text = `Autocrítica honesta que suma puntos frente a la tribuna. Si se corrige esta semana, ${sigla} vuelve rápido a sumar.`;
  } else {
    text = `Tremenda buena onda, profe. Queda registrado el guiño en el hilo oficial de la semana.`;
  }

  const seed = stableHash(`${post.id}-${stance}-${state.currentDateISO}`);
  return {
    id: `cm-author-re-${post.id}-${seed % 9999}`,
    handle: post.handle,
    text,
    likes: 8 + (seed % 17),
    role: post.authorRole ?? 'PRENSA',
    isFollowUp: true,
  };
}

export interface MilestoneVisualCard {
  kind: 'RESULT' | 'STREAK' | 'TRANSFER' | 'CLASSIC' | 'TOTY' | 'POLL' | 'RUMOR';
  kicker: string;
  headline: string;
  primaryStat?: string;
  secondaryStat?: string;
  accentClass: string;
}

export function deriveMilestoneVisualCard(
  post: DtNewsPost,
  state: DtCareerState
): MilestoneVisualCard | null {
  if (post.poll || post.visualMeta?.badgeKind === 'POLL') {
    const totalVotes = (post.poll?.options ?? []).reduce((s, o) => s + o.votes, 0);
    return {
      kind: 'POLL',
      kicker: 'Encuesta en vivo',
      headline: post.poll?.question ?? 'Votación de la hinchada',
      primaryStat: `${totalVotes} votos`,
      secondaryStat: post.poll?.userVotedOptionId ? 'Tu voto registrado' : 'Participa ahora',
      accentClass: 'from-[#707ef9]/25 via-[#111117] to-[#0a0a10] border-[#707ef9]/35',
    };
  }

  const norm = normalizeText(`${post.tag} ${post.title} ${post.body}`);
  const score = post.visualMeta?.scoreLabel;
  if (score || /resultado|victoria|derrota|goleada|empate|final/.test(norm)) {
    const isClassic = /clasico|derbi/.test(norm);
    return {
      kind: isClassic ? 'CLASSIC' : 'RESULT',
      kicker: isClassic ? 'Clásico Universitario' : 'Hito de Partido',
      headline: post.visualMeta?.statHighlight ?? post.tag,
      primaryStat: score ?? undefined,
      secondaryStat: post.visualMeta?.clubSigla
        ? post.visualMeta.rivalSigla
          ? `${post.visualMeta.clubSigla} vs ${post.visualMeta.rivalSigla}`
          : post.visualMeta.clubSigla
        : undefined,
      accentClass: isClassic
        ? 'from-amber-500/20 via-[#111117] to-[#0a0a10] border-amber-400/35'
        : 'from-emerald-500/18 via-[#111117] to-[#0a0a10] border-emerald-400/30',
    };
  }

  if (/toty|ideal|galardon|balon|mvp|premio/.test(norm)) {
    return {
      kind: 'TOTY',
      kicker: `Premios ${state.seasonYear}`,
      headline: post.visualMeta?.statHighlight ?? 'Reconocimiento de temporada',
      primaryStat: 'TOTY',
      secondaryStat: post.visualMeta?.clubSigla,
      accentClass: 'from-amber-500/22 via-[#111117] to-[#0a0a10] border-amber-400/40',
    };
  }

  if (/fichaje|bomba|refuerzo|traspaso|contrato|pre-contrato|mercado/.test(norm)) {
    const isRumor = post.feedCategory === 'RUMORES' || /rumor|sondeo|interes/.test(norm);
    return {
      kind: isRumor ? 'RUMOR' : 'TRANSFER',
      kicker: isRumor ? 'Rumor de Mercado' : 'Movimiento Oficial',
      headline: post.visualMeta?.statHighlight ?? post.tag,
      primaryStat: isRumor ? 'Sondeo' : 'Fichaje',
      secondaryStat: post.visualMeta?.clubSigla,
      accentClass: isRumor
        ? 'from-violet-500/20 via-[#111117] to-[#0a0a10] border-violet-400/30'
        : 'from-sky-500/20 via-[#111117] to-[#0a0a10] border-sky-400/30',
    };
  }

  if (/racha|invicto|seguida|consecutiv|lider|puntero/.test(norm)) {
    return {
      kind: 'STREAK',
      kicker: 'Racha en curso',
      headline: post.visualMeta?.statHighlight ?? post.tag,
      primaryStat: 'En racha',
      secondaryStat: post.visualMeta?.clubSigla,
      accentClass: 'from-indigo-500/20 via-[#111117] to-[#0a0a10] border-indigo-400/30',
    };
  }

  return null;
}

export function matchesClubMention(post: DtNewsPost, state: DtCareerState): boolean {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return false;

  const haystack = normalizeText(
    `${post.title} ${post.body} ${post.tag} ${post.authorLabel} ${post.handle} ${(post.comments ?? [])
      .map((c) => c.text)
      .join(' ')}`
  );

  const tokens = [
    normalizeText(userClub.nombre),
    normalizeText(userClub.sigla),
    normalizeText(state.manager.name.split(' ')[0]),
  ].filter((t) => t.length >= 3);

  if (tokens.some((t) => haystack.includes(t))) return true;
  if (post.visualMeta?.clubSigla === userClub.sigla) return true;
  if (post.visualMeta?.rivalSigla === userClub.sigla) return true;

  const clubPlayerLastNames = state.players
    .filter((p) => p.teamId === userClub.id)
    .map((p) => {
      const parts = p.name.trim().split(/\s+/);
      return normalizeText(parts[parts.length - 1] ?? '');
    })
    .filter((n) => n.length >= 4);

  return clubPlayerLastNames.some((ln) => haystack.includes(ln));
}

export interface CampusTrendingTopic {
  id: string;
  tag: string;
  count: number;
  keywords: string[];
}

export function computeCampusTrendingTopics(
  posts: DtNewsPost[],
  state: DtCareerState
): CampusTrendingTopic[] {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const siglaTag = userClub ? `#${userClub.sigla.toUpperCase()}` : '#UFRO';

  const defs: Array<{ id: string; tag: string; keywords: string[] }> = [
    {
      id: 'club',
      tag: siglaTag,
      keywords: userClub
        ? [normalizeText(userClub.sigla), normalizeText(userClub.nombre)]
        : ['ufro'],
    },
    {
      id: 'fichajes',
      tag: '#MercadoUFRO',
      keywords: ['fichaje', 'mercado', 'rumor', 'traspaso', 'contrato', 'refuerzo'],
    },
    {
      id: 'clasico',
      tag: '#ClasicoCampus',
      keywords: ['clasico', 'derbi', 'rival', 'picado'],
    },
    {
      id: 'encuestas',
      tag: '#VozHinchada',
      keywords: ['encuesta', 'vota', 'tribuna', 'hinchada'],
    },
    {
      id: 'rachas',
      tag: '#ResultadosF7',
      keywords: ['victoria', 'derrota', 'goleada', 'racha', 'fecha', 'gol'],
    },
  ];

  const topics: CampusTrendingTopic[] = defs
    .map((d) => {
      const count = posts.filter((p) => {
        const hay = normalizeText(`${p.tag} ${p.title} ${p.body}`);
        return d.keywords.some((kw) => kw.length >= 2 && hay.includes(kw));
      }).length;
      return { ...d, count };
    })
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return topics;
}

export function postMatchesTrendingTopic(
  post: DtNewsPost,
  topic: CampusTrendingTopic
): boolean {
  const hay = normalizeText(`${post.tag} ${post.title} ${post.body}`);
  return topic.keywords.some((kw) => kw.length >= 2 && hay.includes(kw));
}

export function postMatchesSearchQuery(post: DtNewsPost, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const hay = normalizeText(
    `${post.title} ${post.body} ${post.tag} ${post.authorLabel} ${post.handle} ${(post.comments ?? [])
      .map((c) => `${c.handle} ${c.text}`)
      .join(' ')}`
  );
  return hay.includes(q);
}
