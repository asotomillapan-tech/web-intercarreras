import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Hash,
  Keyboard,
  QrCode,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { formatDorsalLabel, getEffectiveMatchDorsal } from '../domain/attendanceEngine';
import type { PlayerDisciplineAlert } from '../domain/disciplineAlertsEngine';
import { resolveScannedPlayerForMatch } from '../domain/qrCheckInEngine';
import type { Match, Player, Team } from '../types/tournament';
import { PlayerAvatarIdentity } from './PlayerAvatarIdentity';
import { TeamCrest } from './TeamCrest';

interface QrCheckInModalProps {
  isOpen: boolean;
  match: Match;
  homeTeam?: Team;
  awayTeam?: Team;
  homeRoster: Player[];
  awayRoster: Player[];
  presentIds: Set<string>;
  disciplineAlertsByPlayerId?: Record<string, PlayerDisciplineAlert>;
  onConfirmPlayerPresent: (params: {
    player: Player;
    side: 'home' | 'away';
    overrideDorsal?: number | null;
  }) => void;
  onClose: () => void;
}

export function QrCheckInModal({
  isOpen,
  match,
  homeTeam,
  awayTeam,
  homeRoster,
  awayRoster,
  presentIds,
  disciplineAlertsByPlayerId,
  onConfirmPlayerPresent,
  onClose,
}: QrCheckInModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [mode, setMode] = useState<'camera' | 'manual'>('camera');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastConfirmedMsg, setLastConfirmedMsg] = useState<string | null>(null);

  // Verified candidate awaiting referee visual photo check
  const [pendingCandidate, setPendingCandidate] = useState<{
    player: Player;
    side: 'home' | 'away';
  } | null>(null);
  const [dorsalDraft, setDorsalDraft] = useState<string>('');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const handleDecodedPayload = useCallback(
    (rawPayload: string) => {
      const resolution = resolveScannedPlayerForMatch({
        rawPayload,
        homeRoster,
        awayRoster,
      });
      if (!resolution.ok) {
        setScanError(resolution.message);
        return;
      }
      setScanError(null);
      setLastConfirmedMsg(null);
      const effDorsal = getEffectiveMatchDorsal(match, resolution.player);
      setDorsalDraft(effDorsal > 0 ? String(effDorsal) : '');
      setPendingCandidate({ player: resolution.player, side: resolution.side });
      stopCamera();
    },
    [homeRoster, awayRoster, match, stopCamera]
  );

  // Start rear camera and scan frames with jsQR when in camera mode and no pending candidate
  useEffect(() => {
    if (!isOpen || mode !== 'camera' || pendingCandidate) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(null);

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Este navegador no permite abrir la cámara. Usa el modo manual o selecciona el jugador.'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          setCameraActive(true);

          const scanLoop = () => {
            if (cancelled) return;
            const v = videoRef.current;
            const canvas = canvasRef.current;
            if (v && canvas && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              if (canvas.width !== v.videoWidth || canvas.height !== v.videoHeight) {
                canvas.width = v.videoWidth;
                canvas.height = v.videoHeight;
              }
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const code = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'dontInvert',
                });
                if (code?.data) {
                  handleDecodedPayload(code.data);
                  return;
                }
              }
            }
            rafRef.current = requestAnimationFrame(scanLoop);
          };
          rafRef.current = requestAnimationFrame(scanLoop);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'No se pudo acceder a la cámara (permiso denegado o sin cámara). Puedes ingresar el código o buscar al jugador.'
          );
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, mode, pendingCandidate, handleDecodedPayload, stopCamera]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setPendingCandidate(null);
      setScanError(null);
      setManualInput('');
      setLastConfirmedMsg(null);
    }
  }, [isOpen, stopCamera]);

  const quickSearchMatches = useMemo(() => {
    const q = manualInput
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (q.length < 2 || q.startsWith('ufro-checkin:')) return [];
    const combined: Array<{ player: Player; side: 'home' | 'away' }> = [
      ...homeRoster.map((player) => ({ player, side: 'home' as const })),
      ...awayRoster.map((player) => ({ player, side: 'away' as const })),
    ];
    return combined
      .filter(({ player }) => {
        const hay = `${player.nombre} ${player.apellidoPaterno} ${player.dorsal} ${player.carrera}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 6);
  }, [manualInput, homeRoster, awayRoster]);

  if (!isOpen) return null;

  const candidateAlert = pendingCandidate
    ? disciplineAlertsByPlayerId?.[pendingCandidate.player.id]
    : undefined;
  const candidateTeam = pendingCandidate
    ? pendingCandidate.side === 'home'
      ? homeTeam
      : awayTeam
    : undefined;
  const candidateFullName = pendingCandidate
    ? `${pendingCandidate.player.nombre} ${pendingCandidate.player.apellidoPaterno} ${pendingCandidate.player.apellidoMaterno}`.trim()
    : '';
  const candidateAlreadyPresent = pendingCandidate
    ? presentIds.has(pendingCandidate.player.id)
    : false;

  const handleConfirmIdentity = () => {
    if (!pendingCandidate) return;
    const trimmedDorsal = dorsalDraft.trim();
    let overrideDorsal: number | null | undefined = undefined;
    if (trimmedDorsal !== '') {
      const parsed = Math.max(0, Math.min(99, Math.trunc(Number(trimmedDorsal))));
      if (Number.isFinite(parsed)) {
        overrideDorsal = parsed === pendingCandidate.player.dorsal ? null : parsed;
      }
    }
    onConfirmPlayerPresent({
      player: pendingCandidate.player,
      side: pendingCandidate.side,
      overrideDorsal,
    });
    setLastConfirmedMsg(
      `${candidateFullName} marcado como presente (${candidateTeam?.sigla ?? (pendingCandidate.side === 'home' ? 'LOC' : 'VIS')}).`
    );
    setPendingCandidate(null);
    setManualInput('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-checkin-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-3xl border border-white/[0.12] bg-[#0b0b10] text-zinc-100 overflow-hidden shadow-2xl my-auto"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="w-5 h-5 text-[#9aa5ff] shrink-0" />
            <div className="min-w-0">
              <h2 id="qr-checkin-title" className="text-base font-semibold text-white truncate">
                Check-in QR y Verificación de Identidad
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                {homeTeam?.sigla ?? 'LOC'} vs {awayTeam?.sigla ?? 'VIS'} · Escanea la credencial del jugador
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar escáner QR"
            className="w-9 h-9 rounded-full bg-white/[0.05] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {lastConfirmedMsg && !pendingCandidate && (
            <div
              role="status"
              className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{lastConfirmedMsg}</span>
            </div>
          )}

          {scanError && !pendingCandidate && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/15 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{scanError}</span>
            </div>
          )}

          {pendingCandidate ? (
            /* STEP 2: IDENTITY VERIFICATION PHOTO SCREEN */
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/[0.1] bg-[#101119] p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <PlayerAvatarIdentity
                      src={pendingCandidate.player.fotografia}
                      playerName={candidateFullName}
                      dorsal={pendingCandidate.player.dorsal}
                      size="xl"
                    />
                    <span className="text-[11px] text-zinc-400">
                      {pendingCandidate.player.fotografia
                        ? 'Fotografía oficial en ficha'
                        : 'Sin foto · Modelo vacío'}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
                    <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-[#a5b0ff]">
                      <TeamCrest
                        escudo={candidateTeam?.escudo}
                        sigla={candidateTeam?.sigla ?? 'EQ'}
                        nombre={candidateTeam?.nombre ?? 'Equipo'}
                        size="xs"
                        surface="dark"
                      />
                      <span>
                        {pendingCandidate.side === 'home' ? 'Local' : 'Visita'} ·{' '}
                        {candidateTeam?.nombre ?? 'Equipo'}
                      </span>
                    </div>

                    <h3 className="font-display text-2xl font-semibold text-white leading-tight">
                      {candidateFullName}
                    </h3>

                    <p className="text-xs text-zinc-300">
                      {pendingCandidate.player.carrera} · {pendingCandidate.player.posicion || 'Jugador'}
                    </p>
                    <p className="text-xs text-zinc-400 tabular-nums">
                      Dorsal inscrito: {formatDorsalLabel(pendingCandidate.player.dorsal)}
                      {candidateAlreadyPresent ? ' · Ya marcado presente' : ''}
                    </p>

                    {!pendingCandidate.player.fotografia && (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-200">
                        Este jugador no ha subido fotografía. Corrobora identidad con credencial UFRO o cédula.
                      </div>
                    )}

                    {/* Match dorsal override right at check-in */}
                    <div className="pt-1 flex items-center justify-center sm:justify-start gap-2">
                      <label
                        htmlFor="qr-dorsal-override"
                        className="inline-flex items-center gap-1 text-xs text-zinc-400"
                      >
                        <Hash className="w-3.5 h-3.5 text-[#9aa5ff]" />
                        Dorsal de hoy:
                      </label>
                      <input
                        id="qr-dorsal-override"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={99}
                        value={dorsalDraft}
                        onChange={(e) => setDorsalDraft(e.target.value)}
                        placeholder="S/N"
                        className="w-20 px-2.5 py-1.5 rounded-lg bg-[#09090d] border border-white/[0.15] text-sm font-mono font-semibold text-center text-white tabular-nums focus:outline-none focus:border-[#707ef9]"
                      />
                    </div>
                  </div>
                </div>

                {/* Automatic disciplinary warning */}
                {candidateAlert && (
                  <div
                    role="alert"
                    className={`mt-4 rounded-xl px-3.5 py-3 text-xs border flex items-start gap-2.5 ${
                      candidateAlert.severity === 'suspended'
                        ? 'bg-red-500/15 border-red-500/40 text-red-200'
                        : 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">{candidateAlert.shortBadge}</p>
                      <p className="mt-0.5 opacity-90">{candidateAlert.reason}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Referee verification action buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPendingCandidate(null);
                    setScanError(null);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-medium text-zinc-200 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Escanear otro</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmIdentity}
                  className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                    candidateAlert?.severity === 'suspended'
                      ? 'bg-amber-500 hover:bg-amber-400 text-[#050507]'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-[#050507]'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>
                    {candidateAlert?.severity === 'suspended'
                      ? 'Registrar igual bajo observación'
                      : 'Confirmar identidad y marcar presente'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            /* STEP 1: CAMERA SCANNER OR MANUAL CODE/SEARCH */
            <>
              <div className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] border border-white/[0.08] p-1">
                <button
                  type="button"
                  onClick={() => setMode('camera')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                    mode === 'camera' ? 'bg-white text-[#050507]' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Cámara QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                    mode === 'manual' ? 'bg-white text-[#050507]' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>Código o búsqueda rápida</span>
                </button>
              </div>

              {mode === 'camera' ? (
                <div className="space-y-3">
                  <div className="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-black aspect-[4/3] flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <canvas ref={canvasRef} className="hidden" />
                    {/* Clean corner reticle */}
                    {cameraActive && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="w-48 h-48 rounded-2xl border-2 border-[#9aa5ff]/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]" />
                      </div>
                    )}
                    {!cameraActive && !cameraError && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs text-zinc-300">
                        Iniciando cámara trasera...
                      </div>
                    )}
                    {cameraError && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#0d0d14]">
                        <Camera className="w-8 h-8 text-zinc-500" />
                        <p className="text-xs text-zinc-300 max-w-sm">{cameraError}</p>
                        <button
                          type="button"
                          onClick={() => setMode('manual')}
                          className="px-4 py-2 rounded-full bg-white text-[#050507] text-xs font-medium cursor-pointer"
                        >
                          Usar código o búsqueda manual
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 text-center">
                    Apunta al QR de la credencial del jugador. Al detectarlo se abrirá su fotografía para corroborar identidad.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (manualInput.trim()) handleDecodedPayload(manualInput);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={manualInput}
                      onChange={(e) => {
                        setManualInput(e.target.value);
                        setScanError(null);
                      }}
                      placeholder="Pega código UFRO-CHECKIN:v1:... o escribe nombre/dorsal"
                      className="flex-1 rounded-xl bg-[#111118] border border-white/[0.12] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-xl bg-white text-[#050507] hover:bg-zinc-200 text-xs font-medium cursor-pointer shrink-0"
                    >
                      Validar
                    </button>
                  </form>

                  {quickSearchMatches.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-zinc-500">
                        Coincidencias en nómina del partido (toca para verificar foto):
                      </p>
                      <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#101016] overflow-hidden">
                        {quickSearchMatches.map(({ player, side }) => (
                          <button
                            key={player.id}
                            type="button"
                            onClick={() => {
                              const effDorsal = getEffectiveMatchDorsal(match, player);
                              setDorsalDraft(effDorsal > 0 ? String(effDorsal) : '');
                              setPendingCandidate({ player, side });
                            }}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.05] cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <PlayerAvatarIdentity
                                src={player.fotografia}
                                playerName={`${player.nombre} ${player.apellidoPaterno}`}
                                dorsal={player.dorsal}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-white truncate">
                                  {player.nombre} {player.apellidoPaterno}
                                </p>
                                <p className="text-[11px] text-zinc-400 truncate">
                                  {side === 'home' ? homeTeam?.sigla ?? 'LOC' : awayTeam?.sigla ?? 'VIS'} ·{' '}
                                  {formatDorsalLabel(player.dorsal)} · {player.carrera}
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] text-[#a5b0ff] shrink-0">Verificar →</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
