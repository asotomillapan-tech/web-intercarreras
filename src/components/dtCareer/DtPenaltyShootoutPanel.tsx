import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  FastForward,
  Shield,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import type { DtClub, PenaltyDirection } from '../../domain/dtCareer/types';
import type { LiveMatchSimState } from '../../domain/dtCareer/matchSimEngine';
import { getContrastTextColor } from '../../domain/dtCareer/clubValuation';
import {
  playBallKick,
  playGoalCelebrationSfx,
  playMatchWhistle,
  playSaveThud,
} from '../../domain/dtCareer/matchAudio';
import { TeamCrest } from '../TeamCrest';
import { EDITORIAL_EASE, SectionKicker } from '../MotionPrimitives';

interface DtPenaltyShootoutPanelProps {
  sim: LiveMatchSimState;
  homeClub: DtClub;
  awayClub: DtClub;
  homeColor: string;
  awayColor: string;
  userSide: 'home' | 'away';
  roundLabel: string;
  soundOn: boolean;
  onTakeKick: (choice: { aim?: PenaltyDirection; keeperDive?: PenaltyDirection }) => void;
  onSimulateRest: () => void;
  onProceedToPost: () => void;
}

const DIR_COORDS: Record<PenaltyDirection, { ballX: number; ballY: number; gkX: number; gkRot: number }> = {
  LEFT: { ballX: 25, ballY: 19, gkX: 29, gkRot: -38 },
  CENTER: { ballX: 50, ballY: 18, gkX: 50, gkRot: 0 },
  RIGHT: { ballX: 75, ballY: 19, gkX: 71, gkRot: 38 },
};

export function DtPenaltyShootoutPanel({
  sim,
  homeClub,
  awayClub,
  homeColor,
  awayColor,
  userSide,
  roundLabel,
  soundOn,
  onTakeKick,
  onSimulateRest,
  onProceedToPost,
}: DtPenaltyShootoutPanelProps) {
  const ps = sim.penaltyShootout;
  const [animating, setAnimating] = useState(false);

  const lastKick = ps?.lastKick ?? null;
  const kickCount = ps?.kicks.length ?? 0;

  useEffect(() => {
    if (!lastKick || kickCount === 0) return;
    setAnimating(true);
    if (soundOn) {
      playBallKick();
      const sfxTimer = window.setTimeout(() => {
        if (lastKick.outcome === 'GOAL') {
          playGoalCelebrationSfx();
        } else {
          playSaveThud();
        }
        if (ps?.finished) {
          playMatchWhistle('long');
        }
      }, 220);
      const animTimer = window.setTimeout(() => setAnimating(false), 650);
      return () => {
        window.clearTimeout(sfxTimer);
        window.clearTimeout(animTimer);
      };
    }
    const animTimer = window.setTimeout(() => setAnimating(false), 650);
    return () => window.clearTimeout(animTimer);
  }, [kickCount, lastKick, ps?.finished, soundOn]);

  if (!ps) return null;

  const isUserKicking = ps.turnSide === userSide;
  const activeSide = ps.finished ? ps.lastKick?.side ?? 'home' : ps.turnSide;
  const currentTakerList = ps.turnSide === 'home' ? ps.homeTakers : ps.awayTakers;
  const currentTakenCount = ps.turnSide === 'home' ? ps.homeTaken : ps.awayTaken;
  const nextTaker = currentTakerList[currentTakenCount % currentTakerList.length];
  const nextKeeper = ps.turnSide === 'home' ? ps.awayKeeper : ps.homeKeeper;

  const kickerColor =
    (lastKick && animating ? lastKick.side : activeSide) === 'home' ? homeColor : awayColor;
  const keeperColor =
    (lastKick && animating ? lastKick.side : activeSide) === 'home' ? awayColor : homeColor;
  const kickerInk = getContrastTextColor(kickerColor);
  const keeperInk = getContrastTextColor(keeperColor);

  const slotsCount = Math.max(5, ps.homeTaken, ps.awayTaken, ps.finished ? 5 : ps.currentRound);
  const homeKicks = ps.kicks.filter((k) => k.side === 'home');
  const awayKicks = ps.kicks.filter((k) => k.side === 'away');

  // Target visual positions during/after kick
  const showShot = Boolean(lastKick);
  const aimPos = lastKick ? DIR_COORDS[lastKick.aim] : { ballX: 50, ballY: 50 };
  const divePos = lastKick ? DIR_COORDS[lastKick.keeperDive] : { gkX: 50, gkRot: 0 };
  const finalBallX =
    !showShot
      ? 50
      : lastKick?.outcome === 'POST'
        ? lastKick.aim === 'LEFT'
          ? 16
          : lastKick.aim === 'RIGHT'
            ? 84
            : 50
        : aimPos.ballX;
  const finalBallY =
    !showShot
      ? 50
      : lastKick?.outcome === 'POST'
        ? 9.5
        : lastKick?.outcome === 'SAVED'
          ? 24
          : aimPos.ballY;

  const winnerClub =
    ps.winnerSide === 'home' ? homeClub : ps.winnerSide === 'away' ? awayClub : null;

  const triggerChoice = (dir: PenaltyDirection) => {
    if (ps.finished || animating) return;
    if (isUserKicking) {
      onTakeKick({ aim: dir });
    } else {
      onTakeKick({ keeperDive: dir });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
      className="min-h-[82vh] bg-[#050507] text-zinc-100 py-6 px-4"
    >
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header Scoreboard */}
        <div className="obsidian-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
            <SectionKicker
              index="PEN"
              label={`Tanda de Penales · ${roundLabel}`}
            />
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                Reglamentario {sim.homeScore} — {sim.awayScore}
              </span>
              {ps.suddenDeath && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/45 text-[10px] font-mono uppercase text-amber-200">
                  Muerte súbita · Ronda {ps.currentRound}
                </span>
              )}
            </div>
          </div>

          {/* Score + Kick Trackers */}
          <div className="grid grid-cols-1 sm:grid-cols-11 items-center gap-4">
            {/* Home Club */}
            <div className="sm:col-span-4 space-y-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-3 h-3 rounded-full border border-white/50 shrink-0"
                  style={{ backgroundColor: homeColor }}
                />
                <TeamCrest
                  escudo={homeClub.escudo}
                  sigla={homeClub.sigla}
                  nombre={homeClub.nombre}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {homeClub.nombre}
                  </p>
                  <p className="text-[10px] font-mono text-zinc-500 uppercase">
                    Local {userSide === 'home' ? '· Tu club' : ''}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Penales local">
                {Array.from({ length: slotsCount }).map((_, i) => {
                  const k = homeKicks[i];
                  const isActive = !ps.finished && ps.turnSide === 'home' && i === homeKicks.length;
                  return (
                    <span
                      key={i}
                      className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-mono transition-colors ${
                        k
                          ? k.scored
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-rose-500/20 border-rose-400 text-rose-300'
                          : isActive
                            ? 'bg-[#707ef9]/25 border-[#707ef9] text-white animate-pulse'
                            : 'bg-[#111117] border-white/[0.1] text-zinc-600'
                      }`}
                    >
                      {k ? (
                        k.scored ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <X className="w-3 h-3" />
                        )
                      ) : (
                        i + 1
                      )}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Central Penalty Score */}
            <div className="sm:col-span-3 text-center py-1">
              <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#a5b0ff]">
                Penales
              </p>
              <div className="flex items-center justify-center gap-3 text-4xl sm:text-5xl font-mono font-semibold text-white tabular-nums mt-1">
                <motion.span
                  key={`pen-h-${ps.homeScore}`}
                  initial={{ scale: 1.35, color: '#a5b0ff' }}
                  animate={{ scale: 1, color: '#ffffff' }}
                  transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
                >
                  {ps.homeScore}
                </motion.span>
                <span className="text-zinc-600 text-3xl">—</span>
                <motion.span
                  key={`pen-a-${ps.awayScore}`}
                  initial={{ scale: 1.35, color: '#a5b0ff' }}
                  animate={{ scale: 1, color: '#ffffff' }}
                  transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
                >
                  {ps.awayScore}
                </motion.span>
              </div>
            </div>

            {/* Away Club */}
            <div className="sm:col-span-4 space-y-2 sm:text-right">
              <div className="flex items-center sm:justify-end gap-2.5">
                <div className="min-w-0 order-2 sm:order-1">
                  <p className="text-sm font-medium text-white truncate">
                    {awayClub.nombre}
                  </p>
                  <p className="text-[10px] font-mono text-zinc-500 uppercase">
                    Visita {userSide === 'away' ? '· Tu club' : ''}
                  </p>
                </div>
                <TeamCrest
                  escudo={awayClub.escudo}
                  sigla={awayClub.sigla}
                  nombre={awayClub.nombre}
                  size="sm"
                  className="order-1 sm:order-2"
                />
                <span
                  className="w-3 h-3 rounded-full border border-white/50 shrink-0 order-3"
                  style={{ backgroundColor: awayColor }}
                />
              </div>
              <div className="flex flex-wrap items-center sm:justify-end gap-1.5" aria-label="Penales visita">
                {Array.from({ length: slotsCount }).map((_, i) => {
                  const k = awayKicks[i];
                  const isActive = !ps.finished && ps.turnSide === 'away' && i === awayKicks.length;
                  return (
                    <span
                      key={i}
                      className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-mono transition-colors ${
                        k
                          ? k.scored
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-rose-500/20 border-rose-400 text-rose-300'
                          : isActive
                            ? 'bg-[#707ef9]/25 border-[#707ef9] text-white animate-pulse'
                            : 'bg-[#111117] border-white/[0.1] text-zinc-600'
                      }`}
                    >
                      {k ? (
                        k.scored ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <X className="w-3 h-3" />
                        )
                      ) : (
                        i + 1
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2D Animated Penalty Goalmouth */}
          <div className="relative w-full max-w-[660px] mx-auto aspect-[100/58] rounded-2xl border border-white/[0.14] overflow-hidden bg-[#080a10] shadow-2xl">
            <svg
              viewBox="0 0 100 58"
              className="w-full h-full block"
              aria-label="Arco de definición por penales"
            >
              {/* Night stadium backdrop */}
              <rect x="0" y="0" width="100" height="31" fill="#080a10" />
              <ellipse cx="50" cy="4" rx="46" ry="12" fill="rgba(112,126,249,0.12)" />

              {/* Grass stripes */}
              <rect x="0" y="31" width="100" height="27" fill="#0f5132" />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <rect
                  key={i}
                  x={i * 16.66}
                  y="31"
                  width="16.66"
                  height="27"
                  fill={i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)'}
                />
              ))}

              {/* Penalty box lines & spot */}
              <line x1="0" y1="31" x2="100" y2="31" stroke="rgba(255,255,255,0.55)" strokeWidth="0.6" />
              <rect
                x="11"
                y="31"
                width="78"
                height="24"
                fill="none"
                stroke="rgba(255,255,255,0.38)"
                strokeWidth="0.5"
              />
              <circle cx="50" cy="49.5" r="1.15" fill="rgba(255,255,255,0.8)" />

              {/* Goal Net Mesh */}
              <rect
                x="18"
                y="10"
                width="64"
                height="21"
                fill="rgba(255,255,255,0.05)"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="0.35"
              />
              {[24, 30, 36, 42, 48, 54, 60, 66, 72, 78].map((gx) => (
                <line
                  key={`nx-${gx}`}
                  x1={gx}
                  y1="10"
                  x2={gx}
                  y2="31"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="0.25"
                />
              ))}
              {[14, 18, 22, 26].map((gy) => (
                <line
                  key={`ny-${gy}`}
                  x1="18"
                  y1={gy}
                  x2="82"
                  y2={gy}
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="0.25"
                />
              ))}

              {/* Target Zone Hints while waiting for user input */}
              {!ps.finished && !animating && (
                <g opacity="0.55">
                  <circle
                    cx="25"
                    cy="19"
                    r="3.8"
                    fill="rgba(112,126,249,0.14)"
                    stroke="#a5b0ff"
                    strokeWidth="0.4"
                    strokeDasharray="1.2 1"
                  />
                  <circle
                    cx="50"
                    cy="18"
                    r="3.8"
                    fill="rgba(112,126,249,0.14)"
                    stroke="#a5b0ff"
                    strokeWidth="0.4"
                    strokeDasharray="1.2 1"
                  />
                  <circle
                    cx="75"
                    cy="19"
                    r="3.8"
                    fill="rgba(112,126,249,0.14)"
                    stroke="#a5b0ff"
                    strokeWidth="0.4"
                    strokeDasharray="1.2 1"
                  />
                </g>
              )}

              {/* Goal Frame (Crossbar & Posts) */}
              <path
                d="M 18 31 L 18 10 L 82 10 L 82 31"
                fill="none"
                stroke="#f8fafc"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Goalkeeper */}
              <motion.g
                initial={false}
                animate={{
                  x: showShot ? divePos.gkX : 50,
                  y: showShot && lastKick?.keeperDive !== 'CENTER' ? 24 : 26,
                  rotate: showShot ? divePos.gkRot : 0,
                }}
                transition={{ duration: 0.32, ease: EDITORIAL_EASE }}
              >
                <ellipse cx="0" cy="4.2" rx="4.2" ry="1.1" fill="rgba(0,0,0,0.35)" />
                {/* Body + Gloves */}
                <line x1="-5.2" y1="-0.8" x2="5.2" y2="-0.8" stroke={keeperColor} strokeWidth="2.1" strokeLinecap="round" />
                <circle cx="-5.5" cy="-0.8" r="1.4" fill="#ffffff" />
                <circle cx="5.5" cy="-0.8" r="1.4" fill="#ffffff" />
                <circle cx="0" cy="0" r="3.2" fill={keeperColor} stroke="#ffffff" strokeWidth="0.55" />
                <text
                  y="1.05"
                  textAnchor="middle"
                  fontSize="2.3"
                  fontWeight="700"
                  fill={keeperInk}
                  fontFamily="monospace"
                >
                  GK
                </text>
              </motion.g>

              {/* Shot trajectory line */}
              {showShot && (
                <line
                  x1="50"
                  y1="49.5"
                  x2={finalBallX}
                  y2={finalBallY}
                  stroke={
                    lastKick?.outcome === 'GOAL'
                      ? 'rgba(52, 211, 153, 0.55)'
                      : 'rgba(251, 113, 133, 0.55)'
                  }
                  strokeWidth="0.65"
                  strokeDasharray="1.8 1.2"
                />
              )}

              {/* Penalty Ball */}
              <motion.g
                key={`ball-${kickCount}`}
                initial={{ x: 50, y: 49.5, scale: 1.15 }}
                animate={{
                  x: finalBallX,
                  y: finalBallY,
                  scale: showShot ? 0.85 : 1.1,
                }}
                transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
              >
                <circle cy="1.1" r="1.9" fill="rgba(0,0,0,0.4)" />
                <circle r="2.05" fill="#ffffff" stroke="#0f172a" strokeWidth="0.45" />
                <circle r="0.7" fill="#0f172a" />
              </motion.g>

              {/* Kicker marker behind penalty spot */}
              <g transform="translate(50, 54.2)">
                <circle r="2.6" fill={kickerColor} stroke="#ffffff" strokeWidth="0.5" />
                <text
                  y="0.9"
                  textAnchor="middle"
                  fontSize="2.05"
                  fontWeight="700"
                  fill={kickerInk}
                  fontFamily="monospace"
                >
                  {lastKick && animating ? lastKick.takerDorsal : nextTaker?.dorsal ?? 10}
                </text>
              </g>
            </svg>

            {/* Floating outcome toast */}
            <AnimatePresence>
              {lastKick && (
                <motion.div
                  key={`pen-toast-${kickCount}`}
                  initial={{ opacity: 0, y: 8, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
                  className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-[#050507]/90 border border-white/[0.16] backdrop-blur-md text-xs font-mono font-semibold whitespace-nowrap shadow-xl"
                >
                  {lastKick.outcome === 'GOAL' ? (
                    <span className="text-emerald-300">
                      ¡GOL! #{lastKick.takerDorsal} {lastKick.takerName.split(' ')[0]}
                    </span>
                  ) : lastKick.outcome === 'SAVED' ? (
                    <span className="text-amber-300">
                      ¡ATAJÓ {(lastKick.keeperName ?? 'Arquero').split(' ')[0].toUpperCase()}!
                    </span>
                  ) : (
                    <span className="text-rose-300">¡AL PALO! Penal fallado</span>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Live Commentary Banner */}
          <div className="rounded-xl bg-[#111117] border border-white/[0.08] px-4 py-3 text-xs sm:text-sm text-zinc-100 flex items-center justify-between gap-3">
            <span>{sim.lastBanner}</span>
            <span className="font-mono text-[11px] text-[#a5b0ff] shrink-0">
              Ronda {ps.currentRound}
            </span>
          </div>

          {/* Interactive Controls OR Winner CTA */}
          {ps.finished && winnerClub ? (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/35 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
                <div>
                  <p className="text-xs font-mono uppercase text-emerald-300">
                    Definición completada
                  </p>
                  <p className="text-base font-medium text-white">
                    {winnerClub.nombre} avanza tras ganar {ps.homeScore} — {ps.awayScore} en penales
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="btn-dt-pen-finish"
                onClick={onProceedToPost}
                className="w-full sm:w-auto min-h-[46px] px-6 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium cursor-pointer shrink-0"
              >
                Ver resumen final
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-white font-medium">
                  {isUserKicking ? (
                    <>
                      <Target className="w-4 h-4 text-[#a5b0ff]" />
                      <span>
                        Tu turno de patear: #{nextTaker?.dorsal} {nextTaker?.name}{' '}
                        <span className="font-mono text-zinc-400">(OVR {nextTaker?.ovr})</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <Shield className="w-4 h-4 text-emerald-400" />
                      <span>
                        Tu arquero al arco ({nextKeeper.name}, OVR {nextKeeper.ovr}) · Elige dónde volar
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  id="btn-dt-pen-sim-rest"
                  onClick={onSimulateRest}
                  className="text-xs text-zinc-400 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>Simular resto de la tanda</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      dir: 'LEFT' as PenaltyDirection,
                      label: isUserKicking ? 'Patear izquierda' : 'Volar izquierda',
                      icon: ArrowLeft,
                    },
                    {
                      dir: 'CENTER' as PenaltyDirection,
                      label: isUserKicking ? 'Patear al centro' : 'Quedarse al centro',
                      icon: ArrowUp,
                    },
                    {
                      dir: 'RIGHT' as PenaltyDirection,
                      label: isUserKicking ? 'Patear derecha' : 'Volar derecha',
                      icon: ArrowRight,
                    },
                  ] as const
                ).map((btn) => {
                  const Icon = btn.icon;
                  return (
                    <motion.button
                      key={btn.dir}
                      type="button"
                      id={`btn-dt-pen-${btn.dir}`}
                      disabled={animating}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => triggerChoice(btn.dir)}
                      className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex flex-col sm:flex-row items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                        isUserKicking
                          ? 'bg-white hover:bg-zinc-200 text-[#050507] border-white'
                          : 'bg-[#111117] hover:bg-[#707ef9]/20 text-white border-white/[0.14] hover:border-[#707ef9]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="text-center leading-tight">{btn.label}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
