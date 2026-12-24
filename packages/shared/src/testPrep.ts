/**
 * Подготовка к экзаменам: IELTS, TOEFL iBT, CEnT-S.
 * Только факты с официальных сайтов организаторов (проверено 23.12.2026).
 */
export type TestType = 'ielts' | 'toefl' | 'cent_s' | 'other';
export type StudyFormat = 'online' | 'offline' | 'any';

export interface TestInfo {
  id: Exclude<TestType, 'other'>;
  name: string;
  organizer: string;
  /** Для чего нужен экзамен. */
  purpose: string;
  facts: string[];
  sources: { title: string; url: string }[];
}

export const TEST_PREP_VERIFIED_AT = '2026-12-23';

export const TESTS: TestInfo[] = [
  {
    id: 'ielts',
    name: 'IELTS Academic',
    organizer: 'IELTS (British Council, IDP, Cambridge)',
    purpose: 'Подтверждение английского для программ на английском языке в большинстве вузов Европы.',
    facts: [
      'Сдаётся в тестовом центре или онлайн; длится 2 часа 45 минут.',
      'Аудирование ~30 минут, чтение 60 минут, письмо 60 минут, разговорная часть 11–14 минут.',
      'Оценка — по шкале от 0 до 9 баллов (band).',
      'Результат вузы обычно принимают 2 года.',
      'После компьютерного теста можно пересдать одну часть (One Skill Retake) в течение 60 дней.',
    ],
    sources: [
      { title: 'IELTS Academic', url: 'https://ielts.org/take-a-test/test-types/ielts-academic-test' },
      { title: 'Как оценивается IELTS', url: 'https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail' },
      { title: 'One Skill Retake', url: 'https://ielts.org/take-a-test/booking-your-test/one-skill-retake' },
    ],
  },
  {
    id: 'toefl',
    name: 'TOEFL iBT',
    organizer: 'ETS',
    purpose: 'Подтверждение английского; принимается многими вузами наравне с IELTS.',
    facts: [
      'Около 2 часов, адаптивный формат; четыре части: чтение, аудирование, говорение, письмо.',
      'Сдаётся в тестовом центре или дома (Home Edition) под наблюдением живого наблюдателя.',
      'С 21 января 2026 года — новая шкала от 1 до 6 по каждой части; общий балл — среднее, округлённое до 0,5.',
      'В переходный период (2 года) в отчёте указывается и сопоставимый балл по старой шкале 0–120.',
      'Запланированных перерывов нет.',
    ],
    sources: [
      { title: 'TOEFL iBT: содержание теста', url: 'https://www.ets.org/toefl/test-takers/ibt/about/content.html' },
      { title: 'Изменения с января 2026', url: 'https://www.eu.ets.org/toefl/test-takers/ibt/upcoming-updates-jan-2026.html' },
    ],
  },
  {
    id: 'cent_s',
    name: 'CEnT-S',
    organizer: 'CISIA (Италия)',
    purpose: 'Вступительный тест для англоязычных программ итальянских вузов, где он указан в правилах приёма (заменил английские TOLC-I, TOLC-E, TOLC-F).',
    facts: [
      'С ноября 2026 года: 6 разделов, 65 вопросов, 140 минут.',
      'Чтение и понимание текста — 10 вопросов / 30 мин; математика — 15 / 30; рассуждения на текстах и данных — 15 / 30; биология — 10 / 20; химия — 10 / 20; физика — 5 / 10.',
      'В каждом вопросе 5 вариантов, верный один. +1 за верный ответ, 0 за пропуск, −0,25 за ошибку; затем балл нормируется.',
      'Формат: в вузе (CEnT@UNI) или дома (CEnT@HOME). Сдать можно один раз за макропериод.',
      'Макропериоды 2026/27: ноябрь–январь, февраль–март, апрель–май, июнь–июль, август–сентябрь.',
      'Проходной балл устанавливает каждый вуз. Стоимость в 2025/26 — 55 €; новую цену CISIA пока не объявил.',
    ],
    sources: [
      { title: 'Правила CEnT', url: 'https://www.cisiaonline.it/en/cent/all-about-CEnT/CEnT-rules' },
    ],
  },
];

export const TEST_TYPE_LABELS: Record<TestType, string> = {
  ielts: 'IELTS',
  toefl: 'TOEFL iBT',
  cent_s: 'CEnT-S',
  other: 'Другой экзамен',
};

export const STUDY_FORMAT_LABELS: Record<StudyFormat, string> = {
  online: 'Онлайн',
  offline: 'Очно',
  any: 'Не важно',
};
