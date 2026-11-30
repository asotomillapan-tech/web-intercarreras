import { Award, Crown, Shield, Swords, Trophy, Users, X } from 'lucide-react';
import {
  buildRivalrySummary,
  normalizeRivalProfile,
  type LeyendasRival,
  type LeyendasRivalProfile,
  type LeyendasSportKey,
} from '../../domain/leyendasEngine';
import { TeamCrest } from '../TeamCrest';

interface LeyendasRivalDossierProps {
  rival: LeyendasRival | LeyendasRivalProfile | null;
  playerName: string;
  playerOvr: number;
  sportKey: LeyendasSportKey;
  mode: 'modal' | 'summary';
  onClose?: () => void;
}

export function LeyendasRivalDossier({
  rival,
  playerName,
  playerOvr,
  sportKey,
  mode,
  onClose,
}: LeyendasRivalDossierProps) {
  const profile = normalizeRivalProfile(rival, sportKey);
  if (!profile) return null;

  const summary = buildRivalrySummary(profile, playerName, sportKey);
  const totalDuels = profile.h2hWins + profile.h2hLosses;
  const winPct = totalDuels > 0 ? Math.round((profile.h2hWins / totalDuels) * 100) : 50;

  const body = (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <TeamCrest
            escudo={profile.clubEscudo}
            sigla={profile.clubSigla}
            nombre={profile.clubName}
            size="md"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#a5b0ff]">
              {mode === 'summary'
                ? `Rivalidad Histórica · ${summary?.verdictLabel ?? 'Cara a Cara'}`
                : 'Rival Generacional UFRO'}
            </p>
            <h3 className="text-xl sm:text-2xl font-semibold text-white tracking-[-0.02em] truncate">
              {profile.name}
            </h3>
            <p className="text-xs text-white/60 truncate">
              {profile.clubName} · {profile.archetype}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-[#111117] border border-white/[0.08] px-3 py-2 text-center tabular-nums">
            <p className="text-[10px] font-mono uppercase text-white/45">OVR Rival</p>
            <p className="text-xl font-bold text-amber-300 leading-none mt-0.5">{profile.ovr}</p>
          </div>
          {mode === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar dossier de rival generacional"
              className="h-10 w-10 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-white/80 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Verdict narrative in summary mode or last duel note in modal */}
      <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 space-y-1.5">
        {mode === 'summary' && summary ? (
          <>
            <p className="text-base font-medium text-white">{summary.headline}</p>
            <p className="text-xs sm:text-sm text-white/70 leading-relaxed">{summary.narrative}</p>
          </>
        ) : (
          <>
            <p className="text-xs font-medium text-[#c8ceff]">Último capítulo del clásico</p>
            <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
              {profile.lastDuelNote}
            </p>
          </>
        )}
      </div>

      {/* Core H2H Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-3.5 text-center">
          <p className="text-[11px] text-white/50 flex items-center justify-center gap-1">
            <Swords className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>Cara a cara</span>
          </p>
          <p className="text-xl font-semibold text-white mt-1">
            {profile.h2hWins}G – {profile.h2hLosses}P
          </p>
          <p className="text-[11px] text-white/45 mt-0.5">{winPct}% victorias</p>
        </div>

        <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-3.5 text-center">
          <p className="text-[11px] text-white/50 flex items-center justify-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-300" />
            <span>Finales</span>
          </p>
          <p className="text-xl font-semibold text-amber-300 mt-1">
            {profile.finalsWonByPlayer} – {profile.finalsWonByRival}
          </p>
          <p className="text-[11px] text-white/45 mt-0.5">tú vs rival</p>
        </div>

        <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-3.5 text-center">
          <p className="text-[11px] text-white/50 flex items-center justify-center gap-1">
            <Award className="w-3.5 h-3.5 text-[#9ec8ff]" />
            <span>Carrera TOTY</span>
          </p>
          <p className="text-xl font-semibold text-[#9ec8ff] mt-1">
            {profile.totyWonByPlayer} – {profile.totyWonByRival}
          </p>
          <p className="text-[11px] text-white/45 mt-0.5">premios año</p>
        </div>

        <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-3.5 text-center">
          <p className="text-[11px] text-white/50 flex items-center justify-center gap-1">
            <Users className="w-3.5 h-3.5 text-emerald-300" />
            <span>Socios UFRO</span>
          </p>
          <p className="text-xl font-semibold text-emerald-300 mt-1">
            {profile.seleccionCoopMatches}
          </p>
          <p className="text-[11px] text-white/45 mt-0.5">partidos juntos</p>
        </div>
      </div>

      {/* Parallel OVR Comparison Bar */}
      <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs tabular-nums">
          <span className="text-white font-medium">
            {playerName} ({playerOvr} OVR)
          </span>
          <span className="text-amber-300 font-medium">
            {profile.name} ({profile.ovr} OVR)
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#707ef9]"
              style={{ width: `${Math.min(100, Math.max(15, ((playerOvr - 55) / 44) * 100))}%` }}
            />
          </div>
          <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-400"
              style={{ width: `${Math.min(100, Math.max(15, ((profile.ovr - 55) / 44) * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Historical Timeline of Clashes */}
      {profile.history.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-white/75 flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5 text-amber-300" />
            <span>Capítulos destacados ({profile.history.length})</span>
          </p>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {profile.history.slice(0, mode === 'summary' ? 5 : 10).map((item, idx) => (
              <div
                key={`${item.year}-${item.semester}-${item.kind}-${idx}`}
                className="rounded-xl bg-[#09090d] border border-white/[0.06] px-3.5 py-2.5 text-xs flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-white">{item.headline}</p>
                  <p className="text-white/55 mt-0.5 leading-snug">{item.detail}</p>
                </div>
                <span
                  className={`shrink-0 text-[10px] font-mono uppercase px-2 py-0.5 rounded border tabular-nums ${
                    item.winner === 'COOP'
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                      : item.winner === 'PLAYER'
                      ? 'bg-[#707ef9]/20 border-[#707ef9]/40 text-[#c8ceff]'
                      : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                  }`}
                >
                  {item.year} S{item.semester}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'modal' && profile.history.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#09090d] p-4 text-xs text-white/55 flex items-center gap-2.5">
          <Shield className="w-4 h-4 text-[#a5b0ff] shrink-0" />
          <span>
            Juega tu primer semestre para comenzar a escribir el historial oficial frente a{' '}
            {profile.name}.
          </span>
        </div>
      )}
    </div>
  );

  if (mode === 'modal') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Dossier de rival generacional: ${profile.name}`}
        data-testid="leyendas-rival-dossier-modal"
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto"
      >
        <div className="w-full max-w-2xl my-auto rounded-3xl bg-[#0c0c10] border border-white/[0.1] p-5 sm:p-7 shadow-2xl max-h-[90vh] overflow-y-auto">
          {body}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="leyendas-rival-summary-card"
      className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-7"
    >
      {body}
    </div>
  );
}
