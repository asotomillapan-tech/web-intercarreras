import { DISCIPLINE_MAP } from '../data/ufroSeed.ts';
import type { Match, Team } from '../types/tournament.ts';

export type GraphicsFormatId = 'story_9_16' | 'post_3_4';

export type GraphicsTemplateId =
  | 'editorial_ufro'
  | 'matchday_poster'
  | 'campeon_dorado'
  | 'minimal_cristal';

export type GraphicsLayerId = 'header' | 'scoreboard' | 'scorers' | 'footer';

export interface GraphicsFormatSpec {
  id: GraphicsFormatId;
  label: string;
  shortLabel: string;
  ratioLabel: string;
  width: number;
  height: number;
}

export const GRAPHICS_FORMATS: Record<GraphicsFormatId, GraphicsFormatSpec> = {
  story_9_16: {
    id: 'story_9_16',
    label: 'Historia (9:16)',
    shortLabel: 'Historia',
    ratioLabel: '9:16',
    width: 1080,
    height: 1920,
  },
  post_3_4: {
    id: 'post_3_4',
    label: 'Publicación (3:4)',
    shortLabel: 'Publicación',
    ratioLabel: '3:4',
    width: 1080,
    height: 1440,
  },
};

export interface GraphicsTemplateMeta {
  id: GraphicsTemplateId;
  name: string;
  tagline: string;
  accentHex: string;
  secondaryHex: string;
  bgStartHex: string;
  bgEndHex: string;
  cardFillRgba: string;
  cardBorderRgba: string;
  textPrimaryHex: string;
  textMutedHex: string;
}

export const GRAPHICS_TEMPLATES: Record<GraphicsTemplateId, GraphicsTemplateMeta> = {
  editorial_ufro: {
    id: 'editorial_ufro',
    name: 'Editorial UFRO',
    tagline: 'Obsidiana y azul cobalto',
    accentHex: '#707ef9',
    secondaryHex: '#a5b0ff',
    bgStartHex: '#070812',
    bgEndHex: '#10142c',
    cardFillRgba: 'rgba(10, 12, 22, 0.78)',
    cardBorderRgba: 'rgba(165, 176, 255, 0.28)',
    textPrimaryHex: '#ffffff',
    textMutedHex: '#b6c0e2',
  },
  matchday_poster: {
    id: 'matchday_poster',
    name: 'Matchday Poster',
    tagline: 'Contraste deportivo vibrante',
    accentHex: '#22d3ee',
    secondaryHex: '#38bdf8',
    bgStartHex: '#040b14',
    bgEndHex: '#0c233a',
    cardFillRgba: 'rgba(6, 17, 30, 0.84)',
    cardBorderRgba: 'rgba(34, 211, 238, 0.36)',
    textPrimaryHex: '#ffffff',
    textMutedHex: '#9fd7ea',
  },
  campeon_dorado: {
    id: 'campeon_dorado',
    name: 'Campeón Dorado',
    tagline: 'Edición final y título',
    accentHex: '#f5c451',
    secondaryHex: '#fde68a',
    bgStartHex: '#0a0804',
    bgEndHex: '#211706',
    cardFillRgba: 'rgba(16, 12, 6, 0.82)',
    cardBorderRgba: 'rgba(245, 196, 81, 0.42)',
    textPrimaryHex: '#fffbeb',
    textMutedHex: '#e5cf93',
  },
  minimal_cristal: {
    id: 'minimal_cristal',
    name: 'Minimalista Cristal',
    tagline: 'Protagonismo total a tu foto',
    accentHex: '#f8fafc',
    secondaryHex: '#cbd5e1',
    bgStartHex: '#0b0c10',
    bgEndHex: '#171923',
    cardFillRgba: 'rgba(12, 13, 18, 0.56)',
    cardBorderRgba: 'rgba(255, 255, 255, 0.24)',
    textPrimaryHex: '#ffffff',
    textMutedHex: '#d4d8e4',
  },
};

export interface GraphicsLayerTransform {
  id: GraphicsLayerId;
  label: string;
  /** Normalized horizontal center in percent (0..100). */
  x: number;
  /** Normalized vertical center in percent (0..100). */
  y: number;
  /** Uniform scale multiplier (0.6..1.5). */
  scale: number;
  visible: boolean;
}

export interface GraphicsStudioState {
  format: GraphicsFormatId;
  template: GraphicsTemplateId;
  headline: string;
  subheadline: string;
  homeTeamName: string;
  awayTeamName: string;
  homeLogoUrl: string;
  awayLogoUrl: string;
  homeColorHex: string;
  awayColorHex: string;
  homeScore: string;
  awayScore: string;
  penaltyNote: string;
  homeScorers: string[];
  awayScorers: string[];
  footerLeft: string;
  footerRight: string;
  backgroundPhotoUrl: string;
  bgZoom: number;
  bgOffsetX: number;
  bgOffsetY: number;
  bgBlur: number;
  scrimOpacity: number;
  layers: Record<GraphicsLayerId, GraphicsLayerTransform>;
}

export function clampLayerCoord(value: number, min = 8, max = 92): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(min, Math.min(max, Math.round(value * 10) / 10));
}

export function clampLayerScale(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0.6, Math.min(1.5, Math.round(value * 100) / 100));
}

export function buildDefaultLayersForFormat(
  format: GraphicsFormatId,
  template: GraphicsTemplateId = 'editorial_ufro'
): Record<GraphicsLayerId, GraphicsLayerTransform> {
  if (format === 'story_9_16') {
    if (template === 'minimal_cristal') {
      return {
        header: { id: 'header', label: 'Encabezado', x: 50, y: 12, scale: 1, visible: true },
        scoreboard: {
          id: 'scoreboard',
          label: 'Resultado y Escudos',
          x: 50,
          y: 66,
          scale: 1,
          visible: true,
        },
        scorers: { id: 'scorers', label: 'Goleadores', x: 50, y: 81, scale: 0.96, visible: true },
        footer: { id: 'footer', label: 'Pie / Marca', x: 50, y: 93, scale: 1, visible: true },
      };
    }
    return {
      header: { id: 'header', label: 'Encabezado', x: 50, y: 13, scale: 1, visible: true },
      scoreboard: {
        id: 'scoreboard',
        label: 'Resultado y Escudos',
        x: 50,
        y: 50,
        scale: 1.04,
        visible: true,
      },
      scorers: { id: 'scorers', label: 'Goleadores', x: 50, y: 74, scale: 1, visible: true },
      footer: { id: 'footer', label: 'Pie / Marca', x: 50, y: 92, scale: 1, visible: true },
    };
  }

  // 3:4 Post format
  if (template === 'minimal_cristal') {
    return {
      header: { id: 'header', label: 'Encabezado', x: 50, y: 11, scale: 0.96, visible: true },
      scoreboard: {
        id: 'scoreboard',
        label: 'Resultado y Escudos',
        x: 50,
        y: 63,
        scale: 0.98,
        visible: true,
      },
      scorers: { id: 'scorers', label: 'Goleadores', x: 50, y: 80, scale: 0.94, visible: true },
      footer: { id: 'footer', label: 'Pie / Marca', x: 50, y: 93, scale: 0.95, visible: true },
    };
  }

  return {
    header: { id: 'header', label: 'Encabezado', x: 50, y: 12, scale: 0.96, visible: true },
    scoreboard: {
      id: 'scoreboard',
      label: 'Resultado y Escudos',
      x: 50,
      y: 48,
      scale: 1,
      visible: true,
    },
    scorers: { id: 'scorers', label: 'Goleadores', x: 50, y: 74, scale: 0.96, visible: true },
    footer: { id: 'footer', label: 'Pie / Marca', x: 50, y: 93, scale: 0.95, visible: true },
  };
}

/**
 * Extracts formatted scorer lines for both home & away teams from a match's event log.
 * Football/Futsal shows minutes (e.g. "M. Pérez 12', 48'"), while Basketball/Volleyball shows totals.
 */
export function extractMatchScorersForGraphic(match: Match): {
  homeScorers: string[];
  awayScorers: string[];
} {
  const sportType = DISCIPLINE_MAP[match.disciplineId]?.sportType;
  const isPointsSport =
    sportType === 'basquetbol' || sportType === 'basquetbol3x3' || sportType === 'voleibol';

  const aggregateSide = (teamId: string): string[] => {
    const byPlayer = new Map<string, { name: string; total: number; minutes: string[] }>();

    for (const ev of match.events || []) {
      if (ev.teamId !== teamId || !ev.playerName?.trim()) continue;
      let pts = 0;
      if (ev.type === 'GOL') pts = 1;
      else if (ev.type === 'PUNTO_1' || ev.type === 'PUNTO_VOLEY' || ev.type === 'ACE') pts = 1;
      else if (ev.type === 'PUNTO_2') pts = 2;
      else if (ev.type === 'PUNTO_3') pts = 3;
      if (pts <= 0) continue;

      const key = ev.playerId || ev.playerName.trim().toLowerCase();
      const existing = byPlayer.get(key);
      const rawMin = (ev.minuteOrPeriod || '').trim();
      const minLabel = rawMin ? (rawMin.endsWith("'") ? rawMin : `${rawMin}'`) : '';

      if (existing) {
        existing.total += pts;
        if (minLabel) existing.minutes.push(minLabel);
      } else {
        byPlayer.set(key, {
          name: ev.playerName.trim(),
          total: pts,
          minutes: minLabel ? [minLabel] : [],
        });
      }
    }

    return Array.from(byPlayer.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 6)
      .map((entry) => {
        if (isPointsSport) {
          return `${entry.name} (${entry.total} pts)`;
        }
        if (entry.minutes.length > 0) {
          return `${entry.name} ${entry.minutes.join(', ')}`;
        }
        return entry.total > 1 ? `${entry.name} ×${entry.total}` : entry.name;
      });
  };

  return {
    homeScorers: aggregateSide(match.homeTeamId),
    awayScorers: aggregateSide(match.awayTeamId),
  };
}

export function buildGraphicsStateFromMatch(params: {
  match: Match | null;
  homeTeam?: Team | null;
  awayTeam?: Team | null;
  temporada: string;
  format?: GraphicsFormatId;
  template?: GraphicsTemplateId;
}): GraphicsStudioState {
  const format = params.format ?? 'story_9_16';
  const template = params.template ?? 'editorial_ufro';
  const match = params.match;
  const discipline = match ? DISCIPLINE_MAP[match.disciplineId] : null;
  const { homeScorers, awayScorers } = match
    ? extractMatchScorersForGraphic(match)
    : { homeScorers: [], awayScorers: [] };

  const statusHeadline =
    match?.status === 'FINALIZADO'
      ? 'FINAL DEL PARTIDO'
      : match?.status === 'EN_VIVO'
      ? 'EN VIVO'
      : 'DÍA DE PARTIDO';

  const penaltyNote = match?.penaltyScore
    ? `Penales ${match.penaltyScore.home} - ${match.penaltyScore.away}`
    : '';

  const subParts = [
    discipline?.nombre,
    match?.fase,
    match?.fase === 'Grupos' && match?.groupName ? match.groupName : '',
  ].filter(Boolean);

  return {
    format,
    template,
    headline: statusHeadline,
    subheadline: subParts.join(' · ') || `Intercarreras UFRO ${params.temporada}`,
    homeTeamName: params.homeTeam?.nombre || 'Equipo Local',
    awayTeamName: params.awayTeam?.nombre || 'Equipo Visita',
    homeLogoUrl: params.homeTeam?.escudo || '',
    awayLogoUrl: params.awayTeam?.escudo || '',
    homeColorHex: '#707ef9',
    awayColorHex: '#22d3ee',
    homeScore: match ? String(match.homeScore) : '2',
    awayScore: match ? String(match.awayScore) : '1',
    penaltyNote,
    homeScorers,
    awayScorers,
    footerLeft: [match?.fecha, match?.cancha].filter(Boolean).join(' · ') || `Temporada ${params.temporada}`,
    footerRight: '@intercarrerasufro',
    backgroundPhotoUrl: '',
    bgZoom: 1,
    bgOffsetX: 0,
    bgOffsetY: 0,
    bgBlur: 0,
    scrimOpacity: 0.56,
    layers: buildDefaultLayersForFormat(format, template),
  };
}

function isSafeCanvasImageSrc(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) return true;
  if (trimmed.startsWith('blob:')) return true;
  if (trimmed.startsWith('/')) return true;
  return /^https?:\/\//i.test(trimmed);
}

const IMAGE_CACHE_LIMIT = 24;
const decodedImageCache = new Map<string, HTMLImageElement>();

export function loadImageForCanvas(url: string): Promise<HTMLImageElement | null> {
  if (!isSafeCanvasImageSrc(url)) return Promise.resolve(null);
  const cached = decodedImageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    // Refresh LRU order
    decodedImageCache.delete(url);
    decodedImageCache.set(url, cached);
    return Promise.resolve(cached);
  }
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(url)) {
      img.crossOrigin = 'anonymous';
    }
    const timer = setTimeout(() => resolve(null), 6000);
    img.onload = () => {
      clearTimeout(timer);
      if (img.naturalWidth > 0) {
        if (decodedImageCache.size >= IMAGE_CACHE_LIMIT) {
          const oldestKey = decodedImageCache.keys().next().value;
          if (oldestKey !== undefined) decodedImageCache.delete(oldestKey);
        }
        decodedImageCache.set(url, img);
      }
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (clipped.length > 3 && ctx.measureText(`${clipped}…`).width > maxWidth) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(clipped !== rest ? `${clipped}…` : clipped);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function getTeamInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || 'UF';
}

function drawTeamEmblem(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  teamName: string,
  accentHex: string,
  cx: number,
  cy: number,
  size: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.stroke();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, size / 2 - 6, 0, Math.PI * 2);
    ctx.clip();
    const pad = size * 0.12;
    const avail = size - pad * 2;
    const ratio = Math.min(avail / img.naturalWidth, avail / img.naturalHeight);
    const dw = img.naturalWidth * ratio;
    const dh = img.naturalHeight * ratio;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, size / 2 - 8, 0, Math.PI * 2);
    ctx.fillStyle = accentHex || '#707ef9';
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(size * 0.34)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getTeamInitials(teamName), cx, cy + 2);
  }
  ctx.restore();
}

/**
 * Renders the full-resolution match graphic onto a 1080×1920 (9:16) or 1080×1440 (3:4) HTMLCanvasElement.
 */
export async function renderGraphicsStudioCanvas(
  canvas: HTMLCanvasElement,
  state: GraphicsStudioState,
  options?: { shouldAbort?: () => boolean }
): Promise<void> {
  const format = GRAPHICS_FORMATS[state.format];
  const tpl = GRAPHICS_TEMPLATES[state.template];
  const W = format.width;
  const H = format.height;

  const [bgImg, homeImg, awayImg] = await Promise.all([
    loadImageForCanvas(state.backgroundPhotoUrl),
    loadImageForCanvas(state.homeLogoUrl),
    loadImageForCanvas(state.awayLogoUrl),
  ]);

  if (options?.shouldAbort?.()) return;

  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Base gradient backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, tpl.bgStartHex);
  bgGrad.addColorStop(1, tpl.bgEndHex);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative glow when no background photo or behind transparent areas
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.36, 40, W * 0.5, H * 0.36, W * 0.72);
  glow.addColorStop(0, `${tpl.accentHex}38`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 2. Background photograph with cover-fit, zoom, pan & optional blur
  if (bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
    ctx.save();
    if (state.bgBlur > 0) {
      ctx.filter = `blur(${Math.round(state.bgBlur * 2)}px)`;
    }
    const baseScale = Math.max(W / bgImg.naturalWidth, H / bgImg.naturalHeight);
    const finalScale = baseScale * Math.max(1, Math.min(2.4, state.bgZoom));
    const dw = bgImg.naturalWidth * finalScale;
    const dh = bgImg.naturalHeight * finalScale;
    const dx = (W - dw) / 2 + (state.bgOffsetX / 100) * W * 0.45;
    const dy = (H - dh) / 2 + (state.bgOffsetY / 100) * H * 0.45;
    ctx.drawImage(bgImg, dx, dy, dw, dh);
    ctx.restore();
  }

  // 3. Readability gradient scrim + subtle template geometry
  const scrimAlpha = Math.max(0, Math.min(0.92, state.scrimOpacity));
  const scrim = ctx.createLinearGradient(0, 0, 0, H);
  scrim.addColorStop(0, `rgba(5, 6, 12, ${Math.min(0.92, scrimAlpha * 1.05)})`);
  scrim.addColorStop(0.42, `rgba(5, 6, 12, ${scrimAlpha * 0.65})`);
  scrim.addColorStop(0.76, `rgba(5, 6, 12, ${Math.min(0.94, scrimAlpha * 1.1)})`);
  scrim.addColorStop(1, `rgba(5, 6, 12, ${Math.min(0.96, scrimAlpha * 1.25)})`);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, W, H);

  // Template frame accents
  ctx.save();
  if (state.template === 'matchday_poster') {
    ctx.strokeStyle = `${tpl.accentHex}55`;
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, W - 72, H - 72);
    ctx.fillStyle = tpl.accentHex;
    ctx.fillRect(36, 36, 160, 10);
    ctx.fillRect(W - 196, H - 46, 160, 10);
  } else if (state.template === 'campeon_dorado') {
    ctx.strokeStyle = `${tpl.accentHex}75`;
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 42, W - 84, H - 84);
    ctx.strokeStyle = `${tpl.accentHex}28`;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(56, 56, W - 112, H - 112);
  } else if (state.template === 'editorial_ufro') {
    ctx.fillStyle = tpl.accentHex;
    ctx.fillRect(0, 0, W, 12);
  }
  ctx.restore();

  // 4. Layer: HEADER
  const headerLayer = state.layers.header;
  if (headerLayer.visible) {
    const cx = (headerLayer.x / 100) * W;
    const cy = (headerLayer.y / 100) * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(headerLayer.scale, headerLayer.scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Kicker pill-less bar
    const subText = (state.subheadline || '').trim().toUpperCase();
    if (subText) {
      ctx.font = '700 24px Inter, system-ui, sans-serif';
      ctx.fillStyle = tpl.secondaryHex;
      ctx.fillText(subText.slice(0, 56), 0, -48);
    }

    // Accent bar
    ctx.fillStyle = tpl.accentHex;
    ctx.fillRect(-52, -22, 104, 5);

    // Main Headline
    ctx.font = '900 62px Inter, system-ui, sans-serif';
    ctx.fillStyle = tpl.textPrimaryHex;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.fillText((state.headline || 'FINAL DEL PARTIDO').toUpperCase().slice(0, 28), 0, 28);
    ctx.restore();
  }

  // 5. Layer: SCOREBOARD + TEAM LOGOS
  const scoreLayer = state.layers.scoreboard;
  if (scoreLayer.visible) {
    const cx = (scoreLayer.x / 100) * W;
    const cy = (scoreLayer.y / 100) * H;
    const cardW = 940;
    const cardH = state.penaltyNote.trim() ? 356 : 316;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scoreLayer.scale, scoreLayer.scale);

    // Card background
    drawRoundedRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 34);
    ctx.fillStyle = tpl.cardFillRgba;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = tpl.cardBorderRgba;
    ctx.stroke();

    // Subtle top accent strip inside scoreboard card
    drawRoundedRectPath(ctx, -110, -cardH / 2, 220, 6, 3);
    ctx.fillStyle = tpl.accentHex;
    ctx.fill();

    // Home team logo + name
    const sideOffset = 310;
    const logoY = -36;
    drawTeamEmblem(ctx, homeImg, state.homeTeamName, state.homeColorHex, -sideOffset, logoY, 152);
    drawTeamEmblem(ctx, awayImg, state.awayTeamName, state.awayColorHex, sideOffset, logoY, 152);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tpl.textPrimaryHex;
    ctx.font = '800 30px Inter, system-ui, sans-serif';

    const homeLines = wrapTextLines(ctx, state.homeTeamName, 260, 2);
    homeLines.forEach((line, idx) => {
      ctx.fillText(line, -sideOffset, 72 + idx * 36);
    });
    const awayLines = wrapTextLines(ctx, state.awayTeamName, 260, 2);
    awayLines.forEach((line, idx) => {
      ctx.fillText(line, sideOffset, 72 + idx * 36);
    });

    // Score digits
    ctx.font = '900 124px Inter, system-ui, sans-serif';
    ctx.fillStyle = tpl.textPrimaryHex;
    ctx.fillText(state.homeScore || '0', -98, -14);
    ctx.fillText(state.awayScore || '0', 98, -14);

    // Separator dash
    ctx.fillStyle = tpl.accentHex;
    ctx.font = '900 72px Inter, system-ui, sans-serif';
    ctx.fillText('–', 0, -22);

    // Optional penalties line
    if (state.penaltyNote.trim()) {
      ctx.font = '700 24px Inter, system-ui, sans-serif';
      ctx.fillStyle = tpl.secondaryHex;
      ctx.fillText(state.penaltyNote.trim().slice(0, 40), 0, 126);
    }

    ctx.restore();
  }

  // 6. Layer: SCORERS
  const scorersLayer = state.layers.scorers;
  const cleanHomeScorers = state.homeScorers.map((s) => s.trim()).filter(Boolean).slice(0, 6);
  const cleanAwayScorers = state.awayScorers.map((s) => s.trim()).filter(Boolean).slice(0, 6);
  const maxRows = Math.max(cleanHomeScorers.length, cleanAwayScorers.length);

  if (scorersLayer.visible && maxRows > 0) {
    const cx = (scorersLayer.x / 100) * W;
    const cy = (scorersLayer.y / 100) * H;
    const boxW = 900;
    const rowH = 38;
    const boxH = 88 + maxRows * rowH;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scorersLayer.scale, scorersLayer.scale);

    drawRoundedRectPath(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 26);
    ctx.fillStyle = tpl.cardFillRgba;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = tpl.cardBorderRgba;
    ctx.stroke();

    // Section title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = tpl.accentHex;
    ctx.fillText('GOLEADORES / ANOTADORES', 0, -boxH / 2 + 34);

    // Center divider
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -boxH / 2 + 64);
    ctx.lineTo(0, boxH / 2 - 22);
    ctx.stroke();

    ctx.font = '600 25px Inter, system-ui, sans-serif';
    ctx.fillStyle = tpl.textPrimaryHex;

    for (let i = 0; i < maxRows; i += 1) {
      const yPos = -boxH / 2 + 80 + i * rowH;
      if (cleanHomeScorers[i]) {
        ctx.textAlign = 'right';
        ctx.fillText(cleanHomeScorers[i].slice(0, 32), -26, yPos);
      }
      if (cleanAwayScorers[i]) {
        ctx.textAlign = 'left';
        ctx.fillText(cleanAwayScorers[i].slice(0, 32), 26, yPos);
      }
    }

    ctx.restore();
  }

  // 7. Layer: FOOTER
  const footerLayer = state.layers.footer;
  if (footerLayer.visible) {
    const cx = (footerLayer.x / 100) * W;
    const cy = (footerLayer.y / 100) * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(footerLayer.scale, footerLayer.scale);

    const barW = 920;
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-barW / 2, -26);
    ctx.lineTo(barW / 2, -26);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillStyle = tpl.textMutedHex;
    ctx.textAlign = 'left';
    ctx.fillText((state.footerLeft || 'INTERCARRERAS UFRO').slice(0, 48), -barW / 2, 10);

    ctx.font = '800 26px Inter, system-ui, sans-serif';
    ctx.fillStyle = tpl.accentHex;
    ctx.textAlign = 'right';
    ctx.fillText((state.footerRight || '@intercarrerasufro').slice(0, 32), barW / 2, 10);

    ctx.restore();
  }
}
