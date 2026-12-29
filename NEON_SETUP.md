# Neon PostgreSQL — Ehab Gold

الحالة: الكود محضر، الاتصال الفعلي واقف على إنشاء قاعدة Neon من المالك. لا ادعاء اتصال إنتاج قبل التحقق.

## الربط من Vercel Marketplace (من غير تعديل كود)
1. Vercel Dashboard ثم مشروع ehab-gold ثم Storage ثم Create Database ثم Neon Postgres.
2. اختر Region قريبة (Frankfurt أو ما يقترحه Vercel) وخطة تناسب الميزانية، واربطها بالمشروع. Vercel هيضيف DATABASE_URL تلقائيا في Env.
3. تأكد أن DATABASE_URL موجود في Production وPreview، ولا تلصقه في الشات أو Git.
4. شغل migrations من db/migrations بالترتيب على القاعدة، ثم seed، ثم bootstrap-admin.
5. تحقق: health check، تسجيل دخول أدمن، إضافة منتج، طلب تجريبي، حجز، ثم Redeploy والتأكد أن البيانات باقية.

## ما هو محضر في الريبو
- db/schema.postgres.sql مخطط كامل، وdb/migrations/001_init.sql.
- env validation في src/lib/env.ts.
- bootstrap: npm run bootstrap-admin بمتغيرات ADMIN_EMAIL وADMIN_BOOTSTRAP_PASSWORD وADMIN_USERNAME=ehabgold_admin.
- طبقة البيانات الحالية SQLite للعرض؛ التبديل الفعلي لPostgres يحتاج تنفيذ طبقة Async واختبارها على قاعدة Neon حقيقية قبل الإطلاق التجاري.
