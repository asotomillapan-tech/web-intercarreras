import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  Check,
  Coins,
  Crown,
  Flame,
  GitBranch,
  GraduationCap,
  Handshake,
  Heart,
  Layers,
  ListOrdered,
  Medal,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  EXPECTATION_LABELS,
  type DtCareerState,
  type DtClub,
  type DtFundraiserType,
  type DtMatch,
  type DtStandingsRow,
} from '../../domain/dtCareer/types';
import {
  formatClp,
  getDivisionLabel,
} from '../../domain/dtCareer/clubValuation';
import {
  computeDivisionMovements,
  computeLiguillaStandings,
  computeStandings,
  formatCareerDateSpanish,
  getMatchWinnerId,
} from '../../domain/dtCareer/seasonEngine';
import {
  computeDivisionLeaders,
  computeSeasonAwards,
  FUNDRAISER_CATALOG,
  getFundraiserDaysRemaining,
  SPONSOR_CATALOG,
} from '../../domain/dtCareer/careerExtras';
import { TeamCrest } from '../TeamCrest';
import { ClubStars } from './ClubStars';
import { EDITORIAL_EASE, SectionKicker } from '../MotionPrimitives';
import {
  computeCampusTrophyCabinet,
  computeHeadToHead,
} from '../../domain/dtCareer/campusHistory';

interface DtManagementTabProps {
  state: DtCareerState;
  onApplyToClub: (clubId: string) => { accepted: boolean; message: string };
  onStartNextSeason: (targetClubId: string, enrollPostgrado: boolean) => void;
  onTriggerFarewell: () => void;
  onOpenTotyGala?: (seasonYear?: number) => void;
  onSelectSponsor?: (sponsorId: string) => { message: string; error?: string };
  onRunFundraiser: (type: DtFundraiserType) => {
    amountRaised: number;
    message: string;
    error?: string;
  };
}

type CompetitionViewMode = 'standings' | 'playoffs' | 'cups' | 'leaders' | 'toty' | 'hof';

export function DtManagementTab({
  state,
  onApplyToClub,
  onStartNextSeason,
  onTriggerFarewell,
  onOpenTotyGala,
  onSelectSponsor,
  onRunFundraiser,
}: DtManagementTabProps) {
  const [jobMessage, setJobMessage] = useState<string | null>(null);
  const [fundraiserFeedback, setFundraiserFeedback] = useState<string | null>(null);
  const [sponsorFeedback, setSponsorFeedback] = useState<string | null>(null);
  const [selectedAwardsYear, setSelectedAwardsYear] = useState<number | 'current'>('current');
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);

  const [selectedDiv, setSelectedDiv] = useState<1 | 2 | 3>(
    userClub?.divisionLevel ?? 1
  );
  const [viewMode, setViewMode] = useState<CompetitionViewMode>('standings');
  const [selectedRivalId, setSelectedRivalId] = useState<string>('');

  const clubMap = useMemo(
    () => new Map<string, DtClub>(state.clubs.map((c) => [c.id, c])),
    [state.clubs]
  );

  if (!userClub) return null;

  const activeDiv: 1 | 2 | 3 = meta.hasDivisions ? selectedDiv : 1;
  const standings = computeStandings(state.clubs, state.matches, activeDiv);
  const squad = state.players.filter((p) => p.teamId === userClub.id);
  const payroll = squad.reduce((acc, p) => acc + p.salary, 0);

  const recentDivisionMatches = state.matches
    .filter(
      (m) =>
        m.played &&
        (m.divisionLevel ?? clubMap.get(m.homeClubId)?.divisionLevel ?? 1) === activeDiv &&
        m.competition !== 'DESPEDIDA'
    )
    .slice(-6)
    .reverse();

  // Playoff matches for activeDiv
  const divisionPlayoffs = state.matches.filter(
    (m) =>
      (m.competition === 'PLAYOFFS' || m.competition === 'FINAL_FOUR') &&
      (m.divisionLevel ?? 1) === activeDiv
  );

  const repechajeMatches = divisionPlayoffs
    .filter((m) => m.bracketRound === 'REPECHAJE')
    .sort((a, b) => (a.bracketSlot ?? 0) - (b.bracketSlot ?? 0));
  const cuartosMatches = divisionPlayoffs
    .filter((m) => m.bracketRound === 'CUARTOS')
    .sort((a, b) => (a.bracketSlot ?? 0) - (b.bracketSlot ?? 0));
  const semiMatches = divisionPlayoffs
    .filter((m) => m.bracketRound === 'SEMIFINAL')
    .sort((a, b) => (a.bracketSlot ?? 0) - (b.bracketSlot ?? 0));
  const finalMatches = divisionPlayoffs.filter((m) => m.bracketRound === 'FINAL');

  const finalMatch = finalMatches[0];
  const divisionChampion =
    finalMatch && finalMatch.played
      ? clubMap.get(getMatchWinnerId(finalMatch)) ?? null
      : null;

  // Liguilla & Copa Facultad
  const liguilla12 = meta.hasDivisions
    ? computeLiguillaStandings(state.clubs, state.matches, '1-2')
    : [];
  const liguilla23 = meta.hasDivisions
    ? computeLiguillaStandings(state.clubs, state.matches, '2-3')
    : [];
  const cupMatches = state.matches
    .filter(
      (m) => m.competition === 'COPA_FACULTAD' || m.competition === 'INTERFACULTAD'
    )
    .slice(-8)
    .reverse();

  const liveMovements =
    state.seasonStage === 'SEMESTRE_2' || state.seasonStage === 'FIN_TEMPORADA'
      ? computeDivisionMovements(state.clubs, state.matches, state.disciplineGroup)
      : null;

  const otherClubs = state.clubs
    .filter((c) => c.id !== userClub.id)
    .slice(0, 6);

  const summary = state.seasonSummary;
  const currentLiveAwards = useMemo(
    () => summary?.awards ?? computeSeasonAwards(state),
    [summary?.awards, state]
  );
  const activeAwards =
    selectedAwardsYear === 'current'
      ? currentLiveAwards
      : state.awardsHistory?.find((a) => a.seasonYear === selectedAwardsYear) ??
        currentLiveAwards;

  const divisionLeaders = useMemo(
    () => computeDivisionLeaders(state, meta.hasDivisions ? activeDiv : 'ALL'),
    [state, meta.hasDivisions, activeDiv]
  );

  const rivalClub = userClub.rivalClubId ? clubMap.get(userClub.rivalClubId) ?? null : null;
  const records = state.careerRecords ?? {
    totalWins: state.manager.totalWins,
    totalDraws: state.manager.totalDraws,
    totalLosses: state.manager.totalLosses,
    goalsFor: 0,
    goalsAgainst: 0,
    rivalWins: 0,
    rivalDraws: 0,
    rivalLosses: 0,
    clubAllTimeScorers: {},
  };
  const allTimeScorers = useMemo(
    () =>
      Object.values(records.clubAllTimeScorers ?? {})
        .sort((a, b) => b.goalsOrPoints - a.goalsOrPoints || b.assistsOrRebounds - a.assistsOrRebounds)
        .slice(0, 8),
    [records.clubAllTimeScorers]
  );

  const renderBracketMatchCard = (m: DtMatch, labelFallback: string) => {
    const home = clubMap.get(m.homeClubId);
    const away = clubMap.get(m.awayClubId);
    if (!home || !away) return null;
    const winnerId = m.played ? getMatchWinnerId(m) : null;
    const homeWon = m.played && winnerId === m.homeClubId;
    const awayWon = m.played && winnerId === m.awayClubId;
    const involvesUser =
      m.homeClubId === userClub.id || m.awayClubId === userClub.id;
    const pen = m.penaltyShootout;

    return (
      <div
        key={m.id}
        className={`rounded-xl border p-3 space-y-2 transition-colors ${
          involvesUser
            ? 'bg-[#707ef9]/12 border-[#707ef9]/45'
            : 'bg-[#111117] border-white/[0.08]'
        }`}
      >
        <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 gap-2">
          <span className="truncate">{m.roundLabel || labelFallback}</span>
          <span className="shrink-0 tabular-nums">
            {m.played ? (pen ? `Pen. ${pen.homeScore}-${pen.awayScore}` : 'Final') : m.dateISO.slice(5)}
          </span>
        </div>

        <div className="space-y-1.5">
          <div
            className={`flex items-center justify-between gap-2 text-xs ${
              homeWon ? 'text-white font-semibold' : 'text-zinc-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <TeamCrest
                escudo={home.escudo}
                sigla={home.sigla}
                nombre={home.nombre}
                size="xs"
              />
              <span className="truncate">{home.sigla}</span>
            </div>
            <span
              className={`font-mono tabular-nums ${
                homeWon ? 'text-emerald-400' : 'text-zinc-400'
              }`}
            >
              {m.played ? (
                <>
                  {m.homeScore}
                  {pen && (
                    <span className="text-[10px] text-[#a5b0ff] ml-1">({pen.homeScore})</span>
                  )}
                </>
              ) : (
                '–'
              )}
            </span>
          </div>

          <div
            className={`flex items-center justify-between gap-2 text-xs ${
              awayWon ? 'text-white font-semibold' : 'text-zinc-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <TeamCrest
                escudo={away.escudo}
                sigla={away.sigla}
                nombre={away.nombre}
                size="xs"
              />
              <span className="truncate">{away.sigla}</span>
            </div>
            <span
              className={`font-mono tabular-nums ${
                awayWon ? 'text-emerald-400' : 'text-zinc-400'
              }`}
            >
              {m.played ? (
                <>
                  {m.awayScore}
                  {pen && (
                    <span className="text-[10px] text-[#a5b0ff] ml-1">({pen.awayScore})</span>
                  )}
                </>
              ) : (
                '–'
              )}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const renderProjectedBracket = (rows: DtStandingsRow[]) => {
    const is3x3 = state.disciplineGroup === 'basquet-3x3-m';
    if (is3x3) {
      const top4 = rows.slice(0, 4);
      const pairs = [
        [top4[0], top4[3], 'Semi 1 (1° vs 4°)'],
        [top4[1], top4[2], 'Semi 2 (2° vs 3°)'],
      ] as const;
      return (
        <div className="space-y-4">
          <p className="text-xs text-zinc-400">
            Proyección de <span className="text-white font-medium">Final Four</span> según la tabla actual. Los cruces oficiales se confirman al cierre del 1° Semestre.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pairs.map(([a, b, label]) => (
              <div
                key={label}
                className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-2"
              >
                <p className="text-[10px] font-mono uppercase text-[#a5b0ff]">{label}</p>
                <p className="text-xs text-white font-medium">{a?.clubName ?? 'Por definir'}</p>
                <p className="text-xs text-zinc-400">{b?.clubName ?? 'Por definir'}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const top4 = rows.slice(0, 4);
    const repPairs: Array<[DtStandingsRow | undefined, DtStandingsRow | undefined, string]> = [
      [rows[4], rows[11], 'Repechaje 1 (5° vs 12°)'],
      [rows[5], rows[10], 'Repechaje 2 (6° vs 11°)'],
      [rows[6], rows[9], 'Repechaje 3 (7° vs 10°)'],
      [rows[7], rows[8], 'Repechaje 4 (8° vs 9°)'],
    ];

    return (
      <div className="space-y-5">
        <p className="text-xs text-zinc-400">
          Cruces proyectados según la tabla actual de{' '}
          <span className="text-white font-medium">
            {getDivisionLabel(activeDiv, meta.hasDivisions)}
          </span>
          . El cuadro oficial se abre automáticamente al iniciar el 2° Semestre.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-emerald-400">
              Clasificados directos a Cuartos (1° al 4°)
            </p>
            <div className="space-y-2">
              {top4.map((r, i) => {
                const c = clubMap.get(r.clubId);
                return (
                  <div
                    key={r.clubId}
                    className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                      r.clubId === userClub.id
                        ? 'bg-[#707ef9]/15 border-[#707ef9]/45'
                        : 'bg-[#111117] border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xs font-mono text-emerald-400 font-semibold w-5 tabular-nums">
                        #{i + 1}
                      </span>
                      {c && (
                        <TeamCrest
                          escudo={c.escudo}
                          sigla={c.sigla}
                          nombre={c.nombre}
                          size="xs"
                        />
                      )}
                      <span className="text-xs text-white font-medium truncate">
                        {r.clubName}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-zinc-400 tabular-nums">
                      {r.pts} pts
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#c8ceff]">
              Llaves proyectadas de Repechaje (5° al 12°)
            </p>
            <div className="space-y-2">
              {repPairs.map(([a, b, label]) => (
                <div
                  key={label}
                  className="rounded-xl bg-[#111117] border border-white/[0.08] px-3.5 py-2.5 space-y-1"
                >
                  <p className="text-[10px] font-mono text-zinc-500">{label}</p>
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-zinc-200 truncate">{a?.sigla ?? '–'}</span>
                    <span className="text-[10px] font-mono text-zinc-600">VS</span>
                    <span className="text-zinc-300 truncate">{b?.sigla ?? '–'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Season-End Decision Banner */}
      {state.seasonStage === 'FIN_TEMPORADA' && summary && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
          className="obsidian-card rounded-2xl border-[#707ef9]/45 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="space-y-1.5">
              <SectionKicker index="01" label={`Balance Temporada ${summary.seasonYear}`} />
              <h3 className="text-2xl font-medium tracking-[-0.02em] text-white">
                {summary.clubName}{' '}
                <span className="font-editorial text-[#c8ceff]">
                  · Puesto #{summary.leaguePosition}
                </span>
              </h3>
              <p className="text-xs text-zinc-300 max-w-2xl leading-relaxed">
                {summary.verdictMessage}
              </p>
            </div>
            <div className="text-right font-mono text-xs text-zinc-400 tabular-nums">
              Año universitario {state.manager.currentYearIndex} / {state.manager.careerYearsTotal}
            </div>
          </div>

          {/* Champions & Promotions/Relegations Summary */}
          {(summary.championsByDivision?.length || summary.divisionMovements?.length) ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {summary.championsByDivision && summary.championsByDivision.length > 0 && (
                <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 space-y-2.5">
                  <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-amber-300 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Campeones de la Temporada</span>
                  </p>
                  <div className="space-y-1.5 text-xs">
                    {summary.championsByDivision.map((ch) => (
                      <div
                        key={ch.divisionLevel}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-zinc-400">
                          {getDivisionLabel(ch.divisionLevel, meta.hasDivisions)}
                        </span>
                        <span className="text-white font-medium">{ch.clubName}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {summary.divisionMovements && summary.divisionMovements.length > 0 && (
                <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 space-y-2.5">
                  <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                    Ascensos y Descensos Confirmados
                  </p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 text-xs">
                    {summary.divisionMovements.map((mv) => {
                      const isUp = mv.toDiv < mv.fromDiv;
                      return (
                        <div
                          key={`${mv.clubId}-${mv.toDiv}`}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="text-zinc-200 truncate flex items-center gap-1.5">
                            {isUp ? (
                              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <ArrowDownRight className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span className="truncate">{mv.clubName}</span>
                          </span>
                          <span
                            className={`font-mono text-[11px] shrink-0 ${
                              isUp ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {mv.fromDiv}ª → {mv.toDiv}ª
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {/* Season-End TOTY & Gala Highlight */}
          {summary.awards && (
            <div className="rounded-xl bg-gradient-to-br from-amber-500/12 via-[#111117] to-[#111117] border border-amber-400/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-amber-300 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5" />
                  <span>Gala de Premios & TOTY {summary.awards.seasonYear}</span>
                </p>
                {summary.awards.userAwardBonusPoints > 0 && (
                  <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                    +{summary.awards.userAwardBonusPoints} pts Ranking Global
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {summary.awards.mvp && (
                  <div className="rounded-lg bg-[#0c0c10] border border-white/[0.08] px-3 py-2">
                    <p className="text-[10px] font-mono text-amber-300 uppercase">MVP del Año</p>
                    <p className="text-white font-medium truncate">{summary.awards.mvp.playerName}</p>
                    <p className="text-[10px] text-zinc-500">
                      {summary.awards.mvp.clubSigla} · Nota {summary.awards.mvp.avgRating.toFixed(1)}
                    </p>
                  </div>
                )}
                {summary.awards.topScorer && (
                  <div className="rounded-lg bg-[#0c0c10] border border-white/[0.08] px-3 py-2">
                    <p className="text-[10px] font-mono text-[#c8ceff] uppercase">Goleador / Anotador</p>
                    <p className="text-white font-medium truncate">
                      {summary.awards.topScorer.playerName}
                    </p>
                    <p className="text-[10px] text-zinc-500 font-mono tabular-nums">
                      {summary.awards.topScorer.clubSigla} · {summary.awards.topScorer.goalsOrPoints} {meta.sportType === 'futbol7' ? 'goles' : 'pts'}
                    </p>
                  </div>
                )}
                <div className="rounded-lg bg-[#0c0c10] border border-white/[0.08] px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono text-emerald-400 uppercase">Equipo del Año</p>
                    <p className="text-white font-medium truncate">
                      {summary.awards.toty.filter((t) => t.isUserClub).length} de tu club en el TOTY
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewMode('toty')}
                    className="shrink-0 px-3 py-1.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 text-[11px] font-medium cursor-pointer"
                  >
                    Ver TOTY
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            {summary.boardVerdict === 'RENOVADO' && (
              <motion.button
                type="button"
                id="btn-dt-renew-next-season"
                whileTap={{ scale: 0.98 }}
                onClick={() => onStartNextSeason(userClub.id, false)}
                className="min-h-[44px] px-6 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
              >
                Renovar y comenzar temporada {state.seasonYear + 1}
              </motion.button>
            )}

            {summary.boardVerdict === 'FIN_CARRERA' && !state.manager.postgradoUsed && (
              <motion.button
                type="button"
                id="btn-dt-enroll-postgrado"
                whileTap={{ scale: 0.98 }}
                onClick={() => onStartNextSeason(userClub.id, true)}
                className="min-h-[44px] px-6 rounded-full bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Cursar Postgrado (+2 años de carrera)</span>
              </motion.button>
            )}

            <motion.button
              type="button"
              id="btn-dt-start-farewell"
              whileTap={{ scale: 0.98 }}
              onClick={onTriggerFarewell}
              className="min-h-[44px] px-5 rounded-full border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              <span>Cerrar carrera (Partido de Despedida)</span>
            </motion.button>
          </div>

          {summary.jobOffers.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
              <p className="text-xs font-medium text-zinc-300">
                Ofertas de otros clubes para {state.seasonYear + 1}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {summary.jobOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-white">{offer.clubName}</p>
                      <p className="text-[11px] text-zinc-400">
                        {getDivisionLabel(offer.divisionLevel, meta.hasDivisions)} · Presupuesto{' '}
                        <span className="font-mono text-emerald-400">
                          {formatClp(offer.budget)}
                        </span>
                      </p>
                      <p className="text-[11px] text-zinc-500">{offer.message}</p>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() =>
                        onStartNextSeason(
                          offer.clubId,
                          summary.boardVerdict === 'FIN_CARRERA' &&
                            !state.manager.postgradoUsed
                        )
                      }
                      className="min-h-[38px] rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
                    >
                      Aceptar oferta
                    </motion.button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="obsidian-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Directiva</span>
            <Building2 className="w-4 h-4 text-[#a5b0ff]" />
          </div>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums">
            {userClub.boardSatisfaction}%
          </p>
          <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full bg-[#707ef9] transition-all duration-500"
              style={{ width: `${userClub.boardSatisfaction}%` }}
            />
          </div>
        </div>

        <div className="obsidian-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="truncate">Hinchada ({state.settings.fanClubName})</span>
            <Heart className="w-4 h-4 text-rose-400 shrink-0" />
          </div>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums">
            {userClub.fanSatisfaction}%
          </p>
          <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-500"
              style={{ width: `${userClub.fanSatisfaction}%` }}
            />
          </div>
        </div>

        <div className="obsidian-card rounded-2xl p-5 space-y-1">
          <p className="text-xs text-zinc-400">Presupuesto disponible</p>
          <p className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums">
            {formatClp(userClub.budget)}
          </p>
          <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
            Sueldos sem.: {formatClp(payroll)}
          </p>
        </div>

        <div className="obsidian-card rounded-2xl p-5 space-y-1">
          <p className="text-xs text-zinc-400">Trayectoria DT</p>
          <p className="text-2xl font-mono font-semibold text-[#c8ceff] tabular-nums">
            Rep. {state.manager.reputation}
          </p>
          <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
            Año {state.manager.currentYearIndex}/{state.manager.careerYearsTotal} ·{' '}
            {state.manager.titles.length} títulos
          </p>
        </div>
      </div>

      {/* Competitions Hub + Right Expectations/Market */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 obsidian-card rounded-2xl overflow-hidden">
          {/* Header with Division Selector + View Mode Switcher */}
          <div className="px-5 py-4 border-b border-white/[0.08] space-y-3.5 bg-[#0c0c10]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-medium text-white">
                  Competiciones ·{' '}
                  <span className="font-editorial text-[#c8ceff]">
                    {getDivisionLabel(activeDiv, meta.hasDivisions)}
                  </span>
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Simulación completa fecha a fecha en todas las divisiones y copas UFRO
                </p>
              </div>

              {/* View Mode Switcher */}
              <div className="flex flex-wrap items-center rounded-2xl sm:rounded-full bg-[#111117] border border-white/[0.08] p-1 gap-1">
                {(
                  [
                    { id: 'standings', label: 'Tabla', icon: ListOrdered },
                    { id: 'playoffs', label: 'Playoffs', icon: GitBranch },
                    { id: 'cups', label: 'Copas', icon: Layers },
                    { id: 'leaders', label: 'Líderes', icon: BarChart3 },
                    { id: 'toty', label: 'Gala & TOTY', icon: Crown },
                    { id: 'hof', label: 'Historial y Vitrina', icon: Medal },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = viewMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`dt-mgmt-view-${tab.id}`}
                      type="button"
                      onClick={() => setViewMode(tab.id)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-[#050507]'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Multi-Division Switcher (Fútbol 7 Varones) */}
            {meta.hasDivisions && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-zinc-500 mr-1">
                  División:
                </span>
                {([1, 2, 3] as const).map((div) => {
                  const isActive = activeDiv === div;
                  const isUserDiv = userClub.divisionLevel === div;
                  return (
                    <button
                      key={div}
                      id={`dt-mgmt-div-${div}`}
                      type="button"
                      onClick={() => setSelectedDiv(div)}
                      className={`min-h-[32px] px-3.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                          : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {div}ª División
                      {isUserDiv && (
                        <span className="ml-1.5 text-[10px] font-mono text-[#c8ceff]">
                          · TÚ
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {viewMode === 'standings' && (
              <motion.div
                key={`standings-${activeDiv}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-[11px] uppercase text-zinc-500">
                        <th className="py-3 pl-5 pr-2 font-medium w-10">#</th>
                        <th className="py-3 px-2 font-medium">Equipo</th>
                        <th className="py-3 px-2 font-medium text-right">PJ</th>
                        <th className="py-3 px-2 font-medium text-right">G</th>
                        <th className="py-3 px-2 font-medium text-right">E</th>
                        <th className="py-3 px-2 font-medium text-right">P</th>
                        <th className="py-3 px-2 font-medium text-right">DG</th>
                        <th className="py-3 pl-2 pr-5 font-medium text-right">PTS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {standings.map((row, idx) => {
                        const club = clubMap.get(row.clubId);
                        const isUser = row.clubId === userClub.id;
                        const pos = idx + 1;
                        const zoneColor =
                          pos <= 4
                            ? 'text-emerald-400'
                            : pos <= 12
                              ? 'text-[#c8ceff]'
                              : pos === standings.length
                                ? 'text-rose-400'
                                : 'text-amber-300';
                        return (
                          <tr
                            key={row.clubId}
                            className={
                              isUser ? 'bg-[#707ef9]/15' : 'hover:bg-white/[0.02]'
                            }
                          >
                            <td
                              className={`py-3 pl-5 pr-2 font-mono font-semibold tabular-nums ${zoneColor}`}
                            >
                              {pos}
                            </td>
                            <td className="py-3 px-2 font-medium text-white">
                              <div className="flex items-center gap-2 min-w-0">
                                {club && (
                                  <TeamCrest
                                    escudo={club.escudo}
                                    sigla={club.sigla}
                                    nombre={club.nombre}
                                    size="xs"
                                  />
                                )}
                                <span className="truncate">{row.clubName}</span>
                                {isUser && (
                                  <span className="text-[10px] font-mono text-[#c8ceff] shrink-0">
                                    TÚ
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-2 text-right font-mono text-zinc-400 tabular-nums">
                              {row.pj}
                            </td>
                            <td className="py-3 px-2 text-right font-mono text-zinc-300 tabular-nums">
                              {row.pg}
                            </td>
                            <td className="py-3 px-2 text-right font-mono text-zinc-400 tabular-nums">
                              {row.pe}
                            </td>
                            <td className="py-3 px-2 text-right font-mono text-zinc-400 tabular-nums">
                              {row.pp}
                            </td>
                            <td className="py-3 px-2 text-right font-mono text-zinc-300 tabular-nums">
                              {row.dg > 0 ? `+${row.dg}` : row.dg}
                            </td>
                            <td className="py-3 pl-2 pr-5 text-right font-mono font-semibold text-white tabular-nums">
                              {row.pts}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Legend + Recent Matches from Selected Division */}
                <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0a0a0e] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                  <span>
                    <span className="text-emerald-400 font-medium">1°–4°</span> Cuartos ·{' '}
                    <span className="text-[#c8ceff] font-medium">5°–12°</span> Repechaje ·{' '}
                    <span className="text-amber-300 font-medium">Liguilla</span> ·{' '}
                    <span className="text-rose-400 font-medium">Último</span> Descenso directo
                  </span>
                  <span className="font-mono tabular-nums">{standings.length} clubes</span>
                </div>

                {recentDivisionMatches.length > 0 && (
                  <div className="p-5 border-t border-white/[0.08] space-y-3">
                    <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-zinc-400">
                      Resultados recientes · {getDivisionLabel(activeDiv, meta.hasDivisions)}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {recentDivisionMatches.map((m) => {
                        const h = clubMap.get(m.homeClubId);
                        const a = clubMap.get(m.awayClubId);
                        if (!h || !a) return null;
                        return (
                          <div
                            key={m.id}
                            className="rounded-xl bg-[#111117] border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <TeamCrest
                                escudo={h.escudo}
                                sigla={h.sigla}
                                nombre={h.nombre}
                                size="xs"
                              />
                              <span className="text-zinc-200 truncate">{h.sigla}</span>
                            </div>
                            <div className="text-center shrink-0 px-2">
                              <p className="font-mono font-semibold text-white tabular-nums">
                                {m.homeScore} — {m.awayScore}
                              </p>
                              <p className="text-[10px] font-mono text-zinc-500">
                                {m.penaltyShootout
                                  ? `(${m.penaltyShootout.homeScore}-${m.penaltyShootout.awayScore} pen.)`
                                  : m.dateISO.slice(5)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 min-w-0 justify-end">
                              <span className="text-zinc-200 truncate">{a.sigla}</span>
                              <TeamCrest
                                escudo={a.escudo}
                                sigla={a.sigla}
                                nombre={a.nombre}
                                size="xs"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {viewMode === 'playoffs' && (
              <motion.div
                key={`playoffs-${activeDiv}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                className="p-5 space-y-5"
              >
                {divisionChampion && (
                  <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <TeamCrest
                        escudo={divisionChampion.escudo}
                        sigla={divisionChampion.sigla}
                        nombre={divisionChampion.nombre}
                        size="sm"
                      />
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-[0.1em] text-amber-300">
                          Campeón {getDivisionLabel(activeDiv, meta.hasDivisions)} · {state.seasonYear}
                        </p>
                        <p className="text-base font-medium text-white">
                          {divisionChampion.nombre}
                        </p>
                      </div>
                    </div>
                    <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
                  </div>
                )}

                {divisionPlayoffs.length === 0 ? (
                  renderProjectedBracket(standings)
                ) : (
                  <div className="overflow-x-auto pb-2">
                    <div
                      className={`grid gap-4 min-w-[680px] ${
                        repechajeMatches.length > 0 ? 'grid-cols-4' : 'grid-cols-3'
                      }`}
                    >
                      {repechajeMatches.length > 0 && (
                        <div className="space-y-2.5">
                          <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-zinc-400">
                            Repechaje
                          </p>
                          <div className="space-y-2.5">
                            {repechajeMatches.map((m, i) =>
                              renderBracketMatchCard(m, `Repechaje ${i + 1}`)
                            )}
                          </div>
                        </div>
                      )}

                      {cuartosMatches.length > 0 || repechajeMatches.length > 0 ? (
                        <div className="space-y-2.5">
                          <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                            Cuartos de Final
                          </p>
                          {cuartosMatches.length > 0 ? (
                            <div className="space-y-2.5">
                              {cuartosMatches.map((m, i) =>
                                renderBracketMatchCard(m, `Cuartos ${i + 1}`)
                              )}
                            </div>
                          ) : (
                            <div className="rounded-xl border border-dashed border-white/[0.1] p-4 text-xs text-zinc-500">
                              Esperando ganadores del Repechaje.
                            </div>
                          )}
                        </div>
                      ) : null}

                      <div className="space-y-2.5">
                        <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#c8ceff]">
                          Semifinales
                        </p>
                        {semiMatches.length > 0 ? (
                          <div className="space-y-2.5">
                            {semiMatches.map((m, i) =>
                              renderBracketMatchCard(m, `Semifinal ${i + 1}`)
                            )}
                          </div>
                        ) : (
                          <div className="rounded-xl border border-dashed border-white/[0.1] p-4 text-xs text-zinc-500">
                            Por definirse al completar la ronda anterior.
                          </div>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-amber-300">
                          Gran Final
                        </p>
                        {finalMatches.length > 0 ? (
                          <div className="space-y-2.5">
                            {finalMatches.map((m) =>
                              renderBracketMatchCard(m, 'Gran Final')
                            )}
                          </div>
                        ) : (
                          <div className="rounded-xl border border-dashed border-white/[0.1] p-4 text-xs text-zinc-500">
                            Esperando finalistas.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {viewMode === 'cups' && (
              <motion.div
                key={`cups-${activeDiv}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                className="p-5 space-y-6"
              >
                {/* Liguillas (Promoción / Descenso) for F7 Varones */}
                {meta.hasDivisions && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(
                      [
                        {
                          title: 'Liguilla 1ª / 2ª División',
                          subtitle: 'Top 2 juegan en Primera la próxima temporada',
                          rows: liguilla12,
                        },
                        {
                          title: 'Liguilla 2ª / 3ª División',
                          subtitle: 'Top 2 juegan en Segunda la próxima temporada',
                          rows: liguilla23,
                        },
                      ] as const
                    ).map((lig) => (
                      <div
                        key={lig.title}
                        className="rounded-xl bg-[#111117] border border-white/[0.08] overflow-hidden"
                      >
                        <div className="px-4 py-3 border-b border-white/[0.08]">
                          <p className="text-xs font-medium text-white">{lig.title}</p>
                          <p className="text-[10px] text-zinc-500">{lig.subtitle}</p>
                        </div>
                        {lig.rows.length === 0 ? (
                          <div className="p-4 text-xs text-zinc-500">
                            Se disputa en el 2° Semestre entre los equipos en zona de promoción.
                          </div>
                        ) : (
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-white/[0.06] text-[10px] text-zinc-500 uppercase">
                                <th className="py-2 pl-4 pr-1">#</th>
                                <th className="py-2 px-1">Club</th>
                                <th className="py-2 px-1 text-right">PJ</th>
                                <th className="py-2 px-1 text-right">DG</th>
                                <th className="py-2 pl-1 pr-4 text-right">PTS</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05]">
                              {lig.rows.map((r, idx) => (
                                <tr key={r.clubId}>
                                  <td
                                    className={`py-2 pl-4 pr-1 font-mono tabular-nums ${
                                      idx < 2 ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {idx + 1}
                                  </td>
                                  <td className="py-2 px-1 text-zinc-200 truncate max-w-[140px]">
                                    {r.clubName}
                                  </td>
                                  <td className="py-2 px-1 text-right font-mono text-zinc-400 tabular-nums">
                                    {r.pj}
                                  </td>
                                  <td className="py-2 px-1 text-right font-mono text-zinc-400 tabular-nums">
                                    {r.dg > 0 ? `+${r.dg}` : r.dg}
                                  </td>
                                  <td className="py-2 pl-1 pr-4 text-right font-mono font-semibold text-white tabular-nums">
                                    {r.pts}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Projected / Confirmed Division Movements */}
                {liveMovements && liveMovements.movements.length > 0 && (
                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 space-y-2.5">
                    <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                      Movimientos de División {state.seasonStage === 'FIN_TEMPORADA' ? 'Confirmados' : 'Proyectados'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {liveMovements.movements.map((mv) => {
                        const isUp = mv.toDiv < mv.fromDiv;
                        return (
                          <div
                            key={`${mv.clubId}-${mv.fromDiv}-${mv.toDiv}`}
                            className="rounded-lg bg-[#0c0c10] border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-white font-medium truncate">{mv.clubName}</p>
                              <p className="text-[10px] text-zinc-500 truncate">{mv.reason}</p>
                            </div>
                            <span
                              className={`font-mono text-[11px] shrink-0 ${
                                isUp ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {mv.fromDiv}ª → {mv.toDiv}ª
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Copa de Facultad / Interfacultad */}
                <div className="space-y-2.5">
                  <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-zinc-400">
                    Copa de Facultad & Torneos Paralelos
                  </p>
                  {cupMatches.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Sin partidos de copa registrados todavía.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {cupMatches.map((m) => {
                        const h = clubMap.get(m.homeClubId);
                        const a = clubMap.get(m.awayClubId);
                        if (!h || !a) return null;
                        return (
                          <div
                            key={m.id}
                            className="rounded-xl bg-[#111117] border border-white/[0.06] px-3.5 py-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                              <span className="truncate text-[#a5b0ff]">{m.roundLabel}</span>
                              <span>{formatCareerDateSpanish(m.dateISO)}</span>
                            </div>
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="text-zinc-200 truncate">{h.sigla}</span>
                              <span className="font-mono font-semibold text-white tabular-nums">
                                {m.played
                                  ? m.penaltyShootout
                                    ? `${m.homeScore} — ${m.awayScore} (${m.penaltyShootout.homeScore}-${m.penaltyShootout.awayScore} pen.)`
                                    : `${m.homeScore} — ${m.awayScore}`
                                  : 'VS'}
                              </span>
                              <span className="text-zinc-200 truncate">{a.sigla}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {viewMode === 'toty' && (
              <motion.div
                key={`toty-${activeAwards.seasonYear}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                className="p-5 space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-amber-300 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5" />
                      <span>
                        {state.seasonStage === 'FIN_TEMPORADA' || selectedAwardsYear !== 'current'
                          ? `Gala Oficial Intercarreras ${activeAwards.seasonYear}`
                          : `Proyección en Vivo · Gala & TOTY ${activeAwards.seasonYear}`}
                      </span>
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Equipo del Año (TOTY) y distinciones individuales según rendimiento oficial de la temporada.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenTotyGala && (
                      <button
                        type="button"
                        id="btn-dt-open-toty-gala"
                        onClick={() => onOpenTotyGala(activeAwards.seasonYear)}
                        className="min-h-[34px] px-4 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>Revivir Gala TOTY {activeAwards.seasonYear}</span>
                      </button>
                    )}
                    {state.awardsHistory && state.awardsHistory.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedAwardsYear('current')}
                          className={`px-3 py-1 rounded-full text-[11px] font-mono border cursor-pointer ${
                            selectedAwardsYear === 'current'
                              ? 'bg-white text-[#050507] border-white'
                              : 'bg-[#111117] border-white/[0.1] text-zinc-400'
                          }`}
                        >
                          {state.seasonYear}
                        </button>
                        {state.awardsHistory
                          .filter((a) => a.seasonYear !== state.seasonYear)
                          .map((a) => (
                            <button
                              key={a.seasonYear}
                              type="button"
                              onClick={() => setSelectedAwardsYear(a.seasonYear)}
                              className={`px-3 py-1 rounded-full text-[11px] font-mono border cursor-pointer ${
                                selectedAwardsYear === a.seasonYear
                                  ? 'bg-white text-[#050507] border-white'
                                  : 'bg-[#111117] border-white/[0.1] text-zinc-400'
                              }`}
                            >
                              {a.seasonYear}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Individual Gala Awards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(
                    [
                      { label: 'MVP del Año', entry: activeAwards.mvp, accent: 'text-amber-300' },
                      {
                        label: meta.sportType === 'futbol7' ? 'Goleador' : 'Máx. Anotador',
                        entry: activeAwards.topScorer,
                        accent: 'text-emerald-400',
                      },
                      { label: 'Mejor Defensa', entry: activeAwards.bestDefender, accent: 'text-sky-300' },
                      { label: 'Revelación Sub-20', entry: activeAwards.bestYoungster, accent: 'text-[#c8ceff]' },
                    ] as const
                  ).map((aw) => (
                    <div
                      key={aw.label}
                      className={`rounded-2xl border p-4 space-y-2 ${
                        aw.entry?.isUserClub
                          ? 'bg-[#707ef9]/14 border-[#707ef9]/45'
                          : 'bg-[#111117] border-white/[0.08]'
                      }`}
                    >
                      <p className={`text-[10px] font-mono uppercase tracking-[0.08em] ${aw.accent}`}>
                        {aw.label}
                      </p>
                      {aw.entry ? (
                        <>
                          <div className="flex items-center gap-2">
                            <TeamCrest
                              escudo={aw.entry.clubEscudo}
                              sigla={aw.entry.clubSigla}
                              nombre={aw.entry.clubName}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-white truncate">
                                {aw.entry.playerName}
                              </p>
                              <p className="text-[10px] text-zinc-500 truncate">
                                {aw.entry.clubSigla} · {aw.entry.position}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-300 tabular-nums pt-1 border-t border-white/[0.06]">
                            <span>OVR {aw.entry.ovr}</span>
                            <span>Nota {aw.entry.avgRating.toFixed(1)}</span>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-zinc-500">Sin datos todavía</p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Best Manager + User Bonus Points Strip */}
                <div className="rounded-2xl bg-[#111117] border border-white/[0.08] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs">
                    <Award className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="text-zinc-400">Mejor DT del Año:</span>
                    <span className="text-white font-medium">{activeAwards.bestManagerName}</span>
                    <span className="text-zinc-500">({activeAwards.bestManagerClub})</span>
                  </div>
                  <span className="text-xs font-mono text-emerald-400 tabular-nums">
                    Bono de tu club: +{activeAwards.userAwardBonusPoints} pts ranking
                  </span>
                </div>

                {/* TOTY (Team of the Year) Cards Grid */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>
                        TOTY · Equipo Ideal {meta.shortLabel} ({activeAwards.toty.length} titulares)
                      </span>
                    </p>
                    <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                      {activeAwards.toty.filter((t) => t.isUserClub).length} de tu club
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {activeAwards.toty.map((item, idx) => (
                      <div
                        key={`${item.playerId}-${idx}`}
                        className={`rounded-2xl p-4 border relative overflow-hidden space-y-2.5 ${
                          item.isUserClub
                            ? 'bg-gradient-to-br from-amber-500/20 via-[#151520] to-[#0c0c10] border-amber-400/55'
                            : 'bg-gradient-to-br from-amber-500/10 via-[#111117] to-[#0c0c10] border-amber-300/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-amber-300 font-semibold">
                            TOTY · {item.slotLabel}
                          </span>
                          <span className="text-lg font-mono font-bold text-white tabular-nums">
                            {item.ovr}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <TeamCrest
                            escudo={item.clubEscudo}
                            sigla={item.clubSigla}
                            nombre={item.clubName}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white truncate">
                              {item.playerName}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate">
                              {item.clubName}
                              {item.isUserClub && (
                                <span className="ml-1.5 text-amber-300 font-mono">· TU CLUB</span>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums pt-2 border-t border-white/[0.08]">
                          <span>
                            {meta.sportType === 'futbol7' ? 'Goles' : 'Pts'}:{' '}
                            <strong className="text-white">{item.goalsOrPoints}</strong>
                          </span>
                          <span>
                            Asist/Reb:{' '}
                            <strong className="text-white">{item.assistsOrRebounds}</strong>
                          </span>
                          <span className="text-amber-300">★ {item.avgRating.toFixed(1)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
            {viewMode === 'leaders' && (
              <motion.div
                key={`leaders-${activeDiv}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                className="p-5 space-y-5"
              >
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#a5b0ff] flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>
                      Tabla de Líderes · {getDivisionLabel(activeDiv, meta.hasDivisions)} ({state.seasonYear})
                    </span>
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Ranking individual en tiempo real de toda la división.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(
                    [
                      {
                        title: meta.sportType === 'futbol7' ? 'Goleadores' : 'Máximos Anotadores',
                        rows: divisionLeaders.topScorers,
                        accent: 'text-emerald-400',
                      },
                      {
                        title:
                          meta.sportType === 'futbol7'
                            ? 'Asistidores'
                            : meta.sportType === 'voleibol'
                              ? 'Bloqueos'
                              : 'Rebotes',
                        rows: divisionLeaders.topAssisters,
                        accent: 'text-[#c8ceff]',
                      },
                      {
                        title:
                          meta.sportType === 'futbol7'
                            ? 'Vallas Invictas (Arqueros)'
                            : meta.sportType === 'voleibol'
                              ? 'Aces de Saque'
                              : 'Tapones',
                        rows: divisionLeaders.topCleanSheets,
                        accent: 'text-sky-300',
                      },
                      {
                        title: 'Mejor Nota Media (mín. 2 PJ)',
                        rows: divisionLeaders.topRated,
                        accent: 'text-amber-300',
                      },
                    ] as const
                  ).map((cat) => (
                    <div
                      key={cat.title}
                      className="rounded-xl bg-[#111117] border border-white/[0.08] overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0c0c10]">
                        <p className={`text-xs font-medium ${cat.accent}`}>{cat.title}</p>
                      </div>
                      {cat.rows.length === 0 ? (
                        <p className="p-4 text-xs text-zinc-500">
                          Aún no hay partidos suficientes esta temporada.
                        </p>
                      ) : (
                        <div className="divide-y divide-white/[0.05]">
                          {cat.rows.map((row, idx) => (
                            <div
                              key={`${cat.title}-${row.playerId}`}
                              className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                                row.isUserClub ? 'bg-[#707ef9]/14' : ''
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="font-mono text-zinc-500 w-4 tabular-nums">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-white font-medium truncate">
                                    {row.playerName}
                                  </p>
                                  <p className="text-[10px] text-zinc-500 truncate">
                                    {row.clubSigla} · {row.position} · {row.pj} PJ
                                  </p>
                                </div>
                              </div>
                              <span className="font-mono font-semibold text-white shrink-0 tabular-nums">
                                {row.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {viewMode === 'hof' && (
              <motion.div
                key="hof"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                className="p-5 space-y-5"
              >
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-amber-300 flex items-center gap-1.5">
                    <Medal className="w-3.5 h-3.5" />
                    <span>Historial de Carrera y Vitrina · DT {state.manager.name}</span>
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Archivo año a año con campeones, goleadores, tus elegidos TOTY, evolución de reputación DT y vitrina de trofeos.
                  </p>
                </div>

                {/* DT Reputation Evolution Timeline */}
                {(() => {
                  const history = [...(state.seasonHistory ?? [])].sort(
                    (a, b) => a.seasonYear - b.seasonYear
                  );
                  const hasCurrentInHistory = history.some(
                    (h) => h.seasonYear === state.seasonYear
                  );
                  const timelinePoints = [
                    ...history.map((h) => ({
                      year: h.seasonYear,
                      clubSigla: h.clubSigla,
                      reputation: h.reputationAfter,
                      titlesCount: h.titlesWon.length,
                      isCurrent: false,
                    })),
                    ...(!hasCurrentInHistory
                      ? [
                          {
                            year: state.seasonYear,
                            clubSigla: userClub.sigla,
                            reputation: state.manager.reputation,
                            titlesCount: state.manager.titles.filter(
                              (t) => t.seasonYear === state.seasonYear
                            ).length,
                            isCurrent: true,
                          },
                        ]
                      : []),
                  ];
                  return (
                    <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                          Evolución de Reputación DT ({timelinePoints.length}{' '}
                          {timelinePoints.length === 1 ? 'temporada' : 'temporadas'})
                        </p>
                        <span className="text-xs font-mono text-white tabular-nums">
                          Reputación actual:{' '}
                          <strong className="text-[#c8ceff]">{state.manager.reputation}/100</strong>
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                        {timelinePoints.map((pt) => (
                          <div
                            key={pt.year}
                            className={`rounded-xl p-2.5 border ${
                              pt.isCurrent
                                ? 'bg-[#707ef9]/15 border-[#707ef9]/45'
                                : 'bg-[#0c0c10] border-white/[0.06]'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] font-mono">
                              <span className="text-zinc-400">{pt.year}</span>
                              <span className="text-zinc-300">{pt.clubSigla}</span>
                            </div>
                            <p className="text-base font-mono font-bold text-white mt-1 tabular-nums">
                              {pt.reputation}
                              <span className="text-[10px] font-normal text-zinc-500">/100</span>
                            </p>
                            <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden mt-1.5">
                              <div
                                className={`h-full ${
                                  pt.reputation >= 75
                                    ? 'bg-emerald-400'
                                    : pt.reputation >= 55
                                      ? 'bg-[#707ef9]'
                                      : 'bg-amber-400'
                                }`}
                                style={{ width: `${Math.min(100, pt.reputation)}%` }}
                              />
                            </div>
                            <p className="text-[9px] font-mono text-zinc-400 mt-1 truncate">
                              {pt.isCurrent
                                ? 'En curso'
                                : pt.titlesCount > 0
                                  ? `${pt.titlesCount} trofeo(s)`
                                  : 'Completada'}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Year-by-Year Season Archive */}
                <div className="rounded-2xl bg-[#111117] border border-white/[0.08] overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0c0c10] flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-white flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-[#a5b0ff]" />
                      <span>Archivo Año a Año</span>
                    </p>
                    <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                      {(state.seasonHistory ?? []).length} temporada(s) archivada(s)
                    </span>
                  </div>
                  {(state.seasonHistory ?? []).length === 0 ? (
                    <p className="p-4 text-xs text-zinc-500">
                      Al finalizar la temporada {state.seasonYear}, aquí quedará archivado el resumen completo con campeones, goleador, MVP, tus elegidos TOTY y tu campaña.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {[...(state.seasonHistory ?? [])]
                        .sort((a, b) => b.seasonYear - a.seasonYear)
                        .map((entry) => (
                          <div key={entry.seasonYear} className="p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="px-2.5 py-1 rounded-lg bg-[#707ef9]/20 border border-[#707ef9]/40 text-xs font-mono font-bold text-[#dbe0ff] tabular-nums">
                                  {entry.seasonYear}
                                </span>
                                <TeamCrest
                                  escudo={entry.clubEscudo}
                                  sigla={entry.clubSigla}
                                  nombre={entry.clubName}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-white truncate">
                                    {entry.clubName}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                                    {getDivisionLabel(entry.divisionLevel, meta.hasDivisions)} · #{entry.leaguePosition} ({entry.wins}G-{entry.draws}E-{entry.losses}P · {entry.goalsFor}:{entry.goalsAgainst})
                                  </p>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {entry.promoted && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-mono text-emerald-300">
                                    ASCENSO
                                  </span>
                                )}
                                {entry.relegated && (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35 text-[10px] font-mono text-rose-300">
                                    DESCENSO
                                  </span>
                                )}
                                {entry.titlesWon.map((t) => (
                                  <span
                                    key={t}
                                    className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-[10px] font-mono text-amber-300 inline-flex items-center gap-1"
                                  >
                                    <Trophy className="w-2.5 h-2.5" />
                                    {t}
                                  </span>
                                ))}
                                {onOpenTotyGala && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenTotyGala(entry.seasonYear)}
                                    className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[10px] font-medium text-[#c8ceff] cursor-pointer"
                                  >
                                    Ver Gala {entry.seasonYear}
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                              <div className="rounded-xl bg-[#0c0c10] border border-white/[0.05] p-2.5">
                                <p className="text-[9px] font-mono uppercase text-zinc-500">
                                  Campeones
                                </p>
                                {entry.championsByDivision.length > 0 ? (
                                  <div className="mt-1 space-y-0.5">
                                    {entry.championsByDivision.map((ch) => (
                                      <p key={ch.divisionLevel} className="text-zinc-200 truncate">
                                        {meta.hasDivisions ? `${ch.divisionLevel}ª: ` : ''}
                                        <strong className="text-white">{ch.clubName}</strong>
                                      </p>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-zinc-400 mt-1">Sin registro</p>
                                )}
                              </div>

                              <div className="rounded-xl bg-[#0c0c10] border border-white/[0.05] p-2.5">
                                <p className="text-[9px] font-mono uppercase text-zinc-500">
                                  Premios Individuales
                                </p>
                                <p className="text-zinc-200 mt-1 truncate">
                                  MVP:{' '}
                                  <strong className="text-amber-300">
                                    {entry.mvp
                                      ? `${entry.mvp.playerName} (${entry.mvp.clubSigla})`
                                      : '—'}
                                  </strong>
                                </p>
                                <p className="text-zinc-300 truncate">
                                  {meta.sportType === 'futbol7' ? 'Goleador' : 'Anotador'}:{' '}
                                  <strong className="text-white">
                                    {entry.topScorer
                                      ? `${entry.topScorer.playerName} (${entry.topScorer.goalsOrPoints})`
                                      : '—'}
                                  </strong>
                                </p>
                              </div>

                              <div className="rounded-xl bg-[#0c0c10] border border-white/[0.05] p-2.5">
                                <p className="text-[9px] font-mono uppercase text-zinc-500">
                                  Tus Elegidos TOTY
                                </p>
                                {entry.userTotyPlayers.length === 0 ? (
                                  <p className="text-zinc-500 mt-1">
                                    Sin jugadores en el 11/7 ideal
                                  </p>
                                ) : (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {entry.userTotyPlayers.map((tp) => (
                                      <span
                                        key={`${tp.playerName}-${tp.slotLabel}`}
                                        className="px-1.5 py-0.5 rounded bg-amber-400/12 border border-amber-400/30 text-[10px] text-amber-200"
                                      >
                                        {tp.playerName.split(' ')[0]} ({tp.slotLabel})
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* Overall Record + Clásico H2H */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 space-y-3">
                    <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                      Balance Histórico General
                    </p>
                    {(() => {
                      const totalM =
                        records.totalWins + records.totalDraws + records.totalLosses;
                      const winRate =
                        totalM > 0 ? Math.round((records.totalWins / totalM) * 100) : 0;
                      return (
                        <>
                          <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="rounded-xl bg-[#0c0c10] p-2.5">
                              <p className="text-lg font-mono font-bold text-emerald-400 tabular-nums">
                                {records.totalWins}
                              </p>
                              <p className="text-[10px] text-zinc-500">Ganados</p>
                            </div>
                            <div className="rounded-xl bg-[#0c0c10] p-2.5">
                              <p className="text-lg font-mono font-bold text-zinc-300 tabular-nums">
                                {records.totalDraws}
                              </p>
                              <p className="text-[10px] text-zinc-500">Empates</p>
                            </div>
                            <div className="rounded-xl bg-[#0c0c10] p-2.5">
                              <p className="text-lg font-mono font-bold text-rose-400 tabular-nums">
                                {records.totalLosses}
                              </p>
                              <p className="text-[10px] text-zinc-500">Derrotas</p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 font-mono tabular-nums pt-1 border-t border-white/[0.06]">
                            <span>Efectividad: {winRate}%</span>
                            <span>
                              {meta.sportType === 'futbol7' ? 'Goles' : 'Puntos'}:{' '}
                              <strong className="text-white">
                                {records.goalsFor}–{records.goalsAgainst}
                              </strong>
                            </span>
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  <div className="rounded-2xl bg-[#111117] border border-amber-400/25 p-4 space-y-3">
                    <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-amber-300 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5" />
                      <span>Historial en Clásicos</span>
                    </p>
                    <p className="text-xs text-zinc-300">
                      Rival directo:{' '}
                      <strong className="text-white">
                        {rivalClub?.nombre ?? 'Rival de Facultad'}
                      </strong>
                    </p>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-[#0c0c10] p-2.5">
                        <p className="text-lg font-mono font-bold text-emerald-400 tabular-nums">
                          {records.rivalWins}
                        </p>
                        <p className="text-[10px] text-zinc-500">Victorias</p>
                      </div>
                      <div className="rounded-xl bg-[#0c0c10] p-2.5">
                        <p className="text-lg font-mono font-bold text-zinc-300 tabular-nums">
                          {records.rivalDraws}
                        </p>
                        <p className="text-[10px] text-zinc-500">Empates</p>
                      </div>
                      <div className="rounded-xl bg-[#0c0c10] p-2.5">
                        <p className="text-lg font-mono font-bold text-rose-400 tabular-nums">
                          {records.rivalLosses}
                        </p>
                        <p className="text-[10px] text-zinc-500">Derrotas</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Campus Rivalries H2H Explorer + All-Time Club Trophy Cabinet */}
                {(() => {
                  const otherClubs = state.clubs
                    .filter((c) => c.id !== userClub.id)
                    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
                  const activeRivalId =
                    selectedRivalId && otherClubs.some((c) => c.id === selectedRivalId)
                      ? selectedRivalId
                      : rivalClub?.id ?? otherClubs[0]?.id ?? '';
                  const rivalObj = otherClubs.find((c) => c.id === activeRivalId) ?? null;
                  const h2h = activeRivalId
                    ? computeHeadToHead(userClub.id, activeRivalId, state.matches)
                    : null;
                  const trophyCabinet = computeCampusTrophyCabinet(state).slice(0, 10);

                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                            Rivalidades Cara a Cara (H2H)
                          </p>
                          <select
                            value={activeRivalId}
                            onChange={(e) => setSelectedRivalId(e.target.value)}
                            aria-label="Seleccionar rival para comparar historial"
                            className="min-h-[30px] rounded-lg bg-[#0c0c10] border border-white/[0.12] px-2.5 text-xs text-white max-w-[200px]"
                          >
                            {otherClubs.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nombre}
                              </option>
                            ))}
                          </select>
                        </div>

                        {h2h && (
                          <>
                            <div className="grid grid-cols-4 gap-2 text-center">
                              <div className="rounded-xl bg-[#0c0c10] p-2">
                                <p className="text-base font-mono font-bold text-white tabular-nums">
                                  {h2h.played}
                                </p>
                                <p className="text-[10px] text-zinc-500">PJ</p>
                              </div>
                              <div className="rounded-xl bg-[#0c0c10] p-2">
                                <p className="text-base font-mono font-bold text-emerald-400 tabular-nums">
                                  {h2h.winsA}
                                </p>
                                <p className="text-[10px] text-zinc-500">Vict.</p>
                              </div>
                              <div className="rounded-xl bg-[#0c0c10] p-2">
                                <p className="text-base font-mono font-bold text-zinc-300 tabular-nums">
                                  {h2h.draws}
                                </p>
                                <p className="text-[10px] text-zinc-500">Emp.</p>
                              </div>
                              <div className="rounded-xl bg-[#0c0c10] p-2">
                                <p className="text-base font-mono font-bold text-rose-400 tabular-nums">
                                  {h2h.winsB}
                                </p>
                                <p className="text-[10px] text-zinc-500">Derr.</p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 font-mono pt-1 border-t border-white/[0.06]">
                              <span>
                                {userClub.sigla} {h2h.goalsA}–{h2h.goalsB} {rivalObj?.sigla ?? 'RIV'}
                              </span>
                              <span>{h2h.streakText}</span>
                            </div>

                            {h2h.biggestWin && (
                              <p className="text-[11px] text-zinc-400">
                                Mayor resultado:{' '}
                                <strong className="text-white font-mono">
                                  {h2h.biggestWin.scoreText}
                                </strong>{' '}
                                ({h2h.biggestWin.roundLabel})
                                {h2h.classicsPlayed > 0
                                  ? ` · ${h2h.classicsPlayed} clásico(s)`
                                  : ''}
                              </p>
                            )}

                            {h2h.recentMatches.length > 0 ? (
                              <div className="space-y-1 pt-1">
                                {h2h.recentMatches.slice(0, 4).map((m) => (
                                  <div
                                    key={m.id}
                                    className="flex items-center justify-between text-[11px] rounded-lg bg-[#0c0c10] px-2.5 py-1.5"
                                  >
                                    <span className="text-zinc-400 truncate">{m.roundLabel}</span>
                                    <span className="font-mono text-white tabular-nums shrink-0">
                                      {clubMap.get(m.homeClubId)?.sigla ?? 'LOC'} {m.homeScore}–{m.awayScore}{' '}
                                      {clubMap.get(m.awayClubId)?.sigla ?? 'VIS'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-zinc-500">
                                Aún no hay duelos oficiales registrados frente a este club.
                              </p>
                            )}
                          </>
                        )}
                      </div>

                      <div className="rounded-2xl bg-[#111117] border border-white/[0.08] overflow-hidden">
                        <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0c0c10] flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-amber-300 flex items-center gap-1.5">
                            <Trophy className="w-3.5 h-3.5" />
                            <span>Palmarés Histórico del Campus</span>
                          </p>
                          <span className="text-[10px] font-mono text-zinc-500">Top 10</span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead className="text-[10px] font-mono uppercase text-zinc-500 border-b border-white/[0.06]">
                              <tr>
                                <th className="text-left px-4 py-2">Club</th>
                                <th className="text-center px-2 py-2">Liga</th>
                                <th className="text-center px-2 py-2">Copa</th>
                                <th className="text-center px-2 py-2">TOTY</th>
                                <th className="text-right px-4 py-2">Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05]">
                              {trophyCabinet.map((row) => (
                                <tr
                                  key={row.clubId}
                                  className={
                                    row.clubId === userClub.id ? 'bg-[#707ef9]/10' : ''
                                  }
                                >
                                  <td className="px-4 py-2 text-zinc-200 font-medium truncate max-w-[160px]">
                                    {row.clubName}
                                  </td>
                                  <td className="px-2 py-2 text-center font-mono text-zinc-300 tabular-nums">
                                    {row.leagueTitles}
                                  </td>
                                  <td className="px-2 py-2 text-center font-mono text-zinc-300 tabular-nums">
                                    {row.cupTitles}
                                  </td>
                                  <td className="px-2 py-2 text-center font-mono text-amber-300 tabular-nums">
                                    {row.totyCount}
                                  </td>
                                  <td className="px-4 py-2 text-right font-mono font-bold text-white tabular-nums">
                                    {row.totalTrophies}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Club All-Time Scorers & Trophy Cabinet */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0c0c10]">
                      <p className="text-xs font-medium text-white">
                        {meta.sportType === 'futbol7'
                          ? 'Goleadores Históricos de tu Gestión'
                          : 'Anotadores Históricos de tu Gestión'}
                      </p>
                    </div>
                    {allTimeScorers.length === 0 ? (
                      <p className="p-4 text-xs text-zinc-500">
                        Se registran automáticamente al disputar partidos oficiales.
                      </p>
                    ) : (
                      <div className="divide-y divide-white/[0.05]">
                        {allTimeScorers.map((sc, idx) => (
                          <div
                            key={sc.playerId}
                            className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-zinc-500 w-4 tabular-nums">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="text-white font-medium truncate">{sc.name}</p>
                                <p className="text-[10px] text-zinc-500 font-mono tabular-nums">
                                  {sc.matches} PJ · {sc.assistsOrRebounds} asist/reb
                                </p>
                              </div>
                            </div>
                            <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                              {sc.goalsOrPoints}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0c0c10] flex items-center justify-between">
                      <p className="text-xs font-medium text-amber-300">Vitrina de Trofeos</p>
                      <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                        {state.manager.titles.length} título(s)
                      </span>
                    </div>
                    {state.manager.titles.length === 0 ? (
                      <p className="p-4 text-xs text-zinc-500">
                        Aún no levantas copas. Conquista la Copa de Facultad o los Playoffs para sumar trofeos aquí.
                      </p>
                    ) : (
                      <div className="divide-y divide-white/[0.05]">
                        {state.manager.titles.map((tr) => (
                          <div
                            key={tr.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-white font-medium truncate">{tr.title}</p>
                                <p className="text-[10px] text-zinc-500 truncate">
                                  {tr.clubName} · {tr.competition}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono text-zinc-400 tabular-nums shrink-0">
                              {tr.seasonYear}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
        </div>

        {/* Right: Student Sponsor, Autogestión UFRO, Expectations & Career Job Market */}
        <div className="lg:col-span-4 space-y-4">
          {/* Student Sponsor Card */}
          <div className="obsidian-card rounded-2xl p-5 space-y-3.5 border-[#707ef9]/30">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <Handshake className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                <span>Auspiciador Estudiantil {state.seasonYear}</span>
              </div>
              {state.activeSponsor && (
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full ${
                    state.activeSponsor.paid
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-[#707ef9]/20 text-[#c8ceff]'
                  }`}
                >
                  {state.activeSponsor.paid ? 'Cobrado' : 'Activo'}
                </span>
              )}
            </div>

            {sponsorFeedback && (
              <div className="rounded-xl bg-[#707ef9]/15 border border-[#707ef9]/35 px-3 py-2 text-xs text-[#dbe0ff]">
                {sponsorFeedback}
              </div>
            )}

            {state.activeSponsor ? (
              <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">{state.activeSponsor.name}</p>
                    <p className="text-[11px] text-zinc-400">{state.activeSponsor.tagline}</p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-emerald-400 shrink-0 tabular-nums">
                    +{formatClp(state.activeSponsor.bonusClp)}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300">{state.activeSponsor.goalLabel}</span>
                    <span className="font-mono text-white tabular-nums">
                      {Math.min(state.activeSponsor.progress, state.activeSponsor.targetValue)}/
                      {state.activeSponsor.targetValue}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        state.activeSponsor.paid ? 'bg-emerald-400' : 'bg-[#707ef9]'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (state.activeSponsor.progress /
                              Math.max(1, state.activeSponsor.targetValue)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
                {state.activeSponsor.paid && (
                  <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Objetivo cumplido y bono depositado en caja.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-zinc-500">
                  Elige 1 auspiciador para toda la temporada y cumple su meta deportiva para cobrar el bono CLP.
                </p>
                {SPONSOR_CATALOG.map((sp) => (
                  <div
                    key={sp.id}
                    className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white">{sp.name}</p>
                        <p className="text-[11px] text-zinc-400">{sp.goalLabel}</p>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-400 shrink-0 tabular-nums">
                        +{formatClp(sp.bonusClp)}
                      </span>
                    </div>
                    {onSelectSponsor && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] text-zinc-500 truncate">{sp.tagline}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const res = onSelectSponsor(sp.id);
                            setSponsorFeedback(res.error ?? res.message);
                          }}
                          className="shrink-0 min-h-[28px] px-3 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                        >
                          Firmar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Campus Fundraisers Panel */}
          <div className="obsidian-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <Coins className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Autogestión y Auspicios UFRO</span>
              </div>
              {(state.fundraisers?.totalRaised ?? 0) > 0 && (
                <span className="text-[10px] font-mono text-emerald-400 tabular-nums">
                  Total: {formatClp(state.fundraisers?.totalRaised ?? 0)}
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500">
              Genera presupuesto universitario real para costear fichajes y sueldos.
            </p>
            {fundraiserFeedback && (
              <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/30 px-3 py-2 text-xs text-emerald-200">
                {fundraiserFeedback}
              </div>
            )}
            <div className="space-y-2.5">
              {FUNDRAISER_CATALOG.map((item) => {
                const waitDays = getFundraiserDaysRemaining(state, item.type);
                const ready = waitDays === 0;
                return (
                  <div
                    key={item.type}
                    className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white">{item.title}</p>
                        <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-400 shrink-0 tabular-nums">
                        {item.rangeLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[10px] text-zinc-500 truncate">{item.tradeoff}</span>
                      <button
                        type="button"
                        id={`btn-dt-fundraiser-${item.type.toLowerCase()}`}
                        disabled={!ready}
                        onClick={() => {
                          const res = onRunFundraiser(item.type);
                          setFundraiserFeedback(res.error ?? res.message);
                        }}
                        className="shrink-0 min-h-[30px] px-3 rounded-full bg-white hover:bg-zinc-200 disabled:bg-white/10 disabled:text-zinc-500 text-[#050507] text-[11px] font-medium cursor-pointer disabled:cursor-not-allowed"
                      >
                        {ready ? 'Organizar' : `En ${waitDays}d`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="obsidian-card rounded-2xl p-5 space-y-3">
            <h4 className="text-[11px] font-mono font-medium uppercase tracking-[0.1em] text-zinc-400">
              Exigencias Actuales
            </h4>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-400">Éxito deportivo</span>
                <span className="text-white font-medium">
                  {EXPECTATION_LABELS[userClub.expectations.sporting]}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Devoción hinchada</span>
                <span className="text-white font-medium">
                  {EXPECTATION_LABELS[userClub.expectations.fans]}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Estabilidad económica</span>
                <span className="text-white font-medium">
                  {EXPECTATION_LABELS[userClub.expectations.financial]}
                </span>
              </div>
            </div>
          </div>

          <div className="obsidian-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <Briefcase className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Postular a otros banquillos</span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Si tu reputación cumple con la exigencia del club, puedes cambiar de banquillo.
            </p>
            {jobMessage && (
              <p className="text-xs text-[#c8ceff] bg-[#707ef9]/15 border border-[#707ef9]/30 rounded-xl p-3">
                {jobMessage}
              </p>
            )}
            <div className="space-y-2">
              {otherClubs.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl bg-[#111117] border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TeamCrest
                      escudo={c.escudo}
                      sigla={c.sigla}
                      nombre={c.nombre}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{c.nombre}</p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-zinc-500 tabular-nums mt-0.5">
                        <span>{getDivisionLabel(c.divisionLevel, meta.hasDivisions)}</span>
                        <span aria-hidden="true">·</span>
                        <ClubStars strengthOvr={c.strengthOvr} allClubs={state.clubs} size="xs" showNumeric />
                      </div>
                    </div>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      const res = onApplyToClub(c.id);
                      setJobMessage(res.message);
                    }}
                    className="shrink-0 min-h-[34px] px-3.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer"
                  >
                    Postular
                  </motion.button>
                </div>
              ))}
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            onClick={onTriggerFarewell}
            className="w-full min-h-[44px] rounded-full border border-white/[0.12] hover:border-amber-400/40 bg-[#0c0c10] text-xs text-zinc-300 hover:text-amber-200 px-4 py-2.5 transition-colors cursor-pointer"
          >
            Finalizar trayectoria y jugar Partido de Despedida
          </motion.button>
        </div>
      </div>
    </div>
  );
}
