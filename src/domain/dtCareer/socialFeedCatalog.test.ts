import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DT_REPLY_TONE_CATALOG,
  SOCIAL_POST_TEMPLATES,
  buildInitialRichCampusPosts,
  buildRichCampusPulsePosts,
  classifyFeedCategory,
  getReplyToneOptionsForPost,
  pickNonRepeating,
  pushUsedTemplateIds,
  type FeedReplyStance,
} from './socialFeedCatalog';
import {
  replyToNewsPostAsDt,
  toggleNewsCommentLike,
} from './interactionsEngine';
import type { DtCareerState, DtClub, DtNewsPost, DtPlayer } from './types';

function makeClub(id: string, nombre: string, sigla: string, divisionLevel: 1 | 2 | 3 = 1): DtClub {
  return {
    id,
    nombre,
    sigla,
    carrera: nombre,
    facultad: 'Ingeniería y Ciencias',
    disciplineId: 'f7-h-1',
    disciplineGroup: 'f7-h',
    divisionLevel,
    primaryColor: '#707ef9',
    awayColor: '#ffffff',
    kitPattern: 'solid',
    fanClubName: `Barra ${sigla}`,
    fanChant: `¡Vamos ${sigla}!`,
    stadiumName: 'Cancha Sintética UFRO',
    budget: 200_000,
    clubValue: 1_000_000,
    expectations: { sporting: 2, fans: 2, financial: 2 },
    boardSatisfaction: 70,
    fanSatisfaction: 60,
    strengthOvr: 74,
    tactics: {
      formation: '1-2-2-2',
      mentality: 'Equilibrada',
      playStyleId: 'TIKI_TAKA',
      starterIds: [],
      benchIds: [],
      specialTasks: [],
    },
  };
}

function makePlayer(id: string, name: string, teamId: string, ovr = 74): DtPlayer {
  return {
    id,
    name,
    teamId,
    position: 'DEL',
    dorsal: 9,
    age: 21,
    career: 'Ing. Civil Informática',
    facultad: 'Ingeniería y Ciencias',
    ovr,
    potential: ovr + 5,
    marketValue: 180_000,
    salary: 20_000,
    contractYearsLeft: 2,
    role: 'Titular',
    morale: 65,
    fitness: 90,
    isSeleccionadoUfro: false,
    isExternal: false,
    transferListed: false,
    wantToLeave: false,
    injuredDaysRemaining: 0,
    yearsToGraduate: 2,
    training: { focus: 'NINGUNO', weeksRemaining: 0, totalWeeks: 0 },
    stats: {
      pj: 4,
      goalsOrPoints: 3,
      assistsOrRebounds: 1,
      blocksOrAces: 0,
      cleanSheets: 0,
      ratingSum: 28,
      minutesPlayed: 160,
    },
  };
}

function makeMinimalState(newsFeed: DtNewsPost[]): DtCareerState {
  const userClub = makeClub('club-a', 'Informática F.C.', 'INF', 1);
  const rivalClub = makeClub('club-b', 'Civil Industrial', 'IND', 1);
  return {
    id: 'test-social-state',
    phase: 'hub',
    activeTab: 'central',
    disciplineGroup: 'f7-h',
    seasonYear: 2027,
    currentDateISO: '2027-04-10',
    seasonStage: 'SEMESTRE_1',
    transferWindowStartISO: '2027-07-20',
    transferWindowEndISO: '2027-07-27',
    manager: {
      name: 'Matías Soto',
      gender: 'Masculino',
      career: 'Ing. Civil Informática',
      facultad: 'Ingeniería y Ciencias',
      careerYearsTotal: 4,
      currentYearIndex: 1,
      postgradoUsed: false,
      reputation: 50,
      seasonsCompleted: 0,
      totalWins: 0,
      totalDraws: 0,
      totalLosses: 0,
      titles: [],
      clubsManaged: ['Informática F.C.'],
      coachedPlayersHistory: [],
    },
    userClubId: userClub.id,
    clubs: [userClub, rivalClub],
    players: [
      makePlayer('p1', 'Diego Pérez', userClub.id, 78),
      makePlayer('p2', 'Lucas Soto', userClub.id, 72),
      makePlayer('p3', 'Martín Rojas', rivalClub.id, 76),
    ],
    matches: [],
    threads: [],
    newsFeed,
    pendingTransfers: [],
    calendarEvents: [],
    activeMatchId: null,
    seasonSummary: null,
    farewellMatchId: null,
    farewellMatchPlayed: false,
    savedToLeaderboard: false,
    settings: {
      primaryColor: '#707ef9',
      awayColor: '#ffffff',
      kitPattern: 'solid',
      fanClubName: 'Barra INF',
      fanChant: '¡Vamos INF!',
      stadiumName: 'Cancha UFRO',
      periodDurationSeconds: 30,
      soundEnabled: false,
      defaultSimSpeed: 1,
    },
  };
}

test('social feed catalog contains rich post templates across all 3 categories and 8+ variants per DT tone', () => {
  const rum = SOCIAL_POST_TEMPLATES.filter((t) => t.category === 'RUMORES');
  const mem = SOCIAL_POST_TEMPLATES.filter((t) => t.category === 'MEMES_HINCHADA');
  const jug = SOCIAL_POST_TEMPLATES.filter((t) => t.category === 'JUGADORES_DTS');

  assert.ok(rum.length >= 10, `Expected >=10 rumor/controversy templates, got ${rum.length}`);
  assert.ok(mem.length >= 10, `Expected >=10 meme/fan templates, got ${mem.length}`);
  assert.ok(jug.length >= 8, `Expected >=8 player/rival/DT templates, got ${jug.length}`);

  const stances = Object.keys(DT_REPLY_TONE_CATALOG) as FeedReplyStance[];
  assert.ok(stances.length >= 10, 'Expected at least 10 distinct DT reply stances');
  for (const stance of stances) {
    assert.ok(
      DT_REPLY_TONE_CATALOG[stance].templates.length >= 8,
      `Tone ${stance} must have at least 8 varied templates`
    );
  }
});

test('pickNonRepeating avoids recently used template IDs until pool is exhausted', () => {
  const pool = [
    { id: 'a', val: 1 },
    { id: 'b', val: 2 },
    { id: 'c', val: 3 },
  ];
  let used: string[] = [];
  const seen: string[] = [];
  for (let i = 0; i < 3; i++) {
    const picked = pickNonRepeating(pool, used, 0);
    seen.push(picked.id);
    used = pushUsedTemplateIds(used, [picked.id], 5);
  }
  assert.equal(new Set(seen).size, 3, 'All 3 items must be selected before repeating');
  const wrapped = pickNonRepeating(pool, used, 1);
  assert.ok(pool.some((p) => p.id === wrapped.id));
});

test('buildInitialRichCampusPosts seeds all 3 categories with comments and author roles', () => {
  const userClub = makeClub('club-a', 'Informática F.C.', 'INF', 1);
  const rivalClub = makeClub('club-b', 'Civil Industrial', 'IND', 1);
  const state = makeMinimalState([]);
  const posts = buildInitialRichCampusPosts({
    manager: state.manager,
    userClub,
    allClubs: [userClub, rivalClub],
    players: state.players,
    startDateISO: '2027-03-10',
    seasonYear: 2027,
  });

  assert.equal(posts.length, 6);
  const cats = new Set(posts.map((p) => p.feedCategory));
  assert.ok(cats.has('RUMORES'));
  assert.ok(cats.has('MEMES_HINCHADA'));
  assert.ok(cats.has('JUGADORES_DTS'));
  for (const p of posts) {
    assert.ok(p.authorRole);
    assert.ok(p.archetype);
    assert.ok((p.comments?.length ?? 0) >= 2);
  }
});

test('contextual DT reply tones match post archetype and avoid repeating text across consecutive replies', () => {
  const state0 = makeMinimalState([]);
  const rumorPost = buildRichCampusPulsePosts(state0, 1, 'RUMORES').posts.find(
    (p) => p.archetype === 'TRANSFER_RUMOR'
  );
  const memePost: DtNewsPost = {
    id: 'meme-1',
    type: 'INSTAGRAM',
    handle: '@memeros.ufro',
    authorLabel: 'Memeros UFRO',
    title: 'Meme del certamen',
    body: 'Estudiar vs F7',
    dateISO: '2027-04-10',
    likes: 120,
    commentsCount: 10,
    tag: 'MEME',
    archetype: 'CAMPUS_MEME',
    feedCategory: 'MEMES_HINCHADA',
    authorRole: 'MEME',
    comments: [{ id: 'c1', handle: '@seba.civil', text: 'Buenísimo', likes: 5, role: 'ESTUDIANTE' }],
  };
  const memePost2: DtNewsPost = { ...memePost, id: 'meme-2', comments: [] };

  const memeTones = getReplyToneOptionsForPost(memePost).map((o) => o.stance);
  assert.ok(memeTones.includes('play_along'), 'Meme posts should offer play_along tone');

  if (rumorPost) {
    const rumorTones = getReplyToneOptionsForPost(rumorPost).map((o) => o.stance);
    assert.ok(rumorTones.includes('deny_rumor'));
    assert.ok(rumorTones.includes('open_door'));
  }

  let state = makeMinimalState([memePost, memePost2]);
  const fanBefore = state.clubs[0].fanSatisfaction;
  const moraleBefore = state.players.find((p) => p.id === 'p1')!.morale;

  const r1 = replyToNewsPostAsDt(state, 'meme-1', 'play_along');
  assert.ok(!r1.error);
  assert.ok(r1.effectLabel);
  state = r1.state;

  const updated1 = state.newsFeed.find((p) => p.id === 'meme-1')!;
  assert.equal(updated1.dtReplied, true);
  assert.ok(updated1.replyEffectSummary);
  const dtCm1 = updated1.comments!.find((c) => c.isDtReply);
  assert.ok(dtCm1 && dtCm1.handle.startsWith('@dt.'));
  const followUps1 = updated1.comments!.filter((c) => c.isFollowUp);
  assert.ok(followUps1.length >= 1 && followUps1.length <= 3);

  // Moderate real impact on fans and morale
  const fanDelta = state.clubs[0].fanSatisfaction - fanBefore;
  const moraleDelta = state.players.find((p) => p.id === 'p1')!.morale - moraleBefore;
  assert.ok(fanDelta > 0 && fanDelta <= 5, `Expected moderate fan boost, got ${fanDelta}`);
  assert.ok(moraleDelta >= 0 && moraleDelta <= 5, `Expected moderate morale boost, got ${moraleDelta}`);

  // Consecutive reply with same tone must pick a different template
  const r2 = replyToNewsPostAsDt(state, 'meme-2', 'play_along');
  assert.ok(!r2.error);
  const updated2 = r2.state.newsFeed.find((p) => p.id === 'meme-2')!;
  const dtCm2 = updated2.comments!.find((c) => c.isDtReply);
  assert.ok(dtCm2 && dtCm2.templateId !== dtCm1!.templateId, 'Anti-repeat must pick a new reply template');

  // Second reply to same post remains blocked
  assert.ok(replyToNewsPostAsDt(r2.state, 'meme-1', 'thank').error);
});

test('toggleNewsCommentLike toggles comment like state and count accurately', () => {
  const post: DtNewsPost = {
    id: 'post-like',
    type: 'COMENTARIO',
    handle: '@la.galeria.ufro',
    authorLabel: 'La Galería UFRO',
    title: 'Buen ambiente',
    body: 'Se llena la reja',
    dateISO: '2027-04-10',
    likes: 40,
    commentsCount: 1,
    tag: 'TRIBUNA',
    comments: [{ id: 'cm-1', handle: '@vale.psico', text: 'Vamos equipo', likes: 12, role: 'ESTUDIANTE' }],
  };
  let state = makeMinimalState([post]);
  state = toggleNewsCommentLike(state, 'post-like', 0);
  assert.equal(state.newsFeed[0].comments![0].likedByDt, true);
  assert.equal(state.newsFeed[0].comments![0].likes, 13);

  state = toggleNewsCommentLike(state, 'post-like', 0);
  assert.equal(state.newsFeed[0].comments![0].likedByDt, false);
  assert.equal(state.newsFeed[0].comments![0].likes, 12);
});

test('legacy posts without archetype/feedCategory classify cleanly and accept legacy stances', () => {
  const legacyPost: DtNewsPost = {
    id: 'legacy-1',
    type: 'NOTICIA',
    handle: '@mercado.intercarreras',
    authorLabel: 'Mercado UFRO',
    title: 'Rumores de salida',
    body: 'Clubes miran el plantel',
    dateISO: '2027-04-09',
    likes: 88,
    commentsCount: 5,
    tag: 'MERCADO',
    rivalClubId: 'club-b',
  };
  assert.equal(classifyFeedCategory(legacyPost), 'RUMORES');
  const state = makeMinimalState([legacyPost]);
  const res = replyToNewsPostAsDt(state, 'legacy-1', 'banter');
  assert.ok(!res.error);
  const heat = res.state.interactionsMeta?.rivalHeatByClubId?.['club-b'] ?? 0;
  assert.ok(heat > 0 && heat <= 20, `Expected moderate rival heat gain, got ${heat}`);
});

test('rival DT praise posts only offer respectful, grateful, or humble tones (never challenge_rival or banter)', async () => {
  const { inferPostSentiment } = await import('./socialFeedCatalog');
  assert.ok(SOCIAL_POST_TEMPLATES.length >= 70, `Expected >=70 post templates, got ${SOCIAL_POST_TEMPLATES.length}`);

  const totalDtReplies = Object.values(DT_REPLY_TONE_CATALOG).reduce(
    (sum, cfg) => sum + cfg.templates.length,
    0
  );
  assert.ok(totalDtReplies >= 120, `Expected >=120 DT reply phrases, got ${totalDtReplies}`);

  const praisePost: DtNewsPost = {
    id: 'rival-praise-1',
    type: 'NOTICIA',
    handle: '@dt.ind',
    authorLabel: 'DT Rodrigo Vera · IND',
    title: 'DT Rodrigo Vera respeta a INF: "Tienen uno de los procesos más serios del campus"',
    body: 'Destacó el trabajo del cuerpo técnico y la entrega del plantel.',
    dateISO: '2027-04-12',
    likes: 190,
    commentsCount: 22,
    tag: 'FAIR PLAY',
    archetype: 'RIVAL_DT',
    sentiment: 'PRAISE',
    rivalClubId: 'club-b',
  };

  assert.equal(inferPostSentiment(praisePost), 'PRAISE');
  const tones = getReplyToneOptionsForPost(praisePost).map((t) => t.stance);
  assert.ok(tones.includes('respectful'));
  assert.ok(tones.includes('thank'));
  assert.ok(!tones.includes('challenge_rival'), 'Praise must never offer challenge_rival');
  assert.ok(!tones.includes('banter'), 'Praise must never offer banter');

  // Legacy praise post without explicit sentiment field must still infer PRAISE
  const legacyPraise: DtNewsPost = {
    ...praisePost,
    id: 'rival-praise-legacy',
    sentiment: undefined,
  };
  assert.equal(inferPostSentiment(legacyPraise), 'PRAISE');
  const legacyTones = getReplyToneOptionsForPost(legacyPraise).map((t) => t.stance);
  assert.ok(!legacyTones.includes('challenge_rival'));
  assert.ok(!legacyTones.includes('banter'));
});

