export default function ExpenseTable({ expenses, loading, onEdit, onDelete }) {
  if (loading) {
    return <div className="card muted">Loading expenses...</div>;
  }

  if (!expenses.length) {
    return (
      <div className="card empty-state">
        No expenses found for the current filters.
      </div>
    );
  }

  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Merchant</th>
            <th>Category</th>
            <th className="num">Amount</th>
            <th>Note</th>
            <th className="actions-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {expenses.map((exp) => (
            <tr key={exp.id}>
              <td>{exp.spent_on}</td>
              <td>{exp.merchant || "—"}</td>
              <td>
                <span className="badge">{exp.category}</span>
              </td>
              <td className="num">
                {Number(exp.amount).toFixed(2)} {exp.currency}
              </td>
              <td>{exp.note || "—"}</td>
              <td className="actions-col">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onEdit(exp)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => onDelete(exp)}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
