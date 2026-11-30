import { useMemo, useState } from 'react';
import {
  Dumbbell,
  FileSignature,
  Hash,
  Minus,
  Plus,
  Tag,
  X,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtPlayer,
  type DtPlayerRole,
  type DtTrainingFocus,
} from '../../domain/dtCareer/types';
import {
  formatClp,
  getClubAverageOvr,
  getSportPositions,
} from '../../domain/dtCareer/clubValuation';
import { evaluatePlayerContractOffer } from '../../domain/dtCareer/narrativeEngine';

interface DtSquadTabProps {
  state: DtCareerState;
  onAssignTraining: (playerId: string, focus: DtTrainingFocus, targetPosition?: string) => void;
  onToggleTransferList: (playerId: string) => void;
  onChangeDorsal: (playerId: string, newDorsal: number) => void;
  onRenewContract: (playerId: string, salary: number, role: DtPlayerRole) => void;
  onReleasePlayer: (playerId: string) => void;
}

type SquadViewMode = 'estado' | 'estadisticas' | 'contrato';

export function DtSquadTab({
  state,
  onAssignTraining,
  onToggleTransferList,
  onChangeDorsal,
  onRenewContract,
  onReleasePlayer,
}: DtSquadTabProps) {
  const [viewMode, setViewMode] = useState<SquadViewMode>('estado');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<
    'menu' | 'training' | 'dorsal' | 'renew'
  >('menu');

  // Training form state
  const [trainingFocus, setTrainingFocus] = useState<DtTrainingFocus>('DEFINICION');
  const [targetPos, setTargetPos] = useState<string>('');

  // Dorsal form state
  const [dorsalInput, setDorsalInput] = useState<number>(10);

  // Contract renewal negotiation state
  const [offerSalary, setOfferSalary] = useState<number>(30_000);
  const [offerRole, setOfferRole] = useState<DtPlayerRole>('Titular');
  const [negRound, setNegRound] = useState(1);
  const [negLog, setNegLog] = useState<Array<{ from: 'DT' | 'PLAYER'; text: string }>>([]);
  const [negDone, setNegDone] = useState<'none' | 'accepted' | 'rejected'>('none');

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const squad = useMemo(
    () =>
      state.players
        .filter((p) => p.teamId === state.userClubId)
        .sort((a, b) => b.ovr - a.ovr),
    [state.players, state.userClubId]
  );

  const avgOvr = getClubAverageOvr(state.players, state.userClubId);
  const externalsCount = userClub
    ? squad.filter((p) => p.career !== userClub.carrera).length
    : 0;
  const ufroCount = squad.filter((p) => p.isSeleccionadoUfro).length;
  const selectedPlayer = squad.find((p) => p.id === selectedPlayerId) ?? null;

  const positions = getSportPositions(meta.sportType);
  const usedDorsals = new Set(squad.map((p) => p.dorsal));

  const openPlayerModal = (p: DtPlayer) => {
    setSelectedPlayerId(p.id);
    setActiveAction('menu');
    setTrainingFocus(p.training.focus === 'NINGUNO' ? 'DEFINICION' : p.training.focus);
    setTargetPos(positions.find((pos) => pos !== p.position) ?? positions[0]);
    setDorsalInput(p.dorsal);
    setOfferSalary(Math.max(20_000, p.salary));
    setOfferRole(p.role);
    setNegRound(1);
    setNegDone('none');
    setNegLog([
      {
        from: 'PLAYER',
        text: `Hola profe. Actualmente tengo rol de ${p.role} con salario ${formatClp(p.salary)} y ${p.contractYearsLeft} año(s) de contrato. ¿Qué me propones?`,
      },
    ]);
  };

  const handleSubmitRenewalOffer = () => {
    if (!selectedPlayer || !userClub || negDone !== 'none') return;
    const res = evaluatePlayerContractOffer({
      player: selectedPlayer,
      fromClubDivision: userClub.divisionLevel,
      targetClub: userClub,
      offeredSalary: offerSalary,
      offeredRole: offerRole,
      round: negRound,
      isRenewal: true,
    });
    const nextLog = [
      ...negLog,
      {
        from: 'DT' as const,
        text: `Te ofrezco renovar con rol de ${offerRole} y salario de ${formatClp(offerSalary)}.`,
      },
      { from: 'PLAYER' as const, text: res.message },
    ];
    setNegLog(nextLog);
    if (res.accepted) {
      setNegDone('accepted');
      onRenewContract(selectedPlayer.id, offerSalary, offerRole);
    } else if (res.rejectedForever) {
      setNegDone('rejected');
    } else {
      if (res.counterSalary) setOfferSalary(res.counterSalary);
      if (res.desiredRole) setOfferRole(res.desiredRole);
      setNegRound((r) => r + 1);
    }
  };

  const statLabels =
    meta.sportType === 'futbol7'
      ? { primary: 'Goles', secondary: 'Asist.', extra: 'V. Inv.' }
      : meta.sportType === 'voleibol'
        ? { primary: 'Puntos', secondary: 'Bloq.', extra: 'Aces' }
        : { primary: 'Puntos', secondary: 'Rebotes', extra: 'Tapones' };

  const moraleLabel = (m: number) =>
    m >= 78 ? 'Muy conforme' : m >= 58 ? 'Conforme' : m >= 40 ? 'Inquieto' : 'Descontento';

  return (
    <div className="space-y-5">
      {/* Header Bar: Avg OVR + Board/Fan Satisfaction + Mode Switcher */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.1em] text-zinc-500">
              Media del Plantel
            </p>
            <div className="flex items-baseline gap-2.5 mt-0.5">
              <span className="text-3xl font-mono font-semibold text-white tabular-nums">
                {avgOvr}
              </span>
              <span className="text-xs text-[#a5b0ff] font-medium">OVR PROMEDIO</span>
            </div>
          </div>

          <div className="h-10 w-px bg-white/[0.08] hidden sm:block" />

          <div className="space-y-1 text-xs">
            <p className="text-zinc-300">
              Directiva:{' '}
              <span className="font-mono text-white tabular-nums">
                {userClub?.boardSatisfaction ?? 70}%
              </span>{' '}
              · Hinchada:{' '}
              <span className="font-mono text-white tabular-nums">
                {userClub?.fanSatisfaction ?? 70}%
              </span>
            </p>
            <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
              Cupo {squad.length}/{meta.maxSquadSize} · Externos {externalsCount}/{meta.maxExternals} · Sel. UFRO {ufroCount}/{meta.maxUfroSelected}
            </p>
          </div>
        </div>

        {/* 3 View Mode Buttons: Estado | Estadísticas | Contrato */}
        <div className="flex items-center gap-2">
          {(
            [
              ['estado', 'Estado'],
              ['estadisticas', 'Estadísticas'],
              ['contrato', 'Contrato'],
            ] as Array<[SquadViewMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                viewMode === id
                  ? 'bg-white text-[#050507] border-white'
                  : 'bg-[#111117] text-zinc-300 border-white/[0.08] hover:border-white/25'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Squad Table */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-[0.06em] text-zinc-500">
                <th className="py-3.5 pl-5 pr-2 font-medium w-12">#</th>
                <th className="py-3.5 px-2 font-medium w-20">Pos</th>
                <th className="py-3.5 px-2 font-medium">Nombre</th>
                {viewMode === 'estado' && (
                  <>
                    <th className="py-3.5 px-2 font-medium text-right">OVR</th>
                    <th className="py-3.5 px-2 font-medium text-right">Edad</th>
                    <th className="py-3.5 px-2 font-medium">Rol</th>
                    <th className="py-3.5 pl-2 pr-5 font-medium text-right">Conformidad</th>
                  </>
                )}
                {viewMode === 'estadisticas' && (
                  <>
                    <th className="py-3.5 px-2 font-medium text-right">PJ</th>
                    <th className="py-3.5 px-2 font-medium text-right">{statLabels.primary}</th>
                    <th className="py-3.5 px-2 font-medium text-right">{statLabels.secondary}</th>
                    <th className="py-3.5 px-2 font-medium text-right">{statLabels.extra}</th>
                    <th className="py-3.5 pl-2 pr-5 font-medium text-right">Val. Media</th>
                  </>
                )}
                {viewMode === 'contrato' && (
                  <>
                    <th className="py-3.5 px-2 font-medium text-right">Restante</th>
                    <th className="py-3.5 px-2 font-medium text-right">Valor</th>
                    <th className="py-3.5 px-2 font-medium text-right">Salario</th>
                    <th className="py-3.5 pl-2 pr-5 font-medium text-right">Conformidad</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {squad.map((p) => {
                const avgRating =
                  p.stats.pj > 0 ? (p.stats.ratingSum / p.stats.pj).toFixed(1) : '—';
                return (
                  <tr
                    key={p.id}
                    onClick={() => openPlayerModal(p)}
                    className="hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 pl-5 pr-2 font-mono text-zinc-400 tabular-nums">
                      {p.dorsal}
                    </td>
                    <td className="py-3.5 px-2 font-mono text-[#c8ceff]">{p.position}</td>
                    <td className="py-3.5 px-2">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-white">{p.name}</span>
                        {p.isSeleccionadoUfro && (
                          <span className="text-[10px] font-mono text-sky-300">UFRO</span>
                        )}
                        {p.injuredDaysRemaining > 0 && (
                          <span className="text-[10px] font-mono text-rose-400">
                            LES {p.injuredDaysRemaining}d
                          </span>
                        )}
                        {p.transferListed && (
                          <span className="text-[10px] font-mono text-amber-300">VENTA</span>
                        )}
                      </div>
                      {p.training.focus !== 'NINGUNO' && (
                        <p className="text-[10px] text-emerald-400 mt-0.5">
                          Entrenando: {p.training.focus.replace('_', ' ')} ({p.training.weeksRemaining} sem.)
                        </p>
                      )}
                    </td>

                    {viewMode === 'estado' && (
                      <>
                        <td className="py-3.5 px-2 text-right font-mono font-semibold text-white tabular-nums">
                          {p.ovr}
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-zinc-400 tabular-nums">
                          {p.age}
                        </td>
                        <td className="py-3.5 px-2 text-zinc-300">{p.role}</td>
                        <td
                          className={`py-3.5 pl-2 pr-5 text-right font-medium ${
                            p.morale >= 65
                              ? 'text-emerald-400'
                              : p.morale >= 45
                                ? 'text-amber-300'
                                : 'text-rose-400'
                          }`}
                        >
                          {moraleLabel(p.morale)}
                        </td>
                      </>
                    )}

                    {viewMode === 'estadisticas' && (
                      <>
                        <td className="py-3.5 px-2 text-right font-mono text-zinc-300 tabular-nums">
                          {p.stats.pj}
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-white tabular-nums">
                          {p.stats.goalsOrPoints}
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-zinc-300 tabular-nums">
                          {p.stats.assistsOrRebounds}
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-zinc-400 tabular-nums">
                          {meta.sportType === 'futbol7'
                            ? p.stats.cleanSheets
                            : p.stats.blocksOrAces}
                        </td>
                        <td className="py-3.5 pl-2 pr-5 text-right font-mono font-semibold text-[#c8ceff] tabular-nums">
                          {avgRating}
                        </td>
                      </>
                    )}

                    {viewMode === 'contrato' && (
                      <>
                        <td className="py-3.5 px-2 text-right font-mono text-zinc-300 tabular-nums">
                          {p.contractYearsLeft} año(s)
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-white tabular-nums">
                          {formatClp(p.marketValue)}
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-emerald-400 tabular-nums">
                          {formatClp(p.salary)}
                        </td>
                        <td
                          className={`py-3.5 pl-2 pr-5 text-right font-medium ${
                            p.morale >= 65
                              ? 'text-emerald-400'
                              : p.morale >= 45
                                ? 'text-amber-300'
                                : 'text-rose-400'
                          }`}
                        >
                          {moraleLabel(p.morale)}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-white/[0.08] text-[11px] text-zinc-500">
          Haz clic sobre cualquier jugador para asignar entrenamiento, renovar contrato, cambiar dorsal o poner en venta.
        </div>
      </div>

      {/* Player Action Modal */}
      {selectedPlayer && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0c0c10] border border-white/[0.12] overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08] bg-[#111117] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono text-[#a5b0ff]">
                  #{selectedPlayer.dorsal} · {selectedPlayer.position} · OVR {selectedPlayer.ovr}
                </p>
                <h3 className="text-base font-medium text-white">{selectedPlayer.name}</h3>
                <p className="text-xs text-zinc-400">
                  {selectedPlayer.career} · {selectedPlayer.age} años
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlayerId(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {activeAction === 'menu' && (
                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveAction('training')}
                    className="min-h-[46px] rounded-xl bg-[#111117] hover:bg-white/[0.06] border border-white/[0.1] px-4 py-3 text-left flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 text-sm text-white">
                      <Dumbbell className="w-4 h-4 text-[#a5b0ff]" />
                      <span>Asignar entrenamiento especial</span>
                    </span>
                    <span className="text-xs text-zinc-500">
                      {selectedPlayer.training.focus === 'NINGUNO'
                        ? 'Sin plan'
                        : `${selectedPlayer.training.weeksRemaining} sem.`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveAction('renew')}
                    className="min-h-[46px] rounded-xl bg-[#111117] hover:bg-white/[0.06] border border-white/[0.1] px-4 py-3 text-left flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 text-sm text-white">
                      <FileSignature className="w-4 h-4 text-emerald-400" />
                      <span>Renovar / Renegociar contrato</span>
                    </span>
                    <span className="text-xs font-mono text-zinc-400 tabular-nums">
                      {formatClp(selectedPlayer.salary)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveAction('dorsal')}
                    className="min-h-[46px] rounded-xl bg-[#111117] hover:bg-white/[0.06] border border-white/[0.1] px-4 py-3 text-left flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 text-sm text-white">
                      <Hash className="w-4 h-4 text-sky-400" />
                      <span>Cambiar número de camiseta</span>
                    </span>
                    <span className="text-xs font-mono text-zinc-400">
                      #{selectedPlayer.dorsal}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onToggleTransferList(selectedPlayer.id);
                      setSelectedPlayerId(null);
                    }}
                    className="min-h-[46px] rounded-xl bg-[#111117] hover:bg-white/[0.06] border border-white/[0.1] px-4 py-3 text-left flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 text-sm text-white">
                      <Tag className="w-4 h-4 text-amber-400" />
                      <span>
                        {selectedPlayer.transferListed
                          ? 'Quitar de la lista de transferibles'
                          : 'Poner en venta (transferible)'}
                      </span>
                    </span>
                  </button>

                  {squad.length > meta.startersCount + 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        onReleasePlayer(selectedPlayer.id);
                        setSelectedPlayerId(null);
                      }}
                      className="min-h-[42px] rounded-xl border border-rose-500/25 hover:border-rose-400 text-rose-300 text-xs font-medium px-4 py-2.5 mt-1 cursor-pointer"
                    >
                      Liberar jugador (pasa a Agentes Libres)
                    </button>
                  )}
                </div>
              )}

              {activeAction === 'training' && (
                <div className="space-y-4">
                  <p className="text-xs text-zinc-400">
                    Elige el foco de entrenamiento. Al completar las semanas, el jugador ganará +1 OVR o cambiará de posición.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        ['DEFINICION', 'Definición / Tiro (4 sem.)'],
                        ['PASE_VISION', 'Pase y Visión (4 sem.)'],
                        ['DEFENSA', 'Marca y Defensa (4 sem.)'],
                        ['FISICO', 'Resistencia Física (3 sem.)'],
                        ['CAMBIO_POSICION', 'Cambio de Posición (6 sem.)'],
                      ] as Array<[DtTrainingFocus, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTrainingFocus(key)}
                        className={`min-h-[42px] rounded-xl px-3.5 py-2 text-xs font-medium border text-left cursor-pointer ${
                          trainingFocus === key
                            ? 'bg-[#707ef9]/20 border-[#707ef9] text-white'
                            : 'bg-[#111117] border-white/[0.08] text-zinc-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {trainingFocus === 'CAMBIO_POSICION' && (
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1.5">
                        Nueva posición objetivo
                      </label>
                      <select
                        value={targetPos}
                        onChange={(e) => setTargetPos(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl bg-[#111117] border border-white/[0.1] px-3 text-sm text-white"
                      >
                        {positions.map((pos) => (
                          <option key={pos} value={pos} className="bg-[#111117]">
                            {pos}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveAction('menu')}
                      className="min-h-[40px] px-4 rounded-xl border border-white/[0.1] text-xs text-zinc-300 cursor-pointer"
                    >
                      Volver
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAssignTraining(
                          selectedPlayer.id,
                          trainingFocus,
                          trainingFocus === 'CAMBIO_POSICION' ? targetPos : undefined
                        );
                        setSelectedPlayerId(null);
                      }}
                      className="min-h-[40px] px-5 rounded-xl bg-white text-[#050507] text-xs font-medium cursor-pointer"
                    >
                      Asignar plan
                    </button>
                  </div>
                </div>
              )}

              {activeAction === 'dorsal' && (
                <div className="space-y-4">
                  <p className="text-xs text-zinc-400">
                    Elige un número disponible (1 al 99) que no pertenezca a otro compañero.
                  </p>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={dorsalInput}
                    onChange={(e) => setDorsalInput(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl bg-[#111117] border border-white/[0.1] px-4 text-sm font-mono text-white"
                  />
                  {dorsalInput !== selectedPlayer.dorsal && usedDorsals.has(dorsalInput) && (
                    <p className="text-xs text-rose-400">
                      El dorsal #{dorsalInput} ya está asignado a otro jugador del plantel.
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveAction('menu')}
                      className="min-h-[40px] px-4 rounded-xl border border-white/[0.1] text-xs text-zinc-300 cursor-pointer"
                    >
                      Volver
                    </button>
                    <button
                      type="button"
                      disabled={
                        dorsalInput < 1 ||
                        dorsalInput > 99 ||
                        (dorsalInput !== selectedPlayer.dorsal && usedDorsals.has(dorsalInput))
                      }
                      onClick={() => {
                        onChangeDorsal(selectedPlayer.id, dorsalInput);
                        setSelectedPlayerId(null);
                      }}
                      className="min-h-[40px] px-5 rounded-xl bg-white disabled:opacity-40 text-[#050507] text-xs font-medium cursor-pointer"
                    >
                      Guardar dorsal
                    </button>
                  </div>
                </div>
              )}

              {activeAction === 'renew' && (
                <div className="space-y-4">
                  <div className="max-h-48 overflow-y-auto space-y-2 rounded-xl bg-[#08080c] border border-white/[0.06] p-3">
                    {negLog.map((entry, idx) => (
                      <div
                        key={idx}
                        className={`flex ${entry.from === 'DT' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                            entry.from === 'DT'
                              ? 'bg-[#707ef9] text-white'
                              : 'bg-[#14141c] text-zinc-200 border border-white/[0.08]'
                          }`}
                        >
                          {entry.text}
                        </div>
                      </div>
                    ))}
                  </div>

                  {negDone === 'none' ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between rounded-xl bg-[#111117] border border-white/[0.08] px-3.5 py-2.5">
                        <div>
                          <p className="text-[11px] text-zinc-400">Salario ofrecido</p>
                          <p className="text-sm font-mono font-semibold text-emerald-400 tabular-nums">
                            {formatClp(offerSalary)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setOfferSalary((s) => Math.max(15_000, s - 5_000))}
                            className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setOfferSalary((s) => s + 5_000)}
                            className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(['Estrella', 'Titular', 'Rotación', 'Promesa'] as DtPlayerRole[]).map(
                          (r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setOfferRole(r)}
                              className={`min-h-[38px] rounded-lg text-xs border cursor-pointer ${
                                offerRole === r
                                  ? 'bg-[#707ef9]/20 border-[#707ef9] text-white'
                                  : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                              }`}
                            >
                              {r}
                            </button>
                          )
                        )}
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveAction('menu')}
                          className="min-h-[40px] px-4 rounded-xl border border-white/[0.1] text-xs text-zinc-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleSubmitRenewalOffer}
                          className="min-h-[40px] px-5 rounded-xl bg-white text-[#050507] text-xs font-medium cursor-pointer"
                        >
                          Enviar oferta
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerId(null)}
                        className="min-h-[40px] px-5 rounded-xl bg-white text-[#050507] text-xs font-medium cursor-pointer"
                      >
                        Cerrar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
