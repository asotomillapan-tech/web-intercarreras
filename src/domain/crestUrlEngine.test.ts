import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTeamCrestApiUrl,
  computeCrestContentHash,
  isRenderableCrestSrc,
  isTeamCrestProxyUrl,
  parseCrestDataUrl,
  resolveTeamEscudoOnSave,
  toPublicTeamCrestUrl,
} from './crestUrlEngine';

// Minimal valid 1x1 transparent PNG in base64
const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const SAMPLE_SVG_DATA_URL =
  'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>').toString('base64');

test('toPublicTeamCrestUrl converts data:image URIs into compact content-hashed proxy URLs', () => {
  const url = toPublicTeamCrestUrl('ODO-ODO-01', SAMPLE_PNG_DATA_URL);
  assert.ok(url);
  assert.ok(url.startsWith('/api/db/teams/ODO-ODO-01/crest?v='));
  assert.equal(isTeamCrestProxyUrl(url), true);
  assert.equal(isRenderableCrestSrc(url), true);
  assert.ok(url.length < 80);

  // Deterministic hash for same content, different hash for different content
  assert.equal(
    computeCrestContentHash(SAMPLE_PNG_DATA_URL),
    computeCrestContentHash(SAMPLE_PNG_DATA_URL)
  );
  assert.notEqual(
    computeCrestContentHash(SAMPLE_PNG_DATA_URL),
    computeCrestContentHash(SAMPLE_SVG_DATA_URL)
  );

  // External https URLs pass through unchanged
  assert.equal(
    toPublicTeamCrestUrl('T1', 'https://cdn.example.com/crest.png'),
    'https://cdn.example.com/crest.png'
  );
  // Empty or javascript: URIs are rejected
  assert.equal(toPublicTeamCrestUrl('T1', ''), undefined);
  assert.equal(toPublicTeamCrestUrl('T1', 'javascript:alert(1)'), undefined);
});

test('parseCrestDataUrl decodes valid PNG and SVG data URLs and blocks unsafe MIME types', () => {
  const png = parseCrestDataUrl(SAMPLE_PNG_DATA_URL);
  assert.ok(png);
  assert.equal(png.mimeType, 'image/png');
  // PNG magic header bytes: 89 50 4E 47
  assert.equal(png.bytes[0], 0x89);
  assert.equal(png.bytes[1], 0x50);
  assert.equal(png.bytes[2], 0x4e);
  assert.equal(png.bytes[3], 0x47);

  const svg = parseCrestDataUrl(SAMPLE_SVG_DATA_URL);
  assert.ok(svg);
  assert.equal(svg.mimeType, 'image/svg+xml');

  // Disallowed MIME types
  assert.equal(parseCrestDataUrl('data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4='), null);
  assert.equal(parseCrestDataUrl('not-a-data-url'), null);
});

test('resolveTeamEscudoOnSave preserves stored crest when proxy URL is echoed back on unrelated edits', () => {
  const proxyUrl = buildTeamCrestApiUrl('ODO-ODO-01', SAMPLE_PNG_DATA_URL);
  const res = resolveTeamEscudoOnSave(proxyUrl, SAMPLE_PNG_DATA_URL, { allowClear: true });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.escudo, SAMPLE_PNG_DATA_URL);
  }
});

test('resolveTeamEscudoOnSave allows explicit removal on single edit but protects crests during batch/bulk sync', () => {
  // Single edit form clearing crest
  const cleared = resolveTeamEscudoOnSave('', SAMPLE_PNG_DATA_URL, { allowClear: true });
  assert.equal(cleared.ok, true);
  if (cleared.ok) {
    assert.equal(cleared.escudo, undefined);
  }

  // Batch / Sheets sync omitting escudo must preserve existing crest
  const preservedUndefined = resolveTeamEscudoOnSave(undefined, SAMPLE_PNG_DATA_URL, {
    allowClear: false,
  });
  assert.equal(preservedUndefined.ok, true);
  if (preservedUndefined.ok) {
    assert.equal(preservedUndefined.escudo, SAMPLE_PNG_DATA_URL);
  }

  const preservedEmpty = resolveTeamEscudoOnSave('', SAMPLE_PNG_DATA_URL, { allowClear: false });
  assert.equal(preservedEmpty.ok, true);
  if (preservedEmpty.ok) {
    assert.equal(preservedEmpty.escudo, SAMPLE_PNG_DATA_URL);
  }

  // Uploading a new crest replaces the existing crest cleanly
  const replaced = resolveTeamEscudoOnSave(SAMPLE_SVG_DATA_URL, SAMPLE_PNG_DATA_URL, {
    allowClear: true,
  });
  assert.equal(replaced.ok, true);
  if (replaced.ok) {
    assert.equal(replaced.escudo, SAMPLE_SVG_DATA_URL);
  }
});
