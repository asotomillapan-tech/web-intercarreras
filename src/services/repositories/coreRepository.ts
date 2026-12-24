import type { PublicRealtimeStreamKey } from '../../domain/realtimeSyncEngine';
import type {
  DisciplineFormatConfig,
  DisciplineId,
  HomeBlocksConfig,
  HomeFeaturedConfig,
  MasterSheetsConfig,
  Match,
  OvrCalibrationConfig,
  Team,
  TotyRevealConfig,
  TournamentState,
  VotingSectionsConfig,
} from '../../types/tournament';
import { tursoRequest } from '../tursoApiClient';

export interface CorePublicFetchReport {
  settings?: Partial<TournamentState>;
  configs?: Record<DisciplineId, DisciplineFormatConfig>;
  teams?: Team[];
  matches?: Match[];
  totyPlayerCards?: Record<string, string>;
  settledStreams: PublicRealtimeStreamKey[];
  errors: Array<{ stream: PublicRealtimeStreamKey; error: unknown }>;
}

export async function fetchCorePublicTournamentSnapshot(): Promise<CorePublicFetchReport> {
  try {
    const res = await tursoRequest<{
      settings?: Partial<TournamentState>;
      configs?: Record<DisciplineId, DisciplineFormatConfig>;
      teams?: Team[];
      matches?: Match[];
      totyPlayerCards?: Record<string, string>;
    }>('/core');

    return {
      settings: res.settings ?? {},
      configs: res.configs,
      teams: res.teams ?? [],
      matches: res.matches ?? [],
      totyPlayerCards: res.totyPlayerCards ?? {},
      settledStreams: ['settings', 'configs', 'teams', 'matches'],
      errors: [],
    };
  } catch (error) {
    return {
      settledStreams: [],
      errors: [{ stream: 'teams', error }],
    };
  }
}

export async function saveFirestoreSettings(settings: {
  temporada: string;
  seasonLaunchDateISO?: string | null;
  drive2025FolderId?: string;
  driveUploadRootFolderId?: string;
  driveUploadRootFolderName?: string;
  masterSheets?: MasterSheetsConfig;
  autoSyncSheetsEnabled?: boolean;
  lastSyncedSpreadsheetId?: string;
  lastSyncedAt?: string;
  homeFeatured?: HomeFeaturedConfig;
  homeBlocks?: HomeBlocksConfig;
  votingSections?: VotingSectionsConfig;
  totyVotingDeadline?: string | null;
  totyRevealAt?: string | null;
  totyRevealConfig?: TotyRevealConfig;
  ovrConfig?: OvrCalibrationConfig;
}): Promise<{
  ok: boolean;
  temporada?: string;
  seasonLaunchDateISO?: string | null;
  totyRevealConfig?: TotyRevealConfig;
  homeBlocks?: HomeBlocksConfig;
  ovrConfig?: OvrCalibrationConfig;
}> {
  return tursoRequest<{
    ok: boolean;
    temporada?: string;
    seasonLaunchDateISO?: string | null;
    totyRevealConfig?: TotyRevealConfig;
    homeBlocks?: HomeBlocksConfig;
    ovrConfig?: OvrCalibrationConfig;
  }>('/settings', {
    method: 'PUT',
    requiresAuth: true,
    body: settings,
  });
}

export async function saveFirestoreDisciplineConfig(config: DisciplineFormatConfig): Promise<void> {
  await tursoRequest(`/configs/${encodeURIComponent(config.disciplineId)}`, {
    method: 'PUT',
    requiresAuth: true,
    body: config,
  });
}

export async function ensureAllConfigsInFirestore(
  configs: Record<DisciplineId, DisciplineFormatConfig>
): Promise<void> {
  await tursoRequest('/configs/ensure', {
    method: 'POST',
    requiresAuth: true,
    body: { configs },
  });
}
