-- Этап 6 — оптимизация и безопасность по замечаниям Supabase Advisors.

-- ─── Безопасность ─────────────────────────────────────────────────────────────────
-- Фиксированный search_path у вспомогательных функций.
alter function public.ru_days(integer) set search_path = public;
alter function public.reminder_title(integer, text) set search_path = public;

-- Триггерные функции не должны вызываться через API (сами триггеры продолжают работать).
revoke execute on function public.consultation_before() from public, anon, authenticated;
revoke execute on function public.guard_monthly_review() from public, anon, authenticated;

-- ─── Производительность: auth.uid() в политиках вычисляется один раз на запрос ─────
-- Заменяем auth.uid() на (select auth.uid()) — смысл политик не меняется.
do $$
declare p record; q text; c text;
begin
  for p in
    select schemaname, tablename, policyname, cmd, qual, with_check from pg_policies
    where schemaname = 'public'
      and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')
  loop
    q := replace(replace(p.qual, '( SELECT auth.uid() AS uid)', '<<uid>>'), 'auth.uid()', '( SELECT auth.uid() AS uid)');
    q := replace(q, '<<uid>>', '( SELECT auth.uid() AS uid)');
    c := replace(replace(p.with_check, '( SELECT auth.uid() AS uid)', '<<uid>>'), 'auth.uid()', '( SELECT auth.uid() AS uid)');
    c := replace(c, '<<uid>>', '( SELECT auth.uid() AS uid)');
    if q is not distinct from p.qual and c is not distinct from p.with_check then continue; end if;
    if p.cmd in ('SELECT', 'DELETE') then
      execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, q);
    elsif p.cmd = 'INSERT' then
      execute format('alter policy %I on %I.%I with check (%s)', p.policyname, p.schemaname, p.tablename, c);
    elsif q is not null and c is not null then
      execute format('alter policy %I on %I.%I using (%s) with check (%s)', p.policyname, p.schemaname, p.tablename, q, c);
    elsif q is not null then
      execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, q);
    else
      execute format('alter policy %I on %I.%I with check (%s)', p.policyname, p.schemaname, p.tablename, c);
    end if;
  end loop;
end $$;

-- ─── Производительность: индексы для связей, по которым идут выборки ──────────────
create index if not exists admission_deadlines_program_idx on public.admission_deadlines (program_id);
create index if not exists admission_deadlines_scholarship_idx on public.admission_deadlines (scholarship_id);
create index if not exists admission_requirements_exam_idx on public.admission_requirements (entrance_exam_id);
create index if not exists application_tasks_application_idx on public.application_tasks (application_id);
create index if not exists application_tasks_user_idx on public.application_tasks (user_id);
create index if not exists chat_messages_sender_idx on public.chat_messages (sender_id);
create index if not exists consultation_requests_user_idx on public.consultation_requests (user_id);
create index if not exists degree_programs_faculty_idx on public.degree_programs (faculty_id);
create index if not exists document_reviews_user_idx on public.document_reviews (user_id);
create index if not exists entitlements_plan_idx on public.entitlements (plan);
create index if not exists import_runs_source_idx on public.import_runs (source_id);
create index if not exists notifications_deadline_idx on public.notifications (deadline_id);
create index if not exists payments_plan_idx on public.payments (plan);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
create index if not exists saved_programs_program_idx on public.saved_programs (program_id);
create index if not exists saved_universities_university_idx on public.saved_universities (university_id);
create index if not exists student_applications_program_idx on public.student_applications (program_id);
create index if not exists student_documents_application_idx on public.student_documents (application_id);
create index if not exists university_comparisons_user_idx on public.university_comparisons (user_id);
