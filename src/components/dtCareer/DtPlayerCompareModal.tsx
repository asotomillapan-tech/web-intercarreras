import { useMemo, useState } from 'react';
import { Scale, X } from 'lucide-react';
import type { DtClub, DtPlayer } from '../../domain/dtCareer/types';
import { ensurePlayerAttributes, formatClp } from '../../domain/dtCareer/clubValuation';
import { ModalBackdrop } from '../MotionPrimitives';

interface DtPlayerCompareModalProps {
  players: DtPlayer[];
  clubs: DtClub[];
  initialPlayerAId?: string | null;
  initialPlayerBId?: string | null;
  userClubId?: string;
  onClose: () => void;
}

const AXES: ReadonlyArray<{
  key: 'pace' | 'shooting' | 'passing' | 'dribbling' | 'defending' | 'physical';
  label: string;
}> = [
  { key: 'pace', label: 'RIT' },
  { key: 'shooting', label: 'TIR' },
  { key: 'passing', label: 'PAS' },
  { key: 'dribbling', label: 'REG' },
  { key: 'defending', label: 'DEF' },
  { key: 'physical', label: 'FIS' },
];

export function DtPlayerCompareModal({
  players,
  clubs,
  initialPlayerAId,
  initialPlayerBId,
  userClubId,
  onClose,
}: DtPlayerCompareModalProps) {
  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);

  const sortedOptions = useMemo(
    () =>
      [...players].sort((a, b) => {
        const aUser = a.teamId === userClubId ? 0 : 1;
        const bUser = b.teamId === userClubId ? 0 : 1;
        if (aUser !== bUser) return aUser - bUser;
        return b.ovr - a.ovr || a.name.localeCompare(b.name, 'es');
      }),
    [players, userClubId]
  );

  const [playerAId, setPlayerAId] = useState<string>(
    () => initialPlayerAId || sortedOptions[0]?.id || ''
  );
  const [playerBId, setPlayerBId] = useState<string>(() => {
    if (initialPlayerBId && initialPlayerBId !== initialPlayerAId) return initialPlayerBId;
    const alt = sortedOptions.find((p) => p.id !== (initialPlayerAId || sortedOptions[0]?.id));
    return alt?.id || sortedOptions[0]?.id || '';
  });

  const playerA = players.find((p) => p.id === playerAId) ?? sortedOptions[0];
  const playerB = players.find((p) => p.id === playerBId) ?? sortedOptions[1] ?? sortedOptions[0];

  if (!playerA || !playerB) return null;

  const attrsA = ensurePlayerAttributes(playerA);
  const attrsB = ensurePlayerAttributes(playerB);

  const cx = 110;
  const cy = 96;
  const maxR = 66;
  const angleFor = (idx: number) => (-Math.PI / 2) + (idx * (Math.PI * 2)) / AXES.length;
  const pointFor = (val: number, idx: number) => {
    const r = (Math.max(30, Math.min(99, val)) / 99) * maxR;
    const a = angleFor(idx);
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  };
  const polyA = AXES.map((ax, i) => {
    const pt = pointFor(attrsA[ax.key], i);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');
  const polyB = AXES.map((ax, i) => {
    const pt = pointFor(attrsB[ax.key], i);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');

  const avgA = playerA.stats.pj > 0 ? playerA.stats.ratingSum / playerA.stats.pj : 0;
  const avgB = playerB.stats.pj > 0 ? playerB.stats.ratingSum / playerB.stats.pj : 0;

  const rows: Array<{
    label: string;
    valA: number;
    valB: number;
    textA: string;
    textB: string;
    lowerIsBetter?: boolean;
  }> = [
    { label: 'OVR', valA: playerA.ovr, valB: playerB.ovr, textA: String(playerA.ovr), textB: String(playerB.ovr) },
    { label: 'Potencial', valA: playerA.potential, valB: playerB.potential, textA: String(playerA.potential), textB: String(playerB.potential) },
    { label: 'Edad', valA: playerA.age, valB: playerB.age, textA: `${playerA.age}a`, textB: `${playerB.age}a`, lowerIsBetter: true },
    { label: 'Valor', valA: playerA.marketValue, valB: playerB.marketValue, textA: formatClp(playerA.marketValue), textB: formatClp(playerB.marketValue), lowerIsBetter: true },
    { label: 'Salario', valA: playerA.salary, valB: playerB.salary, textA: formatClp(playerA.salary), textB: formatClp(playerB.salary), lowerIsBetter: true },
    { label: 'Partidos (PJ)', valA: playerA.stats.pj, valB: playerB.stats.pj, textA: String(playerA.stats.pj), textB: String(playerB.stats.pj) },
    { label: 'Goles / Pts', valA: playerA.stats.goalsOrPoints, valB: playerB.stats.goalsOrPoints, textA: String(playerA.stats.goalsOrPoints), textB: String(playerB.stats.goalsOrPoints) },
    { label: 'Asistencias', valA: playerA.stats.assistsOrRebounds, valB: playerB.stats.assistsOrRebounds, textA: String(playerA.stats.assistsOrRebounds), textB: String(playerB.stats.assistsOrRebounds) },
    { label: 'Nota media', valA: avgA, valB: avgB, textA: playerA.stats.pj > 0 ? avgA.toFixed(1) : '—', textB: playerB.stats.pj > 0 ? avgB.toFixed(1) : '—' },
  ];

  const clubLabel = (p: DtPlayer) =>
    p.teamId === 'FREE_AGENT' ? 'Libre' : clubMap.get(p.teamId)?.sigla ?? 'Club';

  return (
    <ModalBackdrop onClose={onClose} className="z-50 p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0c0c10] border border-white/[0.12] p-4 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#a5b0ff]" />
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-white">
                Comparador cara a cara
              </h3>
              <p className="text-[11px] text-zinc-400">
                Contrasta radar de atributos, edad, contrato y rendimiento entre dos jugadores.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Cerrar comparador"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Player Pickers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-[#c8ceff] font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-[#707ef9]" />
              Jugador A
            </span>
            <select
              value={playerA.id}
              onChange={(e) => setPlayerAId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#111117] border border-[#707ef9]/45 text-xs text-white focus:outline-none focus:border-[#707ef9]"
            >
              {sortedOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  [{clubLabel(p)}] {p.position} · {p.name} (OVR {p.ovr})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              Jugador B
            </span>
            <select
              value={playerB.id}
              onChange={(e) => setPlayerBId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#111117] border border-emerald-400/40 text-xs text-white focus:outline-none focus:border-emerald-400"
            >
              {sortedOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  [{clubLabel(p)}] {p.position} · {p.name} (OVR {p.ovr})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Radar Chart + Attribute Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-[230px_1fr] gap-4 items-center rounded-xl bg-[#111117] border border-white/[0.08] p-4">
          <div className="flex flex-col items-center">
            <svg viewBox="0 0 220 192" className="w-full max-w-[220px] h-auto">
              {[0.33, 0.66, 1].map((ring) => (
                <polygon
                  key={ring}
                  fill="none"
                  stroke="rgba(255,255,255,0.09)"
                  strokeWidth="1"
                  points={AXES.map((_, i) => {
                    const a = angleFor(i);
                    const r = maxR * ring;
                    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
                  }).join(' ')}
                />
              ))}
              {AXES.map((ax, i) => {
                const end = pointFor(99, i);
                const lbl = pointFor(115, i);
                return (
                  <g key={ax.key}>
                    <line x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                    <text
                      x={lbl.x}
                      y={lbl.y + 3}
                      textAnchor="middle"
                      fill="#a1a1aa"
                      fontSize="9"
                      fontFamily="monospace"
                      fontWeight="600"
                    >
                      {ax.label}
                    </text>
                  </g>
                );
              })}
              <polygon points={polyA} fill="rgba(112,126,249,0.28)" stroke="#707ef9" strokeWidth="2" />
              <polygon points={polyB} fill="rgba(52,211,153,0.22)" stroke="#34d399" strokeWidth="2" />
            </svg>
            <div className="flex items-center gap-3 text-[10px] text-zinc-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#707ef9]" />
                {playerA.name.split(' ')[0]}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                {playerB.name.split(' ')[0]}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            {AXES.map((ax) => {
              const a = attrsA[ax.key];
              const b = attrsB[ax.key];
              const diff = a - b;
              return (
                <div key={ax.key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className={diff > 0 ? 'text-[#c8ceff] font-bold' : 'text-zinc-300'}>
                      {a}
                    </span>
                    <span className="text-zinc-500 text-[10px]">{ax.label}</span>
                    <span className={diff < 0 ? 'text-emerald-300 font-bold' : 'text-zinc-300'}>
                      {b}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden grid grid-cols-2 gap-0.5">
                    <div className="flex justify-end">
                      <div
                        className="h-full rounded-l-full bg-[#707ef9]"
                        style={{ width: `${Math.min(100, a)}%` }}
                      />
                    </div>
                    <div>
                      <div
                        className="h-full rounded-r-full bg-emerald-400"
                        style={{ width: `${Math.min(100, b)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Head-to-Head Metrics Table */}
        <div className="rounded-xl border border-white/[0.08] overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-[#111117] text-[10px] uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="py-2 px-3 text-left font-semibold text-[#c8ceff]">
                  {playerA.name.split(' ')[0]} ({playerA.position})
                </th>
                <th className="py-2 px-3 text-center font-semibold">Métrica</th>
                <th className="py-2 px-3 text-right font-semibold text-emerald-300">
                  {playerB.name.split(' ')[0]} ({playerB.position})
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] font-mono tabular-nums">
              {rows.map((r) => {
                const aWins = r.lowerIsBetter ? r.valA < r.valB : r.valA > r.valB;
                const bWins = r.lowerIsBetter ? r.valB < r.valA : r.valB > r.valA;
                return (
                  <tr key={r.label} className="hover:bg-white/[0.02]">
                    <td className={`py-2 px-3 text-left ${aWins ? 'text-[#c8ceff] font-bold' : 'text-zinc-300'}`}>
                      {r.textA}
                    </td>
                    <td className="py-2 px-3 text-center font-sans text-[11px] text-zinc-500">
                      {r.label}
                    </td>
                    <td className={`py-2 px-3 text-right ${bWins ? 'text-emerald-300 font-bold' : 'text-zinc-300'}`}>
                      {r.textB}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </ModalBackdrop>
  );
}
