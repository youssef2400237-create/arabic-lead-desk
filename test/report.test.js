import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReport, leadsToCsv, reportText } from '../src/report.js';
import { company, ENQUIRY, startDesk } from './helpers.js';

test('the report counts one local day', async (t) => {
  let time = new Date('2026-12-27T20:30:00Z'); // 23:30 in Riyadh, still the 27th
  const desk = await startDesk(t, { now: () => time });
  await desk.login();
  const first = await desk.send();
  await desk.send({ ...ENQUIRY, externalId: 'b', source: 'واتساب', message: 'هل تركبون بلاط؟' });
  time = new Date('2026-12-27T20:40:00Z');
  await desk.post(`/leads/${first.body.id}/approve`, { reply: 'مرحبًا أبو فهد، وصلنا طلبك.' });
  time = new Date('2026-12-27T21:30:00Z'); // 00:30 in Riyadh, the 28th
  await desk.send({ ...ENQUIRY, externalId: 'c' });

  const report = buildReport({ day: '2026-12-27', leads: desk.store.onDay('2026-12-27'), company });
  assert.partialDeepStrictEqual(report, { total: 2, strong: 1, answered: 1, waiting: 1, rejected: 0, minutesToDecision: 10 });
  assert.deepEqual(report.bySource, [{ name: 'الموقع', count: 1 }, { name: 'واتساب', count: 1 }]);
  assert.deepEqual(report.byCity, [{ name: 'الرياض', count: 1 }, { name: 'غير محدد', count: 1 }]);
  assert.match(reportText(report), /وصل 2، منها 1 قوية/);
  assert.equal(desk.store.onDay('2026-12-28').length, 1);
});

test('a day without enquiries says so', () => {
  assert.match(reportText(buildReport({ day: '2026-12-01', leads: [], company })), /لم تصل طلبات/);
});

test('the export opens in Excel and cannot run a formula from a customer', async (t) => {
  const desk = await startDesk(t);
  await desk.send({ ...ENQUIRY, name: '=HYPERLINK("http://bad.example")' });
  const csv = leadsToCsv(desk.store.newest(), company);
  assert.ok(csv.startsWith('\uFEFF"الرقم"'));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://bad.example"")"`));
  assert.ok(csv.includes(`"'+966500000001"`));
});

test('old leads lose everything personal and keep their numbers', async (t) => {
  let time = new Date('2026-01-01T10:00:00Z');
  const desk = await startDesk(t, { now: () => time });
  await desk.login();
  const old = await desk.send();
  await desk.post(`/leads/${old.body.id}/reject`, { reason: 'قال أبو فهد إنه لا يحتاجنا' });
  time = new Date('2026-12-27T10:00:00Z');
  const fresh = await desk.send({ ...ENQUIRY, externalId: 'new' });

  assert.equal(desk.store.forgetPeopleBefore(new Date('2026-07-01T00:00:00Z')), 1);
  const lead = desk.store.get(old.body.id);
  const left = JSON.stringify([lead, desk.store.events(lead.id)]);
  for (const personal of ['فهد', '500000001', 'form-1', 'فيلا']) assert.ok(!left.includes(personal), personal);
  assert.equal(lead.score, 85);
  assert.equal(desk.store.get(fresh.body.id).name, 'أبو فهد');
  assert.equal((await desk.get(`/leads/${lead.id}`)).status, 200);
});
