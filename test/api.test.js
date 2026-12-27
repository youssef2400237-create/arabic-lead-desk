import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENQUIRY, startDesk } from './helpers.js';

test('an enquiry is read, scored and gets a draft that waits for a person', async (t) => {
  const desk = await startDesk(t);
  const { status, body } = await desk.send();
  assert.equal(status, 202);
  const lead = desk.store.get(body.id);
  assert.equal(lead.status, 'waiting');
  assert.equal(lead.phone, '+966500000001');
  assert.equal(lead.score, 85);
  assert.match(lead.draft, /أبو فهد/);
  assert.deepEqual(desk.delivery.sent, []);
});

test('without the right key nothing is saved', async (t) => {
  const desk = await startDesk(t);
  assert.equal((await desk.send(ENQUIRY, '')).status, 401);
  assert.equal((await desk.send(ENQUIRY, 'webhook-key-for-testz')).status, 401);
  assert.equal(desk.store.newest().length, 0);
});

test('a bad request says which field is wrong', async (t) => {
  const desk = await startDesk(t);
  const { status, body } = await desk.send({ source: 'الموقع', message: '' });
  assert.equal(status, 400);
  assert.match(body.fields.join(), /^message:/);
  assert.equal((await desk.send('{not json')).status, 400);
  assert.equal((await desk.send({ ...ENQUIRY, message: 'أ'.repeat(4001) })).status, 400);
  assert.equal(desk.store.newest().length, 0);
});

test('a long Arabic message written as \\u codes is accepted', async (t) => {
  const desk = await startDesk(t);
  const message = 'ت'.repeat(4000);
  const escaped = JSON.stringify({ ...ENQUIRY, message }).replace(/[\u0600-\u06FF]/g, (letter) => `\\u0${letter.charCodeAt(0).toString(16)}`);
  const { status, body } = await desk.send(escaped);
  assert.equal(status, 202);
  assert.equal(desk.store.get(body.id).message, message);
});

test('the same enquiry sent twice is saved and read once', async (t) => {
  const desk = await startDesk(t);
  const first = await desk.send();
  const second = await desk.send();
  assert.equal(second.status, 200);
  assert.deepEqual(second.body, { id: first.body.id, duplicate: true });
  assert.equal(desk.ai.calls.filter(({ name }) => name === 'read').length, 1);
});

test('without an ID, the same text counts once a day', async (t) => {
  let time = new Date('2026-12-27T10:00:00Z');
  const desk = await startDesk(t, { now: () => time });
  const { externalId, ...enquiry } = ENQUIRY;
  assert.equal((await desk.send(enquiry)).body.duplicate, false);
  assert.equal((await desk.send(enquiry)).body.duplicate, true);
  time = new Date('2026-12-28T10:00:00Z');
  assert.equal((await desk.send(enquiry)).body.duplicate, false);
});

test('one address cannot flood the desk', async (t) => {
  const desk = await startDesk(t);
  const answers = await Promise.all(Array.from({ length: 121 }, () => desk.send(ENQUIRY, 'wrong')));
  assert.equal(answers.filter(({ status }) => status === 429).length, 1);
});
