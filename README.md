# قصر مجوهرات إيهاب وأخواته | EHAB GOLD — منصة التجارة الإلكترونية والحجز متعدد الفروع

بيئة عرض وتشغيل متكاملة لمنصة **EHAB GOLD** مبنية بـ **Next.js (App Router) + TypeScript + Vanilla CSS + SQLite (`node:sqlite` المدمج في Node 22)** مع مطابقة 1:1 لمخطط PostgreSQL الإنتاجي في [`db/schema.postgres.sql`](db/schema.postgres.sql).

> **تنبيه وضع العرض:** تظهر شارة «نسخة تجريبية • المنتجات والأسعار للعرض فقط» بوضوح في كل صفحات المتجر. الدفع الحقيقي معطّل ويُستخدم محاكي دفع محلي آمن.

## التشغيل السريع

```bash
cd /home/antigravity/ehab-gold
npm install
npx tsx src/lib/seed.ts --reset   # يولّد 120 تصميمًا عبر 11 فئة + الأسعار والحسابات التجريبية
npm run dev
```

افتح:
- الواجهة العربية (الافتراضية): `http://localhost:3000/eg/ar`
- الواجهة الإنجليزية: `http://localhost:3000/eg/en`
- سوق التوسع التجريبي (السعودية SAR): `http://localhost:3000/sa/ar`
- لوحة الإدارة المستقلة (RBAC): `http://localhost:3000/admin`
  - تُنشأ بيانات حسابات العرض محليًا في `data/demo-credentials.txt` عند تشغيل الـ seed (بدون كلمات مرور ثابتة في الكود أو الواجهة).

## أوامر البناء والاختبار

```bash
npm run build
npx tsx --test tests/acceptance.test.ts
```

## الوثائق المرفقة
- [`docs/ROUTES.md`](docs/ROUTES.md) — خريطة كل الصفحات والأدوار.
- [`docs/PRICING.md`](docs/PRICING.md) — معادلات التسعير الدقيقة بالقروش وأمثلة التحقق.
- [`docs/DESIGN.md`](docs/DESIGN.md) — نظام الهوية والألوان والخطوط وقواعد الصور والتجاوب.
- [`docs/OPERATIONS.md`](docs/OPERATIONS.md) — إدارة الفرع والحجوزات والتسويات ومشكلات التزامن.
- [`docs/QA.md`](docs/QA.md) — تقرير نتائج الاختبارات الفعلية.
- [`docs/DEMO.md`](docs/DEMO.md) — سيناريو العرض الحي في 7 دقائق.
- [`docs/LAUNCH.md`](docs/LAUNCH.md) — قائمة بوابة الإطلاق الحقيقي والاعتمادات المطلوبة.
- [`docs/openapi.yaml`](docs/openapi.yaml) — عقود API v1.
- [`db/schema.postgres.sql`](db/schema.postgres.sql) — مخطط PostgreSQL الإنتاجي الكامل.
