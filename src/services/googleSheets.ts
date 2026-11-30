import {
  buildStandardSheetPayloads,
  columnNumberToA1,
  MANAGED_SHEET_TABS,
  mergeTournamentWithSheets,
  type DeletedEntityIds,
  type ManagedSheetTabName,
  type SheetImportDelta,
  type SheetMergeStats,
  type SheetTabRows,
} from '../domain/sheetsMergeEngine';
import type {
  DisciplineId,
  MasterSheetKey,
  MasterSheetsConfig,
  TournamentState,
} from '../types/tournament';

export interface SheetSyncSummary {
  masterKey?: MasterSheetKey;
  masterLabel?: string;
  spreadsheetId: string;
  spreadsheetTitle?: string;
  spreadsheetUrl: string;
  tabsUpdated: string[];
  totalRowsWritten: number;
  syncedAt: string;
  mode: 'bidirectional' | 'pull';
  imports: SheetImportDelta;
  mergeStats: SheetMergeStats;
  pendingBaselineTabs?: SheetTabRows;
  existingTabs?: string[];
  matchedTabTitles?: Partial<Record<TemplateTabName, string>>;
}

export interface MasterSheetInspection {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  existingTabs: string[];
  tabRowCounts?: Partial<Record<TemplateTabName, number>>;
}

export interface MasterSheetGroupMeta {
  key: MasterSheetKey;
  label: string;
  shortLabel: string;
  description: string;
  disciplineIds: DisciplineId[];
}

export const MASTER_SHEET_GROUPS: MasterSheetGroupMeta[] = [
  {
    key: 'futbol_hombres',
    label: 'Master Fútbol 7 Hombres (1ª, 2ª y 3ª Div.)',
    shortLabel: 'Fútbol 7 Hombres',
    description:
      'Planilla maestra oficial de las tres divisiones de Fútbol 7 Varones (1ª, 2ª y 3ª División).',
    disciplineIds: ['f7-h-1', 'f7-h-2', 'f7-h-3'],
  },
  {
    key: 'futbol_mujeres',
    label: 'Master Fútbol 7 Mujeres',
    shortLabel: 'Fútbol 7 Mujeres',
    description: 'Planilla maestra oficial de Fútbol 7 Damas.',
    disciplineIds: ['f7-m'],
  },
  {
    key: 'basquet_hombres',
    label: 'Master Básquetbol Hombres',
    shortLabel: 'Básquetbol Hombres',
    description: 'Planilla maestra oficial de Básquetbol 5x5 Varones.',
    disciplineIds: ['basquet-h'],
  },
  {
    key: 'basquet_3x3_mujeres',
    label: 'Master Básquetbol 3x3 Mujeres',
    shortLabel: 'Básquet 3x3 Mujeres',
    description: 'Planilla maestra oficial de Básquetbol 3x3 Damas.',
    disciplineIds: ['basquet-3x3-m'],
  },
  {
    key: 'voley_mujeres',
    label: 'Master Voleibol Mujeres',
    shortLabel: 'Voleibol Mujeres',
    description: 'Planilla maestra oficial de Voleibol Damas.',
    disciplineIds: ['voley-m'],
  },
  {
    key: 'voley_hombres',
    label: 'Master Voleibol Hombres',
    shortLabel: 'Voleibol Hombres',
    description: 'Planilla maestra oficial de Voleibol Varones.',
    disciplineIds: ['voley-h'],
  },
  {
    key: 'consolidado',
    label: 'Master General Consolidado (Opcional)',
    shortLabel: 'General (Todas)',
    description: 'Respaldo único que reúne las 8 disciplinas del campeonato en un solo libro.',
    disciplineIds: [
      'f7-h-1',
      'f7-h-2',
      'f7-h-3',
      'f7-m',
      'basquet-h',
      'basquet-3x3-m',
      'voley-m',
      'voley-h',
    ],
  },
];

export const MASTER_SHEET_GROUP_MAP: Record<MasterSheetKey, MasterSheetGroupMeta> =
  Object.fromEntries(MASTER_SHEET_GROUPS.map((g) => [g.key, g])) as Record<
    MasterSheetKey,
    MasterSheetGroupMeta
  >;

export const TEMPLATE_TABS = MANAGED_SHEET_TABS;
export type TemplateTabName = ManagedSheetTabName;

// ---------------------------------------------------------------------------
// Per-Spreadsheet 3-Way Sync Baseline Storage (localStorage)
// ---------------------------------------------------------------------------

const BASELINE_STORAGE_PREFIX = 'ufro_sheets_sync_baseline_v1_';

function loadSyncBaseline(spreadsheetId: string): Partial<SheetTabRows> | undefined {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return undefined;
    const raw = window.localStorage.getItem(`${BASELINE_STORAGE_PREFIX}${spreadsheetId}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<SheetTabRows>;
    return parsed && typeof parsed === 'object' ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function saveSyncBaseline(spreadsheetId: string, mergedTabs: SheetTabRows): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      `${BASELINE_STORAGE_PREFIX}${spreadsheetId}`,
      JSON.stringify(mergedTabs)
    );
  } catch {
    // Non-fatal if storage quota is full
  }
}

/**
 * Commits the 3-way sync baseline ONLY after database persistence has succeeded.
 */
export function commitSyncBaseline(spreadsheetId: string, mergedTabs?: SheetTabRows): void {
  if (!spreadsheetId || !mergedTabs) return;
  saveSyncBaseline(extractSpreadsheetId(spreadsheetId), mergedTabs);
}

/**
 * Clears any locally cached 3-way sync baseline so the next pull/sync performs a clean full import.
 */
export function clearSyncBaseline(spreadsheetId: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (!cleanId) return;
    window.localStorage.removeItem(`${BASELINE_STORAGE_PREFIX}${cleanId}`);
  } catch {
    // Non-fatal if storage is unavailable
  }
}

/**
 * Extracts a clean Google Spreadsheet ID whether the user pastes a full URL or a bare ID.
 */
export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,120})/);
  if (urlMatch?.[1]) return urlMatch[1];
  const idMatch = trimmed.match(/^[a-zA-Z0-9_-]{15,120}$/);
  return idMatch ? trimmed : trimmed;
}

export function getMasterKeyForDiscipline(disciplineId: DisciplineId): MasterSheetKey {
  if (disciplineId === 'f7-h-1' || disciplineId === 'f7-h-2' || disciplineId === 'f7-h-3') {
    return 'futbol_hombres';
  }
  if (disciplineId === 'f7-m') return 'futbol_mujeres';
  if (disciplineId === 'basquet-h') return 'basquet_hombres';
  if (disciplineId === 'basquet-3x3-m') return 'basquet_3x3_mujeres';
  if (disciplineId === 'voley-m') return 'voley_mujeres';
  return 'voley_hombres';
}

export function getConfiguredMasterEntries(
  masterSheets: MasterSheetsConfig | undefined
): Array<{ key: MasterSheetKey; meta: MasterSheetGroupMeta; spreadsheetId: string }> {
  if (!masterSheets) return [];
  const entries: Array<{ key: MasterSheetKey; meta: MasterSheetGroupMeta; spreadsheetId: string }> =
    [];
  for (const meta of MASTER_SHEET_GROUPS) {
    const id = extractSpreadsheetId(masterSheets[meta.key] ?? '');
    if (id) {
      entries.push({ key: meta.key, meta, spreadsheetId: id });
    }
  }
  return entries;
}

export function buildTemplateSheetPayloads(
  state: TournamentState,
  disciplineFilter?: DisciplineId[]
): Record<TemplateTabName, string[][]> {
  return buildStandardSheetPayloads(state, disciplineFilter);
}

function normalizeSheetTabKey(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const TAB_FALLBACK_KEYS: Record<TemplateTabName, string[]> = {
  Web_Equipos: ['webequipos', 'equipos', 'clubes'],
  Web_Jugadores: ['webjugadores', 'jugadores', 'planteles', 'nominas', 'nomina', 'padron'],
  Web_Partidos: ['webpartidos', 'partidos', 'fixture'],
  Web_Transferencias: ['webtransferencias', 'transferencias'],
  Web_Formato: ['webformato', 'formato'],
};

function resolveManagedTabTitles(
  existingTitles: string[],
  allowGenericFallback = false
): Partial<Record<TemplateTabName, string>> {
  const exactSet = new Set(existingTitles);
  const byNormalized = new Map<string, string>();
  for (const title of existingTitles) {
    const norm = normalizeSheetTabKey(title);
    if (!byNormalized.has(norm)) byNormalized.set(norm, title);
  }

  const resolved: Partial<Record<TemplateTabName, string>> = {};
  for (const tab of TEMPLATE_TABS) {
    if (exactSet.has(tab)) {
      resolved[tab] = tab;
      continue;
    }
    const primaryKey = normalizeSheetTabKey(tab);
    const fuzzyPrimary = byNormalized.get(primaryKey);
    if (fuzzyPrimary) {
      resolved[tab] = fuzzyPrimary;
      continue;
    }
    if (allowGenericFallback) {
      const fallbacks = TAB_FALLBACK_KEYS[tab] ?? [];
      for (const fb of fallbacks) {
        const hit = byNormalized.get(fb);
        if (hit) {
          resolved[tab] = hit;
          break;
        }
      }
    }
  }
  return resolved;
}

/**
 * Read-only metadata inspection to verify access and display the real title, existing tabs,
 * and current row counts of Web_Equipos / Web_Jugadores before writing.
 */
export async function inspectSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string,
  includeRowCounts = false
): Promise<MasterSheetInspection> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  if (!cleanId) {
    throw new Error('Ingresa un ID o enlace válido de Google Sheets.');
  }
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}?fields=spreadsheetUrl,properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    if (res.status === 403 || res.status === 404) {
      throw new Error(
        `No tienes acceso a la planilla (${res.status}). Verifica que el ID sea correcto y que tu cuenta Google tenga permisos de edición sobre ese archivo.`
      );
    }
    const errText = await res.text();
    throw new Error(`Error consultando Google Sheets (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };

  const existingTabs = (data.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  let tabRowCounts: Partial<Record<TemplateTabName, number>> | undefined;
  if (includeRowCounts) {
    try {
      const { tabRows } = await readManagedTabsFromSpreadsheet(
        accessToken,
        cleanId,
        existingTabs,
        true
      );
      tabRowCounts = {};
      for (const tab of TEMPLATE_TABS) {
        const rows = tabRows[tab];
        if (rows) {
          tabRowCounts[tab] = Math.max(0, rows.length - 1);
        }
      }
    } catch {
      // Non-fatal during inspection
    }
  }

  return {
    spreadsheetId: cleanId,
    title: data.properties?.title || 'Planilla sin título',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${cleanId}/edit`,
    existingTabs,
    tabRowCounts,
  };
}

/**
 * Reads all existing managed Web_* tabs from Google Sheets (columns A:ZZ)
 * matching tab names tolerantly (case/spaces/accents) so manual edits, Sheet-added rows,
 * and extra user columns are NEVER missed or overwritten.
 */
async function readManagedTabsFromSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  existingTitles: string[],
  allowGenericFallback = false
): Promise<{
  tabRows: Partial<SheetTabRows>;
  matchedTabTitles: Partial<Record<TemplateTabName, string>>;
}> {
  const matchedTabTitles = resolveManagedTabTitles(existingTitles, allowGenericFallback);
  const presentTabs = TEMPLATE_TABS.filter((tab) => Boolean(matchedTabTitles[tab]));
  if (presentTabs.length === 0) {
    return { tabRows: {}, matchedTabTitles };
  }

  const params = new URLSearchParams();
  presentTabs.forEach((tab) => {
    const actualTitle = matchedTabTitles[tab]!;
    const escapedTitle = actualTitle.replace(/'/g, "''");
    params.append('ranges', `'${escapedTitle}'!A:ZZ`);
  });
  params.set('valueRenderOption', 'FORMATTED_VALUE');

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error leyendo datos actuales de Google Sheets (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  };

  const tabRows: Partial<SheetTabRows> = {};
  (data.valueRanges ?? []).forEach((vr, index) => {
    const tabName = presentTabs[index];
    if (tabName) {
      tabRows[tabName] = Array.isArray(vr.values)
        ? vr.values.map((row) => row.map((cell) => String(cell ?? '')))
        : [];
    }
  });

  return { tabRows, matchedTabTitles };
}

/**
 * Creates a brand-new Master Google Sheet for a specific discipline group (or consolidated)
 * and immediately writes its managed Web_* tabs.
 */
export async function createMasterGoogleSheetForGroup(
  accessToken: string,
  masterKey: MasterSheetKey,
  state: TournamentState
): Promise<SheetSyncSummary> {
  const meta = MASTER_SHEET_GROUP_MAP[masterKey];
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: `Campeonato Intercarreras UFRO ${state.temporada} — ${meta.label}`,
        locale: 'es_CL',
      },
      sheets: TEMPLATE_TABS.map((title) => ({ properties: { title } })),
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Error al crear Google Sheet (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as { spreadsheetId: string; spreadsheetUrl: string };
  return syncMasterSheet(
    accessToken,
    masterKey,
    created.spreadsheetId,
    state,
    created.spreadsheetUrl
  );
}

export async function createMasterGoogleSheet(
  accessToken: string,
  state: TournamentState
): Promise<SheetSyncSummary> {
  return createMasterGoogleSheetForGroup(accessToken, 'consolidado', state);
}

/**
 * Read-Only Pull from Google Sheets -> Web/Firestore.
 * Reads existing Web_* tabs and computes new/updated entities edited in Google Sheets
 * WITHOUT modifying a single cell in Google Sheets.
 */
export async function pullChangesFromMasterSheet(
  accessToken: string,
  masterKey: MasterSheetKey,
  spreadsheetId: string,
  state: TournamentState,
  options?: { ignoreBaseline?: boolean; forceUpsertAll?: boolean }
): Promise<SheetSyncSummary> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  const metaGroup = MASTER_SHEET_GROUP_MAP[masterKey];
  const info = await inspectSpreadsheetMetadata(accessToken, cleanId);

  const { tabRows: sheetTabs, matchedTabTitles } = await readManagedTabsFromSpreadsheet(
    accessToken,
    cleanId,
    info.existingTabs,
    true
  );
  const shouldIgnoreBaseline = Boolean(options?.ignoreBaseline || options?.forceUpsertAll);
  if (shouldIgnoreBaseline) {
    clearSyncBaseline(cleanId);
  }
  const baselineTabs = shouldIgnoreBaseline ? undefined : loadSyncBaseline(cleanId);

  const merged = mergeTournamentWithSheets({
    webState: state,
    sheetTabs,
    baselineTabs,
    disciplineFilter: metaGroup.disciplineIds,
    ignoreBaseline: shouldIgnoreBaseline,
    forceUpsertAll: options?.forceUpsertAll,
  });

  return {
    masterKey,
    masterLabel: metaGroup.label,
    spreadsheetId: cleanId,
    spreadsheetTitle: info.title,
    spreadsheetUrl: info.spreadsheetUrl,
    tabsUpdated: TEMPLATE_TABS.filter((t) => Boolean(matchedTabTitles[t])),
    totalRowsWritten: 0,
    syncedAt: new Date().toISOString(),
    mode: 'pull',
    imports: merged.imports,
    mergeStats: merged.stats,
    pendingBaselineTabs: merged.mergedTabs,
    existingTabs: info.existingTabs,
    matchedTabTitles,
  };
}

/**
 * Bidirectional Non-Destructive Synchronization for a Master Sheet:
 * 1. Reads current Web_* rows from Google Sheets BEFORE any write.
 * 2. Performs a 3-way field merge preserving all edits made in Google Sheets,
 *    rows added directly in Google Sheets, and any extra custom user columns.
 * 3. Writes the merged table back to Sheets (clearing ONLY trailing excess rows
 *    strictly below the merged row count, never wiping the whole tab).
 * 4. Returns all Sheet-side changes (`imports`) so the app immediately persists them to DB.
 */
export async function syncMasterSheet(
  accessToken: string,
  masterKey: MasterSheetKey,
  spreadsheetId: string,
  state: TournamentState,
  knownUrl?: string,
  deletedIds?: DeletedEntityIds,
  options?: { ignoreBaseline?: boolean }
): Promise<SheetSyncSummary> {
  const meta = MASTER_SHEET_GROUP_MAP[masterKey];
  return syncStateToExistingSpreadsheet(accessToken, spreadsheetId, state, {
    knownUrl,
    masterKey,
    masterLabel: meta.label,
    disciplineFilter: meta.disciplineIds,
    deletedIds,
    ignoreBaseline: options?.ignoreBaseline,
  });
}

export async function syncStateToExistingSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  state: TournamentState,
  options?: {
    knownUrl?: string;
    masterKey?: MasterSheetKey;
    masterLabel?: string;
    disciplineFilter?: DisciplineId[];
    deletedIds?: DeletedEntityIds;
    ignoreBaseline?: boolean;
  }
): Promise<SheetSyncSummary> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}?fields=spreadsheetUrl,properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!metaRes.ok) {
    if (metaRes.status === 403 || metaRes.status === 404) {
      throw new Error(
        `No se pudo acceder a la planilla (${metaRes.status}). Asegúrate de que tu cuenta Google tenga permiso de Editor en el documento ${cleanId}.`
      );
    }
    const errText = await metaRes.text();
    throw new Error(`No se pudo acceder a la planilla (${metaRes.status}): ${errText}`);
  }

  const meta = (await metaRes.json()) as {
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  const existingTitlesList = (meta.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter(Boolean) as string[];
  const existingTitles = new Set(existingTitlesList);

  // 1. Read existing managed tabs BEFORE creating/writing so Sheet edits are never lost
  const { tabRows: currentSheetTabs, matchedTabTitles } = await readManagedTabsFromSpreadsheet(
    accessToken,
    cleanId,
    existingTitlesList,
    false
  );

  // 2. Create only missing managed Web_* tabs; leave all organizer custom tabs untouched
  const missingTabs = TEMPLATE_TABS.filter((tab) => !existingTitles.has(tab));
  if (missingTabs.length > 0) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({ addSheet: { properties: { title } } })),
        }),
      }
    );
    if (!addRes.ok) {
      const errText = await addRes.text();
      throw new Error(`Error al crear pestañas Web_* (${addRes.status}): ${errText}`);
    }
  }

  // 3. Perform 3-way bidirectional non-destructive merge
  const baselineTabs = options?.ignoreBaseline ? undefined : loadSyncBaseline(cleanId);
  const merged = mergeTournamentWithSheets({
    webState: state,
    sheetTabs: currentSheetTabs,
    baselineTabs,
    disciplineFilter: options?.disciplineFilter,
    deletedIds: options?.deletedIds,
    ignoreBaseline: options?.ignoreBaseline,
  });

  // 4. Write merged payloads starting at A1 (preserving extra user columns!)
  const dataEntries = TEMPLATE_TABS.map((tab) => ({
    range: `'${tab}'!A1`,
    values: merged.mergedTabs[tab],
  }));

  const batchRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: dataEntries,
      }),
    }
  );

  if (!batchRes.ok) {
    const errText = await batchRes.text();
    throw new Error(`Error al escribir datos en Google Sheets (${batchRes.status}): ${errText}`);
  }

  // 5. Clear ONLY trailing stale rows strictly below the new merged row count
  // (e.g., after an explicit admin deletion) without ever wiping custom extra columns!
  const trailingClearRanges: string[] = [];
  for (const tab of TEMPLATE_TABS) {
    const prevRows = currentSheetTabs[tab]?.length ?? 0;
    const nextRows = merged.mergedTabs[tab].length;
    if (prevRows > nextRows) {
      const colWidth = Math.max(
        merged.mergedTabs[tab][0]?.length ?? 1,
        currentSheetTabs[tab]?.[0]?.length ?? 1
      );
      const endColLetter = columnNumberToA1(colWidth);
      trailingClearRanges.push(`'${tab}'!A${nextRows + 1}:${endColLetter}${prevRows}`);
    }
  }

  if (trailingClearRanges.length > 0) {
    const clearRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values:batchClear`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ranges: trailingClearRanges,
        }),
      }
    );
    if (!clearRes.ok) {
      const errText = await clearRes.text();
      throw new Error(`Error limpiando filas sobrantes en Google Sheets (${clearRes.status}): ${errText}`);
    }
  }

  const totalRowsWritten = TEMPLATE_TABS.reduce(
    (sum, tab) => sum + merged.mergedTabs[tab].length,
    0
  );

  return {
    masterKey: options?.masterKey,
    masterLabel: options?.masterLabel,
    spreadsheetId: cleanId,
    spreadsheetTitle: meta.properties?.title,
    spreadsheetUrl:
      options?.knownUrl ??
      meta.spreadsheetUrl ??
      `https://docs.google.com/spreadsheets/d/${cleanId}/edit`,
    tabsUpdated: [...TEMPLATE_TABS],
    totalRowsWritten,
    syncedAt: new Date().toISOString(),
    mode: 'bidirectional',
    imports: merged.imports,
    mergeStats: merged.stats,
    pendingBaselineTabs: merged.mergedTabs,
    existingTabs: existingTitlesList,
    matchedTabTitles,
  };
}

/**
 * Syncs all configured Master Spreadsheets (or a specified subset of MasterSheetKeys)
 * using the bidirectional non-destructive merge pipeline.
 */
export async function syncMultipleMasterSheets(
  accessToken: string,
  state: TournamentState,
  onlyKeys?: MasterSheetKey[],
  deletedIds?: DeletedEntityIds
): Promise<{
  succeeded: SheetSyncSummary[];
  failed: Array<{ masterKey: MasterSheetKey; label: string; error: string }>;
}> {
  const configured = getConfiguredMasterEntries(state.masterSheets);
  const targets = onlyKeys
    ? configured.filter((entry) => onlyKeys.includes(entry.key))
    : configured;

  const succeeded: SheetSyncSummary[] = [];
  const failed: Array<{ masterKey: MasterSheetKey; label: string; error: string }> = [];

  const BATCH_SIZE = 3;
  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    const batch = targets.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map((target) =>
        syncMasterSheet(
          accessToken,
          target.key,
          target.spreadsheetId,
          state,
          undefined,
          deletedIds
        )
      )
    );
    results.forEach((res, idx) => {
      const target = batch[idx];
      if (res.status === 'fulfilled') {
        succeeded.push(res.value);
      } else {
        failed.push({
          masterKey: target.key,
          label: target.meta.label,
          error:
            res.reason instanceof Error
              ? res.reason.message
              : 'Error sincronizando planilla.',
        });
      }
    });
  }

  return { succeeded, failed };
}

/**
 * Reads all configured Master Spreadsheets (read-only on Sheets) and prepares full
 * unconditional upserts so every valid team, player, and match is published directly
 * to the shared Turso database for all devices.
 */
export async function exportMultipleMasterSheetsToDb(
  accessToken: string,
  state: TournamentState,
  onlyKeys?: MasterSheetKey[],
  onProgress?: (label: string) => void
): Promise<{
  succeeded: SheetSyncSummary[];
  failed: Array<{ masterKey: MasterSheetKey; label: string; error: string }>;
}> {
  const configured = getConfiguredMasterEntries(state.masterSheets);
  const defaultTargets =
    configured.some((e) => e.key !== 'consolidado')
      ? configured.filter((e) => e.key !== 'consolidado')
      : configured;
  const targets = onlyKeys
    ? configured.filter((entry) => onlyKeys.includes(entry.key))
    : defaultTargets;

  const succeeded: SheetSyncSummary[] = [];
  const failed: Array<{ masterKey: MasterSheetKey; label: string; error: string }> = [];

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    onProgress?.(
      `Leyendo ${target.meta.shortLabel} (${i + 1}/${targets.length}) desde Google Sheets...`
    );
    try {
      const summary = await pullChangesFromMasterSheet(
        accessToken,
        target.key,
        target.spreadsheetId,
        state,
        { ignoreBaseline: true, forceUpsertAll: true }
      );
      succeeded.push(summary);
    } catch (err) {
      failed.push({
        masterKey: target.key,
        label: target.meta.label,
        error: err instanceof Error ? err.message : 'Error leyendo planilla.',
      });
    }
  }

  return { succeeded, failed };
}

/**
 * Exports any template tab directly as a UTF-8 CSV file (Excel/Google Sheets compatible).
 */
export function downloadTemplateCsv(
  tabName: TemplateTabName,
  state: TournamentState,
  masterKey?: MasterSheetKey
): void {
  const disciplineFilter = masterKey ? MASTER_SHEET_GROUP_MAP[masterKey].disciplineIds : undefined;
  const rows = buildTemplateSheetPayloads(state, disciplineFilter)[tabName];
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const str = String(cell ?? '');
          return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
        })
        .join(',')
    )
    .join('\n');

  const suffix = masterKey ? `_${masterKey}` : '';
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `UFRO_Intercarreras_${tabName}${suffix}_${state.temporada}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
