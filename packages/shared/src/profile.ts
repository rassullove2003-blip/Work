/** Единый профиль студента (ТЗ UNIGO, раздел 8): данные переиспользуются во всех заявках. */

export interface ProfileTest {
  type: string; // IELTS, TOEFL, SAT, CEnT-S, TOLC, GRE, GMAT, другое
  score?: string;
  date?: string; // YYYY-MM-DD
}

export interface ProfileAchievement {
  kind: AchievementKind;
  title: string;
  year?: string;
}

export type AchievementKind = 'olympiad' | 'award' | 'research' | 'volunteering' | 'internship' | 'work' | 'extracurricular';

export const ACHIEVEMENT_KINDS: { id: AchievementKind; ru: string }[] = [
  { id: 'olympiad', ru: 'Олимпиада' },
  { id: 'award', ru: 'Награда' },
  { id: 'research', ru: 'Научный проект' },
  { id: 'volunteering', ru: 'Волонтёрство' },
  { id: 'internship', ru: 'Стажировка' },
  { id: 'work', ru: 'Опыт работы' },
  { id: 'extracurricular', ru: 'Внеклассная деятельность' },
];

export const TEST_TYPES = ['IELTS', 'TOEFL', 'SAT', 'CEnT-S', 'TOLC', 'GRE', 'GMAT', 'Другой сертификат'] as const;

export type MentorMode = 'self' | 'curator' | 'undecided';

export interface StudentProfile {
  user_id: string;
  full_name: string | null;
  date_of_birth: string | null;
  citizenship: string | null;
  country: string | null; // страна проживания
  phone: string | null;
  messenger: string | null;
  school: string | null;
  college: string | null;
  previous_university: string | null;
  graduation_year: number | null;
  gpa: string | null;
  qualification: string | null;
  education_level: string | null;
  tests: ProfileTest[];
  achievements: ProfileAchievement[];
  preferred_countries: string[];
  preferred_levels: string[];
  interested_fields: string[];
  budget_eur: number | null;
  teaching_language: string | null;
  needs_scholarship: boolean | null;
  target_academic_year: string | null;
  mentor_mode: MentorMode | null;
  onboarding_done_at: string | null;
}

type Check = { label: string; done: (p: StudentProfile) => boolean };
const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && String(v).trim() !== '');

/** Разделы профиля и что в каждом считается заполненным. */
export const PROFILE_SECTIONS: { id: string; ru: string; checks: Check[] }[] = [
  {
    id: 'personal',
    ru: 'Личные данные',
    checks: [
      { label: 'ФИО', done: (p) => filled(p.full_name) },
      { label: 'Дата рождения', done: (p) => filled(p.date_of_birth) },
      { label: 'Гражданство', done: (p) => filled(p.citizenship) },
      { label: 'Страна проживания', done: (p) => filled(p.country) },
      { label: 'Телефон или мессенджер', done: (p) => filled(p.phone) || filled(p.messenger) },
    ],
  },
  {
    id: 'education',
    ru: 'Образование',
    checks: [
      { label: 'Уровень образования', done: (p) => filled(p.education_level) },
      { label: 'Школа, колледж или вуз', done: (p) => filled(p.school) || filled(p.college) || filled(p.previous_university) },
      { label: 'Год окончания', done: (p) => filled(p.graduation_year) },
      { label: 'Средний балл (GPA)', done: (p) => filled(p.gpa) },
    ],
  },
  {
    id: 'tests',
    ru: 'Языки и тесты',
    checks: [{ label: 'Хотя бы один сертификат или тест', done: (p) => filled(p.tests) }],
  },
  {
    id: 'achievements',
    ru: 'Достижения',
    checks: [{ label: 'Хотя бы одно достижение или опыт', done: (p) => filled(p.achievements) }],
  },
  {
    id: 'preferences',
    ru: 'Предпочтения',
    checks: [
      { label: 'Страны', done: (p) => filled(p.preferred_countries) },
      { label: 'Уровень обучения', done: (p) => filled(p.preferred_levels) },
      { label: 'Специальности', done: (p) => filled(p.interested_fields) },
      { label: 'Бюджет', done: (p) => filled(p.budget_eur) },
      { label: 'Нужна ли стипендия', done: (p) => p.needs_scholarship !== null && p.needs_scholarship !== undefined },
      { label: 'Год поступления', done: (p) => filled(p.target_academic_year) },
    ],
  },
];

/** Процент заполнения профиля и список незаполненного. */
export function profileCompletion(p: StudentProfile): { percent: number; missing: string[]; bySection: Record<string, number> } {
  let done = 0;
  let total = 0;
  const missing: string[] = [];
  const bySection: Record<string, number> = {};
  for (const s of PROFILE_SECTIONS) {
    const ok = s.checks.filter((c) => c.done(p)).length;
    bySection[s.id] = Math.round((ok / s.checks.length) * 100);
    done += ok;
    total += s.checks.length;
    for (const c of s.checks) if (!c.done(p)) missing.push(`${s.ru}: ${c.label}`);
  }
  return { percent: Math.round((done / total) * 100), missing, bySection };
}

/** Пустой профиль (для новых пользователей и тестов). */
export function emptyProfile(userId: string): StudentProfile {
  return {
    user_id: userId, full_name: null, date_of_birth: null, citizenship: null, country: null, phone: null, messenger: null,
    school: null, college: null, previous_university: null, graduation_year: null, gpa: null, qualification: null,
    education_level: null, tests: [], achievements: [], preferred_countries: [], preferred_levels: [], interested_fields: [],
    budget_eur: null, teaching_language: null, needs_scholarship: null, target_academic_year: null, mentor_mode: null,
    onboarding_done_at: null,
  };
}
