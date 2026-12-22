-- UNIGO, этап 3: личный кабинет поступающего.
-- 1) 14 статусов заявки (как в ТЗ) + отдельный статус визы и номер подтверждения подачи;
-- 2) новые категории и статусы документов, срок действия и история проверок;
-- 3) единый профиль студента (личные данные, образование, тесты, достижения, предпочтения).
-- Существующие данные переносятся автоматически.

-- ─── 1. Заявки ────────────────────────────────────────────────────────────────────
create type public.application_stage as enum (
  'saved', 'not_started', 'preparing_documents', 'documents_ready',
  'fee_pending', 'fee_paid', 'ready_to_submit', 'submitted', 'under_review',
  'interview_required', 'conditionally_accepted', 'accepted', 'rejected', 'enrolled'
);

create or replace function pg_temp.map_stage(s text) returns public.application_stage language sql immutable as $$
  select (case s
    when 'choosing' then 'saved'
    when 'collecting_documents' then 'preparing_documents'
    when 'documents_ready' then 'documents_ready'
    when 'exam_registered' then 'preparing_documents'
    when 'exam_passed' then 'ready_to_submit'
    when 'application_sent' then 'submitted'
    when 'awaiting_decision' then 'under_review'
    when 'admitted' then 'accepted'
    when 'visa_preparation' then 'accepted'
    when 'visa_received' then 'accepted'
    when 'completed' then 'enrolled'
    else 'saved' end)::public.application_stage;
$$;

drop function if exists public.staff_applications(uuid);

alter table public.student_applications alter column status drop default;
alter table public.student_applications alter column status type public.application_stage using pg_temp.map_stage(status::text);
alter table public.student_applications alter column status set default 'saved';
alter table public.application_events alter column status type public.application_stage using pg_temp.map_stage(status::text);
drop type public.application_status;

-- Виза — отдельно от этапа заявки (старые визовые этапы в рабочей базе не использовались).
alter table public.student_applications add column if not exists visa_status text
  check (visa_status in ('not_needed', 'preparing', 'appointment', 'submitted', 'approved', 'refused'));
-- Подтверждение подачи с официального портала (номер заявки и т. п.) — вводит человек, приложение ничего не «отправляет».
alter table public.student_applications add column if not exists submission_ref text check (char_length(submission_ref) <= 200);
alter table public.student_applications add column if not exists portal_url text check (portal_url is null or portal_url ~ '^https?://');

create or replace function public.staff_applications(p_id uuid default null)
returns table (
  id uuid, user_id uuid, email text, full_name text, country text, citizenship text,
  program_slug text, program_title text, university_name text, academic_year text,
  status public.application_stage, curator_comment text, updated_at timestamptz, open_tasks bigint,
  visa_status text, submission_ref text
)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not public.is_staff() then
    raise exception 'forbidden';
  end if;
  return query
    select a.id, a.user_id, u.email::text, p.full_name, p.country, p.citizenship,
           dp.slug, dp.title_original, coalesce(un.name_ru, un.official_name), a.academic_year,
           a.status, a.curator_comment, a.updated_at,
           (select count(*) from public.application_tasks t where t.application_id = a.id and not t.done),
           a.visa_status, a.submission_ref
    from public.student_applications a
    join auth.users u on u.id = a.user_id
    left join public.student_profiles p on p.user_id = a.user_id
    join public.degree_programs dp on dp.id = a.program_id
    join public.universities un on un.id = dp.university_id
    where p_id is null or a.id = p_id
    order by a.updated_at desc
    limit 500;
end;
$$;
revoke all on function public.staff_applications(uuid) from public, anon;
grant execute on function public.staff_applications(uuid) to authenticated;

-- ─── 2. Документы ────────────────────────────────────────────────────────────────
create type public.document_state as enum (
  'missing', 'uploaded', 'under_review', 'correction_required', 'approved', 'expired', 'not_required'
);

alter table public.student_documents drop constraint if exists student_documents_category_check;
update public.student_documents set category = case category
    when 'school_certificate' then 'high_school_diploma'
    when 'diploma' then 'bachelor_diploma'
    when 'ielts' then 'language_certificate'
    when 'italian_certificate' then 'language_certificate'
    when 'cimea' then 'cimea_dov'
    when 'declaration_of_value' then 'cimea_dov'
    when 'universitaly' then 'other'
    else category end;
alter table public.student_documents add constraint student_documents_category_check check (category in (
  'passport', 'high_school_diploma', 'bachelor_diploma', 'master_diploma', 'transcript', 'language_certificate',
  'admission_test', 'motivation_letter', 'recommendation', 'cv', 'portfolio', 'apostille', 'certified_translation',
  'cimea_dov', 'financial', 'scholarship', 'visa', 'other'));

alter table public.student_documents alter column status drop default;
alter table public.student_documents alter column status type public.document_state using (case status::text
    when 'not_uploaded' then 'missing'
    when 'uploaded' then 'uploaded'
    when 'ready' then 'approved'
    else 'correction_required' end)::public.document_state;
alter table public.student_documents alter column status set default 'uploaded';
drop type public.document_status;

-- Срок действия (паспорт, языковой сертификат) — чтобы вовремя увидеть «Истёк срок».
alter table public.student_documents add column if not exists valid_until date;

-- Список документов для сотрудников: + срок действия.
drop function if exists public.staff_documents(uuid);
create function public.staff_documents(p_student uuid default null)
returns table (id uuid, user_id uuid, email text, full_name text, category text, title text, status text, file_name text,
               mime_type text, size_bytes integer, storage_path text, staff_comment text, created_at timestamptz, updated_at timestamptz,
               valid_until date)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_staff() then raise exception 'permission denied'; end if;
  return query
    select d.id, d.user_id, u.email::text, p.full_name, d.category, d.title, d.status::text, d.file_name, d.mime_type,
           d.size_bytes, d.storage_path, d.staff_comment, d.created_at, d.updated_at, d.valid_until
    from public.student_documents d
    join auth.users u on u.id = d.user_id
    left join public.student_profiles p on p.user_id = d.user_id
    where p_student is null or d.user_id = p_student
    order by d.updated_at desc;
end;
$$;
revoke execute on function public.staff_documents(uuid) from public, anon;
grant execute on function public.staff_documents(uuid) to authenticated;

-- Студент: при добавлении — «Загружен» (с файлом) или «Нет документа» (пункт чек-листа без файла);
-- новый файл — снова «Загружен». Статус проверки и комментарий меняет только сотрудник.
create or replace function public.guard_document_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and public.is_staff() and old.user_id is distinct from auth.uid() then
    new.user_id := old.user_id; new.category := old.category; new.title := old.title;
    new.storage_path := old.storage_path; new.file_name := old.file_name; new.mime_type := old.mime_type;
    new.size_bytes := old.size_bytes; new.application_id := old.application_id;
    if new.status is distinct from old.status or new.staff_comment is distinct from old.staff_comment then
      new.reviewed_at := now(); new.reviewed_by := auth.uid();
    end if;
  elsif tg_op = 'INSERT' then
    new.status := case when new.storage_path is null then 'missing' else 'uploaded' end;
    new.staff_comment := null; new.reviewed_at := null; new.reviewed_by := null;
  else
    new.staff_comment := old.staff_comment; new.reviewed_at := old.reviewed_at; new.reviewed_by := old.reviewed_by;
    new.status := case
      when new.storage_path is distinct from old.storage_path and new.storage_path is not null then 'uploaded'
      when new.storage_path is null and old.storage_path is not null then 'missing'
      else old.status end;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.notify_document_review() returns trigger
language plpgsql security definer set search_path = public as $$
declare label text;
begin
  if new.reviewed_at is distinct from old.reviewed_at and new.reviewed_by is not null and new.reviewed_by <> new.user_id then
    label := case new.status::text
      when 'approved' then 'принят' when 'correction_required' then 'нужно исправить'
      when 'under_review' then 'на проверке' when 'expired' then 'истёк срок'
      when 'not_required' then 'не нужен' when 'missing' then 'нужно загрузить'
      else 'загружен' end;
    perform public.notify_user(new.user_id, 'document', 'Документ проверен: ' || label,
                               coalesce(new.title, new.file_name, 'Документ') || coalesce(' — ' || new.staff_comment, ''), '/documents');
  end if;
  return new;
end;
$$;

-- История проверок и замечаний по документу (видна студенту).
create table public.document_reviews (
  id          bigint generated always as identity primary key,
  document_id uuid not null references public.student_documents (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  status      public.document_state not null,
  comment     text check (char_length(comment) <= 2000),
  by_staff    boolean not null default false,
  actor_id    uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index document_reviews_doc_idx on public.document_reviews (document_id, created_at desc);
alter table public.document_reviews enable row level security;
create policy document_reviews_read on public.document_reviews for select to authenticated
  using (user_id = auth.uid() or public.is_staff());

create or replace function public.log_document_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT'
     or new.status is distinct from old.status
     or new.staff_comment is distinct from old.staff_comment
     or new.storage_path is distinct from old.storage_path then
    insert into public.document_reviews (document_id, user_id, status, comment, by_staff, actor_id)
    values (new.id, new.user_id, new.status,
            case when tg_op = 'UPDATE' and new.staff_comment is distinct from old.staff_comment then new.staff_comment end,
            public.is_staff() and auth.uid() is distinct from new.user_id, auth.uid());
  end if;
  return new;
end;
$$;
revoke execute on function public.log_document_review() from public, anon, authenticated;
create trigger student_documents_review_log after insert or update on public.student_documents
  for each row execute function public.log_document_review();

-- ─── 3. Единый профиль ───────────────────────────────────────────────────────────
alter table public.student_profiles
  add column if not exists date_of_birth date check (date_of_birth is null or date_of_birth between '1940-01-01' and '2020-12-31'),
  add column if not exists phone text check (char_length(phone) <= 40),
  add column if not exists messenger text check (char_length(messenger) <= 80),
  add column if not exists school text check (char_length(school) <= 200),
  add column if not exists college text check (char_length(college) <= 200),
  add column if not exists previous_university text check (char_length(previous_university) <= 200),
  add column if not exists graduation_year integer check (graduation_year is null or graduation_year between 1950 and 2100),
  add column if not exists gpa text check (char_length(gpa) <= 40),
  add column if not exists qualification text check (char_length(qualification) <= 200),
  add column if not exists tests jsonb not null default '[]'
    check (jsonb_typeof(tests) = 'array' and jsonb_array_length(tests) <= 30 and pg_column_size(tests) <= 20000),
  add column if not exists achievements jsonb not null default '[]'
    check (jsonb_typeof(achievements) = 'array' and jsonb_array_length(achievements) <= 50 and pg_column_size(achievements) <= 40000),
  add column if not exists preferred_countries text[] not null default '{}' check (cardinality(preferred_countries) <= 9),
  add column if not exists preferred_levels text[] not null default '{}' check (cardinality(preferred_levels) <= 4),
  add column if not exists teaching_language text check (char_length(teaching_language) <= 40),
  add column if not exists needs_scholarship boolean,
  add column if not exists mentor_mode text check (mentor_mode in ('self', 'curator', 'undecided')),
  add column if not exists onboarding_done_at timestamptz;

-- Экспорт моих данных: + история проверок документов.
create or replace function public.export_my_data()
returns jsonb
language sql stable security invoker set search_path = public
as $$
  select jsonb_build_object(
    'profile',            (select to_jsonb(p) from public.student_profiles p where p.user_id = auth.uid()),
    'saved_universities', coalesce((select jsonb_agg(s) from public.saved_universities s where s.user_id = auth.uid()), '[]'),
    'saved_programs',     coalesce((select jsonb_agg(s) from public.saved_programs s where s.user_id = auth.uid()), '[]'),
    'applications',       coalesce((select jsonb_agg(a) from public.student_applications a where a.user_id = auth.uid()), '[]'),
    'documents',          coalesce((select jsonb_agg(d) from public.student_documents d where d.user_id = auth.uid()), '[]'),
    'document_reviews',   coalesce((select jsonb_agg(r order by r.created_at) from public.document_reviews r where r.user_id = auth.uid()), '[]'),
    'chat_messages',      coalesce((select jsonb_agg(m order by m.created_at) from public.chat_messages m where m.student_id = auth.uid()), '[]'),
    'notifications',      coalesce((select jsonb_agg(n) from public.notifications n where n.user_id = auth.uid()), '[]')
  );
$$;
