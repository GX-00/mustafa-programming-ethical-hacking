# إعداد ذاكر صح

الموقع يستخدم Supabase لتسجيل الدخول وإدارة أدوار الحسابات وفترات الوصول. لا تفتح الدروس قبل نجاح التحقق من الحساب. تعمل وسائل الدخول عند ضبط عنوان المشروع والمفتاح العام في `supabase-config.js` وإعداد مزودي تسجيل الدخول في لوحة Supabase.

## ربط Supabase

1. أنشئ مشروع Supabase، ثم افتح SQL Editor وشغّل محتوى `supabase-schema.sql`.
2. انسخ Project URL ومفتاح `anon` أو `publishable` إلى `supabase-config.js`:

   ```js
   window.SUPABASE_CONFIG = {
     url: "https://YOUR-PROJECT.supabase.co",
     anonKey: "YOUR-PUBLIC-ANON-KEY",
     auditFunctionUrl: "https://YOUR-PROJECT.supabase.co/functions/v1/login-audit",
   };
   ```

   المفتاح المسموح للمتصفح هو `anon`/`publishable` فقط. لا تضع `service_role` أو أي مفتاح سري في ملفات الموقع.
3. من إعدادات Authentication في Supabase فعّل Google وFacebook والبريد الإلكتروني ورمز الهاتف، وأضف رابط الموقع إلى قائمة Site URL وRedirect URLs. يحتاج تسجيل الهاتف إلى مزود رسائل SMS مضبوط في Supabase.
4. ارفع مجلد `zaker-sah` إلى استضافة HTTPS عامة لتعمل روابط OAuth والرسائل النصية. GitHub Pages يستضيف الواجهة فقط؛ Supabase يحفظ الحسابات والصلاحيات.
5. انشر وظيفة سجل الدخول من مجلد المشروع:

   ```bash
   supabase functions deploy login-audit
   supabase secrets set SUPABASE_SERVICE_ROLE_KEY="YOUR-SERVICE-ROLE-KEY"
   ```

   لا تضع `SUPABASE_SERVICE_ROLE_KEY` في `supabase-config.js` أو أي ملف JavaScript عام؛ تملكه Edge Function فقط.

## ضبط المجانية والاشتراك

تُحتسب أهلية المجانية من وقت قاعدة بيانات Supabase عند إنشاء الحساب؛ من يسجل داخل الفترة المحددة يبقى مجانيًا. المثال التالي للتوضيح فقط؛ استبدل التاريخين بموعد الإطلاق الفعلي قبل فتح التسجيل، مع كتابة المنطقة الزمنية:

```sql
update public.site_settings
set free_registration_starts_at = '2026-12-20 00:00:00+02',
    free_registration_ends_at   = '2026-12-21 00:00:00+02'
where singleton = true;
```

لإنشاء فترة مدفوعة جديدة، أضف الفترة ورقم المحفظة واجعلها الفترة الحالية:

```sql
with new_period as (
  insert into public.access_periods (starts_at, ends_at)
  values ('2026-12-21 00:00:00+02', '2027-01-21 00:00:00+02')
  returning id
)
update public.site_settings
set current_period_id = (select id from new_period),
    wallet_number = 'ضع رقم محفظة اتصالات هنا'
where singleton = true;
```

## الإدارة اليدوية

- بعد إنشاء حساب المالك، أضفه إلى قائمة المدراء من SQL Editor:

  ```sql
  insert into public.admin_users (user_id)
  select id from auth.users where email = 'owner@example.com'
  on conflict do nothing;
  ```
- طلبات المدرسين الجديدة تبقى `pending`. اعتمد المدرس من Table Editor بتغيير `profiles.teacher_status` إلى `approved` بعد التحقق منه.
- راجع الطلبات المعلّقة:

  ```sql
  select id, user_id, period_id, payment_reference, created_at
  from public.payment_requests
  where status = 'pending'
  order by created_at;
  ```

- عند اعتماد طلب، نفّذ التحديثين معًا من SQL Editor، مع استبدال `REQUEST-UUID` بمعرّف الطلب:

  ```sql
  begin;
  with approved_request as (
    update public.payment_requests
    set status = 'approved', reviewed_at = now()
    where id = 'REQUEST-UUID' and status = 'pending'
    returning user_id, period_id
  )
  update public.profiles as profile
  set access_expires_at = greatest(
    coalesce(profile.access_expires_at, '-infinity'::timestamptz),
    period.ends_at
  )
  from approved_request as request
  join public.access_periods as period on period.id = request.period_id
  where profile.user_id = request.user_id;
  commit;
  ```

  عند الرفض، غيّر حالة الطلب إلى `rejected`. لا تعدّل حقول الأهلية أو الوصول من المتصفح.

## سجل الدخول والخصوصية

- لا يُسجل IP أو المتصفح قبل موافقة الحساب المعروضة بعد الاختيار كطالب أو مدرس.
- يظهر السجل الإداري في جدول `login_events` ويحتوي على IP والدولة ومعرّف الجهاز الذي يولده الموقع ونوع المتصفح والمنصة واللغة وحجم الشاشة والمنطقة الزمنية وتاريخ الدخول.
- اسم جهاز الكمبيوتر الفعلي غير متاح للمتصفح بأمان؛ المعرّف المحفوظ ثابت داخل المتصفح ولا يعرّف شخصًا خارج الحساب المرتبط به.
- اقتصر وصول الجدول على المدراء باستخدام سياسات RLS. لا تعرض جدول السجل على صفحات الواجهة ولا ترسل عنوان IP أو موافقات الخصوصية إلى طرف ثالث.
- احتفظ بالسجلات لفترة محددة، وقم بحذف السجلات القديمة عند انتهاء غرض الأمن حسب سياسة الخصوصية التي تنشرها على الموقع.

## حدود فيديوهات YouTube

تظهر الفيديوهات داخل مشغل مضمّن ولا يوجد رابط خروج ظاهر في الصفحة. لكن YouTube لا يوفّر حماية تمنع اكتشاف مصدر الفيديو من أدوات المتصفح أو مشاهدة الفيديو مباشرة؛ تسجيل الدخول في الموقع لا يحوّل فيديو YouTube إلى محتوى خاص.
