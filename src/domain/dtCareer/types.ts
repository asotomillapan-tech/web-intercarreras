import type { DisciplineId, SportType } from '../../types/tournament';

export type DtDisciplineGroup =
  | 'f7-h'
  | 'f7-m'
  | 'basquet-h'
  | 'basquet-3x3-m'
  | 'voley-m'
  | 'voley-h';

export type ManagerGender = 'Masculino' | 'Femenino' | 'Otro';

export type ExpectationLevel = 0 | 1 | 2 | 3 | 4;

export const EXPECTATION_LABELS: Record<ExpectationLevel, string> = {
  0: 'Muy baja',
  1: 'Baja',
  2: 'Media',
  3: 'Alta',
  4: 'Muy alta',
};

export interface ClubExpectations {
  sporting: ExpectationLevel; // Éxito deportivo
  fans: ExpectationLevel; // Devoción de la Hinchada
  financial: ExpectationLevel; // Estabilidad económica
}

export type DtPlayerRole = 'Estrella' | 'Titular' | 'Rotación' | 'Promesa';

export type DtTrainingFocus =
  | 'NINGUNO'
  | 'DEFINICION'
  | 'PASE_VISION'
  | 'DEFENSA'
  | 'FISICO'
  | 'CAMBIO_POSICION';

export interface DtPlayerTraining {
  focus: DtTrainingFocus;
  targetPosition?: string;
  weeksRemaining: number;
  totalWeeks: number;
}

export interface DtPlayerSeasonStats {
  pj: number;
  goalsOrPoints: number;
  assistsOrRebounds: number;
  blocksOrAces: number;
  cleanSheets: number;
  ratingSum: number;
  minutesPlayed: number;
}

export interface DtPlayerAttributes {
  pace: number; // Ritmo / Velocidad (35..95)
  shooting: number; // Definición / Remate (35..95)
  passing: number; // Pase / Visión (35..95)
  dribbling: number; // Regate / Control (35..95)
  defending: number; // Defensa / Marca / Reflejos (35..95)
  physical: number; // Físico / Resistencia (35..95)
}

export interface DtPlayer {
  id: string;
  name: string;
  teamId: string; // DtClub.id or 'FREE_AGENT'
  disciplineGroup?: DtDisciplineGroup;
  position: string;
  dorsal: number;
  age: number;
  career: string;
  facultad: string;
  ovr: number;
  potential: number;
  attributes?: DtPlayerAttributes;
  /** Last up to 5 match ratings used to compute En racha / Bajo nivel form arrows. */
  recentRatings?: number[];
  /** Loan tracking: when loaned out, player temporarily plays for loanedToClubId and returns next season. */
  loanedToClubId?: string;
  loanOriginClubId?: string;
  loanSeasonsLeft?: number;
  marketValue: number; // CLP
  salary: number; // CLP per semester
  releaseClause?: number;
  contractYearsLeft: number;
  role: DtPlayerRole;
  morale: number; // 0..100
  fitness: number; // 0..100
  isSeleccionadoUfro: boolean;
  isExternal: boolean;
  transferListed: boolean;
  wantToLeave: boolean;
  ufroCallupConflict?: boolean;
  injuredDaysRemaining: number;
  yearsToGraduate: number;
  training: DtPlayerTraining;
  stats: DtPlayerSeasonStats;
  /** Optional 2026 TOTY / MVP reference tag shown in scouting/squad. */
  toty2026Tag?: string;
  /** EA FC 27 Match Sharpness (0..100). Affects effective OVR -3..+3 independently from fitness. */
  sharpness?: number;
  /** Persistent yellow cards accumulated in the current season (3 TA => 1 match suspension). */
  yellowCardsSeason?: number;
  /** Remaining matches the player is suspended for disciplinary cards. */
  suspendedMatchesRemaining?: number;
  /** Targeted individual development plan archetype. */
  developmentPlan?: DtPlayerDevelopmentPlan;
  /** Assigned FC IQ tactical role for match simulation affinity (`++` / `+`). */
  assignedRole?: DtFcIqRole;
  /** Scouting visibility level for external players (0 = unseen fog-of-war, 1 = partial, 2 = full). */
  scoutedLevel?: 0 | 1 | 2;
  /** End-of-season historical snapshots for tracking OVR and performance evolution across years. */
  seasonHistory?: DtPlayerSeasonSnapshot[];
}

export interface DtPlayerSeasonSnapshot {
  seasonYear: number;
  clubId: string;
  clubName: string;
  clubSigla: string;
  ovr: number;
  potential: number;
  pj: number;
  goalsOrPoints: number;
  assistsOrRebounds: number;
  avgRating: number;
  wonLeague?: boolean;
  wonCup?: boolean;
  toty?: boolean;
}

export type DtFcIqRole =
  | 'SWEEPER_KEEPER'
  | 'SHOT_STOPPER'
  | 'BALL_PLAYING_DEF'
  | 'STOPPER'
  | 'WING_BACK'
  | 'HOLDING_MID'
  | 'PLAYMAKER'
  | 'BOX_TO_BOX'
  | 'INSIDE_FORWARD'
  | 'FALSE_NINE'
  | 'POACHER'
  | 'TARGET_FORWARD';

export type DtDevelopmentPlanId =
  | 'BALANCEADO'
  | 'ATAJADOR_MODERNO'
  | 'DEFENSA_CONSTRUCTOR'
  | 'MOTOR_CANCHA'
  | 'ENGANCHE_CREATIVO'
  | 'DELANTERO_LETAL'
  | 'VELOCISTA_BANDA';

export interface DtPlayerDevelopmentPlan {
  id: DtDevelopmentPlanId;
  label: string;
  weeksRemaining: number;
  totalWeeks: number;
  targetRole?: DtFcIqRole;
}

export type DtStartScenarioId = 'STANDARD' | 'CRISIS' | 'CANTERA' | 'FEMENINO';

export type DtStaffRole = 'FISICO' | 'ASISTENTE' | 'KINESIOLOGO' | 'OJEADOR';

export interface DtStaffMember {
  id: string;
  role: DtStaffRole;
  name: string;
  stars: 1 | 2 | 3 | 4 | 5;
  specialty: string;
  upgradeCostClp: number;
}

export type DtBoardObjectiveCategory = 'LIGA' | 'COPA' | 'JUVENTUD' | 'FINANZAS' | 'DISCIPLINA' | 'RIVAL';

export interface DtBoardObjective {
  id: string;
  category: DtBoardObjectiveCategory;
  title: string;
  detail: string;
  importance: 'CRITICO' | 'ALTO' | 'MEDIO';
  currentValue: number;
  targetValue: number;
  progressPct: number; // 0..100
  status: 'EN_CURSO' | 'CUMPLIDO' | 'EN_RIESGO' | 'FALLADO';
}

export interface DtScoutAssignment {
  id: string;
  playerId: string;
  playerName: string;
  clubName: string;
  position: string;
  startedAtISO: string;
  daysRemaining: number;
  totalDays: number;
  targetLevel: 1 | 2;
  completed: boolean;
}

export interface DtScoutInstructions {
  position: string; // 'ALL' or position code
  minAge: number;
  maxAge: number;
  career: string; // 'ALL' or career substring
  facultad: string; // 'ALL' or faculty name
  clubId: string; // 'ALL' | 'FREE_AGENT' | clubId
  onlyFreeAgents?: boolean;
  onlyExpiring?: boolean;
  onlyUfroSelected?: boolean;
  matchPlayStyle?: boolean;
}

export interface DtReserveLeagueRow {
  clubId: string;
  clubName: string;
  sigla: string;
  parentDivision: 1 | 2;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  pts: number;
}

export interface DtReserveMatchRecord {
  id: string;
  dateISO: string;
  roundLabel: string;
  homeClubId: string;
  awayClubId: string;
  homeScore: number;
  awayScore: number;
  userScorerNames?: string[];
}

export interface DtYouthProspect {
  id: string;
  name: string;
  position: string;
  age: number;
  career: string;
  facultad: string;
  ovrMin: number;
  ovrMax: number;
  potMin: number;
  potMax: number;
  trueOvr: number;
  truePotential: number;
  scoutedMonths: number;
  discoveredAtISO: string;
  assignedRole: DtFcIqRole;
  attributes: DtPlayerAttributes;
  /** True when parent club is in 1st or 2nd Division (competes in parallel Filial B 3rd Div). */
  competingInReserve?: boolean;
  /** Reserve league accumulated stats for youth players in 1st/2nd Division clubs. */
  reserveStats?: {
    pj: number;
    goals: number;
    assists: number;
    avgRating: number;
  };
  /** Training progress counter (0..100) toward next +1 OVR bump. */
  trainingProgress?: number;
}

export interface DtKeyMomentOption {
  id: string;
  label: string;
  description: string;
  riskLabel: 'Seguro' | 'Equilibrado' | 'Audaz';
  style: 'ATTACK' | 'CONTROL' | 'DEFEND' | 'SET_PIECE';
}

export interface DtKeyMoment {
  id: string;
  minute: number;
  period: number;
  kind: 'CHANCE_FOR' | 'COUNTER_AGAINST' | 'SET_PIECE' | 'PRESSURE_SWING' | 'PENALTY_CALL';
  title: string;
  description: string;
  options: DtKeyMomentOption[];
}

export interface DtExternalClubCandidate {
  id: string;
  nombre: string;
  sigla: string;
  escudo?: string;
  carrera: string;
  facultad: string;
  disciplineGroup: 'f7-h' | 'f7-m';
  disciplineId: DisciplineId;
  divisionLevel: 1 | 2 | 3;
  strengthOvr: number;
  budget: number;
  primaryColor: string;
  awayColor: string;
  kitPattern: DtKitPattern;
  isCurrentClub: boolean;
}

export interface DtJobApplicationResult {
  accepted: boolean;
  targetClubId: string;
  targetClubName: string;
  targetDisciplineGroup: 'f7-h' | 'f7-m';
  targetDivisionLevel: 1 | 2 | 3;
  approvalChancePct: number;
  message: string;
  appliedAtISO: string;
}

export interface DtSpecialTask {
  playerId: string;
  instruction: string;
  /** Legacy save compatibility alias. */
  task?: string;
}

export type DtWeatherType = 'DESPEJADO' | 'LLUVIA' | 'VIENTO_SUR' | 'CANCHA_RAPIDA';

export type DtTouchlineShout = 'PRESS_HIGH' | 'SLOW_TEMPO' | 'PLAY_WIDE';

export type DtBuildUpStyleId =
  | 'SHORT_PASSING'
  | 'BALANCED'
  | 'COUNTER_VERTICAL'
  | 'DIRECT_LONG'
  | 'WIDE_OVERLOAD';

export type DtDefensiveApproachId =
  | 'HIGH_BLOCK'
  | 'MID_BLOCK'
  | 'LOW_BLOCK'
  | 'COUNTER_PRESS';

export type DtPlayerFocusId =
  | 'EQUILIBRADO'
  | 'OFENSIVO'
  | 'DEFENSIVO'
  | 'APOYO'
  | 'MOVIMIENTO_LIBRE';

export interface DtTacticalPreset {
  id: string;
  name: string;
  formation: string;
  mentality: 'Defensiva' | 'Equilibrada' | 'Ofensiva';
  buildUpStyle?: DtBuildUpStyleId;
  defensiveApproach?: DtDefensiveApproachId;
  specialTasks: DtSpecialTask[];
}

export type DtPlayStyleId =
  | 'TIKI_TAKA'
  | 'POSSESSION_CONTROL'
  | 'GEGENPRESS'
  | 'BALANCED_CONTROL'
  | 'DIRECT_VERTICAL'
  | 'WING_PLAY'
  | 'LOW_BLOCK'
  | 'COUNTER_ATTACK';

export interface DtTactics {
  formation: string;
  mentality: 'Defensiva' | 'Equilibrada' | 'Ofensiva';
  playStyleId?: DtPlayStyleId;
  buildUpStyle?: DtBuildUpStyleId;
  defensiveApproach?: DtDefensiveApproachId;
  /** Per-player tactical focus ('Equilibrado', 'Ofensivo', 'Defensivo', 'Apoyo', 'Movimiento libre'). */
  playerFocusByPlayerId?: Record<string, DtPlayerFocusId>;
  starterIds: string[];
  benchIds: string[];
  specialTasks: DtSpecialTask[];
  captainId?: string;
  penaltyTakerId?: string;
  freeKickTakerId?: string;
  cornerTakerId?: string;
  presets?: DtTacticalPreset[];
  activePresetId?: string;
}

export type DtKitPattern = 'solid' | 'stripes' | 'sash' | 'hoops';

export interface DtClub {
  id: string;
  nombre: string;
  sigla: string;
  escudo?: string;
  carrera: string;
  facultad: string;
  disciplineGroup?: DtDisciplineGroup;
  disciplineId: DisciplineId;
  divisionLevel: 1 | 2 | 3; // 1 for non-F7H
  originalDivisionLevel?: 1 | 2 | 3;
  rivalClubId?: string;
  primaryColor: string;
  awayColor: string;
  kitPattern: DtKitPattern;
  fanClubName: string;
  fanChant: string;
  stadiumName: string;
  budget: number; // CLP
  initialBudget?: number;
  clubValue: number; // CLP
  expectations: ClubExpectations;
  boardSatisfaction: number; // 0..100
  fanSatisfaction: number; // 0..100
  strengthOvr: number;
  /** Optional summary of real 2026 championship finish used to anchor OVR. */
  stage2026Label?: string;
  /** Tracks matches started together for each sorted player pair key (`idA|idB`). */
  pairChemistry?: Record<string, number>;
  tactics: DtTactics;
}

export interface DtChemistryLink {
  playerAId: string;
  playerBId: string;
  playerAName: string;
  playerBName: string;
  matchesTogether: number;
  sameUfro: boolean;
  sameCareer: boolean;
  strength: number;
  label: string;
}

export interface DtLineupChemistrySummary {
  score: number; // 0..100
  ovrBonus: number; // 0..3.0
  passBonus: number; // 0..0.035
  ufroPairsCount: number;
  veteranPairsCount: number;
  topLinks: DtChemistryLink[];
}

export type DtCompetitionType =
  | 'LIGA'
  | 'COPA_FACULTAD'
  | 'PLAYOFFS'
  | 'FINAL_FOUR'
  | 'LIGUILLA'
  | 'INTERFACULTAD'
  | 'AMISTOSO'
  | 'DESPEDIDA';

export type DtBracketRound = 'REPECHAJE' | 'CUARTOS' | 'SEMIFINAL' | 'FINAL';

export type PenaltyDirection = 'LEFT' | 'CENTER' | 'RIGHT';

export interface DtMatchHighlight {
  minute: number;
  period: number;
  teamId: string;
  playerId?: string;
  playerName?: string;
  type: string;
  points?: number;
  text: string;
}

export interface DtPenaltyKickRecord {
  round: number;
  side: 'home' | 'away';
  takerId: string;
  takerName: string;
  takerDorsal: number;
  keeperName?: string;
  aim: PenaltyDirection;
  keeperDive: PenaltyDirection;
  scored: boolean;
  outcome: 'GOAL' | 'SAVED' | 'POST';
}

export interface DtPenaltyShootoutSummary {
  homeScore: number;
  awayScore: number;
  winnerSide: 'home' | 'away';
  kicks: DtPenaltyKickRecord[];
  suddenDeath: boolean;
}

export interface DtTeamBoxScore {
  possessionPct: number;
  shots: number;
  shotsOnTarget: number;
  saves: number;
  passesCompleted: number;
  interceptions: number;
  corners: number;
  yellowCards: number;
  redCards: number;
  /** Expected goals accumulated during the match (Fútbol 7). */
  xg?: number;
  /** Passes moving the ball significantly closer to the opponent's goal. */
  progressivePasses?: number;
  /** Ball recoveries won inside the opponent's half. */
  highRecoveries?: number;
  /** Attacking entries / actions grouped by lane and final-box danger zone. */
  dangerZones?: {
    left: number;
    center: number;
    right: number;
    box: number;
  };
  /** Time/action distribution across defensive, middle, and attacking thirds. */
  fieldThirds?: {
    def: number;
    mid: number;
    att: number;
  };
}

export interface DtMatchBoxScore {
  home: DtTeamBoxScore;
  away: DtTeamBoxScore;
  /** Optional momentum samples (-100 away .. +100 home) across the match. */
  momentumTimeline?: number[];
}

export interface DtMatch {
  id: string;
  seasonYear: number;
  dateISO: string; // YYYY-MM-DD
  time: string;
  competition: DtCompetitionType;
  roundLabel: string;
  divisionLevel?: 1 | 2 | 3;
  bracketRound?: DtBracketRound;
  bracketSlot?: number;
  liguillaGroup?: '1-2' | '2-3';
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeScore: number;
  awayScore: number;
  penaltyShootout?: DtPenaltyShootoutSummary;
  periodScores: Array<{ home: number; away: number }>;
  attendance: number;
  highlights: DtMatchHighlight[];
  mvpPlayerName?: string;
  weather?: DtWeatherType;
  boxScore?: DtMatchBoxScore;
  isUserMatch: boolean;
  isClassic?: boolean;
}

export interface DtStandingsRow {
  clubId: string;
  clubName: string;
  sigla: string;
  divisionLevel: 1 | 2 | 3;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dg: number;
  pts: number;
  form: Array<'G' | 'E' | 'P'>;
}

export type DtSenderRole =
  | 'DIRECTIVA'
  | 'JUGADOR'
  | 'CAPITAN'
  | 'BARRA'
  | 'COORDINACION'
  | 'ARBITROS'
  | 'MEDICO';

export interface DtChatReplyEffects {
  budgetDelta?: number;
  boardDelta?: number;
  fanDelta?: number;
  reputationDelta?: number;
  squadMoraleDelta?: number;
  squadFitnessDelta?: number;
  playerMoraleDelta?: number;
  playerFitnessDelta?: number;
  playerOvrDelta?: number;
  playerInjuredDaysDelta?: number;
  secondaryPlayerId?: string;
  secondaryPlayerMoraleDelta?: number;
  responseText?: string;
  publishNews?: {
    type?: 'NOTICIA' | 'INSTAGRAM' | 'COMENTARIO';
    title: string;
    body: string;
    tag: string;
    statHighlight?: string;
  };
}

export interface DtChatReplyOption {
  id: string;
  label: string;
  tone:
    | 'friendly'
    | 'firm'
    | 'angry'
    | 'keep'
    | 'release'
    | 'accept-offer'
    | 'counter-offer'
    | 'reject-offer'
    | 'exam-allow'
    | 'exam-hybrid'
    | 'exam-demand';
  previewText: string;
  /** Short consequence badge shown on the option button (e.g., "+8 Moral · -$20.000"). */
  effectHint?: string;
  /** Structured gameplay consequences resolved across all 7 sender roles. */
  effects?: DtChatReplyEffects;
}

export interface DtChatMessage {
  id: string;
  sender: 'THEM' | 'DT';
  text: string;
  dateISO: string;
}

export interface DtChatThread {
  id: string;
  senderRole: DtSenderRole;
  senderName: string;
  subject: string;
  relatedPlayerId?: string;
  transferOfferClubId?: string;
  transferOfferFee?: number;
  /** Tracks counter-offer rounds on incoming offers so users can negotiate dynamically. */
  transferOfferRound?: number;
  /** Incoming loan request club ID (when a player requests to go out on loan for minutes). */
  loanRequestClubId?: string;
  loanRequestSeasons?: number;
  unread: boolean;
  resolved: boolean;
  messages: DtChatMessage[];
  replyOptions?: DtChatReplyOption[];
}

export type DtNewsAuthorRole =
  | 'PRENSA'
  | 'INSIDER'
  | 'DEBATE'
  | 'HINCHADA'
  | 'MEME'
  | 'ESTUDIANTE'
  | 'JUGADOR'
  | 'RIVAL'
  | 'DT_RIVAL'
  | 'CLUB'
  | 'DT'
  | 'CANTERA';

export type DtNewsArchetype =
  | 'OFFICIAL'
  | 'MATCH_RESULT'
  | 'MATCH_PREVIEW'
  | 'TRANSFER_RUMOR'
  | 'CONTROVERSY'
  | 'CAMPUS_MEME'
  | 'FAN_CAMPUS'
  | 'PLAYER_VOICE'
  | 'RIVAL_BANTER'
  | 'RIVAL_DT'
  | 'YOUTH_ACADEMY'
  | 'AWARDS'
  | 'MEDIA_DEBATE';

export type DtNewsFeedCategory =
  | 'RUMORES'
  | 'MEMES_HINCHADA'
  | 'JUGADORES_DTS';

export interface DtNewsComment {
  id?: string;
  handle: string;
  text: string;
  likes: number;
  role?: DtNewsAuthorRole;
  likedByDt?: boolean;
  isDtReply?: boolean;
  isFollowUp?: boolean;
  templateId?: string;
}

export interface DtNewsVisualMeta {
  clubSigla?: string;
  clubEscudo?: string;
  clubColor?: string;
  rivalSigla?: string;
  rivalEscudo?: string;
  scoreLabel?: string;
  statHighlight?: string;
  badgeKind?: 'RESULT' | 'STREAK' | 'TRANSFER' | 'CLASSIC' | 'TOTY' | 'POLL' | 'RUMOR';
  metricLabel?: string;
  metricValue?: string;
}

export interface DtNewsPollOption {
  id: string;
  label: string;
  votes: number;
  fanDelta?: number;
  moraleDelta?: number;
  effectHint?: string;
}

export interface DtNewsPoll {
  question: string;
  options: DtNewsPollOption[];
  userVotedOptionId?: string;
}

export type DtNewsSentiment =
  | 'PRAISE'
  | 'PROVOKE'
  | 'CRITIC'
  | 'RUMOR'
  | 'HUMOR'
  | 'SUPPORT'
  | 'NEUTRAL';

export interface DtNewsPost {
  id: string;
  type: 'NOTICIA' | 'INSTAGRAM' | 'COMENTARIO';
  handle: string;
  authorLabel: string;
  title: string;
  body: string;
  dateISO: string;
  likes: number;
  commentsCount: number;
  tag: string;
  visualMeta?: DtNewsVisualMeta;
  poll?: DtNewsPoll;
  comments?: DtNewsComment[];
  likedByDt?: boolean;
  dtReplied?: boolean;
  rivalClubId?: string;
  rivalDtName?: string;
  archetype?: DtNewsArchetype;
  sentiment?: DtNewsSentiment;
  authorRole?: DtNewsAuthorRole;
  feedCategory?: DtNewsFeedCategory;
  relatedPlayerId?: string;
  templateId?: string;
  replyEffectSummary?: string;
}

export interface DtPendingTransfer {
  id: string;
  playerId: string;
  playerName: string;
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  fee: number;
  salary: number;
  role: DtPlayerRole;
  contractYears?: number;
  signingBonus?: number;
  releaseClause?: number;
  sellOnPct?: number;
  playoffsBonus?: number;
  titleBonus?: number;
  isPreContract?: boolean;
  /** Target destination squad on arrival: main squad or youth academy / Filial B. */
  destination?: 'FIRST_TEAM' | 'CANTERA';
  swapPlayerId?: string;
  swapPlayerName?: string;
  joinsOnDateISO: string;
  completed: boolean;
}

export interface DtPerformanceClause {
  id: string;
  playerId: string;
  playerName: string;
  playoffsBonus: number;
  titleBonus: number;
  playoffsPaid: boolean;
  titlePaid: boolean;
  seasonYear: number;
}

export interface DtCalendarEvent {
  id: string;
  dateISO: string;
  endDateISO?: string;
  title: string;
  type:
    | 'MATCH'
    | 'TRANSFER_WINDOW'
    | 'UFRO_SELECTION'
    | 'CUP'
    | 'TOTY_GALA'
    | 'SEASON_END'
    | 'RECESS';
  detail: string;
  matchId?: string;
}

export interface DtTrophy {
  id: string;
  seasonYear: number;
  title: string;
  clubName: string;
  competition: string;
}

export interface DtCoachedPlayerRecord {
  id: string;
  name: string;
  position: string;
  ovr: number;
  dorsal: number;
  clubName: string;
  goalsOrPoints: number;
}

export interface DtManagerProfile {
  name: string;
  gender: ManagerGender;
  career: string;
  facultad: string;
  careerYearsTotal: number;
  currentYearIndex: number; // 1..careerYearsTotal
  postgradoUsed: boolean;
  reputation: number; // 0..100
  seasonsCompleted: number;
  totalWins: number;
  totalDraws: number;
  totalLosses: number;
  titles: DtTrophy[];
  clubsManaged: string[];
  coachedPlayersHistory: DtCoachedPlayerRecord[];
}

export interface DtJobOffer {
  id: string;
  clubId: string;
  clubName: string;
  disciplineGroup?: 'f7-h' | 'f7-m';
  divisionLevel: 1 | 2 | 3;
  budget: number;
  message: string;
  midSeason?: boolean;
  expiresDateISO?: string;
}

export interface DtDivisionMovement {
  clubId: string;
  clubName: string;
  fromDiv: 1 | 2 | 3;
  toDiv: 1 | 2 | 3;
  reason: string;
}

export interface DtTotyEntry {
  slotLabel: string;
  playerId: string;
  playerName: string;
  position: string;
  dorsal: number;
  ovr: number;
  clubId: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  clubColor?: string;
  isUserClub: boolean;
  pj: number;
  goalsOrPoints: number;
  assistsOrRebounds: number;
  cleanSheets?: number;
  avgRating: number;
  /** Team stage or rank context shown during the Gala reveal. */
  teamHighlight?: string;
}

export interface DtSeasonAwards {
  seasonYear: number;
  mvp: DtTotyEntry | null;
  topScorer: DtTotyEntry | null;
  bestDefender: DtTotyEntry | null;
  bestYoungster: DtTotyEntry | null;
  bestManagerName: string;
  bestManagerClub?: string;
  toty: DtTotyEntry[];
  userAwardBonusPoints: number;
}

export type DtFundraiserType = 'COMPLETADA' | 'RIFA' | 'AUSPICIO';

export interface DtFundraiserTracker {
  lastUsedByType: Partial<Record<DtFundraiserType, string>>;
  totalRaised: number;
}

export interface DtMechonCandidate {
  id: string;
  player: DtPlayer;
  scoutNote: string;
  potentialHint: string;
  signed: boolean;
}

export interface DtMechonesTrial {
  seasonYear: number;
  candidates: DtMechonCandidate[];
  maxSignings: number;
  signedCount: number;
}

export interface DtSeasonSummary {
  seasonYear: number;
  clubName: string;
  divisionLevel: 1 | 2 | 3;
  leaguePosition: number;
  copaFacultadWon: boolean;
  playoffsChampion: boolean;
  promoted: boolean;
  relegated: boolean;
  boardVerdict: 'RENOVADO' | 'DESPEDIDO' | 'FIN_CARRERA';
  verdictMessage: string;
  jobOffers: DtJobOffer[];
  divisionMovements?: DtDivisionMovement[];
  championsByDivision?: Array<{ divisionLevel: 1 | 2 | 3; clubId?: string; clubName: string }>;
  awards?: DtSeasonAwards;
}

export interface DtSeasonHistoryEntry {
  seasonYear: number;
  clubId: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  divisionLevel: 1 | 2 | 3;
  leaguePosition: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  reputationAfter: number;
  boardSatisfaction: number;
  fanSatisfaction: number;
  promoted: boolean;
  relegated: boolean;
  boardVerdict: DtSeasonSummary['boardVerdict'];
  titlesWon: string[];
  championsByDivision: Array<{ divisionLevel: 1 | 2 | 3; clubName: string }>;
  mvp: { playerName: string; clubSigla: string; avgRating: number; isUserClub: boolean } | null;
  topScorer: { playerName: string; clubSigla: string; goalsOrPoints: number; isUserClub: boolean } | null;
  userTotyPlayers: Array<{ playerName: string; slotLabel: string; ovr: number }>;
}

export interface DtSettings {
  primaryColor: string;
  awayColor: string;
  kitPattern: DtKitPattern;
  fanClubName: string;
  fanChant: string;
  stadiumName: string;
  periodDurationSeconds: number; // default 30s per half / quarter / set
  soundEnabled: boolean;
  defaultSimSpeed: 1 | 2;
}

export type DtHubTab =
  | 'central'
  | 'notificaciones'
  | 'plantilla'
  | 'tactica'
  | 'traspasos'
  | 'gestion'
  | 'calendario'
  | 'ajustes';

export type DtCareerPhase = 'signing' | 'hub' | 'matchday' | 'farewell';

export type DtSeasonStage =
  | 'SEMESTRE_1'
  | 'VENTANA_TRASPASOS'
  | 'SEMESTRE_2'
  | 'FIN_TEMPORADA';

export interface DtCareerState {
  id: string;
  version?: number;
  createdAt?: string;
  phase: DtCareerPhase;
  activeTab: DtHubTab;
  disciplineGroup: DtDisciplineGroup;
  seasonYear: number; // starts at 2027
  currentDateISO: string; // YYYY-MM-DD
  seasonStage: DtSeasonStage;
  transferWindowStartISO: string;
  transferWindowEndISO: string;
  /** Preseason opening transfer window (start of season until 1 week before Fecha 1). */
  openingTransferWindowStartISO?: string;
  openingTransferWindowEndISO?: string;
  /** One-time migration version for realistic position-based player dorsals. */
  dorsalMigrationVersion?: number;
  manager: DtManagerProfile;
  userClubId: string;
  clubs: DtClub[];
  players: DtPlayer[];
  matches: DtMatch[];
  threads: DtChatThread[];
  newsFeed: DtNewsPost[];
  pendingTransfers: DtPendingTransfer[];
  calendarEvents: DtCalendarEvent[];
  activeMatchId: string | null;
  copaFacultadChampionId?: string | null;
  seasonSummary: DtSeasonSummary | null;
  farewellMatchId: string | null;
  farewellMatchPlayed: boolean;
  savedToLeaderboard: boolean;
  settings: DtSettings;
  fundraisers?: DtFundraiserTracker;
  mechonesTrial?: DtMechonesTrial;
  awardsHistory?: DtSeasonAwards[];
  /** When set to seasonYear, opens the interactive NOT F.C TOTY Gala reveal ceremony. */
  totyGalaPendingYear?: number | null;
  /** Seasons where the TOTY Gala has already been triggered so it runs once per year. */
  totyGalaCompletedYears?: number[];
  /** Calibration version so legacy localStorage saves auto-upgrade to dynamic v4 OVRs & attributes. */
  ovrCalibrationVersion?: number;
  /** Last applied global admin OvrCalibrationConfig revision. */
  ovrConfigRevision?: number;
  /** Active student sponsor deal with objective bonus for the current season. */
  activeSponsor?: DtSponsorDeal | null;
  /** Active performance clauses (playoffs / title bonuses) negotiated with players. */
  performanceClauses?: DtPerformanceClause[];
  /** Seasons in which an advance graduation warning thread has already been sent. */
  graduationWarningSentYears?: number[];
  /** Year-by-year career history snapshots with champions, scorers, TOTY, and DT growth. */
  seasonHistory?: DtSeasonHistoryEntry[];
  /** Lifetime Hall of Fame career records across seasons. */
  careerRecords?: DtCareerRecords;
  /** Cooldowns & tracking for dynamic campus dilemmas, locker-room talks, and press reactions. */
  interactionsMeta?: DtInteractionsMeta;
  /** Weekly squad training load intensity balancing fitness recovery, injury risk, and development. */
  weeklyTrainingLoad?: DtWeeklyTrainingLoad;
  /** Active and historical DT promises made to individual players (minutes/starts). */
  promises?: DtPlayerPromise[];
  /** Interactive Transfer Deadline Day live offers on the final day of the transfer window. */
  deadlineDay?: DtDeadlineDayState | null;
  /** Starting scenario chosen at career creation (Estándar, Crisis, Cantera, Femenino). */
  scenarioId?: DtStartScenarioId;
  /** Consecutive seasons managing the current club (1 on new career or after switching clubs). */
  seasonsAtCurrentClub?: number;
  /** Date ISO when the manager last joined the current club (used for continuity narrative). */
  lastClubChangeDateISO?: string;
  /** Coaching staff (4 roles, ★1–★5). */
  staff?: DtStaffMember[];
  /** Live measurable board objectives updated dynamically throughout the season. */
  boardObjectives?: DtBoardObjective[];
  /** Active/completed external player scouting assignments. */
  scoutingAssignments?: DtScoutAssignment[];
  /** Scout instructions controlling automatic recommendations. */
  scoutInstructions?: DtScoutInstructions;
  /** Player IDs automatically discovered by contracted scouts matching team needs & instructions. */
  autoScoutPlayerIds?: string[];
  /** Players fully scouted (level 2 exact attributes). */
  scoutedPlayerIds?: string[];
  /** Shortlisted external player IDs for quick tracking & alerts. */
  shortlistPlayerIds?: string[];
  /** Continuous monthly youth academy prospects (Cantera de Mechones). */
  youthAcademy?: DtYouthProspect[];
  /** Parallel Filial B (3rd Division) simulated standings for 1st/2nd Division clubs. */
  reserveLeagueRows?: DtReserveLeagueRow[];
  /** Recent simulated Filial B match results. */
  reserveLeagueMatches?: DtReserveMatchRecord[];
  /** Last year-month string ('YYYY-MM') when youth academy generated a report. */
  youthLastReportMonth?: string;
  /** Mid-season incoming job offers from other F7 clubs. */
  midSeasonJobOffers?: DtJobOffer[];
  /** Cooldowns by clubId for DT job applications (YYYY-MM-DD when allowed again). */
  jobApplicationCooldowns?: Record<string, string>;
  /** Last job application outcome shown in Management hub. */
  lastJobApplicationResult?: DtJobApplicationResult | null;
  /** Real sacking risk flag triggered if boardSatisfaction collapses mid-season. */
  isSacked?: boolean;
  sackedReason?: string;
  /** Optional pre-season friendlies count completed this year. */
  preseasonFriendliesPlayed?: number;
  /** Selected pre-season physical intensity plan applied during friendlies. */
  preseasonPlanId?: 'SUAVE' | 'EQUILIBRADO' | 'EXIGENTE';
  /** Whether the user is launching the current match in interactive Key Moments mode. */
  pendingMatchMode?: '2D' | 'KEY_MOMENTS';
}

export type DtWeeklyTrainingLoad = 'REGENERATIVA' | 'EQUILIBRADA' | 'ALTA';

export type DtPromiseType = 'NEXT_MATCH_START' | 'STARTER_STREAK' | 'KEY_MINUTES';

export interface DtPlayerPromise {
  id: string;
  playerId: string;
  playerName: string;
  type: DtPromiseType;
  label: string;
  createdAtISO: string;
  deadlineISO: string;
  targetStarts: number;
  deliveredStarts: number;
  targetAppearances: number;
  deliveredAppearances: number;
  status: 'ACTIVE' | 'KEPT' | 'BROKEN';
  resolvedAtISO?: string;
}

export type DtDeadlineDayDealKind = 'FLASH_BID' | 'FLASH_SWAP' | 'BARGAIN_SIGNING';

export interface DtDeadlineDayDeal {
  id: string;
  kind: DtDeadlineDayDealKind;
  title: string;
  subtitle: string;
  otherClubId: string;
  otherClubName: string;
  otherClubSigla: string;
  otherClubEscudo?: string;
  outgoingPlayerId?: string;
  outgoingPlayerName?: string;
  outgoingPlayerOvr?: number;
  outgoingPlayerPos?: string;
  incomingPlayerId?: string;
  incomingPlayerName?: string;
  incomingPlayerOvr?: number;
  incomingPlayerPos?: string;
  /** Cash impact for user club: positive = user receives CLP, negative = user pays CLP. */
  cashDeltaClp: number;
  resolved: boolean;
  outcome?: 'ACCEPTED' | 'REJECTED';
}

export interface DtDeadlineDayState {
  seasonYear: number;
  dateISO: string;
  deals: DtDeadlineDayDeal[];
  dismissed?: boolean;
}

export interface DtInteractionsMeta {
  lastDilemmaISO?: string;
  recentEventKeys?: string[];
  lastTeamMeetingISO?: string;
  lastRecoverySessionISO?: string;
  lastPlayerTalkByPlayerId?: Record<string, string>;
  preMatchPressMatchIds?: string[];
  rivalHeatByClubId?: Record<string, number>;
  rivalBanterMatchIds?: string[];
  triggeredDeadlineYears?: number[];
  /** Rolling anti-repeat memory buffers for social feed generation. */
  usedNewsTemplateIds?: string[];
  usedReplyTemplateIds?: string[];
  usedCommentTemplateIds?: string[];
}

export type DtSponsorGoalType =
  | 'CLEAN_SHEETS'
  | 'PLAYOFFS'
  | 'MECHON_DEBUTS'
  | 'GOALS_SCORED';

export interface DtSponsorDeal {
  id: string;
  name: string;
  tagline: string;
  goalLabel: string;
  goalType: DtSponsorGoalType;
  targetValue: number;
  progress: number;
  bonusClp: number;
  paid: boolean;
  seasonYear: number;
}

export interface DtCareerScorerRecord {
  playerId: string;
  name: string;
  clubId: string;
  goalsOrPoints: number;
  assistsOrRebounds: number;
  matches: number;
}

export interface DtCareerRecords {
  totalWins: number;
  totalDraws: number;
  totalLosses: number;
  goalsFor: number;
  goalsAgainst: number;
  rivalWins: number;
  rivalDraws: number;
  rivalLosses: number;
  clubAllTimeScorers: Record<string, DtCareerScorerRecord>;
}

export interface DtDisciplineGroupMeta {
  id: DtDisciplineGroup;
  label: string;
  shortLabel: string;
  sportType: SportType;
  disciplineIds: DisciplineId[];
  hasDivisions: boolean;
  startersCount: number;
  maxSquadSize: number;
  maxExternals: number;
  maxUfroSelected: number;
  formations: string[];
  periodsCount: number;
  defaultPeriodSeconds?: number;
  periodLabel: string;
}

export const DT_DISCIPLINE_GROUPS: DtDisciplineGroupMeta[] = [
  {
    id: 'f7-h',
    label: 'Fútbol 7 Varones',
    shortLabel: 'Fútbol 7 (H)',
    sportType: 'futbol7',
    disciplineIds: ['f7-h-1', 'f7-h-2', 'f7-h-3'],
    hasDivisions: true,
    startersCount: 7,
    maxSquadSize: 16,
    maxExternals: 4,
    maxUfroSelected: 4,
    formations: ['1-2-3-1', '1-3-2-1', '1-2-2-2', '1-3-1-2', '1-2-1-2-1', '1-3-3', '1-1-3-1'],
    periodsCount: 2,
    periodLabel: 'Tiempo',
  },
  {
    id: 'f7-m',
    label: 'Fútbol 7 Mujeres',
    shortLabel: 'Fútbol 7 (M)',
    sportType: 'futbol7',
    disciplineIds: ['f7-m'],
    hasDivisions: false,
    startersCount: 7,
    maxSquadSize: 16,
    maxExternals: 4,
    maxUfroSelected: 4,
    formations: ['1-2-3-1', '1-3-2-1', '1-2-2-2', '1-3-1-2', '1-2-1-2-1', '1-3-3', '1-1-3-1'],
    periodsCount: 2,
    periodLabel: 'Tiempo',
  },
  {
    id: 'basquet-h',
    label: 'Básquetbol 5v5 Varones',
    shortLabel: 'Básquetbol 5v5',
    sportType: 'basquetbol',
    disciplineIds: ['basquet-h'],
    hasDivisions: false,
    startersCount: 5,
    maxSquadSize: 12,
    maxExternals: 3,
    maxUfroSelected: 4,
    formations: ['2-1-2 Zona', '1-2-2 Presión', '5-Out Abierto', '1-3-1 Trampa'],
    periodsCount: 4,
    periodLabel: 'Cuarto',
  },
  {
    id: 'basquet-3x3-m',
    label: 'Básquetbol 3x3 Mujeres',
    shortLabel: 'Básquetbol 3x3',
    sportType: 'basquetbol3x3',
    disciplineIds: ['basquet-3x3-m'],
    hasDivisions: false,
    startersCount: 3,
    maxSquadSize: 6,
    maxExternals: 2,
    maxUfroSelected: 2,
    formations: ['Triángulo 1-2', 'Aislamiento 2-1', 'Pick & Roll'],
    periodsCount: 2,
    periodLabel: 'Bloque',
  },
  {
    id: 'voley-m',
    label: 'Voleibol Mujeres',
    shortLabel: 'Voleibol (M)',
    sportType: 'voleibol',
    disciplineIds: ['voley-m'],
    hasDivisions: false,
    startersCount: 6,
    maxSquadSize: 12,
    maxExternals: 3,
    maxUfroSelected: 4,
    formations: ['5-1 Clásico', '4-2 Ofensivo', '6-2 Rotación'],
    periodsCount: 3,
    periodLabel: 'Set',
  },
  {
    id: 'voley-h',
    label: 'Voleibol Varones',
    shortLabel: 'Voleibol (H)',
    sportType: 'voleibol',
    disciplineIds: ['voley-h'],
    hasDivisions: false,
    startersCount: 6,
    maxSquadSize: 12,
    maxExternals: 3,
    maxUfroSelected: 4,
    formations: ['5-1 Clásico', '4-2 Ofensivo', '6-2 Rotación'],
    periodsCount: 3,
    periodLabel: 'Set',
  },
];

/**
 * Active discipline groups visible in NOT F.C setup, club selection, and cross-branch job market.
 * Focused exclusively on Fútbol 7 (1°, 2°, 3° División Varones y Fútbol 7 Mujeres).
 * Legacy groups stay in DT_DISCIPLINE_GROUPS solely for backward compatibility with tests and old saves.
 */
export const VISIBLE_DT_DISCIPLINE_GROUPS: DtDisciplineGroupMeta[] =
  DT_DISCIPLINE_GROUPS.filter((g) => g.id === 'f7-h' || g.id === 'f7-m');

export const DT_DISCIPLINE_GROUP_MAP: Record<DtDisciplineGroup, DtDisciplineGroupMeta> =
  DT_DISCIPLINE_GROUPS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<DtDisciplineGroup, DtDisciplineGroupMeta>
  );
