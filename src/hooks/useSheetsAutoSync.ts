import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { AutoSyncStatusInfo } from '../components/MasterSheetsPanel';
import { canManageFormatAndSheets } from '../domain/rbacEngine';
import {
  hasAnySheetImports,
  type DeletedEntityIds,
  type SheetImportDelta,
} from '../domain/sheetsMergeEngine';
import { getGoogleAccessToken } from '../services/firebaseAuth';
import {
  saveFirestoreDisciplineConfig,
  saveFirestoreMatchesBatch,
  saveFirestorePlayersBatch,
  saveFirestoreSettings,
  saveFirestoreTeamsBatch,
} from '../services/firestoreService';
import type {
  AppUserProfile,
  DisciplineId,
  MasterSheetKey,
  MasterSheetsConfig,
  TournamentState,
} from '../types/tournament';

export interface SheetApplyReport {
  teamsSaved: number;
  playersSaved: number;
  matchesSaved: number;
  playersSkippedByServer: number;
}

function resolveMasterKeyForDiscipline(disciplineId: DisciplineId): MasterSheetKey {
  if (disciplineId.startsWith('f7-h')) return 'futbol_hombres';
  if (disciplineId === 'f7-m') return 'futbol_mujeres';
  if (disciplineId === 'basquet-h') return 'basquet_hombres';
  if (disciplineId === 'basquet-3x3-m') return 'basquet_3x3_mujeres';
  if (disciplineId === 'voley-m') return 'voley_mujeres';
  return 'voley_hombres';
}

interface UseSheetsAutoSyncParams {
  state: TournamentState;
  setState: Dispatch<SetStateAction<TournamentState>>;
  stateRef: MutableRefObject<TournamentState>;
  currentUser: AppUserProfile | null;
  reportCloudError: (context: string, err: unknown, streamKey?: string) => void;
}

export function useSheetsAutoSync({
  state,
  setState,
  stateRef,
  currentUser,
  reportCloudError,
}: UseSheetsAutoSyncParams) {
  const [autoSyncSessionApproved, setAutoSyncSessionApproved] = useState(false);
  const [pendingSyncKeys, setPendingSyncKeys] = useState<MasterSheetKey[]>([]);
  const [deletedTombstones, setDeletedTombstones] = useState<DeletedEntityIds>({
    teamIds: [],
    playerIds: [],
    matchIds: [],
  });
  const [autoSyncState, setAutoSyncState] = useState<AutoSyncStatusInfo>({ status: 'idle' });
  const deletedTombstonesRef = useRef(deletedTombstones);

  useEffect(() => {
    deletedTombstonesRef.current = deletedTombstones;
  }, [deletedTombstones]);

  const queueMasterSyncForDiscipline = useCallback(
    (disciplineId: DisciplineId) => {
      const primaryKey = resolveMasterKeyForDiscipline(disciplineId);
      setPendingSyncKeys((prev) => {
        const next = new Set<MasterSheetKey>(prev);
        next.add(primaryKey);
        if (stateRef.current.masterSheets.consolidado) {
          next.add('consolidado');
        }
        return Array.from(next);
      });
    },
    [stateRef]
  );

  const handleClearDeletedTombstones = useCallback(() => {
    setDeletedTombstones({ teamIds: [], playerIds: [], matchIds: [] });
  }, []);

  const handleApplySheetImports = useCallback(
    async (
      imports: SheetImportDelta,
      onProgress?: (label: string) => void
    ): Promise<SheetApplyReport> => {
      if (!currentUser || !hasAnySheetImports(imports)) {
        return { teamsSaved: 0, playersSaved: 0, matchesSaved: 0, playersSkippedByServer: 0 };
      }

      const allTeams = [
        ...imports.teamsToCreate.map((t) => ({
          ...t,
          createdByUid: t.createdByUid || currentUser.uid,
        })),
        ...imports.teamsToUpdate,
      ];
      const allPlayers = [...imports.playersToCreate, ...imports.playersToUpdate];
      const allMatches = [...imports.matchesToCreate, ...imports.matchesToUpdate];

      let teamsSaved = 0;
      let playersSaved = 0;
      let matchesSaved = 0;
      let playersSkippedByServer = 0;

      try {
        if (allTeams.length > 0) {
          onProgress?.(`Guardando equipos en BD: 0/${allTeams.length}...`);
          const res = await saveFirestoreTeamsBatch(allTeams, (done, total) => {
            onProgress?.(`Guardando equipos en BD: ${done}/${total}...`);
          });
          teamsSaved = res.savedCount;
        }

        if (allPlayers.length > 0) {
          onProgress?.(`Guardando jugadores en BD: 0/${allPlayers.length}...`);
          const res = await saveFirestorePlayersBatch(allPlayers, (done, total) => {
            onProgress?.(`Guardando jugadores en BD: ${done}/${total}...`);
          });
          playersSaved = res.savedCount;
          playersSkippedByServer = res.skippedCount;
        }

        if (allMatches.length > 0) {
          onProgress?.(`Guardando partidos en BD: 0/${allMatches.length}...`);
          const res = await saveFirestoreMatchesBatch(allMatches, (done, total) => {
            onProgress?.(`Guardando partidos en BD: ${done}/${total}...`);
          });
          matchesSaved = res.savedCount;
        }

        if (imports.configsToUpdate.length > 0) {
          onProgress?.(`Actualizando configuración de ${imports.configsToUpdate.length} disciplina(s)...`);
          for (const cfg of imports.configsToUpdate) {
            await saveFirestoreDisciplineConfig(cfg);
          }
        }

        setState((prev) => {
          const teamMap = new Map(prev.teams.map((t) => [t.id, t]));
          allTeams.forEach((t) => teamMap.set(t.id, t));

          const playerMap = new Map(prev.players.map((p) => [p.id, p]));
          allPlayers.forEach((p) => playerMap.set(p.id, p));

          const matchMap = new Map(prev.matches.map((m) => [m.id, m]));
          allMatches.forEach((m) => matchMap.set(m.id, m));

          const nextConfigs = { ...prev.configs };
          imports.configsToUpdate.forEach((cfg) => {
            nextConfigs[cfg.disciplineId] = cfg;
          });

          return {
            ...prev,
            teams: Array.from(teamMap.values()),
            players: Array.from(playerMap.values()),
            matches: Array.from(matchMap.values()),
            configs: nextConfigs,
          };
        });

        return { teamsSaved, playersSaved, matchesSaved, playersSkippedByServer };
      } catch (err) {
        reportCloudError(
          'Error aplicando cambios importados desde Google Sheets a la base de datos',
          err
        );
        throw err;
      }
    },
    [currentUser, reportCloudError, setState]
  );

  useEffect(() => {
    if (
      pendingSyncKeys.length === 0 ||
      !autoSyncSessionApproved ||
      !state.autoSyncSheetsEnabled ||
      !canManageFormatAndSheets(currentUser)
    ) {
      return;
    }

    const token = getGoogleAccessToken();
    if (!token) {
      setAutoSyncState({
        status: 'idle',
        message:
          'Reconecta Google Workspace en Panel → Google Sheets para aplicar los cambios pendientes.',
      });
      return;
    }

    const keysSnapshot = [...pendingSyncKeys];
    const timer = window.setTimeout(async () => {
      try {
        const { MASTER_SHEET_GROUP_MAP, commitSyncBaseline, syncMultipleMasterSheets } =
          await import('../services/googleSheets');
        setAutoSyncState({
          status: 'syncing',
          message: `Fusionando bidireccionalmente: ${keysSnapshot
            .map((k) => MASTER_SHEET_GROUP_MAP[k].shortLabel)
            .join(', ')}...`,
        });
        const { succeeded, failed } = await syncMultipleMasterSheets(
          token,
          stateRef.current,
          keysSnapshot,
          deletedTombstonesRef.current
        );
        if (succeeded.length > 0) {
          for (const summary of succeeded) {
            if (hasAnySheetImports(summary.imports)) {
              await handleApplySheetImports(summary.imports, (label) => {
                setAutoSyncState({
                  status: 'syncing',
                  message: `${summary.masterLabel || 'Master'}: ${label}`,
                });
              });
            }
            commitSyncBaseline(summary.spreadsheetId, summary.pendingBaselineTabs);
          }
          const syncedKeys = new Set(
            succeeded.map((s) => s.masterKey).filter((k): k is MasterSheetKey => Boolean(k))
          );
          setPendingSyncKeys((prev) => prev.filter((k) => !syncedKeys.has(k)));
          handleClearDeletedTombstones();
          const syncedAt = new Date().toISOString();
          const lastId = succeeded[0].spreadsheetId;
          setState((prev) => ({
            ...prev,
            lastSyncedSpreadsheetId: lastId,
            lastSyncedAt: syncedAt,
          }));
          void saveFirestoreSettings({
            temporada: stateRef.current.temporada,
            driveUploadRootFolderId: stateRef.current.driveUploadRootFolderId,
            driveUploadRootFolderName: stateRef.current.driveUploadRootFolderName,
            masterSheets: stateRef.current.masterSheets,
            autoSyncSheetsEnabled: stateRef.current.autoSyncSheetsEnabled,
            lastSyncedSpreadsheetId: lastId,
            lastSyncedAt: syncedAt,
          }).catch(() => undefined);
        }
        if (failed.length > 0) {
          setAutoSyncState({
            status: 'error',
            message: `Error en auto-sync (${failed.map((f) => `${f.label}: ${f.error}`).join(' | ')})`,
          });
        } else if (succeeded.length > 0) {
          setAutoSyncState({
            status: 'synced',
            lastSyncedAt: new Date().toISOString(),
            message: `Auto-sincronizado (${new Date().toLocaleTimeString('es-CL')}): ${succeeded
              .map((s) => `${s.masterLabel || s.spreadsheetId} (${s.totalRowsWritten} filas)`)
              .join(' · ')}`,
          });
        } else {
          setPendingSyncKeys((prev) => prev.filter((k) => !keysSnapshot.includes(k)));
          setAutoSyncState({ status: 'idle' });
        }
      } catch (err: unknown) {
        setAutoSyncState({
          status: 'error',
          message: err instanceof Error ? err.message : 'Error en sincronización automática.',
        });
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    pendingSyncKeys,
    autoSyncSessionApproved,
    state.autoSyncSheetsEnabled,
    currentUser,
    handleApplySheetImports,
    handleClearDeletedTombstones,
    setState,
    stateRef,
  ]);

  const handleSaveMasterSheets = async (
    nextMasterSheets: MasterSheetsConfig,
    nextAutoSyncEnabled?: boolean
  ) => {
    const resolvedAutoSync =
      nextAutoSyncEnabled !== undefined ? nextAutoSyncEnabled : state.autoSyncSheetsEnabled;
    await saveFirestoreSettings({
      temporada: state.temporada,
      driveUploadRootFolderId: state.driveUploadRootFolderId,
      driveUploadRootFolderName: state.driveUploadRootFolderName,
      masterSheets: nextMasterSheets,
      autoSyncSheetsEnabled: resolvedAutoSync,
      lastSyncedSpreadsheetId: state.lastSyncedSpreadsheetId,
      lastSyncedAt: state.lastSyncedAt,
    });
    setState((prev) => ({
      ...prev,
      masterSheets: nextMasterSheets,
      autoSyncSheetsEnabled: resolvedAutoSync,
    }));
  };

  const handleClearPendingSyncKeys = (keys: MasterSheetKey[]) => {
    const cleared = new Set(keys);
    setPendingSyncKeys((prev) => prev.filter((k) => !cleared.has(k)));
  };

  const handleMarkSynced = (spreadsheetId: string) => {
    const syncedAt = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      lastSyncedSpreadsheetId: spreadsheetId,
      lastSyncedAt: syncedAt,
    }));
    void saveFirestoreSettings({
      temporada: state.temporada,
      driveUploadRootFolderId: state.driveUploadRootFolderId,
      driveUploadRootFolderName: state.driveUploadRootFolderName,
      masterSheets: state.masterSheets,
      autoSyncSheetsEnabled: state.autoSyncSheetsEnabled,
      lastSyncedSpreadsheetId: spreadsheetId,
      lastSyncedAt: syncedAt,
    }).catch((err) => reportCloudError('Error guardando ID de Google Sheets', err));
  };

  return {
    autoSyncSessionApproved,
    setAutoSyncSessionApproved,
    pendingSyncKeys,
    deletedTombstones,
    setDeletedTombstones,
    autoSyncState,
    queueMasterSyncForDiscipline,
    handleClearDeletedTombstones,
    handleApplySheetImports,
    handleSaveMasterSheets,
    handleClearPendingSyncKeys,
    handleMarkSynced,
  };
}
