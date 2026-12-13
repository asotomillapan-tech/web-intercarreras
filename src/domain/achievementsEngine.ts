import type {
  AppUserProfile,
  ChampionshipMvpVoteRecord,
  DisciplineId,
  Match,
  MvpVoteRecord,
  Player,
  Team,
  TotyBallotRecord,
} from '../types/tournament.ts';
import { computePlayerAttendanceSummary } from './attendanceEngine.ts';
import { DISCIPLINE_MAP } from '../data/ufroSeed.ts';

export type AchievementTier = 'gold' | 'indigo' | 'emerald' | 'neutral';

export type AchievementIconKey =
  | 'trophy'
  | 'flame'
  | 'check'
  | 'shield'
  | 'star'
  | 'layers'
  | 'qr'
  | 'award'
  | 'heart';

export interface ProfileAchievement {
  id: string;
  title: string;
  description: string;
  metricLabel: string;
  tier: AchievementTier;
  icon: AchievementIconKey;
  earned: boolean;
}

function getFinalWinnerTeamId(match: Match): string | null {
  if (match.status !== 'FINALIZADO' || match.fase !== 'Final') return null;
  if (match.homeScore > match.awayScore) return match.homeTeamId;
  if (match.awayScore > match.homeScore) return match.awayTeamId;
  if (match.penaltyScore) {
    if (match.penaltyScore.home > match.penaltyScore.away) return match.homeTeamId;
    if (match.penaltyScore.away > match.penaltyScore.home) return match.awayTeamId;
  }
  return null;
}

/**
 * Computes automatic, data-backed achievements for a player across all their
 * registered participations and tournament matches.
 */
export function computePlayerAchievements(params: {
  player: Player;
  participations?: Array<{ player: Player; disciplineId: DisciplineId; team?: Team }>;
  allMatches: Match[];
  allPlayers?: Player[];
  mvpVotes?: MvpVoteRecord[];
}): ProfileAchievement[] {
  const { player, participations, allMatches, allPlayers = [], mvpVotes = [] } = params;
  const records =
    participations && participations.length > 0
      ? participations.map((p) => p.player)
      : [player];

  const playerIds = new Set(records.map((r) => r.id));
  const teamIds = new Set(records.map((r) => r.teamId));
  const disciplines = new Set(records.map((r) => r.disciplineId));

  const achievements: ProfileAchievement[] = [];

  // 1. Campeón / Bicampeón (won official Final match with any of their teams)
  let championshipCount = 0;
  for (const m of allMatches) {
    const winnerId = getFinalWinnerTeamId(m);
    if (winnerId && teamIds.has(winnerId)) {
      championshipCount += 1;
    }
  }
  if (championshipCount >= 1) {
    achievements.push({
      id: championshipCount >= 2 ? 'bicampeon' : 'campeon',
      title: championshipCount >= 2 ? 'Multicampeón UFRO' : 'Campeón Intercarreras',
      description:
        championshipCount >= 2
          ? 'Integrante de planteles ganadores en múltiples finales oficiales.'
          : 'Integrante de plantel campeón en final oficial del campeonato.',
      metricLabel: `${championshipCount} título${championshipCount > 1 ? 's' : ''}`,
      tier: 'gold',
      icon: 'trophy',
      earned: true,
    });
  }

  // 2. Asistencia Perfecta (>= 2 registered team matches & 100% attendance)
  let bestAttended = 0;
  let bestRegistered = 0;
  let perfectAttendance = false;
  for (const rec of records) {
    const att = computePlayerAttendanceSummary(allMatches, rec.id, rec.teamId);
    if (att.registeredTeamMatches > bestRegistered) {
      bestRegistered = att.registeredTeamMatches;
      bestAttended = att.attendedMatches;
    }
    if (att.registeredTeamMatches >= 2 && att.attendanceRate === 100) {
      perfectAttendance = true;
      bestRegistered = att.registeredTeamMatches;
      bestAttended = att.attendedMatches;
      break;
    }
  }
  if (perfectAttendance) {
    achievements.push({
      id: 'asistencia-perfecta',
      title: 'Asistencia Perfecta',
      description: 'Presente en todos los controles oficiales registrados para su equipo.',
      metricLabel: `${bestAttended}/${bestRegistered} PJ`,
      tier: 'emerald',
      icon: 'check',
      earned: true,
    });
  }

  // 3. Goleador / Anotador Destacado (top-3 in discipline OR high output threshold)
  let bestScorerLabel: string | null = null;
  let isTopDisciplineScorer = false;
  for (const rec of records) {
    const sport = DISCIPLINE_MAP[rec.disciplineId]?.sportType ?? 'futbol7';
    const scoreVal = sport === 'futbol7' ? rec.stats.goles : rec.stats.puntos;
    const minThreshold = sport === 'futbol7' ? 3 : 20;
    if (scoreVal <= 0) continue;

    if (allPlayers.length > 0) {
      const sameDisc = allPlayers
        .filter((p) => p.disciplineId === rec.disciplineId)
        .map((p) => (sport === 'futbol7' ? p.stats.goles : p.stats.puntos))
        .sort((a, b) => b - a);
      const top3Cutoff = sameDisc[Math.min(2, Math.max(0, sameDisc.length - 1))] ?? 0;
      if (scoreVal >= top3Cutoff && scoreVal >= (sport === 'futbol7' ? 2 : 12)) {
        isTopDisciplineScorer = true;
        bestScorerLabel =
          sport === 'futbol7' ? `${scoreVal} goles` : `${scoreVal} pts`;
        break;
      }
    }

    if (scoreVal >= minThreshold && !bestScorerLabel) {
      bestScorerLabel = sport === 'futbol7' ? `${scoreVal} goles` : `${scoreVal} pts`;
    }
  }
  if (bestScorerLabel) {
    achievements.push({
      id: 'anotador-destacado',
      title: isTopDisciplineScorer ? 'Podio de Anotación' : 'Anotador Destacado',
      description: isTopDisciplineScorer
        ? 'Entre los 3 máximos anotadores oficiales de su disciplina.'
        : 'Producción ofensiva destacada en la temporada oficial.',
      metricLabel: bestScorerLabel,
      tier: isTopDisciplineScorer ? 'gold' : 'indigo',
      icon: 'flame',
      earned: true,
    });
  }

  // 4. Invicto en Fase de Grupos (>= 2 finalized group matches, 0 losses)
  let undefeatedGroupMatches = 0;
  for (const teamId of teamIds) {
    const groupMatches = allMatches.filter(
      (m) =>
        m.status === 'FINALIZADO' &&
        m.fase === 'Grupos' &&
        (m.homeTeamId === teamId || m.awayTeamId === teamId)
    );
    if (groupMatches.length < 2) continue;
    const lostAny = groupMatches.some((m) =>
      m.homeTeamId === teamId ? m.homeScore < m.awayScore : m.awayScore < m.homeScore
    );
    if (!lostAny && groupMatches.length > undefeatedGroupMatches) {
      undefeatedGroupMatches = groupMatches.length;
    }
  }
  if (undefeatedGroupMatches >= 2) {
    achievements.push({
      id: 'invicto-grupos',
      title: 'Invicto en Grupos',
      description: 'Completó sus encuentros de fase de grupos sin conocer la derrota.',
      metricLabel: `${undefeatedGroupMatches} partidos invicto`,
      tier: 'emerald',
      icon: 'shield',
      earned: true,
    });
  }

  // 5. Figura MVP (votes received in match MVP voting)
  const votesReceived = mvpVotes.filter((v) => playerIds.has(v.playerId)).length;
  if (votesReceived >= 1) {
    achievements.push({
      id: 'figura-mvp',
      title: 'Figura MVP',
      description: 'Reconocido por la comunidad en votaciones de Mejor Jugador del Partido.',
      metricLabel: `${votesReceived} voto${votesReceived > 1 ? 's' : ''} MVP`,
      tier: 'indigo',
      icon: 'star',
      earned: true,
    });
  }

  // 6. Multidisciplina UFRO (plays in >= 2 disciplines)
  if (disciplines.size >= 2) {
    achievements.push({
      id: 'multidisciplina',
      title: 'Multidisciplina UFRO',
      description: 'Compite oficialmente en más de una disciplina del campeonato.',
      metricLabel: `${disciplines.size} disciplinas`,
      tier: 'indigo',
      icon: 'layers',
      earned: true,
    });
  }

  // 7. Seleccionado UFRO
  if (records.some((r) => r.esSeleccionadoUfro)) {
    achievements.push({
      id: 'seleccionado-ufro',
      title: 'Selección UFRO',
      description: 'Deportista con registro oficial de Selección Universitaria UFRO.',
      metricLabel: 'Rama oficial',
      tier: 'indigo',
      icon: 'award',
      earned: true,
    });
  }

  // 8. Credencial QR Lista (has uploaded official identity photo)
  if (records.some((r) => Boolean(r.fotografia && r.fotografia.trim().length > 0))) {
    achievements.push({
      id: 'credencial-lista',
      title: 'Credencial Verificada',
      description: 'Fotografía oficial cargada para validación rápida en check-in QR.',
      metricLabel: 'Foto activa',
      tier: 'neutral',
      icon: 'qr',
      earned: true,
    });
  }

  return achievements;
}

/**
 * Computes community engagement badges for the signed-in user's Account view.
 */
export function computeUserCommunityAchievements(params: {
  user: AppUserProfile;
  mvpVotes: MvpVoteRecord[];
  totyBallots: TotyBallotRecord[];
  championshipMvpVotes: ChampionshipMvpVoteRecord[];
  hasLinkedPlayer: boolean;
}): ProfileAchievement[] {
  const { user, mvpVotes, totyBallots, championshipMvpVotes, hasLinkedPlayer } = params;
  const out: ProfileAchievement[] = [];

  const myMvpVotes = mvpVotes.filter((v) => v.voterUid === user.uid).length;
  const myTotyVotes = totyBallots.filter((b) => b.voterUid === user.uid).length;
  const myChampVotes = championshipMvpVotes.filter((v) => v.voterUid === user.uid).length;
  const totalVotes = myMvpVotes + myTotyVotes + myChampVotes;

  if (hasLinkedPlayer) {
    out.push({
      id: 'perfil-vinculado',
      title: 'Deportista Vinculado',
      description: 'Cuenta oficial enlazada con tu ficha de jugador Intercarreras.',
      metricLabel: 'Panel activo',
      tier: 'emerald',
      icon: 'check',
      earned: true,
    });
  }

  if (totalVotes >= 1) {
    out.push({
      id: 'hincha-votante',
      title: totalVotes >= 5 ? 'Voz del Campeonato' : 'Votante Oficial',
      description: 'Participación verificada en votaciones MVP y Equipo del Torneo.',
      metricLabel: `${totalVotes} voto${totalVotes > 1 ? 's' : ''}`,
      tier: totalVotes >= 5 ? 'gold' : 'indigo',
      icon: 'star',
      earned: true,
    });
  }

  if (user.favoriteTeamIds.length >= 1) {
    out.push({
      id: 'hincha-activo',
      title: 'Hincha Activo',
      description: 'Sigues equipos oficiales con alertas de calendario y resultados.',
      metricLabel: `${user.favoriteTeamIds.length} equipo${user.favoriteTeamIds.length > 1 ? 's' : ''}`,
      tier: 'neutral',
      icon: 'heart',
      earned: true,
    });
  }

  return out;
}
