export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.DATABASE_URL) return; // isolated local development
  const { loadFromPostgres, startPostgresSync } = await import("./lib/pg-sync");
  // Neon is the deployed source of truth. Fail loudly instead of silently
  // falling back to ephemeral SQLite when DATABASE_URL is configured.
  const result = await loadFromPostgres();
  console.info(
    `postgres sync loaded: tables=${result.tables} rows=${result.rows} seeded=${result.seeded}`,
  );
  startPostgresSync();
}
