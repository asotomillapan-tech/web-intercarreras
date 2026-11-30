import { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  HeartPulse,
  Megaphone,
  MessageSquare,
  Scale,
  Shield,
  User,
} from 'lucide-react';
import type { DtCareerState, DtSenderRole } from '../../domain/dtCareer/types';

interface DtNotificationsTabProps {
  state: DtCareerState;
  onMarkRead: (threadId: string) => void;
  onReply: (threadId: string, optionId: string) => void;
}

function getRoleMeta(role: DtSenderRole): { label: string; color: string; icon: typeof User } {
  switch (role) {
    case 'DIRECTIVA':
      return { label: 'Directiva', color: 'text-[#a5b0ff]', icon: Building2 };
    case 'BARRA':
      return { label: 'Jefe de Barra', color: 'text-amber-300', icon: Megaphone };
    case 'COORDINACION':
      return { label: 'Coordinación', color: 'text-sky-300', icon: Shield };
    case 'ARBITROS':
      return { label: 'Cuerpo Arbitral', color: 'text-zinc-300', icon: Scale };
    case 'MEDICO':
      return { label: 'Cuerpo Médico', color: 'text-emerald-300', icon: HeartPulse };
    case 'CAPITAN':
      return { label: 'Capitán', color: 'text-indigo-300', icon: User };
    default:
      return { label: 'Jugador', color: 'text-zinc-200', icon: User };
  }
}

export function DtNotificationsTab({
  state,
  onMarkRead,
  onReply,
}: DtNotificationsTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    state.threads[0]?.id ?? null
  );
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const activeThread =
    state.threads.find((t) => t.id === selectedId) ?? state.threads[0] ?? null;

  const handleSelectThread = (id: string) => {
    setSelectedId(id);
    setMobileShowChat(true);
    onMarkRead(id);
  };

  return (
    <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
      {/* Left Thread List */}
      <div
        className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col ${
          mobileShowChat ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-white">Bandeja de Mensajes</p>
            <p className="text-[11px] text-zinc-500">
              Directiva, barra, plantel, médicos y coordinación
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-400 tabular-nums">
            {state.threads.length}
          </span>
        </div>

        <div className="divide-y divide-white/[0.06] overflow-y-auto max-h-[520px]">
          {state.threads.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No tienes notificaciones pendientes.
            </div>
          ) : (
            state.threads.map((t) => {
              const roleMeta = getRoleMeta(t.senderRole);
              const Icon = roleMeta.icon;
              const isSelected = activeThread?.id === t.id;
              const needsAction = !t.resolved && Boolean(t.replyOptions?.length);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectThread(t.id)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer space-y-1 ${
                    isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${roleMeta.color}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{t.senderName}</span>
                    </span>
                    <span className="text-[10px] font-mono text-zinc-500 shrink-0 tabular-nums">
                      {t.messages[t.messages.length - 1]?.dateISO}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-xs truncate ${
                        t.unread ? 'font-semibold text-white' : 'text-zinc-300'
                      }`}
                    >
                      {t.subject}
                    </p>
                    {needsAction && (
                      <span className="text-[10px] font-medium text-amber-300 shrink-0">
                        Responder
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Chat Pane */}
      <div
        className={`lg:col-span-8 flex flex-col justify-between bg-[#08080c] ${
          mobileShowChat ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {activeThread ? (
          <>
            <div className="px-5 py-4 border-b border-white/[0.08] bg-[#0c0c10] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowChat(false)}
                  className="lg:hidden w-9 h-9 rounded-lg bg-[#111117] border border-white/[0.1] flex items-center justify-center text-zinc-200 cursor-pointer"
                  aria-label="Volver a lista de mensajes"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {activeThread.senderName}
                  </p>
                  <p className="text-xs text-zinc-400 truncate">{activeThread.subject}</p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-zinc-500 uppercase shrink-0">
                {getRoleMeta(activeThread.senderRole).label}
              </span>
            </div>

            {/* Messages */}
            <div className="p-5 space-y-3 overflow-y-auto flex-1 max-h-[380px]">
              {activeThread.messages.map((msg) => {
                const isDt = msg.sender === 'DT';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isDt ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed space-y-1 ${
                        isDt
                          ? 'bg-[#707ef9] text-white'
                          : 'bg-[#14141c] border border-white/[0.08] text-zinc-200'
                      }`}
                    >
                      <p>{msg.text}</p>
                      <p
                        className={`text-[10px] font-mono tabular-nums ${
                          isDt ? 'text-indigo-100/80 text-right' : 'text-zinc-500'
                        }`}
                      >
                        {msg.dateISO}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Interactive Reply Choices (ONLY for Jugadores & Barra) */}
            <div className="p-4 sm:p-5 border-t border-white/[0.08] bg-[#0c0c10]">
              {!activeThread.resolved && activeThread.replyOptions?.length ? (
                <div className="space-y-2.5">
                  <p className="text-[11px] uppercase tracking-[0.08em] text-zinc-500">
                    Elige tu respuesta como Director Técnico
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {activeThread.replyOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onReply(activeThread.id, opt.id)}
                        className={`text-left min-h-[44px] rounded-xl px-4 py-3 border transition-colors cursor-pointer ${
                          opt.tone === 'angry'
                            ? 'bg-red-500/10 border-red-500/25 hover:border-red-400 text-red-100'
                            : opt.tone === 'friendly' || opt.tone === 'keep'
                              ? 'bg-[#707ef9]/15 border-[#707ef9]/35 hover:border-[#707ef9] text-white'
                              : 'bg-[#111117] border-white/[0.1] hover:border-white/25 text-zinc-200'
                        }`}
                      >
                        <p className="text-xs font-medium">{opt.label}</p>
                        <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2">
                          “{opt.previewText}”
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-500 flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>
                    {activeThread.senderRole === 'JUGADOR' ||
                    activeThread.senderRole === 'BARRA'
                      ? 'Conversación respondida y cerrada.'
                      : 'Mensaje informativo oficial (no requiere respuesta).'}
                  </span>
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-10 text-sm text-zinc-500">
            Selecciona una conversación para leer los detalles.
          </div>
        )}
      </div>
    </div>
  );
}
