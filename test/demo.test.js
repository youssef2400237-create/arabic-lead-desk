import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createDemoAi } from '../src/ai/demo.js';
import { factsSchema } from '../src/ai/schemas.js';
import { hidePersonalData } from '../src/text.js';
import { company } from './helpers.js';

const samples = JSON.parse(readFileSync(new URL('../samples/enquiries.json', import.meta.url), 'utf8'));
const ai = createDemoAi({ company });
const read = (name) => ai.read({ message: hidePersonalData(samples.find((sample) => sample.name === name).message) });

test('the demo rules read the sample enquiries correctly', async () => {
  const expected = {
    'أبو فهد': { kind: 'enquiry', service: 'full_finishing', city: 'الرياض', district: 'النرجس', areaSqm: 320, budgetSar: 180_000, timeline: 'within_month' },
    نورة: { kind: 'enquiry', service: 'painting', city: 'الدرعية', areaSqm: null, budgetSar: null, timeline: 'unknown' },
    سالم: { kind: 'enquiry', service: 'flooring', city: null },
    هند: { kind: 'enquiry', service: 'decor', city: 'جدة', areaSqm: 45, timeline: 'within_3_months' },
    تركي: { kind: 'complaint' },
    'شركة إعلانات': { kind: 'other' },
    ريم: { kind: 'enquiry', service: 'renovation', city: 'الخرج', areaSqm: 210, budgetSar: 95_000, timeline: 'later' },
    ماجد: { kind: 'enquiry', service: 'other', city: 'الرياض' },
    زائر: { kind: 'enquiry', service: 'full_finishing', city: 'الرياض', budgetSar: null },
    منى: { kind: 'enquiry', service: 'plumbing', city: 'الرياض', areaSqm: null, timeline: 'within_month' },
  };
  assert.deepEqual(samples.map(({ name }) => name), Object.keys(expected));
  for (const [name, facts] of Object.entries(expected)) assert.partialDeepStrictEqual(await read(name), facts, name);
});

test('the demo gives answers in the same shape as the real AI', async () => {
  for (const { name } of samples) factsSchema(company).parse(await read(name));
});
