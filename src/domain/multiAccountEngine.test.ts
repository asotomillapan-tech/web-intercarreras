import assert from 'node:assert/strict';
import test from 'node:test';
import type { AppUserProfile } from '../types/tournament.ts';
import {
  detectMultiAccountGroups,
  normalizeCanonicalEmail,
  normalizeDisplayNameKey,
  normalizePhoneKey,
  validateUserDeletion,
  type UserActivitySummary,
} from './multiAccountEngine.ts';
import { BOOTSTRAPPED_ADMIN_EMAIL } from './rbacEngine.ts';

const makeUser = (overrides: Partial<AppUserProfile> & { uid: string; email: string }): AppUserProfile => ({
  displayName: 'Nombre Apellido',
  role: 'tradicional',
  favoriteTeamIds: [],
  notificationsEnabled: true,
  authSource: 'google',
  createdAt: '2026-04-01T12:00:00Z',
  updatedAt: '2026-04-01T12:00:00Z',
  ...overrides,
});

const adminActor = makeUser({
  uid: 'uid-admin',
  email: BOOTSTRAPPED_ADMIN_EMAIL,
  displayName: 'Admin Principal',
  role: 'admin',
});

const modActor = makeUser({
  uid: 'uid-mod',
  email: 'mod@ufromail.cl',
  displayName: 'Moderador UFRO',
  role: 'moderador',
});

test('normalizeCanonicalEmail collapses Gmail dots, +tags, and googlemail.com domain', () => {
  assert.equal(normalizeCanonicalEmail('Juan.Perez+toty@gmail.com'), 'juanperez@gmail.com');
  assert.equal(normalizeCanonicalEmail('j.u.a.n.p.e.r.e.z@googlemail.com'), 'juanperez@gmail.com');
  assert.equal(normalizeCanonicalEmail('j.perez01@ufromail.cl'), 'j.perez01@ufromail.cl');
});

test('normalizeDisplayNameKey ignores generic labels and single-word names', () => {
  assert.equal(normalizeDisplayNameKey('Usuario UFRO'), null);
  assert.equal(normalizeDisplayNameKey('Juan'), null);
  assert.equal(normalizeDisplayNameKey('  Juan   Pérez  '), 'juan perez');
});

test('normalizePhoneKey normalizes Chilean prefixes to last 8 digits', () => {
  assert.equal(normalizePhoneKey('+56 9 8765 4321'), '87654321');
  assert.equal(normalizePhoneKey('987654321'), '87654321');
  assert.equal(normalizePhoneKey('1234'), null);
});

test('validateUserDeletion enforces admin-only access and protects self, bootstrapped admin, and other admins', () => {
  const regular = makeUser({ uid: 'u1', email: 'u1@gmail.com', displayName: 'Uno Dos' });
  const otherAdmin = makeUser({ uid: 'u-adm', email: 'other.admin@ufromail.cl', role: 'admin' });

  assert.equal(validateUserDeletion(null, regular).allowed, false);
  assert.equal(validateUserDeletion(modActor, regular).allowed, false);
  assert.equal(validateUserDeletion(adminActor, adminActor).allowed, false);
  assert.equal(validateUserDeletion(adminActor, otherAdmin).allowed, false);
  assert.equal(
    validateUserDeletion(
      otherAdmin,
      makeUser({ uid: 'u-boot', email: BOOTSTRAPPED_ADMIN_EMAIL, role: 'tradicional' })
    ).allowed,
    false
  );
  assert.equal(validateUserDeletion(adminActor, regular).allowed, true);
});

test('detectMultiAccountGroups detects Gmail aliases, cross-domain handles, and keeps institutional UFRO account', () => {
  const users: AppUserProfile[] = [
    makeUser({
      uid: 'u-gmail-1',
      email: 'maria.gomez@gmail.com',
      displayName: 'María Gómez',
      createdAt: '2026-04-02T10:00:00Z',
    }),
    makeUser({
      uid: 'u-gmail-alias',
      email: 'mariagomez+voto2@gmail.com',
      displayName: 'Maria G.',
      createdAt: '2026-04-05T10:00:00Z',
    }),
    makeUser({
      uid: 'u-ufro',
      email: 'maria.gomez@ufromail.cl',
      displayName: 'Maria Gomez',
      createdAt: '2026-04-03T10:00:00Z',
    }),
  ];

  const activityByUid: Record<string, UserActivitySummary> = {
    'u-ufro': { totyBallots: 1, mvpVotes: 2, championshipMvpVotes: 0, positionAwardVotes: 0, totalVotes: 3 },
    'u-gmail-1': { totyBallots: 1, mvpVotes: 1, championshipMvpVotes: 1, positionAwardVotes: 0, totalVotes: 3 },
    'u-gmail-alias': { totyBallots: 2, mvpVotes: 0, championshipMvpVotes: 0, positionAwardVotes: 0, totalVotes: 2 },
  };

  const result = detectMultiAccountGroups(users, { actor: adminActor, activityByUid });
  assert.equal(result.groups.length, 1);
  const group = result.groups[0];
  assert.equal(group.confidence, 'alta');
  // Institutional UFRO email wins over personal Gmail even when Gmail was created 1 day earlier
  assert.equal(group.recommendedKeepUid, 'u-ufro');
  assert.deepEqual(new Set(group.removableUids), new Set(['u-gmail-1', 'u-gmail-alias']));
  // Duplicate votes = 3 (u-gmail-1) + 2 (u-gmail-alias) = 5 (excludes u-ufro's 3 votes)
  assert.equal(group.duplicateVotesCount, 5);
  assert.equal(result.summary.totalDuplicateVotes, 5);
});

test('detectMultiAccountGroups does NOT falsely merge distinct UFRO numbered student emails', () => {
  const users: AppUserProfile[] = [
    makeUser({
      uid: 'u-s1',
      email: 'j.perez01@ufromail.cl',
      displayName: 'Jorge Pérez Morales',
    }),
    makeUser({
      uid: 'u-s2',
      email: 'j.perez02@ufromail.cl',
      displayName: 'Javier Pérez Soto',
    }),
  ];

  const result = detectMultiAccountGroups(users, { actor: adminActor });
  assert.equal(result.groups.length, 0);
  assert.equal(result.summary.totalSuggestedDuplicates, 0);
});

test('detectMultiAccountGroups detects same phone, same linked player, and personal email numeric suffixes', () => {
  const users: AppUserProfile[] = [
    // Group A: same phone number
    makeUser({
      uid: 'u-ph-1',
      email: 'carlos.a@ufromail.cl',
      displayName: 'Carlos Alarcón',
      telefono: '+56 9 7777 8888',
      createdAt: '2026-04-01T10:00:00Z',
    }),
    makeUser({
      uid: 'u-ph-2',
      email: 'elcr7temuco@gmail.com',
      displayName: 'El Bicho',
      telefono: '977778888',
      createdAt: '2026-04-04T10:00:00Z',
    }),
    // Group B: personal email numeric suffix created within 24h
    makeUser({
      uid: 'u-num-1',
      email: 'diegomunoz@gmail.com',
      displayName: 'Diego Muñoz',
      createdAt: '2026-04-10T10:00:00Z',
    }),
    makeUser({
      uid: 'u-num-2',
      email: 'diegomunoz2@gmail.com',
      displayName: 'Diego M.',
      createdAt: '2026-04-10T12:30:00Z',
    }),
    // Group C: same linkedPlayerId with privileged role kept
    makeUser({
      uid: 'u-lp-1',
      email: 'fran.silva@gmail.com',
      displayName: 'Francisca Silva',
      role: 'jugador',
      linkedPlayerId: 'player-42',
      createdAt: '2026-04-08T10:00:00Z',
    }),
    makeUser({
      uid: 'u-lp-2',
      email: 'fran.alt@outlook.com',
      displayName: 'Fran Alt',
      role: 'tradicional',
      linkedPlayerId: 'player-42',
      createdAt: '2026-04-01T10:00:00Z',
    }),
  ];

  const result = detectMultiAccountGroups(users, { actor: adminActor });
  assert.equal(result.groups.length, 3);
  assert.equal(result.summary.highConfidenceGroups, 2);
  assert.equal(result.summary.mediumConfidenceGroups, 1);
  assert.equal(result.summary.totalSuggestedDuplicates, 3);

  const groupPlayer = result.groups.find((g) => g.members.some((m) => m.user.uid === 'u-lp-1'));
  assert.equal(groupPlayer?.recommendedKeepUid, 'u-lp-1'); // jugador role beats earlier tradicional account
});
