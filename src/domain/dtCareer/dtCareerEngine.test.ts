import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Match, Player, Team } from '../../types/tournament';
import {
  applyDivisionSwap,
  buildDefaultTacticalPresets,
  buildDisciplineUniverse,
  CLUB_COLOR_SWATCHES,
  colorDistance,
  computePlayerPotential,
  CURRENT_OVR_CALIBRATION_VERSION,
  ensurePlayerAttributes,
  estimateClubExpectations,
  getPlayerFormInfo,
  getPositionAffinity,
  mapAwardsPositionKeyToDtPosition,
  recalibrateCareerSaveOvrs,
  reconcileClubLineup,
  resolveNonClashingKitColors,
  syncCareerRealPlayerAges,
  validateSquadAddition,
} from './clubValuation';
import { calculateExactAgeFromDob } from '../tursoHelpers';
import {
  getSuggestedInstructionsForPosition,
  isGoalkeeperPositionText,
  PLAYER_INSTRUCTIONS_BY_SPORT,
  resolvePlayerInstruction,
} from './tacticsCatalog';
import type { DtCareerState } from './types';
import {
  advanceOneDay,
  advanceToNextEvent,
  applyMatchResultToState,
  computeLiguillaStandings,
  createNewCareerState,
  formatCareerDateSpanish,
  generateIncomingTransferOffer,
  generateTieredLeagueFixtures,
  getMatchWinnerId,
  prepareFarewellMatch,
  registerTransferDeal,
  simulateUntilDate,
  startNextSeason,
} from './seasonEngine';
import {
  applyChatReplyToState,
  buildSigningOfferLetter,
  evaluateClubTransferOffer,
  evaluatePlayerContractOffer,
  slugifyFanClubHandle,
} from './narrativeEngine';
import {
  applyHalftimeTalk,
  applyIndividualHalftimeTalk,
  applyLiveFormationChange,
  applyLiveInstructionChange,
  applyLivePositionSwap,
  applyLiveTacticalPreset,
  applyLiveTouchlineShout,
  createLiveMatchSim,
  finishLiveMatchInstantly,
  finishPenaltyShootoutInstantly,
  HALFTIME_TALK_META,
  INDIVIDUAL_HALFTIME_TALK_META,
  isKnockoutMatch,
  isShootoutMathematicallyOver,
  quickSimMatch,
  resumeNextPeriod,
  rollMatchWeather,
  stepLiveMatchSim,
  takePenaltyKick,
} from './matchSimEngine';
import {
  applyPostMatchPressReply,
  buildRivalScoutingReport,
  computeDivisionLeaders,
  computeLineupChemistry,
  computeSeasonAwards,
  evaluatePerformanceClauses,
  evaluateSponsorProgress,
  getGraduatingPlayers,
  getUfroExamContextForCareer,
  loanPlayerToLowerDivision,
  maybeGenerateExamEventThread,
  maybeSendGraduationWarningThread,
  recordMatchPairChemistry,
  runClubFundraiser,
  selectSeasonSponsor,
  signMechonCandidate,
  SPONSOR_CATALOG,
} from './careerExtras';
import {
  buildCompactSlotSummary,
  compactCareerForStorage,
  computeSaveChecksum,
  decodeCareerFromStorage,
  encodeCareerForStorage,
  hydrateCareerState,
} from './saveStorage';
import {
  applyPlayerOneOnOneTalk,
  applyPreMatchPress,
  applyRecoverySession,
  applyTeamMeeting,
  createPlayerPromise,
  dismissDeadlineDay,
  evaluateExpiredPromisesOnDay,
  getActivePromiseForPlayer,
  getPlayerTalkCooldownRemaining,
  getRecoverySessionCooldownRemaining,
  getTeamMeetingCooldownRemaining,
  hasCompletedPreMatchPress,
  maybeGenerateDynamicCampusEvent,
  maybeGenerateRivalDtPreMatchPost,
  RECOVERY_SESSION_COST_CLP,
  replyToNewsPostAsDt,
  resolveDeadlineDayDeal,
  setWeeklyTrainingLoad,
  toggleNewsPostLike,
  triggerDeadlineDayEvent,
} from './interactionsEngine';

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

describe('DT Career Domain Engine', () => {
  it('computes career-sensitive expectations (Educación Física sporting vs Comercial financial)', () => {
    const teams = makeMockTeams();
    const edFis = estimateClubExpectations(teams[0], 72, 1);
    const ingCom = estimateClubExpectations(teams[1], 65, 1);
    assert.ok(edFis.sporting >= 3, 'Educación Física should have high sporting expectations');
    assert.ok(ingCom.financial >= 3, 'Ingeniería Comercial should have high financial expectations');
  });

  it('builds playable squads with realistic fallback players and Free Agents', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    assert.equal(clubs.length, 24);
    for (const c of clubs) {
      const squad = players.filter((p) => p.teamId === c.id);
      assert.ok(squad.length >= 11, `Club ${c.nombre} should have >=11 players`);
      assert.ok(squad.length <= 16, `Club ${c.nombre} should respect max 16 players`);
    }
    const freeAgents = players.filter((p) => p.teamId === 'FREE_AGENT');
    assert.ok(freeAgents.length >= 12, 'Should seed free agents');
  });

  it('swaps a 1st division club into 3rd division and unsettles high-OVR players', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    // Boost a star on t-d1-0 to guarantee ovr >= 68
    const boosted = players.map((p) =>
      p.teamId === 't-d1-0' ? { ...p, ovr: 76, morale: 80 } : p
    );
    const swapped = applyDivisionSwap(clubs, boosted, 't-d1-0', 't-d3-0');
    const c1 = swapped.clubs.find((c) => c.id === 't-d1-0')!;
    const c3 = swapped.clubs.find((c) => c.id === 't-d3-0')!;
    assert.equal(c1.divisionLevel, 3);
    assert.equal(c3.divisionLevel, 1);

    const unsettled = swapped.players.filter((p) => p.teamId === 't-d1-0' && p.wantToLeave);
    assert.ok(unsettled.length > 0, 'High-OVR players should want to leave after demotion to 3rd division');
  });

  it('schedules 6 tiered league matches for the user club and formats 2027 dates in Spanish', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    const fixtures = generateTieredLeagueFixtures({
      clubs,
      seasonYear: 2027,
      disciplineGroup: 'f7-h',
      userClubId: 't-d1-0',
    });
    const userLeagueMatches = fixtures.filter(
      (m) => m.competition === 'LIGA' && (m.homeClubId === 't-d1-0' || m.awayClubId === 't-d1-0')
    );
    assert.equal(userLeagueMatches.length, 6);
    assert.equal(formatCareerDateSpanish('2027-08-08'), 'DOMINGO, 8 DE AGOSTO');

    const career = createNewCareerState({
      managerName: 'Alex Rivera',
      gender: 'Masculino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });
    const letter = buildSigningOfferLetter(career.manager.name, career.clubs[0]);
    assert.ok(letter.greeting.includes('Alex Rivera'));
    assert.ok(career.threads.length >= 2);
  });

  it('enforces squad limits (max 16, max 4 externals, max 4 UFRO selected) and queues mid-season transfers', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    const career = createNewCareerState({
      managerName: 'Camila Soto',
      gender: 'Femenino',
      career: 'Derecho',
      facultad: 'Facultad de Ciencias Jurídicas y Empresariales',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
      customBudget: 1_000_000,
    });
    const userClub = career.clubs.find((c) => c.id === 't-d1-0')!;
    const userSquad = career.players.filter((p) => p.teamId === userClub.id);

    // Build 4 externals and test 5th external rejection
    const fourExternals = userSquad.slice(0, 4).map((p) => ({
      ...p,
      career: 'Otra Carrera Distinta',
      isExternal: true,
    }));
    const fifthExt = { ...userSquad[4], id: 'ext-5', career: 'Otra Carrera 2', isExternal: true };
    const extCheck = validateSquadAddition('f7-h', userClub, fourExternals, fifthExt);
    assert.equal(extCheck.valid, false);
    assert.ok(extCheck.reason?.includes('externos'));

    // Negotiate a mid-season club transfer (outside opening preseason window) -> should queue for July transfer window
    const midSeasonCareer = { ...career, currentDateISO: '2027-04-01' };
    const targetPlayer = midSeasonCareer.players.find(
      (p) => p.teamId === 't-d1-1' && p.career === userClub.carrera
    ) ?? midSeasonCareer.players.find((p) => p.teamId === 't-d1-1')!;
    const deal = registerTransferDeal({
      state: midSeasonCareer,
      playerId: targetPlayer.id,
      fee: 80_000,
      salary: 35_000,
      role: 'Titular',
    });
    assert.equal(deal.error, undefined);
    assert.equal(deal.immediate, false);
    assert.equal(deal.state.pendingTransfers.length, 1);
    assert.equal(deal.state.pendingTransfers[0].joinsOnDateISO, career.transferWindowStartISO);
  });

  it('evaluates club & player negotiations including higher-division resistance and release clause', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    const div1Club = clubs.find((c) => c.divisionLevel === 1)!;
    const div3Club = clubs.find((c) => c.divisionLevel === 3)!;
    const star = {
      ...players.find((p) => p.teamId === div1Club.id)!,
      ovr: 80,
      salary: 40_000,
      releaseClause: 250_000,
    };

    const clauseResp = evaluateClubTransferOffer({
      player: star,
      sellingClub: div1Club,
      buyingClub: div3Club,
      offeredFee: 250_000,
      round: 1,
    });
    assert.equal(clauseResp.accepted, true);

    const dropResp = evaluatePlayerContractOffer({
      player: star,
      fromClubDivision: 1,
      targetClub: div3Club,
      offeredSalary: 42_000,
      offeredRole: 'Titular',
      round: 1,
      isRenewal: false,
    });
    assert.equal(dropResp.accepted, false);
    assert.ok((dropResp.counterSalary ?? 0) > star.salary);
  });

  it('simulates live 2D match periods with halftime break, full season progression, chat reply, and Farewell Match', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let career = createNewCareerState({
      managerName: 'Diego Morales',
      gender: 'Masculino',
      career: 'Bachillerato en Ciencias Sociales',
      facultad: 'Facultad de Educación, Ciencias Sociales y Humanidades',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    // Advance to first match
    career = advanceToNextEvent(career);
    const match = career.matches.find(
      (m) => m.isUserMatch && !m.played && m.dateISO === career.currentDateISO
    );
    assert.ok(match, 'Should stop on first matchday');

    const home = career.clubs.find((c) => c.id === match!.homeClubId)!;
    const away = career.clubs.find((c) => c.id === match!.awayClubId)!;
    const homeStarters = career.players.filter((p) => p.teamId === home.id).slice(0, 7);
    const awayStarters = career.players.filter((p) => p.teamId === away.id).slice(0, 7);

    let sim = createLiveMatchSim({
      match: match!,
      sportType: 'futbol7',
      homeClub: home,
      awayClub: away,
      homeStarters,
      awayStarters,
      periodDurationSeconds: 10,
    });
    // Step through half 1 to trigger PERIOD_BREAK (allow extra ticks for goal celebrations)
    for (let i = 0; i < 28 && sim.status === 'PLAYING'; i += 1) {
      sim = stepLiveMatchSim(sim, 1, home, away);
    }
    assert.equal(sim.status, 'PERIOD_BREAK');
    sim = resumeNextPeriod(sim);
    assert.equal(sim.period, 2);
    sim = finishLiveMatchInstantly(sim, home, away);
    assert.equal(sim.status, 'FINISHED');

    career = applyMatchResultToState(career, match!.id, sim);
    assert.equal(
      career.manager.totalWins + career.manager.totalDraws + career.manager.totalLosses,
      1
    );

    // Test interactive reply if a replyable thread exists
    const replyable = {
      id: 'thr-test-reply',
      senderRole: 'JUGADOR' as const,
      senderName: homeStarters[0].name,
      subject: 'Minutos',
      relatedPlayerId: homeStarters[0].id,
      unread: true,
      resolved: false,
      messages: [{ id: 'm1', sender: 'THEM' as const, text: 'Quiero jugar', dateISO: career.currentDateISO }],
      replyOptions: [
        { id: 'calm', label: 'Tranquilizar', tone: 'friendly' as const, previewText: 'Jugarás pronto' },
      ],
    };
    career = applyChatReplyToState({ ...career, threads: [replyable, ...career.threads] }, 'thr-test-reply', 'calm');
    assert.equal(career.threads[0].resolved, true);

    // Simulate rest of season to Nov 26
    career = simulateUntilDate(career, '2027-11-28');
    assert.equal(career.seasonStage, 'FIN_TEMPORADA');
    assert.ok(career.seasonSummary);

    // Start next season (2028) & prepare farewell match
    const nextSeason = startNextSeason(career, career.userClubId, false);
    assert.equal(nextSeason.seasonYear, 2028);

    const farewell = prepareFarewellMatch(career);
    assert.equal(farewell.phase, 'farewell');
    assert.ok(farewell.clubs.some((c) => c.nombre === 'Diego Morales FC'));
    const fwMatch = farewell.matches.find((m) => m.id === farewell.farewellMatchId)!;
    const fwSim = quickSimMatch({
      match: fwMatch,
      sportType: 'futbol7',
      homeClub: farewell.clubs.find((c) => c.id === fwMatch.homeClubId)!,
      awayClub: farewell.clubs.find((c) => c.id === fwMatch.awayClubId)!,
      homeStarters: farewell.players.filter((p) => p.teamId === fwMatch.homeClubId).slice(0, 7),
      awayStarters: farewell.players.filter((p) => p.teamId === fwMatch.awayClubId).slice(0, 7),
      allowDraw: true,
    });
    assert.equal(fwSim.status, 'FINISHED');
  });

  it('allows swapping a 2nd or 3rd division F7 Men club into 1st division cleanly', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    const swapped = applyDivisionSwap(clubs, players, 't-d2-0', 't-d1-0');
    const promoted = swapped.clubs.find((c) => c.id === 't-d2-0')!;
    const demoted = swapped.clubs.find((c) => c.id === 't-d1-0')!;
    assert.equal(promoted.divisionLevel, 1);
    assert.equal(promoted.disciplineId, 'f7-h-1');
    assert.equal(demoted.divisionLevel, 2);
    assert.equal(demoted.disciplineId, 'f7-h-2');
    assert.ok(
      swapped.players.filter((p) => p.teamId === 't-d2-0').every((p) => !p.wantToLeave),
      'Promoted club players should be happy to play in 1st division'
    );
  });

  it('generates realistic incoming transfer offers for transfer-listed players and completes sale on accept', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let career = createNewCareerState({
      managerName: 'Sofía Castro',
      gender: 'Femenino',
      career: 'Ingeniería Comercial',
      facultad: 'Facultad de Ciencias Jurídicas y Empresariales',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    const userClubInitial = career.clubs.find((c) => c.id === 't-d1-0')!;
    const starterId = userClubInitial.tactics.starterIds[2];
    const userPlayer = career.players.find((p) => p.id === starterId)!;
    const initialBudget = userClubInitial.budget;

    // Mark starter as transfer-listed (currentDateISO is March — OUTSIDE transfer window)
    career = {
      ...career,
      players: career.players.map((p) =>
        p.id === userPlayer.id ? { ...p, transferListed: true, ovr: 74, marketValue: 120_000 } : p
      ),
    };

    career = generateIncomingTransferOffer(career, () => 0.1, true);
    const offerThread = career.threads.find(
      (t) => t.relatedPlayerId === userPlayer.id && t.transferOfferClubId && !t.resolved
    );
    assert.ok(offerThread, 'Should generate an incoming transfer offer thread');
    assert.ok((offerThread!.transferOfferFee ?? 0) >= 25_000);

    // Accept the offer outside both transfer windows (mid-semester): player stays until July window opens
    career = { ...career, currentDateISO: '2027-04-01' };
    career = applyChatReplyToState(career, offerThread!.id, 'offer-accept');
    const preAgreedPlayer = career.players.find((p) => p.id === userPlayer.id)!;
    const updatedClub = career.clubs.find((c) => c.id === 't-d1-0')!;
    assert.equal(preAgreedPlayer.teamId, 't-d1-0', 'Sold player must stay until transfer window opens');
    assert.equal(updatedClub.budget, initialBudget + (offerThread!.transferOfferFee ?? 0));
    assert.equal(career.threads.find((t) => t.id === offerThread!.id)!.resolved, true);
    const pendingSale = career.pendingTransfers.find(
      (tr) => tr.playerId === userPlayer.id && !tr.completed
    );
    assert.ok(pendingSale, 'Sale outside window must be queued in pendingTransfers');
    assert.equal(pendingSale!.joinsOnDateISO, career.transferWindowStartISO);

    // Advance to transfer window start: sale executes and departed starter is auto-replaced on pitch
    career = simulateUntilDate(career, career.transferWindowStartISO);
    const departedPlayer = career.players.find((p) => p.id === userPlayer.id)!;
    assert.equal(departedPlayer.teamId, offerThread!.transferOfferClubId);
    const clubAfterWindow = career.clubs.find((c) => c.id === 't-d1-0')!;
    const squadIdsAfterWindow = new Set(
      career.players.filter((p) => p.teamId === 't-d1-0').map((p) => p.id)
    );
    assert.equal(clubAfterWindow.tactics.starterIds.length, 7, 'Pitch must stay full with 7 starters');
    assert.ok(!clubAfterWindow.tactics.starterIds.includes(userPlayer.id));
    for (const sid of clubAfterWindow.tactics.starterIds) {
      assert.ok(squadIdsAfterWindow.has(sid), `Starter ${sid} must belong to user club`);
    }

    // Inside transfer window: accepting an offer executes immediately and auto-replaces starter
    const secondStarterId = clubAfterWindow.tactics.starterIds[3];
    career = {
      ...career,
      players: career.players.map((p) =>
        p.id === secondStarterId ? { ...p, transferListed: true, ovr: 75, marketValue: 130_000 } : p
      ),
    };
    career = generateIncomingTransferOffer(career, () => 0.1, true);
    const inWindowOffer = career.threads.find(
      (t) => t.relatedPlayerId === secondStarterId && t.transferOfferClubId && !t.resolved
    );
    assert.ok(inWindowOffer, 'Should generate an in-window offer');
    career = applyChatReplyToState(career, inWindowOffer!.id, 'offer-accept');
    assert.equal(
      career.players.find((p) => p.id === secondStarterId)!.teamId,
      inWindowOffer!.transferOfferClubId,
      'Sale inside transfer window executes immediately'
    );
    const clubAfterInWindowSale = career.clubs.find((c) => c.id === 't-d1-0')!;
    const squadIdsNow = new Set(
      career.players.filter((p) => p.teamId === 't-d1-0').map((p) => p.id)
    );
    assert.equal(clubAfterInWindowSale.tactics.starterIds.length, 7, 'Pitch must still have 7 starters');
    assert.ok(!clubAfterInWindowSale.tactics.starterIds.includes(secondStarterId));
    for (const sid of clubAfterInWindowSale.tactics.starterIds) {
      assert.ok(squadIdsNow.has(sid), `Starter ${sid} must belong to user club`);
    }

    // Reconciling a stale/corrupted lineup with missing/transferred IDs restores full starters
    const corruptedTactics = {
      ...clubAfterInWindowSale.tactics,
      starterIds: [
        clubAfterInWindowSale.tactics.starterIds[0],
        'non-existent-transferred-id',
        clubAfterInWindowSale.tactics.starterIds[2],
      ],
    };
    const healed = reconcileClubLineup(
      corruptedTactics,
      career.players.filter((p) => p.teamId === 't-d1-0'),
      'f7-h'
    );
    assert.equal(healed.starterIds.length, 7);
    assert.equal(new Set(healed.starterIds).size, 7);
    assert.equal(healed.starterIds[0], clubAfterInWindowSale.tactics.starterIds[0]);
    assert.equal(healed.starterIds[2], clubAfterInWindowSale.tactics.starterIds[2]);
    for (const sid of healed.starterIds) {
      assert.ok(squadIdsNow.has(sid));
    }
  });

  it('simulates ALL divisions (1st, 2nd, 3rd) Playoffs + Liguillas and promotes/relegates AI clubs across seasons', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let career = createNewCareerState({
      managerName: 'Ignacio Vera',
      gender: 'Masculino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    career = simulateUntilDate(career, '2027-11-28');
    assert.equal(career.seasonStage, 'FIN_TEMPORADA');
    assert.ok(career.seasonSummary, 'Season summary must exist');

    // Verify Playoffs were played in ALL 3 divisions (1, 2, 3)
    for (const div of [1, 2, 3] as const) {
      const divFinals = career.matches.filter(
        (m) => m.competition === 'PLAYOFFS' && m.divisionLevel === div && m.bracketRound === 'FINAL' && m.played
      );
      assert.equal(divFinals.length, 1, `Division ${div} must have a completed Playoff Final`);
    }

    // Verify Liguilla 1-2 and 2-3 standings exist with played matches
    const lig12 = computeLiguillaStandings(career.clubs, career.matches, '1-2');
    const lig23 = computeLiguillaStandings(career.clubs, career.matches, '2-3');
    assert.ok(lig12.length >= 4 && lig12.some((r) => r.pj > 0), 'Liguilla 1-2 must be simulated');
    assert.ok(lig23.length >= 4 && lig23.some((r) => r.pj > 0), 'Liguilla 2-3 must be simulated');

    // Verify real promotions & relegations across divisions
    const movements = career.seasonSummary!.divisionMovements ?? [];
    assert.ok(movements.length >= 4, 'Should have promotions and relegations across divisions');

    const nextSeason = startNextSeason(career, career.userClubId, false);
    for (const mv of movements) {
      const movedClub = nextSeason.clubs.find((c) => c.id === mv.clubId)!;
      assert.equal(
        movedClub.divisionLevel,
        mv.toDiv,
        `${mv.clubName} should move from div ${mv.fromDiv} to div ${mv.toDiv}`
      );
    }
  });

  it('steps through realistic 2D pass/shot trajectories and goal celebration state cleanly', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    const home = clubs[0];
    const away = clubs[1];
    const homeStarters = players.filter((p) => p.teamId === home.id).slice(0, 7);
    const awayStarters = players.filter((p) => p.teamId === away.id).slice(0, 7);

    let sim = createLiveMatchSim({
      match: {
        id: 'm-phys-test',
        seasonYear: 2027,
        dateISO: '2027-03-14',
        time: '15:00',
        competition: 'LIGA',
        roundLabel: 'Fecha 1',
        divisionLevel: 1,
        homeClubId: home.id,
        awayClubId: away.id,
        played: false,
        homeScore: 0,
        awayScore: 0,
        periodScores: [],
        attendance: 200,
        highlights: [],
        isUserMatch: true,
      },
      sportType: 'futbol7',
      homeClub: home,
      awayClub: away,
      homeStarters,
      awayStarters,
      periodDurationSeconds: 60,
    });

    let sawPassOrShot = false;
    let sawGoalEvent = false;
    let seed = 1;
    const detRng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 160 && sim.status === 'PLAYING'; i += 1) {
      sim = stepLiveMatchSim(sim, 0.25, home, away, detRng, false);
      assert.ok(!Number.isNaN(sim.ballX) && !Number.isNaN(sim.ballY), 'Ball coords must be valid');
      if (sim.phase === 'PASS_FLIGHT' || sim.phase === 'SHOT_FLIGHT') sawPassOrShot = true;
      if (sim.goalEvent) sawGoalEvent = true;
    }

    assert.ok(sawPassOrShot, 'Should transition through pass or shot flight phases');
    assert.ok(sawGoalEvent || sim.highlights.length > 0, 'Should generate visual events/highlights');
  });

  it('guarantees non-clashing Home and Away kit colors across 24 club swatches', () => {
    assert.ok(CLUB_COLOR_SWATCHES.length >= 24, 'Should offer at least 24 colors');

    // Identical primary colors -> away switches to its alternate color
    const res1 = resolveNonClashingKitColors({
      homePrimary: '#707ef9',
      awayPrimary: '#707ef9',
      awayAlternate: '#f8fafc',
    });
    assert.equal(res1.homeColor, '#707ef9');
    assert.equal(res1.awayColor, '#f8fafc');
    assert.equal(res1.awayUsedAlternate, true);
    assert.ok(colorDistance(res1.homeColor, res1.awayColor) >= 120);

    // Even if both away primary AND away alternate clash with home -> picks contrasting 3rd fallback
    const res2 = resolveNonClashingKitColors({
      homePrimary: '#dc2626',
      awayPrimary: '#ef4444',
      awayAlternate: '#b91c1c',
    });
    assert.equal(res2.awayUsedAlternate, true);
    assert.ok(colorDistance(res2.homeColor, res2.awayColor) >= 120);

    // Distinct primary colors -> keeps away primary
    const res3 = resolveNonClashingKitColors({
      homePrimary: '#2563eb',
      awayPrimary: '#eab308',
      awayAlternate: '#f8fafc',
    });
    assert.equal(res3.awayColor, '#eab308');
    assert.equal(res3.awayUsedAlternate, false);
  });

  it('applies halftime locker-room talk once per break and resets on next period', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    const home = clubs[0];
    const away = clubs[1];
    const homeStarters = players.filter((p) => p.teamId === home.id).slice(0, 7);
    const awayStarters = players.filter((p) => p.teamId === away.id).slice(0, 7);

    let sim = createLiveMatchSim({
      match: {
        id: 'm-talk-test',
        seasonYear: 2027,
        dateISO: '2027-03-14',
        time: '15:00',
        competition: 'LIGA',
        roundLabel: 'Fecha 1',
        divisionLevel: 1,
        homeClubId: home.id,
        awayClubId: away.id,
        played: false,
        homeScore: 0,
        awayScore: 0,
        periodScores: [],
        attendance: 200,
        highlights: [],
        isUserMatch: true,
      },
      sportType: 'futbol7',
      homeClub: home,
      awayClub: away,
      homeStarters,
      awayStarters,
      periodDurationSeconds: 10,
    });

    for (let i = 0; i < 25 && sim.status === 'PLAYING'; i += 1) {
      sim = stepLiveMatchSim(sim, 1, home, away);
    }
    assert.equal(sim.status, 'PERIOD_BREAK');
    const beforeRating = sim.entities.find((e) => e.side === 'home')!.rating;
    const talked = applyHalftimeTalk(sim, 'home', 'MOTIVATE');
    assert.equal(talked.halftimeTalkUsed, true);
    assert.ok(talked.entities.find((e) => e.side === 'home')!.rating >= beforeRating);

    const resumed = resumeNextPeriod(talked);
    assert.equal(resumed.halftimeTalkUsed, false);
  });

  it('runs campus fundraisers with cooldowns and signs $0 freshmen in Pruebas de Mechones', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let career = createNewCareerState({
      managerName: 'Valeria Díaz',
      gender: 'Femenino',
      career: 'Kinesiología',
      facultad: 'Facultad de Medicina',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    const startBudget = career.clubs.find((c) => c.id === 't-d1-0')!.budget;
    const fund1 = runClubFundraiser(career, 'COMPLETADA', () => 0.5);
    assert.equal(fund1.error, undefined);
    assert.ok(fund1.amountRaised >= 65_000);
    assert.equal(
      fund1.state.clubs.find((c) => c.id === 't-d1-0')!.budget,
      startBudget + fund1.amountRaised
    );

    // Repeating immediately should be blocked by cooldown
    const fund2 = runClubFundraiser(fund1.state, 'COMPLETADA', () => 0.5);
    assert.ok(fund2.error, 'Fundraiser should enforce cooldown');

    // Mechones scouting trial: 5 candidates, sign 2 for $0, 3rd blocked
    career = fund1.state;
    assert.ok(career.mechonesTrial && career.mechonesTrial.candidates.length === 5);
    const s1 = signMechonCandidate(career, career.mechonesTrial!.candidates[0].id);
    assert.equal(s1.error, undefined);
    const s2 = signMechonCandidate(s1.state, s1.state.mechonesTrial!.candidates[1].id);
    assert.equal(s2.error, undefined);
    const s3 = signMechonCandidate(s2.state, s2.state.mechonesTrial!.candidates[2].id);
    assert.ok(s3.error, 'Should cap mechones signings at maxSignings (2)');
  });

  it('computes season-end Gala Awards & TOTY (7-man F7 lineup), press replies, and exam threads', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let career = createNewCareerState({
      managerName: 'Tomás Fuentes',
      gender: 'Masculino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    // University exam thread + reply
    career = maybeGenerateExamEventThread(career, () => 0.1, true);
    const examThread = career.threads.find((t) => t.id.startsWith('thr-exam-'));
    assert.ok(examThread, 'Should generate an exam week thread');
    career = applyChatReplyToState(career, examThread!.id, 'exam-allow');
    assert.equal(career.threads.find((t) => t.id === examThread!.id)!.resolved, true);

    // Post-match press reply publishes @notintercarreras news
    const firstMatch = career.matches.find((m) => m.isUserMatch)!;
    const beforeNews = career.newsFeed.length;
    career = applyPostMatchPressReply(career, firstMatch.id, 'praise-fans');
    assert.ok(career.newsFeed.length >= beforeNews);
    assert.equal(career.newsFeed[0].tag, 'ZONA MIXTA');

    // Simulate full season -> verify TOTY & Awards Gala
    career = simulateUntilDate(career, '2027-11-28');
    const awards = career.seasonSummary?.awards ?? computeSeasonAwards(career);
    assert.ok(awards.mvp, 'Season Awards must include MVP');
    assert.ok(awards.topScorer, 'Season Awards must include Top Scorer');
    assert.equal(awards.toty.length, 7, 'F7 TOTY must have 7 starting slots');
    assert.equal(career.awardsHistory?.length, 1, 'Awards history must store completed season Gala');
  });

  it('enforces IFAB 5-kick & sudden-death penalty shootout rules and resolves tied Playoffs without draws', () => {
    // 1. Knockout classification
    assert.equal(isKnockoutMatch({ competition: 'PLAYOFFS' }), true);
    assert.equal(isKnockoutMatch({ competition: 'FINAL_FOUR' }), true);
    assert.equal(isKnockoutMatch({ competition: 'COPA_FACULTAD' }), true);
    assert.equal(isKnockoutMatch({ competition: 'LIGA' }), false);
    assert.equal(isKnockoutMatch({ competition: 'LIGUILLA' }), false);

    // 2. Mathematical clinch & sudden death checks
    assert.equal(isShootoutMathematicallyOver(3, 0, 3, 3), 'home'); // 3-0 after 3 each -> clinched
    assert.equal(isShootoutMathematicallyOver(2, 0, 2, 2), null); // 3 kicks left for away -> alive
    assert.equal(isShootoutMathematicallyOver(4, 4, 5, 5), null); // tied after 5 -> sudden death
    assert.equal(isShootoutMathematicallyOver(5, 4, 6, 5), null); // away still gets round 6 kick
    assert.equal(isShootoutMathematicallyOver(5, 4, 6, 6), 'home'); // round 6 finished -> home wins
    assert.equal(isShootoutMathematicallyOver(4, 5, 6, 6), 'away'); // away wins sudden death

    // 3. Live tied Playoff Final transitions to PENALTY_SHOOTOUT -> awards winner & trophy
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let career = createNewCareerState({
      managerName: 'Diego Valdés',
      gender: 'Masculino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    const homeClub = career.clubs.find((c) => c.id === 't-d1-0')!;
    const awayClub = career.clubs.find((c) => c.id === 't-d1-1')!;
    const playoffFinal = {
      id: 'po-final-test-1',
      seasonYear: 2027,
      dateISO: career.currentDateISO,
      time: '18:00',
      competition: 'PLAYOFFS' as const,
      roundLabel: 'Final Playoffs 1ª División',
      divisionLevel: 1 as const,
      bracketRound: 'FINAL' as const,
      homeClubId: homeClub.id,
      awayClubId: awayClub.id,
      played: false,
      homeScore: 0,
      awayScore: 0,
      periodScores: [],
      attendance: 420,
      highlights: [],
      isUserMatch: true,
    };
    career = { ...career, matches: [playoffFinal, ...career.matches] };

    const homeStarters = career.players.filter((p) => p.teamId === homeClub.id).slice(0, 7);
    const awayStarters = career.players.filter((p) => p.teamId === awayClub.id).slice(0, 7);

    let sim = createLiveMatchSim({
      match: playoffFinal,
      sportType: 'futbol7',
      homeClub,
      awayClub,
      homeStarters,
      awayStarters,
      periodDurationSeconds: 10,
    });
    assert.equal(sim.allowDraw, false, 'Playoff match must forbid draws automatically');

    // Force end of 2nd half at 1-1 draw -> must enter PENALTY_SHOOTOUT
    sim = {
      ...sim,
      period: 2,
      elapsedInPeriod: 9.9,
      homeScore: 1,
      awayScore: 1,
      periodScores: [
        { home: 1, away: 0 },
        { home: 0, away: 1 },
      ],
    };
    sim = stepLiveMatchSim(sim, 0.5, homeClub, awayClub, () => 0.99, true);
    assert.equal(sim.status, 'PENALTY_SHOOTOUT', 'Tied F7 playoff must enter PENALTY_SHOOTOUT');
    assert.ok(sim.penaltyShootout, 'Penalty shootout state must be initialized');

    // Take an interactive kick with user directional choice, then finish shootout
    sim = takePenaltyKick(sim, homeClub, awayClub, { aim: 'LEFT', keeperDive: 'RIGHT' }, () => 0.5);
    assert.equal(sim.penaltyShootout!.kicks.length, 1);
    assert.equal(sim.penaltyShootout!.kicks[0].scored, true);
    assert.equal(sim.penaltyShootout!.homeScore, 1);

    sim = finishPenaltyShootoutInstantly(sim, homeClub, awayClub, () => 0.42);
    assert.equal(sim.status, 'FINISHED');
    assert.ok(sim.penaltyShootout!.winnerSide === 'home' || sim.penaltyShootout!.winnerSide === 'away');
    assert.notEqual(sim.penaltyShootout!.homeScore, sim.penaltyShootout!.awayScore);

    // Apply result -> verify Match persists penaltyShootout & getMatchWinnerId honors away wins too
    career = applyMatchResultToState(career, playoffFinal.id, sim);
    const savedMatch = career.matches.find((m) => m.id === playoffFinal.id)!;
    assert.ok(savedMatch.penaltyShootout, 'Saved playoff match must retain penaltyShootout summary');
    const expectedWinnerId =
      savedMatch.penaltyShootout!.winnerSide === 'home' ? homeClub.id : awayClub.id;
    assert.equal(getMatchWinnerId(savedMatch), expectedWinnerId);
    if (savedMatch.penaltyShootout!.winnerSide === 'home') {
      assert.ok(
        career.manager.titles.some((t) => t.title.includes('Campeón Intercarreras')),
        'Winning Playoff Final on penalties must award the championship trophy'
      );
    }

    // 4. Full season simulation: ZERO knockout matches can finish unresolved in a draw
    const fullSeason = simulateUntilDate(career, '2027-11-28');
    const playedKnockouts = fullSeason.matches.filter(
      (m) => m.played && isKnockoutMatch(m)
    );
    assert.ok(playedKnockouts.length > 0, 'Season must include played knockout matches');
    for (const km of playedKnockouts) {
      const hasClearWinner = km.homeScore !== km.awayScore || Boolean(km.penaltyShootout?.winnerSide);
      assert.ok(
        hasClearWinner,
        `Knockout match ${km.id} (${km.competition}) ended in an unresolved tie ${km.homeScore}-${km.awayScore}`
      );
    }
  });

  it('NOT F.C: recalibrates 2026 team/player OVR with dynamic intra-squad spread and exclusive TOTY winner tier', () => {
    const teams = makeMockTeams();
    const emptyStats = {
      partidosJugados: 6,
      goles: 0,
      asistencias: 0,
      tarjetasAmarillas: 0,
      tarjetasRojas: 0,
      puntos: 0,
      rebotes: 0,
      triples: 0,
      faltas: 0,
      aces: 0,
      bloqueos: 0,
    };
    const makeRealPlayer = (
      id: string,
      teamId: string,
      nombre: string,
      apellidoPaterno: string,
      posicion: string,
      dorsal: number,
      goles: number,
      pj: number = 6,
      dob: string = '2004-05-10'
    ): Player => ({
      id,
      teamId,
      disciplineId: 'f7-h-1',
      dorsal,
      posicion,
      nombre,
      apellidoPaterno,
      apellidoMaterno: 'UFRO',
      carrera: 'Pedagogía en Educación Física, Deportes y Recreación',
      facultad: 'Facultad de Educación, Ciencias Sociales y Humanidades',
      rut: '20.000.000-1',
      numeroMatricula: '20260001',
      correoInstitucional: `${id}@ufromail.cl`,
      nivelAcademico: 'Pregrado',
      fechaNacimiento: dob,
      fotografia: '',
      esSeleccionadoUfro: false,
      stats: { ...emptyStats, goles, partidosJugados: pj },
    });

    // Simulate a dominant 2026 Champion roster (like Efineza) with 12 players:
    // 2 TOTY 2026 winners + 10 non-TOTY teammates across starters, rotation & youngsters
    const realPlayers: Player[] = [
      makeRealPlayer('p-ef-toty-1', 't-d1-0', 'Luciano', 'Villarroel', 'Delantero', 9, 14, 7, '2003-04-12'),
      makeRealPlayer('p-ef-toty-2', 't-d1-0', 'Matías', 'Rojas', 'Arquero', 1, 0, 7, '2003-09-18'),
      makeRealPlayer('p-ef-3', 't-d1-0', 'Vicente', 'Soto', 'Delantero', 11, 5, 7, '2004-02-01'),
      makeRealPlayer('p-ef-4', 't-d1-0', 'Diego', 'Muñoz', 'Mediocampista', 8, 3, 7, '2003-11-11'),
      makeRealPlayer('p-ef-5', 't-d1-0', 'Tomás', 'Díaz', 'Defensa', 4, 1, 6, '2004-06-20'),
      makeRealPlayer('p-ef-6', 't-d1-0', 'Felipe', 'Silva', 'Defensa', 5, 0, 6, '2004-03-09'),
      makeRealPlayer('p-ef-7', 't-d1-0', 'Nicolás', 'Araya', 'Mediocampista', 6, 0, 5, '2005-01-15'),
      makeRealPlayer('p-ef-8', 't-d1-0', 'Joaquín', 'Torres', 'Defensa', 14, 0, 4, '2005-07-22'),
      makeRealPlayer('p-ef-9', 't-d1-0', 'Lucas', 'Fuentes', 'Mediocampista', 16, 0, 3, '2006-05-03'),
      makeRealPlayer('p-ef-10', 't-d1-0', 'Bastián', 'Reyes', 'Delantero', 21, 0, 2, '2007-08-19'),
      makeRealPlayer('p-ef-11', 't-d1-0', 'Cristóbal', 'Vargas', 'Defensa', 24, 0, 1, '2008-03-11'),
      makeRealPlayer('p-ef-12', 't-d1-0', 'Esteban', 'Castro', 'Mediocampista', 28, 0, 1, '2008-10-02'),
      // Runner-up players
      makeRealPlayer('p-avg-1', 't-d1-1', 'Pedro', 'Tapia', 'Delantero', 11, 1, 6, '2004-05-10'),
      makeRealPlayer('p-avg-2', 't-d1-1', 'Andrés', 'Navarro', 'Defensa', 22, 0, 2, '2008-04-10'),
    ];

    const makeFinMatch = (id: string, fase: Match['fase'], homeScore: number, awayScore: number): Match => ({
      id,
      disciplineId: 'f7-h-1',
      groupName: fase === 'Grupos' ? 'Grupo A' : 'Playoffs',
      fase,
      jornada: 10,
      status: 'FINALIZADO',
      fecha: '2026-11-20',
      hora: '18:00',
      cancha: 'Cancha 1',
      homeTeamId: 't-d1-0',
      awayTeamId: 't-d1-1',
      homeScore,
      awayScore,
      periodLabel: 'Final',
      clock: '00:00',
      periods: [{ home: homeScore, away: awayScore }],
      fouls: { home: 2, away: 3 },
      timeouts: { home: 0, away: 0 },
      events: [],
      refereeId: 'ref-1',
    });

    const realMatches: Match[] = [
      makeFinMatch('m26-g1', 'Grupos', 4, 0),
      makeFinMatch('m26-g2', 'Grupos', 3, 1),
      makeFinMatch('m26-sf', 'Semifinal', 4, 0),
      makeFinMatch('m26-final', 'Final', 3, 0),
    ];

    const { clubs, players } = buildDisciplineUniverse(
      'f7-h',
      teams,
      realPlayers,
      realMatches,
      {
        awardsSummary: {
          totyWinnerIds: ['p-ef-toty-1', 'p-ef-toty-2'],
          totyRunnerUpIds: ['p-ef-3'],
          totyVoteCounts: {
            'p-ef-toty-1': 42,
            'p-ef-toty-2': 28,
            'p-ef-3': 12,
          },
          championshipMvpCounts: { 'p-ef-toty-1': 19 },
        },
      }
    );

    const champClub = clubs.find((c) => c.id === 't-d1-0')!;
    const runnerClub = clubs.find((c) => c.id === 't-d1-1')!;
    const champSquad = players.filter((p) => p.teamId === 't-d1-0');
    const nonTotyChamp = champSquad.filter((p) => p.id !== 'p-ef-toty-1' && p.id !== 'p-ef-toty-2');
    const totyStar = players.find((p) => p.id === 'p-ef-toty-1')!;
    const totyKeeper = players.find((p) => p.id === 'p-ef-toty-2')!;
    const avg = players.find((p) => p.id === 'p-avg-1')!;

    assert.ok(champClub.strengthOvr > runnerClub.strengthOvr, '2026 champion should have higher OVR than runner-up');
    assert.ok(champClub.stage2026Label?.includes('Campeón'), 'Champion club should record 2026 stage label');

    // Non-TOTY champion teammates must have dynamic spread (NOT all stuck at 89!)
    const nonTotyOvrs = nonTotyChamp.map((p) => p.ovr);
    const nonTotyMin = Math.min(...nonTotyOvrs);
    const nonTotyMax = Math.max(...nonTotyOvrs);
    const distinctNonToty = new Set(nonTotyOvrs).size;
    assert.ok(
      nonTotyMax - nonTotyMin >= 9,
      `Champion non-TOTY squad must span at least 9 OVR points, got ${nonTotyMin}..${nonTotyMax}`
    );
    assert.ok(
      distinctNonToty >= 6,
      `Champion non-TOTY squad should have at least 6 distinct OVR values, got ${distinctNonToty}`
    );
    assert.ok(nonTotyMax <= 84, `Non-TOTY regular teammates should not exceed 84, got ${nonTotyMax}`);

    // Official TOTY 2026 winners must stand strictly above every non-TOTY teammate AND differ from each other
    assert.equal(totyStar.toty2026Tag, 'TOTY 2026');
    assert.equal(totyKeeper.toty2026Tag, 'TOTY 2026');
    assert.ok(
      totyStar.ovr >= nonTotyMax + 3,
      `TOTY star (${totyStar.ovr}) must be at least +3 OVR above best non-TOTY teammate (${nonTotyMax})`
    );
    assert.ok(
      totyKeeper.ovr >= nonTotyMax + 3,
      `TOTY keeper (${totyKeeper.ovr}) must be at least +3 OVR above best non-TOTY teammate (${nonTotyMax})`
    );
    assert.ok(
      totyStar.ovr > totyKeeper.ovr,
      `Higher-voted MVP+TOTY star (${totyStar.ovr}) should outrate second TOTY winner (${totyKeeper.ovr})`
    );
    assert.ok(totyStar.ovr > avg.ovr + 10, 'TOTY champion star should strongly outrate runner-up average player');
  });

  it('NOT F.C: schedules Annual TOTY Gala in calendar, triggers interactive reveal on Nov 23, and supports live tactical pitch mutations', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let career = createNewCareerState({
      managerName: 'Camila Soto',
      gender: 'Femenino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    // Annual TOTY Gala event must appear in calendar on Nov 23
    const galaEv = career.calendarEvents.find((ev) => ev.type === 'TOTY_GALA');
    assert.ok(galaEv, 'Calendar must include annual TOTY_GALA event');
    assert.equal(galaEv.dateISO, `${career.seasonYear}-11-23`);

    // Custom fan club name appears in news and derived @handle
    const customFanName = 'Los Lobos del Biobío';
    const fanHandle = slugifyFanClubHandle(customFanName, 'INF');
    assert.ok(fanHandle.startsWith('@'), 'Derived fan handle must start with @');
    career = {
      ...career,
      settings: { ...career.settings, fanClubName: customFanName },
      clubs: career.clubs.map((c) =>
        c.id === career.userClubId ? { ...c, fanClubName: customFanName } : c
      ),
    };

    // Test live tactical pitch mutations (formation, swap, custom instruction)
    const homeClub = career.clubs.find((c) => c.id === career.userClubId)!;
    const awayClub = career.clubs.find((c) => c.id === 't-d1-1')!;
    const firstMatch = career.matches.find((m) => m.isUserMatch)!;
    const homeStarters = career.players.filter((p) => p.teamId === homeClub.id).slice(0, 7);
    const awayStarters = career.players.filter((p) => p.teamId === awayClub.id).slice(0, 7);

    let sim = createLiveMatchSim({
      match: firstMatch,
      sportType: 'futbol7',
      homeClub,
      awayClub,
      homeStarters,
      awayStarters,
      periodDurationSeconds: 20,
    });
    sim = applyLiveFormationChange(sim, 'home', '1-3-1-2');
    assert.ok(sim.lastBanner.includes('1-3-1-2'));
    const entA = sim.entities.find((e) => e.side === 'home' && e.slotIndex === 2)!;
    const entB = sim.entities.find((e) => e.side === 'home' && e.slotIndex === 5)!;
    sim = applyLivePositionSwap(sim, 'home', entA.playerId, entB.playerId);
    assert.equal(sim.entities.find((e) => e.playerId === entA.playerId)!.slotIndex, 5);
    sim = applyLiveInstructionChange(sim, 'home', entA.playerId, 'fwd_false9');
    assert.equal(sim.entities.find((e) => e.playerId === entA.playerId)!.instructionId, 'fwd_false9');

    // Simulate to Gala day (Nov 23) -> must trigger totyGalaPendingYear & Gala news mentioning fanClubName
    career = simulateUntilDate(career, `${career.seasonYear}-11-23`);
    assert.equal(career.totyGalaPendingYear, career.seasonYear);
    assert.ok(
      career.totyGalaCompletedYears?.includes(career.seasonYear),
      'Gala year should be tracked in totyGalaCompletedYears'
    );
    const galaPost = career.newsFeed.find((n) => n.tag === 'GALA TOTY');
    assert.ok(galaPost, 'Gala day should publish a GALA TOTY news post');
    assert.ok(
      galaPost.body.includes(customFanName) ||
        (galaPost.comments ?? []).some((c) => c.handle === fanHandle || c.text.includes(customFanName)),
      'Gala news or fan comments should highlight the custom fanClubName'
    );
  });

  it('NOT F.C: supports dynamic multi-factor club, player, and multi-round incoming negotiations', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let career = createNewCareerState({
      managerName: 'Ignacio Vera',
      gender: 'Masculino',
      career: 'Derecho',
      facultad: 'Facultad de Ciencias Jurídicas y Empresariales',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    const userClub = career.clubs.find((c) => c.id === 't-d1-0')!;
    const sellerClub = career.clubs.find((c) => c.id === 't-d1-1')!;
    const target = career.players.find((p) => p.teamId === sellerClub.id)!;

    // 1. Club negotiation: low cash offer sweetened by sell-on % & bonus improves acceptance
    const lowCashOnly = evaluateClubTransferOffer({
      player: target,
      sellingClub: sellerClub,
      buyingClub: userClub,
      offeredFee: Math.round((target.marketValue * 0.85) / 5_000) * 5_000,
      round: 1,
    });
    const sweetened = evaluateClubTransferOffer({
      player: target,
      sellingClub: sellerClub,
      buyingClub: userClub,
      offeredFee: Math.round((target.marketValue * 0.96) / 5_000) * 5_000,
      sellOnPct: 20,
      bonusFee: 30_000,
      round: 1,
    });
    assert.ok(typeof lowCashOnly.patienceLeft === 'number');
    assert.equal(sweetened.accepted, true, 'Sweetened offer with sell-on % and bonus should be accepted');

    // 2. Player negotiation: signing bonus + role + years accepted cleanly
    const contractRes = evaluatePlayerContractOffer({
      player: target,
      fromClubDivision: sellerClub.divisionLevel,
      targetClub: userClub,
      offeredSalary: Math.max(25_000, target.salary),
      offeredRole: 'Estrella',
      contractYears: 2,
      signingBonus: 35_000,
      round: 1,
      isRenewal: false,
    });
    assert.equal(contractRes.accepted, true, 'Generous role + signing bonus + years contract should be accepted');

    // 3. Incoming transfer offer supports custom counter-offer fee and multi-round negotiation
    const listedId = career.players.find((p) => p.teamId === userClub.id)!.id;
    career = {
      ...career,
      players: career.players.map((p) =>
        p.id === listedId ? { ...p, transferListed: true } : p
      ),
    };
    career = generateIncomingTransferOffer(career, () => 0.1, true);
    const offerThread = career.threads.find((t) => t.transferOfferClubId && !t.resolved)!;
    assert.ok(offerThread, 'Incoming transfer offer thread must be generated');
    const customCounter = (offerThread.transferOfferFee ?? 50_000) + 15_000;
    const afterCounter = applyChatReplyToState(career, offerThread.id, 'offer-counter', customCounter);
    const updatedThread = afterCounter.threads.find((t) => t.id === offerThread.id)!;
    assert.ok(
      updatedThread.messages.some((m) => m.sender === 'DT' && m.text.includes(String(customCounter).slice(0, 2))),
      'Custom counter-offer amount should be recorded in the negotiation thread'
    );
  });

  it('NOT F.C: enforces 9 position-correlated instructions per F7 role, prevents "Por definir"/"Deportista" GK bug, repairs legacy saves, and keeps outfielders out of goal in live 2D sim', () => {
    // 1. Goalkeeper text detection must reject "Por definir" and "Deportista"
    assert.equal(isGoalkeeperPositionText('Por definir'), false);
    assert.equal(isGoalkeeperPositionText('POR DEFINIR'), false);
    assert.equal(isGoalkeeperPositionText('Deportista'), false);
    assert.equal(isGoalkeeperPositionText('POR'), true);
    assert.equal(isGoalkeeperPositionText('Portero'), true);
    assert.equal(isGoalkeeperPositionText('Arquero'), true);
    assert.equal(isGoalkeeperPositionText('GK'), true);

    // 2. Fútbol 7 catalog must provide 9 instructions for each of the 4 positions (36 total)
    const f7All = PLAYER_INSTRUCTIONS_BY_SPORT.futbol7;
    assert.equal(f7All.length, 36, 'F7 should expose 36 total instructions (9 per position)');
    for (const cat of ['PORTERO', 'DEFENSA', 'MEDIOCAMPO', 'ATAQUE'] as const) {
      const count = f7All.filter((o) => o.category === cat).length;
      assert.equal(count, 9, `F7 category ${cat} must have 9 instructions, got ${count}`);
    }

    // 3. Strict slot correlation: outfielders never get GK instructions, and GK never gets outfield instructions
    const gkSuggested = getSuggestedInstructionsForPosition('futbol7', 'POR', 'GK', 0);
    const defSuggested = getSuggestedInstructionsForPosition('futbol7', 'DEF', 'DEF', 1);
    const midSuggested = getSuggestedInstructionsForPosition('futbol7', 'MED', 'MID', 3);
    const fwdSuggested = getSuggestedInstructionsForPosition('futbol7', 'DEL', 'FWD', 6);
    assert.equal(gkSuggested.length, 9);
    assert.equal(defSuggested.length, 9);
    assert.equal(midSuggested.length, 9);
    assert.equal(fwdSuggested.length, 9);
    assert.ok(defSuggested.every((o) => o.category === 'DEFENSA'));
    assert.ok(midSuggested.every((o) => o.category === 'MEDIOCAMPO'));
    assert.ok(fwdSuggested.every((o) => o.category === 'ATAQUE'));
    assert.ok(gkSuggested.every((o) => o.category === 'PORTERO'));

    const coercedDef = resolvePlayerInstruction('futbol7', 'gk_line', 'DEF', 'DEF', 1);
    assert.equal(coercedDef.category, 'DEFENSA', 'Outfielder given gk_line must be coerced to DEFENSA');
    const coercedGk = resolvePlayerInstruction('futbol7', 'fwd_poacher', 'POR', 'GK', 0);
    assert.equal(coercedGk.category, 'PORTERO', 'Goalkeeper given fwd_poacher must be coerced to PORTERO');

    // 4. Roster with "Por definir" and "Deportista" players must NOT assign POR to everyone
    const teams = makeMockTeams();
    const emptyStats = {
      partidosJugados: 5,
      goles: 1,
      asistencias: 0,
      tarjetasAmarillas: 0,
      tarjetasRojas: 0,
      puntos: 0,
      rebotes: 0,
      triples: 0,
      faltas: 0,
      aces: 0,
      bloqueos: 0,
    };
    const messyPlayers: Player[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `messy-p-${idx}`,
      teamId: 't-d1-0',
      disciplineId: 'f7-h-1',
      dorsal: idx + 1,
      posicion: idx % 2 === 0 ? 'Por definir' : 'Deportista',
      nombre: `Jugador${idx + 1}`,
      apellidoPaterno: 'Prueba',
      apellidoMaterno: 'UFRO',
      carrera: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      rut: `20.000.00${idx}-1`,
      numeroMatricula: `202600${idx}`,
      correoInstitucional: `messy${idx}@ufromail.cl`,
      nivelAcademico: 'Pregrado',
      fechaNacimiento: '2004-05-10',
      fotografia: '',
      esSeleccionadoUfro: false,
      stats: emptyStats,
    }));

    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, messyPlayers, [] as Match[]);
    const club0 = clubs.find((c) => c.id === 't-d1-0')!;
    const club0Players = players.filter((p) => p.teamId === club0.id);
    const porCount = club0Players.filter((p) => p.position === 'POR').length;
    assert.ok(porCount >= 1 && porCount <= 2, `Club with "Por definir"/"Deportista" players should have 1-2 GKs, got ${porCount}`);

    // Also verify purely synthetic teams (like t-d1-1) never spawn half their squad as POR
    const synthClubPlayers = players.filter((p) => p.teamId === 't-d1-1');
    const synthPorCount = synthClubPlayers.filter((p) => p.position === 'POR').length;
    assert.ok(synthPorCount >= 1 && synthPorCount <= 2, `Synthetic F7 squad should have 1-2 GKs, got ${synthPorCount}`);

    // Only starter slot 0 may have a PORTERO instruction
    const starter0Task = club0.tactics.specialTasks.find(
      (t) => t.playerId === club0.tactics.starterIds[0]
    );
    assert.ok(
      starter0Task && starter0Task.instruction?.startsWith('gk_'),
      'Slot 0 starter must receive a goalkeeper instruction'
    );
    for (let sIdx = 1; sIdx < club0.tactics.starterIds.length; sIdx += 1) {
      const pid = club0.tactics.starterIds[sIdx];
      const task = club0.tactics.specialTasks.find((t) => t.playerId === pid);
      assert.ok(
        task && !task.instruction?.startsWith('gk_'),
        `Outfield starter slot ${sIdx} must NOT have a goalkeeper instruction (got ${task?.instruction})`
      );
    }

    // 5. Legacy save repair (v2 -> v3): even if a saved roster had all players as POR with gk_line, recalibration fixes them
    let career = createNewCareerState({
      managerName: 'Matías Rojas',
      gender: 'Masculino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });
    assert.equal(career.ovrCalibrationVersion, CURRENT_OVR_CALIBRATION_VERSION);

    const corruptedLegacySave = {
      ...career,
      ovrCalibrationVersion: 2,
      players: career.players.map((p) =>
        p.teamId === 't-d1-0' ? { ...p, position: 'POR' } : p
      ),
      clubs: career.clubs.map((c) =>
        c.id === 't-d1-0'
          ? {
              ...c,
              tactics: {
                ...c.tactics,
                specialTasks: c.tactics.starterIds.map((pid) => ({
                  playerId: pid,
                  instruction: 'gk_line',
                })),
              },
            }
          : c
      ),
    };
    const repaired = recalibrateCareerSaveOvrs(corruptedLegacySave, teams, messyPlayers, [] as Match[]);
    assert.equal(repaired.ovrCalibrationVersion, CURRENT_OVR_CALIBRATION_VERSION);
    const repairedClub0 = repaired.clubs.find((c) => c.id === 't-d1-0')!;
    const repairedOutfieldGks = repairedClub0.tactics.starterIds
      .slice(1)
      .filter((pid) =>
        repairedClub0.tactics.specialTasks
          .find((t) => t.playerId === pid)
          ?.instruction?.startsWith('gk_')
      );
    assert.equal(repairedOutfieldGks.length, 0, 'Legacy save repair must clear gk_* from all outfield starters');

    // 6. Live 2D sim resilience: even if raw starters all carry position="POR", ONLY slot 0 stays near goal
    const homeClub = repaired.clubs.find((c) => c.id === 't-d1-0')!;
    const awayClub = repaired.clubs.find((c) => c.id === 't-d1-1')!;
    const match = repaired.matches.find((m) => m.isUserMatch)!;
    const allPorStarters = repaired.players
      .filter((p) => p.teamId === homeClub.id)
      .slice(0, 7)
      .map((p) => ({ ...p, position: 'POR' }));
    const awayStarters = repaired.players
      .filter((p) => p.teamId === awayClub.id)
      .slice(0, 7);

    let sim = createLiveMatchSim({
      match,
      sportType: 'futbol7',
      homeClub,
      awayClub,
      homeStarters: allPorStarters,
      awayStarters,
      periodDurationSeconds: 25,
    });
    for (let t = 0; t < 30; t += 1) {
      sim = stepLiveMatchSim(sim, 0.25, homeClub, awayClub, () => 0.45);
    }
    const homeEnts = sim.entities.filter((e) => e.side === 'home');
    const homeGk = homeEnts.find((e) => e.slotIndex === 0)!;
    const homeOutfield = homeEnts.filter((e) => (e.slotIndex ?? 0) > 0);
    assert.ok(homeGk.x < 24, `Home GK (slot 0) should defend near goal, got x=${homeGk.x}`);
    const campedOutfielders = homeOutfield.filter((e) => e.x < 16);
    assert.equal(
      campedOutfielders.length,
      0,
      `No outfield players should camp inside the goal box; found ${campedOutfielders.length} at x<16`
    );
    assert.ok(
      homeOutfield.every((e) => !e.instructionId?.startsWith('gk_')),
      'No outfield live entity may carry a gk_* instruction'
    );
  });

  it('supports v4 NOT F.C upgrades: 6 attributes, affinity, form streaks, live Box Score, shouts, quick plans, weather, scouting, leaders, sponsors, swaps and loans', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let state = createNewCareerState({
      managerName: 'DT Prueba v4',
      gender: 'Masculino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    // 1. 6 attributes & tactical presets & captain initialized on creation
    const userClub = state.clubs.find((c) => c.id === state.userClubId)!;
    const userSquad = state.players.filter((p) => p.teamId === userClub.id);
    assert.ok(userSquad.length >= 10);
    for (const p of userSquad) {
      const attrs = ensurePlayerAttributes(p, 'futbol7');
      assert.ok(attrs.pace >= 35 && attrs.pace <= 99);
      assert.ok(attrs.shooting >= 35 && attrs.shooting <= 99);
      assert.ok(attrs.passing >= 35 && attrs.passing <= 99);
      assert.ok(attrs.dribbling >= 35 && attrs.dribbling <= 99);
      assert.ok(attrs.defending >= 35 && attrs.defending <= 99);
      assert.ok(attrs.physical >= 35 && attrs.physical <= 99);
    }
    assert.ok((userClub.tactics.presets?.length ?? 0) === 3, 'Should initialize 3 quick tactical presets');
    assert.ok(Boolean(userClub.tactics.captainId), 'Should assign an initial captain');

    // 2. Position affinity & form streaks
    const natAff = getPositionAffinity('futbol7', 'DEL', 'FWD', 6);
    const outAff = getPositionAffinity('futbol7', 'POR', 'FWD', 6);
    assert.equal(natAff.level, 'NATURAL');
    assert.equal(outAff.level, 'OUT_OF_POSITION');
    assert.ok(natAff.multiplier > outAff.multiplier);

    const hotForm = getPlayerFormInfo([8.1, 7.9, 8.3]);
    const coldForm = getPlayerFormInfo([5.4, 5.7, 5.6]);
    assert.equal(hotForm.state, 'EN_RACHA');
    assert.equal(hotForm.ovrDelta, 2);
    assert.equal(coldForm.state, 'BAJO');
    assert.equal(coldForm.ovrDelta, -2);

    // 3. Weather, rival scouting, quick tactical preset, touchline shout & Box Score
    const firstMatch = state.matches.find((m) => m.isUserMatch)!;
    const weather = rollMatchWeather(firstMatch, 'futbol7');
    assert.ok(['DESPEJADO', 'LLUVIA', 'VIENTO_SUR', 'CANCHA_RAPIDA'].includes(weather));

    const scouting = buildRivalScoutingReport(state, firstMatch);
    assert.ok(scouting !== null);
    assert.ok(Boolean(scouting.probableFormation));
    assert.ok(Boolean(scouting.keyTip));

    const homeClub = state.clubs.find((c) => c.id === firstMatch.homeClubId)!;
    const awayClub = state.clubs.find((c) => c.id === firstMatch.awayClubId)!;
    const homeStarters = state.players.filter((p) => p.teamId === homeClub.id).slice(0, 7);
    const awayStarters = state.players.filter((p) => p.teamId === awayClub.id).slice(0, 7);

    let sim = createLiveMatchSim({
      match: firstMatch,
      sportType: 'futbol7',
      homeClub,
      awayClub,
      homeStarters,
      awayStarters,
      periodDurationSeconds: 20,
      allowDraw: true,
    });
    const presets = userClub.tactics.presets ?? buildDefaultTacticalPresets('futbol7', '1-2-3-1', userClub.tactics.specialTasks);
    sim = applyLiveTacticalPreset(sim, 'home', presets[1]);
    sim = applyLiveTouchlineShout(sim, 'home', 'PRESS_HIGH');
    assert.equal(sim.activeShout.home?.type, 'PRESS_HIGH');

    sim = finishLiveMatchInstantly(sim, homeClub, awayClub, () => 0.48, false);
    assert.equal(sim.status, 'FINISHED');
    assert.equal(sim.stats.home.possessionPct + sim.stats.away.possessionPct, 100);
    assert.ok(
      sim.stats.home.passesCompleted + sim.stats.away.passesCompleted > 0,
      'Box score must accumulate completed passes'
    );

    // Apply result and check Hall of Fame records, division leaders & sponsor evaluation
    const sponsorRes = selectSeasonSponsor(state, SPONSOR_CATALOG[2].id); // GOALS_SCORED
    assert.ok(!sponsorRes.error && sponsorRes.state.activeSponsor);
    state = applyMatchResultToState(sponsorRes.state, firstMatch.id, sim);
    assert.ok(state.careerRecords, 'Career records must be updated after match');
    assert.equal(
      (state.careerRecords?.totalWins ?? 0) +
        (state.careerRecords?.totalDraws ?? 0) +
        (state.careerRecords?.totalLosses ?? 0),
      1
    );

    const leaders = computeDivisionLeaders(state, 1);
    assert.ok(leaders.topRated.length > 0, 'Division leaders must populate after matches');

    const sponsorAfter = evaluateSponsorProgress(state);
    assert.ok(sponsorAfter.activeSponsor!.progress >= 0);

    // 4. Player swap in transfer deal during transfer window
    const rivalClub = state.clubs.find((c) => c.id === 't-d1-1')!;
    const targetPlayer = state.players.find((p) => p.teamId === rivalClub.id)!;
    const swapOutPlayer = state.players.find((p) => p.teamId === userClub.id)!;
    const swapEval = evaluateClubTransferOffer({
      player: targetPlayer,
      sellingClub: rivalClub,
      buyingClub: userClub,
      offeredFee: targetPlayer.marketValue,
      round: 1,
      swapPlayer: swapOutPlayer,
    });
    assert.equal(swapEval.accepted, true, 'Adding a swap player at full value should satisfy selling club');

    state = {
      ...state,
      currentDateISO: state.transferWindowStartISO,
      seasonStage: 'VENTANA_TRASPASOS',
      clubs: state.clubs.map((c) =>
        c.id === userClub.id ? { ...c, budget: c.budget + 500_000 } : c
      ),
    };
    const swapDeal = registerTransferDeal({
      state,
      playerId: targetPlayer.id,
      fee: 10_000,
      salary: 15_000,
      contractYears: 2,
      role: 'Titular',
      swapPlayerId: swapOutPlayer.id,
    });
    assert.equal(swapDeal.error, undefined, `Swap transfer failed: ${swapDeal.error}`);
    assert.equal(swapDeal.immediate, true);
    const afterSwap = swapDeal.state;
    assert.equal(
      afterSwap.players.find((p) => p.id === targetPlayer.id)?.teamId,
      userClub.id,
      'Target player must move to user club'
    );
    assert.equal(
      afterSwap.players.find((p) => p.id === swapOutPlayer.id)?.teamId,
      rivalClub.id,
      'Swap player must move to selling club'
    );

    // 5. Loan to lower division & automatic return with OVR growth next season
    const loanCandidate = afterSwap.players.find(
      (p) => p.teamId === userClub.id && !p.loanOriginClubId
    )!;
    const preLoanOvr = loanCandidate.ovr;
    const loanRes = loanPlayerToLowerDivision(afterSwap, loanCandidate.id);
    assert.ok(!loanRes.error && loanRes.destinationClubName, `Loan failed: ${loanRes.error}`);
    const loanedP = loanRes.state.players.find((p) => p.id === loanCandidate.id)!;
    assert.equal(loanedP.loanOriginClubId, userClub.id);
    assert.notEqual(loanedP.teamId, userClub.id);

    const nextSeasonState = startNextSeason(loanRes.state, userClub.id, false);
    const returnedP = nextSeasonState.players.find((p) => p.id === loanCandidate.id)!;
    assert.equal(returnedP.teamId, userClub.id, 'Loaned player must return automatically next season');
    assert.equal(returnedP.loanOriginClubId, undefined);
    assert.ok(returnedP.ovr >= preLoanOvr, 'Returning loanee should maintain or grow OVR');

    // 6. v3 -> v4 save migration hydrates attributes, presets, captainId, and careerRecords
    const v3Save = {
      ...state,
      ovrCalibrationVersion: 3,
      careerRecords: undefined,
      players: state.players.map((p) => ({ ...p, attributes: undefined })),
      clubs: state.clubs.map((c) => ({
        ...c,
        tactics: { ...c.tactics, presets: undefined, captainId: undefined },
      })),
    };
    const migrated = recalibrateCareerSaveOvrs(v3Save, teams, [] as Player[], [] as Match[]);
    assert.equal(migrated.ovrCalibrationVersion, CURRENT_OVR_CALIBRATION_VERSION);
    assert.ok(migrated.players.every((p) => Boolean(p.attributes)));
    assert.ok(migrated.clubs.every((c) => (c.tactics.presets?.length ?? 0) === 3 && Boolean(c.tactics.captainId)));
    assert.ok(Boolean(migrated.careerRecords));
  });

  it('NOT F.C v5: elevates Seleccionados/as UFRO (e.g. Anaís Salamanca) to elite varsity OVR (~85-89), updates live swap affinity, and blocks duplicate pending deals', () => {
    const f7mTeams: Team[] = [
      {
        id: 't-f7m-mid',
        nombre: 'Psicología Femenina',
        sigla: 'PSI',
        disciplineId: 'f7-m',
        carrera: 'Psicología',
        facultad: 'Facultad de Educación, Ciencias Sociales y Humanidades',
        groupName: 'Grupo A',
      },
      {
        id: 't-f7m-rival',
        nombre: 'Kinesiología Femenina',
        sigla: 'KIN',
        disciplineId: 'f7-m',
        carrera: 'Kinesiología',
        facultad: 'Facultad de Medicina',
        groupName: 'Grupo A',
      },
    ];

    // Mid-table 2026 campaign (1W, 1D, 2L) — previously crushed Seleccionados UFRO down to ~77
    const makeF7mMatch = (
      id: string,
      fecha: string,
      homeTeamId: string,
      awayTeamId: string,
      homeScore: number,
      awayScore: number
    ): Match => ({
      id,
      disciplineId: 'f7-m',
      groupName: 'Grupo A',
      fase: 'Grupos',
      jornada: 1,
      fecha,
      hora: '17:00',
      cancha: 'Cancha UFRO',
      homeTeamId,
      awayTeamId,
      homeScore,
      awayScore,
      status: 'FINALIZADO',
      periodLabel: 'Final',
      clock: '00:00',
      periods: [{ home: homeScore, away: awayScore }],
      fouls: { home: 2, away: 2 },
      timeouts: { home: 0, away: 0 },
      events: [],
      refereeId: 'ref-1',
    });
    const matches2026: Match[] = [
      makeF7mMatch('m26-1', '2026-04-10', 't-f7m-mid', 't-f7m-rival', 2, 1),
      makeF7mMatch('m26-2', '2026-04-17', 't-f7m-rival', 't-f7m-mid', 2, 2),
      makeF7mMatch('m26-3', '2026-04-24', 't-f7m-mid', 't-f7m-rival', 1, 3),
      makeF7mMatch('m26-4', '2026-05-01', 't-f7m-rival', 't-f7m-mid', 2, 1),
    ];

    const makeF7mPlayer = (overrides: Partial<Player> & { id: string; nombre: string }): Player => ({
      id: overrides.id,
      teamId: overrides.teamId ?? 't-f7m-mid',
      disciplineId: 'f7-m',
      nombre: overrides.nombre,
      apellidoPaterno: overrides.apellidoPaterno ?? 'Test',
      apellidoMaterno: '',
      rut: '',
      numeroMatricula: '',
      correoInstitucional: '',
      fechaNacimiento: overrides.fechaNacimiento ?? '2004-06-15',
      carrera: 'Psicología',
      facultad: 'Facultad de Educación, Ciencias Sociales y Humanidades',
      nivelAcademico: 'Pregrado',
      fotografia: '',
      dorsal: overrides.dorsal ?? 10,
      posicion: overrides.posicion ?? 'Delantera',
      esSeleccionadoUfro: overrides.esSeleccionadoUfro ?? false,
      stats: overrides.stats ?? {
        partidosJugados: 4,
        goles: 0,
        asistencias: 0,
        tarjetasAmarillas: 0,
        tarjetasRojas: 0,
        puntos: 0,
        rebotes: 0,
        triples: 0,
        faltas: 0,
        aces: 0,
        bloqueos: 0,
      },
    });

    const realPlayers: Player[] = [
      makeF7mPlayer({
        id: 'p-anais',
        nombre: 'Anaís',
        apellidoPaterno: 'Salamanca',
        dorsal: 10,
        posicion: 'Delantera',
        esSeleccionadoUfro: true,
        stats: {
          partidosJugados: 4,
          goles: 6,
          asistencias: 2,
          tarjetasAmarillas: 0,
          tarjetasRojas: 0,
          puntos: 0,
          rebotes: 0,
          triples: 0,
          faltas: 0,
          aces: 0,
          bloqueos: 0,
        },
      }),
      makeF7mPlayer({
        id: 'p-ufro-toty',
        teamId: 't-f7m-rival',
        nombre: 'Camila',
        apellidoPaterno: 'Estrella',
        dorsal: 9,
        posicion: 'Delantera',
        esSeleccionadoUfro: true,
        stats: {
          partidosJugados: 4,
          goles: 7,
          asistencias: 3,
          tarjetasAmarillas: 0,
          tarjetasRojas: 0,
          puntos: 0,
          rebotes: 0,
          triples: 0,
          faltas: 0,
          aces: 0,
          bloqueos: 0,
        },
      }),
      ...Array.from({ length: 10 }, (_, idx) =>
        makeF7mPlayer({
          id: `p-reg-${idx}`,
          nombre: `Jugadora${idx}`,
          apellidoPaterno: `Base${idx}`,
          dorsal: idx + 1 === 10 ? 15 : idx + 1,
          posicion: idx === 0 ? 'Arquera' : idx <= 3 ? 'Defensa' : idx <= 6 ? 'Mediocampista' : 'Delantera',
          esSeleccionadoUfro: false,
          stats: {
            partidosJugados: idx < 6 ? 4 : 1,
            goles: idx === 7 ? 2 : 0,
            asistencias: idx === 5 ? 1 : 0,
            tarjetasAmarillas: 0,
            tarjetasRojas: 0,
            puntos: 0,
            rebotes: 0,
            triples: 0,
            faltas: 0,
            aces: 0,
            bloqueos: 0,
          },
        })
      ),
    ];

    const { clubs, players } = buildDisciplineUniverse(
      'f7-m',
      f7mTeams,
      realPlayers,
      matches2026,
      {
        awardsSummary: {
          totyWinnerIds: ['p-ufro-toty'],
          totyRunnerUpIds: ['p-anais'],
          totyVoteCounts: { 'p-ufro-toty': 18, 'p-anais': 11 },
          matchMvpCounts: { 'p-anais': 2, 'p-ufro-toty': 3 },
        },
      }
    );

    const anais = players.find((p) => p.id === 'p-anais')!;
    const ufroToty = players.find((p) => p.id === 'p-ufro-toty')!;
    const regularTeammates = players.filter((p) => p.teamId === 't-f7m-mid' && p.id !== 'p-anais' && p.id.startsWith('p-reg-'));
    const maxRegularOvr = Math.max(...regularTeammates.map((p) => p.ovr));
    const minRegularOvr = Math.min(...regularTeammates.map((p) => p.ovr));

    assert.ok(
      anais.ovr >= 85 && anais.ovr <= 89,
      `Seleccionada UFRO star Anaís Salamanca should be 85-89 OVR even on a mid-table club, got ${anais.ovr}`
    );
    assert.ok(
      anais.ovr >= maxRegularOvr + 6,
      `Anaís (${anais.ovr}) must clearly stand out above non-UFRO teammates (max ${maxRegularOvr})`
    );
    assert.ok(
      maxRegularOvr - minRegularOvr >= 6,
      `Non-UFRO teammates must retain realistic intra-squad spread (${minRegularOvr}..${maxRegularOvr})`
    );
    assert.ok(
      ufroToty.ovr >= 88 && ufroToty.ovr <= 93,
      `Seleccionada UFRO + TOTY 2026 winner should reach 88-93 OVR, got ${ufroToty.ovr}`
    );

    // Live swap & formation change must recompute positional affinity
    const psiClub = clubs.find((c) => c.id === 't-f7m-mid')!;
    const kinClub = clubs.find((c) => c.id === 't-f7m-rival')!;
    const psiStarters = psiClub.tactics.starterIds
      .map((id) => players.find((p) => p.id === id)!)
      .filter(Boolean);
    const kinStarters = kinClub.tactics.starterIds
      .map((id) => players.find((p) => p.id === id)!)
      .filter(Boolean);
    const sim = createLiveMatchSim({
      match: {
        id: 'm-live-aff',
        seasonYear: 2027,
        dateISO: '2027-04-10',
        time: '17:00',
        competition: 'LIGA',
        roundLabel: 'Fecha 1',
        homeClubId: psiClub.id,
        awayClubId: kinClub.id,
        played: false,
        homeScore: 0,
        awayScore: 0,
        periodScores: [],
        attendance: 200,
        highlights: [],
        isUserMatch: true,
      },
      sportType: 'futbol7',
      homeClub: psiClub,
      awayClub: kinClub,
      homeStarters: psiStarters,
      awayStarters: kinStarters,
      periodDurationSeconds: 20,
    });
    const gkEnt = sim.entities.find((e) => e.side === 'home' && e.slotIndex === 0)!;
    const fwdEnt = sim.entities.find((e) => e.side === 'home' && e.slotRoleGroup === 'FWD')!;
    const swapped = applyLivePositionSwap(sim, 'home', gkEnt.playerId, fwdEnt.playerId);
    const fwdInGoal = swapped.entities.find((e) => e.playerId === fwdEnt.playerId)!;
    assert.equal(fwdInGoal.affinityLevel, 'OUT_OF_POSITION', 'Forward swapped into GK slot must recompute affinity');
    assert.equal(fwdInGoal.affinityMultiplier, 0.68);

    // Duplicate pending transfer for same target player must be rejected
    let career = createNewCareerState({
      managerName: 'DT Prueba',
      gender: 'Femenino',
      career: 'Psicología',
      facultad: 'Facultad de Educación, Ciencias Sociales y Humanidades',
      disciplineGroup: 'f7-m',
      clubs: clubs.map((c) => ({ ...c, budget: 900_000 })),
      players,
      selectedClubId: 't-f7m-mid',
    });
    // Move past opening preseason window so deals queue in pendingTransfers
    career = { ...career, currentDateISO: '2027-04-01' };
    const target = career.players.find((p) => p.teamId === 't-f7m-rival' && !p.isSeleccionadoUfro)!;
    const firstDeal = registerTransferDeal({
      state: career,
      playerId: target.id,
      fee: 50_000,
      salary: 25_000,
      role: 'Titular',
    });
    assert.equal(firstDeal.error, undefined);
    career = firstDeal.state;
    const dupDeal = registerTransferDeal({
      state: career,
      playerId: target.id,
      fee: 50_000,
      salary: 25_000,
      role: 'Titular',
    });
    assert.ok(dupDeal.error, 'Duplicate pending deal for the same target player must be blocked');
  });

  it('NOT F.C v6: supports lineup chemistry & duos, 4-option halftime talk impact, $0 pre-contracts + performance clauses, graduation warnings, and year-by-year history', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let state = createNewCareerState({
      managerName: 'DT Prueba v6',
      gender: 'Masculino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs: clubs.map((c) => ({ ...c, budget: 800_000 })),
      players,
      selectedClubId: 't-d1-0',
    });

    const userClub = state.clubs.find((c) => c.id === state.userClubId)!;
    const starterIds = userClub.tactics.starterIds.slice(0, 7);
    const baseStarters = starterIds.map((id) => state.players.find((p) => p.id === id)!);

    // 1. Lineup Chemistry: grows with matches together & Selección UFRO duos
    const initialChem = computeLineupChemistry(userClub, baseStarters);
    let seasonedClub = userClub;
    for (let i = 0; i < 6; i += 1) {
      seasonedClub = recordMatchPairChemistry(seasonedClub, starterIds);
    }
    const ufroStarters = baseStarters.map((p, idx) =>
      idx < 2 ? { ...p, isSeleccionadoUfro: true } : p
    );
    const boostedChem = computeLineupChemistry(seasonedClub, ufroStarters);
    assert.ok(
      boostedChem.score > initialChem.score,
      `Chemistry should rise with shared matches + UFRO duo (${initialChem.score} -> ${boostedChem.score})`
    );
    assert.ok(boostedChem.ovrBonus > initialChem.ovrBonus);
    assert.ok(boostedChem.ufroPairsCount >= 1);
    assert.ok(boostedChem.topLinks.length > 0);

    // 2. Halftime talk with real 2nd-half impact (ADJUST_MARKS & CALM) + morale persistence
    const firstMatch = state.matches.find((m) => m.isUserMatch)!;
    const homeClub = state.clubs.find((c) => c.id === firstMatch.homeClubId)!;
    const awayClub = state.clubs.find((c) => c.id === firstMatch.awayClubId)!;
    const userSide: 'home' | 'away' = homeClub.id === state.userClubId ? 'home' : 'away';
    const homeStarters = state.players.filter((p) => p.teamId === homeClub.id).slice(0, 7);
    const awayStarters = state.players.filter((p) => p.teamId === awayClub.id).slice(0, 7);

    let sim = createLiveMatchSim({
      match: firstMatch,
      sportType: 'futbol7',
      homeClub,
      awayClub,
      homeStarters,
      awayStarters,
      periodDurationSeconds: 12,
      allowDraw: true,
    });
    assert.ok(sim.homeChemistry && sim.awayChemistry, 'Live sim must calculate both clubs chemistry');
    sim = { ...sim, status: 'PERIOD_BREAK', period: 1, halftimeTalkUsed: false };
    sim = applyHalftimeTalk(sim, userSide, 'ADJUST_MARKS');
    assert.equal(sim.halftimeTalkUsed, true);
    assert.equal(sim.activeHalftimeEffect?.[userSide]?.type, 'ADJUST_MARKS');
    assert.equal(HALFTIME_TALK_META.ADJUST_MARKS.markOppBonus, 0.055);
    assert.ok(sim.highlights.some((h) => h.type === 'TALK'));

    sim = resumeNextPeriod(sim);
    sim = finishLiveMatchInstantly(sim, homeClub, awayClub, () => 0.45, false);
    const afterMatch = applyMatchResultToState(state, firstMatch.id, sim);
    const updatedClubAfterMatch = afterMatch.clubs.find((c) => c.id === state.userClubId)!;
    assert.ok(
      Object.keys(updatedClubAfterMatch.pairChemistry ?? {}).length > 0,
      'Applying match result must record pairChemistry for starting teammates'
    );
    state = afterMatch;

    // 3. $0 Pre-contract + Performance Clauses (Playoffs & Title bonuses)
    const rivalClub = state.clubs.find((c) => c.id !== state.userClubId)!;
    const rivalPlayer = state.players.find((p) => p.teamId === rivalClub.id)!;
    // Set rival player to last year of contract
    state = {
      ...state,
      players: state.players.map((p) =>
        p.id === rivalPlayer.id ? { ...p, contractYearsLeft: 1 } : p
      ),
    };
    const expiringPlayer = state.players.find((p) => p.id === rivalPlayer.id)!;
    const offerWithClauses = evaluatePlayerContractOffer({
      player: expiringPlayer,
      fromClubDivision: rivalClub.divisionLevel,
      targetClub: userClub,
      offeredSalary: Math.max(20_000, expiringPlayer.salary - 5_000),
      offeredRole: 'Estrella',
      contractYears: 2,
      playoffsBonus: 30_000,
      titleBonus: 50_000,
      round: 1,
      isRenewal: false,
    });
    assert.equal(
      offerWithClauses.accepted,
      true,
      'Performance clauses should help convince a player to accept a lower upfront salary'
    );

    const budgetBeforePre = state.clubs.find((c) => c.id === state.userClubId)!.budget;
    const preDeal = registerTransferDeal({
      state,
      playerId: expiringPlayer.id,
      fee: 999_999, // ignored for pre-contract ($0 fee)
      salary: expiringPlayer.salary,
      role: 'Titular',
      contractYears: 2,
      playoffsBonus: 15_000,
      titleBonus: 25_000,
      isPreContract: true,
    });
    assert.equal(preDeal.error, undefined, `Pre-contract failed: ${preDeal.error}`);
    assert.equal(preDeal.immediate, false, 'Pre-contract must schedule arrival for next season');
    const pendingPre = preDeal.state.pendingTransfers.find((t) => t.playerId === expiringPlayer.id)!;
    assert.equal(pendingPre.fee, 0);
    assert.equal(pendingPre.isPreContract, true);
    assert.equal(pendingPre.joinsOnDateISO, `${state.seasonYear + 1}-03-01`);
    assert.equal(
      preDeal.state.clubs.find((c) => c.id === state.userClubId)!.budget,
      budgetBeforePre,
      'Pre-contract without signing bonus must cost $0 today'
    );

    // Evaluate performance clause payout for a current squad player when Playoffs arrive
    const ownPlayer = preDeal.state.players.find((p) => p.teamId === state.userClubId)!;
    const stateWithClause: typeof state = {
      ...preDeal.state,
      performanceClauses: [
        ...(preDeal.state.performanceClauses ?? []),
        {
          id: 'cl-test-po',
          playerId: ownPlayer.id,
          playerName: ownPlayer.name,
          seasonYear: state.seasonYear,
          playoffsBonus: 15_000,
          titleBonus: 25_000,
          playoffsPaid: false,
          titlePaid: false,
        },
      ],
      matches: [
        ...preDeal.state.matches,
        {
          id: 'm-po-trigger',
          seasonYear: state.seasonYear,
          dateISO: `${state.seasonYear}-11-05`,
          time: '18:00',
          competition: 'PLAYOFFS',
          roundLabel: 'Semifinal Playoffs',
          divisionLevel: 1,
          homeClubId: state.userClubId,
          awayClubId: rivalClub.id,
          played: false,
          homeScore: 0,
          awayScore: 0,
          periodScores: [],
          attendance: 300,
          highlights: [],
          isUserMatch: true,
        },
      ],
    };
    const afterClauseEval = evaluatePerformanceClauses(stateWithClause);
    const paidClause = afterClauseEval.performanceClauses!.find((c) => c.id === 'cl-test-po')!;
    assert.equal(paidClause.playoffsPaid, true, 'Playoffs clause must pay out once qualified');
    assert.equal(paidClause.titlePaid, false, 'Title clause must stay unpaid until title is won');
    assert.equal(
      afterClauseEval.clubs.find((c) => c.id === state.userClubId)!.budget,
      budgetBeforePre - 15_000
    );

    // 4. Advance Graduation Warning in Semester 2
    const seniorPlayer = afterClauseEval.players.find((p) => p.teamId === state.userClubId)!;
    const stateWithSenior = {
      ...afterClauseEval,
      currentDateISO: `${state.seasonYear}-08-20`,
      players: afterClauseEval.players.map((p) =>
        p.id === seniorPlayer.id ? { ...p, yearsToGraduate: 1, age: 25 } : p
      ),
    };
    assert.ok(
      getGraduatingPlayers(stateWithSenior.players, state.userClubId).some(
        (p) => p.id === seniorPlayer.id
      )
    );
    const afterGradWarn = maybeSendGraduationWarningThread(stateWithSenior);
    assert.ok(
      afterGradWarn.threads.some((t) => t.id === `thr-grad-warn-${state.seasonYear}`),
      'Must send advance graduation warning thread on/after Aug 15'
    );

    // 5. Year-by-year seasonHistory recorded at end of season and preserved into next season
    const endOfYear = simulateUntilDate(state, `${state.seasonYear}-11-29`);
    assert.ok(
      (endOfYear.seasonHistory?.length ?? 0) >= 1,
      'Season end must archive a DtSeasonHistoryEntry into seasonHistory'
    );
    const entry2027 = endOfYear.seasonHistory!.find((h) => h.seasonYear === state.seasonYear)!;
    assert.ok(entry2027, 'Archived history entry must match completed season year');
    assert.equal(entry2027.clubId, state.userClubId);
    assert.ok(entry2027.championsByDivision.length > 0);

    const nextSeason = startNextSeason(endOfYear, state.userClubId, false);
    assert.equal(
      nextSeason.seasonHistory?.length,
      endOfYear.seasonHistory?.length,
      'seasonHistory must persist across seasons'
    );
  });

  it('NOT F.C: matches UFRO exam permission subjects and tasks strictly to each player career curriculum', () => {
    // Pedagogía en Educación Física must NEVER receive engineering subjects like Resistencia de Materiales
    for (let i = 0; i < 6; i += 1) {
      const ctx = getUfroExamContextForCareer(
        'Pedagogía en Educación Física, Deportes y Recreación',
        () => i / 6
      );
      assert.notEqual(ctx.subjectName, 'Resistencia de Materiales');
      assert.notEqual(ctx.subjectName, 'Derecho Procesal Civil');
      assert.ok(
        [
          'Fisiología del Ejercicio',
          'Biomecánica del Movimiento Humano',
          'Anatomía Funcional Aplicada',
          'Teoría y Metodología del Entrenamiento Deportivo',
          'Didáctica de los Deportes Colectivos',
          'Evaluación de la Condición Física y Salud',
        ].includes(ctx.subjectName),
        `Unexpected Ed. Física subject: ${ctx.subjectName}`
      );
      assert.ok(
        !ctx.taskPhrase.includes('entrega de laboratorio'),
        `Ed. Física task phrase should fit the career, got: ${ctx.taskPhrase}`
      );
    }

    // Disambiguation checks across similar UFRO degree names
    const vet = getUfroExamContextForCareer('Medicina Veterinaria', () => 0);
    const med = getUfroExamContextForCareer('Medicina', () => 0);
    assert.ok(vet.subjectName.includes('Veterinaria'));
    assert.equal(med.subjectName, 'Anatomía Humana');

    const qf = getUfroExamContextForCareer('Química y Farmacia', () => 0);
    const icq = getUfroExamContextForCareer('Ingeniería Civil Química', () => 0);
    assert.ok(qf.subjectName.includes('Farmacología'));
    assert.equal(icq.subjectName, 'Operaciones Unitarias');

    const pedMat = getUfroExamContextForCareer('Pedagogía en Matemática', () => 0.55);
    const icm = getUfroExamContextForCareer('Ingeniería Civil Matemática', () => 0);
    assert.equal(pedMat.subjectName, 'Didáctica de la Matemática');
    assert.equal(icm.subjectName, 'Análisis Real');

    const der = getUfroExamContextForCareer('Derecho', () => 0);
    assert.ok(der.subjectName.includes('Derecho'));
    assert.ok(!der.taskPhrase.includes('laboratorio'));

    const agro = getUfroExamContextForCareer('Agronomía', () => 0);
    assert.ok(agro.taskPhrase.includes('Maquehue'));

    const mec = getUfroExamContextForCareer('Ingeniería Civil Mecánica', () => 0);
    assert.equal(mec.subjectName, 'Resistencia de Materiales');

    // End-to-end thread generation for an Ed. Física squad
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    const state = createNewCareerState({
      managerName: 'Profe EdFis',
      gender: 'Femenino',
      career: 'Pedagogía en Educación Física, Deportes y Recreación',
      facultad: 'Facultad de Educación, Ciencias Sociales y Humanidades',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });
    const withExam = maybeGenerateExamEventThread(state, () => 0.2, true);
    const examThread = withExam.threads.find((t) => t.id.startsWith('thr-exam-'));
    assert.ok(examThread, 'Exam thread must be created when forceTrigger is true');
    assert.ok(
      !examThread.subject.includes('Resistencia de Materiales'),
      `Ed. Física player must never get Resistencia de Materiales: ${examThread.subject}`
    );
  });

  it('NOT F.C: syncs exact registered web ages (DOB + server-derived ages) and assigns positions from TOTY winners & votes', () => {
    // 1. Exact age parsing across ISO, Chilean DD/MM/YYYY, and birthday boundary dates
    const refDate = new Date(2026, 5, 15); // June 15, 2026
    assert.equal(calculateExactAgeFromDob('2004-06-15', refDate), 22); // Birthday today -> 22
    assert.equal(calculateExactAgeFromDob('2004-06-16', refDate), 21); // Birthday tomorrow -> 21
    assert.equal(calculateExactAgeFromDob('10/03/2003', refDate), 23); // Chilean DD/MM/YYYY
    assert.equal(calculateExactAgeFromDob('25-11-1996', refDate), 29); // Older student not clamped down to 28
    assert.equal(calculateExactAgeFromDob('2009-02-01', refDate), 17); // Younger freshman not clamped up to 18
    assert.equal(calculateExactAgeFromDob('', refDate), null);

    // 2. TOTY position mapping across sports
    assert.equal(mapAwardsPositionKeyToDtPosition('arquero', 'futbol7'), 'POR');
    assert.equal(mapAwardsPositionKeyToDtPosition('defensa_2', 'futbol7'), 'DEF');
    assert.equal(mapAwardsPositionKeyToDtPosition('mediocampista_1', 'futbol7'), 'MED');
    assert.equal(mapAwardsPositionKeyToDtPosition('delantero_2', 'futbol7'), 'DEL');
    assert.equal(mapAwardsPositionKeyToDtPosition('ala_pivot', 'basquetbol'), 'Ala-Pívot');
    assert.equal(mapAwardsPositionKeyToDtPosition('libero', 'voleibol'), 'Líbero');
    assert.equal(mapAwardsPositionKeyToDtPosition('armador', 'voleibol'), 'Armador');

    // 3. Squad build: players with generic "Por definir" positions + stripped DOB PII
    //    must receive exact server-derived ages and TOTY-based positions (without duplicate random GKs!)
    const teams = makeMockTeams();
    const emptyStats = {
      partidosJugados: 6,
      goles: 0,
      asistencias: 0,
      tarjetasAmarillas: 0,
      tarjetasRojas: 0,
      puntos: 0,
      rebotes: 0,
      triples: 0,
      faltas: 0,
      aces: 0,
      bloqueos: 0,
    };
    const mkPlayer = (
      id: string,
      nombre: string,
      posicion: string,
      fechaNacimiento: string,
      dorsal: number
    ): Player => ({
      id,
      teamId: 't-d1-0',
      disciplineId: 'f7-h-1',
      dorsal,
      posicion,
      nombre,
      apellidoPaterno: 'UFRO',
      apellidoMaterno: 'Test',
      carrera: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      rut: '',
      numeroMatricula: '',
      correoInstitucional: '',
      nivelAcademico: 'Pregrado',
      fechaNacimiento,
      fotografia: '',
      esSeleccionadoUfro: false,
      stats: { ...emptyStats },
    });

    const realPlayers: Player[] = [
      // Stripped fechaNacimiento (like public API) + generic posicion -> must use server age + TOTY winner pos!
      mkPlayer('p-toty-gk', 'Bastián', 'Por definir', '', 1),
      mkPlayer('p-toty-fwd', 'Matías', 'Deportista', '', 9),
      mkPlayer('p-voted-def', 'Diego', 'Jugador', '', 4),
      mkPlayer('p-pos-award-med', 'Tomás', 'Por definir', '', 8),
      // Explicit registered DOB + explicit position
      mkPlayer('p-explicit-def', 'Felipe', 'Defensa Central', '2001-01-10', 5),
      // Unassigned generic players (must NOT create a 2nd random POR since p-toty-gk is already POR!)
      mkPlayer('p-gen-1', 'Lucas', 'Por definir', '', 14),
      mkPlayer('p-gen-2', 'Nicolás', 'Por definir', '', 15),
    ];

    const expectedExplicitAge = calculateExactAgeFromDob('2001-01-10')!;

    const { clubs, players } = buildDisciplineUniverse(
      'f7-h',
      teams,
      realPlayers,
      [] as Match[],
      {
        awardsSummary: {
          totyWinnerIds: ['p-toty-gk', 'p-toty-fwd'],
          totyWinnerPositionsByPlayerId: {
            'p-toty-gk': 'arquero',
            'p-toty-fwd': 'delantero',
          },
          totyVotedPositionsByPlayerId: {
            'p-voted-def': 'defensa',
            'p-pos-award-med': 'mediocampista',
          },
          playerAgesById: {
            'p-toty-gk': 24,
            'p-toty-fwd': 20,
            'p-voted-def': 27,
            'p-pos-award-med': 19,
            'p-gen-1': 22,
          },
        },
      }
    );

    const byId = new Map(players.map((p) => [p.id, p]));
    assert.equal(byId.get('p-toty-gk')?.position, 'POR', 'TOTY GK winner must be assigned POR');
    assert.equal(byId.get('p-toty-gk')?.age, 24, 'TOTY GK must match server-derived web age');
    assert.equal(byId.get('p-toty-fwd')?.position, 'DEL', 'TOTY FWD winner must be assigned DEL');
    assert.equal(byId.get('p-toty-fwd')?.age, 20, 'TOTY FWD must match server-derived web age');
    assert.equal(byId.get('p-voted-def')?.position, 'DEF', 'TOTY voted defender must be assigned DEF');
    assert.equal(byId.get('p-voted-def')?.age, 27, 'Older real student age (27) must be preserved');
    assert.equal(byId.get('p-pos-award-med')?.position, 'MED', 'Position award midfielder must be assigned MED');
    assert.equal(byId.get('p-explicit-def')?.position, 'DEF', 'Explicit registered web position must be honored');
    assert.equal(byId.get('p-explicit-def')?.age, expectedExplicitAge, 'Explicit DOB must compute exact current age');
    assert.equal(byId.get('p-gen-1')?.age, 22);
    assert.notEqual(byId.get('p-gen-1')?.position, 'POR', 'Generic fallback must not spawn duplicate POR when TOTY GK exists');
    assert.notEqual(byId.get('p-gen-2')?.position, 'POR', 'Generic fallback must not spawn duplicate POR when TOTY GK exists');

    // 4. Raw TOTY ballots path (client-side/admin) also assigns TOTY winner positions
    const rawBallotUniverse = buildDisciplineUniverse('f7-h', teams, realPlayers, [] as Match[], {
      totyBallots: [
        {
          id: 'b1',
          disciplineId: 'f7-h-1',
          temporada: '2026',
          voterUid: 'u1',
          selections: {
            arquero: 'p-toty-gk',
            defensa_1: 'p-voted-def',
            mediocampista_1: 'p-pos-award-med',
            delantero_1: 'p-toty-fwd',
          },
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
    });
    const rawById = new Map(rawBallotUniverse.players.map((p) => [p.id, p]));
    assert.equal(rawById.get('p-toty-gk')?.position, 'POR');
    assert.equal(rawById.get('p-toty-fwd')?.position, 'DEL');
    assert.equal(rawById.get('p-voted-def')?.position, 'DEF');
    assert.equal(rawById.get('p-pos-award-med')?.position, 'MED');

    // 5. Save migration (v5 -> v6) updates ages (accounting for seasons elapsed) & puts newly-identified TOTY POR in slot 0
    const initialCareer = createNewCareerState({
      managerName: 'DT Test',
      gender: 'Masculino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });
    // Simulate an older v5 save in season 2028 where p-toty-gk had wrong age=19, wrong position='DEL', and was NOT in slot 0
    const outdatedSave = {
      ...initialCareer,
      seasonYear: 2028,
      ovrCalibrationVersion: 5,
      players: initialCareer.players.map((p) =>
        p.id === 'p-toty-gk'
          ? { ...p, age: 19, position: 'DEL' }
          : p.id === 'p-toty-fwd'
            ? { ...p, age: 25, position: 'POR' }
            : p
      ),
      clubs: initialCareer.clubs.map((c) => {
        if (c.id !== 't-d1-0') return c;
        const starters = c.tactics.starterIds.filter((id) => id !== 'p-toty-fwd' && id !== 'p-toty-gk');
        return {
          ...c,
          tactics: {
            ...c.tactics,
            starterIds: ['p-toty-fwd', 'p-toty-gk', ...starters].slice(0, 7),
          },
        };
      }),
    };

    const migrated = recalibrateCareerSaveOvrs(outdatedSave, teams, realPlayers, [] as Match[], {
      awardsSummary: {
        totyWinnerIds: ['p-toty-gk', 'p-toty-fwd'],
        totyWinnerPositionsByPlayerId: {
          'p-toty-gk': 'arquero',
          'p-toty-fwd': 'delantero',
        },
        playerAgesById: {
          'p-toty-gk': 24,
          'p-toty-fwd': 20,
        },
      },
    });
    assert.equal(migrated.ovrCalibrationVersion, CURRENT_OVR_CALIBRATION_VERSION);
    const migGk = migrated.players.find((p) => p.id === 'p-toty-gk')!;
    const migFwd = migrated.players.find((p) => p.id === 'p-toty-fwd')!;
    const migClub = migrated.clubs.find((c) => c.id === 't-d1-0')!;
    assert.equal(migGk.position, 'POR', 'Migrated save must restore TOTY POR position');
    assert.equal(migGk.age, 25, 'Season 2028 migrated age must equal web age (24) + 1 season elapsed');
    assert.equal(migFwd.position, 'DEL', 'Migrated save must restore TOTY DEL position');
    assert.equal(migFwd.age, 21, 'Season 2028 migrated age must equal web age (20) + 1 season elapsed');
    assert.equal(migClub.tactics.starterIds[0], 'p-toty-gk', 'Migrated F7 lineup must place TOTY POR in goalkeeper slot 0');
  });

  it('NOT F.C persistence: compacts base64 crests & AI match bloat, compresses >50% with Gzip round-trip, deduplicates via checksum, and rehydrates live crests', async () => {
    const teams = makeMockTeams().map((t) => ({
      ...t,
      escudo: `https://cdn.ufro.test/crests/${t.id}.png`,
    }));
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    const baseCareer = createNewCareerState({
      managerName: 'Sofía Paredes',
      gender: 'Femenino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    // Inject bloated base64 club crests, played AI-vs-AI match highlights/boxScore, and played user match highlights
    const hugeFakeBase64 = `data:image/png;base64,${'A'.repeat(24_000)}`;
    const userMatch = baseCareer.matches.find((m) => m.isUserMatch)!;
    const aiMatch = baseCareer.matches.find((m) => !m.isUserMatch && m.competition === 'LIGA')!;

    const bloatedCareer = {
      ...baseCareer,
      clubs: baseCareer.clubs.map((c) => ({
        ...c,
        escudo: hugeFakeBase64,
      })),
      matches: baseCareer.matches.map((m) => {
        if (m.id === userMatch.id) {
          return {
            ...m,
            played: true,
            homeScore: 3,
            awayScore: 1,
            highlights: [
              { minute: 12, period: 1, teamId: m.homeClubId, type: 'GOL', text: 'Golazo del usuario' },
            ],
          };
        }
        if (m.id === aiMatch.id) {
          return {
            ...m,
            played: true,
            homeScore: 2,
            awayScore: 2,
            highlights: Array.from({ length: 18 }, (_, i) => ({
              minute: i + 1,
              period: 1,
              teamId: m.homeClubId,
              type: 'GOL',
              text: `Evento IA ${i}`,
            })),
            boxScore: {
              home: {
                possessionPct: 50,
                shots: 10,
                shotsOnTarget: 4,
                saves: 2,
                passesCompleted: 120,
                interceptions: 8,
                corners: 3,
                yellowCards: 1,
                redCards: 0,
              },
              away: {
                possessionPct: 50,
                shots: 9,
                shotsOnTarget: 3,
                saves: 2,
                passesCompleted: 115,
                interceptions: 7,
                corners: 2,
                yellowCards: 0,
                redCards: 0,
              },
            },
          };
        }
        return m;
      }),
    };

    // 1. Compaction strips data: crests, strips AI presets, prunes AI regular match highlights/boxScore, preserves user match highlights
    const compacted = compactCareerForStorage(bloatedCareer);
    assert.ok(
      compacted.clubs.every((c) => !c.escudo?.startsWith('data:')),
      'Compacted clubs must strip inline data: base64 crests'
    );
    const compactedUserClub = compacted.clubs.find((c) => c.id === bloatedCareer.userClubId)!;
    const compactedAiClub = compacted.clubs.find((c) => c.id !== bloatedCareer.userClubId)!;
    assert.ok((compactedUserClub.tactics.presets?.length ?? 0) > 0, 'User club presets must be preserved');
    assert.equal(compactedAiClub.tactics.presets, undefined, 'AI club presets should be stripped to save space');

    const compactedUserMatch = compacted.matches.find((m) => m.id === userMatch.id)!;
    const compactedAiMatch = compacted.matches.find((m) => m.id === aiMatch.id)!;
    assert.equal(compactedUserMatch.highlights.length, 1, 'User match highlights must be preserved');
    assert.equal(compactedAiMatch.highlights.length, 0, 'AI regular match highlights should be pruned');
    assert.equal(compactedAiMatch.boxScore, undefined, 'AI regular match boxScore should be pruned');
    assert.equal(compactedAiMatch.homeScore, 2, 'AI regular match scoreline must remain intact');

    // 2. Compact slot summary excludes data: crests and preserves key slot card info
    const summary = buildCompactSlotSummary(2, bloatedCareer, 1_700_000_000_000);
    assert.ok(summary);
    assert.equal(summary.slot, 2);
    assert.equal(summary.managerName, 'Sofía Paredes');
    assert.equal(summary.clubEscudo, undefined, 'Slot summary must omit data: base64 crest');
    assert.ok(JSON.stringify(summary).length < 500, 'Slot summary must stay lightweight (<500B)');

    // 3. Gzip encoding shrinks payload significantly and decodes losslessly with live team crest rehydration
    const rawUncompactedSize = JSON.stringify(bloatedCareer).length;
    const encoded = await encodeCareerForStorage(bloatedCareer);
    assert.equal(encoded.encoding, 'gzip-base64', 'Node/modern browser runtime should use native gzip-base64');
    assert.ok(
      encoded.payload.length < encoded.rawByteSize * 0.5,
      `Gzip payload (${encoded.payload.length}) must be <50% of compacted JSON (${encoded.rawByteSize})`
    );
    assert.ok(
      encoded.payload.length < rawUncompactedSize * 0.2,
      `Encoded payload (${encoded.payload.length}) must drastically shrink bloated save (${rawUncompactedSize})`
    );

    const decoded = await decodeCareerFromStorage(encoded.encoding, encoded.payload, teams);
    assert.ok(decoded, 'Decoded career must hydrate cleanly');
    assert.equal(decoded.id, bloatedCareer.id);
    assert.equal(decoded.manager.name, 'Sofía Paredes');
    assert.equal(decoded.players.length, bloatedCareer.players.length);
    const rehydratedUserClub = decoded.clubs.find((c) => c.id === bloatedCareer.userClubId)!;
    assert.equal(
      rehydratedUserClub.escudo,
      'https://cdn.ufro.test/crests/t-d1-0.png',
      'Live team HTTPS crest must be restored automatically on hydration'
    );

    // 4. Deterministic checksum for no-op cloud sync deduplication
    const encodedAgain = await encodeCareerForStorage(bloatedCareer);
    assert.equal(encoded.checksum, encodedAgain.checksum, 'Identical states must yield identical checksum');
    const modifiedCareer = { ...bloatedCareer, currentDateISO: '2027-04-12' };
    const encodedModified = await encodeCareerForStorage(modifiedCareer);
    assert.notEqual(encoded.checksum, encodedModified.checksum, 'Modified state must yield a new checksum');
    assert.equal(computeSaveChecksum('abc'), computeSaveChecksum('abc'));
    assert.notEqual(computeSaveChecksum('abc'), computeSaveChecksum('abd'));

    // 5. Resilient hydration handles missing optional fields without discarding the save
    const minimalHydrated = hydrateCareerState(
      JSON.stringify({
        ...compacted,
        newsFeed: undefined,
        threads: undefined,
        pendingTransfers: undefined,
      }),
      teams
    );
    assert.ok(minimalHydrated, 'Resilient hydration must recover saves missing optional arrays');
    assert.deepEqual(minimalHydrated.newsFeed, []);
    assert.deepEqual(minimalHydrated.threads, []);
  });

  it('fixes halftime talk overwriting post-match injuries and resolves dynamic multi-role campus dilemmas across all 7 roles', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let state = createNewCareerState({
      managerName: 'Valentina Muñoz',
      gender: 'Femenino',
      career: 'Kinesiología',
      facultad: 'Facultad de Medicina',
      disciplineGroup: 'f7-h',
      clubs: clubs.map((c) => ({ ...c, budget: 500_000 })),
      players,
      selectedClubId: 't-d1-0',
    });

    // 1. Regression test: Halftime talk + live in-match injury must persist injury onto state.players
    const firstMatch = state.matches.find((m) => m.isUserMatch)!;
    const homeClub = state.clubs.find((c) => c.id === firstMatch.homeClubId)!;
    const awayClub = state.clubs.find((c) => c.id === firstMatch.awayClubId)!;
    const userSide: 'home' | 'away' = homeClub.id === state.userClubId ? 'home' : 'away';
    const homeStarters = state.players.filter((p) => p.teamId === homeClub.id).slice(0, 7);
    const awayStarters = state.players.filter((p) => p.teamId === awayClub.id).slice(0, 7);

    let sim = createLiveMatchSim({
      match: firstMatch,
      sportType: 'futbol7',
      homeClub,
      awayClub,
      homeStarters,
      awayStarters,
      periodDurationSeconds: 10,
      allowDraw: true,
    });
    sim = { ...sim, status: 'PERIOD_BREAK', period: 1, halftimeTalkUsed: false };
    sim = applyHalftimeTalk(sim, userSide, 'MOTIVATE'); // applies non-zero talkMoraleDelta
    const userEnt = sim.entities.find((e) => e.side === userSide)!;
    sim = {
      ...sim,
      entities: sim.entities.map((e) =>
        e.playerId === userEnt.playerId ? { ...e, injuredOut: true } : e
      ),
    };
    sim = finishLiveMatchInstantly(sim, homeClub, awayClub, () => 0.45, false);

    state = applyMatchResultToState(state, firstMatch.id, sim);
    const injuredAfter = state.players.find((p) => p.id === userEnt.playerId)!;
    assert.ok(
      injuredAfter.injuredDaysRemaining >= 5,
      `Injured player must keep injuredDaysRemaining after halftime talk, got ${injuredAfter.injuredDaysRemaining}`
    );
    assert.ok(
      state.threads.some((t) => t.senderRole === 'MEDICO' && t.relatedPlayerId === userEnt.playerId),
      'Medical report thread must be generated for the injured player'
    );

    // 2. Dynamic multi-role dilemmas: MEDICO fast-track reduces injury days & deducts budget
    const preMedDays = injuredAfter.injuredDaysRemaining;
    const preMedBudget = state.clubs.find((c) => c.id === state.userClubId)!.budget;
    state = maybeGenerateDynamicCampusEvent(state, () => 0.1, 'MEDICAL_FAST_TRACK');
    const medThread = state.threads.find((t) => t.id.startsWith('thr-evt-medfast-'))!;
    assert.ok(medThread && medThread.senderRole === 'MEDICO');
    state = applyChatReplyToState(state, medThread.id, 'med-fast');
    assert.equal(
      state.players.find((p) => p.id === userEnt.playerId)!.injuredDaysRemaining,
      Math.max(0, preMedDays - 4),
      'Fast-track medical option must shorten injury days by 4'
    );
    assert.equal(
      state.clubs.find((c) => c.id === state.userClubId)!.budget,
      preMedBudget - 25_000
    );

    // 3. CAPITAN asado dilemma publishes news & boosts squad morale
    const preAsadoMorale = state.players.find((p) => p.teamId === state.userClubId)!.morale;
    state = maybeGenerateDynamicCampusEvent(state, () => 0.1, 'CAPTAIN_ASADO');
    const asadoThread = state.threads.find((t) => t.id.startsWith('thr-evt-asado-'))!;
    assert.equal(asadoThread.senderRole, 'CAPITAN');
    state = applyChatReplyToState(state, asadoThread.id, 'asado-fund');
    const postAsadoMorale = state.players.find((p) => p.teamId === state.userClubId)!.morale;
    assert.ok(postAsadoMorale >= Math.min(99, preAsadoMorale + 1), 'Funding captain asado must boost squad morale');
    assert.ok(
      state.newsFeed.some((n) => n.tag === 'CAMARÍN'),
      'Captain asado option with publishNews must create a campus news post'
    );

    // 4. DIRECTIVA video analysis dilemma boosts board & reputation
    const preRep = state.manager.reputation;
    state = maybeGenerateDynamicCampusEvent(state, () => 0.1, 'BOARD_VIDEO_ANALYSIS');
    const boardThread = state.threads.find((t) => t.id.startsWith('thr-evt-video-'))!;
    assert.equal(boardThread.senderRole, 'DIRECTIVA');
    state = applyChatReplyToState(state, boardThread.id, 'video-approve');
    assert.equal(state.manager.reputation, Math.min(100, preRep + 2));

    // 5. ARBITROS & COORDINACION dilemmas resolve cleanly
    state = maybeGenerateDynamicCampusEvent(state, () => 0.1, 'REFEREE_CONTROVERSY');
    const refThread = state.threads.find((t) => t.id.startsWith('thr-evt-ref-'))!;
    assert.equal(refThread.senderRole, 'ARBITROS');
    state = applyChatReplyToState(state, refThread.id, 'ref-apologize');
    assert.equal(state.threads.find((t) => t.id === refThread.id)!.resolved, true);

    state = maybeGenerateDynamicCampusEvent(state, () => 0.1, 'COORD_TEMUCO_RAIN');
    const rainThread = state.threads.find((t) => t.id.startsWith('thr-evt-rain-'))!;
    assert.equal(rainThread.senderRole, 'COORDINACION');
    state = applyChatReplyToState(state, rainThread.id, 'rain-grit');
    assert.equal(state.threads.find((t) => t.id === rainThread.id)!.resolved, true);

    // 6. PLAYER_MENTORSHIP grants +1 OVR to young prospect
    const youngster = state.players.find((p) => p.teamId === state.userClubId && p.id !== state.clubs.find((c) => c.id === state.userClubId)?.tactics.captainId)!;
    state = {
      ...state,
      players: state.players.map((p) =>
        p.id === youngster.id
          ? { ...p, age: 19, ovr: 68, potential: 78, injuredDaysRemaining: 0 }
          : p
      ),
    };
    state = maybeGenerateDynamicCampusEvent(state, () => 0.1, 'PLAYER_MENTORSHIP');
    const mentorThread = state.threads.find((t) => t.id.startsWith('thr-evt-mentor-'))!;
    assert.ok(mentorThread && mentorThread.senderRole === 'JUGADOR');
    const mentorTargetId = mentorThread.relatedPlayerId!;
    const ovrBeforeMentor = state.players.find((p) => p.id === mentorTargetId)!.ovr;
    state = applyChatReplyToState(state, mentorThread.id, 'mentor-approve');
    assert.equal(
      state.players.find((p) => p.id === mentorTargetId)!.ovr,
      ovrBeforeMentor + 1,
      'Approving mentorship must grow prospect OVR by +1'
    );
  });

  it('supports proactive DT interactions: team meetings, UFRO kinesiology recovery, pre-match press, 1-on-1 player talks, and persistent social feed replies', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let state = createNewCareerState({
      managerName: 'Diego Fuentes',
      gender: 'Masculino',
      career: 'Derecho',
      facultad: 'Facultad de Ciencias Jurídicas y Empresariales',
      disciplineGroup: 'f7-h',
      clubs: clubs.map((c) => ({ ...c, budget: 300_000 })),
      players: players.map((p) =>
        p.teamId === 't-d1-0' ? { ...p, morale: 62, fitness: 75 } : p
      ),
      selectedClubId: 't-d1-0',
    });

    // 1. Team meeting boosts squad morale & triggers cooldown
    const meetRes = applyTeamMeeting(state, 'motivate');
    assert.equal(meetRes.error, undefined);
    assert.ok(meetRes.captainReply);
    state = meetRes.state;
    assert.ok(getTeamMeetingCooldownRemaining(state) > 0, 'Team meeting must activate cooldown');
    const avgMoraleAfterMeet =
      state.players
        .filter((p) => p.teamId === state.userClubId)
        .reduce((a, p) => a + p.morale, 0) /
      state.players.filter((p) => p.teamId === state.userClubId).length;
    assert.ok(avgMoraleAfterMeet >= 68, `Team meeting should lift squad morale, got ${avgMoraleAfterMeet}`);
    assert.ok(applyTeamMeeting(state, 'relax').error, 'Back-to-back team meeting must be blocked by cooldown');

    // 2. UFRO Kinesiology recovery session restores fitness & charges cost
    const budgetBeforeRec = state.clubs.find((c) => c.id === state.userClubId)!.budget;
    const recRes = applyRecoverySession(state);
    assert.equal(recRes.error, undefined);
    state = recRes.state;
    assert.equal(
      state.clubs.find((c) => c.id === state.userClubId)!.budget,
      budgetBeforeRec - RECOVERY_SESSION_COST_CLP
    );
    assert.ok(
      state.players.filter((p) => p.teamId === state.userClubId).every((p) => p.fitness >= 85),
      'Recovery session must restore +10 fitness across squad'
    );
    assert.ok(getRecoverySessionCooldownRemaining(state) > 0);

    // 3. Pre-match press publishes headline & prevents duplicate per match
    const nextMatch = state.matches.find((m) => m.isUserMatch && !m.played)!;
    const pressRes = applyPreMatchPress(state, nextMatch.id, 'heat');
    assert.equal(pressRes.error, undefined);
    state = pressRes.state;
    assert.equal(hasCompletedPreMatchPress(state, nextMatch.id), true);
    assert.ok(state.newsFeed.some((n) => n.id === `news-prepress-${nextMatch.id}`));
    assert.ok(applyPreMatchPress(state, nextMatch.id, 'respect').error);

    // 4. 1-on-1 Player talk updates morale, clears wantToLeave, and respects per-player cooldown
    const targetPlayer = state.players.find((p) => p.teamId === state.userClubId)!;
    state = {
      ...state,
      players: state.players.map((p) =>
        p.id === targetPlayer.id ? { ...p, morale: 50, wantToLeave: true } : p
      ),
    };
    const talkRes = applyPlayerOneOnOneTalk(state, targetPlayer.id, 'support');
    assert.equal(talkRes.error, undefined);
    assert.ok(talkRes.playerReply);
    state = talkRes.state;
    const updatedTarget = state.players.find((p) => p.id === targetPlayer.id)!;
    assert.ok(updatedTarget.morale >= 60, 'Supportive 1-on-1 talk must boost player morale');
    assert.equal(updatedTarget.wantToLeave, false, 'Supportive 1-on-1 talk must clear wantToLeave');
    assert.ok(getPlayerTalkCooldownRemaining(state, targetPlayer.id) > 0);

    // 5. Social feed persistent like & official DT comment reply
    const firstPost = state.newsFeed[0];
    const likesBefore = firstPost.likes;
    state = toggleNewsPostLike(state, firstPost.id);
    assert.equal(state.newsFeed[0].likedByDt, true);
    assert.equal(state.newsFeed[0].likes, likesBefore + 1);
    state = toggleNewsPostLike(state, firstPost.id);
    assert.equal(state.newsFeed[0].likedByDt, false);
    assert.equal(state.newsFeed[0].likes, likesBefore);

    const fansBefore = state.clubs.find((c) => c.id === state.userClubId)!.fanSatisfaction;
    const replyRes = replyToNewsPostAsDt(state, firstPost.id, 'thank');
    assert.equal(replyRes.error, undefined);
    state = replyRes.state;
    assert.equal(state.newsFeed[0].dtReplied, true);
    assert.ok(
      (state.newsFeed[0].comments ?? []).some((c) => c.handle.startsWith('@dt')),
      'DT reply must append an official @dt comment to the post'
    );
    assert.equal(
      state.clubs.find((c) => c.id === state.userClubId)!.fanSatisfaction,
      Math.min(100, fansBefore + 3)
    );
    assert.ok(replyToNewsPostAsDt(state, firstPost.id, 'banter').error, 'Second DT reply to same post must be blocked');
  });

  it('supports v8 interactions: tracked promises, rival DT banter, individual halftime talks, weekly training load, and Deadline Day', () => {
    const teams = makeMockTeams();
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, [] as Player[], [] as Match[]);
    let state = createNewCareerState({
      managerName: 'DT Estratega',
      gender: 'Masculino',
      career: 'Ingeniería Civil Informática',
      facultad: 'Facultad de Ingeniería y Ciencias',
      disciplineGroup: 'f7-h',
      clubs,
      players,
      selectedClubId: 't-d1-0',
    });

    const userClub = state.clubs.find((c) => c.id === state.userClubId)!;
    const userSquad = state.players.filter((p) => p.teamId === userClub.id);
    const starter0 = userSquad.find((p) => userClub.tactics.starterIds.includes(p.id))!;
    const bench0 = userSquad.find((p) => !userClub.tactics.starterIds.includes(p.id))!;
    assert.ok(starter0 && bench0);

    // 1. Player Promises: create, keep via match, and break via deadline
    const keptPromiseRes = createPlayerPromise(state, starter0.id, 'NEXT_MATCH_START');
    assert.equal(keptPromiseRes.error, undefined);
    assert.ok(keptPromiseRes.promise);
    state = keptPromiseRes.state;
    assert.ok(getActivePromiseForPlayer(state, starter0.id));

    const brokenPromiseRes = createPlayerPromise(state, bench0.id, 'STARTER_STREAK');
    assert.equal(brokenPromiseRes.error, undefined);
    state = brokenPromiseRes.state;

    // 2. Rival DT banter in pre-match press + social feed counter-reply
    const nextMatch = state.matches.find((m) => m.isUserMatch && !m.played)!;
    const rivalId =
      nextMatch.homeClubId === userClub.id ? nextMatch.awayClubId : nextMatch.homeClubId;
    const pressRes = applyPreMatchPress(state, nextMatch.id, 'heat');
    assert.equal(pressRes.error, undefined);
    state = pressRes.state;
    const rivalPost = state.newsFeed.find(
      (n) => n.tag === 'RIVALIDAD DT' && n.rivalClubId === rivalId
    );
    assert.ok(rivalPost, 'Heating up pre-match press must trigger an immediate rival DT reply post');
    assert.ok((state.interactionsMeta?.rivalHeatByClubId?.[rivalId] ?? 0) >= 20);

    const banterReply = replyToNewsPostAsDt(state, rivalPost!.id, 'banter');
    assert.equal(banterReply.error, undefined);
    state = banterReply.state;
    assert.ok(
      (state.interactionsMeta?.rivalHeatByClubId?.[rivalId] ?? 0) >= 35,
      'Banter reply to rival DT post must escalate rivalry heat'
    );

    // 3. Individual Halftime Player Talks (max 2 per break, real effects + post-match morale)
    const homeClub = state.clubs.find((c) => c.id === nextMatch.homeClubId)!;
    const awayClub = state.clubs.find((c) => c.id === nextMatch.awayClubId)!;
    const userSide: 'home' | 'away' = nextMatch.homeClubId === userClub.id ? 'home' : 'away';
    const userStarters = userSquad.filter((p) => userClub.tactics.starterIds.includes(p.id)).slice(0, 7);
    const rivalSquad = state.players.filter((p) => p.teamId === rivalId).slice(0, 7);
    let sim = createLiveMatchSim({
      match: nextMatch,
      sportType: 'futbol7',
      homeClub,
      awayClub,
      homeStarters: userSide === 'home' ? userStarters : rivalSquad,
      awayStarters: userSide === 'away' ? userStarters : rivalSquad,
      periodDurationSeconds: 20,
      allowDraw: true,
    });
    sim = { ...sim, status: 'PERIOD_BREAK', period: 1 };
    const p1 = userStarters[0];
    const p2 = userStarters[1];
    const p3 = userStarters[2];
    const ratingBefore = sim.entities.find((e) => e.playerId === p1.id)!.rating;
    sim = applyIndividualHalftimeTalk(sim, userSide, p1.id, 'CALM_CARD');
    sim = applyIndividualHalftimeTalk(sim, userSide, p2.id, 'DEMAND_MORE');
    // 3rd talk in same break must be ignored (max 2)
    sim = applyIndividualHalftimeTalk(sim, userSide, p3.id, 'BACK_CONFIDENCE');
    assert.equal(sim.individualTalksUsedInBreak?.length, 2);
    assert.equal(sim.activeIndividualTalks?.[p1.id], 'CALM_CARD');
    assert.equal(sim.activeIndividualTalks?.[p2.id], 'DEMAND_MORE');
    assert.equal(sim.activeIndividualTalks?.[p3.id], undefined);
    assert.ok(
      sim.entities.find((e) => e.playerId === p1.id)!.rating > ratingBefore,
      'Individual halftime talk must lift player rating'
    );

    sim = resumeNextPeriod(sim);
    assert.equal(sim.individualTalksUsedInBreak?.length, 0, 'Break counter must reset on next period');
    assert.equal(
      sim.activeIndividualTalks?.[p1.id],
      'CALM_CARD',
      'Active individual talk effect must persist into the 2nd half'
    );

    const p1MoraleBefore = state.players.find((p) => p.id === p1.id)!.morale;
    sim = finishLiveMatchInstantly(sim, homeClub, awayClub, () => 0.4);
    state = applyMatchResultToState(state, nextMatch.id, sim);

    // Kept promise check + individual halftime morale + post-match rival DT post
    const resolvedKept = (state.promises ?? []).find((pr) => pr.playerId === starter0.id);
    assert.equal(resolvedKept?.status, 'KEPT', 'Starting the player must fulfill NEXT_MATCH_START promise');
    assert.ok(
      state.players.find((p) => p.id === p1.id)!.morale >=
        Math.min(99, p1MoraleBefore + INDIVIDUAL_HALFTIME_TALK_META.CALM_CARD.moraleDelta),
      'Individual halftime talk morale must persist post-match'
    );
    assert.ok(
      state.newsFeed.some((n) => n.id === `news-rival-dt-post-${nextMatch.id}`),
      'Heated rival DT clash must produce a post-match rival DT reaction post'
    );

    // Expire bench0's promise and verify broken promise penalties
    state = {
      ...state,
      currentDateISO: '2027-06-20',
      players: state.players.map((p) =>
        p.id === bench0.id ? { ...p, injuredDaysRemaining: 0, morale: 70 } : p
      ),
    };
    state = evaluateExpiredPromisesOnDay(state);
    const resolvedBroken = (state.promises ?? []).find((pr) => pr.playerId === bench0.id);
    assert.equal(resolvedBroken?.status, 'BROKEN');
    const brokenBench = state.players.find((p) => p.id === bench0.id)!;
    assert.equal(brokenBench.wantToLeave, true);
    assert.ok(brokenBench.morale < 60);

    // 4. Weekly Squad Training Load (REGENERATIVA vs ALTA recovery delta)
    const fatiguedState: DtCareerState = {
      ...state,
      currentDateISO: '2027-04-06', // Tuesday (non-exam)
      players: state.players.map((p) =>
        p.id === starter0.id ? { ...p, fitness: 70, injuredDaysRemaining: 0 } : p
      ),
    };
    const regenDay = advanceOneDay(setWeeklyTrainingLoad(fatiguedState, 'REGENERATIVA'), false);
    const highDay = advanceOneDay(setWeeklyTrainingLoad(fatiguedState, 'ALTA'), false);
    const fitRegen = regenDay.players.find((p) => p.id === starter0.id)!.fitness;
    const fitHigh = highDay.players.find((p) => p.id === starter0.id)!.fitness;
    assert.equal(fitRegen, 76, 'REGENERATIVA load must recover +6 fitness/day');
    assert.equal(fitHigh, 72, 'ALTA load must recover +2 fitness/day');

    // Also verify pre-match rival DT post generation helper works cleanly
    const upcoming2 = state.matches.find((m) => m.isUserMatch && !m.played);
    if (upcoming2) {
      const preDate = upcoming2.dateISO;
      const [y, m, d] = preDate.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d - 1));
      const dayBefore = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
      const withForcedHeat: DtCareerState = {
        ...state,
        currentDateISO: dayBefore,
        interactionsMeta: {
          ...(state.interactionsMeta ?? {}),
          rivalHeatByClubId: {
            [upcoming2.homeClubId === userClub.id ? upcoming2.awayClubId : upcoming2.homeClubId]: 30,
          },
        },
      };
      const withPrePost = maybeGenerateRivalDtPreMatchPost(withForcedHeat);
      assert.ok(withPrePost.newsFeed.some((n) => n.id === `news-rival-dt-pre-${upcoming2.id}`));
    }

    // 5. Transfer Deadline Day: trigger, execute deal immediately, and dismiss
    let ddState: DtCareerState = {
      ...state,
      seasonStage: 'VENTANA_TRASPASOS',
      currentDateISO: state.transferWindowEndISO,
      clubs: state.clubs.map((c) =>
        c.id === userClub.id ? { ...c, budget: 600_000 } : c
      ),
    };
    ddState = triggerDeadlineDayEvent(ddState);
    assert.ok(ddState.deadlineDay, 'Deadline Day must trigger on transferWindowEndISO');
    assert.ok(ddState.deadlineDay!.deals.length >= 1, 'Deadline Day must offer at least 1 urgent deal');
    const firstDeal = ddState.deadlineDay!.deals[0];
    const budgetBeforeDeal = ddState.clubs.find((c) => c.id === userClub.id)!.budget;
    const dealRes = resolveDeadlineDayDeal(ddState, firstDeal.id, true);
    assert.equal(dealRes.error, undefined);
    ddState = dealRes.state;
    const resolvedDeal = ddState.deadlineDay!.deals.find((d) => d.id === firstDeal.id)!;
    assert.equal(resolvedDeal.resolved, true);
    assert.equal(resolvedDeal.outcome, 'ACCEPTED');
    const budgetAfterDeal = ddState.clubs.find((c) => c.id === userClub.id)!.budget;
    assert.equal(budgetAfterDeal, Math.max(0, budgetBeforeDeal + firstDeal.cashDeltaClp));

    ddState = dismissDeadlineDay(ddState);
    assert.equal(ddState.deadlineDay?.dismissed, true);
  });

  it('syncCareerRealPlayerAges updates real database ages on already-calibrated saves while preserving synthetic players and season elapsed years', () => {
    const teams = makeMockTeams();
    const realPlayers: Player[] = [
      {
        id: 'p-real-1',
        teamId: 't-d1-0',
        disciplineId: 'f7-h-1',
        dorsal: 10,
        posicion: 'Delantero',
        nombre: 'Anaís',
        apellidoPaterno: 'Salamanca',
        apellidoMaterno: 'Vega',
        carrera: 'Ingeniería',
        facultad: 'FICA',
        rut: '',
        numeroMatricula: '',
        correoInstitucional: '',
        nivelAcademico: 'Pregrado',
        fechaNacimiento: '', // stripped public payload
        fotografia: '',
        esSeleccionadoUfro: true,
        stats: {
          partidosJugados: 6,
          goles: 8,
          asistencias: 3,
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
      {
        id: 'p-real-2',
        teamId: 't-d1-0',
        disciplineId: 'f7-h-1',
        dorsal: 1,
        posicion: 'Arquero',
        nombre: 'Matías',
        apellidoPaterno: 'Reyes',
        apellidoMaterno: 'Cruz',
        carrera: 'Ingeniería',
        facultad: 'FICA',
        rut: '',
        numeroMatricula: '',
        correoInstitucional: '',
        nivelAcademico: 'Pregrado',
        fechaNacimiento: '1999-01-15', // direct hydrated DOB fallback
        fotografia: '',
        esSeleccionadoUfro: false,
        stats: {
          partidosJugados: 6,
          goles: 0,
          asistencias: 0,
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

    // Simulate a save created BEFORE playerAgesById arrived (received fallback ages and current version)
    const { clubs, players } = buildDisciplineUniverse('f7-h', teams, realPlayers, [] as Match[]);
    const baseCareer = createNewCareerState({
      managerName: 'DT Prueba',
      gender: 'Masculino',
      career: 'Ingeniería',
      facultad: 'FICA',
      disciplineGroup: 'f7-h',
      clubs,
      players: players.map((p) =>
        p.id === 'p-real-1' ? { ...p, age: 19 } : p.id === 'p-real-2' ? { ...p, age: 20 } : p
      ),
      selectedClubId: 't-d1-0',
    });

    const refDate = new Date(2026, 5, 15); // 2026-06-15 -> 1999-01-15 is 27
    const syncedS1 = syncCareerRealPlayerAges(
      baseCareer,
      realPlayers,
      { awardsSummary: { playerAgesById: { 'p-real-1': 24 } } },
      refDate
    );

    assert.notEqual(syncedS1, baseCareer, 'Should return updated career when real ages differ');
    assert.equal(syncedS1.players.find((p) => p.id === 'p-real-1')!.age, 24);
    assert.equal(syncedS1.players.find((p) => p.id === 'p-real-2')!.age, 27);

    // Calling again with identical data must be a reference-preserving no-op
    const noOp = syncCareerRealPlayerAges(
      syncedS1,
      realPlayers,
      { awardsSummary: { playerAgesById: { 'p-real-1': 24 } } },
      refDate
    );
    assert.equal(noOp, syncedS1, 'Already-synced career must return identical object reference');

    // Season 2 (2028 -> yearsElapsed = 1) must apply realAge + 1
    const season2Career: DtCareerState = { ...baseCareer, seasonYear: 2028 };
    const syncedS2 = syncCareerRealPlayerAges(
      season2Career,
      realPlayers,
      { awardsSummary: { playerAgesById: { 'p-real-1': 24 } } },
      refDate
    );
    assert.equal(syncedS2.players.find((p) => p.id === 'p-real-1')!.age, 25);
    assert.equal(syncedS2.players.find((p) => p.id === 'p-real-2')!.age, 28);
  });

  it('v8 OVR rebalance: keeps unrecorded players close to top stars and scales potential by age, goals, 2026 stage, TOTY votes, and Selección UFRO', () => {
    const emptyStats = {
      partidosJugados: 0,
      goles: 0,
      asistencias: 0,
      tarjetasAmarillas: 0,
      tarjetasRojas: 0,
      puntos: 0,
      rebotes: 0,
      triples: 0,
      faltas: 0,
      aces: 0,
      bloqueos: 0,
    };

    const teams: Team[] = [
      {
        id: 't-champ',
        nombre: 'Campeón FC',
        sigla: 'CAM',
        disciplineId: 'f7-h-1',
        carrera: 'Ingeniería',
        facultad: 'FICA',
        groupName: 'Grupo A',
      },
      {
        id: 't-empty',
        nombre: 'Sin Registro FC',
        sigla: 'SRG',
        disciplineId: 'f7-h-1',
        carrera: 'Derecho',
        facultad: 'FCJE',
        groupName: 'Grupo B',
      },
    ];

    const realPlayers: Player[] = [
      {
        id: 'p-star',
        teamId: 't-champ',
        disciplineId: 'f7-h-1',
        dorsal: 10,
        posicion: 'Delantero',
        nombre: 'Estrella',
        apellidoPaterno: 'UFRO',
        apellidoMaterno: '',
        carrera: 'Ingeniería',
        facultad: 'FICA',
        rut: '',
        numeroMatricula: '',
        correoInstitucional: '',
        nivelAcademico: 'Pregrado',
        fechaNacimiento: '2006-05-01',
        fotografia: '',
        esSeleccionadoUfro: true,
        stats: { ...emptyStats, partidosJugados: 6, goles: 12, asistencias: 4 },
      },
      {
        id: 'p-no-info',
        teamId: 't-empty',
        disciplineId: 'f7-h-1',
        dorsal: 25,
        posicion: '',
        nombre: 'Sin',
        apellidoPaterno: 'Info',
        apellidoMaterno: '',
        carrera: 'Derecho',
        facultad: 'FCJE',
        rut: '',
        numeroMatricula: '',
        correoInstitucional: '',
        nivelAcademico: 'Pregrado',
        fechaNacimiento: '',
        fotografia: '',
        esSeleccionadoUfro: false,
        stats: { ...emptyStats },
      },
    ];

    const finalMatch: Match = {
      id: 'm-v8-final',
      disciplineId: 'f7-h-1',
      groupName: 'Playoffs',
      fase: 'Final',
      jornada: 6,
      status: 'FINALIZADO',
      fecha: '2026-11-20',
      hora: '18:00',
      cancha: 'Cancha 1',
      homeTeamId: 't-champ',
      awayTeamId: 't-empty',
      homeScore: 4,
      awayScore: 1,
      periodLabel: 'Final',
      clock: '00:00',
      periods: [{ home: 4, away: 1 }],
      fouls: { home: 1, away: 1 },
      timeouts: { home: 0, away: 0 },
      events: [],
      refereeId: 'ref-1',
    };

    const { players } = buildDisciplineUniverse('f7-h', teams, realPlayers, [finalMatch], {
      awardsSummary: {
        totyWinnerIds: ['p-star'],
        totyVoteCounts: { 'p-star': 25 },
      },
    });

    const star = players.find((p) => p.id === 'p-star')!;
    const noInfo = players.find((p) => p.id === 'p-no-info')!;
    assert.ok(noInfo.ovr >= 66, `Unrecorded Div 1 player should stay >= 66 OVR, got ${noInfo.ovr}`);
    assert.ok(star.ovr <= 90, `Top Div 1 TOTY+UFRO star should stay <= 90 OVR, got ${star.ovr}`);
    assert.ok(
      star.ovr - noInfo.ovr <= 24,
      `Overall gap between top TOTY+UFRO star (${star.ovr}) and unrecorded player (${noInfo.ovr}) should be <= 24`
    );

    // Multi-factor potential checks
    const basePot = computePlayerPotential({ ovr: 72, age: 20, sportType: 'futbol7' });
    const goalsPot = computePlayerPotential({
      ovr: 72,
      age: 20,
      sportType: 'futbol7',
      stats: { goles: 9, asistencias: 3 },
    });
    const stagePot = computePlayerPotential({
      ovr: 72,
      age: 20,
      sportType: 'futbol7',
      teamStageRank: 6,
    });
    const totyPot = computePlayerPotential({
      ovr: 72,
      age: 20,
      sportType: 'futbol7',
      totyBallotCount: 20,
      maxTotyBallots: 25,
      isTotyWinner: true,
    });
    const ufroPot = computePlayerPotential({
      ovr: 72,
      age: 20,
      sportType: 'futbol7',
      isSeleccionadoUfro: true,
    });
    const olderPot = computePlayerPotential({ ovr: 72, age: 25, sportType: 'futbol7' });

    assert.ok(goalsPot > basePot, `Goals should raise potential (${goalsPot} vs ${basePot})`);
    assert.ok(stagePot > basePot, `2026 stage should raise potential (${stagePot} vs ${basePot})`);
    assert.ok(totyPot > basePot, `TOTY votes should raise potential (${totyPot} vs ${basePot})`);
    assert.ok(ufroPot > basePot, `Selección UFRO should raise potential (${ufroPot} vs ${basePot})`);
    assert.ok(basePot > olderPot, `Younger age should have higher potential (${basePot} vs ${olderPot})`);
  });
});





