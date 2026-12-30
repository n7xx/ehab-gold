import { getDb, newId, nowIso, toPlain, withTx } from "@/lib/db";
import { GramatyProvider } from "./gramaty-provider";
import {
  getActiveRateSnapshot,
  getGoldPriceSourceMeta,
  isSandboxRateMode,
} from "@/lib/store-service";
import {
  RATE_REFRESH_THROTTLE_MS,
  isRealRateSource,
  refreshThrottledByMeta,
  shouldRefreshRate,
  type GoldPriceSourceMeta,
} from "@/lib/gold-rate";
import {
  RATE_REFRESH_TABLES,
  ensurePostgresLoaded,
  flushToPostgres,
  isInsideSerializedBoundary,
  refreshTablesFromPostgres,
  runSerializedBoundary,
} from "@/lib/pg-sync";
import type { GoldPriceSnapshot } from "./gold-provider";

let inFlight: Promise<RefreshResult> | null = null;
let freshInFlight: Promise<ReturnType<typeof getActiveRateSnapshot>> | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("gold rate refresh timed out")), ms)),
  ]);
}
let lastAttemptAt = 0;

export interface RefreshResult {
  ok: boolean;
  updated: boolean;
  source: string;
  checkedAt?: string;
  priceChangedAt?: string | null;
  sell21Minor?: number;
  error?: string;
}

function karat(s: GoldPriceSnapshot, k: number) {
  return s.karats.find((row) => row.karat === k)!;
}

/** Neon first: load once, then reload rate/settings so no decision uses a stale copy. */
let lastRateTableRefreshAt = 0;
async function refreshRateTablesFromNeon(): Promise<void> {
  await ensurePostgresLoaded();
  if (Date.now() - lastRateTableRefreshAt < 20_000) return;
  lastRateTableRefreshAt = Date.now();
  await refreshTablesFromPostgres(RATE_REFRESH_TABLES);
}

function writeSourceMeta(snapshot: GoldPriceSnapshot): void {
  const meta: GoldPriceSourceMeta = {
    source: snapshot.source,
    sourceUrl: snapshot.sourceUrl,
    attributionAr: snapshot.attributionAr,
    attributionEn: snapshot.attributionEn,
    checkedAt: snapshot.checkedAt,
    priceChangedAt: snapshot.priceChangedAt,
    session21k: snapshot.session21k,
    fetchedAt: nowIso(),
  };
  getDb()
    .prepare(
      "INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES ('gold_price_source', ?, ?)",
    )
    .run(JSON.stringify(meta), nowIso());
}

/**
 * Fetch the latest Egyptian market price, store it as the active rate
 * snapshot and flush it durably to Neon before reporting success.
 * Deduplicated in-process and throttled across instances via the persisted
 * fetchedAt meta (Gramaty allows one request per minute). Never fabricates
 * prices: on provider/flush failure the previous snapshot stays and ages
 * into stale, and the local live row is preserved against Neon reloads.
 */
export async function refreshGoldPrices(force = false): Promise<RefreshResult> {
  if (isSandboxRateMode()) {
    return { ok: true, updated: false, source: "sandbox-fixture" };
  }
  if (inFlight) {
    // A caller already holding the serialized boundary must not join an
    // in-flight refresh whose boundary sections may be queued behind it
    // (deadlock). Serve the current snapshot; stale/demo stays blocked.
    if (isInsideSerializedBoundary()) return { ok: true, updated: false, source: "gramaty" };
    return inFlight;
  }
  const now = Date.now();
  if (!force && now - lastAttemptAt < RATE_REFRESH_THROTTLE_MS) {
    return { ok: true, updated: false, source: "gramaty" };
  }
  lastAttemptAt = now;
  inFlight = (async (): Promise<RefreshResult> => {
    try {
      const throttled = await runSerializedBoundary(async () => {
        await refreshRateTablesFromNeon();
        return !force && refreshThrottledByMeta(getGoldPriceSourceMeta());
      });
      if (throttled) return { ok: true, updated: false, source: "gramaty" };

      const snapshot = await new GramatyProvider().fetchLatest();

      return await runSerializedBoundary(async (): Promise<RefreshResult> => {
        await refreshRateTablesFromNeon();
        const db = getDb();
        const prev = toPlain<{
          sell_21_minor: number;
          recorded_at: string;
          source_name: string;
          status: string;
          ounce_usd_cents: number;
        }>(
          db
            .prepare(
              "SELECT sell_21_minor, recorded_at, source_name, status, ounce_usd_cents FROM rate_snapshots WHERE is_active = 1 ORDER BY recorded_at DESC, sequence_num DESC LIMIT 1",
            )
            .get(),
        );
        if (prev && prev.source_name === "gramaty" && prev.recorded_at >= snapshot.checkedAt) {
          writeSourceMeta(snapshot);
          await flushToPostgres();
          return {
            ok: true,
            updated: false,
            source: snapshot.source,
            checkedAt: snapshot.checkedAt,
            priceChangedAt: snapshot.priceChangedAt,
            sell21Minor: karat(snapshot, 21).sellMinor,
          };
        }
        if (
          prev &&
          prev.sell_21_minor > 0 &&
          isRealRateSource(prev.source_name) &&
          Date.now() - new Date(prev.recorded_at).getTime() < 60 * 60_000
        ) {
          const jumpPct =
            Math.abs(karat(snapshot, 21).sellMinor - prev.sell_21_minor) / prev.sell_21_minor;
          if (jumpPct > 0.1) {
            return {
              ok: false,
              updated: false,
              source: snapshot.source,
              error: `Rejected implausible jump ${(jumpPct * 100).toFixed(1)}% vs previous snapshot`,
            };
          }
        }
        withTx((tx) => {
          const seq =
            (tx.prepare("SELECT COALESCE(MAX(sequence_num),0) AS m FROM rate_snapshots").get() as { m: number }).m + 1;
          tx.prepare("UPDATE rate_snapshots SET is_active = 0 WHERE is_active = 1").run();
          tx.prepare(
            `INSERT INTO rate_snapshots
             (id, market_code, currency, source_name, status, sell_24_minor, buy_24_minor, sell_21_minor, buy_21_minor, sell_18_minor, buy_18_minor, sell_14_minor, buy_14_minor, pound_sell_minor, pound_buy_minor, ounce_usd_cents, sequence_num, is_active, recorded_at)
             VALUES (?, 'eg', 'EGP', ?, 'live', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          ).run(
            newId("rate"),
            snapshot.source,
            karat(snapshot, 24).sellMinor, karat(snapshot, 24).buyMinor,
            karat(snapshot, 21).sellMinor, karat(snapshot, 21).buyMinor,
            karat(snapshot, 18).sellMinor, karat(snapshot, 18).buyMinor,
            karat(snapshot, 14).sellMinor, karat(snapshot, 14).buyMinor,
            snapshot.goldPound.sellMinor, snapshot.goldPound.buyMinor,
            // Gramaty publishes no global ounce price and the UI hides it;
            // the column only needs a schema-valid positive placeholder.
            1,
            seq,
            snapshot.checkedAt,
          );
        });
        writeSourceMeta(snapshot);
        await flushToPostgres();
        return {
          ok: true,
          updated: true,
          source: snapshot.source,
          checkedAt: snapshot.checkedAt,
          priceChangedAt: snapshot.priceChangedAt,
          sell21Minor: karat(snapshot, 21).sellMinor,
        };
      });
    } catch (err) {
      lastAttemptAt = 0;
      return {
        ok: false,
        updated: false,
        source: "gramaty",
        error: err instanceof Error ? err.message : "unknown",
      };
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/**
 * Rate snapshot for server-rendered pages and pricing APIs: Neon loaded and
 * rate/settings refreshed first, then a Gramaty pull when the active rate is
 * demo, stale, or its last provider check is more than a few minutes old.
 */
export async function getFreshRateSnapshot() {
  if (isSandboxRateMode()) return getActiveRateSnapshot();
  // Layout and page render concurrently and both ask for the rate: share
  // one in-flight resolution instead of queueing duplicate Neon refreshes.
  if (freshInFlight) return freshInFlight;
  freshInFlight = (async () => {
    try {
      await withTimeout(runSerializedBoundary(refreshRateTablesFromNeon), 12_000);
    } catch (err) {
      console.error("gold rate table refresh failed", err);
      return getActiveRateSnapshot();
    }
    const current = getActiveRateSnapshot();
    if (shouldRefreshRate(current, getGoldPriceSourceMeta())) {
      // A slow provider/Neon flush must never hang a page render: serve the
      // current snapshot (stale/demo stays labelled and quote-blocked).
      await withTimeout(refreshGoldPrices(), 15_000).catch((err) =>
        console.error("gold rate refresh failed", err),
      );
      return getActiveRateSnapshot();
    }
    return current;
  })().finally(() => { freshInFlight = null; });
  return freshInFlight;
}
