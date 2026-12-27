import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createDelivery } from '../src/delivery.js';

const SECRET = 'secret-for-the-tests';
const LEAD = { id: 7, source: 'الموقع', name: 'نورة', phone: '+966500000002' };

async function receiver(t, codes) {
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    requests.push({ headers: req.headers, body });
    res.writeHead(codes[requests.length - 1] ?? 200).end();
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  const url = `http://127.0.0.1:${server.address().port}/reply`;
  return { requests, delivery: createDelivery({ url, secret: SECRET, wait: async () => {} }) };
}

test('the receiver can check the signature with the shared secret', async (t) => {
  const { requests, delivery } = await receiver(t, [200]);
  assert.deepEqual(await delivery.send(LEAD, 'مرحبًا نورة'), { ok: true });
  const [{ headers, body }] = requests;
  const expected = createHmac('sha256', SECRET).update(`${headers['x-timestamp']}.${body}`).digest('hex');
  assert.equal(headers['x-signature'], `sha256=${expected}`);
  assert.deepEqual(JSON.parse(body), {
    event: 'reply.approved', leadId: 7, source: 'الموقع', name: 'نورة', phone: '+966500000002', text: 'مرحبًا نورة',
  });
});

test('a passing problem is retried with the same key, so the receiver can spot repeats', async (t) => {
  const { requests, delivery } = await receiver(t, [500, 429, 200]);
  assert.equal((await delivery.send(LEAD, 'مرحبًا')).ok, true);
  assert.deepEqual(requests.map(({ headers }) => headers['idempotency-key']), ['lead-7', 'lead-7', 'lead-7']);
});

test('it gives up after three tries, and at once when the request itself is wrong', async (t) => {
  const busy = await receiver(t, [503, 503, 503, 200]);
  assert.deepEqual(await busy.delivery.send(LEAD, 'مرحبًا'), { ok: false, error: 'رفضه الطرف الآخر برمز 503' });
  assert.equal(busy.requests.length, 3);
  const refused = await receiver(t, [404, 200]);
  assert.deepEqual(await refused.delivery.send(LEAD, 'مرحبًا'), { ok: false, error: 'رفضه الطرف الآخر برمز 404' });
  assert.equal(refused.requests.length, 1);
});

test('when nobody answers, the employee sees why', async (t) => {
  const { delivery } = await receiver(t, []);
  const closed = createDelivery({ url: 'http://127.0.0.1:1/reply', secret: SECRET, wait: async () => {} });
  assert.equal((await closed.send(LEAD, 'مرحبًا')).error, 'تعذر الاتصال بالطرف الآخر');
  assert.equal((await delivery.send(LEAD, 'مرحبًا')).ok, true);
});

test('without an address sending is off', () => {
  assert.equal(createDelivery({ url: '', secret: '' }).active, false);
});
