/** Тарифы UNIGO. Цены и лимиты — в таблице plans (их меняет администратор), здесь — состав тарифов из ТЗ. */
export type PlanId = 'free' | 'plus' | 'pro' | 'max';

export const PLAN_ORDER: PlanId[] = ['free', 'plus', 'pro', 'max'];

export const PLAN_RANK: Record<PlanId, number> = { free: 0, plus: 1, pro: 2, max: 3 };

/** Что входит в тариф (сверх предыдущего). */
export const PLAN_FEATURES: Record<PlanId, { title: string; tagline: string; includes?: PlanId; items: string[] }> = {
  free: {
    title: 'UNIGO Free',
    tagline: 'Вся справочная информация',
    items: [
      'Каталог университетов и программ',
      'Общие требования к поступлению',
      'Базовые списки документов',
      'Дедлайны',
      'Стоимость подачи и обучения',
      'Информация о городах',
      'Базовый каталог стипендий',
      'Ссылки на официальные сайты',
      'Форма заявки на консультацию',
    ],
  },
  plus: {
    title: 'UNIGO Plus',
    tagline: 'Личный трекер поступления',
    includes: 'free',
    items: [
      'Сохранение понравившихся университетов',
      'Персональный список заявок и трекер этапов',
      'Персональный календарь и отслеживание прогресса',
      'Автоматические напоминания о дедлайнах',
      'Персональные чек-листы документов',
      'Уточняющие вопросы куратору (лимит в месяц)',
    ],
  },
  pro: {
    title: 'UNIGO Pro',
    tagline: 'Проверка документов куратором',
    includes: 'plus',
    items: [
      'Персональная проверка готовности документов',
      'Проверка соответствия требованиям выбранных вузов',
      'Проверка документов для стипендий',
      'Комментарии и рекомендации куратора',
      'Ежемесячная проверка с письменным отчётом',
      'Контроль готовности к подаче',
    ],
  },
  max: {
    title: 'UNIGO Max',
    tagline: 'Индивидуальное сопровождение от А до Я',
    includes: 'pro',
    items: [
      'Персональная консультация и стратегия поступления',
      'Подбор университетов и программ, анализ академического профиля',
      'Подготовка и проверка документов',
      'Помощь с мотивационными письмами и CV',
      'Сопровождение подачи заявок',
      'Помощь с получением стипендий, контроль дедлайнов',
      'Индивидуальный чат в Telegram, ежемесячные созвоны',
      'Визовое сопровождение и поддержка после приезда',
      'Все функции UNIGO Pro на 12 месяцев',
    ],
  },
};

/** Честная оговорка для Max (из ТЗ). */
export const MAX_DISCLAIMER =
  'UNIGO не гарантирует поступление, получение визы или стипендии. Подача документов от имени студента — только с его разрешения и по правилам университета.';

export const HELP_TYPES = [
  'Выбор страны и вузов',
  'Подготовка документов',
  'Мотивационное письмо и CV',
  'Подача заявок',
  'Стипендии',
  'Вступительные экзамены',
  'Виза',
  'Жильё и переезд',
];

export const ENGLISH_LEVELS = ['A1–A2', 'B1', 'B2', 'C1', 'C2', 'Есть сертификат (IELTS/TOEFL)', 'Не знаю'];

export function formatPrice(cents: number, currency = 'eur'): string {
  const v = cents / 100;
  const n = Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ',');
  const sign = currency.toLowerCase() === 'eur' ? '€' : currency.toUpperCase() + ' ';
  return `${sign}${n.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`;
}

export function planPriceLabel(p: { price_cents: number; currency?: string; billing: string; access_months?: number | null }): string {
  if (p.billing === 'free') return '€0';
  const price = formatPrice(p.price_cents, p.currency);
  if (p.billing === 'monthly') return `${price} / мес.`;
  return p.access_months ? `${price} за ${p.access_months} мес.` : price;
}

export const ENTITLEMENT_SOURCE_LABELS: Record<string, string> = {
  stripe_subscription: 'Подписка',
  stripe_payment: 'Разовая оплата',
  admin: 'Подключён администратором',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: 'Оплачено',
  pending: 'Ожидает',
  failed: 'Не прошла',
  refunded: 'Возврат',
};

/** Отчёт ежемесячной проверки (заполняет куратор). */
export interface MonthlyReport {
  summary?: string;
  ready?: string[];
  issues?: string[];
  recommendations?: string[];
  requirements?: string[];
}

export const REPORT_SECTIONS: { key: keyof Omit<MonthlyReport, 'summary'>; title: string; hint: string }[] = [
  { key: 'ready', title: 'Готово', hint: 'Что в порядке' },
  { key: 'issues', title: 'Нужно исправить', hint: 'Ошибки и недостающие документы' },
  { key: 'requirements', title: 'Соответствие требованиям вузов', hint: 'По выбранным университетам' },
  { key: 'recommendations', title: 'Рекомендации', hint: 'Что сделать дальше' },
];

export const MONTHLY_REVIEW_STATUS_LABELS: Record<string, string> = {
  requested: 'Отправлено куратору',
  in_progress: 'Куратор проверяет',
  done: 'Отчёт готов',
  canceled: 'Отменено',
};

/** Разбивает текст куратора на пункты отчёта (по строкам). */
export function linesToList(text: string): string[] {
  return text
    .split('\n')
    .map((s) => s.replace(/^[\s•\-–*]+/, '').trim())
    .filter(Boolean)
    .slice(0, 50);
}
