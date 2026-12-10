export default function SummaryCards({ summary }) {
  const total = Number(summary?.total || 0);
  const count = Number(summary?.count || 0);
  const topCategory = summary?.by_category?.[0];

  return (
    <div className="stats-grid">
      <div className="card stat-card">
        <span className="stat-label">Total Spent</span>
        <strong className="stat-value">{total.toFixed(2)}</strong>
      </div>

      <div className="card stat-card">
        <span className="stat-label">Expenses</span>
        <strong className="stat-value">{count}</strong>
      </div>

      <div className="card stat-card">
        <span className="stat-label">Top Category</span>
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
