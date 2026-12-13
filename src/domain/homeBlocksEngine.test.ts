import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_HOME_BLOCKS_CONFIG,
  DEFAULT_SEASON_2027_LAUNCH_ISO,
  HOME_BLOCK_IDS,
  buildIntercarreras2027PresetBlocks,
  buildLaunch2027Roadmap,
  computeSeasonLaunchCountdown,
  formatBlockIndex,
  moveHomeBlock,
  normalizeHomeBlocksConfig,
  normalizeSeasonYearInput,
  resolveHomeBlockText,
  validateHomeBlocksConfigOnSave,
} from './homeBlocksEngine.ts';

test('normalizeHomeBlocksConfig returns all 10 default blocks (including launch2027 and sponsors) for empty or invalid input', () => {
  const fromNull = normalizeHomeBlocksConfig(null);
  assert.deepEqual(
    fromNull.blocks.map((b) => b.id),
    [...HOME_BLOCK_IDS]
  );
  assert.equal(fromNull.blocks.length, 10);
  assert.equal(fromNull.blocks[1].id, 'launch2027');
  assert.equal(fromNull.blocks.every((b) => b.visible), true);
  assert.equal(fromNull.blocks[0].showMetricsStrip, true);
});

test('normalizeHomeBlocksConfig preserves custom order, appends missing blocks, and deduplicates', () => {
  const normalized = normalizeHomeBlocksConfig({
    blocks: [
      { id: 'calendar', visible: true, title: 'Mi Calendario' },
      { id: 'hero', visible: false, title: 'Portada Custom', showMetricsStrip: false },
      { id: 'calendar', visible: false, title: 'Duplicado ignorado' },
      { id: 'unknown_block', visible: true },
    ],
  });

  assert.equal(normalized.blocks.length, HOME_BLOCK_IDS.length);
  assert.equal(normalized.blocks[0].id, 'calendar');
  assert.equal(normalized.blocks[0].title, 'Mi Calendario');
  assert.equal(normalized.blocks[1].id, 'hero');
  assert.equal(normalized.blocks[1].visible, false);
  assert.equal(normalized.blocks[1].showMetricsStrip, false);
  assert.equal(new Set(normalized.blocks.map((b) => b.id)).size, HOME_BLOCK_IDS.length);
});

test('validateHomeBlocksConfigOnSave rejects all-hidden, duplicate, or invalid CTA destinations', () => {
  const allHidden = validateHomeBlocksConfigOnSave({
    blocks: DEFAULT_HOME_BLOCKS_CONFIG.blocks.map((b) => ({ ...b, visible: false })),
  });
  assert.equal(allHidden.ok, false);

  const invalidCta = validateHomeBlocksConfigOnSave({
    blocks: [
      {
        ...DEFAULT_HOME_BLOCKS_CONFIG.blocks[0],
        primaryCtaSection: 'ruta-inexistente',
      },
    ],
  });
  assert.equal(invalidCta.ok, false);

  const duplicate = validateHomeBlocksConfigOnSave({
    blocks: [
      { id: 'hero', visible: true },
      { id: 'hero', visible: true },
    ],
  });
  assert.equal(duplicate.ok, false);

  const valid = validateHomeBlocksConfigOnSave({
    blocks: DEFAULT_HOME_BLOCKS_CONFIG.blocks.map((b) =>
      b.id === 'news' ? { ...b, kicker: 'Prensa Oficial', visible: false } : b
    ),
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.config.blocks.find((b) => b.id === 'news')?.kicker, 'Prensa Oficial');
    assert.equal(valid.config.blocks.find((b) => b.id === 'news')?.visible, false);
    assert.ok(valid.config.updatedAt);
  }
});

test('moveHomeBlock reorders blocks immutably and ignores out-of-bounds moves', () => {
  const base = DEFAULT_HOME_BLOCKS_CONFIG.blocks;
  const unchangedTop = moveHomeBlock(base, 'hero', 'up');
  assert.deepEqual(
    unchangedTop.map((b) => b.id),
    base.map((b) => b.id)
  );

  const movedUp = moveHomeBlock(base, 'launch2027', 'up');
  assert.equal(movedUp[0].id, 'launch2027');
  assert.equal(movedUp[1].id, 'hero');
  // Original remains untouched
  assert.equal(base[0].id, 'hero');
});

test('formatBlockIndex and resolveHomeBlockText produce clean editorial tokens', () => {
  assert.equal(formatBlockIndex(0), '01');
  assert.equal(formatBlockIndex(7), '08');
  assert.equal(formatBlockIndex(-1), '01');
  assert.equal(resolveHomeBlockText('UFRO · Temporada {temporada}', '2027'), 'UFRO · Temporada 2027');
});

test('computeSeasonLaunchCountdown calculates remaining time, live state, and safe fallback ISO', () => {
  const targetIso = '2027-03-15T12:00:00.000Z';
  const twoDaysBefore = Date.parse('2027-03-13T10:30:15.000Z');
  const snap = computeSeasonLaunchCountdown(targetIso, twoDaysBefore);
  assert.equal(snap.isLive, false);
  assert.equal(snap.days, 2);
  assert.equal(snap.hours, 1);
  assert.equal(snap.minutes, 29);
  assert.equal(snap.seconds, 45);

  const liveSnap = computeSeasonLaunchCountdown(targetIso, Date.parse('2027-03-16T00:00:00.000Z'));
  assert.equal(liveSnap.isLive, true);
  assert.equal(liveSnap.days, 0);

  const fallbackSnap = computeSeasonLaunchCountdown('not-a-date', twoDaysBefore);
  assert.equal(fallbackSnap.targetIso, DEFAULT_SEASON_2027_LAUNCH_ISO);
});

test('buildLaunch2027Roadmap adapts stage statuses to open registrations and 2027 kickoff', () => {
  const targetMs = Date.parse('2027-03-15T12:00:00.000Z');

  const preReg = buildLaunch2027Roadmap({
    nowMs: Date.parse('2026-12-11T12:00:00.000Z'),
    openRegCount: 0,
    totalDisciplines: 8,
    has2027Matches: false,
    launchTargetMs: targetMs,
  });
  assert.equal(preReg.length, 4);
  assert.equal(preReg[0].status, 'en_curso');
  assert.equal(preReg[1].status, 'proxima');

  const regOpen = buildLaunch2027Roadmap({
    nowMs: Date.parse('2027-02-20T12:00:00.000Z'),
    openRegCount: 6,
    totalDisciplines: 8,
    has2027Matches: false,
    launchTargetMs: targetMs,
  });
  assert.equal(regOpen[0].status, 'completada');
  assert.equal(regOpen[1].status, 'en_curso');
  assert.match(regOpen[1].detail, /6 de 8/);

  const started = buildLaunch2027Roadmap({
    nowMs: Date.parse('2027-03-20T12:00:00.000Z'),
    openRegCount: 0,
    totalDisciplines: 8,
    has2027Matches: true,
    launchTargetMs: targetMs,
  });
  assert.equal(started[1].status, 'completada');
  assert.equal(started[2].status, 'en_curso');
});

test('buildIntercarreras2027PresetBlocks positions launch2027 after hero and validates season years', () => {
  const reordered = moveHomeBlock(DEFAULT_HOME_BLOCKS_CONFIG.blocks, 'launch2027', 'down');
  const preset = buildIntercarreras2027PresetBlocks(reordered);
  assert.equal(preset[0].id, 'hero');
  assert.equal(preset[0].titleSuffix, '2027');
  assert.equal(preset[1].id, 'launch2027');
  assert.equal(preset[1].visible, true);

  assert.equal(normalizeSeasonYearInput('2027'), '2027');
  assert.equal(normalizeSeasonYearInput(2026), '2026');
  assert.equal(normalizeSeasonYearInput('1999'), null);
  assert.equal(normalizeSeasonYearInput('2027a'), null);
});

