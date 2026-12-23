-- Польша и Испания: разделы страницы страны; Германия: стоимость, расходы, виза и работа.
-- Гранты и стипендии карточками для всех стран. Дата проверки — 23.12.2026.

update public.countries set
  summary_ru = 'В Польше учатся по Болонской системе: бакалавриат, магистратура, длинная магистратура и докторские школы. Много программ на английском. Подают напрямую в вуз; иностранный аттестат или диплом обычно подтверждает агентство NAWA.',
  source_url = 'https://education.ec.europa.eu/study-in-europe/countries/poland', academic_year = '2027/2028',
  verified_at = '2026-12-23T12:00:00Z', verification_status = 'verified'
where code = 'PL';

update public.countries set
  summary_ru = 'Испания — три цикла (Grado, Máster, Doctorado). Для бакалавриата выпускникам школ вне ЕС нужны омологация аттестата и, в большинстве государственных вузов, аккредитация UNEDasiss с экзаменами PCE. Обучение в государственных вузах — обычно 700–1 700 € в год.',
  source_url = 'https://education.ec.europa.eu/study-in-europe/countries/spain', academic_year = '2027/2028',
  verified_at = '2026-12-23T12:00:00Z', verification_status = 'verified'
where code = 'ES';

create temporary table _sec (country_code text, key text, title_ru text, body_ru text, sort_order int, source_url text, extra_urls text[]);

insert into _sec values
('PL', 'overview', 'Образование в Польше', $b$• Болонская система и кредиты ECTS: бакалавриат (studia I stopnia), магистратура (studia II stopnia), длинная магистратура и докторские школы.
• Много программ на английском — на бакалавриате, магистратуре и в докторантуре.
• Учебный год обычно начинается в октябре.
• Каталог программ — Study Finder на портале ЕС и сайты вузов.$b$, 10,
 'https://education.ec.europa.eu/study-in-europe/countries/poland', '{}'),

('PL', 'admission', 'Как поступить', $b$1. Выберите программу и вуз — критерии приёма у каждого вуза свои.
2. Проверьте требования: образование и язык.
3. Подготовьте документы: дипломы, оценки, копию паспорта, языковой сертификат.
4. Подайте заявку в онлайн-системе вуза до его дедлайна.
5. Получите письмо о зачислении — оно нужно для визы.
6. Оформите легализацию документов, страховку и визу.
Признание аттестата/диплома для поступления — заключение NAWA, если документ не признаётся в Польше автоматически.$b$, 20,
 'https://education.ec.europa.eu/study-in-europe/countries/poland', array['https://www.nawa.gov.pl/en/recognition/recognition-for-academic-purposes/faq-frequently-asked-questions']),

('PL', 'prior_education', 'Признание образования (NAWA)', $b$• Если иностранный аттестат или диплом не признаётся в Польше автоматически, нужно заключение NAWA (Individual Recognition Statement). Заявление — через систему SYRENA, бесплатно; выдают в порядке очереди.
• Для дипломов вузов общее заключение можно сразу сформировать в системе KWALIFIKATOR.
• Для NAWA апостиль и легализация не нужны. Перевод не нужен, если документы на английском, русском, украинском или белорусском; иначе — присяжный перевод.
• Заключение подтверждает право подать документы в вуз, но решение о зачислении принимает вуз (он же может попросить апостиль и перевод).$b$, 30,
 'https://www.nawa.gov.pl/en/recognition/recognition-for-academic-purposes/faq-frequently-asked-questions', '{}'),

('PL', 'tuition', 'Стоимость обучения', $b$Ориентир официального портала ЕС:
• 2 000–12 000 € в год — зависит от программы и вуза;
• от 2 000 € в год — бакалавриат, магистратура и длинная магистратура;
• 3 000 € в год — последипломные программы и научные стажировки;
• 2 000 € в год — подготовительный годовой курс польского языка.
Точную сумму смотрите на сайте вуза.$b$, 50,
 'https://education.ec.europa.eu/study-in-europe/countries/poland', '{}'),

('PL', 'living_costs', 'Расходы на жизнь', $b$• По данным портала ЕС — около 330–430 € в месяц на жильё, еду, транспорт и прочее; в Варшаве дороже.
• Для визы и вида на жительство нужно показать деньги: больше 776 злотых в месяц на человека после оплаты жилья, плюс средства на обратную дорогу и на учёбу.
• Есть студенческие скидки на транспорт и культуру; общежития вузов — самый доступный вариант жилья.$b$, 60,
 'https://education.ec.europa.eu/study-in-europe/countries/poland', array['https://home-affairs.ec.europa.eu/policies/migration-and-asylum/eu-immigration-portal/student-poland_en']),

('PL', 'visa', 'Виза и вид на жительство', $b$• Национальная виза D с пометкой «student» — в консульстве Польши; запись через портал e-Konsulat, заявление подаётся лично. Сбор — 80 €; решение — в течение 30 дней. Виза — до 1 года.
• Документы: паспорт (действителен ещё 3 месяца после визы, 2 чистые страницы, выдан не более 10 лет назад); справка о зачислении; оплата обучения, если оно платное; медстраховка (NFZ или страховка не менее 30 000 €); подтверждение денег.
• Дальше — временный вид на жительство для учёбы (подаётся воеводе до окончания законного пребывания): госпошлина 340 злотых, карта — 100 злотых, первое разрешение — на 15 месяцев.
• Работать во время очной учёбы можно без разрешения на работу.$b$, 80,
 'https://home-affairs.ec.europa.eu/policies/migration-and-asylum/eu-immigration-portal/student-poland_en', '{}'),

('PL', 'scholarships', 'Стипендии', $b$• Программа Банаха (NAWA) — магистратура: бесплатное обучение в государственных вузах и 2 500 злотых в месяц. Граждане 36 стран, в том числе Казахстана и Узбекистана. Приём 2026 года завершён (до 08.05.2026).
• Poland My First Choice (NAWA) — магистратура, для граждан стран из списка призыва.
• Программа им. ген. Андерса — для поляков за рубежом, обучение на польском.
• Программа Лукасевича — для развивающихся стран, кроме Европы и Центральной Азии.
Подробнее — карточки во вкладке «Стипендии».$b$, 90,
 'https://nawa.gov.pl/en/students/foreign-students', array['https://nawa.gov.pl/images/Banach/2026/Banach-2026---Call-for-applications-EN.pdf']),

-- Испания
('ES', 'overview', 'Образование в Испании', $b$• Три цикла по Болонской системе: Grado (бакалавриат), Máster, Doctorado.
• Есть государственные и частные вузы, а также специализированные школы (бизнес, инженерия, искусство).
• Основной язык — испанский; много программ на английском, особенно в магистратуре и докторантуре.
• Учебный год — с сентября/октября по июнь.$b$, 10,
 'https://education.ec.europa.eu/study-in-europe/countries/spain', '{}'),

('ES', 'admission', 'Как поступить', $b$Бакалавриат (выпускники школ вне ЕС):
1. Подайте на омологацию аттестата к испанскому Bachillerato (Министерство образования, посольство Испании или регион). Получите «volante de inscripción condicional».
2. Проверьте требования вуза в сервисе «Información de Universidades» UNEDasiss.
3. Подайте заявку в UNEDasiss и выберите экзамены PCE (до 6 предметов; сессии май–июнь и сентябрь).
4. С аккредитацией UNEDasiss подайте заявку в вузы.
Магистратура и докторантура — заявка напрямую в вуз; дедлайны обычно весной.$b$, 20,
 'https://qinnova-app.uned.es/archivos_publicos/qweb_paginas/16498/informacionviahomologaciondetallada.pdf', array['https://unedasiss.uned.es/informacionUniversidad']),

('ES', 'tuition', 'Стоимость обучения', $b$• Плату в государственных вузах устанавливают регионы: бакалавриат обычно 700–1 700 € в год, магистратура — 1 000–3 500 €.
• Частные вузы — дороже, иногда до 20 000 € в год.$b$, 50,
 'https://education.ec.europa.eu/study-in-europe/countries/spain', '{}'),

('ES', 'living_costs', 'Расходы на жизнь', $b$• Мадрид и Барселона — около 1 000–1 200 € в месяц; небольшие города — 700–900 €.
• Есть студенческие скидки на транспорт.$b$, 60,
 'https://education.ec.europa.eu/study-in-europe/countries/spain', '{}'),

('ES', 'visa', 'Виза и разрешение на пребывание', $b$• Студенческую визу получают в посольстве или консульстве Испании в стране проживания до приезда.
• Нужны: зачисление в официально признанный вуз, деньги на жизнь, учёбу и обратную дорогу, медстраховка, действующий паспорт.
• Разрешение на учёбу выдаётся на срок курса и продлевается ежегодно.
• Работать можно частично — обычно до 30 часов в неделю, если работа совместима с учёбой.
• После учёбы можно получить разрешение на поиск работы на 12 месяцев.$b$, 80,
 'https://home-affairs.ec.europa.eu/policies/migration-and-asylum/eu-immigration-portal/student-spain_en', array['https://education.ec.europa.eu/study-in-europe/countries/spain']),

('ES', 'scholarships', 'Стипендии', $b$• Erasmus+ и Erasmus Mundus (совместные магистратуры, заявки обычно с октября по январь).
• Национальные и региональные стипендии, стипендии вузов — за успехи или по нуждаемости. Сводную информацию публикует SEPIE.
• Сайт стипендий AECID при проверке был на техническом обслуживании — добавим после повторной проверки.$b$, 90,
 'https://education.ec.europa.eu/study-in-europe/countries/spain', array['https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en']),

-- Германия: недостающие разделы
('DE', 'tuition', 'Стоимость обучения', $b$• Большинство государственных вузов не берут плату за бакалавриат и многие магистратуры. Некоторые земли берут плату за второе высшее или за превышение срока учёбы.
• Отдельные магистратуры и онлайн-программы стоят дорого — иногда больше 10 000 € за семестр; частные вузы тоже дороже.
• Сбор uni-assist: 75 € за первую программу семестра, 30 € за каждую следующую.$b$, 50,
 'https://education.ec.europa.eu/study-in-europe/countries/germany', array['https://www.uni-assist.de/en/how-to-apply/plan-your-application/']),

('DE', 'living_costs', 'Расходы на жизнь', $b$• В среднем студенты тратят около 1 150 € в месяц.
• Медицинская страховка обязательна: её показывают при зачислении и при оформлении вида на жительство.
• Сумму, которую нужно подтвердить для визы (блокированный счёт), уточняйте на сайте посольства Германии — официальный портал DAAD с этими данными сейчас недоступен.$b$, 60,
 'https://education.ec.europa.eu/study-in-europe/countries/germany', '{}'),

('DE', 'visa', 'Виза и работа', $b$• Если зачисления ещё нет — виза для поступающего: на 3 месяца, с продлением до 6.
• Документы для визы и поступления: заверенные копии аттестата/дипломов и оценок, фото, копия паспорта, языковые сертификаты.
• Работа для студентов не из ЕС: 140 полных или 280 половинных дней в году либо до 20 часов в неделю; больше — с разрешения. Самозанятость не разрешена.
• После выпуска вид на жительство можно продлить до 18 месяцев для поиска работы по специальности.$b$, 80,
 'https://education.ec.europa.eu/study-in-europe/countries/germany', array['https://home-affairs.ec.europa.eu/policies/migration-and-asylum/eu-immigration-portal/student-germany_en']);

insert into public.country_sections (country_code, key, title_ru, body_ru, sort_order, source_url, extra_urls, academic_year, status, verification_status, verified_at)
select country_code, key, title_ru, body_ru, sort_order, source_url, coalesce(extra_urls, '{}'), '2027/2028', 'published', 'verified', '2026-12-23T12:00:00Z'
from _sec
on conflict (country_code, key) do update set
  title_ru = excluded.title_ru, body_ru = excluded.body_ru, source_url = excluded.source_url,
  extra_urls = excluded.extra_urls, verification_status = excluded.verification_status, verified_at = excluded.verified_at;

-- ─── Гранты и стипендии карточками ────────────────────────────────────────────────
insert into public.scholarships (slug, country_code, organization, name_ru, region, website, description_ru, levels, support_types, status, academic_year, source_url, verified_at, verification_status) values
('fr-eiffel-excellence', 'FR', 'МИД Франции / Campus France', 'Eiffel Excellence', 'national',
 'https://www.campusfrance.org/en/france-excellence-eiffel-scholarship-program',
 'Магистратура (кандидаты до 29 лет) и PhD (до 35 лет). Подаёт французский вуз. Заявки — в Campus France до 06.01.2027; результаты — с 12.04.2027. Стипендиаты правительства Франции освобождаются от платы за обучение.',
 array['master', 'phd'], '{}', 'published', '2027/2028', 'https://www.campusfrance.org/en/france-excellence-eiffel-scholarship-program', '2026-12-23T12:00:00Z', 'verified'),

('de-deutschlandstipendium', 'DE', 'Федеральное правительство Германии и частные спонсоры', 'Deutschlandstipendium', 'national',
 'https://www.deutschlandstipendium.de/deutschlandstipendium/de/services/english/english_node.html',
 '300 € в месяц для сильных студентов любого гражданства, на первом и старших курсах. Подают в свой вуз (участвующий в программе); доход семьи не учитывается. Обычно минимум на 2 семестра, максимум — до конца стандартного срока учёбы.',
 array['bachelor', 'master'], '{}', 'published', '2026/2027', 'https://www.deutschlandstipendium.de/deutschlandstipendium/de/services/english/english_node.html', '2026-12-23T12:00:00Z', 'verified'),

('de-daad', 'DE', 'DAAD', 'Стипендии DAAD', 'national', 'https://www.daad-interim.de/',
 'После кибератаки 17.12.2026 сайты и портал DAAD отключены на время новогодних праздников; заявки подать нельзя, дедлайны до 10 января продлят. Стипендии DAAD для студентов из Центральной Азии добавим после восстановления портала.',
 array['master', 'phd'], '{}', 'published', '2026/2027', 'https://www.daad-interim.de/', '2026-12-23T12:00:00Z', 'needs_review'),

('hu-stipendium-hungaricum', 'HU', 'Правительство Венгрии', 'Stipendium Hungaricum', 'national',
 'https://stipendiumhungaricum.hu/',
 'Бакалавриат, магистратура, одноуровневая магистратура: бесплатное обучение, 43 700 HUF в месяц, общежитие или 40 000 HUF на жильё, медстраховка. Нужно выдвижение от органа своей страны. Подходят граждане Казахстана, Узбекистана, Кыргызстана, Таджикистана, Туркменистана, Азербайджана, Армении, Грузии, Молдовы, Беларуси, России, Украины. Документы — до 15.01.2027, 14:00.',
 array['bachelor', 'master'], '{}', 'published', '2027/2028', 'https://stipendiumhungaricum.hu/wp-content/uploads/2026/12/BA_MA_OTM_Call_for_Applications_2027_28.pdf', '2026-12-23T12:00:00Z', 'verified'),

('cz-government-scholarships', 'CZ', 'Министерство образования Чехии', 'Стипендии правительства Чехии (развивающиеся страны)', 'national',
 'https://msmt.gov.cz/en/scholarships/government-scholarships-developing-countries',
 'Магистратура и докторантура в государственных вузах. Страны на 2027/28: Босния и Герцеговина, Грузия, Украина, Беларусь (демократические силы), Эфиопия, Габон, Мавритания, Замбия, Бангладеш, Камбоджа, Палестина, Гватемала, Гондурас. Казахстана и Узбекистана нет. Приём шёл 21.08–30.09.2026.',
 array['master', 'phd'], '{}', 'published', '2027/2028', 'https://msmt.gov.cz/en/scholarships/government-scholarships-developing-countries', '2026-12-23T12:00:00Z', 'verified'),

('cz-visegrad-scholarship', 'CZ', 'Международный Вишеградский фонд', 'Visegrad Scholarship Programme', 'national',
 'https://www.visegradfund.org/scholarships/',
 'Магистратура и докторантура, до четырёх семестров. Условия и сроки — на сайте фонда.',
 array['master', 'phd'], '{}', 'published', '2027/2028', 'https://studyin.gov.cz/plan-your-studies/scholarships-and-finances', '2026-12-23T12:00:00Z', 'needs_review'),

('pt-fct-phd', 'PT', 'FCT (Fundação para a Ciência e a Tecnologia)', 'Стипендии FCT на PhD', 'national',
 'https://www.study-research.pt/research/',
 'Большинство стипендий на докторантуру в Португалии ежегодно присуждает FCT по всем областям; бывают целевые конкурсы. Исследователю не из ЕС нужна виза исследователя.',
 array['phd'], '{}', 'published', '2027/2028', 'https://www.study-research.pt/research/', '2026-12-23T12:00:00Z', 'needs_review'),

('lv-state-scholarship', 'LV', 'Государство Латвия (Study in Latvia)', 'Государственная стипендия Латвии', 'national',
 'https://www.studyinlatvia.lv/scholarships',
 'Для граждан 39 стран-партнёров. 500 € в месяц (бакалавриат и магистратура, до 10 месяцев), 700 € (PhD, до 11 месяцев). Заранее нужно письмо-подтверждение от латвийского вуза. Приём — с 01.02 по 01.04.2027. Не совмещается с другими грантами.',
 array['bachelor', 'master', 'phd'], '{}', 'published', '2027/2028', 'https://www.studyinlatvia.lv/scholarships', '2026-12-23T12:00:00Z', 'verified'),

('lt-state-master', 'LT', 'Фонд поддержки образовательных обменов Литвы', 'Государственная стипендия Литвы на магистратуру', 'national',
 'https://studyin.lt/scholarships/full-time-master-degree-studies/',
 'Очная магистратура. Призыв 2026: граждане Казахстана, Узбекистана, Армении, Азербайджана, Грузии, Молдовы, Украины и др.; 70 грантов. 592 € в месяц (2026) + оплата обучения в пределах нормы. Срок 2026 года — 20.04.2026 (закрыт).',
 array['master'], '{}', 'published', '2026/2027', 'https://studyin.lt/scholarships/full-time-master-degree-studies/', '2026-12-23T12:00:00Z', 'verified'),

('lt-short-term', 'LT', 'Фонд поддержки образовательных обменов Литвы', 'Стипендия на семестр в Литве', 'national',
 'https://studyin.lt/scholarships/short-term-studies/',
 'Один семестр (до 6 месяцев). Граждане Казахстана, Узбекистана, Армении, Азербайджана, Молдовы, Украины и др.; до 35 мест, не больше 5 на страну. Не для студентов вузов России и Беларуси. Срок 2026 года — 17.04.2026 (закрыт).',
 array['short'], '{}', 'published', '2026/2027', 'https://studyin.lt/scholarships/short-term-studies/', '2026-12-23T12:00:00Z', 'verified'),

('lt-vu-master-waiver', 'LT', 'Вильнюсский университет', 'Освобождение от платы за магистратуру (VU)', 'national',
 'https://www.vu.lt/en/students/services-for-students/finance/tuition-fee-waiver-for-full-time-master-degree-studies',
 '5 полных освобождений от платы за очную магистратуру для граждан не из ЕС/ЕЭЗ. Отбор по баллу и мотивационному собеседованию. Подача на apply.vu.lt до 01.04.2027.',
 array['master'], '{}', 'published', '2027/2028', 'https://www.vu.lt/en/students/services-for-students/finance/tuition-fee-waiver-for-full-time-master-degree-studies', '2026-12-23T12:00:00Z', 'verified'),

('lt-mru-kazakhstan', 'LT', 'Университет Миколаса Ромериса', 'Стипендия для граждан Казахстана (MRU)', 'national',
 'https://www.mruni.eu/en/funding-and-scholarships/',
 'Бакалавриат и магистратура: полная оплата обучения на весь срок. Нужен предварительный отбор Центра международных программ или фонда «Болашак», английский B2, рекомендация преподавателя. Срок 2026 года — 24.07.2026.',
 array['bachelor', 'master'], '{}', 'published', '2026/2027', 'https://studyin.lt/scholarships/', '2026-12-23T12:00:00Z', 'verified'),

('lt-vilnius-tech', 'LT', 'VILNIUS TECH', 'Стипендии VILNIUS TECH для первокурсников', 'national',
 'https://vilniustech.lt/',
 'Первый курс бакалавриата и магистратуры: бесплатное обучение или скидка 50% / 25%. Оценки от 80% (70% для частичной), мотивационное письмо, две рекомендации, английский B2. Срок 2026 года — 20.04.2026.',
 array['bachelor', 'master'], '{}', 'published', '2026/2027', 'https://studyin.lt/scholarships/', '2026-12-23T12:00:00Z', 'verified'),

('pl-banach', 'PL', 'NAWA и МИД Польши', 'Программа Банаха (NAWA)', 'national',
 'https://nawa.gov.pl/en/students/foreign-students',
 'Магистратура на польском или английском (можно с подготовительным годом польского): бесплатное обучение в государственных вузах + 2 500 злотых в месяц (до 12 месяцев в году). Граждане 36 стран, в том числе Казахстана, Узбекистана, Армении, Азербайджана, Грузии, Молдовы, Монголии, Украины. Диплом бакалавра не старше 2024 года, язык B2. Призыв 2026 года закрыт (08.05.2026): 887 заявок, 130 стипендиатов.',
 array['master'], '{}', 'published', '2026/2027', 'https://nawa.gov.pl/images/Banach/2026/Banach-2026---Call-for-applications-EN.pdf', '2026-12-23T12:00:00Z', 'verified'),

('pl-poland-my-first-choice', 'PL', 'NAWA', 'Poland My First Choice', 'national',
 'https://nawa.gov.pl/en/students/foreign-students/poland-my-first-choice-programme/about-the-programme',
 'Стипендия на очную магистратуру в академических вузах Польши для граждан стран из списка призыва. Поступление в вуз — самостоятельно, NAWA не посредник.',
 array['master'], '{}', 'published', '2026/2027', 'https://nawa.gov.pl/en/students/foreign-students/poland-my-first-choice-programme/about-the-programme', '2026-12-23T12:00:00Z', 'needs_review'),

('pl-anders', 'PL', 'NAWA', 'Программа им. ген. Андерса (для поляков за рубежом)', 'national',
 'https://nawa.gov.pl/en/students/foreign-students/the-gen-anders-programme',
 'Для польской диаспоры: бакалавриат, длинная и обычная магистратура на польском языке. Призыв 2026 года объявлен 31.03.2026.',
 array['bachelor', 'master'], '{}', 'published', '2026/2027', 'https://nawa.gov.pl/en/students/foreign-students/the-gen-anders-programme/calls-for-proposals-2026/bachelor-studies/call-for-applications-bachelor-degree', '2026-12-23T12:00:00Z', 'verified')
on conflict (slug) do nothing;

drop table _sec;

-- Итальянские стипендии DSU — для бакалавриата и магистратуры.
update public.scholarships set levels = array['bachelor', 'master'] where country_code = 'IT' and levels = '{}';
