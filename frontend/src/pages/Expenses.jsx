import { useCallback, useEffect, useState } from "react";
import ConfirmModal from "../components/ConfirmModal";
import ExpenseForm from "../components/ExpenseForm";
import ExpenseTable from "../components/ExpenseTable";
import {
  createExpense,
  deleteExpense,
  getCategories,
  getExpenses,
  updateExpense,
} from "../lib/api";

export default function Expenses() {
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [filters, setFilters] = useState({ start: "", end: "", category: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [editingExpense, setEditingExpense] = useState(null);
  const [expenseToDelete, setExpenseToDelete] = useState(null);

  const loadExpenses = useCallback(async (activeFilters) => {
    setLoading(true);
    setError("");
    try {
      const data = await getExpenses(activeFilters);
      setExpenses(data);
    } catch (err) {
      setError(err.message || "Failed to load expenses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch((err) => setError(err.message || "Failed to load categories."));
  }, []);

  useEffect(() => {
    loadExpenses(filters);
  }, [filters, loadExpenses]);

  const handleSave = async (payload) => {
    setSaving(true);
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.id, payload);
        setEditingExpense(null);
      } else {
        await createExpense(payload);
      }
      await loadExpenses(filters);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!expenseToDelete) return;
    setDeleting(true);
    setError("");
    try {
      await deleteExpense(expenseToDelete.id);
      if (editingExpense?.id === expenseToDelete.id) {
        setEditingExpense(null);
      }
      setExpenseToDelete(null);
      await loadExpenses(filters);
    } catch (err) {
      setError(err.message || "Failed to delete expense.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <h1>Expenses</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <ExpenseForm
        categories={categories}
        initialExpense={editingExpense}
        onSubmit={handleSave}
        onCancel={() => setEditingExpense(null)}
        saving={saving}
      />

      <div className="card filter-bar">
        <label className="field">
          <span>Category</span>
          <select
            value={filters.category}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, category: e.target.value }))
            }
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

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

        <div className="filter-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setFilters({ start: "", end: "", category: "" })}
          >
            Clear
          </button>
        </div>
      </div>

      <ExpenseTable
        expenses={expenses}
        loading={loading}
        onEdit={(exp) => setEditingExpense(exp)}
        onDelete={(exp) => setExpenseToDelete(exp)}
      />

      <ConfirmModal
        open={Boolean(expenseToDelete)}
        title="Delete Expense"
        message={
          expenseToDelete
            ? `Delete ${expenseToDelete.category} expense of ${Number(expenseToDelete.amount).toFixed(2)} ${expenseToDelete.currency} on ${expenseToDelete.spent_on}?`
            : ""
        }
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setExpenseToDelete(null)}
      />
    </div>
  );
}
