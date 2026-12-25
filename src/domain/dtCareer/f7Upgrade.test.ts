import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILD_UP_STYLES,
  DEFENSIVE_APPROACHES,
  F7_FORMATION_PROFILES,
  getFormationSlotsForPhase,
} from './tacticsCatalog';
import { buildDisciplineUniverse, getReigningTotyYear, getSportFormations } from './clubValuation';
import { createLiveMatchSim, scoreF7PassCandidate, stepLiveMatchSim } from './matchSimEngine';
import { createNewCareerState, registerTransferDeal } from './seasonEngine';
import { signMechonCandidate } from './careerExtras';
import { isEligibleForCantera, sendPlayerToCantera } from './transfersAndAcademy';
import type { Match, Player, Team } from '../../types/tournament';

function makeMockTeams(): Team[] {
  const careers = [
    { c: 'Pedagogía en Educación Física, Deportes y Recreación', f: 'Facultad de Educación, Ciencias Sociales y Humanidades' },
    { c: 'Ingeniería Comercial', f: 'Facultad de Ciencias Jurídicas y Empresariales' },
    { c: 'Ingeniería Civil Informática', f: 'Facultad de Ingeniería y Ciencias' },
    { c: 'Derecho', f: 'Facultad de Ciencias Jurídicas y Empresariales' },
    { c: 'Medicina', f: 'Facultad de Medicina' },
    { c: 'Kinesiología', f: 'Facultad de Medicina' },
    { c: 'Agronomía', f: 'Facultad de Ciencias Agropecuarias y Medioambiente' },
    { c: 'Psicología', f: 'Facultad de Educación, Ciencias Sociales y Humanidades' },
    { c: 'Enfermería', f: 'Facultad de Medicina' },
    { c: 'Odontología', f: 'Facultad de Odontología' },
    { c: 'Ingeniería Civil Industrial', f: 'Facultad de Ingeniería y Ciencias' },
    { c: 'Ingeniería en Construcción', f: 'Facultad de Ingeniería y Ciencias' },
  ];

  const teams: Team[] = [];
  for (let i = 0; i < 12; i += 1) {
    teams.push({
      id: `t-d1-${i}`,
      nombre: `Club Div1 ${i + 1}`,
      sigla: `D1${i}`,
      disciplineId: 'f7-h-1',
      carrera: careers[i].c,
      facultad: careers[i].f,
      groupName: 'Grupo A',
    });
  }
  for (let i = 0; i < 6; i += 1) {
    teams.push({
      id: `t-d2-${i}`,
      nombre: `Club Div2 ${i + 1}`,
      sigla: `D2${i}`,
      disciplineId: 'f7-h-2',
      carrera: careers[i].c,
      facultad: careers[i].f,
      groupName: 'Grupo A',
    });
  }
  for (let i = 0; i < 6; i += 1) {
    teams.push({
      id: `t-d3-${i}`,
      nombre: `Club Div3 ${i + 1}`,
      sigla: `D3${i}`,
      disciplineId: 'f7-h-3',
      carrera: careers[i].c,
      facultad: careers[i].f,
      groupName: 'Grupo A',
    });
  }
  return teams;
}

function createSampleF7Career() {
  const universe = buildDisciplineUniverse(
    'f7-h',
    makeMockTeams(),
    [] as Player[],
    [] as Match[]
  );
  const selectedClubId = universe.clubs[0].id;
  return createNewCareerState({
    managerName: 'DT Prueba',
    gender: 'Masculino',
    career: universe.clubs[0].carrera,
    facultad: universe.clubs[0].facultad,
    disciplineGroup: 'f7-h',
    clubs: universe.clubs,
    players: universe.players,
    selectedClubId,
  });
}

test('F7 catalog exposes 7 real formations with dual-phase coordinates and shortPos labels', () => {
  const formations = getSportFormations('futbol7');
  assert.equal(formations.length, 7);
  const expected = ['1-2-3-1', '1-3-2-1', '1-2-2-2', '1-3-1-2', '1-2-1-2-1', '1-3-3', '1-1-3-1'];
  assert.deepEqual(formations, expected);

  for (const fm of formations) {
    assert.ok(F7_FORMATION_PROFILES[fm], `Missing F7 profile for ${fm}`);
    const inBall = getFormationSlotsForPhase('futbol7', fm, 'with_ball');
    const outBall = getFormationSlotsForPhase('futbol7', fm, 'without_ball');
    assert.equal(inBall.length, 7);
    assert.equal(outBall.length, 7);
    assert.equal(inBall[0].shortPos, 'POR');

    const avgShift =
      inBall.slice(1).reduce((sum, s, idx) => {
        const o = outBall[idx + 1];
        return sum + Math.hypot(s.x - o.x, s.y - o.y);
      }, 0) / 6;
    assert.ok(avgShift > 4, `Formation ${fm} should have meaningful phase shift, got ${avgShift}`);
  }
});

test('scoreF7PassCandidate rewards vertical progression and penalizes needless backpasses', () => {
  const counterBuildUp = BUILD_UP_STYLES.find((b) => b.id === 'COUNTER_VERTICAL')!;
  const forwardScore = scoreF7PassCandidate({
    possessionSide: 'home',
    ownerX: 40,
    ownerY: 50,
    ownerIsGk: false,
    ownerDropToLink: false,
    preferLongBall: true,
    isTransition: true,
    backpassPenalty: counterBuildUp.sim.backpassPenalty,
    candidate: {
      x: 68,
      y: 32,
      ovr: 74,
      isGk: false,
      roleGroup: 'FWD',
      attackXShift: 6,
      passBonus: 1,
      dropToLink: false,
      focus: 'OFENSIVO',
    },
  });

  const backpassToGkScore = scoreF7PassCandidate({
    possessionSide: 'home',
    ownerX: 40,
    ownerY: 50,
    ownerIsGk: false,
    ownerDropToLink: false,
    preferLongBall: true,
    isTransition: true,
    backpassPenalty: counterBuildUp.sim.backpassPenalty,
    candidate: {
      x: 12,
      y: 50,
      ovr: 74,
      isGk: true,
      roleGroup: 'GK',
      attackXShift: 0,
      passBonus: 1,
      dropToLink: false,
      focus: 'EQUILIBRADO',
    },
  });

  assert.ok(
    forwardScore > backpassToGkScore + 4,
    `Expected forward transition (${forwardScore}) to decisively beat needless backpass (${backpassToGkScore})`
  );
});

test('live F7 match simulation runs cleanly across all 7 formations and defensive approaches', () => {
  const state = createSampleF7Career();
  const userClub = state.clubs.find((c) => c.id === state.userClubId)!;
  const oppClub = state.clubs.find(
    (c) => c.id !== userClub.id && c.divisionLevel === userClub.divisionLevel
  )!;
  const formations = getSportFormations('futbol7');

  for (let i = 0; i < formations.length; i += 1) {
    const modUserClub = {
      ...userClub,
      tactics: {
        ...userClub.tactics,
        formation: formations[i],
        buildUpStyle: BUILD_UP_STYLES[i % BUILD_UP_STYLES.length].id,
        defensiveApproach: DEFENSIVE_APPROACHES[i % DEFENSIVE_APPROACHES.length].id,
      },
    };
    const modState = {
      ...state,
      clubs: state.clubs.map((c) => (c.id === userClub.id ? modUserClub : c)),
    };
    const match = modState.matches.find(
      (m) =>
        (m.homeClubId === userClub.id && m.awayClubId === oppClub.id) ||
        (m.awayClubId === userClub.id && m.homeClubId === oppClub.id)
    ) ?? {
      id: `sim-test-${i}`,
      seasonYear: state.seasonYear,
      competition: 'AMISTOSO' as const,
      roundLabel: 'Test',
      dateISO: state.currentDateISO,
      time: '18:00',
      homeClubId: userClub.id,
      awayClubId: oppClub.id,
      homeScore: 0,
      awayScore: 0,
      periodScores: [],
      played: false,
      attendance: 120,
      ticketRevenue: 0,
      events: [],
      highlights: [],
      isUserMatch: true,
    };
    const homeClub = match.homeClubId === userClub.id ? modUserClub : oppClub;
    const awayClub = match.awayClubId === userClub.id ? modUserClub : oppClub;

    const homeStarters = modState.players.filter((p) => p.teamId === homeClub.id).slice(0, 7);
    const awayStarters = modState.players.filter((p) => p.teamId === awayClub.id).slice(0, 7);
    let sim = createLiveMatchSim({
      match,
      sportType: 'futbol7',
      homeClub,
      awayClub,
      homeStarters,
      awayStarters,
      periodDurationSeconds: 10,
    });
    for (let t = 0; t < 25; t += 1) {
      sim = stepLiveMatchSim(sim, 0.25, homeClub, awayClub);
    }
    for (const ent of sim.entities) {
      assert.ok(Number.isFinite(ent.x) && Number.isFinite(ent.y), `NaN coord in ${formations[i]}`);
      assert.ok(ent.x >= 0 && ent.x <= 100 && ent.y >= 0 && ent.y <= 100);
    }
  }
});

test('bidirectional Cantera: enforces sub-21 / Promesa rule, Mechones destination, and direct transfer destination', () => {
  const base = createSampleF7Career();
  const userClub = base.clubs.find((c) => c.id === base.userClubId)!;
  const userSquad = base.players.filter((p) => p.teamId === userClub.id);
  assert.ok(userSquad.length >= 9);

  // Ineligible player (>21 and non-Promesa)
  const veteran = {
    ...userSquad[0],
    age: 24,
    role: 'Titular' as const,
  };
  assert.equal(isEligibleForCantera(veteran), false);
  const stateWithVet = {
    ...base,
    players: base.players.map((p) => (p.id === veteran.id ? veteran : p)),
    youthAcademy: [],
  };
  const denied = sendPlayerToCantera(stateWithVet, veteran.id);
  assert.equal(denied.ok, false);
  assert.ok(denied.reason?.includes('sub-21'));

  // Eligible sub-21 player -> sent to Cantera / Filial B
  const kid = {
    ...userSquad[userSquad.length - 1],
    age: 19,
    role: 'Rotación' as const,
  };
  assert.equal(isEligibleForCantera(kid), true);
  const stateWithKid = {
    ...base,
    players: base.players.map((p) => (p.id === kid.id ? kid : p)),
    youthAcademy: [],
  };
  const sent = sendPlayerToCantera(stateWithKid, kid.id);
  assert.equal(sent.ok, true);
  assert.equal(sent.state.youthAcademy?.length, 1);
  assert.equal(sent.state.youthAcademy?.[0].name, kid.name);
  assert.ok(!sent.state.players.some((p) => p.id === kid.id && p.teamId === userClub.id));

  // Mechones direct to Cantera
  if (sent.state.mechonesTrial && sent.state.mechonesTrial.candidates.length > 0) {
    const firstCand = sent.state.mechonesTrial.candidates[0];
    const mainCountBefore = sent.state.players.filter((p) => p.teamId === userClub.id).length;
    const mechonRes = signMechonCandidate(sent.state, firstCand.id, 'CANTERA');
    assert.ok(!mechonRes.error, mechonRes.error);
    assert.equal(mechonRes.state.youthAcademy?.length, 2);
    assert.equal(
      mechonRes.state.players.filter((p) => p.teamId === userClub.id).length,
      mainCountBefore
    );
  }

  // Direct transfer signing straight to Cantera (free agent for immediate execution)
  const targetFA = base.players.find((p) => p.teamId === 'FREE_AGENT');
  if (targetFA) {
    const trState = {
      ...sent.state,
      clubs: sent.state.clubs.map((c) =>
        c.id === userClub.id ? { ...c, budget: 500_000 } : c
      ),
    };
    const trRes = registerTransferDeal({
      state: trState,
      playerId: targetFA.id,
      fee: 0,
      salary: 12_000,
      role: 'Promesa',
      destination: 'CANTERA',
    });
    assert.ok(!trRes.error, trRes.error);
    assert.equal(trRes.immediate, true);
    assert.ok((trRes.state.youthAcademy ?? []).some((y) => y.name === targetFA.name));
  }
});

test('getReigningTotyYear marks only reigning TOTY winners per season and ignores non-TOTY tags', () => {
  const toty26 = { id: 'p-toty-26', toty2026Tag: 'TOTY 2026' };
  const premiado26 = { id: 'p-prem-26', toty2026Tag: 'Premiado 2026' };
  const finalist26 = { id: 'p-fin-26', toty2026Tag: 'Finalista TOTY' };
  const toty27 = { id: 'p-toty-27', toty2026Tag: undefined };

  // During 2027 with no awardsHistory: only TOTY 2026 winners are crowned
  assert.equal(getReigningTotyYear(toty26, 2027, []), 2026);
  assert.equal(getReigningTotyYear(premiado26, 2027, []), null);
  assert.equal(getReigningTotyYear(finalist26, 2027, []), null);
  assert.equal(getReigningTotyYear(toty27, 2027, []), null);

  // During 2028 with 2027 Gala recorded: only 2027 TOTY winners are crowned
  const awardsHistory = [
    {
      seasonYear: 2027,
      toty: [
        {
          playerId: 'p-toty-27',
          playerName: 'Nuevo Crack',
          dorsal: 9,
          clubId: 'c1',
          clubName: 'Nuevo Club',
          clubSigla: 'NC',
          position: 'DEL',
          slotLabel: 'DEL',
          ovr: 82,
          pj: 14,
          avgRating: 7.9,
          goalsOrPoints: 18,
          assistsOrRebounds: 6,
          isUserClub: true,
        },
      ],
      mvp: null,
      topScorer: null,
      bestDefender: null,
      bestYoungster: null,
      bestManagerName: 'DT Test',
      bestManagerClub: 'NC',
      userAwardBonusPoints: 10,
    },
  ];
  assert.equal(getReigningTotyYear(toty27, 2028, awardsHistory), 2027);
  assert.equal(getReigningTotyYear(toty26, 2028, awardsHistory), null);
  assert.equal(getReigningTotyYear(premiado26, 2028, awardsHistory), null);

  // During 2028 without 2027 awardsHistory: old 2026 tag must not stick
  assert.equal(getReigningTotyYear(toty26, 2028, []), null);
});

