import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Link2,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import { formatRut } from '../domain/tournamentEngine';
import { formatDorsalLabel } from '../domain/attendanceEngine';
import {
  createPlayerLinkRequest,
  fetchPlayerLinkRequests,
  verifyAndLinkPlayerAccount,
} from '../services/repositories/tournamentFeaturesRepository';
import type {
  AppUserProfile,
  Player,
  PlayerLinkRequest,
  Team,
} from '../types/tournament';

interface PlayerLinkCardProps {
  currentUser: AppUserProfile;
  players: Player[];
  teams: Team[];
  onLinkedSuccess: (updatedUser: AppUserProfile, linkedPlayer?: Player) => void;
}

const INPUT_CLASS =
  'w-full rounded-xl bg-[#111117] border border-white/[0.1] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9] transition-colors';

export function PlayerLinkCard({
  currentUser,
  players,
  teams,
  onLinkedSuccess,
}: PlayerLinkCardProps) {
  const [mode, setMode] = useState<'instant' | 'search'>('instant');
  const [rut, setRut] = useState('');
  const [correoInstitucional, setCorreoInstitucional] = useState(() =>
    currentUser.email.toLowerCase().endsWith('@ufromail.cl') ||
    currentUser.email.toLowerCase().endsWith('@ufrontera.cl')
      ? currentUser.email
      : ''
  );
  const [numeroMatricula, setNumeroMatricula] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // Search & request flow
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [requestNote, setRequestNote] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);
  const [myRequests, setMyRequests] = useState<PlayerLinkRequest[]>([]);

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  useEffect(() => {
    let active = true;
    fetchPlayerLinkRequests()
      .then((list) => {
        if (!active) return;
        setMyRequests(list.filter((r) => r.userUid === currentUser.uid));
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      active = false;
    };
  }, [currentUser.uid]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return players
      .filter((p) => {
        const teamName = teamMap.get(p.teamId)?.nombre.toLowerCase() ?? '';
        const fullName = `${p.nombre} ${p.apellidoPaterno} ${p.apellidoMaterno}`.toLowerCase();
        const disc = DISCIPLINE_MAP[p.disciplineId]?.nombreCorto.toLowerCase() ?? '';
        return fullName.includes(q) || teamName.includes(q) || disc.includes(q);
      })
      .slice(0, 12);
  }, [players, searchQuery, teamMap]);

  const handleInstantVerify = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!rut.trim() && !correoInstitucional.trim() && !numeroMatricula.trim()) {
      setFeedback({
        type: 'error',
        text: 'Ingresa tu RUT, matrícula o correo institucional UFRO para buscar tu ficha.',
      });
      return;
    }
    setVerifying(true);
    try {
      const res = await verifyAndLinkPlayerAccount({
        rut: rut.trim() || undefined,
        correoInstitucional: correoInstitucional.trim() || undefined,
        numeroMatricula: numeroMatricula.trim() || undefined,
      });
      if (res.linked && res.user) {
        setFeedback({
          type: 'success',
          text: '¡Ficha verificada y enlazada con éxito! Tu Panel de Jugador ya está activo.',
        });
        onLinkedSuccess(res.user, res.player);
      } else {
        setFeedback({
          type: 'info',
          text:
            res.message ||
            'No encontramos una coincidencia automática. Puedes buscar tu ficha en la pestaña "Solicitar aprobación".',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error al verificar tu ficha oficial.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSendRequest = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!selectedPlayerId) {
      setFeedback({ type: 'error', text: 'Selecciona primero tu ficha en los resultados.' });
      return;
    }
    setSendingRequest(true);
    try {
      const created = await createPlayerLinkRequest({
        playerId: selectedPlayerId,
        note: requestNote.trim() || undefined,
      });
      setMyRequests((prev) => [created, ...prev]);
      setSelectedPlayerId('');
      setRequestNote('');
      setSearchQuery('');
      setFeedback({
        type: 'success',
        text: 'Solicitud enviada. Tu delegado de equipo o la organización la revisará para activar tu Panel de Jugador.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo enviar la solicitud.',
      });
    } finally {
      setSendingRequest(false);
    }
  };

  return (
    <div className="rounded-3xl border border-[#707ef9]/25 bg-[#0c0c10] p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#a5b0ff] flex items-center gap-2">
            <Link2 className="w-3.5 h-3.5" />
            <span>Vinculación de perfil deportivo</span>
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-white">
            Enlaza tu cuenta con tu{' '}
            <span className="font-editorial text-[#c8ceff]">ficha de jugador</span>
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Activa tu Panel de Jugador para visualizar tus estadísticas personales, logros,
            asistencia, credencial QR de check-in y editar tus datos permitidos.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#121218] p-1 rounded-full border border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              setMode('instant');
              setFeedback(null);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              mode === 'instant'
                ? 'bg-white text-[#050507]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Verificación rápida
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('search');
              setFeedback(null);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              mode === 'search'
                ? 'bg-white text-[#050507]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Solicitar aprobación
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-2xl border p-4 text-xs flex items-start gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
              : feedback.type === 'error'
                ? 'bg-red-500/10 border-red-500/25 text-red-200'
                : 'bg-[#707ef9]/10 border-[#707ef9]/30 text-[#c8ceff]'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : feedback.type === 'error' ? (
            <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-[#a5b0ff] shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {mode === 'instant' ? (
        <form onSubmit={handleInstantVerify} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="link-rut" className="block text-xs text-zinc-400 mb-1.5">
                RUT oficial
              </label>
              <input
                id="link-rut"
                type="text"
                value={rut}
                onChange={(e) => setRut(formatRut(e.target.value))}
                placeholder="20.123.456-7"
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="link-correo" className="block text-xs text-zinc-400 mb-1.5">
                Correo institucional UFRO
              </label>
              <input
                id="link-correo"
                type="email"
                value={correoInstitucional}
                onChange={(e) => setCorreoInstitucional(e.target.value)}
                placeholder="nombre@ufromail.cl"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="link-matricula" className="block text-xs text-zinc-400 mb-1.5">
                N° Matrícula (opcional)
              </label>
              <input
                id="link-matricula"
                type="text"
                value={numeroMatricula}
                onChange={(e) => setNumeroMatricula(e.target.value)}
                placeholder="Ej: 202401928"
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-zinc-500">
              Tus datos se contrastan de forma privada en el servidor con el padrón inscrito.
            </p>
            <button
              type="submit"
              disabled={verifying}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#050507] hover:bg-zinc-200 disabled:opacity-50 text-xs font-medium transition-colors cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{verifying ? 'Verificando...' : 'Verificar y enlazar ahora'}</span>
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSendRequest} className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Busca tu nombre o equipo (mínimo 2 letras)..."
              aria-label="Buscar mi ficha de jugador"
              className="w-full rounded-xl bg-[#111117] border border-white/[0.1] pl-10 pr-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]"
            />
          </div>

          {filteredPlayers.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
              {filteredPlayers.map((p) => {
                const team = teamMap.get(p.teamId);
                const disc = DISCIPLINE_MAP[p.disciplineId];
                const isPicked = selectedPlayerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlayerId(p.id)}
                    className={`text-left rounded-2xl border p-3.5 transition-colors cursor-pointer ${
                      isPicked
                        ? 'border-[#707ef9] bg-[#707ef9]/15'
                        : 'border-white/[0.08] bg-[#101016] hover:border-white/[0.18]'
                    }`}
                  >
                    <p className="text-sm font-medium text-white truncate">
                      {p.nombre} {p.apellidoPaterno} {p.apellidoMaterno}
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5 truncate">
                      {team?.nombre ?? p.teamId} · {disc?.nombreCorto} ·{' '}
                      {formatDorsalLabel(p.dorsal)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {searchQuery.trim().length >= 2 && filteredPlayers.length === 0 && (
            <p className="text-xs text-zinc-500">
              No encontramos jugadores que coincidan con "{searchQuery}".
            </p>
          )}

          {selectedPlayerId && (
            <div className="space-y-3 pt-2 border-t border-white/[0.06]">
              <div>
                <label htmlFor="link-note" className="block text-xs text-zinc-400 mb-1.5">
                  Nota para tu delegado o la organización (opcional)
                </label>
                <input
                  id="link-note"
                  type="text"
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  maxLength={240}
                  placeholder="Ej: Soy el dorsal 9 de Ingeniería, este es mi correo personal."
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sendingRequest}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#050507] hover:bg-zinc-200 disabled:opacity-50 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingRequest ? 'Enviando...' : 'Enviar solicitud de enlace'}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {myRequests.length > 0 && (
        <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-400">
            Mis solicitudes de vinculación
          </p>
          <div className="space-y-2">
            {myRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl bg-[#101016] border border-white/[0.06] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="text-white font-medium">
                    {req.playerName}{' '}
                    <span className="text-zinc-400 font-normal">
                      · {req.teamName} ({DISCIPLINE_MAP[req.disciplineId]?.nombreCorto})
                    </span>
                  </p>
                  {req.reviewNote && (
                    <p className="text-zinc-400 mt-0.5">Respuesta: {req.reviewNote}</p>
                  )}
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    req.status === 'aprobada'
                      ? 'text-emerald-400'
                      : req.status === 'rechazada'
                        ? 'text-red-400'
                        : 'text-amber-300'
                  }`}
                >
                  {req.status === 'pendiente' && <Clock className="w-3.5 h-3.5" />}
                  {req.status === 'aprobada' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {req.status === 'rechazada' && <XCircle className="w-3.5 h-3.5" />}
                  <span className="capitalize">{req.status}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
