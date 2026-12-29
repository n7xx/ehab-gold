"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Polls the owner-only status endpoint while a Sandbox payment is processing.
 * The page state changes only when the HMAC-verified webhook has updated the
 * order server-side; redirect query parameters are never trusted.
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
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/payments/paymob/status?orderId=${encodeURIComponent(orderId)}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { uiStatus?: string };
        setChecks((c) => c + 1);
        if (data.uiStatus && data.uiStatus !== "processing") {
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
