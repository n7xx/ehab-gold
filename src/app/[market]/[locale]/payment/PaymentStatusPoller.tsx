"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Polls the owner-only status endpoint while a Sandbox payment is processing.
 * If the return URL carries Paymob's signed response-callback parameters,
 * they are forwarded once to the reconcile endpoint, which verifies the
 * HMAC server-side before trusting anything (fallback for a missed
 * webhook). Unsigned redirect parameters alone never change the state.
 */
export default function PaymentStatusPoller({
  orderId,
  base,
  active,
}: {
  orderId: string;
  base: string;
  active: boolean;
}) {
  const router = useRouter();
  const [checks, setChecks] = useState(0);

  useEffect(() => {
    if (!active || !orderId) return;
    let cancelled = false;
    // Forward the signed Paymob return parameters once for server-side
    // HMAC verification (reconciliation if the webhook was missed).
    try {
      const q = new URLSearchParams(window.location.search);
      if (q.get("hmac") && q.get("id") && q.get("success") !== null) {
        const params: Record<string, string> = {};
        q.forEach((v, k) => { if (k !== "orderId") params[k] = v; });
        void fetch("/api/payments/paymob/reconcile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId, params }),
        }).catch(() => undefined);
      }
    } catch { /* polling below still applies */ }
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/payments/paymob/status?orderId=${encodeURIComponent(orderId)}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { uiStatus?: string };
        setChecks((c) => c + 1);
        if (data.uiStatus && ["success", "failed", "cancelled"].includes(data.uiStatus)) {
          router.replace(`${base}/payment/${data.uiStatus}?orderId=${encodeURIComponent(orderId)}`);
          router.refresh();
        }
      } catch {
        // Keep polling; a transient network error is not a payment result.
      }
    }, 3000);
    const stop = setTimeout(() => clearInterval(timer), 120_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [active, orderId, base, router]);

  if (!active) return null;
  return (
    <p style={{ color: "var(--ink-muted)", fontSize: 14, marginTop: 16 }}>
      بنتحقق من حالة الدفع من الخادم مباشرة{checks > 0 ? ` (تم التحقق ${checks} مرة)` : ""}…
    </p>
  );
}
