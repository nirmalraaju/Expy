"""Document text extraction for PDF, DOCX, and plain-text uploads."""

from io import BytesIO

import docx
import pymupdf
from pypdf import PdfReader

from .config import ENABLE_PDF_OCR


def _extract_pdf_text(data: bytes) -> str:
    """Extract text from a PDF using pypdf, falling back to PyMuPDF and optional OCR."""
    parts: list[str] = []
    reader = PdfReader(BytesIO(data))
    for page in reader.pages:
        page_text = (page.extract_text() or "").strip()
        if page_text:
            parts.append(page_text)

    if parts:
        return "\n\n".join(parts)

    # Fallback to PyMuPDF text extraction for PDFs pypdf misses
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        for page in doc:
            page_text = page.get_text("text").strip()
            if page_text:
                parts.append(page_text)

        if parts:
            return "\n\n".join(parts)

        if ENABLE_PDF_OCR:
            from rapidocr_onnxruntime import RapidOCR

            ocr = RapidOCR()
            for page in doc:
                pix = page.get_pixmap(dpi=150)
                result, _ = ocr(pix.tobytes("png"))
                if result:
                    lines = [item[1] for item in result if len(item) > 1 and item[1]]
                    if lines:
                        parts.append("\n".join(lines))

    if not parts:
        raise ValueError(
            "This PDF has no extractable text; it may be a scanned image."
        )
    return "\n\n".join(parts)


def _extract_docx_text(data: bytes) -> str:
    """Extract paragraph text from a .docx Word document."""
    document = docx.Document(BytesIO(data))
    paragraphs = [p.text.strip() for p in document.paragraphs if p.text.strip()]
    text = "\n\n".join(paragraphs)
    if not text:
        raise ValueError("The uploaded DOCX file contains no extractable text.")
    return text


def extract_text(data: bytes, extension: str) -> str:
    """Extract UTF-8 text from supported document bytes based on file extension."""
    ext = extension.lower()
    if ext == ".pdf":
        return _extract_pdf_text(data)
    if ext == ".docx":
        return _extract_docx_text(data)
    if ext in {".txt", ".md", ".csv"}:
        text = data.decode("utf-8", errors="ignore").strip()
        if not text:
            raise ValueError("The uploaded text file is empty.")
        return text
    raise ValueError(f"Unsupported file type: {ext}")
