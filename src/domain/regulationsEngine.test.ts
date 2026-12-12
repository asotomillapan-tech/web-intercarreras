import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefault2027BasesTemplates,
  buildRegulationContextForNotBot,
  parseRegulationSections,
  sanitizeRegulationPdfUrl,
  validateRegulationPayload,
} from './regulationsEngine.ts';
import type { RegulationDocument } from '../types/tournament.ts';

test('parseRegulationSections extracts chapters (##) and articles (###) cleanly', () => {
  const content = `## Capítulo I · Elegibilidad
### Artículo 1 · Requisitos
Estudiantes regulares UFRO.

### Artículo 2 · Nóminas
Cierre de planilla antes del partido.`;

  const sections = parseRegulationSections(content);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].level, 2);
  assert.equal(sections[0].heading, 'Capítulo I · Elegibilidad');
  assert.equal(sections[1].level, 3);
  assert.equal(sections[1].heading, 'Artículo 1 · Requisitos');
  assert.equal(sections[2].heading, 'Artículo 2 · Nóminas');
});

test('validateRegulationPayload validates required fields and rejects unsafe PDF URLs', () => {
  const invalidUrl = validateRegulationPayload({
    temporada: '2027',
    title: 'Bases Generales 2027',
    scope: 'general',
    content: 'Artículo 1: Todos los equipos deben presentar carnet UFRO vigente.',
    pdfUrl: 'javascript:alert(1)',
  });
  assert.equal(invalidUrl.ok, false);

  const invalidYear = validateRegulationPayload({
    temporada: '1999',
    title: 'Bases Antiguas',
    scope: 'general',
    content: 'Artículo 1: Contenido de prueba con suficientes caracteres.',
  });
  assert.equal(invalidYear.ok, false);

  const valid = validateRegulationPayload({
    temporada: '2027',
    title: '  Bases Generales 2027  ',
    scope: 'futbol7',
    version: 'v1.1',
    summary: 'Resumen de fútbol 7',
    content: '## Capítulo I\n### Artículo 1\nSiete jugadores en cancha y mínimo cinco.',
    published: true,
    pdfUrl: 'https://drive.google.com/file/d/example/view',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.title, 'Bases Generales 2027');
    assert.equal(valid.data.scope, 'futbol7');
    assert.equal(valid.data.pdfUrl, 'https://drive.google.com/file/d/example/view');
  }
});

test('sanitizeRegulationPdfUrl rejects non-http protocols', () => {
  assert.equal(sanitizeRegulationPdfUrl('https://ufrontera.cl/bases.pdf'), 'https://ufrontera.cl/bases.pdf');
  assert.equal(sanitizeRegulationPdfUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeRegulationPdfUrl('data:text/html,hi'), undefined);
});

test('buildRegulationContextForNotBot includes only published docs and parent sport rules', () => {
  const templates = buildDefault2027BasesTemplates('2027');
  const docs: RegulationDocument[] = [
    {
      ...templates[0],
      id: 'reg-gen',
      createdAt: '2027-03-01T00:00:00Z',
      updatedAt: '2027-03-01T00:00:00Z',
    },
    {
      ...templates[1],
      id: 'reg-f7',
      createdAt: '2027-03-01T00:00:00Z',
      updatedAt: '2027-03-01T00:00:00Z',
    },
    {
      id: 'reg-draft',
      temporada: '2027',
      title: 'Borrador Interno Secreto',
      scope: 'general',
      version: 'draft',
      summary: 'No publicar',
      content: 'Regla secreta no publicada aún.',
      published: false,
      createdAt: '2027-03-01T00:00:00Z',
      updatedAt: '2027-03-01T00:00:00Z',
    },
  ];

  const ctx = buildRegulationContextForNotBot(docs, '¿Cuántos minutos de espera para W.O.?', 'f7-h-1');
  assert.equal(ctx.includedDocs.length, 2);
  assert.equal(ctx.includedDocs.some((d) => d.id === 'reg-draft'), false);
  assert.ok(ctx.contextText.includes('Bases Generales'));
  assert.ok(ctx.contextText.includes('Fútbol 7'));
  assert.ok(!ctx.contextText.includes('Regla secreta'));
});
