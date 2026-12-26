import { useMemo, useState } from 'react';
import { EditableNumberInput } from '../shared/EditableNumberInput';
import {
  ArrowDown,
  ArrowUp,
  Binoculars,
  Bookmark,
  CheckCircle2,
  Clock,
  Handshake,
  Minus,
  Plus,
  Scale,
  Search,
  Shield,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtPlayer,
  type DtPlayerRole,
  type DtScoutInstructions,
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
import { getActiveTransferWindowInfo } from '../../domain/dtCareer/seasonEngine';
import {
  getPlayerScoutDisplay,
  getPlayerScoutLevel,
  getShortlistAlerts,
  getStaffStars,
} from '../../domain/dtCareer/fc27Features';
import {
  computeAutoScoutRecommendations,
  DEFAULT_SCOUT_INSTRUCTIONS,
} from '../../domain/dtCareer/transfersAndAcademy';
import {
  computeExpectedPlayerRole,
  computePlayerPlayStyleFit,
  getPlayStyleMeta,
} from '../../domain/dtCareer/playStyles';
import { ClubStars } from './ClubStars';
import { DtYouthAcademyPanel } from './DtYouthAcademyPanel';
import { DtPlayerCompareModal } from './DtPlayerCompareModal';
import { computeMarketOpportunity } from '../../domain/dtCareer/campusHistory';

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
    destination?: 'FIRST_TEAM' | 'CANTERA';
  }) => { error?: string; immediate: boolean };
  onStartScout?: (playerId: string) => { ok: boolean; reason?: string };
  onToggleShortlist?: (playerId: string) => void;
  onUpdateScoutInstructions?: (next: DtScoutInstructions) => void;
  onPromoteYouth?: (prospectId: string) => { ok: boolean; reason?: string };
  onOpenMechones?: () => void;
}

type TransfersSubTab = 'ojeadores' | 'buscador' | 'cantera';
type TransferSortKey = 'ovr' | 'potential' | 'marketValue' | 'salary' | 'age' | 'name' | 'fit';

function getEstimatedMidpoint(rangeLabel: string, fallback: number): number {
  const parts = rangeLabel.split('–').map((n) => Number(n));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return (parts[0] + parts[1]) / 2;
  }
  const single = Number(rangeLabel);
  return Number.isFinite(single) ? single : fallback;
}

export function DtTransfersTab({
  state,
  onCompleteTransfer,
  onStartScout,
  onToggleShortlist,
  onUpdateScoutInstructions,
  onPromoteYouth,
  onOpenMechones,
}: DtTransfersTabProps) {
  const [subTab, setSubTab] = useState<TransfersSubTab>('ojeadores');
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');
  const [careerFilter, setCareerFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [minAge, setMinAge] = useState(17);
  const [maxAge, setMaxAge] = useState(26);
  const [onlyFreeAgents, setOnlyFreeAgents] = useState(false);
  const [onlyPreContract, setOnlyPreContract] = useState(false);
  const [onlyUfroSelected, setOnlyUfroSelected] = useState(false);
  const [onlyBargains, setOnlyBargains] = useState(false);
  const [onlyCanteraEligible, setOnlyCanteraEligible] = useState(false);
  const [compareTargetId, setCompareTargetId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<TransferSortKey>('fit');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  // Local draft for Scout Instructions when parent handler isn't provided
  const [localInstructions, setLocalInstructions] = useState<DtScoutInstructions>({
    ...DEFAULT_SCOUT_INSTRUCTIONS,
    ...(state.scoutInstructions ?? {}),
  });
  const activeInstructions = state.scoutInstructions ?? localInstructions;

  const updateInstruction = (patch: Partial<DtScoutInstructions>) => {
    const next: DtScoutInstructions = { ...activeInstructions, ...patch };
    setLocalInstructions(next);
    onUpdateScoutInstructions?.(next);
  };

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
  const [transferDestination, setTransferDestination] = useState<'FIRST_TEAM' | 'CANTERA'>('FIRST_TEAM');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const clubMap = useMemo(() => new Map(state.clubs.map((c) => [c.id, c])), [state.clubs]);
  const userSquad = useMemo(
    () => state.players.filter((p) => p.teamId === state.userClubId),
    [state.players, state.userClubId]
  );

  const activeStyle = getPlayStyleMeta(userClub?.tactics.playStyleId);
  const scoutStars = getStaffStars(state, 'OJEADOR');
  const maxActiveScouts = 2 + Math.floor(scoutStars / 2);
  const activeAssignments = useMemo(
    () => (state.scoutingAssignments ?? []).filter((a) => !a.completed),
    [state.scoutingAssignments]
  );
  const shortlistIds = useMemo(
    () => new Set(state.shortlistPlayerIds ?? []),
    [state.shortlistPlayerIds]
  );
  const shortlistAlerts = useMemo(() => getShortlistAlerts(state), [state]);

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

  const careerOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of marketPool) {
      if (p.career) set.add(p.career);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [marketPool]);

  const facultyOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of marketPool) {
      if (p.facultad) set.add(p.facultad);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [marketPool]);

  // Sorting uses estimated midpoint for un-scouted players so fog-of-war never leaks exact OVR
  const sortPlayers = (list: DtPlayer[]) => {
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'ovr': {
          const dA = getPlayerScoutDisplay(state, a);
          const dB = getPlayerScoutDisplay(state, b);
          cmp = getEstimatedMidpoint(dA.ovrLabel, 65) - getEstimatedMidpoint(dB.ovrLabel, 65);
          break;
        }
        case 'potential': {
          const dA = getPlayerScoutDisplay(state, a);
          const dB = getPlayerScoutDisplay(state, b);
          cmp = getEstimatedMidpoint(dA.potLabel, 72) - getEstimatedMidpoint(dB.potLabel, 72);
          break;
        }
        case 'fit':
          cmp =
            computePlayerPlayStyleFit(a, userClub?.tactics.playStyleId).score -
            computePlayerPlayStyleFit(b, userClub?.tactics.playStyleId).score;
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
      return a.name.localeCompare(b.name);
    });
  };

  // Automatic scout recommendations based on Scout Instructions + active Play Style
  const autoScoutPlayers = useMemo(
    () => computeAutoScoutRecommendations(state, activeInstructions),
    [state, activeInstructions]
  );

  // Shortlisted players ("Lista de fichajes")
  const shortlistPlayers = useMemo(
    () =>
      marketPool
        .filter((p) => shortlistIds.has(p.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [marketPool, shortlistIds]
  );

  const quickFilterCounts = useMemo(() => {
    let free = 0;
    let expiring = 0;
    let ufro = 0;
    let bargains = 0;
    let cantera = 0;
    for (const p of marketPool) {
      if (p.teamId === 'FREE_AGENT') free += 1;
      if (p.isSeleccionadoUfro) ufro += 1;
      const opp = computeMarketOpportunity(p);
      if (opp.isExpiring) expiring += 1;
      if (opp.isCanteraEligible) cantera += 1;
      const s = getPlayerScoutDisplay(state, p);
      if (s.exact && opp.isBargain) bargains += 1;
    }
    return { free, expiring, ufro, bargains, cantera };
  }, [marketPool, state]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = marketPool.filter((p) => {
      if (p.age < minAge || p.age > maxAge) return false;
      const opp = computeMarketOpportunity(p);
      if (onlyFreeAgents && p.teamId !== 'FREE_AGENT') return false;
      if (onlyPreContract && !opp.isExpiring) return false;
      if (onlyUfroSelected && !p.isSeleccionadoUfro) return false;
      if (onlyBargains) {
        const s = getPlayerScoutDisplay(state, p);
        if (!s.exact || !opp.isBargain) return false;
      }
      if (onlyCanteraEligible && !opp.isCanteraEligible) return false;
      if (posFilter !== 'ALL' && p.position !== posFilter) return false;
      if (careerFilter !== 'ALL' && p.career !== careerFilter) return false;
      if (teamFilter !== 'ALL' && p.teamId !== teamFilter) return false;
      if (!q) return true;
      const clubName = clubMap.get(p.teamId)?.nombre ?? 'Agente Libre';
      return (
        p.name.toLowerCase().includes(q) ||
        clubName.toLowerCase().includes(q) ||
        p.career.toLowerCase().includes(q)
      );
    });
    return sortPlayers(filtered).slice(0, 45);
  }, [
    marketPool,
    query,
    posFilter,
    careerFilter,
    teamFilter,
    minAge,
    maxAge,
    onlyFreeAgents,
    onlyPreContract,
    onlyUfroSelected,
    onlyBargains,
    onlyCanteraEligible,
    clubMap,
    sortKey,
    sortDir,
    state,
  ]);

  const positions = getSportPositions(meta.sportType);
  const twInfo = getActiveTransferWindowInfo(state);
  const inWindow = twInfo.isOpen;
  const nextWindowDateISO = twInfo.nextOpenISO;

  const triggerNotice = (text: string, isError = false) => {
    setNotice({ text, isError });
  };

  const handleStartScout = (p: DtPlayer) => {
    if (!onStartScout) return;
    const res = onStartScout(p.id);
    if (!res.ok) {
      triggerNotice(res.reason ?? 'No se pudo iniciar el ojeo.', true);
    } else {
      triggerNotice(`Ojeador enviado a evaluar a ${p.name}.`);
    }
  };

  const openNegotiation = (p: DtPlayer, asPreContract = false) => {
    if (!userClub) return;
    setErrorBanner(null);
    const check = validateSquadAddition(state.disciplineGroup, userClub, userSquad, p);
    if (!check.valid) {
      setErrorBanner(check.reason ?? 'No cumple los límites del reglamento.');
      return;
    }

    const canPreContract = asPreContract && p.teamId !== 'FREE_AGENT' && p.contractYearsLeft <= 1;
    const realisticDefaultRole = computeExpectedPlayerRole({
      player: p,
      targetClub: userClub,
      clubSquadOvrs: userSquad.map((pl) => pl.ovr),
    });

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
    setOfferRole(realisticDefaultRole);
    setContractYears(p.age <= 20 ? 3 : p.age >= 24 ? 1 : 2);
    setSigningBonus(0);
    setPlayoffsBonus(0);
    setTitleBonus(0);
    setClauseMult(0);
    setPlayerPatience(4);
    setTransferDestination('FIRST_TEAM');

    if (p.teamId === 'FREE_AGENT') {
      setNegStep('player');
      setAgreedFee(0);
      setChatLog([
        {
          from: 'THEM',
          text: `Hola profe, soy agente libre y escucho propuestas. Busco rol de ${realisticDefaultRole}, un salario cercano a ${formatClp(p.salary)} y proyecto deportivo claro para sumarme a ${userClub.nombre}.`,
        },
      ]);
    } else if (canPreContract) {
      const sellingClub = clubMap.get(p.teamId);
      setNegStep('player');
      setAgreedFee(0);
      setChatLog([
        {
          from: 'THEM',
          text: `${p.name}: Estoy en mi último año de contrato en ${sellingClub?.nombre ?? 'mi club'}, así que puedo negociar un pre-contrato libre ($0 de traspaso) para sumarme a ${userClub.nombre} el ${state.seasonYear + 1}-03-08. Busco un rol acorde (${realisticDefaultRole}).`,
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
          text: `Directiva de ${sellingClub?.nombre ?? 'Club'}: Recibimos tu interés por ${p.name} (valor estimado ${formatClp(p.marketValue)}). Puedes ofertar efectivo, incluir un jugador en trueque, % de futura venta o bonos.`,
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

    if (typeof res.patienceLeft === 'number') setClubPatience(res.patienceLeft);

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
      if (res.counterFee) setLastClubCounter(res.counterFee);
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
    const clausePart = computedReleaseClause ? `, cláusula ${formatClp(computedReleaseClause)}` : '';

    const nextLog = [
      ...chatLog,
      {
        from: 'DT' as const,
        text: `Proponemos rol de ${offerRole}, ${contractYears} año(s), salario ${formatClp(offerSalary)}${bonusPart}${perfPart ? `, ${perfPart}` : ''}${clausePart}.`,
      },
      { from: 'THEM' as const, text: res.message },
    ];

    if (typeof res.patienceLeft === 'number') setPlayerPatience(res.patienceLeft);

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
        destination: transferDestination,
      });
      if (result.error) {
        setErrorBanner(result.error);
        setChatLog(nextLog);
        return;
      }
      const destMsg =
        transferDestination === 'CANTERA'
          ? 'en tu Cantera / Filial B'
          : 'en tu plantel principal';
      setChatLog([
        ...nextLog,
        {
          from: 'THEM',
          text: isPreContractMode
            ? `¡Pre-contrato $0 firmado por ${contractYears} año(s)! ${targetPlayer.name} llegará libre el ${state.seasonYear + 1}-03-08 (${destMsg}).`
            : result.immediate
              ? `¡Fichaje oficial! ${targetPlayer.name} firmó por ${contractYears} año(s) y ya está disponible ${destMsg}.`
              : `Preacuerdo firmado. ${targetPlayer.name} se unirá automáticamente el ${nextWindowDateISO} (${destMsg}).`,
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

  const renderPlayerRow = (p: DtPlayer) => {
    const club = clubMap.get(p.teamId);
    const isFree = p.teamId === 'FREE_AGENT';
    const eligiblePreContract = !isFree && p.contractYearsLeft <= 1;
    const scoutInfo = getPlayerScoutDisplay(state, p);
    const isShortlisted = shortlistIds.has(p.id);
    const fit = computePlayerPlayStyleFit(p, userClub?.tactics.playStyleId);
    const opp = computeMarketOpportunity(p);

    return (
      <div
        key={p.id}
        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.02] transition-colors"
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono text-[#c8ceff]">{p.position}</span>
            <span className="font-medium text-white truncate">{p.name}</span>
            {p.isSeleccionadoUfro && (
              <span className="text-[11px] text-sky-300">Sel. UFRO</span>
            )}
            {p.toty2026Tag && scoutInfo.exact && (
              <span className="text-[11px] text-amber-300">{p.toty2026Tag}</span>
            )}
            {eligiblePreContract && (
              <span className="text-[11px] text-emerald-300">Últ. año</span>
            )}
            {scoutInfo.exact && opp.isBargain && (
              <span
                className="text-[10px] font-mono text-amber-200 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/30"
                title={`Valor estimado: ${formatClp(opp.fairValue)}`}
              >
                Ganga
              </span>
            )}
            {opp.isCanteraEligible && (
              <span className="text-[10px] font-mono text-violet-200 px-1.5 py-0.5 rounded bg-violet-500/15 border border-violet-400/30">
                Sub-21
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
            <span>{isFree ? 'Agente Libre' : club?.nombre ?? 'Club'}</span>
            {club && (
              <>
                <span aria-hidden="true">·</span>
                <ClubStars strengthOvr={club.strengthOvr} allClubs={state.clubs} size="xs" showNumeric={false} />
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{p.age}a</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[115px]">{p.career}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                fit.tier === 'Ideal'
                  ? 'text-emerald-300'
                  : fit.tier === 'Compatible'
                    ? 'text-[#c8ceff]'
                    : fit.tier === 'Incomodo'
                      ? 'text-rose-300'
                      : 'text-zinc-400'
              }
            >
              Estilo {fit.score}%
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right font-mono tabular-nums">
            <p className="text-xs font-semibold text-white">
              {scoutInfo.exact ? (
                <>
                  OVR {scoutInfo.ovrLabel}{' '}
                  <span className="text-[#a5b0ff] font-normal">· P{scoutInfo.potLabel}</span>
                </>
              ) : (
                <span className="text-amber-200" title="Rango estimado hasta completar ojeo">
                  OVR {scoutInfo.ovrLabel}
                  <span className="text-zinc-500 font-normal"> · P{scoutInfo.potLabel}</span>
                </span>
              )}
            </p>
            <p className="text-[11px] text-emerald-400">
              {isFree ? 'Libre ($0)' : formatClp(p.marketValue)}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCompareTargetId(p.id)}
              title={`Comparar a ${p.name}`}
              aria-label={`Comparar a ${p.name}`}
              className="min-h-[34px] w-9 rounded-lg border bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-[#c8ceff] hover:border-[#707ef9]/40 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Scale className="w-3.5 h-3.5" />
            </button>
            {onToggleShortlist && (
              <button
                type="button"
                onClick={() => onToggleShortlist(p.id)}
                title={isShortlisted ? 'Quitar de Lista de fichajes' : 'Agregar a Lista de fichajes'}
                aria-label={
                  isShortlisted
                    ? `Quitar a ${p.name} de la lista de fichajes`
                    : `Agregar a ${p.name} a la lista de fichajes`
                }
                className={`min-h-[34px] w-9 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                  isShortlisted
                    ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                    : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isShortlisted ? 'fill-amber-300' : ''}`} />
              </button>
            )}

            {onStartScout && !scoutInfo.exact && (
              scoutInfo.inProgress ? (
                <span className="min-h-[34px] px-2.5 rounded-lg bg-[#707ef9]/15 border border-[#707ef9]/35 text-[11px] font-mono text-[#c8ceff] inline-flex items-center gap-1 whitespace-nowrap">
                  <Clock className="w-3 h-3" /> {scoutInfo.daysRemaining}d
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleStartScout(p)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-[#111117] hover:bg-[#1a1a24] border border-white/[0.1] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Binoculars className="w-3 h-3" /> Ojear
                </button>
              )
            )}

            {scoutInfo.exact && (
              <span
                className="text-[11px] text-emerald-400 inline-flex items-center gap-1 px-1"
                title="Informe de ojeo completado"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
            )}

            {eligiblePreContract && (
              <button
                type="button"
                onClick={() => openNegotiation(p, true)}
                className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
              >
                Pre-cont. $0
              </button>
            )}

            <button
              type="button"
              onClick={() => openNegotiation(p, false)}
              className="min-h-[34px] px-3 rounded-lg bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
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
      {/* Unified Header: Budget, Window & 3-section Segmented Switcher */}
      <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-[11px] text-zinc-500">Caja de traspasos</p>
            <p className="text-lg font-mono font-semibold text-emerald-400 tabular-nums">
              {formatClp(userClub?.budget ?? 0)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Red de ojeo</p>
            <p className="text-sm font-mono text-white tabular-nums">
              {activeAssignments.length}/{maxActiveScouts} activos · {activeStyle.shortLabel}
            </p>
          </div>
          <div className="hidden md:block text-xs text-zinc-400">
            {inWindow ? (
              <span className="text-emerald-400">
                {twInfo.kind === 'OPENING' ? 'Ventana inicio de año' : 'Ventana mitad de año'} abierta · Cierra {twInfo.endISO}
              </span>
            ) : (
              <span>Próxima ventana: {nextWindowDateISO} · Libres al instante</span>
            )}
          </div>
        </div>

        {/* 3 Clear Sub-Tabs: Ojeadores | Buscador General | Cantera */}
        <div
          role="tablist"
          aria-label="Secciones de transferencias"
          className="flex items-center gap-1 p-1 rounded-lg bg-[#111117] border border-white/[0.08]"
        >
          {(
            [
              ['ojeadores', 'Ojeadores', Binoculars],
              ['buscador', 'Buscador General', Search],
              ['cantera', 'Cantera', Shield],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSubTab(id)}
                className={`min-h-[34px] px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-white text-[#050507]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
                {id === 'ojeadores' && shortlistPlayers.length > 0 && (
                  <span className={`font-mono text-[10px] tabular-nums ${active ? 'text-zinc-600' : 'text-amber-300'}`}>
                    {shortlistPlayers.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs flex items-center justify-between border ${
            notice.isError
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Transfers Queue */}
      {state.pendingTransfers.some((t) => !t.completed) && (
        <div className="rounded-xl bg-[#0c0c10] border border-[#707ef9]/35 p-4 space-y-2">
          <p className="text-xs font-medium text-[#c8ceff]">
            Traspasos acordados pendientes de ventana
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {state.pendingTransfers
              .filter((t) => !t.completed)
              .map((tr) => {
                const isOutgoing = tr.fromClubId === state.userClubId;
                return (
                  <div
                    key={tr.id}
                    className="rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs bg-[#111117] border border-white/[0.06]"
                  >
                    <div className="min-w-0">
                      <span className="text-white font-medium truncate block">{tr.playerName}</span>
                      <span className="text-[11px] text-zinc-400 truncate block">
                        {isOutgoing
                          ? `Venta acordada a ${tr.toClubName}`
                          : tr.isPreContract
                            ? `Pre-contrato $0 desde ${tr.fromClubName}`
                            : `Fichaje desde ${tr.fromClubName}`}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-zinc-300 shrink-0">
                      {tr.joinsOnDateISO}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ────────── SUB-TAB 1: OJEADORES (Auto Reports + Instructions + Lista de Fichajes) ────────── */}
      {subTab === 'ojeadores' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Scout Instructions & Active Assignments */}
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-white inline-flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#a5b0ff]" />
                  Instrucciones de Ojeo
                </h3>
                <button
                  type="button"
                  onClick={() => updateInstruction(DEFAULT_SCOUT_INSTRUCTIONS)}
                  className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                >
                  Restablecer
                </button>
              </div>
              <p className="text-[11px] text-zinc-500">
                Tus ojeadores filtran automáticamente jugadores que complementen tu estilo ({activeStyle.shortLabel}).
              </p>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Posición</span>
                  <select
                    value={activeInstructions.position}
                    onChange={(e) => updateInstruction({ position: e.target.value })}
                    className="w-full min-h-[36px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-xs text-white"
                  >
                    <option value="ALL">Todas</option>
                    {positions.map((pos) => (
                      <option key={pos} value={pos}>{pos}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Club</span>
                  <select
                    value={activeInstructions.clubId}
                    onChange={(e) => updateInstruction({ clubId: e.target.value })}
                    className="w-full min-h-[36px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-xs text-white"
                  >
                    <option value="ALL">Todos</option>
                    <option value="FREE_AGENT">Agentes Libres</option>
                    {state.clubs
                      .filter((c) => c.id !== state.userClubId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>{c.nombre}</option>
                      ))}
                  </select>
                </label>

                <label className="space-y-1 col-span-2">
                  <span className="text-[11px] text-zinc-400">Carrera</span>
                  <select
                    value={activeInstructions.career}
                    onChange={(e) => updateInstruction({ career: e.target.value })}
                    className="w-full min-h-[36px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-xs text-white"
                  >
                    <option value="ALL">Todas las carreras</option>
                    {careerOptions.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 col-span-2">
                  <span className="text-[11px] text-zinc-400">Facultad</span>
                  <select
                    value={activeInstructions.facultad}
                    onChange={(e) => updateInstruction({ facultad: e.target.value })}
                    className="w-full min-h-[36px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-xs text-white"
                  >
                    <option value="ALL">Todas las facultades</option>
                    {facultyOptions.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Edad mín.</span>
                  <EditableNumberInput
                    min={16}
                    max={activeInstructions.maxAge}
                    ariaLabel="Edad mínima de ojeo"
                    value={activeInstructions.minAge}
                    onCommit={(raw) => {
                      const n = Number(raw);
                      if (raw.trim() && Number.isFinite(n)) {
                        updateInstruction({ minAge: Math.max(16, Math.min(activeInstructions.maxAge, Math.round(n))) });
                      }
                    }}
                    className="w-full min-h-[36px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 font-mono text-xs text-white tabular-nums"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Edad máx.</span>
                  <EditableNumberInput
                    min={activeInstructions.minAge}
                    max={35}
                    ariaLabel="Edad máxima de ojeo"
                    value={activeInstructions.maxAge}
                    onCommit={(raw) => {
                      const n = Number(raw);
                      if (raw.trim() && Number.isFinite(n)) {
                        updateInstruction({ maxAge: Math.max(activeInstructions.minAge, Math.min(35, Math.round(n))) });
                      }
                    }}
                    className="w-full min-h-[36px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 font-mono text-xs text-white tabular-nums"
                  />
                </label>
              </div>

              <div className="space-y-2 pt-1 text-xs">
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeInstructions.matchPlayStyle)}
                    onChange={(e) => updateInstruction({ matchPlayStyle: e.target.checked })}
                  />
                  Priorizar afines a {activeStyle.shortLabel}
                </label>
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeInstructions.onlyFreeAgents)}
                    onChange={(e) => updateInstruction({ onlyFreeAgents: e.target.checked })}
                  />
                  Solo agentes libres ($0)
                </label>
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeInstructions.onlyExpiring)}
                    onChange={(e) => updateInstruction({ onlyExpiring: e.target.checked })}
                  />
                  Solo último año de contrato
                </label>
              </div>
            </div>

            {/* Active Scouting Reports Progress */}
            <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-white">Informes en curso</h4>
                <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                  {activeAssignments.length}/{maxActiveScouts}
                </span>
              </div>
              {activeAssignments.length === 0 ? (
                <p className="text-[11px] text-zinc-500">
                  No hay ojeos activos. Pulsa &ldquo;Ojear&rdquo; en cualquier jugador para revelar su OVR exacto.
                </p>
              ) : (
                <div className="space-y-2">
                  {activeAssignments.map((a) => {
                    const pct = Math.max(8, Math.round(((a.totalDays - a.daysRemaining) / Math.max(1, a.totalDays)) * 100));
                    return (
                      <div key={a.id} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-zinc-200 truncate">{a.playerName}</span>
                          <span className="font-mono text-[11px] text-[#c8ceff] tabular-nums shrink-0">
                            {a.daysRemaining}d
                          </span>
                        </div>
                        <div className="h-1 rounded-full bg-white/[0.08] overflow-hidden">
                          <div className="h-full bg-[#707ef9] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Lista de Fichajes + Auto Scouted Recommendations */}
          <div className="xl:col-span-8 space-y-5">
            {/* Shortlist (Lista de Fichajes) */}
            <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-medium text-white inline-flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-amber-400" />
                    Lista de fichajes ({shortlistPlayers.length})
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Seguimiento personalizado: puedes ojear o negociar directamente desde aquí
                  </p>
                </div>
                {shortlistAlerts.length > 0 && (
                  <span className="text-[11px] text-emerald-300">
                    {shortlistAlerts.length} alerta(s) activa(s)
                  </span>
                )}
              </div>
              {shortlistPlayers.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  Aún no agregas jugadores a tu Lista de fichajes. Marca el ícono de marcador en los reportes o en el Buscador General.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">{shortlistPlayers.map(renderPlayerRow)}</div>
              )}
            </div>

            {/* Automatic Scout Recommendations */}
            <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-medium text-white">
                    Recomendados por tus ojeadores ({autoScoutPlayers.length})
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Filtrados según tus instrucciones y afinidad con {activeStyle.label}. El OVR exacto se revela al ojear.
                  </p>
                </div>
              </div>
              {autoScoutPlayers.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  Ningún jugador coincide con estas instrucciones de ojeo. Amplía los filtros para recibir más informes.
                </div>
              ) : (
                <div>{autoScoutPlayers.map(renderPlayerRow)}</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ────────── SUB-TAB 2: BUSCADOR GENERAL (Strict Fog of War) ────────── */}
      {subTab === 'buscador' && (
        <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
          <div className="p-4 border-b border-white/[0.08] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar nombre, club o carrera..."
                className="lg:col-span-2 min-h-[38px] rounded-lg bg-[#111117] border border-white/[0.1] px-3 text-xs text-white placeholder:text-zinc-500"
              />
              <select
                value={posFilter}
                onChange={(e) => setPosFilter(e.target.value)}
                aria-label="Filtrar por posición"
                className="min-h-[38px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-xs text-white"
              >
                <option value="ALL">Todas las pos.</option>
                {positions.map((pos) => (
                  <option key={pos} value={pos}>{pos}</option>
                ))}
              </select>
              <select
                value={careerFilter}
                onChange={(e) => setCareerFilter(e.target.value)}
                aria-label="Filtrar por carrera"
                className="min-h-[38px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-xs text-white"
              >
                <option value="ALL">Todas las carreras</option>
                {careerOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                aria-label="Filtrar por equipo"
                className="min-h-[38px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-xs text-white"
              >
                <option value="ALL">Todos los equipos</option>
                <option value="FREE_AGENT">Agentes Libres</option>
                {state.clubs
                  .filter((c) => c.id !== state.userClubId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
              </select>
              <div className="flex items-center gap-1.5">
                <EditableNumberInput
                  min={16}
                  max={maxAge}
                  ariaLabel="Edad mínima"
                  value={minAge}
                  onCommit={(raw) => {
                    const n = Number(raw);
                    if (raw.trim() && Number.isFinite(n)) {
                      setMinAge(Math.max(16, Math.min(maxAge, Math.round(n))));
                    }
                  }}
                  className="w-full min-h-[38px] rounded-lg bg-[#111117] border border-white/[0.1] px-2 font-mono text-xs text-white tabular-nums"
                />
                <span className="text-zinc-500 text-xs">–</span>
                <EditableNumberInput
                  min={minAge}
                  max={35}
                  ariaLabel="Edad máxima"
                  value={maxAge}
                  onCommit={(raw) => {
                    const n = Number(raw);
                    if (raw.trim() && Number.isFinite(n)) {
                      setMaxAge(Math.max(minAge, Math.min(35, Math.round(n))));
                    }
                  }}
                  className="w-full min-h-[38px] rounded-lg bg-[#111117] border border-white/[0.1] px-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOnlyFreeAgents((v) => !v);
                    setOnlyPreContract(false);
                  }}
                  className={`min-h-[30px] px-3 rounded-md border cursor-pointer ${
                    onlyFreeAgents
                      ? 'bg-[#707ef9]/20 border-[#707ef9] text-white'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                  }`}
                >
                  Libres ({quickFilterCounts.free})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyPreContract((v) => !v);
                    setOnlyFreeAgents(false);
                  }}
                  className={`min-h-[30px] px-3 rounded-md border cursor-pointer ${
                    onlyPreContract
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                  }`}
                >
                  Último año ({quickFilterCounts.expiring})
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyBargains((v) => !v)}
                  className={`min-h-[30px] px-3 rounded-md border cursor-pointer ${
                    onlyBargains
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                  }`}
                  title="Ojeados con valor de mercado por debajo del 82% de su valor estimado"
                >
                  Ganga ({quickFilterCounts.bargains})
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyCanteraEligible((v) => !v)}
                  className={`min-h-[30px] px-3 rounded-md border cursor-pointer ${
                    onlyCanteraEligible
                      ? 'bg-violet-500/20 border-violet-400/50 text-violet-200'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                  }`}
                >
                  Sub-21 / Cantera ({quickFilterCounts.cantera})
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyUfroSelected((v) => !v)}
                  className={`min-h-[30px] px-3 rounded-md border cursor-pointer ${
                    onlyUfroSelected
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                  }`}
                >
                  Sel. UFRO ({quickFilterCounts.ufro})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-zinc-500">Ordenar:</span>
                {(
                  [
                    ['fit', 'Estilo'],
                    ['ovr', 'OVR est.'],
                    ['potential', 'Pot. est.'],
                    ['marketValue', 'Valor'],
                    ['age', 'Edad'],
                    ['name', 'Nombre'],
                  ] as Array<[TransferSortKey, string]>
                ).map(([key, label]) => {
                  const active = sortKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                        else {
                          setSortKey(key);
                          setSortDir(key === 'name' || key === 'age' ? 'asc' : 'desc');
                        }
                      }}
                      className={`min-h-[28px] px-2.5 rounded-md text-[11px] border inline-flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-white text-[#050507] border-white'
                          : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                      }`}
                    >
                      {label}
                      {active && (sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-[11px] text-zinc-500">
              Los jugadores aún no ojeados muestran un rango estimado de OVR y potencial. Envíalos a tus ojeadores o agrégalos a tu Lista de fichajes para conocer su media real.
            </p>
          </div>

          <div className="max-h-[540px] overflow-y-auto">
            {searchResults.length === 0 ? (
              <p className="text-center py-10 text-xs text-zinc-500">
                No se encontraron jugadores con esos filtros.
              </p>
            ) : (
              searchResults.map(renderPlayerRow)
            )}
          </div>
        </div>
      )}

      {/* ────────── SUB-TAB 3: CANTERA & FILIAL B (3ª DIVISIÓN) ────────── */}
      {subTab === 'cantera' && (
        <DtYouthAcademyPanel
          state={state}
          onPromoteYouth={onPromoteYouth}
          onOpenMechones={onOpenMechones}
          onNotice={triggerNotice}
        />
      )}

      {/* Interactive Multi-Factor 2-Step Negotiation Modal */}
      {targetPlayer && (() => {
        const modalScout = getPlayerScoutDisplay(state, targetPlayer);
        const modalExact = getPlayerScoutLevel(state, targetPlayer) === 2;
        const modalFit = computePlayerPlayStyleFit(targetPlayer, userClub?.tactics.playStyleId);
        return (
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
                    <p className="text-[11px] text-zinc-400 truncate font-mono tabular-nums">
                      {targetPlayer.name} · {targetPlayer.position} ·{' '}
                      {modalExact ? `OVR ${modalScout.ovrLabel}` : `OVR est. ${modalScout.ovrLabel}`} ·{' '}
                      {targetPlayer.age} años · Estilo {modalFit.score}%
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
                    aria-label="Cerrar negociación"
                    className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
                <div className="max-h-44 overflow-y-auto space-y-2 rounded-xl bg-[#08080c] border border-white/[0.06] p-3">
                  {chatLog.map((entry, idx) => (
                    <div key={idx} className={`flex ${entry.from === 'DT' ? 'justify-end' : 'justify-start'}`}>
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
                          <EditableNumberInput
                            min={10_000}
                            ariaLabel="Monto fijo de traspaso"
                            value={offerFee}
                            onCommit={(raw) => {
                              const val = Number(raw);
                              if (raw.trim() && Number.isFinite(val)) setOfferFee(Math.max(10_000, Math.round(val)));
                            }}
                            className="w-32 min-h-[38px] rounded-lg bg-[#08080c] border border-white/[0.12] px-2.5 text-xs font-mono text-white tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => setOfferFee((f) => Math.max(10_000, f - 10_000))}
                            aria-label="Restar 10 mil"
                            className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setOfferFee((f) => f + 10_000)}
                            aria-label="Sumar 10 mil"
                            className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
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
                            Igualar ({formatClp(lastClubCounter)})
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2">
                        <p className="text-[11px] text-zinc-400">% Futura venta al club</p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[0, 10, 15, 20].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => setSellOnPct(pct)}
                              className={`min-h-[32px] rounded-lg text-xs font-mono border cursor-pointer ${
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
                        <p className="text-[11px] text-zinc-400">Bono por objetivos</p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 15_000, 30_000].map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setBonusFee(b)}
                              className={`min-h-[32px] rounded-lg text-[11px] font-mono border cursor-pointer ${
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

                    {swapCandidates.length > 0 && (
                      <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-1.5">
                        <span className="text-[11px] text-[#a5b0ff]">Incluir jugador en trueque (opcional)</span>
                        <select
                          value={swapPlayerId}
                          onChange={(e) => setSwapPlayerId(e.target.value)}
                          className="w-full min-h-[36px] rounded-lg bg-[#08080c] border border-white/[0.12] px-3 text-xs text-white"
                        >
                          <option value="">Sin trueque (solo efectivo)</option>
                          {swapCandidates.map((cand) => (
                            <option key={cand.id} value={cand.id}>
                              {cand.position} · {cand.name} (OVR {cand.ovr} · ~{formatClp(Math.round(cand.marketValue * 0.92))})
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
                          className="min-h-[38px] px-3.5 rounded-lg border border-amber-400/40 bg-amber-500/10 text-amber-200 text-xs font-medium cursor-pointer"
                        >
                          Pagar cláusula ({formatClp(targetPlayer.releaseClause)})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleClubOffer(offerFee)}
                        className="ml-auto min-h-[40px] px-5 rounded-lg bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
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
                          <EditableNumberInput
                            min={15_000}
                            ariaLabel="Salario semestral"
                            value={offerSalary}
                            onCommit={(raw) => {
                              const val = Number(raw);
                              if (raw.trim() && Number.isFinite(val)) setOfferSalary(Math.max(15_000, Math.round(val)));
                            }}
                            className="w-28 min-h-[36px] rounded-lg bg-[#08080c] border border-white/[0.12] px-2.5 text-xs font-mono text-white tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => setOfferSalary((s) => Math.max(15_000, s - 5_000))}
                            aria-label="Restar 5 mil"
                            className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setOfferSalary((s) => s + 5_000)}
                            aria-label="Sumar 5 mil"
                            className="w-9 h-9 rounded-lg bg-[#0c0c10] border border-white/[0.1] flex items-center justify-center text-white cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-zinc-400">Rol prometido en el plantel</p>
                        {userClub && (
                          <span className="text-[11px] text-[#c8ceff]">
                            Rol esperado:{' '}
                            <strong className="font-medium text-white">
                              {computeExpectedPlayerRole({
                                player: targetPlayer,
                                targetClub: userClub,
                                clubSquadOvrs: userSquad.map((pl) => pl.ovr),
                              })}
                            </strong>
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(['Estrella', 'Titular', 'Rotación', 'Promesa'] as DtPlayerRole[]).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setOfferRole(r)}
                            className={`min-h-[36px] rounded-lg text-xs border cursor-pointer ${
                              offerRole === r
                                ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                                : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2">
                        <p className="text-[11px] text-zinc-400">Duración del contrato</p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[1, 2, 3, 4].map((yr) => (
                            <button
                              key={yr}
                              type="button"
                              onClick={() => setContractYears(yr)}
                              className={`min-h-[32px] rounded-lg text-xs font-mono border cursor-pointer ${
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
                        <p className="text-[11px] text-zinc-400">Bono de firma</p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[0, 10_000, 20_000, 35_000].map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setSigningBonus(b)}
                              className={`min-h-[32px] rounded-lg text-[11px] font-mono border cursor-pointer ${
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-1.5">
                        <p className="text-[11px] text-zinc-400">Bono Playoffs</p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 15_000, 30_000].map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setPlayoffsBonus(b)}
                              className={`min-h-[30px] rounded-lg text-[11px] font-mono border cursor-pointer ${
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
                      <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-1.5">
                        <p className="text-[11px] text-zinc-400">Bono Título</p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 25_000, 50_000].map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setTitleBonus(b)}
                              className={`min-h-[30px] rounded-lg text-[11px] font-mono border cursor-pointer ${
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

                    <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-zinc-400">Destino de inscripción</p>
                        <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                          Cantera {(state.youthAcademy ?? []).length}/8
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTransferDestination('FIRST_TEAM')}
                          className={`min-h-[34px] rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                            transferDestination === 'FIRST_TEAM'
                              ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                              : 'bg-[#08080c] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Plantel Principal
                        </button>
                        <button
                          type="button"
                          disabled={(state.youthAcademy ?? []).length >= 8}
                          onClick={() => setTransferDestination('CANTERA')}
                          className={`min-h-[34px] rounded-lg text-[11px] font-medium border cursor-pointer transition-colors disabled:opacity-40 ${
                            transferDestination === 'CANTERA'
                              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                              : 'bg-[#08080c] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {userClub && (userClub.divisionLevel === 1 || userClub.divisionLevel === 2)
                            ? 'Cantera / Filial B'
                            : 'Cantera'}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                        Desembolso hoy:{' '}
                        <strong className="text-white">
                          {formatClp((isPreContractMode ? 0 : agreedFee) + signingBonus)}
                        </strong>
                      </p>
                      <button
                        type="button"
                        onClick={handlePlayerOffer}
                        className="min-h-[40px] px-5 rounded-lg bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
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
                      className="min-h-[38px] px-5 rounded-lg bg-white text-[#050507] text-xs font-medium cursor-pointer"
                    >
                      Cerrar
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {compareTargetId && (
        <DtPlayerCompareModal
          players={state.players}
          clubs={state.clubs}
          userClubId={state.userClubId}
          initialPlayerAId={compareTargetId}
          initialPlayerBId={
            state.players.find((pl) => pl.teamId === state.userClubId)?.id
          }
          onClose={() => setCompareTargetId(null)}
        />
      )}
    </div>
  );
}
