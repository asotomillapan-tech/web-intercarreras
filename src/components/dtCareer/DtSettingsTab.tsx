import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudCheck,
  CloudDownload,
  CloudUpload,
  Gauge,
  HardDrive,
  Loader2,
  MapPin,
  Megaphone,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Shirt,
  Timer,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtKitPattern,
  type DtSettings,
} from '../../domain/dtCareer/types';
import {
  CLUB_COLOR_SWATCHES,
  colorDistance,
  getContrastTextColor,
  pickContrastingAwayColor,
} from '../../domain/dtCareer/clubValuation';
import { slugifyFanClubHandle } from '../../domain/dtCareer/narrativeEngine';
import { EDITORIAL_EASE, SectionKicker } from '../MotionPrimitives';
import type { DtSaveSlotIndex, DtSaveSlotSummary } from './DtSetupView';

interface DtSettingsTabProps {
  state: DtCareerState;
  activeSlot: DtSaveSlotIndex;
  slotSummaries: Record<DtSaveSlotIndex, DtSaveSlotSummary | null>;
  isAuthenticated: boolean;
  cloudSyncStatus: 'idle' | 'saving' | 'synced' | 'error';
  lastCloudSyncAt: number | null;
  onManualCloudSync: () => void;
  onOpenAuth: () => void;
  onUpdateSettings: (next: DtSettings) => void;
  onSwitchSlot: (slot: DtSaveSlotIndex) => void;
  onCreateInSlot: (slot: DtSaveSlotIndex) => void;
  onResetCareer: () => void;
}

const KIT_PATTERNS: Array<{ id: DtKitPattern; label: string }> = [
  { id: 'solid', label: 'Lisa clásica' },
  { id: 'stripes', label: 'Franjas verticales' },
  { id: 'sash', label: 'Banda diagonal' },
  { id: 'hoops', label: 'Aros horizontales' },
];

function MiniJerseyPreview({
  label,
  color,
  pattern,
  sigla,
  dorsal,
}: {
  label: string;
  color: string;
  pattern: DtKitPattern;
  sigla: string;
  dorsal: string;
}) {
  const ink = getContrastTextColor(color);
  const accent =
    ink === '#ffffff' ? 'rgba(255,255,255,0.24)' : 'rgba(5,5,7,0.18)';

  return (
    <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 flex items-center gap-4">
      <svg
        viewBox="0 0 64 64"
        className="w-16 h-16 shrink-0 drop-shadow-lg"
        aria-label={`Vista previa camiseta ${label}`}
      >
        <defs>
          <clipPath id={`jersey-clip-${label}`}>
            <path d="M18 10 L25 8 Q32 13 39 8 L46 10 L58 22 L50 30 L45 25 L45 56 L19 56 L19 25 L14 30 L6 22 Z" />
          </clipPath>
        </defs>
        <path
          d="M18 10 L25 8 Q32 13 39 8 L46 10 L58 22 L50 30 L45 25 L45 56 L19 56 L19 25 L14 30 L6 22 Z"
          fill={color}
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="1.4"
        />
        {pattern !== 'solid' && (
          <g clipPath={`url(#jersey-clip-${label})`}>
            {pattern === 'stripes' && (
              <>
                <rect x="21" y="6" width="5" height="54" fill={accent} />
                <rect x="30" y="6" width="5" height="54" fill={accent} />
                <rect x="39" y="6" width="5" height="54" fill={accent} />
              </>
            )}
            {pattern === 'sash' && (
              <line
                x1="12"
                y1="10"
                x2="52"
                y2="56"
                stroke={accent}
                strokeWidth="10"
              />
            )}
            {pattern === 'hoops' && (
              <>
                <rect x="6" y="18" width="52" height="6" fill={accent} />
                <rect x="6" y="31" width="52" height="6" fill={accent} />
                <rect x="6" y="44" width="52" height="6" fill={accent} />
              </>
            )}
          </g>
        )}
        <text
          x="32"
          y="39"
          textAnchor="middle"
          fontSize="16"
          fontWeight="700"
          fontFamily="monospace"
          fill={ink}
        >
          {dorsal}
        </text>
      </svg>

      <div className="min-w-0">
        <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-500">
          {label}
        </p>
        <p className="text-sm font-medium text-white truncate">{sigla}</p>
        <p className="text-[11px] font-mono text-zinc-400 uppercase">{color}</p>
      </div>
    </div>
  );
}

export function DtSettingsTab({
  state,
  activeSlot,
  slotSummaries,
  isAuthenticated,
  cloudSyncStatus,
  lastCloudSyncAt,
  onManualCloudSync,
  onOpenAuth,
  onUpdateSettings,
  onSwitchSlot,
  onCreateInSlot,
  onResetCareer,
}: DtSettingsTabProps) {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const [fanClubName, setFanClubName] = useState(state.settings.fanClubName);
  const [fanChant, setFanChant] = useState(
    state.settings.fanChant || userClub?.fanChant || ''
  );
  const [stadiumName, setStadiumName] = useState(
    state.settings.stadiumName || userClub?.stadiumName || ''
  );
  const [primaryColor, setPrimaryColor] = useState(state.settings.primaryColor);
  const [awayColor, setAwayColor] = useState(
    state.settings.awayColor ||
      userClub?.awayColor ||
      pickContrastingAwayColor(state.settings.primaryColor)
  );
  const [kitPattern, setKitPattern] = useState<DtKitPattern>(
    state.settings.kitPattern || userClub?.kitPattern || 'solid'
  );
  const [editingKit, setEditingKit] = useState<'home' | 'away'>('home');
  const [periodDuration, setPeriodDuration] = useState(
    state.settings.periodDurationSeconds
  );
  const [soundEnabled, setSoundEnabled] = useState(
    state.settings.soundEnabled ?? true
  );
  const [defaultSimSpeed, setDefaultSimSpeed] = useState<1 | 2>(
    state.settings.defaultSimSpeed ?? 1
  );
  const [savedFeedback, setSavedFeedback] = useState(false);

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const kitClashWarning = colorDistance(primaryColor, awayColor) < 110;
  const activeColorValue = editingKit === 'home' ? primaryColor : awayColor;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      primaryColor,
      awayColor,
      kitPattern,
      fanClubName: fanClubName.trim() || state.settings.fanClubName,
      fanChant: fanChant.trim() || userClub?.fanChant || `¡Vamos ${userClub?.sigla ?? 'UFRO'}!`,
      stadiumName:
        stadiumName.trim() || userClub?.stadiumName || 'Cancha Principal Campus Andrés Bello',
      periodDurationSeconds: periodDuration,
      soundEnabled,
      defaultSimSpeed,
    });
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2200);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
      className="max-w-4xl space-y-5"
    >
      <form
        onSubmit={handleSave}
        className="obsidian-card rounded-3xl p-6 sm:p-8 space-y-7"
      >
        <div className="border-b border-white/[0.08] pb-4 space-y-1.5">
          <SectionKicker index="01" label="Identidad y Equipación del Club" />
          <h3 className="text-xl font-medium text-white">
            Personalización de{' '}
            <span className="font-editorial text-[#c8ceff]">
              {userClub?.nombre ?? 'tu equipo'}
            </span>
          </h3>
          <p className="text-xs text-zinc-400">
            Configura camiseta local y visitante (el simulador garantiza que nunca choquen los colores en cancha), patrón, barra, cántico, cancha local y preferencias del partido 2D.
          </p>
        </div>

        {/* Live Dual Jersey Preview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <MiniJerseyPreview
            label="Camiseta Local"
            color={primaryColor}
            pattern={kitPattern}
            sigla={userClub?.sigla ?? 'UFRO'}
            dorsal="10"
          />
          <MiniJerseyPreview
            label="Camiseta Visitante"
            color={awayColor}
            pattern={kitPattern}
            sigla={userClub?.sigla ?? 'UFRO'}
            dorsal="7"
          />
        </div>

        {kitClashWarning && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Tus colores local y visitante son muy parecidos. Elige un visitante con mayor contraste.
              </span>
            </div>
            <button
              type="button"
              id="btn-dt-auto-contrast-away"
              onClick={() => setAwayColor(pickContrastingAwayColor(primaryColor))}
              className="min-h-[34px] px-3.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-100 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Auto-contrastar visitante</span>
            </button>
          </div>
        )}

        {/* Home / Away 24-Color Picker */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-medium text-zinc-300">
              <Palette className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Paleta ampliada (24 colores oficiales)</span>
            </label>
            <div className="inline-flex items-center rounded-full bg-[#111117] border border-white/[0.08] p-1 gap-1">
              <button
                type="button"
                id="btn-dt-edit-kit-home"
                onClick={() => setEditingKit('home')}
                className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  editingKit === 'home'
                    ? 'bg-white text-[#050507]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Local
              </button>
              <button
                type="button"
                id="btn-dt-edit-kit-away"
                onClick={() => setEditingKit('away')}
                className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  editingKit === 'away'
                    ? 'bg-white text-[#050507]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Visitante
              </button>
            </div>
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-12 gap-2.5">
            {CLUB_COLOR_SWATCHES.map((swatch) => {
              const selected = activeColorValue.toLowerCase() === swatch.hex.toLowerCase();
              const checkColor = getContrastTextColor(swatch.hex);
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.name}
                  aria-label={`${editingKit === 'home' ? 'Local' : 'Visitante'}: ${swatch.name}`}
                  onClick={() => {
                    if (editingKit === 'home') {
                      setPrimaryColor(swatch.hex);
                    } else {
                      setAwayColor(swatch.hex);
                    }
                  }}
                  style={{ backgroundColor: swatch.hex }}
                  className={`h-10 rounded-xl border-2 flex items-center justify-center cursor-pointer transition-transform ${
                    selected
                      ? 'border-white scale-110 ring-2 ring-[#707ef9]'
                      : 'border-white/20 hover:scale-105'
                  }`}
                >
                  {selected && (
                    <Check className="w-4 h-4" style={{ color: checkColor }} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Kit Pattern Selector */}
        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-xs font-medium text-zinc-300">
            <Shirt className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>Diseño / Patrón de camiseta</span>
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {KIT_PATTERNS.map((pat) => (
              <button
                key={pat.id}
                type="button"
                id={`btn-dt-pattern-${pat.id}`}
                onClick={() => setKitPattern(pat.id)}
                className={`min-h-[40px] rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  kitPattern === pat.id
                    ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                    : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
                }`}
              >
                {pat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Club Identity Text Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="dt-fanclub-name"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-300"
            >
              <Megaphone className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Nombre de la Hinchada / Barra</span>
            </label>
            <input
              id="dt-fanclub-name"
              type="text"
              value={fanClubName}
              onChange={(e) => setFanClubName(e.target.value)}
              maxLength={40}
              className="w-full min-h-[44px] rounded-xl bg-[#111117] border border-white/[0.1] px-3.5 text-sm text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="dt-stadium-name"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-300"
            >
              <MapPin className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Nombre de la Cancha / Sede Local</span>
            </label>
            <input
              id="dt-stadium-name"
              type="text"
              value={stadiumName}
              onChange={(e) => setStadiumName(e.target.value)}
              maxLength={55}
              placeholder="Ej: Cancha Sintética Norte UFRO"
              className="w-full min-h-[44px] rounded-xl bg-[#111117] border border-white/[0.1] px-3.5 text-sm text-white"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label
              htmlFor="dt-fan-chant"
              className="block text-xs font-medium text-zinc-300"
            >
              Cántico / Lema oficial de la hinchada (aparece en previas, noticias y en vivo)
            </label>
            <input
              id="dt-fan-chant"
              type="text"
              value={fanChant}
              onChange={(e) => setFanChant(e.target.value)}
              maxLength={80}
              placeholder="Ej: ¡Dale, dale que hoy ganamos en la UFRO!"
              className="w-full min-h-[44px] rounded-xl bg-[#111117] border border-white/[0.1] px-3.5 text-sm text-white"
            />
          </div>
        </div>

        {/* Live News & Social Media Preview for Fan Club Identity */}
        <div className="rounded-2xl bg-[#0b0b10] border border-white/[0.08] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#a5b0ff]">
              Vista previa en Noticias, Gala TOTY y Redes UFRO
            </p>
            <span className="text-[11px] font-mono text-zinc-400">
              {slugifyFanClubHandle(fanClubName || userClub?.fanClubName, userClub?.sigla ?? 'UFRO')}
            </span>
          </div>
          <div className="rounded-xl bg-[#111117] border border-white/[0.06] p-3.5 space-y-2">
            <p className="text-xs font-medium text-white">
              “{userClub?.nombre ?? 'Tu club'} festeja con{' '}
              <span className="text-[#c8ceff]">
                {fanClubName.trim() || userClub?.fanClubName || 'tu hinchada'}
              </span>{' '}
              en{' '}
              <span className="text-zinc-200">
                {stadiumName.trim() || userClub?.stadiumName || 'el Campus Andrés Bello'}
              </span>
              ”
            </p>
            <div className="rounded-lg bg-[#08080c] border border-white/[0.05] px-3 py-2 text-xs text-zinc-300">
              <span className="font-mono text-[#a5b0ff] mr-2">
                {slugifyFanClubHandle(fanClubName || userClub?.fanClubName, userClub?.sigla ?? 'UFRO')}
              </span>
              <span>
                ¡FIESTA TOTAL DE {(fanClubName.trim() || userClub?.fanClubName || 'LA HINCHADA').toUpperCase()}!{' '}
                {fanChant.trim() || userClub?.fanChant || `¡Vamos ${userClub?.sigla ?? 'UFRO'}!`}
              </span>
            </div>
          </div>
        </div>

        {/* Match Simulator Preferences */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-white/[0.08]">
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <Timer className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Duración ({meta.periodLabel.toLowerCase()})</span>
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {[20, 30, 60].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setPeriodDuration(sec)}
                  className={`min-h-[38px] rounded-full text-xs font-mono border cursor-pointer ${
                    periodDuration === sec
                      ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                  }`}
                >
                  {sec === 60 ? '1m' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <Gauge className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Velocidad inicial 2D</span>
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {([1, 2] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setDefaultSimSpeed(sp)}
                  className={`min-h-[38px] rounded-full text-xs font-mono border cursor-pointer ${
                    defaultSimSpeed === sp
                      ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                  }`}
                >
                  {sp}x {sp === 1 ? 'Normal' : 'Rápido'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#a5b0ff]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
              )}
              <span>Audio en cancha</span>
            </label>
            <button
              type="button"
              id="btn-dt-settings-audio"
              onClick={() => setSoundEnabled((v) => !v)}
              className={`w-full min-h-[38px] rounded-full text-xs font-medium border cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-[#111117] border-white/[0.08] text-zinc-400'
              }`}
            >
              {soundEnabled ? 'Sonido activado (silbato y gol)' : 'Silenciado por defecto'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.08]">
          {savedFeedback ? (
            <span className="text-xs text-emerald-400 flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> Ajustes guardados y aplicados al club
            </span>
          ) : (
            <span className="text-xs text-zinc-500">
              Guardado automático local activo · Protección anti-choque de colores siempre activa
            </span>
          )}
          <motion.button
            type="submit"
            id="btn-dt-save-settings"
            whileTap={{ scale: 0.98 }}
            className="min-h-[44px] px-6 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
          >
            Guardar ajustes
          </motion.button>
        </div>
      </form>

      {/* 3-Slot Save Manager (Local IndexedDB + Compressed Cloud Backup) */}
      <div className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <SectionKicker index="02" label="Ranuras de Guardado Local y Nube" />
            <h3 className="text-base font-medium text-white mt-1 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#a5b0ff]" />
              <span>3 Carreras Simultáneas (Ranura {activeSlot} activa)</span>
            </h3>
          </div>

          {isAuthenticated ? (
            <button
              type="button"
              id="btn-dt-cloud-sync-now"
              disabled={cloudSyncStatus === 'saving'}
              onClick={onManualCloudSync}
              className="min-h-[38px] px-4 rounded-full bg-[#707ef9]/20 hover:bg-[#707ef9]/30 border border-[#707ef9]/45 text-[#dbe0ff] text-xs font-medium inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {cloudSyncStatus === 'saving' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Respaldando en nube...</span>
                </>
              ) : cloudSyncStatus === 'synced' ? (
                <>
                  <CloudCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Guardar en la nube ahora</span>
                </>
              ) : (
                <>
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>Guardar en la nube ahora</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[38px] px-4 rounded-full bg-[#111117] hover:border-[#707ef9] border border-white/[0.14] text-zinc-200 text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Conectar Google para nube</span>
            </button>
          )}
        </div>

        <p className="text-xs text-zinc-400">
          {isAuthenticated
            ? cloudSyncStatus === 'error'
              ? 'Tu partida está segura en este dispositivo (IndexedDB). No se pudo conectar con la nube ahora; reintenta con el botón superior.'
              : lastCloudSyncAt
                ? `Guardado automático local (IndexedDB) y respaldo comprimido en la nube sincronizado (${new Date(lastCloudSyncAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}).`
                : 'Guardado automático local (IndexedDB) y respaldo comprimido en la nube activos para tu cuenta Google.'
            : 'Tus partidas se guardan automáticamente en este dispositivo con almacenamiento de alta capacidad. Conecta tu cuenta Google para respaldarlas en la nube.'}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {([1, 2, 3] as DtSaveSlotIndex[]).map((slotNum) => {
            const summary = slotSummaries[slotNum];
            const isCurrent = activeSlot === slotNum;
            const status = summary?.storageStatus ?? 'local';
            return (
              <div
                key={slotNum}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                  isCurrent
                    ? 'bg-[#121322] border-[#707ef9]/60'
                    : 'bg-[#0e0e14] border-white/[0.08]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-[#a5b0ff]">
                      Ranura {slotNum}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {summary && status === 'synced' && (
                        <span title="Sincronizada en la nube" className="inline-flex">
                          <CloudCheck className="w-3 h-3 text-emerald-400" />
                        </span>
                      )}
                      {summary && status === 'cloud' && (
                        <span title="Solo en la nube" className="inline-flex">
                          <CloudDownload className="w-3 h-3 text-[#c8ceff]" />
                        </span>
                      )}
                      {isCurrent && (
                        <span className="text-[10px] font-mono text-emerald-300">En uso</span>
                      )}
                    </div>
                  </div>
                  {summary ? (
                    <>
                      <p className="text-xs font-medium text-white truncate">
                        {summary.clubName}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        DT {summary.managerName} · {summary.seasonYear}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-500 tabular-nums">
                        {summary.disciplineLabel} · {summary.recordLabel}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-zinc-500">Ranura vacía disponible</p>
                  )}
                </div>

                {isCurrent ? (
                  <span className="text-[11px] text-zinc-400 font-medium">
                    {isAuthenticated ? 'Guardado local + nube' : 'Guardado local activo'}
                  </span>
                ) : summary ? (
                  <button
                    type="button"
                    onClick={() => onSwitchSlot(slotNum)}
                    className="min-h-[34px] px-3 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {status === 'cloud' ? (
                      <>
                        <CloudDownload className="w-3 h-3" />
                        <span>Cargar de la nube</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 fill-current" />
                        <span>Cambiar a esta</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onCreateInSlot(slotNum)}
                    className="min-h-[34px] px-3 rounded-full border border-white/[0.14] hover:border-[#707ef9] text-zinc-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Crear carrera aquí</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="obsidian-card rounded-2xl border-rose-500/25 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-white">
            Reiniciar Ranura {activeSlot} en NOT F.C
          </p>
          <p className="text-xs text-zinc-400">
            Borra la partida actual de la Ranura {activeSlot} y vuelve a la portada para elegir otra ranura o entrenador.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetCareer}
          className="min-h-[40px] px-5 rounded-full border border-rose-500/40 text-rose-300 hover:bg-rose-500/15 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Borrar ranura {activeSlot}</span>
        </button>
      </div>
    </motion.div>
  );
}
