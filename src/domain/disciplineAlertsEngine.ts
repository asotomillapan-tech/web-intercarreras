import type { Match, Player } from '../types/tournament.ts';

export type DisciplineAlertSeverity = 'suspended' | 'warning';

export interface PlayerDisciplineAlert {
  playerId: string;
  playerName: string;
  teamId: string;
  dorsal: number;
  yellowCards: number;
  redCards: number;
  severity: DisciplineAlertSeverity;
  shortBadge: string;
  reason: string;
}

function parseSortableMatchTimestamp(match: Match): number {
  const rawDate = (match.fecha || '').trim();
  const time = (match.hora || '00:00').trim();
  let isoDate = rawDate;
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(rawDate);
  if (dmy) {
    isoDate = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const ms = Date.parse(`${isoDate}T${time.length === 5 ? time : '00:00'}:00`);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Evaluates prior finalized matches of the same discipline to detect:
 * 1) Active automatic suspensions (red card in team's previous finalized match, or 3 accumulated yellows).
 * 2) Players "en capilla" (2 accumulated yellows, 1 card away from automatic suspension).
 *
 * Rules follow UFRO Intercarreras Bases Generales Art. 5 (3 amarillas = 1 fecha; roja = >=1 fecha).
 */
export function computeMatchDisciplineAlerts(params: {
  targetMatch: Match;
  seasonMatches: Match[];
  matchPlayers: Player[];
}): {
  alerts: PlayerDisciplineAlert[];
  byPlayerId: Record<string, PlayerDisciplineAlert>;
} {
  const { targetMatch, seasonMatches, matchPlayers } = params;
  const targetTs = parseSortableMatchTimestamp(targetMatch);

  const relevantTeamIds = new Set([targetMatch.homeTeamId, targetMatch.awayTeamId]);
  const priorFinished = seasonMatches
    .filter(
      (m) =>
        m.id !== targetMatch.id &&
        m.disciplineId === targetMatch.disciplineId &&
        m.status === 'FINALIZADO' &&
        (relevantTeamIds.has(m.homeTeamId) || relevantTeamIds.has(m.awayTeamId)) &&
        (targetTs === 0 || parseSortableMatchTimestamp(m) <= targetTs)
    )
    .sort((a, b) => parseSortableMatchTimestamp(a) - parseSortableMatchTimestamp(b));

  // Track last finalized match per team so we know whether a red card happened in the immediately preceding match
  const lastMatchByTeam = new Map<string, Match>();
  for (const m of priorFinished) {
    if (relevantTeamIds.has(m.homeTeamId)) lastMatchByTeam.set(m.homeTeamId, m);
    if (relevantTeamIds.has(m.awayTeamId)) lastMatchByTeam.set(m.awayTeamId, m);
  }

  // Count cards from match events for each player across prior finished matches
  const eventYellows = new Map<string, number>();
  const eventReds = new Map<string, number>();
  const lastYellowMatchId = new Map<string, string>();
  const lastRedMatchId = new Map<string, string>();

  for (const m of priorFinished) {
    for (const ev of m.events || []) {
      if (!ev.playerId) continue;
      if (ev.type === 'AMARILLA') {
        eventYellows.set(ev.playerId, (eventYellows.get(ev.playerId) ?? 0) + 1);
        lastYellowMatchId.set(ev.playerId, m.id);
      } else if (ev.type === 'ROJA') {
        eventReds.set(ev.playerId, (eventReds.get(ev.playerId) ?? 0) + 1);
        lastRedMatchId.set(ev.playerId, m.id);
      }
    }
  }

  const alerts: PlayerDisciplineAlert[] = [];
  const byPlayerId: Record<string, PlayerDisciplineAlert> = {};

  for (const p of matchPlayers) {
    if (!relevantTeamIds.has(p.teamId)) continue;
    const teamLastMatch = lastMatchByTeam.get(p.teamId);

    const yellowsFromEvents = eventYellows.get(p.id) ?? 0;
    const redsFromEvents = eventReds.get(p.id) ?? 0;

    // Combine event-log count with aggregate player stats (fallback if legacy matches were entered without event logs)
    const totalYellows = Math.max(yellowsFromEvents, p.stats?.tarjetasAmarillas ?? 0);
    const totalReds = Math.max(redsFromEvents, p.stats?.tarjetasRojas ?? 0);

    const redInLastMatch = Boolean(
      teamLastMatch && lastRedMatchId.get(p.id) === teamLastMatch.id
    );
    const hitThreeYellowsInLastMatch = Boolean(
      totalYellows >= 3 &&
        totalYellows % 3 === 0 &&
        (!teamLastMatch ||
          lastYellowMatchId.get(p.id) === teamLastMatch.id ||
          yellowsFromEvents === 0)
    );

    const playerName = `${p.nombre} ${p.apellidoPaterno}`.trim();

    if (redInLastMatch) {
      const alert: PlayerDisciplineAlert = {
        playerId: p.id,
        playerName,
        teamId: p.teamId,
        dorsal: p.dorsal,
        yellowCards: totalYellows,
        redCards: totalReds,
        severity: 'suspended',
        shortBadge: 'SUSPENDIDO (TR)',
        reason: `Expulsado con tarjeta roja en el partido anterior (${totalReds} TR). Verificar cumplimiento de sanción (Art. 5).`,
      };
      alerts.push(alert);
      byPlayerId[p.id] = alert;
    } else if (hitThreeYellowsInLastMatch) {
      const alert: PlayerDisciplineAlert = {
        playerId: p.id,
        playerName,
        teamId: p.teamId,
        dorsal: p.dorsal,
        yellowCards: totalYellows,
        redCards: totalReds,
        severity: 'suspended',
        shortBadge: `SUSPENDIDO (${totalYellows} TA)`,
        reason: `Acumuló ${totalYellows} tarjetas amarillas en la temporada. Corresponde 1 fecha de suspensión automática (Art. 5).`,
      };
      alerts.push(alert);
      byPlayerId[p.id] = alert;
    } else if (totalYellows > 0 && totalYellows % 3 === 2) {
      const alert: PlayerDisciplineAlert = {
        playerId: p.id,
        playerName,
        teamId: p.teamId,
        dorsal: p.dorsal,
        yellowCards: totalYellows,
        redCards: totalReds,
        severity: 'warning',
        shortBadge: `EN CAPILLA (${totalYellows} TA)`,
        reason: `Tiene ${totalYellows} tarjetas amarillas acumuladas: 1 amonestación más implica suspensión automática la próxima fecha.`,
      };
      alerts.push(alert);
      byPlayerId[p.id] = alert;
    }
  }

  alerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'suspended' ? -1 : 1;
    return b.yellowCards - a.yellowCards;
  });

  return { alerts, byPlayerId };
}
