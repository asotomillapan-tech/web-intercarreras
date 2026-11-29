import { ArrowRight, Mic, Radio, ShieldAlert, Sparkles } from 'lucide-react';
import type {
  LeyendasInterviewOutcome,
  LeyendasInterviewTone,
  LeyendasRivalInterview,
} from '../../domain/leyendasEngine';

interface LeyendasPressInterviewCardProps {
  interview: LeyendasRivalInterview;
  outcome: LeyendasInterviewOutcome | null;
  onSelectTone: (tone: LeyendasInterviewTone) => void;
  onContinue: () => void;
}

const TONE_ACCENT: Record<LeyendasInterviewTone, string> = {
  BURLESCO: 'text-amber-300',
  ARROGANTE: 'text-rose-300',
  HUMILDE: 'text-emerald-300',
  ESTRATEGICO: 'text-[#a5b0ff]',
};

export function LeyendasPressInterviewCard({
  interview,
  outcome,
  onSelectTone,
  onContinue,
}: LeyendasPressInterviewCardProps) {
  return (
    <div
      className="rounded-3xl bg-[#0c0c10] border border-[#707ef9]/35 p-6 sm:p-8 space-y-6 leyendas-card-deal"
      data-testid="leyendas-press-interview"
    >
      {/* Header */}
      <div className="border-b border-white/[0.08] pb-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-2 text-[#c8ceff] font-medium">
            <Radio className="w-3.5 h-3.5 text-rose-400" />
            <span>{interview.outlet}</span>
          </span>
          <span className="text-white/50">{interview.journalist}</span>
        </div>

        <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
          Nota en cámara sobre{' '}
          <span className="font-editorial text-[#c8ceff]">{interview.rivalName}</span>
        </h3>

        <p className="text-sm text-white/75 leading-relaxed">{interview.question}</p>

        {/* Compact Rival Matchup Strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-white/55">
          <span>
            Rival: <strong className="text-white">{interview.rivalName}</strong> ({interview.rivalClubName})
          </span>
          <span className="text-white/25">·</span>
          <span className="tabular-nums">
            Tu OVR <strong className="text-[#c8ceff]">{interview.playerOvr}</strong> vs Rival{' '}
            <strong className="text-amber-300">{interview.rivalOvr}</strong>
          </span>
          <span className="text-white/25">·</span>
          <span>{interview.h2hLabel}</span>
        </div>
      </div>

      {/* Options OR Outcome Reveal */}
      {!outcome ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-white/50">
            <Mic className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>Elige el tono de tu respuesta ante la cámara de Deportes UFRO:</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {interview.options.map((opt, idx) => (
              <button
                key={opt.tone}
                type="button"
                onClick={() => onSelectTone(opt.tone)}
                style={{ animationDelay: `${idx * 50}ms` }}
                className="leyendas-card-deal text-left p-4 sm:p-5 rounded-2xl bg-[#111117] hover:bg-[#161622] border border-white/[0.08] hover:border-[#707ef9]/65 transition-all cursor-pointer flex flex-col justify-between gap-3 group"
              >
                <div className="space-y-1.5">
                  <span className={`text-xs font-medium ${TONE_ACCENT[opt.tone]}`}>
                    Tono {opt.badge}
                  </span>
                  <p className="text-base font-medium text-white group-hover:text-[#c8ceff] transition-colors">
                    {opt.label}
                  </p>
                  <p className="text-xs text-white/70 italic leading-relaxed">{opt.quote}</p>
                </div>
                <p className="text-[11px] text-white/45 pt-2 border-t border-white/[0.06]">
                  {opt.riskHint}
                </p>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-5 leyendas-card-deal">
          <div
            className={`rounded-2xl border p-5 space-y-3 ${
              outcome.rivalConfidence === 'MOTIVADO'
                ? 'bg-rose-500/[0.08] border-rose-400/35'
                : outcome.rivalConfidence === 'INTIMIDADO' ||
                  outcome.rivalConfidence === 'EXCESO_CONFIANZA'
                ? 'bg-emerald-500/[0.08] border-emerald-400/35'
                : 'bg-[#111117] border-white/[0.1]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-white">
                {outcome.rivalConfidence === 'MOTIVADO' ? (
                  <ShieldAlert className="w-4 h-4 text-rose-300" />
                ) : (
                  <Sparkles className="w-4 h-4 text-emerald-300" />
                )}
                <span>{outcome.rivalConfidenceLabel}</span>
              </span>
              <span
                className={`tabular-nums font-medium ${
                  outcome.playerXpDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {outcome.playerXpDelta >= 0
                  ? `+${outcome.playerXpDelta} XP`
                  : `${outcome.playerXpDelta} XP`}
              </span>
            </div>

            <h4 className="text-xl font-medium text-white">{outcome.headline}</h4>
            <p className="text-sm text-white/75 leading-relaxed">{outcome.summary}</p>
            <p className="text-xs text-white/60 italic pt-1 border-t border-white/[0.08]">
              {outcome.rivalReactionQuote}
            </p>
          </div>

          <button
            type="button"
            id="btn-interview-continue"
            onClick={onContinue}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#707ef9] hover:bg-[#5e6df5] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <span>Entrar al partido decisivo</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
