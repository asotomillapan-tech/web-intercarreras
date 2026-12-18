import { DISCIPLINE_MAP, LOGO_LIGHT_SVG } from '../data/ufroSeed.ts';
import type { Match, Team } from '../types/tournament.ts';

export type GraphicsFormatId = 'story_9_16' | 'post_3_4';

export type GraphicsTemplateId =
  | 'fulltime_glow'
  | 'editorial_barca'
  | 'espacio_libre'
  | 'banda_color'
  | 'diagonal_monaco'
  | 'esquinas_libres';

export type GraphicsFontId =
  | 'anton'
  | 'playfair'
  | 'cormorant'
  | 'oswald'
  | 'syne'
  | 'gotica';

export type GraphicsScoreMode = 'unified' | 'split';

export type GraphicsScorersAlign = 'right' | 'left' | 'split';

export type GraphicsScorePresetId =
  | 'bottom'
  | 'center'
  | 'top'
  | 'right'
  | 'diagonal'
  | 'corners';

export type GraphicsLayerId =
  | 'header'
  | 'scoreboard'
  | 'homeScore'
  | 'awayScore'
  | 'scorers'
  | 'footer';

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

export interface GraphicsFontMeta {
  id: GraphicsFontId;
  name: string;
  tagline: string;
  scoreFamily: string;
  scoreWeight: number;
  headlineFamily: string;
  headlineWeight: number;
  metaFamily: string;
  supportsItalic: boolean;
  defaultItalic: boolean;
  /** Font scale optical correction so all faces feel balanced at 1.0x */
  scoreOpticalScale: number;
}

export const GRAPHICS_FONTS: Record<GraphicsFontId, GraphicsFontMeta> = {
  anton: {
    id: 'anton',
    name: 'Impacto',
    tagline: 'Condensada gruesa estilo Bundesliga',
    scoreFamily: '"Anton", "Oswald", Impact, sans-serif',
    scoreWeight: 400,
    headlineFamily: '"Anton", "Oswald", sans-serif',
    headlineWeight: 400,
    metaFamily: '"Inter", system-ui, sans-serif',
    supportsItalic: false,
    defaultItalic: false,
    scoreOpticalScale: 1.04,
  },
  playfair: {
    id: 'playfair',
    name: 'Editorial Serif',
    tagline: 'Clásica de alto contraste estilo Barça',
    scoreFamily: '"Playfair Display", Georgia, serif',
    scoreWeight: 800,
    headlineFamily: '"Playfair Display", Georgia, serif',
    headlineWeight: 700,
    metaFamily: '"Inter", system-ui, sans-serif',
    supportsItalic: true,
    defaultItalic: true,
    scoreOpticalScale: 1.02,
  },
  cormorant: {
    id: 'cormorant',
    name: 'Fina Revista',
    tagline: 'Elegante y liviana estilo AS Mónaco',
    scoreFamily: '"Cormorant Garamond", Georgia, serif',
    scoreWeight: 400,
    headlineFamily: '"Cormorant Garamond", Georgia, serif',
    headlineWeight: 600,
    metaFamily: '"Inter", system-ui, sans-serif',
    supportsItalic: true,
    defaultItalic: true,
    scoreOpticalScale: 1.24,
  },
  oswald: {
    id: 'oswald',
    name: 'Estadio',
    tagline: 'Atlética vertical y limpia',
    scoreFamily: '"Oswald", "Inter", sans-serif',
    scoreWeight: 700,
    headlineFamily: '"Oswald", "Inter", sans-serif',
    headlineWeight: 700,
    metaFamily: '"Inter", system-ui, sans-serif',
    supportsItalic: false,
    defaultItalic: false,
    scoreOpticalScale: 1.0,
  },
  syne: {
    id: 'syne',
    name: 'Moderna',
    tagline: 'Geométrica contemporánea ancha',
    scoreFamily: '"Syne", "Inter", sans-serif',
    scoreWeight: 800,
    headlineFamily: '"Syne", "Inter", sans-serif',
    headlineWeight: 800,
    metaFamily: '"Inter", system-ui, sans-serif',
    supportsItalic: false,
    defaultItalic: false,
    scoreOpticalScale: 0.92,
  },
  gotica: {
    id: 'gotica',
    name: 'Gótica Póster',
    tagline: 'Titular gótico + números atléticos',
    scoreFamily: '"Oswald", "Anton", sans-serif',
    scoreWeight: 700,
    headlineFamily: '"UnifrakturMaguntia", "Playfair Display", serif',
    headlineWeight: 400,
    metaFamily: '"Inter", system-ui, sans-serif',
    supportsItalic: false,
    defaultItalic: false,
    scoreOpticalScale: 1.0,
  },
};

export interface GraphicsTemplateMeta {
  id: GraphicsTemplateId;
  name: string;
  tagline: string;
  referenceHint: string;
  defaultFont: GraphicsFontId;
  defaultItalic: boolean;
  defaultScoreMode: GraphicsScoreMode;
  defaultScoreColorHex: string;
  defaultAccentColorHex: string;
  defaultScorersAlign: GraphicsScorersAlign;
  defaultShowCrests: boolean;
  defaultShowSiglas: boolean;
  defaultShowTeamNames: boolean;
  defaultBottomFade: number;
  bgStartHex: string;
  bgEndHex: string;
  backdropStyle: 'glow_fade' | 'clean_photo' | 'solid_band';
}

export const GRAPHICS_TEMPLATES: Record<GraphicsTemplateId, GraphicsTemplateMeta> = {
  fulltime_glow: {
    id: 'fulltime_glow',
    name: 'Full Time Glow',
    tagline: 'Números gigantes + degradado inferior de color',
    referenceHint: 'Estilo Leipzig / Full Time',
    defaultFont: 'anton',
    defaultItalic: false,
    defaultScoreMode: 'unified',
    defaultScoreColorHex: '#ffffff',
    defaultAccentColorHex: '#d9043d',
    defaultScorersAlign: 'split',
    defaultShowCrests: true,
    defaultShowSiglas: false,
    defaultShowTeamNames: false,
    defaultBottomFade: 0.88,
    bgStartHex: '#0b0b10',
    bgEndHex: '#1c0b14',
    backdropStyle: 'glow_fade',
  },
  editorial_barca: {
    id: 'editorial_barca',
    name: 'Editorial Clásico',
    tagline: 'Serif gigante, escudos limpios y goleadores al costado',
    referenceHint: 'Estilo Editorial Serif',
    defaultFont: 'playfair',
    defaultItalic: true,
    defaultScoreMode: 'unified',
    defaultScoreColorHex: '#ffffff',
    defaultAccentColorHex: '#22e6ff',
    defaultScorersAlign: 'right',
    defaultShowCrests: true,
    defaultShowSiglas: false,
    defaultShowTeamNames: false,
    defaultBottomFade: 0.45,
    bgStartHex: '#07090e',
    bgEndHex: '#101522',
    backdropStyle: 'clean_photo',
  },
  espacio_libre: {
    id: 'espacio_libre',
    name: 'Espacio Libre',
    tagline: 'Marcador flotante minimalista con siglas centrales',
    referenceHint: 'Estilo Nocturno Minimal',
    defaultFont: 'oswald',
    defaultItalic: false,
    defaultScoreMode: 'unified',
    defaultScoreColorHex: '#f5f4ee',
    defaultAccentColorHex: '#ffffff',
    defaultScorersAlign: 'right',
    defaultShowCrests: false,
    defaultShowSiglas: true,
    defaultShowTeamNames: false,
    defaultBottomFade: 0.28,
    bgStartHex: '#050608',
    bgEndHex: '#0f1318',
    backdropStyle: 'clean_photo',
  },
  banda_color: {
    id: 'banda_color',
    name: 'Banda Editorial',
    tagline: 'Foto superior + franja inferior sólida con divisor vertical',
    referenceHint: 'Estilo Póster Deportivo',
    defaultFont: 'gotica',
    defaultItalic: false,
    defaultScoreMode: 'unified',
    defaultScoreColorHex: '#ffffff',
    defaultAccentColorHex: '#b91c1c',
    defaultScorersAlign: 'split',
    defaultShowCrests: true,
    defaultShowSiglas: false,
    defaultShowTeamNames: true,
    defaultBottomFade: 0.2,
    bgStartHex: '#141418',
    bgEndHex: '#231618',
    backdropStyle: 'solid_band',
  },
  diagonal_monaco: {
    id: 'diagonal_monaco',
    name: 'Diagonal Fina',
    tagline: 'Dos números cursivos escalonados en diagonal libre',
    referenceHint: 'Estilo Revista Mónaco',
    defaultFont: 'cormorant',
    defaultItalic: true,
    defaultScoreMode: 'split',
    defaultScoreColorHex: '#ffffff',
    defaultAccentColorHex: '#ffffff',
    defaultScorersAlign: 'left',
    defaultShowCrests: false,
    defaultShowSiglas: true,
    defaultShowTeamNames: false,
    defaultBottomFade: 0.25,
    bgStartHex: '#0a0b0e',
    bgEndHex: '#16181f',
    backdropStyle: 'clean_photo',
  },
  esquinas_libres: {
    id: 'esquinas_libres',
    name: 'Esquinas Libres',
    tagline: 'Cada resultado independiente en esquinas opuestas',
    referenceHint: 'Estilo Split Editorial',
    defaultFont: 'cormorant',
    defaultItalic: true,
    defaultScoreMode: 'split',
    defaultScoreColorHex: '#ffffff',
    defaultAccentColorHex: '#707ef9',
    defaultScorersAlign: 'left',
    defaultShowCrests: false,
    defaultShowSiglas: true,
    defaultShowTeamNames: false,
    defaultBottomFade: 0.22,
    bgStartHex: '#07080d',
    bgEndHex: '#141724',
    backdropStyle: 'clean_photo',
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
  fontId: GraphicsFontId;
  scoreItalic: boolean;
  scoreMode: GraphicsScoreMode;
  scoreColorHex: string;
  accentColorHex: string;
  showCrests: boolean;
  showSiglas: boolean;
  showTeamNames: boolean;
  textShadow: boolean;
  scorersAlign: GraphicsScorersAlign;
  headline: string;
  subheadline: string;
  homeTeamName: string;
  awayTeamName: string;
  homeSigla: string;
  awaySigla: string;
  homeLogoUrl: string;
  awayLogoUrl: string;
  brandLogoUrl: string;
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
  bottomFadeStrength: number;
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
  template: GraphicsTemplateId = 'fulltime_glow'
): Record<GraphicsLayerId, GraphicsLayerTransform> {
  const isStory = format === 'story_9_16';

  if (template === 'fulltime_glow') {
    return {
      header: {
        id: 'header',
        label: 'Encabezado',
        x: 50,
        y: isStory ? 8 : 7,
        scale: 0.9,
        visible: false,
      },
      scoreboard: {
        id: 'scoreboard',
        label: 'Marcador',
        x: 50,
        y: isStory ? 76 : 77,
        scale: isStory ? 1.06 : 1.04,
        visible: true,
      },
      homeScore: {
        id: 'homeScore',
        label: 'Resultado Local',
        x: 34,
        y: isStory ? 76 : 77,
        scale: 1.05,
        visible: true,
      },
      awayScore: {
        id: 'awayScore',
        label: 'Resultado Visita',
        x: 66,
        y: isStory ? 76 : 77,
        scale: 1.05,
        visible: true,
      },
      scorers: {
        id: 'scorers',
        label: 'Goleadores',
        x: 50,
        y: isStory ? 63 : 62,
        scale: 0.9,
        visible: false,
      },
      footer: {
        id: 'footer',
        label: 'Marca UFRO',
        x: 50,
        y: isStory ? 92 : 91,
        scale: 1,
        visible: true,
      },
    };
  }

  if (template === 'editorial_barca') {
    return {
      header: {
        id: 'header',
        label: 'Encabezado',
        x: 50,
        y: isStory ? 7 : 6.5,
        scale: 0.92,
        visible: true,
      },
      scoreboard: {
        id: 'scoreboard',
        label: 'Marcador',
        x: 50,
        y: isStory ? 72 : 71,
        scale: isStory ? 1.08 : 1.04,
        visible: true,
      },
      homeScore: {
        id: 'homeScore',
        label: 'Resultado Local',
        x: 34,
        y: isStory ? 72 : 71,
        scale: 1.06,
        visible: true,
      },
      awayScore: {
        id: 'awayScore',
        label: 'Resultado Visita',
        x: 66,
        y: isStory ? 72 : 71,
        scale: 1.06,
        visible: true,
      },
      scorers: {
        id: 'scorers',
        label: 'Goleadores',
        x: 84,
        y: isStory ? 84 : 83,
        scale: 0.92,
        visible: true,
      },
      footer: {
        id: 'footer',
        label: 'Marca UFRO',
        x: 50,
        y: isStory ? 93 : 93,
        scale: 0.9,
        visible: true,
      },
    };
  }

  if (template === 'espacio_libre') {
    return {
      header: {
        id: 'header',
        label: 'Encabezado',
        x: 50,
        y: isStory ? 7.5 : 7,
        scale: 0.95,
        visible: true,
      },
      scoreboard: {
        id: 'scoreboard',
        label: 'Marcador',
        x: 64,
        y: isStory ? 44 : 44,
        scale: 1.0,
        visible: true,
      },
      homeScore: {
        id: 'homeScore',
        label: 'Resultado Local',
        x: 52,
        y: 44,
        scale: 1.0,
        visible: true,
      },
      awayScore: {
        id: 'awayScore',
        label: 'Resultado Visita',
        x: 76,
        y: 44,
        scale: 1.0,
        visible: true,
      },
      scorers: {
        id: 'scorers',
        label: 'Goleadores',
        x: 78,
        y: isStory ? 60 : 62,
        scale: 0.9,
        visible: false,
      },
      footer: {
        id: 'footer',
        label: 'Marca UFRO',
        x: 50,
        y: 94,
        scale: 0.85,
        visible: false,
      },
    };
  }

  if (template === 'banda_color') {
    return {
      header: {
        id: 'header',
        label: 'Encabezado',
        x: 50,
        y: isStory ? 66 : 65,
        scale: 1.08,
        visible: true,
      },
      scoreboard: {
        id: 'scoreboard',
        label: 'Marcador',
        x: 50,
        y: isStory ? 81 : 80,
        scale: 1.0,
        visible: true,
      },
      homeScore: {
        id: 'homeScore',
        label: 'Resultado Local',
        x: 34,
        y: isStory ? 81 : 80,
        scale: 1.0,
        visible: true,
      },
      awayScore: {
        id: 'awayScore',
        label: 'Resultado Visita',
        x: 66,
        y: isStory ? 81 : 80,
        scale: 1.0,
        visible: true,
      },
      scorers: {
        id: 'scorers',
        label: 'Goleadores',
        x: 50,
        y: isStory ? 56 : 55,
        scale: 0.88,
        visible: false,
      },
      footer: {
        id: 'footer',
        label: 'Marca UFRO',
        x: 50,
        y: isStory ? 94 : 93,
        scale: 0.88,
        visible: true,
      },
    };
  }

  if (template === 'diagonal_monaco') {
    return {
      header: {
        id: 'header',
        label: 'Encabezado',
        x: 50,
        y: isStory ? 6.5 : 6,
        scale: 0.9,
        visible: true,
      },
      scoreboard: {
        id: 'scoreboard',
        label: 'Marcador',
        x: 68,
        y: 42,
        scale: 1.0,
        visible: true,
      },
      homeScore: {
        id: 'homeScore',
        label: 'Resultado Local',
        x: 66,
        y: isStory ? 44 : 43,
        scale: 1.15,
        visible: true,
      },
      awayScore: {
        id: 'awayScore',
        label: 'Resultado Visita',
        x: 82,
        y: isStory ? 33 : 31,
        scale: 1.15,
        visible: true,
      },
      scorers: {
        id: 'scorers',
        label: 'Goleadores',
        x: 20,
        y: isStory ? 86 : 85,
        scale: 0.9,
        visible: false,
      },
      footer: {
        id: 'footer',
        label: 'Marca UFRO',
        x: 84,
        y: isStory ? 93 : 92,
        scale: 0.9,
        visible: true,
      },
    };
  }

  // esquinas_libres (Ref. 8 — Split opposite corners)
  return {
    header: {
      id: 'header',
      label: 'Encabezado',
      x: 50,
      y: isStory ? 6.5 : 6,
      scale: 0.88,
      visible: false,
    },
    scoreboard: {
      id: 'scoreboard',
      label: 'Marcador',
      x: 50,
      y: 74,
      scale: 1.0,
      visible: true,
    },
    homeScore: {
      id: 'homeScore',
      label: 'Resultado Local',
      x: 21,
      y: isStory ? 20 : 21,
      scale: 1.32,
      visible: true,
    },
    awayScore: {
      id: 'awayScore',
      label: 'Resultado Visita',
      x: 79,
      y: isStory ? 76 : 76,
      scale: 1.32,
      visible: true,
    },
    scorers: {
      id: 'scorers',
      label: 'Goleadores',
      x: 22,
      y: isStory ? 86 : 86,
      scale: 0.9,
      visible: false,
    },
    footer: {
      id: 'footer',
      label: 'Marca UFRO',
      x: 50,
      y: 94,
      scale: 0.88,
      visible: false,
    },
  };
}

/**
 * Applies a 1-click quick placement preset for the match result(s).
 */
export function applyScorePositionPreset(
  prev: GraphicsStudioState,
  preset: GraphicsScorePresetId
): GraphicsStudioState {
  const layers = { ...prev.layers };
  if (preset === 'bottom') {
    layers.scoreboard = { ...layers.scoreboard, x: 50, y: 76 };
    layers.homeScore = { ...layers.homeScore, x: 34, y: 76 };
    layers.awayScore = { ...layers.awayScore, x: 66, y: 76 };
    return { ...prev, scoreMode: 'unified', layers };
  }
  if (preset === 'center') {
    layers.scoreboard = { ...layers.scoreboard, x: 50, y: 50 };
    layers.homeScore = { ...layers.homeScore, x: 34, y: 50 };
    layers.awayScore = { ...layers.awayScore, x: 66, y: 50 };
    return { ...prev, scoreMode: 'unified', layers };
  }
  if (preset === 'top') {
    layers.scoreboard = { ...layers.scoreboard, x: 50, y: 24 };
    layers.homeScore = { ...layers.homeScore, x: 34, y: 24 };
    layers.awayScore = { ...layers.awayScore, x: 66, y: 24 };
    return { ...prev, scoreMode: 'unified', layers };
  }
  if (preset === 'right') {
    layers.scoreboard = { ...layers.scoreboard, x: 66, y: 44 };
    layers.homeScore = { ...layers.homeScore, x: 54, y: 44 };
    layers.awayScore = { ...layers.awayScore, x: 78, y: 44 };
    return { ...prev, scoreMode: 'unified', layers };
  }
  if (preset === 'diagonal') {
    layers.homeScore = { ...layers.homeScore, x: 64, y: 44, scale: 1.15 };
    layers.awayScore = { ...layers.awayScore, x: 82, y: 31, scale: 1.15 };
    return { ...prev, scoreMode: 'split', layers };
  }
  // corners
  layers.homeScore = { ...layers.homeScore, x: 21, y: 21, scale: 1.32 };
  layers.awayScore = { ...layers.awayScore, x: 79, y: 76, scale: 1.32 };
  return { ...prev, scoreMode: 'split', layers };
}

export function applyTemplatePreset(
  prev: GraphicsStudioState,
  templateId: GraphicsTemplateId
): GraphicsStudioState {
  const tpl = GRAPHICS_TEMPLATES[templateId];
  return {
    ...prev,
    template: templateId,
    fontId: tpl.defaultFont,
    scoreItalic: tpl.defaultItalic,
    scoreMode: tpl.defaultScoreMode,
    scoreColorHex: tpl.defaultScoreColorHex,
    accentColorHex: tpl.defaultAccentColorHex,
    scorersAlign: tpl.defaultScorersAlign,
    showCrests: tpl.defaultShowCrests,
    showSiglas: tpl.defaultShowSiglas,
    showTeamNames: tpl.defaultShowTeamNames,
    bottomFadeStrength: tpl.defaultBottomFade,
    layers: buildDefaultLayersForFormat(prev.format, templateId),
  };
}

/**
 * Extracts formatted scorer lines for both home & away teams from a match's event log.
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

function buildFallbackSigla(name: string, sigla?: string): string {
  const clean = (sigla || '').trim().toUpperCase();
  if (clean) return clean.slice(0, 5);
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1);
  if (words.length >= 2) return `${words[0][0]}${words[1].slice(0, 2)}`.toUpperCase();
  return name.trim().slice(0, 3).toUpperCase() || 'UFR';
}

export function buildGraphicsStateFromMatch(params: {
  match: Match | null;
  homeTeam?: Team | null;
  awayTeam?: Team | null;
  temporada: string;
  format?: GraphicsFormatId;
  template?: GraphicsTemplateId;
}): GraphicsStudioState {
  const format = params.format ?? 'post_3_4';
  const template = params.template ?? 'fulltime_glow';
  const tpl = GRAPHICS_TEMPLATES[template];
  const match = params.match;
  const discipline = match ? DISCIPLINE_MAP[match.disciplineId] : null;
  const { homeScorers, awayScorers } = match
    ? extractMatchScorersForGraphic(match)
    : { homeScorers: [], awayScorers: [] };

  const statusHeadline =
    match?.status === 'FINALIZADO'
      ? 'FINAL'
      : match?.status === 'EN_VIVO'
      ? 'EN VIVO'
      : 'DÍA DE PARTIDO';

  const penaltyNote = match?.penaltyScore
    ? `Penales ${match.penaltyScore.home} - ${match.penaltyScore.away}`
    : '';

  const subParts = [
    discipline?.nombreCorto || discipline?.nombre,
    match?.fase,
  ].filter(Boolean);

  const homeName = params.homeTeam?.nombre || 'Equipo Local';
  const awayName = params.awayTeam?.nombre || 'Equipo Visita';

  const defaultLayers = buildDefaultLayersForFormat(format, template);
  if ((homeScorers.length > 0 || awayScorers.length > 0) && template === 'editorial_barca') {
    defaultLayers.scorers = { ...defaultLayers.scorers, visible: true };
  }

  return {
    format,
    template,
    fontId: tpl.defaultFont,
    scoreItalic: tpl.defaultItalic,
    scoreMode: tpl.defaultScoreMode,
    scoreColorHex: tpl.defaultScoreColorHex,
    accentColorHex: tpl.defaultAccentColorHex,
    showCrests: tpl.defaultShowCrests,
    showSiglas: tpl.defaultShowSiglas,
    showTeamNames: tpl.defaultShowTeamNames,
    textShadow: true,
    scorersAlign: tpl.defaultScorersAlign,
    headline: statusHeadline,
    subheadline: subParts.join(' · ') || `Intercarreras UFRO ${params.temporada}`,
    homeTeamName: homeName,
    awayTeamName: awayName,
    homeSigla: buildFallbackSigla(homeName, params.homeTeam?.sigla),
    awaySigla: buildFallbackSigla(awayName, params.awayTeam?.sigla),
    homeLogoUrl: params.homeTeam?.escudo || '',
    awayLogoUrl: params.awayTeam?.escudo || '',
    brandLogoUrl: LOGO_LIGHT_SVG,
    homeScore: match ? String(match.homeScore) : '4',
    awayScore: match ? String(match.awayScore) : '1',
    penaltyNote,
    homeScorers,
    awayScorers,
    footerLeft: `INTERCARRERAS UFRO ${params.temporada}`,
    footerRight: '@intercarrerasufro',
    backgroundPhotoUrl: '',
    bgZoom: 1,
    bgOffsetX: 0,
    bgOffsetY: 0,
    bgBlur: 0,
    scrimOpacity: 0.14,
    bottomFadeStrength: tpl.defaultBottomFade,
    layers: defaultLayers,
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

/**
 * Ensures the selected Google Font is downloaded before Canvas paints.
 */
export async function ensureStudioFontLoaded(
  fontId: GraphicsFontId,
  italic: boolean
): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const meta = GRAPHICS_FONTS[fontId];
  const stylePrefix = italic && meta.supportsItalic ? 'italic ' : '';
  const requests: Promise<unknown>[] = [
    document.fonts.load(`${stylePrefix}${meta.scoreWeight} 140px ${meta.scoreFamily}`),
    document.fonts.load(`${meta.headlineWeight} 72px ${meta.headlineFamily}`),
    document.fonts.load(`600 24px ${meta.metaFamily}`),
  ];
  try {
    await Promise.race([
      Promise.allSettled(requests),
      new Promise((resolve) => setTimeout(resolve, 1800)),
    ]);
  } catch {
    // Fallback to system stack gracefully
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#000000').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function applyEditorialShadow(ctx: CanvasRenderingContext2D, enabled: boolean, strong = false): void {
  if (!enabled) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    return;
  }
  ctx.shadowColor = strong ? 'rgba(0, 0, 0, 0.62)' : 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = strong ? 34 : 20;
  ctx.shadowOffsetY = strong ? 8 : 4;
}

/**
 * Draws a clean floating crest with ZERO heavy box or gray circle (like Ref. 1, 3, 4, 5, 6).
 * Falls back to a refined minimalist typographic monogram if no logo image exists.
 */
function drawFloatingCrest(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  sigla: string,
  colorHex: string,
  cx: number,
  cy: number,
  size: number,
  shadowEnabled: boolean
): void {
  ctx.save();
  applyEditorialShadow(ctx, shadowEnabled, false);

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const ratio = Math.min(size / img.naturalWidth, size / img.naturalHeight);
    const dw = img.naturalWidth * ratio;
    const dh = img.naturalHeight * ratio;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  } else {
    // Minimalist open shield monogram (no bulky card fill)
    ctx.strokeStyle = colorHex || '#ffffff';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = colorHex || '#ffffff';
    ctx.font = `700 ${Math.round(size * 0.3)}px "Oswald", "Inter", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sigla.slice(0, 4).toUpperCase(), cx, cy + 2);
  }

  ctx.restore();
}

function buildScoreFontString(
  fontMeta: GraphicsFontMeta,
  sizePx: number,
  italic: boolean
): string {
  const style = italic && fontMeta.supportsItalic ? 'italic ' : '';
  const scaledSize = Math.round(sizePx * fontMeta.scoreOpticalScale);
  return `${style}${fontMeta.scoreWeight} ${scaledSize}px ${fontMeta.scoreFamily}`;
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  letterSpacing: number,
  align: CanvasTextAlign = 'center'
): void {
  const chars = Array.from(text);
  if (chars.length === 0) return;
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * letterSpacing;

  let startX = cx;
  if (align === 'center') startX = cx - totalWidth / 2;
  else if (align === 'right') startX = cx - totalWidth;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  let cursor = startX;
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursor, cy);
    cursor += widths[i] + letterSpacing;
  }
  ctx.textAlign = prevAlign;
}

/**
 * Renders the full-resolution minimalist match graphic onto 1080×1920 (9:16) or 1080×1440 (3:4).
 */
export async function renderGraphicsStudioCanvas(
  canvas: HTMLCanvasElement,
  state: GraphicsStudioState,
  options?: { shouldAbort?: () => boolean }
): Promise<void> {
  const format = GRAPHICS_FORMATS[state.format];
  const tpl = GRAPHICS_TEMPLATES[state.template];
  const fontMeta = GRAPHICS_FONTS[state.fontId] ?? GRAPHICS_FONTS.anton;
  const W = format.width;
  const H = format.height;

  const [bgImg, homeImg, awayImg, brandImg] = await Promise.all([
    loadImageForCanvas(state.backgroundPhotoUrl),
    loadImageForCanvas(state.homeLogoUrl),
    loadImageForCanvas(state.awayLogoUrl),
    loadImageForCanvas(state.brandLogoUrl),
    ensureStudioFontLoaded(state.fontId, state.scoreItalic),
  ]);

  if (options?.shouldAbort?.()) return;

  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const scoreColor = state.scoreColorHex || '#ffffff';
  const accentColor = state.accentColorHex || tpl.defaultAccentColorHex;
  const bandTopY = Math.round(H * 0.66);

  // 1. Minimalist dark studio backdrop when no photo is uploaded
  const baseGrad = ctx.createLinearGradient(0, 0, W * 0.4, H);
  baseGrad.addColorStop(0, tpl.bgStartHex);
  baseGrad.addColorStop(1, tpl.bgEndHex);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  if (!bgImg) {
    // Subtle studio lighting vignette so template looks refined even before photo upload
    const studioSpot = ctx.createRadialGradient(
      W * 0.5,
      H * 0.36,
      40,
      W * 0.5,
      H * 0.42,
      W * 0.85
    );
    studioSpot.addColorStop(0, hexToRgba(accentColor, 0.16));
    studioSpot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = studioSpot;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Full-bleed background photograph with cover-fit, zoom, pan & optional blur
  if (bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
    ctx.save();
    if (tpl.backdropStyle === 'solid_band') {
      ctx.beginPath();
      ctx.rect(0, 0, W, bandTopY + 4);
      ctx.clip();
    }
    if (state.bgBlur > 0) {
      ctx.filter = `blur(${Math.round(state.bgBlur * 2)}px)`;
    }
    const targetH = tpl.backdropStyle === 'solid_band' ? bandTopY + 12 : H;
    const baseScale = Math.max(W / bgImg.naturalWidth, targetH / bgImg.naturalHeight);
    const finalScale = baseScale * Math.max(1, Math.min(2.4, state.bgZoom));
    const dw = bgImg.naturalWidth * finalScale;
    const dh = bgImg.naturalHeight * finalScale;
    const dx = (W - dw) / 2 + (state.bgOffsetX / 100) * W * 0.45;
    const dy = (targetH - dh) / 2 + (state.bgOffsetY / 100) * targetH * 0.45;
    ctx.drawImage(bgImg, dx, dy, dw, dh);
    ctx.restore();
  }

  // 3. Global subtle contrast veil (controlled by user slider, kept light by default)
  const scrimAlpha = Math.max(0, Math.min(0.85, state.scrimOpacity));
  if (scrimAlpha > 0.01) {
    ctx.fillStyle = `rgba(5, 6, 10, ${scrimAlpha})`;
    ctx.fillRect(0, 0, W, tpl.backdropStyle === 'solid_band' ? bandTopY : H);
  }

  // 4. Template-specific minimalist atmosphere (NO heavy boxes!)
  const fadeStrength = Math.max(0, Math.min(1, state.bottomFadeStrength));
  if (tpl.backdropStyle === 'glow_fade') {
    // Ref. 1: Smooth rising accent color wash from bottom edge
    if (fadeStrength > 0.02) {
      const washGrad = ctx.createLinearGradient(0, H * 0.38, 0, H);
      washGrad.addColorStop(0, hexToRgba(accentColor, 0));
      washGrad.addColorStop(0.45, hexToRgba(accentColor, fadeStrength * 0.42));
      washGrad.addColorStop(0.76, hexToRgba(accentColor, fadeStrength * 0.92));
      washGrad.addColorStop(1, hexToRgba(accentColor, Math.min(1, fadeStrength * 1.04)));
      ctx.fillStyle = washGrad;
      ctx.fillRect(0, H * 0.36, W, H * 0.64);
    }
    // Subtle dark top edge for crispness
    const topVignette = ctx.createLinearGradient(0, 0, 0, H * 0.22);
    topVignette.addColorStop(0, 'rgba(0,0,0,0.45)');
    topVignette.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topVignette;
    ctx.fillRect(0, 0, W, H * 0.22);
  } else if (tpl.backdropStyle === 'solid_band') {
    // Ref. 6: Solid matte color block on bottom 34% + subtle top vignette for corner team names
    const topGrad = ctx.createLinearGradient(0, 0, 0, H * 0.2);
    topGrad.addColorStop(0, 'rgba(0,0,0,0.58)');
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, H * 0.2);

    ctx.fillStyle = accentColor;
    ctx.fillRect(0, bandTopY, W, H - bandTopY);

    // Subtle matte grain/sheen gradient on color band
    const bandSheen = ctx.createLinearGradient(0, bandTopY, 0, H);
    bandSheen.addColorStop(0, 'rgba(255,255,255,0.05)');
    bandSheen.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = bandSheen;
    ctx.fillRect(0, bandTopY, W, H - bandTopY);

    // Top-left & top-right team names + top-center UFRO mark (Ref. 6)
    ctx.save();
    applyEditorialShadow(ctx, true, false);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 24px ${fontMeta.metaFamily}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(state.homeTeamName.toUpperCase().slice(0, 22), 54, 70);
    ctx.textAlign = 'right';
    ctx.fillText(state.awayTeamName.toUpperCase().slice(0, 22), W - 54, 70);
    if (brandImg) {
      drawFloatingCrest(ctx, brandImg, 'UFRO', '#ffffff', W / 2, 70, 56, true);
    }
    ctx.restore();
  } else {
    // Clean photo templates (Ref. 2, 3, 4, 7, 8): gentle top/bottom edge readability only
    if (fadeStrength > 0.02) {
      const botGrad = ctx.createLinearGradient(0, H * 0.52, 0, H);
      botGrad.addColorStop(0, 'rgba(0,0,0,0)');
      botGrad.addColorStop(1, `rgba(0,0,0,${fadeStrength * 0.85})`);
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, H * 0.52, W, H * 0.48);
    }
    const topGrad = ctx.createLinearGradient(0, 0, 0, H * 0.18);
    topGrad.addColorStop(0, 'rgba(0,0,0,0.48)');
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, H * 0.18);
  }

  // 5. LAYER: HEADER (Minimalist, adapts cleanly to each reference layout)
  const headerLayer = state.layers.header;
  if (headerLayer.visible) {
    const cx = (headerLayer.x / 100) * W;
    const cy = (headerLayer.y / 100) * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(headerLayer.scale, headerLayer.scale);
    applyEditorialShadow(ctx, state.textShadow, state.template === 'banda_color');
    ctx.textBaseline = 'middle';

    if (state.template === 'banda_color') {
      // Ref. 6: Giant headline straddling the photo/band seam
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `${fontMeta.headlineWeight} 126px ${fontMeta.headlineFamily}`;
      ctx.fillText((state.headline || 'FINAL').toUpperCase().slice(0, 18), 0, 0);
    } else if (state.template === 'diagonal_monaco') {
      // Ref. 7: Ultra-thin split corner metadata at top-left & top-right
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `500 24px ${fontMeta.metaFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText((state.headline || 'RESULTADO FINAL').toUpperCase().slice(0, 26), -W / 2 + 58, 0);
      ctx.textAlign = 'right';
      ctx.fillText((state.subheadline || 'INTERCARRERAS UFRO').toUpperCase().slice(0, 28), W / 2 - 58, 0);
    } else if (state.template === 'espacio_libre') {
      // Ref. 2: Minimal stacked top-center wordmark
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `800 32px ${fontMeta.metaFamily}`;
      drawTrackedText(ctx, 'INTERCARRERAS', 0, -10, 4, 'center');
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = `500 18px ${fontMeta.metaFamily}`;
      drawTrackedText(
        ctx,
        (state.subheadline || 'UFRO').toUpperCase().slice(0, 34),
        0,
        24,
        3,
        'center'
      );
    } else {
      // Ref. 3 & 4: Clean centered top credit with tiny UFRO isotipo
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.textAlign = 'center';
      ctx.font = `600 22px ${fontMeta.metaFamily}`;
      drawTrackedText(
        ctx,
        (state.subheadline || 'INTERCARRERAS UFRO').toUpperCase().slice(0, 40),
        0,
        0,
        3.5,
        'center'
      );
    }
    ctx.restore();
  }

  // 6. LAYER(S): SCOREBOARD — UNIFIED vs SPLIT INDEPENDENT SCORES
  if (state.scoreMode === 'unified') {
    const scoreLayer = state.layers.scoreboard;
    if (scoreLayer.visible) {
      const cx = (scoreLayer.x / 100) * W;
      const cy = (scoreLayer.y / 100) * H;
      const homeText = (state.homeScore || '0').trim().slice(0, 3);
      const awayText = (state.awayScore || '0').trim().slice(0, 3);
      const isMultiDigit = homeText.length > 1 || awayText.length > 1;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scoreLayer.scale, scoreLayer.scale);
      applyEditorialShadow(ctx, state.textShadow, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (state.template === 'fulltime_glow') {
        // Ref. 1 & 5: [Crest]  4  [FULL / TIME]  5  [Crest]
        const numSize = isMultiDigit ? 210 : 285;
        const digitOffset = isMultiDigit ? 185 : 155;
        const crestOffset = isMultiDigit ? 395 : 355;

        ctx.fillStyle = scoreColor;
        ctx.font = buildScoreFontString(fontMeta, numSize, state.scoreItalic);
        ctx.fillText(homeText, -digitOffset, 0);
        ctx.fillText(awayText, digitOffset, 0);

        // Stacked center status label ("FULL / TIME" or split headline words)
        const words = (state.headline || 'FINAL')
          .toUpperCase()
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        ctx.fillStyle = scoreColor;
        ctx.font = `700 ${words.length >= 2 ? 44 : 38}px "Anton", "Oswald", sans-serif`;
        if (words.length >= 2) {
          ctx.fillText(words[0].slice(0, 10), 0, -24);
          ctx.fillText(words.slice(1).join(' ').slice(0, 10), 0, 26);
        } else {
          ctx.fillText(words[0].slice(0, 10), 0, 0);
        }

        if (state.showCrests) {
          drawFloatingCrest(
            ctx,
            homeImg,
            state.homeSigla,
            scoreColor,
            -crestOffset,
            -4,
            132,
            state.textShadow
          );
          drawFloatingCrest(
            ctx,
            awayImg,
            state.awaySigla,
            scoreColor,
            crestOffset,
            -4,
            132,
            state.textShadow
          );
        }

        if (state.showSiglas || state.showTeamNames) {
          ctx.font = `700 22px ${fontMeta.metaFamily}`;
          ctx.fillStyle = hexToRgba(scoreColor, 0.9);
          const leftLbl = state.showTeamNames
            ? state.homeTeamName.slice(0, 18)
            : state.homeSigla;
          const rightLbl = state.showTeamNames
            ? state.awayTeamName.slice(0, 18)
            : state.awaySigla;
          ctx.fillText(leftLbl.toUpperCase(), -crestOffset, 92);
          ctx.fillText(rightLbl.toUpperCase(), crestOffset, 92);
        }
      } else if (state.template === 'espacio_libre') {
        // Ref. 2: Floating negative-space score: 1   [emblem / LOC × VIS]   3
        const numSize = isMultiDigit ? 185 : 240;
        const digitOffset = isMultiDigit ? 195 : 165;

        ctx.fillStyle = scoreColor;
        ctx.font = buildScoreFontString(fontMeta, numSize, state.scoreItalic);
        ctx.fillText(homeText, -digitOffset, 0);
        ctx.fillText(awayText, digitOffset, 0);

        if (brandImg) {
          drawFloatingCrest(ctx, brandImg, '', scoreColor, 0, -34, 42, state.textShadow);
        }
        ctx.fillStyle = hexToRgba(scoreColor, 0.92);
        ctx.font = `700 24px ${fontMeta.metaFamily}`;
        ctx.fillText(
          `${state.homeSigla} × ${state.awaySigla}`.toUpperCase(),
          0,
          brandImg ? 18 : 0
        );

        if (state.showCrests) {
          drawFloatingCrest(
            ctx,
            homeImg,
            state.homeSigla,
            scoreColor,
            -digitOffset - 135,
            0,
            88,
            state.textShadow
          );
          drawFloatingCrest(
            ctx,
            awayImg,
            state.awaySigla,
            scoreColor,
            digitOffset + 135,
            0,
            88,
            state.textShadow
          );
        }
      } else if (state.template === 'banda_color') {
        // Ref. 6: [Crest]   46  |  37   [Crest]
        const numSize = isMultiDigit ? 164 : 210;
        const digitOffset = isMultiDigit ? 132 : 112;
        const crestOffset = isMultiDigit ? 345 : 310;

        ctx.fillStyle = scoreColor;
        ctx.font = buildScoreFontString(fontMeta, numSize, state.scoreItalic);
        ctx.fillText(homeText, -digitOffset, 0);
        ctx.fillText(awayText, digitOffset, 0);

        // Crisp vertical divider line
        ctx.strokeStyle = hexToRgba(scoreColor, 0.72);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -68);
        ctx.lineTo(0, 68);
        ctx.stroke();

        if (state.showCrests) {
          drawFloatingCrest(
            ctx,
            homeImg,
            state.homeSigla,
            scoreColor,
            -crestOffset,
            0,
            116,
            false
          );
          drawFloatingCrest(
            ctx,
            awayImg,
            state.awaySigla,
            scoreColor,
            crestOffset,
            0,
            116,
            false
          );
        }
      } else {
        // Ref. 3 & 4 (editorial_barca & fallback): [Crest]  0 - 3  [Crest] + FINAL below
        const numSize = isMultiDigit ? 210 : 300;
        const digitOffset = isMultiDigit ? 175 : 148;
        const crestOffset = isMultiDigit ? 388 : 346;

        ctx.fillStyle = scoreColor;
        ctx.font = buildScoreFontString(fontMeta, numSize, state.scoreItalic);
        ctx.fillText(homeText, -digitOffset, 0);
        ctx.fillText(awayText, digitOffset, 0);

        // Refined thin dash separator
        ctx.font = buildScoreFontString(fontMeta, 110, state.scoreItalic);
        ctx.fillText('–', 0, -4);

        if (state.showCrests) {
          drawFloatingCrest(
            ctx,
            homeImg,
            state.homeSigla,
            scoreColor,
            -crestOffset,
            4,
            118,
            state.textShadow
          );
          drawFloatingCrest(
            ctx,
            awayImg,
            state.awaySigla,
            scoreColor,
            crestOffset,
            4,
            118,
            state.textShadow
          );
        }

        if (state.showSiglas || state.showTeamNames) {
          ctx.font = `600 22px ${fontMeta.metaFamily}`;
          ctx.fillStyle = hexToRgba(scoreColor, 0.9);
          const leftLbl = state.showTeamNames
            ? state.homeTeamName.slice(0, 18)
            : state.homeSigla;
          const rightLbl = state.showTeamNames
            ? state.awayTeamName.slice(0, 18)
            : state.awaySigla;
          ctx.fillText(leftLbl.toUpperCase(), -crestOffset, 90);
          ctx.fillText(rightLbl.toUpperCase(), crestOffset, 90);
        }

        // Crisp "FINAL" serif label directly under the giant digits (Ref. 3 & 4)
        const statusText = (state.headline || 'FINAL').toUpperCase().slice(0, 20);
        ctx.fillStyle = scoreColor;
        ctx.font = `700 66px ${fontMeta.headlineFamily}`;
        drawTrackedText(ctx, statusText, 0, 186, 4, 'center');

        // Minimalist 3-stripe accent bar under FINAL (inspired by Ref. 4)
        const barW = 24;
        const barH = 14;
        const barY = 236;
        ctx.fillStyle = accentColor;
        ctx.fillRect(-barW * 1.6, barY, barW, barH);
        ctx.fillStyle = scoreColor;
        ctx.fillRect(-barW * 0.5, barY, barW, barH);
        ctx.fillStyle = accentColor;
        ctx.fillRect(barW * 0.6, barY, barW, barH);
      }

      if (state.penaltyNote.trim()) {
        ctx.fillStyle = hexToRgba(scoreColor, 0.88);
        ctx.font = `600 24px ${fontMeta.metaFamily}`;
        ctx.fillText(state.penaltyNote.trim().slice(0, 36), 0, state.template === 'editorial_barca' ? 280 : 146);
      }

      ctx.restore();
    }
  } else {
    // SPLIT INDEPENDENT MODE (Ref. 7 & 8 — Place Home & Away scores anywhere independently!)
    const drawSingleSideScore = (
      layer: GraphicsLayerTransform,
      scoreText: string,
      sigla: string,
      teamName: string,
      crestImg: HTMLImageElement | null,
      side: 'home' | 'away'
    ) => {
      if (!layer.visible) return;
      const cx = (layer.x / 100) * W;
      const cy = (layer.y / 100) * H;
      const cleanScore = (scoreText || '0').trim().slice(0, 3);
      const numSize = cleanScore.length > 1 ? 230 : 320;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(layer.scale, layer.scale);
      applyEditorialShadow(ctx, state.textShadow, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Giant floating numeral
      ctx.fillStyle = scoreColor;
      ctx.font = buildScoreFontString(fontMeta, numSize, state.scoreItalic);
      ctx.fillText(cleanScore, 0, 0);

      // Subtle sigla / team label tucked cleanly beside or below the digit (Ref. 7 & 8)
      if (state.showSiglas || state.showTeamNames) {
        const labelText = (state.showTeamNames ? teamName.slice(0, 16) : sigla).toUpperCase();
        ctx.font = `500 28px ${fontMeta.metaFamily}`;
        ctx.fillStyle = hexToRgba(scoreColor, 0.94);

        if (state.template === 'diagonal_monaco') {
          ctx.textAlign = side === 'home' ? 'right' : 'left';
          ctx.fillText(labelText, side === 'home' ? -98 : 98, 12);
        } else {
          // Ref. 8 style: tucked cleanly inside the bottom of the giant digit
          ctx.textAlign = 'center';
          ctx.fillText(labelText, side === 'home' ? 22 : 34, 108);
        }
      }

      if (state.showCrests) {
        drawFloatingCrest(
          ctx,
          crestImg,
          sigla,
          scoreColor,
          side === 'home' ? -136 : 136,
          10,
          76,
          state.textShadow
        );
      }

      ctx.restore();
    };

    drawSingleSideScore(
      state.layers.homeScore,
      state.homeScore,
      state.homeSigla,
      state.homeTeamName,
      homeImg,
      'home'
    );
    drawSingleSideScore(
      state.layers.awayScore,
      state.awayScore,
      state.awaySigla,
      state.awayTeamName,
      awayImg,
      'away'
    );
  }

  // 7. LAYER: MINIMALIST BOX-LESS SCORERS (Ref. 3 & 4 — clean floating typography, zero card!)
  const scorersLayer = state.layers.scorers;
  const cleanHomeScorers = state.homeScorers.map((s) => s.trim()).filter(Boolean).slice(0, 6);
  const cleanAwayScorers = state.awayScorers.map((s) => s.trim()).filter(Boolean).slice(0, 6);
  const allScorers = [...cleanHomeScorers, ...cleanAwayScorers].slice(0, 8);

  if (scorersLayer.visible && allScorers.length > 0) {
    const cx = (scorersLayer.x / 100) * W;
    const cy = (scorersLayer.y / 100) * H;
    const lineH = 34;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scorersLayer.scale, scorersLayer.scale);
    applyEditorialShadow(ctx, true, false);
    ctx.textBaseline = 'middle';
    ctx.font = `600 24px ${fontMeta.metaFamily}`;
    ctx.fillStyle =
      state.template === 'editorial_barca' ? scoreColor : hexToRgba(scoreColor, 0.94);

    if (state.scorersAlign === 'split') {
      const maxRows = Math.max(cleanHomeScorers.length, cleanAwayScorers.length);
      const startY = -((maxRows - 1) * lineH) / 2;
      for (let i = 0; i < maxRows; i += 1) {
        const yPos = startY + i * lineH;
        if (cleanHomeScorers[i]) {
          ctx.textAlign = 'right';
          ctx.fillText(cleanHomeScorers[i].slice(0, 30), -36, yPos);
        }
        if (cleanAwayScorers[i]) {
          ctx.textAlign = 'left';
          ctx.fillText(cleanAwayScorers[i].slice(0, 30), 36, yPos);
        }
      }
    } else {
      const lines =
        state.scorersAlign === 'right'
          ? cleanAwayScorers.length > 0 && cleanHomeScorers.length === 0
            ? cleanAwayScorers
            : allScorers
          : allScorers;
      const startY = -((lines.length - 1) * lineH) / 2;
      ctx.textAlign = state.scorersAlign === 'right' ? 'right' : 'left';
      const anchorX = state.scorersAlign === 'right' ? 95 : -95;
      lines.forEach((line, idx) => {
        ctx.fillText(line.slice(0, 32), anchorX, startY + idx * lineH);
      });
    }

    ctx.restore();
  }

  // 8. LAYER: MINIMALIST BRAND / FOOTER MARK (Ref. 1, 3, 6, 7)
  const footerLayer = state.layers.footer;
  if (footerLayer.visible) {
    const cx = (footerLayer.x / 100) * W;
    const cy = (footerLayer.y / 100) * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(footerLayer.scale, footerLayer.scale);
    applyEditorialShadow(ctx, state.textShadow, false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (brandImg && state.template !== 'diagonal_monaco') {
      drawFloatingCrest(ctx, brandImg, '', '#ffffff', 0, -18, 56, state.textShadow);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = `600 18px ${fontMeta.metaFamily}`;
      drawTrackedText(
        ctx,
        (state.footerRight || '@intercarrerasufro').toUpperCase().slice(0, 30),
        0,
        28,
        2.5,
        'center'
      );
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `italic 600 32px "Playfair Display", Georgia, serif`;
      ctx.fillText((state.footerRight || 'Intercarreras UFRO').slice(0, 26), 0, 0);
    }

    ctx.restore();
  }
}
