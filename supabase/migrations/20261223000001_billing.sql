-- UNIGO, этап 4: тарифы Free / Plus / Pro / Max, оплата (Stripe), ограничения на сервере.
-- Ограничения включаются администратором (app_settings.enforce_plans), когда оплата работает
-- по-настоящему: иначе существующие пользователи потеряли бы доступ, не имея возможности оплатить.

-- ─── Настройки приложения (не секретные) ───────────────────────────────────────────
create table public.app_settings (
  key        text primary key check (key ~ '^[a-z_]{2,40}$'),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.app_settings enable row level security;
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);
create policy app_settings_admin on public.app_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
insert into public.app_settings (key, value) values
  ('enforce_plans', 'false'),   -- ограничения тарифов выключены, пока нет настоящей оплаты
  ('telegram_url', 'null'),     -- ссылка на Telegram для Max (задаёт администратор)
  ('whatsapp_url', 'null');

create or replace function public.touch_app_settings() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger app_settings_touch before insert or update on public.app_settings
  for each row execute function public.touch_app_settings();

-- ─── Тарифы ──────────────────────────────────────────────────────────────────────
create table public.plans (
  id                          text primary key check (id in ('free', 'plus', 'pro', 'max')),
  name                        text not null,
  rank                        integer not null unique,
  price_cents                 integer not null check (price_cents >= 0),
  currency                    text not null default 'eur' check (currency ~ '^[a-z]{3}$'),
  billing                     text not null check (billing in ('free', 'monthly', 'one_time')),
  access_months               integer check (access_months between 1 and 36),
  -- Лимиты, которыми управляет администратор. null — без ограничения.
  curator_messages_per_month  integer check (curator_messages_per_month >= 0),
  monthly_reviews_per_month   integer not null default 0 check (monthly_reviews_per_month between 0 and 10),
  stripe_price_id             text,
  updated_at                  timestamptz not null default now()
);
alter table public.plans enable row level security;
create policy plans_read on public.plans for select to anon, authenticated using (true);
create policy plans_admin_update on public.plans for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.plans (id, name, rank, price_cents, billing, access_months, curator_messages_per_month, monthly_reviews_per_month) values
  ('free', 'UNIGO Free', 0, 0,      'free',     null, 0,    0),
  ('plus', 'UNIGO Plus', 1, 500,    'monthly',  null, 5,    0),
  ('pro',  'UNIGO Pro',  2, 1000,   'monthly',  null, 20,   1),
  ('max',  'UNIGO Max',  3, 150000, 'one_time', 12,   null, 1);

-- ─── Клиенты Stripe, права доступа, платежи (пишет только сервер) ─────────────────
create table public.billing_customers (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at         timestamptz not null default now()
);
alter table public.billing_customers enable row level security;
create policy billing_customers_read on public.billing_customers for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create table public.entitlements (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid not null references auth.users (id) on delete cascade,
  plan                       text not null references public.plans (id) check (plan <> 'free'),
  source                     text not null check (source in ('stripe_subscription', 'stripe_payment', 'admin')),
  status                     text not null check (status in ('active', 'trialing', 'past_due', 'incomplete', 'unpaid', 'canceled', 'revoked')),
  starts_at                  timestamptz not null default now(),
  expires_at                 timestamptz,
  cancel_at_period_end       boolean not null default false,
  stripe_subscription_id     text unique,
  stripe_checkout_session_id text unique,
  note                       text check (char_length(note) <= 500),
  granted_by                 uuid references auth.users (id) on delete set null,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index entitlements_user_idx on public.entitlements (user_id, expires_at desc);
alter table public.entitlements enable row level security;
create policy entitlements_read on public.entitlements for select to authenticated
  using (user_id = auth.uid() or public.is_staff());

create table public.payments (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid not null references auth.users (id) on delete cascade,
  plan                       text references public.plans (id),
  amount_cents               integer not null check (amount_cents >= 0),
  currency                   text not null default 'eur',
  status                     text not null check (status in ('paid', 'pending', 'failed', 'refunded')),
  description                text check (char_length(description) <= 300),
  stripe_invoice_id          text unique,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id   text,
  receipt_url                text check (receipt_url is null or receipt_url ~ '^https://'),
  livemode                   boolean not null default false,
  created_at                 timestamptz not null default now()
);
create index payments_user_idx on public.payments (user_id, created_at desc);
alter table public.payments enable row level security;
create policy payments_read on public.payments for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ─── Вычисление тарифа и проверки ─────────────────────────────────────────────────
create or replace function public.plans_enforced() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value = 'true'::jsonb from public.app_settings where key = 'enforce_plans'), false);
$$;

/** Действующий тариф пользователя: лучший из активных доступов (подписка, разовая оплата, выдан администратором). */
create or replace function public.user_plan(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
    select e.plan from public.entitlements e join public.plans p on p.id = e.plan
    where e.user_id = p_user
      and e.status in ('active', 'trialing', 'past_due')
      and e.starts_at <= now()
      and (e.expires_at is null or e.expires_at > now())
    order by p.rank desc limit 1), 'free');
$$;
revoke execute on function public.user_plan(uuid) from public, anon, authenticated;

create or replace function public.feature_min_plan(p_feature text) returns text
language sql immutable set search_path = public as $$
  select case p_feature
    when 'favorites' then 'plus' when 'tracker' then 'plus' when 'reminders' then 'plus'
    when 'documents' then 'plus' when 'curator_chat' then 'plus'
    when 'document_review' then 'pro' when 'monthly_review' then 'pro'
    when 'telegram' then 'max'
    else 'max' end;
$$;

create or replace function public.has_feature(p_user uuid, p_feature text) returns boolean
language sql stable security definer set search_path = public as $$
  select not public.plans_enforced()
      or (p_user = auth.uid() and public.is_staff())
      or (select rank from public.plans where id = public.user_plan(p_user))
         >= (select rank from public.plans where id = public.feature_min_plan(p_feature));
$$;
revoke execute on function public.has_feature(uuid, text) from public, anon, authenticated;

create or replace function public.require_feature(p_user uuid, p_feature text) returns void
language plpgsql stable security definer set search_path = public as $$
declare need text := public.feature_min_plan(p_feature);
begin
  if not public.has_feature(p_user, p_feature) then
    raise exception 'Доступно в тарифе % и выше', (select name from public.plans where id = need)
      using errcode = 'P0001', hint = 'plan_required:' || need;
  end if;
end;
$$;
revoke execute on function public.require_feature(uuid, text) from public, anon, authenticated;

-- Проверки при добавлении записей (сотрудники работают без ограничений).
create or replace function public.enforce_plan_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; feature text := tg_argv[0];
begin
  if public.is_staff() then return new; end if;
  if tg_table_name = 'application_tasks' then
    select a.user_id into owner from public.student_applications a where a.id = new.application_id;
  else
    owner := new.user_id;
  end if;
  perform public.require_feature(owner, feature);
  return new;
end;
$$;
revoke execute on function public.enforce_plan_insert() from public, anon, authenticated;

create trigger saved_universities_plan before insert on public.saved_universities
  for each row execute function public.enforce_plan_insert('favorites');
create trigger saved_programs_plan before insert on public.saved_programs
  for each row execute function public.enforce_plan_insert('favorites');
create trigger student_applications_plan before insert on public.student_applications
  for each row execute function public.enforce_plan_insert('tracker');
create trigger application_tasks_plan before insert on public.application_tasks
  for each row execute function public.enforce_plan_insert('tracker');
create trigger deadline_subscriptions_plan before insert on public.deadline_subscriptions
  for each row execute function public.enforce_plan_insert('reminders');
create trigger student_documents_plan before insert on public.student_documents
  for each row execute function public.enforce_plan_insert('documents');

-- Сообщения куратору: тариф + месячный лимит (задаёт администратор в тарифе).
create or replace function public.curator_messages_used(p_user uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.chat_messages
  where student_id = p_user and not from_staff and created_at >= date_trunc('month', now());
$$;
revoke execute on function public.curator_messages_used(uuid) from public, anon, authenticated;

create or replace function public.enforce_chat_plan() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim integer;
begin
  if new.from_staff or not public.plans_enforced() then return new; end if;
  perform public.require_feature(new.student_id, 'curator_chat');
  select curator_messages_per_month into lim from public.plans where id = public.user_plan(new.student_id);
  if lim is not null and public.curator_messages_used(new.student_id) >= lim then
    raise exception 'Лимит сообщений куратору на этот месяц исчерпан (%). Новые сообщения можно отправить с 1-го числа.', lim
      using errcode = 'P0001', hint = 'limit_reached:curator_chat';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_chat_plan() from public, anon, authenticated;
-- Имя «z…» — срабатывает после chat_messages_prepare, когда from_staff уже вычислен сервером.
create trigger chat_messages_zplan before insert on public.chat_messages
  for each row execute function public.enforce_chat_plan();

-- Персональная проверка документов куратором — с тарифа Pro.
create or replace function public.enforce_document_review_plan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_staff() and old.user_id is distinct from auth.uid()
     and (new.status is distinct from old.status or new.staff_comment is distinct from old.staff_comment)
     and not public.has_feature(old.user_id, 'document_review') then
    raise exception 'Персональная проверка документов доступна студентам с тарифом UNIGO Pro и выше'
      using errcode = 'P0001', hint = 'plan_required:pro';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_document_review_plan() from public, anon, authenticated;
create trigger student_documents_review_plan before update on public.student_documents
  for each row execute function public.enforce_document_review_plan();

-- ─── Ежемесячная проверка (Pro, Max) ─────────────────────────────────────────────
create table public.monthly_reviews (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  period          text not null default to_char(now(), 'YYYY-MM') check (period ~ '^\d{4}-\d{2}$'),
  status          text not null default 'requested' check (status in ('requested', 'in_progress', 'done', 'canceled')),
  student_note    text check (char_length(student_note) <= 2000),
  document_ids    uuid[] not null default '{}' check (cardinality(document_ids) <= 50),
  application_ids uuid[] not null default '{}' check (cardinality(application_ids) <= 20),
  -- Отчёт куратора: {summary, ready[], issues[], recommendations[], requirements[]}
  report          jsonb check (report is null or (jsonb_typeof(report) = 'object' and pg_column_size(report) <= 60000)),
  reviewer_id     uuid references auth.users (id) on delete set null,
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index monthly_reviews_user_idx on public.monthly_reviews (user_id, created_at desc);
create index monthly_reviews_status_idx on public.monthly_reviews (status, created_at);
alter table public.monthly_reviews enable row level security;
create policy monthly_reviews_read on public.monthly_reviews for select to authenticated
  using (user_id = auth.uid() or public.is_staff());
create policy monthly_reviews_insert on public.monthly_reviews for insert to authenticated
  with check (user_id = auth.uid());
create policy monthly_reviews_update on public.monthly_reviews for update to authenticated
  using (user_id = auth.uid() or public.is_staff()) with check (user_id = auth.uid() or public.is_staff());

create or replace function public.guard_monthly_review() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim integer; used integer;
begin
  if tg_op = 'INSERT' then
    perform public.require_feature(new.user_id, 'monthly_review');
    new.period := to_char(now(), 'YYYY-MM');
    select monthly_reviews_per_month into lim from public.plans where id = public.user_plan(new.user_id);
    if not public.plans_enforced() then lim := greatest(coalesce(lim, 1), 1); end if;
    select count(*) into used from public.monthly_reviews
      where user_id = new.user_id and period = new.period and status <> 'canceled';
    if used >= coalesce(lim, 0) then
      raise exception 'В этом месяце проверка уже запрошена. Следующую можно отправить с 1-го числа.'
        using errcode = 'P0001', hint = 'limit_reached:monthly_review';
    end if;
    -- в проверку попадают только свои документы и заявки
    new.document_ids := array(select d.id from public.student_documents d where d.id = any(new.document_ids) and d.user_id = new.user_id);
    new.application_ids := array(select a.id from public.student_applications a where a.id = any(new.application_ids) and a.user_id = new.user_id);
    new.status := 'requested'; new.report := null; new.reviewer_id := null; new.completed_at := null;
  elsif public.is_staff() and old.user_id is distinct from auth.uid() then
    new.user_id := old.user_id; new.period := old.period; new.student_note := old.student_note;
    new.document_ids := old.document_ids; new.application_ids := old.application_ids;
    new.reviewer_id := coalesce(old.reviewer_id, auth.uid());
    new.completed_at := case when new.status = 'done' then coalesce(old.completed_at, now()) else null end;
  else
    -- студент может только отменить ещё не начатую проверку
    if not (old.status = 'requested' and new.status = 'canceled') then
      raise exception 'Проверку уже взял куратор — изменить её нельзя';
    end if;
    new := old; new.status := 'canceled';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger monthly_reviews_guard before insert or update on public.monthly_reviews
  for each row execute function public.guard_monthly_review();

create or replace function public.notify_monthly_review() returns trigger
language plpgsql security definer set search_path = public as $$
declare staff record;
begin
  if tg_op = 'INSERT' then
    for staff in select user_id from public.admin_users loop
      perform public.notify_user(staff.user_id, 'task', 'Запрос ежемесячной проверки', 'Студент отправил документы на проверку', '/admin/reviews');
    end loop;
  elsif new.status = 'done' and old.status is distinct from 'done' then
    perform public.notify_user(new.user_id, 'comment', 'Отчёт куратора готов', 'Ежемесячная проверка завершена — откройте отчёт', '/reviews');
  end if;
  return new;
end;
$$;
revoke execute on function public.notify_monthly_review() from public, anon, authenticated;
create trigger monthly_reviews_notify after insert or update on public.monthly_reviews
  for each row execute function public.notify_monthly_review();

-- ─── Заявка на сопровождение Max (многошаговая форма) ─────────────────────────────
alter table public.consultation_requests
  add column if not exists kind text not null default 'consultation' check (kind in ('consultation', 'max')),
  add column if not exists age integer check (age between 12 and 80),
  add column if not exists desired_level text check (char_length(desired_level) <= 80),
  add column if not exists preferred_countries text[] check (cardinality(preferred_countries) <= 9),
  add column if not exists english_level text check (char_length(english_level) <= 40),
  add column if not exists budget text check (char_length(budget) <= 80),
  add column if not exists target_year text check (char_length(target_year) <= 20),
  add column if not exists needs_scholarship boolean,
  add column if not exists help_types text[] check (cardinality(help_types) <= 12),
  add column if not exists max_approved boolean not null default false;

-- Студенту — подтверждение и статус; одобрение Max ставит только сотрудник.
create or replace function public.consultation_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.consultation_requests
        where lower(contact) = lower(new.contact) and created_at > now() - interval '1 day') >= 3 then
      raise exception 'too many requests';
    end if;
    new.status := 'new'; new.staff_note := null; new.handled_by := null; new.max_approved := false;
  else
    if new.status is distinct from old.status and new.status = 'in_progress' and new.handled_by is null then
      new.handled_by := auth.uid();
    end if;
    if new.max_approved and not old.max_approved and new.user_id is not null then
      perform public.notify_user(new.user_id, 'status', 'Заявка на UNIGO Max одобрена',
        'Можно перейти к оплате сопровождения на странице UNIGO Max', '/max');
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ─── Администратор: ручная выдача и отзыв тарифа ──────────────────────────────────
create or replace function public.admin_grant_plan(p_user uuid, p_plan text, p_days integer, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if not public.is_admin() then raise exception 'permission denied'; end if;
  if p_plan not in ('plus', 'pro', 'max') then raise exception 'Неизвестный тариф'; end if;
  if p_days is not null and (p_days < 1 or p_days > 1100) then raise exception 'Срок — от 1 до 1100 дней'; end if;
  insert into public.entitlements (user_id, plan, source, status, expires_at, note, granted_by)
  values (p_user, p_plan, 'admin', 'active', case when p_days is null then null else now() + make_interval(days => p_days) end,
          left(p_note, 500), auth.uid())
  returning id into new_id;
  perform public.notify_user(p_user, 'status', 'Подключён тариф ' || (select name from public.plans where id = p_plan),
    case when p_days is null then 'Без ограничения срока' else 'Действует ' || p_days || ' дн.' end, '/plans');
  return new_id;
end;
$$;
revoke execute on function public.admin_grant_plan(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_grant_plan(uuid, text, integer, text) to authenticated;

create or replace function public.admin_revoke_entitlement(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'permission denied'; end if;
  update public.entitlements set status = 'revoked', updated_at = now()
  where id = p_id and source = 'admin';
  if not found then raise exception 'Можно отозвать только тариф, выданный вручную. Подписку Stripe отменяют в Stripe.'; end if;
end;
$$;
revoke execute on function public.admin_revoke_entitlement(uuid) from public, anon;
grant execute on function public.admin_revoke_entitlement(uuid) to authenticated;

-- Сводка для приложения: мой тариф, лимиты и использование.
create or replace function public.my_billing() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); plan_id text;
begin
  if uid is null then return null; end if;
  plan_id := public.user_plan(uid);
  return jsonb_build_object(
    'plan', plan_id,
    'enforced', public.plans_enforced(),
    'curator_messages_used', public.curator_messages_used(uid),
    'curator_messages_limit', (select curator_messages_per_month from public.plans where id = plan_id),
    'monthly_reviews_used', (select count(*) from public.monthly_reviews where user_id = uid and period = to_char(now(), 'YYYY-MM') and status <> 'canceled'),
    'monthly_reviews_limit', (select monthly_reviews_per_month from public.plans where id = plan_id),
    'entitlements', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'plan', e.plan, 'source', e.source, 'status', e.status, 'starts_at', e.starts_at,
        'expires_at', e.expires_at, 'cancel_at_period_end', e.cancel_at_period_end) order by e.created_at desc)
      from public.entitlements e where e.user_id = uid and e.status not in ('revoked', 'incomplete')
        and (e.expires_at is null or e.expires_at > now() - interval '60 days')), '[]'),
    'has_customer', exists (select 1 from public.billing_customers where user_id = uid),
    'max_approved', exists (select 1 from public.consultation_requests where user_id = uid and kind = 'max' and max_approved)
  );
end;
$$;
revoke execute on function public.my_billing() from public, anon;
grant execute on function public.my_billing() to authenticated;

-- Для сотрудников: тариф студента в списках.
create or replace function public.staff_user_plan(p_user uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'permission denied'; end if;
  return public.user_plan(p_user);
end;
$$;
revoke execute on function public.staff_user_plan(uuid) from public, anon;
grant execute on function public.staff_user_plan(uuid) to authenticated;

-- Экспорт моих данных: + тарифы, платежи, проверки.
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
    'monthly_reviews',    coalesce((select jsonb_agg(m order by m.created_at) from public.monthly_reviews m where m.user_id = auth.uid()), '[]'),
    'entitlements',       coalesce((select jsonb_agg(e order by e.created_at) from public.entitlements e where e.user_id = auth.uid()), '[]'),
    'payments',           coalesce((select jsonb_agg(p order by p.created_at) from public.payments p where p.user_id = auth.uid()), '[]'),
    'chat_messages',      coalesce((select jsonb_agg(m order by m.created_at) from public.chat_messages m where m.student_id = auth.uid()), '[]'),
    'notifications',      coalesce((select jsonb_agg(n) from public.notifications n where n.user_id = auth.uid()), '[]')
  );
$$;

-- Автоматические напоминания о сроках — с тарифа Plus (когда ограничения включены).
create or replace function public.send_deadline_reminders(p_today date default null, p_user uuid default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  today date := coalesce(p_today, (now() at time zone 'Europe/Rome')::date);
  inserted integer := 0;
  n integer;
begin
  -- 1. Подписки на опубликованные сроки.
  with due as (
    select s.user_id, d.id as deadline_id, d.title_ru,
           ((d.ends_at at time zone d.timezone)::date - today) as days_left,
           (d.ends_at at time zone d.timezone)::date as due_date,
           coalesce(p.reminder_days, '{14,7,3,1,0}') as offsets,
           coalesce(pr.title_original || ' · ' || coalesce(u.name_ru, u.official_name), sc.name_ru) as target,
           case when pr.slug is not null then '/program/' || pr.slug
                when sc.slug is not null then '/scholarship/' || sc.slug end as link
    from public.deadline_subscriptions s
    join public.admission_deadlines d on d.id = s.deadline_id and d.status = 'published'
    left join public.student_profiles p on p.user_id = s.user_id
    left join public.degree_programs pr on pr.id = d.program_id
    left join public.universities u on u.id = pr.university_id
    left join public.scholarships sc on sc.id = d.scholarship_id
    where coalesce(p.reminders_enabled, true) and (p_user is null or s.user_id = p_user)
      and public.has_feature(s.user_id, 'reminders')
  ), picked as (
    select due.*, (select min(o) from unnest(due.offsets) o where o >= due.days_left) as threshold
    from due where due.days_left >= 0
  )
  insert into public.notifications (user_id, deadline_id, kind, title, body, link, send_at, sent_at, reminder_key)
  select user_id, deadline_id, 'deadline', left(public.reminder_title(days_left, title_ru), 200),
         left(coalesce(target || ' — ', '') || 'до ' || to_char(due_date, 'DD.MM.YYYY'), 500), link, now(), now(),
         'd:' || deadline_id || ':' || threshold
  from picked where threshold is not null
  on conflict (user_id, reminder_key) where reminder_key is not null do nothing;
  get diagnostics n = row_count; inserted := inserted + n;

  -- 2. Невыполненные задачи с датой в «Моих поступлениях».
  --    Задачу-срок не дублируем, если студент уже подписан на такой же срок программы.
  with due as (
    select t.user_id, t.id as task_id, t.title, t.application_id, t.due_date,
           (t.due_date - today) as days_left,
           coalesce(p.reminder_days, '{14,7,3,1,0}') as offsets
    from public.application_tasks t
    join public.student_applications a on a.id = t.application_id
    left join public.student_profiles p on p.user_id = t.user_id
    where not t.done and t.due_date is not null and coalesce(p.reminders_enabled, true)
      and public.has_feature(t.user_id, 'reminders')
      and (p_user is null or t.user_id = p_user)
      and not exists (
        select 1 from public.deadline_subscriptions s
        join public.admission_deadlines d on d.id = s.deadline_id
        where s.user_id = t.user_id and d.program_id = a.program_id
          and (d.ends_at at time zone d.timezone)::date = t.due_date and t.title like 'Срок:%')
  ), picked as (
    select due.*, (select min(o) from unnest(due.offsets) o where o >= due.days_left) as threshold
    from due where due.days_left >= 0
  )
  insert into public.notifications (user_id, kind, title, body, link, send_at, sent_at, reminder_key)
  select user_id, 'task', left(public.reminder_title(days_left, regexp_replace(title, '^Срок:\s*', '')), 200),
         'Задача в «Моих поступлениях» — до ' || to_char(due_date, 'DD.MM.YYYY'),
         '/application/' || application_id, now(), now(),
         't:' || task_id || ':' || due_date || ':' || threshold
  from picked where threshold is not null
  on conflict (user_id, reminder_key) where reminder_key is not null do nothing;
  get diagnostics n = row_count; inserted := inserted + n;

  return inserted;
end;
$$;
