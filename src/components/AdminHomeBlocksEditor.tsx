import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_HOME_BLOCKS_CONFIG,
  HOME_BLOCK_CTA_OPTIONS,
  HOME_BLOCK_META,
  buildIntercarreras2027PresetBlocks,
  formatBlockIndex,
  getDefaultHomeBlock,
  moveHomeBlock,
  normalizeHomeBlocksConfig,
  normalizeSeasonYearInput,
  resolveHomeBlockText,
  resolveSeasonLaunchIso,
} from '../domain/homeBlocksEngine';
import { isoToLocalDateAndTime, localDateAndTimeToIso } from '../domain/totyCountdown';
import type {
  HomeBlockConfig,
  HomeBlockCtaSection,
  HomeBlockId,
  HomeBlocksConfig,
  HomeFeaturedConfig,
  TournamentState,
} from '../types/tournament';
import { AdminFeaturedManager } from './AdminFeaturedManager';

interface AdminHomeBlocksEditorProps {
  state: TournamentState;
  onSaveHomeBlocks: (config: HomeBlocksConfig) => Promise<void>;
  onSaveHomeFeatured: (config: HomeFeaturedConfig) => Promise<void>;
  onSaveSeasonLaunchSettings?: (payload: {
    temporada: string;
    seasonLaunchDateISO: string | null;
  }) => Promise<void>;
  onPreviewHome?: () => void;
}

export function AdminHomeBlocksEditor({
  state,
  onSaveHomeBlocks,
  onSaveHomeFeatured,
  onSaveSeasonLaunchSettings,
  onPreviewHome,
}: AdminHomeBlocksEditorProps) {
  const persistedConfig = useMemo(
    () => normalizeHomeBlocksConfig(state.homeBlocks),
    [state.homeBlocks]
  );

  const [blocks, setBlocks] = useState<HomeBlockConfig[]>(() => persistedConfig.blocks);
  const [selectedId, setSelectedId] = useState<HomeBlockId>('hero');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const initialLaunchLocal = useMemo(
    () => isoToLocalDateAndTime(resolveSeasonLaunchIso(state.seasonLaunchDateISO)),
    [state.seasonLaunchDateISO]
  );
  const [seasonYearDraft, setSeasonYearDraft] = useState<string>(state.temporada || '2026');
  const [launchDateDraft, setLaunchDateDraft] = useState<string>(initialLaunchLocal.date);
  const [launchTimeDraft, setLaunchTimeDraft] = useState<string>(initialLaunchLocal.time || '09:00');
  const [savingSeason, setSavingSeason] = useState(false);
  const [seasonFeedback, setSeasonFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    setBlocks(persistedConfig.blocks);
  }, [persistedConfig]);

  useEffect(() => {
    setSeasonYearDraft(state.temporada || '2026');
  }, [state.temporada]);

  useEffect(() => {
    setLaunchDateDraft(initialLaunchLocal.date);
    setLaunchTimeDraft(initialLaunchLocal.time || '09:00');
  }, [initialLaunchLocal.date, initialLaunchLocal.time]);

  const isDirty = useMemo(() => {
    return JSON.stringify(blocks) !== JSON.stringify(persistedConfig.blocks);
  }, [blocks, persistedConfig.blocks]);

  const visibleCount = useMemo(() => blocks.filter((b) => b.visible).length, [blocks]);

  const visibleIndexById = useMemo(() => {
    const map = new Map<HomeBlockId, string>();
    let idx = 0;
    for (const block of blocks) {
      if (block.visible) {
        map.set(block.id, formatBlockIndex(idx));
        idx += 1;
      }
    }
    return map;
  }, [blocks]);

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedId) ?? blocks[0],
    [blocks, selectedId]
  );
  const selectedMeta = HOME_BLOCK_META[selectedBlock.id];

  const updateBlock = (id: HomeBlockId, patch: Partial<HomeBlockConfig>) => {
    setFeedback(null);
    setBlocks((prev) =>
      prev.map((block) => (block.id === id ? { ...block, ...patch } : block))
    );
  };

  const handleToggleVisibility = (id: HomeBlockId) => {
    setFeedback(null);
    const target = blocks.find((b) => b.id === id);
    if (!target) return;
    if (target.visible && visibleCount <= 1) {
      setFeedback({
        type: 'err',
        text: 'Debe quedar al menos un bloque visible en la página principal.',
      });
      return;
    }
    updateBlock(id, { visible: !target.visible });
  };

  const handleMove = (id: HomeBlockId, direction: 'up' | 'down') => {
    setFeedback(null);
    setBlocks((prev) => moveHomeBlock(prev, id, direction));
  };

  const handleResetSingleBlock = (id: HomeBlockId) => {
    setFeedback(null);
    const fresh = getDefaultHomeBlock(id);
    setBlocks((prev) => prev.map((block) => (block.id === id ? fresh : block)));
  };

  const handleResetAll = () => {
    setFeedback(null);
    setBlocks(DEFAULT_HOME_BLOCKS_CONFIG.blocks.map((b) => ({ ...b })));
  };

  const handleSave = async () => {
    setFeedback(null);
    if (!blocks.some((b) => b.visible)) {
      setFeedback({
        type: 'err',
        text: 'Activa al menos un bloque antes de guardar la portada.',
      });
      return;
    }
    setSaving(true);
    try {
      await onSaveHomeBlocks({
        blocks,
        updatedAt: new Date().toISOString(),
      });
      setFeedback({
        type: 'ok',
        text: 'Bloques de la página principal guardados y publicados para todos los visitantes.',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo guardar la configuración de bloques de portada.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleApply2027Preset = () => {
    setFeedback({
      type: 'ok',
      text: 'Textos de lanzamiento Intercarreras 2027 cargados en el borrador. Revisa y presiona "Guardar portada" para publicarlos.',
    });
    setBlocks((prev) => buildIntercarreras2027PresetBlocks(prev));
    setSelectedId('launch2027');
  };

  const handleSaveSeasonSettings = async () => {
    if (!onSaveSeasonLaunchSettings) return;
    setSeasonFeedback(null);
    const normalizedSeason = normalizeSeasonYearInput(seasonYearDraft);
    if (!normalizedSeason) {
      setSeasonFeedback({
        type: 'err',
        text: 'Ingresa un año de temporada válido de 4 dígitos (por ejemplo 2026 o 2027).',
      });
      return;
    }

    let nextLaunchIso: string | null = null;
    if (launchDateDraft.trim()) {
      const converted = localDateAndTimeToIso(launchDateDraft, launchTimeDraft || '09:00');
      if (!converted) {
        setSeasonFeedback({
          type: 'err',
          text: 'Fecha u hora de puntapié inicial inválida.',
        });
        return;
      }
      nextLaunchIso = converted;
    }

    setSavingSeason(true);
    try {
      await onSaveSeasonLaunchSettings({
        temporada: normalizedSeason,
        seasonLaunchDateISO: nextLaunchIso,
      });
      setSeasonFeedback({
        type: 'ok',
        text: `Temporada activa cambiada a ${normalizedSeason}. Los datos de temporadas anteriores quedan disponibles en el Archivo Histórico.`,
      });
    } catch (err: unknown) {
      setSeasonFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo guardar la temporada y fecha de lanzamiento.',
      });
    } finally {
      setSavingSeason(false);
    }
  };

  const inputCls =
    'w-full rounded-xl bg-[#050507] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]';

  const resolvedKicker = resolveHomeBlockText(selectedBlock.kicker, state.temporada);
  const resolvedTitle = resolveHomeBlockText(selectedBlock.title, state.temporada);
  const resolvedAccent = resolveHomeBlockText(selectedBlock.titleAccent, state.temporada);
  const resolvedSuffix = resolveHomeBlockText(selectedBlock.titleSuffix, state.temporada);
  const resolvedSubtitle = resolveHomeBlockText(selectedBlock.subtitle, state.temporada);
  const previewIndex = visibleIndexById.get(selectedBlock.id);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#a5b0ff]">
            Administración General · Portada
          </p>
          <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-white">
            Editor de{' '}
            <span className="font-editorial italic font-normal text-[#c8ceff]">
              bloques de portada
            </span>
          </h2>
          <p className="text-xs text-zinc-400 max-w-2xl">
            Muestra, oculta, reordena y personaliza los titulares, subtítulos y botones de cada
            sección de la página principal. La numeración editorial se recalcula automáticamente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isDirty && (
            <span className="text-xs font-medium text-amber-300 mr-1">Cambios sin guardar</span>
          )}
          {onPreviewHome && (
            <button
              type="button"
              onClick={onPreviewHome}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-full border border-white/[0.14] text-xs font-medium text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Ver portada en vivo</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleResetAll}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-full border border-white/[0.14] text-xs font-medium text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar portada</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 min-h-[40px] rounded-full bg-[#707ef9] hover:bg-[#5c6bf0] text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Guardando...' : 'Guardar portada'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-2xl border text-xs flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-red-500/10 border-red-500/30 text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Season & Intercarreras 2027 Launch Control Card */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#101016] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#a5b0ff]">
              Lanzamiento Intercarreras 2027
            </p>
            <h3 className="text-lg font-medium text-white">
              Temporada activa y cuenta regresiva
            </h3>
            <p className="text-xs text-zinc-400">
              Al cambiar la temporada activa a 2027, el sitio muestra únicamente los registros de
              2027 y los datos de 2026 pasan automáticamente al Archivo Histórico 2026 consultable
              desde el encabezado.
            </p>
          </div>

          <button
            type="button"
            onClick={handleApply2027Preset}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-full border border-[#707ef9]/40 bg-[#707ef9]/12 hover:bg-[#707ef9]/22 text-xs font-medium text-[#d8ddff] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap self-start lg:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>Aplicar textos de lanzamiento 2027</span>
          </button>
        </div>

        {seasonFeedback && (
          <div
            role="status"
            className={`px-4 py-3 rounded-xl border text-xs flex items-center gap-2.5 ${
              seasonFeedback.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-red-500/10 border-red-500/30 text-red-200'
            }`}
          >
            {seasonFeedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{seasonFeedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4 space-y-2">
            <label htmlFor="admin-season-year" className="block text-xs text-zinc-400">
              Temporada activa
            </label>
            <div className="flex items-center gap-2">
              {(['2026', '2027'] as const).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    setSeasonFeedback(null);
                    setSeasonYearDraft(yr);
                  }}
                  className={`px-3.5 min-h-[42px] rounded-xl border text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    seasonYearDraft === yr
                      ? 'bg-white text-[#050507] border-white'
                      : 'bg-[#050507] text-zinc-300 border-white/[0.1] hover:border-white/25'
                  }`}
                >
                  {yr}
                </button>
              ))}
              <input
                id="admin-season-year"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={seasonYearDraft}
                onChange={(e) => {
                  setSeasonFeedback(null);
                  setSeasonYearDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 4));
                }}
                placeholder="2027"
                className={`${inputCls} tabular-nums max-w-[100px]`}
              />
            </div>
          </div>

          <div className="md:col-span-3 space-y-2">
            <label htmlFor="admin-launch-date" className="block text-xs text-zinc-400">
              Fecha puntapié inicial
            </label>
            <input
              id="admin-launch-date"
              type="date"
              value={launchDateDraft}
              onChange={(e) => {
                setSeasonFeedback(null);
                setLaunchDateDraft(e.target.value);
              }}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div className="md:col-span-2 space-y-2">
            <label htmlFor="admin-launch-time" className="block text-xs text-zinc-400">
              Hora (Chile)
            </label>
            <input
              id="admin-launch-time"
              type="time"
              value={launchTimeDraft}
              onChange={(e) => {
                setSeasonFeedback(null);
                setLaunchTimeDraft(e.target.value);
              }}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              onClick={handleSaveSeasonSettings}
              disabled={savingSeason || !onSaveSeasonLaunchSettings}
              className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{savingSeason ? 'Guardando...' : 'Guardar temporada y fecha'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Two-column Block Manager + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Ordered Block List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
            <span>Orden en página principal</span>
            <span className="tabular-nums text-zinc-300">
              {visibleCount} de {blocks.length} visibles
            </span>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#101016] divide-y divide-white/[0.06] overflow-hidden">
            {blocks.map((block, index) => {
              const meta = HOME_BLOCK_META[block.id];
              const isSelected = block.id === selectedBlock.id;
              const liveNumber = visibleIndexById.get(block.id);

              return (
                <div
                  key={block.id}
                  className={`flex items-center gap-2 px-3.5 py-3 transition-colors ${
                    isSelected ? 'bg-[#707ef9]/14' : 'hover:bg-white/[0.025]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(block.id)}
                    aria-current={isSelected ? 'true' : undefined}
                    className="flex-1 min-w-0 text-left flex items-center gap-3 py-0.5 cursor-pointer"
                  >
                    <span
                      className={`w-7 text-xs font-mono tabular-nums shrink-0 ${
                        block.visible ? 'text-[#a5b0ff]' : 'text-zinc-600'
                      }`}
                    >
                      {liveNumber ?? '—'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          block.visible ? 'text-white' : 'text-zinc-500 line-through'
                        }`}
                      >
                        {meta.adminLabel}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {block.visible ? 'Visible en portada' : 'Oculto en portada'}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(block.id, 'up')}
                      disabled={index === 0}
                      aria-label={`Subir bloque ${meta.adminLabel}`}
                      title="Subir bloque"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.2] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(block.id, 'down')}
                      disabled={index === blocks.length - 1}
                      aria-label={`Bajar bloque ${meta.adminLabel}`}
                      title="Bajar bloque"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.2] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleVisibility(block.id)}
                      aria-label={
                        block.visible
                          ? `Ocultar bloque ${meta.adminLabel}`
                          : `Mostrar bloque ${meta.adminLabel}`
                      }
                      title={block.visible ? 'Ocultar bloque' : 'Mostrar bloque'}
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors cursor-pointer ${
                        block.visible
                          ? 'border-white/[0.1] text-emerald-300 hover:bg-emerald-500/10'
                          : 'border-white/[0.08] text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]'
                      }`}
                    >
                      {block.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-zinc-500 leading-relaxed px-1">
            Nota: el bloque <span className="text-zinc-300">Revelación TOTY</span> también respeta
            la visibilidad pública configurada en la pestaña TOTY.
          </p>
        </div>

        {/* Right: Selected Block Inspector */}
        <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#101016] p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#a5b0ff]">
                Bloque seleccionado · {previewIndex ? `#${previewIndex}` : 'Oculto'}
              </p>
              <h3 className="text-xl font-medium text-white">{selectedMeta.adminLabel}</h3>
              <p className="text-xs text-zinc-400">{selectedMeta.adminDescription}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleVisibility(selectedBlock.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selectedBlock.visible
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/15'
                    : 'border-white/[0.14] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]'
                }`}
              >
                {selectedBlock.visible ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Visible</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Oculto</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleResetSingleBlock(selectedBlock.id)}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full border border-white/[0.12] text-xs text-zinc-300 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar</span>
              </button>
            </div>
          </div>

          {/* Compact Live Editorial Preview */}
          <div className="rounded-xl border border-white/[0.08] bg-[#050507] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span className="uppercase tracking-[0.18em]">Vista previa de cabecera</span>
              <span>{selectedBlock.visible ? 'Activo en portada' : 'Oculto al público'}</span>
            </div>

            <div className={selectedBlock.visible ? '' : 'opacity-45'}>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#a5b0ff]">
                {previewIndex ? `${previewIndex} · ` : ''}
                {resolvedKicker || 'Sin etiqueta superior'}
              </p>
              <p className="text-xl sm:text-2xl font-medium tracking-[-0.025em] text-white mt-1 leading-tight">
                {resolvedTitle ||
                  (selectedBlock.id === 'panorama' ? 'Nombre de disciplina activa' : '')}{' '}
                {selectedMeta.hasTitleAccent && resolvedAccent && (
                  <span className="font-editorial italic font-normal text-[#c8ceff]">
                    {resolvedAccent}
                  </span>
                )}
                {selectedMeta.hasTitleSuffix && resolvedSuffix ? ` ${resolvedSuffix}` : ''}
              </p>
              {resolvedSubtitle && (
                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed max-w-xl">
                  {resolvedSubtitle}
                </p>
              )}
              {(selectedMeta.hasPrimaryCta && selectedBlock.primaryCtaLabel) ||
              (selectedMeta.hasSecondaryCta && selectedBlock.secondaryCtaLabel) ? (
                <div className="flex flex-wrap items-center gap-2 pt-3">
                  {selectedMeta.hasPrimaryCta && selectedBlock.primaryCtaLabel && (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-[#050507] text-xs font-medium">
                      <span>{selectedBlock.primaryCtaLabel}</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  )}
                  {selectedMeta.hasSecondaryCta && selectedBlock.secondaryCtaLabel && (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-white/[0.2] text-xs text-zinc-200">
                      <span>{selectedBlock.secondaryCtaLabel}</span>
                    </span>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Editable Text & Button Fields */}
          <div className="space-y-4">
            <div>
              <label htmlFor="block-kicker" className="text-xs text-zinc-400 block mb-1.5">
                Etiqueta superior (kicker)
              </label>
              <input
                id="block-kicker"
                type="text"
                maxLength={80}
                value={selectedBlock.kicker ?? ''}
                onChange={(e) => updateBlock(selectedBlock.id, { kicker: e.target.value })}
                placeholder="Ej. Sala de Prensa"
                className={inputCls}
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Puedes escribir <code className="text-zinc-300">{'{temporada}'}</code> para mostrar
                automáticamente <span className="text-zinc-300">{state.temporada}</span>.
              </p>
            </div>

            <div
              className={`grid grid-cols-1 gap-4 ${
                selectedMeta.hasTitleAccent ? 'sm:grid-cols-2' : ''
              }`}
            >
              <div>
                <label htmlFor="block-title" className="text-xs text-zinc-400 block mb-1.5">
                  Título principal
                </label>
                <input
                  id="block-title"
                  type="text"
                  maxLength={120}
                  value={selectedBlock.title ?? ''}
                  onChange={(e) => updateBlock(selectedBlock.id, { title: e.target.value })}
                  placeholder={selectedMeta.titlePlaceholder ?? 'Titular del bloque'}
                  className={inputCls}
                />
              </div>

              {selectedMeta.hasTitleAccent && (
                <div>
                  <label
                    htmlFor="block-title-accent"
                    className="text-xs text-zinc-400 block mb-1.5"
                  >
                    Palabra destacada (cursiva)
                  </label>
                  <input
                    id="block-title-accent"
                    type="text"
                    maxLength={120}
                    value={selectedBlock.titleAccent ?? ''}
                    onChange={(e) => updateBlock(selectedBlock.id, { titleAccent: e.target.value })}
                    placeholder="Ej. campeonato"
                    className={inputCls}
                  />
                </div>
              )}
            </div>

            {selectedMeta.hasTitleSuffix && (
              <div>
                <label htmlFor="block-title-suffix" className="text-xs text-zinc-400 block mb-1.5">
                  Línea de cierre del titular
                </label>
                <input
                  id="block-title-suffix"
                  type="text"
                  maxLength={80}
                  value={selectedBlock.titleSuffix ?? ''}
                  onChange={(e) => updateBlock(selectedBlock.id, { titleSuffix: e.target.value })}
                  placeholder="Ej. UFRO"
                  className={inputCls}
                />
              </div>
            )}

            <div>
              <label htmlFor="block-subtitle" className="text-xs text-zinc-400 block mb-1.5">
                Subtítulo o bajada (opcional)
              </label>
              <textarea
                id="block-subtitle"
                rows={2}
                maxLength={280}
                value={selectedBlock.subtitle ?? ''}
                onChange={(e) => updateBlock(selectedBlock.id, { subtitle: e.target.value })}
                placeholder="Texto breve de apoyo debajo del titular..."
                className={inputCls}
              />
            </div>

            {selectedMeta.hasPrimaryCta && (
              <div
                className={`grid grid-cols-1 gap-4 ${
                  selectedMeta.primaryCtaHasDestination ? 'sm:grid-cols-2' : ''
                }`}
              >
                <div>
                  <label htmlFor="block-primary-cta" className="text-xs text-zinc-400 block mb-1.5">
                    {selectedMeta.primaryCtaFieldLabel ?? 'Texto del botón principal'}
                  </label>
                  <input
                    id="block-primary-cta"
                    type="text"
                    maxLength={60}
                    value={selectedBlock.primaryCtaLabel ?? ''}
                    onChange={(e) =>
                      updateBlock(selectedBlock.id, { primaryCtaLabel: e.target.value })
                    }
                    placeholder="Ej. Ver tablas y playoffs"
                    className={inputCls}
                  />
                </div>

                {selectedMeta.primaryCtaHasDestination && (
                  <div>
                    <label
                      htmlFor="block-primary-dest"
                      className="text-xs text-zinc-400 block mb-1.5"
                    >
                      Destino del botón principal
                    </label>
                    <select
                      id="block-primary-dest"
                      value={selectedBlock.primaryCtaSection ?? 'posiciones'}
                      onChange={(e) =>
                        updateBlock(selectedBlock.id, {
                          primaryCtaSection: e.target.value as HomeBlockCtaSection,
                        })
                      }
                      className={inputCls}
                    >
                      {HOME_BLOCK_CTA_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {selectedMeta.hasSecondaryCta && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="block-secondary-cta"
                    className="text-xs text-zinc-400 block mb-1.5"
                  >
                    Texto del botón secundario
                  </label>
                  <input
                    id="block-secondary-cta"
                    type="text"
                    maxLength={60}
                    value={selectedBlock.secondaryCtaLabel ?? ''}
                    onChange={(e) =>
                      updateBlock(selectedBlock.id, { secondaryCtaLabel: e.target.value })
                    }
                    placeholder="Ej. Galería oficial"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label
                    htmlFor="block-secondary-dest"
                    className="text-xs text-zinc-400 block mb-1.5"
                  >
                    Destino del botón secundario
                  </label>
                  <select
                    id="block-secondary-dest"
                    value={selectedBlock.secondaryCtaSection ?? 'galeria'}
                    onChange={(e) =>
                      updateBlock(selectedBlock.id, {
                        secondaryCtaSection: e.target.value as HomeBlockCtaSection,
                      })
                    }
                    className={inputCls}
                  >
                    {HOME_BLOCK_CTA_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {selectedMeta.hasHeroBackground && (
              <div className="rounded-xl border border-white/[0.08] bg-[#050507] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-white flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-[#a5b0ff]" />
                      <span>Imagen de fondo destacada del Hero</span>
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Fija una foto oficial propia para el Hero (URL HTTPS o archivo local). Si se deja vacía, rota automáticamente desde Drive 2025.
                    </p>
                  </div>
                  {selectedBlock.heroBackgroundUrl && (
                    <button
                      type="button"
                      onClick={() => updateBlock(selectedBlock.id, { heroBackgroundUrl: '' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/[0.12] text-xs text-zinc-300 hover:text-red-300 hover:border-red-400/35 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Quitar</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="block-hero-bg-url"
                    type="url"
                    value={selectedBlock.heroBackgroundUrl ?? ''}
                    onChange={(e) =>
                      updateBlock(selectedBlock.id, { heroBackgroundUrl: e.target.value })
                    }
                    placeholder="https://... o sube una imagen"
                    className={inputCls}
                  />
                  <label className="inline-flex items-center justify-center px-4 min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.14] text-xs font-medium text-zinc-100 cursor-pointer whitespace-nowrap shrink-0">
                    <span>Subir foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            updateBlock(selectedBlock.id, { heroBackgroundUrl: reader.result });
                          }
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {selectedBlock.heroBackgroundUrl && (
                  <div className="relative h-28 rounded-xl overflow-hidden border border-white/[0.1]">
                    <img
                      src={selectedBlock.heroBackgroundUrl}
                      alt="Vista previa fondo Hero"
                      className="w-full h-full object-cover opacity-75"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-transparent to-black/30" />
                    <span className="absolute bottom-2 left-3 text-[11px] text-zinc-200">
                      Fondo personalizado activo
                    </span>
                  </div>
                )}
              </div>
            )}

            {selectedBlock.id === 'toty' && (
              <div className="rounded-xl border border-[#707ef9]/30 bg-[#707ef9]/10 px-4 py-3 text-xs text-zinc-200 leading-relaxed">
                <strong>Fuente de verdad del titular:</strong> el título configurado en este bloque de Portada prevalece en la página principal sobre el titular por defecto de la pestaña TOTY. Déjalo vacío si prefieres mostrar automáticamente el titular de la experiencia <span className="font-mono">/toty</span>.
              </div>
            )}

            {selectedMeta.hasMetricsToggle && (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#050507] px-4 py-3.5">
                <div>
                  <p className="text-sm font-medium text-white">Franja de métricas en portada</p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Muestra indicadores dinámicos del torneo (partidos jugados, próximos, equipos y anotaciones) debajo del Hero.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={selectedBlock.showMetricsStrip !== false}
                  onClick={() =>
                    updateBlock(selectedBlock.id, {
                      showMetricsStrip: selectedBlock.showMetricsStrip === false,
                    })
                  }
                  className={`px-3.5 min-h-[38px] rounded-full border text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    selectedBlock.showMetricsStrip !== false
                      ? 'bg-[#707ef9] border-[#707ef9] text-white'
                      : 'bg-white/[0.04] border-white/[0.14] text-zinc-400'
                  }`}
                >
                  {selectedBlock.showMetricsStrip !== false ? 'Activada' : 'Oculta'}
                </button>
              </div>
            )}
          </div>

          {/* Embedded Hero Featured Card Configurator */}
          {selectedMeta.hasFeaturedCard && (
            <div className="border-t border-white/[0.08] pt-6">
              <AdminFeaturedManager
                state={state}
                onSaveHomeFeatured={onSaveHomeFeatured}
                embedded
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
