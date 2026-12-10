import { useRef, useState } from "react";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ".pdf,.txt,.md,.csv,.docx";

export default function UploadBox({ onUpload, uploading }) {
  const inputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [localError, setLocalError] = useState("");

  const handleFileChange = (e) => {
    setLocalError("");
    const files = Array.from(e.target.files || []);
    if (!files.length) {
      setSelectedFiles([]);
      return;
    }

    const oversized = files.filter((f) => f.size > MAX_BYTES);
    const valid = files.filter((f) => f.size <= MAX_BYTES);
    if (oversized.length > 0) {
      const names = oversized.map((f) => f.name).join(", ");
      setLocalError(`Skipped file(s) exceeding 10 MB limit: ${names}`);
    }
    setSelectedFiles(valid);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFiles.length || uploading) return;
    setLocalError("");

    const ok = await onUpload(selectedFiles);
    if (ok) {
      setSelectedFiles([]);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <form className="card upload-card" onSubmit={handleSubmit}>
      <div className="card-header">
        <h2>Upload Documents</h2>
        <span className="muted upload-hint">
          Supported: .pdf, .txt, .md, .csv, .docx (max 10 MB per file)
        </span>
      </div>

      {localError && <div className="alert alert-error">{localError}</div>}

      <div className="upload-row">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED}
          onChange={handleFileChange}
          disabled={uploading}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!selectedFiles.length || uploading}
        >
          {uploading
            ? "Uploading & Indexing..."
            : selectedFiles.length > 1
              ? `Upload ${selectedFiles.length} Files`
              : "Upload"}
        </button>
      </div>

      {selectedFiles.length > 0 && (
        <ul className="upload-file-list">
          {selectedFiles.map((file) => (
            <li key={`${file.name}-${file.size}`}>
              {file.name} ({(file.size / 1024).toFixed(1)} KB)
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
