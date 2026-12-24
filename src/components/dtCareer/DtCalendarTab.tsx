import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Crown, FastForward } from 'lucide-react';
import type { DtCareerState } from '../../domain/dtCareer/types';
import {
  diffDaysISO,
  formatCareerDateSpanish,
  parseISODate,
} from '../../domain/dtCareer/seasonEngine';

interface DtCalendarTabProps {
  state: DtCareerState;
  onSimulateUntilDate: (targetDateISO: string) => void;
  onOpenTotyGala?: (seasonYear?: number) => void;
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function DtCalendarTab({ state, onSimulateUntilDate, onOpenTotyGala }: DtCalendarTabProps) {
  const curDate = parseISODate(state.currentDateISO);
  const [viewMonth, setViewMonth] = useState(curDate.getUTCMonth()); // 0..11
  const [selectedDateISO, setSelectedDateISO] = useState<string>(state.currentDateISO);

  const year = state.seasonYear;

  const eventsByDate = useMemo(() => {
    const map = new Map<string, typeof state.calendarEvents>();
    for (const ev of state.calendarEvents) {
      const list = map.get(ev.dateISO) ?? [];
      list.push(ev);
      map.set(ev.dateISO, list);
      if (ev.type === 'RECESS' && ev.endDateISO && ev.endDateISO > ev.dateISO) {
        let cursor = ev.dateISO;
        for (let i = 0; i < 6; i++) {
          const d = parseISODate(cursor);
          d.setUTCDate(d.getUTCDate() + 1);
          cursor = d.toISOString().slice(0, 10);
          if (cursor > ev.endDateISO) break;
          const rList = map.get(cursor) ?? [];
          rList.push(ev);
          map.set(cursor, rList);
        }
      }
    }
    return map;
  }, [state.calendarEvents]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(Date.UTC(year, viewMonth, 1, 12, 0, 0));
    const daysInMonth = new Date(Date.UTC(year, viewMonth + 1, 0, 12, 0, 0)).getUTCDate();
    // Monday=0 ... Sunday=6
    const startOffset = (firstDay.getUTCDay() + 6) % 7;
    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push({ iso: null, day: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, day: d });
    }
    return cells;
  }, [year, viewMonth]);

  const selectedEvents = eventsByDate.get(selectedDateISO) ?? [];
  const daysAhead = diffDaysISO(state.currentDateISO, selectedDateISO);
  const canSimToSelected =
    daysAhead > 0 && state.seasonStage !== 'FIN_TEMPORADA';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Calendar Grid */}
      <div className="lg:col-span-8 rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.1em] text-[#a5b0ff]">
              Calendario Académico UFRO · Lun–Vie
            </p>
            <h3 className="text-lg font-medium text-white">
              {MONTH_NAMES[viewMonth]} {year}
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={viewMonth <= 2}
              onClick={() => setViewMonth((m) => Math.max(2, m - 1))}
              className="w-9 h-9 rounded-lg bg-[#111117] border border-white/[0.1] disabled:opacity-30 flex items-center justify-center text-zinc-200 cursor-pointer"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={viewMonth >= 10}
              onClick={() => setViewMonth((m) => Math.min(10, m + 1))}
              className="w-9 h-9 rounded-lg bg-[#111117] border border-white/[0.1] disabled:opacity-30 flex items-center justify-center text-zinc-200 cursor-pointer"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {WEEKDAYS.map((w) => (
              <div
                key={w}
                className="text-center text-[11px] font-medium text-zinc-500 py-1"
              >
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell, idx) => {
              if (!cell.iso || !cell.day) {
                return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
              }
              const evs = eventsByDate.get(cell.iso) ?? [];
              const isToday = cell.iso === state.currentDateISO;
              const isSelected = cell.iso === selectedDateISO;
              const isPast = cell.iso < state.currentDateISO;
              const isRecess = evs.some((ev) => ev.type === 'RECESS');
              const isWeekend = idx % 7 === 5 || idx % 7 === 6;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDateISO(cell.iso!)}
                  className={`h-14 sm:h-16 rounded-xl p-1.5 border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#707ef9]/25 border-[#707ef9]'
                      : isRecess
                        ? 'bg-cyan-500/12 border-cyan-400/30 hover:border-cyan-300/60'
                        : isToday
                          ? 'bg-white/[0.08] border-white/40'
                          : isWeekend
                            ? 'bg-[#09090d] border-white/[0.04] text-zinc-600'
                            : 'bg-[#111117] border-white/[0.06] hover:border-white/20'
                  } ${isPast ? 'opacity-55' : ''}`}
                >
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isToday ? 'text-white font-bold' : 'text-zinc-300'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {evs.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap">
                      {evs.slice(0, 2).map((ev) => (
                        <span
                          key={ev.id}
                          className={`w-2 h-2 rounded-full ${
                            ev.type === 'MATCH'
                              ? 'bg-emerald-400'
                              : ev.type === 'CUP'
                                ? 'bg-amber-400'
                                : ev.type === 'TRANSFER_WINDOW'
                                  ? 'bg-[#707ef9]'
                                  : ev.type === 'UFRO_SELECTION'
                                    ? 'bg-sky-400'
                                    : ev.type === 'TOTY_GALA'
                                      ? 'bg-yellow-300 ring-2 ring-amber-400/60'
                                      : ev.type === 'RECESS'
                                        ? 'bg-cyan-400'
                                        : 'bg-rose-400'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-white/[0.08] flex flex-wrap gap-4 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> Partido Liga/Playoffs
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> Copa Facultad
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#707ef9]" /> Ventana Traspasos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-400" /> Selección UFRO
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-200">
              <span className="w-2 h-2 rounded-full bg-yellow-300 ring-2 ring-amber-400/60" /> Gala TOTY Anual
            </span>
            <span className="inline-flex items-center gap-1.5 text-cyan-200">
              <span className="w-2 h-2 rounded-full bg-cyan-400" /> Receso UFRO (2 sem./semestre)
            </span>
          </div>
        </div>
      </div>

      {/* Day Inspector + Simular hasta la fecha */}
      <div className="lg:col-span-4 rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-6 space-y-5">
        <div className="space-y-1 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-2 text-xs text-[#a5b0ff]">
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Fecha seleccionada</span>
          </div>
          <h4 className="text-lg font-medium text-white">
            {formatCareerDateSpanish(selectedDateISO)}
          </h4>
          <p className="text-xs font-mono text-zinc-500 tabular-nums">
            {daysAhead === 0
              ? 'Fecha actual'
              : daysAhead > 0
                ? `En ${daysAhead} día(s)`
                : `Hace ${Math.abs(daysAhead)} día(s)`}
          </p>
        </div>

        <div className="space-y-2.5">
          {selectedEvents.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Jornada de entrenamientos y planificación académica sin eventos oficiales.
            </p>
          ) : (
            selectedEvents.map((ev) => (
              <div
                key={ev.id}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  ev.type === 'TOTY_GALA'
                    ? 'bg-amber-400/10 border-amber-300/40'
                    : 'bg-[#111117] border-white/[0.08]'
                }`}
              >
                <div className="flex items-center gap-2">
                  {ev.type === 'TOTY_GALA' && <Crown className="w-4 h-4 text-amber-300 shrink-0" />}
                  <p className="text-xs font-medium text-white">{ev.title}</p>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">{ev.detail}</p>
                {ev.type === 'TOTY_GALA' && onOpenTotyGala && (state.awardsHistory?.some((a) => a.seasonYear === state.seasonYear) || state.currentDateISO >= ev.dateISO) && (
                  <button
                    type="button"
                    onClick={() => onOpenTotyGala(state.seasonYear)}
                    className="w-full min-h-[40px] rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    Abrir Gala TOTY {state.seasonYear}
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {canSimToSelected && (
          <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Los partidos y entrenamientos se simularán automáticamente hasta esta fecha sin realizar fichajes ni renovaciones por ti.
            </p>
            <button
              type="button"
              id="btn-dt-sim-to-date"
              onClick={() => onSimulateUntilDate(selectedDateISO)}
              className="w-full min-h-[46px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium px-4 py-2.5 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FastForward className="w-4 h-4" />
              <span>Simular hasta la fecha</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
