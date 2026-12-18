import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutTemplate,
  Move,
  RotateCcw,
  Sliders,
  SplitSquareHorizontal,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import {
  applyScorePositionPreset,
  applyTemplatePreset,
  buildDefaultLayersForFormat,
  buildGraphicsStateFromMatch,
  clampLayerCoord,
  clampLayerScale,
  GRAPHICS_FONTS,
  GRAPHICS_FORMATS,
  GRAPHICS_TEMPLATES,
  renderGraphicsStudioCanvas,
  type GraphicsFontId,
  type GraphicsFormatId,
  type GraphicsLayerId,
  type GraphicsScoreMode,
  type GraphicsScorePresetId,
  type GraphicsScorersAlign,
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

type ControlTab = 'plantillas' | 'estilo' | 'fondo' | 'datos';

const SCORE_COLOR_SWATCHES = [
  { label: 'Blanco', hex: '#ffffff' },
  { label: 'Cian', hex: '#22e6ff' },
  { label: 'Marfil', hex: '#f5f4ee' },
  { label: 'Dorado', hex: '#f5c451' },
  { label: 'Carmesí', hex: '#ff2e5b' },
  { label: 'Negro', hex: '#09090b' },
];

const ACCENT_COLOR_SWATCHES = [
  { label: 'Carmesí', hex: '#d9043d' },
  { label: 'Rojo Póster', hex: '#b91c1c' },
  { label: 'Índigo UFRO', hex: '#4f5ef7' },
  { label: 'Cian', hex: '#0ea5e9' },
  { label: 'Verde', hex: '#15803d' },
  { label: 'Obsidiana', hex: '#09090b' },
];

const POSITION_PRESETS: Array<{ id: GraphicsScorePresetId; label: string }> = [
  { id: 'bottom', label: 'Abajo' },
  { id: 'center', label: 'Centro' },
  { id: 'top', label: 'Arriba' },
  { id: 'right', label: 'Derecha' },
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'corners', label: 'Esquinas' },
];

function TemplateMiniPreview({ id, accentHex }: { id: GraphicsTemplateId; accentHex: string }) {
  return (
    <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md border border-white/15 bg-[#12141c]">
      {id === 'fulltime_glow' && (
        <>
          <div
            className="absolute inset-x-0 bottom-0 h-8 opacity-90"
            style={{ background: `linear-gradient(to top, ${accentHex}, transparent)` }}
          />
          <div className="absolute inset-x-1 bottom-2.5 flex items-center justify-center gap-0.5 text-[9px] font-black text-white leading-none">
            <span>4</span>
            <span className="text-[4px] opacity-80">FT</span>
            <span>5</span>
          </div>
        </>
      )}
      {id === 'editorial_barca' && (
        <>
          <div className="absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-black/75 to-transparent" />
          <div className="absolute inset-x-1 bottom-2.5 text-center font-serif italic text-[10px] font-bold text-[#22e6ff] leading-none">
            0–3
          </div>
          <div className="absolute inset-x-2.5 bottom-1 h-0.5 bg-white/70" />
        </>
      )}
      {id === 'espacio_libre' && (
        <>
          <div className="absolute inset-x-0 top-1.5 text-center text-[4px] tracking-widest text-white/70">
            UFRO
          </div>
          <div className="absolute right-1.5 top-5 text-[9px] font-bold text-white/95 leading-none">
            1·3
          </div>
        </>
      )}
      {id === 'banda_color' && (
        <>
          <div
            className="absolute inset-x-0 bottom-0 h-5"
            style={{ backgroundColor: accentHex }}
          />
          <div className="absolute inset-x-0 bottom-4 text-center text-[5px] font-black text-white leading-none">
            FINAL
          </div>
          <div className="absolute inset-x-0 bottom-1 text-center text-[8px] font-bold text-white leading-none">
            46|37
          </div>
        </>
      )}
      {id === 'diagonal_monaco' && (
        <>
          <span className="absolute right-3 top-4 font-serif italic text-[10px] text-white leading-none">
            0
          </span>
          <span className="absolute right-1 top-2 font-serif italic text-[10px] text-white leading-none">
            1
          </span>
        </>
      )}
      {id === 'esquinas_libres' && (
        <>
          <span className="absolute left-1.5 top-1.5 font-serif italic text-[11px] text-white leading-none">
            2
          </span>
          <span className="absolute right-1.5 bottom-1.5 font-serif italic text-[11px] text-white leading-none">
            2
          </span>
        </>
      )}
    </div>
  );
}

export const MatchGraphicsStudio: React.FC<MatchGraphicsStudioProps> = ({
  state,
  initialMatchId = null,
  restrictToTeamId = null,
  compactHeader = false,
}) => {
  const teamById = useMemo(
    () => new Map<string, Team>(state.teams.map((t) => [t.id, t])),
    [state.teams]
  );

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
  const [activeTab, setActiveTab] = useState<ControlTab>('plantillas');
  const [selectedLayerId, setSelectedLayerId] = useState<GraphicsLayerId>('scoreboard');
  const [showLayerGuides, setShowLayerGuides] = useState<boolean>(true);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draggingLayerRef = useRef<GraphicsLayerId | null>(null);
  const renderSeqRef = useRef<number>(0);

  const activeLayerOrder = useMemo<GraphicsLayerId[]>(
    () =>
      studio.scoreMode === 'split'
        ? ['header', 'homeScore', 'awayScore', 'scorers', 'footer']
        : ['header', 'scoreboard', 'scorers', 'footer'],
    [studio.scoreMode]
  );

  // Keep selectedLayerId valid when switching between unified & split score modes
  useEffect(() => {
    if (!activeLayerOrder.includes(selectedLayerId)) {
      setSelectedLayerId(studio.scoreMode === 'split' ? 'homeScore' : 'scoreboard');
    }
  }, [activeLayerOrder, selectedLayerId, studio.scoreMode]);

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
        fontId: prev.fontId,
        scoreItalic: prev.scoreItalic,
        scoreMode: prev.scoreMode,
        scoreColorHex: prev.scoreColorHex,
        accentColorHex: prev.accentColorHex,
        backgroundPhotoUrl: prev.backgroundPhotoUrl,
        bgZoom: prev.bgZoom,
        bgOffsetX: prev.bgOffsetX,
        bgOffsetY: prev.bgOffsetY,
        bgBlur: prev.bgBlur,
        scrimOpacity: prev.scrimOpacity,
        bottomFadeStrength: prev.bottomFadeStrength,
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
        fontId: prev.fontId,
        scoreItalic: prev.scoreItalic,
        scoreMode: prev.scoreMode,
        scoreColorHex: prev.scoreColorHex,
        accentColorHex: prev.accentColorHex,
        backgroundPhotoUrl: prev.backgroundPhotoUrl,
        bgZoom: prev.bgZoom,
        bgOffsetX: prev.bgOffsetX,
        bgOffsetY: prev.bgOffsetY,
        bgBlur: prev.bgBlur,
        scrimOpacity: prev.scrimOpacity,
        bottomFadeStrength: prev.bottomFadeStrength,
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
    setStudio((prev) => applyTemplatePreset(prev, nextTemplate));
  };

  const handleFontChange = (nextFont: GraphicsFontId) => {
    const fontMeta = GRAPHICS_FONTS[nextFont];
    setStudio((prev) => ({
      ...prev,
      fontId: nextFont,
      scoreItalic: fontMeta.supportsItalic ? fontMeta.defaultItalic : false,
    }));
  };

  const handleScoreModeChange = (mode: GraphicsScoreMode) => {
    setStudio((prev) => ({ ...prev, scoreMode: mode }));
    setSelectedLayerId(mode === 'split' ? 'homeScore' : 'scoreboard');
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

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const draggingId = draggingLayerRef.current;
    const stageEl = stageRef.current;
    if (!draggingId || !stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = clampLayerCoord(((e.clientX - rect.left) / rect.width) * 100, 6, 94);
    const yPct = clampLayerCoord(((e.clientY - rect.top) / rect.height) * 100, 5, 95);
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
      const slug = `${studio.homeSigla || studio.homeTeamName}-vs-${studio.awaySigla || studio.awayTeamName}`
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
  const activeFontMeta = GRAPHICS_FONTS[studio.fontId];
  const stageAspectClass = studio.format === 'story_9_16' ? 'aspect-[9/16]' : 'aspect-[3/4]';
  const stageMaxWidthClass = studio.format === 'story_9_16' ? 'max-w-[330px]' : 'max-w-[395px]';

  const getHandleLabel = (layerId: GraphicsLayerId): string => {
    if (layerId === 'homeScore') return `${studio.homeSigla || 'LOC'} (${studio.homeScore || '0'})`;
    if (layerId === 'awayScore') return `${studio.awaySigla || 'VIS'} (${studio.awayScore || '0'})`;
    return studio.layers[layerId].label;
  };

  return (
    <div className="space-y-5">
      {!compactHeader && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <p className="text-xs font-medium text-[#a5b0ff]">
              Estudio Gráfico Editorial · Intercarreras {state.temporada}
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">
              Editor Minimalista de Gráficas
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Pega una fotografía (Ctrl+V) o súbela, elige plantilla, tipografía y ubica cada resultado libremente sobre el lienzo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleExportPng()}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#707ef9] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#5e6df0] disabled:opacity-60 cursor-pointer whitespace-nowrap"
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
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#707ef9] text-white'
                        : 'text-zinc-400 hover:text-white'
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
                className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/[0.07] cursor-pointer"
                title="Mostrar u ocultar controles de arrastre"
              >
                <Move className="h-3.5 w-3.5 text-[#a5b0ff]" />
                {showLayerGuides ? 'Guías' : 'Vista limpia'}
              </button>
              <button
                type="button"
                onClick={handleResetLayout}
                className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/[0.07] cursor-pointer"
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
                activeLayerOrder.map((layerId) => {
                  const layer = studio.layers[layerId];
                  if (!layer.visible) return null;
                  if (
                    layerId === 'scorers' &&
                    studio.homeScorers.every((s) => !s.trim()) &&
                    studio.awayScorers.every((s) => !s.trim())
                  ) {
                    return null;
                  }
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
                          // Fallback to stage listeners
                        }
                        draggingLayerRef.current = layerId;
                        setSelectedLayerId(layerId);
                      }}
                      style={{
                        left: `${layer.x}%`,
                        top: `${layer.y}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute z-10 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold backdrop-blur-md transition cursor-grab active:cursor-grabbing whitespace-nowrap ${
                        isSelected
                          ? 'border-[#a5b0ff] bg-[#707ef9]/80 text-white shadow-lg'
                          : 'border-white/25 bg-black/55 text-zinc-200 hover:border-white/60'
                      }`}
                    >
                      <Move className="h-3 w-3 shrink-0" />
                      {getHandleLabel(layerId)}
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-[11px] text-zinc-400">
            <span>
              Arrastra los bloques o pega tu foto con{' '}
              <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-200">
                Ctrl+V
              </kbd>
            </span>
            <span className="tabular-nums text-zinc-500">
              {activeFormat.width}×{activeFormat.height}px
            </span>
          </div>

          {compactHeader && (
            <button
              type="button"
              onClick={() => void handleExportPng()}
              disabled={exporting}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#707ef9] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#5e6df0] disabled:opacity-60 cursor-pointer"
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
            <label className="text-xs font-medium text-zinc-400">
              Partido oficial (carga escudos, siglas, resultado y goleadores)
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
              { id: 'plantillas' as ControlTab, label: 'Plantillas', icon: LayoutTemplate },
              { id: 'estilo' as ControlTab, label: 'Estilo y Posición', icon: Type },
              { id: 'fondo' as ControlTab, label: 'Foto', icon: ImageIcon },
              { id: 'datos' as ControlTab, label: 'Datos', icon: Sliders },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-semibold transition cursor-pointer ${
                    isActive
                      ? 'bg-white/[0.1] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: MINIMALIST REFERENCE TEMPLATES */}
          {activeTab === 'plantillas' && (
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
                      className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-[#707ef9] bg-[#707ef9]/12'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/[0.16]'
                      }`}
                    >
                      <TemplateMiniPreview id={tplId} accentHex={tpl.defaultAccentColorHex} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">{tpl.name}</div>
                        <div className="mt-0.5 text-[11px] text-zinc-400 leading-snug">
                          {tpl.tagline}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Color de acento / banda / degradado */}
              <div className="space-y-3 border-t border-white/[0.08] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-300">
                    Color de acento / franja / degradado
                  </span>
                  <div className="flex items-center gap-1.5">
                    {ACCENT_COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        onClick={() => setStudio((p) => ({ ...p, accentColorHex: swatch.hex }))}
                        style={{ backgroundColor: swatch.hex }}
                        className={`h-6 w-6 rounded-full border transition cursor-pointer ${
                          studio.accentColorHex.toLowerCase() === swatch.hex.toLowerCase()
                            ? 'border-white scale-110 ring-2 ring-[#707ef9]'
                            : 'border-white/25 hover:scale-105'
                        }`}
                      />
                    ))}
                    <label
                      title="Color personalizado"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-white/5 text-[10px] text-zinc-300 cursor-pointer overflow-hidden"
                    >
                      <input
                        type="color"
                        value={studio.accentColorHex}
                        onChange={(e) =>
                          setStudio((p) => ({ ...p, accentColorHex: e.target.value }))
                        }
                        className="h-8 w-8 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                </div>

                {GRAPHICS_TEMPLATES[studio.template].backdropStyle !== 'solid_band' && (
                  <label className="block space-y-1 text-xs text-zinc-300">
                    <div className="flex justify-between">
                      <span>Intensidad de degradado inferior</span>
                      <span className="tabular-nums text-zinc-400">
                        {Math.round(studio.bottomFadeStrength * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={studio.bottomFadeStrength}
                      onChange={(e) =>
                        setStudio((p) => ({ ...p, bottomFadeStrength: Number(e.target.value) }))
                      }
                      className="w-full accent-[#707ef9]"
                    />
                  </label>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: TYPOGRAPHY, SCORE COLOR & FREE RESULT POSITIONING */}
          {activeTab === 'estilo' && (
            <div className="space-y-5">
              {/* Font picker with real visual specimens */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-300">Tipografía del resultado</span>
                  {activeFontMeta.supportsItalic && (
                    <button
                      type="button"
                      onClick={() => setStudio((p) => ({ ...p, scoreItalic: !p.scoreItalic }))}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                        studio.scoreItalic
                          ? 'border-[#707ef9] bg-[#707ef9]/20 text-white'
                          : 'border-white/[0.1] bg-white/[0.03] text-zinc-400 hover:text-white'
                      }`}
                    >
                      Cursiva: {studio.scoreItalic ? 'Sí' : 'No'}
                    </button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(Object.keys(GRAPHICS_FONTS) as GraphicsFontId[]).map((fontId) => {
                    const f = GRAPHICS_FONTS[fontId];
                    const active = studio.fontId === fontId;
                    return (
                      <button
                        key={fontId}
                        type="button"
                        onClick={() => handleFontChange(fontId)}
                        className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                          active
                            ? 'border-[#707ef9] bg-[#707ef9]/14'
                            : 'border-white/[0.08] bg-[#07080d] hover:border-white/[0.18]'
                        }`}
                      >
                        <div
                          className="text-xl leading-none text-white"
                          style={{
                            fontFamily: f.scoreFamily,
                            fontWeight: f.scoreWeight,
                            fontStyle: f.defaultItalic ? 'italic' : 'normal',
                          }}
                        >
                          4–1
                        </div>
                        <div className="mt-1.5 text-xs font-medium text-zinc-200">{f.name}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Score text color & visual toggles */}
              <div className="space-y-3 border-t border-white/[0.08] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-300">Color de los números</span>
                  <div className="flex items-center gap-1.5">
                    {SCORE_COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        onClick={() => setStudio((p) => ({ ...p, scoreColorHex: swatch.hex }))}
                        style={{ backgroundColor: swatch.hex }}
                        className={`h-6 w-6 rounded-full border transition cursor-pointer ${
                          studio.scoreColorHex.toLowerCase() === swatch.hex.toLowerCase()
                            ? 'border-[#707ef9] scale-110 ring-2 ring-[#707ef9]'
                            : 'border-white/30 hover:scale-105'
                        }`}
                      />
                    ))}
                    <label
                      title="Color personalizado"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-white/5 cursor-pointer overflow-hidden"
                    >
                      <input
                        type="color"
                        value={studio.scoreColorHex}
                        onChange={(e) =>
                          setStudio((p) => ({ ...p, scoreColorHex: e.target.value }))
                        }
                        className="h-8 w-8 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: 'Escudos',
                      active: studio.showCrests,
                      toggle: () => setStudio((p) => ({ ...p, showCrests: !p.showCrests })),
                    },
                    {
                      label: 'Siglas',
                      active: studio.showSiglas,
                      toggle: () => setStudio((p) => ({ ...p, showSiglas: !p.showSiglas })),
                    },
                    {
                      label: 'Nombres',
                      active: studio.showTeamNames,
                      toggle: () => setStudio((p) => ({ ...p, showTeamNames: !p.showTeamNames })),
                    },
                    {
                      label: 'Sombra',
                      active: studio.textShadow,
                      toggle: () => setStudio((p) => ({ ...p, textShadow: !p.textShadow })),
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.toggle}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        item.active
                          ? 'border-[#707ef9] bg-[#707ef9]/20 text-white'
                          : 'border-white/[0.08] bg-[#07080d] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Score placement mode + 1-click presets */}
              <div className="space-y-3 border-t border-white/[0.08] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <SplitSquareHorizontal className="h-3.5 w-3.5 text-[#a5b0ff]" />
                    Ubicación de resultados
                  </span>
                  <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#06070b] p-0.5">
                    <button
                      type="button"
                      onClick={() => handleScoreModeChange('unified')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                        studio.scoreMode === 'unified'
                          ? 'bg-white/[0.12] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Unido
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScoreModeChange('split')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                        studio.scoreMode === 'split'
                          ? 'bg-[#707ef9] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Local y Visita libres
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {POSITION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setStudio((p) => applyScorePositionPreset(p, preset.id))}
                      className="rounded-lg border border-white/[0.08] bg-[#07080d] px-2 py-1.5 text-[11px] font-medium text-zinc-300 hover:border-[#707ef9]/60 hover:text-white transition cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Active layers & fine tuning */}
                <div className="space-y-1.5 pt-1">
                  {activeLayerOrder.map((id) => {
                    const layer = studio.layers[id];
                    const isSel = selectedLayerId === id;
                    return (
                      <div
                        key={id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 transition ${
                          isSel
                            ? 'border-[#707ef9] bg-[#707ef9]/12'
                            : 'border-white/[0.08] bg-[#07080d]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedLayerId(id)}
                          className="flex flex-1 items-center gap-2 text-left text-xs font-medium text-white cursor-pointer"
                        >
                          <span>{getHandleLabel(id)}</span>
                          <span className="ml-auto text-[11px] tabular-nums text-zinc-400">
                            {Math.round(layer.scale * 100)}%
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateLayer(id, { visible: !layer.visible })}
                          className="rounded-md p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                          title={layer.visible ? 'Ocultar capa' : 'Mostrar capa'}
                        >
                          {layer.visible ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {activeLayer && (
                  <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#07080d] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">
                        Ajuste fino: {getHandleLabel(activeLayer.id)}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateLayer(activeLayer.id, { x: 50 })}
                        className="text-[11px] font-medium text-[#a5b0ff] hover:underline cursor-pointer"
                      >
                        Centrar X
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="space-y-1 text-[11px] text-zinc-300">
                        <div className="flex justify-between">
                          <span>Tamaño</span>
                          <span className="tabular-nums text-zinc-400">
                            {Math.round(activeLayer.scale * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.6}
                          max={1.5}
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
                      <label className="space-y-1 text-[11px] text-zinc-300">
                        <div className="flex justify-between">
                          <span>Eje X</span>
                          <span className="tabular-nums text-zinc-400">{activeLayer.x}%</span>
                        </div>
                        <input
                          type="range"
                          min={6}
                          max={94}
                          step={1}
                          value={activeLayer.x}
                          onChange={(e) =>
                            updateLayer(activeLayer.id, {
                              x: clampLayerCoord(Number(e.target.value), 6, 94),
                            })
                          }
                          className="w-full accent-[#707ef9]"
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-zinc-300">
                        <div className="flex justify-between">
                          <span>Eje Y</span>
                          <span className="tabular-nums text-zinc-400">{activeLayer.y}%</span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={95}
                          step={1}
                          value={activeLayer.y}
                          onChange={(e) =>
                            updateLayer(activeLayer.id, {
                              y: clampLayerCoord(Number(e.target.value), 5, 95),
                            })
                          }
                          className="w-full accent-[#707ef9]"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: BACKGROUND PHOTO */}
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
                <p className="mt-1 text-[11px] text-zinc-400">
                  La fotografía ocupa todo el lienzo sin cajas encima para un resultado editorial limpio.
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.1] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/[0.16] cursor-pointer"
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Quitar foto
                    </button>
                  )}
                </div>
                {uploadNotice && (
                  <p className="mt-2.5 text-[11px] font-medium text-[#a5b0ff]">{uploadNotice}</p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs text-zinc-300">
                  <div className="flex justify-between">
                    <span>Zoom de foto</span>
                    <span className="tabular-nums text-zinc-400">
                      {Math.round(studio.bgZoom * 100)}%
                    </span>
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

                <label className="space-y-1 text-xs text-zinc-300">
                  <div className="flex justify-between">
                    <span>Oscurecimiento global</span>
                    <span className="tabular-nums text-zinc-400">
                      {Math.round(studio.scrimOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.75}
                    step={0.02}
                    value={studio.scrimOpacity}
                    onChange={(e) =>
                      setStudio((p) => ({ ...p, scrimOpacity: Number(e.target.value) }))
                    }
                    className="w-full accent-[#707ef9]"
                  />
                </label>

                <label className="space-y-1 text-xs text-zinc-300">
                  <div className="flex justify-between">
                    <span>Encuadre horizontal</span>
                    <span className="tabular-nums text-zinc-400">{studio.bgOffsetX}%</span>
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

                <label className="space-y-1 text-xs text-zinc-300">
                  <div className="flex justify-between">
                    <span>Encuadre vertical</span>
                    <span className="tabular-nums text-zinc-400">{studio.bgOffsetY}%</span>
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

                <label className="space-y-1 text-xs text-zinc-300 sm:col-span-2">
                  <div className="flex justify-between">
                    <span>Desenfoque</span>
                    <span className="tabular-nums text-zinc-400">{studio.bgBlur}px</span>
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

          {/* TAB 4: MATCH DATA, SIGLAS & SCORERS */}
          {activeTab === 'datos' && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap gap-1.5">
                {['FINAL', 'FULL TIME', 'MEDIO TIEMPO', 'CAMPEÓN', 'EN VIVO'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setStudio((p) => ({ ...p, headline: preset }))}
                    className="rounded-md border border-white/[0.09] bg-[#07080d] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-[#707ef9]/60 hover:text-white cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">Estado / Titular</span>
                  <input
                    type="text"
                    value={studio.headline}
                    maxLength={28}
                    onChange={(e) => setStudio((p) => ({ ...p, headline: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">Disciplina / Fase</span>
                  <input
                    type="text"
                    value={studio.subheadline}
                    maxLength={48}
                    onChange={(e) => setStudio((p) => ({ ...p, subheadline: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-[1fr_68px_64px_64px_68px_1fr]">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">Local</span>
                  <input
                    type="text"
                    value={studio.homeTeamName}
                    maxLength={32}
                    onChange={(e) => setStudio((p) => ({ ...p, homeTeamName: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2.5 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">Sigla</span>
                  <input
                    type="text"
                    value={studio.homeSigla}
                    maxLength={5}
                    onChange={(e) =>
                      setStudio((p) => ({ ...p, homeSigla: e.target.value.toUpperCase() }))
                    }
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2 py-2 text-center text-xs font-semibold uppercase text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">Goles</span>
                  <input
                    type="text"
                    value={studio.homeScore}
                    maxLength={3}
                    onChange={(e) => setStudio((p) => ({ ...p, homeScore: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2 py-2 text-center text-sm font-bold tabular-nums text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">Goles</span>
                  <input
                    type="text"
                    value={studio.awayScore}
                    maxLength={3}
                    onChange={(e) => setStudio((p) => ({ ...p, awayScore: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2 py-2 text-center text-sm font-bold tabular-nums text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">Sigla</span>
                  <input
                    type="text"
                    value={studio.awaySigla}
                    maxLength={5}
                    onChange={(e) =>
                      setStudio((p) => ({ ...p, awaySigla: e.target.value.toUpperCase() }))
                    }
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2 py-2 text-center text-xs font-semibold uppercase text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">Visita</span>
                  <input
                    type="text"
                    value={studio.awayTeamName}
                    maxLength={32}
                    onChange={(e) => setStudio((p) => ({ ...p, awayTeamName: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-2.5 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
              </div>

              <div className="space-y-2 border-t border-white/[0.08] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-300">
                    Goleadores / Anotadores
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateLayer('scorers', { visible: !studio.layers.scorers.visible })
                      }
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                        studio.layers.scorers.visible
                          ? 'border-[#707ef9] bg-[#707ef9]/20 text-white'
                          : 'border-white/[0.08] bg-[#07080d] text-zinc-400'
                      }`}
                    >
                      {studio.layers.scorers.visible ? 'Visibles' : 'Ocultos'}
                    </button>
                    <div className="inline-flex rounded-md border border-white/[0.08] bg-[#06070b] p-0.5">
                      {(
                        [
                          { id: 'left' as GraphicsScorersAlign, icon: AlignLeft, title: 'Izquierda' },
                          { id: 'split' as GraphicsScorersAlign, icon: AlignCenter, title: 'Divididos' },
                          { id: 'right' as GraphicsScorersAlign, icon: AlignRight, title: 'Derecha' },
                        ]
                      ).map((opt) => {
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.title}
                            onClick={() => setStudio((p) => ({ ...p, scorersAlign: opt.id }))}
                            className={`rounded p-1 transition cursor-pointer ${
                              studio.scorersAlign === opt.id
                                ? 'bg-white/[0.14] text-white'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <textarea
                    rows={3}
                    value={studio.homeScorers.join('\n')}
                    placeholder="Goleadores Local (ej: M. Pérez 14')"
                    onChange={(e) => {
                      const next = e.target.value.split('\n').slice(0, 6);
                      setStudio((p) => ({
                        ...p,
                        homeScorers: next,
                        layers: {
                          ...p.layers,
                          scorers: {
                            ...p.layers.scorers,
                            visible:
                              next.some((s) => s.trim()) ||
                              p.awayScorers.some((s) => s.trim())
                                ? true
                                : p.layers.scorers.visible,
                          },
                        },
                      }));
                    }}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] p-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-[#707ef9] focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    value={studio.awayScorers.join('\n')}
                    placeholder="Goleadores Visita (ej: C. Rojas 38')"
                    onChange={(e) => {
                      const next = e.target.value.split('\n').slice(0, 6);
                      setStudio((p) => ({
                        ...p,
                        awayScorers: next,
                        layers: {
                          ...p.layers,
                          scorers: {
                            ...p.layers.scorers,
                            visible:
                              next.some((s) => s.trim()) ||
                              p.homeScorers.some((s) => s.trim())
                                ? true
                                : p.layers.scorers.visible,
                          },
                        },
                      }));
                    }}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] p-2.5 text-xs text-white placeholder:text-zinc-600 focus:border-[#707ef9] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">
                    Penales o sets (opcional)
                  </span>
                  <input
                    type="text"
                    value={studio.penaltyNote}
                    maxLength={36}
                    placeholder="Ej: Penales 4 - 3"
                    onChange={(e) => setStudio((p) => ({ ...p, penaltyNote: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-400">Cuenta / Firma</span>
                  <input
                    type="text"
                    value={studio.footerRight}
                    maxLength={32}
                    onChange={(e) => setStudio((p) => ({ ...p, footerRight: e.target.value }))}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#06070b] px-3 py-2 text-xs text-white focus:border-[#707ef9] focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
