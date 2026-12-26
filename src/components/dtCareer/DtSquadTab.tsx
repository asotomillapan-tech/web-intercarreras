import { useMemo, useState } from 'react';
import { EditableNumberInput } from '../shared/EditableNumberInput';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Dumbbell,
  FileSignature,
  GraduationCap,
  Handshake,
  Hash,
  MessageCircle,
  Minus,
  Plus,
  Scale,
  Send,
  Sparkles,
  Tag,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtPlayer,
  type DtPlayerRole,
  type DtPromiseType,
  type DtTrainingFocus,
} from '../../domain/dtCareer/types';
import {
  ensurePlayerAttributes,
  formatClp,
  getClubAverageOvr,
  getPlayerFormInfo,
  getReigningTotyYear,
  getSportPositions,
} from '../../domain/dtCareer/clubValuation';
import { evaluatePlayerContractOffer } from '../../domain/dtCareer/narrativeEngine';
import { getGraduatingPlayers } from '../../domain/dtCareer/careerExtras';
import {
  getActivePromiseForPlayer,
  getPlayerTalkCooldownRemaining,
  PROMISE_TYPE_META,
  type PlayerTalkTopic,
} from '../../domain/dtCareer/interactionsEngine';
import { isEligibleForCantera, MAX_CANTERA_SIZE } from '../../domain/dtCareer/transfersAndAcademy';
import { EDITORIAL_EASE, ModalBackdrop } from '../MotionPrimitives';
import { ClubStars } from './ClubStars';
import { DtPlayerCompareModal } from './DtPlayerCompareModal';

function TotyCrownIcon({ year }: { year: number }) {
  return (
    <span
      className="inline-flex items-center shrink-0"
      title={`TOTY ${year}`}
      aria-label={`TOTY ${year}`}
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="drop-shadow-[0_0_4px_rgba(251,191,36,0.45)]"
      >
        <path
          d="M3 17.5L2 7L7.5 11.5L12 5L16.5 11.5L22 7L21 17.5H3Z"
          fill="#fbbf24"
          stroke="#fde68a"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="3" y="19" width="18" height="2" rx="1" fill="#f59e0b" />
      </svg>
    </span>
  );
}

interface DtSquadTabProps {
  state: DtCareerState;
  onAssignTraining: (
    playerId: string,
    focus: DtTrainingFocus,
    targetPosition?: string
  ) => void;
  onToggleTransferList: (playerId: string) => void;
  onChangeDorsal: (playerId: string, newDorsal: number) => void;
  onRenewContract: (
    playerId: string,
    payload: {
      salary: number;
      role: DtPlayerRole;
      contractYears: number;
      signingBonus: number;
      playoffsBonus?: number;
      titleBonus?: number;
    }
  ) => void;
  onReleasePlayer: (playerId: string) => void;
  onLoanPlayer?: (playerId: string) => { message: string; error?: string };
  onSendToCantera?: (playerId: string) => { ok: boolean; reason?: string };
  onSignMechon: (
    candidateId: string,
    destination?: 'FIRST_TEAM' | 'CANTERA'
  ) => { error?: string };
  onPlayerTalk?: (
    playerId: string,
    topic: PlayerTalkTopic
  ) => {
    dtText?: string;
    playerReply?: string;
    effectLabel?: string;
    error?: string;
  };
  onCreatePromise?: (
    playerId: string,
    type: DtPromiseType
  ) => { playerReply?: string; error?: string };
}

type SquadViewMode = 'estado' | 'estadisticas' | 'contrato';

type SquadSortKey =
  | 'dorsal'
  | 'position'
  | 'name'
  | 'ovr'
  | 'potential'
  | 'age'
  | 'role'
  | 'morale'
  | 'pj'
  | 'goalsOrPoints'
  | 'assistsOrRebounds'
  | 'extraStat'
  | 'avgRating'
  | 'contractYearsLeft'
  | 'marketValue'
  | 'salary';

const ROLE_ORDER: Record<DtPlayerRole, number> = {
  Estrella: 4,
  Titular: 3,
  Rotación: 2,
  Promesa: 1,
};

export function DtSquadTab({
  state,
  onAssignTraining,
  onToggleTransferList,
  onChangeDorsal,
  onRenewContract,
  onReleasePlayer,
  onLoanPlayer,
  onSendToCantera,
  onSignMechon,
  onPlayerTalk,
  onCreatePromise,
}: DtSquadTabProps) {
  const [viewMode, setViewMode] = useState<SquadViewMode>('estado');
  const [sortKey, setSortKey] = useState<SquadSortKey>('ovr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [comparePlayerAId, setComparePlayerAId] = useState<string | undefined>(undefined);
  const [activeAction, setActiveAction] = useState<
    'menu' | 'talk' | 'promise' | 'training' | 'dorsal' | 'renew'
  >('menu');
  const [promiseResult, setPromiseResult] = useState<{
    playerReply?: string;
    error?: string;
  } | null>(null);
  const [talkResult, setTalkResult] = useState<{
    dtText?: string;
    playerReply?: string;
    effectLabel?: string;
    error?: string;
  } | null>(null);
  const [loanFeedback, setLoanFeedback] = useState<{ text: string; isError?: boolean } | null>(
    null
  );

  // Mechones trial modal state
  const [showMechonesModal, setShowMechonesModal] = useState(false);
  const [mechonFeedback, setMechonFeedback] = useState<string | null>(null);
  const [mechonDestination, setMechonDestination] = useState<'FIRST_TEAM' | 'CANTERA'>('CANTERA');

  // Training form state
  const [trainingFocus, setTrainingFocus] = useState<DtTrainingFocus>('DEFINICION');
  const [targetPos, setTargetPos] = useState<string>('');

  // Dorsal form state
  const [dorsalInput, setDorsalInput] = useState<number>(10);

  // Contract renewal negotiation state
  const [offerSalary, setOfferSalary] = useState<number>(30_000);
  const [offerRole, setOfferRole] = useState<DtPlayerRole>('Titular');
  const [offerYears, setOfferYears] = useState<number>(2);
  const [offerBonus, setOfferBonus] = useState<number>(0);
  const [offerPlayoffsBonus, setOfferPlayoffsBonus] = useState<number>(0);
  const [offerTitleBonus, setOfferTitleBonus] = useState<number>(0);
  const [negRound, setNegRound] = useState(1);
  const [negPatience, setNegPatience] = useState(4);
  const [negLog, setNegLog] = useState<Array<{ from: 'DT' | 'PLAYER'; text: string }>>([]);
  const [negDone, setNegDone] = useState<'none' | 'accepted' | 'rejected'>('none');
  const [negError, setNegError] = useState<string | null>(null);

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);

  const pendingOutgoingByPlayerId = useMemo(() => {
    const map = new Map<string, { toClubName: string; joinsOnDateISO: string }>();
    for (const tr of state.pendingTransfers) {
      if (tr.completed) continue;
      if (tr.fromClubId === state.userClubId) {
        map.set(tr.playerId, {
          toClubName: tr.toClubName,
          joinsOnDateISO: tr.joinsOnDateISO,
        });
      }
      if (tr.swapPlayerId && tr.toClubId === state.userClubId) {
        map.set(tr.swapPlayerId, {
          toClubName: tr.fromClubName,
          joinsOnDateISO: tr.joinsOnDateISO,
        });
      }
    }
    return map;
  }, [state.pendingTransfers, state.userClubId]);

  const handleSort = (key: SquadSortKey, defaultDir: 'asc' | 'desc' = 'desc') => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(defaultDir);
    }
  };

  const squad = useMemo(() => {
    const raw = state.players.filter((p) => p.teamId === state.userClubId);
    const mult = sortDir === 'asc' ? 1 : -1;
    const avgOf = (p: DtPlayer) =>
      p.stats.pj > 0 ? p.stats.ratingSum / p.stats.pj : 0;
    const extraOf = (p: DtPlayer) =>
      meta.sportType === 'futbol7' ? p.stats.cleanSheets : p.stats.blocksOrAces;

    return [...raw].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'dorsal':
          cmp = a.dorsal - b.dorsal;
          break;
        case 'position':
          cmp = a.position.localeCompare(b.position);
          break;
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'ovr':
          cmp = a.ovr - b.ovr;
          break;
        case 'potential':
          cmp = a.potential - b.potential;
          break;
        case 'age':
          cmp = a.age - b.age;
          break;
        case 'role':
          cmp = (ROLE_ORDER[a.role] ?? 0) - (ROLE_ORDER[b.role] ?? 0);
          break;
        case 'morale':
          cmp = a.morale - b.morale;
          break;
        case 'pj':
          cmp = a.stats.pj - b.stats.pj;
          break;
        case 'goalsOrPoints':
          cmp = a.stats.goalsOrPoints - b.stats.goalsOrPoints;
          break;
        case 'assistsOrRebounds':
          cmp = a.stats.assistsOrRebounds - b.stats.assistsOrRebounds;
          break;
        case 'extraStat':
          cmp = extraOf(a) - extraOf(b);
          break;
        case 'avgRating':
          cmp = avgOf(a) - avgOf(b);
          break;
        case 'contractYearsLeft':
          cmp = a.contractYearsLeft - b.contractYearsLeft;
          break;
        case 'marketValue':
          cmp = a.marketValue - b.marketValue;
          break;
        case 'salary':
          cmp = a.salary - b.salary;
          break;
      }
      if (cmp !== 0) return cmp * mult;
      return b.ovr - a.ovr;
    });
  }, [state.players, state.userClubId, sortKey, sortDir, meta.sportType]);

  const avgOvr = getClubAverageOvr(state.players, state.userClubId, meta.startersCount);
  const externalsCount = userClub
    ? squad.filter((p) => p.career !== userClub.carrera).length
    : 0;
  const ufroCount = squad.filter((p) => p.isSeleccionadoUfro).length;
  const loanedOutPlayers = useMemo(
    () =>
      state.players.filter(
        (p) => p.loanOriginClubId === state.userClubId && p.teamId !== state.userClubId
      ),
    [state.players, state.userClubId]
  );
  const clubNameMap = useMemo(
    () => new Map(state.clubs.map((c) => [c.id, c.nombre])),
    [state.clubs]
  );
  const graduatingPlayers = useMemo(
    () => getGraduatingPlayers(state.players, state.userClubId),
    [state.players, state.userClubId]
  );
  const graduatingIdSet = useMemo(
    () => new Set(graduatingPlayers.map((p) => p.id)),
    [graduatingPlayers]
  );
  const activeClauseByPlayerId = useMemo(() => {
    const map = new Map<string, { playoffsBonus: number; titleBonus: number; playoffsPaid: boolean; titlePaid: boolean }>();
    for (const cl of state.performanceClauses ?? []) {
      if (cl.seasonYear >= state.seasonYear) {
        map.set(cl.playerId, cl);
      }
    }
    return map;
  }, [state.performanceClauses, state.seasonYear]);
  const selectedPlayer = squad.find((p) => p.id === selectedPlayerId) ?? null;
  const trial = state.mechonesTrial;

  const positions = getSportPositions(meta.sportType);
  const usedDorsals = new Set(squad.map((p) => p.dorsal));

  const openPlayerModal = (p: DtPlayer) => {
    setSelectedPlayerId(p.id);
    setActiveAction('menu');
    setTalkResult(null);
    setTrainingFocus(p.training.focus === 'NINGUNO' ? 'DEFINICION' : p.training.focus);
    setTargetPos(positions.find((pos) => pos !== p.position) ?? positions[0]);
    setDorsalInput(p.dorsal);
    setOfferSalary(Math.max(20_000, p.salary));
    setOfferRole(p.role);
    setOfferYears(p.age <= 20 ? 3 : p.age >= 24 ? 1 : 2);
    setOfferBonus(0);
    setOfferPlayoffsBonus(0);
    setOfferTitleBonus(0);
    setNegRound(1);
    setNegPatience(4);
    setNegDone('none');
    setNegError(null);
    setNegLog([
      {
        from: 'PLAYER',
        text: `Hola profe. Actualmente tengo rol de ${p.role} con salario ${formatClp(p.salary)} y ${p.contractYearsLeft} año(s) de contrato. Podemos hablar de salario, rol, duración, bono de firma y cláusulas por objetivos.`,
      },
    ]);
  };

  const handleSubmitRenewalOffer = () => {
    if (!selectedPlayer || !userClub || negDone !== 'none') return;
    if (offerBonus > userClub.budget) {
      setNegError('El bono de firma supera el presupuesto actual del club.');
      return;
    }
    setNegError(null);
    const res = evaluatePlayerContractOffer({
      player: selectedPlayer,
      fromClubDivision: userClub.divisionLevel,
      targetClub: userClub,
      offeredSalary: offerSalary,
      offeredRole: offerRole,
      contractYears: offerYears,
      signingBonus: offerBonus,
      playoffsBonus: offerPlayoffsBonus,
      titleBonus: offerTitleBonus,
      round: negRound,
      isRenewal: true,
    });
    const bonusPart = offerBonus > 0 ? ` + bono firma ${formatClp(offerBonus)}` : '';
    const perfPart = [
      offerPlayoffsBonus > 0 ? `bono Playoffs ${formatClp(offerPlayoffsBonus)}` : '',
      offerTitleBonus > 0 ? `bono Título ${formatClp(offerTitleBonus)}` : '',
    ]
      .filter(Boolean)
      .join(' + ');
    const nextLog = [
      ...negLog,
      {
        from: 'DT' as const,
        text: `Te ofrezco renovar por ${offerYears} año(s) con rol de ${offerRole} y salario de ${formatClp(offerSalary)}${bonusPart}${perfPart ? ` (${perfPart})` : ''}.`,
      },
      { from: 'PLAYER' as const, text: res.message },
    ];
    setNegLog(nextLog);
    if (typeof res.patienceLeft === 'number') {
      setNegPatience(res.patienceLeft);
    }
    if (res.accepted) {
      setNegDone('accepted');
      onRenewContract(selectedPlayer.id, {
        salary: offerSalary,
        role: offerRole,
        contractYears: offerYears,
        signingBonus: offerBonus,
        playoffsBonus: offerPlayoffsBonus,
        titleBonus: offerTitleBonus,
      });
    } else if (res.rejectedForever) {
      setNegDone('rejected');
    } else {
      if (res.counterSalary) setOfferSalary(res.counterSalary);
      if (res.desiredRole) setOfferRole(res.desiredRole);
      if (res.desiredYears) setOfferYears(res.desiredYears);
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

  const renderSortTh = (
    key: SquadSortKey,
    label: string,
    opts?: { align?: 'left' | 'right'; defaultDir?: 'asc' | 'desc'; className?: string }
  ) => {
    const isActive = sortKey === key;
    const align = opts?.align ?? 'left';
    return (
      <th className={opts?.className ?? 'py-3.5 px-2 font-medium'}>
        <button
          type="button"
          id={`dt-squad-sort-${key}`}
          onClick={() => handleSort(key, opts?.defaultDir ?? 'desc')}
          className={`inline-flex items-center gap-1 uppercase tracking-[0.06em] transition-colors cursor-pointer ${
            align === 'right' ? 'ml-auto flex-row-reverse' : ''
          } ${isActive ? 'text-[#c8ceff]' : 'text-zinc-500 hover:text-zinc-200'}`}
        >
          <span>{label}</span>
          {isActive ? (
            sortDir === 'asc' ? (
              <ArrowUp className="w-3 h-3 shrink-0" />
            ) : (
              <ArrowDown className="w-3 h-3 shrink-0" />
            )
          ) : (
            <ArrowUpDown className="w-3 h-3 opacity-40 shrink-0" />
          )}
        </button>
      </th>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Bar: Avg OVR + Board/Fan Satisfaction + Mode Switcher */}
      <div className="obsidian-card rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-zinc-500">
              Nivel del Plantel
            </p>
            <div className="flex items-center gap-2.5 mt-1">
              <ClubStars
                strengthOvr={avgOvr}
                allClubs={state.clubs}
                size="md"
                showNumeric
              />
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

        {/* 3 View Mode Buttons + Pruebas de Mechones CTA */}
        <div className="flex flex-wrap items-center gap-2">
          {trial && (
            <motion.button
              type="button"
              id="btn-dt-open-mechones"
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                setMechonFeedback(null);
                setShowMechonesModal(true);
              }}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#707ef9]/20 hover:bg-[#707ef9]/30 border border-[#707ef9]/45 text-xs font-medium text-[#c8ceff] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>
                Pruebas de Mechones ({trial.maxSignings - trial.signedCount} cupos)
              </span>
            </motion.button>
          )}
          <button
            type="button"
            onClick={() => {
              setComparePlayerAId(squad[0]?.id);
              setCompareOpen(true);
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#111117] hover:bg-white/[0.08] border border-white/[0.1] text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Scale className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>Comparar</span>
          </button>
          <div className="inline-flex items-center rounded-full bg-[#111117] border border-white/[0.08] p-1 gap-1">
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
                className={`min-h-[34px] px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === id
                    ? 'bg-white text-[#050507]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Advance University Graduation Warning Banner */}
      {graduatingPlayers.length > 0 && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 text-xs text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-200">
                Aviso anticipado de egreso · {graduatingPlayers.length} jugador(es) egresan al cierre de {state.seasonYear}
              </p>
              <p className="text-[11px] text-amber-200/80 mt-0.5 leading-relaxed">
                {graduatingPlayers
                  .slice(0, 5)
                  .map((p) => `${p.name} (${p.position} · OVR ${p.ovr})`)
                  .join(' · ')}
                {graduatingPlayers.length > 5 ? ` y ${graduatingPlayers.length - 5} más` : ''}.
                Planifica su recambio en Traspasos (pre-contratos $0) o Pruebas de Mechones.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Mobile / Quick Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-[11px] text-zinc-500">
          Haz clic en cualquier encabezado de columna para ordenar ascendente o descendente.
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor="dt-squad-mobile-sort" className="text-[11px] text-zinc-400">
            Ordenar por:
          </label>
          <select
            id="dt-squad-mobile-sort"
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SquadSortKey)}
            className="min-h-[34px] rounded-full bg-[#111117] border border-white/[0.1] px-3 text-xs text-white"
          >
            <option value="ovr" className="bg-[#111117]">OVR</option>
            <option value="potential" className="bg-[#111117]">Potencial</option>
            <option value="age" className="bg-[#111117]">Edad</option>
            <option value="name" className="bg-[#111117]">Nombre</option>
            <option value="dorsal" className="bg-[#111117]">Dorsal (#)</option>
            <option value="position" className="bg-[#111117]">Posición</option>
            <option value="morale" className="bg-[#111117]">Conformidad</option>
            <option value="goalsOrPoints" className="bg-[#111117]">{statLabels.primary}</option>
            <option value="avgRating" className="bg-[#111117]">Val. Media</option>
            <option value="marketValue" className="bg-[#111117]">Valor de mercado</option>
            <option value="salary" className="bg-[#111117]">Salario</option>
          </select>
          <button
            type="button"
            id="btn-dt-squad-sort-dir"
            onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
            className="min-h-[34px] px-3 rounded-full bg-[#111117] border border-white/[0.1] text-xs font-mono text-[#c8ceff] inline-flex items-center gap-1 cursor-pointer"
          >
            {sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
            <span>{sortDir === 'asc' ? 'Asc' : 'Desc'}</span>
          </button>
        </div>
      </div>

      {/* Squad Table */}
      <div className="obsidian-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] bg-[#0a0a0e]">
                {renderSortTh('dorsal', '#', {
                  defaultDir: 'asc',
                  className: 'py-3.5 pl-5 pr-2 font-medium w-14',
                })}
                {renderSortTh('position', 'Pos', {
                  defaultDir: 'asc',
                  className: 'py-3.5 px-2 font-medium w-24',
                })}
                {renderSortTh('name', 'Nombre', {
                  defaultDir: 'asc',
                  className: 'py-3.5 px-2 font-medium',
                })}
                {viewMode === 'estado' && (
                  <>
                    {renderSortTh('ovr', 'OVR', {
                      align: 'right',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('potential', 'Pot.', {
                      align: 'right',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('age', 'Edad', {
                      align: 'right',
                      defaultDir: 'asc',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('role', 'Rol', {
                      className: 'py-3.5 px-2 font-medium',
                    })}
                    {renderSortTh('morale', 'Conformidad', {
                      align: 'right',
                      className: 'py-3.5 pl-2 pr-5 font-medium text-right',
                    })}
                  </>
                )}
                {viewMode === 'estadisticas' && (
                  <>
                    {renderSortTh('pj', 'PJ', {
                      align: 'right',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('goalsOrPoints', statLabels.primary, {
                      align: 'right',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('assistsOrRebounds', statLabels.secondary, {
                      align: 'right',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('extraStat', statLabels.extra, {
                      align: 'right',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('avgRating', 'Val. Media', {
                      align: 'right',
                      className: 'py-3.5 pl-2 pr-5 font-medium text-right',
                    })}
                  </>
                )}
                {viewMode === 'contrato' && (
                  <>
                    {renderSortTh('contractYearsLeft', 'Restante', {
                      align: 'right',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('marketValue', 'Valor', {
                      align: 'right',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('salary', 'Salario', {
                      align: 'right',
                      className: 'py-3.5 px-2 font-medium text-right',
                    })}
                    {renderSortTh('morale', 'Conformidad', {
                      align: 'right',
                      className: 'py-3.5 pl-2 pr-5 font-medium text-right',
                    })}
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
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-white">{p.name}</span>
                        {(() => {
                          const totyYear = getReigningTotyYear(p, state.seasonYear, state.awardsHistory);
                          return totyYear !== null ? <TotyCrownIcon year={totyYear} /> : null;
                        })()}
                        {p.isSeleccionadoUfro && (
                          <span className="text-[10px] font-mono text-sky-300">UFRO</span>
                        )}
                        {p.injuredDaysRemaining > 0 && (
                          <span className="text-[10px] font-mono text-rose-400">
                            LES {p.injuredDaysRemaining}d
                          </span>
                        )}
                        {graduatingIdSet.has(p.id) && (
                          <span className="text-[9px] font-mono uppercase tracking-[0.06em] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300">
                            EGRESA {state.seasonYear}
                          </span>
                        )}
                        {pendingOutgoingByPlayerId.has(p.id) ? (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300">
                            PARTE {pendingOutgoingByPlayerId.get(p.id)!.joinsOnDateISO}
                          </span>
                        ) : (
                          p.transferListed && (
                            <span className="text-[10px] font-mono text-amber-300">VENTA</span>
                          )
                        )}
                      </div>
                      {p.training.focus !== 'NINGUNO' && (
                        <p className="text-[10px] text-emerald-400 mt-0.5">
                          Entrenando: {p.training.focus.replace('_', ' ')} ({p.training.weeksRemaining} sem.)
                        </p>
                      )}
                      {(() => {
                        const activePr = getActivePromiseForPlayer(state, p.id);
                        if (!activePr) return null;
                        const tgt =
                          activePr.targetStarts > 0
                            ? activePr.targetStarts
                            : activePr.targetAppearances;
                        const done =
                          activePr.targetStarts > 0
                            ? activePr.deliveredStarts
                            : activePr.deliveredAppearances;
                        return (
                          <p className="text-[10px] text-amber-300 mt-0.5 font-mono">
                            Promesa: {activePr.label} ({done}/{tgt})
                          </p>
                        );
                      })()}
                    </td>

                    {viewMode === 'estado' && (() => {
                      const form = getPlayerFormInfo(p);
                      return (
                      <>
                        <td className="py-3.5 px-2 text-right font-mono font-semibold text-white tabular-nums">
                          <span className="inline-flex items-center justify-end gap-1">
                            {p.ovr}
                            {form.state === 'EN_RACHA' && (
                              <ArrowUp
                                className="w-3 h-3 text-emerald-400"
                                aria-label="En racha (+2 OVR)"
                              />
                            )}
                            {form.state === 'BAJO' && (
                              <ArrowDown
                                className="w-3 h-3 text-rose-400"
                                aria-label="Bajo nivel (-2 OVR)"
                              />
                            )}
                          </span>
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-[#a5b0ff] tabular-nums">
                          {p.potential}
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-zinc-400 tabular-nums">
                          {p.age}
                        </td>
                        <td className="py-3.5 px-2 text-zinc-300">{p.role}</td>
                      </>
                      );
                    })()}
                    {viewMode === 'estado' && (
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
                          <div>{formatClp(p.salary)}</div>
                          {activeClauseByPlayerId.has(p.id) && (() => {
                            const cl = activeClauseByPlayerId.get(p.id)!;
                            return (
                              <div className="text-[9px] text-[#a5b0ff]">
                                {cl.playoffsBonus > 0 ? `PO +${cl.playoffsBonus / 1000}k` : ''}
                                {cl.playoffsBonus > 0 && cl.titleBonus > 0 ? ' · ' : ''}
                                {cl.titleBonus > 0 ? `Tít +${cl.titleBonus / 1000}k` : ''}
                              </div>
                            );
                          })()}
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
          Haz clic sobre cualquier jugador para revisar sus 6 atributos, asignar entrenamiento, enviar a préstamo, renovar contrato o cambiar dorsal.
        </div>
      </div>

      {loanFeedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-2 ${
            loanFeedback.isError
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
          }`}
        >
          <span>{loanFeedback.text}</span>
          <button
            type="button"
            onClick={() => setLoanFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loanedOutPlayers.length > 0 && (
        <div className="rounded-2xl bg-[#0c0c10] border border-[#707ef9]/30 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#c8ceff] flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5" />
              <span>Jugadores cedidos a préstamo (vuelven la próxima temporada con +2 a +4 OVR)</span>
            </p>
            <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
              {loanedOutPlayers.length} cedido(s)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {loanedOutPlayers.map((lp) => (
              <div
                key={lp.id}
                className="rounded-xl bg-[#111117] border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="text-white font-medium truncate">
                    {lp.position} · {lp.name}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">
                    En {clubNameMap.get(lp.teamId) ?? 'Club UFRO'} · {lp.age} años
                  </p>
                </div>
                <span className="font-mono font-semibold text-[#c8ceff] shrink-0 tabular-nums">
                  OVR {lp.ovr}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pruebas de Mechones Modal */}
      <AnimatePresence>
        {showMechonesModal && trial && (
          <ModalBackdrop onClose={() => setShowMechonesModal(false)} className="z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
              className="w-full max-w-2xl rounded-2xl bg-[#0c0c10] border border-white/[0.12] overflow-hidden shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-white/[0.08] bg-[#111117] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#a5b0ff]" />
                  <div>
                    <h3 className="text-sm font-medium text-white">
                      Pruebas de Mechones · Temporada {trial.seasonYear}
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Estudiantes de 1° año de {userClub?.carrera} · Traspaso $0 · Cupos usados:{' '}
                      <span className="font-mono text-[#c8ceff] tabular-nums">
                        {trial.signedCount}/{trial.maxSignings}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Cerrar"
                  onClick={() => setShowMechonesModal(false)}
                  className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
                {mechonFeedback && (
                  <div className="rounded-xl bg-[#707ef9]/15 border border-[#707ef9]/40 px-4 py-2.5 text-xs text-[#c8ceff]">
                    {mechonFeedback}
                  </div>
                )}

                <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <p className="text-[11px] font-medium text-white">Destino al incorporar</p>
                    <p className="text-[10px] text-zinc-500">
                      Cantera {(state.youthAcademy ?? []).length}/{MAX_CANTERA_SIZE} · Elige si entran directo al primer equipo o se foguean en juveniles.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setMechonDestination('CANTERA')}
                      disabled={(state.youthAcademy ?? []).length >= MAX_CANTERA_SIZE}
                      className={`min-h-[32px] px-3 rounded-lg text-[11px] font-medium border cursor-pointer disabled:opacity-40 ${
                        mechonDestination === 'CANTERA'
                          ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                          : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                      }`}
                    >
                      {userClub && (userClub.divisionLevel === 1 || userClub.divisionLevel === 2)
                        ? 'Cantera / Filial B'
                        : 'Cantera'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMechonDestination('FIRST_TEAM')}
                      className={`min-h-[32px] px-3 rounded-lg text-[11px] font-medium border cursor-pointer ${
                        mechonDestination === 'FIRST_TEAM'
                          ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                          : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                      }`}
                    >
                      Plantel Principal
                    </button>
                  </div>
                </div>

                {trial.candidates.map((cand) => {
                  const p = cand.player;
                  const canSign = !cand.signed && trial.signedCount < trial.maxSignings;
                  return (
                    <div
                      key={cand.id}
                      className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono text-[#c8ceff]">
                            {p.position}
                          </span>
                          <span className="text-sm font-medium text-white">{p.name}</span>
                          <span className="text-[11px] font-mono text-zinc-400">
                            {p.age} años
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{cand.scoutNote}</p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right font-mono tabular-nums">
                          <p className="text-xs font-semibold text-white">OVR {p.ovr}</p>
                          <p className="text-[11px] text-emerald-400">
                            Pot. {cand.potentialHint}
                          </p>
                        </div>

                        {cand.signed ? (
                          <span className="min-h-[36px] px-3.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-medium inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>Fichado</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            id={`btn-dt-sign-mechon-${cand.id}`}
                            disabled={!canSign}
                            onClick={() => {
                              const res = onSignMechon(cand.id, mechonDestination);
                              setMechonFeedback(
                                res.error
                                  ? res.error
                                  : mechonDestination === 'CANTERA'
                                    ? `¡${p.name} fue inscrito en tu Cantera sin costo de traspaso!`
                                    : `¡${p.name} se incorporó a tu plantel principal sin costo de traspaso!`
                              );
                            }}
                            className="min-h-[36px] px-4 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-[#050507] text-xs font-medium cursor-pointer"
                          >
                            {mechonDestination === 'CANTERA' ? 'A Cantera ($0)' : 'Incorporar ($0)'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </ModalBackdrop>
        )}
      </AnimatePresence>

      {/* Player Action Modal */}
      <AnimatePresence>
        {selectedPlayer && (
          <ModalBackdrop onClose={() => setSelectedPlayerId(null)} className="z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
              className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-[#0c0c10] border border-white/[0.12] overflow-hidden shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-white/[0.08] bg-[#111117] flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono text-[#a5b0ff] tabular-nums">
                    #{selectedPlayer.dorsal} · {selectedPlayer.position} · OVR {selectedPlayer.ovr} · POT {selectedPlayer.potential}
                  </p>
                  <h3 className="text-base font-medium text-white">{selectedPlayer.name}</h3>
                  <p className="text-xs text-zinc-400">
                    {selectedPlayer.career} · {selectedPlayer.age} años
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setComparePlayerAId(selectedPlayer.id);
                      setCompareOpen(true);
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg bg-[#707ef9]/15 hover:bg-[#707ef9]/25 border border-[#707ef9]/35 text-[11px] font-medium text-[#c8ceff] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Scale className="w-3 h-3" />
                    <span>Comparar</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Cerrar"
                    onClick={() => setSelectedPlayerId(null)}
                    className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto">
                {/* 6-Attribute Breakdown & Current Form / Fitness */}
                {(() => {
                  const attrs = ensurePlayerAttributes(selectedPlayer);
                  const form = getPlayerFormInfo(selectedPlayer);
                  const attrItems = [
                    { code: 'RIT', label: 'Ritmo', val: attrs.pace },
                    { code: 'TIR', label: 'Tiro', val: attrs.shooting },
                    { code: 'PAS', label: 'Pase', val: attrs.passing },
                    { code: 'REG', label: 'Regate', val: attrs.dribbling },
                    { code: 'DEF', label: 'Defensa', val: attrs.defending },
                    { code: 'FIS', label: 'Físico', val: attrs.physical },
                  ];
                  return (
                    <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-medium ${
                            form.state === 'EN_RACHA'
                              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                              : form.state === 'BAJO'
                                ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                                : 'bg-white/[0.05] border-white/[0.1] text-zinc-300'
                          }`}
                        >
                          {form.label}
                        </span>
                        <span className="font-mono text-zinc-400 tabular-nums">
                          Energía: <strong className="text-white">{selectedPlayer.fitness}%</strong> · Moral:{' '}
                          <strong className="text-white">{selectedPlayer.morale}%</strong>
                        </span>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {attrItems.map((it) => (
                          <div
                            key={it.code}
                            className="rounded-lg bg-[#08080c] border border-white/[0.06] px-2 py-1.5 text-center"
                          >
                            <p className="text-[9px] font-mono text-zinc-500">{it.code}</p>
                            <p
                              className={`text-sm font-mono font-bold tabular-nums ${
                                it.val >= 78
                                  ? 'text-emerald-400'
                                  : it.val >= 66
                                    ? 'text-[#c8ceff]'
                                    : 'text-zinc-300'
                              }`}
                            >
                              {it.val}
                            </p>
                            <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden mt-1">
                              <div
                                className="h-full bg-[#707ef9]"
                                style={{ width: `${Math.min(100, it.val)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Season-by-season Evolution Chart & Career Table */}
                {(() => {
                  const currentClub = state.clubs.find((c) => c.id === selectedPlayer.teamId);
                  const currentAvg =
                    selectedPlayer.stats.pj > 0
                      ? Number((selectedPlayer.stats.ratingSum / selectedPlayer.stats.pj).toFixed(1))
                      : 0;
                  const currentTotyYear = getReigningTotyYear(
                    selectedPlayer,
                    state.seasonYear,
                    state.awardsHistory
                  );
                  const pastRows = (selectedPlayer.seasonHistory ?? []).filter(
                    (h) => h.seasonYear !== state.seasonYear
                  );
                  const livePoint: {
                    seasonYear: number;
                    clubId: string;
                    clubName: string;
                    clubSigla: string;
                    ovr: number;
                    potential: number;
                    pj: number;
                    goalsOrPoints: number;
                    assistsOrRebounds: number;
                    avgRating: number;
                    wonLeague?: boolean;
                    wonCup?: boolean;
                    toty?: boolean;
                    isCurrent: boolean;
                  } = {
                    seasonYear: state.seasonYear,
                    clubId: selectedPlayer.teamId,
                    clubName: currentClub?.nombre ?? 'Tu club',
                    clubSigla: currentClub?.sigla ?? 'CLB',
                    ovr: selectedPlayer.ovr,
                    potential: selectedPlayer.potential,
                    pj: selectedPlayer.stats.pj,
                    goalsOrPoints: selectedPlayer.stats.goalsOrPoints,
                    assistsOrRebounds: selectedPlayer.stats.assistsOrRebounds,
                    avgRating: currentAvg,
                    toty: currentTotyYear !== null,
                    isCurrent: true,
                  };
                  const timeline = [
                    ...pastRows.map((r) => ({ ...r, isCurrent: false })),
                    livePoint,
                  ].sort((a, b) => a.seasonYear - b.seasonYear);

                  const ovrVals = timeline.flatMap((t) => [t.ovr, t.potential]);
                  const minY = Math.max(40, Math.min(...ovrVals) - 4);
                  const maxY = Math.min(99, Math.max(...ovrVals) + 4);
                  const spanY = Math.max(6, maxY - minY);
                  const chartW = 320;
                  const chartH = 74;
                  const padX = 22;
                  const padY = 12;
                  const xAt = (idx: number) =>
                    timeline.length === 1
                      ? chartW / 2
                      : padX + (idx / (timeline.length - 1)) * (chartW - padX * 2);
                  const yAt = (val: number) =>
                    padY + ((maxY - val) / spanY) * (chartH - padY * 2);
                  const ovrPolyline = timeline
                    .map((t, i) => `${xAt(i).toFixed(1)},${yAt(t.ovr).toFixed(1)}`)
                    .join(' ');
                  const potPolyline = timeline
                    .map((t, i) => `${xAt(i).toFixed(1)},${yAt(t.potential).toFixed(1)}`)
                    .join(' ');
                  const totalGoals = timeline.reduce((s, t) => s + t.goalsOrPoints, 0);
                  const totalAssists = timeline.reduce((s, t) => s + t.assistsOrRebounds, 0);
                  const totalPj = timeline.reduce((s, t) => s + t.pj, 0);
                  const deltaOvr =
                    timeline.length > 1
                      ? timeline[timeline.length - 1].ovr - timeline[0].ovr
                      : 0;

                  return (
                    <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-white">
                          <TrendingUp className="w-3.5 h-3.5 text-[#a5b0ff]" />
                          Evolución e historial
                        </span>
                        <span className="font-mono text-zinc-400 tabular-nums">
                          {totalPj} PJ · {totalGoals} G · {totalAssists} A
                          {timeline.length > 1 && (
                            <span
                              className={`ml-1.5 font-semibold ${
                                deltaOvr > 0
                                  ? 'text-emerald-400'
                                  : deltaOvr < 0
                                    ? 'text-rose-400'
                                    : 'text-zinc-400'
                              }`}
                            >
                              ({deltaOvr > 0 ? `+${deltaOvr}` : deltaOvr} OVR)
                            </span>
                          )}
                        </span>
                      </div>

                      <svg
                        viewBox={`0 0 ${chartW} ${chartH}`}
                        className="w-full h-[78px] rounded-lg bg-[#08080c] border border-white/[0.06]"
                      >
                        {/* Horizontal grid lines */}
                        <line x1={padX} y1={padY} x2={chartW - padX} y2={padY} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                        <line x1={padX} y1={chartH / 2} x2={chartW - padX} y2={chartH / 2} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                        <line x1={padX} y1={chartH - padY} x2={chartW - padX} y2={chartH - padY} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                        {timeline.length > 1 && (
                          <>
                            <polyline
                              fill="none"
                              stroke="rgba(200,206,255,0.35)"
                              strokeWidth="1.25"
                              strokeDasharray="3 3"
                              points={potPolyline}
                            />
                            <polyline
                              fill="none"
                              stroke="#707ef9"
                              strokeWidth="2.2"
                              points={ovrPolyline}
                            />
                          </>
                        )}
                        {timeline.map((t, i) => (
                          <g key={t.seasonYear}>
                            <circle cx={xAt(i)} cy={yAt(t.potential)} r="2.2" fill="#c8ceff" fillOpacity="0.45" />
                            <circle cx={xAt(i)} cy={yAt(t.ovr)} r="3.6" fill="#707ef9" stroke="#ffffff" strokeWidth="1" />
                            <text
                              x={xAt(i)}
                              y={Math.max(9, yAt(t.ovr) - 6)}
                              textAnchor="middle"
                              fill="#e4e7ff"
                              fontSize="8.5"
                              fontFamily="monospace"
                              fontWeight="600"
                            >
                              {t.ovr}
                            </text>
                            <text
                              x={xAt(i)}
                              y={chartH - 2}
                              textAnchor="middle"
                              fill="#71717a"
                              fontSize="7.5"
                              fontFamily="monospace"
                            >
                              {t.seasonYear}
                            </text>
                          </g>
                        ))}
                      </svg>

                      <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                        <table className="w-full text-[10px] font-mono tabular-nums text-left">
                          <thead className="bg-[#08080c] text-zinc-500 uppercase">
                            <tr>
                              <th className="py-1 px-2">Año</th>
                              <th className="py-1 px-2">Club</th>
                              <th className="py-1 px-2 text-center">OVR</th>
                              <th className="py-1 px-2 text-center">PJ</th>
                              <th className="py-1 px-2 text-center">G</th>
                              <th className="py-1 px-2 text-center">A</th>
                              <th className="py-1 px-2 text-center">Nota</th>
                              <th className="py-1 px-2 text-right">Hitos</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05] text-zinc-300">
                            {timeline.map((row) => (
                              <tr
                                key={row.seasonYear}
                                className={row.isCurrent ? 'bg-[#707ef9]/[0.08]' : ''}
                              >
                                <td className="py-1 px-2 text-white">
                                  {row.seasonYear}
                                  {row.isCurrent ? '*' : ''}
                                </td>
                                <td className="py-1 px-2 truncate max-w-[78px]">{row.clubSigla}</td>
                                <td className="py-1 px-2 text-center text-[#c8ceff] font-semibold">
                                  {row.ovr}
                                </td>
                                <td className="py-1 px-2 text-center">{row.pj}</td>
                                <td className="py-1 px-2 text-center">{row.goalsOrPoints}</td>
                                <td className="py-1 px-2 text-center">{row.assistsOrRebounds}</td>
                                <td className="py-1 px-2 text-center">
                                  {row.pj > 0 ? row.avgRating.toFixed(1) : '—'}
                                </td>
                                <td className="py-1 px-2 text-right">
                                  <span className="inline-flex items-center justify-end gap-1">
                                    {row.wonLeague && (
                                      <span title="Campeón de Liga" className="text-amber-300 inline-flex items-center">
                                        <Trophy className="w-3 h-3" />
                                      </span>
                                    )}
                                    {row.wonCup && (
                                      <span title="Campeón de Copa" className="text-sky-300 font-sans text-[9px] font-semibold">
                                        C
                                      </span>
                                    )}
                                    {row.toty && <TotyCrownIcon year={row.seasonYear} />}
                                    {!row.wonLeague && !row.wonCup && !row.toty && (
                                      <span className="text-zinc-600">—</span>
                                    )}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {timeline.length === 1 && (
                        <p className="text-[10px] text-zinc-500">
                          * Temporada en curso. Cada cierre de año quedará guardado aquí para seguir su curva.
                        </p>
                      )}
                    </div>
                  );
                })()}

                {activeAction === 'menu' && (
                  <div className="grid grid-cols-1 gap-2.5">
                    {onPlayerTalk && (
                      <button
                        type="button"
                        id="btn-dt-open-player-talk"
                        onClick={() => {
                          setTalkResult(null);
                          setActiveAction('talk');
                        }}
                        className="min-h-[46px] rounded-xl bg-[#707ef9]/15 hover:bg-[#707ef9]/25 border border-[#707ef9]/40 px-4 py-3 text-left flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 text-sm text-white">
                          <MessageCircle className="w-4 h-4 text-[#c8ceff]" />
                          <span>Charla 1 a 1 en privado</span>
                        </span>
                        <span className="text-xs font-mono text-[#c8ceff] tabular-nums">
                          {getPlayerTalkCooldownRemaining(state, selectedPlayer.id) > 0
                            ? `En ${getPlayerTalkCooldownRemaining(state, selectedPlayer.id)}d`
                            : 'Disponible'}
                        </span>
                      </button>
                    )}

                    {onCreatePromise && (
                      <button
                        type="button"
                        id="btn-dt-open-player-promise"
                        onClick={() => {
                          setPromiseResult(null);
                          setActiveAction('promise');
                        }}
                        className="min-h-[46px] rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/35 px-4 py-3 text-left flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 text-sm text-white">
                          <Handshake className="w-4 h-4 text-amber-300" />
                          <span>Promesa de minutos / titularidad</span>
                        </span>
                        <span className="text-xs font-mono text-amber-200 tabular-nums">
                          {(() => {
                            const ap = getActivePromiseForPlayer(state, selectedPlayer.id);
                            if (!ap) return 'Acordar';
                            const tgt =
                              ap.targetStarts > 0 ? ap.targetStarts : ap.targetAppearances;
                            const done =
                              ap.targetStarts > 0
                                ? ap.deliveredStarts
                                : ap.deliveredAppearances;
                            return `Activa (${done}/${tgt})`;
                          })()}
                        </span>
                      </button>
                    )}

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

                    {pendingOutgoingByPlayerId.has(selectedPlayer.id) ? (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-4 py-3 text-xs text-amber-200 leading-relaxed">
                        Traspaso acordado hacia{' '}
                        <span className="font-semibold text-white">
                          {pendingOutgoingByPlayerId.get(selectedPlayer.id)!.toClubName}
                        </span>
                        . Seguirá disponible en tu plantel hasta la apertura de la ventana (
                        <span className="font-mono">
                          {pendingOutgoingByPlayerId.get(selectedPlayer.id)!.joinsOnDateISO}
                        </span>
                        ).
                      </div>
                    ) : (
                      <>
                        {onSendToCantera && (() => {
                          const eligible = isEligibleForCantera(selectedPlayer);
                          const academyFull = (state.youthAcademy ?? []).length >= MAX_CANTERA_SIZE;
                          const minSquadBlocked = squad.length <= meta.startersCount;
                          const disabled = !eligible || academyFull || minSquadBlocked;
                          return (
                            <button
                              type="button"
                              id="btn-dt-send-to-cantera"
                              disabled={disabled}
                              onClick={() => {
                                const res = onSendToCantera(selectedPlayer.id);
                                setLoanFeedback({
                                  text:
                                    res.reason ??
                                    `${selectedPlayer.name} fue enviado a ${userClub && (userClub.divisionLevel === 1 || userClub.divisionLevel === 2) ? 'la Cantera / Filial B' : 'la Cantera'}.`,
                                  isError: !res.ok,
                                });
                                setSelectedPlayerId(null);
                              }}
                              className="min-h-[46px] rounded-xl bg-[#111117] hover:bg-white/[0.06] disabled:opacity-45 disabled:cursor-not-allowed border border-emerald-400/30 px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span className="flex items-center gap-2.5 text-sm text-white">
                                <GraduationCap className="w-4 h-4 text-emerald-400" />
                                <span>
                                  Enviar a{' '}
                                  {userClub && (userClub.divisionLevel === 1 || userClub.divisionLevel === 2)
                                    ? 'Cantera / Filial B'
                                    : 'la Cantera'}
                                </span>
                              </span>
                              <span className="text-[11px] font-mono text-zinc-400">
                                {!eligible
                                  ? 'Solo sub-21 o Promesa'
                                  : academyFull
                                    ? `Llena (${MAX_CANTERA_SIZE}/${MAX_CANTERA_SIZE})`
                                    : minSquadBlocked
                                      ? `Mín. ${meta.startersCount}`
                                      : `${(state.youthAcademy ?? []).length}/${MAX_CANTERA_SIZE}`}
                              </span>
                            </button>
                          );
                        })()}

                        {onLoanPlayer && squad.length > meta.startersCount + 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = onLoanPlayer(selectedPlayer.id);
                              setLoanFeedback({
                                text: res.error ?? res.message,
                                isError: Boolean(res.error),
                              });
                              setSelectedPlayerId(null);
                            }}
                            className="min-h-[46px] rounded-xl bg-[#111117] hover:bg-white/[0.06] border border-[#707ef9]/35 px-4 py-3 text-left flex items-center justify-between cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 text-sm text-white">
                              <Send className="w-4 h-4 text-[#a5b0ff]" />
                              <span>Enviar a préstamo (1 temporada)</span>
                            </span>
                            <span className="text-[11px] font-mono text-emerald-400">
                              +2 a +4 OVR
                            </span>
                          </button>
                        )}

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
                            className="min-h-[42px] rounded-full border border-rose-500/25 hover:border-rose-400 text-rose-300 text-xs font-medium px-4 py-2.5 mt-1 cursor-pointer"
                          >
                            Liberar jugador (pasa a Agentes Libres)
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}

                {activeAction === 'promise' && onCreatePromise && (() => {
                  const activePr = getActivePromiseForPlayer(state, selectedPlayer.id);
                  return (
                    <div className="space-y-4">
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Compromete minutos reales con {selectedPlayer.name}. Cumplir la palabra sube su moral, tu reputación y potencia su crecimiento; romperla genera conflicto en el camarín.
                      </p>

                      {promiseResult ? (
                        <div className="space-y-3">
                          {promiseResult.error ? (
                            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
                              {promiseResult.error}
                            </div>
                          ) : (
                            <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 px-4 py-3 text-xs text-emerald-100 leading-relaxed">
                              "{promiseResult.playerReply}"
                            </div>
                          )}
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => setActiveAction('menu')}
                              className="min-h-[40px] px-5 rounded-full bg-white text-[#050507] text-xs font-medium cursor-pointer"
                            >
                              Volver al perfil
                            </button>
                          </div>
                        </div>
                      ) : activePr ? (
                        <div className="space-y-3">
                          <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-4 space-y-1.5 text-xs">
                            <p className="font-semibold text-amber-200">
                              Promesa vigente: {activePr.label}
                            </p>
                            <p className="text-zinc-300 font-mono">
                              Avance:{' '}
                              {activePr.targetStarts > 0
                                ? `${activePr.deliveredStarts}/${activePr.targetStarts} titularidades`
                                : `${activePr.deliveredAppearances}/${activePr.targetAppearances} partidos`}{' '}
                              · Fecha límite: {activePr.deadlineISO}
                            </p>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => setActiveAction('menu')}
                              className="min-h-[40px] px-5 rounded-full bg-white text-[#050507] text-xs font-medium cursor-pointer"
                            >
                              Volver
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {(
                            ['NEXT_MATCH_START', 'STARTER_STREAK', 'KEY_MINUTES'] as DtPromiseType[]
                          ).map((pType) => {
                            const pm = PROMISE_TYPE_META[pType];
                            return (
                              <button
                                key={pType}
                                type="button"
                                onClick={() => {
                                  const res = onCreatePromise(selectedPlayer.id, pType);
                                  setPromiseResult(res);
                                }}
                                className="w-full rounded-xl bg-[#111117] hover:bg-amber-500/15 border border-white/[0.1] hover:border-amber-400/45 p-3.5 text-left transition-colors cursor-pointer"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-medium text-white">{pm.label}</p>
                                  <span className="text-[10px] font-mono text-amber-300">
                                    +7 Moral inicial
                                  </span>
                                </div>
                                <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                                  {pm.desc}
                                </p>
                              </button>
                            );
                          })}
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={() => setActiveAction('menu')}
                              className="min-h-[38px] px-4 rounded-full bg-[#111117] border border-white/[0.1] text-xs text-zinc-300 cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {activeAction === 'talk' && onPlayerTalk && (
                  <div className="space-y-4">
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Conversa directamente con {selectedPlayer.name} sobre su rendimiento, estado anímico o rol en el plantel.
                    </p>

                    {talkResult ? (
                      <div className="space-y-3">
                        {talkResult.error ? (
                          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
                            {talkResult.error}
                          </div>
                        ) : (
                          <>
                            <div className="space-y-2 rounded-xl bg-[#08080c] border border-white/[0.06] p-3.5">
                              {talkResult.dtText && (
                                <div className="flex justify-end">
                                  <div className="max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs bg-[#707ef9] text-white leading-relaxed">
                                    {talkResult.dtText}
                                  </div>
                                </div>
                              )}
                              {talkResult.playerReply && (
                                <div className="flex justify-start">
                                  <div className="max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs bg-[#14141c] border border-white/[0.08] text-zinc-200 leading-relaxed">
                                    {talkResult.playerReply}
                                  </div>
                                </div>
                              )}
                            </div>
                            {talkResult.effectLabel && (
                              <p className="text-xs font-mono text-emerald-300">
                                Impacto: {talkResult.effectLabel}
                              </p>
                            )}
                          </>
                        )}
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => setActiveAction('menu')}
                            className="min-h-[40px] px-5 rounded-full bg-white text-[#050507] text-xs font-medium cursor-pointer"
                          >
                            Volver al perfil
                          </button>
                        </div>
                      </div>
                    ) : getPlayerTalkCooldownRemaining(state, selectedPlayer.id) > 0 ? (
                      <div className="space-y-3">
                        <div className="rounded-xl bg-[#111117] border border-white/[0.08] px-4 py-3 text-xs text-zinc-300">
                          Ya conversaste en privado con {selectedPlayer.name} recientemente. Podrás volver a hablar en{' '}
                          <span className="font-mono text-[#c8ceff]">
                            {getPlayerTalkCooldownRemaining(state, selectedPlayer.id)} día(s)
                          </span>
                          .
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => setActiveAction('menu')}
                            className="min-h-[40px] px-4 rounded-full border border-white/[0.1] text-xs text-zinc-300 cursor-pointer"
                          >
                            Volver
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(
                            [
                              ['praise', 'Elogiar rendimiento', 'Sube moral, ideal en racha'],
                              ['support', 'Dar respaldo y confianza', 'Alivia inquietud o lesión'],
                              ['demand', 'Exigir más intensidad', 'Desafío (riesgo si está bajo)'],
                              ['motivate', 'Motivar para el partido', 'Enchufa para la próxima fecha'],
                            ] as Array<[PlayerTalkTopic, string, string]>
                          ).map(([topic, label, hint]) => (
                            <button
                              key={topic}
                              type="button"
                              onClick={() => {
                                const res = onPlayerTalk(selectedPlayer.id, topic);
                                setTalkResult(res);
                              }}
                              className="min-h-[54px] rounded-xl bg-[#111117] hover:bg-white/[0.06] border border-white/[0.1] hover:border-[#707ef9] px-3.5 py-2.5 text-left cursor-pointer"
                            >
                              <p className="text-xs font-medium text-white">{label}</p>
                              <p className="text-[10px] text-zinc-400 mt-0.5">{hint}</p>
                            </button>
                          ))}
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => setActiveAction('menu')}
                            className="min-h-[40px] px-4 rounded-full border border-white/[0.1] text-xs text-zinc-300 cursor-pointer"
                          >
                            Volver
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeAction === 'training' && (
                  <div className="space-y-4">
                    <p className="text-xs text-zinc-400">
                      Elige el foco de entrenamiento. Al completar las semanas, mejoran visiblemente sus atributos específicos y su OVR.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(
                        [
                          ['DEFINICION', 'Definición / Tiro (4 sem.)', '+3 TIR · +1 REG · +1 OVR'],
                          ['PASE_VISION', 'Pase y Visión (4 sem.)', '+3 PAS · +1 REG · +1 OVR'],
                          ['DEFENSA', 'Marca y Defensa (4 sem.)', '+3 DEF · +1 FIS · +1 OVR'],
                          ['FISICO', 'Resistencia Física (3 sem.)', '+3 FIS · +2 RIT · +1 OVR'],
                          ['CAMBIO_POSICION', 'Cambio de Posición (6 sem.)', 'Nueva posición natural'],
                        ] as Array<[DtTrainingFocus, string, string]>
                      ).map(([key, label, boostHint]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setTrainingFocus(key)}
                          className={`min-h-[48px] rounded-xl px-3.5 py-2 text-xs font-medium border text-left cursor-pointer ${
                            trainingFocus === key
                              ? 'bg-[#707ef9]/20 border-[#707ef9] text-white'
                              : 'bg-[#111117] border-white/[0.08] text-zinc-300'
                          }`}
                        >
                          <p>{label}</p>
                          <p className="text-[10px] font-mono text-emerald-400 mt-0.5">{boostHint}</p>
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
                        className="min-h-[40px] px-4 rounded-full border border-white/[0.1] text-xs text-zinc-300 cursor-pointer"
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
                        className="min-h-[40px] px-5 rounded-full bg-white text-[#050507] text-xs font-medium cursor-pointer"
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
                    <EditableNumberInput
                      min={1}
                      max={99}
                      ariaLabel="Dorsal del jugador"
                      value={dorsalInput}
                      onCommit={(raw) => {
                        const n = Number(raw);
                        if (raw.trim() && Number.isFinite(n)) setDorsalInput(Math.max(1, Math.min(99, Math.round(n))));
                      }}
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
                        className="min-h-[40px] px-4 rounded-full border border-white/[0.1] text-xs text-zinc-300 cursor-pointer"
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
                        className="min-h-[40px] px-5 rounded-full bg-white disabled:opacity-40 text-[#050507] text-xs font-medium cursor-pointer"
                      >
                        Guardar dorsal
                      </button>
                    </div>
                  </div>
                )}

                {activeAction === 'renew' && (
                  <div className="space-y-3.5 max-h-[70vh] overflow-y-auto pr-1">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400">
                      <span>Negociación de contrato</span>
                      <div className="flex items-center gap-1.5">
                        <span>Paciencia</span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4].map((slot) => (
                            <span
                              key={slot}
                              className={`w-2.5 h-1.5 rounded-full ${
                                slot <= negPatience
                                  ? negPatience >= 3
                                    ? 'bg-emerald-400'
                                    : negPatience === 2
                                      ? 'bg-amber-400'
                                      : 'bg-rose-400'
                                  : 'bg-white/[0.1]'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="max-h-40 overflow-y-auto space-y-2 rounded-xl bg-[#08080c] border border-white/[0.06] p-3">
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

                    {negError && (
                      <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                        {negError}
                      </p>
                    )}

                    {negDone === 'none' ? (
                      <div className="space-y-3">
                        <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-[11px] text-zinc-400">Salario semestral</p>
                              <p className="text-sm font-mono font-semibold text-emerald-400 tabular-nums">
                                {formatClp(offerSalary)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <EditableNumberInput
                                min={15_000}
                                ariaLabel="Salario ofrecido"
                                value={offerSalary}
                                onCommit={(raw) => {
                                  const v = Number(raw);
                                  if (raw.trim() && Number.isFinite(v)) setOfferSalary(Math.max(15_000, Math.round(v)));
                                }}
                                className="w-28 min-h-[36px] rounded-lg bg-[#08080c] border border-white/[0.12] px-2.5 text-xs font-mono text-white tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => setOfferSalary((s) => Math.max(15_000, s - 5_000))}
                                className="w-9 h-9 rounded-full bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setOfferSalary((s) => s + 5_000)}
                                className="w-9 h-9 rounded-full bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[-5_000, 5_000, 10_000, 20_000].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => setOfferSalary((s) => Math.max(15_000, s + d))}
                                className="min-h-[28px] px-2.5 rounded-lg bg-[#08080c] border border-white/[0.08] text-[11px] font-mono text-zinc-300 cursor-pointer"
                              >
                                {d > 0 ? `+${d / 1000}k` : `${d / 1000}k`}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(['Estrella', 'Titular', 'Rotación', 'Promesa'] as DtPlayerRole[]).map(
                            (r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setOfferRole(r)}
                                className={`min-h-[36px] rounded-full text-xs border cursor-pointer ${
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

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-2.5 space-y-1.5">
                            <p className="text-[10px] font-mono uppercase text-zinc-400">
                              Años de contrato
                            </p>
                            <div className="grid grid-cols-4 gap-1">
                              {[1, 2, 3, 4].map((yr) => (
                                <button
                                  key={yr}
                                  type="button"
                                  onClick={() => setOfferYears(yr)}
                                  className={`min-h-[32px] rounded-lg text-xs font-mono border cursor-pointer ${
                                    offerYears === yr
                                      ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                                      : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                                  }`}
                                >
                                  {yr}a
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-2.5 space-y-1.5">
                            <p className="text-[10px] font-mono uppercase text-zinc-400">
                              Bono de firma
                            </p>
                            <div className="grid grid-cols-4 gap-1">
                              {[0, 10_000, 20_000, 35_000].map((b) => (
                                <button
                                  key={b}
                                  type="button"
                                  onClick={() => setOfferBonus(b)}
                                  className={`min-h-[32px] rounded-lg text-[11px] font-mono border cursor-pointer ${
                                    offerBonus === b
                                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                                      : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                                  }`}
                                >
                                  {b === 0 ? '$0' : `${b / 1000}k`}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-2.5 space-y-2">
                          <p className="text-[10px] font-mono uppercase text-[#a5b0ff]">
                            Cláusulas por rendimiento (reducen salario exigido)
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <p className="text-[10px] text-zinc-400">Bono Playoffs</p>
                              <div className="grid grid-cols-3 gap-1">
                                {[0, 15_000, 30_000].map((b) => (
                                  <button
                                    key={b}
                                    type="button"
                                    onClick={() => setOfferPlayoffsBonus(b)}
                                    className={`min-h-[30px] rounded-lg text-[11px] font-mono border cursor-pointer ${
                                      offerPlayoffsBonus === b
                                        ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                                        : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                                    }`}
                                  >
                                    {b === 0 ? '$0' : `+${b / 1000}k`}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <p className="text-[10px] text-zinc-400">Bono Título</p>
                              <div className="grid grid-cols-3 gap-1">
                                {[0, 25_000, 50_000].map((b) => (
                                  <button
                                    key={b}
                                    type="button"
                                    onClick={() => setOfferTitleBonus(b)}
                                    className={`min-h-[30px] rounded-lg text-[11px] font-mono border cursor-pointer ${
                                      offerTitleBonus === b
                                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                                        : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                                    }`}
                                  >
                                    {b === 0 ? '$0' : `+${b / 1000}k`}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setActiveAction('menu')}
                            className="min-h-[40px] px-4 rounded-full border border-white/[0.1] text-xs text-zinc-300 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={handleSubmitRenewalOffer}
                            className="min-h-[40px] px-5 rounded-full bg-white text-[#050507] text-xs font-medium cursor-pointer"
                          >
                            Enviar propuesta
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setSelectedPlayerId(null)}
                          className="min-h-[40px] px-5 rounded-full bg-white text-[#050507] text-xs font-medium cursor-pointer"
                        >
                          Cerrar
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </ModalBackdrop>
        )}
      </AnimatePresence>

      {compareOpen && (
        <DtPlayerCompareModal
          players={state.players}
          clubs={state.clubs}
          userClubId={state.userClubId}
          initialPlayerAId={comparePlayerAId}
          onClose={() => setCompareOpen(false)}
        />
      )}
    </div>
  );
}
