import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTotyCountdown,
  computeTotyScheduleSnapshot,
  isTotyVotingClosed,
  isoToLocalDateAndTime,
  localDateAndTimeToIso,
  parseTotyDeadlineMs,
  validateTotyRevealSchedule,
} from './totyCountdown.ts';

test('parseTotyDeadlineMs handles valid ISO strings and rejects empty or invalid values', () => {
  assert.equal(parseTotyDeadlineMs(undefined), null);
  assert.equal(parseTotyDeadlineMs(''), null);
  assert.equal(parseTotyDeadlineMs('not-a-date'), null);
  assert.equal(parseTotyDeadlineMs('2026-12-05T23:59:00.000Z'), Date.parse('2026-12-05T23:59:00.000Z'));
});

test('computeTotyCountdown computes exact days, hours, minutes, and seconds before deadline', () => {
  const deadline = '2026-12-05T15:30:45.000Z';
  const now = Date.parse('2026-12-03T13:20:15.000Z');
  const snap = computeTotyCountdown(deadline, now);

  assert.deepEqual(snap, {
    configured: true,
    expired: false,
    totalMs: (2 * 86400 + 2 * 3600 + 10 * 60 + 30) * 1000,
    days: 2,
    hours: 2,
    minutes: 10,
    seconds: 30,
  });
  assert.equal(isTotyVotingClosed(deadline, now), false);
});

test('computeTotyCountdown marks expired when current time reaches or passes deadline', () => {
  const deadline = '2026-12-05T15:30:00.000Z';
  const atDeadline = Date.parse(deadline);
  const afterDeadline = atDeadline + 5000;

  assert.deepEqual(computeTotyCountdown(deadline, atDeadline), {
    configured: true,
    expired: true,
    totalMs: 0,
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });
  assert.equal(isTotyVotingClosed(deadline, atDeadline), true);
  assert.equal(isTotyVotingClosed(deadline, afterDeadline), true);
  assert.equal(isTotyVotingClosed(undefined, afterDeadline), false);
});

test('computeTotyScheduleSnapshot resolves all 4 lifecycle phases accurately', () => {
  const deadline = '2026-12-02T02:59:00.000Z';
  const revealAt = '2026-12-04T22:00:00.000Z';

  // 1. Before deadline -> voting_open
  const beforeClose = computeTotyScheduleSnapshot(deadline, revealAt, Date.parse('2026-12-01T20:00:00.000Z'));
  assert.equal(beforeClose.phase, 'voting_open');
  assert.equal(beforeClose.votingClosed, false);
  assert.equal(beforeClose.revealScheduled, true);
  assert.equal(beforeClose.revealReady, false);

  // 2. After deadline without reveal date -> closed_pending_reveal
  const closedNoReveal = computeTotyScheduleSnapshot(deadline, undefined, Date.parse('2026-12-02T03:00:00.000Z'));
  assert.equal(closedNoReveal.phase, 'closed_pending_reveal');
  assert.equal(closedNoReveal.votingClosed, true);
  assert.equal(closedNoReveal.revealScheduled, false);
  assert.equal(closedNoReveal.revealReady, false);

  // 3. After deadline with future reveal date -> closed_reveal_scheduled
  const closedScheduled = computeTotyScheduleSnapshot(deadline, revealAt, Date.parse('2026-12-02T22:00:00.000Z'));
  assert.equal(closedScheduled.phase, 'closed_reveal_scheduled');
  assert.equal(closedScheduled.votingClosed, true);
  assert.equal(closedScheduled.revealCountdown.days, 2);
  assert.equal(closedScheduled.revealReady, false);

  // 4. After reveal date -> reveal_ready
  const atReveal = computeTotyScheduleSnapshot(deadline, revealAt, Date.parse('2026-12-04T22:00:00.000Z'));
  assert.equal(atReveal.phase, 'reveal_ready');
  assert.equal(atReveal.votingClosed, true);
  assert.equal(atReveal.revealReady, true);
});

test('validateTotyRevealSchedule rejects invalid timestamps and dates earlier than voting deadline', () => {
  const deadline = '2026-12-02T02:59:00.000Z';

  assert.deepEqual(validateTotyRevealSchedule(null, deadline), { valid: true, normalizedIso: null });
  assert.equal(validateTotyRevealSchedule('bad-date', deadline).valid, false);
  assert.equal(validateTotyRevealSchedule('2026-12-01T23:00:00.000Z', deadline).valid, false);

  const ok = validateTotyRevealSchedule('2026-12-03T20:00:00.000Z', deadline);
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedIso, '2026-12-03T20:00:00.000Z');
});

test('localDateAndTimeToIso and isoToLocalDateAndTime round-trip local date and time accurately', () => {
  const iso = localDateAndTimeToIso('2026-12-10', '21:45');
  assert.ok(iso);
  assert.deepEqual(isoToLocalDateAndTime(iso), { date: '2026-12-10', time: '21:45' });

  // Reject impossible calendar dates (e.g., Feb 31) and malformed inputs
  assert.equal(localDateAndTimeToIso('2026-02-31', '12:00'), null);
  assert.equal(localDateAndTimeToIso('2026-12-10', '25:99'), null);
  assert.equal(localDateAndTimeToIso('', '12:00'), null);
});
