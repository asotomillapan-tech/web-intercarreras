import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Gift,
  Loader2,
  MousePointerClick,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteSponsor,
  fetchSponsors,
  saveSponsor,
} from '../services/repositories/tournamentFeaturesRepository';
import type { SponsorBenefitItem } from '../types/tournament';

const INPUT_CLASS =
  'w-full rounded-xl bg-[#111117] border border-white/[0.1] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]';

function emptyDraft(): SponsorBenefitItem {
  const now = new Date().toISOString();
  return {
    id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    category: 'Convenio Deportivo',
    benefitSummary: '',
    badgeText: '',
    logoUrl: '',
    websiteUrl: '',
    active: true,
    sortOrder: 100,
    clicks: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function AdminSponsorsManager() {
  const [sponsors, setSponsors] = useState<SponsorBenefitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<SponsorBenefitItem>(() => emptyDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchSponsors(true);
      setSponsors(list);
    } catch (err) {
      setStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudieron cargar los auspiciadores.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleLogoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 240_000) {
      setStatus({ type: 'err', text: 'El logo debe pesar menos de 240 KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (!draft.name.trim() || !draft.benefitSummary.trim()) {
      setStatus({ type: 'err', text: 'Ingresa el nombre y la descripción del beneficio.' });
      return;
    }
    setSaving(true);
    try {
      const saved = await saveSponsor({
        ...draft,
        name: draft.name.trim(),
        category: draft.category.trim() || 'Convenio UFRO',
        benefitSummary: draft.benefitSummary.trim(),
        badgeText: draft.badgeText?.trim() || undefined,
        websiteUrl: draft.websiteUrl?.trim() || undefined,
        logoUrl: draft.logoUrl?.trim() || undefined,
      });
      setSponsors((prev) => {
        const exists = prev.some((s) => s.id === saved.id);
        const next = exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...prev];
        return next.sort((a, b) => a.sortOrder - b.sortOrder);
      });
      setDraft(emptyDraft());
      setEditingId(null);
      setStatus({ type: 'ok', text: `Auspiciador "${saved.name}" guardado correctamente.` });
    } catch (err) {
      setStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar el auspiciador.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: SponsorBenefitItem) => {
    try {
      const saved = await saveSponsor({ ...item, active: !item.active });
      setSponsors((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
    } catch (err) {
      setStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo cambiar el estado.',
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteSponsor(id);
      setSponsors((prev) => prev.filter((s) => s.id !== id));
      if (editingId === id) {
        setEditingId(null);
        setDraft(emptyDraft());
      }
      setStatus({ type: 'ok', text: 'Auspiciador eliminado.' });
    } catch (err) {
      setStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo eliminar.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-3">
            <Gift className="w-5 h-5 text-[#a5b0ff]" />
            <div>
              <h2 className="font-display text-2xl font-medium tracking-[-0.02em] text-white">
                Auspiciadores y <span className="font-editorial text-[#c8ceff]">beneficios UFRO</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Administra convenios visibles en la portada principal y revisa sus visitas.
              </p>
            </div>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setDraft(emptyDraft());
              }}
              className="px-3.5 py-1.5 rounded-full border border-white/[0.12] text-xs text-zinc-300 cursor-pointer"
            >
              + Nuevo auspiciador
            </button>
          )}
        </div>

        {status && (
          <div
            role={status.type === 'err' ? 'alert' : 'status'}
            className={`rounded-2xl border p-3.5 text-xs flex items-center gap-2 ${
              status.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                : 'bg-red-500/10 border-red-500/25 text-red-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{status.text}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Nombre de la marca / entidad</label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Ej: Kinesiología Deportiva Temuco"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Categoría</label>
              <input
                type="text"
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                placeholder="Ej: Salud Deportiva / Indumentaria / Café"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Etiqueta de beneficio (opcional)</label>
              <input
                type="text"
                value={draft.badgeText ?? ''}
                onChange={(e) => setDraft({ ...draft, badgeText: e.target.value })}
                placeholder="Ej: 20% DCTO UFRO"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Descripción del beneficio</label>
            <textarea
              rows={2}
              maxLength={220}
              value={draft.benefitSummary}
              onChange={(e) => setDraft({ ...draft, benefitSummary: e.target.value })}
              placeholder="Ej: 20% de descuento en evaluación kinesiológica presentando tu credencial QR de jugador Intercarreras."
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Sitio web / Instagram (https://)</label>
              <input
                type="url"
                value={draft.websiteUrl ?? ''}
                onChange={(e) => setDraft({ ...draft, websiteUrl: e.target.value })}
                placeholder="https://..."
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Logo (archivo o URL)</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draft.logoUrl ?? ''}
                  onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
                  placeholder="https://... o sube archivo"
                  className={INPUT_CLASS}
                />
                <label className="px-3 py-2.5 rounded-xl border border-white/[0.12] bg-[#111117] hover:border-[#707ef9] text-xs text-zinc-200 cursor-pointer shrink-0">
                  <Upload className="w-4 h-4" />
                  <input type="file" accept="image/*" onChange={handleLogoFile} className="sr-only" />
                </label>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">Orden</label>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={draft.sortOrder}
                  onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) || 0 })}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-200 pb-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                  className="accent-[#707ef9] w-4 h-4"
                />
                <span>Activo en Home</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#050507] hover:bg-zinc-200 disabled:opacity-50 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? 'Guardando...'
                  : editingId
                    ? 'Actualizar auspiciador'
                    : 'Agregar auspiciador'}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Existing sponsors list */}
      <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Convenios registrados ({sponsors.length})
          </h3>
          {loading && <Loader2 className="w-4 h-4 animate-spin text-zinc-400" />}
        </div>

        {sponsors.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No hay auspiciadores registrados todavía. Cuando agregues uno activo aparecerá automáticamente en la vitrina de la portada.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {sponsors.map((item) => (
              <div
                key={item.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  {item.logoUrl ? (
                    <img
                      src={item.logoUrl}
                      alt={item.name}
                      className="w-12 h-12 object-contain rounded-xl bg-white/[0.05] p-1.5 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-white/[0.04] flex items-center justify-center text-[#a5b0ff] shrink-0">
                      <Gift className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                      <span className="text-[11px] text-zinc-500">· {item.category}</span>
                      {item.badgeText && (
                        <span className="text-[11px] text-emerald-300 font-medium">
                          {item.badgeText}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">{item.benefitSummary}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-zinc-500 tabular-nums">
                      <span>Orden: {item.sortOrder}</span>
                      <span className="inline-flex items-center gap-1 text-[#a5b0ff]">
                        <MousePointerClick className="w-3 h-3" />
                        {item.clicks} clic{item.clicks !== 1 ? 's' : ''}
                      </span>
                      {item.websiteUrl && (
                        <a
                          href={item.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:text-white"
                        >
                          <span>Enlace</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(item)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer border ${
                      item.active
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-white/[0.04] border-white/[0.1] text-zinc-400'
                    }`}
                  >
                    {item.active ? 'Visible' : 'Oculto'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(item.id);
                      setDraft(item);
                    }}
                    className="px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] text-xs text-zinc-200 cursor-pointer"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    className="p-2 rounded-full bg-red-500/10 hover:bg-red-500/20 text-red-300 cursor-pointer"
                    title="Eliminar auspiciador"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
