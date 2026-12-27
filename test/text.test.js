import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanPhone, hidePersonalData, samePlace } from '../src/text.js';

test('Saudi mobile numbers end up in one form, however they were typed', () => {
  for (const typed of ['0500000001', '٠٥٠٠٠٠٠٠٠١', '966500000001', '00966 50 000 0001', '+966-50-000-0001']) {
    assert.equal(cleanPhone(typed), '+966500000001', typed);
  }
});

test('something that is not a phone number becomes empty', () => {
  for (const typed of ['', '123', 'اتصل بي', '1'.repeat(20)]) assert.equal(cleanPhone(typed), '', typed);
});

test('phone numbers and emails are removed from a message, other numbers stay', () => {
  const hidden = hidePersonalData('رقمي ٠٥٠ ٠٠٠ ٠٠٠١ أو +966500000001 وبريدي a.b@example.com، المساحة ٣٢٠ متر والميزانية 180,000 ريال');
  assert.equal(hidden, 'رقمي [هاتف] أو [هاتف] وبريدي [بريد] المساحة 320 متر والميزانية 180,000 ريال');
});

test('city names match with and without the article and with different spellings', () => {
  assert.ok(samePlace('الرياض', 'رياض'));
  assert.ok(samePlace('الدرعية', 'الدرعيه'));
  assert.ok(!samePlace('الرياض', 'جدة'));
});
