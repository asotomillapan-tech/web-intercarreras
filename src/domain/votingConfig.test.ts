import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VOTING_SECTIONS,
  buildVotingHeaderSubtitle,
  getEnabledVotingSections,
  isVotingSectionEnabled,
  normalizeVotingSections,
  parseVotingSectionsPayload,
  resolveActiveVotingTab,
} from './votingConfig';

test('defaults enable TOTY, POTM and MVP while hiding posiciones', () => {
  assert.deepEqual(DEFAULT_VOTING_SECTIONS, {
    toty: true,
    potm: true,
    mvp: true,
    posiciones: false,
  });
  assert.deepEqual(getEnabledVotingSections(undefined), ['toty', 'potm', 'mvp']);
  assert.equal(isVotingSectionEnabled(undefined, 'posiciones'), false);
  assert.equal(isVotingSectionEnabled(undefined, 'toty'), true);
  assert.equal(isVotingSectionEnabled(undefined, 'mvp'), true);
  assert.equal(isVotingSectionEnabled(undefined, 'potm'), true);
});

test('normalizeVotingSections merges partial overrides safely and preserves defaults', () => {
  assert.deepEqual(normalizeVotingSections({ mvp: false }), {
    toty: true,
    potm: true,
    mvp: false,
    posiciones: false,
  });

  assert.deepEqual(normalizeVotingSections({ posiciones: true, toty: false }), {
    toty: false,
    potm: true,
    mvp: true,
    posiciones: true,
  });

  assert.deepEqual(
    normalizeVotingSections({ toty: 'yes', potm: 1, mvp: false, posiciones: null } as unknown as Record<string, unknown>),
    {
      toty: true,
      potm: true,
      mvp: false,
      posiciones: false,
    }
  );
});

test('parseVotingSectionsPayload rejects invalid payloads and accepts partial valid objects', () => {
  assert.equal(parseVotingSectionsPayload(null), null);
  assert.equal(parseVotingSectionsPayload([]), null);
  assert.equal(parseVotingSectionsPayload('toty'), null);
  assert.equal(parseVotingSectionsPayload({ toty: 'true' }), null);

  assert.deepEqual(parseVotingSectionsPayload({ potm: false, posiciones: true }), {
    toty: true,
    potm: false,
    mvp: true,
    posiciones: true,
  });
});

test('resolveActiveVotingTab switches away from disabled tabs and returns null if all disabled', () => {
  assert.equal(resolveActiveVotingTab('posiciones', DEFAULT_VOTING_SECTIONS), 'toty');
  assert.equal(resolveActiveVotingTab('mvp', DEFAULT_VOTING_SECTIONS), 'mvp');
  assert.equal(
    resolveActiveVotingTab('toty', { toty: false, potm: false, mvp: true, posiciones: false }),
    'mvp'
  );
  assert.equal(
    resolveActiveVotingTab('toty', { toty: false, potm: false, mvp: false, posiciones: false }),
    null
  );
});

test('buildVotingHeaderSubtitle accurately reflects active sections', () => {
  assert.equal(
    buildVotingHeaderSubtitle(DEFAULT_VOTING_SECTIONS),
    'Arma tus TOTYs, elige al POTM de cada partido y vota al MVP del campeonato.'
  );
  assert.equal(
    buildVotingHeaderSubtitle(DEFAULT_VOTING_SECTIONS, { totyClosed: true }),
    'Sigue la revelación de los TOTYs, elige al POTM de cada partido y vota al MVP del campeonato.'
  );
  assert.equal(
    buildVotingHeaderSubtitle({ toty: true, potm: false, mvp: false, posiciones: false }),
    'Arma tus TOTYs.'
  );
  assert.match(
    buildVotingHeaderSubtitle({ toty: false, potm: false, mvp: false, posiciones: false }),
    /pausadas/i
  );
});
