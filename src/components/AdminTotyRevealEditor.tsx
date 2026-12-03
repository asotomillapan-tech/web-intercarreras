import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { sanitizeSvgMarkup } from '../domain/crestProcessor';
import {
  DEFAULT_TOTY_REVEAL_BLANK_CARDS,
  DEFAULT_TOTY_REVEAL_CONFIG,
  isRenderableRevealCardImage,
  MAX_TOTY_REVEAL_BLANK_CARDS,
  MIN_TOTY_REVEAL_BLANK_CARDS,
  normalizeTotyRevealConfig,
} from '../domain/totyRevealEngine';
import type {
  TotyRevealBlankCard,
  TotyRevealCardAccent,
  TotyRevealConfig,
} from '../types/tournament';
import { TotyBlankCardArtwork } from './TotyRevealCard';

interface AdminTotyRevealEditorProps {
  config?: TotyRevealConfig;
  onSaveConfig: (config: TotyRevealConfig) => Promise<void>;
  onOpenTotyReveal?: () => void;
}

const ACCENT_OPTIONS: Array<{ value: TotyRevealCardAccent; label: string }> = [
  { value: 'ice', label: 'Hielo' },
  { value: 'cobalt', label: 'Cobalto' },
  { value: 'gold', label: 'Oro' },
  { value: 'obsidian', label: 'Obsidiana' },
];

async function processCardImageFile(
  file: File
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  const mime = (file.type || '').toLowerCase();
  const isSvg = mime === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

  if (isSvg) {
    const raw = await file.text();
    const sanitized = sanitizeSvgMarkup(raw);
    if (!sanitized.ok || !sanitized.dataUrl) {
      return { ok: false, error: sanitized.error || 'SVG inválido.' };
    }
    return { ok: true, dataUrl: sanitized.dataUrl };
  }

  if (!/^image\/(png|webp|jpeg|jpg)$/.test(mime)) {
    return {
      ok: false,
      error: 'Sube una imagen PNG, WebP, JPG o SVG para la carta vacía.',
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

    const maxW = 420;
    const maxH = 620;
    const scale = Math.min(1, maxW / img.width, maxH / img.height);
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, error: 'Tu navegador no pudo procesar la imagen.' };
    }
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 165_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    }
    if (dataUrl.length > 185_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }
    if (dataUrl.length > 195_000) {
      return {
        ok: false,
        error: 'La imagen sigue siendo muy pesada. Prueba con un archivo más liviano.',
      };
    }

    return { ok: true, dataUrl };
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
  config,
  onSaveConfig,
  onOpenTotyReveal,
}: AdminTotyRevealEditorProps) {
  const [draft, setDraft] = useState<TotyRevealConfig>(() => normalizeTotyRevealConfig(config));
  const [selectedCardId, setSelectedCardId] = useState<string>(
    () => normalizeTotyRevealConfig(config).blankCards[0]?.id ?? 'toty-blank-arq'
  );
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const normalized = normalizeTotyRevealConfig(config);
    setDraft(normalized);
    setSelectedCardId((prev) =>
      normalized.blankCards.some((c) => c.id === prev)
        ? prev
        : normalized.blankCards[0]?.id ?? ''
    );
  }, [config]);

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
      const res = await processCardImageFile(file);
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
      blankCards: DEFAULT_TOTY_REVEAL_BLANK_CARDS.map((c) => ({ ...c })),
    };
    setDraft(fresh);
    setSelectedCardId(fresh.blankCards[0].id);
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveConfig(draft);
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
    <div className="rounded-3xl border border-[#8bbaff]/25 bg-[linear-gradient(155deg,rgba(12,26,76,0.52),rgba(10,12,22,0.96))] p-5 sm:p-6 space-y-5">
      {/* Header & Launch CTA */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#b8dcff] font-medium">
            <Sparkles className="w-4 h-4 text-[#8bbaff]" />
            <span>Experiencia de Revelación TOTY</span>
            <span className="text-white/30">·</span>
            <span className="text-zinc-300 font-mono text-[11px]">/toty (Solo Admin)</span>
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-white">
            Animación interactiva y cartas vacías de inicio
          </h3>
          <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
            Esta ruta privada no aparece en el menú público y solo pueden abrirla administradores.
            Edita las cartas vacías que desfilan en la intro antes de abrir el escenario de revelación.
          </p>
        </div>

        {onOpenTotyReveal && (
          <button
            type="button"
            onClick={onOpenTotyReveal}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-white text-[#060b1d] hover:bg-[#dbeeff] transition-colors cursor-pointer shrink-0 shadow-[0_12px_30px_-10px_rgba(139,186,255,0.55)]"
          >
            <span>Abrir revelación (/toty)</span>
            <ExternalLink className="w-4 h-4" />
          </button>
        )}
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
                  Tono visual TOTY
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
                    : 'Subir diseño personalizado (PNG/SVG)'}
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
                  <span>Usar escudo TOTY oficial</span>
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
  );
}
