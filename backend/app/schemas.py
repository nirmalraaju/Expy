"""Pydantic schemas for expense, summary, upload, and chat endpoints."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from .config import CATEGORIES


class ExpenseBase(BaseModel):
    """Shared validation fields for creating and updating expenses."""

    amount: float = Field(..., gt=0, description="Expense amount, must be greater than 0")
    category: str = Field(..., description="One of the fixed expense categories")
    merchant: str = Field(default="", max_length=200)
    note: str = Field(default="", max_length=500)
    spent_on: date = Field(default_factory=date.today)

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str) -> str:
        """Ensure category belongs to the fixed allowed list."""
        if value not in CATEGORIES:
            allowed = ", ".join(CATEGORIES)
            raise ValueError(f"Invalid category '{value}'. Allowed categories: {allowed}")
        return value

    @field_validator("merchant", "note", mode="before")
    @classmethod
    def coerce_optional_text(cls, value: str | None) -> str:
        """Normalize null text fields to an empty string."""
        if value is None:
            return ""
        return str(value).strip()

    @field_validator("spent_on", mode="before")
    @classmethod
    def default_spent_on(cls, value: date | str | None) -> date | str:
        """Default empty or null spent_on values to today's date."""
        if value is None or value == "":
            return date.today()
        return value


class ExpenseCreate(ExpenseBase):
    """Request body for creating an expense."""


class ExpenseUpdate(ExpenseBase):
    """Request body for updating an existing expense."""


class ExpenseOut(BaseModel):
    """Serialized expense row returned by GET /expenses."""

    id: int
    amount: float
    currency: str
    category: str
    merchant: str
    note: str
    spent_on: str
    created_at: str


class CategoryTotal(BaseModel):
    """Aggregated spending for a single category."""

    category: str
    total: float


class MonthTotal(BaseModel):
    """Aggregated spending for a single YYYY-MM month."""

    month: str
    total: float


class SummaryOut(BaseModel):
    """Aggregated expense summary returned by GET /summary."""

    total: float
    count: int
    by_category: list[CategoryTotal]
    by_month: list[MonthTotal]


class ChatMessage(BaseModel):
    """Single message in chat history."""

    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1)


class ChatRequest(BaseModel):
    """Request body for POST /chat."""

    messages: list[ChatMessage] = Field(..., min_length=1)
    conversation_id: str | None = None


class ChatResponse(BaseModel):
    """Response body for POST /chat."""

    reply: str
    conversation_id: str


class ConversationSummary(BaseModel):
    """Metadata for a saved conversation."""

    id: str
    title: str
    created_at: str
    updated_at: str


class ConversationCreate(BaseModel):
    """Optional payload for creating a new conversation."""

    title: str = Field(default="New Conversation", max_length=120)


class SavedMessage(BaseModel):
    """Persisted message row in a conversation."""

    id: int
    role: Literal["user", "assistant"]
    content: str
    created_at: str


class ConversationDetail(ConversationSummary):
    """Full conversation metadata and message history."""

    messages: list[SavedMessage]


class UploadResponse(BaseModel):
    """Response returned after ingesting a document."""

    source: str
    chunks: int


class BatchUploadError(BaseModel):
    """Per-file error returned during multi-file upload."""

    source: str
    detail: str


class BatchUploadResponse(BaseModel):
    """Summary returned after uploading multiple documents."""

    uploaded: list[UploadResponse]
    errors: list[BatchUploadError]


class UploadInfo(BaseModel):
    """Summary metadata for an uploaded document."""

    source: str
    chunks: int
    uploaded_at: str
