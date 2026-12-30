import { getDb, newId, nowIso, toPlain, withTx } from "@/lib/db";
import { GramatyProvider } from "./gramaty-provider";
import { getActiveRateSnapshot } from "@/lib/store-service";
import type { GoldPriceSnapshot } from "./gold-provider";

let inFlight: Promise<RefreshResult> | null = null;
let lastAttemptAt = 0;

export interface RefreshResult {
  ok: boolean;
  updated: boolean;
  source: string;
  checkedAt?: string;
  sell21Minor?: number;
  error?: string;
}

function karat(s: GoldPriceSnapshot, k: number) {
  return s.karats.find((row) => row.karat === k)!;
}

/**
 * Fetch the latest Egyptian market price and store it as the active
 * rate snapshot. Deduplicated in-process; safe to call from cron and
 * from a stale-read path. Never fabricates prices: on provider failure
 * the previous snapshot stays and ages into stale.
 */
export async function refreshGoldPrices(force = false): Promise<RefreshResult> {
  const now = Date.now();
  if (inFlight) return inFlight;
  if (!force && now - lastAttemptAt < 55_000) {
    return { ok: true, updated: false, source: "gramaty" };
  }
  lastAttemptAt = now;
  inFlight = (async (): Promise<RefreshResult> => {
    try {
      const snapshot = await new GramatyProvider().fetchLatest();
      const db = getDb();
      const prev = toPlain<{ sell_21_minor: number; recorded_at: string; source_name: string; status: string; ounce_usd_cents: number }>(
        db.prepare("SELECT sell_21_minor, recorded_at, source_name, status, ounce_usd_cents FROM rate_snapshots WHERE is_active = 1 ORDER BY sequence_num DESC LIMIT 1").get()
      );
      if (prev && prev.source_name === "gramaty" && prev.recorded_at >= snapshot.checkedAt) {
        return { ok: true, updated: false, source: snapshot.source, checkedAt: snapshot.checkedAt, sell21Minor: karat(snapshot, 21).sellMinor };
      }
      if (prev && prev.sell_21_minor > 0 && prev.status === "live") {
        const jumpPct = Math.abs(karat(snapshot, 21).sellMinor - prev.sell_21_minor) / prev.sell_21_minor;
        if (jumpPct > 0.1) {
          return { ok: false, updated: false, source: snapshot.source, error: `Rejected implausible jump ${(jumpPct * 100).toFixed(1)}% vs previous snapshot` };
        }
      }
      withTx((tx) => {
        const seq = (tx.prepare("SELECT COALESCE(MAX(sequence_num),0) AS m FROM rate_snapshots").get() as { m: number }).m + 1;
        tx.prepare("UPDATE rate_snapshots SET is_active = 0 WHERE is_active = 1").run();
        tx.prepare(
          `INSERT INTO rate_snapshots
           (id, market_code, currency, source_name, status, sell_24_minor, buy_24_minor, sell_21_minor, buy_21_minor, sell_18_minor, buy_18_minor, sell_14_minor, buy_14_minor, pound_sell_minor, pound_buy_minor, ounce_usd_cents, sequence_num, is_active, recorded_at)
           VALUES (?, 'eg', 'EGP', ?, 'live', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
        ).run(
          newId("rate"),
          snapshot.source,
          karat(snapshot, 24).sellMinor, karat(snapshot, 24).buyMinor,
          karat(snapshot, 21).sellMinor, karat(snapshot, 21).buyMinor,
          karat(snapshot, 18).sellMinor, karat(snapshot, 18).buyMinor,
          karat(snapshot, 14).sellMinor, karat(snapshot, 14).buyMinor,
          snapshot.goldPound.sellMinor, snapshot.goldPound.buyMinor,
          // Gramaty has no global ounce price. Preserve the last known
          // positive value; PostgreSQL rejects 0 for this column.
          prev && prev.ounce_usd_cents > 0 ? prev.ounce_usd_cents : 1,
          seq,
          snapshot.checkedAt
        );
        tx.prepare(
          "INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES ('gold_price_source', ?, ?)"
        ).run(
          JSON.stringify({
            source: snapshot.source,
            sourceUrl: snapshot.sourceUrl,
            attributionAr: snapshot.attributionAr,
            attributionEn: snapshot.attributionEn,
            checkedAt: snapshot.checkedAt,
            priceChangedAt: snapshot.priceChangedAt,
            session21k: snapshot.session21k,
            fetchedAt: nowIso(),
          }),
          nowIso()
        );
      });
      return { ok: true, updated: true, source: snapshot.source, checkedAt: snapshot.checkedAt, sell21Minor: karat(snapshot, 21).sellMinor };
    } catch (err) {
      return { ok: false, updated: false, source: "gramaty", error: err instanceof Error ? err.message : "unknown" };
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/**
 * Rate snapshot for server-rendered pages: refreshes first when the active
 * snapshot is demo or stale, so visitors never see placeholder prices while
 * a live Egyptian market price is available.
 */
export async function getFreshRateSnapshot() {
  const current = getActiveRateSnapshot();
  if (current.status === "demo" || current.status === "stale") {
    await refreshGoldPrices();
    return getActiveRateSnapshot();
  }
  return current;
}
