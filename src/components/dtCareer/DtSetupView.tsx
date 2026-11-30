import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Play,
  RotateCcw,
  Trophy,
  User,
} from 'lucide-react';
import { UFRO_CAREERS } from '../../data/ufroSeed';
import type { DtCareerLeaderboardRecord } from '../../services/repositories/votingRepository';
import type { ManagerGender } from '../../domain/dtCareer/types';
import { getCareerYearsTotal } from '../../domain/dtCareer/clubValuation';
import { TeamCrest } from '../TeamCrest';

interface DtSetupViewProps {
  initialName: string;
  initialCareer: string;
  hasSavedCareer: boolean;
  savedCareerSummary?: {
    managerName: string;
    clubName: string;
    seasonYear: number;
    dateLabel: string;
  } | null;
  leaderboard: DtCareerLeaderboardRecord[];
  leaderboardLoading: boolean;
  weekKey: string;
  onResumeSaved: () => void;
  onDeleteSaved: () => void;
  onContinueToTeamSelect: (data: {
    name: string;
    gender: ManagerGender;
    career: string;
    facultad: string;
  }) => void;
  onBackToHub: () => void;
}

export function DtSetupView({
  initialName,
  initialCareer,
  hasSavedCareer,
  savedCareerSummary,
  leaderboard,
  leaderboardLoading,
  weekKey,
  onResumeSaved,
  onDeleteSaved,
  onContinueToTeamSelect,
  onBackToHub,
}: DtSetupViewProps) {
  const [name, setName] = useState(initialName);
  const [gender, setGender] = useState<ManagerGender>('Masculino');
  const [career, setCareer] = useState(
    UFRO_CAREERS.some((c) => c.carrera === initialCareer)
      ? initialCareer
      : UFRO_CAREERS[0].carrera
  );
  const [error, setError] = useState<string | null>(null);

  const selectedCareerObj =
    UFRO_CAREERS.find((c) => c.carrera === career) ?? UFRO_CAREERS[0];
  const yearsTotal = getCareerYearsTotal(selectedCareerObj.carrera);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Ingresa un nombre de al menos 2 caracteres para tu Director Técnico.');
      return;
    }
    setError(null);
    onContinueToTeamSelect({
      name: trimmed,
      gender,
      career: selectedCareerObj.carrera,
      facultad: selectedCareerObj.facultad,
    });
  };

  return (
    <div className="min-h-[82vh] bg-[#050507] text-zinc-100 pb-16">
      {/* Header */}
      <div className="border-b border-white/[0.08]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver a Minijuegos</span>
            </button>
            <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
              Modo Carrera <span className="font-editorial text-[#c8ceff]">Director Técnico</span>
            </h1>
          </div>
          <div className="text-xs text-zinc-400 font-mono tabular-nums">
            TEMPORADA 2027 · INTERCARRERAS UFRO
          </div>
        </div>
      </div>

      {/* Main Split: Left Manager Data | Right Global Weekly Rankings */}
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Manager creation form + Resume card */}
          <div className="lg:col-span-5 space-y-5">
            {hasSavedCareer && savedCareerSummary && (
              <div className="rounded-2xl bg-[#0c0c10] border border-[#707ef9]/40 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#c8ceff] uppercase tracking-[0.08em]">
                    Carrera guardada
                  </span>
                  <span className="text-xs font-mono text-zinc-400 tabular-nums">
                    {savedCareerSummary.seasonYear}
                  </span>
                </div>
                <div>
                  <p className="text-base font-medium text-white">
                    {savedCareerSummary.managerName} · {savedCareerSummary.clubName}
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">{savedCareerSummary.dateLabel}</p>
                </div>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    id="btn-dt-resume"
                    onClick={onResumeSaved}
                    className="flex-1 min-h-[44px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-4 py-2.5 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Continuar carrera</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDeleteSaved}
                    className="min-h-[44px] rounded-xl border border-white/[0.1] hover:border-red-500/40 text-zinc-400 hover:text-red-300 text-xs font-medium px-3.5 py-2.5 flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Borrar partida local"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Borrar</span>
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-6 space-y-5"
            >
              <div className="space-y-1 border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-xs text-[#a5b0ff] font-medium">
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Credencial de Entrenador</span>
                </div>
                <h2 className="text-xl font-medium text-white">Datos del Director Técnico</h2>
                <p className="text-xs text-zinc-400">
                  Tu carrera universitaria define cuántos años podrás dirigir en el Intercarreras (con opción de Postgrado).
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="dt-manager-name"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    Nombre del Entrenador
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="dt-manager-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={48}
                      placeholder="Ej. Matías Valenzuela"
                      className="w-full min-h-[44px] rounded-xl bg-[#111117] border border-white/[0.1] focus:border-[#707ef9] focus:outline-none pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-zinc-300 mb-1.5">Género</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Masculino', 'Femenino', 'Otro'] as ManagerGender[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGender(g)}
                        className={`min-h-[44px] rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          gender === g
                            ? 'bg-[#707ef9]/20 border-[#707ef9] text-white'
                            : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="dt-manager-career"
                    className="block text-xs font-medium text-zinc-300 mb-1.5"
                  >
                    Carrera UFRO
                  </label>
                  <select
                    id="dt-manager-career"
                    value={career}
                    onChange={(e) => setCareer(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#111117] border border-white/[0.1] focus:border-[#707ef9] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                  >
                    {UFRO_CAREERS.map((c) => (
                      <option key={c.carrera} value={c.carrera} className="bg-[#111117]">
                        {c.carrera}
                      </option>
                    ))}
                  </select>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span className="truncate">{selectedCareerObj.facultad}</span>
                    <span className="font-mono text-zinc-300 tabular-nums shrink-0">
                      Duración: {yearsTotal} años (+2 postgrado)
                    </span>
                  </div>
                </div>
              </div>

              {error && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/25 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                id="btn-dt-to-team-select"
                className="w-full min-h-[46px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Elegir equipo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* RIGHT: Global Weekly Rankings */}
          <div className="lg:col-span-7 rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
            <div className="p-6 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#a5b0ff] font-medium">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Ranking Global Semanal</span>
                </div>
                <h2 className="text-xl font-medium text-white mt-0.5">
                  Mejores Carreras de DT · UFRO
                </h2>
              </div>
              <span className="text-xs font-mono text-zinc-400 tabular-nums">
                Semana {weekKey}
              </span>
            </div>

            {leaderboardLoading ? (
              <div className="p-8 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-12 rounded-xl bg-white/[0.04] animate-pulse"
                  />
                ))}
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Award className="w-8 h-8 text-zinc-600 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-zinc-200">
                    Aún no hay carreras registradas esta semana
                  </p>
                  <p className="text-xs text-zinc-500 max-w-md mx-auto">
                    Completa tu trayectoria universitaria como Director Técnico y guarda tu carrera al finalizar para liderar el ranking global semanal.
                  </p>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-[0.06em] text-zinc-500">
                      <th className="py-3 pl-5 pr-2 font-medium w-10">#</th>
                      <th className="py-3 px-2 font-medium">Director Técnico</th>
                      <th className="py-3 px-2 font-medium hidden sm:table-cell">Club · Disciplina</th>
                      <th className="py-3 px-2 font-medium text-right">Títulos</th>
                      <th className="py-3 px-2 font-medium text-right hidden sm:table-cell">Récord</th>
                      <th className="py-3 pl-2 pr-5 font-medium text-right">Puntaje</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-xs">
                    {leaderboard.slice(0, 15).map((entry, idx) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="py-3 pl-5 pr-2 font-mono text-zinc-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-2">
                          <p className="font-medium text-white truncate max-w-[170px]">
                            {entry.managerName}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate max-w-[170px]">
                            {entry.career}
                          </p>
                        </td>
                        <td className="py-3 px-2 hidden sm:table-cell">
                          <div className="flex items-center gap-2">
                            <TeamCrest
                              escudo={entry.clubEscudo}
                              sigla={entry.clubSigla}
                              nombre={entry.clubName}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <p className="text-zinc-200 truncate max-w-[160px]">
                                {entry.clubName}
                              </p>
                              <p className="text-[11px] text-zinc-500 truncate">
                                {entry.disciplineLabel}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-amber-300 tabular-nums">
                          {entry.titlesCount}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-zinc-400 tabular-nums hidden sm:table-cell">
                          {entry.wins}G-{entry.draws}E-{entry.losses}P
                        </td>
                        <td className="py-3 pl-2 pr-5 text-right font-mono font-semibold text-[#c8ceff] tabular-nums">
                          {entry.score.toLocaleString('es-CL')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
