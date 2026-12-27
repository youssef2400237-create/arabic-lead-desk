import { createHash } from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { createLimiter, sameSecret } from '../auth.js';
import { dailyReport, reportText } from '../report.js';
import { cleanPhone } from '../text.js';

const enquirySchema = z.object({
  source: z.string().trim().min(1).max(40),
  externalId: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().max(120).default(''),
  phone: z.string().trim().max(40).default(''),
  message: z.string().trim().min(3).max(4000),
});

const fingerprint = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

export function apiRoutes({ config, company, store, pipeline }) {
  const router = express.Router();
  const underLimit = createLimiter({ max: 120, minutes: 1 });

  router.use((req, res, next) => {
    if (!underLimit(req.ip)) return res.status(429).json({ error: 'Too many requests, wait a minute.' });
    if (!sameSecret(req.get('X-Webhook-Key') ?? '', config.webhookKey)) {
      return res.status(401).json({ error: 'The X-Webhook-Key header is missing or wrong.' });
    }
    return next();
  });

  // 4,000 Arabic letters escaped as \u codes take 24 KB
  router.post('/enquiries', express.json({ limit: '40kb' }), (req, res) => {
    const input = enquirySchema.safeParse(req.body);
    if (!input.success) {
      const fields = input.error.issues.map(({ path, message }) => `${path.join('.') || 'body'}: ${message}`);
      return res.status(400).json({ error: 'Some fields are not valid.', fields });
    }
    const { source, name, phone, message } = input.data;
    const externalId = input.data.externalId ?? fingerprint(phone, message, store.today());
    const { id, duplicate } = store.add({ source, externalId, name, phone: cleanPhone(phone), message });
    if (!duplicate) pipeline.enqueue(id);
    return res.status(duplicate ? 200 : 202).json({ id, duplicate });
  });

  router.get('/report', (req, res) => {
    const report = dailyReport({ store, company, day: req.query.day });
    res.json({ ...report, text: reportText(report) });
  });

  router.use((req, res) => res.status(404).json({ error: 'There is nothing at this address.' }));

  return router;
}
