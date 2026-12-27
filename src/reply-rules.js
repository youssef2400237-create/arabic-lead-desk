import { toLatinDigits } from './text.js';

const RULES = [
  { pattern: /\d[\d.,]*\s*(?:ألف|الف|مليون)?\s*(?:ريال|ر\.\s?س|SAR)/i, text: 'الرد فيه سعر.' },
  { pattern: /\d\s*[%٪]|خصم|تخفيض/, text: 'الرد فيه خصم أو نسبة.' },
  { pattern: /مجان|دون مقابل/, text: 'الرد يعد بشيء مجاني.' },
  { pattern: /خلال\s+(?:\d+\s*)?(?:يوم|أيام|أسبوع|أسابيع|شهر|أشهر|شهور)/, text: 'الرد يعد بمدة محددة.' },
  { pattern: /نضمن|ضمان/, text: 'الرد يعد بضمان.' },
  { pattern: /https?:\/\/|www\./i, text: 'الرد فيه رابط.' },
];

export function replyWarnings(reply) {
  const text = toLatinDigits(reply);
  const warnings = RULES.filter((rule) => rule.pattern.test(text)).map((rule) => rule.text);
  if (text.trim().length < 40) warnings.push('الرد قصير جدًا.');
  if (text.length > 900) warnings.push('الرد أطول من اللازم.');
  return warnings;
}

export function replyBlockers(reply, lead) {
  const blockers = [];
  if (!reply.trim()) blockers.push('اكتب نص الرد أولًا.');
  if (/\{\{|\}\}|\[هاتف\]|\[بريد\]/.test(reply)) blockers.push('في الرد مكان فارغ لم يُملأ.');
  if (reply.length > 2000) blockers.push('الرد أطول من 2000 حرف.');
  if (!lead.phone) blockers.push('لا يوجد رقم هاتف صالح لهذا العميل.');
  return blockers;
}
