export const STATUS = {
  new: 'وصل الآن',
  reading: 'قيد القراءة',
  waiting: 'بانتظار اعتمادك',
  manual: 'يحتاج قرارك',
  sending: 'قيد الإرسال',
  sent: 'أُرسل الرد',
  approved: 'معتمد ولم يُرسل',
  send_failed: 'تعذّر الإرسال',
  rejected: 'مرفوض',
};

export const GRADE = { hot: 'قوي', warm: 'متوسط', cold: 'ضعيف' };
export const KIND = { enquiry: 'طلب خدمة', complaint: 'شكوى', other: 'رسالة أخرى' };
export const TIMELINE = {
  within_month: 'خلال شهر', within_3_months: 'خلال ثلاثة أشهر', later: 'لاحقًا', unknown: null,
};

export const EVENT = {
  received: 'وصل الطلب',
  read: 'قُرئ الطلب',
  drafted: 'كُتبت مسودة الرد',
  needs_person: 'أُحيل إلى موظف',
  redrafted: 'أُعيدت صياغة الرد',
  retried: 'أُعيدت قراءة الطلب',
  approved: 'اعتُمد الرد',
  sent: 'أُرسل الرد',
  send_failed: 'تعذّر الإرسال',
  rejected: 'رُفض الطلب',
};

export const TABS = {
  todo: { label: 'بانتظارك', statuses: ['waiting', 'manual', 'send_failed'] },
  done: { label: 'تم الرد', statuses: ['sent', 'approved'] },
  rejected: { label: 'مرفوضة', statuses: ['rejected'] },
};

export const NOTICE = {
  sent: 'اعتُمد الرد وأُرسل.',
  approved: 'اعتُمد الرد وحُفظ. لم يُرسل إلى أحد لأن رابط الإرسال غير مضبوط.',
  send_failed: 'اعتُمد الرد لكن الإرسال لم ينجح. الرد محفوظ، ويمكنك المحاولة مرة أخرى.',
  rejected: 'رُفض الطلب، ولن يُرسل أي رد.',
  redrafted: 'أُعيدت صياغة الرد. راجعه قبل الاعتماد.',
  redraft_failed: 'لم تنجح إعادة الصياغة. المسودة السابقة كما هي.',
  retried: 'تُعاد قراءة الطلب الآن. حدّث الصفحة بعد لحظات.',
  taken: 'لم يتغير شيء: هذا الطلب تعامل معه شخص آخر قبلك.',
};

export const serviceLabel = (company, id) => (
  company.services.find((service) => service.id === id)?.label ?? (id === 'other' ? 'عمل لا نقدمه' : null)
);
