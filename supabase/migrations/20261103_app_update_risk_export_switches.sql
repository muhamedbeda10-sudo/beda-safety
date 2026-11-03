-- Announce this round of risk-register changes in the app's "What's new" panel.
-- Applied to the live project on 2026-11-03, after the three risk migrations of
-- 20261101 / 20261103 / 20261104. Safe to run again: it adds the note only once.

insert into public.app_updates (released_on, title, body, is_published, created_by)
select date '2026-11-03',
       'الريسك: عربي/إنجليزي، تصدير PDF وExcel، وتشغيل/إيقاف الخطوات',
       E'• سويتش لغة في صفحات الريسك: English أو عربي أو الاتنين مع بعض.\n• زرار "Export (PDF / Excel)" بيطلع التقييم بنفس شكل فورم F-HSE-01-01 والماتريكس تحته، وبيتطبع في ورقة A4 واحدة.\n• حقلين جداد في كل خطر: فئة الخطر (S/H/E/L) ونوع وسيلة التحكم (G إلى L) لكل إجراء.\n• كل خطوة وكل خطر عليهم سويتش تشغيل/إيقاف: المقفول بيختفي من الطباعة والإكسيل والتقييم من غير ما يتمسح، وترجّعه بضغطة.',
       true,
       (select id from public.profiles where role in ('owner', 'admin') order by created_at limit 1)
where not exists (
  select 1 from public.app_updates
  where title = 'الريسك: عربي/إنجليزي، تصدير PDF وExcel، وتشغيل/إيقاف الخطوات'
);
