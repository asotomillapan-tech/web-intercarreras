import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAY_STYLES,
  computeClubStarRating,
  computeExpectedPlayerRole,
  computePlayerPlayStyleFit,
  computeTeamPlayStyleFit,
  formatStarRatingLabel,
} from './playStyles';
import { evaluateF7ShotContext } from './matchSimEngine';
import {
  DEFAULT_SCOUT_INSTRUCTIONS,
  advanceReserveLeagueAndAcademy,
  buildInitialReserveLeague,
  buildRegenFreeAgentForGraduate,
  computeAutoScoutRecommendations,
  maybeGenerateLoanRequestThread,
} from './transfersAndAcademy';
import { normalizeOvrCalibrationConfig } from './ovrCalibrationConfig';
import { calculateExactAgeFromDob } from '../tursoHelpers';
import { applyChatReplyToState } from './narrativeEngine';
import type { DtCareerState, DtClub, DtPlayer } from './types';

function makeMockClub(overrides: Partial<DtClub> = {}): DtClub {
  return {
    id: overrides.id ?? 'club-1',
    nombre: overrides.nombre ?? 'Ing. Civil FC',
    sigla: overrides.sigla ?? 'CIV',
    facultad: overrides.facultad ?? 'FICA',
    disciplineId: overrides.disciplineId ?? 'f7-h-1',
    disciplineGroup: overrides.disciplineGroup ?? 'f7-h',
    divisionLevel: overrides.divisionLevel ?? 1,
    strengthOvr: overrides.strengthOvr ?? 76,
    budget: overrides.budget ?? 450_000,
    boardSatisfaction: overrides.boardSatisfaction ?? 72,
    fanSatisfaction: overrides.fanSatisfaction ?? 74,
    stage2026Label: overrides.stage2026Label ?? 'Semis 2026',
    tactics: overrides.tactics ?? {
      formation: '1-2-2-2',
      mentality: 'Equilibrada',
      playStyleId: 'BALANCED_CONTROL',
      starterIds: ['p-gk', 'p-def', 'p-mid', 'p-fwd'],
      benchIds: ['p-bench'],
      specialTasks: [],
    },
    ...overrides,
  } as DtClub;
}

function makeMockPlayer(overrides: Partial<DtPlayer> = {}): DtPlayer {
  const ovr = overrides.ovr ?? 72;
  return {
    id: overrides.id ?? 'p-1',
    name: overrides.name ?? 'Carlos Soto',
    teamId: overrides.teamId ?? 'club-1',
    disciplineGroup: overrides.disciplineGroup ?? 'f7-h',
    position: overrides.position ?? 'Mediocampista',
    dorsal: overrides.dorsal ?? 8,
    age: overrides.age ?? 21,
    career: overrides.career ?? 'Ingeniería Civil',
    facultad: overrides.facultad ?? 'FICA',
    ovr,
    potential: overrides.potential ?? 80,
    attributes: overrides.attributes ?? {
      pace: ovr,
      shooting: ovr,
      passing: ovr,
      dribbling: ovr,
      defending: ovr,
      physical: ovr,
    },
    recentRatings: [],
    marketValue: overrides.marketValue ?? 180_000,
    salary: overrides.salary ?? 28_000,
    contractYearsLeft: overrides.contractYearsLeft ?? 2,
    role: overrides.role ?? 'Titular',
    morale: overrides.morale ?? 76,
    fitness: overrides.fitness ?? 92,
    sharpness: overrides.sharpness ?? 70,
    yellowCardsSeason: 0,
    suspendedMatchesRemaining: 0,
    isSeleccionadoUfro: overrides.isSeleccionadoUfro ?? false,
    isExternal: overrides.isExternal ?? false,
    transferListed: false,
    wantToLeave: false,
    injuredDaysRemaining: 0,
    yearsToGraduate: overrides.yearsToGraduate ?? 3,
    training: { focus: 'NINGUNO', weeksRemaining: 0, totalWeeks: 0 },
    stats: overrides.stats ?? {
      pj: 0,
      goalsOrPoints: 0,
      assistsOrRebounds: 0,
      blocksOrAces: 0,
      cleanSheets: 0,
      ratingSum: 0,
      minutesPlayed: 0,
    },
    ...overrides,
  };
}

function makeMinimalState(overrides: Partial<DtCareerState> = {}): DtCareerState {
  const clubs = overrides.clubs ?? [
    makeMockClub({ id: 'club-1', nombre: 'Civil FC', sigla: 'CIV', divisionLevel: 1, strengthOvr: 78 }),
    makeMockClub({ id: 'club-2', nombre: 'Derecho FC', sigla: 'DER', divisionLevel: 1, strengthOvr: 74 }),
    makeMockClub({ id: 'club-3', nombre: 'Agronomía FC', sigla: 'AGR', divisionLevel: 2, strengthOvr: 69 }),
    makeMockClub({ id: 'club-4', nombre: 'Química FC', sigla: 'QUI', divisionLevel: 3, strengthOvr: 62 }),
  ];
  const players = overrides.players ?? [
    makeMockPlayer({ id: 'p-gk', position: 'Arquero', teamId: 'club-1', ovr: 74 }),
    makeMockPlayer({ id: 'p-def', position: 'Defensa', teamId: 'club-1', ovr: 75 }),
    makeMockPlayer({ id: 'p-mid', position: 'Mediocampista', teamId: 'club-1', ovr: 76 }),
    makeMockPlayer({ id: 'p-fwd', position: 'Delantero', teamId: 'club-1', ovr: 78 }),
    makeMockPlayer({ id: 'p-bench', position: 'Delantero', teamId: 'club-1', ovr: 67, age: 19, stats: { pj: 0, goalsOrPoints: 0, assistsOrRebounds: 0, blocksOrAces: 0, cleanSheets: 0, ratingSum: 0, minutesPlayed: 0 } }),
    makeMockPlayer({ id: 'p-ext-1', name: 'Tomás Reyes', position: 'Mediocampista', teamId: 'club-2', ovr: 75, age: 20, career: 'Derecho', attributes: { pace: 68, shooting: 70, passing: 88, dribbling: 84, defending: 64, physical: 60 } }),
    makeMockPlayer({ id: 'p-ext-2', name: 'Felipe Lara', position: 'Delantero', teamId: 'FREE_AGENT', ovr: 71, age: 19, career: 'Medicina', attributes: { pace: 89, shooting: 79, passing: 60, dribbling: 70, defending: 45, physical: 85 } }),
  ];
  return {
    version: 1,
    disciplineGroup: 'f7-h',
    userClubId: 'club-1',
    seasonYear: 2027,
    currentDateISO: '2027-04-16',
    transferWindowStartISO: '2027-03-08',
    transferWindowEndISO: '2027-04-30',
    activeTab: 'central',
    manager: { name: 'DT Test', age: 28, nationality: 'CL', reputation: 65, seasonsManaged: 1, trophies: 0 },
    settings: { primaryColor: '#2563eb', secondaryColor: '#ffffff', difficulty: 'normal', autoSave: true },
    clubs,
    players,
    matches: [],
    threads: [],
    newsFeed: [],
    pendingTransfers: [],
    staff: [{ role: 'OJEADOR', name: 'Ojeador Jefe', stars: 3, upgradeCost: 120_000 }],
    youthAcademy: [
      {
        id: 'pl-youth-1',
        name: 'Lucas Vera',
        position: 'Delantero',
        age: 18,
        ovrMin: 60,
        ovrMax: 66,
        trueOvr: 63,
        potMin: 74,
        potMax: 84,
        truePotential: 79,
        career: 'Ingeniería Civil',
        facultad: 'FICA',
        trainingProgress: 80,
      },
    ],
    ...overrides,
  } as DtCareerState;
}

describe('Play styles & global club stars', () => {
  it('exposes exactly 8 play styles from Tiki-Taka to Contraataque', () => {
    assert.equal(PLAY_STYLES.length, 8);
    assert.equal(PLAY_STYLES[0].id, 'TIKI_TAKA');
    assert.equal(PLAY_STYLES[PLAY_STYLES.length - 1].id, 'COUNTER_ATTACK');
  });

  it('differentiates Tiki-Taka vs Contraataque compatibility by player attributes', () => {
    const playmaker = makeMockPlayer({
      ovr: 74,
      attributes: { pace: 64, shooting: 68, passing: 90, dribbling: 86, defending: 62, physical: 58 },
    });
    const sprinter = makeMockPlayer({
      ovr: 74,
      attributes: { pace: 91, shooting: 78, passing: 58, dribbling: 68, defending: 50, physical: 88 },
    });

    assert.ok(
      computePlayerPlayStyleFit(playmaker, 'TIKI_TAKA').score >
        computePlayerPlayStyleFit(playmaker, 'COUNTER_ATTACK').score
    );
    assert.ok(
      computePlayerPlayStyleFit(sprinter, 'COUNTER_ATTACK').score >
        computePlayerPlayStyleFit(sprinter, 'TIKI_TAKA').score
    );
    assert.ok(computeTeamPlayStyleFit([playmaker, sprinter], 'BALANCED_CONTROL') >= 25);
  });

  it('computes global 0.5–5.0 star ratings in half-star steps and never returns 0', () => {
    const allClubs = [
      { strengthOvr: 55 },
      { strengthOvr: 62 },
      { strengthOvr: 70 },
      { strengthOvr: 78 },
      { strengthOvr: 84 },
    ];
    for (const ovr of [30, 50, 55, 62, 70, 78, 84, 99]) {
      const stars = computeClubStarRating(ovr, allClubs);
      assert.ok(stars >= 0.5 && stars <= 5.0, `Expected 0.5..5.0 got ${stars}`);
      assert.equal((stars * 2) % 1, 0, `Expected half-star step got ${stars}`);
      assert.equal(formatStarRatingLabel(stars), stars.toFixed(1));
    }
    assert.ok(computeClubStarRating(84, allClubs) > computeClubStarRating(55, allClubs));
  });
});

describe('Realistic role expectations & loan requests', () => {
  it('prevents young low-OVR player from expecting Estrella at a strong club', () => {
    const strongClub = makeMockClub({ divisionLevel: 1, strengthOvr: 79 });
    const squadOvrs = [80, 79, 78, 77, 76, 74, 72];
    const youngProspect = makeMockPlayer({ age: 18, ovr: 65, potential: 78 });
    const veteranStar = makeMockPlayer({ age: 23, ovr: 82, potential: 84, isSeleccionadoUfro: true });

    const prospectRole = computeExpectedPlayerRole({
      player: youngProspect,
      targetClub: strongClub,
      clubSquadOvrs: squadOvrs,
    });
    const starRole = computeExpectedPlayerRole({
      player: veteranStar,
      targetClub: strongClub,
      clubSquadOvrs: squadOvrs,
    });

    assert.ok(prospectRole === 'Promesa' || prospectRole === 'Rotación', `Got ${prospectRole}`);
    assert.equal(starRole, 'Estrella');
  });

  it('approves and denies incoming loan request chat replies properly', () => {
    const base = makeMinimalState();
    const loanThread = {
      id: 'thr-loan-req-p-bench-2027',
      senderRole: 'JUGADOR' as const,
      senderName: 'Bench Player',
      subject: 'Solicitud de cesión',
      relatedPlayerId: 'p-bench',
      loanRequestClubId: 'club-3',
      loanRequestSeasons: 1,
      unread: true,
      resolved: false,
      messages: [],
      replyOptions: [
        { id: 'approve-loan', label: 'Aprobar', tone: 'accept-offer' as const, previewText: 'Ok', effectHint: '' },
        { id: 'deny-loan-firm', label: 'Rechazar', tone: 'firm' as const, previewText: 'No', effectHint: '' },
      ],
    };
    const withThread = { ...base, threads: [loanThread] };

    const approved = applyChatReplyToState(withThread, loanThread.id, 'approve-loan');
    const loanedPlayer = approved.players.find((p) => p.id === 'p-bench');
    assert.equal(loanedPlayer?.loanedToClubId, 'club-3');
    assert.equal(loanedPlayer?.loanSeasonsLeft, 1);

    const denied = applyChatReplyToState(withThread, loanThread.id, 'deny-loan-firm');
    const stayedPlayer = denied.players.find((p) => p.id === 'p-bench');
    assert.equal(stayedPlayer?.loanedToClubId, undefined);
    assert.ok((stayedPlayer?.morale ?? 100) < 76);
  });

  it('generates loan requests when conditions are met without crashing', () => {
    const matches = Array.from({ length: 4 }, (_, i) => ({
      id: `m-${i}`,
      isUserMatch: true,
      played: true,
    })) as DtCareerState['matches'];
    const state = makeMinimalState({ matches });
    // Either returns a valid loan thread or null (deterministic 1-in-3 cadence)
    const maybe = maybeGenerateLoanRequestThread(state);
    if (maybe) {
      assert.ok(maybe.loanRequestClubId);
      assert.ok(maybe.replyOptions?.some((o) => o.id === 'approve-loan'));
    }
  });
});

describe('F7 simulation 1v1 shot context', () => {
  it('forces shot and forbids backward pass when striker is clean through vs GK', () => {
    const homeBreakaway = evaluateF7ShotContext({
      possessionSide: 'home',
      ownerX: 78,
      ownerY: 50,
      defenderXs: [52, 58, 60], // all defenders behind striker
      isGoalkeeper: false,
    });
    assert.equal(homeBreakaway.isOneOnOne, true);
    assert.equal(homeBreakaway.forbidBackwardPass, true);

    const awayBreakaway = evaluateF7ShotContext({
      possessionSide: 'away',
      ownerX: 22,
      ownerY: 48,
      defenderXs: [45, 50, 55],
      isGoalkeeper: false,
    });
    assert.equal(awayBreakaway.isOneOnOne, true);
    assert.equal(awayBreakaway.forbidBackwardPass, true);

    const gk = evaluateF7ShotContext({
      possessionSide: 'home',
      ownerX: 8,
      ownerY: 50,
      defenderXs: [20, 30],
      isGoalkeeper: true,
    });
    assert.equal(gk.isOneOnOne, false);
    assert.equal(gk.forbidBackwardPass, false);
  });
});

describe('Scouting instructions, grad regens, Filial B reserve league & ages', () => {
  it('filters auto-scout recommendations using Scout Instructions', () => {
    const state = makeMinimalState();
    const freeOnly = computeAutoScoutRecommendations(state, {
      ...DEFAULT_SCOUT_INSTRUCTIONS,
      onlyFreeAgents: true,
    });
    assert.equal(freeOnly.length, 1);
    assert.equal(freeOnly[0].teamId, 'FREE_AGENT');

    const byCareer = computeAutoScoutRecommendations(state, {
      ...DEFAULT_SCOUT_INSTRUCTIONS,
      career: 'Derecho',
    });
    assert.equal(byCareer.length, 1);
    assert.equal(byCareer[0].career, 'Derecho');
  });

  it('spawns FREE_AGENT regen matching position, career, faculty, and similar potential', () => {
    const grad = makeMockPlayer({
      id: 'grad-10',
      name: 'Ignacio Muñoz',
      position: 'Delantero',
      career: 'Medicina',
      facultad: 'Medicina',
      potential: 84,
      age: 24,
    });
    const regen = buildRegenFreeAgentForGraduate({
      graduated: grad,
      nextYear: 2028,
      isFemale: false,
      index: 0,
    });
    assert.equal(regen.teamId, 'FREE_AGENT');
    assert.equal(regen.position, 'Delantero');
    assert.equal(regen.career, 'Medicina');
    assert.equal(regen.facultad, 'Medicina');
    assert.notEqual(regen.name, grad.name);
    assert.ok(regen.age >= 18 && regen.age <= 19);
    assert.ok(Math.abs(regen.potential - grad.potential) <= 2);
  });

  it('simulates Filial B reserve league for 1st/2nd div clubs and keeps 3rd div training-only', () => {
    const stateDiv1 = makeMinimalState({
      reserveLeagueRows: buildInitialReserveLeague(makeMinimalState().clubs),
    });
    const res1 = advanceReserveLeagueAndAcademy({ state: stateDiv1, roundLabel: 'Fecha 1 B' });
    assert.ok(res1.reserveLeagueRows.some((r) => r.pj > 0));
    assert.equal(res1.youthAcademy[0].competingInReserve, true);
    assert.equal(res1.youthAcademy[0].reserveStats?.pj, 1);

    const stateDiv3 = makeMinimalState({
      userClubId: 'club-4',
      reserveLeagueRows: buildInitialReserveLeague(makeMinimalState().clubs),
    });
    const res3 = advanceReserveLeagueAndAcademy({ state: stateDiv3, roundLabel: 'Fecha 1 B' });
    assert.equal(res3.youthAcademy[0].competingInReserve, false);
    assert.equal(res3.youthAcademy[0].reserveStats?.pj ?? 0, 0);
  });

  it('preserves clamped manual age overrides and calculates exact age in Santiago TZ', () => {
    const norm = normalizeOvrCalibrationConfig({
      manualOverrides: {
        'p-1': { ovr: 80, potential: 86, age: 19 },
        'p-2': { ovr: 70, age: 99 },
      },
    });
    assert.equal(norm.manualOverrides['p-1']?.age, 19);
    assert.equal(norm.manualOverrides['p-2']?.age, 45);

    const age = calculateExactAgeFromDob(
      '2004-05-15',
      new Date('2026-05-14T23:30:00-04:00'),
      'America/Santiago'
    );
    assert.equal(age, 21);
    const ageOnBday = calculateExactAgeFromDob(
      '2004-05-15',
      new Date('2026-05-15T00:30:00-04:00'),
      'America/Santiago'
    );
    assert.equal(ageOnBday, 22);
  });
});
