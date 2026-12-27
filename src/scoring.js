import { samePlace } from './text.js';

export function scoreLead(facts, company) {
  const reasons = [];
  const add = (points, text) => reasons.push({ points, text });

  if (facts.service === 'unknown') add(0, 'لم يحدد الخدمة');
  else if (facts.service === 'other') add(0, 'خدمة لا نقدمها');
  else add(30, 'خدمة نقدمها');

  if (!facts.city) add(0, 'لم يذكر المدينة');
  else if (company.cities.some((city) => samePlace(city, facts.city))) add(20, 'مدينة نعمل فيها');
  else add(0, 'مدينة خارج نطاق عملنا');

  if (!facts.areaSqm) add(0, 'لم يذكر المساحة');
  else if (facts.areaSqm >= 150) add(20, 'مساحة كبيرة');
  else if (facts.areaSqm >= 80) add(12, 'مساحة متوسطة');
  else add(6, 'مساحة صغيرة');

  if (!facts.budgetSar) add(0, 'لم يذكر الميزانية');
  else if (facts.budgetSar >= 50_000) add(15, 'ميزانية واضحة ومناسبة');
  else add(8, 'ميزانية محدودة');

  if (facts.timeline === 'within_month') add(15, 'يريد البدء خلال شهر');
  else if (facts.timeline === 'within_3_months') add(10, 'يريد البدء خلال ثلاثة أشهر');
  else if (facts.timeline === 'later') add(3, 'البدء لاحقًا');
  else add(0, 'لم يحدد موعد البدء');

  const score = reasons.reduce((sum, reason) => sum + reason.points, 0);
  const { hot, warm } = company.grades;
  const grade = score >= hot ? 'hot' : score >= warm ? 'warm' : 'cold';
  return { score, grade, reasons };
}

// Budget is left out on purpose: asking for it in the first reply puts people off
export function missingFacts(facts, company) {
  const service = company.services.find(({ id }) => id === facts.service);
  const missing = [];
  if (facts.service === 'unknown') missing.push('نوع العمل المطلوب');
  if (!facts.city) missing.push('المدينة والحي');
  if (!facts.areaSqm && service?.askArea !== false) missing.push('المساحة التقريبية');
  if (facts.timeline === 'unknown') missing.push('الموعد المناسب للبدء');
  return missing;
}
