import { useEffect, useState } from 'react';
import { Award, BookOpen, CheckCircle2, Circle, Crown, Flame, Sparkles, Trophy, X } from 'lucide-react';
import {
  getWeeklyChallenges,
  type LeyendasUserAlbum,
} from '../../domain/leyendasChallenges';
import type { LeyendasHistoricalRecord } from '../../domain/leyendasRecords';
import {
  LEYENDAS_TRAIT_CATALOG,
  type LeyendasTraitId,
} from '../../domain/leyendasTraits';
import { TeamCrest } from '../TeamCrest';
import { TotyCrestBadge } from '../TotyVisuals';
import { LeyendasTrophyIcon } from '../LeyendasTrophyIcon';

interface LeyendasAlbumPanelProps {
  album: LeyendasUserAlbum;
  weekKey: string;
  weekRangeLabel?: string;
  activeCareerCompletedIds?: string[];
  recordsBook?: LeyendasHistoricalRecord[];
  initialTab?: 'album' | 'records';
  mode?: 'inline' | 'modal';
  onClose?: () => void;
}

const ALL_TRAIT_IDS: LeyendasTraitId[] = [
  'SET_PIECE_SPECIALIST',
  'CLUTCH_FINISHER',
  'PLAYOFF_WALL',
  'LOCKER_ROOM_CAPTAIN',
  'TOTY_MAGNET',
  'IRON_LUNGS',
  'PRESS_DARLING',
  'GIANT_SLAYER',
];

/**
 * Reusable Weekly Challenges & Account Achievement Album for Leyendas UFRO.
 * Renders either as a modal inside LeyendasGame or inline inside AccountView ("Mi Cuenta").
 */
export function LeyendasAlbumPanel({
  album,
  weekKey,
  weekRangeLabel,
  activeCareerCompletedIds = [],
  recordsBook = [],
  initialTab = 'album',
  mode = 'inline',
  onClose,
}: LeyendasAlbumPanelProps) {
  const [activeTab, setActiveTab] = useState<'album' | 'records'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const challenges = getWeeklyChallenges(weekKey);
  const completedSet = new Set<string>([
    ...(album.completedChallengesByWeek[weekKey] ?? []),
    ...activeCareerCompletedIds,
  ]);
  const unlockedTraitSet = new Set<LeyendasTraitId>(album.unlockedTraits);

  const content = (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800 pb-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-400">
            Leyendas UFRO · Colección Personal
          </p>
          <h3 className="text-xl sm:text-2xl font-semibold text-white tracking-[-0.02em] mt-0.5">
            Desafíos Semanales y Álbum de Logros
          </h3>
          {weekRangeLabel && (
            <p className="text-xs text-zinc-400 mt-1">
              Semana activa: {weekRangeLabel} · {completedSet.size}/{challenges.length} desafíos completados
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2">
            <div>
              <span className="text-zinc-500 block text-[10px]">TOTYs</span>
              <span className="text-[#9ec8ff] font-bold">{album.totyCards.length}</span>
            </div>
            <span className="h-6 w-px bg-zinc-800" />
            <div>
              <span className="text-zinc-500 block text-[10px]">Rasgos</span>
              <span className="text-amber-300 font-bold">
                {album.unlockedTraits.length}/{ALL_TRAIT_IDS.length}
              </span>
            </div>
            <span className="h-6 w-px bg-zinc-800" />
            <div>
              <span className="text-zinc-500 block text-[10px]">Max OVR</span>
              <span className="text-white font-bold">{album.bestOvr || '—'}</span>
            </div>
          </div>

          {mode === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar desafíos y álbum"
              className="h-10 w-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Optional Segmented Tabs: Desafíos y Álbum | Libro de Récords UFRO */}
      {recordsBook.length > 0 && (
        <div
          role="tablist"
          aria-label="Secciones de colección Leyendas UFRO"
          className="inline-flex items-center gap-1 rounded-2xl bg-zinc-900 border border-zinc-800 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'album'}
            onClick={() => setActiveTab('album')}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'album'
                ? 'bg-[#707ef9] text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Desafíos y Álbum</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'records'}
            data-testid="tab-leyendas-records-book"
            onClick={() => setActiveTab('records')}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'records'
                ? 'bg-amber-300 text-[#050507] font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Libro de Récords UFRO ({recordsBook.length})</span>
          </button>
        </div>
      )}

      {activeTab === 'records' && recordsBook.length > 0 ? (
        <div data-testid="leyendas-records-book-list" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-300" />
              <h4 className="text-sm font-semibold text-white">
                Marcas Históricas Permanentes del Campus UFRO
              </h4>
            </div>
            <span className="text-xs text-zinc-400">
              {recordsBook.filter((r) => r.isUserBroken).length} de {recordsBook.length} récords batidos
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recordsBook.map((rec) => (
              <div
                key={rec.id}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  rec.isUserBroken
                    ? 'bg-amber-400/[0.08] border-amber-400/40'
                    : 'bg-zinc-900/80 border-zinc-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                        {rec.sportScope === 'ALL'
                          ? 'Todos los deportes'
                          : rec.sportScope === 'futbol'
                          ? 'Fútbol 7'
                          : 'Básquet / Vóley'}
                      </span>
                      {rec.isUserBroken && (
                        <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200 border border-amber-400/35">
                          Récord batido
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-white mt-1">{rec.title}</p>
                    <p className="text-xs text-zinc-400 mt-0.5 leading-snug">{rec.description}</p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="text-xl font-bold text-amber-300 leading-none">{rec.value}</p>
                    <p className="text-[10px] text-zinc-400 mt-0.5">{rec.unit}</p>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-zinc-300">
                  <span className="truncate font-medium">
                    {rec.holderName} · <span className="text-zinc-400">{rec.holderClub}</span>
                  </span>
                  <span className="font-mono text-zinc-500 tabular-nums shrink-0">{rec.year}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
      {/* Section 1: Weekly Challenges */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <h4 className="text-sm font-semibold text-white">
              Desafíos de la Semana ({weekKey})
            </h4>
          </div>
          <span className="text-xs font-mono text-zinc-400 tabular-nums">
            {completedSet.size} / {challenges.length} cumplidos
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {challenges.map((ch) => {
            const done = completedSet.has(ch.id);
            return (
              <div
                key={ch.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  done
                    ? 'bg-emerald-500/[0.08] border-emerald-500/35'
                    : 'bg-zinc-900/75 border-zinc-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-zinc-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{ch.title}</p>
                      <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                        {ch.description}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-mono tabular-nums shrink-0 px-2 py-0.5 rounded-md border ${
                      done
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-zinc-950 text-amber-300 border-zinc-800'
                    }`}
                  >
                    {done ? 'LOGRO' : `+${ch.rewardPoints} pts`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 2: TOTY Collector Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TotyCrestBadge className="h-4 w-auto" />
            <h4 className="text-sm font-semibold text-white">
              Cartas TOTY Coleccionadas ({album.totyCards.length})
            </h4>
          </div>
        </div>

        {album.totyCards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/60 p-5 text-center">
            <p className="text-xs text-zinc-400">
              Aún no desbloqueas cartas TOTY en tu álbum. Destaca individualmente en cualquier posición al cierre del Semestre 2 para ganar tu primera carta oficial.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {album.totyCards.slice(0, 9).map((card) => (
              <div
                key={card.id}
                className="toty-collector-card rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <TotyCrestBadge className="h-4 w-auto" />
                    <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#9ec8ff]">
                      TOTY {card.year} · {card.positionCode}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-white tabular-nums">
                    OVR {card.playerOvr}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <TeamCrest
                    escudo={card.clubEscudo}
                    sigla={card.clubSigla}
                    nombre={card.clubName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {card.playerName}
                    </p>
                    <p className="text-[11px] text-[#c7dcff]/80 truncate">
                      {card.clubName} · {card.sportLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#b8dcff]/15 text-[11px] text-[#dbeeff]/85 tabular-nums">
                  <span>Nota {card.individualRating.toFixed(1)}</span>
                  <span>{card.communityVoteShare}% votos</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 3: Unlockable Gameplay Traits */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-violet-400" />
          <h4 className="text-sm font-semibold text-white">
            Rasgos y Arquetipos Desbloqueados ({album.unlockedTraits.length}/{ALL_TRAIT_IDS.length})
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ALL_TRAIT_IDS.map((traitId) => {
            const meta = LEYENDAS_TRAIT_CATALOG[traitId];
            const unlocked = unlockedTraitSet.has(traitId);
            return (
              <div
                key={traitId}
                className={`rounded-xl border p-3 transition-colors ${
                  unlocked
                    ? 'bg-zinc-900 border-amber-400/35'
                    : 'bg-zinc-950/60 border-zinc-800/80 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white truncate">
                    {meta.name}
                  </p>
                  {unlocked && <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                  {meta.effectSummary}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 4: Trophy Vitrine */}
      {album.unlockedTrophies.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <h4 className="text-sm font-semibold text-white">
              Vitrina de Trofeos Únicos ({album.unlockedTrophies.length})
            </h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {album.unlockedTrophies.slice(0, 9).map((tr) => (
              <div
                key={tr.title}
                className="flex items-center gap-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 px-3 py-2.5"
              >
                <LeyendasTrophyIcon title={tr.title} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate">{tr.title}</p>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {tr.lastTeam} · {tr.lastYear}
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                  x{tr.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );

  if (mode === 'modal') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Desafíos Semanales y Álbum Leyendas UFRO"
        data-testid="leyendas-album-modal"
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto"
      >
        <div className="w-full max-w-4xl my-auto rounded-3xl bg-zinc-950 border border-zinc-800 p-5 sm:p-7 shadow-2xl max-h-[90vh] overflow-y-auto">
          {content}
        </div>
      </div>
    );
  }

  return (
    <section
      data-testid="account-leyendas-album"
      className="rounded-2xl bg-zinc-950/90 border border-zinc-800 p-5 sm:p-6"
    >
      {content}
    </section>
  );
}
