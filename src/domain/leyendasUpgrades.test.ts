import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyForSportsScholarship,
  BASELINE_UFRO_RECORDS,
  buildContractPromiseForOffer,
  buildDailyBlitzScenario,
  buildRivalrySummary,
  buildShootoutConfig,
  buildShootoutMiniGameOutcome,
  buildTotyAnnualLineup,
  canApplyForSportsScholarship,
  computeCampusHypeUpdate,
  createGenerationalRival,
  createInitialCareerState,
  createInitialShootoutState,
  createSeededRng,
  evaluateAndApplyBrokenRecords,
  evaluateContractPromiseAtYearEnd,
  evaluateScholarshipAnnualRenewal,
  evolveGenerationalRival,
  getApproachingRecordAlerts,
  getCampusHypeTier,
  resolveShootoutPlayerAttack,
  resolveShootoutPlayerDefense,
  type LeyendasClub,
  type LeyendasTotySelection,
  type LeyendasTransferOffer,
} from './leyendasEngine';

const SAMPLE_CLUBS: LeyendasClub[] = [
  {
    id: 'club-efi',
    realTeamId: 'team-efi',
    name: 'Efiorentina UFRO',
    sigla: 'EFI',
    carrera: 'Pedagogía en Educación Física',
    facultad: 'FECSH',
    disciplineId: 'f7-h-1',
    sportKey: 'futbol',
    branch: 'hombre',
    div: '1ª División',
    ovr: 86,
    isRealTeam: true,
  },
  {
    id: 'club-ind',
    realTeamId: 'team-ind',
    name: 'Ing. Civil Industrial FC',
    sigla: 'ICI',
    carrera: 'Ingeniería Civil Industrial',
    facultad: 'FICA',
    disciplineId: 'f7-h-1',
    sportKey: 'futbol',
    branch: 'hombre',
    div: '1ª División',
    ovr: 84,
    isRealTeam: true,
  },
  {
    id: 'club-der',
    realTeamId: 'team-der',
    name: 'Derecho Fútbol 7',
    sigla: 'DER',
    carrera: 'Derecho',
    facultad: 'FCJE',
    disciplineId: 'f7-h-1',
    sportKey: 'futbol',
    branch: 'hombre',
    div: '1ª División',
    ovr: 82,
    isRealTeam: true,
  },
  {
    id: 'club-weak',
    realTeamId: 'team-weak',
    name: 'Colista FC',
    sigla: 'COL',
    carrera: 'Sociología',
    facultad: 'FECSH',
    disciplineId: 'f7-h-3',
    sportKey: 'futbol',
    branch: 'hombre',
    div: '3ª División',
    ovr: 64,
    isRealTeam: true,
  },
];

test('TOTY Lineup strictly selects week-by-week high-performing players and excludes weak-team 0-output fillers', () => {
  const selection: LeyendasTotySelection = {
    won: true,
    year: 2026,
    sportKey: 'futbol',
    sportLabel: 'Fútbol 7',
    formationLabel: '1-2-2-2',
    positionCode: 'DEL',
    positionLabel: 'Delantero/a',
    divisionLabel: '1ª División',
    clubName: 'Efiorentina UFRO',
    clubSigla: 'EFI',
    playerOvr: 88,
    individualRating: 9.1,
    annualScore: 86,
    communityVoteShare: 74,
    statHighlight: '11 goles · 4 asist. en 8 PJ',
    wonWithoutTitle: false,
    narrative: 'Campaña brillante.',
    awardRecord: { id: 'toty-2026', title: 'TOTY 2026', year: 2026 },
  };

  // Put weak/inactive players FIRST in the DB array to verify raw DB order is NOT trusted
  const realPlayers = [
    {
      id: 'p-weak-1',
      teamId: 'team-weak',
      nombre: 'Fantasma',
      apellidoPaterno: 'SinGoles',
      posicion: 'Delantero',
      stats: { partidosJugados: 1, goles: 0, asistencias: 0 },
    },
    {
      id: 'p-weak-2',
      teamId: 'team-weak',
      nombre: 'Inactivo',
      apellidoPaterno: 'Colista',
      posicion: 'Mediocampista',
      stats: { partidosJugados: 0, goles: 0, asistencias: 0 },
    },
    {
      id: 'p-star-del',
      teamId: 'team-ind',
      nombre: 'Tomás',
      apellidoPaterno: 'Goleador',
      posicion: 'Delantero',
      esSeleccionadoUfro: true,
      stats: { partidosJugados: 7, goles: 10, asistencias: 3 },
    },
    {
      id: 'p-star-med',
      teamId: 'team-der',
      nombre: 'Sebastián',
      apellidoPaterno: 'Asistidor',
      posicion: 'Mediocampista',
      stats: { partidosJugados: 7, goles: 4, asistencias: 8 },
    },
    {
      id: 'p-star-arq',
      teamId: 'team-efi',
      nombre: 'Matías',
      apellidoPaterno: 'Muralla',
      posicion: 'Arquero',
      esSeleccionadoUfro: true,
      stats: { partidosJugados: 7, goles: 0, asistencias: 1 },
    },
  ];

  const matches = [
    {
      id: 'm1',
      status: 'FINISHED',
      fase: 'Semifinal',
      homeTeamId: 'team-ind',
      awayTeamId: 'team-weak',
      homeScore: 4,
      awayScore: 0,
      attendance: { homePresentIds: ['p-star-del'], awayPresentIds: ['p-weak-1'] },
      events: [
        { playerId: 'p-star-del', type: 'GOL' },
        { playerId: 'p-star-del', type: 'GOL' },
      ],
    },
    {
      id: 'm2',
      status: 'FINISHED',
      fase: 'Final',
      homeTeamId: 'team-efi',
      awayTeamId: 'team-der',
      homeScore: 2,
      awayScore: 1,
      attendance: { homePresentIds: ['p-star-arq'], awayPresentIds: ['p-star-med'] },
      events: [{ playerId: 'p-star-med', type: 'ASISTENCIA' }],
    },
    {
      id: 'm3',
      status: 'FINISHED',
      fase: 'Fase de Grupos',
      homeTeamId: 'team-efi',
      awayTeamId: 'team-weak',
      homeScore: 3,
      awayScore: 0,
      attendance: { homePresentIds: ['p-star-arq'], awayPresentIds: ['p-weak-1'] },
      events: [],
    },
  ];

  const lineup = buildTotyAnnualLineup({
    selection,
    playerName: 'Lucas Morales',
    branch: 'hombre',
    allClubs: SAMPLE_CLUBS,
    realPlayers,
    matches,
    rivalCandidate: {
      name: 'Diego Rival',
      clubName: 'Ing. Civil Industrial FC',
      clubSigla: 'ICI',
      ovr: 87,
    },
  });

  assert.equal(lineup.length, 7);
  const names = lineup.map((s) => s.playerName);
  assert.ok(names.includes('Lucas Morales'), 'User player must be in TOTY');
  assert.ok(names.includes('Tomás Goleador'), 'Top scorer must be selected');
  assert.ok(names.includes('Sebastián Asistidor'), 'Top playmaker must be selected');
  assert.ok(names.includes('Matías Muralla'), 'Clean-sheet keeper must be selected');
  assert.ok(!names.includes('Fantasma SinGoles'), '0-goal weak-team player must be excluded');
  assert.ok(!names.includes('Inactivo Colista'), 'Inactive weak-team player must be excluded');

  // Every selected slot has a concrete week-by-week statLine
  for (const slot of lineup) {
    assert.ok(slot.statLine && slot.statLine.length > 4, `Missing statLine on ${slot.playerName}`);
  }
});

test('Generational Rival evolves in parallel, tracks finals/TOTY/Selección co-op, and produces retirement summary', () => {
  const rival = createGenerationalRival({
    baseRival: {
      name: 'Vicente Soto',
      clubId: 'club-ind',
      clubName: 'Ing. Civil Industrial FC',
      ovr: 76,
      h2hWins: 0,
      h2hLosses: 0,
    },
    rivalClub: SAMPLE_CLUBS[1],
    sportKey: 'futbol',
    rng: () => 0.2,
  });

  const evolved = evolveGenerationalRival({
    rival,
    sportKey: 'futbol',
    year: 2026,
    semester: 2,
    playerOvr: 84,
    playerTeamName: 'Efiorentina UFRO',
    playerWonChampionship: true,
    playerWasFinalist: true,
    playerWonToty: true,
    playerCalledToSeleccion: true,
    rng: () => 0.2, // triggers parallel growth, final clash, and Selección co-op
  });

  assert.ok(evolved.nextRival.ovr >= 78);
  assert.equal(evolved.facedInFinal, true);
  assert.equal(evolved.nextRival.finalsWonByPlayer, 1);
  assert.equal(evolved.nextRival.totyWonByPlayer, 1);
  assert.equal(evolved.coopedInSeleccion, true);
  assert.equal(evolved.nextRival.seleccionCoopMatches, 2);

  const summary = buildRivalrySummary(evolved.nextRival, 'Lucas Morales', 'futbol');
  assert.ok(summary !== null);
  assert.equal(summary.verdictLabel, 'Dominio Histórico');
  assert.match(summary.narrative, /Selección UFRO/);
});

test('Shootout engine handles Football 5-penalty shootout, sudden death, and Basketball 20s scoring', () => {
  const futConfig = buildShootoutConfig({
    year: 2026,
    sportKey: 'futbol',
    teamName: 'Efiorentina UFRO',
    rivalName: 'Ing. Civil Industrial FC',
    playerOvr: 84,
    hypeSweetSpotBonus: 2,
  });
  let state = createInitialShootoutState(futConfig);
  assert.equal(state.config.baseRounds, 5);

  // Force 5 consecutive goals for both sides -> triggers sudden death after 5-5
  for (let i = 0; i < 5; i += 1) {
    const atk = resolveShootoutPlayerAttack({
      state,
      cursorPos: 50, // exact sweet spot -> PERFECT goal
      aimZone: 'RIGHT',
      rng: () => 0.99,
    });
    state = atk.nextState;
    const def = resolveShootoutPlayerDefense({
      state,
      guardZone: 'LEFT',
      rng: () => 0.99, // rival shoots RIGHT & scores
    });
    state = def.nextState;
  }

  assert.equal(state.playerScore, 5);
  assert.equal(state.rivalScore, 5);
  assert.equal(state.suddenDeath, true);
  assert.equal(state.finished, false);

  // Sudden death round 6: player scores, player saves rival -> player wins!
  state = resolveShootoutPlayerAttack({
    state,
    cursorPos: 50,
    aimZone: 'CENTER',
    rng: () => 0.5,
  }).nextState;
  state = resolveShootoutPlayerDefense({
    state,
    guardZone: 'LEFT',
    rng: () => 0.01, // guesses LEFT (zone 0) and saves
  }).nextState;

  assert.equal(state.finished, true);
  assert.equal(state.winner, 'PLAYER');
  const outcome = buildShootoutMiniGameOutcome(state);
  assert.equal(outcome.success, true);
  assert.ok(outcome.ovrXpDelta >= 64);

  // Basketball 20s shootout awards 3 pts on PERFECT shot
  const basqConfig = buildShootoutConfig({
    year: 2026,
    sportKey: 'basquet',
    teamName: 'Medicina Basket',
    rivalName: 'Derecho Basket',
    playerOvr: 82,
  });
  const basqStart = createInitialShootoutState(basqConfig);
  const basqAtk = resolveShootoutPlayerAttack({
    state: basqStart,
    cursorPos: 50,
    aimZone: 'LEFT',
    rng: () => 0.5,
  });
  assert.equal(basqAtk.nextState.playerScore, 3);
});

test('Interactive Beca Deportiva UFRO and enforceable Contract Promises evaluate correctly', () => {
  assert.equal(
    canApplyForSportsScholarship({ ovr: 70, gpa: 5.2, hasScholarship: false }).eligible,
    false
  );
  assert.equal(
    canApplyForSportsScholarship({ ovr: 76, gpa: 5.1, hasScholarship: false }).eligible,
    true
  );

  const app = applyForSportsScholarship({ ovr: 80, gpa: 5.2, caps: 2, rng: () => 0.1 });
  assert.equal(app.approved, true);
  assert.equal(app.hypeDelta, 8);

  // Two consecutive non-compliant years revoke scholarship
  const warn1 = evaluateScholarshipAnnualRenewal({
    status: { active: true, appliedThisYear: false, warningStrikes: 0, obligationSummary: '' },
    ovr: 72,
    gpa: 4.5,
    playedSeleccionThisYear: false,
  });
  assert.equal(warn1.lostScholarship, false);
  assert.equal(warn1.nextStatus.warningStrikes, 1);

  const revoked = evaluateScholarshipAnnualRenewal({
    status: warn1.nextStatus,
    ovr: 72,
    gpa: 4.4,
    playedSeleccionThisYear: false,
  });
  assert.equal(revoked.lostScholarship, true);
  assert.equal(revoked.nextStatus.active, false);

  // Enforceable transfer promise
  const offer: LeyendasTransferOffer = {
    id: 'off-1',
    club: SAMPLE_CLUBS[0],
    rolePromise: 'Estrella del Plantel',
    tag: 'SALTO DE DIVISIÓN',
    pitch: 'Salto a Primera.',
  };
  const promise = buildContractPromiseForOffer({ offer, playerOvr: 78, year: 2026 });
  const evalOk = evaluateContractPromiseAtYearEnd({
    promise,
    currentClub: SAMPLE_CLUBS[0],
    playerOvr: 80,
    reachedSemifinalOrBetter: true,
    wonAnyTrophyThisYear: false,
    promotedThisYear: false,
  });
  assert.ok(evalOk !== null && evalOk.fulfilled === true);
  assert.ok(evalOk.xpBonus > 0 && evalOk.hypeDelta > 0);
});

test('Campus Hype tiers grant accuracy/TOTY bonuses and betrayal applies -24 penalty', () => {
  const highTier = getCampusHypeTier(90, 'futbol');
  assert.equal(highTier.id, 'ESTADIO_REPLETO');
  assert.ok(highTier.sweetSpotBonus > 0);
  assert.ok(highTier.totyVoteBonus > 0);

  const betrayalUpdate = computeCampusHypeUpdate({
    currentHype: 60,
    momentSuccess: true,
    trophiesWonCount: 0,
    wonToty: false,
    stayedLoyalToOwnCareer: false,
    betrayalPenalty: true,
  });
  assert.ok(betrayalUpdate.delta < 0);
  assert.equal(betrayalUpdate.nextHype, 41); // 60 + 5 - 24
});

test('Daily Blitz generates deterministic identical scenarios and PRNG streams for the same Chile day', () => {
  const dateA1 = new Date('2026-07-15T14:00:00Z');
  const dateA2 = new Date('2026-07-15T21:30:00Z');
  const dateB = new Date('2026-07-16T15:00:00Z');

  const s1 = buildDailyBlitzScenario(SAMPLE_CLUBS, dateA1);
  const s2 = buildDailyBlitzScenario(SAMPLE_CLUBS, dateA2);
  const s3 = buildDailyBlitzScenario(SAMPLE_CLUBS, dateB);

  assert.ok(s1 && s2 && s3);
  assert.equal(s1.dayKey, s2.dayKey);
  assert.equal(s1.seed, s2.seed);
  assert.equal(s1.club.id, s2.club.id);
  assert.equal(s1.pos, s2.pos);
  assert.equal(s1.startOvr, s2.startOvr);
  assert.notEqual(s1.seed, s3.seed);

  const rng1 = createSeededRng(s1.seed);
  const rng2 = createSeededRng(s2.seed);
  assert.deepEqual(
    [rng1(), rng1(), rng1()],
    [rng2(), rng2(), rng2()]
  );
});

test('UFRO Records Book detects approaching alerts and breaks permanent records', () => {
  const career = createInitialCareerState({
    playerName: 'Sofía Leyenda',
    careerName: 'Ingeniería Civil Industrial',
    sportKey: 'futbol',
    branch: 'mujer',
    pos: 'DEL',
    team: SAMPLE_CLUBS[1],
    allClubs: SAMPLE_CLUBS,
  });

  // Approach career goals record (baseline is 38 -> 35 is 3 away)
  career.stats.g = 35;
  const alerts = getApproachingRecordAlerts(career, BASELINE_UFRO_RECORDS);
  assert.ok(alerts.some((a) => a.recordId === 'max_career_goals'));

  // Break career goals (41), unbeaten streak (8), and youngest Div 1 champion (19 < 20)
  career.stats.g = 41;
  career.unbeatenClutchStreak = 8;
  const res = evaluateAndApplyBrokenRecords({
    career,
    records: BASELINE_UFRO_RECORDS,
    lastSemesterGoals: 12,
    wonDiv1TitleThisSemester: true,
    playerAge: 19,
  });

  const brokenIds = res.broken.map((b) => b.recordId);
  assert.ok(brokenIds.includes('max_career_goals'));
  assert.ok(brokenIds.includes('max_semester_output'));
  assert.ok(brokenIds.includes('longest_unbeaten_streak'));
  assert.ok(brokenIds.includes('youngest_div1_champion'));

  const updatedGoals = res.nextRecords.find((r) => r.id === 'max_career_goals');
  assert.equal(updatedGoals?.value, 41);
  assert.equal(updatedGoals?.holderName, 'Sofía Leyenda');
  assert.equal(updatedGoals?.isUserBroken, true);
});
