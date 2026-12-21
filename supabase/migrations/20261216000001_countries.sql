-- UNIGO, этап 2: несколько стран. Новые таблицы countries и country_sections,
-- привязка вузов, стипендий, правил и визового раздела к стране.
-- Безопасно для данных: всё существующее получает страну «IT» (Италия) значением по умолчанию.

create table public.countries (
  code                text primary key check (code ~ '^[A-Z]{2}$'),
  name_ru             text not null check (char_length(name_ru) between 2 and 80),
  name_en             text not null check (char_length(name_en) between 2 and 80),
  flag                text check (char_length(flag) <= 16),
  sort_order          integer not null default 100,
  -- true — каталог вузов загружен; false — страница страны есть, вузы ещё добавляются.
  catalog_ready       boolean not null default false,
  summary_ru          text check (char_length(summary_ru) <= 1000),
  academic_year       text check (academic_year is null or academic_year ~ '^\d{4}/\d{4}$'),
  source_url          text check (source_url ~ '^https?://'),
  verified_at         timestamptz,
  verification_status public.verification_status not null default 'unverified',
  status              public.publication_status not null default 'draft',
  last_edited_by      uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Разделы страницы страны (ТЗ, п. 3). Каждый раздел — со своим источником и статусом проверки,
-- правила одной страны не переносятся на другие.
create table public.country_sections (
  id                  uuid primary key default gen_random_uuid(),
  country_code        text not null references public.countries (code) on update cascade on delete cascade,
  key                 text not null check (key in (
    'overview', 'universities', 'admission', 'prior_education', 'language', 'exams',
    'tuition', 'living_costs', 'scholarships', 'visa', 'documents', 'calendar', 'sources')),
  title_ru            text not null check (char_length(title_ru) between 2 and 160),
  body_ru             text not null check (char_length(body_ru) between 2 and 8000),
  sort_order          integer not null default 100,
  extra_urls          text[] not null default '{}',
  academic_year       text check (academic_year is null or academic_year ~ '^\d{4}/\d{4}$'),
  source_url          text check (source_url ~ '^https?://'),
  verified_at         timestamptz,
  verification_status public.verification_status not null default 'unverified',
  status              public.publication_status not null default 'draft',
  last_edited_by      uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (country_code, key)
);
create index country_sections_country_idx on public.country_sections (country_code, sort_order);

do $$
declare t text;
begin
  foreach t in array array['countries', 'country_sections'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($f$create policy %1$s_public_read on public.%1$I for select to anon, authenticated using (status = 'published' or public.is_staff())$f$, t);
    execute format($f$create policy %1$s_staff_insert on public.%1$I for insert to authenticated with check (public.is_staff())$f$, t);
    execute format($f$create policy %1$s_staff_update on public.%1$I for update to authenticated using (public.is_staff()) with check (public.is_staff())$f$, t);
    execute format($f$create policy %1$s_admin_delete on public.%1$I for delete to authenticated using (public.is_admin())$f$, t);
    execute format('create trigger %I_touch before insert or update on public.%I for each row execute function public.touch_editable_row()', t, t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t, t);
  end loop;
end $$;

insert into public.countries (code, name_ru, name_en, flag, sort_order, catalog_ready, status) values
  ('IT', 'Италия', 'Italy', '🇮🇹', 10, true, 'published'),
  ('FR', 'Франция', 'France', '🇫🇷', 20, false, 'published'),
  ('DE', 'Германия', 'Germany', '🇩🇪', 30, false, 'published'),
  ('HU', 'Венгрия', 'Hungary', '🇭🇺', 40, false, 'published'),
  ('CZ', 'Чехия', 'Czech Republic', '🇨🇿', 50, false, 'published'),
  ('ES', 'Испания', 'Spain', '🇪🇸', 60, false, 'published'),
  ('PT', 'Португалия', 'Portugal', '🇵🇹', 70, false, 'published'),
  ('LV', 'Латвия', 'Latvia', '🇱🇻', 80, false, 'published'),
  ('LT', 'Литва', 'Lithuania', '🇱🇹', 90, false, 'published');

-- Привязка к стране. Существующие записи — Италия.
alter table public.universities add column if not exists country_code text not null default 'IT'
  references public.countries (code) on update cascade;
alter table public.scholarships add column if not exists country_code text not null default 'IT'
  references public.countries (code) on update cascade;
alter table public.admission_rules add column if not exists country_code text not null default 'IT'
  references public.countries (code) on update cascade;
-- Визовый раздел: страна назначения (виза какой страны).
alter table public.visa_sections add column if not exists country_code text not null default 'IT'
  references public.countries (code) on update cascade;
-- У посольств country_code — страна ПРОЖИВАНИЯ студента (KAZ, UZB…); страна назначения — отдельно.
alter table public.visa_missions add column if not exists destination_code text not null default 'IT'
  references public.countries (code) on update cascade;

create index if not exists universities_country_idx on public.universities (country_code);
create index if not exists scholarships_country_idx on public.scholarships (country_code);
create index if not exists admission_rules_country_idx on public.admission_rules (country_code, sort_order);
create index if not exists visa_sections_country_idx on public.visa_sections (country_code, sort_order);
create index if not exists visa_missions_destination_idx on public.visa_missions (destination_code, sort_order);
