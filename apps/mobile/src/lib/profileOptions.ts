import type { MentorMode } from '@uniitalia/shared';

/** Уровни из ТЗ UNIGO (4 уровня). */
export const PROFILE_LEVELS: { id: string; ru: string }[] = [
  { id: 'foundation', ru: 'Foundation' },
  { id: 'bachelor', ru: 'Бакалавриат' },
  { id: 'master', ru: 'Магистратура' },
  { id: 'phd', ru: 'PhD' },
];

export const MENTOR_MODES: { id: MentorMode; ru: string }[] = [
  { id: 'self', ru: 'Сам(а)' },
  { id: 'curator', ru: 'С куратором' },
  { id: 'undecided', ru: 'Пока не знаю' },
];
