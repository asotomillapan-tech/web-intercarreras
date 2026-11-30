import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGradualOvrDelta,
  buildCareerTryoutList,
  buildLeaderboardEntryFromCareer,
  buildLeyendasTeamsFromTournament,
  buildSemesterGroupStandings,
  buildSemesterPlayoffBracket,
  buildTotyAnnualLineup,
  buildTryoutPool,
  buildWeeklyLeaderboardViews,
  calculateCareerLeaderboardScore,
  computeCreativeLegacyBanner,
  countTotyAwards,
  createEmptyAlbum,
  createInitialCareerState,
  drawSemesterFocusCards,
  evaluateCoachRenewal,
  evaluateSportsScholarship,
  evaluateTotySelection,
  evaluateUnlockedTraits,
  evaluateVisualMiniGameOutcome,
  evaluateWeeklyChallengesForCareer,
  FOCUS_CARD_POOL,
  formatWeeklyCountdown,
  generateMidSemesterDilemma,
  generateRivalInterview,
  generateSemesterStats,
  getCareerExclusiveEvent,
  getCareerExclusiveEvents,
  getChileWeekInfo,
  getMostRelevantClub,
  getPostgradEligibility,
  getTraitMiniGameModifiers,
  getTrialAcceptanceChance,
  getVisualMiniGameScenario,
  getWeeklyChallenges,
  inferCareerYears,
  isTotyAwardTitle,
  pickContextualKeyMoment,
  pickRealTeammates,
  pickSeleccionTournamentForSemester,
  pickSemesterEvent,
  pickSquadOrFanbaseEvent,
  pickTemucoMatchCondition,
  recordCareerProgressIntoAlbum,
  resolveKeyMomentChoice,
  resolveRivalInterview,
  rollSportInjury,
  shouldTriggerRivalInterview,
  simulateSemesterFull,
} from './leyendasEngine.ts';
import { UFRO_CAREERS } from '../data/ufroSeed.ts';
import type { Match, Player, Team } from '../types/tournament.ts';

const SAMPLE_TEAMS: Team[] = [
  {
    id: 'eq-ind-1',
    nombre: 'Industrial FC Real',
    sigla: 'IND',
    disciplineId: 'f7-h-1',
    carrera: 'Ingeniería Civil Industrial',
    facultad: 'Facultad de Ingeniería y Ciencias',
    groupName: 'Grupo A',
    logrosAnteriores: 'Campeón 2025',
  },
  {
    id: 'eq-ind-2',
    nombre: 'Industrial B',
    sigla: 'INB',
    disciplineId: 'f7-h-2',
    carrera: 'Ingeniería Civil Industrial',
    facultad: 'Facultad de Ingeniería y Ciencias',
    groupName: 'Grupo A',
  },
  {
    id: 'eq-ind-3',
    nombre: 'Industrial C',
    sigla: 'INC',
    disciplineId: 'f7-h-3',
    carrera: 'Ingeniería Civil Industrial',
    facultad: 'Facultad de Ingeniería y Ciencias',
    groupName: 'Grupo A',
  },
  {
    id: 'eq-ind-4',
    nombre: 'Industrial Mechones',
    sigla: 'INM',
    disciplineId: 'f7-h-3',
    carrera: 'Ingeniería Civil Industrial',
    facultad: 'Facultad de Ingeniería y Ciencias',
    groupName: 'Grupo B',
  },
  {
    id: 'eq-ind-5',
    nombre: 'Industrial Seniors',
    sigla: 'INS',
    disciplineId: 'f7-h-2',
    carrera: 'Ingeniería Civil Industrial',
    facultad: 'Facultad de Ingeniería y Ciencias',
    groupName: 'Grupo B',
  },
  {
    id: 'eq-med-1',
    nombre: 'Medicina Real',
    sigla: 'MED',
    disciplineId: 'f7-h-1',
    carrera: 'Medicina',
    facultad: 'Facultad de Medicina',
    groupName: 'Grupo A',
  },
  {
    id: 'eq-fem-1',
    nombre: 'Kine Damas Real',
    sigla: 'KIN',
    disciplineId: 'f7-m',
    carrera: 'Kinesiología',
    facultad: 'Facultad de Medicina',
    groupName: 'Grupo A',
  },
];

const SAMPLE_MATCHES: Match[] = [
  {
    id: 'm1',
    disciplineId: 'f7-h-1',
    groupName: 'Grupo A',
    fase: 'Grupos',
    jornada: 1,
    fecha: '2026-05-01',
    hora: '18:00',
    cancha: 'Cancha 1',
    homeTeamId: 'eq-ind-1',
    awayTeamId: 'eq-med-1',
    homeScore: 4,
    awayScore: 1,
    status: 'FINALIZADO',
    periodLabel: 'Final',
    clock: "50'",
    periods: [],
    fouls: { home: 2, away: 3 },
    timeouts: { home: 0, away: 0 },
    events: [],
    refereeId: 'ref-f7-1',
  },
];

describe('leyendasEngine', () => {
  it('hydrates real platform teams with win-rate OVR and fills sparse divisions cleanly', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const ind = clubs.find((c) => c.realTeamId === 'eq-ind-1');
    const med = clubs.find((c) => c.realTeamId === 'eq-med-1');
    assert.ok(ind && ind.isRealTeam);
    assert.ok(med && med.isRealTeam);
    assert.ok(ind.ovr > med.ovr, 'Winning champion team should have higher OVR than losing team');

    const voleyH = clubs.filter((c) => c.disciplineId === 'voley-h');
    assert.ok(voleyH.length >= 8);
  });

  it('infers UFRO career durations accurately', () => {
    assert.equal(inferCareerYears('Medicina'), 7);
    assert.equal(inferCareerYears('Ingeniería Civil Informática'), 6);
    assert.equal(inferCareerYears('Derecho'), 6);
    assert.equal(inferCareerYears('Periodismo'), 5);
  });

  it('returns ALL clubs of the selected career in tryouts without a 4-club cap', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const dir = buildCareerTryoutList(clubs, 'futbol', 'hombre', 'Ingeniería Civil Industrial');
    assert.ok(
      dir.careerClubs.length >= 5,
      `Expected all 5+ Industrial clubs, got ${dir.careerClubs.length}`
    );
    assert.ok(dir.careerClubs.some((c) => c.realTeamId === 'eq-ind-1'));
    assert.ok(dir.careerClubs.some((c) => c.realTeamId === 'eq-ind-5'));
    assert.ok(dir.otherCampusClubs.length > 0);

    // Even a career with 0 pre-existing teams still gets its own canonical career club
    const customDir = buildCareerTryoutList(clubs, 'voley', 'mujer', 'Biotecnología');
    assert.equal(customDir.careerClubs.length, 1);
    assert.equal(customDir.careerClubs[0].carrera, 'Biotecnología');
  });

  it('activates Mathias Bello 90 OVR easter egg and builds tryout pools', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const pool = buildTryoutPool(clubs, 'futbol', 'hombre', 'Ingeniería Civil Industrial');
    assert.ok(pool.length >= 5);
    assert.ok(pool.some((c) => c.realTeamId === 'eq-ind-1'));

    const career = createInitialCareerState({
      playerName: 'Mathias Bello',
      careerName: 'Ingeniería Civil Industrial',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team: pool[0],
      allClubs: clubs,
      rng: () => 0.5,
    });
    assert.equal(career.ovr, 90);
    assert.equal(career.totalSemesters, 12);
    assert.ok(career.hasScholarship);
  });

  it('applies gradual OVR progression with no abrupt jumps and elite diminishing returns', () => {
    const bigRaw = applyGradualOvrDelta(68, 9, 99);
    assert.ok(bigRaw.appliedDelta <= 3, 'Single step OVR gain must be capped at +3');
    assert.equal(bigRaw.nextOvr, 71);

    const elite = applyGradualOvrDelta(96, 3, 105);
    assert.equal(elite.appliedDelta, 1, 'At >=95 OVR gains must progress smoothly by +1');
    assert.equal(elite.nextOvr, 97);

    const bigDrop = applyGradualOvrDelta(75, -8, 99);
    assert.equal(bigDrop.appliedDelta, -3, 'Single step OVR drop must be capped at -3');
  });

  it('provides distinct career-exclusive UFRO events across diverse careers', () => {
    const odo = getCareerExclusiveEvent('Odontología', 0);
    const inf = getCareerExclusiveEvent('Ingeniería Civil Informática', 0);
    const kine = getCareerExclusiveEvent('Kinesiología', 1);
    const agro = getCareerExclusiveEvent('Agronomía', 0);
    const der = getCareerExclusiveEvent('Derecho', 0);
    assert.match(odo.tag, /ODONTOLOGÍA/i);
    assert.match(inf.tag, /INFORMÁTICA/i);
    assert.match(kine.tag, /SALUD/i);
    assert.match(agro.tag, /MAQUEHUE|AGRO/i);
    assert.match(der.tag, /DERECHO/i);
  });

  it('computes trial acceptance chance with own-career bonus', () => {
    const base = getTrialAcceptanceChance(66, 78, false);
    const own = getTrialAcceptanceChance(66, 78, true);
    assert.ok(own > base);
    assert.ok(base >= 16 && own <= 96);
  });

  it('handles injuries, recovery events, and coach non-renewal cleanly', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const topTeam = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const initial = createInitialCareerState({
      playerName: 'Diego Cárdenas',
      careerName: 'Medicina',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team: topTeam,
      allClubs: clubs,
      rng: () => 0.5,
    });

    const inj = rollSportInjury('futbol', 'MEDIA', () => 0.2);
    assert.equal(inj.severity, 'MEDIA');
    assert.ok(inj.name.length > 5);

    const injuredCareer = { ...initial, activeInjury: inj };
    const recoveryEvent = pickSemesterEvent(injuredCareer, () => 0.5);
    assert.equal(recoveryEvent.category, 'LESION');
    assert.equal(recoveryEvent.options.length, 2);

    // Underperforming Reserva player at a high-OVR club gets released by DT
    const weakCareer = {
      ...initial,
      ovr: 64,
      role: 'Reserva' as const,
      team: { ...topTeam, ovr: 85 },
    };
    const cutRes = evaluateCoachRenewal({
      career: weakCareer,
      perfRoll: 62,
      wasInjured: true,
      momentSuccess: false,
      rng: () => 0.1,
    });
    assert.equal(cutRes.renewed, false);
    assert.ok(cutRes.coachQuote.length > 20);

    // Star player is renewed
    const starCareer = { ...initial, ovr: 89, role: 'Figura' as const };
    const keepRes = evaluateCoachRenewal({
      career: starCareer,
      perfRoll: 84,
      wasInjured: false,
      momentSuccess: true,
      rng: () => 0.01,
    });
    assert.equal(keepRes.renewed, true);
  });

  it('rotates across diverse visual mini-games across all 3 sports and never repeats back-to-back', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const delCareer = createInitialCareerState({
      playerName: 'Lucas Morales',
      careerName: 'Ingeniería Civil Industrial',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });

    // Football field players get 4 distinct kinds: one_on_one, free_kick, penalty_kick, goal_line_tackle
    const futbolKinds = new Set<string>();
    for (const seed of [0.05, 0.3, 0.6, 0.9]) {
      const sc = getVisualMiniGameScenario(delCareer, () => seed);
      futbolKinds.add(sc.kind);
      assert.ok(sc.actionButtonLabel.length > 3);
      assert.equal(sc.actionChoices?.length, 3);
      const perfect = evaluateVisualMiniGameOutcome(sc, 'PERFECT');
      const good = evaluateVisualMiniGameOutcome(sc, 'GOOD');
      const miss = evaluateVisualMiniGameOutcome(sc, 'MISS');
      assert.equal(perfect.success, true);
      assert.equal(perfect.ovrDelta, 2);
      assert.equal(good.success, true);
      assert.equal(good.ovrDelta, 1);
      assert.equal(miss.success, false);
      assert.equal(miss.ovrDelta, -1);
    }
    assert.equal(futbolKinds.size, 4, 'Football field players must have 4 distinct mini-games');

    // Non-repeating rotation check: passing lastKind never returns the same kind
    const first = getVisualMiniGameScenario(delCareer, () => 0.1);
    for (const seed of [0.0, 0.25, 0.5, 0.75, 0.99]) {
      const next = getVisualMiniGameScenario(delCareer, () => seed, first.kind);
      assert.notEqual(next.kind, first.kind, 'Consecutive semesters must not repeat the same mini-game');
    }

    // Football goalkeeper has 2 distinct mini-games (penalty_save & keeper_reflex)
    const arq1 = getVisualMiniGameScenario({ ...delCareer, pos: 'ARQ' }, () => 0.1);
    const arq2 = getVisualMiniGameScenario({ ...delCareer, pos: 'ARQ' }, () => 0.1, arq1.kind);
    assert.notEqual(arq1.kind, arq2.kind);
    assert.ok(['penalty_save', 'keeper_reflex'].includes(arq1.kind));
    assert.ok(['penalty_save', 'keeper_reflex'].includes(arq2.kind));

    // Basketball has 3 distinct mini-games
    const bkKinds = new Set<string>();
    for (const seed of [0.05, 0.5, 0.9]) {
      const sc = getVisualMiniGameScenario({ ...delCareer, sportKey: 'basquet', pos: 'BASE' }, () => seed);
      bkKinds.add(sc.kind);
      assert.equal(evaluateVisualMiniGameOutcome(sc, 'PERFECT').success, true);
    }
    assert.equal(bkKinds.size, 3, 'Basketball must have 3 distinct mini-games');

    // Volleyball has 3 distinct mini-games
    const vlKinds = new Set<string>();
    for (const seed of [0.05, 0.5, 0.9]) {
      const sc = getVisualMiniGameScenario({ ...delCareer, sportKey: 'voley', pos: 'PUN' }, () => seed);
      vlKinds.add(sc.kind);
      assert.equal(evaluateVisualMiniGameOutcome(sc, 'PERFECT').success, true);
    }
    assert.equal(vlKinds.size, 3, 'Volleyball must have 3 distinct mini-games');
  });

  it('draws 4 tiered focus cards and resolves key moments & full semesters cleanly', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const initial = createInitialCareerState({
      playerName: 'Lucas Morales',
      careerName: 'Medicina',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });

    const cards = drawSemesterFocusCards(() => 0.25);
    assert.equal(cards.length, 4);
    assert.equal(new Set(cards.map((c) => c.id)).size, 4, 'Focus hand must contain 4 distinct cards');

    const ev = pickSemesterEvent(initial, () => 0.3);
    assert.ok(ev.options.length >= 2);

    const km = pickContextualKeyMoment(initial, () => 0.1);
    const res = resolveKeyMomentChoice(initial.ovr, km.choices[0], () => 0.1);
    assert.equal(res.success, true);

    const afterS1 = simulateSemesterFull({
      career: initial,
      allClubs: clubs,
      focusCard: cards[0],
      eventDelta: { ovrDelta: 2, gpaDelta: 0.2, statBonus: 2 },
      momentDelta: { ovrDelta: res.ovrDelta, statBoost: res.statBoost, success: res.success },
      rng: () => 0.4,
    });

    assert.equal(afterS1.semestersPlayed, 1);
    assert.equal(afterS1.semester, 2);
    assert.ok(afterS1.stats.m > 0);
    assert.ok(afterS1.lastSemesterCelebration !== null);
    assert.ok(afterS1.ovr - initial.ovr <= 3, 'OVR must grow smoothly per semester');
  });

  it('evaluates sports scholarship, postgrad eligibility, legacy banner, and weekly ranking', () => {
    assert.equal(evaluateSportsScholarship(80, 5.4), true);
    assert.equal(evaluateSportsScholarship(72, 6.0), false);

    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const career = createInitialCareerState({
      playerName: 'Valentina Millapán',
      careerName: 'Kinesiología',
      sportKey: 'futbol',
      branch: 'mujer',
      pos: 'MED',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });
    career.ovr = 96;
    career.maxOvr = 101;
    career.trophies = [
      { id: 't1', title: 'Campeón Intercarreras', year: 2026, team: team.name },
      { id: 't2', title: 'Copa Facultad', year: 2027, team: team.name },
    ];
    assert.equal(getPostgradEligibility(career), 'MAGISTER');

    const legacy = computeCreativeLegacyBanner(career);
    assert.equal(legacy.tier, 'GOAT');

    const score = calculateCareerLeaderboardScore(career);
    assert.ok(score > 2500);

    const now = new Date('2026-06-10T15:00:00Z');
    const week = getChileWeekInfo(now);
    assert.match(week.weekKey, /^\d{4}-W\d{2}$/);
    assert.ok(week.msRemaining > 0);
    assert.match(formatWeeklyCountdown(week.msRemaining), /^\d+d \d{2}h \d{2}m \d{2}s$/);

    const entry = buildLeaderboardEntryFromCareer(career, 'uid-test-123', now);
    const view = buildWeeklyLeaderboardViews([entry], week.weekKey, 'futbol-m');
    assert.equal(view.length, 1);
    assert.equal(view[0].playerName, 'Valentina Millapán');
  });

  it('never generates a recurring rival with the exact same name as the player', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    for (let step = 0; step < 20; step++) {
      const seed = (step + 0.01) / 20;
      const career = createInitialCareerState({
        playerName: 'Lucas Morales',
        careerName: 'Ingeniería Civil Industrial',
        sportKey: 'futbol',
        branch: 'hombre',
        pos: 'DEL',
        team,
        allClubs: clubs,
        rng: () => seed,
      });
      assert.ok(career.rival !== null);
      assert.notEqual(
        career.rival.name.toLowerCase(),
        career.playerName.toLowerCase(),
        'Rival name must never duplicate player name'
      );
    }
  });

  it('integrates mid-semester Selección UFRO impact and Playoff Gauntlet championship outcomes in simulateSemesterFull', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const initial = createInitialCareerState({
      playerName: 'Ignacio Vera',
      careerName: 'Ingeniería Civil Industrial',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });
    const cards = drawSemesterFocusCards(() => 0.25);

    const afterMid = simulateSemesterFull({
      career: { ...initial, semester: 2, ovr: 80 },
      allClubs: clubs,
      focusCard: cards[0],
      eventDelta: { ovrDelta: 1, gpaDelta: 0, statBonus: 1 },
      momentDelta: { ovrDelta: 1, statBoost: 2, success: true },
      midSemesterImpact: {
        dilemmaKind: 'seleccion_vs_pase',
        optionId: 'ms-opt-seleccion-ufro',
        choiceTag: 'SELECCIÓN',
        success: true,
        xpDelta: 64,
        gpaDelta: -0.15,
        injuryRiskDelta: 10,
        qualificationBonus: -6,
        capsGain: 3,
        statBonus: 2,
        teamOvrBoost: 0,
        seleccionTournamentName: 'FENAUDE Nacional',
        headline: 'Brillaste con la Selección UFRO (+3 caps)',
        narrative: 'Destacaste en FENAUDE Nacional.',
        timelineBadge: 'SELECCIÓN UFRO',
        timelineTitle: 'Citación FENAUDE Nacional (+3 caps)',
      },
      gauntletResult: {
        gauntletId: 'gauntlet-2026-qf',
        wonChampionship: true,
        roundsCleared: 3,
        totalRounds: 3,
        perfectRounds: 2,
        totalXpEarned: 195,
        totalStatBoost: 8,
        finalStageReached: 'CAMPEÓN',
        headline: '¡CAMPEÓN DE LA RUTA DE ELIMINACIÓN DIRECTA!',
        narrative: 'Decidiste las 3 últimas jugadas consecutivas hasta levantar la copa.',
      },
      rng: () => 0.4,
    });

    assert.ok(afterMid.caps >= 3, 'Selección UFRO mid-semester call-up must add official caps');
    assert.equal(afterMid.gauntletsWon, 1, 'Sweeping playoff gauntlet must increment gauntletsWon');
    assert.equal(afterMid.lastGauntletYear, 2026, 'Must record lastGauntletYear for cooldown');
    assert.ok(
      afterMid.trophies.some((t) => t.title.includes('Campeón Intercarreras')),
      'Winning the playoff gauntlet must award the Intercarreras championship trophy'
    );
    assert.ok(afterMid.momentum > 0, 'Winning the gauntlet must boost momentum');
  });

  it('provides 15+ focus cards per standard tier plus ultra-rare ESPECIAL cards with weighted probabilities', () => {
    const bronce = FOCUS_CARD_POOL.filter((c) => c.tier === 'BRONCE');
    const plata = FOCUS_CARD_POOL.filter((c) => c.tier === 'PLATA');
    const oro = FOCUS_CARD_POOL.filter((c) => c.tier === 'ORO');
    const especial = FOCUS_CARD_POOL.filter((c) => c.tier === 'ESPECIAL');

    assert.ok(bronce.length >= 15, `Expected >=15 BRONCE cards, got ${bronce.length}`);
    assert.ok(plata.length >= 15, `Expected >=15 PLATA cards, got ${plata.length}`);
    assert.ok(oro.length >= 15, `Expected >=15 ORO cards, got ${oro.length}`);
    assert.ok(especial.length >= 4, `Expected >=4 ESPECIAL cards, got ${especial.length}`);
    for (const sp of especial) {
      assert.ok(sp.ovrXpDelta >= 80, `ESPECIAL card ${sp.id} should grant big XP boost`);
      assert.ok((sp.teamOvrBoost ?? 0) >= 1, `ESPECIAL card ${sp.id} should boost team OVR`);
    }

    let seed = 123456;
    const rng = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    const counts = { ESPECIAL: 0, ORO: 0, PLATA: 0, BRONCE: 0 };
    for (let i = 0; i < 4000; i += 1) {
      const hand = drawSemesterFocusCards(rng);
      assert.equal(hand.length, 4);
      assert.equal(new Set(hand.map((c) => c.id)).size, 4, 'No duplicate cards in hand');
      const especialInHand = hand.filter((c) => c.tier === 'ESPECIAL').length;
      assert.ok(especialInHand <= 1, 'At most 1 ESPECIAL card per hand');
      for (const c of hand) counts[c.tier] += 1;
    }

    assert.ok(counts.ESPECIAL > 50 && counts.ESPECIAL < counts.ORO, 'ESPECIAL must be much rarer than ORO');
    assert.ok(counts.ORO < counts.PLATA, 'ORO must be rarer than PLATA');
    assert.ok(counts.PLATA < counts.BRONCE, 'PLATA must be rarer than BRONCE');
  });

  it('provides at least 3 unique domain-specific events for EVERY SINGLE ONE of the 43 UFRO careers', () => {
    assert.equal(UFRO_CAREERS.length, 43);
    for (const item of UFRO_CAREERS) {
      const events = getCareerExclusiveEvents(item.carrera);
      assert.ok(
        events.length >= 3,
        `Career "${item.carrera}" must have >= 3 exclusive events, got ${events.length}`
      );
      const uniqueIds = new Set(events.map((e) => e.id));
      const uniqueTitles = new Set(events.map((e) => e.title));
      assert.equal(uniqueIds.size, events.length, `Duplicate event IDs in "${item.carrera}"`);
      assert.equal(uniqueTitles.size, events.length, `Duplicate titles in "${item.carrera}"`);
      for (const ev of events) {
        assert.ok(ev.options.length >= 2, `Event ${ev.id} must have >= 2 options`);
      }
    }
  });

  it('levels team OVRs based on real win rate, goal differential, and championship playoff stage reached', () => {
    const teams: Team[] = [
      { id: 't-champ', nombre: 'Efiorentina', sigla: 'EFI', disciplineId: 'f7-h-1', carrera: 'Ed. Física', facultad: 'FECSH', groupName: 'Grupo A' },
      { id: 't-final', nombre: 'Medicina FC', sigla: 'MED', disciplineId: 'f7-h-1', carrera: 'Medicina', facultad: 'Medicina', groupName: 'Grupo A' },
      { id: 't-semi', nombre: 'Derecho FC', sigla: 'DER', disciplineId: 'f7-h-1', carrera: 'Derecho', facultad: 'FCJE', groupName: 'Grupo A' },
      { id: 't-group', nombre: 'Plan Común FC', sigla: 'PLC', disciplineId: 'f7-h-1', carrera: 'Plan Común', facultad: 'FICA', groupName: 'Grupo A' },
    ];
    const mkMatch = (
      id: string,
      fase: Match['fase'],
      homeTeamId: string,
      awayTeamId: string,
      homeScore: number,
      awayScore: number
    ): Match => ({
      id,
      disciplineId: 'f7-h-1',
      groupName: fase === 'Grupos' ? 'Grupo A' : fase,
      fase,
      jornada: 1,
      fecha: '2026-06-01',
      hora: '18:00',
      cancha: 'Cancha 1',
      homeTeamId,
      awayTeamId,
      homeScore,
      awayScore,
      status: 'FINALIZADO',
      periodLabel: 'Final',
      clock: "50'",
      periods: [],
      fouls: { home: 1, away: 1 },
      timeouts: { home: 0, away: 0 },
      events: [],
      refereeId: 'ref-1',
    });

    const matches: Match[] = [
      mkMatch('m1', 'Grupos', 't-champ', 't-group', 5, 0),
      mkMatch('m2', 'Grupos', 't-final', 't-group', 3, 1),
      mkMatch('m3', 'Grupos', 't-semi', 't-group', 2, 1),
      mkMatch('m4', 'Semifinal', 't-champ', 't-semi', 3, 1),
      mkMatch('m5', 'Final', 't-champ', 't-final', 2, 1),
    ];

    const clubs = buildLeyendasTeamsFromTournament(teams, matches);
    const champ = clubs.find((c) => c.realTeamId === 't-champ')!;
    const finalist = clubs.find((c) => c.realTeamId === 't-final')!;
    const semi = clubs.find((c) => c.realTeamId === 't-semi')!;
    const groupLoser = clubs.find((c) => c.realTeamId === 't-group')!;

    assert.ok(champ.ovr > finalist.ovr, `Champion (${champ.ovr}) should outrank Finalist (${finalist.ovr})`);
    assert.ok(finalist.ovr >= semi.ovr, `Finalist (${finalist.ovr}) should be >= Semifinalist (${semi.ovr})`);
    assert.ok(semi.ovr > groupLoser.ovr, `Semifinalist (${semi.ovr}) should outrank group loser (${groupLoser.ovr})`);
  });

  it('schedules Clasificatorio Zonal CNU in S1 and LDES / CNU FENAUDE Nacional in S2', () => {
    for (const yr of [2026, 2027, 2028, 2029]) {
      const s1Tourney = pickSeleccionTournamentForSemester(1, yr, false);
      assert.match(s1Tourney, /Clasificatorio Zonal CNU/i);
      assert.doesNotMatch(s1Tourney, /LDES|FENAUDE Nacional/i);

      const s2Qualified = pickSeleccionTournamentForSemester(2, yr, true);
      assert.equal(s2Qualified, 'CNU FENAUDE Nacional');

      const s2Regular = pickSeleccionTournamentForSemester(2, yr, false);
      assert.match(s2Regular, /LDES|CNU FENAUDE/i);
    }

    const s1Dilemma = generateMidSemesterDilemma({
      year: 2026,
      semester: 1,
      ovr: 80,
      teamName: 'Industrial FC',
      teamDiv: '1ª Div',
      sportName: 'Fútbol 7',
      rivalClubName: 'Medicina FC',
      gpa: 5.5,
      injuryRisk: 20,
      hasActiveInjury: false,
      rng: () => 0.2,
    });
    assert.match(s1Dilemma.description, /Clasificatorio Zonal CNU/i);

    const s2Dilemma = generateMidSemesterDilemma({
      year: 2026,
      semester: 2,
      ovr: 80,
      teamName: 'Industrial FC',
      teamDiv: '1ª Div',
      sportName: 'Fútbol 7',
      rivalClubName: 'Medicina FC',
      gpa: 5.5,
      injuryRisk: 20,
      hasActiveInjury: false,
      qualifiedForCnuThisYear: true,
      rng: () => 0.2,
    });
    assert.match(s2Dilemma.description, /CNU FENAUDE Nacional/i);
  });

  it('links S1 Copa Facultad title directly to playing Campeonato Interfacultad UFRO in S2', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const base = createInitialCareerState({
      playerName: 'Martín Silva',
      careerName: 'Ingeniería Civil Industrial',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team: { ...team, ovr: 86 },
      allClubs: clubs,
      rng: () => 0.5,
    });
    const focus = FOCUS_CARD_POOL.find((c) => c.tier === 'ORO')!;

    // Win Copa Facultad in S1 (high OVR + favorable rng)
    const afterS1Win = simulateSemesterFull({
      career: { ...base, ovr: 86, semester: 1 },
      allClubs: clubs,
      focusCard: focus,
      eventDelta: { ovrDelta: 2, gpaDelta: 0.1, statBonus: 2 },
      momentDelta: { ovrDelta: 2, statBoost: 3, success: true },
      rng: () => 0.4,
    });
    assert.equal(
      afterS1Win.qualifiedForInterfacultadYear,
      base.year,
      'Winning Copa Facultad in S1 must grant the Interfacultad S2 berth'
    );
    assert.ok(
      afterS1Win.trophies.some((t) => /Copa Facultad/i.test(t.title)),
      'S1 should award Copa Facultad trophy'
    );

    // S2 WITH S1 Copa Facultad berth -> plays & wins Campeonato Interfacultad UFRO
    const afterS2Qualified = simulateSemesterFull({
      career: afterS1Win,
      allClubs: clubs,
      focusCard: focus,
      eventDelta: { ovrDelta: 2, gpaDelta: 0.1, statBonus: 2 },
      momentDelta: { ovrDelta: 2, statBoost: 3, success: true },
      rng: () => 0.5,
    });
    assert.ok(
      afterS2Qualified.trophies.some((t) => /Campeón Interfacultad UFRO/i.test(t.title)),
      'Qualified S2 team should compete for and win Campeonato Interfacultad UFRO'
    );
    assert.equal(afterS2Qualified.qualifiedForInterfacultadYear, null, 'Berth resets after S2');

    // S2 WITHOUT S1 Copa Facultad berth -> NEVER plays or wins Interfacultad
    const afterS2Unqualified = simulateSemesterFull({
      career: { ...base, ovr: 90, semester: 2, qualifiedForInterfacultadYear: null },
      allClubs: clubs,
      focusCard: focus,
      eventDelta: { ovrDelta: 2, gpaDelta: 0.1, statBonus: 2 },
      momentDelta: { ovrDelta: 2, statBoost: 3, success: true },
      rng: () => 0.5,
    });
    assert.equal(
      afterS2Unqualified.trophies.some((t) => /Interfacultad/i.test(t.title)),
      false,
      'Teams that did not win Copa Facultad in S1 must NOT win Interfacultad in S2'
    );
  });

  it('triggers rare Deportes UFRO rival press interviews with 4 distinct tones and form-sensitive rival confidence', () => {
    assert.equal(
      shouldTriggerRivalInterview({
        hasRival: true,
        hasActiveInjury: false,
        semestersPlayed: 2,
        lastInterviewYear: 2027,
        year: 2027,
        rng: () => 0.01,
      }),
      false,
      'Interview must respect annual cooldown'
    );
    assert.equal(
      shouldTriggerRivalInterview({
        hasRival: true,
        hasActiveInjury: false,
        semestersPlayed: 2,
        lastInterviewYear: 2026,
        year: 2027,
        rng: () => 0.1,
      }),
      true
    );

    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const career = createInitialCareerState({
      playerName: 'Benjamín Rojas',
      careerName: 'Periodismo',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });

    const interview = generateRivalInterview({ career, rng: () => 0.2 });
    assert.equal(interview.options.length, 4);
    assert.deepEqual(
      interview.options.map((o) => o.tone),
      ['BURLESCO', 'ARROGANTE', 'HUMILDE', 'ESTRATEGICO']
    );

    // Dominating player using BURLESCO rattles/intimidates rival
    const domCareer = {
      ...career,
      ovr: 88,
      momentum: 2,
      rival: { ...career.rival!, ovr: 74, h2hWins: 3, h2hLosses: 0 },
    };
    const domOutcome = resolveRivalInterview({
      interview: generateRivalInterview({ career: domCareer, rng: () => 0.2 }),
      tone: 'BURLESCO',
      career: domCareer,
      rng: () => 0.5,
    });
    assert.equal(domOutcome.rivalConfidence, 'INTIMIDADO');
    assert.ok(domOutcome.perfRollBonus > 0 && domOutcome.h2hBonus > 0);

    // Trailing player using BURLESCO fires up rival
    const weakCareer = {
      ...career,
      ovr: 68,
      momentum: -1,
      rival: { ...career.rival!, ovr: 86, h2hWins: 0, h2hLosses: 3 },
    };
    const weakOutcome = resolveRivalInterview({
      interview: generateRivalInterview({ career: weakCareer, rng: () => 0.2 }),
      tone: 'BURLESCO',
      career: weakCareer,
      rng: () => 0.5,
    });
    assert.equal(weakOutcome.rivalConfidence, 'MOTIVADO');
    assert.ok(weakOutcome.perfRollBonus < 0 && weakOutcome.h2hBonus < 0);

    // HUMILDE induces rival overconfidence safely
    const humbleOutcome = resolveRivalInterview({
      interview: generateRivalInterview({ career: weakCareer, rng: () => 0.2 }),
      tone: 'HUMILDE',
      career: weakCareer,
      rng: () => 0.2,
    });
    assert.equal(humbleOutcome.rivalConfidence, 'EXCESO_CONFIANZA');
    assert.ok(humbleOutcome.playerXpDelta > 0);
  });

  it('computes club-anchored legacy titles like "El GOAT de Efiorentina" based on the most relevant club', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const career = createInitialCareerState({
      playerName: 'Matías Vera',
      careerName: 'Pedagogía en Educación Física, Deportes y Recreación',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });

    // Player spent 8 semesters & won 4 titles at Efiorentina, then 2 semesters at Industrial FC Real
    career.ovr = 94;
    career.maxOvr = 95;
    career.stints = [
      { team: 'Efiorentina', sigla: 'EFI', div: '1ª Div', years: '2026–2029' },
      { team: 'Industrial FC Real', sigla: 'IND', div: '1ª Div', years: '2030' },
    ];
    career.clubSemesters = { Efiorentina: 8, 'Industrial FC Real': 2 };
    career.trophies = [
      { id: 't1', title: 'Campeón Intercarreras · 1ª Div', year: 2026, team: 'Efiorentina' },
      { id: 't2', title: 'Copa Facultad · Educación', year: 2027, team: 'Efiorentina' },
      { id: 't3', title: 'Campeón Interfacultad UFRO', year: 2027, team: 'Efiorentina' },
      { id: 't4', title: 'Campeón Intercarreras · 1ª Div', year: 2028, team: 'Efiorentina' },
      { id: 't5', title: 'Campeón Intercarreras · 1ª Div', year: 2030, team: 'Industrial FC Real' },
    ];

    const relevant = getMostRelevantClub(career);
    assert.equal(relevant.clubName, 'Efiorentina');
    assert.equal(relevant.clubTrophies, 4);

    const legacy = computeCreativeLegacyBanner(career);
    assert.equal(legacy.tier, 'GOAT');
    assert.equal(legacy.title, 'El GOAT de Efiorentina');
  });

  it('awards TOTY strictly by individual performance across ALL 12 positions and even without winning the championship', () => {
    const positionMatrix: Array<{ sportKey: 'futbol' | 'basquet' | 'voley'; pos: string }> = [
      { sportKey: 'futbol', pos: 'DEL' },
      { sportKey: 'futbol', pos: 'MED' },
      { sportKey: 'futbol', pos: 'DEF' },
      { sportKey: 'futbol', pos: 'ARQ' },
      { sportKey: 'basquet', pos: 'BASE' },
      { sportKey: 'basquet', pos: 'ESC' },
      { sportKey: 'basquet', pos: 'ALA' },
      { sportKey: 'basquet', pos: 'PIV' },
      { sportKey: 'voley', pos: 'ARM' },
      { sportKey: 'voley', pos: 'PUN' },
      { sportKey: 'voley', pos: 'CEN' },
      { sportKey: 'voley', pos: 'LIB' },
    ];

    for (const { sportKey, pos } of positionMatrix) {
      const semStats = generateSemesterStats({
        sportKey,
        pos,
        ovr: 85,
        statMult: 1.25,
        extraBonus: 3,
        matchesPlayed: 8,
        rng: () => 0.7,
      });

      const toty = evaluateTotySelection({
        year: 2027,
        sportKey,
        pos,
        ovr: 85,
        divisionLabel: '2ª Div',
        clubName: 'Industrial B',
        clubSigla: 'INB',
        semStats,
        s1IndividualScore: 84,
        momentSuccess: true,
        momentum: 2,
        focusTier: 'ORO',
        sufferedInjury: false,
        matchesPlayed: 8,
        wonChampionship: false,
        rng: () => 0.5,
      });

      assert.ok(toty, `Expected standout ${sportKey}:${pos} to win TOTY without winning championship`);
      assert.equal(toty!.wonWithoutTitle, true);
      assert.equal(toty!.positionCode, pos);
      assert.ok(isTotyAwardTitle(toty!.awardRecord.title));
      assert.ok(toty!.individualRating >= 8.0 && toty!.individualRating <= 9.9);
    }

    // Verify end-to-end inside simulateSemesterFull: weak team loses championship (no trophies),
    // yet elite defender/keeper still wins TOTY AND can win alongside other awards!
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const weakTeam = { ...clubs.find((c) => c.realTeamId === 'eq-ind-2')!, ovr: 62, div: '2ª Div' };
    const career = createInitialCareerState({
      playerName: 'Ignacio Riffo',
      careerName: 'Ingeniería Civil Industrial',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'ARQ',
      team: weakTeam,
      allClubs: clubs,
      rng: () => 0.4,
    });
    career.semester = 2;
    career.ovr = 87;
    career.maxOvr = 87;
    career.momentum = 2;
    career.currentYearS1IndividualScore = 86;

    const afterS2 = simulateSemesterFull({
      career,
      allClubs: clubs,
      focusCard: FOCUS_CARD_POOL.find((c) => c.tier === 'ORO')!,
      eventDelta: { ovrDelta: 1, gpaDelta: 0.1, statBonus: 2 },
      momentDelta: { ovrDelta: 1, statBoost: 3, success: true },
      rng: () => 0.25, // low rng keeps perfRoll below 84 so team does NOT win championship
    });

    const intercarrerasTrophies = afterS2.trophies.filter((t) =>
      t.title.includes('Campeón Intercarreras')
    );
    assert.equal(intercarrerasTrophies.length, 0, 'Weak club should not win the championship');
    assert.ok(afterS2.lastSemesterCelebration?.totySelection, 'Standout goalkeeper must still win TOTY');
    assert.equal(afterS2.lastSemesterCelebration?.totySelection?.wonWithoutTitle, true);
    assert.equal(countTotyAwards(afterS2.awards), 1);

    // Confirm multi-TOTY legacy recognition and leaderboard score boost
    const scoreWith1Toty = calculateCareerLeaderboardScore(afterS2);
    const careerWith3Toty = {
      ...afterS2,
      awards: [
        { id: 'toty-2026', title: 'TOTY 2026 · Arquero/a', year: 2026 },
        { id: 'toty-2027', title: 'TOTY 2027 · Arquero/a', year: 2027 },
        { id: 'toty-2028', title: 'TOTY 2028 · Arquero/a', year: 2028 },
      ],
    };
    const scoreWith3Toty = calculateCareerLeaderboardScore(careerWith3Toty);
    assert.ok(scoreWith3Toty > scoreWith1Toty, 'Multiple TOTY selections should boost leaderboard score');
    const banner = computeCreativeLegacyBanner(careerWith3Toty);
    assert.ok(banner.title.includes('TOTY'), `Expected TOTY legacy banner, got "${banner.title}"`);
  });

  it('builds complete TOTY annual lineups across all 3 sports incorporating real platform players', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const realPlayers = [
      {
        id: 'p1',
        teamId: 'eq-ind-1',
        nombre: 'Bastián',
        apellido: 'Mendoza',
        posicion: 'DEL',
        stats: { partidosJugados: 6, goles: 8, asistencias: 3 },
      },
      {
        id: 'p2',
        teamId: 'eq-ind-1',
        nombre: 'Felipe',
        apellido: 'Rojas',
        posicion: 'MED',
        stats: { partidosJugados: 6, goles: 3, asistencias: 6 },
      },
      {
        id: 'p3',
        teamId: 'eq-ind-2',
        nombre: 'Diego',
        apellido: 'Salas',
        posicion: 'DEF',
        stats: { partidosJugados: 6, goles: 1, asistencias: 2 },
      },
    ];

    const expectations: Array<{ sportKey: 'futbol' | 'basquet' | 'voley'; pos: string; count: number }> = [
      { sportKey: 'futbol', pos: 'ARQ', count: 7 },
      { sportKey: 'basquet', pos: 'BASE', count: 5 },
      { sportKey: 'voley', pos: 'LIB', count: 7 },
    ];

    for (const exp of expectations) {
      const semStats = generateSemesterStats({
        sportKey: exp.sportKey,
        pos: exp.pos,
        ovr: 86,
        statMult: 1.2,
        extraBonus: 3,
        matchesPlayed: 8,
        rng: () => 0.7,
      });
      const sel = evaluateTotySelection({
        year: 2027,
        sportKey: exp.sportKey,
        pos: exp.pos,
        ovr: 86,
        divisionLabel: '1ª Div',
        clubName: 'Industrial FC Real',
        clubSigla: 'IND',
        semStats,
        s1IndividualScore: 86,
        momentSuccess: true,
        momentum: 2,
        focusTier: 'ORO',
        sufferedInjury: false,
        matchesPlayed: 8,
        wonChampionship: true,
        rng: () => 0.2,
      });
      assert.ok(sel);

      const lineup = buildTotyAnnualLineup({
        selection: sel!,
        playerName: 'Ignacio Vera',
        branch: 'hombre',
        allClubs: clubs,
        realPlayers,
        matches: SAMPLE_MATCHES,
      });

      assert.equal(lineup.length, exp.count, `Expected ${exp.count} slots for ${exp.sportKey}`);
      const playerSlot = lineup.find((s) => s.isPlayer);
      assert.ok(playerSlot, 'User player must appear in TOTY lineup');
      assert.equal(playerSlot!.positionCode, exp.pos);
      if (exp.sportKey === 'futbol') {
        assert.ok(
          lineup.some((s) => s.isRealPlatformPlayer && s.playerName === 'Bastián Mendoza'),
          'Real platform players should populate TOTY lineup slots'
        );
      }
    }
  });

  it('generates consistent S1 group standings and S2 8-team playoff brackets inside simulateSemesterFull', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const career = createInitialCareerState({
      playerName: 'Lucas Morales',
      careerName: 'Ingeniería Civil Industrial',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });
    career.ovr = 84;

    const afterS1 = simulateSemesterFull({
      career,
      allClubs: clubs,
      focusCard: FOCUS_CARD_POOL[0],
      eventDelta: { ovrDelta: 1, gpaDelta: 0.1, statBonus: 1 },
      momentDelta: { ovrDelta: 1, statBoost: 2, success: true },
      rng: () => 0.7,
    });

    const table = afterS1.lastSemesterCelebration?.groupTable;
    assert.ok(table, 'S1 celebration must include group standings table');
    assert.equal(table!.rows.length, 6);
    const playerRow = table!.rows.find((r) => r.isPlayerTeam);
    assert.ok(playerRow);
    assert.ok(playerRow!.pos <= 2 && playerRow!.zone === 'PLAYOFFS');

    const afterS2 = simulateSemesterFull({
      career: { ...afterS1, semester: 2, ovr: 89 },
      allClubs: clubs,
      focusCard: FOCUS_CARD_POOL.find((c) => c.tier === 'ORO')!,
      eventDelta: { ovrDelta: 1, gpaDelta: 0.1, statBonus: 2 },
      momentDelta: { ovrDelta: 2, statBoost: 3, success: true },
      momentPerfect: true,
      rng: () => 0.85,
    });

    const bracket = afterS2.lastSemesterCelebration?.playoffBracket;
    assert.ok(bracket, 'S2 celebration must include 8-team playoff bracket');
    assert.equal(bracket!.quarterfinals.length, 4);
    assert.equal(bracket!.semifinals.length, 2);
    assert.ok(bracket!.finalMatch.id.startsWith('fin-'));

    // Direct helper consistency checks
    const elimTable = buildSemesterGroupStandings({
      team,
      allClubs: clubs,
      qualified: false,
      perfRoll: 67,
      year: 2026,
      rng: () => 0.5,
    });
    const elimRow = elimTable.rows.find((r) => r.isPlayerTeam)!;
    assert.ok(elimRow.pos >= 3, 'Eliminated team must rank 3rd or lower');

    const champBracket = buildSemesterPlayoffBracket({
      team,
      allClubs: clubs,
      playerStage: 'CAMPEÓN',
      year: 2026,
      rng: () => 0.5,
    });
    assert.equal(champBracket.championName, team.name);
  });

  it('unlocks gameplay traits organically and applies mini-game & weather modifiers', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const career = createInitialCareerState({
      playerName: 'Camila Paredes',
      careerName: 'Medicina',
      sportKey: 'futbol',
      branch: 'mujer',
      pos: 'DEF',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });
    career.ovr = 82;
    career.semestersPlayed = 4;
    career.injuriesCount = 0;
    career.clubSemesters = { [team.name]: 4 };

    const traitRes = evaluateUnlockedTraits({
      career,
      perfectMomentsCount: 2,
      wonInterviewMindGame: true,
      wonTotyNow: true,
      wonTitleInLowerDiv: false,
    });
    assert.ok(traitRes.allTraits.includes('SET_PIECE_SPECIALIST'));
    assert.ok(traitRes.allTraits.includes('PLAYOFF_WALL'));
    assert.ok(traitRes.allTraits.includes('LOCKER_ROOM_CAPTAIN'));
    assert.ok(traitRes.allTraits.includes('TOTY_MAGNET'));
    assert.ok(traitRes.allTraits.includes('IRON_LUNGS'));
    assert.ok(traitRes.allTraits.includes('PRESS_DARLING'));

    const mods = getTraitMiniGameModifiers({
      traits: ['SET_PIECE_SPECIALIST', 'CLUTCH_FINISHER', 'PRESS_DARLING'],
      kind: 'free_kick',
      semester: 2,
      isRivalClash: true,
    });
    assert.ok(mods.sweetSpotBonus >= 5.5);
    assert.ok(mods.speedDelta < 0);
    assert.equal(mods.activeTraitNames.length, 3);

    // Temuco weather + IRON_LUNGS mitigation
    const harshRain = pickTemucoMatchCondition({
      sportKey: 'futbol',
      semester: 1,
      traits: [],
      rng: () => 0.01,
    });
    const mitigatedRain = pickTemucoMatchCondition({
      sportKey: 'futbol',
      semester: 1,
      traits: ['IRON_LUNGS'],
      rng: () => 0.01,
    });
    assert.equal(harshRain.kind, 'LLUVIA_TEMUCO');
    assert.ok(mitigatedRain.speedDelta < harshRain.speedDelta);
    assert.ok(mitigatedRain.fatigueDelta < harshRain.fatigueDelta);

    // Scenario attaches Temuco weather & active traits
    const sc = getVisualMiniGameScenario(
      { ...career, semester: 2, traits: ['CLUTCH_FINISHER', 'IRON_LUNGS'] },
      () => 0.1
    );
    assert.ok(sc.weather && sc.weather.venue.length > 3);
    assert.ok(sc.activeTraitNames?.includes('Clutch S2'));
  });

  it('picks real registered teammates and triggers career betrayal & squad synergy events', () => {
    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const roster: Player[] = [
      {
        id: 'pl-1',
        teamId: 'eq-ind-1',
        disciplineId: 'f7-h-1',
        dorsal: 10,
        posicion: 'MED',
        nombre: 'Matías',
        apellidoPaterno: 'Riquelme',
        apellidoMaterno: 'Soto',
        carrera: 'Ingeniería Civil Industrial',
        facultad: 'Facultad de Ingeniería y Ciencias',
        rut: '20.111.222-3',
        numeroMatricula: '202400112',
        correoInstitucional: 'm.riquelme@ufromail.cl',
        nivelAcademico: 'Pregrado',
        fechaNacimiento: '2003-04-12',
        fotografia: '',
        esSeleccionadoUfro: false,
        stats: {
          partidosJugados: 6,
          goles: 4,
          asistencias: 5,
          tarjetasAmarillas: 0,
          tarjetasRojas: 0,
          puntos: 0,
          rebotes: 0,
          triples: 0,
          faltas: 0,
          aces: 0,
          bloqueos: 0,
        },
      },
    ];

    const mates = pickRealTeammates({
      team,
      players: roster,
      playerName: 'Ignacio Vera',
      count: 3,
    });
    assert.equal(mates.length, 3);
    assert.equal(mates[0].name, 'Matías Riquelme');
    assert.equal(mates[0].isRealPlayer, true);

    const career = createInitialCareerState({
      playerName: 'Ignacio Vera',
      careerName: 'Ingeniería Civil Industrial',
      sportKey: 'futbol',
      branch: 'hombre',
      pos: 'DEL',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });

    const synergyEv = pickSquadOrFanbaseEvent({
      career,
      teammates: mates,
      rng: () => 0.1,
    });
    assert.ok(synergyEv && synergyEv.title.includes('Matías Riquelme'));

    const betrayalEv = pickSquadOrFanbaseEvent({
      career: { ...career, betrayedOwnCareer: true },
      teammates: mates,
      rng: () => 0.1,
    });
    assert.ok(betrayalEv && betrayalEv.category === 'RIVAL');
    assert.ok(betrayalEv!.title.toLowerCase().includes('carrera'));
  });

  it('rotates deterministic weekly challenges and persists TOTY cards, traits and trophies in User Album', () => {
    const weekA = getWeeklyChallenges('2026-W20');
    const weekA2 = getWeeklyChallenges('2026-W20');
    assert.equal(weekA.length, 4);
    assert.deepEqual(
      weekA.map((c) => c.id),
      weekA2.map((c) => c.id),
      'Same weekKey must produce identical weekly challenges'
    );

    const clubs = buildLeyendasTeamsFromTournament(SAMPLE_TEAMS, SAMPLE_MATCHES);
    const team = clubs.find((c) => c.realTeamId === 'eq-ind-1')!;
    const career = createInitialCareerState({
      playerName: 'Valentina Millapán',
      careerName: 'Medicina',
      sportKey: 'futbol',
      branch: 'mujer',
      pos: 'DEF',
      team,
      allClubs: clubs,
      rng: () => 0.5,
    });
    career.totalSemesters = 14;
    career.semestersPlayed = 10;
    career.maxOvr = 89;
    career.caps = 10;
    career.climbedFromThirdToFirst = true;
    career.traits = ['PLAYOFF_WALL', 'TOTY_MAGNET'];
    career.trophies = [
      { id: 't1', title: 'Copa Facultad · Medicina', year: 2027, team: team.name },
      { id: 't2', title: 'Campeón Interfacultad UFRO', year: 2027, team: team.name },
    ];
    career.awards = [
      { id: 'toty-2027', title: 'TOTY 2027 · Defensa', year: 2027 },
      { id: 'toty-2028', title: 'TOTY 2028 · Defensa', year: 2028 },
    ];

    const completedIds = evaluateWeeklyChallengesForCareer(career, '2026-W20');
    assert.ok(completedIds.length >= 2, 'Elite career should satisfy multiple weekly challenges');

    const emptyAlbum = createEmptyAlbum('uid-user-1');
    const { nextAlbum, newlyCompletedChallengeIds } = recordCareerProgressIntoAlbum({
      album: emptyAlbum,
      career,
      weekKey: '2026-W20',
      score: 3200,
      countAsCompleted: true,
    });
    assert.equal(nextAlbum.careersCompleted, 1);
    assert.equal(nextAlbum.bestOvr, 89);
    assert.equal(nextAlbum.unlockedTraits.length, 2);
    assert.equal(nextAlbum.unlockedTrophies.length, 2);
    assert.equal(newlyCompletedChallengeIds.length, completedIds.length);
  });
});



