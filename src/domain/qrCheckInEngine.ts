import type { Player } from '../types/tournament.ts';

export const QR_CHECKIN_PREFIX = 'UFRO-CHECKIN:v1:';

export function encodePlayerCheckInPayload(playerId: string): string {
  return `${QR_CHECKIN_PREFIX}${playerId.trim()}`;
}

export function decodePlayerCheckInPayload(raw: string): { playerId: string } | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > 260) return null;

  if (trimmed.startsWith(QR_CHECKIN_PREFIX)) {
    const id = trimmed.slice(QR_CHECKIN_PREFIX.length).trim();
    return id ? { playerId: id } : null;
  }

  // Legacy/alternate JSON payload format support
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { playerId?: unknown; id?: unknown };
      const id =
        typeof parsed.playerId === 'string'
          ? parsed.playerId.trim()
          : typeof parsed.id === 'string'
          ? parsed.id.trim()
          : '';
      return id ? { playerId: id } : null;
    } catch {
      return null;
    }
  }

  // Fallback: direct player ID pasted manually by referee
  if (/^[a-zA-Z0-9._:-]{3,120}$/.test(trimmed)) {
    return { playerId: trimmed };
  }

  return null;
}

export type ScannedPlayerResolution =
  | {
      ok: true;
      player: Player;
      side: 'home' | 'away';
    }
  | {
      ok: false;
      reason: 'invalid_code' | 'not_in_match';
      message: string;
    };

export function resolveScannedPlayerForMatch(params: {
  rawPayload: string;
  homeRoster: Player[];
  awayRoster: Player[];
}): ScannedPlayerResolution {
  const decoded = decodePlayerCheckInPayload(params.rawPayload);
  if (!decoded) {
    return {
      ok: false,
      reason: 'invalid_code',
      message: 'El código escaneado no corresponde a una credencial válida de Intercarreras UFRO.',
    };
  }

  const targetId = decoded.playerId.toLowerCase();
  const homeMatch = params.homeRoster.find((p) => p.id.toLowerCase() === targetId);
  if (homeMatch) {
    return { ok: true, player: homeMatch, side: 'home' };
  }
  const awayMatch = params.awayRoster.find((p) => p.id.toLowerCase() === targetId);
  if (awayMatch) {
    return { ok: true, player: awayMatch, side: 'away' };
  }

  return {
    ok: false,
    reason: 'not_in_match',
    message:
      'El jugador escaneado no figura en la nómina oficial de ninguno de los dos equipos de este encuentro.',
  };
}
