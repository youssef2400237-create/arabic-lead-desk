import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENQUIRY, recordingAi, startDesk } from './helpers.js';

test('the AI never gets the name, phone number or email', async (t) => {
  const desk = await startDesk(t);
  const { body } = await desk.send({ ...ENQUIRY, message: `${ENQUIRY.message} رقمي ٠٥٠٠٠٠٠٠٠١ وبريدي fahd@example.com` });
  const given = JSON.stringify(desk.ai.calls);
  assert.equal(desk.ai.calls.length, 3);
  for (const secret of ['أبو فهد', '500000001', 'fahd@']) assert.ok(!given.includes(secret), secret);
  assert.match(desk.store.get(body.id).draft, /^مرحبًا أبو فهد،/);
});

test('when the check finds a problem the reply is written once more', async (t) => {
  let checks = 0;
  const ai = recordingAi({ review: async () => ({ problems: (checks += 1) === 1 ? ['الأسلوب جاف'] : [] }) });
  const desk = await startDesk(t, { ai });
  const { body } = await desk.send();
  const writes = ai.calls.filter(({ name }) => name === 'write');
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1].task.problems, ['الأسلوب جاف']);
  assert.deepEqual(desk.store.get(body.id).draft_problems, []);
});

test('a price that the AI keeps writing is shown to the employee as a warning', async (t) => {
  const ai = recordingAi({
    write: async () => ({ reply: 'مرحبًا {{name}}، تكلفة التشطيب الكامل عندنا 90000 ريال فقط.' }),
    review: async () => ({ problems: [] }),
  });
  const desk = await startDesk(t, { ai });
  const { body } = await desk.send();
  const lead = desk.store.get(body.id);
  assert.equal(lead.status, 'waiting');
  assert.deepEqual(lead.draft_problems, ['الرد فيه سعر.']);
  assert.equal(ai.calls.filter(({ name }) => name === 'write').length, 2);
});

test('a complaint goes to a person without a draft', async (t) => {
  const desk = await startDesk(t);
  const { body } = await desk.send({ ...ENQUIRY, message: 'البلاط اللي ركبتوه فيه عيب واضح' });
  const lead = desk.store.get(body.id);
  assert.equal(lead.status, 'manual');
  assert.equal(lead.score, null);
  assert.deepEqual(desk.ai.calls.map(({ name }) => name), ['read']);
});

test('if the AI is down the enquiry is kept, and can be read again later', async (t) => {
  let down = true;
  const working = recordingAi();
  const ai = recordingAi({ read: async (task) => { if (down) throw new Error('no connection'); return working.read(task); } });
  const desk = await startDesk(t, { ai });
  const { status, body } = await desk.send();
  assert.equal(status, 202);
  assert.equal(desk.store.get(body.id).status, 'manual');
  assert.equal(desk.store.get(body.id).message, ENQUIRY.message);

  down = false;
  await desk.login();
  await desk.post(`/leads/${body.id}/retry`);
  await desk.pipeline.idle();
  assert.equal(desk.store.get(body.id).status, 'waiting');
});

test('a note from the employee reaches the AI without personal data', async (t) => {
  const desk = await startDesk(t);
  const { body } = await desk.send();
  await desk.login();
  const { goesTo } = await desk.post(`/leads/${body.id}/redraft`, { note: 'اطلب صورًا للموقع على 0500000009' });
  assert.match(goesTo, /done=redrafted/);
  assert.equal(desk.ai.calls.findLast(({ name }) => name === 'write').task.note, 'اطلب صورًا للموقع على [هاتف]');
});

test('if rewriting fails, the old draft stays', async (t) => {
  let down = false;
  const working = recordingAi();
  const ai = recordingAi({ write: async (task) => { if (down) throw new Error('no connection'); return working.write(task); } });
  const desk = await startDesk(t, { ai });
  const { body } = await desk.send();
  const before = desk.store.get(body.id).draft;
  await desk.login();
  down = true;
  const { goesTo } = await desk.post(`/leads/${body.id}/redraft`, { note: 'أقصر' });
  assert.match(goesTo, /done=redraft_failed/);
  assert.equal(desk.store.get(body.id).draft, before);
});

test('after a crash, unread enquiries continue and a half-sent reply is not sent again', async (t) => {
  const desk = await startDesk(t);
  const add = (externalId, status) => {
    const { id } = desk.store.add({ ...ENQUIRY, externalId });
    desk.store.update(id, { status });
    return id;
  };
  const unread = add('a', 'new');
  const halfRead = add('b', 'reading');
  const halfSent = add('c', 'sending');
  desk.pipeline.resume();
  await desk.pipeline.idle();
  assert.equal(desk.store.get(unread).status, 'waiting');
  assert.equal(desk.store.get(halfRead).status, 'waiting');
  assert.equal(desk.store.get(halfSent).status, 'send_failed');
  assert.deepEqual(desk.delivery.sent, []);
});
