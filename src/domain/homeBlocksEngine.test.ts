import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_HOME_BLOCKS_CONFIG,
  HOME_BLOCK_IDS,
  formatBlockIndex,
  moveHomeBlock,
  normalizeHomeBlocksConfig,
  resolveHomeBlockText,
  validateHomeBlocksConfigOnSave,
} from './homeBlocksEngine.ts';

test('normalizeHomeBlocksConfig returns all 8 default blocks for empty or invalid input', () => {
  const fromNull = normalizeHomeBlocksConfig(null);
  assert.deepEqual(
    fromNull.blocks.map((b) => b.id),
    [...HOME_BLOCK_IDS]
  );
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

  const movedUp = moveHomeBlock(base, 'toty', 'up');
  assert.equal(movedUp[0].id, 'toty');
  assert.equal(movedUp[1].id, 'hero');
  // Original remains untouched
  assert.equal(base[0].id, 'hero');
});

test('formatBlockIndex and resolveHomeBlockText produce clean editorial tokens', () => {
  assert.equal(formatBlockIndex(0), '01');
  assert.equal(formatBlockIndex(7), '08');
  assert.equal(formatBlockIndex(-1), '01');
  assert.equal(resolveHomeBlockText('UFRO · Temporada {temporada}', '2026'), 'UFRO · Temporada 2026');
});
