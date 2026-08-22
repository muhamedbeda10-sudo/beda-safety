-- PENDING — not applied yet (held at the user's request until every factory's
-- sheets are in, then all of them are imported together).
--
-- F3 and F4 registers, prepared from the plant's inspection sheets:
--   F3: 51 extinguishers (FE3-01..FE3-57 — 43 in service; FE3-50..FE3-57 are
--       the sheet's "لا تعمل" block, renumbered off the duplicated 42/43 and
--       inserted inactive with no location), 23 hose cabinets (FH3-01..FH3-23),
--       5 alarm/control panels (FP3-1..FP3-5)
--   F4: 65 extinguishers (FE4-01..FE4-65), 30 hose cabinets (FH4-01..FH4-30),
--       4 alarm/control panels (FP4-1..FP4-4)
-- 178 units, 818 checklist items, all monthly and due today.
--
-- Sheet spellings normalised to the app's values: co2→CO2, بودره→بودرة,
-- رغوي/فوم→رغوى, 6كجم/6ك→"6 ك", 2.5/بوصه→"2.5 بوصة"; N/A placeholders empty.
-- The pass/fail marks and the notes column already filled in the sheets are
-- NOT imported — the inspection log stays owned by the app.
with ty as (select id from public.equipment_types order by created_at limit 1),
e3_src (tag, ext_type, capacity, area, myear, serial, active) as (values
  ('FE3-01','بودرة','6 ك','مكتب الأمن','2023','455941',true),
  ('FE3-02','بودرة','6 ك','بجوار مكتب الامن','2023','456486',true),
  ('FE3-03','بودرة','6 ك','غرفة الكمبروسر','2019','790885',true),
  ('FE3-04','بودرة','6 ك','السكرتارية','2023','456394',true),
  ('FE3-05','CO2','10 ك','الإدارة1 مدخل 1','2016','065483',true),
  ('FE3-06','بودرة','6 ك','الإدارة1 مدخل 1','2023','450812',true),
  ('FE3-07','بودرة','6 ك','الإدارة 1 الدور الثاني','2023','456370',true),
  ('FE3-08','بودرة','6 ك','الإدارة 1 الدور الثاني','2019','109041',true),
  ('FE3-09','CO2','10 ك','الإدارة مدخل 2','2008','702852',true),
  ('FE3-10','بودرة','6 ك','الإدارة مدخل 2','2023','456045',true),
  ('FE3-11','بودرة','3 ك','ورشة الصيانة','2017','513734',true),
  ('FE3-12','بودرة','3 ك','ورشة الصيانة','2021','452152',true),
  ('FE3-13','بودرة','6 ك','المخزن','2021','905220',true),
  ('FE3-14','رغوى','45 لتر','منطقة الزيوت','2022','641',true),
  ('FE3-15','رغوى','9 لتر','منطقة الزيوت','2016','613705',true),
  ('FE3-16','بودرة','6 ك','المخزن','2012','388951',true),
  ('FE3-17','بودرة','6 ك','ماكينة التكويع','2021','909326',true),
  ('FE3-18','بودرة','9 ك','ورشة النجارة','2017','703866',true),
  ('FE3-19','بودرة','6 ك','ورشة النجارة','2012','124626',true),
  ('FE3-20','بودرة','6 ك','المكبس 400طن','2018','102731',true),
  ('FE3-21','CO2','6 ك','المكبس 400طن','2010','5299',true),
  ('FE3-22','CO2','10 ك','بجوار الكولدير','2016','064862',true),
  ('FE3-23','بودرة','12 ك','بجوار الكولدير','2022','702960',true),
  ('FE3-24','بودرة','6 ك','امام غرفة تغيير الملابس','2021','005049',true),
  ('FE3-25','بودرة','3 ك','ورشة الاسطمبات','2021','916269',true),
  ('FE3-26','بودرة','6 ك','الإدارة 2 الدور الثاني','2023','456403',true),
  ('FE3-27','بودرة','6 ك','المطعم','2022','711632',true),
  ('FE3-28','رغوى','9 لتر','المطعم','2022','692905',true),
  ('FE3-29','بودرة','6 ك','باب الطوارئ الإدارة 2','2025','516940',true),
  ('FE3-30','بودرة','6 ك','منطقة التدخين','2022','708819',true),
  ('FE3-31','CO2','6 ك','غرفة الطلمبات','2010','11308',true),
  ('FE3-32','بودرة','6 ك','المنشار الكهربائي','2025','453823',true),
  ('FE3-33','بودرة','3 ك','باب صالة الإنتاج الجديد','2022','633330',true),
  ('FE3-34','رغوى','9 لتر','جازباريني 19','2016','113744',true),
  ('FE3-35','بودرة','6 ك','جازباريني 19','2025','454244',true),
  ('FE3-36','CO2','10 ك','جازباريني 19','2016','002519',true),
  ('FE3-37','بودرة','6 ك','جازباريني 19','2022','712019',true),
  ('FE3-38','بودرة','6 ك','جازباريني 19','2026','002581',true),
  ('FE3-39','بودرة','12 ك','جازباريني 40','2025','143342',true),
  ('FE3-40','بودرة','6 ك','جازباريني 40','2025','519542',true),
  ('FE3-41','بودرة','6 ك','جازباريني 40','2025','454075',true),
  ('FE3-42','CO2','6 ك','جازباريني 40','2010','11687',true),
  ('FE3-43','بودرة','6 ك','جازباريني 40','2023','456012',true),
  ('FE3-50','بودرة','6 ك','','2023','456050',false),
  ('FE3-51','بودرة','6 ك','','2018','153605',false),
  ('FE3-52','بودرة','6 ك','','2023','444416',false),
  ('FE3-53','بودرة','6 ك','','2023','455653',false),
  ('FE3-54','بودرة','6 ك','','2023','667730',false),
  ('FE3-55','بودرة','6 ك','','2021','904603',false),
  ('FE3-56','بودرة','1 ك','','2005','414409',false),
  ('FE3-57','بودرة','1 ك','','2013','23285',false)
),
e3 as (
  insert into public.equipment (equipment_type_id, tag_number, name, location, area, frequency,
    inspection_mode, next_due_date, qr_code, category, ext_type, capacity, manufacture_year, serial_no, is_active)
  select ty.id, s.tag, 'طفاية ' || s.ext_type || ' ' || s.capacity, 'F3', s.area, 'monthly', 'checklist',
         current_date, 'EQ-' || upper(substring(md5(random()::text || s.tag) from 1 for 8)),
         'extinguisher', s.ext_type, s.capacity, s.myear, s.serial, s.active
  from e3_src s, ty returning id
),
e3_items as (
  insert into public.equipment_checklist_items (equipment_id, item_text, sort_order)
  select i.id, v.txt, v.ord from e3 i cross join (values ('ضغط الطفاية — Pressure',0),('الضاغط — Operating Lever',1),('القاذف — Nozzle',2),('البدن — Cylinder Body',3)) as v(txt,ord) returning id
),
h3_src (tag, ext_type, capacity, area, myear, serial, active) as (values
  ('FH3-01','مياه','2.5 بوصة','أمام بوابة الأمن','2010','',true),
  ('FH3-02','مياه','2.5 بوصة','بجوار غرفة الكهرباء الداخلية','2009','',true),
  ('FH3-03','مياه','2.5 بوصة','أمام الباب الأوسط','2010','',true),
  ('FH3-04','مياه','2.5 بوصة','أمام غرفة الطلمبات','2010','',true),
  ('FH3-05','مياه','2.5 بوصة','أول الشارع الخلفي','2010','',true),
  ('FH3-06','مياه','2.5 بوصة','خاف ورشة النجارة','2010','',true),
  ('FH3-07','مياه','2.5 بوصة','الشارع الجانبي الخلفي','2010','',true),
  ('FH3-08','مياه','2.5 بوصة','منتصف الشارع الجانبي','2010','',true),
  ('FH3-09','مياه','2.5 بوصة','أمام منطقة الزيوت','2010','',true),
  ('FH3-10','مياه','2.5 بوصة','أخر الشارع الجانبي الخلفي','2010','',true),
  ('FH3-11','مياه','2.5 بوصة','خاف ورشة الصيانة','2010','',true),
  ('FH3-12','مياه','1 بوصة','خلف خط جازباريني 19','1020','',true),
  ('FH3-13','مياه','1 بوصة','بجانب الباب الوسط','2009','',true),
  ('FH3-14','مياه','1 بوصة','بجانب الباب الجديد','2010','',true),
  ('FH3-15','مياه','1 بوصة','امام ورشة الإسطمبات','2023','',true),
  ('FH3-16','مياه','1 بوصة','أمام المصلية','2010','',true),
  ('FH3-17','مياه','1 بوصة','أمام المطعم','2010','',true),
  ('FH3-18','مياه','1 بوصة','أمام الباب الداخلي لولرشة النجارة','2015','',true),
  ('FH3-19','مياه','1 بوصة','مخزن الخامات','2010','',true),
  ('FH3-20','مياه','1 بوصة','مخزن الخامات خلف منطقة الزيوت','2010','',true),
  ('FH3-21','مياه','1 بوصة','أمام ورشة الصيانة','2023','',true),
  ('FH3-22','مياه','1 بوصة','أمام حمام الإدارة','2023','',true),
  ('FH3-23','مياه','1 بوصة','أعلي سلم الإدارة','2023','',true)
),
h3 as (
  insert into public.equipment (equipment_type_id, tag_number, name, location, area, frequency,
    inspection_mode, next_due_date, qr_code, category, ext_type, capacity, manufacture_year, serial_no, is_active)
  select ty.id, s.tag, 'صندوق حريق ' || s.ext_type || ' ' || s.capacity, 'F3', s.area, 'monthly', 'checklist',
         current_date, 'EQ-' || upper(substring(md5(random()::text || s.tag) from 1 for 8)),
         'hose', s.ext_type, s.capacity, s.myear, s.serial, s.active
  from h3_src s, ty returning id
),
h3_items as (
  insert into public.equipment_checklist_items (equipment_id, item_text, sort_order)
  select i.id, v.txt, v.ord from h3 i cross join (values ('الصندوق — Fire Hose Cabinet',0),('الحنفية — Hose Reel Valve',1),('الخرطوم — Fire Hose Reel',2),('اللاواكير — Couplings',3),('الكاوتشات — Rubber Gaskets',4),('القاذف — Nozzle',5)) as v(txt,ord) returning id
),
p3_src (tag, pname, model, area, serial) as (values
  ('FP3-1','Fire Aiarm Control','SIMPLEX 4010 es','مكتب الأمن الإداري','0010531322'),
  ('FP3-2','CO2 Control Panal','C-tec','غرفة المولد',''),
  ('FP3-3','CO2 Control Panal','C-tec','غرفة mdb',''),
  ('FP3-4','CO2 Control Panal','cowtext plu','غرفة الكهرباء العمومية',''),
  ('FP3-5','CO2 Control Panal','C-tec','غرفة عداد الكهرباء','')
),
p3 as (
  insert into public.equipment (equipment_type_id, tag_number, name, location, area, frequency,
    inspection_mode, next_due_date, qr_code, category, model, serial_no)
  select ty.id, s.tag, s.pname, 'F3', s.area, 'monthly', 'checklist', current_date,
         'EQ-' || upper(substring(md5(random()::text || s.tag) from 1 for 8)), 'panel', s.model, s.serial
  from p3_src s, ty returning id
),
p3_items as (
  insert into public.equipment_checklist_items (equipment_id, item_text, sort_order)
  select i.id, v.txt, v.ord from p3 i cross join (values ('إنذار الحريق — Fire Alarm',0),('حساسات غير نظيفة — Detector Dirty',1),('كواسر إنذار — Alarm Call Points',2),('حالة البطارية جيدة — Battery Condition Good',3)) as v(txt,ord) returning id
),
e4_src (tag, ext_type, capacity, area, myear, serial, active) as (values
  ('FE4-01','بودرة','6 ك','امام مكتب السيفتي','2021','965979',true),
  ('FE4-02','بودرة','6 ك','بجوار مكتب المخازن والعيادة','2021','961706',true),
  ('FE4-03','بودرة','6 ك','باب الطؤاري للمخزن رقم 1','2021','962396',true),
  ('FE4-04','بودرة','6 ك','باب الطؤاري للمخزن رقم 2','2021','959118',true),
  ('FE4-05','رغوى','9 ك','غرفة الطلمبات','2022','111770',true),
  ('FE4-06','بودرة','6 ك','غرفة الطلمبات','2025','453798',true),
  ('FE4-07','CO2','6 ك','غرفة الطلمبات','2021','170393',true),
  ('FE4-08','بودرة','9 ك','غرفة الامن الخلفية','2021','900512',true),
  ('FE4-09','بودرة','6 ك','غرفة الميزان','2021','961024',true),
  ('FE4-10','بودرة','6 ك','سلم المبني الاداري رقم 2','2017','639664',true),
  ('FE4-11','بودرة','6 ك','المبني الاداري رقم 2','2019','318692',true),
  ('FE4-12','بودرة','6 ك','بجوار دورة المياة الدور الارضي للمبني الجديد','2018','154146',true),
  ('FE4-13','بودرة','6 ك','امام الورشة','2021','945759',true),
  ('FE4-14','بودرة','50 ك','نهاية ماكينة الجزباريني','2022','2747',true),
  ('FE4-15','بودرة','6 ك','نهاية ماكينة الجزباريني','2021','944634',true),
  ('FE4-16','رغوى','9 ك','نهاية ماكينة الجزباريني','2022','038169',true),
  ('FE4-17','بودرة','6 ك','المقص ماكينة الجزباريني','2021','953409',true),
  ('FE4-18','CO2','6 ك','المكبس ماكينة الجزباريني','2014','172068',true),
  ('FE4-19','بودرة','6 ك','المكبس ماكينة الجزباريني','2021','952383',true),
  ('FE4-20','بودرة','6 ك','بداية ماكينة الجزباريني','2021','909865',true),
  ('FE4-21','CO2','6 ك','بداية قسم اللحام ماكينة 1،2','2021','170875',true),
  ('FE4-22','بودرة','6 ك','بداية قسم اللحام ماكينة 1،2','2021','962690',true),
  ('FE4-23','بودرة','6 ك','منتصف قسم اللحام ماكينة 3.4','2021','960895',true),
  ('FE4-24','بودرة','6 ك','نهاية اللحام بجوار صندوق الحريق','2025','454277',true),
  ('FE4-25','بودرة','50 ك','في منطقة تخزين الكويلات بين ماكينتي استام وجازباريني','2022','2453',true),
  ('FE4-26','رغوى','9 ك','في منطقة تخزين الكويلات بين ماكينتي استام وجازباريني','2022','938133',true),
  ('FE4-27','بودرة','6 ك','ماكينة استام عند الديكولر','2021','951507',true),
  ('FE4-28','بودرة','6 ك','ماكينة استام بداية الدرفلة','2017','790570',true),
  ('FE4-29','CO2','6 ك','ماكينة استام بداية الدرفلة','2014','166048',true),
  ('FE4-30','بودرة','6 ك','خلف ماكينة استام بجوار المكبس','2019','790890',true),
  ('FE4-31','رغوى','9 ك','خلف ماكينة استام بجوار صندوق الحريق','2022','111671',true),
  ('FE4-32','بودرة','6 ك','بداية خط ماكينة استام بجوار صندوق الحريق','2021','959142',true),
  ('FE4-33','بودرة','50 ك','باب التحميل الرئسي امام ماكينة استام','2022','1572',true),
  ('FE4-34','CO2','10 ك','بداية صالة الانتاج بجوار لوحات الكهرباء ومنطقة الشحن','2022','014532',true),
  ('FE4-35','بودرة','6 ك','بداية صالة الانتاج بجوار لوحات الكهرباء ومنطقة الشحن','2022','962860',true),
  ('FE4-36','بودرة','6 ك','بجوار غرفة تغير الملابس من الناحية الدخلية للمصنع','2021','962583',true),
  ('FE4-37','بودرة','50 ك','الدهان امام نفق المعالجة','2022','4115',true),
  ('FE4-38','CO2','6 ك','الدهان بجوار نفق المعالجة من ناحية الحائط الاساسي للمصنع','2021','129328',true),
  ('FE4-39','بودرة','6 ك','الدهان بجوار نفق المعالجة من ناحية الحائط الاساسي للمصنع','2021','942421',true),
  ('FE4-40','بودرة','50 ك','الدهان بجوار راك التخزين رقم 3','2022','1860',true),
  ('FE4-41','بودرة','6 ك','الدهان بجوار كبينة الدهان','2018','155419',true),
  ('FE4-42','بودرة','6 ك','الدهان بجوار راك التخزين رقم 2','2021','962301',true),
  ('FE4-43','بودرة','6 ك','الدهان امام منطقة التنزيل','2021','935569',true),
  ('FE4-44','بودرة','50 ك','الشارع الامامي بجوار منطقة التدخين','2022','2875',true),
  ('FE4-45','بودرة','6 ك','الشارع الامامي بجوار منطقة التدخين','2019','790552',true),
  ('FE4-46','رغوى','9 ك','الشارع الجانبي بجوار منطقة التدخين','2022','048750',true),
  ('FE4-47','رغوى','9 ك','الشارع الجانبي بجوار منطقة التدخين','2022','111795',true),
  ('FE4-48','بودرة','50 ك','بجوار غرفة الضواغط','2022','4146',true),
  ('FE4-49','بودرة','6 ك','الشارع الامامي بجوار باب غرفة الملابس','2021','905573',true),
  ('FE4-50','بودرة','50 ك','الباب الرئسي للمبني الاداري','2022','4174',true),
  ('FE4-51','CO2','10 ك','نقطة حريق غرفة الامن','2016','002585',true),
  ('FE4-52','بودرة','6 ك','نقطة حريق غرفة الامن','2021','904013',true),
  ('FE4-53','رغوى','9 ك','نقطة حريق غرفة الامن','2017','703958',true),
  ('FE4-54','بودرة','50 ك','باب التحميل الرئسي من ناحية الشارع الامامي','2022','2750',true),
  ('FE4-55','بودرة','6 ك','الدور الارضي للمبني الاداري 1','2019','790623',true),
  ('FE4-56','بودرة','6 ك','الدور الارضي للمبني الاداري1','2019','790713',true),
  ('FE4-57','بودرة','6 ك','الدور الاول للمبني الاداري 1 من ناحية الباب الرئسي بجوار المطبخ','2025','519725',true),
  ('FE4-58','بودرة','6 ك','الدور الاول للمبني الاداري 1 من ناحية الباب الرئسي بجوار المطبخ','2025','511189',true),
  ('FE4-59','بودرة','6 ك','الدور الثاني للمبني الاداري 1 بجوار البوفية','2025','511564',true),
  ('FE4-60','بودرة','6 ك','الدور الثاني للمبني الاداري 1 بجوار البوفية','2021','963041',true),
  ('FE4-61','بودرة','6 ك','الدور الثالث بجوار غرفة الاجتماعات','2021','905550',true),
  ('FE4-62','بودرة','6 ك','الدور الثالث امام مكتب ال R&D','2025','451972',true),
  ('FE4-63','بودرة','6 ك','الدور الاول للمبني الاداري 1 من ناحية سلم الطوارئ','2021','959083',true),
  ('FE4-64','بودرة','6 ك','الدور الثاني للمبني الاداري 1 من ناحية سلم الطوارئ','2021','953200',true),
  ('FE4-65','بودرة','6 ك','الدور الثالث للمبني الاداري 1 من ناحية سلم الطوارئ','2021','962514',true)
),
e4 as (
  insert into public.equipment (equipment_type_id, tag_number, name, location, area, frequency,
    inspection_mode, next_due_date, qr_code, category, ext_type, capacity, manufacture_year, serial_no, is_active)
  select ty.id, s.tag, 'طفاية ' || s.ext_type || ' ' || s.capacity, 'F4', s.area, 'monthly', 'checklist',
         current_date, 'EQ-' || upper(substring(md5(random()::text || s.tag) from 1 for 8)),
         'extinguisher', s.ext_type, s.capacity, s.myear, s.serial, s.active
  from e4_src s, ty returning id
),
e4_items as (
  insert into public.equipment_checklist_items (equipment_id, item_text, sort_order)
  select i.id, v.txt, v.ord from e4 i cross join (values ('ضغط الطفاية — Pressure',0),('الضاغط — Operating Lever',1),('القاذف — Nozzle',2),('البدن — Cylinder Body',3)) as v(txt,ord) returning id
),
h4_src (tag, ext_type, capacity, area, myear, serial, active) as (values
  ('FH4-01','مياه','2.5 بوصة','سور المصنع من اتجاه بوابه الامن ناحيه اليمين','','1',true),
  ('FH4-02','مياه','2.5 بوصة','سور المصنع من اتجاه الجانب اليمين','','2',true),
  ('FH4-03','مياه','2.5 بوصة','سور المصنع من اتجاه الجانب اليمين','','3',true),
  ('FH4-04','مياه','2.5 بوصة','سور المصنع من اتجاه الجانب اليمين','','4',true),
  ('FH4-05','مياه','2.5 بوصة','سور المصنع من اتجاه الجانب اليمين','','5',true),
  ('FH4-06','مياه','2.5 بوصة','سور المصنع الخلفى','','6',true),
  ('FH4-07','مياه','2.5 بوصة','سور المصنع الجانبى لغرفه الطلمبات','','7',true),
  ('FH4-08','مياه','2.5 بوصة','سور المصنع الجانبى لغرفه الطلمبات','','8',true),
  ('FH4-09','مياه','2.5 بوصة','سور المصنع الجانبى لغرفه الطلمبات','','9',true),
  ('FH4-10','مياه','2.5 بوصة','سور المصنع الجانبى لغرفه الطلمبات','','10',true),
  ('FH4-11','مياه','2.5 بوصة','سور المصنع الجانبى لغرفه الطلمبات','','11',true),
  ('FH4-12','مياه','2.5 بوصة','سور المصنع الجانبى لغرفه الطلمبات','','12',true),
  ('FH4-13','مياه','2.5 بوصة','امام مبنى الاداره لغرفه المولد','','13',true),
  ('FH4-14','مياه','1 بوصة','صاله الانتاج اول ماكينه الاستام','','14',true),
  ('FH4-15','مياه','1 بوصة','صاله الانتاج جانب ماكينه الاستام','','15',true),
  ('FH4-16','مياه','1 بوصة','صاله الانتاج بين ماكينه الاستام و الجزبرينى','','16',true),
  ('FH4-17','مياه','1 بوصة','نهايه صاله الانتاج بجوار ماكينه الجزبرينى','','17',true),
  ('FH4-18','مياه','1 بوصة','منتصف صاله الانتاج بجوار ماكينه اللحام','','18',true),
  ('FH4-19','مياه','1 بوصة','بدايه صاله الانتاج من ناحيه الدهان بجوار سلم الطوارئ','','19',true),
  ('FH4-20','مياه','1 بوصة','حائط صاله الانتاج بجوار معالجه خط الدهان','','20',true),
  ('FH4-21','مياه','1 بوصة','خلف خط الدهان وبدايه االمخزن','','21',true),
  ('FH4-22','مياه','1 بوصة','دخل المخزن بجوار الباب الرئيسى','','22',true),
  ('FH4-23','مياه','1 بوصة','بجوار باب الطوارئ بالمخزن','','23',true),
  ('FH4-24','مياه','1 بوصة','بجوار باب الطوارئ بالمخزن','','24',true),
  ('FH4-25','مياه','1 بوصة','مبنى الاداره الدور الاول امام المطبخ الباب الرئيسى','','25',true),
  ('FH4-26','مياه','1 بوصة','مبنى الاداره الدور الاول امام المطبخ ناحيه سلم الطوارئ','','26',true),
  ('FH4-27','مياه','1 بوصة','مبني الادارة الدور الثاني امام البوفية','','27',true),
  ('FH4-28','مياه','1 بوصة','مبنى الاداره الدور الثانى امام التويلت','','28',true),
  ('FH4-29','مياه','1 بوصة','مبنى الاداره الدور الثالث امام التويلت','','29',true),
  ('FH4-30','مياه','1 بوصة','مبنى الاداره الدور الثالث امام غرفه الاجتماعات','','30',true)
),
h4 as (
  insert into public.equipment (equipment_type_id, tag_number, name, location, area, frequency,
    inspection_mode, next_due_date, qr_code, category, ext_type, capacity, manufacture_year, serial_no, is_active)
  select ty.id, s.tag, 'صندوق حريق ' || s.ext_type || ' ' || s.capacity, 'F4', s.area, 'monthly', 'checklist',
         current_date, 'EQ-' || upper(substring(md5(random()::text || s.tag) from 1 for 8)),
         'hose', s.ext_type, s.capacity, s.myear, s.serial, s.active
  from h4_src s, ty returning id
),
h4_items as (
  insert into public.equipment_checklist_items (equipment_id, item_text, sort_order)
  select i.id, v.txt, v.ord from h4 i cross join (values ('الصندوق — Fire Hose Cabinet',0),('الحنفية — Hose Reel Valve',1),('الخرطوم — Fire Hose Reel',2),('اللاواكير — Couplings',3),('الكاوتشات — Rubber Gaskets',4),('القاذف — Nozzle',5)) as v(txt,ord) returning id
),
p4_src (tag, pname, model, area, serial) as (values
  ('FP4-1','Fire Alarm control Panal','Simplex 4010es','غرفة الامن','0012064720'),
  ('FP4-2','CO2 control Panal','Context Plus','غرفة كهرباء MDP',''),
  ('FP4-3','CO2 control Panal','Context Plus','غرفة كهرباء عمومية',''),
  ('FP4-4','FM200 control Panal','Context Plus','غرفة ال IT','')
),
p4 as (
  insert into public.equipment (equipment_type_id, tag_number, name, location, area, frequency,
    inspection_mode, next_due_date, qr_code, category, model, serial_no)
  select ty.id, s.tag, s.pname, 'F4', s.area, 'monthly', 'checklist', current_date,
         'EQ-' || upper(substring(md5(random()::text || s.tag) from 1 for 8)), 'panel', s.model, s.serial
  from p4_src s, ty returning id
),
p4_items as (
  insert into public.equipment_checklist_items (equipment_id, item_text, sort_order)
  select i.id, v.txt, v.ord from p4 i cross join (values ('إنذار الحريق — Fire Alarm',0),('حساسات غير نظيفة — Detector Dirty',1),('كواسر إنذار — Alarm Call Points',2),('حالة البطارية جيدة — Battery Condition Good',3)) as v(txt,ord) returning id
)
select (select count(*) from e3) f3_ext, (select count(*) from h3) f3_hose, (select count(*) from p3) f3_pan,
       (select count(*) from e4) f4_ext, (select count(*) from h4) f4_hose, (select count(*) from p4) f4_pan,
       (select count(*) from e3_items)+(select count(*) from h3_items)+(select count(*) from p3_items)
       +(select count(*) from e4_items)+(select count(*) from h4_items)+(select count(*) from p4_items) items;