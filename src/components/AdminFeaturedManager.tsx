import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Wand2,
} from 'lucide-react';
import { DISCIPLINES, DISCIPLINE_MAP } from '../data/ufroSeed';
import { TeamCrest } from './TeamCrest';
import type {
  DisciplineId,
  HomeChampionSpotlightItem,
  HomeFeaturedConfig,
  HomeFeaturedCtaSection,
  TournamentState,
} from '../types/tournament';

interface AdminFeaturedManagerProps {
  state: TournamentState;
  onSaveHomeFeatured: (config: HomeFeaturedConfig) => Promise<void>;
  embedded?: boolean;
}

const CTA_SECTION_OPTIONS: Array<{ value: HomeFeaturedCtaSection; label: string }> = [
  { value: 'posiciones', label: 'Tablas y Playoffs' },
  { value: 'votaciones', label: 'Centro de Votaciones' },
  { value: 'equipos', label: 'Equipos Inscritos' },
  { value: 'jugadores', label: 'Directorio de Jugadores' },
  { value: 'galeria', label: 'Galería Fotográfica' },
  { value: 'inscripciones', label: 'Inscripciones' },
  { value: 'noticias', label: 'Noticias del Campeonato' },
];

type EffectiveHeroMode = 'champions' | 'custom';

function normalizeManagerMode(cfg?: HomeFeaturedConfig): EffectiveHeroMode {
  return cfg?.mode === 'custom' ? 'custom' : 'champions';
}

export function AdminFeaturedManager({
  state,
  onSaveHomeFeatured,
  embedded = false,
}: AdminFeaturedManagerProps) {
  const initialConfig: HomeFeaturedConfig = state.homeFeatured ?? { mode: 'champions' };

  const [mode, setMode] = useState<EffectiveHeroMode>(() => normalizeManagerMode(initialConfig));
  const [badgeLabel, setBadgeLabel] = useState<string>(initialConfig.badgeLabel ?? '');
  const [customTitle, setCustomTitle] = useState<string>(initialConfig.customTitle ?? '');
  const [customSubtitle, setCustomSubtitle] = useState<string>(initialConfig.customSubtitle ?? '');
  const [customDescription, setCustomDescription] = useState<string>(
    initialConfig.customDescription ?? ''
  );
  const [ctaLabel, setCtaLabel] = useState<string>(
    initialConfig.ctaLabel ?? 'Ver Palmarés completo'
  );
  const [ctaSection, setCtaSection] = useState<HomeFeaturedCtaSection>(
    initialConfig.ctaSection ?? 'posiciones'
  );
  const [championsHeadline, setChampionsHeadline] = useState<string>(
    initialConfig.championsHeadline ?? ''
  );
  const [championsSubtitle, setChampionsSubtitle] = useState<string>(
    initialConfig.championsSubtitle ?? ''
  );
  const [championsList, setChampionsList] = useState<HomeChampionSpotlightItem[]>(
    initialConfig.championsList ?? []
  );
  const [newChampDiscipline, setNewChampDiscipline] = useState<DisciplineId>('f7-h-1');
  const [newChampTeamId, setNewChampTeamId] = useState<string>('');
  const [newChampScore, setNewChampScore] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const cfg = state.homeFeatured ?? { mode: 'champions' };
    setMode(normalizeManagerMode(cfg));
    setBadgeLabel(cfg.badgeLabel ?? '');
    setCustomTitle(cfg.customTitle ?? '');
    setCustomSubtitle(cfg.customSubtitle ?? '');
    setCustomDescription(cfg.customDescription ?? '');
    setCtaLabel(cfg.ctaLabel ?? 'Ver Palmarés completo');
    setCtaSection(cfg.ctaSection ?? 'posiciones');
    setChampionsHeadline(cfg.championsHeadline ?? '');
    setChampionsSubtitle(cfg.championsSubtitle ?? '');
    setChampionsList(cfg.championsList ?? []);
  }, [state.homeFeatured]);

  const teamMap = useMemo(() => new Map(state.teams.map((t) => [t.id, t])), [state.teams]);

  const detectedFinalsChampions = useMemo<HomeChampionSpotlightItem[]>(() => {
    const items: HomeChampionSpotlightItem[] = [];
    for (const disc of DISCIPLINES) {
      const finalMatches = state.matches.filter(
        (m) => m.disciplineId === disc.id && m.fase === 'Final' && m.status === 'FINALIZADO'
      );
      if (finalMatches.length === 0) continue;
      const finalMatch = finalMatches[finalMatches.length - 1];
      let winnerId: string | null = null;
      if (finalMatch.homeScore > finalMatch.awayScore) winnerId = finalMatch.homeTeamId;
      else if (finalMatch.awayScore > finalMatch.homeScore) winnerId = finalMatch.awayTeamId;
      else if (finalMatch.penaltyScore) {
        if (finalMatch.penaltyScore.home > finalMatch.penaltyScore.away) {
          winnerId = finalMatch.homeTeamId;
        } else if (finalMatch.penaltyScore.away > finalMatch.penaltyScore.home) {
          winnerId = finalMatch.awayTeamId;
        }
      }
      if (!winnerId) continue;
      const winner = teamMap.get(winnerId);
      const loserId =
        winnerId === finalMatch.homeTeamId ? finalMatch.awayTeamId : finalMatch.homeTeamId;
      const loser = teamMap.get(loserId);
      const scoreText = `${finalMatch.homeScore}–${finalMatch.awayScore}${
        finalMatch.penaltyScore
          ? ` (${finalMatch.penaltyScore.home}–${finalMatch.penaltyScore.away} pen.)`
          : ''
      }`;
      items.push({
        disciplineId: disc.id,
        teamId: winnerId,
        teamName: winner?.nombre ?? winnerId,
        sigla: winner?.sigla ?? 'CAM',
        disciplineLabel: disc.nombreCorto,
        season: finalMatch.temporada || state.temporada,
        scoreSummary: loser ? `Final ${scoreText} vs ${loser.nombre}` : `Final ${scoreText}`,
      });
    }
    return items;
  }, [state.matches, state.temporada, teamMap]);

  const previewChampions = useMemo(() => {
    const source = championsList.length > 0 ? championsList : detectedFinalsChampions;
    return source.map((item) => {
      const tm = item.teamId ? teamMap.get(item.teamId) : undefined;
      return {
        ...item,
        escudo: tm?.escudo,
        sigla: item.sigla || tm?.sigla || 'CAM',
      };
    });
  }, [championsList, detectedFinalsChampions, teamMap]);

  const moveChampion = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= championsList.length) return;
    setChampionsList((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(nextIdx, 0, moved);
      return next;
    });
  };

  const handleSave = async () => {
    setFeedback(null);
    if (mode === 'custom' && customTitle.trim().length < 3) {
      setFeedback({ type: 'err', text: 'Ingresa un título de al menos 3 caracteres.' });
      return;
    }

    const payload: HomeFeaturedConfig = {
      mode,
      updatedAt: new Date().toISOString(),
    };
    if (badgeLabel.trim()) payload.badgeLabel = badgeLabel.trim().slice(0, 80);

    if (mode === 'custom') {
      payload.customTitle = customTitle.trim().slice(0, 140);
      if (customSubtitle.trim()) payload.customSubtitle = customSubtitle.trim().slice(0, 160);
      if (customDescription.trim()) {
        payload.customDescription = customDescription.trim().slice(0, 400);
      }
      if (ctaLabel.trim()) payload.ctaLabel = ctaLabel.trim().slice(0, 60);
      payload.ctaSection = ctaSection;
    } else {
      if (championsHeadline.trim()) {
        payload.championsHeadline = championsHeadline.trim().slice(0, 140);
      }
      if (championsSubtitle.trim()) {
        payload.championsSubtitle = championsSubtitle.trim().slice(0, 220);
      }
      if (ctaLabel.trim()) payload.ctaLabel = ctaLabel.trim().slice(0, 60);
      if (championsList.length > 0) {
        payload.championsList = championsList.slice(0, 12);
      }
    }

    setSaving(true);
    try {
      await onSaveHomeFeatured(payload);
      setFeedback({ type: 'ok', text: 'Cartel destacado de portada actualizado.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar la configuración.',
      });
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-xl bg-[#050507] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]';

  return (
    <div className="space-y-5">
      <div
        className={`flex flex-col md:flex-row md:items-end justify-between gap-4 ${
          embedded ? 'pb-1' : 'border-b border-white/[0.08] pb-5'
        }`}
      >
        <div className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.2em] text-amber-300">
            {embedded ? 'Cartel principal del Hero' : 'Portada · Bloque Hero'}
          </p>
          {embedded ? (
            <h3 className="text-lg font-medium tracking-[-0.02em] text-white">
              Cartel de Campeones y anuncios de portada
            </h3>
          ) : (
            <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-white">
              Cartel de{' '}
              <span className="font-editorial italic font-normal text-amber-200">campeones</span>
            </h2>
          )}
          <p className="text-xs text-zinc-400 max-w-2xl">
            Configura el cartel de uno o más campeones en la portada principal o cambia a un anuncio
            institucional libre.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-amber-300 hover:bg-amber-200 text-xs font-medium text-[#050507] transition-colors cursor-pointer disabled:opacity-50 shrink-0 self-start md:self-auto whitespace-nowrap"
        >
          <Star className="w-4 h-4" />
          <span>{saving ? 'Guardando...' : 'Guardar cartel de portada'}</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-2xl border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-red-500/10 border-red-500/30 text-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-2.5">
            <span className="text-xs text-zinc-400 block">Tipo de cartel en portada</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    id: 'champions' as const,
                    title: 'Cartel de Campeones',
                    desc: 'Anuncia uno o varios campeones (automático desde finales o selección curada).',
                  },
                  {
                    id: 'custom' as const,
                    title: 'Anuncio libre',
                    desc: 'Comunicado institucional o convocatoria personalizada.',
                  },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setMode(opt.id);
                    setFeedback(null);
                  }}
                  className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                    mode === opt.id
                      ? 'bg-white text-[#050507] border-white'
                      : 'bg-[#101016] text-white border-white/[0.08] hover:border-white/[0.22]'
                  }`}
                >
                  <p className="text-sm font-medium">{opt.title}</p>
                  <p
                    className={`text-xs mt-1 leading-relaxed ${
                      mode === opt.id ? 'text-zinc-600' : 'text-zinc-400'
                    }`}
                  >
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="featured-badge-label" className="text-xs text-zinc-400 block mb-1.5">
              Etiqueta superior (opcional)
            </label>
            <input
              id="featured-badge-label"
              type="text"
              maxLength={80}
              value={badgeLabel}
              onChange={(e) => setBadgeLabel(e.target.value)}
              placeholder={
                mode === 'champions'
                  ? `Ej. Campeones · Temporada ${state.temporada}`
                  : 'Ej. Aviso Oficial · Fase Final'
              }
              className={inputCls}
            />
          </div>

          {mode === 'champions' ? (
            <div className="rounded-2xl border border-amber-400/20 bg-[#101016] p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="champ-headline" className="text-xs text-zinc-400 block mb-1.5">
                    Titular del cartel (opcional)
                  </label>
                  <input
                    id="champ-headline"
                    type="text"
                    maxLength={140}
                    value={championsHeadline}
                    onChange={(e) => setChampionsHeadline(e.target.value)}
                    placeholder="Ej. Campeones Intercarreras 2026"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="champ-cta" className="text-xs text-zinc-400 block mb-1.5">
                    Texto del botón
                  </label>
                  <input
                    id="champ-cta"
                    type="text"
                    maxLength={60}
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="Ver Palmarés completo"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="champ-subtitle" className="text-xs text-zinc-400 block mb-1.5">
                  Bajada breve (opcional)
                </label>
                <input
                  id="champ-subtitle"
                  type="text"
                  maxLength={220}
                  value={championsSubtitle}
                  onChange={(e) => setChampionsSubtitle(e.target.value)}
                  placeholder="Si dejas la lista vacía se mostrarán automáticamente los campeones de todas las finales finalizadas."
                  className={inputCls}
                />
              </div>

              <div className="pt-3 border-t border-white/[0.08] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-amber-300">
                    Campeones en el cartel ({championsList.length > 0 ? championsList.length : `auto: ${detectedFinalsChampions.length}`})
                  </span>
                  <div className="flex items-center gap-3">
                    {detectedFinalsChampions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setChampionsList(detectedFinalsChampions)}
                        className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 cursor-pointer"
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>Importar finales ({detectedFinalsChampions.length})</span>
                      </button>
                    )}
                    {championsList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setChampionsList([])}
                        className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Usar automático
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    aria-label="Disciplina del campeón"
                    value={newChampDiscipline}
                    onChange={(e) => {
                      setNewChampDiscipline(e.target.value as DisciplineId);
                      setNewChampTeamId('');
                    }}
                    className={inputCls}
                  >
                    {DISCIPLINES.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nombreCorto}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Equipo campeón"
                    value={newChampTeamId}
                    onChange={(e) => setNewChampTeamId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Selecciona equipo...</option>
                    {state.teams
                      .filter((t) => t.disciplineId === newChampDiscipline)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nombre}
                        </option>
                      ))}
                  </select>
                  <input
                    type="text"
                    maxLength={80}
                    value={newChampScore}
                    onChange={(e) => setNewChampScore(e.target.value)}
                    placeholder="Detalle ej. Final 3–1"
                    className={inputCls}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const tm = state.teams.find((t) => t.id === newChampTeamId);
                    if (!tm) return;
                    setChampionsList((prev) => [
                      ...prev,
                      {
                        disciplineId: tm.disciplineId,
                        teamId: tm.id,
                        teamName: tm.nombre,
                        sigla: tm.sigla,
                        disciplineLabel: DISCIPLINE_MAP[tm.disciplineId].nombreCorto,
                        season: state.temporada,
                        scoreSummary: newChampScore.trim() || undefined,
                      },
                    ]);
                    setNewChampTeamId('');
                    setNewChampScore('');
                  }}
                  disabled={!newChampTeamId}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-40 text-xs text-white cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar campeón al cartel</span>
                </button>

                {championsList.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {championsList.map((item, idx) => (
                      <div
                        key={`${item.teamId ?? item.teamName}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#050507] border border-white/[0.08] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="text-white font-medium">{item.teamName}</span>
                          <span className="text-zinc-500"> · {item.disciplineLabel}</span>
                          {item.scoreSummary && (
                            <span className="text-amber-300/80"> · {item.scoreSummary}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveChampion(idx, -1)}
                            aria-label="Subir campeón"
                            className="text-zinc-500 hover:text-white disabled:opacity-25 cursor-pointer p-1"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === championsList.length - 1}
                            onClick={() => moveChampion(idx, 1)}
                            aria-label="Bajar campeón"
                            className="text-zinc-500 hover:text-white disabled:opacity-25 cursor-pointer p-1"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setChampionsList((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Quitar campeón"
                            className="text-zinc-500 hover:text-red-300 cursor-pointer p-1"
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
          ) : (
            <div className="rounded-2xl border border-white/[0.08] bg-[#101016] p-5 space-y-4">
              <div>
                <label htmlFor="featured-custom-title" className="text-xs text-zinc-400 block mb-1.5">
                  Título principal *
                </label>
                <input
                  id="featured-custom-title"
                  type="text"
                  maxLength={140}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Ej. Semifinales Intercarreras UFRO"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="featured-custom-subtitle" className="text-xs text-zinc-400 block mb-1.5">
                  Subtítulo o fecha/lugar
                </label>
                <input
                  id="featured-custom-subtitle"
                  type="text"
                  maxLength={160}
                  value={customSubtitle}
                  onChange={(e) => setCustomSubtitle(e.target.value)}
                  placeholder="Ej. Sábado · Gimnasio Olímpico UFRO"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="featured-custom-desc" className="text-xs text-zinc-400 block mb-1.5">
                  Descripción breve
                </label>
                <textarea
                  id="featured-custom-desc"
                  rows={3}
                  maxLength={400}
                  value={customDescription}
                  onChange={(e) => setCustomDescription(e.target.value)}
                  placeholder="Detalle clave para visitantes..."
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="featured-cta-label" className="text-xs text-zinc-400 block mb-1.5">
                    Texto del botón
                  </label>
                  <input
                    id="featured-cta-label"
                    type="text"
                    maxLength={60}
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="Ver programación"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="featured-cta-section" className="text-xs text-zinc-400 block mb-1.5">
                    Destino
                  </label>
                  <select
                    id="featured-cta-section"
                    value={ctaSection}
                    onChange={(e) => setCtaSection(e.target.value as HomeFeaturedCtaSection)}
                    className={inputCls}
                  >
                    {CTA_SECTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Preview Column */}
        <div className="lg:col-span-5 space-y-2.5">
          <p className="text-xs text-zinc-400">Vista previa en portada</p>
          <div className="rounded-3xl border border-white/[0.1] bg-[#050507] p-5">
            {mode === 'champions' ? (
              <div className="rounded-2xl bg-[#101016] border border-amber-300/30 p-6 space-y-4 text-white">
                <div className="flex items-center justify-between gap-2 text-xs border-b border-white/[0.08] pb-3">
                  <span className="text-amber-300 font-medium inline-flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>
                      {badgeLabel.trim() || `Campeones · Temporada ${state.temporada}`}
                    </span>
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    {previewChampions.length}{' '}
                    {previewChampions.length === 1 ? 'campeón' : 'campeones'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xl font-medium tracking-tight text-white">
                    {championsHeadline.trim() ||
                      (previewChampions.length === 1
                        ? 'Campeón Oficial UFRO'
                        : 'Campeones Oficiales UFRO')}
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {championsSubtitle.trim() ||
                      'Cuadro de honor con los monarcas coronados en las finales oficiales Intercarreras.'}
                  </p>
                </div>
                {previewChampions.length === 1 ? (
                  <div className="rounded-2xl bg-amber-300/[0.07] border border-amber-300/25 p-4 flex items-center gap-3">
                    <TeamCrest
                      escudo={previewChampions[0].escudo}
                      sigla={previewChampions[0].sigla}
                      nombre={previewChampions[0].teamName}
                      size="md"
                      surface="dark"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] text-amber-300 uppercase tracking-wider">
                        {previewChampions[0].disciplineLabel}
                      </p>
                      <p className="text-base font-semibold text-white truncate">
                        {previewChampions[0].teamName}
                      </p>
                      {previewChampions[0].scoreSummary && (
                        <p className="text-[11px] text-zinc-400 truncate">
                          {previewChampions[0].scoreSummary}
                        </p>
                      )}
                    </div>
                  </div>
                ) : previewChampions.length > 1 ? (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {previewChampions.map((c, idx) => (
                      <div
                        key={`${c.teamId ?? c.teamName}-${idx}`}
                        className="rounded-xl bg-white/[0.03] border border-white/[0.08] px-3 py-2 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TeamCrest
                            escudo={c.escudo}
                            sigla={c.sigla}
                            nombre={c.teamName}
                            size="xs"
                            surface="dark"
                          />
                          <span className="font-medium text-white truncate">{c.teamName}</span>
                        </div>
                        <span className="text-amber-300/90 text-[11px] shrink-0">
                          {c.disciplineLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">
                    Sin finales cerradas aún. Agrega uno o más campeones manualmente.
                  </p>
                )}
                <div className="pt-3 border-t border-white/[0.08]">
                  <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-300 text-[#050507] text-xs font-medium">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>{ctaLabel.trim() || 'Ver Palmarés completo'}</span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#101016] border border-white/[0.1] p-6 space-y-4 text-white">
                <div className="flex items-center justify-between gap-2 text-xs border-b border-white/[0.08] pb-3">
                  <span className="text-[#a5b0ff] font-medium">
                    {badgeLabel.trim() || `Destacado · ${state.temporada}`}
                  </span>
                  <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
                </div>

                <div className="space-y-2">
                  <h3 className="text-xl font-medium tracking-tight text-white">
                    {customTitle.trim() || 'Título del anuncio destacado'}
                  </h3>
                  {customSubtitle.trim() && (
                    <p className="text-xs text-zinc-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
                      <span>{customSubtitle.trim()}</span>
                    </p>
                  )}
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {customDescription.trim() || 'Mensaje informativo destacado en portada.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-white/[0.08]">
                  <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#050507] text-xs font-medium">
                    <span>{ctaLabel.trim() || 'Explorar'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
