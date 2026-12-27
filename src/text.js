const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toLatinDigits(text) {
  return text.replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
}

export function plainArabic(text) {
  return text
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

export function samePlace(a, b) {
  const key = (name) => plainArabic(name).trim().replace(/^ال/, '');
  return key(a) === key(b);
}

export function cleanPhone(raw) {
  let phone = toLatinDigits(raw).replace(/[^\d+]/g, '');
  if (phone.startsWith('00')) phone = `+${phone.slice(2)}`;
  if (/^05\d{8}$/.test(phone)) phone = `+966${phone.slice(1)}`;
  if (/^9665\d{8}$/.test(phone)) phone = `+${phone}`;
  return /^\+?\d{8,15}$/.test(phone) ? phone : '';
}

export function hidePersonalData(message) {
  return toLatinDigits(message)
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[بريد]')
    .replace(/(?:\+|00)?\d(?:[\s().-]?\d){8,14}/g, '[هاتف]');
}
