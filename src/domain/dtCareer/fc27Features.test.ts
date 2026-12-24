import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getUfroRecessPeriods,
  isUfroRecessDate,
  isWeekdayISO,
  snapToUfroMatchday,
} from './ufroCalendar';
import {
  VISIBLE_DT_DISCIPLINE_GROUPS,
  type DtClub,
  type DtPlayer,
} from './types';
import {
  applyPostMatchDisciplineAndSharpness,
  computeRoleAffinity,
  computeTacticalFamiliarity,
  evaluateBoardObjectives,
  evaluateJobApplication,
  generateKeyMomentsForMatch,
  getPlayerScoutDisplay,
  getSharpnessOvrDelta,
  migrateLoadedCareerState,
  promoteYouthProspect,
  resolveKeyMomentChoice,
  startScoutAssignment,
  upgradeStaffMember,
} from './fc27Features';
import { createNewCareerState, startNextSeason } from './seasonEngine';

function makeClub(id: string, nombre: string, div: 1 | 2 | 3 = 1): DtClub {
  return {
    id,
    nombre,
    sigla: id.slice(0, 3).toUpperCase(),
    carrera: nombre,
    facultad: 'Ingeniería',
    disciplineId: div === 1 ? 'f7-h-1' : div === 2 ? 'f7-h-2' : 'f7-h-3',
    divisionLevel: div,
    primaryColor: '#707ef9',
    awayColor: '#ffffff',
    kitPattern: 'solid',
    fanClubName: `Barra ${id}`,
    fanChant: '¡Vamos!',
    stadiumName: 'Cancha 1 UFRO',
    budget: 500_000,
    initialBudget: 500_000,
    clubValue: 1_200_000,
    expectations: { sporting: 2, fans: 2, financial: 2 },
    boardSatisfaction: 70,
    fanSatisfaction: 68,
    strengthOvr: 70,
    tactics: {
      formation: '1-2-2-2',
      mentality: 'Equilibrada',
      starterIds: [],
      benchIds: [],
      specialTasks: [],
    },
  };
}

function makePlayersForClub(clubId: string, count = 10): DtPlayer[] {
  const positions = ['Arquero', 'Defensa', 'Defensa', 'Mediocampista', 'Mediocampista', 'Delantero', 'Delantero'];
  return Array.from({ length: count }, (_, i) => ({
    id: `${clubId}-p${i + 1}`,
    name: `Jugador ${clubId} ${i + 1}`,
    teamId: clubId,
    position: positions[i % positions.length],
    dorsal: i + 1,
    age: 20 + (i % 3),
    career: 'Ingeniería Civil',
    facultad: 'Ingeniería',
    ovr: 68 + (i % 5),
    potential: 78 + (i % 6),
    attributes: { pace: 72, shooting: 70, passing: 73, dribbling: 71, defending: 69, physical: 72 },
    marketValue: 90_000,
    salary: 12_000,
    contractYearsLeft: 2,
    role: i < 7 ? 'Titular' : 'Rotación',
    morale: 75,
    fitness: 90,
    isSeleccionadoUfro: false,
    isExternal: false,
    transferListed: false,
    wantToLeave: false,
    injuredDaysRemaining: 0,
    yearsToGraduate: 4,
    training: { focus: 'NINGUNO', weeksRemaining: 0, totalWeeks: 0 },
    stats: { pj: 0, goalsOrPoints: 0, assistsOrRebounds: 0, blocksOrAces: 0, cleanSheets: 0, ratingSum: 0, minutesPlayed: 0 },
  }));
}

function buildTestCareer(scenarioId: 'STANDARD' | 'CRISIS' | 'CANTERA' | 'FEMENINO' = 'STANDARD') {
  const clubs = [
    makeClub('club-a', 'Ingeniería Civil', 1),
    makeClub('club-b', 'Medicina UFRO', 1),
    makeClub('club-c', 'Derecho UFRO', 1),
    makeClub('club-d', 'Kinesiología UFRO', 1),
  ];
  const players = clubs.flatMap((c) => makePlayersForClub(c.id, 10));
  clubs.forEach((c) => {
    c.tactics.starterIds = players.filter((p) => p.teamId === c.id).slice(0, 7).map((p) => p.id);
    c.tactics.benchIds = players.filter((p) => p.teamId === c.id).slice(7).map((p) => p.id);
  });
  return createNewCareerState({
    managerName: 'Profe Test',
    gender: 'Masculino',
    career: 'Ingeniería Civil',
    facultad: 'Ingeniería',
    disciplineGroup: 'f7-h',
    clubs,
    players,
    selectedClubId: 'club-a',
    scenarioId,
  });
}

describe('NOT F.C · Calendario Académico UFRO y Mejoras EA FC 27', () => {
  it('mantiene solo Fútbol 7 (Varones y Mujeres) visible en la selección', () => {
    const ids = VISIBLE_DT_DISCIPLINE_GROUPS.map((g) => g.id);
    assert.deepEqual(ids, ['f7-h', 'f7-m']);
  });

  it('define 4 semanas de receso (2 por semestre) y programa todos los partidos Lun–Vie fuera de receso', () => {
    const recesses = getUfroRecessPeriods(2027);
    assert.equal(recesses.length, 4);
    assert.equal(recesses.filter((r) => r.semester === 1).length, 2);
    assert.equal(recesses.filter((r) => r.semester === 2).length, 2);

    const state = buildTestCareer();
    assert.ok(state.matches.length > 0);
    for (const m of state.matches) {
      assert.equal(isWeekdayISO(m.dateISO), true, `Partido ${m.id} cayó fin de semana: ${m.dateISO}`);
      assert.equal(isUfroRecessDate(m.dateISO), false, `Partido ${m.id} cayó en receso UFRO: ${m.dateISO}`);
    }
    assert.equal(isWeekdayISO(snapToUfroMatchday('2027-05-12', 1)), true);
    assert.equal(isUfroRecessDate(snapToUfroMatchday('2027-05-12', 1)), false);
  });

  it('mantiene continuidad narrativa al seguir en el mismo club y reinicia bienvenida al cambiar', () => {
    const s1 = buildTestCareer();
    const s2Same = startNextSeason(s1, 'club-a');
    assert.equal(s2Same.seasonsAtCurrentClub, 2);
    const sameSubjects = s2Same.threads.map((t) => t.subject).join(' ').toLowerCase();
    assert.equal(sameSubjects.includes('bienvenida'), false);
    assert.equal(sameSubjects.includes('temporada 2'), true);

    const s2Switch = startNextSeason(s1, 'club-b');
    assert.equal(s2Switch.seasonsAtCurrentClub, 1);
    const switchSubjects = s2Switch.threads.map((t) => t.subject).join(' ').toLowerCase();
    assert.equal(switchSubjects.includes('bienvenida'), true);
  });

  it('evalúa ojeo (fog of war), staff, roles FC IQ, ritmo, sanciones, cantera y objetivos', () => {
    const state = buildTestCareer('CANTERA');
    assert.ok((state.youthAcademy ?? []).length >= 6);
    assert.ok((state.boardObjectives ?? []).length >= 3);

    // Fog of war & scouting assignment
    const ext = state.players.find((p) => p.teamId !== state.userClubId)!;
    const before = getPlayerScoutDisplay(state, ext);
    assert.equal(before.exact, false);
    const scouted = startScoutAssignment(state, ext.id);
    assert.equal(scouted.ok, true);

    // Staff upgrade
    const up = upgradeStaffMember(state, 'OJEADOR');
    assert.equal(up.ok, true);
    assert.equal(up.state.staff?.find((s) => s.role === 'OJEADOR')?.stars, 3);

    // FC IQ roles & familiarity
    const club = state.clubs[0];
    const starters = state.players.filter((p) => club.tactics.starterIds.includes(p.id));
    const fam = computeTacticalFamiliarity(club, starters, 2);
    assert.ok(fam >= 30 && fam <= 100);
    assert.ok(['++', '+', 'NEUTRAL', 'MISMATCH'].includes(computeRoleAffinity(starters[0]).affinity));

    // Sharpness & 3-yellow suspension
    assert.ok(getSharpnessOvrDelta({ sharpness: 92, fitness: 80 }) === 3);
    assert.ok(getSharpnessOvrDelta({ sharpness: 15, fitness: 80 }) === -3);
    const seeded = state.players.map((p) =>
      p.id === starters[0].id ? { ...p, yellowCardsSeason: 2 } : p
    );
    const disc = applyPostMatchDisciplineAndSharpness(
      seeded,
      state.userClubId,
      starters.map((s) => s.id),
      [{ teamId: state.userClubId, playerId: starters[0].id, type: 'YELLOW_CARD' }],
      2,
      false
    );
    assert.equal(disc.players.find((p) => p.id === starters[0].id)?.suspendedMatchesRemaining, 1);

    // Promote youth prospect
    const firstProspect = state.youthAcademy![0];
    const promoted = promoteYouthProspect(state, firstProspect.id);
    assert.equal(promoted.ok, true);

    // Live objectives evaluation
    assert.ok(evaluateBoardObjectives(state).length >= 3);
  });

  it('permite postular a clubes cruzados F7 y resuelve Momentos Clave', () => {
    const state = buildTestCareer();
    const res = evaluateJobApplication({
      state,
      target: {
        id: 'f7m-club-1',
        nombre: 'Medicina F7 Mujeres',
        sigla: 'MFM',
        carrera: 'Medicina',
        facultad: 'Medicina',
        disciplineGroup: 'f7-m',
        disciplineId: 'f7-m',
        divisionLevel: 1,
        strengthOvr: 70,
        budget: 450_000,
        primaryColor: '#707ef9',
        awayColor: '#ffffff',
        kitPattern: 'solid',
        isCurrentClub: false,
      },
    });
    assert.equal(typeof res.accepted, 'boolean');
    assert.ok(res.approvalChancePct >= 8 && res.approvalChancePct <= 96);

    const moments = generateKeyMomentsForMatch('Club A', 'Club B', 'm-test-1', {
      starName: 'Martina Palma',
      starRoleLabel: 'EXT++',
      duoLabel: 'Martina–Fabiana',
      sharpnessAvg: 80,
      roleBonus: 0.05,
    });
    assert.equal(moments.length, 4);
    const out = resolveKeyMomentChoice(moments[0], moments[0].options[0], 72, 68, 'seed-1', {
      starName: 'Martina Palma',
      roleBonus: 0.05,
    });
    assert.equal(typeof out.narration, 'string');
  });

  it('migra partidas antiguas corrigiendo rol de arquero (POR) y ajustando fechas de fin de semana', () => {
    const base = buildTestCareer();
    const brokenKeeper = {
      ...base.players[0],
      position: 'POR',
      assignedRole: 'HOLDING_MID' as const,
      sharpness: undefined,
    };
    const legacyState = {
      ...base,
      currentDateISO: '2027-03-14', // Domingo
      players: [brokenKeeper, ...base.players.slice(1)],
      matches: base.matches.map((m, idx) =>
        idx === 0 ? { ...m, played: false, dateISO: '2027-03-14' } : m
      ),
    };

    const migrated = migrateLoadedCareerState(legacyState, snapToUfroMatchday);
    assert.notEqual(migrated.players[0].assignedRole, 'HOLDING_MID');
    assert.equal(typeof migrated.players[0].sharpness, 'number');
    assert.equal(isWeekdayISO(migrated.currentDateISO), true);
    assert.equal(isWeekdayISO(migrated.matches[0].dateISO), true);
    assert.equal(isUfroRecessDate(migrated.matches[0].dateISO), false);
  });
});
