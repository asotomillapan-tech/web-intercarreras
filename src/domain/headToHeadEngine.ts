import { resolveRecordSeason } from './seasonArchiveEngine.ts';
import type { Match, Team } from '../types/tournament.ts';

export interface HeadToHeadMeeting {
  matchId: string;
  season: string;
  fecha: string;
  fase: string;
  cancha: string;
  /** Score of the current match's home team in that historical duel. */
  currentHomeScore: number;
  /** Score of the current match's away team in that historical duel. */
  currentAwayScore: number;
  winner: 'home' | 'away' | 'draw';
}

export interface HeadToHeadScorer {
  playerName: string;
  teamSide: 'home' | 'away';
  value: number;
}

export interface HeadToHeadSummary {
  totalMatches: number;
  homeWins: number;
  draws: number;
  awayWins: number;
  homeScored: number;
  awayScored: number;
  recentMeetings: HeadToHeadMeeting[];
  topScorers: HeadToHeadScorer[];
}

function normIdentity(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function teamsShareIdentity(a: Team | undefined, b: Team | undefined): boolean {
  if (!a || !b) return false;
  if (a.id === b.id) return true;
  if (a.disciplineId !== b.disciplineId) return false;
  const nameA = normIdentity(a.nombre);
  const nameB = normIdentity(b.nombre);
  if (nameA && nameA === nameB) return true;
  const careerA = normIdentity(a.carrera);
  const careerB = normIdentity(b.carrera);
  if (careerA && careerA === careerB) return true;
  return false;
}

function parseDateMs(fecha?: string, hora?: string): number {
  const raw = (fecha || '').trim();
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  const iso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : raw;
  const ms = Date.parse(`${iso}T${(hora || '00:00').trim()}:00`);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Computes multi-season Head-to-Head history between the two teams/careers of a target match,
 * excluding the target match itself unless already finalized (so previews show prior duels).
 */
export function computeHeadToHead(params: {
  targetMatch: Match;
  allMatches: Match[];
  allTeams: Team[];
  fallbackSeason?: string;
}): HeadToHeadSummary {
  const { targetMatch, allMatches, allTeams, fallbackSeason = '2026' } = params;
  const teamMap = new Map(allTeams.map((t) => [t.id, t]));
  const currentHome = teamMap.get(targetMatch.homeTeamId);
  const currentAway = teamMap.get(targetMatch.awayTeamId);

  if (!currentHome || !currentAway) {
    return {
      totalMatches: 0,
      homeWins: 0,
      draws: 0,
      awayWins: 0,
      homeScored: 0,
      awayScored: 0,
      recentMeetings: [],
      topScorers: [],
    };
  }

  const meetings: Array<{
    match: Match;
    flipped: boolean;
    ts: number;
  }> = [];

  for (const m of allMatches) {
    if (m.id === targetMatch.id) continue;
    if (m.status !== 'FINALIZADO') continue;
    if (m.disciplineId !== targetMatch.disciplineId) continue;

    const mHome = teamMap.get(m.homeTeamId);
    const mAway = teamMap.get(m.awayTeamId);
    if (!mHome || !mAway) continue;

    const sameOrder =
      teamsShareIdentity(mHome, currentHome) && teamsShareIdentity(mAway, currentAway);
    const flippedOrder =
      teamsShareIdentity(mHome, currentAway) && teamsShareIdentity(mAway, currentHome);

    if (sameOrder || flippedOrder) {
      meetings.push({
        match: m,
        flipped: !sameOrder && flippedOrder,
        ts: parseDateMs(m.fecha, m.hora),
      });
    }
  }

  meetings.sort((a, b) => b.ts - a.ts);

  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let homeScored = 0;
  let awayScored = 0;

  const scorerCounts = new Map<string, HeadToHeadScorer>();
  const recentMeetings: HeadToHeadMeeting[] = [];

  for (const item of meetings) {
    const { match, flipped } = item;
    const hScore = flipped ? match.awayScore : match.homeScore;
    const aScore = flipped ? match.homeScore : match.awayScore;
    homeScored += hScore;
    awayScored += aScore;

    let winner: 'home' | 'away' | 'draw' = 'draw';
    if (hScore > aScore) {
      winner = 'home';
      homeWins += 1;
    } else if (aScore > hScore) {
      winner = 'away';
      awayWins += 1;
    } else if (match.penaltyScore) {
      const hPen = flipped ? match.penaltyScore.away : match.penaltyScore.home;
      const aPen = flipped ? match.penaltyScore.home : match.penaltyScore.away;
      if (hPen > aPen) {
        winner = 'home';
        homeWins += 1;
      } else if (aPen > hPen) {
        winner = 'away';
        awayWins += 1;
      } else {
        draws += 1;
      }
    } else {
      draws += 1;
    }

    if (recentMeetings.length < 5) {
      recentMeetings.push({
        matchId: match.id,
        season: resolveRecordSeason(match, fallbackSeason),
        fecha: match.fecha || 'Sin fecha',
        fase: match.fase,
        cancha: match.cancha,
        currentHomeScore: hScore,
        currentAwayScore: aScore,
        winner,
      });
    }

    for (const ev of match.events || []) {
      if (!ev.playerName) continue;
      let pts = 0;
      if (ev.type === 'GOL') pts = 1;
      else if (ev.type === 'PUNTO_1' || ev.type === 'PUNTO_VOLEY' || ev.type === 'ACE') pts = 1;
      else if (ev.type === 'PUNTO_2') pts = 2;
      else if (ev.type === 'PUNTO_3') pts = 3;
      if (pts <= 0) continue;

      const isMatchHome = ev.teamId === match.homeTeamId;
      const side: 'home' | 'away' = flipped ? (isMatchHome ? 'away' : 'home') : isMatchHome ? 'home' : 'away';
      const key = `${side}::${normIdentity(ev.playerName)}`;
      const existing = scorerCounts.get(key);
      if (existing) {
        existing.value += pts;
      } else {
        scorerCounts.set(key, {
          playerName: ev.playerName,
          teamSide: side,
          value: pts,
        });
      }
    }
  }

  const topScorers = Array.from(scorerCounts.values())
    .sort((a, b) => b.value - a.value)
    .slice(0, 4);

  return {
    totalMatches: meetings.length,
    homeWins,
    draws,
    awayWins,
    homeScored,
    awayScored,
    recentMeetings,
    topScorers,
  };
}
