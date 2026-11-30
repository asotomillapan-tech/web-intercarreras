import { Trophy, GitBranch, TableProperties } from 'lucide-react';
import type {
  LeyendasBracketMatchNode,
  LeyendasGroupTableSnapshot,
  LeyendasPlayoffBracketSnapshot,
} from '../../domain/leyendasBracket';
import { TeamCrest } from '../TeamCrest';

interface LeyendasSeasonBoardProps {
  groupTable?: LeyendasGroupTableSnapshot | null;
  playoffBracket?: LeyendasPlayoffBracketSnapshot | null;
}

function BracketNodeCard({
  node,
  highlightGold = false,
}: {
  node: LeyendasBracketMatchNode;
  highlightGold?: boolean;
}) {
  const homeWon = node.winnerSide === 'home';
  const awayWon = node.winnerSide === 'away';

  return (
    <div
      className={`rounded-xl border p-2.5 text-xs transition-colors ${
        highlightGold
          ? 'bg-amber-500/[0.08] border-amber-400/40'
          : node.involvesPlayer
          ? 'bg-emerald-500/[0.08] border-emerald-400/40'
          : 'bg-zinc-900/70 border-zinc-800'
      }`}
    >
      <div className="space-y-1.5">
        <div
          className={`flex items-center justify-between gap-2 ${
            homeWon ? 'text-white font-semibold' : 'text-zinc-400'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <TeamCrest
              escudo={node.homeEscudo}
              sigla={node.homeSigla}
              nombre={node.homeName}
              size="xs"
            />
            <span className="truncate">{node.homeName}</span>
          </div>
          <span
            className={`font-mono tabular-nums px-1.5 py-0.5 rounded text-[11px] ${
              homeWon ? 'bg-white/10 text-white' : 'text-zinc-500'
            }`}
          >
            {node.homeScore}
          </span>
        </div>

        <div className="h-px bg-zinc-800/80" />

        <div
          className={`flex items-center justify-between gap-2 ${
            awayWon ? 'text-white font-semibold' : 'text-zinc-400'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <TeamCrest
              escudo={node.awayEscudo}
              sigla={node.awaySigla}
              nombre={node.awayName}
              size="xs"
            />
            <span className="truncate">{node.awayName}</span>
          </div>
          <span
            className={`font-mono tabular-nums px-1.5 py-0.5 rounded text-[11px] ${
              awayWon ? 'bg-white/10 text-white' : 'text-zinc-500'
            }`}
          >
            {node.awayScore}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Renders either the Semester 1 Group Standings Table (with Playoffs & Descenso zones)
 * or the Semester 2 8-team Playoff Knockout Bracket (Cuartos -> Semis -> Final).
 */
export function LeyendasSeasonBoard({
  groupTable,
  playoffBracket,
}: LeyendasSeasonBoardProps) {
  if (groupTable) {
    return (
      <div
        data-testid="leyendas-group-table"
        className="rounded-2xl bg-zinc-950/90 border border-zinc-800 p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TableProperties className="w-4 h-4 text-emerald-400" />
            <h4 className="text-sm font-semibold text-white">
              Tabla de Posiciones · {groupTable.groupName} ({groupTable.division})
            </h4>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Playoffs S2
            </span>
            {groupTable.rows.some((r) => r.zone === 'DESCENSO') && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-400" />
                Zona descenso
              </span>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                <th className="py-2 pr-2 w-8">#</th>
                <th className="py-2 pr-3">Equipo</th>
                <th className="py-2 px-1.5 text-center">PJ</th>
                <th className="py-2 px-1.5 text-center">PG</th>
                <th className="py-2 px-1.5 text-center">PE</th>
                <th className="py-2 px-1.5 text-center">PP</th>
                <th className="py-2 px-1.5 text-center">DG</th>
                <th className="py-2 pl-2 text-right">PTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {groupTable.rows.map((row) => (
                <tr
                  key={row.teamId}
                  className={
                    row.isPlayerTeam
                      ? 'bg-emerald-500/12 text-white font-semibold'
                      : 'text-zinc-300'
                  }
                >
                  <td className="py-2 pr-2 font-mono tabular-nums">
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded text-[11px] ${
                        row.zone === 'PLAYOFFS'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : row.zone === 'DESCENSO'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : 'text-zinc-400'
                      }`}
                    >
                      {row.pos}
                    </span>
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamCrest
                        escudo={row.escudo}
                        sigla={row.sigla}
                        nombre={row.teamName}
                        size="xs"
                      />
                      <span className="truncate max-w-[180px] sm:max-w-[240px]">
                        {row.teamName}
                      </span>
                      {row.isPlayerTeam && (
                        <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 shrink-0">
                          (Tú)
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-1.5 text-center font-mono tabular-nums text-zinc-400">
                    {row.pj}
                  </td>
                  <td className="py-2 px-1.5 text-center font-mono tabular-nums">
                    {row.pg}
                  </td>
                  <td className="py-2 px-1.5 text-center font-mono tabular-nums text-zinc-400">
                    {row.pe}
                  </td>
                  <td className="py-2 px-1.5 text-center font-mono tabular-nums text-zinc-400">
                    {row.pp}
                  </td>
                  <td className="py-2 px-1.5 text-center font-mono tabular-nums text-zinc-400">
                    {row.dg > 0 ? `+${row.dg}` : row.dg}
                  </td>
                  <td className="py-2 pl-2 text-right font-mono font-bold tabular-nums text-white">
                    {row.pts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (playoffBracket) {
    return (
      <div
        data-testid="leyendas-playoff-bracket"
        className="rounded-2xl bg-zinc-950/90 border border-zinc-800 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-amber-400" />
            <h4 className="text-sm font-semibold text-white">
              Cuadro de Playoffs {playoffBracket.year} · {playoffBracket.division}
            </h4>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-amber-300 font-medium">
            <Trophy className="w-3.5 h-3.5" />
            Campeón: {playoffBracket.championName}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
          {/* Cuartos de Final */}
          <div className="space-y-2.5">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-500">
              Cuartos de Final
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {playoffBracket.quarterfinals.map((match) => (
                <BracketNodeCard key={match.id} node={match} />
              ))}
            </div>
          </div>

          {/* Semifinales */}
          <div className="space-y-2.5">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-500">
              Semifinales
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              {playoffBracket.semifinals.map((match) => (
                <BracketNodeCard key={match.id} node={match} />
              ))}
            </div>
          </div>

          {/* Gran Final */}
          <div className="space-y-2.5">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-amber-400">
              Gran Final UFRO
            </p>
            <BracketNodeCard node={playoffBracket.finalMatch} highlightGold />
          </div>
        </div>
      </div>
    );
  }

  return null;
}
