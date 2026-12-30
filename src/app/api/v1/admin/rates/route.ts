import { NextRequest, NextResponse } from "next/server";
import { getDb, newId, nowIso, toPlain, withTx, writeAudit } from "@/lib/db";
import { canPerformRole, getSessionUser, requireAuthError } from "@/lib/auth";
import { getActiveRateSnapshot, setSetting } from "@/lib/store-service";
import { RATE_REFRESH_TABLES, durableMutation } from "@/lib/pg-sync";

async function POST_handler(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformRole(user, ["admin", "pricing"])) {
    return NextResponse.json(requireAuthError(user ? "FORBIDDEN" : "UNAUTHORIZED"), { status: user ? 403 : 401 });
  }
  const body = await req.json().catch(() => ({}));
  const db = getDb();

  // Pause / resume pricing toggle
  if (body.action === "toggle_pause") {
    const pause = Boolean(body.paused);
    setSetting("rates_paused", pause);
    writeAudit({
      actorId: user!.id,
      actorRole: user!.role,
      action: pause ? "RATES_PAUSED" : "RATES_RESUMED",
      entityType: "settings",
      entityId: "rates_paused",
      reason: body.reason || "Operational rate control",
      after: { paused: pause },
    });
    return NextResponse.json({ ok: true, paused: pause });
  }

  // Step 1: Propose new rate (Maker)
  if (body.action === "propose") {
    const sell21Egp = Number(body.sell21Egp);
    if (!Number.isFinite(sell21Egp) || sell21Egp < 1000 || sell21Egp > 50000) {
      return NextResponse.json({ code: "INVALID_RATE", messageAr: "قيمة السعر خارج النطاق المنطقي." }, { status: 422 });
    }
    const sell21 = Math.round(sell21Egp * 100);
    const buy21 = sell21 - 4000;
    const sell24 = Math.round((sell21 * 24) / 21);
    const buy24 = sell24 - 4500;
    const sell18 = Math.round((sell21 * 18) / 21);
    const buy18 = sell18 - 3500;
    const sell14 = Math.round((sell21 * 14) / 21);
    const buy14 = sell14 - 3000;
    const id = newId("rprop");
    db.prepare(
      `INSERT INTO rate_proposals (id, proposed_by, sell_21_minor, buy_21_minor, sell_24_minor, buy_24_minor, sell_18_minor, buy_18_minor, sell_14_minor, buy_14_minor, reason, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).run(id, user!.id, sell21, buy21, sell24, buy24, sell18, buy18, sell14, buy14, String(body.reason || "تحديث سعر تجريبي"), nowIso());
    writeAudit({
      actorId: user!.id,
      actorRole: user!.role,
      action: "RATE_PROPOSED",
      entityType: "rate_proposal",
      entityId: id,
      reason: body.reason,
      after: { sell21Minor: sell21 },
    });
    return NextResponse.json({ ok: true, proposalId: id, status: "pending" }, { status: 201 });
  }

  // Step 2: Approve rate proposal (Checker — requires admin role!)
  if (body.action === "approve" && body.proposalId) {
    if (user!.role !== "admin") {
      return NextResponse.json(
        { code: "FORBIDDEN", messageAr: "اعتماد وتفعيل السعر يتطلب صلاحية مدير النظام." },
        { status: 403 }
      );
    }
    const prop = toPlain<{
      id: string;
      proposed_by: string;
      sell_21_minor: number;
      buy_21_minor: number;
      sell_24_minor: number;
      buy_24_minor: number;
      sell_18_minor: number;
      buy_18_minor: number;
      sell_14_minor: number;
      buy_14_minor: number;
      status: string;
    }>(db.prepare("SELECT * FROM rate_proposals WHERE id = ?").get(body.proposalId));
    if (!prop || prop.status !== "pending") {
      return NextResponse.json({ code: "NOT_PENDING" }, { status: 409 });
    }
    if (prop.proposed_by === user!.id) {
      return NextResponse.json(
        { code: "MAKER_CHECKER", messageAr: "لا يمكن اعتماد اقتراحك بنفسك. لازم مدير تاني يعتمده." },
        { status: 403 }
      );
    }
    const prev = getActiveRateSnapshot();
    const newIdRate = newId("rate");
    const now = nowIso();
    withTx((tx) => {
    tx.prepare("UPDATE rate_snapshots SET is_active = 0 WHERE is_active = 1").run();
    tx.prepare(
      `INSERT INTO rate_snapshots
       (id, market_code, currency, source_name, status, sell_24_minor, buy_24_minor, sell_21_minor, buy_21_minor, sell_18_minor, buy_18_minor, sell_14_minor, buy_14_minor, pound_sell_minor, pound_buy_minor, ounce_usd_cents, sequence_num, is_active, recorded_at)
       VALUES (?, 'eg', 'EGP', 'manual-admin', 'live', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      newIdRate,
      prop.sell_24_minor, prop.buy_24_minor,
      prop.sell_21_minor, prop.buy_21_minor,
      prop.sell_18_minor, prop.buy_18_minor,
      prop.sell_14_minor, prop.buy_14_minor,
      prop.sell_21_minor * 8, prop.buy_21_minor * 8,
      1,
      (tx.prepare("SELECT COALESCE(MAX(sequence_num),0) AS m FROM rate_snapshots").get() as { m: number }).m + 1,
      now
    );
    tx.prepare("UPDATE rate_proposals SET status = 'approved', approved_by = ? WHERE id = ?").run(user!.id, prop.id);
    });
    setSetting("rates_paused", false);
    writeAudit({
      actorId: user!.id,
      actorRole: user!.role,
      action: "RATE_APPROVED",
      entityType: "rate_snapshot",
      entityId: newIdRate,
      before: { sell21Minor: prev.sell_21_minor },
      after: { sell21Minor: prop.sell_21_minor },
    });
    return NextResponse.json({ ok: true, activeRateId: newIdRate, sell21Minor: prop.sell_21_minor });
  }

  return NextResponse.json({ code: "INVALID_ACTION" }, { status: 422 });
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args), { refreshTables: [...RATE_REFRESH_TABLES, "rate_proposals"] });
}
