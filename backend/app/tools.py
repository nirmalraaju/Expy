"""LangChain tools used by the expense tracker assistant."""

from datetime import date
import json
from typing import Any

from langchain_core.tools import tool

from . import rag
from .config import CATEGORIES, DEFAULT_CURRENCY
from .db import get_db


@tool
def add_expense(
    amount: float,
    category: str,
    merchant: str = "",
    note: str = "",
    spent_on: str | None = None,
) -> str:
    """Add a new personal expense to the SQLite database.

    Args:
        amount: Positive expense amount in the configured currency.
        category: Expense category. Must be one of: Food, Transport, Rent, Utilities, Shopping, Health, Entertainment, Travel, Other.
        merchant: Optional merchant or store name.
        note: Optional short note describing the expense.
        spent_on: Optional ISO date YYYY-MM-DD. Defaults to today's date if omitted.
    """
    try:
        if amount is None or float(amount) <= 0:
            return "Error: amount must be greater than 0."

        clean_category = (category or "").strip()
        if clean_category not in CATEGORIES:
            return (
                f"Error: invalid category '{category}'. "
                f"Valid categories are: {', '.join(CATEGORIES)}."
            )

        if spent_on is None or str(spent_on).strip() == "":
            iso_date = date.today().isoformat()
        else:
            iso_date = date.fromisoformat(str(spent_on).strip()).isoformat()

        clean_merchant = (merchant or "").strip()
        clean_note = (note or "").strip()

        with get_db() as conn:
            cursor = conn.execute(
                """
                INSERT INTO expenses (amount, currency, category, merchant, note, spent_on)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    float(amount),
                    DEFAULT_CURRENCY,
                    clean_category,
                    clean_merchant,
                    clean_note,
                    iso_date,
                ),
            )
            new_id = cursor.lastrowid

        merchant_part = f" at {clean_merchant}" if clean_merchant else ""
        return (
            f"Saved expense #{new_id}: {float(amount):.2f} {DEFAULT_CURRENCY} "
            f"in {clean_category}{merchant_part} on {iso_date}."
        )
    except ValueError as exc:
        return f"Error: invalid date format ({exc}). Use YYYY-MM-DD."
    except Exception as exc:
        return f"Error adding expense: {exc}"


@tool
def query_expenses(
    start_date: str,
    end_date: str,
    category: str | None = None,
) -> str:
    """Query expenses and SQL-computed totals between start_date and end_date (inclusive).

    Args:
        start_date: Inclusive start date in YYYY-MM-DD format.
        end_date: Inclusive end date in YYYY-MM-DD format.
        category: Optional category filter from the allowed categories list.
    """
    try:
        start_iso = date.fromisoformat(start_date.strip()).isoformat()
        end_iso = date.fromisoformat(end_date.strip()).isoformat()

        conditions = ["spent_on >= ?", "spent_on <= ?"]
        params: list[Any] = [start_iso, end_iso]

        if category is not None and category.strip() != "":
            clean_cat = category.strip()
            if clean_cat not in CATEGORIES:
                return (
                    f"Error: invalid category '{category}'. "
                    f"Valid categories are: {', '.join(CATEGORIES)}."
                )
            conditions.append("category = ?")
            params.append(clean_cat)

        where_sql = f"WHERE {' AND '.join(conditions)}"

        with get_db() as conn:
            totals = conn.execute(
                f"""
                SELECT COALESCE(ROUND(SUM(amount), 2), 0.0) AS grand_total,
                       COUNT(*) AS count
                FROM expenses
                {where_sql}
                """,
                params,
            ).fetchone()

            by_category = conn.execute(
                f"""
                SELECT category,
                       ROUND(SUM(amount), 2) AS total,
                       COUNT(*) AS count
                FROM expenses
                {where_sql}
                GROUP BY category
                ORDER BY total DESC, category ASC
                """,
                params,
            ).fetchall()

            recent_rows = conn.execute(
                f"""
                SELECT id, spent_on, amount, currency, category,
                       COALESCE(merchant, '') AS merchant
                FROM expenses
                {where_sql}
                ORDER BY spent_on DESC, id DESC
                LIMIT 20
                """,
                params,
            ).fetchall()

        payload = {
            "currency": DEFAULT_CURRENCY,
            "start_date": start_iso,
            "end_date": end_iso,
            "grand_total": float(totals["grand_total"]),
            "count": int(totals["count"]),
            "by_category": [dict(row) for row in by_category],
            "recent_expenses": [dict(row) for row in recent_rows],
        }
        return json.dumps(payload, ensure_ascii=False)
    except ValueError as exc:
        return f"Error: invalid date format ({exc}). Use YYYY-MM-DD."
    except Exception as exc:
        return f"Error querying expenses: {exc}"


@tool
def search_documents(query: str) -> str:
    """Search uploaded receipts, bank statements, and notes for relevant passages.

    Args:
        query: Natural-language search query describing what to look up.
    """
    try:
        clean_query = (query or "").strip()
        if not clean_query:
            return "Error: search query cannot be empty."

        if not rag.list_sources():
            return "No documents have been uploaded yet."

        matches = rag.retrieve(clean_query, k=4)
        if not matches:
            return "No matching passages found in uploaded documents."

        formatted = []
        for idx, match in enumerate(matches, start=1):
            formatted.append(
                f"[{idx}] Source: {match['source']} (score: {match['score']:.3f})\n"
                f"{match['content']}"
            )
        return "\n\n---\n\n".join(formatted)
    except Exception as exc:
        return f"Error searching documents: {exc}"


@tool
def search_past_conversations(query: str) -> str:
    """Search saved past chat conversations for earlier questions, replies, or context.

    Args:
        query: Keywords or topic to look up across previous conversations.
    """
    try:
        clean_query = (query or "").strip()
        if not clean_query:
            return "Error: search query cannot be empty."

        tokens = [tok for tok in clean_query.split() if len(tok) >= 2][:5]
        if not tokens:
            tokens = [clean_query]

        like_clauses = " OR ".join("m.content LIKE ?" for _ in tokens)
        params = [f"%{tok}%" for tok in tokens]

        with get_db() as conn:
            rows = conn.execute(
                f"""
                SELECT m.conversation_id, c.title, m.role, m.content, m.created_at
                FROM chat_messages m
                JOIN conversations c ON c.id = m.conversation_id
                WHERE {like_clauses}
                ORDER BY m.created_at DESC, m.id DESC
                LIMIT 12
                """,
                params,
            ).fetchall()

        if not rows:
            return "No matching messages found in past conversations."

        formatted = [
            f"[{row['created_at']}] Conversation '{row['title']}' (ID: {row['conversation_id']}) "
            f"- {row['role']}: {row['content']}"
            for row in rows
        ]
        return "\n\n".join(formatted)
    except Exception as exc:
        return f"Error searching past conversations: {exc}"
