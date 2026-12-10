"""Local RAG pipeline using fastembed (ONNX) and SQLite vector storage."""

from typing import Any

from fastembed import TextEmbedding
from langchain_text_splitters import RecursiveCharacterTextSplitter
import numpy as np

from .config import EMBEDDING_MODEL
from .db import get_db

_embedder: TextEmbedding | None = None
_splitter = RecursiveCharacterTextSplitter(chunk_size=800, chunk_overlap=100)


def get_embedder() -> TextEmbedding:
    """Load and cache the local ONNX embedding model once per process."""
    global _embedder
    if _embedder is None:
        _embedder = TextEmbedding(model_name=EMBEDDING_MODEL)
    return _embedder


def _normalize(vector: np.ndarray) -> np.ndarray:
    """Return an L2-normalized float32 vector for cosine similarity via dot product."""
    vec = np.asarray(vector, dtype=np.float32)
    norm = float(np.linalg.norm(vec))
    if norm > 0.0:
        vec = vec / norm
    return vec


def ingest(text: str, source: str) -> int:
    """Chunk text, embed all chunks, replace any prior chunks for source, and return count."""
    chunks = [chunk.strip() for chunk in _splitter.split_text(text) if chunk.strip()]
    if not chunks:
        return 0

    embedder = get_embedder()
    vectors = list(embedder.embed(chunks))
    rows = [
        (source, chunk, _normalize(vec).tobytes())
        for chunk, vec in zip(chunks, vectors)
    ]

    with get_db() as conn:
        conn.execute("DELETE FROM documents WHERE source = ?", (source,))
        conn.executemany(
            "INSERT INTO documents (source, content, embedding) VALUES (?, ?, ?)",
            rows,
        )
    return len(rows)


def retrieve(query: str, k: int = 4) -> list[dict[str, Any]]:
    """Return the top-k most similar document chunks for a natural-language query."""
    with get_db() as conn:
        rows = conn.execute(
            "SELECT source, content, embedding FROM documents"
        ).fetchall()

    if not rows:
        return []

    embedder = get_embedder()
    query_vec = _normalize(next(embedder.embed([query])))
    matrix = np.vstack(
        [np.frombuffer(row["embedding"], dtype=np.float32) for row in rows]
    )
    scores = matrix @ query_vec

    top_k = min(k, len(rows))
    top_indices = np.argsort(scores)[::-1][:top_k]
    return [
        {
            "source": rows[idx]["source"],
            "content": rows[idx]["content"],
            "score": float(scores[idx]),
        }
        for idx in top_indices
    ]


def list_sources() -> list[dict[str, Any]]:
    """List uploaded documents with their chunk counts and latest timestamp."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT source, COUNT(*) AS chunks, MAX(created_at) AS uploaded_at
            FROM documents
            GROUP BY source
            ORDER BY uploaded_at DESC, source ASC
            """
        ).fetchall()
    return [dict(row) for row in rows]


def delete_source(source: str) -> int:
    """Delete all document chunks matching source and return deleted row count."""
    with get_db() as conn:
        cursor = conn.execute("DELETE FROM documents WHERE source = ?", (source,))
        return int(cursor.rowcount)
