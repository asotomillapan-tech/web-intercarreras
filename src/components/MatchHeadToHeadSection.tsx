import { useMemo } from 'react';
import { History, Swords } from 'lucide-react';
import { computeHeadToHead } from '../domain/headToHeadEngine';
import type { Match, SportType, Team } from '../types/tournament';

interface MatchHeadToHeadSectionProps {
  match: Match;
  homeTeam?: Team;
  awayTeam?: Team;
  allMatches: Match[];
  allTeams: Team[];
  sportType: SportType;
}

export function MatchHeadToHeadSection({
  match,
  homeTeam,
  awayTeam,
  allMatches,
  allTeams,
  sportType,
}: MatchHeadToHeadSectionProps) {
  const h2h = useMemo(
    () =>
      computeHeadToHead({
        targetMatch: match,
        allMatches,
        allTeams,
      }),
    [match, allMatches, allTeams]
  );

  const unitLabel = sportType === 'futbol7' ? 'goles' : sportType === 'voleibol' ? 'sets' : 'pts';
  const homeSigla = homeTeam?.sigla ?? 'LOC';
  const awaySigla = awayTeam?.sigla ?? 'VIS';

  if (h2h.totalMatches === 0 && !h2h.careerRivalry) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0e0f15] px-4 py-3.5 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 text-zinc-400">
          <Swords className="w-4 h-4 text-[#9aa5ff] shrink-0" />
          <span>
            <strong className="text-zinc-200">Cara a Cara histórico:</strong> primer enfrentamiento oficial registrado entre {homeTeam?.nombre ?? homeSigla} y {awayTeam?.nombre ?? awaySigla}.
          </span>
        </div>
      </div>
    );
  }

  const homePct = h2h.totalMatches > 0 ? Math.round((h2h.homeWins / h2h.totalMatches) * 100) : 0;
  const drawPct = h2h.totalMatches > 0 ? Math.round((h2h.draws / h2h.totalMatches) * 100) : 0;
  const awayPct = h2h.totalMatches > 0 ? Math.max(0, 100 - homePct - drawPct) : 0;

  return (
    <section
      aria-label="Historial Cara a Cara"
      className="rounded-2xl border border-white/[0.08] bg-[#0e0f15] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#9aa5ff]" />
          <h3 className="text-sm font-semibold text-white">Historial Cara a Cara</h3>
        </div>
        {h2h.totalMatches > 0 && (
          <span className="text-xs text-zinc-400 tabular-nums">
            {h2h.totalMatches} duelo{h2h.totalMatches === 1 ? '' : 's'} previo{h2h.totalMatches === 1 ? '' : 's'} · {h2h.homeScored}-{h2h.awayScored} {unitLabel}
          </span>
        )}
      </div>

      {h2h.streakLabel && (
        <div className="rounded-lg border border-[#707ef9]/25 bg-[#707ef9]/10 px-3 py-1.5 text-xs font-medium text-[#c7ceff]">
          Racha activa: {h2h.streakLabel}
        </div>
      )}

      {h2h.totalMatches > 0 && (
        <>
          {/* Summary numbers + proportion bar */}
          <div className="space-y-2">
            <div className="grid grid-cols-3 text-center text-xs tabular-nums">
              <div className="text-left">
                <p className="text-zinc-400 truncate">{homeSigla}</p>
                <p className="text-lg font-mono font-bold text-white">{h2h.homeWins}</p>
              </div>
              <div>
                <p className="text-zinc-500">Empates</p>
                <p className="text-lg font-mono font-semibold text-zinc-300">{h2h.draws}</p>
              </div>
              <div className="text-right">
                <p className="text-zinc-400 truncate">{awaySigla}</p>
                <p className="text-lg font-mono font-bold text-white">{h2h.awayWins}</p>
              </div>
            </div>

            <div className="h-2 rounded-full overflow-hidden bg-white/[0.06] flex">
              {homePct > 0 && (
                <div style={{ width: `${homePct}%` }} className="bg-[#707ef9] h-full" />
              )}
              {drawPct > 0 && (
                <div style={{ width: `${drawPct}%` }} className="bg-zinc-600 h-full" />
              )}
              {awayPct > 0 && (
                <div style={{ width: `${awayPct}%` }} className="bg-emerald-400 h-full" />
              )}
            </div>
          </div>

          {/* Recent Meetings */}
          <div className="divide-y divide-white/[0.05] border-t border-white/[0.06] pt-2">
            {h2h.recentMeetings.map((m) => (
              <div
                key={m.matchId}
                className="py-2 flex items-center justify-between gap-3 text-xs tabular-nums"
              >
                <span className="text-zinc-400 truncate">
                  Temp. {m.season} · {m.fase} · {m.fecha}
                </span>
                <span className="font-mono font-semibold text-white shrink-0">
                  {homeSigla} {m.currentHomeScore} - {m.currentAwayScore} {awaySigla}
                </span>
              </div>
            ))}
          </div>

          {h2h.topScorers.length > 0 && (
            <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400">
              <span className="text-zinc-500 font-medium">Goleadores del duelo:</span>
              {h2h.topScorers.map((s) => (
                <span key={`${s.teamSide}-${s.playerName}`} className="text-zinc-300 tabular-nums">
                  {s.playerName} ({s.teamSide === 'home' ? homeSigla : awaySigla}:{' '}
                  <strong className="text-white">{s.value}</strong>)
                </span>
              ))}
            </div>
          )}
        </>
      )}

      {h2h.careerRivalry && (
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-white">
              Rivalidad entre carreras (todas las disciplinas)
            </span>
            <span className="text-[11px] text-zinc-400 tabular-nums">
              {h2h.careerRivalry.totalMatches} cruces · {h2h.careerRivalry.disciplinesCount}{' '}
              {h2h.careerRivalry.disciplinesCount === 1 ? 'disciplina' : 'disciplinas'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
            <div className="rounded-lg bg-black/30 px-2 py-1.5">
              <p className="font-mono text-base font-bold text-white">
                {h2h.careerRivalry.homeCareerWins}
              </p>
              <p className="truncate text-[10px] text-zinc-400">
                {h2h.careerRivalry.homeCareerName}
              </p>
            </div>
            <div className="rounded-lg bg-black/30 px-2 py-1.5">
              <p className="font-mono text-base font-semibold text-zinc-300">
                {h2h.careerRivalry.draws}
              </p>
              <p className="text-[10px] text-zinc-500">Empates</p>
            </div>
            <div className="rounded-lg bg-black/30 px-2 py-1.5">
              <p className="font-mono text-base font-bold text-white">
                {h2h.careerRivalry.awayCareerWins}
              </p>
              <p className="truncate text-[10px] text-zinc-400">
                {h2h.careerRivalry.awayCareerName}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
