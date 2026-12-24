-- Этап 5: роли из ТЗ. Значения перечисления добавляются отдельной миграцией —
-- PostgreSQL не разрешает использовать новое значение enum в той же транзакции.
--   super_admin      — Super Admin: всё, включая назначение администраторов;
--   admin            — Administrator: всё, кроме назначения администраторов;
--   curator          — Mentor (куратор-наставник): студенты, чаты, документы, каталог;
--   content_manager  — Content Manager: только каталог и контент, без данных студентов.
alter type public.staff_role add value if not exists 'super_admin';
alter type public.staff_role add value if not exists 'content_manager';
