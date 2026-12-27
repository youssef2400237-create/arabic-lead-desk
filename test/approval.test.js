import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENQUIRY, recordingDelivery, startDesk } from './helpers.js';

const REPLY = 'مرحبًا أبو فهد، وصلنا طلبك وسنرتب معك معاينة الموقع.';

async function deskWithLead(t, options, enquiry = ENQUIRY) {
  const desk = await startDesk(t, options);
  const { body } = await desk.send(enquiry);
  await desk.login();
  return { desk, id: body.id };
}

test('every page and action needs a login', async (t) => {
  const desk = await startDesk(t);
  const { body } = await desk.send();
  for (const path of ['/', `/leads/${body.id}`, '/report', '/leads.csv']) {
    assert.equal((await desk.get(path)).goesTo, '/login', path);
  }
  for (const action of ['approve', 'reject', 'redraft', 'retry']) {
    assert.equal((await desk.post(`/leads/${body.id}/${action}`, { reply: REPLY })).goesTo, '/login', action);
  }
  assert.deepEqual(desk.delivery.sent, []);
  assert.equal(desk.store.get(body.id).status, 'waiting');
});

test('wrong passwords are refused, and after ten tries the door closes', async (t) => {
  const desk = await startDesk(t);
  for (let attempt = 0; attempt < 10; attempt += 1) assert.equal((await desk.login('wrong')).status, 401);
  assert.equal((await desk.login()).status, 429);
  assert.equal((await desk.get('/')).goesTo, '/login');
});

test('logging out ends the session', async (t) => {
  const { desk } = await deskWithLead(t);
  assert.equal((await desk.get('/')).status, 200);
  await desk.post('/logout');
  assert.equal((await desk.get('/')).goesTo, '/login');
});

test('the approved text is sent once, exactly as the employee left it', async (t) => {
  const { desk, id } = await deskWithLead(t);
  assert.deepEqual(desk.delivery.sent, []);
  const { goesTo } = await desk.post(`/leads/${id}/approve`, { reply: REPLY });
  assert.match(goesTo, /done=sent/);
  assert.deepEqual(desk.delivery.sent, [{ phone: '+966500000001', text: REPLY }]);
  assert.equal(desk.store.get(id).status, 'sent');
  for (const action of ['approve', 'reject']) {
    assert.match((await desk.post(`/leads/${id}/${action}`, { reply: REPLY })).goesTo, /done=taken/);
  }
  assert.equal(desk.store.get(id).status, 'sent');
  assert.equal(desk.delivery.sent.length, 1);
});

test('two people approving at the same moment send one reply', async (t) => {
  const { desk, id } = await deskWithLead(t);
  const answers = await Promise.all([1, 2, 3].map(() => desk.post(`/leads/${id}/approve`, { reply: REPLY })));
  assert.deepEqual(answers.map(({ goesTo }) => goesTo.split('done=')[1]).sort(), ['sent', 'taken', 'taken']);
  assert.equal(desk.delivery.sent.length, 1);
});

test('a reply that could not be sent is kept and can be tried again', async (t) => {
  const delivery = recordingDelivery({ ok: false, error: 'HTTP 500' });
  const { desk, id } = await deskWithLead(t, { delivery });
  assert.match((await desk.post(`/leads/${id}/approve`, { reply: REPLY })).goesTo, /done=send_failed/);
  assert.equal(desk.store.get(id).status, 'send_failed');
  assert.ok((await desk.get(`/leads/${id}`)).html.includes(REPLY));
  await desk.post(`/leads/${id}/approve`, { reply: REPLY });
  assert.equal(delivery.sent.length, 2);
});

test('when sending is off, the reply is saved and the page says so', async (t) => {
  const { desk, id } = await deskWithLead(t, { delivery: { active: false, send: () => assert.fail('nothing should be sent') } });
  const { goesTo } = await desk.post(`/leads/${id}/approve`, { reply: REPLY });
  assert.equal(desk.store.get(id).status, 'approved');
  assert.match((await desk.get(goesTo)).html, /لم يُرسل إلى أحد/);
});

test('an unfinished reply, or a lead without a phone, is stopped', async (t) => {
  const { desk, id } = await deskWithLead(t);
  for (const reply of ['', 'مرحبًا {{name}}']) {
    assert.equal((await desk.post(`/leads/${id}/approve`, { reply })).status, 422);
  }
  const other = await desk.send({ ...ENQUIRY, externalId: 'form-2', phone: 'لا يوجد' });
  const { status, html } = await desk.post(`/leads/${other.body.id}/approve`, { reply: REPLY });
  assert.equal(status, 422);
  assert.ok(html.includes(REPLY), 'the text the employee wrote is still there');
  assert.deepEqual(desk.delivery.sent, []);
});

test('a rejected lead never gets a reply', async (t) => {
  const { desk, id } = await deskWithLead(t);
  await desk.post(`/leads/${id}/reject`, { reason: 'خارج نطاق عملنا' });
  assert.match((await desk.post(`/leads/${id}/approve`, { reply: REPLY })).goesTo, /done=taken/);
  assert.deepEqual(desk.delivery.sent, []);
  assert.equal(desk.store.events(id).at(-1).detail, 'خارج نطاق عملنا');
});

test('an old enquiry stays on the list until someone deals with it', async (t) => {
  const { desk, id } = await deskWithLead(t);
  for (let index = 0; index < 250; index += 1) {
    const newer = desk.store.add({ ...ENQUIRY, externalId: `newer-${index}` });
    desk.store.update(newer.id, { status: 'waiting' });
  }
  const { html } = await desk.get('/');
  assert.ok(html.includes(`href="/leads/${id}"`));
  assert.match(html, /بانتظارك <span>251<\/span>/);
});

test('a form on another website cannot approve anything', async (t) => {
  const { desk, id } = await deskWithLead(t);
  const { status } = await desk.post(`/leads/${id}/approve`, { reply: REPLY }, { 'Sec-Fetch-Site': 'cross-site' });
  assert.equal(status, 403);
  assert.deepEqual(desk.delivery.sent, []);
});

test('code inside a customer message is shown as text', async (t) => {
  const { desk, id } = await deskWithLead(t, {}, { ...ENQUIRY, name: '<b>x</b>', message: 'تشطيب <script>alert(1)</script>' });
  for (const path of ['/', `/leads/${id}`]) {
    const { html } = await desk.get(path);
    assert.ok(!html.includes('<script>') && !html.includes('<b>x</b>'), path);
    assert.ok(html.includes('&lt;script&gt;'), path);
  }
});

test('odd input gives a clear answer, not a crash', async (t) => {
  const { desk, id } = await deskWithLead(t);
  assert.equal((await desk.get('/leads/999')).status, 404);
  assert.equal((await desk.get('/leads/abc')).status, 404);
  assert.equal((await desk.get('/nothing')).status, 404);
  assert.equal((await desk.get('/?tab=constructor')).status, 200);
  assert.equal((await desk.get('/report?day=yesterday')).status, 200);
  assert.ok(!(await desk.get(`/leads/${id}?done=constructor`)).html.includes('class="notice"'));
  assert.equal((await desk.post(`/leads/${id}/approve`, [['reply', 'a'], ['reply', 'b']])).status, 422);
});
