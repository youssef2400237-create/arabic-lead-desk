import { fileURLToPath } from 'node:url';
import express from 'express';
import * as labels from './labels.js';
import { apiRoutes } from './routes/api.js';
import { pageRoutes } from './routes/pages.js';

const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

const folder = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));

function viewHelpers({ config, company, delivery, ai }) {
  const time = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-latn', {
    timeZone: config.timeZone, day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
  });
  const number = new Intl.NumberFormat('en');
  return {
    company,
    labels,
    aiMode: ai.mode,
    sendingActive: delivery.active,
    serviceOf: (lead) => labels.serviceLabel(company, lead.service),
    when: (iso) => time.format(new Date(iso)),
    amount: (value) => number.format(value),
  };
}

function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  if (req.path.startsWith('/api/')) {
    return res.status(status).json({ error: status === 500 ? 'Something went wrong.' : error.message });
  }
  return res.status(status).render('message', {
    title: 'حدث خطأ',
    text: 'لم تكتمل العملية. ارجع إلى الطلب وتأكد من حالته قبل المحاولة مرة أخرى.',
  });
}

export function createApp(services) {
  const app = express();
  app.disable('x-powered-by');
  app.set('view engine', 'ejs');
  app.set('views', folder('views'));
  Object.assign(app.locals, viewHelpers(services));

  app.use((req, res, next) => {
    res.set(SECURITY_HEADERS);
    next();
  });
  app.use(express.static(folder('public'), { maxAge: '1h' }));
  app.get('/health', (req, res) => res.json({ ok: true }));
  app.use('/api', apiRoutes(services));
  app.use(pageRoutes(services));
  app.use((req, res) => {
    res.status(404).render('message', { title: 'غير موجود', text: 'هذه الصفحة غير موجودة.' });
  });
  app.use(handleError);
  return app;
}
