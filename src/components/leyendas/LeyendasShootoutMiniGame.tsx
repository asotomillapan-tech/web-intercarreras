import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Flame,
  Shield,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  buildShootoutMiniGameOutcome,
  createInitialShootoutState,
  resolveShootoutPlayerAttack,
  resolveShootoutPlayerDefense,
  type LeyendasMiniGameOutcome,
  type LeyendasShootoutConfig,
  type LeyendasShootoutState,
  type ShootoutZone,
} from '../../domain/leyendasEngine';

interface LeyendasShootoutMiniGameProps {
  config: LeyendasShootoutConfig;
  onComplete: (outcome: LeyendasMiniGameOutcome) => void;
}

function playShootoutSfx(kind: 'GOAL' | 'SAVE' | 'MISS' | 'WIN' | 'LOSE', muted: boolean) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (
      freq: number,
      start: number,
      dur: number,
      type: OscillatorType = 'triangle',
      gainVal = 0.08
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(gainVal, now + start);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur);
    };

    if (kind === 'WIN') {
      tone(523.25, 0, 0.14);
      tone(659.25, 0.1, 0.16);
      tone(783.99, 0.2, 0.18);
      tone(1046.5, 0.3, 0.32);
    } else if (kind === 'GOAL' || kind === 'SAVE') {
      tone(523.25, 0, 0.12);
      tone(659.25, 0.09, 0.2);
    } else if (kind === 'LOSE') {
      tone(246.94, 0, 0.16, 'sawtooth', 0.06);
      tone(196, 0.14, 0.22, 'sawtooth', 0.05);
      tone(146.83, 0.3, 0.3, 'sawtooth', 0.05);
    } else {
      tone(220, 0, 0.16, 'sawtooth', 0.06);
      tone(174.61, 0.12, 0.22, 'sawtooth', 0.05);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Web Audio optional
  }
}

export function LeyendasShootoutMiniGame({
  config,
  onComplete,
}: LeyendasShootoutMiniGameProps) {
  const [state, setState] = useState<LeyendasShootoutState>(() =>
    createInitialShootoutState(config)
  );
  const [aimZone, setAimZone] = useState<ShootoutZone>('RIGHT');
  const [cursor, setCursor] = useState<number>(14);
  const [muted, setMuted] = useState<boolean>(false);
  const [lastVisual, setLastVisual] = useState<{
    side: 'PLAYER' | 'RIVAL';
    shotZone: ShootoutZone;
    guardZone: ShootoutZone;
    success: boolean;
  } | null>(null);

  const cursorRef = useRef<number>(14);
  const dirRef = useRef<number>(1);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  useEffect(() => {
    setState(createInitialShootoutState(config));
    setAimZone('RIGHT');
    setCursor(14);
    setLastVisual(null);
    cursorRef.current = 14;
    dirRef.current = 1;
  }, [config]);

  // Animate timing bar only during player offensive turn
  useEffect(() => {
    if (state.finished || state.turn !== 'PLAYER_ATTACK') return;
    lastTsRef.current = null;

    const tick = (ts: number) => {
      if (lastTsRef.current === null) lastTsRef.current = ts;
      const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000);
      lastTsRef.current = ts;

      const speed = 108 * config.speedMultiplier;
      let next = cursorRef.current + dirRef.current * speed * dt;
      if (next >= 98) {
        next = 98;
        dirRef.current = -1;
      } else if (next <= 2) {
        next = 2;
        dirRef.current = 1;
      }
      cursorRef.current = next;
      setCursor(next);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [state.finished, state.turn, config.speedMultiplier]);

  const handlePlayerAttack = useCallback(() => {
    if (state.finished || state.turn !== 'PLAYER_ATTACK') return;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const res = resolveShootoutPlayerAttack({
      state,
      cursorPos: cursorRef.current,
      aimZone,
    });

    const scored = res.nextState.playerScore > state.playerScore;
    setLastVisual({
      side: 'PLAYER',
      shotZone: aimZone,
      guardZone: res.rivalGuessZone,
      success: scored,
    });
    if (res.nextState.finished) {
      playShootoutSfx(res.nextState.winner === 'PLAYER' ? 'WIN' : 'LOSE', muted);
    } else {
      playShootoutSfx(scored ? 'GOAL' : 'MISS', muted);
    }
    setState(res.nextState);
  }, [state, aimZone, muted]);

  const handlePlayerDefense = useCallback(
    (guardZone: ShootoutZone) => {
      if (state.finished || state.turn !== 'PLAYER_DEFENSE') return;
      const res = resolveShootoutPlayerDefense({
        state,
        guardZone,
      });

      setLastVisual({
        side: 'RIVAL',
        shotZone: res.rivalShotZone,
        guardZone,
        success: res.stopped,
      });
      if (res.nextState.finished) {
        playShootoutSfx(res.nextState.winner === 'PLAYER' ? 'WIN' : 'LOSE', muted);
      } else {
        playShootoutSfx(res.stopped ? 'SAVE' : 'MISS', muted);
      }
      setState(res.nextState);
    },
    [state, muted]
  );

  // Keyboard shortcuts: 1/2/3 pick zone (or immediately guard in defense); Space/Enter fires attack
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (state.finished) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (state.turn === 'PLAYER_ATTACK') {
        if (e.key === '1') setAimZone('LEFT');
        else if (e.key === '2') setAimZone('CENTER');
        else if (e.key === '3') setAimZone('RIGHT');
        else if (e.code === 'ArrowLeft') {
          setAimZone((prev) => (prev === 'RIGHT' ? 'CENTER' : 'LEFT'));
        } else if (e.code === 'ArrowRight') {
          setAimZone((prev) => (prev === 'LEFT' ? 'CENTER' : 'RIGHT'));
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          handlePlayerAttack();
        }
      } else {
        if (e.key === '1') handlePlayerDefense('LEFT');
        else if (e.key === '2') handlePlayerDefense('CENTER');
        else if (e.key === '3') handlePlayerDefense('RIGHT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.finished, state.turn, handlePlayerAttack, handlePlayerDefense]);

  const perfectHalf = config.sweetSpotWidth / 2;
  const goodHalf = config.goodZoneWidth / 2;
  const outcome = state.finished ? buildShootoutMiniGameOutcome(state) : null;

  const zoneLabels: Record<
    ShootoutZone,
    { attack: string; defense: string }
  > =
    config.mode === 'PENALES_FUTBOL'
      ? {
          LEFT: { attack: 'Palo izquierdo', defense: 'Volar a la izquierda' },
          CENTER: { attack: 'Al centro', defense: 'Quedarse al centro' },
          RIGHT: { attack: 'Palo derecho', defense: 'Volar a la derecha' },
        }
      : config.mode === 'ULTIMOS_20S_BASQUET'
      ? {
          LEFT: { attack: 'Triple esquina izq.', defense: 'Cerrar perímetro izq.' },
          CENTER: { attack: 'Penetración al aro', defense: 'Proteger la pintura' },
          RIGHT: { attack: 'Step-back derecha', defense: 'Cerrar perímetro der.' },
        }
      : {
          LEFT: { attack: 'Diagonal izquierda', defense: 'Bloquear punta izq.' },
          CENTER: { attack: 'Remache por centro', defense: 'Bloqueo central' },
          RIGHT: { attack: 'Línea derecha', defense: 'Bloquear opuesto' },
        };

  const zoneToX = (z: ShootoutZone) => (z === 'LEFT' ? 124 : z === 'CENTER' ? 240 : 356);
  const playerHistory = state.history.filter((h) => h.side === 'PLAYER');
  const rivalHistory = state.history.filter((h) => h.side === 'RIVAL');
  const totalSlots = Math.max(config.baseRounds, playerHistory.length, rivalHistory.length);

  return (
    <div
      data-testid="leyendas-shootout-minigame"
      className="rounded-3xl bg-gradient-to-b from-[#131126] via-[#0c0c10] to-[#0c0c10] border border-amber-400/35 p-5 sm:p-7 space-y-5 leyendas-card-deal text-white"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300">
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>{config.venue}</span>
            {state.suddenDeath && (
              <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200 font-semibold uppercase tracking-wider text-[10px]">
                Muerte Súbita
              </span>
            )}
            {config.hypeTierLabel && (
              <span className="px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/30 text-amber-200 text-[10px]">
                {config.hypeTierLabel}
              </span>
            )}
          </div>
          <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white leading-tight">
            {config.title}
          </h3>
          <p className="text-xs sm:text-sm text-white/65 leading-relaxed">{config.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Activar sonido de la tanda' : 'Silenciar sonido de la tanda'}
          className="p-2.5 rounded-full bg-white/[0.04] border border-white/[0.1] text-white/70 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Live Scoreboard + Attempt Pips */}
      <div className="rounded-2xl bg-[#09090d] border border-white/[0.08] p-4 space-y-3">
        <div className="grid grid-cols-3 items-center gap-2 text-center">
          <div className="text-left min-w-0">
            <p className="text-[11px] text-[#a5b0ff] uppercase tracking-wider font-mono">Tu club</p>
            <p className="text-sm sm:text-base font-semibold text-white truncate">
              {config.teamName}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 tabular-nums">
            <span
              data-testid="shootout-player-score"
              className="text-3xl sm:text-4xl font-bold text-white"
            >
              {state.playerScore}
            </span>
            <span className="text-lg text-white/35">–</span>
            <span
              data-testid="shootout-rival-score"
              className="text-3xl sm:text-4xl font-bold text-amber-300"
            >
              {state.rivalScore}
            </span>
          </div>
          <div className="text-right min-w-0">
            <p className="text-[11px] text-rose-300 uppercase tracking-wider font-mono">Rival</p>
            <p className="text-sm sm:text-base font-semibold text-white truncate">
              {config.rivalName}
            </p>
          </div>
        </div>

        {/* Turn Pips */}
        <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center gap-1.5 flex-wrap">
            {Array.from({ length: totalSlots }).map((_, idx) => {
              const rec = playerHistory[idx];
              return (
                <span
                  key={`p-${idx}`}
                  className={`h-3 w-3 rounded-full border ${
                    !rec
                      ? 'bg-white/[0.05] border-white/20'
                      : rec.scored
                      ? 'bg-emerald-400 border-emerald-200'
                      : 'bg-rose-500 border-rose-300'
                  }`}
                  title={rec ? rec.detail : `Turno #${idx + 1}`}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-end gap-1.5 flex-wrap">
            {Array.from({ length: totalSlots }).map((_, idx) => {
              const rec = rivalHistory[idx];
              return (
                <span
                  key={`r-${idx}`}
                  className={`h-3 w-3 rounded-full border ${
                    !rec
                      ? 'bg-white/[0.05] border-white/20'
                      : rec.scored
                      ? 'bg-amber-400 border-amber-200'
                      : 'bg-emerald-400/75 border-emerald-200'
                  }`}
                  title={rec ? rec.detail : `Turno rival #${idx + 1}`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive SVG Pitch / Court */}
      <div className="relative rounded-2xl bg-[#09090d] border border-white/[0.08] overflow-hidden">
        <svg
          viewBox="0 0 480 205"
          className="w-full h-[185px] sm:h-[210px] block select-none"
          role="img"
          aria-label={config.title}
        >
          {/* Sport-specific backdrop */}
          <rect
            x="0"
            y="0"
            width="480"
            height="140"
            fill={config.sportKey === 'futbol' ? '#0f1320' : '#101324'}
          />
          <rect
            x="0"
            y="140"
            width="480"
            height="65"
            fill={
              config.sportKey === 'futbol'
                ? '#154e30'
                : config.sportKey === 'basquet'
                ? '#7c4d25'
                : '#1d4ed8'
            }
            fillOpacity={config.sportKey === 'voley' ? 0.45 : 1}
          />
          <line
            x1="0"
            y1="140"
            x2="480"
            y2="140"
            stroke="#ffffff"
            strokeOpacity="0.45"
            strokeWidth="2"
          />

          {/* Goal / Court Frame */}
          <rect
            x="78"
            y="36"
            width="324"
            height="104"
            fill="#161a29"
            fillOpacity="0.72"
            stroke="#ffffff"
            strokeOpacity="0.8"
            strokeWidth="4"
          />

          {/* 3 Interactive Zones */}
          {(['LEFT', 'CENTER', 'RIGHT'] as ShootoutZone[]).map((z) => {
            const x = z === 'LEFT' ? 86 : z === 'CENTER' ? 190 : 294;
            const isSelected = state.turn === 'PLAYER_ATTACK' && aimZone === z;
            return (
              <g
                key={z}
                onClick={() => {
                  if (state.finished) return;
                  if (state.turn === 'PLAYER_ATTACK') setAimZone(z);
                  else handlePlayerDefense(z);
                }}
                className={state.finished ? '' : 'cursor-pointer'}
              >
                <rect
                  x={x}
                  y="44"
                  width="98"
                  height="88"
                  rx="6"
                  fill={
                    state.turn === 'PLAYER_DEFENSE'
                      ? '#f59e0b'
                      : isSelected
                      ? '#707ef9'
                      : '#ffffff'
                  }
                  fillOpacity={
                    state.turn === 'PLAYER_DEFENSE'
                      ? 0.12
                      : isSelected
                      ? 0.28
                      : 0.04
                  }
                  stroke={
                    state.turn === 'PLAYER_DEFENSE'
                      ? '#fbbf24'
                      : isSelected
                      ? '#a5b0ff'
                      : '#ffffff'
                  }
                  strokeOpacity={isSelected || state.turn === 'PLAYER_DEFENSE' ? 0.9 : 0.2}
                  strokeWidth={isSelected ? 2.5 : 1.2}
                  strokeDasharray={isSelected ? '0' : '4 4'}
                />
                <text
                  x={x + 49}
                  y="92"
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="11"
                  fontWeight="700"
                  letterSpacing="1"
                >
                  {z === 'LEFT' ? 'IZQ' : z === 'CENTER' ? 'CENTRO' : 'DER'}
                </text>
              </g>
            );
          })}

          {/* Last Play Visual Marker */}
          {lastVisual && (
            <g>
              <circle
                cx={zoneToX(lastVisual.guardZone)}
                cy="112"
                r="14"
                fill="#f59e0b"
                fillOpacity="0.85"
                stroke="#09090d"
                strokeWidth="2"
              />
              <circle
                cx={zoneToX(lastVisual.shotZone)}
                cy="74"
                r="10"
                fill={
                  lastVisual.side === 'PLAYER'
                    ? lastVisual.success
                      ? '#10b981'
                      : '#ef4444'
                    : lastVisual.success
                    ? '#10b981'
                    : '#f59e0b'
                }
                stroke="#ffffff"
                strokeWidth="2"
              />
            </g>
          )}

          {/* Ball waiting on spot */}
          <circle cx="240" cy="176" r="11" fill="#ffffff" stroke="#09090d" strokeWidth="2" />
        </svg>
      </div>

      {/* Live Play-by-Play Status */}
      <div className="rounded-2xl bg-[#111117] border border-white/[0.08] px-4 py-3 text-xs sm:text-sm text-white/85 flex items-center justify-between gap-3">
        <span>{state.lastBanner}</span>
        {!state.finished && (
          <span
            className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold uppercase tracking-wider ${
              state.turn === 'PLAYER_ATTACK'
                ? 'bg-[#707ef9]/20 text-[#c8ceff] border border-[#707ef9]/40'
                : 'bg-amber-400/15 text-amber-200 border border-amber-400/35'
            }`}
          >
            {state.turn === 'PLAYER_ATTACK' ? 'Tu ataque' : 'Tu defensa'}
          </span>
        )}
      </div>

      {/* Controls */}
      {!state.finished ? (
        state.turn === 'PLAYER_ATTACK' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              {(['LEFT', 'CENTER', 'RIGHT'] as ShootoutZone[]).map((z, idx) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setAimZone(z)}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer ${
                    aimZone === z
                      ? 'bg-[#707ef9] text-white border-[#707ef9]'
                      : 'bg-[#111117] text-white/75 border-white/[0.08] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className="text-[11px] opacity-60 mr-1.5 tabular-nums">{idx + 1}</span>
                  {zoneLabels[z].attack}
                </button>
              ))}
            </div>

            {/* Precision Timing Bar (no backdrop-blur over moving bar) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-white/60">
                <span>Frena el medidor en la zona verde para remate imparable</span>
                <span className="text-[#c8ceff] font-medium">Espacio / Clic</span>
              </div>
              <div className="relative h-8 rounded-full bg-[#13131b] border border-white/[0.1] overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 bg-[#707ef9]/35"
                  style={{ left: `${50 - goodHalf}%`, width: `${config.goodZoneWidth}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 bg-emerald-400/85 border-x border-emerald-200"
                  style={{ left: `${50 - perfectHalf}%`, width: `${config.sweetSpotWidth}%` }}
                />
                <div
                  className="absolute top-0.5 bottom-0.5 w-2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.95)]"
                  style={{ left: `calc(${cursor}% - 4px)` }}
                />
              </div>
            </div>

            <button
              type="button"
              id="btn-shootout-attack"
              onClick={handlePlayerAttack}
              className="w-full py-3.5 px-6 rounded-full bg-[#707ef9] hover:bg-[#5e6df5] text-white text-sm sm:text-base font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              <span>
                {config.mode === 'PENALES_FUTBOL'
                  ? 'Patear penal ahora'
                  : config.mode === 'ULTIMOS_20S_BASQUET'
                  ? 'Ejecutar lanzamiento'
                  : 'Definir punto ahora'}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-amber-200">
              <Shield className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                Turno de {config.rivalName}: elige rápido dónde cubrir (teclas 1, 2 o 3)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(['LEFT', 'CENTER', 'RIGHT'] as ShootoutZone[]).map((z, idx) => (
                <button
                  key={z}
                  type="button"
                  data-shootout-guard={z}
                  onClick={() => handlePlayerDefense(z)}
                  className="py-3.5 px-4 rounded-2xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>
                    {idx + 1}. {zoneLabels[z].defense}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
        outcome && (
          <div
            className={`rounded-2xl p-5 border space-y-3.5 ${
              outcome.success
                ? 'bg-emerald-500/[0.08] border-emerald-400/35'
                : 'bg-rose-500/[0.08] border-rose-400/35'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xl sm:text-2xl font-medium tracking-[-0.02em] text-white">
                {outcome.headline}
              </p>
              <span
                className={`text-xs font-medium tabular-nums ${
                  outcome.ovrXpDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {outcome.ovrXpDelta >= 0 ? `+${outcome.ovrXpDelta}` : outcome.ovrXpDelta} XP OVR
              </span>
            </div>
            <p className="text-sm text-white/75 leading-relaxed">{outcome.narrative}</p>
            <button
              type="button"
              id="btn-shootout-continue"
              onClick={() => onComplete(outcome)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-white hover:bg-[#c8ceff] text-[#050507] text-sm font-medium transition-colors cursor-pointer"
            >
              <span>Ver balance del semestre</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )
      )}
    </div>
  );
}
