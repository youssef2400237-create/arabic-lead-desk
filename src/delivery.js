import { createHmac } from 'node:crypto';

const TRIES = 3;

export const sign = (secret, timestamp, body) => (
  `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`
);

export function createDelivery({
  url, secret, fetchFn = fetch, wait = (ms) => new Promise((done) => { setTimeout(done, ms); }),
}) {
  return {
    active: Boolean(url),

    async send(lead, text) {
      const body = JSON.stringify({
        event: 'reply.approved', leadId: lead.id, source: lead.source, name: lead.name, phone: lead.phone, text,
      });

      let error = '';
      for (let attempt = 1; attempt <= TRIES; attempt += 1) {
        if (attempt > 1) await wait(500 * 4 ** (attempt - 2));
        const timestamp = String(Math.floor(Date.now() / 1000));
        try {
          const response = await fetchFn(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Timestamp': timestamp,
              'X-Signature': sign(secret, timestamp, body),
              'Idempotency-Key': `lead-${lead.id}`,
            },
            body,
            redirect: 'error',
            signal: AbortSignal.timeout(10_000),
          });
          if (response.ok) return { ok: true };
          error = `رفضه الطرف الآخر برمز ${response.status}`;
          const worthRepeating = response.status >= 500 || response.status === 429;
          if (!worthRepeating) break;
        } catch (failure) {
          error = failure.name === 'TimeoutError' ? 'لم يرد الطرف الآخر في الوقت المحدد' : 'تعذر الاتصال بالطرف الآخر';
        }
      }
      return { ok: false, error };
    },
  };
}
