export default function SummaryCards({ summary }) {
  const total = Number(summary?.total || 0);
  const count = Number(summary?.count || 0);
  const topCategory = summary?.by_category?.[0];

  return (
    <div className="stats-grid">
      <div className="card stat-card">
        <div className="stat-top">
          <span className="stat-label">Total spent</span>
          <span className="stat-icon stat-icon-primary" aria-hidden="true">Σ</span>
        </div>
        <strong className="stat-value">{total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
        <span className="stat-sub">In the selected period</span>
      </div>

      <div className="card stat-card">
        <div className="stat-top">
          <span className="stat-label">Transactions</span>
          <span className="stat-icon stat-icon-blue" aria-hidden="true">#</span>
        </div>
        <strong className="stat-value">{count}</strong>
        <span className="stat-sub">Recorded expenses</span>
      </div>

      <div className="card stat-card">
        <div className="stat-top">
          <span className="stat-label">Top category</span>
          <span className="stat-icon stat-icon-green" aria-hidden="true">↗</span>
        </div>
        <strong className="stat-value">
          {topCategory ? topCategory.category : "—"}
        </strong>
        {topCategory && (
          <span className="stat-sub">
            {Number(topCategory.total).toFixed(2)}
          </span>
        )}
      </div>
    </div>
  );
}
