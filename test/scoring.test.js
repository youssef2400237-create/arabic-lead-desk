import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replyBlockers, replyWarnings } from '../src/reply-rules.js';
import { missingFacts, scoreLead } from '../src/scoring.js';
import { company } from './helpers.js';

const nothing = { service: 'unknown', city: null, areaSqm: null, budgetSar: null, timeline: 'unknown' };
const best = { service: 'renovation', city: 'رياض', areaSqm: 200, budgetSar: 90_000, timeline: 'within_month' };

test('a complete enquiry gets 100 and an empty one gets 0', () => {
  assert.equal(scoreLead(best, company).score, 100);
  assert.equal(scoreLead(best, company).grade, 'hot');
  assert.equal(scoreLead(nothing, company).score, 0);
  assert.equal(scoreLead(nothing, company).grade, 'cold');
});

test('the reasons always add up to the score', () => {
  for (const facts of [best, nothing, { ...best, areaSqm: 90, timeline: 'later' }, { ...best, service: 'other', budgetSar: 5000 }]) {
    const { score, reasons } = scoreLead(facts, company);
    assert.equal(reasons.length, 5);
    assert.equal(reasons.reduce((sum, { points }) => sum + points, 0), score);
  }
});

test('a city we do not work in gives no points', () => {
  assert.equal(scoreLead({ ...best, city: 'جدة' }, company).score, 80);
});

test('the reply asks only for what is missing, and never for the budget', () => {
  assert.deepEqual(missingFacts(best, company), []);
  assert.deepEqual(missingFacts({ ...best, budgetSar: null }, company), []);
  assert.deepEqual(missingFacts({ ...best, areaSqm: null }, company), ['المساحة التقريبية']);
  assert.deepEqual(missingFacts({ ...best, areaSqm: null, service: 'plumbing' }, company), []);
  assert.equal(missingFacts(nothing, company).length, 4);
});

test('prices, discounts, free offers, deadlines, guarantees and links in a reply are noticed', () => {
  const polite = 'مرحبًا نورة، وصلنا طلبك بخصوص الدهانات ونحتاج منك المساحة التقريبية. ';
  assert.deepEqual(replyWarnings(polite), []);
  for (const promise of ['السعر ٥٠٠٠ ريال', 'التكلفة 20 ألف ريال', 'لك خصم خاص', 'أقل بنسبة 10%', 'المعاينة مجانًا', 'التصميم من دون مقابل', 'ننتهي خلال 3 أسابيع', 'مع ضمان كامل', 'https://example.com']) {
    assert.equal(replyWarnings(polite + promise).length, 1, promise);
  }
});

test('a reply with an empty place in it cannot be approved', () => {
  const lead = { phone: '+966500000002' };
  assert.deepEqual(replyBlockers('مرحبًا نورة', lead), []);
  for (const reply of ['', '   ', 'مرحبًا {{name}}', 'اتصل على [هاتف]', 'أ'.repeat(2001)]) {
    assert.equal(replyBlockers(reply, lead).length, 1, reply.slice(0, 20));
  }
});
