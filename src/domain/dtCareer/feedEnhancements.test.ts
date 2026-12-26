import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAuthorCounterReply,
  computeCampusTrendingTopics,
  deriveMilestoneVisualCard,
  getDisplayNewsFeed,
  matchesClubMention,
  postMatchesSearchQuery,
  postMatchesTrendingTopic,
  voteNewsPoll,
} from './feedEnhancements';
import type { DtCareerState, DtNewsPost } from './types';

function makeMockState(): DtCareerState {
  return {
    seasonYear: 2026,
    currentDateISO: '2026-04-20',
    userClubId: 'c-ing',
    manager: {
      name: 'Alex Soto',
      reputation: 60,
      titles: [],
    },
    clubs: [
      {
        id: 'c-ing',
        nombre: 'Ingeniería',
        sigla: 'ING',
        fanClubName: 'La Marea ING',
        fanSatisfaction: 70,
        primaryColor: '#707ef9',
      },
      {
        id: 'c-med',
        nombre: 'Medicina',
        sigla: 'MED',
        fanClubName: 'Pulso MED',
        fanSatisfaction: 68,
        primaryColor: '#22c55e',
      },
    ],
    players: [
      {
        id: 'p1',
        name: 'Diego Morales',
        teamId: 'c-ing',
        ovr: 76,
        potential: 80,
        age: 20,
        morale: 70,
        role: 'Promesa',
      },
      {
        id: 'p2',
        name: 'Mateo Herrera',
        teamId: 'c-ing',
        ovr: 78,
        potential: 78,
        age: 23,
        morale: 72,
        role: 'Titular',
      },
    ],
    matches: [
      {
        id: 'm1',
        homeClubId: 'c-ing',
        awayClubId: 'c-med',
        homeScore: 3,
        awayScore: 1,
        played: true,
        isUserMatch: true,
        dateISO: '2026-04-12',
        competition: 'LIGA',
      },
      {
        id: 'm2',
        homeClubId: 'c-med',
        awayClubId: 'c-ing',
        homeScore: 0,
        awayScore: 2,
        played: true,
        isUserMatch: true,
        dateISO: '2026-04-18',
        competition: 'LIGA',
      },
    ],
    newsFeed: [
      {
        id: 'n-classic',
        type: 'NOTICIA',
        handle: '@notintercarreras',
        authorLabel: 'NotiIntercarreras UFRO',
        title: 'Clásico encendido: Ingeniería busca mantener la racha ante Medicina',
        body: 'El plantel liderado por Morales llega con dos victorias consecutivas.',
        dateISO: '2026-04-19',
        likes: 30,
        commentsCount: 0,
        tag: 'CLÁSICO',
        authorRole: 'PRENSA',
      },
      {
        id: 'n-other',
        type: 'NOTICIA',
        handle: '@mercado.ufro',
        authorLabel: 'Mercado UFRO',
        title: 'Rumor de fichaje en Derecho para mitad de año',
        body: 'Se evalúa un delantero externo.',
        dateISO: '2026-04-19',
        likes: 12,
        commentsCount: 0,
        tag: 'RUMOR',
        feedCategory: 'RUMORES',
        authorRole: 'INSIDER',
      },
    ],
  } as unknown as DtCareerState;
}

test('getDisplayNewsFeed seeds interactive fan polls and voteNewsPoll updates state once', () => {
  const st = makeMockState();
  const feed = getDisplayNewsFeed(st);
  const pollPost = feed.find((p) => Boolean(p.poll));
  assert.ok(pollPost, 'should seed at least one poll post');
  assert.ok(pollPost.poll!.options.length >= 2);

  const chosenId = pollPost.poll!.options[0].id;
  const beforeVotes = pollPost.poll!.options[0].votes;
  const voted = voteNewsPoll(st, pollPost.id, chosenId);
  assert.ok(voted.summary);

  const updatedPoll = voted.state.newsFeed.find((p) => p.id === pollPost.id)?.poll;
  assert.equal(updatedPoll?.userVotedOptionId, chosenId);
  assert.equal(updatedPoll?.options[0].votes, beforeVotes + 1);

  // Double vote should be rejected
  const second = voteNewsPoll(voted.state, pollPost.id, chosenId);
  assert.ok(second.error);
});

test('buildAuthorCounterReply reacts to DT stance and hot club streak', () => {
  const st = makeMockState();
  const rivalPost: DtNewsPost = {
    id: 'r1',
    type: 'COMENTARIO',
    handle: '@dt.med',
    authorLabel: 'DT Medicina',
    title: 'Nos vemos en el clásico',
    body: 'Vamos con todo.',
    dateISO: '2026-04-20',
    likes: 10,
    commentsCount: 0,
    tag: 'CLÁSICO',
    authorRole: 'DT_RIVAL',
  };
  const reply = buildAuthorCounterReply(st, rivalPost, 'challenge_rival');
  assert.equal(reply.handle, '@dt.med');
  assert.equal(reply.isFollowUp, true);
  assert.match(reply.text, /racha|ING/i);
});

test('deriveMilestoneVisualCard detects classics, rumors, and polls automatically', () => {
  const st = makeMockState();
  const classicCard = deriveMilestoneVisualCard(st.newsFeed[0], st);
  assert.equal(classicCard?.kind, 'CLASSIC');
  const rumorCard = deriveMilestoneVisualCard(st.newsFeed[1], st);
  assert.equal(rumorCard?.kind, 'RUMOR');
});

test('matchesClubMention, trending topics, and search filter feed posts accurately', () => {
  const st = makeMockState();
  const feed = getDisplayNewsFeed(st);
  assert.equal(matchesClubMention(st.newsFeed[0], st), true);
  assert.equal(matchesClubMention(st.newsFeed[1], st), false);

  const trends = computeCampusTrendingTopics(feed, st);
  assert.ok(trends.length > 0);
  const mercadoTrend = trends.find((t) => t.id === 'fichajes');
  assert.ok(mercadoTrend);
  assert.equal(postMatchesTrendingTopic(st.newsFeed[1], mercadoTrend!), true);
  assert.equal(postMatchesSearchQuery(st.newsFeed[0], 'morales'), true);
  assert.equal(postMatchesSearchQuery(st.newsFeed[1], 'morales'), false);
});
