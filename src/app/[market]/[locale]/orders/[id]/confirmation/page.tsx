import Link from "next/link";
import { CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { getDb, toPlain, toPlainList } from "@/lib/db";
import { getOwnerToken, getSessionUser } from "@/lib/auth";
import { formatGrams, formatMarketTime, formatMoney, getLocale, getMarket } from "@/lib/format";
import { refreshTablesFromPostgres, PAYMENT_REFRESH_TABLES } from "@/lib/pg-sync";

export const dynamic = "force-dynamic";

export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ market: string; locale: string; id: string }>;
}) {
  const { market: mCode, locale: lCode, id } = await params;
  const market = getMarket(mCode);
  const locale = getLocale(lCode);
  const isAr = locale === "ar";
  const base = `/${market.code}/${locale}`;

  await refreshTablesFromPostgres(PAYMENT_REFRESH_TABLES).catch(() => undefined);
  const db = getDb();
  const order = toPlain<Record<string, unknown>>(
    db.prepare("SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1").get(id, id)
  );
  const ownerToken = await getOwnerToken();
  const sessionUser = await getSessionUser();
  const isStaff = sessionUser && ["admin", "sales", "finance"].includes(sessionUser.role);
  const ownsOrder = order && ownerToken && order.owner_token === ownerToken;
  if (order && !ownsOrder && !isStaff) {
    return (
      <div className="container section">
        <div className="empty-state">
          <h1 className="section-title">{isAr ? "تفاصيل الطلب خاصة بصاحبه" : "Order details are private"}</h1>
          <p>{isAr ? "افتحي الرابط من نفس المتصفح اللي عملتي منه الطلب، أو تتبعي برقم الطلب ورقم الهاتف." : "Open this link from the browser used to order, or track with order number and phone."}</p>
          <Link href={`${base}/track`} className="btn btn-dark btn-lg">{isAr ? "تتبع الطلب" : "Track order"}</Link>
        </div>
      </div>
    );
  }
  if (!order) {
    return (
      <div className="container section">
        <div className="panel">
          <h1>{isAr ? "الطلب غير موجود" : "Order Not Found"}</h1>
          <Link href={`${base}/track`} className="btn btn-dark btn-sm">{isAr ? "تتبع برقم الطلب" : "Track Order"}</Link>
        </div>
      </div>
    );
  }
  const lines = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT * FROM order_lines WHERE order_id = ?").all(String(order.id))
  );

  const isPaid = order.payment_status === "captured";
  const isPending = order.payment_status === "pending" || order.payment_status === "needs_review";

  return (
    <div className="container section-tight" style={{ maxWidth: 820 }}>
      <div className="panel">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
          <div className="flex items-center gap-3">
            {isPaid ? <CheckCircle2 size={34} color="#17634C" /> : isPending ? <Clock size={34} color="#8F5A10" /> : <AlertCircle size={34} color="#982F37" />}
            <div>
              <h1 style={{ fontSize: "1.55rem", margin: 0 }}>
                {isPaid
                  ? isAr ? "تم تأكيد طلبك وإصدار فاتورة نسخة العرض" : "Order Confirmed and Demonstration Invoice Issued"
                  : isPending
                  ? isAr ? "بنتأكد من الدفع — ما تدفعش مرة تانية" : "Payment Under Verification"
                  : isAr ? `حالة الطلب: ${order.payment_status}` : `Payment status: ${order.payment_status}`}
              </h1>
              <div className="text-sm text-muted">
                {isAr ? "رقم الطلب:" : "Order:"} <bdi className="tabular font-bold">{String(order.order_number)}</bdi>
                {Boolean(order.invoice_number) && (
                  <> • {isAr ? "الفاتورة:" : "Invoice:"} <bdi className="tabular font-bold">{String(order.invoice_number)}</bdi></>
                )}
              </div>
            </div>
          </div>
          <span className="badge badge-gold">{isAr ? "نسخة عرض" : "Demonstration"}</span>
        </div>

        <p className="text-xs text-muted mb-4">
          {isAr ? "تاريخ الإصدار:" : "Created:"} {formatMarketTime(String(order.created_at), locale)} • {isAr ? "الاستلام:" : "Fulfillment:"} {order.fulfillment_method === "pickup" ? (isAr ? "استلام من فرع السيوف" : "El-Seyouf Pickup") : (isAr ? "توصيل مؤمّن" : "Insured Delivery")}
        </p>

        <div className="data-table-wrap mb-4">
          <table className="data-table">
            <thead>
              <tr>
                <th>{isAr ? "القطعة" : "Item"}</th>
                <th>{isAr ? "الوزن الصافي" : "Billable Wt"}</th>
                <th>{isAr ? "المعدن" : "Metal"}</th>
                <th>{isAr ? "المصنعية" : "Workmanship"}</th>
                <th>{isAr ? "الإجمالي الثابت" : "Locked Total"}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={String(l.id)}>
                  <td className="font-semibold">{isAr ? String(l.title_ar) : String(l.title_en)} ({String(l.karat)}K)</td>
                  <td className="tabular">{formatGrams(Number(l.billable_micro_grams), locale)}</td>
                  <td className="tabular">{formatMoney(Number(l.metal_minor), locale)}</td>
                  <td className="tabular">{formatMoney(Number(l.workmanship_minor), locale)}</td>
                  <td className="tabular font-bold">{formatMoney(Number(l.line_total_minor), locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel-ivory text-sm flex-col gap-2">
          <div className="flex justify-between font-bold text-lg">
            <span>{isAr ? "إجمالي الفاتورة الثابت" : "Immutable Invoice Total"}</span>
            <bdi className="tabular">{formatMoney(Number(order.total_minor), locale)}</bdi>
          </div>
          {Number(order.deposit_applied_minor) > 0 && (
            <div className="flex justify-between text-emerald">
              <span>{isAr ? "عربون مطبّق" : "Deposit Applied"}</span>
              <bdi className="tabular">−{formatMoney(Number(order.deposit_applied_minor), locale)}</bdi>
            </div>
          )}
          <div className="flex justify-between font-bold text-gold">
            <span>{isAr ? "المتبقي / المسدد" : "Net Due / Paid"}</span>
            <bdi className="tabular">{formatMoney(Number(order.remaining_due_minor), locale)}</bdi>
          </div>
        </div>

        <div className="flex gap-3 mt-6 flex-wrap no-print">
          <Link href={`${base}/account`} className="btn btn-dark">{isAr ? "حسابي وطلباتي" : "My Orders"}</Link>
          <Link href={`${base}/shop`} className="btn btn-outline">{isAr ? "متابعة التسوق" : "Continue Shopping"}</Link>
        </div>
      </div>
    </div>
  );
}
