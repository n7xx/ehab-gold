export default function Loading() {
  return (
    <div className="container section" aria-busy="true" role="status" aria-label="جار التحميل / Loading">
      <div className="empty-state">
        <span className="eyebrow">EHAB GOLD</span>
        <h1 className="section-title">لحظة واحدة</h1>
        <p>بنجهز القطع والأسعار. دي حالة تحميل، مش قائمة فاضية.</p>
        <p className="text-sm text-muted" lang="en" dir="ltr">Loading pieces and prices. This is a loading state, not an empty list.</p>
        <div className="skeleton skeleton-line" aria-hidden="true" />
        <div className="skeleton skeleton-line short" aria-hidden="true" />
      </div>
    </div>
  );
}
