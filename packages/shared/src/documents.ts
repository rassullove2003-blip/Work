/** Документы студента: категории и статусы проверки (значения совпадают с базой). */

export type DocumentCategory =
  | 'passport' | 'high_school_diploma' | 'bachelor_diploma' | 'master_diploma' | 'transcript' | 'language_certificate'
  | 'admission_test' | 'motivation_letter' | 'recommendation' | 'cv' | 'portfolio' | 'apostille' | 'certified_translation'
  | 'cimea_dov' | 'financial' | 'scholarship' | 'visa' | 'other';

export const DOCUMENT_CATEGORIES: { id: DocumentCategory; ru: string; hint?: string }[] = [
  { id: 'passport', ru: 'Паспорт' },
  { id: 'high_school_diploma', ru: 'Аттестат' },
  { id: 'bachelor_diploma', ru: 'Диплом бакалавра' },
  { id: 'master_diploma', ru: 'Диплом магистра' },
  { id: 'transcript', ru: 'Выписка оценок (транскрипт)' },
  { id: 'language_certificate', ru: 'Языковой сертификат', hint: 'IELTS, TOEFL и другие' },
  { id: 'admission_test', ru: 'Результаты вступительных тестов', hint: 'SAT, TOLC, CEnT-S, GRE, GMAT' },
  { id: 'motivation_letter', ru: 'Мотивационное письмо' },
  { id: 'recommendation', ru: 'Рекомендательное письмо' },
  { id: 'cv', ru: 'Резюме (CV)' },
  { id: 'portfolio', ru: 'Портфолио' },
  { id: 'apostille', ru: 'Апостиль' },
  { id: 'certified_translation', ru: 'Заверенный перевод' },
  { id: 'cimea_dov', ru: 'CIMEA / Dichiarazione di valore', hint: 'для Италии' },
  { id: 'financial', ru: 'Финансовые документы' },
  { id: 'scholarship', ru: 'Документы для стипендии' },
  { id: 'visa', ru: 'Документы для визы' },
  { id: 'other', ru: 'Другое' },
];

export const DOCUMENT_CATEGORY_LABELS = Object.fromEntries(DOCUMENT_CATEGORIES.map((c) => [c.id, c.ru])) as Record<DocumentCategory, string>;

export type DocumentStatus = 'missing' | 'uploaded' | 'under_review' | 'correction_required' | 'approved' | 'expired' | 'not_required';

export const DOCUMENT_STATUSES: { id: DocumentStatus; ru: string; tone: 'info' | 'warning' | 'danger' | 'success' | 'muted' }[] = [
  { id: 'missing', ru: 'Нет документа', tone: 'warning' },
  { id: 'uploaded', ru: 'Загружен', tone: 'info' },
  { id: 'under_review', ru: 'На проверке', tone: 'info' },
  { id: 'correction_required', ru: 'Нужно исправить', tone: 'danger' },
  { id: 'approved', ru: 'Принят', tone: 'success' },
  { id: 'expired', ru: 'Истёк срок', tone: 'danger' },
  { id: 'not_required', ru: 'Не нужен', tone: 'muted' },
];

/** Статусы, которые может поставить куратор (все, кроме «Загружен» — его ставит сама загрузка). */
export const DOCUMENT_REVIEW_STATUSES = DOCUMENT_STATUSES.filter((s) => s.id !== 'uploaded');

export function documentStatusInfo(status: string) {
  return DOCUMENT_STATUSES.find((s) => s.id === status) ?? DOCUMENT_STATUSES[0];
}

/**
 * Итоговый статус с учётом срока действия: если срок прошёл, а документ не «не нужен», — «Истёк срок».
 * Сравнение по дате (YYYY-MM-DD), без часовых поясов.
 */
export function effectiveDocumentStatus(status: DocumentStatus, validUntil: string | null | undefined, today = new Date().toISOString().slice(0, 10)): DocumentStatus {
  if (validUntil && validUntil < today && status !== 'not_required' && status !== 'missing') return 'expired';
  return status;
}

/** Готовность комплекта: принятые / все нужные (без «не нужен»). */
export function documentsReadiness(docs: { status: DocumentStatus; valid_until?: string | null }[]): { ready: number; total: number; percent: number } {
  const needed = docs.filter((d) => d.status !== 'not_required');
  const ready = needed.filter((d) => effectiveDocumentStatus(d.status, d.valid_until) === 'approved').length;
  return { ready, total: needed.length, percent: needed.length ? Math.round((ready / needed.length) * 100) : 0 };
}

/** Допустимые файлы: как в хранилище (до 10 МБ). */
export const DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic'];
export const CHAT_MIME_TYPES = [
  ...DOCUMENT_MIME_TYPES,
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function formatBytes(n: number | null | undefined): string {
  if (!n) return '';
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} КБ`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;
}

/** Безопасное имя файла для пути в хранилище (латиница, цифры, точка, дефис). */
export function safeFileName(name: string): string {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) : '';
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize('NFKD')
    .replace(/[^\w-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'file';
  return ext ? `${base}.${ext}` : base;
}
