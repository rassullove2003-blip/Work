import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentStatusInfo, documentsReadiness, effectiveDocumentStatus, formatBytes, safeFileName } from '../src/documents';
import { applicationProgress, applicationStatusInfo, APPLICATION_STATUSES, defaultApplicationTasks, isApplicationFinished } from '../src/applications';
import { emptyProfile, profileCompletion } from '../src/profile';

test('safeFileName: кириллица и пробелы не ломают путь', () => {
  assert.equal(safeFileName('Паспорт скан.PDF'), 'file.pdf');
  assert.equal(safeFileName('My passport (1).jpg'), 'My-passport-1.jpg');
  assert.equal(safeFileName('noext'), 'noext');
});

test('formatBytes', () => {
  assert.equal(formatBytes(500), '500 Б');
  assert.equal(formatBytes(2048), '2 КБ');
  assert.equal(formatBytes(3.5 * 1024 * 1024), '3,5 МБ');
});

test('documentStatusInfo', () => {
  assert.equal(documentStatusInfo('approved').ru, 'Принят');
  assert.equal(documentStatusInfo('correction_required').tone, 'danger');
});

test('срок действия документа', () => {
  assert.equal(effectiveDocumentStatus('approved', '2026-01-01', '2026-12-22'), 'expired');
  assert.equal(effectiveDocumentStatus('approved', '2027-01-01', '2026-12-22'), 'approved');
  assert.equal(effectiveDocumentStatus('not_required', '2020-01-01', '2026-12-22'), 'not_required');
  const r = documentsReadiness([{ status: 'approved' }, { status: 'uploaded' }, { status: 'not_required' }, { status: 'approved', valid_until: '2000-01-01' }]);
  assert.deepEqual(r, { ready: 1, total: 3, percent: 33 });
});

test('14 статусов заявки и прогресс', () => {
  assert.equal(APPLICATION_STATUSES.length, 14);
  assert.equal(applicationProgress('saved'), 0);
  assert.equal(applicationProgress('enrolled'), 100);
  assert.equal(applicationProgress('rejected'), 100);
  assert.ok(applicationProgress('submitted') > applicationProgress('documents_ready'));
  assert.ok(isApplicationFinished('rejected') && !isApplicationFinished('accepted'));
  assert.equal(applicationStatusInfo('нет такого').id, 'saved');
});

test('чек-лист заявки зависит от страны', () => {
  assert.ok(defaultApplicationTasks('IT').some((t) => t.includes('Universitaly')));
  assert.ok(!defaultApplicationTasks('HU').some((t) => t.includes('Universitaly') || t.includes('DSU')));
});

test('процент заполнения профиля', () => {
  const p = emptyProfile('u');
  assert.equal(profileCompletion(p).percent, 0);
  const full = { ...p, full_name: 'А', date_of_birth: '2007-01-01', citizenship: 'KZ', country: 'KZ', phone: '+7',
    education_level: 'school', school: 'Школа 1', graduation_year: 2026, gpa: '5', tests: [{ type: 'IELTS' }],
    achievements: [{ kind: 'award' as const, title: 'X' }], preferred_countries: ['IT'], preferred_levels: ['bachelor'],
    interested_fields: ['economics'], budget_eur: 0, needs_scholarship: false, target_academic_year: '2027/2028' };
  const c = profileCompletion(full);
  assert.equal(c.percent, 100);
  assert.equal(c.missing.length, 0);
  assert.ok(profileCompletion({ ...full, needs_scholarship: null }).missing.some((m) => m.includes('стипендия')));
});

import { formatDateRu, parseDateInput } from '../src/format';
test('ввод даты', () => {
  assert.equal(parseDateInput('31.03.2027'), '2027-03-31');
  assert.equal(parseDateInput('2027-3-5'), '2027-03-05');
  assert.equal(parseDateInput(''), null);
  assert.equal(parseDateInput('31.02.2027'), undefined);
  assert.equal(parseDateInput('завтра'), undefined);
  assert.equal(formatDateRu('2027-03-31'), '31.03.2027');
});

import { formatPrice, linesToList, planPriceLabel } from '../src/billing';
test('цены и отчёт', () => {
  assert.equal(formatPrice(500), '€5');
  assert.equal(formatPrice(150000), '€1 500');
  assert.equal(planPriceLabel({ price_cents: 1000, billing: 'monthly' }), '€10 / мес.');
  assert.equal(planPriceLabel({ price_cents: 150000, billing: 'one_time', access_months: 12 }), '€1 500 за 12 мес.');
  assert.deepEqual(linesToList('- паспорт\n\n• аттестат '), ['паспорт', 'аттестат']);
});
