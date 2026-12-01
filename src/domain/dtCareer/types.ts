import type { DisciplineId, SportType } from '../../types/tournament';

export type DtDisciplineGroup =
  | 'f7-h'
  | 'f7-m'
  | 'voley-h'
  | 'voley-m'
  | 'basquet-h'
  | 'basquet-3x3-m';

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
  defaultPeriodSeconds: number;
  periodsCount: number;
  periodLabel: string;
}

export const DT_DISCIPLINE_GROUPS: DtDisciplineGroupMeta[] = [
  {
    id: 'f7-h',
    label: 'Fútbol 7 Varones',
    shortLabel: 'Fútbol 7 Varones',
    sportType: 'futbol7',
    disciplineIds: ['f7-h-1', 'f7-h-2', 'f7-h-3'],
    hasDivisions: true,
    startersCount: 7,
    maxSquadSize: 16,
    maxExternals: 4,
    maxUfroSelected: 4,
    defaultPeriodSeconds: 60,
    periodsCount: 2,
    periodLabel: 'Tiempo',
  },
  {
    id: 'f7-m',
    label: 'Fútbol 7 Damas',
    shortLabel: 'Fútbol 7 Damas',
    sportType: 'futbol7',
    disciplineIds: ['f7-m'],
    hasDivisions: false,
    startersCount: 7,
    maxSquadSize: 16,
    maxExternals: 4,
    maxUfroSelected: 4,
    defaultPeriodSeconds: 60,
    periodsCount: 2,
    periodLabel: 'Tiempo',
  },
  {
    id: 'voley-h',
    label: 'Voleibol Varones',
    shortLabel: 'Voleibol Varones',
    sportType: 'voleibol',
    disciplineIds: ['voley-h'],
    hasDivisions: false,
    startersCount: 6,
    maxSquadSize: 14,
    maxExternals: 4,
    maxUfroSelected: 4,
    defaultPeriodSeconds: 60,
    periodsCount: 3,
    periodLabel: 'Set',
  },
  {
    id: 'voley-m',
    label: 'Voleibol Damas',
    shortLabel: 'Voleibol Damas',
    sportType: 'voleibol',
    disciplineIds: ['voley-m'],
    hasDivisions: false,
    startersCount: 6,
    maxSquadSize: 14,
    maxExternals: 4,
    maxUfroSelected: 4,
    defaultPeriodSeconds: 60,
    periodsCount: 3,
    periodLabel: 'Set',
  },
  {
    id: 'basquet-h',
    label: 'Básquetbol Varones',
    shortLabel: 'Básquetbol Varones',
    sportType: 'basquetbol',
    disciplineIds: ['basquet-h'],
    hasDivisions: false,
    startersCount: 5,
    maxSquadSize: 14,
    maxExternals: 4,
    maxUfroSelected: 4,
    defaultPeriodSeconds: 30,
    periodsCount: 4,
    periodLabel: 'Cuarto',
  },
  {
    id: 'basquet-3x3-m',
    label: 'Básquetbol 3x3 Damas',
    shortLabel: 'Básquet 3x3 Damas',
    sportType: 'basquetbol3x3',
    disciplineIds: ['basquet-3x3-m'],
    hasDivisions: false,
    startersCount: 3,
    maxSquadSize: 5,
    maxExternals: 4,
    maxUfroSelected: 4,
    defaultPeriodSeconds: 30,
    periodsCount: 2,
    periodLabel: 'Tiempo',
  },
];

export const DT_DISCIPLINE_GROUP_MAP: Record<DtDisciplineGroup, DtDisciplineGroupMeta> =
  Object.fromEntries(DT_DISCIPLINE_GROUPS.map((g) => [g.id, g])) as Record<
    DtDisciplineGroup,
    DtDisciplineGroupMeta
  >;

export type ExpectationLevel = 0 | 1 | 2 | 3 | 4;

export const EXPECTATION_LABELS: Record<ExpectationLevel, string> = {
  0: 'Nada exigente',
  1: 'Algo exigente',
  2: 'Medio exigente',
  3: 'Exigente',
  4: 'Muy Exigente',
};

export interface ClubExpectations {
  sporting: ExpectationLevel;
  fans: ExpectationLevel;
  financial: ExpectationLevel;
}

export type ManagerGender = 'Masculino' | 'Femenino' | 'Otro';

export interface DtTrophy {
  id: string;
  seasonYear: number;
  title: string;
  clubName: string;
  competition: string;
}

export interface DtCoachedPlayerSnapshot {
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
  currentYearIndex: number;
  postgradoUsed: boolean;
  reputation: number;
  seasonsCompleted: number;
  totalWins: number;
  totalDraws: number;
  totalLosses: number;
  titles: DtTrophy[];
  clubsManaged: string[];
  coachedPlayersHistory: DtCoachedPlayerSnapshot[];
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
  weeksRemaining: number;
  totalWeeks: number;
  targetPosition?: string;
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

export interface DtPlayer {
  id: string;
  teamId: string; // club id or 'FREE_AGENT'
  dorsal: number;
  position: string;
  name: string;
  age: number;
  yearsToGraduate: number;
  career: string;
  facultad: string;
  isExternal: boolean;
  isSeleccionadoUfro: boolean;
  ovr: number;
  potential: number;
  role: DtPlayerRole;
  morale: number; // 0-100
  fitness: number; // 0-100
  contractYearsLeft: number;
  marketValue: number; // CLP
  salary: number; // CLP per semester
  releaseClause?: number;
  transferListed: boolean;
  wantToLeave: boolean;
  ufroCallupConflict?: boolean;
  onUfroDutyUntil?: string;
  injuredDaysRemaining: number;
  training: DtPlayerTraining;
  stats: DtPlayerSeasonStats;
}

export interface DtSpecialTask {
  playerId: string;
  task: string;
}

export interface DtTactics {
  formation: string;
  starterIds: string[];
  benchIds: string[];
  mentality: 'Defensiva' | 'Equilibrada' | 'Ofensiva';
  specialTasks: DtSpecialTask[];
}

export type DtKitPattern = 'solid' | 'stripes' | 'sash' | 'hoops';

export interface DtClub {
  id: string;
  nombre: string;
  sigla: string;
  escudo?: string;
  disciplineId: DisciplineId;
  divisionLevel: 1 | 2 | 3;
  carrera: string;
  facultad: string;
  budget: number;
  initialBudget: number;
  clubValue: number;
  expectations: ClubExpectations;
  primaryColor: string;
  awayColor: string;
  kitPattern: DtKitPattern;
  rivalClubId?: string;
  stadiumName?: string;
  fanChant?: string;
  fanClubName: string;
  boardSatisfaction: number; // 0-100
  fanSatisfaction: number; // 0-100
  strengthOvr: number;
  tactics: DtTactics;
}

export type DtCompetitionType =
  | 'LIGA'
  | 'COPA_FACULTAD'
  | 'PLAYOFFS'
  | 'LIGUILLA'
  | 'INTERFACULTAD'
  | 'FINAL_FOUR'
  | 'DESPEDIDA';

export type PenaltyDirection = 'LEFT' | 'CENTER' | 'RIGHT';

export interface DtPenaltyKickRecord {
  round: number; // 1-based (1..5 regular, 6+ sudden death)
  side: 'home' | 'away';
  takerId: string;
  takerName: string;
  takerDorsal: number;
  keeperName: string;
  aim: PenaltyDirection;
  keeperDive: PenaltyDirection;
  outcome: 'GOAL' | 'SAVED' | 'POST';
  scored: boolean;
}

export interface DtPenaltyShootoutSummary {
  homeScore: number;
  awayScore: number;
  winnerSide: 'home' | 'away';
  kicks: DtPenaltyKickRecord[];
  suddenDeath: boolean;
}

export interface DtMatchHighlight {
  minute: number;
  period: number;
  teamId: string;
  playerId?: string;
  playerName: string;
  type:
    | 'SCORE'
    | 'ASSIST'
    | 'SAVE'
    | 'BLOCK'
    | 'TRIPLE'
    | 'ACE'
    | 'CARD'
    | 'INJURY'
    | 'SUB'
    | 'PENALTY';
  points: number;
  text: string;
}

export interface DtMatch {
  id: string;
  seasonYear: number;
  dateISO: string;
  time: string;
  competition: DtCompetitionType;
  roundLabel: string;
  divisionLevel?: 1 | 2 | 3;
  bracketRound?: 'REPECHAJE' | 'CUARTOS' | 'SEMIFINAL' | 'FINAL';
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
  | 'BARRA'
  | 'COORDINACION'
  | 'ARBITROS'
  | 'MEDICO'
  | 'CAPITAN'
  | 'JUGADOR';

export interface DtReplyOption {
  id: string;
  label: string;
  tone:
    | 'friendly'
    | 'firm'
    | 'angry'
    | 'release'
    | 'keep'
    | 'accept-offer'
    | 'counter-offer'
    | 'reject-offer'
    | 'exam-allow'
    | 'exam-demand'
    | 'exam-hybrid';
  previewText: string;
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
  unread: boolean;
  resolved: boolean;
  messages: DtChatMessage[];
  replyOptions?: DtReplyOption[];
}

export interface DtNewsComment {
  handle: string;
  text: string;
  likes: number;
}

export interface DtNewsVisualMeta {
  clubSigla?: string;
  clubEscudo?: string;
  clubColor?: string;
  rivalSigla?: string;
  rivalEscudo?: string;
  scoreLabel?: string;
  statHighlight?: string;
}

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
  comments?: DtNewsComment[];
  visualMeta?: DtNewsVisualMeta;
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
  joinsOnDateISO: string;
  completed: boolean;
}

export interface DtCalendarEvent {
  id: string;
  dateISO: string;
  title: string;
  type: 'MATCH' | 'TRANSFER_WINDOW' | 'UFRO_SELECTION' | 'CUP' | 'SEASON_END';
  detail: string;
  matchId?: string;
}

export interface DtJobOffer {
  id: string;
  clubId: string;
  clubName: string;
  divisionLevel: 1 | 2 | 3;
  budget: number;
  message: string;
}

export interface DtSettings {
  primaryColor: string;
  awayColor: string;
  kitPattern: DtKitPattern;
  fanClubName: string;
  fanChant: string;
  stadiumName: string;
  periodDurationSeconds: number;
  soundEnabled: boolean;
  defaultSimSpeed: 1 | 2;
}

export type DtFundraiserType = 'COMPLETADA' | 'RIFA' | 'AUSPICIO';

export interface DtFundraiserState {
  lastUsedByType: Partial<Record<DtFundraiserType, string>>;
  totalRaised: number;
}

export interface DtMechonCandidate {
  id: string;
  player: DtPlayer;
  potentialHint: string;
  scoutNote: string;
  signed?: boolean;
}

export interface DtMechonesTrial {
  seasonYear: number;
  candidates: DtMechonCandidate[];
  signedCount: number;
  maxSignings: number;
}

export interface DtTotyEntry {
  slotLabel: string;
  playerId: string;
  playerName: string;
  position: string;
  clubId: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  ovr: number;
  goalsOrPoints: number;
  assistsOrRebounds: number;
  avgRating: number;
  isUserClub: boolean;
}

export interface DtSeasonAwards {
  seasonYear: number;
  mvp: DtTotyEntry | null;
  topScorer: DtTotyEntry | null;
  bestDefender: DtTotyEntry | null;
  bestYoungster: DtTotyEntry | null;
  bestManagerName: string;
  bestManagerClub: string;
  toty: DtTotyEntry[];
  userAwardBonusPoints: number;
}

export type DtPhase =
  | 'setup'
  | 'team-select'
  | 'signing'
  | 'hub'
  | 'matchday'
  | 'farewell';

export type DtHubTab =
  | 'central'
  | 'notificaciones'
  | 'plantilla'
  | 'tactica'
  | 'traspasos'
  | 'gestion'
  | 'calendario'
  | 'ajustes';

export interface DtDivisionMovement {
  clubId: string;
  clubName: string;
  fromDiv: 1 | 2 | 3;
  toDiv: 1 | 2 | 3;
  reason: string;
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
  championsByDivision?: Array<{ divisionLevel: 1 | 2 | 3; clubName: string }>;
  awards?: DtSeasonAwards;
}

export interface DtCareerState {
  id: string;
  version: number;
  phase: DtPhase;
  activeTab: DtHubTab;
  disciplineGroup: DtDisciplineGroup;
  seasonYear: number;
  currentDateISO: string;
  transferWindowStartISO: string;
  transferWindowEndISO: string;
  manager: DtManagerProfile;
  userClubId: string;
  clubs: DtClub[];
  players: DtPlayer[];
  matches: DtMatch[];
  threads: DtChatThread[];
  newsFeed: DtNewsPost[];
  pendingTransfers: DtPendingTransfer[];
  calendarEvents: DtCalendarEvent[];
  settings: DtSettings;
  activeMatchId: string | null;
  seasonStage: 'SEMESTRE_1' | 'VENTANA_TRASPASOS' | 'SEMESTRE_2' | 'FIN_TEMPORADA';
  copaFacultadChampionId?: string;
  seasonSummary?: DtSeasonSummary | null;
  farewellMatchId?: string | null;
  farewellMatchPlayed?: boolean;
  savedToLeaderboard?: boolean;
  fundraisers?: DtFundraiserState;
  mechonesTrial?: DtMechonesTrial;
  awardsHistory?: DtSeasonAwards[];
}

export interface SquadLimitValidation {
  valid: boolean;
  reason?: string;
  squadCount: number;
  maxSquadSize: number;
  externalsCount: number;
  maxExternals: number;
  ufroSelectedCount: number;
  maxUfroSelected: number;
}
