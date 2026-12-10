Expense Tracker with RAG Chatbot: Product Requirements Document
Version 1.0 | Audience: Antigravity (AI coding agent) | Date: 10 December 2026
1. Overview
Build a single-user, local-first web app for tracking personal expenses. The user can add and browse expenses in a normal UI, and can also talk to an AI chatbot that adds expenses, answers spending questions with exact numbers, and answers questions about uploaded receipts and bank statements using RAG (retrieval-augmented generation).
Core design principle: structured data is handled by SQL, unstructured documents by RAG. The LLM never does arithmetic. All totals come from SQL queries executed inside agent tools.
2. Goals and non-goals
Goals
• CRUD for expenses through a React UI.
• A chat page where a LangChain agent (Groq LLM) uses tools to add expenses, query spending, and search uploaded documents.
• Upload of PDF and text files, which are chunked, embedded locally, and stored in SQLite for retrieval.
• A dashboard with simple spending charts.
• Everything runs locally with one backend process, one frontend dev server, and one SQLite file.
Non-goals (do NOT build these)
• No authentication, login, users table, JWT, or per-user filtering. The app is single-user.
• No LangGraph code. Do not import or configure LangGraph directly (no checkpointers, no thread IDs, no StateGraph). LangChain may install it as a transitive dependency; that is acceptable.
• No external vector database (no Qdrant, Chroma, FAISS, pgvector, Supabase). Vectors live in SQLite.
• No OCR or image receipts in v1.
• No multi-currency conversion, no recurring expenses, no mobile app.
3. Tech stack (fixed)
Layer
Technology
Frontend
React with Vite, react-router-dom, recharts
Backend
FastAPI served by Uvicorn (Python 3.11+)
Database
SQLite3 with WAL mode: expenses, document chunks, embeddings
Vector search
numpy cosine similarity over embeddings stored as BLOBs
LLM
Groq via the langchain-groq package
Embeddings
sentence-transformers/all-MiniLM-L6-v2 via langchain-huggingface (local, free, 384 dimensions)
Orchestration
LangChain create_agent (from langchain.agents)
Document parsing
pypdf and langchain-text-splitters
Groq does not provide an embeddings API, which is why embeddings run locally.
4. Rules for the build agent
1.  Follow the stack above exactly. Do not substitute libraries.
2.  LangChain APIs change often. Before writing agent code, check the current docs at docs.langchain.com (Python, create_agent quickstart) and adapt syntax if it differs from this document. The behavior in this PRD is the requirement; the exact call signatures are not.
3.  Make the Groq model name configurable through the GROQ_MODEL environment variable. Default to llama-3.3-70b-versatile, and verify in the Groq console that the model exists and supports tool calling. If it does not, choose a current Groq model that supports tool calling and note the change in the README.
4.  Use parameterized SQL (? placeholders) everywhere. Never build SQL from user or LLM strings, except fixed column fragments written by the developer.
5.  Build in the milestone order of section 12 and run the verification step after each milestone before continuing.
6.  Keep code simple and readable. Add short docstrings. No unnecessary abstractions.
7.  Write a README with setup and run instructions.
5. Project structure
expense-tracker/
  backend/
    app/
      __init__.py
      main.py        # FastAPI app, routes, CORS
      config.py      # env loading, constants (categories, model name)
      db.py          # sqlite connection helper, schema, init
      rag.py         # parse, chunk, embed, store, retrieve, delete
      tools.py       # LangChain tools used by the agent
      agent.py       # create_agent wiring
    requirements.txt
    .env.example
  frontend/
    src/
      lib/api.js
      pages/Dashboard.jsx
      pages/Expenses.jsx
      pages/Chat.jsx
      pages/Documents.jsx
      components/ (Navbar, ExpenseForm, MessageBubble, etc.)
      App.jsx, main.jsx
    .env.example
  README.md
6. Configuration
Backend .env (provide .env.example):
• GROQ_API_KEY (required)
• GROQ_MODEL (optional, default llama-3.3-70b-versatile)
• DB_PATH (optional, default ./expenses.db)
• DEFAULT_CURRENCY (optional, default INR)
Frontend .env: VITE_API_URL (default http://localhost:8000).
Call load_dotenv() at the very top of main.py, before importing modules that read environment variables.
Fixed expense categories (single source of truth in config.py, exposed to the frontend through GET /categories): Food, Transport, Rent, Utilities, Shopping, Health, Entertainment, Travel, Other.
7. Data model (SQLite)
Enable PRAGMA journal_mode = WAL at startup. Use CREATE TABLE IF NOT EXISTS so restarts are safe. Open a new connection per operation using a context manager that commits on success and rolls back on error; set row_factory = sqlite3.Row.
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  amount REAL NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  category TEXT NOT NULL,
  merchant TEXT,
  note TEXT,
  spent_on TEXT NOT NULL,          -- ISO date YYYY-MM-DD
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_exp_date ON expenses(spent_on);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,            -- original filename
  content TEXT NOT NULL,           -- chunk text
  embedding BLOB NOT NULL,         -- float32 vector, 384 dims
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_doc_source ON documents(source);
8. Backend API contract
All responses are JSON. Errors use FastAPI HTTPException with a clear detail message. CORS must allow http://localhost:5173.
Method and path
Description
Request
Response
GET /health
Liveness check
none
status ok
GET /categories
Allowed categories
none
list of strings
GET /expenses
List expenses, newest first. Optional query params: start, end (YYYY-MM-DD), category
none
list of expense objects
POST /expenses
Create expense
amount (greater than 0), category (must be in list), merchant, note, spent_on (default today)
id of the new row
PUT /expenses/{id}
Update expense, same fields as create
same as create
ok, or 404
DELETE /expenses/{id}
Delete expense
none
ok, or 404
GET /summary
Aggregates for charts. Optional params: start, end
none
total, by_category (list of category and total), by_month (list of month YYYY-MM and total)
POST /chat
Run the agent
messages: list of objects with role (user or assistant) and content
reply (string)
POST /upload
Upload a PDF or text file (multipart field named file)
file
source and chunks
GET /uploads
List uploaded documents
none
list of source, chunks, uploaded_at
DELETE /uploads
Delete a document and its chunks. Query param: source
none
ok
Validation rules: use Pydantic models. Reject categories outside the fixed list with HTTP 422. Reject files over 10 MB and unsupported types (allow .pdf, .txt, .md, .csv) with HTTP 400. If a PDF has no extractable text, return HTTP 400 with a message saying it may be a scanned image.
The chat endpoint must trim history to the last 20 messages, wrap agent errors (for example Groq rate limits or auth failures) and return HTTP 502 with a readable message, and never expose stack traces or API keys.
9. Agent specification
Implementation: create_agent from langchain.agents with a ChatGroq model (temperature 0), the tools below, and a system prompt. No checkpointer, no memory store. Conversation memory is supplied by the client, which sends the full message list with every /chat request. Build the agent per request (or rebuild the system prompt per request) so that today's date in the prompt is never stale.
System prompt requirements:
• Include today's date.
• State that the assistant helps track expenses and must use tools for all amounts, totals, and dates, and never guess numbers.
• Tell it to use search_documents for questions about receipts, statements, or uploaded notes.
• Tell it to convert relative phrases (today, yesterday, last month, this week) into explicit YYYY-MM-DD dates before calling tools.
• Tell it to ask a short clarifying question when an amount or category is genuinely ambiguous instead of guessing.
• Tell it to reply concisely and state the currency.
Tools (defined in tools.py with the langchain tool decorator)
Tool names, docstrings, and argument names are shown to the model, so write them clearly.
1.  add_expense(amount: float, category: str, merchant: str = '', note: str = '', spent_on: str | None = None) Validates amount greater than 0 and category in the fixed list (return an error string listing valid categories otherwise). Defaults spent_on to today. Inserts into SQLite. Returns a confirmation string including amount, category, and date.
2.  query_expenses(start_date: str, end_date: str, category: str | None = None) Both dates inclusive, YYYY-MM-DD. Runs SQL to compute the grand total, totals and counts per category, and returns the 20 most recent matching rows (id, date, amount, category, merchant). All math is done in SQL. Returns a compact text or JSON-like string.
3.  search_documents(query: str) Calls rag.retrieve and returns the top 4 chunks formatted with their source filename. Returns a clear message when nothing is uploaded or nothing matches.
Tools must catch their own exceptions and return an error string instead of raising, so the agent can recover gracefully.
10. RAG pipeline specification (rag.py)
• Load the embedding model once at import or startup (HuggingFaceEmbeddings with model_name sentence-transformers/all-MiniLM-L6-v2 and normalize_embeddings set to true, so dot product equals cosine similarity). The first run downloads about 90 MB; mention this in the README.
• Text extraction: pypdf for PDFs (join page text); UTF-8 decode with errors ignored for text files.
• Chunking: RecursiveCharacterTextSplitter with chunk_size 800 and chunk_overlap 100.
• ingest(text, source): delete any existing rows with the same source (prevents duplicates on re-upload), embed all chunks in one batch, store each embedding as float32 bytes (numpy tobytes), insert with executemany, return the chunk count.
• retrieve(query, k=4): embed the query, load all embeddings for the documents table, stack into a matrix, compute scores with a matrix-vector product, take the top k with argsort, and return a list of dicts with source, content, score. Return an empty list when the table is empty.
• delete_source(source): delete all chunks for that filename.
• Optional optimization (only if time permits): cache the embedding matrix in memory and invalidate it after ingest or delete.
11. Frontend specification
React with Vite. Routing with react-router-dom. A shared Navbar with links to the four pages. Clean, responsive layout using plain CSS or Tailwind (agent may choose one and use it consistently). Show loading and error states for every request.
lib/api.js: a single helper that wraps fetch with the base URL from VITE_API_URL, sets JSON headers when a body is present, supports FormData for uploads, and throws an Error with the backend's detail message on non-2xx responses.
Pages
1.  Dashboard (route /): summary cards (total spent this month, number of expenses, top category), a bar or pie chart of spending by category, and a line or bar chart of spending by month, using recharts and the GET /summary endpoint. Include a date range filter.
2.  Expenses (route /expenses): a table of expenses (date, merchant, category, amount, note) with filter by category and date range, an Add Expense form (amount, category dropdown from GET /categories, merchant, note, date picker defaulting to today), edit, and delete with a confirmation dialog built into the page (use a modal, not window.confirm).
3.  Chat (route /chat): a message list with user and assistant bubbles, a text input, and a send button (Enter sends). Conversation state is kept in React state as a list of role and content objects; every send posts the full list to /chat and appends the reply. Show a typing indicator while waiting, disable input during requests, include a Clear chat button, and show a few suggested prompts when the chat is empty (for example: I spent 450 on groceries today; How much did I spend on food this month?; What was the Amazon charge on my statement?). After the assistant replies, refresh any expense data other pages rely on the next time they mount (simple refetch on mount is enough).
4.  Documents (route /documents): file upload (accept .pdf, .txt, .md, .csv) with progress or loading state, a list of uploaded documents with chunk counts and a delete button, and clear error messages (for example for scanned PDFs).
12. Build plan
Complete the milestones in order. Run the verification step before moving on.
1.  Backend skeleton. Create the structure, config, db.py, schema init, /health and /categories. Verify: uvicorn starts and /health returns ok; expenses.db is created with both tables.
2.  Expense CRUD and summary. Implement /expenses (all methods) and /summary with validation. Verify with curl or the FastAPI docs page: create, list, update, delete, filter by date and category, and summary totals match manual math.
3.  RAG module. Implement rag.py plus /upload, /uploads, and DELETE /uploads. Verify: upload a sample PDF, see chunk count, run retrieve from a Python shell and confirm relevant chunks rank first; re-upload the same file and confirm chunk count does not double; delete works.
4.  Agent. Implement tools.py, agent.py, and /chat. Verify with curl: add an expense by chat, query a total by chat, ask a question answerable only from the uploaded document, and send a multi-turn conversation where the second message depends on the first.
5.  Frontend foundation. Vite app, routing, Navbar, api.js, Expenses page with full CRUD. Verify in browser against the live backend.
6.  Chat and Documents pages. Verify the full chat flow and upload flow in the browser.
7.  Dashboard. Charts and summary cards. Verify numbers match the Expenses table.
8.  Polish and docs. Error states, empty states, responsive layout, README, .env.example files, and a short manual test checklist.
13. Acceptance criteria
The project is complete when all of the following pass:
1.  Starting the backend and frontend following the README works on a clean machine with only a Groq API key added.
2.  Adding, editing, and deleting an expense in the UI is reflected immediately in the table and the dashboard.
3.  Chat: the message I spent 450 on groceries yesterday creates an expense with category Food and yesterday's correct date.
4.  Chat: the question How much did I spend on food this month? returns a total that exactly matches the Expenses table for the same filter.
5.  Chat: a follow-up such as And on transport? uses earlier messages for context.
6.  After uploading a PDF statement, a question about a specific transaction in it is answered from the document and mentions the source filename.
7.  Invalid input is handled: negative amounts, unknown categories, oversized files, unsupported file types, and a scanned (image-only) PDF each produce a clear error message and no crash.
8.  A missing or invalid GROQ_API_KEY produces a readable error in the chat UI, not a blank screen or a stack trace.
9.  Restarting the backend preserves all expenses and documents.
10.  No authentication code, LangGraph code, or external vector database is present anywhere in the codebase.
14. Known pitfalls
• LangChain and Groq model names change frequently. Verify against current documentation instead of relying on memory.
• Call load_dotenv() before importing modules that read environment variables.
• Use the same embedding model for ingest and retrieve. Changing the model requires clearing the documents table and re-uploading, because vectors from different models are not comparable.
• SQLite connections should not be shared across threads. Use one connection per operation.
• Dates must always be ISO strings (YYYY-MM-DD) so that BETWEEN comparisons in SQL work correctly.
• Never let the LLM supply SQL. It only supplies typed arguments to fixed, parameterized queries.
• The app has no authentication, so it is only safe on localhost or a private network. State this clearly in the README.
15. Future enhancements (out of scope for v1)
Receipt image extraction with a vision model and a confirm-before-save form, budgets with alerts, CSV export and import, persistent chat history in SQLite, streaming chat responses, and migrating vector search to the sqlite-vec extension if the document count grows large.