import express from 'express';
import { createLimiter, createSessions, readCookie, sameSecret } from '../auth.js';
import { canDecide, createDecisions } from '../decisions.js';
import { NOTICE, TABS } from '../labels.js';
import { replyBlockers } from '../reply-rules.js';
import { dailyReport, leadsToCsv } from '../report.js';
import { ALL } from '../store.js';

const COOKIE = 'lead_desk_session';
const SESSION_HOURS = 8;

const field = (req, name) => (typeof req.body?.[name] === 'string' ? req.body[name].trim() : '');
const urgency = (lead) => (lead.kind === 'other' ? -1 : lead.score ?? 101);
const showLogin = (res, status = 200, error = '') => res.status(status).render('login', { title: 'الدخول', error });

export function pageRoutes({ config, company, store, pipeline, delivery }) {
  const router = express.Router();
  const form = express.urlencoded({ extended: false, limit: '20kb' });
  const sessions = createSessions({ hours: SESSION_HOURS });
  const underLimit = createLimiter({ max: 10, minutes: 10 });
  const decisions = createDecisions({ store, delivery });

  router.use((req, res, next) => {
    const from = req.get('Sec-Fetch-Site');
    if (req.method === 'POST' && from && from !== 'same-origin') {
      return res.status(403).render('message', { title: 'طلب مرفوض', text: 'هذا النموذج أُرسل من موقع آخر.' });
    }
    return next();
  });

  router.get('/login', (req, res) => showLogin(res));

  router.post('/login', form, (req, res) => {
    if (!underLimit(req.ip)) return showLogin(res, 429, 'محاولات كثيرة. انتظر عشر دقائق ثم جرّب مرة أخرى.');
    if (!sameSecret(field(req, 'password'), config.adminPassword)) return showLogin(res, 401, 'كلمة المرور غير صحيحة.');
    res.cookie(COOKIE, sessions.open(), {
      httpOnly: true, sameSite: 'strict', secure: config.secureCookie, maxAge: SESSION_HOURS * 3_600_000,
    });
    return res.redirect(303, '/');
  });

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (sessions.isOpen(readCookie(req, COOKIE))) return next();
    return res.redirect(303, '/login');
  });

  router.post('/logout', (req, res) => {
    sessions.close(readCookie(req, COOKIE));
    res.clearCookie(COOKIE);
    res.redirect(303, '/login');
  });

  router.get('/', (req, res) => {
    const asked = req.query.tab ?? '';
    const tab = asked === 'all' || Object.hasOwn(TABS, asked) ? asked : 'todo';
    const counts = store.countByStatus();
    const count = (statuses) => statuses.reduce((sum, status) => sum + (counts[status] ?? 0), 0);
    const leads = store.newest(tab === 'todo' ? ALL : 200, TABS[tab]?.statuses);
    if (tab === 'todo') leads.sort((a, b) => urgency(b) - urgency(a) || a.id - b.id);
    res.render('leads', {
      title: 'الطلبات',
      tab,
      leads,
      any: count(Object.keys(counts)) > 0,
      busy: count(['new', 'reading']),
      counts: Object.fromEntries(Object.entries(TABS).map(([name, { statuses }]) => [name, count(statuses)])),
    });
  });

  router.param('id', (req, res, next, id) => {
    req.lead = /^\d{1,15}$/.test(id) ? store.get(Number(id)) : undefined;
    if (!req.lead) return res.status(404).render('message', { title: 'غير موجود', text: 'لا يوجد طلب بهذا الرقم.' });
    return next();
  });

  const showLead = (req, res, { status = 200, reply, blockers = [] } = {}) => {
    const { lead } = req;
    const done = req.query.done ?? '';
    res.status(status).render('lead', {
      title: lead.name || `طلب ${lead.id}`,
      lead,
      reply: reply ?? (lead.final_reply || lead.draft),
      blockers,
      canDecide: canDecide(lead),
      earlier: store.earlierFrom(lead),
      events: store.events(lead.id),
      notice: Object.hasOwn(NOTICE, done) ? NOTICE[done] : '',
    });
  };
  const backToLead = (req, res, done) => res.redirect(303, `/leads/${req.lead.id}?done=${done}`);

  router.get('/leads/:id', (req, res) => showLead(req, res));

  router.post('/leads/:id/approve', form, async (req, res) => {
    const reply = field(req, 'reply').replace(/\r\n/g, '\n');
    const blockers = replyBlockers(reply, req.lead);
    if (blockers.length) return showLead(req, res, { status: 422, reply, blockers });
    return backToLead(req, res, await decisions.approve(req.lead, reply));
  });

  router.post('/leads/:id/reject', form, (req, res) => {
    backToLead(req, res, decisions.reject(req.lead, field(req, 'reason').slice(0, 300)));
  });

  router.post('/leads/:id/redraft', form, async (req, res) => {
    backToLead(req, res, await pipeline.redraft(req.lead, field(req, 'note').slice(0, 500)));
  });

  router.post('/leads/:id/retry', (req, res) => {
    backToLead(req, res, pipeline.retry(req.lead));
  });

  router.get('/report', (req, res) => {
    const report = dailyReport({ store, company, day: req.query.day });
    res.render('report', { title: 'التقرير اليومي', report, today: store.today() });
  });

  router.get('/leads.csv', (req, res) => {
    res.type('text/csv').attachment(`leads-${store.today()}.csv`).send(leadsToCsv(store.newest(ALL), company));
  });

  return router;
}
