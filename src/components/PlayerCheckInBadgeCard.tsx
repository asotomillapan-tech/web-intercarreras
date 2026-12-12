import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode, ShieldCheck } from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import { formatDorsalLabel } from '../domain/attendanceEngine';
import { encodePlayerCheckInPayload } from '../domain/qrCheckInEngine';
import type { Player, Team } from '../types/tournament';
import { PlayerAvatarIdentity } from './PlayerAvatarIdentity';

interface PlayerCheckInBadgeCardProps {
  player: Player;
  team?: Team;
  temporada: string;
}

export function PlayerCheckInBadgeCard({
  player,
  team,
  temporada,
}: PlayerCheckInBadgeCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const payload = encodePlayerCheckInPayload(player.id);
  const fullName = `${player.nombre} ${player.apellidoPaterno} ${player.apellidoMaterno}`.trim();
  const disc = DISCIPLINE_MAP[player.disciplineId];

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 240,
      color: {
        dark: '#09090d',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [payload]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `credencial-ufro-${player.nombre.toLowerCase()}-${player.dorsal || 'sn'}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="rounded-3xl border border-[#707ef9]/30 bg-gradient-to-br from-[#121426] via-[#0c0c12] to-[#0a0a0f] p-5 sm:p-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        {/* Left: Identity photo + details */}
        <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
          <PlayerAvatarIdentity
            src={player.fotografia}
            playerName={fullName}
            dorsal={player.dorsal}
            size="lg"
          />
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#a5b0ff] font-medium">
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span>Credencial digital de check-in · {temporada}</span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-medium tracking-[-0.02em] text-white truncate">
              {fullName}
            </h3>
            <p className="text-xs text-zinc-400">
              {team?.nombre ?? player.teamId} · {disc?.nombreCorto ?? player.disciplineId}
            </p>
            <p className="text-xs text-zinc-400 tabular-nums">
              Dorsal {formatDorsalLabel(player.dorsal)} · {player.posicion || 'Jugador'} · {player.carrera}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                Muestra este QR en mesa arbitral al llegar a cancha
              </span>
            </div>
            {!player.fotografia && (
              <p className="text-[11px] text-amber-300/90">
                Aún no tienes foto cargada: sube tu fotografía en tu ficha para agilizar la validación en cancha.
              </p>
            )}
          </div>
        </div>

        {/* Right: Scannable QR Code + Actions */}
        <div className="flex flex-row md:flex-col items-center gap-3 self-stretch md:self-auto justify-between md:justify-center shrink-0">
          <div className="p-2.5 rounded-2xl bg-white shadow-lg">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Código QR de asistencia de ${fullName}`}
                className="w-32 h-32 sm:w-36 sm:h-36 block"
              />
            ) : (
              <div className="w-32 h-32 sm:w-36 sm:h-36 flex items-center justify-center text-xs text-zinc-600">
                Generando QR...
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row md:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={!qrDataUrl}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-[#050507] hover:bg-zinc-200 disabled:opacity-50 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Guardar QR</span>
            </button>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-zinc-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiado' : 'Código'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
