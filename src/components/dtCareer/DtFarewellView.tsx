import { useState } from 'react';
import {
  Check,
  FastForward,
  Play,
  RotateCcw,
  Save,
  Trophy,
} from 'lucide-react';
import type { DtCareerState } from '../../domain/dtCareer/types';
import {
  buildFarewellLetter,
  calculateCareerLeaderboardScore,
} from '../../domain/dtCareer/narrativeEngine';
import { TeamCrest } from '../TeamCrest';

interface DtFarewellViewProps {
  state: DtCareerState;
  isAuthenticated: boolean;
  onOpenAuth: () => void;
  onPlayFarewellMatch: (matchId: string) => void;
  onQuickSimFarewellMatch: (matchId: string) => void;
  onSaveCareerToLeaderboard: () => Promise<void>;
  onStartNewCareer: () => void;
}

export function DtFarewellView({
  state,
  isAuthenticated,
  onOpenAuth,
  onPlayFarewellMatch,
  onQuickSimFarewellMatch,
  onSaveCareerToLeaderboard,
  onStartNewCareer,
}: DtFarewellViewProps) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const farewellMatch = state.matches.find((m) => m.id === state.farewellMatchId);
  const farewellOpponent = farewellMatch
    ? state.clubs.find((c) => c.id === farewellMatch.awayClubId)
    : null;

  const letter = buildFarewellLetter(state);
  const finalScore = calculateCareerLeaderboardScore(state);
  const m = state.manager;

  const handleSave = async () => {
    if (!isAuthenticated) {
      onOpenAuth();
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await onSaveCareerToLeaderboard();
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la carrera en el ranking global.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Step 1: Before playing Farewell Match
  if (!state.farewellMatchPlayed && farewellMatch && userClub && farewellOpponent) {
    return (
      <div className="min-h-[82vh] bg-[#050507] text-zinc-100 px-4 py-10 flex items-center justify-center">
        <div className="w-full max-w-2xl rounded-3xl bg-[#0c0c10] border border-amber-400/35 p-6 sm:p-10 space-y-6 text-center">
          <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
          <div className="space-y-1.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-amber-300">
              Homenaje de la Directiva · Fin de Ciclo Universitario
            </p>
            <h1 className="text-2xl sm:text-3xl font-medium text-white">
              Partido de Despedida de {m.name}
            </h1>
            <p className="text-sm text-zinc-400 max-w-lg mx-auto">
              La directiva ha organizado un encuentro homenaje entre tu club actual y un combinado estelar de los mejores jugadores que dirigiste: <strong className="text-white">{farewellOpponent.nombre}</strong>.
            </p>
          </div>

          <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-5 grid grid-cols-11 items-center gap-2">
            <div className="col-span-5 flex flex-col items-center gap-2">
              <TeamCrest
                escudo={userClub.escudo}
                sigla={userClub.sigla}
                nombre={userClub.nombre}
                size="lg"
              />
              <span className="text-xs font-medium text-white">{userClub.nombre}</span>
            </div>
            <div className="col-span-1 font-mono text-xs text-zinc-500">VS</div>
            <div className="col-span-5 flex flex-col items-center gap-2">
              <TeamCrest
                sigla={farewellOpponent.sigla}
                nombre={farewellOpponent.nombre}
                size="lg"
              />
              <span className="text-xs font-medium text-[#c8ceff]">
                {farewellOpponent.nombre}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              id="btn-dt-play-farewell"
              onClick={() => onPlayFarewellMatch(farewellMatch.id)}
              className="min-h-[48px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Jugar despedida</span>
            </button>
            <button
              type="button"
              id="btn-dt-sim-farewell"
              onClick={() => onQuickSimFarewellMatch(farewellMatch.id)}
              className="min-h-[48px] rounded-xl bg-[#111117] hover:bg-white/[0.08] border border-white/[0.12] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <FastForward className="w-4 h-4" />
              <span>Simular despedida</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 2: Formal Farewell Letter & Global Leaderboard Save
  return (
    <div className="min-h-[82vh] bg-[#050507] text-zinc-100 px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <article className="rounded-3xl bg-[#0c0c10] border border-white/[0.1] overflow-hidden">
          <div className="px-6 sm:px-10 py-7 border-b border-white/[0.08] bg-[#111117] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-[0.12em] text-amber-300">
                {letter.legacyRank}
              </p>
              <h1 className="text-2xl sm:text-3xl font-medium text-white">
                {letter.title}
              </h1>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-zinc-500">Puntaje Global</p>
              <p className="text-2xl font-mono font-semibold text-[#c8ceff] tabular-nums">
                {finalScore.toLocaleString('es-CL')}
              </p>
            </div>
          </div>

          <div className="px-6 sm:px-10 py-8 space-y-5 text-sm leading-relaxed text-zinc-300">
            {letter.body.map((p, idx) => (
              <p key={idx} className={idx === 0 ? 'text-base font-medium text-white' : ''}>
                {p}
              </p>
            ))}

            {/* Career Stats Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/[0.08]">
              <div className="rounded-xl bg-[#111117] p-3.5">
                <p className="text-[11px] text-zinc-500">Temporadas</p>
                <p className="text-xl font-mono font-semibold text-white tabular-nums">
                  {Math.max(1, m.seasonsCompleted)}
                </p>
              </div>
              <div className="rounded-xl bg-[#111117] p-3.5">
                <p className="text-[11px] text-zinc-500">Títulos</p>
                <p className="text-xl font-mono font-semibold text-amber-300 tabular-nums">
                  {m.titles.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#111117] p-3.5">
                <p className="text-[11px] text-zinc-500">Récord</p>
                <p className="text-lg font-mono font-semibold text-white tabular-nums">
                  {m.totalWins}G-{m.totalDraws}E-{m.totalLosses}P
                </p>
              </div>
              <div className="rounded-xl bg-[#111117] p-3.5">
                <p className="text-[11px] text-zinc-500">Reputación</p>
                <p className="text-xl font-mono font-semibold text-[#c8ceff] tabular-nums">
                  {m.reputation}
                </p>
              </div>
            </div>

            {m.titles.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-medium text-zinc-400">Vitrina de Trofeos</p>
                <div className="flex flex-wrap gap-2">
                  {m.titles.map((t) => (
                    <span
                      key={t.id}
                      className="text-xs text-amber-200 bg-amber-500/10 border border-amber-400/30 rounded-lg px-3 py-1.5"
                    >
                      {t.title} ({t.clubName})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {saveError && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-4 py-2.5">
                {saveError}
              </p>
            )}

            {/* Final CTA Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/[0.08]">
              <button
                type="button"
                id="btn-dt-save-career"
                disabled={saving || state.savedToLeaderboard}
                onClick={handleSave}
                className="min-h-[48px] rounded-xl bg-white hover:bg-zinc-200 disabled:bg-emerald-500 disabled:text-white text-[#050507] text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                {state.savedToLeaderboard ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Carrera guardada en el ranking</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>
                      {saving
                        ? 'Guardando...'
                        : isAuthenticated
                          ? 'Guardar carrera'
                          : 'Iniciar sesión y guardar carrera'}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                id="btn-dt-new-career"
                onClick={onStartNewCareer}
                className="min-h-[48px] rounded-xl bg-[#111117] hover:bg-white/[0.08] border border-white/[0.12] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Comenzar nueva carrera</span>
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
