"""LangChain agent wiring with Groq LLM and per-request system prompt."""

from datetime import date
import logging
from typing import Any

from langchain.agents import create_agent
from langchain_groq import ChatGroq

from .config import (
    CATEGORIES,
    DEFAULT_CURRENCY,
    GROQ_API_KEY,
    GROQ_FALLBACK_MODELS,
    GROQ_MODEL,
)
from .tools import (
    add_expense,
    query_expenses,
    search_documents,
    search_past_conversations,
)

logger = logging.getLogger("uvicorn.error")
TOOLS = [add_expense, query_expenses, search_documents, search_past_conversations]


def build_system_prompt() -> str:
    """Build a fresh system prompt containing today's date and assistant rules."""
    today = date.today().isoformat()
    categories = ", ".join(CATEGORIES)
    return (
        f"You are a concise, helpful personal expense tracker assistant.\n"
        f"Today's date is {today}. The default currency is {DEFAULT_CURRENCY}.\n"
        f"Allowed expense categories: {categories}.\n\n"
        "Rules:\n"
        "1. Always use the provided tools for all expense amounts, totals, counts, and dates. "
        "Never guess or calculate numbers yourself.\n"
        "2. Convert relative date phrases (such as today, yesterday, this week, or last month) "
        "into explicit YYYY-MM-DD dates before calling tools.\n"
        "3. Use search_documents for any questions about uploaded receipts, bank statements, or notes, "
        "and mention the source filename when answering.\n"
        "4. Use search_past_conversations when the user refers to earlier conversations, old discussions, "
        "or previous context not visible in the current thread.\n"
        "5. If an amount or category is genuinely ambiguous, ask a short clarifying question instead of guessing.\n"
        f"6. Reply concisely and always state the currency ({DEFAULT_CURRENCY}) when mentioning amounts."
    )


def _extract_reply_text(result: dict[str, Any]) -> str:
    """Extract plain text from the final assistant message returned by create_agent."""
    messages = result.get("messages", [])
    if not messages:
        return "I could not generate a response."

    content = messages[-1].content
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts = [
            block.get("text", "") if isinstance(block, dict) else str(block)
            for block in content
        ]
        return "\n".join(part for part in parts if part).strip()
    return str(content).strip()


def _candidate_models() -> list[str]:
    """Return ordered, deduplicated Groq models starting with GROQ_MODEL."""
    seen: set[str] = set()
    ordered: list[str] = []
    for model_name in (GROQ_MODEL, *GROQ_FALLBACK_MODELS):
        clean = model_name.strip()
        if clean and clean not in seen:
            seen.add(clean)
            ordered.append(clean)
    return ordered


def _is_auth_error(exc: Exception) -> bool:
    """Return True when the error indicates an invalid or unauthorized API key."""
    text = str(exc).lower()
    return "401" in text or "invalid_api_key" in text or "authentication" in text


def run_chat(messages: list[dict[str, str]]) -> str:
    """Run the stateless LangChain agent on the last 20 messages with model fallback."""
    api_key = GROQ_API_KEY.strip()
    if not api_key or api_key == "your_groq_api_key_here":
        raise RuntimeError(
            "GROQ_API_KEY is not configured. Add a valid key to .env and restart the backend."
        )

    trimmed_messages = messages[-20:]
    system_prompt = build_system_prompt()
    last_exc: Exception | None = None

    for model_name in _candidate_models():
        try:
            llm = ChatGroq(model=model_name, temperature=0, api_key=api_key)
            agent = create_agent(
                model=llm,
                tools=TOOLS,
                system_prompt=system_prompt,
            )
            result = agent.invoke({"messages": trimmed_messages})
            return _extract_reply_text(result)
        except Exception as exc:
            last_exc = exc
            if _is_auth_error(exc):
                raise
            logger.warning("Groq model '%s' failed (%s); trying next fallback.", model_name, exc)

    if last_exc is not None:
        raise last_exc
    raise RuntimeError("No Groq models configured.")
