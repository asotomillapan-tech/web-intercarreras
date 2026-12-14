import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Move,
  Palette,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import {
  buildDefaultLayersForFormat,
  buildGraphicsStateFromMatch,
  clampLayerCoord,
  clampLayerScale,
  GRAPHICS_FORMATS,
  GRAPHICS_TEMPLATES,
  renderGraphicsStudioCanvas,
  type GraphicsFormatId,
  type GraphicsLayerId,
  type GraphicsStudioState,
  type GraphicsTemplateId,
} from '../domain/graphicsStudioEngine';
import type { Match, Team, TournamentState } from '../types/tournament';

interface MatchGraphicsStudioProps {
  state: TournamentState;
  initialMatchId?: string | null;
  restrictToTeamId?: string | null;
  compactHeader?: boolean;
}

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const LAYER_ORDER: GraphicsLayerId[] = ['header', 'scoreboard', 'scorers', 'footer'];

type ControlTab = 'diseno' | 'fondo' | 'contenido' | 'capas';

export const MatchGraphicsStudio: React.FC<MatchGraphicsStudioProps> = ({
  state,
  initialMatchId = null,
  restrictToTeamId = null,
  compactHeader = false,
}) => {
  const teamById = useMemo(() => new Map<string, Team>(state.teams.map((t) => [t.id, t])), [state.teams]);

  const selectableMatches = useMemo(() => {
    const base = restrictToTeamId
      ? state.matches.filter(
          (m) => m.homeTeamId === restrictToTeamId || m.awayTeamId === restrictToTeamId
        )
      : state.matches;
    return [...base].sort((a, b) => {
      const rank = (s: Match['status']) => (s === 'FINALIZADO' ? 0 : s === 'EN_VIVO' ? 1 : 2);
      const rDiff = rank(a.status) - rank(b.status);
      if (rDiff !== 0) return rDiff;
      return `${b.fecha || ''} ${b.hora || ''}`.localeCompare(`${a.fecha || ''} ${a.hora || ''}`);
    });
  }, [state.matches, restrictToTeamId]);

  const initialMatch = useMemo(() => {
    if (initialMatchId) {
      const found = state.matches.find((m) => m.id === initialMatchId);
      if (found) return found;
    }
    return selectableMatches[0] ?? null;
  }, [initialMatchId, state.matches, selectableMatches]);

  const [selectedMatchId, setSelectedMatchId] = useState<string>(initialMatch?.id ?? '');
  const [studio, setStudio] = useState<GraphicsStudioState>(() =>
    buildGraphicsStateFromMatch({
      match: initialMatch,
      homeTeam: initialMatch ? teamById.get(initialMatch.homeTeamId) : null,
      awayTeam: initialMatch ? teamById.get(initialMatch.awayTeamId) : null,
      temporada: state.temporada,
    })
  );
  const [activeTab, setActiveTab] = useState<ControlTab>('diseno');
  const [selectedLayerId, setSelectedLayerId] = useState<GraphicsLayerId>('scoreboard');
  const [showLayerGuides, setShowLayerGuides] = useState<boolean>(true);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draggingLayerRef = useRef<GraphicsLayerId | null>(null);
  const renderSeqRef = useRef<number>(0);

  // Sync if initialMatchId changes externally (e.g. modal opened for a different match)
  useEffect(() => {
    if (!initialMatchId) return;
    const found = state.matches.find((m) => m.id === initialMatchId);
    if (!found) return;
    setSelectedMatchId(found.id);
    setStudio((prev) => {
      const fresh = buildGraphicsStateFromMatch({
        match: found,
        homeTeam: teamById.get(found.homeTeamId),
        awayTeam: teamById.get(found.awayTeamId),
        temporada: state.temporada,
        format: prev.format,
        template: prev.template,
      });
      return {
        ...fresh,
        backgroundPhotoUrl: prev.backgroundPhotoUrl,
        bgZoom: prev.bgZoom,
        bgOffsetX: prev.bgOffsetX,
        bgOffsetY: prev.bgOffsetY,
        bgBlur: prev.bgBlur,
        scrimOpacity: prev.scrimOpacity,
      };
    });
  }, [initialMatchId, state.matches, state.temporada, teamById]);

  const handleLoadMatch = (matchId: string) => {
    setSelectedMatchId(matchId);
    const match = state.matches.find((m) => m.id === matchId) ?? null;
    if (!match) return;
    setStudio((prev) => {
      const next = buildGraphicsStateFromMatch({
        match,
        homeTeam: teamById.get(match.homeTeamId),
        awayTeam: teamById.get(match.awayTeamId),
        temporada: state.temporada,
        format: prev.format,
        template: prev.template,
      });
      return {
        ...next,
        backgroundPhotoUrl: prev.backgroundPhotoUrl,
        bgZoom: prev.bgZoom,
        bgOffsetX: prev.bgOffsetX,
        bgOffsetY: prev.bgOffsetY,
        bgBlur: prev.bgBlur,
        scrimOpacity: prev.scrimOpacity,
      };
    });
  };

  const applyPhotoFile = useCallback((file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadNotice('El archivo debe ser una imagen válida (PNG, JPG o WebP).');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadNotice('La fotografía supera el límite de 12 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        setStudio((prev) => ({
          ...prev,
          backgroundPhotoUrl: reader.result as string,
          bgZoom: 1,
          bgOffsetX: 0,
          bgOffsetY: 0,
        }));
        setUploadNotice('Fotografía aplicada al lienzo.');
      }
    };
    reader.onerror = () => {
      setUploadNotice('No se pudo leer la imagen seleccionada.');
    };
    reader.readAsDataURL(file);
  }, []);

  // Support Ctrl+V / Cmd+V pasting an image directly from clipboard
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            applyPhotoFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [applyPhotoFile]);

  // Re-render live preview canvas whenever studio state changes
  useEffect(() => {
    const seq = ++renderSeqRef.current;
    const rafId = window.requestAnimationFrame(() => {
      if (seq !== renderSeqRef.current || !canvasRef.current) return;
      void renderGraphicsStudioCanvas(canvasRef.current, studio, {
        shouldAbort: () => seq !== renderSeqRef.current,
      });
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [studio]);

  const handleFormatChange = (nextFormat: GraphicsFormatId) => {
    setStudio((prev) => ({
      ...prev,
      format: nextFormat,
      layers: buildDefaultLayersForFormat(nextFormat, prev.template),
    }));
  };

  const handleTemplateChange = (nextTemplate: GraphicsTemplateId) => {
    setStudio((prev) => ({
      ...prev,
      template: nextTemplate,
      layers: buildDefaultLayersForFormat(prev.format, nextTemplate),
    }));
  };

  const handleResetLayout = () => {
    setStudio((prev) => ({
      ...prev,
      layers: buildDefaultLayersForFormat(prev.format, prev.template),
    }));
  };

  const updateLayer = (
    id: GraphicsLayerId,
    patch: Partial<GraphicsStudioState['layers'][GraphicsLayerId]>
  ) => {
    setStudio((prev) => ({
      ...prev,
      layers: {
        ...prev.layers,
        [id]: {
          ...prev.layers[id],
          ...patch,
        },
      },
    }));
  };

  // Pointer drag handlers on the preview stage
  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const draggingId = draggingLayerRef.current;
    const stageEl = stageRef.current;
    if (!draggingId || !stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = clampLayerCoord(((e.clientX - rect.left) / rect.width) * 100);
    const yPct = clampLayerCoord(((e.clientY - rect.top) / rect.height) * 100, 6, 95);
    updateLayer(draggingId, { x: xPct, y: yPct });
  };

  const handleStagePointerUp = (e?: React.PointerEvent<HTMLElement>) => {
    draggingLayerRef.current = null;
    if (e && e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer already released
      }
    }
  };

  const handleExportPng = async () => {
    setExporting(true);
    try {
      const offscreen = document.createElement('canvas');
      await renderGraphicsStudioCanvas(offscreen, studio);
      const dataUrl = offscreen.toDataURL('image/png');
      const a = document.createElement('a');
      const slug = `${studio.homeTeamName}-vs-${studio.awayTeamName}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      const suffix = studio.format === 'story_9_16' ? '9x16-historia' : '3x4-publicacion';
      a.href = dataUrl;
      a.download = `intercarreras-${slug || 'partido'}-${suffix}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      setUploadNotice('No se pudo exportar el PNG. Intenta nuevamente.');
    } finally {
      setExporting(false);
    }
  };

  const activeFormat = GRAPHICS_FORMATS[studio.format];
  const activeLayer = studio.layers[selectedLayerId];
  const stageAspectClass = studio.format === 'story_9_16' ? 'aspect-[9/16]' : 'aspect-[3/4]';
  const stageMaxWidthClass = studio.format === 'story_9_16' ? 'max-w-[330px]' : 'max-w-[390px]';

  return (
    <div className="space-y-5">
      {!compactHeader && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#a5b0ff]">
              Estudio Gráfico · Intercarreras {state.temporada}
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-white">
              Editor de Gráficas para Redes Sociales
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Pega una fotografía (Ctrl+V) o súbela, elige plantilla en 9:16 o 3:4 y arrastra el resultado, logos y goleadores sobre el lienzo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleExportPng()}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#707ef9] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#5e6df0] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {exporting
              ? 'Exportando PNG…'
              : `Descargar PNG (${activeFormat.width}×${activeFormat.height})`}
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-start">
        {/* LEFT COLUMN: LIVE INTERACTIVE STAGE */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0a0b10] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5">
              {(Object.keys(GRAPHICS_FORMATS) as GraphicsFormatId[]).map((fmtId) => {
                const fmt = GRAPHICS_FORMATS[fmtId];
                const active = studio.format === fmtId;
                return (
                  <button
                    key={fmtId}
                    type="button"
                    onClick={() => handleFormatChange(fmtId)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-[#707ef9] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {fmt.shortLabel} {fmt.ratioLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowLayerGuides((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:bg-white/[0.07]"
                title="Mostrar u ocultar guías interactivas de arrastre"
              >
                <Move className="h-3.5 w-3.5 text-[#a5b0ff]" />
                {showLayerGuides ? 'Guías visibles' : 'Sin guías'}
              </button>
              <button
                type="button"
                onClick={handleResetLayout}
                className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:bg-white/[0.07]"
                title="Restablecer posiciones"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex justify-center py-2">
            <div
              ref={stageRef}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              onPointerLeave={() => {
                draggingLayerRef.current = null;
              }}
              className={`relative w-full ${stageMaxWidthClass} ${stageAspectClass} select-none overflow-hidden rounded-xl border border-white/[0.12] bg-black shadow-2xl touch-none`}
            >
              <canvas
                ref={canvasRef}
                className="h-full w-full block object-contain pointer-events-none"
              />

              {/* Direct manipulation drag handles */}
              {showLayerGuides &&
                LAYER_ORDER.map((layerId) => {
                  const layer = studio.layers[layerId];
                  if (!layer.visible) return null;
                  const isSelected = selectedLayerId === layerId;
                  return (
                    <button
                      key={layerId}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        try {
                          stageRef.current?.setPointerCapture(e.pointerId);
                        } catch {
                          // Fallback to stage mouse/pointer listeners
                        }
                        draggingLayerRef.current = layerId;
                        setSelectedLayerId(layerId);
                      }}
                      style={{
                        left: `${layer.x}%`,
                        top: `${layer.y}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute z-10 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold backdrop-blur-md transition cursor-grab active:cursor-grabbing ${
                        isSelected
                          ? 'border-[#a5b0ff] bg-[#707ef9]/80 text-white shadow-lg'
                          : 'border-white/25 bg-black/55 text-slate-200 hover:border-white/60'
                      }`}
                    >
                      <Move className="h-3 w-3 shrink-0" />
                      {layer.label}
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-[11px] text-slate-400">
            <span>
              Arrastra los controles sobre la vista previa o pega una imagen con{' '}
              <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-200">
                Ctrl+V
              </kbd>
            </span>
            <span className="tabular-nums text-slate-500">
              {activeFormat.width}×{activeFormat.height}px
            </span>
          </div>

          {compactHeader && (
            <button
              type="button"
              onClick={() => void handleExportPng()}
              disabled={exporting}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#707ef9] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#5e6df0] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {exporting
                ? 'Exportando PNG…'
                : `Descargar PNG (${activeFormat.width}×${activeFormat.height})`}
            </button>
          )}
        </div>

        {/* RIGHT COLUMN: INSPECTOR CONTROLS */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0c0d13] p-4 sm:p-5 space-y-5">
          {/* Match source selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Cargar partido oficial (logos, marcador y goleadores)
            </label>
            <select
              value={selectedMatchId}
              onChange={(e) => handleLoadMatch(e.target.value)}
              className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
            >
              <option value="">Personalizado / sin partido seleccionado</option>
              {selectableMatches.map((m) => {
                const h = teamById.get(m.homeTeamId)?.nombre ?? 'Local';
                const a = teamById.get(m.awayTeamId)?.nombre ?? 'Visita';
                const disc = DISCIPLINE_MAP[m.disciplineId]?.nombreCorto ?? m.disciplineId;
                return (
                  <option key={m.id} value={m.id}>
                    [{disc}] {h} {m.homeScore}–{m.awayScore} {a} ({m.fecha || m.status})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Inspector Sub-tabs */}
          <div className="grid grid-cols-4 gap-1 rounded-lg border border-white/[0.08] bg-[#06070b] p-1">
            {[
              { id: 'diseno' as ControlTab, label: 'Plantillas', icon: Palette },
              { id: 'fondo' as ControlTab, label: 'Foto Fondo', icon: ImageIcon },
              { id: 'contenido' as ControlTab, label: 'Datos', icon: Type },
              { id: 'capas' as ControlTab, label: 'Capas', icon: Layers },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-white/[0.1] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: TEMPLATES */}
          {activeTab === 'diseno' && (
            <div className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(Object.keys(GRAPHICS_TEMPLATES) as GraphicsTemplateId[]).map((tplId) => {
                  const tpl = GRAPHICS_TEMPLATES[tplId];
                  const active = studio.template === tplId;
                  return (
                    <button
                      key={tplId}
                      type="button"
                      onClick={() => handleTemplateChange(tplId)}
                      className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-[#707ef9] bg-[#707ef9]/12'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/[0.16]'
                      }`}
                    >
                      <span
                        className="mt-0.5 h-8 w-8 shrink-0 rounded-lg border border-white/15"
                        style={{
                          background: `linear-gradient(135deg, ${tpl.bgStartHex}, ${tpl.accentHex})`,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white">{tpl.name}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{tpl.tagline}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-[#a5b0ff]" />
                  Atajos rápidos de encabezado
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {[
                    'FINAL DEL PARTIDO',
                    'RESULTADO OFICIAL',
                    'DÍA DE PARTIDO',
                    'CAMPEÓN INTERCARRERAS',
                    'A LA FINAL',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setStudio((p) => ({ ...p, headline: preset }))}
                      className="rounded-md border border-white/[0.09] bg-[#07080d] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-[#707ef9]/60 hover:text-white"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BACKGROUND PHOTO */}
          {activeTab === 'fondo' && (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  applyPhotoFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  applyPhotoFile(e.dataTransfer.files?.[0]);
                }}
                className="rounded-xl border border-dashed border-white/[0.18] bg-[#07080d] p-5 text-center"
              >
                <Upload className="mx-auto h-6 w-6 text-[#a5b0ff]" />
                <p className="mt-2 text-xs font-semibold text-white">
                  Sube, arrastra o pega (Ctrl+V) tu fotografía de fondo
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Ideal para fotos del partido, celebración de equipo o cancha UFRO (PNG, JPG, WebP hasta 12 MB).
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.1] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/[0.16]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Seleccionar foto
                  </button>
                  {studio.backgroundPhotoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setStudio((p) => ({
                          ...p,
                          backgroundPhotoUrl: '',
                          bgZoom: 1,
                          bgOffsetX: 0,
                          bgOffsetY: 0,
                        }))
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Quitar fondo
                    </button>
                  )}
                </div>
                {uploadNotice && (
                  <p className="mt-2.5 text-[11px] font-medium text-[#a5b0ff]">{uploadNotice}</p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <span>Zoom de foto</span>
                    <span className="tabular-nums text-slate-400">{Math.round(studio.bgZoom * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={2.2}
                    step={0.05}
                    value={studio.bgZoom}
                    onChange={(e) => setStudio((p) => ({ ...p, bgZoom: Number(e.target.value) }))}
                    className="w-full accent-[#707ef9]"
                  />
                </label>

                <label className="space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <span>Oscurecimiento (contraste)</span>
                    <span className="tabular-nums text-slate-400">
                      {Math.round(studio.scrimOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.88}
                    step={0.02}
                    value={studio.scrimOpacity}
                    onChange={(e) =>
                      setStudio((p) => ({ ...p, scrimOpacity: Number(e.target.value) }))
                    }
                    className="w-full accent-[#707ef9]"
                  />
                </label>

                <label className="space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <span>Encuadre horizontal</span>
                    <span className="tabular-nums text-slate-400">{studio.bgOffsetX}%</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={2}
                    value={studio.bgOffsetX}
                    onChange={(e) =>
                      setStudio((p) => ({ ...p, bgOffsetX: Number(e.target.value) }))
                    }
                    className="w-full accent-[#707ef9]"
                  />
                </label>

                <label className="space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <span>Encuadre vertical</span>
                    <span className="tabular-nums text-slate-400">{studio.bgOffsetY}%</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={2}
                    value={studio.bgOffsetY}
                    onChange={(e) =>
                      setStudio((p) => ({ ...p, bgOffsetY: Number(e.target.value) }))
                    }
                    className="w-full accent-[#707ef9]"
                  />
                </label>

                <label className="space-y-1 text-xs text-slate-300 sm:col-span-2">
                  <div className="flex justify-between">
                    <span>Desenfoque de fondo</span>
                    <span className="tabular-nums text-slate-400">{studio.bgBlur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={studio.bgBlur}
                    onChange={(e) => setStudio((p) => ({ ...p, bgBlur: Number(e.target.value) }))}
                    className="w-full accent-[#707ef9]"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 3: CONTENT (SCORE, TEAMS, SCORERS, FOOTER) */}
          {activeTab === 'contenido' && (
            <div className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Titular principal</span>
                  <input
                    type="text"
                    value={studio.headline}
                    maxLength={32}
                    onChange={(e) => setStudio((p) => ({ ...p, headline: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Disciplina / Fase</span>
                  <input
                    type="text"
                    value={studio.subheadline}
                    maxLength={64}
                    onChange={(e) => setStudio((p) => ({ ...p, subheadline: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-[1fr_76px_76px_1fr]">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Equipo Local</span>
                  <input
                    type="text"
                    value={studio.homeTeamName}
                    maxLength={38}
                    onChange={(e) => setStudio((p) => ({ ...p, homeTeamName: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2.5 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Local</span>
                  <input
                    type="text"
                    value={studio.homeScore}
                    maxLength={4}
                    onChange={(e) => setStudio((p) => ({ ...p, homeScore: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2.5 py-2 text-center text-sm font-bold tabular-nums text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Visita</span>
                  <input
                    type="text"
                    value={studio.awayScore}
                    maxLength={4}
                    onChange={(e) => setStudio((p) => ({ ...p, awayScore: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2.5 py-2 text-center text-sm font-bold tabular-nums text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Equipo Visita</span>
                  <input
                    type="text"
                    value={studio.awayTeamName}
                    maxLength={38}
                    onChange={(e) => setStudio((p) => ({ ...p, awayTeamName: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2.5 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-400">
                  Nota de penales o sets (opcional)
                </span>
                <input
                  type="text"
                  value={studio.penaltyNote}
                  maxLength={42}
                  placeholder="Ej: Penales 4 - 3 · Sets 25-21, 25-19"
                  onChange={(e) => setStudio((p) => ({ ...p, penaltyNote: e.target.value }))}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-[#707ef9] focus:outline-none"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Goleadores Local (uno por línea)
                  </span>
                  <textarea
                    rows={4}
                    value={studio.homeScorers.join('\n')}
                    placeholder="M. Pérez 14', 52'&#10;J. Muñoz 71'"
                    onChange={(e) =>
                      setStudio((p) => ({
                        ...p,
                        homeScorers: e.target.value.split('\n').slice(0, 6),
                      }))
                    }
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] p-2.5 text-xs text-white placeholder:text-slate-600 focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Goleadores Visita (uno por línea)
                  </span>
                  <textarea
                    rows={4}
                    value={studio.awayScorers.join('\n')}
                    placeholder="C. Rojas 38'"
                    onChange={(e) =>
                      setStudio((p) => ({
                        ...p,
                        awayScorers: e.target.value.split('\n').slice(0, 6),
                      }))
                    }
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] p-2.5 text-xs text-white placeholder:text-slate-600 focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Pie izquierdo (fecha / recinto)</span>
                  <input
                    type="text"
                    value={studio.footerLeft}
                    maxLength={54}
                    onChange={(e) => setStudio((p) => ({ ...p, footerLeft: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Cuenta / Hashtag</span>
                  <input
                    type="text"
                    value={studio.footerRight}
                    maxLength={36}
                    onChange={(e) => setStudio((p) => ({ ...p, footerRight: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 4: LAYERS */}
          {activeTab === 'capas' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                {LAYER_ORDER.map((id) => {
                  const layer = studio.layers[id];
                  const isSel = selectedLayerId === id;
                  return (
                    <div
                      key={id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition ${
                        isSel
                          ? 'border-[#707ef9] bg-[#707ef9]/12'
                          : 'border-white/[0.08] bg-[#07080d]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedLayerId(id)}
                        className="flex flex-1 items-center gap-2 text-left text-xs font-semibold text-white"
                      >
                        <Sliders className="h-3.5 w-3.5 text-[#a5b0ff]" />
                        <span>{layer.label}</span>
                        <span className="ml-auto text-[11px] font-normal tabular-nums text-slate-400">
                          {Math.round(layer.scale * 100)}%
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateLayer(id, { visible: !layer.visible })}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-white/[0.08] hover:text-white"
                        title={layer.visible ? 'Ocultar capa' : 'Mostrar capa'}
                      >
                        {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  );
                })}
              </div>

              {activeLayer && (
                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#07080d] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">
                      Ajustes: {activeLayer.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateLayer(activeLayer.id, { x: 50 })}
                      className="text-[11px] font-semibold text-[#a5b0ff] hover:underline"
                    >
                      Centrar X
                    </button>
                  </div>

                  <label className="block space-y-1 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <span>Escala</span>
                      <span className="tabular-nums text-slate-400">
                        {Math.round(activeLayer.scale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1.45}
                      step={0.02}
                      value={activeLayer.scale}
                      onChange={(e) =>
                        updateLayer(activeLayer.id, {
                          scale: clampLayerScale(Number(e.target.value)),
                        })
                      }
                      className="w-full accent-[#707ef9]"
                    />
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-xs text-slate-300">
                      <div className="flex justify-between">
                        <span>Posición X</span>
                        <span className="tabular-nums text-slate-400">{activeLayer.x}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={90}
                        step={1}
                        value={activeLayer.x}
                        onChange={(e) =>
                          updateLayer(activeLayer.id, {
                            x: clampLayerCoord(Number(e.target.value)),
                          })
                        }
                        className="w-full accent-[#707ef9]"
                      />
                    </label>
                    <label className="space-y-1 text-xs text-slate-300">
                      <div className="flex justify-between">
                        <span>Posición Y</span>
                        <span className="tabular-nums text-slate-400">{activeLayer.y}%</span>
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={94}
                        step={1}
                        value={activeLayer.y}
                        onChange={(e) =>
                          updateLayer(activeLayer.id, {
                            y: clampLayerCoord(Number(e.target.value), 6, 95),
                          })
                        }
                        className="w-full accent-[#707ef9]"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
