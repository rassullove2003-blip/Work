-- Проверки RLS. Любая неудача прерывает выполнение (ON_ERROR_STOP).
\set ON_ERROR_STOP on
\set QUIET on

-- Пользователи: студент A, студент B, редактор, админ.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local', '{"full_name":"Студент А"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000ed', 'editor@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@test.local', '{}');
insert into public.admin_users (user_id, role) values
  ('00000000-0000-0000-0000-0000000000ad', 'admin'),
  ('00000000-0000-0000-0000-0000000000ed', 'curator');
insert into public.degree_programs (slug, university_id, title_original, level, language, status)
  select 'draft-program', id, 'Draft Program', 'bachelor', 'en', 'draft' from public.universities where slug = 'unibo';

create function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;

create function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('request.jwt.claims', '', false);
    execute 'set role anon';
  else
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false);
    execute 'set role authenticated';
  end if;
end $$;

create function pg_temp.expect_error(stmt text, msg text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then raise notice 'ok  %', msg; return; end;
  raise exception 'FAIL: %', msg;
end $$;

-- Триггер профиля
select pg_temp.check((select full_name from public.student_profiles where user_id = '00000000-0000-0000-0000-00000000000a') = 'Студент А', 'профиль создаётся при регистрации');

-- Гость -----------------------------------------------------------------------
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from public.universities) = 40, 'гость видит 40 опубликованных университетов');
select pg_temp.check((select count(*) from public.degree_programs where slug = 'draft-program') = 0, 'гость не видит черновики');
select pg_temp.check((select count(*) from public.program_catalog) = 25, 'гость видит 25 программ в program_catalog');
select pg_temp.check((select count(*) from public.scholarships) = 31, 'гость видит 31 стипендию (Италия + гранты других стран)');
do $$ begin
  begin
    update public.universities set official_name = 'hacked' where slug = 'unibo';
  exception when others then null; end;
end $$;
select pg_temp.check((select official_name from public.universities where slug = 'unibo') <> 'hacked', 'гость не может редактировать каталог');
insert into public.consultation_requests (name, contact, consent) values ('Гость', '+7 700 000 00 00', true);
select pg_temp.check(true, 'гость может оставить заявку на консультацию с согласием');
insert into public.consultation_requests (name, contact, consent, kind, test_type, target_score, study_format)
  values ('Гость', '@ielts_student', true, 'test_prep', 'ielts', '6.5', 'online');
select pg_temp.check(true, 'гость может записаться на подготовку к IELTS');
select pg_temp.expect_error($$insert into public.consultation_requests (name, contact, consent, kind, test_type) values ('Гость', '@abcde', true, 'test_prep', 'gmat')$$, 'неизвестный тест отклоняется');
do $$ begin
  insert into public.consultation_requests (name, contact, consent) values ('Гость', 'x@y.z', false);
  raise exception 'FAIL: заявка без согласия принята';
exception when check_violation or insufficient_privilege then raise notice 'ok  заявка без согласия отклонена'; end $$;

-- Студент A -------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.saved_universities (user_id, university_id) select auth.uid(), id from public.universities where slug = 'polimi';
insert into public.saved_programs (user_id, program_id) select auth.uid(), id from public.degree_programs where slug = 'polimi-cse';
select pg_temp.check((select count(*) from public.saved_universities) = 1, 'студент A сохраняет университет');
do $$ begin
  insert into public.saved_universities (user_id, university_id)
    select '00000000-0000-0000-0000-00000000000b', id from public.universities where slug = 'unibo';
  raise exception 'FAIL: A сохранил избранное за B';
exception when insufficient_privilege then raise notice 'ok  A не может писать в избранное B'; end $$;
do $$ begin
  insert into public.admin_users (user_id, role) values (auth.uid(), 'admin');
  raise exception 'FAIL: студент выдал себе роль admin';
exception when insufficient_privilege then raise notice 'ok  студент не может выдать себе роль'; end $$;
update public.student_profiles set country = 'Казахстан' where user_id = auth.uid();
select pg_temp.check((select country from public.student_profiles) = 'Казахстан', 'студент меняет свой профиль');
select pg_temp.check((select count(*) from public.consultation_requests) = 0, 'студент не видит чужие заявки');
select pg_temp.check((select count(*) from public.audit_logs) = 0, 'студент не видит журнал');
select pg_temp.check((select public.export_my_data() -> 'saved_programs' ->> 0) is not null, 'экспорт своих данных работает');

-- Студент B -------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.saved_universities) = 0, 'B не видит избранное A');
select pg_temp.check((select count(*) from public.student_profiles) = 1, 'B видит только свой профиль');
update public.student_profiles set country = 'hack' where user_id = '00000000-0000-0000-0000-00000000000a';
delete from public.saved_programs;

-- Куратор --------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ed');
select pg_temp.check((select count(*) from public.degree_programs where slug = 'draft-program') = 1, 'куратор видит черновики');
update public.universities set description_ru = 'Обновлено куратором' where slug = 'unibo';
select pg_temp.check((select last_edited_by from public.universities where slug = 'unibo') = auth.uid(), 'last_edited_by проставляется автоматически');
do $$ begin
  update public.universities set verification_status = 'verified' where slug = 'unibo';
  raise exception 'FAIL: verified без даты проверки';
exception when raise_exception then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok  статус verified требует source_url и verified_at';
end $$;
delete from public.universities where slug = 'unibo';
select pg_temp.check((select count(*) from public.universities where slug = 'unibo') = 1, 'куратор не может удалять университеты');
select pg_temp.check((select count(*) from public.consultation_requests) = 2, 'куратор видит заявки на консультацию и подготовку к тестам');

-- Админ -----------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad');
select pg_temp.check((select count(*) from public.audit_logs where table_name = 'universities' and action = 'UPDATE') >= 1, 'изменения пишутся в журнал');
delete from public.degree_programs where slug = 'draft-program';
select pg_temp.check((select count(*) from public.degree_programs where slug = 'draft-program') = 0, 'админ может удалять');


-- Этап 1: фото каталога и список пользователей
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ed');
insert into storage.objects (bucket_id, name) values ('catalog-images', 'universities/unibo/photo.jpg');
select pg_temp.check(true, 'куратор загружает фото вуза');
do $$ begin
  perform public.admin_list_users(null);
  raise exception 'FAIL: куратор видит список пользователей';
exception when raise_exception then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok  куратор не видит список пользователей';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into storage.objects (bucket_id, name) values ('catalog-images', 'universities/hack.jpg');
  raise exception 'FAIL: студент загрузил фото каталога';
exception when insufficient_privilege then raise notice 'ok  студент не может загружать фото каталога'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad');
select pg_temp.check((select count(*) from public.admin_list_users(null)) >= 3, 'администратор видит список пользователей');
insert into public.admin_users (user_id, role) values ('00000000-0000-0000-0000-00000000000b', 'curator');
select pg_temp.check((select role from public.admin_users where user_id = '00000000-0000-0000-0000-00000000000b') = 'curator', 'администратор назначает куратора');
delete from public.admin_users where user_id = '00000000-0000-0000-0000-00000000000b';
reset role;

-- Итог: проверки от лица суперпользователя
reset role;
select pg_temp.check((select country from public.student_profiles where user_id = '00000000-0000-0000-0000-00000000000a') = 'Казахстан', 'B не изменил профиль A');
select pg_temp.check((select count(*) from public.saved_programs) = 1, 'B не удалил избранное A');


-- Личный кабинет: заявки и задачи
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.student_applications (user_id, program_id, academic_year)
  select auth.uid(), id, '2027/2028' from public.degree_programs where slug = 'unibo-economics-finance';
insert into public.application_tasks (application_id, title) select id, 'Подготовить IELTS' from public.student_applications;
update public.student_applications set status = 'preparing_documents', notes = 'моя заметка', curator_comment = 'подделка';
select pg_temp.check((select curator_comment from public.student_applications) is null, 'студент не может писать комментарий куратора');
select pg_temp.check((select count(*) from public.application_events) = 2, 'история статусов ведётся');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.student_applications) = 0, 'другой студент не видит чужие заявки');
reset role;
insert into public.admin_users (user_id, role) values ('00000000-0000-0000-0000-00000000000a', 'curator');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.staff_applications(null)) = 1, 'куратор видит заявки студентов');
update public.student_applications set status = 'documents_ready', curator_comment = 'Добавьте перевод аттестата', notes = 'взлом';
insert into public.application_tasks (application_id, title) select id, 'Перевести аттестат' from public.student_applications;
reset role;
select pg_temp.check((select notes from public.student_applications) = 'моя заметка', 'куратор не меняет заметки студента');
select pg_temp.check((select curator_comment from public.student_applications) = 'Добавьте перевод аттестата', 'куратор пишет комментарий');
select pg_temp.check((select count(*) from public.application_tasks where user_id = '00000000-0000-0000-0000-00000000000b') = 2, 'задача куратора принадлежит студенту');
select pg_temp.check((select by_staff from public.application_events order by id desc limit 1), 'смена статуса куратором отмечена в истории');
select pg_temp.check((select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-00000000000b' and kind in ('status', 'comment')) = 2, 'студент получил уведомления об этапе и комментарии');

-- Чат и документы
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.chat_messages (student_id, body, from_staff) values (auth.uid(), 'Здравствуйте, вопрос по визе', true);
select pg_temp.check((select from_staff from public.chat_messages) = false, 'студент не может выдать себя за куратора');
select pg_temp.check((select last_message_preview from public.chat_threads) = 'Здравствуйте, вопрос по визе', 'ветка чата создаётся');
insert into public.student_documents (user_id, category, title, status, storage_path, file_name, mime_type, size_bytes)
  values (auth.uid(), 'passport', 'Паспорт', 'approved', auth.uid() || '/passport.pdf', 'passport.pdf', 'application/pdf', 1000);
select pg_temp.check((select status::text from public.student_documents) = 'uploaded', 'студент не может сам принять документ');
update public.student_documents set status = 'approved', staff_comment = 'подделка';
select pg_temp.check((select status::text from public.student_documents) = 'uploaded' and (select staff_comment from public.student_documents) is null, 'студент не меняет статус проверки');
reset role;
select pg_temp.check((select count(*) from public.notifications where kind = 'chat' and user_id = '00000000-0000-0000-0000-00000000000a') = 1, 'куратор получил уведомление о сообщении');
delete from public.admin_users where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.chat_messages) = 0, 'чужой студент не видит чат');
select pg_temp.check((select count(*) from public.student_documents) = 0, 'чужой студент не видит документы');
select pg_temp.expect_error($$insert into public.chat_messages (student_id, body) values ('00000000-0000-0000-0000-00000000000b', 'спам')$$, 'чужой студент не пишет в чужой чат');
reset role;
insert into public.admin_users (user_id, role) values ('00000000-0000-0000-0000-00000000000a', 'curator');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.staff_chats()) = 1, 'куратор видит список чатов');
select pg_temp.check((select unread from public.staff_chats()), 'новое сообщение студента отмечено непрочитанным');
insert into public.chat_messages (student_id, body) values ('00000000-0000-0000-0000-00000000000b', 'Ответ куратора');
update public.student_documents set status = 'correction_required', staff_comment = 'Нужен разворот с фото', file_name = 'взлом';
select pg_temp.check((select count(*) from public.staff_documents(null)) = 1, 'куратор видит документы студентов');
reset role;
select pg_temp.check((select from_staff from public.chat_messages where body = 'Ответ куратора'), 'ответ куратора помечен');
select pg_temp.check((select file_name from public.student_documents) = 'passport.pdf' and (select status::text from public.student_documents) = 'correction_required', 'куратор меняет только статус документа');
select pg_temp.check((select count(*) from public.document_reviews) = 2 and (select comment from public.document_reviews order by id desc limit 1) = 'Нужен разворот с фото' and (select by_staff from public.document_reviews order by id desc limit 1), 'история проверок документа ведётся');
select pg_temp.check((select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-00000000000b' and kind in ('chat', 'document')) = 2, 'студент получил уведомления о сообщении и проверке');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.mark_chat_read();
select public.mark_notifications_read();
select pg_temp.check((select count(*) from public.notifications where read_at is null) = 0, 'уведомления отмечаются прочитанными');
reset role;
delete from public.admin_users where user_id = '00000000-0000-0000-0000-00000000000a';

-- Этап 3: профиль, пункт чек-листа без файла, история проверок видна только владельцу
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
update public.student_profiles set gpa = '4.5 / 5', graduation_year = 2026, preferred_countries = '{IT,HU}', needs_scholarship = true,
  tests = '[{"type":"IELTS","score":"6.5"}]', achievements = '[{"kind":"olympiad","title":"Областная олимпиада по математике"}]' where user_id = auth.uid();
select pg_temp.check((select gpa from public.student_profiles) = '4.5 / 5' and (select jsonb_array_length(tests) from public.student_profiles) = 1, 'студент заполняет расширенный профиль');
select pg_temp.expect_error($$update public.student_profiles set tests = '{"a":1}' where user_id = auth.uid()$$, 'тесты в профиле — только список');
insert into public.student_documents (user_id, category, title) values (auth.uid(), 'language_certificate', 'IELTS');
select pg_temp.check((select status::text from public.student_documents where category = 'language_certificate') = 'missing', 'документ без файла — «нет документа»');
update public.student_documents set storage_path = auth.uid() || '/ielts.pdf', file_name = 'ielts.pdf', mime_type = 'application/pdf', size_bytes = 500 where category = 'language_certificate';
select pg_temp.check((select status::text from public.student_documents where category = 'language_certificate') = 'uploaded', 'после загрузки файла — «загружен»');
select pg_temp.check((select count(*) from public.document_reviews) >= 4, 'студент видит историю своих документов');
select pg_temp.expect_error($$insert into public.student_documents (user_id, category, title) values (auth.uid(), 'universitaly', 'x')$$, 'старые категории документов больше не принимаются');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.document_reviews) = 0, 'чужой студент не видит историю проверок');
reset role;

-- Напоминания о дедлайнах
reset role;
insert into public.admission_deadlines (program_id, academic_year, title_ru, ends_at, status)
  select id, '2027/2028', 'QA подача документов', (current_date + 5)::timestamp at time zone 'Europe/Rome' + interval '12 hours', 'published'
  from public.degree_programs where slug = 'unibo-economics-finance';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.deadline_subscriptions (user_id, deadline_id) select auth.uid(), id from public.admission_deadlines where title_ru = 'QA подача документов';
insert into public.application_tasks (application_id, title, due_date) select id, 'Записаться на тест', current_date + 1 from public.student_applications;
select pg_temp.check((select public.remind_me_now()) = 2, 'студент получает напоминания по подписке и задаче');
select pg_temp.check(exists (select 1 from public.notifications where title = 'Через 5 дней: QA подача документов'), 'текст напоминания о сроке');
select pg_temp.check(exists (select 1 from public.notifications where title = 'Завтра срок: Записаться на тест'), 'напоминание о задаче');
select pg_temp.check((select public.remind_me_now()) = 0, 'повторно не напоминает');
select pg_temp.expect_error($$select public.send_deadline_reminders()$$, 'студент не запускает рассылку для всех');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.deadline_subscriptions) = 0, 'чужие подписки не видны');
reset role;
select pg_temp.check(public.send_deadline_reminders(current_date + 2) = 1, 'следующий порог (3 дня) срабатывает');
select pg_temp.check(exists (select 1 from public.notifications where title = 'Через 3 дня: QA подача документов'), 'русские окончания: 3 дня');
update public.student_profiles set reminders_enabled = false where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.check(public.send_deadline_reminders(current_date + 5) = 0, 'выключенные напоминания не приходят');
select pg_temp.check(public.ru_days(21) = '21 день' and public.ru_days(12) = '12 дней' and public.ru_days(24) = '24 дня', 'склонение дней');

-- Заявки на консультацию
select pg_temp.as_user(null);
insert into public.consultation_requests (name, contact, consent, status, staff_note) values ('Гость', '+77010000000', true, 'closed', 'взлом');
select pg_temp.expect_error($$insert into public.consultation_requests (name, contact, consent) values ('Гость', '+77010000000', false)$$, 'заявка без согласия отклоняется');
insert into public.consultation_requests (name, contact, consent) values ('Гость', '+77010000000', true);
insert into public.consultation_requests (name, contact, consent) values ('Гость', '+77010000000', true);
select pg_temp.expect_error($$insert into public.consultation_requests (name, contact, consent) values ('Гость', '+77010000000', true)$$, 'не больше 3 заявок с одного контакта в сутки');
reset role;
select pg_temp.check((select count(*) from public.consultation_requests where contact = '+77010000000' and status = 'new' and staff_note is null) = 3, 'гость не задаёт статус и заметку');

-- Страны и разделы стран
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from public.countries) = 10, 'гость видит 10 стран');
select pg_temp.check((select count(*) from public.country_sections where country_code = 'FR') >= 5, 'опубликованные разделы Франции видны гостям');
select pg_temp.check((select country_code from public.universities limit 1) = 'IT', 'существующие вузы привязаны к Италии');
select pg_temp.expect_error($$insert into public.countries (code, name_ru, name_en, status) values ('NL', 'Нидерланды', 'Netherlands', 'published')$$, 'гость не добавляет страны');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect_error($$insert into public.country_sections (country_code, key, title_ru, body_ru, status) values ('FR', 'exams', 'Обзор', 'текст', 'published')$$, 'студент не пишет разделы стран');
reset role;
insert into public.countries (code, name_ru, name_en, status) values ('ZZ', 'Тестовая', 'Test', 'published');
insert into public.country_sections (country_code, key, title_ru, body_ru, status) values ('ZZ', 'overview', 'Черновик', 'текст', 'draft');
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from public.country_sections where country_code = 'ZZ') = 0, 'черновики разделов стран не видны гостям');
reset role;

-- Этап 4: тарифы и ограничения на сервере
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from public.plans) = 4, 'гость видит 4 тарифа');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
update public.plans set price_cents = 1 where id = 'plus';
select pg_temp.check((select price_cents from public.plans where id = 'plus') = 500, 'студент не меняет цены');
update public.app_settings set value = 'true' where key = 'enforce_plans';
reset role;
select pg_temp.check((select value from public.app_settings where key = 'enforce_plans') = 'false', 'студент не включает ограничения');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((public.my_billing() ->> 'plan') = 'free' and (public.my_billing() ->> 'enforced') = 'false', 'сводка тарифа: free, ограничения выключены');
select pg_temp.expect_error($$insert into public.entitlements (user_id, plan, source, status) values (auth.uid(), 'max', 'admin', 'active')$$, 'студент не выдаёт себе тариф');
select pg_temp.expect_error($$select public.admin_grant_plan(auth.uid(), 'max', 30, null)$$, 'студент не вызывает выдачу тарифа');
select pg_temp.expect_error($$select public.user_plan(auth.uid())$$, 'user_plan закрыт для клиентов');
reset role;
update public.app_settings set value = 'true' where key = 'enforce_plans';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect_error($$insert into public.saved_universities (user_id, university_id) select auth.uid(), id from public.universities where slug = 'polimi'$$, 'Free: избранное недоступно при включённых ограничениях');
select pg_temp.expect_error($$insert into public.student_documents (user_id, category, title) values (auth.uid(), 'cv', 'x')$$, 'Free: документы недоступны');
select pg_temp.expect_error($$insert into public.chat_messages (student_id, body) values (auth.uid(), 'вопрос')$$, 'Free: чат с куратором недоступен');
select pg_temp.expect_error($$insert into public.monthly_reviews (user_id) values (auth.uid())$$, 'Free: ежемесячная проверка недоступна');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad');
select public.admin_grant_plan('00000000-0000-0000-0000-00000000000b', 'plus', 30, 'тест');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((public.my_billing() ->> 'plan') = 'plus', 'админ выдал Plus на 30 дней');
insert into public.saved_universities (user_id, university_id) select auth.uid(), id from public.universities where slug = 'polimi';
select pg_temp.check(true, 'Plus: избранное доступно');
reset role;
update public.plans set curator_messages_per_month = 1 where id = 'plus';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect_error($$insert into public.chat_messages (student_id, body) values (auth.uid(), 'второй вопрос')$$, 'Plus: месячный лимит сообщений куратору (уже есть сообщение)');
select pg_temp.expect_error($$insert into public.monthly_reviews (user_id) values (auth.uid())$$, 'Plus: ежемесячная проверка недоступна');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ed');
select pg_temp.expect_error($$update public.student_documents set status = 'approved' where user_id = '00000000-0000-0000-0000-00000000000b'$$, 'куратор не проверяет документы студента без Pro');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad');
select public.admin_grant_plan('00000000-0000-0000-0000-00000000000b', 'pro', null, 'тест');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((public.my_billing() ->> 'plan') = 'pro', 'берётся лучший из активных тарифов');
insert into public.monthly_reviews (user_id, student_note, document_ids)
  select auth.uid(), 'проверьте, пожалуйста', array_agg(id) from public.student_documents;
select pg_temp.check((select status from public.monthly_reviews where user_id = auth.uid()) = 'requested', 'Pro: запрос ежемесячной проверки');
select pg_temp.expect_error($$insert into public.monthly_reviews (user_id) values (auth.uid())$$, 'Pro: не больше одной проверки в месяц');
select pg_temp.expect_error($$update public.monthly_reviews set report = '{"summary":"взлом"}' where user_id = auth.uid()$$, 'студент не пишет отчёт куратора');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.monthly_reviews) = 0 and (select count(*) from public.entitlements) = 0 and (select count(*) from public.payments) = 0, 'чужие тарифы, платежи и проверки не видны');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ed');
update public.monthly_reviews set status = 'done', report = '{"summary":"Всё готово","issues":[]}';
update public.student_documents set status = 'approved' where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.check(true, 'Pro: куратор проверяет документы');
reset role;
select pg_temp.check((select report ->> 'summary' from public.monthly_reviews) = 'Всё готово' and (select completed_at from public.monthly_reviews) is not null, 'студент не пишет отчёт, куратор пишет');
select pg_temp.check((select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-00000000000b' and title = 'Отчёт куратора готов') = 1, 'студент получает уведомление об отчёте');
update public.app_settings set value = 'false' where key = 'enforce_plans';
update public.plans set curator_messages_per_month = 5 where id = 'plus';

-- Этап 5: роли, CRM, назначение куратора, обращения в чате -------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000005a', 'super@test.local', '{"full_name":"Супер Админ"}'),
  ('00000000-0000-0000-0000-0000000000cc', 'content@test.local', '{}');
insert into public.admin_users (user_id, role) values
  ('00000000-0000-0000-0000-00000000005a', 'super_admin'),
  ('00000000-0000-0000-0000-0000000000cc', 'content_manager');
update public.student_profiles set full_name = 'Куратор Анна' where user_id = '00000000-0000-0000-0000-0000000000ed';

select pg_temp.as_user('00000000-0000-0000-0000-0000000000cc');
do $$ declare n int; begin
  update public.universities set address = address where slug = 'unibo';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: контент-менеджер не может править каталог'; end if;
  raise notice 'ok  контент-менеджер правит каталог';
end $$;
select pg_temp.check((select count(*) from public.country_sections where country_code = 'ZZ') = 1, 'контент-менеджер видит черновики');
select pg_temp.check((select count(*) from public.student_profiles where user_id <> auth.uid()) = 0 and (select count(*) from public.chat_messages) = 0
  and (select count(*) from public.student_documents) = 0 and (select count(*) from public.student_crm) = 0, 'контент-менеджер не видит данные студентов');
select pg_temp.expect_error($$select * from public.staff_students()$$, 'контент-менеджер не открывает CRM студентов');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad');
select pg_temp.expect_error($$insert into public.admin_users (user_id, role) values ('00000000-0000-0000-0000-00000000000b', 'admin')$$, 'администратор не назначает администраторов');
select pg_temp.expect_error($$delete from public.admin_users where user_id = '00000000-0000-0000-0000-00000000005a' returning 1/0$$, 'администратор не снимает супер-администратора');
select pg_temp.check((select count(*) from public.admin_users where user_id = '00000000-0000-0000-0000-00000000005a') = 1, 'супер-администратор на месте');
select pg_temp.check(public.admin_assign_mentor(array['00000000-0000-0000-0000-00000000000b'::uuid], '00000000-0000-0000-0000-0000000000ed') = 1, 'администратор назначает куратора студенту');
select pg_temp.expect_error($$select public.admin_assign_mentor(array['00000000-0000-0000-0000-00000000000b'::uuid], '00000000-0000-0000-0000-0000000000cc')$$, 'контент-менеджер не может быть куратором студента');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000ed');
select pg_temp.expect_error($$update public.student_crm set mentor_id = '00000000-0000-0000-0000-0000000000ad' where student_id = '00000000-0000-0000-0000-00000000000b'$$, 'куратор не переназначает студентов');
update public.student_crm set next_action = 'Загрузить IELTS', next_action_due = current_date + 7, scholarship_status = 'searching'
  where student_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.check((select next_action from public.staff_students() where user_id = '00000000-0000-0000-0000-00000000000b') = 'Загрузить IELTS'
  and (select mentor_name from public.staff_students() where user_id = '00000000-0000-0000-0000-00000000000b') = 'Куратор Анна', 'CRM: куратор, следующее действие');
select pg_temp.check((select count(*) from public.staff_students() where email like '%admin%' or email like 'editor%') = 0, 'в CRM только студенты');
select pg_temp.check((public.staff_dashboard() ->> 'my_students')::int = 1, 'сводка: мои студенты');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((public.my_mentor() ->> 'name') = 'Куратор Анна', 'студент видит своего куратора');
select pg_temp.check((select count(*) from public.student_crm) = 0, 'студент не видит заметки CRM');
select pg_temp.check((select count(*) from public.notifications where title = 'Вам назначен куратор') = 1, 'студент получает уведомление о кураторе');
insert into public.chat_messages (student_id, body, category) values (auth.uid(), 'Вопрос про визу', 'visa');
select pg_temp.check((select status from public.chat_threads) = 'open' and (select category from public.chat_threads) = 'visa', 'обращение: категория и статус «открыто»');
select pg_temp.expect_error($$insert into public.chat_messages (student_id, body, category) values (auth.uid(), 'x', 'hack')$$, 'неизвестная категория отклоняется');
select pg_temp.expect_error($$select public.staff_set_chat(auth.uid(), 'resolved')$$, 'студент не закрывает обращение сам');

reset role;
select pg_temp.check((select count(*) from public.notifications where title like 'Сообщение от студента%' and user_id = '00000000-0000-0000-0000-0000000000ed') >= 1
  and (select count(*) from public.notifications where title like 'Сообщение от студента%' and created_at > now() - interval '1 minute'
       and user_id in ('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-00000000005a')
       and body = 'Вопрос про визу') = 0, 'сообщение студента уходит только его куратору');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000ed');
insert into public.chat_messages (student_id, body) values ('00000000-0000-0000-0000-00000000000b', 'Ответ куратора');
select pg_temp.check((select status from public.staff_chats() where student_id = '00000000-0000-0000-0000-00000000000b') = 'in_progress', 'ответ куратора: обращение в работе');
select public.staff_set_chat('00000000-0000-0000-0000-00000000000b', 'resolved');
select pg_temp.check((select status from public.staff_chats() where student_id = '00000000-0000-0000-0000-00000000000b') = 'resolved', 'куратор закрывает обращение');

select pg_temp.as_user('00000000-0000-0000-0000-00000000005a');
insert into public.admin_users (user_id, role) values ('00000000-0000-0000-0000-00000000000a', 'admin');
select pg_temp.check((select role::text from public.admin_users where user_id = '00000000-0000-0000-0000-00000000000a') = 'admin', 'супер-администратор назначает администратора');
delete from public.admin_users where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.expect_error($$delete from public.admin_users where user_id = '00000000-0000-0000-0000-00000000005a'$$, 'нельзя удалить последнего супер-администратора');
reset role;

-- Удаление аккаунта каскадно удаляет личные данные
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.delete_my_account();
reset role;
select pg_temp.check((select count(*) from public.saved_universities where user_id = '00000000-0000-0000-0000-00000000000a') = 0 and (select count(*) from public.student_profiles where user_id = '00000000-0000-0000-0000-00000000000a') = 0, 'удаление аккаунта удаляет личные данные');
\echo 'ВСЕ ПРОВЕРКИ RLS ПРОЙДЕНЫ'
