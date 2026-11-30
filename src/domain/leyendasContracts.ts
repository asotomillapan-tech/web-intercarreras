import type {
  LeyendasClub,
  LeyendasTransferOffer,
} from './leyendasEngine';

export type ContractPromiseKind =
  | 'CAPITANIA'
  | 'TITULARIDAD_S2'
  | 'PELEAR_PUESTO'
  | 'PROYECTO_ASCENSO';

export interface LeyendasContractPromise {
  id: string;
  kind: ContractPromiseKind;
  clubName: string;
  label: string;
  conditionText: string;
  rewardText: string;
  signedYear: number;
  targetOvr?: number;
  requiresSemifinalOrTitle?: boolean;
  requiresPromotion?: boolean;
  hypeBonusOnSuccess: number;
  xpBonusOnSuccess: number;
  status: 'ACTIVA' | 'CUMPLIDA' | 'INCUMPLIDA';
}

export interface LeyendasScholarshipStatus {
  active: boolean;
  appliedThisYear: boolean;
  warningStrikes: number; // 0 = ok, 1 = aviso oficial, 2 = revocada
  obligationSummary: string;
}

export function createInitialScholarshipStatus(hasScholarship: boolean): LeyendasScholarshipStatus {
  return {
    active: hasScholarship,
    appliedThisYear: hasScholarship,
    warningStrikes: 0,
    obligationSummary:
      'Exige mantener notas ≥ 4.8 y OVR ≥ 76 o representar a la UFRO en LDES/CNU.',
  };
}

export function canApplyForSportsScholarship(params: {
  ovr: number;
  gpa: number;
  hasScholarship: boolean;
  appliedThisYear?: boolean;
}): {
  eligible: boolean;
  reason: string;
} {
  if (params.hasScholarship) {
    return {
      eligible: false,
      reason: 'Ya cuentas con Beca Deportiva UFRO vigente.',
    };
  }
  if (params.appliedThisYear) {
    return {
      eligible: false,
      reason: 'Ya postulaste este año académico. El próximo semestre se abre nueva convocatoria.',
    };
  }
  if (params.ovr < 74) {
    return {
      eligible: false,
      reason: `Necesitas al menos 74 OVR deportivo para postular (actual: ${params.ovr}).`,
    };
  }
  if (params.gpa < 4.7) {
    return {
      eligible: false,
      reason: 'Necesitas promedio académico al día (sin riesgo de ramo crítico) para postular.',
    };
  }
  return {
    eligible: true,
    reason: 'Cumples los requisitos UFRO: alivia la carga de notas (-30% impacto) y suma +14 XP/sem.',
  };
}

export function applyForSportsScholarship(params: {
  ovr: number;
  gpa: number;
  caps: number;
  rng?: () => number;
}): {
  approved: boolean;
  headline: string;
  detail: string;
  hypeDelta: number;
} {
  const rng = params.rng ?? Math.random;
  const chance = Math.min(
    0.96,
    0.58 + Math.max(0, params.ovr - 74) * 0.025 + Math.max(0, params.gpa - 4.8) * 0.14 + (params.caps > 0 ? 0.12 : 0)
  );
  const approved = rng() < chance;
  if (approved) {
    return {
      approved: true,
      headline: '¡Beca Deportiva UFRO aprobada!',
      detail:
        'La Dirección de Deportes UFRO aprobó tu beca: reduce la presión académica (-30% caída de notas) y suma +14 XP por semestre, a cambio de mantener rendimiento ≥ 76 OVR o jugar por la Selección.',
      hypeDelta: 8,
    };
  }
  return {
    approved: false,
    headline: 'Postulación en lista de espera',
    detail:
      'Hubo alta demanda de cupos este año. Sube tu OVR o suma citaciones en LDES/CNU para asegurarla en la siguiente convocatoria.',
    hypeDelta: 0,
  };
}

export function evaluateScholarshipAnnualRenewal(params: {
  status: LeyendasScholarshipStatus;
  ovr: number;
  gpa: number;
  playedSeleccionThisYear: boolean;
}): {
  nextStatus: LeyendasScholarshipStatus;
  note: string | null;
  lostScholarship: boolean;
} {
  if (!params.status.active) {
    return {
      nextStatus: { ...params.status, appliedThisYear: false },
      note: null,
      lostScholarship: false,
    };
  }

  const meetsAcademic = params.gpa >= 4.75;
  const meetsSport = params.ovr >= 76 || params.playedSeleccionThisYear;

  if (meetsAcademic && meetsSport) {
    return {
      nextStatus: {
        ...params.status,
        active: true,
        appliedThisYear: false,
        warningStrikes: 0,
      },
      note: 'Beca Deportiva UFRO renovada automáticamente por cumplir exigencias deportivas y académicas.',
      lostScholarship: false,
    };
  }

  const strikes = params.status.warningStrikes + 1;
  if (strikes >= 2) {
    return {
      nextStatus: {
        ...params.status,
        active: false,
        appliedThisYear: false,
        warningStrikes: 0,
      },
      note: 'Beca Deportiva UFRO revocada tras no cumplir la exigencia anual de rendimiento/notas.',
      lostScholarship: true,
    };
  }

  return {
    nextStatus: {
      ...params.status,
      active: true,
      appliedThisYear: false,
      warningStrikes: 1,
    },
    note: 'Aviso Beca Deportiva UFRO: debes sostener notas al día y nivel ≥ 76 OVR o jugar LDES/CNU para renovarla el próximo año.',
    lostScholarship: false,
  };
}

/**
 * Generates an enforceable contract promise for a transfer offer.
 */
export function buildContractPromiseForOffer(params: {
  offer: LeyendasTransferOffer;
  playerOvr: number;
  year: number;
}): LeyendasContractPromise {
  const { offer, playerOvr, year } = params;
  const club = offer.club;

  if (offer.tag === 'MISMA CARRERA' || offer.rolePromise === 'Estrella del Plantel') {
    return {
      id: `prom-cap-${club.id}-${year}`,
      kind: 'CAPITANIA',
      clubName: club.name,
      label: 'Promesa de Capitanía',
      conditionText: 'Llevar al plantel al menos a Semifinales o conquistar una copa este año.',
      rewardText: '+42 XP · +12 Hinchada',
      signedYear: year,
      requiresSemifinalOrTitle: true,
      hypeBonusOnSuccess: 12,
      xpBonusOnSuccess: 42,
      status: 'ACTIVA',
    };
  }

  if (offer.tag === 'SALTO DE DIVISIÓN') {
    return {
      id: `prom-tit-${club.id}-${year}`,
      kind: 'TITULARIDAD_S2',
      clubName: club.name,
      label: 'Titularidad Garantizada en Playoffs',
      conditionText: `Responder al salto a ${club.div} alcanzando OVR ≥ ${Math.min(95, playerOvr + 1)} y clasificando a fase final.`,
      rewardText: '+48 XP · +10 Hinchada',
      signedYear: year,
      targetOvr: Math.min(95, playerOvr + 1),
      requiresSemifinalOrTitle: true,
      hypeBonusOnSuccess: 10,
      xpBonusOnSuccess: 48,
      status: 'ACTIVA',
    };
  }

  if (club.ovr >= playerOvr + 3) {
    return {
      id: `prom-fight-${club.id}-${year}`,
      kind: 'PELEAR_PUESTO',
      clubName: club.name,
      label: 'Competir por el Puesto en un Grande',
      conditionText: `Subir al menos a ${Math.min(96, playerOvr + 2)} OVR para ganarte la titularidad indiscutida.`,
      rewardText: '+55 XP · +9 Hinchada',
      signedYear: year,
      targetOvr: Math.min(96, playerOvr + 2),
      hypeBonusOnSuccess: 9,
      xpBonusOnSuccess: 55,
      status: 'ACTIVA',
    };
  }

  return {
    id: `prom-asc-${club.id}-${year}`,
    kind: 'PROYECTO_ASCENSO',
    clubName: club.name,
    label: 'Líder del Proyecto Competitivo',
    conditionText: `Superar los ${Math.min(95, playerOvr + 1)} OVR o ganar un título defendiendo a ${club.name}.`,
    rewardText: '+36 XP · +8 Hinchada',
    signedYear: year,
    targetOvr: Math.min(95, playerOvr + 1),
    hypeBonusOnSuccess: 8,
    xpBonusOnSuccess: 36,
    status: 'ACTIVA',
  };
}

export function evaluateContractPromiseAtYearEnd(params: {
  promise: LeyendasContractPromise | null | undefined;
  currentClub: LeyendasClub;
  playerOvr: number;
  reachedSemifinalOrBetter: boolean;
  wonAnyTrophyThisYear: boolean;
  promotedThisYear: boolean;
}): {
  resolved: LeyendasContractPromise | null;
  fulfilled: boolean;
  xpBonus: number;
  hypeDelta: number;
  headline: string;
  detail: string;
} | null {
  const { promise } = params;
  if (!promise || promise.status !== 'ACTIVA') return null;
  if (promise.clubName !== params.currentClub.name) return null;

  let fulfilled = false;
  if (promise.kind === 'CAPITANIA') {
    fulfilled = params.reachedSemifinalOrBetter || params.wonAnyTrophyThisYear;
  } else if (promise.kind === 'TITULARIDAD_S2') {
    fulfilled =
      params.reachedSemifinalOrBetter &&
      params.playerOvr >= (promise.targetOvr ?? 0);
  } else if (promise.kind === 'PELEAR_PUESTO') {
    fulfilled = params.playerOvr >= (promise.targetOvr ?? 0) || params.wonAnyTrophyThisYear;
  } else {
    fulfilled =
      params.playerOvr >= (promise.targetOvr ?? 0) ||
      params.wonAnyTrophyThisYear ||
      params.promotedThisYear;
  }

  if (fulfilled) {
    return {
      resolved: { ...promise, status: 'CUMPLIDA' },
      fulfilled: true,
      xpBonus: promise.xpBonusOnSuccess,
      hypeDelta: promise.hypeBonusOnSuccess,
      headline: `¡Promesa cumplida en ${promise.clubName}!`,
      detail: `Cumpliste "${promise.label}" y la dirigencia junto a la hinchada celebran tu fichaje (${promise.rewardText}).`,
    };
  }

  return {
    resolved: { ...promise, status: 'INCUMPLIDA' },
    fulfilled: false,
    xpBonus: -12,
    hypeDelta: -7,
    headline: `Promesa pendiente en ${promise.clubName}`,
    detail: `No se alcanzó el objetivo de "${promise.label}" este año; el camarín espera revancha la próxima temporada.`,
  };
}
