"""Application configuration and fixed domain constants."""

import os

GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
GROQ_FALLBACK_MODELS: tuple[str, ...] = tuple(
    m.strip()
    for m in os.getenv(
        "GROQ_FALLBACK_MODELS",
        "openai/gpt-oss-20b,llama-3.1-8b-instant",
    ).split(",")
    if m.strip()
)
DB_PATH: str = os.getenv("DB_PATH", "./expenses.db")
DEFAULT_CURRENCY: str = os.getenv("DEFAULT_CURRENCY", "INR")
EMBEDDING_MODEL: str = "sentence-transformers/all-MiniLM-L6-v2"
MAX_UPLOAD_BYTES: int = 10 * 1024 * 1024
ENABLE_PDF_OCR: bool = os.getenv("ENABLE_PDF_OCR", "false").lower() == "true"

ALLOWED_UPLOAD_EXTENSIONS: tuple[str, ...] = (
    ".pdf",
    ".txt",
    ".md",
    ".csv",
    ".docx",
)

CATEGORIES: tuple[str, ...] = (
    "Food",
    "Transport",
    "Rent",
    "Utilities",
    "Shopping",
    "Health",
    "Entertainment",
    "Travel",
    "Other",
)
