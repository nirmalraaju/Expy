import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function MonthlyChart({ data }) {
  return (
    <div className="card chart-card">
      <div className="card-header">
        <h2>Spending by Month</h2>
      </div>
      {!data?.length ? (
        <div className="empty-state">No monthly data for this range.</div>
      ) : (
        <div className="chart-box">
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(val) => Number(val).toFixed(2)} />
              <Line
                type="monotone"
                dataKey="total"
                stroke="#059669"
                strokeWidth={3}
                dot={{ r: 4, fill: "#059669", strokeWidth: 2, stroke: "#ffffff" }}
                activeDot={{ r: 6, fill: "#059669", strokeWidth: 3, stroke: "#d1fae5" }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
