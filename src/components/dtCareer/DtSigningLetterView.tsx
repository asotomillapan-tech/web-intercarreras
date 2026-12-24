import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Check, PenLine } from 'lucide-react';
import { LOGO_LIGHT_SVG } from '../../data/ufroSeed';
import type { DtClub } from '../../domain/dtCareer/types';
import { buildSigningOfferLetter } from '../../domain/dtCareer/narrativeEngine';
import { TeamCrest } from '../TeamCrest';
import { EDITORIAL_EASE, SectionKicker } from '../MotionPrimitives';

interface DtSigningLetterViewProps {
  managerName: string;
  club: DtClub;
  onBack: () => void;
  onCompleteSigning: () => void;
}

export function DtSigningLetterView({
  managerName,
  club,
  onBack,
  onCompleteSigning,
}: DtSigningLetterViewProps) {
  const [signing, setSigning] = useState(false);
  const onCompleteRef = useRef(onCompleteSigning);
  onCompleteRef.current = onCompleteSigning;
  const letter = buildSigningOfferLetter(managerName, club);

  useEffect(() => {
    if (!signing) return;
    const timer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [signing]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, ease: EDITORIAL_EASE }}
      className="min-h-[82vh] bg-[#050507] text-zinc-100 px-4 py-10 flex flex-col items-center justify-center"
    >
      <div className="w-full max-w-2xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={signing}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a selección de equipo</span>
          </button>
          <img
            src={LOGO_LIGHT_SVG}
            alt="Intercarreras UFRO"
            className="h-5 w-auto opacity-80"
          />
        </div>

        {/* Formal Email / Offer Letter */}
        <article className="obsidian-card rounded-3xl overflow-hidden shadow-2xl">
          {/* Letter Header: Crest + Club Name */}
          <div className="px-6 sm:px-10 py-7 border-b border-white/[0.08] bg-[#111117] flex items-center gap-4">
            <TeamCrest
              escudo={club.escudo}
              sigla={club.sigla}
              nombre={club.nombre}
              size="lg"
              className="rounded-2xl border border-white/[0.12] bg-[#0c0c10] p-1.5"
            />
            <div className="min-w-0 space-y-1">
              <SectionKicker index="03" label="NOT F.C · Oferta Formal 2027" />
              <h1 className="text-xl sm:text-2xl font-medium text-white truncate">
                {club.nombre}
              </h1>
              <p className="text-xs text-zinc-500 truncate">{club.carrera}</p>
            </div>
          </div>

          {/* Letter Body */}
          <div className="px-6 sm:px-10 py-8 space-y-5 text-sm leading-relaxed text-zinc-300">
            <p className="text-base font-medium text-white">
              <span className="font-editorial text-[#c8ceff]">{letter.greeting}</span>
            </p>
            {letter.paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}

            <div className="pt-3 space-y-1">
              <p className="text-zinc-400">{letter.closing}</p>
              <p className="font-medium text-white">{letter.signatureLine}</p>
            </div>

            {/* Animated Handwritten Signature Zone */}
            <div className="pt-6 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-6">
              <div className="space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-zinc-500">
                  Firma del Director Técnico
                </p>
                <div className="w-60 h-16 border-b border-white/[0.2] flex items-end pb-1 relative">
                  <svg
                    viewBox="0 0 260 64"
                    className="w-full h-14 overflow-visible"
                    aria-hidden="true"
                  >
                    <path
                      d="M 14 48 C 28 12, 46 10, 44 44 C 42 54, 60 22, 76 34 C 90 44, 102 18, 122 28 C 138 36, 148 48, 166 26 C 180 10, 194 42, 214 34 C 228 28, 240 24, 248 26"
                      fill="none"
                      stroke="#c8ceff"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{
                        strokeDasharray: 460,
                        strokeDashoffset: signing ? 0 : 460,
                        transition: 'stroke-dashoffset 1.25s cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  </svg>
                  {!signing && (
                    <span className="absolute inset-0 flex items-center text-xs text-zinc-600 italic">
                      Pendiente de firma...
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400">{managerName}</p>
              </div>

              <motion.button
                type="button"
                id="btn-dt-sign-letter"
                disabled={signing}
                whileHover={signing ? undefined : { scale: 1.02 }}
                whileTap={signing ? undefined : { scale: 0.98 }}
                onClick={() => setSigning(true)}
                className="min-h-[48px] px-8 py-3 rounded-full bg-white hover:bg-zinc-200 disabled:bg-emerald-500 disabled:text-white text-[#050507] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                {signing ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Contrato firmado</span>
                  </>
                ) : (
                  <>
                    <PenLine className="w-4 h-4" />
                    <span>Firmar</span>
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </article>
      </div>
    </motion.div>
  );
}
