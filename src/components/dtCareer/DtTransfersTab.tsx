import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Handshake,
  Minus,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtPlayer,
  type DtPlayerRole,
} from '../../domain/dtCareer/types';
import {
  formatClp,
  getSportPositions,
  validateSquadAddition,
} from '../../domain/dtCareer/clubValuation';
import {
  evaluateClubTransferOffer,
  evaluatePlayerContractOffer,
} from '../../domain/dtCareer/narrativeEngine';
import { isInTransferWindow } from '../../domain/dtCareer/seasonEngine';

interface DtTransfersTabProps {
  state: DtCareerState;
  onCompleteTransfer: (payload: {
    playerId: string;
    fee: number;
    salary: number;
    role: DtPlayerRole;
    contractYears?: number;
    signingBonus?: number;
    releaseClause?: number;
    sellOnPct?: number;
    swapPlayerId?: string;
    playoffsBonus?: number;
    titleBonus?: number;
    isPreContract?: boolean;
  }) => { error?: string; immediate: boolean };
  onOpenMechones?: () => void;
}

type TransferSortKey = 'ovr' | 'potential' | 'marketValue' | 'salary' | 'age' | 'name';

export function DtTransfersTab({
  state,
  onCompleteTransfer,
  onOpenMechones,
}: DtTransfersTabProps) {
  const [expandSuggestions, setExpandSuggestions] = useState(false);
  const [expandSearch, setExpandSearch] = useState(true);
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');
  const [onlyFreeAgents, setOnlyFreeAgents] = useState(false);
  const [onlyPreContract, setOnlyPreContract] = useState(false);
  const [onlyUfroSelected, setOnlyUfroSelected] = useState(false);
  const [sortKey, setSortKey] = useState<TransferSortKey>('ovr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Negotiation modal state
  const [targetPlayer, setTargetPlayer] = useState<DtPlayer | null>(null);
  const [isPreContractMode, setIsPreContractMode] = useState(false);
  const [negStep, setNegStep] = useState<'club' | 'player' | 'done'>('club');
  const [clubRound, setClubRound] = useState(1);
  const [playerRound, setPlayerRound] = useState(1);
  const [offerFee, setOfferFee] = useState(50_000);
  const [sellOnPct, setSellOnPct] = useState(0);
  const [bonusFee, setBonusFee] = useState(0);
  const [swapPlayerId, setSwapPlayerId] = useState<string>('');
  const [agreedSwapPlayerId, setAgreedSwapPlayerId] = useState<string | undefined>(undefined);
  const [lastClubCounter, setLastClubCounter] = useState<number | null>(null);
  const [clubPatience, setClubPatience] = useState(4);
  const [agreedFee, setAgreedFee] = useState(0);
  const [agreedSellOnPct, setAgreedSellOnPct] = useState(0);
  const [offerSalary, setOfferSalary] = useState(25_000);
  const [offerRole, setOfferRole] = useState<DtPlayerRole>('Titular');
  const [contractYears, setContractYears] = useState(2);
  const [signingBonus, setSigningBonus] = useState(0);
  const [playoffsBonus, setPlayoffsBonus] = useState(0);
  const [titleBonus, setTitleBonus] = useState(0);
  const [clauseMult, setClauseMult] = useState<0 | 1.5 | 2 | 2.5>(0);
  const [playerPatience, setPlayerPatience] = useState(4);
  const [chatLog, setChatLog] = useState<Array<{ from: 'DT' | 'THEM'; text: string }>>([]);
  const [negStatus, setNegStatus] = useState<'active' | 'accepted' | 'rejected'>('active');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const clubMap = useMemo(() => new Map(state.clubs.map((c) => [c.id, c])), [state.clubs]);
  const userSquad = useMemo(
    () => state.players.filter((p) => p.teamId === state.userClubId),
    [state.players, state.userClubId]
  );

  const pendingIds = useMemo(
    () =>
      new Set(
        state.pendingTransfers
          .filter((t) => !t.completed)
          .flatMap((t) => (t.swapPlayerId ? [t.playerId, t.swapPlayerId] : [t.playerId]))
      ),
    [state.pendingTransfers]
  );

  const marketPool = useMemo(
    () =>
      state.players.filter(
        (p) => p.teamId !== state.userClubId && !pendingIds.has(p.id)
      ),
    [state.players, state.userClubId, pendingIds]
  );

  const sortPlayers = (list: DtPlayer[]) => {
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'ovr':
          cmp = a.ovr - b.ovr;
          break;
        case 'potential':
          cmp = a.potential - b.potential;
          break;
        case 'marketValue':
          cmp = a.marketValue - b.marketValue;
          break;
        case 'salary':
          cmp = a.salary - b.salary;
          break;
        case 'age':
          cmp = a.age - b.age;
          break;
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
      }
      if (cmp !== 0) return cmp * mult;
      return b.ovr - a.ovr;
    });
  };

  // Curated smart suggestions: affordable + fits career or high value, then sorted by active variable
  const suggestions = useMemo(() => {
    if (!userClub) return [];
    const base = [...marketPool]
      .filter((p) => p.marketValue <= Math.max(userClub.budget * 1.4, 220_000))
      .sort((a, b) => {
        const aScore =
          a.ovr +
          (a.career === userClub.carrera ? 8 : 0) +
          (a.teamId === 'FREE_AGENT' ? 5 : 0);
        const bScore =
          b.ovr +
          (b.career === userClub.carrera ? 8 : 0) +
          (b.teamId === 'FREE_AGENT' ? 5 : 0);
        return bScore - aScore;
      })
      .slice(0, 14);
    return sortPlayers(base);
  }, [marketPool, userClub, sortKey, sortDir]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = marketPool.filter((p) => {
      if (onlyFreeAgents && p.teamId !== 'FREE_AGENT') return false;
      if (onlyPreContract && (p.teamId === 'FREE_AGENT' || p.contractYearsLeft > 1)) return false;
      if (onlyUfroSelected && !p.isSeleccionadoUfro) return false;
      if (posFilter !== 'ALL' && p.position !== posFilter) return false;
      if (!q) return true;
      const clubName = clubMap.get(p.teamId)?.nombre ?? 'Agente Libre';
      return (
        p.name.toLowerCase().includes(q) ||
        clubName.toLowerCase().includes(q) ||
        p.career.toLowerCase().includes(q)
      );
    });
    return sortPlayers(filtered).slice(0, 30);
  }, [
    marketPool,
    query,
    posFilter,
    onlyFreeAgents,
    onlyPreContract,
    onlyUfroSelected,
    clubMap,
    sortKey,
    sortDir,
  ]);

  const positions = getSportPositions(meta.sportType);
  const inWindow = isInTransferWindow(state);
  const nextWindowDateISO =
    state.currentDateISO < state.transferWindowStartISO
      ? state.transferWindowStartISO
      : `${state.seasonYear + 1}-03-08`;

  const openNegotiation = (p: DtPlayer, asPreContract = false) => {
    if (!userClub) return;
    setErrorBanner(null);
    const check = validateSquadAddition(state.disciplineGroup, userClub, userSquad, p);
    if (!check.valid) {
      setErrorBanner(check.reason ?? 'No cumple los límites del reglamento.');
      return;
    }

    const canPreContract = asPreContract && p.teamId !== 'FREE_AGENT' && p.contractYearsLeft <= 1;
    setTargetPlayer(p);
    setIsPreContractMode(canPreContract);
    setNegStatus('active');
    setClubRound(1);
    setPlayerRound(1);
    setSellOnPct(0);
    setBonusFee(0);
    setSwapPlayerId('');
    setAgreedSwapPlayerId(undefined);
    setLastClubCounter(null);
    setClubPatience(4);
    setAgreedSellOnPct(0);
    setOfferSalary(Math.max(20_000, p.salary));
    setOfferRole(p.ovr >= 73 ? 'Estrella' : p.ovr >= 64 ? 'Titular' : 'Rotación');
    setContractYears(p.age <= 20 ? 3 : p.age >= 24 ? 1 : 2);
    setSigningBonus(0);
    setPlayoffsBonus(0);
    setTitleBonus(0);
    setClauseMult(0);
    setPlayerPatience(4);

    if (p.teamId === 'FREE_AGENT') {
      setNegStep('player');
      setAgreedFee(0);
      setChatLog([
        {
          from: 'THEM',
          text: `Hola profe, soy agente libre y escucho propuestas. Busco un salario cercano a ${formatClp(p.salary)} y proyecto deportivo claro para sumarme a ${userClub.nombre}.`,
        },
      ]);
    } else if (canPreContract) {
      const sellingClub = clubMap.get(p.teamId);
      setNegStep('player');
      setAgreedFee(0);
      setChatLog([
        {
          from: 'THEM',
          text: `${p.name}: Estoy en mi último año de contrato en ${sellingClub?.nombre ?? 'mi club'}, así que puedo negociar un pre-contrato libre ($0 de traspaso) para sumarme a ${userClub.nombre} el ${state.seasonYear + 1}-03-08. Conversemos salario, rol y bonos por objetivos.`,
        },
      ]);
    } else {
      const sellingClub = clubMap.get(p.teamId);
      setNegStep('club');
      setOfferFee(p.marketValue);
      setAgreedFee(0);
      setChatLog([
        {
          from: 'THEM',
          text: `Directiva de ${sellingClub?.nombre ?? 'Club'}: Hemos recibido tu interés por ${p.name} (valorado en ${formatClp(p.marketValue)}). Puedes ofertar efectivo, incluir un jugador en trueque, % de futura venta o bonos por objetivos.`,
        },
      ]);
    }
  };

  const swapCandidates = useMemo(() => {
    if (!userClub || userSquad.length <= meta.startersCount) return [];
    return userSquad
      .filter((p) => !pendingIds.has(p.id))
      .sort((a, b) => b.marketValue - a.marketValue);
  }, [userClub, userSquad, meta.startersCount, pendingIds]);

  const handleClubOffer = (feeToOffer: number) => {
    if (!targetPlayer || !userClub || negStatus !== 'active') return;
    const sellingClub = clubMap.get(targetPlayer.teamId);
    if (!sellingClub) return;
    if (feeToOffer > userClub.budget) {
      setErrorBanner('La oferta supera tu presupuesto disponible.');
      return;
    }
    setErrorBanner(null);

    const swapPlayer = swapPlayerId
      ? swapCandidates.find((p) => p.id === swapPlayerId) ?? null
      : null;

    const res = evaluateClubTransferOffer({
      player: targetPlayer,
      sellingClub,
      buyingClub: userClub,
      offeredFee: feeToOffer,
      sellOnPct,
      bonusFee,
      swapPlayer,
      round: clubRound,
    });

    const extrasLabel = [
      swapPlayer ? `trueque con ${swapPlayer.name}` : '',
      sellOnPct > 0 ? `${sellOnPct}% futura venta` : '',
      bonusFee > 0 ? `bono ${formatClp(bonusFee)}` : '',
    ]
      .filter(Boolean)
      .join(' + ');

    const nextLog = [
      ...chatLog,
      {
        from: 'DT' as const,
        text: `Ofrecemos ${formatClp(feeToOffer)}${extrasLabel ? ` (${extrasLabel})` : ''} por el pase de ${targetPlayer.name}.`,
      },
      { from: 'THEM' as const, text: res.message },
    ];

    if (typeof res.patienceLeft === 'number') {
      setClubPatience(res.patienceLeft);
    }

    if (res.accepted) {
      setAgreedFee(feeToOffer);
      setAgreedSellOnPct(sellOnPct);
      setAgreedSwapPlayerId(swapPlayer?.id);
      setNegStep('player');
      setChatLog([
        ...nextLog,
        {
          from: 'THEM',
          text: `${targetPlayer.name}: Ya tenemos el visto bueno del club. Negociemos mi rol, años de contrato, salario y bono de firma en ${userClub.nombre}.`,
        },
      ]);
    } else if (res.rejectedForever) {
      setChatLog(nextLog);
      setNegStatus('rejected');
    } else {
      setChatLog(nextLog);
      if (res.counterFee) {
        setLastClubCounter(res.counterFee);
      }
      setClubRound((r) => r + 1);
    }
  };

  const computedReleaseClause =
    targetPlayer && clauseMult > 0
      ? Math.round((Math.max(targetPlayer.marketValue, 50_000) * clauseMult) / 5_000) * 5_000
      : undefined;

  const handlePlayerOffer = () => {
    if (!targetPlayer || !userClub || negStatus !== 'active') return;
    if (agreedFee + signingBonus > userClub.budget) {
      setErrorBanner(
        `El traspaso (${formatClp(agreedFee)}) + bono de firma (${formatClp(signingBonus)}) supera tu presupuesto.`
      );
      return;
    }
    setErrorBanner(null);

    const fromClub = clubMap.get(targetPlayer.teamId);
    const res = evaluatePlayerContractOffer({
      player: targetPlayer,
      fromClubDivision: fromClub?.divisionLevel ?? null,
      targetClub: userClub,
      offeredSalary: offerSalary,
      offeredRole: offerRole,
      contractYears,
      signingBonus,
      playoffsBonus,
      titleBonus,
      releaseClause: computedReleaseClause,
      round: playerRound,
      isRenewal: false,
    });

    const bonusPart = signingBonus > 0 ? `, bono firma ${formatClp(signingBonus)}` : '';
    const perfPart = [
      playoffsBonus > 0 ? `bono Playoffs ${formatClp(playoffsBonus)}` : '',
      titleBonus > 0 ? `bono Título ${formatClp(titleBonus)}` : '',
    ]
      .filter(Boolean)
      .join(' + ');
    const clausePart = computedReleaseClause
      ? `, cláusula ${formatClp(computedReleaseClause)}`
      : '';

    const nextLog = [
      ...chatLog,
      {
        from: 'DT' as const,
        text: `Proponemos rol de ${offerRole}, ${contractYears} año(s), salario ${formatClp(offerSalary)}${bonusPart}${perfPart ? `, ${perfPart}` : ''}${clausePart}.`,
      },
      { from: 'THEM' as const, text: res.message },
    ];

    if (typeof res.patienceLeft === 'number') {
      setPlayerPatience(res.patienceLeft);
    }

    if (res.accepted) {
      const result = onCompleteTransfer({
        playerId: targetPlayer.id,
        fee: isPreContractMode ? 0 : agreedFee,
        salary: offerSalary,
        role: offerRole,
        contractYears,
        signingBonus,
        releaseClause: computedReleaseClause,
        sellOnPct: isPreContractMode ? 0 : agreedSellOnPct,
        swapPlayerId: isPreContractMode ? undefined : agreedSwapPlayerId,
        playoffsBonus,
        titleBonus,
        isPreContract: isPreContractMode,
      });
      if (result.error) {
        setErrorBanner(result.error);
        setChatLog(nextLog);
        return;
      }
      setChatLog([
        ...nextLog,
        {
          from: 'THEM',
          text: isPreContractMode
            ? `¡Pre-contrato $0 firmado por ${contractYears} año(s)! ${targetPlayer.name} llegará libre el ${state.seasonYear + 1}-03-08 para la próxima temporada.`
            : result.immediate
              ? `¡Fichaje oficial! ${targetPlayer.name} firmó por ${contractYears} año(s) y ya está disponible en tu plantel.`
              : `Preacuerdo firmado por ${contractYears} año(s). ${targetPlayer.name} se unirá automáticamente al abrir la próxima ventana (${nextWindowDateISO}).`,
        },
      ]);
      setNegStatus('accepted');
      setNegStep('done');
    } else if (res.rejectedForever) {
      setChatLog(nextLog);
      setNegStatus('rejected');
    } else {
      setChatLog(nextLog);
      if (res.counterSalary) setOfferSalary(res.counterSalary);
      if (res.desiredRole) setOfferRole(res.desiredRole);
      if (res.desiredYears) setContractYears(res.desiredYears);
      setPlayerRound((r) => r + 1);
    }
  };

  const renderPlayerCard = (p: DtPlayer) => {
    const club = clubMap.get(p.teamId);
    const isFree = p.teamId === 'FREE_AGENT';
    const eligiblePreContract = !isFree && p.contractYearsLeft <= 1;
    return (
      <div
        key={p.id}
        className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 flex items-center justify-between gap-3"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-[#c8ceff]">{p.position}</span>
            <p className="text-xs font-medium text-white truncate">{p.name}</p>
            {p.toty2026Tag && (
              <span className="text-[9px] font-mono uppercase tracking-[0.06em] px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/35 text-amber-300">
                {p.toty2026Tag}
              </span>
            )}
            {p.isSeleccionadoUfro && (
              <span className="text-[10px] font-mono text-sky-300">UFRO</span>
            )}
            {eligiblePreContract && (
              <span className="text-[9px] font-mono uppercase tracking-[0.06em] px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                Últ. año
              </span>
            )}
          </div>
          <p className="text-[11px] text-zinc-500 truncate mt-0.5">
            {isFree ? 'Agente Libre' : `${club?.nombre ?? 'Club'} (Div. ${club?.divisionLevel ?? 1})`} · {p.age} años
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <p className="text-xs font-mono font-semibold text-white tabular-nums">
              OVR {p.ovr} <span className="text-[#a5b0ff] font-normal">· P{p.potential}</span>
            </p>
            <p className="text-[11px] font-mono text-emerald-400 tabular-nums">
              {isFree ? 'Libre' : formatClp(p.marketValue)}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5">
            {eligiblePreContract && (
              <button
                type="button"
                onClick={() => openNegotiation(p, true)}
                title={`Firmar pre-contrato libre ($0) para la temporada ${state.seasonYear + 1}`}
                className="min-h-[32px] sm:min-h-[36px] px-2.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-medium whitespace-nowrap cursor-pointer"
              >
                Pre-contrato $0
              </button>
            )}
            <button
              type="button"
              onClick={() => openNegotiation(p, false)}
              className="min-h-[32px] sm:min-h-[36px] px-3.5 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
            >
              Negociar
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Budget, Window Status & Interactive Market Sort Bar */}
      <div className="obsidian-card rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-zinc-500">
            Caja de Traspasos
          </p>
          <p className="text-xl font-mono font-semibold text-emerald-400 tabular-nums">
            {formatClp(userClub?.budget ?? 0)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-zinc-400">Ordenar mercado:</span>
          {(
            [
              ['ovr', 'OVR'],
              ['potential', 'Potencial'],
              ['marketValue', 'Valor'],
              ['salary', 'Salario'],
              ['age', 'Edad'],
              ['name', 'Nombre'],
            ] as Array<[TransferSortKey, string]>
          ).map(([key, label]) => {
            const active = sortKey === key;
            return (
              <button
                key={key}
                type="button"
                id={`dt-transfers-sort-${key}`}
                onClick={() => {
                  if (sortKey === key) {
                    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                  } else {
                    setSortKey(key);
                    setSortDir(key === 'name' || key === 'age' ? 'asc' : 'desc');
                  }
                }}
                className={`min-h-[32px] px-3 rounded-full text-xs font-medium border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#050507] border-white'
                    : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
                }`}
              >
                <span>{label}</span>
                {active &&
                  (sortDir === 'asc' ? (
                    <ArrowUp className="w-3 h-3" />
                  ) : (
                    <ArrowDown className="w-3 h-3" />
                  ))}
              </button>
            );
          })}
        </div>

        <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-xs text-zinc-400">
          {inWindow ? (
            <span className="text-emerald-400 font-medium">
              Ventana abierta: los fichajes llegan de inmediato
            </span>
          ) : (
            <span>
              Negociaciones abiertas · Los fichajes de clubes se incorporan el{' '}
              <span className="font-mono text-zinc-200">{nextWindowDateISO}</span> (Agentes Libres al instante)
            </span>
          )}
          {onOpenMechones &&
            state.mechonesTrial &&
            state.mechonesTrial.signedCount < state.mechonesTrial.maxSignings && (
              <button
                type="button"
                onClick={onOpenMechones}
                className="text-[#c8ceff] hover:text-white inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>
                  Ver Pruebas de Mechones ($0 ·{' '}
                  {state.mechonesTrial.maxSignings - state.mechonesTrial.signedCount} cupos)
                </span>
              </button>
            )}
        </div>
      </div>

      {errorBanner && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center justify-between">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Transfers Queue */}
      {state.pendingTransfers.some((t) => !t.completed) && (
        <div className="rounded-2xl bg-[#0c0c10] border border-[#707ef9]/35 p-4 space-y-2">
          <p className="text-xs font-medium text-[#c8ceff]">
            Traspasos acordados pendientes de ventana
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {state.pendingTransfers
              .filter((t) => !t.completed)
              .map((tr) => {
                const isOutgoingSale = tr.fromClubId === state.userClubId;
                return (
                  <div
                    key={tr.id}
                    className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs border ${
                      isOutgoingSale
                        ? 'bg-amber-500/8 border-amber-400/25'
                        : 'bg-[#111117] border-white/[0.06]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-white font-medium truncate block">
                        {tr.playerName}
                      </span>
                      <span className="text-[10px] text-zinc-400 truncate block">
                        {isOutgoingSale
                          ? `Venta acordada a ${tr.toClubName}`
                          : tr.isPreContract
                            ? `Pre-contrato $0 desde ${tr.fromClubName}`
                            : `Fichaje desde ${tr.fromClubName}${tr.swapPlayerName ? ` (trueque: ${tr.swapPlayerName})` : ''}`}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[11px] tabular-nums shrink-0 ${
                        isOutgoingSale ? 'text-amber-300' : 'text-[#c8ceff]'
                      }`}
                    >
                      {isOutgoingSale ? 'Parte' : 'Llega'} {tr.joinsOnDateISO}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Main Split: Left Sugerencias (3 -> Expand) | Right Busca a un jugador */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Sugerencias */}
        <div className="lg:col-span-5 rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
          <button
            type="button"
            onClick={() => setExpandSuggestions((v) => !v)}
            className="w-full px-5 py-4 border-b border-white/[0.08] flex items-center justify-between text-left cursor-pointer hover:bg-white/[0.02]"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#a5b0ff]" />
              <div>
                <h3 className="text-sm font-medium text-white">Sugerencias</h3>
                <p className="text-[11px] text-zinc-500">
                  Ojeo recomendado para tu presupuesto y carrera
                </p>
              </div>
            </div>
            {expandSuggestions ? (
              <ChevronUp className="w-4 h-4 text-zinc-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            )}
          </button>

          <div className="p-4 space-y-2.5">
            {(expandSuggestions ? suggestions : suggestions.slice(0, 3)).map(
              renderPlayerCard
            )}
            {suggestions.length > 3 && (
              <button
                type="button"
                onClick={() => setExpandSuggestions((v) => !v)}
                className="w-full min-h-[38px] rounded-xl border border-white/[0.08] text-xs text-zinc-300 hover:text-white cursor-pointer"
              >
                {expandSuggestions
                  ? 'Ver solo 3 destacadas'
                  : `Ver todas las sugerencias (${suggestions.length})`}
              </button>
            )}
          </div>
        </div>

        {/* RIGHT: Busca a un jugador */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
          <button
            type="button"
            onClick={() => setExpandSearch((v) => !v)}
            className="w-full px-5 py-4 border-b border-white/[0.08] flex items-center justify-between text-left cursor-pointer hover:bg-white/[0.02]"
          >
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-[#a5b0ff]" />
              <div>
                <h3 className="text-sm font-medium text-white">Busca a un jugador</h3>
                <p className="text-[11px] text-zinc-500">
                  Filtra por nombre, club, posición o Agentes Libres
                </p>
              </div>
            </div>
            {expandSearch ? (
              <ChevronUp className="w-4 h-4 text-zinc-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            )}
          </button>

          {expandSearch && (
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Nombre, club o carrera..."
                  className="sm:col-span-5 min-h-[42px] rounded-xl bg-[#111117] border border-white/[0.1] px-3.5 text-xs text-white placeholder:text-zinc-500"
                />
                <select
                  value={posFilter}
                  onChange={(e) => setPosFilter(e.target.value)}
                  className="sm:col-span-3 min-h-[42px] rounded-xl bg-[#111117] border border-white/[0.1] px-3 text-xs text-white"
                >
                  <option value="ALL" className="bg-[#111117]">
                    Todas las pos.
                  </option>
                  {positions.map((pos) => (
                    <option key={pos} value={pos} className="bg-[#111117]">
                      {pos}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyFreeAgents((v) => !v);
                    setOnlyPreContract(false);
                  }}
                  className={`sm:col-span-2 min-h-[42px] rounded-xl text-xs font-medium border cursor-pointer ${
                    onlyFreeAgents
                      ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-300'
                  }`}
                >
                  Libres
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyUfroSelected((v) => !v)}
                  className={`sm:col-span-2 min-h-[42px] rounded-xl text-xs font-medium border cursor-pointer ${
                    onlyUfroSelected
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-300'
                  }`}
                >
                  Sel. UFRO
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyPreContract((v) => !v);
                    setOnlyFreeAgents(false);
                  }}
                  className={`sm:col-span-12 min-h-[36px] px-3 rounded-xl text-xs font-medium border flex items-center justify-between cursor-pointer ${
                    onlyPreContract
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
                  }`}
                >
                  <span>Solo elegibles para Pre-contrato libre ($0 · último año de contrato)</span>
                  <span className="font-mono text-[10px] uppercase">
                    {onlyPreContract ? 'ACTIVO' : 'FILTRAR'}
                  </span>
                </button>
              </div>

              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {searchResults.length === 0 ? (
                  <p className="text-center py-8 text-xs text-zinc-500">
                    No se encontraron jugadores con esos filtros.
                  </p>
                ) : (
                  searchResults.map(renderPlayerCard)
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Multi-Factor 2-Step Negotiation Modal */}
      {targetPlayer && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-[#0c0c10] border border-white/[0.12] overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-white/[0.08] bg-[#111117] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Handshake className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white">
                    {negStep === 'club'
                      ? 'Paso 1: Negociar pase con el club'
                      : negStep === 'player'
                        ? isPreContractMode
                          ? `Pre-contrato libre ($0) · Llega en ${state.seasonYear + 1}`
                          : 'Paso 2: Negociar contrato con el jugador'
                        : 'Negociación finalizada'}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {targetPlayer.name} ({targetPlayer.position} · OVR {targetPlayer.ovr} · {targetPlayer.age} años)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {negStatus === 'active' && (
                  <div className="text-right">
                    <p className="text-[9px] font-mono uppercase text-zinc-500">Paciencia</p>
                    <div className="flex items-center gap-1 mt-0.5">
                      {[1, 2, 3, 4].map((slot) => {
                        const rem = negStep === 'club' ? clubPatience : playerPatience;
                        return (
                          <span
                            key={slot}
                            className={`w-2.5 h-1.5 rounded-full ${
                              slot <= rem
                                ? rem >= 3
                                  ? 'bg-emerald-400'
                                  : rem === 2
                                    ? 'bg-amber-400'
                                    : 'bg-rose-400'
                                : 'bg-white/[0.1]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setTargetPlayer(null)}
                  className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="max-h-44 overflow-y-auto space-y-2 rounded-xl bg-[#08080c] border border-white/[0.06] p-3">
                {chatLog.map((entry, idx) => (
                  <div
                    key={idx}
                    className={`flex ${entry.from === 'DT' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-3.5 py-2 text-xs leading-relaxed ${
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

              {negStep === 'club' && negStatus === 'active' && (
                <div className="space-y-3.5">
                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-zinc-400">Monto fijo de traspaso</p>
                        <p className="text-lg font-mono font-semibold text-white tabular-nums">
                          {formatClp(offerFee)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={10_000}
                          step={5_000}
                          value={offerFee}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (!Number.isNaN(val)) setOfferFee(Math.max(10_000, val));
                          }}
                          aria-label="Monto fijo de traspaso"
                          className="w-32 min-h-[38px] rounded-lg bg-[#08080c] border border-white/[0.12] px-2.5 text-xs font-mono text-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setOfferFee((f) => Math.max(10_000, f - 10_000))}
                          className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                          aria-label="Restar 10 mil"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setOfferFee((f) => f + 10_000)}
                          className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                          aria-label="Sumar 10 mil"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {[-25_000, -10_000, 10_000, 25_000, 50_000].map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => setOfferFee((f) => Math.max(10_000, f + delta))}
                          className="min-h-[32px] px-2.5 rounded-lg bg-[#08080c] hover:bg-white/[0.06] border border-white/[0.08] text-[11px] font-mono text-zinc-300 cursor-pointer"
                        >
                          {delta > 0 ? `+${delta / 1000}k` : `${delta / 1000}k`}
                        </button>
                      ))}
                      {lastClubCounter && (
                        <button
                          type="button"
                          onClick={() => setOfferFee(lastClubCounter)}
                          className="ml-auto min-h-[32px] px-3 rounded-lg bg-[#707ef9]/20 border border-[#707ef9]/45 text-[11px] font-medium text-[#c8ceff] cursor-pointer"
                        >
                          Igualar contraoferta ({formatClp(lastClubCounter)})
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Deal Sweeteners: Sell-on % & Performance Bonus */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2">
                      <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-zinc-400">
                        % Futura venta al club
                      </p>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[0, 10, 15, 20].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setSellOnPct(pct)}
                            className={`min-h-[34px] rounded-lg text-xs font-mono border cursor-pointer ${
                              sellOnPct === pct
                                ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                                : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2">
                      <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-zinc-400">
                        Bono por objetivos
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[0, 15_000, 30_000].map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => setBonusFee(b)}
                            className={`min-h-[34px] rounded-lg text-[11px] font-mono border cursor-pointer ${
                              bonusFee === b
                                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                                : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                            }`}
                          >
                            {b === 0 ? '$0' : `+${b / 1000}k`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Player Swap (Trueque) Selector */}
                  {swapCandidates.length > 0 && (
                    <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.08em]">
                        <span className="text-[#a5b0ff]">
                          Incluir jugador en trueque (opcional)
                        </span>
                        {swapPlayerId && (() => {
                          const sp = swapCandidates.find((c) => c.id === swapPlayerId);
                          return sp ? (
                            <span className="text-emerald-400 tabular-nums">
                              Aporta ~{formatClp(Math.round(sp.marketValue * 0.92))}
                            </span>
                          ) : null;
                        })()}
                      </div>
                      <select
                        value={swapPlayerId}
                        onChange={(e) => setSwapPlayerId(e.target.value)}
                        className="w-full min-h-[38px] rounded-lg bg-[#08080c] border border-white/[0.12] px-3 text-xs text-white"
                      >
                        <option value="" className="bg-[#08080c]">
                          Sin trueque (solo efectivo)
                        </option>
                        {swapCandidates.map((cand) => (
                          <option key={cand.id} value={cand.id} className="bg-[#08080c]">
                            {cand.position} · {cand.name} (OVR {cand.ovr} · ~
                            {formatClp(Math.round(cand.marketValue * 0.92))})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {targetPlayer.releaseClause && (
                      <button
                        type="button"
                        onClick={() => handleClubOffer(targetPlayer.releaseClause!)}
                        className="min-h-[40px] px-3.5 rounded-xl border border-amber-400/40 bg-amber-500/10 text-amber-200 text-xs font-medium cursor-pointer"
                      >
                        Pagar cláusula ({formatClp(targetPlayer.releaseClause)})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleClubOffer(offerFee)}
                      className="ml-auto min-h-[42px] px-5 rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
                    >
                      Enviar propuesta al club
                    </button>
                  </div>
                </div>
              )}

              {negStep === 'player' && negStatus === 'active' && (
                <div className="space-y-3.5">
                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-zinc-400">Salario semestral</p>
                        <p className="text-lg font-mono font-semibold text-emerald-400 tabular-nums">
                          {formatClp(offerSalary)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={15_000}
                          step={2_500}
                          value={offerSalary}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (!Number.isNaN(val)) setOfferSalary(Math.max(15_000, val));
                          }}
                          aria-label="Salario semestral"
                          className="w-28 min-h-[38px] rounded-lg bg-[#08080c] border border-white/[0.12] px-2.5 text-xs font-mono text-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setOfferSalary((s) => Math.max(15_000, s - 5_000))}
                          className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                          aria-label="Restar 5 mil"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setOfferSalary((s) => s + 5_000)}
                          className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                          aria-label="Sumar 5 mil"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[-10_000, -5_000, 5_000, 10_000, 20_000].map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => setOfferSalary((s) => Math.max(15_000, s + delta))}
                          className="min-h-[30px] px-2.5 rounded-lg bg-[#08080c] hover:bg-white/[0.06] border border-white/[0.08] text-[11px] font-mono text-zinc-300 cursor-pointer"
                        >
                          {delta > 0 ? `+${delta / 1000}k` : `${delta / 1000}k`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Role selector */}
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-zinc-400">
                      Rol prometido en el plantel
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['Estrella', 'Titular', 'Rotación', 'Promesa'] as DtPlayerRole[]).map(
                        (r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setOfferRole(r)}
                            className={`min-h-[38px] rounded-lg text-xs border cursor-pointer ${
                              offerRole === r
                                ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                                : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                            }`}
                          >
                            {r}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Contract Years & Signing Bonus */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2">
                      <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-zinc-400">
                        Duración del contrato
                      </p>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((yr) => (
                          <button
                            key={yr}
                            type="button"
                            onClick={() => setContractYears(yr)}
                            className={`min-h-[34px] rounded-lg text-xs font-mono border cursor-pointer ${
                              contractYears === yr
                                ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                                : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                            }`}
                          >
                            {yr}a
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2">
                      <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-zinc-400">
                        Bono de firma (contado)
                      </p>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[0, 10_000, 20_000, 35_000].map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => setSigningBonus(b)}
                            className={`min-h-[34px] rounded-lg text-[11px] font-mono border cursor-pointer ${
                              signingBonus === b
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

                  {/* Performance Clauses: Playoffs & Title Bonuses */}
                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.08em]">
                      <span className="text-[#a5b0ff]">Cláusulas por rendimiento (reducen salario exigido)</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <p className="text-[10px] text-zinc-400">Bono por clasificar a Playoffs</p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 15_000, 30_000].map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setPlayoffsBonus(b)}
                              className={`min-h-[32px] rounded-lg text-[11px] font-mono border cursor-pointer ${
                                playoffsBonus === b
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
                        <p className="text-[10px] text-zinc-400">Bono por ganar el Título</p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 25_000, 50_000].map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setTitleBonus(b)}
                              className={`min-h-[32px] rounded-lg text-[11px] font-mono border cursor-pointer ${
                                titleBonus === b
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

                  {/* Release Clause Option */}
                  <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.08em]">
                      <span className="text-zinc-400">Cláusula de rescisión (opcional)</span>
                      <span className="text-zinc-300 tabular-nums">
                        {computedReleaseClause ? formatClp(computedReleaseClause) : 'Sin cláusula'}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {([0, 1.5, 2, 2.5] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setClauseMult(m)}
                          className={`min-h-[32px] rounded-lg text-[11px] font-mono border cursor-pointer ${
                            clauseMult === m
                              ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                              : 'bg-[#08080c] border-white/[0.08] text-zinc-400'
                          }`}
                        >
                          {m === 0 ? 'Ninguna' : `${m}x val.`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                      Desembolso hoy: <strong className="text-white">{formatClp((isPreContractMode ? 0 : agreedFee) + signingBonus)}</strong>
                    </p>
                    <button
                      type="button"
                      onClick={handlePlayerOffer}
                      className="min-h-[42px] px-5 rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
                    >
                      {isPreContractMode ? 'Firmar pre-contrato $0' : 'Proponer contrato'}
                    </button>
                  </div>
                </div>
              )}

              {(negStatus === 'accepted' || negStatus === 'rejected') && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setTargetPlayer(null)}
                    className="min-h-[40px] px-5 rounded-xl bg-white text-[#050507] text-xs font-medium cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
