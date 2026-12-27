// Fixed rules in place of the AI, for trying the project and for tests
import { plainArabic, samePlace, toLatinDigits } from '../text.js';

const OTHER_CITIES = ['جدة', 'مكة', 'المدينة المنورة', 'الدمام', 'الخبر', 'الطائف', 'أبها', 'تبوك', 'بريدة', 'حائل'];
const OTHER_WORK = ['مسبح', 'مصعد', 'تكييف', 'ألواح شمسية', 'كاميرات'];

const number = (text) => Number(text.replace(/,/g, ''));

function findBudget(text) {
  const match = text.match(/(\d[\d,.]*)\s*(الف|مليون)?\s*(?:ريال|ر\.\s?س)/) ?? text.match(/ميزاني\S*\s*(?:\S+\s+)?(\d[\d,.]*)\s*(الف|مليون)?/);
  if (!match) return null;
  const unit = { الف: 1000, مليون: 1_000_000 }[match[2]] ?? 1;
  return number(match[1]) * unit;
}

function findTimeline(text) {
  if (/خلال (شهرين|3 (شهور|اشهر)|ثلاثه (شهور|اشهر))|بعد شهر/.test(text)) return 'within_3_months';
  if (/عاجل|باسرع|اسرع وقت|هذا الشهر|هالشهر|خلال (شهر|اسبوع|اسبوعين)|الاسبوع القادم/.test(text)) return 'within_month';
  if (/السنه القادمه|السنه الجايه|لاحقا|مو مستعجل|غير مستعجل/.test(text)) return 'later';
  return 'unknown';
}

export function createDemoAi({ company }) {
  const cities = [...company.cities, ...OTHER_CITIES];

  return {
    mode: 'demo',

    async read({ message }) {
      const text = plainArabic(toLatinDigits(message));
      const has = (word) => text.includes(plainArabic(word));
      const service = company.services.find(({ words }) => words.some(has));
      const area = text.match(/(\d[\d,]*)\s*(?:متر|م2|م²|م(?=[\s،.,]|$))/) ?? text.match(/مساح\S*\s+(?:حوالي\s+)?(\d[\d,]*)/);
      const district = message.match(/حي\s+([^\s،.,]+)/);
      const complaint = /شكوي|اشتكي|عيب|سيء|تاخرتم|تشقق بعد/.test(text);
      const about = service?.label ?? OTHER_WORK.find(has);
      return {
        kind: complaint ? 'complaint' : about ? 'enquiry' : /توظيف|وظيفه|سيره ذاتيه|تسويق|متابعين/.test(text) ? 'other' : 'enquiry',
        service: service?.id ?? (OTHER_WORK.some(has) ? 'other' : 'unknown'),
        city: cities.find((city) => has(city.replace(/^ال/, ''))) ?? null,
        district: district?.[1] ?? null,
        areaSqm: area ? number(area[1]) : null,
        budgetSar: findBudget(text),
        timeline: findTimeline(text),
        summary: about ? `العميل يسأل عن ${about}.` : 'العميل لم يحدد العمل المطلوب.',
      };
    },

    async write({ facts, missing, note }) {
      const service = company.services.find(({ id }) => id === facts.service);
      const covered = !facts.city || company.cities.some((city) => samePlace(city, facts.city));
      const lines = ['مرحبًا {{name}}، شكرًا لتواصلك معنا.'];
      if (!covered) {
        lines.push(`نعتذر منك، لا نعمل حاليًا في ${facts.city}. المدن التي نخدمها هي: ${company.cities.join('، ')}.`);
        lines.push('إذا كان لديك موقع في إحدى هذه المدن فيسعدنا خدمتك.');
      } else if (facts.service === 'other') {
        lines.push(`نعتذر منك، هذا العمل ليس ضمن خدماتنا. نقدم: ${company.services.map(({ label }) => label).join('، ')}.`);
      } else {
        lines.push(service
          ? `وصلنا طلبك بخصوص ${service.label}${facts.city ? ` في ${facts.city}` : ''}.`
          : 'وصلتنا رسالتك ونحب أن نفهم طلبك أكثر.');
        if (missing.length) lines.push(`حتى نخدمك بشكل أدق، نرجو أن ترسل لنا: ${missing.join('، ')}.`);
        lines.push('الخطوة التالية معاينة الموقع، ونرتبها معك في الوقت الذي يناسبك.');
      }
      if (note) lines.push(note);
      lines.push(company.signature);
      return { reply: lines.join('\n') };
    },

    async review({ reply }) {
      return { problems: reply.includes(company.signature) ? [] : ['الرد من دون توقيع الشركة.'] };
    },
  };
}
