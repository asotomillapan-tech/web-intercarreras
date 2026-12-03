/**
 * Pure crest (escudo) URL, hashing, binary data-URI parsing, and save-preservation helpers.
 *
 * Why this exists:
 * Storing inline base64 PNGs (~85 KB each) inside GET /api/db/core inflates the core JSON
 * payload past localStorage's 2.5 MB compact threshold (which stripped crests from cache)
 * and threatens Vercel's 4.5 MB serverless response limit once ~50+ teams have crests.
 *
 * By exposing each crest at a content-hashed binary endpoint:
 *   /api/db/teams/<teamId>/crest?v=<hash>
 * GET /api/db/core stays ~200 KB forever, localCache never strips crests, and browsers/CDNs
 * cache each crest image immutably while immediately busting cache whenever a crest changes.
 */

export const MAX_STORED_CREST_DATA_URL_LENGTH = 200_000;

const ALLOWED_IMAGE_MIME_MAP: Record<string, string> = {
  png: 'image/png',
  webp: 'image/webp',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  'svg+xml': 'image/svg+xml',
};

/**
 * Deterministic 64-bit (dual FNV-1a 32-bit) hex hash for cache-busting crest query versions.
 * Pure JS, zero Node-only crypto dependencies so it runs identically in browser & server.
 */
export function computeCrestContentHash(raw: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2.slice(0, 4)}`;
}

/**
 * Checks whether a crest URL points to our own backend binary crest proxy endpoint.
 */
export function isTeamCrestProxyUrl(url: string | undefined | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^\/api\/db\/teams\/[^/?#]+\/crest(?:\?.*)?$/i.test(trimmed);
}

/**
 * Checks whether a crest string is safe and renderable in an <img src="..."> element.
 */
export function isRenderableCrestSrc(url: string | undefined | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('data:image/') ||
    /^https?:\/\//i.test(trimmed) ||
    isTeamCrestProxyUrl(trimmed)
  );
}

/**
 * Builds the cache-busted public API URL for a stored team crest.
 */
export function buildTeamCrestApiUrl(teamId: string, rawEscudo: string): string {
  const hash = computeCrestContentHash(rawEscudo);
  return `/api/db/teams/${encodeURIComponent(teamId.trim())}/crest?v=${hash}`;
}

/**
 * Converts a stored Team.escudo value into its lightweight public URL for /api/db/core.
 * - Inline `data:image/...` strings -> `/api/db/teams/<teamId>/crest?v=<hash>`
 * - External `https://...` or already-proxied URLs -> preserved as-is
 * - Empty/invalid strings -> undefined
 */
export function toPublicTeamCrestUrl(
  teamId: string,
  rawEscudo: string | undefined | null
): string | undefined {
  if (typeof rawEscudo !== 'string') return undefined;
  const trimmed = rawEscudo.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:image/')) {
    return buildTeamCrestApiUrl(teamId, trimmed);
  }
  if (/^https?:\/\//i.test(trimmed) || isTeamCrestProxyUrl(trimmed)) {
    return trimmed;
  }
  return undefined;
}

/**
 * Decodes a base64 `data:image/...` crest string into a safe MIME type and raw binary bytes.
 * Returns null if the MIME type is disallowed or the base64 payload is malformed.
 */
export function parseCrestDataUrl(
  dataUrl: string
): { mimeType: string; bytes: Uint8Array } | null {
  if (typeof dataUrl !== 'string') return null;
  const trimmed = dataUrl.trim();
  if (!trimmed || trimmed.length > MAX_STORED_CREST_DATA_URL_LENGTH) return null;

  const match = /^data:image\/(png|webp|jpeg|jpg|svg\+xml);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    trimmed
  );
  if (!match) return null;

  const subtype = match[1].toLowerCase();
  const mimeType = ALLOWED_IMAGE_MIME_MAP[subtype];
  if (!mimeType) return null;

  const cleanBase64 = match[2].replace(/\s+/g, '');
  if (!cleanBase64) return null;

  try {
    if (typeof Buffer !== 'undefined') {
      const buf = Buffer.from(cleanBase64, 'base64');
      if (buf.length === 0) return null;
      return { mimeType, bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) };
    }
    const binary = atob(cleanBase64);
    if (binary.length === 0) return null;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { mimeType, bytes };
  } catch {
    return null;
  }
}

/**
 * Resolves the authoritative `escudo` value to persist in Turso when saving a team.
 *
 * Rules:
 * - If incoming is a proxy URL (`/api/db/teams/.../crest?v=...`), ALWAYS keep `existingEscudo`
 *   so editing unrelated fields (name, group, club, etc.) never replaces the stored image
 *   with a self-referential URL!
 * - If incoming is a valid `data:image/...` or `https://...` URL, store it.
 * - If incoming is empty/undefined:
 *    - When `allowClear` is true (single-team edit form), clears the crest (`undefined`).
 *    - When `allowClear` is false (Google Sheets batch sync / bulk club-logros update),
 *      preserves `existingEscudo` so automated syncs NEVER accidentally wipe crests!
 */
export function resolveTeamEscudoOnSave(
  incomingEscudo: string | undefined | null,
  existingEscudo: string | undefined | null,
  options: { allowClear: boolean }
): { ok: true; escudo: string | undefined } | { ok: false; error: string } {
  const cleanExisting =
    typeof existingEscudo === 'string' && existingEscudo.trim().length > 0
      ? existingEscudo.trim()
      : undefined;

  if (incomingEscudo === undefined || incomingEscudo === null) {
    return { ok: true, escudo: options.allowClear ? undefined : cleanExisting };
  }

  if (typeof incomingEscudo !== 'string') {
    return { ok: true, escudo: cleanExisting };
  }

  const trimmed = incomingEscudo.trim();
  if (!trimmed) {
    return { ok: true, escudo: options.allowClear ? undefined : cleanExisting };
  }

  // Client echoed back the proxy URL from /api/db/core -> preserve stored binary/data URI
  if (isTeamCrestProxyUrl(trimmed)) {
    return { ok: true, escudo: cleanExisting };
  }

  if (trimmed.startsWith('data:image/')) {
    if (trimmed.length > MAX_STORED_CREST_DATA_URL_LENGTH) {
      return {
        ok: false,
        error: 'El escudo excede el peso máximo permitido para guardarse en la nube.',
      };
    }
    const parsed = parseCrestDataUrl(trimmed);
    if (!parsed) {
      return {
        ok: false,
        error: 'El formato de imagen del escudo no es válido.',
      };
    }
    return { ok: true, escudo: trimmed };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    if (trimmed.length > 2048) {
      return { ok: false, error: 'La URL del escudo es demasiado larga.' };
    }
    return { ok: true, escudo: trimmed };
  }

  return {
    ok: false,
    error: 'La imagen del escudo debe ser PNG, WebP, JPG, SVG o una URL HTTPS válida.',
  };
}
