import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Crown,
  Eye,
  Shield,
  Sparkles,
  Star,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import type { DtClub, DtSeasonAwards, DtTotyEntry } from '../../domain/dtCareer/types';

interface DtTotyGalaModalProps {
  awards: DtSeasonAwards;
  userClub?: DtClub;
  disciplineLabel: string;
  isFootball: boolean;
  onClose: () => void;
}

const TOTY_FRAME_SRC = '/assets/aistudio/TOTY_VACIO_ed9e6221.png';

function extractSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName.toUpperCase();
  if (parts.length >= 3) return parts[1].toUpperCase();
  return parts[parts.length - 1].toUpperCase();
}

export const DtTotyGalaModal: React.FC<DtTotyGalaModalProps> = ({
  awards,
  userClub,
  disciplineLabel,
  isFootball,
  onClose,
}) => {
  const [stage, setStage] = useState<'awards' | 'lineup' | 'summary'>('awards');
  const [revealedAwardKeys, setRevealedAwardKeys] = useState<Record<string, boolean>>({});
  const [revealedCardIds, setRevealedCardIds] = useState<Record<string, boolean>>({});

  const individualAwards = useMemo(() => {
    const items: Array<{
      key: string;
      title: string;
      subtitle: string;
      entry: DtTotyEntry | null;
      icon: 'young' | 'def' | 'scorer' | 'mvp';
      statText: string;
    }> = [
      {
        key: 'young',
        title: 'Jugador Revelación',
        subtitle: 'Mejor Sub-20 de la temporada',
        entry: awards.bestYoungster,
        icon: 'young',
        statText: awards.bestYoungster
          ? `Nota ${awards.bestYoungster.avgRating.toFixed(2)} · OVR ${awards.bestYoungster.ovr}`
          : '',
      },
      {
        key: 'def',
        title: isFootball ? 'Mejor Defensor / Arquero' : 'Mejor Defensor',
        subtitle: 'Solidez en el bloque posterior',
        entry: awards.bestDefender,
        icon: 'def',
        statText: awards.bestDefender
          ? `${awards.bestDefender.cleanSheets ?? 0} vallas invictas · Nota ${awards.bestDefender.avgRating.toFixed(2)}`
          : '',
      },
      {
        key: 'scorer',
        title: isFootball ? 'Bota de Oro' : 'Máximo Anotador',
        subtitle: isFootball ? 'Goleador del año' : 'Líder en puntos anotados',
        entry: awards.topScorer,
        icon: 'scorer',
        statText: awards.topScorer
          ? `${awards.topScorer.goalsOrPoints} ${isFootball ? 'goles' : 'pts'} en ${awards.topScorer.pj ?? 0} PJ`
          : '',
      },
      {
        key: 'mvp',
        title: 'MVP de la Temporada',
        subtitle: 'Mejor jugador absoluto del campeonato',
        entry: awards.mvp,
        icon: 'mvp',
        statText: awards.mvp
          ? `Nota ${awards.mvp.avgRating.toFixed(2)} · ${awards.mvp.goalsOrPoints} ${isFootball ? 'G' : 'PTS'} · ${awards.mvp.assistsOrRebounds} ${isFootball ? 'A' : 'AST'}`
          : '',
      },
    ];
    return items.filter((item) => Boolean(item.entry));
  }, [awards, isFootball]);

  const userTotyEntries = useMemo(
    () => awards.toty.filter((t) => t.isUserClub),
    [awards.toty]
  );

  const allAwardsRevealed = individualAwards.every((a) => revealedAwardKeys[a.key]);
  const revealedLineupCount = awards.toty.filter((t) => revealedCardIds[t.playerId]).length;
  const allLineupRevealed = revealedLineupCount === awards.toty.length;

  const revealAllAwards = () => {
    const next: Record<string, boolean> = {};
    for (const a of individualAwards) next[a.key] = true;
    setRevealedAwardKeys(next);
  };

  const revealAllCards = () => {
    const next: Record<string, boolean> = {};
    for (const t of awards.toty) next[t.playerId] = true;
    setRevealedCardIds(next);
  };

  return (
    <div className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-3xl bg-[#07090f] border border-amber-400/35 shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden my-auto">
        {/* Ceremonial Header */}
        <div className="relative px-5 py-4 sm:px-7 sm:py-5 border-b border-amber-400/20 bg-gradient-to-r from-[#12101a] via-[#1c160c] to-[#0b0f1b] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.26em] text-amber-300">
                NOT F.C · Gala Oficial {awards.seasonYear}
              </p>
              <h2 className="text-lg sm:text-2xl font-black text-white tracking-tight truncate">
                Revelación TOTY · {disciplineLabel}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Gala TOTY"
            className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stage Indicator Bar */}
        <div className="px-5 sm:px-7 py-3 bg-[#0a0d16] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {[
              { id: 'awards' as const, label: '1. Premios Individuales' },
              { id: 'lineup' as const, label: '2. Cartas TOTY' },
              { id: 'summary' as const, label: '3. Resumen de Gala' },
            ].map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => setStage(step.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  stage === step.id
                    ? 'bg-amber-400 text-zinc-950'
                    : 'bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10'
                }`}
              >
                {step.label}
              </button>
            ))}
          </div>

          <div className="text-xs font-semibold text-zinc-400 tabular-nums">
            {userClub ? (
              <span>
                Nominados de <strong className="text-amber-300">{userClub.sigla}</strong>:{' '}
                <strong className="text-white">{userTotyEntries.length}</strong>
              </span>
            ) : null}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-7 max-h-[72vh] overflow-y-auto">
          {stage === 'awards' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    Distinciones Individuales {awards.seasonYear}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Haz clic en cada sobre dorado para descubrir a los ganadores elegidos por su rendimiento real de la temporada.
                  </p>
                </div>
                {!allAwardsRevealed && (
                  <button
                    type="button"
                    onClick={revealAllAwards}
                    className="px-4 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/40 text-amber-200 text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                    Revelar todos
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {individualAwards.map((item) => {
                  const isOpen = Boolean(revealedAwardKeys[item.key]);
                  const entry = item.entry!;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setRevealedAwardKeys((prev) => ({ ...prev, [item.key]: true }))
                      }
                      className={`text-left rounded-2xl border p-4 transition-all ${
                        isOpen
                          ? entry.isUserClub
                            ? 'bg-gradient-to-br from-amber-500/20 via-[#141724] to-[#0c101b] border-amber-300/60 shadow-[0_0_25px_rgba(251,191,36,0.16)]'
                            : 'bg-[#111522] border-amber-400/30'
                          : 'bg-[#0d111b] border-white/10 hover:border-amber-300/40 hover:bg-[#131826]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-300/30 flex items-center justify-center text-amber-300 shrink-0">
                            {item.icon === 'mvp' && <Crown className="w-4 h-4" />}
                            {item.icon === 'scorer' && <Target className="w-4 h-4" />}
                            {item.icon === 'def' && <Shield className="w-4 h-4" />}
                            {item.icon === 'young' && <Sparkles className="w-4 h-4" />}
                          </div>
                          <div>
                            <p className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-zinc-400">{item.subtitle}</p>
                          </div>
                        </div>
                        {isOpen && entry.isUserClub && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[10px] font-black uppercase">
                            Tu Club
                          </span>
                        )}
                      </div>

                      {isOpen ? (
                        <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-base font-black text-white truncate">
                              {entry.playerName}
                            </p>
                            <p className="text-xs text-zinc-300 truncate">
                              {entry.clubName} · {entry.position}
                              {entry.teamHighlight ? ` · ${entry.teamHighlight}` : ''}
                            </p>
                            <p className="text-[11px] font-bold text-amber-300 mt-1 tabular-nums">
                              {item.statText}
                            </p>
                          </div>
                          <div className="w-12 h-12 rounded-xl bg-amber-400/15 border border-amber-300/40 flex flex-col items-center justify-center shrink-0">
                            <span className="text-lg font-black text-amber-200 leading-none tabular-nums">
                              {entry.ovr}
                            </span>
                            <span className="text-[9px] font-bold text-amber-300/80 uppercase">
                              OVR
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-bold text-amber-200/85">
                          <span>Toca para abrir el sobre oficial</span>
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Best Manager Banner */}
              <div className="rounded-2xl bg-[#111522] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center text-indigo-300">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-indigo-300">
                      Mejor Director Técnico {awards.seasonYear}
                    </p>
                    <p className="text-sm sm:text-base font-black text-white">
                      {awards.bestManagerName}
                      {awards.bestManagerClub ? (
                        <span className="text-zinc-400 font-semibold"> · {awards.bestManagerClub}</span>
                      ) : null}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setStage('lineup')}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors"
                >
                  Ir a Revelación TOTY
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {stage === 'lineup' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    Equipo del Año · TOTY {awards.seasonYear}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Toca cada carta sellada para revelar al elegido en su posición ({revealedLineupCount}/{awards.toty.length} reveladas).
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {!allLineupRevealed && (
                    <button
                      type="button"
                      onClick={revealAllCards}
                      className="px-4 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/40 text-amber-200 text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                      Revelar equipo completo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStage('summary')}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors"
                  >
                    Resumen
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {awards.toty.map((entry) => {
                  const revealed = Boolean(revealedCardIds[entry.playerId]);
                  const surname = extractSurname(entry.playerName);
                  return (
                    <button
                      key={`${entry.slotLabel}-${entry.playerId}`}
                      type="button"
                      onClick={() =>
                        setRevealedCardIds((prev) => ({ ...prev, [entry.playerId]: true }))
                      }
                      className="group relative aspect-[3/4.1] rounded-2xl overflow-hidden text-left focus:outline-none focus:ring-2 focus:ring-amber-300 transition-transform hover:-translate-y-1"
                    >
                      <img
                        src={TOTY_FRAME_SRC}
                        alt={`Carta TOTY ${entry.slotLabel}`}
                        className={`absolute inset-0 w-full h-full object-contain pointer-events-none select-none transition-all duration-300 ${
                          revealed ? 'opacity-100 scale-100' : 'opacity-45 grayscale brightness-75 group-hover:opacity-75'
                        }`}
                      />

                      {!revealed ? (
                        <div className="relative z-10 h-full flex flex-col items-center justify-center p-4 text-center">
                          <span className="px-2.5 py-1 rounded-md bg-black/70 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase tracking-widest mb-3">
                            {entry.slotLabel}
                          </span>
                          <Trophy className="w-8 h-8 text-amber-300/80 mb-2" />
                          <p className="text-xs font-black text-white uppercase tracking-wider">
                            Tocar para revelar
                          </p>
                          <p className="text-[10px] text-zinc-400 mt-1">
                            TOTY {awards.seasonYear}
                          </p>
                        </div>
                      ) : (
                        <div className="relative z-10 h-full flex flex-col justify-between p-4 sm:p-5">
                          {/* Top row: OVR + Position + User Club marker */}
                          <div className="flex items-start justify-between pt-3">
                            <div className="bg-black/65 backdrop-blur-sm rounded-lg px-2 py-1 border border-amber-300/40 text-center">
                              <p className="text-lg font-black text-amber-200 leading-none tabular-nums">
                                {entry.ovr}
                              </p>
                              <p className="text-[9px] font-black text-amber-300 uppercase tracking-wider mt-0.5">
                                {entry.slotLabel}
                              </p>
                            </div>

                            {entry.isUserClub ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950 text-[9px] font-black uppercase flex items-center gap-1">
                                <Star className="w-2.5 h-2.5 fill-current" />
                                Tu Club
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-black/70 border border-white/15 text-zinc-200 text-[9px] font-black uppercase">
                                {entry.clubSigla}
                              </span>
                            )}
                          </div>

                          {/* Bottom info panel */}
                          <div className="bg-black/75 backdrop-blur-sm rounded-xl p-2.5 border border-amber-300/30 text-center mb-2">
                            <p className="text-sm sm:text-base font-black text-white tracking-wide truncate">
                              {surname}
                            </p>
                            <p className="text-[10px] font-bold text-amber-200/90 truncate">
                              {entry.clubName}
                            </p>
                            {entry.teamHighlight && (
                              <p className="text-[9px] font-semibold text-zinc-300 truncate mt-0.5">
                                {entry.teamHighlight}
                              </p>
                            )}
                            <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-center gap-2 text-[10px] font-bold text-zinc-200 tabular-nums">
                              <span>Nota {entry.avgRating.toFixed(1)}</span>
                              <span className="text-zinc-500">·</span>
                              {entry.slotLabel === 'POR' || entry.slotLabel === 'DEF' ? (
                                <span>{entry.cleanSheets ?? 0} VI</span>
                              ) : (
                                <span>
                                  {entry.goalsOrPoints} {isFootball ? 'G' : 'PTS'}
                                </span>
                              )}
                              <span className="text-zinc-500">·</span>
                              <span>{entry.pj ?? 0} PJ</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {stage === 'summary' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-[#121625] to-[#0a0e19] border border-amber-300/35 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.25em] text-amber-300">
                      Cierre de Ceremonia {awards.seasonYear}
                    </p>
                    <h3 className="text-xl sm:text-2xl font-black text-white mt-1">
                      {userTotyEntries.length > 0
                        ? `¡${userClub?.nombre ?? 'Tu club'} brilla con ${userTotyEntries.length} figura(s) en el TOTY!`
                        : `Gala TOTY ${awards.seasonYear} completada`}
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-300 mt-2 max-w-2xl">
                      {userClub
                        ? userTotyEntries.length > 0
                          ? `${userClub.fanClubName} celebró cada nombramiento en redes y ya palpita el cierre oficial de la temporada.`
                          : `${userClub.fanClubName} respaldó al plantel y ya sueña con colocar figuras propias en el Equipo del Año próximo.`
                        : 'Todos los premios quedaron registrados en el Salón de la Fama de NOT F.C.'}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-black/50 border border-amber-400/30 px-4 py-3 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Bonus Ranking DT
                    </p>
                    <p className="text-2xl font-black text-amber-300 tabular-nums">
                      +{awards.userAwardBonusPoints} pts
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {awards.toty.map((entry) => (
                  <div
                    key={`sum-${entry.slotLabel}-${entry.playerId}`}
                    className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 ${
                      entry.isUserClub
                        ? 'bg-amber-400/10 border-amber-300/40'
                        : 'bg-[#101420] border-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-white/10 text-amber-300">
                          {entry.slotLabel}
                        </span>
                        <p className="text-sm font-black text-white truncate">
                          {entry.playerName}
                        </p>
                      </div>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {entry.clubName}
                        {entry.teamHighlight ? ` · ${entry.teamHighlight}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-sm font-black text-amber-300">OVR {entry.ovr}</p>
                      <p className="text-[11px] text-zinc-400">
                        Nota {entry.avgRating.toFixed(2)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Continuar en NOT F.C
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
