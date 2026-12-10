import { useEffect, useState } from "react";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export default function ExpenseForm({
  categories,
  initialExpense,
  onSubmit,
  onCancel,
  saving,
}) {
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(categories[0] || "Food");
  const [merchant, setMerchant] = useState("");
  const [note, setNote] = useState("");
  const [spentOn, setSpentOn] = useState(todayISO());
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (initialExpense) {
      setAmount(String(initialExpense.amount));
      setCategory(initialExpense.category);
      setMerchant(initialExpense.merchant || "");
      setNote(initialExpense.note || "");
      setSpentOn(initialExpense.spent_on || todayISO());
    } else {
      setAmount("");
      setCategory(categories[0] || "Food");
      setMerchant("");
      setNote("");
      setSpentOn(todayISO());
    }
    setFormError("");
  }, [initialExpense, categories]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError("Please enter an amount greater than 0.");
      return;
    }
    if (!category) {
      setFormError("Please select a category.");
      return;
    }

    try {
      await onSubmit({
        amount: parsedAmount,
        category,
        merchant: merchant.trim(),
        note: note.trim(),
        spent_on: spentOn || todayISO(),
      });
      if (!initialExpense) {
        setAmount("");
        setMerchant("");
        setNote("");
        setSpentOn(todayISO());
      }
    } catch (err) {
      setFormError(err.message || "Failed to save expense.");
    }
  };

  return (
    <form className="card form-card" onSubmit={handleSubmit}>
      <div className="card-header">
        <h2>{initialExpense ? "Edit Expense" : "Add Expense"}</h2>
        {initialExpense && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>
        )}
      </div>

      {formError && <div className="alert alert-error">{formError}</div>}

      <div className="form-grid">
        <label className="field">
          <span>Amount</span>
          <input
            type="number"
            step="0.01"
            min="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>Category</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            required
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Date</span>
          <input
            type="date"
            value={spentOn}
            onChange={(e) => setSpentOn(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>Merchant</span>
          <input
            type="text"
            placeholder="e.g. Swiggy, Uber"
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
          />
        </label>

        <label className="field field-wide">
          <span>Note</span>
          <input
            type="text"
            placeholder="Optional description"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving
            ? "Saving..."
            : initialExpense
              ? "Update Expense"
              : "Add Expense"}
        </button>
      </div>
    </form>
  );
}
