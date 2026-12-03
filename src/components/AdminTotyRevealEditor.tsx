import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { DISCIPLINES, DISCIPLINE_MAP } from '../data/ufroSeed';
import { sanitizeSvgMarkup } from '../domain/crestProcessor';
import {
  buildTotyRevealLineupForDiscipline,
  DEFAULT_TOTY_REVEAL_BLANK_CARDS,
  DEFAULT_TOTY_REVEAL_CONFIG,
  isRenderableRevealCardImage,
  isTotyRevealPublic,
  MAX_TOTY_PLAYER_CARD_DATA_URL_LENGTH,
  MAX_TOTY_REVEAL_BLANK_CARDS,
  MIN_TOTY_REVEAL_BLANK_CARDS,
  normalizeTotyRevealConfig,
} from '../domain/totyRevealEngine';
import type {
  DisciplineId,
  TotyRevealBlankCard,
  TotyRevealCardAccent,
  TotyRevealConfig,
  TournamentState,
} from '../types/tournament';
import { TotyBlankCardArtwork, TotyWinnerCollectorCard } from './TotyRevealCard';

interface AdminTotyRevealEditorProps {
  state: TournamentState;
  config?: TotyRevealConfig;
  onSaveConfig: (config: TotyRevealConfig) => Promise<void>;
  onUploadPlayerCard?: (playerId: string, imageDataUrl: string) => Promise<string>;
  onDeletePlayerCard?: (playerId: string) => Promise<void>;
  onOpenTotyReveal?: () => void;
}

const ACCENT_OPTIONS: Array<{ value: TotyRevealCardAccent; label: string }> = [
  { value: 'ice', label: 'Hielo' },
  { value: 'cobalt', label: 'Cobalto' },
  { value: 'gold', label: 'Oro' },
  { value: 'obsidian', label: 'Obsidiana' },
];

/**
 * Processes an uploaded TOTY card image while strictly preserving PNG/WebP transparency.
 * Never flattens transparent card shields onto an opaque JPEG background.
 */
async function processTransparentCardImageFile(
  file: File,
  options: { maxW: number; maxH: number; maxLength: number }
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  const mime = (file.type || '').toLowerCase();
  const isSvg = mime === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

  if (isSvg) {
    const raw = await file.text();
    const sanitized = sanitizeSvgMarkup(raw);
    if (!sanitized.ok || !sanitized.dataUrl) {
      return { ok: false, error: sanitized.error || 'SVG inválido.' };
    }
    if (sanitized.dataUrl.length > options.maxLength) {
      return { ok: false, error: 'El SVG supera el peso máximo permitido.' };
    }
    return { ok: true, dataUrl: sanitized.dataUrl };
  }

  if (!/^image\/(png|webp|jpeg|jpg)$/.test(mime)) {
    return {
      ok: false,
      error: 'Sube una imagen PNG, WebP, JPG o SVG para la carta TOTY.',
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = objectUrl;
    });

    const renderScaled = (scaleFactor: number): HTMLCanvasElement | null => {
      const targetMaxW = Math.max(120, Math.round(options.maxW * scaleFactor));
      const targetMaxH = Math.max(160, Math.round(options.maxH * scaleFactor));
      const scale = Math.min(1, targetMaxW / img.width, targetMaxH / img.height);
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      return canvas;
    };

    const primaryCanvas = renderScaled(1);
    if (!primaryCanvas) {
      return { ok: false, error: 'Tu navegador no pudo procesar la imagen.' };
    }

    // Prefer alpha-preserving WebP with progressive quality steps
    const webpProbe = primaryCanvas.toDataURL('image/webp', 0.9);
    const supportsWebp = webpProbe.startsWith('data:image/webp');

    if (supportsWebp) {
      if (webpProbe.length <= options.maxLength) {
        return { ok: true, dataUrl: webpProbe };
      }
      for (const quality of [0.84, 0.76, 0.68, 0.58]) {
        const candidate = primaryCanvas.toDataURL('image/webp', quality);
        if (candidate.length <= options.maxLength) {
          return { ok: true, dataUrl: candidate };
        }
      }
      // Step down dimensions slightly while keeping transparency
      for (const scaleFactor of [0.78, 0.62]) {
        const smaller = renderScaled(scaleFactor);
        if (!smaller) continue;
        const candidate = smaller.toDataURL('image/webp', 0.78);
        if (candidate.length <= options.maxLength) {
          return { ok: true, dataUrl: candidate };
        }
      }
    } else {
      // Fallback: alpha-preserving PNG (progressive downscale if needed)
      for (const scaleFactor of [1, 0.75, 0.55, 0.42]) {
        const canvas = scaleFactor === 1 ? primaryCanvas : renderScaled(scaleFactor);
        if (!canvas) continue;
        const candidate = canvas.toDataURL('image/png');
        if (candidate.length <= options.maxLength) {
          return { ok: true, dataUrl: candidate };
        }
      }
    }

    return {
      ok: false,
      error: 'La imagen sigue siendo muy pesada. Prueba con un archivo más liviano.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error procesando la imagen de la carta.',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function AdminTotyRevealEditor({
  state,
  config,
  onSaveConfig,
  onUploadPlayerCard,
  onDeletePlayerCard,
  onOpenTotyReveal,
}: AdminTotyRevealEditorProps) {
  const persistedConfig = useMemo(() => normalizeTotyRevealConfig(config), [config]);
  const revealIsPublic = isTotyRevealPublic(persistedConfig);

  const [draft, setDraft] = useState<TotyRevealConfig>(() => normalizeTotyRevealConfig(config));
  const [selectedCardId, setSelectedCardId] = useState<string>(
    () => normalizeTotyRevealConfig(config).blankCards[0]?.id ?? 'toty-blank-arq'
  );
  const [saving, setSaving] = useState(false);
  const [togglingPublic, setTogglingPublic] = useState(false);
  const [visibilityFeedback, setVisibilityFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Per-player custom cards manager state
  const [cardsDisciplineId, setCardsDisciplineId] = useState<DisciplineId>('f7-h-1');
  const [busyPlayerId, setBusyPlayerId] = useState<string | null>(null);
  const [playerCardsFeedback, setPlayerCardsFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const normalized = normalizeTotyRevealConfig(config);
    setDraft(normalized);
    setSelectedCardId((prev) =>
      normalized.blankCards.some((c) => c.id === prev)
        ? prev
        : normalized.blankCards[0]?.id ?? ''
    );
  }, [config]);

  const handleTogglePublicVisibility = async () => {
    if (togglingPublic) return;
    const nextIsPublic = !revealIsPublic;
    setTogglingPublic(true);
    setVisibilityFeedback(null);
    try {
      await onSaveConfig({
        ...persistedConfig,
        isPublic: nextIsPublic,
      });
      setDraft((prev) => ({ ...prev, isPublic: nextIsPublic }));
      setVisibilityFeedback({
        tone: 'success',
        text: nextIsPublic
          ? 'Revelación TOTY publicada: ahora cualquier visitante puede entrar a /toty desde la portada o enlace directo.'
          : 'Revelación TOTY en modo privado: solo administradores y moderadores pueden acceder a /toty.',
      });
    } catch (err) {
      setVisibilityFeedback({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo actualizar la visibilidad pública de la revelación TOTY.',
      });
    } finally {
      setTogglingPublic(false);
    }
  };

  const lineupsByDiscipline = useMemo(() => {
    const map = {} as Record<DisciplineId, ReturnType<typeof buildTotyRevealLineupForDiscipline>>;
    for (const disc of DISCIPLINES) {
      map[disc.id] = buildTotyRevealLineupForDiscipline({
        disciplineId: disc.id,
        sportType: disc.sportType,
        ballots: state.totyBallots,
        players: state.players,
        teams: state.teams,
        matches: state.matches,
        totyConfig: state.totyConfigs?.[disc.id] ?? null,
        playerCardImages: state.totyPlayerCards,
      });
    }
    return map;
  }, [
    state.totyBallots,
    state.players,
    state.teams,
    state.matches,
    state.totyConfigs,
    state.totyPlayerCards,
  ]);

  const activeDisciplineLineup = lineupsByDiscipline[cardsDisciplineId];
  const activeDisciplineMeta = DISCIPLINE_MAP[cardsDisciplineId];

  const overallCoverage = useMemo(() => {
    let totalWinners = 0;
    let withCustom = 0;
    for (const disc of DISCIPLINES) {
      const lineup = lineupsByDiscipline[disc.id];
      for (const card of lineup.cards) {
        if (card.player) {
          totalWinners += 1;
          if (card.customCardUrl) withCustom += 1;
        }
      }
    }
    return { totalWinners, withCustom };
  }, [lineupsByDiscipline]);

  const handleUploadPerPlayerCard = async (
    playerId: string,
    playerFullName: string,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadPlayerCard) return;

    setBusyPlayerId(playerId);
    setPlayerCardsFeedback(null);
    try {
      const processed = await processTransparentCardImageFile(file, {
        maxW: 720,
        maxH: 960,
        maxLength: MAX_TOTY_PLAYER_CARD_DATA_URL_LENGTH,
      });
      if (!processed.ok) {
        setPlayerCardsFeedback({ tone: 'error', text: processed.error });
        return;
      }
      await onUploadPlayerCard(playerId, processed.dataUrl);
      setPlayerCardsFeedback({
        tone: 'success',
        text: `Carta personalizada guardada para ${playerFullName}. Ya está activa en /toty.`,
      });
    } catch (err) {
      setPlayerCardsFeedback({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : `No se pudo guardar la carta de ${playerFullName}.`,
      });
    } finally {
      setBusyPlayerId(null);
    }
  };

  const handleRemovePerPlayerCard = async (playerId: string, playerFullName: string) => {
    if (!onDeletePlayerCard) return;
    setBusyPlayerId(playerId);
    setPlayerCardsFeedback(null);
    try {
      await onDeletePlayerCard(playerId);
      setPlayerCardsFeedback({
        tone: 'success',
        text: `Se quitó la carta personalizada de ${playerFullName}. Volverá a usar la plantilla TOTY VACIO.`,
      });
    } catch (err) {
      setPlayerCardsFeedback({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : `No se pudo quitar la carta de ${playerFullName}.`,
      });
    } finally {
      setBusyPlayerId(null);
    }
  };

  const activeCard =
    draft.blankCards.find((c) => c.id === selectedCardId) ?? draft.blankCards[0] ?? null;

  const updateCard = (cardId: string, patch: Partial<TotyRevealBlankCard>) => {
    setFeedback(null);
    setDraft((prev) => ({
      ...prev,
      blankCards: prev.blankCards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
    }));
  };

  const handleAddCard = () => {
    if (draft.blankCards.length >= MAX_TOTY_REVEAL_BLANK_CARDS) return;
    setFeedback(null);
    const nextIdx = draft.blankCards.length + 1;
    const newCard: TotyRevealBlankCard = {
      id: `toty-blank-${Date.now().toString(36)}-${nextIdx}`,
      label: `TOTY · 0${nextIdx}`,
      subtitle: 'Carta Especial UFRO',
      positionTag: 'TOTY',
      accentTone: nextIdx % 2 === 0 ? 'cobalt' : 'ice',
    };
    setDraft((prev) => ({
      ...prev,
      blankCards: [...prev.blankCards, newCard],
    }));
    setSelectedCardId(newCard.id);
  };

  const handleRemoveCard = (cardId: string) => {
    if (draft.blankCards.length <= MIN_TOTY_REVEAL_BLANK_CARDS) return;
    setFeedback(null);
    setDraft((prev) => {
      const remaining = prev.blankCards.filter((c) => c.id !== cardId);
      if (selectedCardId === cardId) {
        setSelectedCardId(remaining[0]?.id ?? '');
      }
      return { ...prev, blankCards: remaining };
    });
  };

  const handleMoveCard = (cardId: string, direction: -1 | 1) => {
    setFeedback(null);
    setDraft((prev) => {
      const idx = prev.blankCards.findIndex((c) => c.id === cardId);
      if (idx === -1) return prev;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.blankCards.length) return prev;
      const next = [...prev.blankCards];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return { ...prev, blankCards: next };
    });
  };

  const handleUploadCardImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeCard) return;

    setUploadingImage(true);
    setFeedback(null);
    try {
      const res = await processTransparentCardImageFile(file, {
        maxW: 480,
        maxH: 640,
        maxLength: 195_000,
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error });
        return;
      }
      updateCard(activeCard.id, { customImageUrl: res.dataUrl });
      setFeedback({
        tone: 'success',
        text: 'Arte cargado en vista previa. Presiona "Guardar cartas de intro" para sincronizarlo en la nube.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleResetDefaults = () => {
    setFeedback(null);
    const fresh: TotyRevealConfig = {
      ...DEFAULT_TOTY_REVEAL_CONFIG,
      isPublic: revealIsPublic,
      blankCards: DEFAULT_TOTY_REVEAL_BLANK_CARDS.map((c) => ({ ...c })),
    };
    setDraft(fresh);
    setSelectedCardId(fresh.blankCards[0].id);
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveConfig({
        ...draft,
        isPublic: revealIsPublic,
      });
      setFeedback({
        tone: 'success',
        text: 'Cartas de inicio y configuración de /toty guardadas en la nube.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo guardar la configuración de revelación TOTY.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl border border-[#8bbaff]/25 bg-[linear-gradient(155deg,rgba(12,26,76,0.52),rgba(10,12,22,0.96))] p-5 sm:p-6 space-y-6">
      {/* Header & Launch CTA */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#b8dcff] font-medium">
            <Sparkles className="w-4 h-4 text-[#8bbaff]" />
            <span>Experiencia de Revelación TOTY</span>
            <span className="text-white/30">·</span>
            <span className="text-zinc-300 font-mono text-[11px]">
              /toty ({revealIsPublic ? 'Pública' : 'Solo Admin'})
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-white">
            Cartas personalizadas TOTY y animación de inicio
          </h3>
          <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
            Sube la carta diseñada (PNG transparente 3:4) para cada jugador TOTY. Si un jugador aún
            no tiene arte personalizado, se mostrará automáticamente sobre la plantilla oficial{' '}
            <span className="text-[#dbeeff] font-medium">TOTY VACIO</span> con su apellido y equipo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="toggle-toty-reveal-public-btn"
            onClick={handleTogglePublicVisibility}
            disabled={togglingPublic}
            className={`min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
              revealIsPublic
                ? 'border border-amber-400/35 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25'
                : 'bg-emerald-500 text-[#04140d] hover:bg-emerald-400 shadow-[0_12px_28px_-10px_rgba(16,185,129,0.65)]'
            }`}
          >
            {togglingPublic ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : revealIsPublic ? (
              <Lock className="w-4 h-4" />
            ) : (
              <Globe className="w-4 h-4" />
            )}
            <span>
              {revealIsPublic ? 'Volver a modo privado' : 'Hacer pública la revelación'}
            </span>
          </button>

          {onOpenTotyReveal && (
            <button
              type="button"
              onClick={onOpenTotyReveal}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-white text-[#060b1d] hover:bg-[#dbeeff] transition-colors cursor-pointer shrink-0 shadow-[0_12px_30px_-10px_rgba(139,186,255,0.55)] whitespace-nowrap"
            >
              <span>Abrir revelación (/toty)</span>
              <ExternalLink className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Public Visibility Status Notice */}
      <div
        className={`rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          revealIsPublic
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
            : 'border-white/[0.1] bg-black/35 text-zinc-300'
        }`}
      >
        <div className="flex items-start gap-2.5 text-xs leading-relaxed">
          {revealIsPublic ? (
            <Globe className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
          ) : (
            <Lock className="w-4 h-4 text-[#8bbaff] shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-semibold text-white">
              {revealIsPublic
                ? 'Revelación pública activa para todos los visitantes'
                : 'Revelación en modo privado (solo administración)'}
            </p>
            <p className={revealIsPublic ? 'text-emerald-200/85 mt-0.5' : 'text-zinc-400 mt-0.5'}>
              {revealIsPublic
                ? 'Todos los visitantes pueden acceder a /toty desde la portada principal o por enlace directo y ver las cartas personalizadas.'
                : 'Mientras esté privada, solo administradores y moderadores pueden abrir /toty. En la portada se muestra un adelanto en espera.'}
            </p>
          </div>
        </div>
      </div>

      {visibilityFeedback && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 border ${
            visibilityFeedback.tone === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          {visibilityFeedback.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{visibilityFeedback.text}</span>
        </div>
      )}

      {/* SECTION 1: Per-Player Custom TOTY Card Uploader */}
      {onUploadPlayerCard && (
        <div className="space-y-4 pb-6 border-b border-white/[0.08]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h4 className="text-sm sm:text-base font-semibold text-white">
                Cartas personalizadas por jugador TOTY
              </h4>
              <p className="text-xs text-zinc-400">
                Las cartas subidas se muestran limpias sin superponer nombre ni equipo. El fondo
                transparente se conserva automáticamente.
              </p>
            </div>
            <div className="text-xs text-[#dbeeff] tabular-nums shrink-0">
              Cobertura total:{' '}
              <strong className="text-white">
                {overallCoverage.withCustom} / {overallCoverage.totalWinners}
              </strong>{' '}
              cartas subidas
            </div>
          </div>

          {/* Division Tabs for Player Cards */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {DISCIPLINES.map((disc) => {
              const lineup = lineupsByDiscipline[disc.id];
              const discWinners = lineup.cards.filter((c) => Boolean(c.player));
              const discCustom = discWinners.filter((c) => Boolean(c.customCardUrl)).length;
              const isSelected = disc.id === cardsDisciplineId;
              return (
                <button
                  key={disc.id}
                  type="button"
                  onClick={() => {
                    setCardsDisciplineId(disc.id);
                    setPlayerCardsFeedback(null);
                  }}
                  className={`px-3.5 py-2 rounded-full text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer inline-flex items-center gap-2 ${
                    isSelected
                      ? 'bg-white text-[#060b1d] border-white'
                      : 'bg-black/35 text-zinc-300 border-white/[0.1] hover:border-white/[0.25] hover:text-white'
                  }`}
                >
                  <span>{disc.nombreCorto}</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      isSelected ? 'text-[#1842b8] font-semibold' : 'text-zinc-500'
                    }`}
                  >
                    {discCustom}/{discWinners.length}
                  </span>
                </button>
              );
            })}
          </div>

          {playerCardsFeedback && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 border ${
                playerCardsFeedback.tone === 'success'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              }`}
            >
              {playerCardsFeedback.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{playerCardsFeedback.text}</span>
            </div>
          )}

          {/* Division Winners Card Grid */}
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#8bbaff] font-medium">
              {activeDisciplineMeta.nombre} · {activeDisciplineLineup.formationName}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {activeDisciplineLineup.cards.map((card) => {
                const player = card.player;
                const playerFullName = player
                  ? `${player.nombre} ${player.apellidoPaterno}`.trim()
                  : null;
                const isBusy = Boolean(player && busyPlayerId === player.id);

                return (
                  <div
                    key={card.slotKey}
                    className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold uppercase tracking-[0.16em] text-[#b8dcff]">
                          {card.shortCode} · {card.positionLabel}
                        </span>
                        {player && (
                          <span
                            className={`text-[10px] font-medium ${
                              card.customCardUrl ? 'text-emerald-300' : 'text-zinc-500'
                            }`}
                          >
                            {card.customCardUrl ? 'Carta propia' : 'Base vacía'}
                          </span>
                        )}
                      </div>

                      {/* Exact live card preview */}
                      <div className="mx-auto w-full max-w-[176px]">
                        <TotyWinnerCollectorCard
                          item={card}
                          temporada={state.temporada}
                          revealed
                          variant="grid"
                        />
                      </div>

                      <div className="text-center space-y-0.5">
                        <p className="text-xs font-semibold text-white truncate">
                          {playerFullName ?? 'Cupo sin votos todavía'}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {card.team
                            ? card.team.nombre
                            : player
                              ? player.carrera
                              : 'Esperando escrutinio'}
                        </p>
                        {card.teamAchievement && (
                          <p className="text-[10px] text-[#8bbaff]/85 truncate">
                            {card.teamAchievement.stageLabel}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Upload / Replace / Remove controls */}
                    {player ? (
                      <div className="flex items-center gap-2 pt-2 border-t border-white/[0.07]">
                        <label
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                            isBusy
                              ? 'bg-white/10 text-zinc-400 pointer-events-none'
                              : card.customCardUrl
                                ? 'border border-white/[0.14] bg-white/[0.05] text-zinc-100 hover:bg-white/[0.12]'
                                : 'bg-[#1842b8] text-white hover:bg-[#2354db] border border-[#8bbaff]/40'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>{card.customCardUrl ? 'Cambiar' : 'Subir carta'}</span>
                          <input
                            type="file"
                            accept="image/png,image/webp,image/jpeg,image/svg+xml"
                            disabled={isBusy}
                            onChange={(e) =>
                              handleUploadPerPlayerCard(player.id, playerFullName || player.nombre, e)
                            }
                            className="sr-only"
                          />
                        </label>

                        {card.customCardUrl && onDeletePlayerCard && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleRemovePerPlayerCard(player.id, playerFullName || player.nombre)
                            }
                            aria-label={`Quitar carta personalizada de ${playerFullName}`}
                            title="Volver a usar TOTY VACIO"
                            className="p-2 rounded-full border border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-center text-zinc-500 pt-2 border-t border-white/[0.07]">
                        Se habilita al existir un ganador en esta posición
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Intro Parade Blank Cards & Copy Config */}
      <div className="space-y-4">
        <div className="space-y-0.5">
          <h4 className="text-sm font-semibold text-white">
            Animación de inicio y cartas vacías del desfile
          </h4>
          <p className="text-xs text-zinc-400">
            Personaliza el subtítulo, el texto del botón principal y las cartas vacías que desfilan
            antes de presionar REVELAR.
          </p>
        </div>

        {/* Global intro texts */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8 space-y-1.5">
            <label className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
              Subtítulo de portada en /toty
            </label>
            <input
              type="text"
              value={draft.headline}
              maxLength={90}
              onChange={(e) => {
                setFeedback(null);
                setDraft((prev) => ({ ...prev, headline: e.target.value }));
              }}
              placeholder="Temporada 2026 · Equipo del Año"
              className="w-full rounded-xl bg-black/45 border border-white/[0.12] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#8bbaff]/60"
            />
          </div>
          <div className="sm:col-span-4 space-y-1.5">
            <label className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
              Texto del botón principal
            </label>
            <input
              type="text"
              value={draft.ctaLabel}
              maxLength={24}
              onChange={(e) => {
                setFeedback(null);
                setDraft((prev) => ({ ...prev, ctaLabel: e.target.value.toUpperCase() }));
              }}
              placeholder="REVELAR"
              className="w-full rounded-xl bg-black/45 border border-white/[0.12] px-3.5 py-2.5 text-sm font-semibold tracking-wider text-white uppercase focus:outline-none focus:border-[#8bbaff]/60"
            />
          </div>
        </div>

        {/* Blank cards deck strip */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-zinc-300">
              Cartas vacías del desfile inicial ({draft.blankCards.length}/{MAX_TOTY_REVEAL_BLANK_CARDS})
            </p>
            <button
              type="button"
              onClick={handleAddCard}
              disabled={draft.blankCards.length >= MAX_TOTY_REVEAL_BLANK_CARDS}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-[#8bbaff]/30 bg-[#1842b8]/25 text-[#dbeeff] hover:bg-[#1842b8]/45 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar carta</span>
            </button>
          </div>

          <div className="flex items-center gap-3 overflow-x-auto pb-2">
            {draft.blankCards.map((card, index) => {
              const isActive = card.id === activeCard?.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSelectedCardId(card.id)}
                  className={`relative shrink-0 rounded-2xl p-1.5 transition-all cursor-pointer ${
                    isActive
                      ? 'ring-2 ring-[#dbeeff] bg-white/[0.08]'
                      : 'opacity-75 hover:opacity-100 bg-white/[0.02]'
                  }`}
                >
                  <TotyBlankCardArtwork card={card} size="xs" />
                  <span className="block text-center text-[10px] text-zinc-400 mt-1 tabular-nums">
                    #{index + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected blank card inspector */}
        {activeCard && (
          <div className="rounded-2xl border border-white/[0.08] bg-black/35 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-4 flex flex-col items-center gap-3">
              <TotyBlankCardArtwork card={activeCard} size="sm" />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleMoveCard(activeCard.id, -1)}
                  disabled={draft.blankCards[0]?.id === activeCard.id}
                  aria-label="Mover carta a la izquierda"
                  className="p-2 rounded-lg border border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveCard(activeCard.id, 1)}
                  disabled={draft.blankCards[draft.blankCards.length - 1]?.id === activeCard.id}
                  aria-label="Mover carta a la derecha"
                  className="p-2 rounded-lg border border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveCard(activeCard.id)}
                  disabled={draft.blankCards.length <= MIN_TOTY_REVEAL_BLANK_CARDS}
                  aria-label="Eliminar carta"
                  className="p-2 rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="md:col-span-8 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Título en carta
                  </label>
                  <input
                    type="text"
                    value={activeCard.label}
                    maxLength={40}
                    onChange={(e) => updateCard(activeCard.id, { label: e.target.value })}
                    className="w-full rounded-xl bg-black/50 border border-white/[0.12] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#8bbaff]/60"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Código superior (ej. ARQ, DEF, MVP)
                  </label>
                  <input
                    type="text"
                    value={activeCard.positionTag}
                    maxLength={12}
                    onChange={(e) =>
                      updateCard(activeCard.id, { positionTag: e.target.value.toUpperCase() })
                    }
                    className="w-full rounded-xl bg-black/50 border border-white/[0.12] px-3 py-2 text-xs text-white uppercase focus:outline-none focus:border-[#8bbaff]/60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Subtítulo editorial
                  </label>
                  <input
                    type="text"
                    value={activeCard.subtitle}
                    maxLength={60}
                    onChange={(e) => updateCard(activeCard.id, { subtitle: e.target.value })}
                    className="w-full rounded-xl bg-black/50 border border-white/[0.12] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#8bbaff]/60"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Resplandor TOTY
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {ACCENT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateCard(activeCard.id, { accentTone: opt.value })}
                        className={`py-2 px-1 rounded-xl text-[11px] font-medium border transition-colors cursor-pointer ${
                          activeCard.accentTone === opt.value
                            ? 'bg-[#1842b8]/70 border-[#b8dcff]/60 text-white'
                            : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium border border-white/[0.14] bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1] hover:text-white transition-colors cursor-pointer">
                  {uploadingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="w-3.5 h-3.5 text-[#8bbaff]" />
                  )}
                  <span>
                    {isRenderableRevealCardImage(activeCard.customImageUrl)
                      ? 'Cambiar arte de carta'
                      : 'Subir diseño personalizado (PNG/WebP)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg,image/svg+xml"
                    onChange={handleUploadCardImage}
                    className="sr-only"
                  />
                </label>

                {isRenderableRevealCardImage(activeCard.customImageUrl) && (
                  <button
                    type="button"
                    onClick={() => updateCard(activeCard.id, { customImageUrl: undefined })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs text-zinc-400 hover:text-white border border-white/[0.08] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Usar TOTY VACIO</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Save / Reset Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleResetDefaults}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border border-white/[0.1] bg-white/[0.03] text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar cartas predeterminadas</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-[#1842b8] text-white hover:bg-[#2354db] border border-[#8bbaff]/40 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Guardar cartas de intro</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 border ${
              feedback.tone === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            {feedback.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
