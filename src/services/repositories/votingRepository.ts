import { sanitizeTotySelections, type TotyBallotBatchItem } from '../../domain/totyBatchQueue';
import type { TotyRevealDisciplineLineup } from '../../domain/totyRevealEngine';
import type {
  ChampionshipMvpVoteRecord,
  DisciplineId,
  DisciplineTotyConfig,
  LeyendasLeaderboardEntry,
  MvpVoteRecord,
  Player,
  PositionAwardVoteRecord,
  TotyBallotRecord,
  TotyRevealConfig,
} from '../../types/tournament';
import { tursoRequest } from '../tursoApiClient';

export async function fetchVotingSecondaryForDiscipline(
  disciplineId: DisciplineId
): Promise<{
  awardNominees?: Partial<Record<DisciplineId, string[]>>;
  mvpVotes?: MvpVoteRecord[];
  championshipMvpVotes?: ChampionshipMvpVoteRecord[];
  positionAwardVotes?: PositionAwardVoteRecord[];
  nominatedPlayers: Player[];
}> {
  const res = await tursoRequest<{
    awardNominees?: Partial<Record<DisciplineId, string[]>>;
    mvpVotes?: MvpVoteRecord[];
    championshipMvpVotes?: ChampionshipMvpVoteRecord[];
    positionAwardVotes?: PositionAwardVoteRecord[];
    nominatedPlayers?: Player[];
  }>(`/voting/${encodeURIComponent(disciplineId)}`);

  return {
    awardNominees: res.awardNominees,
    mvpVotes: res.mvpVotes,
    championshipMvpVotes: res.championshipMvpVotes,
    positionAwardVotes: res.positionAwardVotes,
    nominatedPlayers: res.nominatedPlayers ?? [],
  };
}

export async function saveFirestoreMvpVote(params: {
  matchId: string;
  disciplineId: DisciplineId;
  playerId: string;
  playerName: string;
  teamId: string;
  voterUid: string;
  voterName?: string;
}): Promise<void> {
  await tursoRequest('/votes/mvp', {
    method: 'POST',
    requiresAuth: true,
    body: params,
  });
}

export async function saveFirestoreAwardNominees(
  disciplineId: DisciplineId,
  temporada: string,
  mvpNomineeIds: string[]
): Promise<void> {
  await tursoRequest(`/award-nominees/${encodeURIComponent(disciplineId)}`, {
    method: 'PUT',
    requiresAuth: true,
    body: { temporada, mvpNomineeIds },
  });
}

export async function saveFirestoreChampionshipMvpVote(
  vote: ChampionshipMvpVoteRecord
): Promise<void> {
  await tursoRequest('/votes/championship-mvp', {
    method: 'POST',
    requiresAuth: true,
    body: vote,
  });
}

export async function saveFirestorePositionAwardVote(
  vote: PositionAwardVoteRecord
): Promise<void> {
  await tursoRequest('/votes/position-award', {
    method: 'POST',
    requiresAuth: true,
    body: vote,
  });
}

export async function fetchPublicTotyConfigAndOwnBallot(
  disciplineId: DisciplineId,
  _voterUid?: string | null
): Promise<{
  config: DisciplineTotyConfig | null;
  ownBallot: TotyBallotRecord | null;
  totyVotingDeadline: string | null;
  totyRevealAt: string | null;
}> {
  const res = await tursoRequest<{
    config: DisciplineTotyConfig | null;
    ownBallot: TotyBallotRecord | null;
    totyVotingDeadline?: string | null;
    totyRevealAt?: string | null;
  }>(`/toty/public/${encodeURIComponent(disciplineId)}`);
  return {
    config: res.config ?? null,
    ownBallot: res.ownBallot ?? null,
    totyVotingDeadline: res.totyVotingDeadline ?? null,
    totyRevealAt: res.totyRevealAt ?? null,
  };
}

export async function fetchAllFirestoreTotyData(): Promise<{
  ballots: TotyBallotRecord[];
  configs: Partial<Record<DisciplineId, DisciplineTotyConfig>>;
  playerCards: Record<string, string>;
}> {
  const res = await tursoRequest<{
    ballots: TotyBallotRecord[];
    configs: Partial<Record<DisciplineId, DisciplineTotyConfig>>;
    playerCards?: Record<string, string>;
  }>('/toty/admin-all', { requiresAuth: true });
  return {
    ballots: res.ballots ?? [],
    configs: res.configs ?? {},
    playerCards: res.playerCards ?? {},
  };
}

export async function fetchTotyPlayerCards(): Promise<Record<string, string>> {
  const res = await tursoRequest<{ cards?: Record<string, string> }>('/toty/player-cards');
  return res.cards ?? {};
}

export async function fetchPublicTotyRevealData(): Promise<{
  isPublic: boolean;
  revealConfig: TotyRevealConfig;
  playerCards: Record<string, string>;
  lineups: Partial<Record<DisciplineId, TotyRevealDisciplineLineup>>;
}> {
  const res = await tursoRequest<{
    isPublic?: boolean;
    revealConfig: TotyRevealConfig;
    playerCards?: Record<string, string>;
    lineups?: Partial<Record<DisciplineId, TotyRevealDisciplineLineup>>;
  }>('/toty/reveal-public');
  return {
    isPublic: Boolean(res.isPublic),
    revealConfig: res.revealConfig,
    playerCards: res.playerCards ?? {},
    lineups: res.lineups ?? {},
  };
}

export async function uploadTotyPlayerCard(
  playerId: string,
  imageDataUrl: string
): Promise<string> {
  const res = await tursoRequest<{ ok: boolean; playerId: string; imageUrl: string }>(
    `/toty/player-card/${encodeURIComponent(playerId)}`,
    {
      method: 'PUT',
      requiresAuth: true,
      body: { imageDataUrl },
    }
  );
  return res.imageUrl;
}

export async function deleteTotyPlayerCard(playerId: string): Promise<void> {
  await tursoRequest(`/toty/player-card/${encodeURIComponent(playerId)}`, {
    method: 'DELETE',
    requiresAuth: true,
  });
}

export async function saveFirestoreTotyBallotsBatch(
  items: TotyBallotBatchItem[]
): Promise<number> {
  const validItems = items
    .map((item) => ({
      ballot: {
        ...item.ballot,
        selections: sanitizeTotySelections(item.ballot.selections),
      },
      isUpdate: item.isUpdate,
    }))
    .filter((entry) => Object.keys(entry.ballot.selections).length > 0);

  if (validItems.length === 0) return 0;

  const res = await tursoRequest<{ committed: number }>('/toty/ballots/batch', {
    method: 'POST',
    requiresAuth: true,
    body: { items: validItems },
  });
  return res.committed ?? validItems.length;
}

export async function saveFirestoreTotyConfig(config: DisciplineTotyConfig): Promise<void> {
  await tursoRequest(`/toty/config/${encodeURIComponent(config.disciplineId)}`, {
    method: 'PUT',
    requiresAuth: true,
    body: { config },
  });
}

export async function deleteFirestoreTotyConfig(disciplineId: DisciplineId): Promise<void> {
  await tursoRequest(`/toty/config/${encodeURIComponent(disciplineId)}`, {
    method: 'DELETE',
    requiresAuth: true,
  });
}

export async function migrateTotyBallotsFromFirestoreToTurso(): Promise<{
  migratedBallots: number;
  migratedConfigs: number;
  ballots: TotyBallotRecord[];
  configs: Partial<Record<DisciplineId, DisciplineTotyConfig>>;
}> {
  const res = await tursoRequest<{
    migratedBallots: number;
    migratedConfigs: number;
    ballots: TotyBallotRecord[];
    configs: Partial<Record<DisciplineId, DisciplineTotyConfig>>;
  }>('/toty/migrate-from-firestore', {
    method: 'POST',
    requiresAuth: true,
  });
  return {
    migratedBallots: res.migratedBallots ?? 0,
    migratedConfigs: res.migratedConfigs ?? 0,
    ballots: res.ballots ?? [],
    configs: res.configs ?? {},
  };
}

export async function importAdminTotyBallotsToTurso(payload: {
  ballots: TotyBallotRecord[];
  configs: Partial<Record<DisciplineId, DisciplineTotyConfig>>;
}): Promise<{
  importedBallots: number;
  importedConfigs: number;
  ballots: TotyBallotRecord[];
  configs: Partial<Record<DisciplineId, DisciplineTotyConfig>>;
}> {
  const res = await tursoRequest<{
    importedBallots: number;
    importedConfigs: number;
    ballots: TotyBallotRecord[];
    configs: Partial<Record<DisciplineId, DisciplineTotyConfig>>;
  }>('/toty/import-admin', {
    method: 'POST',
    requiresAuth: true,
    body: payload,
  });
  return {
    importedBallots: res.importedBallots ?? 0,
    importedConfigs: res.importedConfigs ?? 0,
    ballots: res.ballots ?? [],
    configs: res.configs ?? {},
  };
}

export interface WeeklyLeaderboardResponse<T> {
  entries: T[];
  weekKey?: string;
  weekLabel?: string;
  dateRangeLabel?: string;
  resetsAtISO?: string;
  msRemaining?: number;
  previousPodiums?: Array<{
    weekKey: string;
    label: string;
    entries: Array<{
      rank: 1 | 2 | 3;
      id: string;
      uid: string;
      name: string;
      clubName: string;
      subtitle: string;
      score: number;
      careerIndex: number;
      indexTier: 'Leyenda UFRO' | 'Élite' | 'Referente' | 'Consolidado' | 'Promesa';
      titlesCount: number;
      weekKey: string;
    }>;
  }>;
  weeklyChampionUids?: string[];
  previousPodiumEntries?: T[];
}

export async function fetchWeeklyLeyendasBounded(
  maxDocs: number = 50,
  options?: { weekKey?: string; scope?: 'week' | 'all' }
): Promise<LeyendasLeaderboardEntry[]> {
  const qs = new URLSearchParams({ limit: String(maxDocs) });
  if (options?.scope === 'all') {
    qs.set('scope', 'all');
  } else if (options?.weekKey) {
    qs.set('weekKey', options.weekKey);
  }
  const res = await tursoRequest<WeeklyLeaderboardResponse<LeyendasLeaderboardEntry>>(
    `/leyendas?${qs.toString()}`
  );
  return res.entries ?? [];
}

export async function saveFirestoreLeyendasEntry(
  entry: LeyendasLeaderboardEntry
): Promise<void> {
  await tursoRequest('/leyendas', {
    method: 'POST',
    requiresAuth: true,
    body: { entry },
  });
}

export interface DtCareerLeaderboardRecord {
  id: string;
  uid: string;
  managerName: string;
  gender: string;
  career: string;
  disciplineKey: string;
  disciplineLabel: string;
  clubName: string;
  clubSigla: string;
  clubEscudo?: string;
  seasonsCompleted: number;
  titlesCount: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  reputation: number;
  score: number;
  weekKey: string;
  createdAt: string;
  careerIndex?: number;
  indexTier?: 'Leyenda UFRO' | 'Élite' | 'Referente' | 'Consolidado' | 'Promesa';
  scoreBreakdown?: Array<{
    key: string;
    label: string;
    valueLabel: string;
    points: number;
    weightPct: number;
    category: 'titles' | 'performance' | 'awards' | 'progression' | 'milestones';
  }>;
  summaryText?: string;
  boardSatisfaction?: number;
  awardsBonusPoints?: number;
  awardsCount?: number;
  titles?: Array<{
    id: string;
    name: string;
    year: number;
    clubName: string;
    divisionLevel?: number;
  }>;
  clubsManaged?: string[];
  awardsWon?: Array<{
    seasonYear: number;
    label: string;
    recipient: string;
  }>;
  goalsFor?: number;
  goalsAgainst?: number;
  scenarioId?: string;
  seasonHistory?: Array<{
    seasonYear: number;
    clubName: string;
    clubSigla: string;
    divisionLevel: number;
    leaguePosition: number;
    wins: number;
    draws: number;
    losses: number;
    titlesWon: string[];
    promoted?: boolean;
    relegated?: boolean;
  }>;
}

export async function fetchWeeklyDtCareerLeaderboardBundle(
  weekKey?: string,
  maxDocs: number = 50,
  scope?: 'week' | 'all'
): Promise<WeeklyLeaderboardResponse<DtCareerLeaderboardRecord>> {
  const qs = new URLSearchParams({ limit: String(maxDocs) });
  if (scope === 'all') {
    qs.set('scope', 'all');
  } else if (weekKey) {
    qs.set('weekKey', weekKey);
  }
  const res = await tursoRequest<WeeklyLeaderboardResponse<DtCareerLeaderboardRecord>>(
    `/dt-career/leaderboard?${qs.toString()}`
  );
  return {
    ...res,
    entries: res.entries ?? [],
    previousPodiums: res.previousPodiums ?? [],
    previousPodiumEntries: res.previousPodiumEntries ?? [],
    weeklyChampionUids: res.weeklyChampionUids ?? [],
  };
}

export async function fetchWeeklyDtCareerLeaderboard(
  weekKey?: string,
  maxDocs: number = 50,
  scope?: 'week' | 'all'
): Promise<DtCareerLeaderboardRecord[]> {
  const res = await fetchWeeklyDtCareerLeaderboardBundle(weekKey, maxDocs, scope);
  return res.entries ?? [];
}

export async function saveDtCareerLeaderboardEntry(
  entry: DtCareerLeaderboardRecord
): Promise<void> {
  await tursoRequest('/dt-career/leaderboard', {
    method: 'POST',
    requiresAuth: true,
    body: { entry },
  });
}

export interface DtCareerAwardsSummary {
  totyWinnerIds: string[];
  totyRunnerUpIds: string[];
  totyVoteCounts: Record<string, number>;
  championshipMvpCounts: Record<string, number>;
  positionAwardCounts: Record<string, number>;
  matchMvpCounts: Record<string, number>;
  customTotyCardPlayerIds: string[];
  /** Exact current age in years derived server-side from registered fechaNacimiento (without exposing DOB PII). */
  playerAgesById: Record<string, number>;
  /** Official TOTY 2026 winning slot positionKey per winning playerId (e.g. 'arquero', 'defensa', 'armador'). */
  totyWinnerPositionsByPlayerId: Record<string, string>;
  /** Primary community-voted positionKey from TOTY ballots & Position Awards for non-winning voted players. */
  totyVotedPositionsByPlayerId: Record<string, string>;
}

export async function fetchDtCareerValuationContext(): Promise<{
  players: Player[];
  awardsSummary: DtCareerAwardsSummary;
}> {
  const res = await tursoRequest<{
    players?: Player[];
    awardsSummary?: Partial<DtCareerAwardsSummary>;
  }>('/dt-career/valuation-context');
  return {
    players: res.players ?? [],
    awardsSummary: {
      totyWinnerIds: res.awardsSummary?.totyWinnerIds ?? [],
      totyRunnerUpIds: res.awardsSummary?.totyRunnerUpIds ?? [],
      totyVoteCounts: res.awardsSummary?.totyVoteCounts ?? {},
      championshipMvpCounts: res.awardsSummary?.championshipMvpCounts ?? {},
      positionAwardCounts: res.awardsSummary?.positionAwardCounts ?? {},
      matchMvpCounts: res.awardsSummary?.matchMvpCounts ?? {},
      customTotyCardPlayerIds: res.awardsSummary?.customTotyCardPlayerIds ?? [],
      playerAgesById: res.awardsSummary?.playerAgesById ?? {},
      totyWinnerPositionsByPlayerId: res.awardsSummary?.totyWinnerPositionsByPlayerId ?? {},
      totyVotedPositionsByPlayerId: res.awardsSummary?.totyVotedPositionsByPlayerId ?? {},
    },
  };
}

