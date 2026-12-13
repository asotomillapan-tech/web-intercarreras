import type { Match, Player, Team } from '../types/tournament.ts';
import type { PlayerDisciplineAlert } from './disciplineAlertsEngine.ts';
import { formatDorsalLabel, getEffectiveMatchDorsal, getNormalizedMatchAttendance } from './attendanceEngine.ts';

export const UTF8_BOM = '\uFEFF';

const ONE_INK_PORTRAIT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="38" height="38" fill="none" stroke="#18181b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="1" width="62" height="62" rx="10" fill="#f4f4f5" stroke="#d4d4d8"/><circle cx="32" cy="24" r="10"/><path d="M15 54c2.8-9.5 9.6-14 17-14s14.2 4.5 17 14"/></svg>`;

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafePhotoForPrint(raw?: string): boolean {
  if (!raw) return false;
  const t = raw.trim();
  return (
    t.startsWith('https://') ||
    t.startsWith('http://') ||
    t.startsWith('/') ||
    /^data:image\/(png|jpeg|jpg|webp|avif);base64,/i.test(t)
  );
}

export function escapeCsvCell(raw: unknown): string {
  const s = String(raw ?? '');
  if (/[",\r\n;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildRosterCsv(params: {
  team: Team;
  players: Player[];
  disciplineName: string;
  temporada: string;
  disciplineAlertsByPlayerId?: Record<string, PlayerDisciplineAlert>;
}): string {
  const { team, players, disciplineName, temporada, disciplineAlertsByPlayerId = {} } = params;
  const header = [
    'Temporada',
    'Disciplina',
    'Equipo',
    'Dorsal',
    'Nombre Completo',
    'Posición',
    'Carrera',
    'Facultad',
    'Nivel',
    'Selección UFRO',
    'PJ',
    'Goles',
    'Asistencias',
    'Puntos',
    'TA',
    'TR',
    'Estado Disciplinario',
  ];

  const sorted = [...players].sort((a, b) => (a.dorsal || 999) - (b.dorsal || 999));
  const rows = sorted.map((p) => {
    const fullName = `${p.nombre} ${p.apellidoPaterno} ${p.apellidoMaterno}`.replace(/\s+/g, ' ').trim();
    const alert = disciplineAlertsByPlayerId[p.id];
    const statusLabel = alert
      ? alert.severity === 'suspended'
        ? `SUSPENDIDO (${alert.shortBadge})`
        : `EN CAPILLA (${alert.shortBadge})`
      : 'Habilitado';
    return [
      temporada,
      disciplineName,
      team.nombre,
      formatDorsalLabel(p.dorsal),
      fullName,
      p.posicion,
      p.carrera,
      p.facultad,
      p.nivelAcademico,
      p.esSeleccionadoUfro ? 'Sí' : 'No',
      p.stats.partidosJugados,
      p.stats.goles,
      p.stats.asistencias,
      p.stats.puntos,
      p.stats.tarjetasAmarillas,
      p.stats.tarjetasRojas,
      statusLabel,
    ].map(escapeCsvCell);
  });

  return `${UTF8_BOM}${[header.map(escapeCsvCell), ...rows].map((r) => r.join(',')).join('\r\n')}`;
}

export function buildMatchSheetCsv(params: {
  match: Match;
  homeTeam?: Team;
  awayTeam?: Team;
  homePlayers: Player[];
  awayPlayers: Player[];
  disciplineName: string;
}): string {
  const { match, homeTeam, awayTeam, homePlayers, awayPlayers, disciplineName } = params;
  const att = getNormalizedMatchAttendance(match);
  const homePresent = new Set(att.homePresentIds);
  const awayPresent = new Set(att.awayPresentIds);

  const header = [
    'Partido',
    'Disciplina',
    'Fase',
    'Fecha',
    'Hora',
    'Cancha',
    'Marcador',
    'Lado',
    'Equipo',
    'Dorsal Partido',
    'Jugador',
    'Asistencia',
  ];

  const matchLabel = `${homeTeam?.nombre ?? match.homeTeamId} vs ${awayTeam?.nombre ?? match.awayTeamId}`;
  const scoreLabel = `${match.homeScore} - ${match.awayScore}`;

  const mapSide = (side: 'Local' | 'Visita', teamName: string, list: Player[], presentSet: Set<string>) =>
    [...list]
      .sort((a, b) => getEffectiveMatchDorsal(match, a) - getEffectiveMatchDorsal(match, b))
      .map((p) => {
        const effDorsal = getEffectiveMatchDorsal(match, p);
        const fullName = `${p.nombre} ${p.apellidoPaterno}`.trim();
        const attLabel =
          att.status === 'REGISTRADA'
            ? presentSet.has(p.id)
              ? 'Presente'
              : 'Ausente'
            : att.status === 'OMITIDA'
              ? 'Omitida'
              : 'Sin registro';
        return [
          matchLabel,
          disciplineName,
          match.fase,
          match.fecha || 'Por definir',
          match.hora || 'Por definir',
          match.cancha || 'Por definir',
          scoreLabel,
          side,
          teamName,
          formatDorsalLabel(effDorsal),
          fullName,
          attLabel,
        ].map(escapeCsvCell);
      });

  const rows = [
    ...mapSide('Local', homeTeam?.nombre ?? match.homeTeamId, homePlayers, homePresent),
    ...mapSide('Visita', awayTeam?.nombre ?? match.awayTeamId, awayPlayers, awayPresent),
  ];

  return `${UTF8_BOM}${[header.map(escapeCsvCell), ...rows].map((r) => r.join(',')).join('\r\n')}`;
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    link.remove();
  }, 500);
}

/**
 * Prints an HTML document cleanly via a hidden sandboxed iframe without ever calling window.open.
 */
function printHtmlDocumentViaIframe(htmlDoc: string): void {
  if (typeof document === 'undefined') return;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.srcdoc = htmlDoc;

  const cleanup = () => {
    setTimeout(() => {
      iframe.remove();
    }, 1500);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };

  document.body.appendChild(iframe);
}

function buildPrintablePhotoMarkup(player: Player): string {
  if (isSafePhotoForPrint(player.fotografia)) {
    return `<img src="${escapeHtml(player.fotografia)}" alt="" style="width:36px;height:36px;object-fit:cover;border-radius:8px;border:1px solid #d4d4d8;" />`;
  }
  return ONE_INK_PORTRAIT_SVG;
}

export function buildRosterPrintableHtml(params: {
  team: Team;
  players: Player[];
  disciplineName: string;
  temporada: string;
  disciplineAlertsByPlayerId?: Record<string, PlayerDisciplineAlert>;
}): string {
  const { team, players, disciplineName, temporada, disciplineAlertsByPlayerId = {} } = params;
  const sorted = [...players].sort((a, b) => (a.dorsal || 999) - (b.dorsal || 999));
  const generatedAt = new Date().toLocaleString('es-CL');

  const rowsHtml = sorted
    .map((p, idx) => {
      const fullName = `${p.nombre} ${p.apellidoPaterno} ${p.apellidoMaterno}`.replace(/\s+/g, ' ').trim();
      const alert = disciplineAlertsByPlayerId[p.id];
      const badge = alert
        ? alert.severity === 'suspended'
          ? `<span style="color:#b91c1c;font-weight:700;">SUSPENDIDO</span>`
          : `<span style="color:#b45309;font-weight:700;">EN CAPILLA</span>`
        : `<span style="color:#15803d;font-weight:600;">Habilitado</span>`;

      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td style="text-align:center;">${buildPrintablePhotoMarkup(p)}</td>
          <td style="text-align:center;font-weight:700;">${escapeHtml(formatDorsalLabel(p.dorsal))}</td>
          <td><strong>${escapeHtml(fullName)}</strong><div style="font-size:11px;color:#52525b;">${escapeHtml(p.carrera)} · ${escapeHtml(p.nivelAcademico)}</div></td>
          <td>${escapeHtml(p.posicion)}</td>
          <td style="text-align:center;">${p.esSeleccionadoUfro ? 'UFRO' : '—'}</td>
          <td style="text-align:center;">${badge}</td>
          <td style="width:90px;"></td>
        </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Nómina Oficial · ${escapeHtml(team.nombre)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #18181b; margin: 24px; }
  h1 { font-size: 20px; margin: 0 0 4px 0; }
  .meta { font-size: 12px; color: #52525b; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #d4d4d8; padding: 6px 8px; vertical-align: middle; }
  th { background: #f4f4f5; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
  .sigs { display: flex; justify-content: space-between; margin-top: 36px; gap: 24px; }
  .sig-box { flex: 1; border-top: 1px solid #52525b; padding-top: 6px; font-size: 11px; text-align: center; color: #3f3f46; }
  @media print { body { margin: 12px; } }
</style>
</head>
<body>
  <h1>Nómina Oficial Habilitada · ${escapeHtml(team.nombre)}</h1>
  <div class="meta">Intercarreras UFRO ${escapeHtml(temporada)} · ${escapeHtml(disciplineName)} · Grupo ${escapeHtml(team.groupName || '—')} · ${sorted.length} jugador(es) · Emitido: ${escapeHtml(generatedAt)}</div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">#</th>
        <th style="width:46px;text-align:center;">Foto</th>
        <th style="width:54px;text-align:center;">Dorsal</th>
        <th>Jugador / Carrera</th>
        <th>Posición</th>
        <th style="width:62px;text-align:center;">Sel.</th>
        <th style="width:92px;text-align:center;">Estado</th>
        <th style="text-align:center;">Firma</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sigs">
    <div class="sig-box">Firma Delegado de Equipo</div>
    <div class="sig-box">Validación Mesa Arbitral / Organización</div>
  </div>
</body>
</html>`;
}

export function buildMatchSheetPrintableHtml(params: {
  match: Match;
  homeTeam?: Team;
  awayTeam?: Team;
  homePlayers: Player[];
  awayPlayers: Player[];
  disciplineName: string;
  temporada: string;
  disciplineAlertsByPlayerId?: Record<string, PlayerDisciplineAlert>;
}): string {
  const {
    match,
    homeTeam,
    awayTeam,
    homePlayers,
    awayPlayers,
    disciplineName,
    temporada,
    disciplineAlertsByPlayerId = {},
  } = params;
  const att = getNormalizedMatchAttendance(match);
  const homePresent = new Set(att.homePresentIds);
  const awayPresent = new Set(att.awayPresentIds);

  const renderRosterTable = (title: string, players: Player[], presentSet: Set<string>) => {
    const sorted = [...players].sort(
      (a, b) => getEffectiveMatchDorsal(match, a) - getEffectiveMatchDorsal(match, b)
    );
    const body = sorted
      .map((p) => {
        const effDorsal = getEffectiveMatchDorsal(match, p);
        const fullName = `${p.nombre} ${p.apellidoPaterno}`.trim();
        const alert = disciplineAlertsByPlayerId[p.id];
        const status =
          att.status === 'REGISTRADA'
            ? presentSet.has(p.id)
              ? '✓ Presente'
              : '—'
            : alert?.severity === 'suspended'
              ? 'SUSP.'
              : '';
        return `<tr>
          <td style="text-align:center;font-weight:700;">${escapeHtml(formatDorsalLabel(effDorsal))}</td>
          <td>${escapeHtml(fullName)}${alert?.severity === 'suspended' ? ' <strong style="color:#b91c1c;">(SUSP)</strong>' : ''}</td>
          <td style="text-align:center;">${escapeHtml(status)}</td>
          <td style="width:72px;"></td>
        </tr>`;
      })
      .join('');
    return `<div style="flex:1;">
      <h2 style="font-size:14px;margin:0 0 6px 0;">${escapeHtml(title)} (${sorted.length})</h2>
      <table>
        <thead><tr><th style="width:48px;text-align:center;">N°</th><th>Jugador</th><th style="width:74px;text-align:center;">Asist.</th><th style="text-align:center;">Firma</th></tr></thead>
        <tbody>${body || '<tr><td colspan="4" style="text-align:center;color:#71717a;">Sin nómina cargada</td></tr>'}</tbody>
      </table>
    </div>`;
  };

  const eventsHtml = (match.events ?? [])
    .slice(0, 30)
    .map(
      (ev) =>
        `<tr><td style="width:65px;text-align:center;">${escapeHtml(ev.minuteOrPeriod)}</td><td>${escapeHtml(ev.type)}</td><td>${escapeHtml(ev.playerName || '—')}</td><td>${escapeHtml(ev.detail)}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Acta Oficial · ${escapeHtml(homeTeam?.nombre ?? match.homeTeamId)} vs ${escapeHtml(awayTeam?.nombre ?? match.awayTeamId)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #18181b; margin: 20px; }
  .header { border-bottom: 2px solid #18181b; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
  .score { font-size: 24px; font-weight: 800; }
  .grid { display: flex; gap: 16px; align-items: flex-start; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 12px; }
  th, td { border: 1px solid #d4d4d8; padding: 5px 6px; }
  th { background: #f4f4f5; text-align: left; font-size: 10px; text-transform: uppercase; }
  .sigs { display: flex; justify-content: space-between; margin-top: 28px; gap: 20px; }
  .sig-box { flex: 1; border-top: 1px solid #52525b; padding-top: 6px; font-size: 11px; text-align: center; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div style="font-size:11px;text-transform:uppercase;color:#52525b;">Acta Oficial · Intercarreras UFRO ${escapeHtml(temporada)} · ${escapeHtml(disciplineName)}</div>
      <h1 style="font-size:18px;margin:4px 0 2px 0;">${escapeHtml(homeTeam?.nombre ?? match.homeTeamId)} vs ${escapeHtml(awayTeam?.nombre ?? match.awayTeamId)}</h1>
      <div style="font-size:11px;color:#52525b;">${escapeHtml(match.fase)} · Fecha ${match.jornada} · ${escapeHtml(match.fecha || 'Por definir')} ${escapeHtml(match.hora || '')} · ${escapeHtml(match.cancha || 'Cancha por definir')} · Árbitro: ${escapeHtml(match.assignedRefereeName || 'Por asignar')}</div>
    </div>
    <div class="score">${match.homeScore} - ${match.awayScore}</div>
  </div>
  <div class="grid">
    ${renderRosterTable(`Local: ${homeTeam?.nombre ?? match.homeTeamId}`, homePlayers, homePresent)}
    ${renderRosterTable(`Visita: ${awayTeam?.nombre ?? match.awayTeamId}`, awayPlayers, awayPresent)}
  </div>
  ${
    eventsHtml
      ? `<h2 style="font-size:13px;margin:10px 0 6px 0;">Incidencias y Eventos Registrados</h2>
         <table><thead><tr><th style="text-align:center;">Min/Per</th><th>Evento</th><th>Jugador</th><th>Detalle</th></tr></thead><tbody>${eventsHtml}</tbody></table>`
      : ''
  }
  <div class="sigs">
    <div class="sig-box">Firma Capitán / Delegado Local</div>
    <div class="sig-box">Firma Árbitro Principal</div>
    <div class="sig-box">Firma Capitán / Delegado Visita</div>
  </div>
</body>
</html>`;
}

export function printOfficialRosterPdf(params: {
  team: Team;
  players: Player[];
  disciplineName: string;
  temporada: string;
  disciplineAlertsByPlayerId?: Record<string, PlayerDisciplineAlert>;
}): void {
  printHtmlDocumentViaIframe(buildRosterPrintableHtml(params));
}

export function printOfficialMatchSheetPdf(params: {
  match: Match;
  homeTeam?: Team;
  awayTeam?: Team;
  homePlayers: Player[];
  awayPlayers: Player[];
  disciplineName: string;
  temporada: string;
  disciplineAlertsByPlayerId?: Record<string, PlayerDisciplineAlert>;
}): void {
  printHtmlDocumentViaIframe(buildMatchSheetPrintableHtml(params));
}
