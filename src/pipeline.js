import { replyWarnings } from './reply-rules.js';
import { missingFacts, scoreLead } from './scoring.js';
import { hidePersonalData } from './text.js';

const MAX_DRAFTS = 2;
const NO_SCORE = { score: null, grade: null, reasons: [] };

const toColumns = (facts) => ({
  kind: facts.kind,
  service: facts.service,
  city: facts.city,
  district: facts.district,
  area_sqm: facts.areaSqm,
  budget_sar: facts.budgetSar,
  timeline: facts.timeline,
  summary: facts.summary,
});

const toFacts = (lead) => ({
  kind: lead.kind,
  service: lead.service,
  city: lead.city,
  district: lead.district,
  areaSqm: lead.area_sqm,
  budgetSar: lead.budget_sar,
  timeline: lead.timeline,
  summary: lead.summary,
});

export function createPipeline({ store, ai, company, atOnce = 2, report = console.error }) {
  const queue = [];
  let running = 0;
  let idleCallbacks = [];

  function next() {
    while (running < atOnce && queue.length) {
      running += 1;
      handle(queue.shift()).catch(report).finally(() => {
        running -= 1;
        next();
        if (!running) {
          idleCallbacks.forEach((done) => done());
          idleCallbacks = [];
        }
      });
    }
  }

  function enqueue(id) {
    queue.push(id);
    next();
  }

  async function writeReply(facts, name, note = '') {
    const missing = missingFacts(facts, company);
    let reply = '';
    let problems = [];
    for (let draft = 0; draft < MAX_DRAFTS; draft += 1) {
      ({ reply } = await ai.write({ facts, missing, problems, note }));
      const review = await ai.review({ facts, reply });
      problems = [...new Set([...replyWarnings(reply), ...review.problems])];
      if (!problems.length) break;
    }
    return {
      draft: reply.replaceAll('{{name}}', () => name || 'عميلنا الكريم'),
      draft_problems: JSON.stringify(problems),
    };
  }

  async function prepare(lead) {
    const facts = await ai.read({ message: hidePersonalData(lead.message) });
    const isEnquiry = facts.kind === 'enquiry';
    const { score, grade, reasons } = isEnquiry ? scoreLead(facts, company) : NO_SCORE;
    store.update(lead.id, { ...toColumns(facts), score, grade, score_reasons: JSON.stringify(reasons) });
    store.log(lead.id, 'ai', 'read', isEnquiry ? `${score} من 100` : '');

    if (!isEnquiry) {
      store.update(lead.id, { status: 'manual' });
      store.log(lead.id, 'system', 'needs_person', facts.kind === 'complaint' ? 'شكوى من عميل' : 'ليست طلب خدمة');
      return;
    }
    store.update(lead.id, { ...await writeReply(facts, lead.name), status: 'waiting' });
    store.log(lead.id, 'ai', 'drafted');
  }

  async function handle(id) {
    if (!store.update(id, { status: 'reading' }, ['new', 'reading'])) return;
    try {
      await prepare(store.get(id));
    } catch (error) {
      store.update(id, { status: 'manual' });
      store.log(id, 'system', 'needs_person', 'تعذر تجهيز الرد آليًا');
      report(`Lead ${id}: ${error.message}`);
    }
  }

  return {
    enqueue,

    retry(lead) {
      if (lead.kind !== null || !store.update(lead.id, { status: 'new' }, ['manual'])) return 'taken';
      store.log(lead.id, 'person', 'retried');
      enqueue(lead.id);
      return 'retried';
    },

    async redraft(lead, note) {
      if (lead.kind !== 'enquiry' || lead.status !== 'waiting') return 'taken';
      try {
        const fields = await writeReply(toFacts(lead), lead.name, hidePersonalData(note));
        if (!store.update(lead.id, fields, ['waiting'])) return 'taken';
      } catch (error) {
        report(`Lead ${lead.id}: ${error.message}`);
        return 'redraft_failed';
      }
      store.log(lead.id, 'person', 'redrafted', note);
      return 'redrafted';
    },

    resume() {
      for (const lead of store.withStatus(['new', 'reading'])) enqueue(lead.id);
      for (const lead of store.withStatus(['sending'])) {
        store.update(lead.id, { status: 'send_failed' }, ['sending']);
        store.log(lead.id, 'system', 'send_failed', 'توقف البرنامج أثناء الإرسال. تأكد أن الرد لم يصل قبل المحاولة مرة أخرى.');
      }
    },

    idle: () => new Promise((done) => {
      if (running || queue.length) idleCallbacks.push(done);
      else done();
    }),
  };
}
