import { useMemo, useState } from 'react';
import { FastForward, Play, Trophy, X } from 'lucide-react';
import type { DtCareerState, DtMatch } from '../../../domain/dtCareer/types';
import {
  computeRoleAffinity,
  FC_IQ_ROLE_MAP,
  generateKeyMomentsForMatch,
  resolveKeyMomentChoice,
  type KeyMomentContext,
} from '../../../domain/dtCareer/fc27Features';
import { computeLineupChemistry } from '../../../domain/dtCareer/careerExtras';
import { quickSimMatch, type LiveMatchSimState } from '../../../domain/dtCareer/matchSimEngine';
import { DT_DISCIPLINE_GROUP_MAP } from '../../../domain/dtCareer/types';

interface DtFc27KeyMomentsModalProps {
  state: DtCareerState;
  match: DtMatch;
  onClose: () => void;
  onCommitResult: (matchId: string, simResult: LiveMatchSimState) => void;
}

export function DtFc27KeyMomentsModal({
  state,
  match,
  onClose,
  onCommitResult,
}: DtFc27KeyMomentsModalProps) {
  const homeClub = state.clubs.find((c) => c.id === match.homeClubId)!;
  const awayClub = state.clubs.find((c) => c.id === match.awayClubId)!;
  const isUserHome = match.homeClubId === state.userClubId;
  const userClub = isUserHome ? homeClub : awayClub;
  const oppClub = isUserHome ? awayClub : homeClub;

  const keyMomentCtx = useMemo<KeyMomentContext>(() => {
    const starterSet = new Set(userClub.tactics.starterIds);
    const starters = state.players.filter((p) => starterSet.has(p.id));
    const pool = starters.length > 0 ? starters : state.players.filter((p) => p.teamId === userClub.id).slice(0, 7);
    const isKeeper = (pos: string) => {
      const k = pos.trim().toLowerCase();
      return k.startsWith('arq') || k.startsWith('por') || k === 'po' || k === 'gk';
    };
    const keeper = pool.find((p) => isKeeper(p.position));
    const fieldPlayers = pool.filter((p) => !isKeeper(p.position));
    const rankedAttackers = [...fieldPlayers].sort((a, b) => {
      const aRole = computeRoleAffinity(a);
      const bRole = computeRoleAffinity(b);
      const aBonus = aRole.affinity === '++' ? 4 : aRole.affinity === '+' ? 2 : 0;
      const bBonus = bRole.affinity === '++' ? 4 : bRole.affinity === '+' ? 2 : 0;
      return b.ovr + bBonus - (a.ovr + aBonus);
    });
    const star = rankedAttackers[0];
    const partner = rankedAttackers[1];
    const starAffinity = star ? computeRoleAffinity(star) : null;
    const starRoleLabel =
      star?.assignedRole && FC_IQ_ROLE_MAP[star.assignedRole]
        ? `${FC_IQ_ROLE_MAP[star.assignedRole].shortLabel}${starAffinity?.affinity === '++' ? '++' : starAffinity?.affinity === '+' ? '+' : ''}`
        : undefined;
    const chem = computeLineupChemistry(userClub, pool);
    const duoLabel =
      star && partner && chem.score >= 65
        ? `${star.name.split(' ')[0]}–${partner.name.split(' ')[0]}`
        : undefined;
    const sharpnessAvg =
      pool.length > 0
        ? Math.round(pool.reduce((acc, p) => acc + (p.sharpness ?? 65), 0) / pool.length)
        : 65;
    const avgRoleOvrDelta =
      pool.length > 0
        ? pool.reduce((acc, p) => acc + computeRoleAffinity(p).ovrDelta, 0) / pool.length
        : 0;
    const sharpBonus = (sharpnessAvg - 65) / 650;
    const roleBonus = Math.max(-0.08, Math.min(0.08, avgRoleOvrDelta * 0.025 + sharpBonus));

    return {
      starName: star?.name,
      starRoleLabel,
      duoLabel,
      keeperName: keeper?.name,
      sharpnessAvg,
      roleBonus,
    };
  }, [state.players, userClub]);

  const moments = useMemo(
    () => generateKeyMomentsForMatch(userClub.nombre, oppClub.nombre, match.id, keyMomentCtx),
    [userClub.nombre, oppClub.nombre, match.id, keyMomentCtx]
  );

  const [stepIdx, setStepIdx] = useState(0);
  const [userGoals, setUserGoals] = useState(0);
  const [oppGoals, setOppGoals] = useState(0);
  const [userXg, setUserXg] = useState(0.45);
  const [oppXg, setOppXg] = useState(0.42);
  const [momentum, setMomentum] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const [extraYellows, setExtraYellows] = useState(0);
  const [finished, setFinished] = useState(false);

  const currentMoment = moments[stepIdx];

  const finalize = (finalUserG: number, finalOppG: number, finalUserXg: number, finalOppXg: number, yellows: number) => {
    const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
    const getStarters = (clubId: string) =>
      state.players
        .filter((p) => p.teamId === clubId && (p.suspendedMatchesRemaining ?? 0) === 0)
        .sort((a, b) => b.ovr - a.ovr)
        .slice(0, meta.startersCount);
    const baseSim = quickSimMatch({
      match,
      sportType: meta.sportType,
      homeClub,
      awayClub,
      homeStarters: getStarters(homeClub.id),
      awayStarters: getStarters(awayClub.id),
      allowDraw: match.competition === 'LIGA' || match.competition === 'LIGUILLA' || match.competition === 'AMISTOSO',
    });

    const hScore = isUserHome ? finalUserG : finalOppG;
    const aScore = isUserHome ? finalOppG : finalUserG;
    const hXg = Number((isUserHome ? finalUserXg : finalOppXg).toFixed(2));
    const aXg = Number((isUserHome ? finalOppXg : finalUserXg).toFixed(2));
    const patchedHighlights = [...baseSim.highlights];
    if (yellows > 0) {
      const userStarter = getStarters(userClub.id)[0];
      if (userStarter) {
        patchedHighlights.push({
          minute: 24,
          period: 1,
          teamId: userClub.id,
          playerId: userStarter.id,
          playerName: userStarter.name,
          type: 'YELLOW_CARD',
          text: `Tarjeta amarilla táctica a ${userStarter.name}.`,
        });
      }
    }

    const finalSim: LiveMatchSimState = {
      ...baseSim,
      homeScore: hScore,
      awayScore: aScore,
      periodScores: [
        { home: Math.floor(hScore / 2), away: Math.floor(aScore / 2) },
        { home: Math.ceil(hScore / 2), away: Math.ceil(aScore / 2) },
      ],
      highlights: patchedHighlights,
      stats: {
        home: {
          ...(baseSim.stats?.home ?? { possessionPct: 50, shots: 6, shotsOnTarget: 3, saves: 2, passesCompleted: 80, interceptions: 8, corners: 2, yellowCards: 0, redCards: 0 }),
          xg: hXg,
          yellowCards: (baseSim.stats?.home?.yellowCards ?? 0) + (isUserHome ? yellows : 0),
        },
        away: {
          ...(baseSim.stats?.away ?? { possessionPct: 50, shots: 5, shotsOnTarget: 2, saves: 3, passesCompleted: 75, interceptions: 7, corners: 2, yellowCards: 0, redCards: 0 }),
          xg: aXg,
          yellowCards: (baseSim.stats?.away?.yellowCards ?? 0) + (!isUserHome ? yellows : 0),
        },
        momentumTimeline: [0, momentum],
      },
    };
    onCommitResult(match.id, finalSim);
  };

  const handleChoose = (optIdx: number) => {
    if (!currentMoment) return;
    const option = currentMoment.options[optIdx];
    const outcome = resolveKeyMomentChoice(
      currentMoment,
      option,
      userClub.strengthOvr,
      oppClub.strengthOvr,
      `${match.id}-${state.currentDateISO}`,
      keyMomentCtx
    );
    const nextUG = userGoals + outcome.userGoalsDelta;
    const nextOG = oppGoals + outcome.oppGoalsDelta;
    const nextUX = Number((userXg + outcome.userXgDelta).toFixed(2));
    const nextOX = Number((oppXg + outcome.oppXgDelta).toFixed(2));
    const nextY = extraYellows + (outcome.yellowCardUser ? 1 : 0);

    setUserGoals(nextUG);
    setOppGoals(nextOG);
    setUserXg(nextUX);
    setOppXg(nextOX);
    setExtraYellows(nextY);
    setMomentum((m) => Math.max(-100, Math.min(100, m + outcome.momentumShift)));
    setLog((prev) => [`${currentMoment.minute}' — ${outcome.narration}`, ...prev]);

    if (stepIdx + 1 >= moments.length) {
      setFinished(true);
    } else {
      setStepIdx((i) => i + 1);
    }
  };

  const handleJumpToResult = () => {
    const remainingUser = Math.max(0, Math.round((userClub.strengthOvr - 58) / 10));
    const remainingOpp = Math.max(0, Math.round((oppClub.strengthOvr - 60) / 10));
    finalize(userGoals + remainingUser, oppGoals + remainingOpp, userXg + 0.5, oppXg + 0.4, extraYellows);
  };

  const hDisp = isUserHome ? userGoals : oppGoals;
  const aDisp = isUserHome ? oppGoals : userGoals;
  const hXgDisp = isUserHome ? userXg : oppXg;
  const aXgDisp = isUserHome ? oppXg : userXg;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-[#0c0c10] border border-white/[0.12] overflow-hidden shadow-2xl">
        {/* Header Scoreboard */}
        <div className="px-6 py-4 bg-[#111117] border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.1em] text-[#a5b0ff] font-medium">
              Momentos Clave · {match.roundLabel}
            </p>
            <p className="text-lg font-bold text-white tabular-nums">
              {homeClub.sigla} {hDisp} – {aDisp} {awayClub.sigla}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!finished && (
              <button
                type="button"
                onClick={handleJumpToResult}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-zinc-200 cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" /> Saltar al resultado
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* xG + Momentum Bar */}
        <div className="px-6 py-3 border-b border-white/[0.06] space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
            <span>xG {homeClub.sigla}: {hXgDisp.toFixed(2)}</span>
            <span>Momentum</span>
            <span>xG {awayClub.sigla}: {aXgDisp.toFixed(2)}</span>
          </div>
          <div className="relative h-2 rounded-full bg-white/[0.08] overflow-hidden">
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/30" />
            <div
              className={`absolute top-0 bottom-0 rounded-full transition-all duration-300 ${
                momentum >= 0 ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
              style={{
                left: momentum >= 0 ? '50%' : `${50 + momentum * 0.45}%`,
                width: `${Math.abs(momentum) * 0.45}%`,
              }}
            />
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {!finished && currentMoment ? (
            <>
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-300">
                  <Play className="w-3 h-3" /> Minuto {currentMoment.minute}&apos; · Momento {stepIdx + 1} de {moments.length}
                </span>
                <h3 className="text-xl font-semibold text-white">{currentMoment.title}</h3>
                <p className="text-sm text-zinc-400">{currentMoment.description}</p>
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                {currentMoment.options.map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChoose(idx)}
                    className="text-left rounded-2xl p-4 bg-[#111117] hover:bg-[#707ef9]/20 border border-white/[0.08] hover:border-[#707ef9] transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{opt.label}</p>
                      <p className="text-xs text-zinc-400">{opt.description}</p>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full ${
                        opt.riskLabel === 'Audaz'
                          ? 'bg-amber-400/20 text-amber-300'
                          : opt.riskLabel === 'Seguro'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-[#707ef9]/20 text-[#c8ceff]'
                      }`}
                    >
                      {opt.riskLabel}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="text-center space-y-4 py-4">
              <Trophy className="w-10 h-10 text-amber-300 mx-auto" />
              <div>
                <p className="text-xs uppercase tracking-[0.1em] text-zinc-400">Final del partido</p>
                <p className="text-3xl font-bold text-white tabular-nums mt-1">
                  {homeClub.sigla} {hDisp} – {aDisp} {awayClub.sigla}
                </p>
                <p className="text-xs text-zinc-400 mt-1 font-mono">
                  xG {hXgDisp.toFixed(2)} – {aXgDisp.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => finalize(userGoals, oppGoals, userXg, oppXg, extraYellows)}
                className="px-6 py-3 rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-bold cursor-pointer"
              >
                Confirmar resultado y volver al Hub
              </button>
            </div>
          )}

          {log.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06] space-y-1.5 max-h-28 overflow-y-auto">
              {log.map((entry, idx) => (
                <p key={idx} className="text-xs text-zinc-400">
                  {entry}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
