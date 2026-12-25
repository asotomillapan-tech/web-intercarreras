import { useEffect, useMemo, useState } from 'react';
import { EditableNumberInput } from '../shared/EditableNumberInput';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Building2,
  Check,
  HeartPulse,
  Megaphone,
  MessageSquare,
  Scale,
  Shield,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtSenderRole,
} from '../../domain/dtCareer/types';
import { formatClp, getDivisionLabel } from '../../domain/dtCareer/clubValuation';
import { TeamCrest } from '../TeamCrest';
import { EDITORIAL_EASE } from '../MotionPrimitives';

interface DtNotificationsTabProps {
  state: DtCareerState;
  onMarkRead: (threadId: string) => void;
  onReply: (threadId: string, optionId: string, customCounterFee?: number) => void;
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
  const [inboxFilter, setInboxFilter] = useState<'ALL' | 'PENDING' | 'OFFERS'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(
    state.threads[0]?.id ?? null
  );
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [customCounterByThread, setCustomCounterByThread] = useState<Record<string, number>>({});

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);

  const pendingCount = useMemo(
    () => state.threads.filter((t) => !t.resolved && Boolean(t.replyOptions?.length)).length,
    [state.threads]
  );
  const offersCount = useMemo(
    () => state.threads.filter((t) => Boolean(t.transferOfferClubId && t.transferOfferFee)).length,
    [state.threads]
  );

  const visibleThreads = useMemo(() => {
    if (inboxFilter === 'PENDING') {
      return state.threads.filter((t) => !t.resolved && Boolean(t.replyOptions?.length));
    }
    if (inboxFilter === 'OFFERS') {
      return state.threads.filter((t) => Boolean(t.transferOfferClubId && t.transferOfferFee));
    }
    return state.threads;
  }, [state.threads, inboxFilter]);

  const activeThread =
    visibleThreads.find((t) => t.id === selectedId) ?? visibleThreads[0] ?? null;

  // Auto-mark visible thread as read on desktop so top unread messages clear their badge automatically
  useEffect(() => {
    if (!activeThread || !activeThread.unread) return;
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      onMarkRead(activeThread.id);
    }
  }, [activeThread?.id, activeThread?.unread, onMarkRead]);

  const handleSelectThread = (id: string) => {
    setSelectedId(id);
    setMobileShowChat(true);
    onMarkRead(id);
  };

  // Resolve transfer offer context when activeThread carries an incoming club offer
  const offerBuyerClub = activeThread?.transferOfferClubId
    ? state.clubs.find((c) => c.id === activeThread.transferOfferClubId) ?? null
    : null;
  const offerPlayer = activeThread?.relatedPlayerId
    ? state.players.find((p) => p.id === activeThread.relatedPlayerId) ?? null
    : null;
  const isTransferOfferThread = Boolean(
    activeThread?.transferOfferClubId && activeThread?.transferOfferFee
  );
  const defaultCounterAmount = activeThread?.transferOfferFee
    ? Math.round((activeThread.transferOfferFee * 1.15) / 5_000) * 5_000
    : 50_000;
  const currentCustomCounter = activeThread
    ? Math.max(
        (activeThread.transferOfferFee ?? 20_000) + 5_000,
        customCounterByThread[activeThread.id] ?? defaultCounterAmount
      )
    : 50_000;
  const counterReplyOption = activeThread?.replyOptions?.find(
    (o) => o.tone === 'counter-offer'
  );

  return (
    <div className="obsidian-card rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px]">
      {/* Left Thread List */}
      <div
        className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col bg-[#0c0c10] ${
          mobileShowChat ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-white">Bandeja de Mensajes</p>
              <p className="text-[11px] text-zinc-500">
                Ofertas, directiva, barra, plantel y médicos
              </p>
            </div>
            <span className="text-xs font-mono text-zinc-400 tabular-nums">
              {visibleThreads.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                ['ALL', 'Todas', state.threads.length],
                ['PENDING', 'Por responder', pendingCount],
                ['OFFERS', 'Ofertas', offersCount],
              ] as Array<['ALL' | 'PENDING' | 'OFFERS', string, number]>
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setInboxFilter(key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                  inboxFilter === key
                    ? 'bg-white text-[#050507]'
                    : 'bg-[#111117] text-zinc-400 hover:text-white border border-white/[0.06]'
                }`}
              >
                {label} <span className="font-mono opacity-75 ml-0.5 tabular-nums">{count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-white/[0.06] overflow-y-auto max-h-[540px]">
          {visibleThreads.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              {inboxFilter === 'PENDING'
                ? 'No tienes decisiones pendientes por responder.'
                : inboxFilter === 'OFFERS'
                  ? 'No hay ofertas de traspaso en tu bandeja.'
                  : 'No tienes notificaciones pendientes.'}
            </div>
          ) : (
            visibleThreads.map((t) => {
              const roleMeta = getRoleMeta(t.senderRole);
              const Icon = roleMeta.icon;
              const isSelected = activeThread?.id === t.id;
              const needsAction = !t.resolved && Boolean(t.replyOptions?.length);
              const isOffer = Boolean(t.transferOfferClubId && t.transferOfferFee);
              return (
                <motion.button
                  key={t.id}
                  type="button"
                  whileTap={{ scale: 0.99 }}
                  onClick={() => handleSelectThread(t.id)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer space-y-1.5 ${
                    isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.025]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                        isOffer ? 'text-emerald-300' : roleMeta.color
                      }`}
                    >
                      {isOffer ? (
                        <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                      )}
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
                      <span
                        className={`text-[10px] font-mono uppercase tracking-[0.06em] shrink-0 ${
                          isOffer ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {isOffer ? 'Oferta' : 'Responder'}
                      </span>
                    )}
                  </div>
                </motion.button>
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
        <AnimatePresence mode="wait">
          {activeThread ? (
            <motion.div
              key={activeThread.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
              className="flex flex-col justify-between h-full"
            >
              <div>
                <div className="px-5 py-4 border-b border-white/[0.08] bg-[#0c0c10] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowChat(false)}
                      className="lg:hidden w-9 h-9 rounded-full bg-[#111117] border border-white/[0.1] flex items-center justify-center text-zinc-200 cursor-pointer"
                      aria-label="Volver a lista de mensajes"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {activeThread.senderName}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        {activeThread.subject}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-500 uppercase shrink-0">
                    {isTransferOfferThread
                      ? 'Oferta de Traspaso'
                      : getRoleMeta(activeThread.senderRole).label}
                  </span>
                </div>

                {/* Formal Incoming Transfer Offer Card */}
                {isTransferOfferThread && activeThread.transferOfferFee && (
                  <div className="mx-5 mt-4 rounded-2xl bg-[#111117] border border-emerald-400/25 p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {offerBuyerClub && (
                        <TeamCrest
                          escudo={offerBuyerClub.escudo}
                          sigla={offerBuyerClub.sigla}
                          nombre={offerBuyerClub.nombre}
                          size="sm"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-emerald-400">
                          Propuesta oficial recibida
                        </p>
                        <p className="text-sm font-medium text-white truncate">
                          {offerBuyerClub?.nombre ?? 'Club interesado'}
                          {offerBuyerClub && (
                            <span className="text-zinc-500 font-normal">
                              {' '}
                              · {getDivisionLabel(offerBuyerClub.divisionLevel, meta.hasDivisions)}
                            </span>
                          )}
                        </p>
                        {offerPlayer && (
                          <p className="text-xs text-zinc-400 mt-0.5">
                            Objetivo: <span className="text-zinc-200 font-medium">{offerPlayer.name}</span>{' '}
                            ({offerPlayer.position} · OVR{' '}
                            <span className="font-mono tabular-nums text-[#c8ceff]">
                              {offerPlayer.ovr}
                            </span>{' '}
                            · Valor {formatClp(offerPlayer.marketValue)})
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-[10px] font-mono uppercase text-zinc-500">
                        Monto ofrecido
                      </p>
                      <p className="text-xl font-mono font-semibold text-emerald-400 tabular-nums">
                        {formatClp(activeThread.transferOfferFee)}
                      </p>
                      {offerPlayer && offerPlayer.marketValue > 0 && (
                        <p className="text-[10px] font-mono text-zinc-400 tabular-nums">
                          {Math.round(
                            (activeThread.transferOfferFee / offerPlayer.marketValue) * 100
                          )}
                          % del valor de mercado
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Messages */}
                <div className="p-5 space-y-3 overflow-y-auto max-h-[360px]">
                  {activeThread.messages.map((msg, idx) => {
                    const isDt = msg.sender === 'DT';
                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: Math.min(idx * 0.04, 0.2),
                          ease: EDITORIAL_EASE,
                        }}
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
                      </motion.div>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Reply Choices */}
              <div className="p-4 sm:p-5 border-t border-white/[0.08] bg-[#0c0c10]">
                {!activeThread.resolved && activeThread.replyOptions?.length ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-zinc-500">
                        {isTransferOfferThread
                          ? 'Decide o contraoferta por el traspaso'
                          : 'Elige tu respuesta como Director Técnico'}
                      </p>
                      {isTransferOfferThread && (
                        <span className="text-[10px] font-mono text-[#a5b0ff] tabular-nums">
                          Ronda {activeThread.transferOfferRound ?? 1}/3
                        </span>
                      )}
                    </div>

                    {isTransferOfferThread && counterReplyOption && activeThread.transferOfferFee && (
                      <div className="rounded-xl bg-[#111117] border border-[#707ef9]/35 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                              Contraoferta personalizada
                            </p>
                            <p className="text-[11px] text-zinc-400">
                              Define exactamente cuánto más exigir a {offerBuyerClub?.sigla ?? 'el club comprador'}.
                            </p>
                          </div>
                          <p className="text-base font-mono font-semibold text-white tabular-nums">
                            {formatClp(currentCustomCounter)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <EditableNumberInput
                            min={activeThread.transferOfferFee + 5_000}
                            ariaLabel="Monto de contraoferta en pesos chilenos"
                            value={currentCustomCounter}
                            onCommit={(raw) => {
                              const parsed = Number(raw);
                              if (raw.trim() && Number.isFinite(parsed)) {
                                setCustomCounterByThread((prev) => ({
                                  ...prev,
                                  [activeThread.id]: Math.max(
                                    activeThread.transferOfferFee! + 5_000,
                                    Math.round(parsed)
                                  ),
                                }));
                              }
                            }}
                            className="w-36 min-h-[38px] rounded-lg bg-[#08080c] border border-white/[0.12] px-3 text-xs font-mono text-white tabular-nums"
                          />
                          {[10_000, 25_000, 50_000].map((inc) => (
                            <button
                              key={inc}
                              type="button"
                              onClick={() =>
                                setCustomCounterByThread((prev) => ({
                                  ...prev,
                                  [activeThread.id]:
                                    (prev[activeThread.id] ?? activeThread.transferOfferFee!) + inc,
                                }))
                              }
                              className="min-h-[36px] px-2.5 rounded-lg bg-[#08080c] hover:bg-white/[0.06] border border-white/[0.1] text-[11px] font-mono text-zinc-200 cursor-pointer"
                            >
                              +{inc / 1000}k
                            </button>
                          ))}
                          {offerPlayer && offerPlayer.marketValue > activeThread.transferOfferFee && (
                            <button
                              type="button"
                              onClick={() =>
                                setCustomCounterByThread((prev) => ({
                                  ...prev,
                                  [activeThread.id]: Math.round((offerPlayer.marketValue * 1.15) / 5_000) * 5_000,
                                }))
                              }
                              className="min-h-[36px] px-2.5 rounded-lg bg-[#08080c] hover:bg-white/[0.06] border border-white/[0.1] text-[11px] text-[#c8ceff] cursor-pointer"
                            >
                              Valor +15%
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onReply(activeThread.id, counterReplyOption.id, currentCustomCounter)
                            }
                            className="ml-auto min-h-[38px] px-4 rounded-full bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <TrendingUp className="w-3.5 h-3.5" />
                            <span>Exigir {formatClp(currentCustomCounter)}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div
                      className={`grid gap-2.5 ${
                        isTransferOfferThread
                          ? 'grid-cols-1 sm:grid-cols-3'
                          : 'grid-cols-1'
                      }`}
                    >
                      {activeThread.replyOptions.map((opt) => {
                        const isAccept = opt.tone === 'accept-offer' || opt.tone === 'exam-allow';
                        const isCounter = opt.tone === 'counter-offer' || opt.tone === 'exam-hybrid';
                        const isReject = opt.tone === 'reject-offer' || opt.tone === 'exam-demand';
                        const costNeeded =
                          opt.effects?.budgetDelta && opt.effects.budgetDelta < 0
                            ? Math.abs(opt.effects.budgetDelta)
                            : 0;
                        const lacksBudget = Boolean(
                          costNeeded > 0 && userClub && userClub.budget < costNeeded
                        );
                        const toneClass = isAccept
                          ? 'bg-emerald-500/15 border-emerald-400/40 hover:border-emerald-300 text-emerald-50'
                          : isCounter
                            ? 'bg-[#707ef9]/20 border-[#707ef9]/45 hover:border-[#a5b0ff] text-white'
                            : isReject || opt.tone === 'angry'
                              ? 'bg-rose-500/10 border-rose-500/25 hover:border-rose-400 text-rose-100'
                              : opt.tone === 'friendly' || opt.tone === 'keep'
                                ? 'bg-[#707ef9]/15 border-[#707ef9]/35 hover:border-[#707ef9] text-white'
                                : 'bg-[#111117] border-white/[0.1] hover:border-white/25 text-zinc-200';
                        return (
                          <motion.button
                            key={opt.id}
                            type="button"
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.985 }}
                            onClick={() =>
                              onReply(
                                activeThread.id,
                                opt.id,
                                opt.tone === 'counter-offer' ? currentCustomCounter : undefined
                              )
                            }
                            className={`text-left min-h-[46px] rounded-xl px-4 py-3 border transition-colors cursor-pointer ${toneClass}`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-medium flex items-center gap-1.5">
                                {isAccept && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                                {isCounter && <TrendingUp className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />}
                                {isReject && <X className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                                <span>
                                  {opt.tone === 'counter-offer'
                                    ? `Contraofertar (${formatClp(currentCustomCounter)})`
                                    : opt.label}
                                </span>
                              </p>
                              {opt.effectHint && (
                                <span
                                  className={`text-[10px] font-mono tabular-nums ${
                                    lacksBudget ? 'text-rose-300' : 'text-[#c8ceff]'
                                  }`}
                                >
                                  {lacksBudget ? `Sin caja (${formatClp(costNeeded)})` : opt.effectHint}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                              “{opt.previewText}”
                            </p>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500 flex items-center gap-2">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>
                      {isTransferOfferThread
                        ? 'Negociación de traspaso finalizada.'
                        : activeThread.messages.some((m) => m.sender === 'DT')
                          ? 'Conversación respondida y cerrada.'
                          : 'Mensaje informativo oficial (no requiere respuesta).'}
                    </span>
                  </p>
                )}
              </div>
            </motion.div>
          ) : (
            <div className="flex-1 flex items-center justify-center p-10 text-sm text-zinc-500">
              Selecciona una conversación para leer los detalles.
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
