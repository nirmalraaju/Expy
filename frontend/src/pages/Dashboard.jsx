import { useCallback, useEffect, useState } from "react";
import CategoryChart from "../components/CategoryChart";
import MonthlyChart from "../components/MonthlyChart";
import SummaryCards from "../components/SummaryCards";
import { getSummary } from "../lib/api";

function currentMonthRange() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const today = now.toISOString().slice(0, 10);
  return { start: `${year}-${month}-01`, end: today };
}

export default function Dashboard() {
  const [filters, setFilters] = useState(currentMonthRange);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSummary = useCallback(async (activeFilters) => {
    setLoading(true);
    setError("");
    try {
      const data = await getSummary(activeFilters);
      setSummary(data);
    } catch (err) {
      setError(err.message || "Failed to load dashboard summary.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary(filters);
  }, [filters, loadSummary]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="eyebrow">Financial overview</p>
          <h1>Dashboard</h1>
        </div>
        <div className="quick-filters">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setFilters(currentMonthRange())}
          >
            This Month
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setFilters({ start: "", end: "" })}
          >
            All Time
          </button>
        </div>
      </div>

      <div className="card filter-bar">
        <label className="field">
          <span>From</span>
          <input
            type="date"
            value={filters.start}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, start: e.target.value }))
            }
          />
        </label>

        <label className="field">
          <span>To</span>
          <input
            type="date"
            value={filters.end}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, end: e.target.value }))
            }
          />
        </label>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card muted">Loading dashboard...</div>
      ) : (
        <>
          <SummaryCards summary={summary} />
          <div className="charts-grid">
            <CategoryChart data={summary?.by_category || []} />
            <MonthlyChart data={summary?.by_month || []} />
          </div>
        </>
      )}
    </div>
  );
}
