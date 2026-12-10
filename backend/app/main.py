"""FastAPI application entry point and HTTP route handlers."""

from contextlib import asynccontextmanager
from datetime import date
import logging
from pathlib import Path
from typing import Any
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

_APP_DIR = Path(__file__).resolve().parent
load_dotenv(_APP_DIR.parent.parent / ".env", override=True)
load_dotenv(_APP_DIR.parent / ".env", override=True)

logger = logging.getLogger("uvicorn.error")

from . import agent, rag  # noqa: E402
from .config import (  # noqa: E402
    ALLOWED_UPLOAD_EXTENSIONS,
    CATEGORIES,
    DEFAULT_CURRENCY,
    GROQ_MODEL,
    MAX_UPLOAD_BYTES,
)
from .db import get_db, init_db  # noqa: E402
from .parsers import extract_text  # noqa: E402
from .schemas import (  # noqa: E402
    BatchUploadResponse,
    ChatRequest,
    ChatResponse,
    ConversationCreate,
    ConversationDetail,
    ConversationSummary,
    ExpenseCreate,
    ExpenseOut,
    ExpenseUpdate,
    SummaryOut,
    UploadInfo,
    UploadResponse,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite schema at application startup."""
    init_db()
    yield


app = FastAPI(title="Expense Tracker API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _build_where_clause(
    start: date | None = None,
    end: date | None = None,
    category: str | None = None,
) -> tuple[str, list[Any]]:
    """Build a parameterized WHERE clause from optional date and category filters."""
    conditions: list[str] = []
    params: list[Any] = []

    if start is not None:
        conditions.append("spent_on >= ?")
        params.append(start.isoformat())
    if end is not None:
        conditions.append("spent_on <= ?")
        params.append(end.isoformat())
    if category is not None and category.strip() != "":
        conditions.append("category = ?")
        params.append(category.strip())

    where_sql = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    return where_sql, params


@app.get("/health")
def health() -> dict[str, str]:
    """Liveness check endpoint."""
    return {"status": "ok"}


@app.get("/categories")
def get_categories() -> list[str]:
    """Return the fixed list of allowed expense categories."""
    return list(CATEGORIES)


@app.get("/expenses", response_model=list[ExpenseOut])
def list_expenses(
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    category: str | None = Query(default=None),
) -> list[dict[str, Any]]:
    """List expenses ordered newest first with optional date range and category filters."""
    where_sql, params = _build_where_clause(start=start, end=end, category=category)
    query = f"""
        SELECT id, amount, currency, category, COALESCE(merchant, '') AS merchant,
               COALESCE(note, '') AS note, spent_on, created_at
        FROM expenses
        {where_sql}
        ORDER BY spent_on DESC, id DESC
    """
    with get_db() as conn:
        rows = conn.execute(query, params).fetchall()
    return [dict(row) for row in rows]


@app.post("/expenses", status_code=201)
def create_expense(payload: ExpenseCreate) -> dict[str, int]:
    """Create a new expense row and return its generated ID."""
    with get_db() as conn:
        cursor = conn.execute(
            """
            INSERT INTO expenses (amount, currency, category, merchant, note, spent_on)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                payload.amount,
                DEFAULT_CURRENCY,
                payload.category,
                payload.merchant,
                payload.note,
                payload.spent_on.isoformat(),
            ),
        )
        new_id = cursor.lastrowid
    return {"id": int(new_id)}


@app.put("/expenses/{expense_id}")
def update_expense(expense_id: int, payload: ExpenseUpdate) -> dict[str, bool]:
    """Update an existing expense by ID."""
    with get_db() as conn:
        cursor = conn.execute(
            """
            UPDATE expenses
            SET amount = ?, category = ?, merchant = ?, note = ?, spent_on = ?
            WHERE id = ?
            """,
            (
                payload.amount,
                payload.category,
                payload.merchant,
                payload.note,
                payload.spent_on.isoformat(),
                expense_id,
            ),
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail=f"Expense {expense_id} not found")
    return {"ok": True}


@app.delete("/expenses/{expense_id}")
def delete_expense(expense_id: int) -> dict[str, bool]:
    """Delete an expense by ID."""
    with get_db() as conn:
        cursor = conn.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail=f"Expense {expense_id} not found")
    return {"ok": True}


@app.get("/summary", response_model=SummaryOut)
def get_summary(
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
) -> dict[str, Any]:
    """Compute grand total, expense count, category totals, and monthly totals in SQL."""
    where_sql, params = _build_where_clause(start=start, end=end)
    with get_db() as conn:
        totals_row = conn.execute(
            f"""
            SELECT COALESCE(ROUND(SUM(amount), 2), 0.0) AS total,
                   COUNT(*) AS count
            FROM expenses
            {where_sql}
            """,
            params,
        ).fetchone()

        category_rows = conn.execute(
            f"""
            SELECT category, ROUND(SUM(amount), 2) AS total
            FROM expenses
            {where_sql}
            GROUP BY category
            ORDER BY total DESC, category ASC
            """,
            params,
        ).fetchall()

        month_rows = conn.execute(
            f"""
            SELECT substr(spent_on, 1, 7) AS month, ROUND(SUM(amount), 2) AS total
            FROM expenses
            {where_sql}
            GROUP BY substr(spent_on, 1, 7)
            ORDER BY month ASC
            """,
            params,
        ).fetchall()

    return {
        "total": float(totals_row["total"]),
        "count": int(totals_row["count"]),
        "by_category": [dict(row) for row in category_rows],
        "by_month": [dict(row) for row in month_rows],
    }


async def _ingest_upload_file(file: UploadFile) -> dict[str, Any]:
    """Validate, extract text from, chunk, embed, and store a single UploadFile."""
    filename = Path(file.filename or "").name
    if not filename:
        raise HTTPException(status_code=400, detail="Missing filename")

    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        allowed = ", ".join(ALLOWED_UPLOAD_EXTENSIONS)
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed types: {allowed}",
        )

    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 10 MB size limit")

    try:
        text = extract_text(data, ext)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Could not parse '{filename}': {exc}"
        ) from exc

    chunks = rag.ingest(text, filename)
    if chunks == 0:
        raise HTTPException(
            status_code=400,
            detail=f"No indexable text chunks found in '{filename}'",
        )

    return {"source": filename, "chunks": chunks}


@app.post("/upload", response_model=UploadResponse)
async def upload_document(file: UploadFile = File(...)) -> dict[str, Any]:
    """Validate, extract text from, chunk, embed, and store a single document."""
    return await _ingest_upload_file(file)


@app.post("/uploads/batch", response_model=BatchUploadResponse)
async def upload_documents_batch(
    files: list[UploadFile] = File(...),
) -> dict[str, Any]:
    """Upload and index multiple documents, returning per-file successes and errors."""
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")

    uploaded: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []

    for item in files:
        source_name = Path(item.filename or "").name or "unknown"
        try:
            res = await _ingest_upload_file(item)
            uploaded.append(res)
        except HTTPException as exc:
            errors.append({"source": source_name, "detail": str(exc.detail)})

    return {"uploaded": uploaded, "errors": errors}


@app.get("/uploads", response_model=list[UploadInfo])
def list_uploads() -> list[dict[str, Any]]:
    """List uploaded documents with chunk counts and timestamps."""
    return rag.list_sources()


@app.delete("/uploads")
def delete_upload(source: str = Query(..., min_length=1)) -> dict[str, bool]:
    """Delete an uploaded document and all of its stored chunks."""
    deleted = rag.delete_source(source)
    if deleted == 0:
        raise HTTPException(status_code=404, detail=f"Document '{source}' not found")
    return {"ok": True}


@app.get("/conversations", response_model=list[ConversationSummary])
def list_conversations() -> list[dict[str, Any]]:
    """List saved chat conversations newest-updated first."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, title, created_at, updated_at
            FROM conversations
            ORDER BY updated_at DESC, rowid DESC
            """
        ).fetchall()
    return [dict(row) for row in rows]


@app.post("/conversations", response_model=ConversationSummary, status_code=201)
def create_conversation(
    payload: ConversationCreate | None = None,
) -> dict[str, Any]:
    """Create a new conversation with a unique ID for revisiting later."""
    conv_id = uuid4().hex
    title = (payload.title.strip() if payload and payload.title else "") or "New Conversation"
    with get_db() as conn:
        conn.execute(
            "INSERT INTO conversations (id, title) VALUES (?, ?)",
            (conv_id, title[:120]),
        )
        row = conn.execute(
            "SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?",
            (conv_id,),
        ).fetchone()
    return dict(row)


@app.get("/conversations/{conversation_id}", response_model=ConversationDetail)
def get_conversation(conversation_id: str) -> dict[str, Any]:
    """Fetch a saved conversation and its full message history."""
    with get_db() as conn:
        conv = conn.execute(
            "SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?",
            (conversation_id,),
        ).fetchone()
        if conv is None:
            raise HTTPException(status_code=404, detail="Conversation not found")

        msgs = conn.execute(
            """
            SELECT id, role, content, created_at
            FROM chat_messages
            WHERE conversation_id = ?
            ORDER BY id ASC
            """,
            (conversation_id,),
        ).fetchall()

    return {**dict(conv), "messages": [dict(m) for m in msgs]}


@app.delete("/conversations/{conversation_id}")
def delete_conversation(conversation_id: str) -> dict[str, bool]:
    """Delete a saved conversation and its persisted messages."""
    with get_db() as conn:
        cursor = conn.execute(
            "DELETE FROM conversations WHERE id = ?", (conversation_id,)
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Conversation not found")
    return {"ok": True}


def _persist_chat_turn(
    conversation_id: str,
    user_message: str,
    assistant_reply: str,
) -> None:
    """Create/update the conversation record and append the latest user+assistant turn."""
    title_snippet = user_message.strip().splitlines()[0][:60] or "Conversation"
    with get_db() as conn:
        existing = conn.execute(
            "SELECT title FROM conversations WHERE id = ?", (conversation_id,)
        ).fetchone()
        if existing is None:
            conn.execute(
                "INSERT INTO conversations (id, title) VALUES (?, ?)",
                (conversation_id, title_snippet),
            )
        elif existing["title"] == "New Conversation":
            conn.execute(
                "UPDATE conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (title_snippet, conversation_id),
            )
        else:
            conn.execute(
                "UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (conversation_id,),
            )

        conn.executemany(
            "INSERT INTO chat_messages (conversation_id, role, content) VALUES (?, ?, ?)",
            [
                (conversation_id, "user", user_message),
                (conversation_id, "assistant", assistant_reply),
            ],
        )


@app.post("/chat", response_model=ChatResponse)
def chat(payload: ChatRequest) -> dict[str, str]:
    """Run the expense assistant, persist the turn under conversation_id, and return the reply."""
    conversation_id = (payload.conversation_id or "").strip() or uuid4().hex
    messages = [
        {"role": msg.role, "content": msg.content}
        for msg in payload.messages[-20:]
    ]
    try:
        reply = agent.run_chat(messages)
    except RuntimeError as exc:
        logger.warning("Chat configuration error: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:
        err_text = str(exc).lower()
        logger.error("Chat agent failed (%s): %s", type(exc).__name__, exc)
        if "api key" in err_text or "authentication" in err_text or "401" in err_text:
            detail = "Groq authentication failed. Please check your GROQ_API_KEY in .env."
        elif "rate limit" in err_text or "429" in err_text:
            detail = "Groq rate limit reached. Please wait a moment and try again."
        elif "model" in err_text and ("not found" in err_text or "decommissioned" in err_text or "does not exist" in err_text):
            detail = f"Groq model '{GROQ_MODEL}' is unavailable. Update GROQ_MODEL in .env."
        else:
            detail = "The AI assistant could not complete your request. Please check the backend terminal for details."
        raise HTTPException(status_code=502, detail=detail) from exc

    latest_user = next(
        (m["content"] for m in reversed(messages) if m["role"] == "user"), ""
    )
    if latest_user:
        _persist_chat_turn(conversation_id, latest_user, reply)

    return {"reply": reply, "conversation_id": conversation_id}
