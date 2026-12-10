import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function CategoryChart({ data }) {
  return (
    <div className="card chart-card">
      <div className="card-header">
        <h2>Spending by Category</h2>
      </div>
      {!data?.length ? (
        <div className="empty-state">No category data for this range.</div>
      ) : (
        <div className="chart-box">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" vertical={false} />
              <XAxis dataKey="category" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(val) => Number(val).toFixed(2)} cursor={{ fill: "#f1f5f9" }} />
              <Bar dataKey="total" fill="#1e40af" radius={[7, 7, 2, 2]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
