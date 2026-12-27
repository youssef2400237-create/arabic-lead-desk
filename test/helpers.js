import { once } from 'node:events';
import { createDemoAi } from '../src/ai/demo.js';
import { createApp } from '../src/app.js';
import { loadCompany } from '../src/config.js';
import { createPipeline } from '../src/pipeline.js';
import { openStore } from '../src/store.js';

export const company = loadCompany();
export const WEBHOOK_KEY = 'webhook-key-for-tests';
export const PASSWORD = 'password-for-tests';

export const ENQUIRY = {
  source: 'الموقع',
  externalId: 'form-1',
  name: 'أبو فهد',
  phone: '0500000001',
  message: 'عندي فيلا في الرياض مساحتها ٣٢٠ متر وتحتاج تشطيب كامل خلال شهر.',
};

export function recordingAi(changes = {}) {
  const demo = createDemoAi({ company });
  const calls = [];
  const step = (name) => async (task) => {
    calls.push({ name, task });
    return (changes[name] ?? demo[name])(task);
  };
  return { mode: 'demo', calls, read: step('read'), write: step('write'), review: step('review') };
}

export function recordingDelivery(answer = { ok: true }) {
  const sent = [];
  return { active: true, sent, send: async (lead, text) => { sent.push({ phone: lead.phone, text }); return answer; } };
}

export async function startDesk(t, { ai = recordingAi(), delivery = recordingDelivery(), now } = {}) {
  const store = openStore({ path: ':memory:', timeZone: 'Asia/Riyadh', now });
  const pipeline = createPipeline({ store, ai, company, report: () => {} });
  const config = {
    webhookKey: WEBHOOK_KEY, adminPassword: PASSWORD, timeZone: 'Asia/Riyadh', secureCookie: false,
  };
  const server = createApp({ config, company, store, pipeline, delivery, ai }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    server.closeAllConnections();
    await pipeline.idle();
    store.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';

  const desk = {
    ai,
    delivery,
    pipeline,
    store,

    async send(enquiry = ENQUIRY, key = WEBHOOK_KEY) {
      const response = await fetch(`${base}/api/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Webhook-Key': key },
        body: typeof enquiry === 'string' ? enquiry : JSON.stringify(enquiry),
      });
      const body = await response.json();
      await pipeline.idle();
      return { status: response.status, body };
    },

    async get(path) {
      const response = await fetch(base + path, { headers: { cookie }, redirect: 'manual' });
      return { status: response.status, goesTo: response.headers.get('location'), html: await response.text() };
    },
    async post(path, fields = {}, headers = {}) {
      const response = await fetch(base + path, {
        method: 'POST', headers: { cookie, ...headers }, body: new URLSearchParams(fields), redirect: 'manual',
      });
      const given = response.headers.get('set-cookie');
      if (given) cookie = given.split(';')[0];
      return { status: response.status, goesTo: response.headers.get('location'), html: await response.text() };
    },
    login: (password = PASSWORD) => desk.post('/login', { password }),
  };
  return desk;
}
