# Admin guide

URL: /admin. Create the first owner with:
ADMIN_EMAIL=owner@example.com ADMIN_BOOTSTRAP_PASSWORD='<14+ chars>' npm run bootstrap-admin
Username label: ehabgold_admin (ADMIN_USERNAME). The password is read from the
environment only, never printed or committed; rotate it after first sign-in by
re-running the bootstrap with a new password (revokes sessions).
Roles: admin, pricing, sales, inventory, finance, content, support, customer.
Pricing uses maker-checker; products, orders, bookings/POS, inventory and audit
are managed from the dashboard tabs. Demo accounts exist only in DEMO_MODE.
