import { useEffect, useState } from 'react';
import { ArrowUpRight, Gift } from 'lucide-react';
import {
  fetchSponsors,
  trackSponsorClick,
} from '../services/repositories/tournamentFeaturesRepository';
import type { SponsorBenefitItem } from '../types/tournament';
import { RevealSection, SectionKicker } from './MotionPrimitives';

export function HomeSponsorsSection() {
  const [sponsors, setSponsors] = useState<SponsorBenefitItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetchSponsors(false)
      .then((list) => {
        if (!active) return;
        setSponsors(list.filter((s) => s.active));
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!loaded || sponsors.length === 0) {
    return null;
  }

  return (
    <section className="py-16 sm:py-20 border-t border-white/[0.06]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <RevealSection className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2.5">
            <SectionKicker index="UFRO" label="Convenios y Auspiciadores" />
            <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-white">
              Beneficios para la{' '}
              <span className="font-editorial text-[#c8ceff]">comunidad</span>
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-md">
            Alianzas y descuentos exclusivos para deportistas y estudiantes participantes del
            Campeonato Intercarreras UFRO.
          </p>
        </RevealSection>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {sponsors.map((item) => {
            const hasLink = Boolean(
              item.websiteUrl &&
                (item.websiteUrl.startsWith('https://') || item.websiteUrl.startsWith('http://'))
            );
            return (
              <div
                key={item.id}
                className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] hover:border-[#707ef9]/35 p-6 flex flex-col justify-between gap-5 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    {item.logoUrl ? (
                      <img
                        src={item.logoUrl}
                        alt={item.name}
                        loading="lazy"
                        className="h-10 max-w-[140px] object-contain rounded-lg bg-white/[0.04] px-2 py-1"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-[#707ef9]/15 border border-[#707ef9]/30 flex items-center justify-center text-[#a5b0ff]">
                        <Gift className="w-5 h-5" />
                      </div>
                    )}
                    {item.badgeText && (
                      <span className="text-[11px] font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-full">
                        {item.badgeText}
                      </span>
                    )}
                  </div>

                  <div>
                    <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                      {item.category}
                    </p>
                    <h3 className="font-display text-xl font-medium text-white mt-0.5">
                      {item.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-400 mt-2 leading-relaxed">
                      {item.benefitSummary}
                    </p>
                  </div>
                </div>

                {hasLink && (
                  <div className="pt-3 border-t border-white/[0.06]">
                    <a
                      href={item.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackSponsorClick(item.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a5b0ff] hover:text-white transition-colors"
                    >
                      <span>Ver convenio</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
