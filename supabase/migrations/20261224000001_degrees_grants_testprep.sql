-- Правила по степеням, гранты по странам, запись на подготовку к тестам, Польша.

-- 1) Разделы страны «по степени»: бакалавриат, магистратура, аспирантура (PhD).
alter table public.country_sections drop constraint if exists country_sections_key_check;
alter table public.country_sections add constraint country_sections_key_check check (key in (
  'overview', 'universities', 'admission', 'prior_education', 'language', 'exams',
  'tuition', 'living_costs', 'scholarships', 'visa', 'documents', 'calendar', 'sources',
  'degree_bachelor', 'degree_master', 'degree_phd'));

-- 2) Для каких уровней стипендия: пусто — не указано.
alter table public.scholarships add column if not exists levels text[] not null default '{}'
  check (levels <@ array['bachelor', 'master', 'phd', 'short']::text[]);

-- 3) Заявка на подготовку к тесту (IELTS, TOEFL, CEnT-S).
alter table public.consultation_requests drop constraint if exists consultation_requests_kind_check;
alter table public.consultation_requests add constraint consultation_requests_kind_check
  check (kind in ('consultation', 'max', 'test_prep'));
alter table public.consultation_requests drop constraint if exists consultation_requests_preferred_countries_check;
alter table public.consultation_requests add constraint consultation_requests_preferred_countries_check
  check (cardinality(preferred_countries) <= 16);
alter table public.consultation_requests
  add column if not exists test_type text check (test_type in ('ielts', 'toefl', 'cent_s', 'other')),
  add column if not exists target_score text check (char_length(target_score) <= 40),
  add column if not exists exam_date text check (char_length(exam_date) <= 40),
  add column if not exists study_format text check (study_format in ('online', 'offline', 'any'));

-- 4) Польша.
insert into public.countries (code, name_ru, name_en, flag, sort_order, catalog_ready, status)
values ('PL', 'Польша', 'Poland', '🇵🇱', 100, false, 'published')
on conflict (code) do nothing;
