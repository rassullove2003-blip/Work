import type { ApplicationStatus, VisaStatus } from './types';

export type StatusTone = 'info' | 'warning' | 'danger' | 'success' | 'muted';

/**
 * 14 статусов заявки (ТЗ UNIGO, раздел 7) в порядке прохождения.
 * Статус ставит студент или куратор по факту — приложение само ничего не отправляет в вуз.
 */
export const APPLICATION_STATUSES: { id: ApplicationStatus; ru: string; en: string; tone: StatusTone }[] = [
  { id: 'saved', ru: 'Сохранено', en: 'Saved', tone: 'muted' },
  { id: 'not_started', ru: 'Не начато', en: 'Not started', tone: 'muted' },
  { id: 'preparing_documents', ru: 'Готовлю документы', en: 'Preparing documents', tone: 'info' },
  { id: 'documents_ready', ru: 'Документы готовы', en: 'Documents ready', tone: 'info' },
  { id: 'fee_pending', ru: 'Нужно оплатить сбор вуза', en: 'Application fee pending', tone: 'warning' },
  { id: 'fee_paid', ru: 'Сбор вуза оплачен', en: 'Application fee paid', tone: 'info' },
  { id: 'ready_to_submit', ru: 'Готово к подаче', en: 'Ready to submit', tone: 'info' },
  { id: 'submitted', ru: 'Заявка подана', en: 'Submitted', tone: 'info' },
  { id: 'under_review', ru: 'На рассмотрении', en: 'Under review', tone: 'info' },
  { id: 'interview_required', ru: 'Нужно собеседование', en: 'Interview required', tone: 'warning' },
  { id: 'conditionally_accepted', ru: 'Принят(а) условно', en: 'Conditionally accepted', tone: 'success' },
  { id: 'accepted', ru: 'Принят(а)', en: 'Accepted', tone: 'success' },
  { id: 'rejected', ru: 'Отказ', en: 'Rejected', tone: 'danger' },
  { id: 'enrolled', ru: 'Зачислен(а)', en: 'Enrolled', tone: 'success' },
];

export const APPLICATION_STATUS_LABELS = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s.id, s.ru])) as Record<ApplicationStatus, string>;

export function applicationStatusInfo(status: string) {
  return APPLICATION_STATUSES.find((s) => s.id === status) ?? APPLICATION_STATUSES[0];
}

/** Путь без «Отказа»: по нему считается прогресс. */
const PROGRESS_PATH: ApplicationStatus[] = APPLICATION_STATUSES.map((s) => s.id).filter((s) => s !== 'rejected');

/** Процент пройденного пути: «Сохранено» — 0 %, «Зачислен(а)» — 100 %. Отказ — путь завершён (100 %). */
export function applicationProgress(status: ApplicationStatus): number {
  if (status === 'rejected') return 100;
  const i = PROGRESS_PATH.indexOf(status);
  return i < 0 ? 0 : Math.round((i / (PROGRESS_PATH.length - 1)) * 100);
}

/** Есть итог по заявке (для блока «Результаты поступления»). */
export const RESULT_STATUSES: ApplicationStatus[] = ['conditionally_accepted', 'accepted', 'rejected', 'enrolled'];
/** Заявка закрыта: дальше по ней действий нет. */
export const FINISHED_STATUSES: ApplicationStatus[] = ['rejected', 'enrolled'];

export function isApplicationFinished(status: ApplicationStatus): boolean {
  return FINISHED_STATUSES.includes(status);
}

/** Подсказка «что сделать дальше» по статусу заявки. */
export function nextStepHint(status: ApplicationStatus): string {
  switch (status) {
    case 'saved':
    case 'not_started':
      return 'Проверьте требования программы на официальном сайте вуза и начните собирать документы.';
    case 'preparing_documents':
      return 'Загрузите документы в раздел «Мои документы» — куратор сможет их проверить.';
    case 'documents_ready':
      return 'Узнайте, есть ли у вуза сбор за подачу заявки.';
    case 'fee_pending':
      return 'Оплатите сбор на официальном портале вуза и отметьте оплату.';
    case 'fee_paid':
    case 'ready_to_submit':
      return 'Подайте заявку на официальном портале вуза и сохраните номер подтверждения.';
    case 'submitted':
    case 'under_review':
      return 'Следите за почтой и порталом вуза — ответ придёт туда.';
    case 'interview_required':
      return 'Подготовьтесь к собеседованию; при необходимости обсудите его с куратором.';
    case 'conditionally_accepted':
      return 'Выполните условия зачисления, указанные вузом.';
    case 'accepted':
      return 'Подтвердите место в вузе и начинайте оформлять визу, если она нужна.';
    case 'rejected':
      return 'Посмотрите другие программы или подайте заявку в следующий набор.';
    case 'enrolled':
      return 'Поздравляем! Проверьте дату начала занятий и регистрацию по приезде.';
  }
}

export const VISA_STATUSES: { id: VisaStatus; ru: string; tone: StatusTone }[] = [
  { id: 'not_needed', ru: 'Виза не нужна', tone: 'muted' },
  { id: 'preparing', ru: 'Готовлю документы на визу', tone: 'info' },
  { id: 'appointment', ru: 'Записан(а) в визовый центр', tone: 'info' },
  { id: 'submitted', ru: 'Документы на визу поданы', tone: 'info' },
  { id: 'approved', ru: 'Виза получена', tone: 'success' },
  { id: 'refused', ru: 'Отказ в визе', tone: 'danger' },
];
export const VISA_STATUS_LABELS = Object.fromEntries(VISA_STATUSES.map((s) => [s.id, s.ru])) as Record<VisaStatus, string>;

/** Италия: чек-лист с учётом итальянских процедур. Для других стран итальянские шаги не добавляем. */
const IT_TASKS: string[] = [
  'Проверить требования программы на официальном сайте',
  'Подготовить документы об образовании и их перевод',
  'Подготовить языковой сертификат',
  'Подать заявку в университет',
  'Пройти предзачисление на Universitaly (для граждан не-EU)',
  'Подать заявку на стипендию DSU, если нужна',
  'Записаться на подачу документов на учебную визу',
];

const GENERAL_TASKS: string[] = [
  'Проверить требования программы на официальном сайте вуза',
  'Подготовить документы об образовании и их перевод',
  'Подготовить языковой сертификат',
  'Узнать о сборе за подачу заявки',
  'Подать заявку на официальном портале вуза',
  'Проверить стипендии для этой страны',
  'Узнать, нужна ли виза, и сроки её оформления',
];

/** Общий чек-лист новой заявки по стране вуза. Студент может удалить ненужное. */
export function defaultApplicationTasks(countryCode: string | null | undefined): string[] {
  return (countryCode ?? 'IT') === 'IT' ? IT_TASKS : GENERAL_TASKS;
}

/** @deprecated используйте defaultApplicationTasks(страна) */
export const DEFAULT_APPLICATION_TASKS = IT_TASKS;

/** Учебный год по умолчанию для новой заявки: ближайший набор. */
export function defaultIntakeYear(now = new Date()): string {
  const y = now.getFullYear() + (now.getMonth() >= 8 ? 1 : 0);
  return `${y}/${y + 1}`;
}

/** Ключевые документы для таблицы CRM (ТЗ, раздел 16) → категории загрузок. */
export const CRM_DOCUMENT_COLUMNS: { key: string; ru: string; categories: string[] }[] = [
  { key: 'diploma', ru: 'Аттестат / диплом', categories: ['high_school_diploma', 'bachelor_diploma', 'master_diploma'] },
  { key: 'transcript', ru: 'Транскрипт', categories: ['transcript'] },
  { key: 'language', ru: 'IELTS / язык', categories: ['language_certificate'] },
  { key: 'tests', ru: 'SAT / CEnT-S / TOLC', categories: ['admission_test'] },
  { key: 'motivation', ru: 'Мотивационное письмо', categories: ['motivation_letter'] },
  { key: 'recommendation', ru: 'Рекомендации', categories: ['recommendation'] },
];

const DOC_RANK: Record<string, number> = { approved: 6, not_required: 5, under_review: 4, uploaded: 3, correction_required: 2, expired: 1, missing: 0 };

/** Лучший статус документа среди нескольких категорий; null — не загружен. */
export function crmDocumentStatus(statuses: Record<string, string>, categories: string[]): string | null {
  const found = categories.map((c) => statuses[c]).filter(Boolean);
  if (!found.length) return null;
  return found.sort((a, b) => (DOC_RANK[b] ?? 0) - (DOC_RANK[a] ?? 0))[0];
}
