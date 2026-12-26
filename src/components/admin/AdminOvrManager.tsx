import { useEffect, useMemo, useRef, useState } from 'react';
import { EditableNumberInput } from '../shared/EditableNumberInput';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  buildDisciplineUniverse,
  type DtValuationAwardsContext,
  type DtValuationAwardsSummary,
} from '../../domain/dtCareer/clubValuation';
import {
  computeAutoBalancedOvrConfig,
  computeOvrDistributionSummary,
  DEFAULT_OVR_CALIBRATION_CONFIG,
  normalizeOvrCalibrationConfig,
  OVR_BALANCE_PRESETS,
  type OvrBalancePresetId,
} from '../../domain/dtCareer/ovrCalibrationConfig';
import type { DtDisciplineGroup } from '../../domain/dtCareer/types';
import { fetchDtCareerValuationContext } from '../../services/repositories/votingRepository';
import type {
  OvrCalibrationConfig,
  OvrDivisionBounds,
  OvrWeightsConfig,
  Player,
  TournamentState,
} from '../../types/tournament';

interface AdminOvrManagerProps {
  state: TournamentState;
  onSaveOvrConfig: (config: OvrCalibrationConfig) => Promise<OvrCalibrationConfig>;
}

type DivKey = 'div1' | 'div2' | 'div3';
type SortMode = 'ovr-desc' | 'ovr-asc' | 'pot-desc' | 'name-asc';

const DIVISION_META: ReadonlyArray<{ key: DivKey; label: string; hint: string }> = [
  { key: 'div1', label: '1ª División / F7 Mujeres', hint: 'Máxima categoría y división única femenina' },
  { key: 'div2', label: '2ª División', hint: 'Fútbol 7 Varones Segunda' },
  { key: 'div3', label: '3ª División', hint: 'Fútbol 7 Varones Tercera' },
];

const WEIGHT_META: ReadonlyArray<{ key: keyof OvrWeightsConfig; label: string; hint: string }> = [
  { key: 'goalsWeight', label: 'Goles y estadísticas', hint: 'Impacto de goles, asistencias y defensa' },
  { key: 'stageWeight', label: 'Fase 2026 del equipo', hint: 'Peso de llegar a playoffs, semis o final' },
  { key: 'totyVotesWeight', label: 'Votos TOTY y premios', hint: 'Peso de nominaciones, MVPs y ganadores TOTY' },
  { key: 'ufroSelectionWeight', label: 'Selección UFRO', hint: 'Impulso por representar a la selección' },
  { key: 'squadSpread', label: 'Dispersión del plantel', hint: 'Diferencia interna entre titulares y reservas' },
];

const BOUND_FIELDS: ReadonlyArray<{ key: keyof OvrDivisionBounds; label: string }> = [
  { key: 'minFloor', label: 'Mín. base' },
  { key: 'nonTotyMax', label: 'Máx. regular' },
  { key: 'ufroMin', label: 'UFRO mín.' },
  { key: 'ufroMax', label: 'UFRO máx.' },
  { key: 'totyMin', label: 'TOTY mín.' },
  { key: 'totyMax', label: 'TOTY máx.' },
];

const DISCIPLINE_OPTIONS: ReadonlyArray<{ id: DtDisciplineGroup; label: string }> = [
  { id: 'f7-h', label: 'Fútbol 7 Varones' },
  { id: 'f7-m', label: 'Fútbol 7 Mujeres' },
];

const PAGE_SIZE = 50;

function configFingerprint(cfg: OvrCalibrationConfig): string {
  const sortedOverrides = Object.keys(cfg.manualOverrides)
    .sort()
    .map((k) => {
      const o = cfg.manualOverrides[k];
      return `${k}:${o.ovr}:${o.potential ?? ''}:${o.age ?? ''}`;
    })
    .join('|');
  return JSON.stringify({
    d: cfg.divisions,
    w: cfg.weights,
    o: sortedOverrides,
  });
}

export function AdminOvrManager({ state, onSaveOvrConfig }: AdminOvrManagerProps) {
  const persistedConfig = useMemo(
    () => normalizeOvrCalibrationConfig(state.ovrConfig),
    [state.ovrConfig]
  );

  const [draft, setDraft] = useState<OvrCalibrationConfig>(persistedConfig);
  const draftRef = useRef<OvrCalibrationConfig>(persistedConfig);
  const [valuationPlayers, setValuationPlayers] = useState<Player[] | null>(null);
  const [awardsSummary, setAwardsSummary] = useState<DtValuationAwardsSummary | null>(null);
  const [loadingContext, setLoadingContext] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [disciplineGroup, setDisciplineGroup] = useState<DtDisciplineGroup>('f7-h');
  const [divFilter, setDivFilter] = useState<'all' | '1' | '2' | '3'>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyManual, setOnlyManual] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('ovr-desc');
  const [clearOverridesOnAuto, setClearOverridesOnAuto] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [bulkScope, setBulkScope] = useState<'filtered' | 'team' | 'div' | 'all'>('filtered');
  const [showClubTable, setShowClubTable] = useState(true);
  const [clubSortMode, setClubSortMode] = useState<'final-desc' | 'delta-desc' | 'name-asc'>('final-desc');

  draftRef.current = draft;

  const updateDraft = (updater: (prev: OvrCalibrationConfig) => OvrCalibrationConfig) => {
    const next = updater(draftRef.current);
    draftRef.current = next;
    setDraft(next);
  };

  // Sync draft when server-saved config changes externally
  useEffect(() => {
    draftRef.current = persistedConfig;
    setDraft(persistedConfig);
  }, [persistedConfig]);

  // Fetch authoritative players + TOTY/MVP summary so previews match live NOT F.C exactly
  useEffect(() => {
    let active = true;
    setLoadingContext(true);
    fetchDtCareerValuationContext()
      .then((res) => {
        if (!active) return;
        setValuationPlayers(res.players);
        setAwardsSummary(res.awardsSummary);
      })
      .catch(() => {
        if (!active) return;
        setValuationPlayers(null);
        setAwardsSummary(null);
      })
      .finally(() => {
        if (active) setLoadingContext(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const effectivePlayers = useMemo(() => {
    if (!valuationPlayers || valuationPlayers.length === 0) return state.players;
    const byId = new Map<string, Player>();
    for (const p of valuationPlayers) byId.set(p.id, p);
    for (const p of state.players) {
      const existing = byId.get(p.id);
      byId.set(
        p.id,
        existing
          ? {
              ...existing,
              ...p,
              fechaNacimiento: p.fechaNacimiento || existing.fechaNacimiento,
              esSeleccionadoUfro: Boolean(existing.esSeleccionadoUfro || p.esSeleccionadoUfro),
            }
          : p
      );
    }
    return Array.from(byId.values());
  }, [valuationPlayers, state.players]);

  const baseAwardsContext = useMemo<DtValuationAwardsContext>(
    () => ({
      totyBallots: state.totyBallots,
      totyConfigs: state.totyConfigs,
      mvpVotes: state.mvpVotes,
      championshipMvpVotes: state.championshipMvpVotes,
      positionAwardVotes: state.positionAwardVotes,
      totyPlayerCards: state.totyPlayerCards,
      awardsSummary: awardsSummary ?? undefined,
    }),
    [
      state.totyBallots,
      state.totyConfigs,
      state.mvpVotes,
      state.championshipMvpVotes,
      state.positionAwardVotes,
      state.totyPlayerCards,
      awardsSummary,
    ]
  );

  // Compute automatic (no manual overrides) and final (with manual overrides) universes
  const autoUniverse = useMemo(
    () =>
      buildDisciplineUniverse(
        disciplineGroup,
        state.teams,
        effectivePlayers,
        state.matches,
        {
          ...baseAwardsContext,
          ovrConfig: { ...draft, manualOverrides: {} },
        }
      ),
    [disciplineGroup, state.teams, effectivePlayers, state.matches, baseAwardsContext, draft]
  );

  const finalUniverse = useMemo(
    () =>
      buildDisciplineUniverse(
        disciplineGroup,
        state.teams,
        effectivePlayers,
        state.matches,
        {
          ...baseAwardsContext,
          ovrConfig: draft,
        }
      ),
    [disciplineGroup, state.teams, effectivePlayers, state.matches, baseAwardsContext, draft]
  );

  const autoPlayerById = useMemo(
    () => new Map(autoUniverse.players.map((p) => [p.id, p])),
    [autoUniverse.players]
  );

  const clubById = useMemo(
    () => new Map(finalUniverse.clubs.map((c) => [c.id, c])),
    [finalUniverse.clubs]
  );

  const realDisciplinePlayers = useMemo(
    () =>
      finalUniverse.players.filter(
        (p) =>
          p.teamId !== 'FREE_AGENT' &&
          !p.id.startsWith('dt-syn-') &&
          !p.id.startsWith('dt-fa-')
      ),
    [finalUniverse.players]
  );

  const distribution = useMemo(
    () => computeOvrDistributionSummary(realDisciplinePlayers.map((p) => p.ovr)),
    [realDisciplinePlayers]
  );

  const rawPlayerById = useMemo(
    () => new Map(effectivePlayers.map((p) => [p.id, p])),
    [effectivePlayers]
  );

  const filteredClubs = useMemo(() => {
    const list =
      disciplineGroup === 'f7-m' || divFilter === 'all'
        ? finalUniverse.clubs
        : finalUniverse.clubs.filter((c) => String(c.divisionLevel) === divFilter);
    return [...list].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [finalUniverse.clubs, disciplineGroup, divFilter]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = realDisciplinePlayers.filter((p) => {
      const club = clubById.get(p.teamId);
      if (disciplineGroup === 'f7-h' && divFilter !== 'all' && String(club?.divisionLevel ?? 1) !== divFilter) {
        return false;
      }
      if (teamFilter !== 'all' && p.teamId !== teamFilter) return false;
      const isManual = Boolean(draft.manualOverrides[p.id]);
      if (onlyManual && !isManual) return false;
      if (q) {
        const hay = `${p.name} ${club?.nombre ?? ''} ${club?.sigla ?? ''} ${p.career}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortMode === 'ovr-asc') return a.ovr - b.ovr || a.name.localeCompare(b.name, 'es');
      if (sortMode === 'pot-desc') return b.potential - a.potential || b.ovr - a.ovr;
      if (sortMode === 'name-asc') return a.name.localeCompare(b.name, 'es');
      return b.ovr - a.ovr || b.potential - a.potential || a.name.localeCompare(b.name, 'es');
    });
    return list;
  }, [
    realDisciplinePlayers,
    clubById,
    disciplineGroup,
    divFilter,
    teamFilter,
    onlyManual,
    searchQuery,
    sortMode,
    draft.manualOverrides,
  ]);

  const isDirty = useMemo(
    () => configFingerprint(draft) !== configFingerprint(persistedConfig),
    [draft, persistedConfig]
  );

  const manualOverrideCount = Object.keys(draft.manualOverrides).length;

  const clubComparisonRows = useMemo(() => {
    const map = new Map<
      string,
      {
        clubId: string;
        nombre: string;
        sigla: string;
        divisionLevel: number;
        count: number;
        autoSum: number;
        finalSum: number;
        min: number;
        max: number;
        manualCount: number;
      }
    >();
    for (const p of realDisciplinePlayers) {
      const club = clubById.get(p.teamId);
      if (!club) continue;
      if (disciplineGroup === 'f7-h' && divFilter !== 'all' && String(club.divisionLevel) !== divFilter) {
        continue;
      }
      const autoOvr = autoPlayerById.get(p.id)?.ovr ?? p.ovr;
      const existing = map.get(club.id) ?? {
        clubId: club.id,
        nombre: club.nombre,
        sigla: club.sigla,
        divisionLevel: club.divisionLevel,
        count: 0,
        autoSum: 0,
        finalSum: 0,
        min: p.ovr,
        max: p.ovr,
        manualCount: 0,
      };
      existing.count += 1;
      existing.autoSum += autoOvr;
      existing.finalSum += p.ovr;
      existing.min = Math.min(existing.min, p.ovr);
      existing.max = Math.max(existing.max, p.ovr);
      if (draft.manualOverrides[p.id]) existing.manualCount += 1;
      map.set(club.id, existing);
    }
    const rows = Array.from(map.values()).map((r) => {
      const autoAvg = r.count > 0 ? Math.round((r.autoSum / r.count) * 10) / 10 : 0;
      const finalAvg = r.count > 0 ? Math.round((r.finalSum / r.count) * 10) / 10 : 0;
      const delta = Math.round((finalAvg - autoAvg) * 10) / 10;
      return { ...r, autoAvg, finalAvg, delta };
    });
    rows.sort((a, b) => {
      if (clubSortMode === 'delta-desc') return Math.abs(b.delta) - Math.abs(a.delta) || b.finalAvg - a.finalAvg;
      if (clubSortMode === 'name-asc') return a.nombre.localeCompare(b.nombre, 'es');
      return b.finalAvg - a.finalAvg || a.nombre.localeCompare(b.nombre, 'es');
    });
    return rows;
  }, [realDisciplinePlayers, clubById, disciplineGroup, divFilter, autoPlayerById, draft.manualOverrides, clubSortMode]);

  const bulkTargetPlayers = useMemo(() => {
    if (bulkScope === 'filtered') return filteredRows;
    if (bulkScope === 'team' && teamFilter !== 'all') {
      return realDisciplinePlayers.filter((p) => p.teamId === teamFilter);
    }
    if (bulkScope === 'div' && disciplineGroup === 'f7-h' && divFilter !== 'all') {
      return realDisciplinePlayers.filter((p) => String(clubById.get(p.teamId)?.divisionLevel ?? 1) === divFilter);
    }
    return realDisciplinePlayers;
  }, [bulkScope, filteredRows, teamFilter, divFilter, disciplineGroup, realDisciplinePlayers, clubById]);

  const updateDivBound = (divKey: DivKey, field: keyof OvrDivisionBounds, rawVal: string) => {
    const parsed = Number(rawVal);
    if (!rawVal.trim() || !Number.isFinite(parsed)) return;
    updateDraft((prev) =>
      normalizeOvrCalibrationConfig({
        ...prev,
        divisions: {
          ...prev.divisions,
          [divKey]: {
            ...prev.divisions[divKey],
            [field]: Math.round(parsed),
          },
        },
      })
    );
    setBanner(null);
  };

  const updateWeight = (field: keyof OvrWeightsConfig, value: number) => {
    setDraft((prev) => ({
      ...prev,
      weights: {
        ...prev.weights,
        [field]: Math.round(value * 100) / 100,
      },
    }));
    setBanner(null);
  };

  const handleApplyPreset = (presetId: OvrBalancePresetId) => {
    const next = computeAutoBalancedOvrConfig(draft, {
      presetId,
      clearManualOverrides: clearOverridesOnAuto,
    });
    setDraft(next);
    const presetLabel = OVR_BALANCE_PRESETS.find((p) => p.id === presetId)?.label ?? presetId;
    setBanner({
      kind: 'ok',
      text: `Perfil "${presetLabel}" aplicado en vista previa. Pulsa "Guardar OVR" para publicarlo en el juego.`,
    });
  };

  const handleAutoBalanceAdaptive = () => {
    const observedOvrs = autoUniverse.players
      .filter((p) => p.teamId !== 'FREE_AGENT' && !p.id.startsWith('dt-syn-'))
      .map((p) => p.ovr);
    const next = computeAutoBalancedOvrConfig(draft, {
      clearManualOverrides: clearOverridesOnAuto,
      observedOvrs,
    });
    setDraft(next);
    setBanner({
      kind: 'ok',
      text: clearOverridesOnAuto
        ? 'Equilibrio automático aplicado y ajustes manuales limpiados en vista previa. Guarda para confirmar.'
        : 'Equilibrio automático aplicado sobre la distribución actual. Guarda para confirmar.',
    });
  };

  const handleSetManualOvr = (playerId: string, nextOvr: number) => {
    const clampedOvr = Math.max(40, Math.min(99, Math.round(nextOvr)));
    updateDraft((prev) => {
      const existing = prev.manualOverrides[playerId];
      return {
        ...prev,
        manualOverrides: {
          ...prev.manualOverrides,
          [playerId]: {
            ovr: clampedOvr,
            ...(existing?.potential !== undefined
              ? { potential: Math.max(clampedOvr, existing.potential) }
              : {}),
            ...(existing?.age !== undefined ? { age: existing.age } : {}),
          },
        },
      };
    });
    setBanner(null);
  };

  const handleSetManualPotential = (playerId: string, rawVal: string, currentOvr: number) => {
    const trimmed = rawVal.trim();
    updateDraft((prev) => {
      const existing = prev.manualOverrides[playerId];
      if (!trimmed) {
        if (!existing) return prev;
        return {
          ...prev,
          manualOverrides: {
            ...prev.manualOverrides,
            [playerId]: {
              ovr: existing.ovr,
              ...(existing.age !== undefined ? { age: existing.age } : {}),
            },
          },
        };
      }
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) return prev;
      const pot = Math.max(currentOvr, Math.min(99, Math.round(parsed)));
      return {
        ...prev,
        manualOverrides: {
          ...prev.manualOverrides,
          [playerId]: {
            ovr: existing?.ovr ?? currentOvr,
            potential: pot,
            ...(existing?.age !== undefined ? { age: existing.age } : {}),
          },
        },
      };
    });
    setBanner(null);
  };

  const handleSetManualAge = (playerId: string, rawVal: string, currentOvr: number) => {
    const trimmed = rawVal.trim();
    updateDraft((prev) => {
      const existing = prev.manualOverrides[playerId];
      if (!trimmed) {
        if (!existing) return prev;
        const nextEntry = {
          ovr: existing.ovr,
          ...(existing.potential !== undefined ? { potential: existing.potential } : {}),
        };
        return {
          ...prev,
          manualOverrides: {
            ...prev.manualOverrides,
            [playerId]: nextEntry,
          },
        };
      }
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) return prev;
      const clampedAge = Math.max(15, Math.min(45, Math.round(parsed)));
      return {
        ...prev,
        manualOverrides: {
          ...prev.manualOverrides,
          [playerId]: {
            ovr: existing?.ovr ?? currentOvr,
            ...(existing?.potential !== undefined ? { potential: existing.potential } : {}),
            age: clampedAge,
          },
        },
      };
    });
    setBanner(null);
  };

  const handleResetPlayer = (playerId: string) => {
    updateDraft((prev) => {
      if (!prev.manualOverrides[playerId]) return prev;
      const nextOverrides = { ...prev.manualOverrides };
      delete nextOverrides[playerId];
      return { ...prev, manualOverrides: nextOverrides };
    });
    setBanner(null);
  };

  const handleBulkAdjustOvr = (delta: number) => {
    if (bulkTargetPlayers.length === 0 || delta === 0) return;
    updateDraft((prev) => {
      const nextOverrides = { ...prev.manualOverrides };
      for (const p of bulkTargetPlayers) {
        const existing = nextOverrides[p.id];
        const baseOvr = existing?.ovr ?? p.ovr;
        const clampedOvr = Math.max(40, Math.min(99, Math.round(baseOvr + delta)));
        nextOverrides[p.id] = {
          ovr: clampedOvr,
          ...(existing?.potential !== undefined
            ? { potential: Math.max(clampedOvr, existing.potential) }
            : {}),
          ...(existing?.age !== undefined ? { age: existing.age } : {}),
        };
      }
      return { ...prev, manualOverrides: nextOverrides };
    });
    setBanner({
      kind: 'ok',
      text: `Ajuste masivo de ${delta > 0 ? `+${delta}` : delta} OVR aplicado a ${bulkTargetPlayers.length} jugador(es) en vista previa. Pulsa "Guardar OVR*" para confirmar.`,
    });
  };

  const handleBulkResetScope = () => {
    if (bulkTargetPlayers.length === 0) return;
    let removed = 0;
    updateDraft((prev) => {
      const nextOverrides = { ...prev.manualOverrides };
      for (const p of bulkTargetPlayers) {
        if (nextOverrides[p.id]) {
          delete nextOverrides[p.id];
          removed += 1;
        }
      }
      return { ...prev, manualOverrides: nextOverrides };
    });
    setBanner({
      kind: 'ok',
      text:
        removed > 0
          ? `Se revirtieron ${removed} ajuste(s) manual(es) en el grupo seleccionado. Guarda para aplicar.`
          : 'No había ajustes manuales en el grupo seleccionado.',
    });
  };

  const handleClearAllOverrides = () => {
    updateDraft((prev) => ({ ...prev, manualOverrides: {} }));
    setBanner({
      kind: 'ok',
      text: 'Todos los ajustes manuales fueron revertidos en vista previa. Guarda para aplicar.',
    });
  };

  const handleResetDefaults = () => {
    updateDraft((prev) => ({
      ...DEFAULT_OVR_CALIBRATION_CONFIG,
      revision: prev.revision,
      manualOverrides: {},
    }));
    setBanner({
      kind: 'ok',
      text: 'Valores por defecto restaurados en vista previa. Guarda para aplicar.',
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setBanner(null);
    try {
      const saved = await onSaveOvrConfig(draftRef.current);
      draftRef.current = saved;
      setDraft(saved);
      setBanner({
        kind: 'ok',
        text: `Configuración OVR guardada (rev. ${saved.revision}). Las carreras nuevas y guardadas se recalibrarán automáticamente.`,
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar la configuración OVR.',
      });
    } finally {
      setSaving(false);
    }
  };

  const maxBucketCount = Math.max(1, ...distribution.buckets.map((b) => b.count));

  return (
    <div className="space-y-6">
      {/* Header & Save Actions */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Balance y Edición de OVR</h2>
          <p className="text-xs text-zinc-400 mt-0.5 max-w-2xl">
            Equilibra automáticamente las valoraciones por división o ajusta manualmente el OVR y
            potencial de cualquier jugador. Los cambios se aplican a nuevas partidas y carreras
            guardadas.
          </p>
          <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
            Revisión activa: {persistedConfig.revision}
            {persistedConfig.updatedAt
              ? ` · Actualizado ${new Date(persistedConfig.updatedAt).toLocaleString('es-CL')}`
              : ''}
            {loadingContext ? ' · Cargando datos de votos y edades…' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={() => {
                setDraft(persistedConfig);
                setBanner(null);
              }}
              className="px-3.5 py-2 rounded-full border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-xs text-zinc-200 cursor-pointer transition-colors"
            >
              Descartar
            </button>
          )}
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-xs text-zinc-200 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Valores por defecto</span>
          </button>
          <button
            type="button"
            disabled={saving || !isDirty}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#050507] hover:bg-[#c8ceff] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Guardando…' : isDirty ? 'Guardar OVR*' : 'OVR guardado'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs ${
            banner.kind === 'ok'
              ? 'border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/[0.08] text-rose-200'
          }`}
        >
          {banner.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Discipline Switcher & Live Distribution Summary */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c10] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-full bg-[#101016] border border-white/[0.08] p-1">
            {DISCIPLINE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setDisciplineGroup(opt.id);
                  setDivFilter('all');
                  setTeamFilter('all');
                  setVisibleLimit(PAGE_SIZE);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                  disciplineGroup === opt.id
                    ? 'bg-white text-[#050507]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-zinc-400 tabular-nums">
            Vista previa en vivo · {distribution.count} jugadores reales
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Mínimo', value: String(distribution.min) },
            { label: 'Máximo', value: String(distribution.max) },
            { label: 'Brecha', value: `${distribution.spread} pts` },
            { label: 'Promedio', value: String(distribution.mean) },
            { label: 'Mediana', value: String(distribution.median) },
            { label: 'Manuales', value: String(manualOverrideCount) },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-white/[0.06] bg-[#101016] px-3 py-2.5"
            >
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">{stat.label}</p>
              <p className="text-lg font-semibold text-white tabular-nums mt-0.5">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Distribution Bar Chart */}
        <div className="grid grid-cols-6 gap-2 pt-1">
          {distribution.buckets.map((bucket) => {
            const barHeightPct = Math.max(4, Math.round((bucket.count / maxBucketCount) * 100));
            return (
              <div key={bucket.label} className="flex flex-col items-center gap-1.5">
                <span className="text-[10px] text-zinc-400 tabular-nums">{bucket.count}</span>
                <div className="w-full h-14 flex items-end rounded-lg bg-white/[0.03] px-1 pt-1">
                  <div
                    className="w-full rounded-t-md bg-gradient-to-t from-[#707ef9]/70 to-[#c8ceff] transition-all duration-300"
                    style={{ height: `${bucket.count === 0 ? 0 : barHeightPct}%` }}
                  />
                </div>
                <span className="text-[10px] text-zinc-500 tabular-nums">{bucket.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Auto-Balance & Factor Weights */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c10] p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#a5b0ff]" />
            <h3 className="text-sm font-semibold text-white">Equilibrio Automático</h3>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={clearOverridesOnAuto}
                onChange={(e) => setClearOverridesOnAuto(e.target.checked)}
                className="accent-[#707ef9] rounded cursor-pointer"
              />
              <span>Limpiar ajustes manuales al equilibrar</span>
            </label>
            <button
              type="button"
              onClick={handleAutoBalanceAdaptive}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#707ef9] hover:bg-[#828ffb] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Equilibrar automáticamente</span>
            </button>
          </div>
        </div>

        {/* Presets */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {OVR_BALANCE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleApplyPreset(preset.id)}
              className="text-left rounded-xl border border-white/[0.08] bg-[#101016] hover:border-[#707ef9]/50 hover:bg-[#14141d] p-3.5 space-y-1 transition-colors cursor-pointer"
            >
              <p className="text-xs font-semibold text-white">{preset.label}</p>
              <p className="text-[11px] text-zinc-400 leading-relaxed">{preset.description}</p>
            </button>
          ))}
        </div>

        {/* Weights Sliders */}
        <div className="space-y-3 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400" />
            <h4 className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
              Pesos de cálculo automático
            </h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {WEIGHT_META.map((item) => {
              const val = draft.weights[item.key];
              return (
                <div
                  key={item.key}
                  className="rounded-xl border border-white/[0.06] bg-[#101016] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-white">{item.label}</span>
                    <span className="text-xs font-semibold text-[#c8ceff] tabular-nums">
                      {Math.round(val * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={val}
                    onChange={(e) => updateWeight(item.key, Number(e.target.value))}
                    className="w-full accent-[#707ef9] cursor-pointer"
                  />
                  <p className="text-[10px] text-zinc-500">{item.hint}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Division Bounds */}
        <div className="space-y-3 pt-2 border-t border-white/[0.06]">
          <h4 className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">
            Rangos OVR por división
          </h4>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {DIVISION_META.map((div) => {
              const bounds = draft.divisions[div.key];
              return (
                <div
                  key={div.key}
                  className="rounded-xl border border-white/[0.06] bg-[#101016] p-3.5 space-y-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">{div.label}</p>
                    <p className="text-[10px] text-zinc-500">{div.hint}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {BOUND_FIELDS.map((field) => (
                      <label key={field.key} className="space-y-1">
                        <span className="block text-[10px] text-zinc-400">{field.label}</span>
                        <EditableNumberInput
                          min={40}
                          max={99}
                          ariaLabel={`${div.label} - ${field.label}`}
                          value={bounds[field.key]}
                          onCommit={(raw) => updateDivBound(div.key, field.key, raw)}
                          className="w-full rounded-lg bg-[#0c0c10] border border-white/[0.1] px-2.5 py-1.5 text-xs text-white tabular-nums font-semibold focus:outline-none focus:border-[#707ef9]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Club Average Comparison Table (Before / After) */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => setShowClubTable((v) => !v)}
            className="flex items-center gap-2 text-left cursor-pointer group"
          >
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 group-hover:text-white transition-transform ${
                showClubTable ? 'rotate-180' : ''
              }`}
            />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Comparativa por club (Antes / Después)
              </h3>
              <p className="text-[11px] text-zinc-400">
                {clubComparisonRows.length} clubes · Haz clic en un club para filtrarlo en el editor
              </p>
            </div>
          </button>
          {showClubTable && (
            <select
              value={clubSortMode}
              onChange={(e) => setClubSortMode(e.target.value as 'final-desc' | 'delta-desc' | 'name-asc')}
              className="rounded-lg bg-[#101016] border border-white/[0.08] px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:border-[#707ef9]"
            >
              <option value="final-desc">Ordenar: Promedio final</option>
              <option value="delta-desc">Ordenar: Mayor cambio</option>
              <option value="name-asc">Ordenar: Nombre</option>
            </select>
          )}
        </div>
        {showClubTable && (
          <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead className="sticky top-0 bg-[#101016] border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="py-2 px-4 font-semibold">Club</th>
                  <th className="py-2 px-3 font-semibold text-center">Div.</th>
                  <th className="py-2 px-3 font-semibold text-center">Jug.</th>
                  <th className="py-2 px-3 font-semibold text-center">Antes (Auto)</th>
                  <th className="py-2 px-3 font-semibold text-center">Después (Final)</th>
                  <th className="py-2 px-3 font-semibold text-center">Δ Prom.</th>
                  <th className="py-2 px-3 font-semibold text-center">Rango</th>
                  <th className="py-2 px-3 font-semibold text-right">Manuales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-xs">
                {clubComparisonRows.map((row) => {
                  const isFiltered = teamFilter === row.clubId;
                  return (
                    <tr
                      key={row.clubId}
                      onClick={() => {
                        setTeamFilter(isFiltered ? 'all' : row.clubId);
                        setVisibleLimit(PAGE_SIZE);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isFiltered ? 'bg-[#707ef9]/15' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="py-2 px-4">
                        <span className="font-medium text-white">{row.nombre}</span>
                        <span className="ml-1.5 text-[10px] font-mono text-zinc-500">{row.sigla}</span>
                      </td>
                      <td className="py-2 px-3 text-center text-zinc-400 tabular-nums">
                        {disciplineGroup === 'f7-h' ? `${row.divisionLevel}ª` : 'Única'}
                      </td>
                      <td className="py-2 px-3 text-center text-zinc-400 tabular-nums">{row.count}</td>
                      <td className="py-2 px-3 text-center text-zinc-300 font-mono tabular-nums">
                        {row.autoAvg.toFixed(1)}
                      </td>
                      <td className="py-2 px-3 text-center text-white font-mono font-semibold tabular-nums">
                        {row.finalAvg.toFixed(1)}
                      </td>
                      <td className="py-2 px-3 text-center font-mono font-semibold tabular-nums">
                        <span
                          className={
                            row.delta > 0
                              ? 'text-emerald-400'
                              : row.delta < 0
                                ? 'text-rose-400'
                                : 'text-zinc-500'
                          }
                        >
                          {row.delta > 0 ? `+${row.delta.toFixed(1)}` : row.delta.toFixed(1)}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center text-zinc-400 font-mono tabular-nums">
                        {row.min}–{row.max}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        <span className={row.manualCount > 0 ? 'text-[#c8ceff] font-semibold' : 'text-zinc-600'}>
                          {row.manualCount}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Per-Player Override Editor */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c10] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Edición Manual por Jugador</h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Mostrando {Math.min(visibleLimit, filteredRows.length)} de {filteredRows.length}{' '}
              jugadores · Los ajustes manuales siempre prevalecen sobre el equilibrio automático.
            </p>
          </div>
          {manualOverrideCount > 0 && (
            <button
              type="button"
              onClick={handleClearAllOverrides}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-rose-500/25 bg-rose-500/[0.08] hover:bg-rose-500/[0.16] text-[11px] font-medium text-rose-200 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Quitar ajustes manuales ({manualOverrideCount})</span>
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleLimit(PAGE_SIZE);
              }}
              placeholder="Buscar jugador, equipo o carrera..."
              className="w-full rounded-xl bg-[#101016] border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]"
            />
          </div>

          {disciplineGroup === 'f7-h' && (
            <select
              value={divFilter}
              onChange={(e) => {
                setDivFilter(e.target.value as 'all' | '1' | '2' | '3');
                setTeamFilter('all');
                setVisibleLimit(PAGE_SIZE);
              }}
              className="rounded-xl bg-[#101016] border border-white/[0.08] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#707ef9]"
            >
              <option value="all">Todas las divisiones</option>
              <option value="1">1ª División</option>
              <option value="2">2ª División</option>
              <option value="3">3ª División</option>
            </select>
          )}

          <select
            value={teamFilter}
            onChange={(e) => {
              setTeamFilter(e.target.value);
              setVisibleLimit(PAGE_SIZE);
            }}
            className="rounded-xl bg-[#101016] border border-white/[0.08] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#707ef9]"
          >
            <option value="all">Todos los equipos</option>
            {filteredClubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="rounded-xl bg-[#101016] border border-white/[0.08] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#707ef9]"
          >
            <option value="ovr-desc">Ordenar: OVR mayor</option>
            <option value="ovr-asc">Ordenar: OVR menor</option>
            <option value="pot-desc">Ordenar: Potencial</option>
            <option value="name-asc">Ordenar: Nombre</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyManual}
              onChange={(e) => {
                setOnlyManual(e.target.checked);
                setVisibleLimit(PAGE_SIZE);
              }}
              className="accent-[#707ef9] rounded cursor-pointer"
            />
            <span>Mostrar solo jugadores con ajuste manual</span>
          </label>
        </div>

        {/* Bulk OVR Action Toolbar */}
        <div className="rounded-xl border border-white/[0.08] bg-[#101016] p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-300">Ajuste masivo:</span>
            <select
              value={bulkScope}
              onChange={(e) => setBulkScope(e.target.value as 'filtered' | 'team' | 'div' | 'all')}
              aria-label="Alcance del ajuste masivo"
              className="rounded-lg bg-[#0c0c10] border border-white/[0.1] px-2.5 py-1 text-[11px] text-white focus:outline-none focus:border-[#707ef9]"
            >
              <option value="filtered">Filtrados actuales ({filteredRows.length})</option>
              {teamFilter !== 'all' && (
                <option value="team">
                  Club seleccionado ({clubById.get(teamFilter)?.sigla ?? 'Club'})
                </option>
              )}
              {disciplineGroup === 'f7-h' && divFilter !== 'all' && (
                <option value="div">División seleccionada ({divFilter}ª)</option>
              )}
              <option value="all">Toda la categoría ({realDisciplinePlayers.length})</option>
            </select>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              → {bulkTargetPlayers.length} jug.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[-5, -3, -2, -1, 1, 2, 3, 5].map((d) => (
              <button
                key={d}
                type="button"
                disabled={bulkTargetPlayers.length === 0}
                onClick={() => handleBulkAdjustOvr(d)}
                className={`min-w-[34px] px-2 py-1 rounded-lg border text-[11px] font-mono font-semibold tabular-nums cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                  d < 0
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-200 hover:bg-rose-500/20'
                    : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200 hover:bg-emerald-500/20'
                }`}
              >
                {d > 0 ? `+${d}` : d}
              </button>
            ))}
            <button
              type="button"
              disabled={bulkTargetPlayers.length === 0}
              onClick={handleBulkResetScope}
              className="px-2.5 py-1 rounded-lg border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-[11px] text-zinc-300 cursor-pointer disabled:opacity-40"
            >
              Revertir grupo
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-white/[0.06] bg-[#101016] text-[10px] uppercase tracking-wider text-zinc-400">
                <th className="py-2.5 px-3 font-semibold">Jugador</th>
                <th className="py-2.5 px-3 font-semibold">Equipo</th>
                <th className="py-2.5 px-3 font-semibold text-center">Stats 26</th>
                <th className="py-2.5 px-3 font-semibold text-center">Auto</th>
                <th className="py-2.5 px-3 font-semibold text-center">OVR final</th>
                <th className="py-2.5 px-3 font-semibold text-center">Potencial</th>
                <th className="py-2.5 px-3 font-semibold text-center">Edad</th>
                <th className="py-2.5 px-3 font-semibold text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-zinc-500">
                    No se encontraron jugadores con los filtros actuales.
                  </td>
                </tr>
              ) : (
                filteredRows.slice(0, visibleLimit).map((player) => {
                  const club = clubById.get(player.teamId);
                  const autoP = autoPlayerById.get(player.id);
                  const rawP = rawPlayerById.get(player.id);
                  const manual = draft.manualOverrides[player.id];
                  const autoOvr = autoP?.ovr ?? player.ovr;
                  const autoPot = autoP?.potential ?? player.potential;
                  const delta = player.ovr - autoOvr;
                  const goals = rawP?.stats?.goles ?? 0;

                  return (
                    <tr
                      key={player.id}
                      className={`hover:bg-white/[0.02] transition-colors ${
                        manual ? 'bg-[#707ef9]/[0.05]' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-white">{player.name}</span>
                          <div className="flex flex-wrap items-center gap-1 text-[10px]">
                            <span className="text-zinc-500">
                              {player.position} · {player.age} años
                            </span>
                            {player.toty2026Tag === 'TOTY 2026' && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-semibold">
                                TOTY
                              </span>
                            )}
                            {player.isSeleccionadoUfro && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 font-semibold">
                                UFRO
                              </span>
                            )}
                            {manual && (
                              <span className="px-1.5 py-0.5 rounded bg-[#707ef9]/25 text-[#c8ceff] font-semibold">
                                Manual
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-zinc-200 truncate max-w-[160px]">
                          {club?.nombre ?? player.teamId}
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          {disciplineGroup === 'f7-h'
                            ? `${club?.divisionLevel ?? 1}ª Div`
                            : 'Div. Única'}
                          {club?.stage2026Label ? ` · ${club.stage2026Label.replace(' 2026', '')}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center text-zinc-400 tabular-nums">
                        {rawP?.stats?.partidosJugados ?? 0} PJ · {goals} G
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-zinc-400">
                        {autoOvr}
                        {delta !== 0 && (
                          <span
                            className={`ml-1 text-[10px] font-semibold ${
                              delta > 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            aria-label={`Bajar OVR de ${player.name}`}
                            onClick={() => handleSetManualOvr(player.id, player.ovr - 1)}
                            className="w-6 h-6 rounded-lg border border-white/[0.1] bg-[#101016] hover:bg-white/[0.08] text-zinc-300 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <EditableNumberInput
                            min={40}
                            max={99}
                            ariaLabel={`OVR de ${player.name}`}
                            value={player.ovr}
                            onCommit={(raw) => {
                              const n = Number(raw);
                              if (raw.trim() && Number.isFinite(n)) handleSetManualOvr(player.id, n);
                            }}
                            className="w-12 rounded-lg bg-[#101016] border border-white/[0.1] py-1 text-center text-xs text-white font-semibold tabular-nums focus:outline-none focus:border-[#707ef9]"
                          />
                          <button
                            type="button"
                            aria-label={`Subir OVR de ${player.name}`}
                            onClick={() => handleSetManualOvr(player.id, player.ovr + 1)}
                            className="w-6 h-6 rounded-lg border border-white/[0.1] bg-[#101016] hover:bg-white/[0.08] text-zinc-300 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-center">
                          <EditableNumberInput
                            min={player.ovr}
                            max={99}
                            allowEmpty
                            ariaLabel={`Potencial manual de ${player.name}`}
                            placeholder={String(autoPot)}
                            value={manual?.potential ?? ''}
                            onCommit={(raw) =>
                              handleSetManualPotential(player.id, raw, player.ovr)
                            }
                            className="w-14 rounded-lg bg-[#101016] border border-white/[0.1] py-1 text-center text-xs text-zinc-200 placeholder:text-zinc-500 tabular-nums focus:outline-none focus:border-[#707ef9]"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {(() => {
                          const displayAge = manual?.age ?? autoP?.age ?? player.age;
                          return (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                aria-label={`Bajar edad de ${player.name}`}
                                disabled={displayAge <= 15}
                                onClick={() =>
                                  handleSetManualAge(
                                    player.id,
                                    String(Math.max(15, displayAge - 1)),
                                    player.ovr
                                  )
                                }
                                className="w-6 h-6 rounded-lg border border-white/[0.1] bg-[#101016] hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed text-zinc-300 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <EditableNumberInput
                                min={15}
                                max={45}
                                allowEmpty
                                ariaLabel={`Edad manual de ${player.name}`}
                                placeholder={String(autoP?.age ?? player.age)}
                                value={manual?.age ?? ''}
                                onCommit={(raw) =>
                                  handleSetManualAge(player.id, raw, player.ovr)
                                }
                                className={`w-12 rounded-lg border py-1 text-center text-xs tabular-nums focus:outline-none focus:border-[#707ef9] ${
                                  manual?.age !== undefined
                                    ? 'bg-[#707ef9]/15 border-[#707ef9]/50 text-[#e0e4ff] font-semibold'
                                    : 'bg-[#101016] border-white/[0.1] text-zinc-200 placeholder:text-zinc-500'
                                }`}
                              />
                              <button
                                type="button"
                                aria-label={`Subir edad de ${player.name}`}
                                disabled={displayAge >= 45}
                                onClick={() =>
                                  handleSetManualAge(
                                    player.id,
                                    String(Math.min(45, displayAge + 1)),
                                    player.ovr
                                  )
                                }
                                className="w-6 h-6 rounded-lg border border-white/[0.1] bg-[#101016] hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed text-zinc-300 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {manual ? (
                          <button
                            type="button"
                            onClick={() => handleResetPlayer(player.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[11px] text-zinc-200 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Auto</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-zinc-600">Automático</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredRows.length > visibleLimit && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
              className="px-4 py-2 rounded-full border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-xs text-zinc-200 cursor-pointer transition-colors"
            >
              Mostrar más ({filteredRows.length - visibleLimit} restantes)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
