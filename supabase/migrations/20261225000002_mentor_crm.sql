-- Этап 5 — Mentor & CRM: роли, CRM студентов, назначение кураторов, категории и статусы обращений в чате.

-- ─── 1. Роли ──────────────────────────────────────────────────────────────────────
-- Проверка по тексту роли: так функции не зависят от порядка значений перечисления.
create or replace function private.has_role(roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users a where a.user_id = auth.uid() and a.role::text = any (roles));
$$;
revoke all on function private.has_role(text[]) from public;
grant execute on function private.has_role(text[]) to anon, authenticated;

create or replace function public.is_super_admin() returns boolean
language sql stable set search_path = public as $$ select private.has_role(array['super_admin']); $$;

create or replace function public.is_admin() returns boolean
language sql stable set search_path = public as $$ select private.has_role(array['super_admin', 'admin']); $$;

-- Сотрудник с доступом к данным студентов (чаты, документы, заявки, CRM).
create or replace function public.is_staff() returns boolean
language sql stable set search_path = public as $$ select private.has_role(array['super_admin', 'admin', 'curator']); $$;

-- Редактор каталога и контента (включая контент-менеджера, у которого нет доступа к студентам).
create or replace function public.is_content_editor() returns boolean
language sql stable set search_path = public as $$ select private.has_role(array['super_admin', 'admin', 'curator', 'content_manager']); $$;

grant execute on function public.is_super_admin() to anon, authenticated;
grant execute on function public.is_content_editor() to anon, authenticated;

-- Политики каталога: is_staff() → is_content_editor(). Данные студентов остаются только за is_staff().
do $$
declare p record; q text; c text;
begin
  for p in
    select schemaname, tablename, policyname, cmd, qual, with_check from pg_policies
    where (schemaname = 'public' and tablename in (
            'admission_deadlines', 'admission_requirements', 'admission_rules', 'countries', 'country_sections',
            'degree_programs', 'entrance_exams', 'faculties', 'program_curricula', 'program_editions',
            'scholarship_eligibility', 'scholarships', 'universities', 'university_images', 'university_scholarships',
            'verified_sources', 'visa_missions', 'visa_sections', 'import_runs', 'import_sources'))
       or (schemaname = 'storage' and tablename = 'objects' and policyname like 'catalog_images%')
  loop
    q := replace(p.qual, 'is_staff()', 'public.is_content_editor()');
    c := replace(p.with_check, 'is_staff()', 'public.is_content_editor()');
    if q is not distinct from p.qual and c is not distinct from p.with_check then continue; end if;
    if p.cmd in ('SELECT', 'DELETE') then
      execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, q);
    elsif p.cmd = 'INSERT' then
      execute format('alter policy %I on %I.%I with check (%s)', p.policyname, p.schemaname, p.tablename, c);
    else
      execute format('alter policy %I on %I.%I using (%s) with check (%s)', p.policyname, p.schemaname, p.tablename,
                     coalesce(q, 'true'), coalesce(c, q, 'true'));
    end if;
  end loop;
end $$;

-- Сотрудники: администратор назначает кураторов и контент-менеджеров; администраторов — только супер-админ.
drop policy if exists admin_users_insert on public.admin_users;
drop policy if exists admin_users_update on public.admin_users;
drop policy if exists admin_users_delete on public.admin_users;
create policy admin_users_insert on public.admin_users for insert to authenticated
  with check (public.is_admin() and (role::text in ('curator', 'content_manager') or public.is_super_admin()));
create policy admin_users_update on public.admin_users for update to authenticated
  using (public.is_admin() and (role::text in ('curator', 'content_manager') or public.is_super_admin()))
  with check (public.is_admin() and (role::text in ('curator', 'content_manager') or public.is_super_admin()));
create policy admin_users_delete on public.admin_users for delete to authenticated
  using (public.is_admin() and (role::text in ('curator', 'content_manager') or public.is_super_admin()));

-- Нельзя остаться без супер-администратора.
create or replace function public.guard_last_super_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role::text = 'super_admin' and (tg_op = 'DELETE' or new.role::text <> 'super_admin')
     and not exists (select 1 from public.admin_users where role::text = 'super_admin' and user_id <> old.user_id) then
    raise exception 'Нужен хотя бы один супер-администратор' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;
revoke execute on function public.guard_last_super_admin() from public, anon, authenticated;
drop trigger if exists admin_users_last_super on public.admin_users;
create trigger admin_users_last_super before update or delete on public.admin_users
  for each row execute function public.guard_last_super_admin();

-- Действующие администраторы становятся супер-администраторами (сейчас это владелец платформы).
update public.admin_users set role = 'super_admin' where role::text = 'admin';

-- Получатели служебных уведомлений о студентах: без контент-менеджеров.
create or replace function public.student_staff_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select user_id from public.admin_users where role::text in ('super_admin', 'admin', 'curator');
$$;
revoke execute on function public.student_staff_ids() from public, anon, authenticated;

create or replace function public.notify_new_consultation() returns trigger
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  for sid in select public.student_staff_ids() loop
    perform public.notify_user(sid, 'task', 'Новая заявка на консультацию: ' || left(new.name, 80),
      left(concat_ws(' · ', new.country, new.education_level, new.field), 300), '/admin/consultations');
  end loop;
  return new;
end;
$$;

create or replace function public.notify_monthly_review() returns trigger
language plpgsql security definer set search_path = public as $$
declare sid uuid; mentor uuid;
begin
  if tg_op = 'INSERT' then
    select c.mentor_id into mentor from public.student_crm c where c.student_id = new.user_id;
    for sid in select public.student_staff_ids() loop
      if mentor is null or sid = mentor then
        perform public.notify_user(sid, 'task', 'Запрос ежемесячной проверки', 'Студент отправил документы на проверку', '/admin/reviews');
      end if;
    end loop;
  elsif new.status = 'done' and old.status is distinct from 'done' then
    perform public.notify_user(new.user_id, 'comment', 'Отчёт куратора готов', 'Ежемесячная проверка завершена — откройте отчёт', '/reviews');
  end if;
  return new;
end;
$$;

-- ─── 2. CRM студента: ответственный куратор, следующее действие, статусы ─────────────
create table if not exists public.student_crm (
  student_id         uuid primary key references auth.users (id) on delete cascade,
  mentor_id          uuid references auth.users (id) on delete set null,
  next_action        text check (char_length(next_action) <= 500),
  next_action_due    date,
  scholarship_status text check (scholarship_status in ('not_needed', 'searching', 'applied', 'awarded', 'rejected')),
  staff_note         text check (char_length(staff_note) <= 4000),
  updated_at         timestamptz not null default now(),
  updated_by         uuid references auth.users (id) on delete set null
);
create index if not exists student_crm_mentor_idx on public.student_crm (mentor_id);
alter table public.student_crm enable row level security;
create policy student_crm_staff_select on public.student_crm for select to authenticated using (public.is_staff());
create policy student_crm_staff_insert on public.student_crm for insert to authenticated with check (public.is_staff());
create policy student_crm_staff_update on public.student_crm for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy student_crm_admin_delete on public.student_crm for delete to authenticated using (public.is_admin());

create or replace function public.student_crm_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.admin_users where user_id = new.student_id) then
    raise exception 'Карточка CRM — только для студентов' using errcode = 'P0001';
  end if;
  if new.mentor_id is distinct from (case when tg_op = 'UPDATE' then old.mentor_id end) then
    if not public.is_admin() then
      raise exception 'Назначать куратора может только администратор' using errcode = '42501';
    end if;
    if new.mentor_id is not null and not exists (
      select 1 from public.admin_users where user_id = new.mentor_id and role::text in ('super_admin', 'admin', 'curator')) then
      raise exception 'Куратором можно назначить только сотрудника с доступом к студентам' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke execute on function public.student_crm_before() from public, anon, authenticated;
create trigger student_crm_before before insert or update on public.student_crm
  for each row execute function public.student_crm_before();

create or replace function public.student_crm_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare sname text;
begin
  if new.mentor_id is not null and new.mentor_id is distinct from (case when tg_op = 'UPDATE' then old.mentor_id end) then
    perform public.notify_user(new.student_id, 'status', 'Вам назначен куратор',
      'Ваш куратор — ' || public.staff_display_name(new.mentor_id) || '. Вопросы можно задавать в чате.', '/chat');
    select coalesce(nullif(p.full_name, ''), u.email) into sname
      from auth.users u left join public.student_profiles p on p.user_id = u.id where u.id = new.student_id;
    perform public.notify_user(new.mentor_id, 'task', 'Вам назначен студент', coalesce(sname, ''), '/admin/student/' || new.student_id);
  end if;
  return new;
end;
$$;
revoke execute on function public.student_crm_after() from public, anon, authenticated;
create trigger student_crm_after after insert or update on public.student_crm
  for each row execute function public.student_crm_after();

-- Имя сотрудника для студента: имя из профиля, иначе «Куратор UNIGO» (email не раскрываем).
create or replace function public.staff_display_name(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(trim(full_name), '') from public.student_profiles where user_id = p_user), 'Куратор UNIGO');
$$;
revoke execute on function public.staff_display_name(uuid) from public, anon, authenticated;

-- Студент видит, кто его куратор.
create or replace function public.my_mentor() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when c.mentor_id is null then null
              else jsonb_build_object('name', public.staff_display_name(c.mentor_id)) end
  from public.student_crm c where c.student_id = auth.uid();
$$;
revoke execute on function public.my_mentor() from public, anon;
grant execute on function public.my_mentor() to authenticated;

-- Сотрудники, которых можно назначить куратором.
create or replace function public.staff_mentors()
returns table (user_id uuid, name text, email text, role text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_staff() then raise exception 'permission denied'; end if;
  return query
    select a.user_id, public.staff_display_name(a.user_id), u.email::text, a.role::text
    from public.admin_users a join auth.users u on u.id = a.user_id
    where a.role::text in ('super_admin', 'admin', 'curator')
    order by 2;
end;
$$;
revoke execute on function public.staff_mentors() from public, anon;
grant execute on function public.staff_mentors() to authenticated;

-- Массовое назначение куратора (null — снять).
create or replace function public.admin_assign_mentor(p_students uuid[], p_mentor uuid) returns integer
language plpgsql security invoker set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Назначать куратора может только администратор' using errcode = '42501'; end if;
  insert into public.student_crm (student_id, mentor_id)
  select s, p_mentor from unnest(p_students) s
  where not exists (select 1 from public.admin_users a where a.user_id = s)
  on conflict (student_id) do update set mentor_id = excluded.mentor_id;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.admin_assign_mentor(uuid[], uuid) from public, anon;
grant execute on function public.admin_assign_mentor(uuid[], uuid) to authenticated;

-- Таблица студентов для CRM: профиль, заявки, документы, тариф, куратор, следующее действие.
create or replace function public.staff_students()
returns table (
  user_id uuid, email text, full_name text, phone text, messenger text, country text, citizenship text,
  education_level text, target_year text, plan text, registered_at timestamptz,
  applications integer, universities text, programs text, stages text[], submitted integer, accepted integer,
  fee_pending integer, visa_status text, nearest_deadline timestamptz, documents jsonb,
  mentor_id uuid, mentor_name text, next_action text, next_action_due date, scholarship_status text,
  staff_note text, unread_chat boolean, last_activity timestamptz
)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_staff() then raise exception 'permission denied'; end if;
  return query
    select
      u.id, u.email::text, p.full_name, p.phone, p.messenger, p.country, p.citizenship,
      p.education_level, p.target_academic_year, public.user_plan(u.id), u.created_at,
      coalesce(app.n, 0), app.universities, app.programs, coalesce(app.stages, '{}'), coalesce(app.submitted, 0),
      coalesce(app.accepted, 0), coalesce(app.fee_pending, 0), app.visa_status, app.nearest_deadline,
      coalesce(doc.statuses, '{}'::jsonb),
      c.mentor_id, case when c.mentor_id is null then null else public.staff_display_name(c.mentor_id) end,
      c.next_action, c.next_action_due, c.scholarship_status, c.staff_note,
      coalesce(not t.last_from_staff and (t.staff_read_at is null or t.staff_read_at < t.last_message_at), false),
      greatest(u.last_sign_in_at, t.last_message_at, app.updated_at, doc.updated_at)
    from auth.users u
    left join public.student_profiles p on p.user_id = u.id
    left join public.student_crm c on c.student_id = u.id
    left join public.chat_threads t on t.student_id = u.id
    left join lateral (
      select count(*)::int as n,
             string_agg(distinct coalesce(un.name_ru, un.official_name), ', ') as universities,
             string_agg(distinct coalesce(dp.title_ru, dp.title_original), ', ') as programs,
             array_agg(distinct a.status::text) as stages,
             count(*) filter (where a.status::text in ('submitted', 'under_review', 'interview_required',
                                                       'conditionally_accepted', 'accepted', 'rejected', 'enrolled'))::int as submitted,
             count(*) filter (where a.status::text in ('conditionally_accepted', 'accepted', 'enrolled'))::int as accepted,
             count(*) filter (where a.status::text = 'fee_pending')::int as fee_pending,
             (array_agg(a.visa_status order by a.updated_at desc) filter (where a.visa_status is not null))[1] as visa_status,
             (select min(d.ends_at) from public.admission_deadlines d
               where d.program_id = any (array_agg(a.program_id)) and d.ends_at >= now()) as nearest_deadline,
             max(a.updated_at) as updated_at
      from public.student_applications a
      join public.degree_programs dp on dp.id = a.program_id
      join public.universities un on un.id = dp.university_id
      where a.user_id = u.id
    ) app on true
    left join lateral (
      select jsonb_object_agg(x.category, x.status) as statuses, max(x.updated_at) as updated_at
      from (
        select distinct on (d.category) d.category, d.status::text as status, d.updated_at
        from public.student_documents d where d.user_id = u.id
        order by d.category, (d.status::text = 'approved') desc, d.updated_at desc
      ) x
    ) doc on true
    where not exists (select 1 from public.admin_users a where a.user_id = u.id)
    order by greatest(u.last_sign_in_at, t.last_message_at, app.updated_at, doc.updated_at) desc nulls last
    limit 2000;
end;
$$;
revoke execute on function public.staff_students() from public, anon;
grant execute on function public.staff_students() to authenticated;

-- ─── 3. Чат: категория вопроса, статус обращения, ответственный куратор ──────────────
alter table public.chat_threads
  add column if not exists status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  add column if not exists category text check (category in
    ('admission', 'documents', 'scholarships', 'exams', 'visa', 'housing', 'payment', 'other'));
alter table public.chat_messages
  add column if not exists category text check (category in
    ('admission', 'documents', 'scholarships', 'exams', 'visa', 'housing', 'payment', 'other'));

create or replace function public.after_chat_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare preview text := coalesce(nullif(left(trim(new.body), 140), ''), '📎 ' || coalesce(new.attachment_name, 'Файл'));
        sid uuid; sname text; mentor uuid;
begin
  insert into public.chat_threads as t (student_id, last_message_at, last_message_preview, last_from_staff, student_read_at, staff_read_at, status, category)
  values (new.student_id, new.created_at, preview, new.from_staff,
          case when new.from_staff then null else new.created_at end,
          case when new.from_staff then new.created_at else null end,
          case when new.from_staff then 'in_progress' else 'open' end,
          new.category)
  on conflict (student_id) do update set
    last_message_at = excluded.last_message_at,
    last_message_preview = excluded.last_message_preview,
    last_from_staff = excluded.last_from_staff,
    student_read_at = case when new.from_staff then t.student_read_at else new.created_at end,
    staff_read_at = case when new.from_staff then new.created_at else t.staff_read_at end,
    -- Новый вопрос студента снова открывает обращение; ответ куратора переводит «открытое» в работу.
    status = case when not new.from_staff then 'open' when t.status = 'open' then 'in_progress' else t.status end,
    category = coalesce(new.category, t.category);

  if new.from_staff then
    perform public.notify_user(new.student_id, 'chat', 'Новое сообщение от куратора', preview, '/chat');
  else
    select coalesce(nullif(p.full_name, ''), u.email) into sname
      from auth.users u left join public.student_profiles p on p.user_id = u.id where u.id = new.student_id;
    select c.mentor_id into mentor from public.student_crm c where c.student_id = new.student_id;
    -- Есть ответственный куратор — уведомляем его; нет — всех сотрудников с доступом к студентам.
    for sid in select public.student_staff_ids() loop
      if mentor is null or sid = mentor then
        perform public.notify_user(sid, 'chat', 'Сообщение от студента: ' || coalesce(sname, ''), preview,
                                   '/admin/chat/' || new.student_id);
      end if;
    end loop;
  end if;
  return new;
end;
$$;

-- Сотрудник меняет статус и категорию обращения.
create or replace function public.staff_set_chat(p_student uuid, p_status text default null, p_category text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'permission denied'; end if;
  update public.chat_threads set
    status = coalesce(p_status, status),
    category = coalesce(p_category, category)
  where student_id = p_student;
end;
$$;
revoke execute on function public.staff_set_chat(uuid, text, text) from public, anon;
grant execute on function public.staff_set_chat(uuid, text, text) to authenticated;

drop function if exists public.staff_chats();
create or replace function public.staff_chats()
returns table (student_id uuid, email text, full_name text, last_message_at timestamptz, last_message_preview text,
               last_from_staff boolean, unread boolean, status text, category text, mentor_id uuid, mentor_name text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_staff() then raise exception 'permission denied'; end if;
  return query
    select t.student_id, u.email::text, p.full_name, t.last_message_at, t.last_message_preview, t.last_from_staff,
           (not t.last_from_staff and (t.staff_read_at is null or t.staff_read_at < t.last_message_at)),
           t.status, t.category, c.mentor_id,
           case when c.mentor_id is null then null else public.staff_display_name(c.mentor_id) end
    from public.chat_threads t
    join auth.users u on u.id = t.student_id
    left join public.student_profiles p on p.user_id = t.student_id
    left join public.student_crm c on c.student_id = t.student_id
    order by t.last_message_at desc nulls last;
end;
$$;
revoke execute on function public.staff_chats() from public, anon;
grant execute on function public.staff_chats() to authenticated;

-- ─── 4. Сводка для главной админки ────────────────────────────────────────────────
create or replace function public.staff_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'permission denied'; end if;
  return jsonb_build_object(
    'students', (select count(*) from auth.users u where not exists (select 1 from public.admin_users a where a.user_id = u.id)),
    'without_mentor', (select count(*) from auth.users u
                       where not exists (select 1 from public.admin_users a where a.user_id = u.id)
                         and not exists (select 1 from public.student_crm c where c.student_id = u.id and c.mentor_id is not null)),
    'my_students', (select count(*) from public.student_crm where mentor_id = auth.uid()),
    'open_chats', (select count(*) from public.chat_threads where status = 'open'),
    'unread_chats', (select count(*) from public.chat_threads
                     where not last_from_staff and (staff_read_at is null or staff_read_at < last_message_at)),
    'new_consultations', (select count(*) from public.consultation_requests where status = 'new'),
    'documents_to_review', (select count(*) from public.student_documents where status::text in ('uploaded', 'under_review')),
    'reviews_requested', (select count(*) from public.monthly_reviews where status in ('requested', 'in_progress')),
    'overdue_actions', (select count(*) from public.student_crm where next_action_due < current_date)
  );
end;
$$;
revoke execute on function public.staff_dashboard() from public, anon;
grant execute on function public.staff_dashboard() to authenticated;
