import { GRADE, STATUS, TIMELINE, serviceLabel } from './labels.js';

function countBy(leads, nameOf) {
  const counts = new Map();
  for (const lead of leads) {
    const name = nameOf(lead) ?? 'غير محدد';
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

function median(numbers) {
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function buildReport({ day, leads, company }) {
  const enquiries = leads.filter((lead) => lead.kind === 'enquiry');
  const withStatus = (...statuses) => leads.filter((lead) => statuses.includes(lead.status)).length;
  const minutes = leads.filter((lead) => lead.decided_at)
    .map((lead) => (new Date(lead.decided_at) - new Date(lead.created_at)) / 60_000);
  return {
    day,
    total: leads.length,
    answered: withStatus('sent', 'approved'),
    waiting: withStatus('new', 'reading', 'waiting', 'manual', 'sending', 'send_failed'),
    rejected: withStatus('rejected'),
    strong: enquiries.filter((lead) => lead.grade === 'hot').length,
    minutesToDecision: minutes.length ? Math.round(median(minutes)) : null,
    byService: countBy(enquiries, (lead) => serviceLabel(company, lead.service)),
    byCity: countBy(enquiries, (lead) => lead.city),
    bySource: countBy(leads, (lead) => lead.source),
  };
}

export function dailyReport({ store, company, day }) {
  const chosen = /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? day : store.today();
  return buildReport({ day: chosen, leads: store.onDay(chosen), company });
}

export function reportText(report) {
  if (!report.total) return `تقرير ${report.day}\nلم تصل طلبات في هذا اليوم.`;
  const list = (rows) => rows.map(({ name, count }) => `${name} ${count}`).join('، ');
  return [
    `تقرير ${report.day}`,
    `وصل ${report.total}، منها ${report.strong} قوية.`,
    `تم الرد على ${report.answered}، وينتظر ${report.waiting}، ورُفض ${report.rejected}.`,
    report.minutesToDecision === null ? '' : `نصف القرارات اتُّخذ خلال ${report.minutesToDecision} دقيقة أو أقل.`,
    report.byService.length ? `الخدمات: ${list(report.byService)}.` : '',
    report.byCity.length ? `المدن: ${list(report.byCity)}.` : '',
    `المصادر: ${list(report.bySource)}.`,
  ].filter(Boolean).join('\n');
}

// Excel runs a cell as a formula when it starts with one of these characters
function cell(value) {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function leadsToCsv(leads, company) {
  const head = ['الرقم', 'اليوم', 'المصدر', 'الاسم', 'الهاتف', 'الخدمة', 'المدينة', 'الحي', 'المساحة', 'الميزانية', 'البدء', 'القوة', 'التقييم', 'الحالة'];
  const rows = leads.map((lead) => [
    lead.id, lead.day, lead.source, lead.name, lead.phone, serviceLabel(company, lead.service), lead.city, lead.district,
    lead.area_sqm, lead.budget_sar, TIMELINE[lead.timeline], lead.score, GRADE[lead.grade], STATUS[lead.status],
  ]);
  return `\uFEFF${[head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}
