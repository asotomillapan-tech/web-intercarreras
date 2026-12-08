import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlayerSearchText,
  canActorEditPlayer,
  canActorManageTransfer,
  canActorReadPlayerPii,
  normalizeSearchText,
  resolveBootstrapRole,
  stripPlayerPii,
  stripTeamPrivateFields,
} from './tursoHelpers.ts';
import type { Player, Team } from '../types/tournament';

test('normalizeSearchText removes Spanish diacritics and extra spaces', () => {
  assert.equal(normalizeSearchText('  Matías   Núñez-Peña  '), 'matias nunez-pena');
  assert.equal(normalizeSearchText('INGENIERÍA CIVIL'), 'ingenieria civil');
});

test('buildPlayerSearchText combines name, career, position, and dorsal cleanly', () => {
  const txt = buildPlayerSearchText({
    nombre: 'Sebastián',
    apellidoPaterno: 'Araya',
    apellidoMaterno: 'Muñoz',
    carrera: 'Ingeniería Informática',
    posicion: 'Portero',
    dorsal: 1,
  });
  assert.equal(txt, 'sebastian araya munoz ingenieria informatica portero 1');
});

test('stripPlayerPii and stripTeamPrivateFields remove sensitive fields without mutating originals', () => {
  const player = {
    id: 'p1',
    teamId: 't1',
    disciplineId: 'f7-h-1',
    dorsal: 9,
    posicion: 'Delantero',
    nombre: 'Matías',
    apellidoPaterno: 'Soto',
    apellidoMaterno: '',
    carrera: 'Informática',
    facultad: 'Ingeniería',
    rut: '20.111.222-3',
    numeroMatricula: '20241234',
    correoInstitucional: 'm.soto@ufromail.cl',
    nivelAcademico: 'Pregrado',
    fechaNacimiento: '2003-05-01',
    fotografia: '',
    esSeleccionadoUfro: false,
    stats: {
      partidosJugados: 1,
      goles: 2,
      asistencias: 1,
      tarjetasAmarillas: 0,
      tarjetasRojas: 0,
      puntos: 0,
      rebotes: 0,
      triples: 0,
      faltas: 0,
      aces: 0,
      bloqueos: 0,
    },
  } as Player;

  const pub = stripPlayerPii(player);
  assert.equal(pub.rut, '');
  assert.equal(pub.numeroMatricula, '');
  assert.equal(pub.correoInstitucional, '');
  assert.equal(pub.fechaNacimiento, '');
  assert.equal(player.rut, '20.111.222-3');

  const team: Team = {
    id: 't1',
    nombre: 'Informática FC',
    sigla: 'INF',
    disciplineId: 'f7-h-1',
    carrera: 'Informática',
    facultad: 'Ingeniería',
    groupName: 'Grupo A',
    capitanCorreo: 'cap@ufromail.cl',
  };
  const pubTeam = stripTeamPrivateFields(team);
  assert.equal(pubTeam.capitanCorreo, undefined);
  assert.equal(team.capitanCorreo, 'cap@ufromail.cl');
});

test('resolveBootstrapRole elevates primary admin and protects against self-escalation', () => {
  assert.equal(resolveBootstrapRole('A.SOTOMILLAPAN@GMAIL.COM'), 'admin');
  assert.equal(resolveBootstrapRole('student@ufromail.cl'), 'tradicional');
  assert.equal(resolveBootstrapRole('ref@ufromail.cl', 'arbitro'), 'arbitro');
});

test('canActorReadPlayerPii enforces admin/moderator, own team delegate, and own linked player', () => {
  assert.equal(canActorReadPlayerPii(null, 'p1', 't1'), false);
  assert.equal(canActorReadPlayerPii({ role: 'tradicional' }, 'p1', 't1'), false);
  assert.equal(canActorReadPlayerPii({ role: 'admin' }, 'p1', 't1'), true);
  assert.equal(canActorReadPlayerPii({ role: 'moderador' }, 'p1', 't1'), true);
  assert.equal(
    canActorReadPlayerPii({ role: 'delegado', delegatedTeamId: 't1' }, 'p1', 't1'),
    true
  );
  assert.equal(
    canActorReadPlayerPii({ role: 'delegado', delegatedTeamId: 't2' }, 'p1', 't1'),
    false
  );
  assert.equal(
    canActorReadPlayerPii({ role: 'jugador', linkedPlayerId: 'p1' }, 'p1', 't1'),
    true
  );
  assert.equal(
    canActorReadPlayerPii({ role: 'jugador', linkedPlayerId: 'p2' }, 'p1', 't1'),
    false
  );
});

test('canActorEditPlayer restricts stats/team mutations for non-admin actors', () => {
  assert.deepEqual(
    canActorEditPlayer({ role: 'admin' }, { id: 'p1', teamId: 't1' }, false),
    { allowed: true, restrictStatsAndTeam: false }
  );
  assert.deepEqual(
    canActorEditPlayer(
      { role: 'delegado', delegatedTeamId: 't1' },
      { id: 'p1', teamId: 't1' },
      false
    ),
    { allowed: true, restrictStatsAndTeam: true }
  );
  assert.deepEqual(
    canActorEditPlayer(
      { role: 'delegado', delegatedTeamId: 't2' },
      { id: 'p1', teamId: 't1' },
      false
    ),
    { allowed: false, restrictStatsAndTeam: true }
  );
  assert.deepEqual(
    canActorEditPlayer(
      { role: 'tradicional' },
      { id: 'p-new', teamId: 't1' },
      true,
      true
    ),
    { allowed: true, restrictStatsAndTeam: true }
  );
  assert.deepEqual(
    canActorEditPlayer(
      { role: 'tradicional' },
      { id: 'p-new', teamId: 't1' },
      true,
      false
    ),
    { allowed: false, restrictStatsAndTeam: true }
  );
});

test('canActorManageTransfer restricts delegate actions to involved teams only', () => {
  assert.equal(
    canActorManageTransfer({ role: 'delegado', delegatedTeamId: 't1' }, { fromTeamId: 't1', toTeamId: 't2' }),
    true
  );
  assert.equal(
    canActorManageTransfer({ role: 'delegado', delegatedTeamId: 't2' }, { fromTeamId: 't1', toTeamId: 't2' }),
    true
  );
  assert.equal(
    canActorManageTransfer({ role: 'delegado', delegatedTeamId: 't3' }, { fromTeamId: 't1', toTeamId: 't2' }),
    false
  );
  assert.equal(
    canActorManageTransfer({ role: 'admin' }, { fromTeamId: 't1', toTeamId: 't2' }),
    true
  );
});

test('resolveTursoCredentialsFromEnv strips accidental quotes and supports standard Turso/libSQL aliases', async () => {
  const { resolveTursoCredentialsFromEnv } = await import('./tursoHelpers.ts');

  assert.deepEqual(
    resolveTursoCredentialsFromEnv({
      TURSO_DATABASE_URL: ' "libsql://demo-ufro.turso.io" ',
      TURSO_AUTH_TOKEN: "'tok_123'",
    }),
    { url: 'libsql://demo-ufro.turso.io', authToken: 'tok_123' }
  );

  assert.deepEqual(
    resolveTursoCredentialsFromEnv({
      LIBSQL_URL: 'libsql://alt-ufro.turso.io',
      LIBSQL_AUTH_TOKEN: 'tok_alt',
    }),
    { url: 'libsql://alt-ufro.turso.io', authToken: 'tok_alt' }
  );

  assert.deepEqual(
    resolveTursoCredentialsFromEnv({
      DATABASE_URL: 'postgresql://user:pass@host/db',
    }),
    { url: '', authToken: '' }
  );
});

test('parseFirestoreTotyBallotDocument and parseFirestoreTotyConfigDocument decode Firestore REST payloads accurately', async () => {
  const {
    parseFirestoreTotyBallotDocument,
    parseFirestoreTotyConfigDocument,
    sanitizeAdminImportedTotyBallot,
  } = await import('./tursoHelpers.ts');

  const ballot = parseFirestoreTotyBallotDocument(
    {
      name: 'projects/p/databases/d/documents/toty_ballots/f7-h-1_user123',
      fields: {
        disciplineId: { stringValue: 'f7-h-1' },
        temporada: { stringValue: '2026' },
        voterUid: { stringValue: 'user123' },
        updatedAt: { timestampValue: '2026-11-20T12:00:00Z' },
        selections: {
          mapValue: {
            fields: {
              'arquero-1': { stringValue: 'player-a' },
              'delantero-1': { stringValue: 'player-b' },
            },
          },
        },
      },
    },
    '2026-11-28T00:00:00Z'
  );

  assert.deepEqual(ballot, {
    id: 'f7-h-1_user123',
    disciplineId: 'f7-h-1',
    temporada: '2026',
    voterUid: 'user123',
    selections: {
      'arquero-1': 'player-a',
      'delantero-1': 'player-b',
    },
    updatedAt: '2026-11-20T12:00:00Z',
  });

  const cfg = parseFirestoreTotyConfigDocument(
    {
      name: 'projects/p/databases/d/documents/toty_configs/basquet-h',
      fields: {
        temporada: { stringValue: '2026' },
        formationName: { stringValue: 'Quinteto Ideal' },
        positionCounts: {
          mapValue: {
            fields: {
              base: { integerValue: '1' },
              escolta: { integerValue: '2' },
              pivot: { integerValue: '2' },
            },
          },
        },
      },
      updateTime: '2026-11-21T10:00:00Z',
    },
    '2026-11-28T00:00:00Z'
  );

  assert.deepEqual(cfg, {
    disciplineId: 'basquet-h',
    temporada: '2026',
    formationName: 'Quinteto Ideal',
    positionCounts: { base: 1, escolta: 2, pivot: 2 },
    updatedAt: '2026-11-21T10:00:00Z',
  });

  assert.equal(
    sanitizeAdminImportedTotyBallot(
      { disciplineId: 'invalid-disc', voterUid: 'u1', selections: { a: 'p1' } },
      '2026-11-28T00:00:00Z'
    ),
    null
  );
  assert.equal(
    sanitizeAdminImportedTotyBallot(
      { disciplineId: 'f7-h-1', voterUid: 'u1', selections: {} },
      '2026-11-28T00:00:00Z'
    ),
    null
  );
});

test('calculateExactAgeFromDob parses ISO, Chilean, dotted, timestamps, 2-digit year, Sheets serial, and Spanish text dates', async () => {
  const { calculateExactAgeFromDob } = await import('./tursoHelpers.ts');
  const ref = new Date(2026, 5, 15); // 2026-06-15

  assert.equal(calculateExactAgeFromDob('2004-06-15', ref), 22);
  assert.equal(calculateExactAgeFromDob('2004-06-16', ref), 21);
  assert.equal(calculateExactAgeFromDob('2004/06/15', ref), 22);
  assert.equal(calculateExactAgeFromDob('2004.06.15', ref), 22);
  assert.equal(calculateExactAgeFromDob('2004-06-15T00:00:00.000Z', ref), 22);
  assert.equal(calculateExactAgeFromDob('15/06/2004', ref), 22);
  assert.equal(calculateExactAgeFromDob('15-06-2004', ref), 22);
  assert.equal(calculateExactAgeFromDob('15.06.2004', ref), 22);
  assert.equal(calculateExactAgeFromDob('15/06/2004 00:00:00', ref), 22);
  assert.equal(calculateExactAgeFromDob('15 / 06 / 2004', ref), 22);
  assert.equal(calculateExactAgeFromDob('06/25/2004', ref), 21); // US MM/DD/YYYY auto-correction
  assert.equal(calculateExactAgeFromDob('15/06/04', ref), 22);
  assert.equal(calculateExactAgeFromDob('20-08-99', ref), 26);
  assert.equal(calculateExactAgeFromDob('38153', ref), 22); // Excel/Sheets serial for 2004-06-15
  assert.equal(calculateExactAgeFromDob('15 de junio de 2004', ref), 22);
  assert.equal(calculateExactAgeFromDob('16 jun 2004', ref), 21);
  assert.equal(calculateExactAgeFromDob('3 abr. 2003', ref), 23);
  assert.equal(calculateExactAgeFromDob('Jun 15, 2004', ref), 22);
  assert.equal(calculateExactAgeFromDob('', ref), null);
  assert.equal(calculateExactAgeFromDob('N/A', ref), null);
  assert.equal(calculateExactAgeFromDob('2020-01-01', ref), null);
});

test('buildPlayerAgesById resolves ages from player_private, users, and cross-discipline RUT/email/name links without false homonyms', async () => {
  const { buildPlayerAgesById } = await import('./tursoHelpers.ts');
  const ref = new Date(2026, 5, 15); // 2026-06-15

  const players = [
    // Stripped public players (fechaNacimiento: '') — primary Turso state
    { id: 'p-f7', nombre: 'Anaís', apellidoPaterno: 'Salamanca', apellidoMaterno: 'Vega', fechaNacimiento: '' },
    { id: 'p-vol', nombre: 'Anaís', apellidoPaterno: 'Salamanca', apellidoMaterno: 'Vega', fechaNacimiento: '' },
    { id: 'p-user', nombre: 'Diego', apellidoPaterno: 'Rojas', apellidoMaterno: 'Soto', fechaNacimiento: '' },
    { id: 'p-mail', nombre: 'Camila', apellidoPaterno: 'Fuentes', apellidoMaterno: 'Díaz', fechaNacimiento: '' },
    // Homonyms with different ages must NOT overwrite a 3rd player with the same name
    { id: 'p-hom1', nombre: 'Juan', apellidoPaterno: 'Pérez', apellidoMaterno: 'López', fechaNacimiento: '' },
    { id: 'p-hom2', nombre: 'Juan', apellidoPaterno: 'Pérez', apellidoMaterno: 'López', fechaNacimiento: '' },
    { id: 'p-hom3', nombre: 'Juan', apellidoPaterno: 'Pérez', apellidoMaterno: 'López', fechaNacimiento: '' },
  ];

  const privateRows = [
    {
      playerId: 'p-f7',
      rut: '20.111.222-3',
      numeroMatricula: '20221234',
      correoInstitucional: 'a.salamanca@ufromail.cl',
      fechaNacimiento: '15/06/2003', // 23
    },
    {
      // Second discipline registration omitted DOB, shares RUT with different punctuation
      playerId: 'p-vol',
      rut: '20111222-3',
      numeroMatricula: '',
      correoInstitucional: '',
      fechaNacimiento: '',
    },
    {
      playerId: 'p-mail',
      rut: '',
      numeroMatricula: '',
      correoInstitucional: 'c.fuentes@ufromail.cl',
      fechaNacimiento: '',
    },
    { playerId: 'p-hom1', fechaNacimiento: '2001-01-10' }, // 25
    { playerId: 'p-hom2', fechaNacimiento: '2005-01-10' }, // 21
  ];

  const userRows = [
    { linkedPlayerId: 'p-user', email: 'd.rojas@ufromail.cl', fechaNacimiento: '2000-02-20' }, // 26
    { linkedPlayerId: null, email: 'c.fuentes@ufromail.cl', fechaNacimiento: '2006-05-01' }, // 20
  ];

  const ages = buildPlayerAgesById({ players, privateRows, userRows, referenceDate: ref });

  assert.equal(ages['p-f7'], 23);
  assert.equal(ages['p-vol'], 23); // cross-discipline propagated via RUT
  assert.equal(ages['p-user'], 26); // resolved from linked user profile
  assert.equal(ages['p-mail'], 20); // resolved from matching institutional email in users
  assert.equal(ages['p-hom1'], 25);
  assert.equal(ages['p-hom2'], 21);
  assert.equal(ages['p-hom3'], undefined); // conflicting homonyms -> NOT guessed
});



