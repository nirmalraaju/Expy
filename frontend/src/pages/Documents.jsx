import { useCallback, useEffect, useState } from "react";
import ConfirmModal from "../components/ConfirmModal";
import DocumentList from "../components/DocumentList";
import UploadBox from "../components/UploadBox";
import { deleteUpload, getUploads, uploadDocuments } from "../lib/api";

export default function Documents() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [sourceToDelete, setSourceToDelete] = useState("");

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getUploads();
      setDocuments(data);
    } catch (err) {
      setError(err.message || "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleUpload = async (files) => {
    setUploading(true);
    setError("");
    setStatusMessage("");
    try {
      const res = await uploadDocuments(files);
      const uploaded = res.uploaded || [];
      const errors = res.errors || [];

      if (uploaded.length > 0) {
        const summary = uploaded
          .map((item) => `"${item.source}" (${item.chunks} chunks)`)
          .join(", ");
        setStatusMessage(`Indexed ${summary}.`);
      }
      if (errors.length > 0) {
        const errSummary = errors
          .map((item) => `${item.source}: ${item.detail}`)
          .join(" | ");
        setError(errSummary);
      }

      await loadDocuments();
      return uploaded.length > 0;
    } catch (err) {
      setError(err.message || "Upload failed.");
      return false;
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!sourceToDelete) return;
    setDeleting(true);
    setError("");
    setStatusMessage("");
    try {
      await deleteUpload(sourceToDelete);
      setStatusMessage(`Deleted "${sourceToDelete}".`);
      setSourceToDelete("");
      await loadDocuments();
    } catch (err) {
      setError(err.message || "Failed to delete document.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <h1>Documents</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {statusMessage && <div className="alert alert-success">{statusMessage}</div>}

      <UploadBox onUpload={handleUpload} uploading={uploading} />

      <DocumentList
        documents={documents}
        loading={loading}
        onDelete={(source) => setSourceToDelete(source)}
      />

      <ConfirmModal
        open={Boolean(sourceToDelete)}
        title="Delete Document"
        message={`Delete "${sourceToDelete}" and all of its indexed chunks?`}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setSourceToDelete("")}
      />
    </div>
  );
}
