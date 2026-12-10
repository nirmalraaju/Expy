# Expy — Expense Tracker with RAG Chatbot

A single-user, local-first personal expense tracker with a React UI, FastAPI + SQLite backend, local ONNX embeddings (`fastembed`), and a LangChain + Groq AI assistant.

- **Structured expenses** are stored in SQLite (`expenses` table), and all totals/aggregations are computed in SQL (never by the LLM).
- **Unstructured documents** (`.pdf`, `.txt`, `.md`, `.csv`, `.docx`) are chunked, embedded locally into 384-dimensional vectors (`sentence-transformers/all-MiniLM-L6-v2`), and stored in SQLite (`documents` table) for cosine-similarity retrieval.

> **Security Note:** This application has **no authentication** and is designed for single-user use on `localhost` or a trusted private network only.

---

## Tech Stack

- **Frontend:** React, Vite, `react-router-dom`, `recharts`
- **Backend:** FastAPI, Uvicorn, Pydantic, SQLite3 (WAL mode)
- **AI / RAG:** LangChain `create_agent`, `langchain-groq` (`openai/gpt-oss-120b` with fallback to `openai/gpt-oss-20b` and `llama-3.1-8b-instant`), `fastembed` (ONNX), `numpy`, `pypdf`, `PyMuPDF`, `python-docx`, `langchain-text-splitters`

---

## Setup & Run Instructions

### 1. Backend

1. Ensure your Python virtual environment (`venv`) has the dependencies from `requirements.txt` installed:
   ```powershell
   venv\Scripts\activate
   pip install -r requirements.txt
   ```
2. Configure environment variables. Copy `backend/.env.example` to `.env` (at the project root or inside `backend/`) and add your Groq API key:
   ```env
   GROQ_API_KEY=your_groq_api_key_here
   GROQ_MODEL=openai/gpt-oss-120b
   GROQ_FALLBACK_MODELS=openai/gpt-oss-20b,llama-3.1-8b-instant
   DB_PATH=./expenses.db
   DEFAULT_CURRENCY=INR
   ENABLE_PDF_OCR=false
   ```

> **Model Note:** `llama-3.3-70b-versatile` was replaced as the default with `openai/gpt-oss-120b` (Groq production model supporting tool calling), with automatic fallback to `openai/gpt-oss-20b` and `llama-3.1-8b-instant`.
3. Start the FastAPI server from `backend/`:
   ```powershell
   cd backend
   ..\venv\Scripts\python.exe -m uvicorn app.main:app --reload
   ```
   The API runs at `http://127.0.0.1:8000` (Swagger docs at `http://127.0.0.1:8000/docs`).

> **First-Run Note:** On the first document upload or search, `fastembed` downloads the `sentence-transformers/all-MiniLM-L6-v2` ONNX model (~90 MB) to your local cache.

### 2. Frontend

1. Copy `frontend/.env.example` to `frontend/.env` if you need a custom backend URL (defaults to `http://localhost:8000`):
   ```env
   VITE_API_URL=http://localhost:8000
   ```
2. Install dependencies and start the Vite dev server:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173` in your browser.

---

## Manual Test Checklist

- [ ] **Health & DB:** `GET http://127.0.0.1:8000/health` returns `{"status":"ok"}` and `backend/expenses.db` is created.
- [ ] **Expense CRUD:** Add, edit, filter (by category & date), and delete an expense on `/expenses`; verify changes appear immediately in the table and on the `/` Dashboard.
- [ ] **Chat Expense Logging:** In `/chat`, send `"I spent 450 on groceries yesterday"` and verify a `Food` expense is created with yesterday's date.
- [ ] **Chat SQL Totals:** Ask `"How much did I spend on food this month?"` and verify the reply matches the Expenses table total for the same filter.
- [ ] **Multi-Turn Context:** Follow up with `"And on transport?"` and confirm the assistant uses the previous turn's timeframe.
- [ ] **Document RAG:** Upload a PDF or text statement on `/documents`, ask a question about a specific transaction in `/chat`, and verify the answer cites the source filename.
- [ ] **Re-upload & Delete:** Re-upload the same file on `/documents` and confirm the chunk count does not double; delete the document and confirm it is removed.
- [ ] **Validation & Errors:** Test negative amounts, invalid categories, files > 10 MB, unsupported file types, scanned (image-only) PDFs (when `ENABLE_PDF_OCR=false`), and a missing/invalid `GROQ_API_KEY`—each should show a clear error message without crashing.
- [ ] **Persistence:** Restart Uvicorn and verify all saved expenses and uploaded documents remain intact.
