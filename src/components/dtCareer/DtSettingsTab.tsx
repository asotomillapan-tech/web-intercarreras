import { useState } from 'react';
import { Check, Palette, RotateCcw, Timer } from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtSettings,
} from '../../domain/dtCareer/types';

interface DtSettingsTabProps {
  state: DtCareerState;
  onUpdateSettings: (next: DtSettings) => void;
  onResetCareer: () => void;
}

const COLOR_SWATCHES = [
  '#707ef9', '#38bdf8', '#10b981', '#f59e0b',
  '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6',
];

export function DtSettingsTab({
  state,
  onUpdateSettings,
  onResetCareer,
}: DtSettingsTabProps) {
  const [fanClubName, setFanClubName] = useState(state.settings.fanClubName);
  const [primaryColor, setPrimaryColor] = useState(state.settings.primaryColor);
  const [periodDuration, setPeriodDuration] = useState(
    state.settings.periodDurationSeconds
  );
  const [savedFeedback, setSavedFeedback] = useState(false);

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      primaryColor,
      fanClubName: fanClubName.trim() || state.settings.fanClubName,
      periodDurationSeconds: periodDuration,
    });
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2000);
  };

  return (
    <div className="max-w-2xl space-y-5">
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-6 space-y-6"
      >
        <div className="border-b border-white/[0.08] pb-3">
          <h3 className="text-base font-medium text-white">Ajustes de la Carrera</h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Personaliza la identidad de tu club, el nombre de la barra y la duración de los partidos simulados.
          </p>
        </div>

        {/* Club Primary Color */}
        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-xs font-medium text-zinc-300">
            <Palette className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>Color principal del club en cancha</span>
          </label>
          <div className="flex flex-wrap gap-2.5">
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setPrimaryColor(hex)}
                style={{ backgroundColor: hex }}
                className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center cursor-pointer transition-transform ${
                  primaryColor === hex
                    ? 'border-white scale-110'
                    : 'border-white/20 hover:scale-105'
                }`}
                aria-label={`Color ${hex}`}
              >
                {primaryColor === hex && <Check className="w-4 h-4 text-white" />}
              </button>
            ))}
          </div>
        </div>

        {/* Hinchada Name */}
        <div className="space-y-1.5">
          <label
            htmlFor="dt-fanclub-name"
            className="block text-xs font-medium text-zinc-300"
          >
            Nombre de la Hinchada / Barra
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

        {/* Period Duration */}
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs font-medium text-zinc-300">
            <Timer className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>
              Duración visual por {meta.periodLabel.toLowerCase()} ({meta.periodsCount} {meta.periodLabel.toLowerCase()}s)
            </span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[20, 30, 60].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setPeriodDuration(sec)}
                className={`min-h-[42px] rounded-xl text-xs font-mono border cursor-pointer ${
                  periodDuration === sec
                    ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                    : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                }`}
              >
                {sec === 60 ? '1 min' : `${sec} seg`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
          {savedFeedback ? (
            <span className="text-xs text-emerald-400 flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> Cambios guardados
            </span>
          ) : (
            <span className="text-xs text-zinc-500">Guardado automático local activo</span>
          )}
          <button
            type="submit"
            className="min-h-[42px] px-5 rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
          >
            Guardar ajustes
          </button>
        </div>
      </form>

      <div className="rounded-2xl bg-[#0c0c10] border border-rose-500/25 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-white">Reiniciar Modo Carrera</p>
          <p className="text-xs text-zinc-400">
            Vuelve a la pantalla inicial para crear un nuevo entrenador desde cero.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetCareer}
          className="min-h-[40px] px-4 rounded-xl border border-rose-500/40 text-rose-300 hover:bg-rose-500/15 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Nueva carrera</span>
        </button>
      </div>
    </div>
  );
}
