export default function DocumentList({ documents, loading, onDelete }) {
  if (loading) {
    return <div className="card muted">Loading uploaded documents...</div>;
  }

  if (!documents.length) {
    return (
      <div className="card empty-state">
        No documents uploaded yet. Upload a receipt or statement above to search it in Chat.
      </div>
    );
  }

  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Filename</th>
            <th className="num">Chunks</th>
            <th>Uploaded At</th>
            <th className="actions-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {documents.map((doc) => (
            <tr key={doc.source}>
              <td>{doc.source}</td>
              <td className="num">{doc.chunks}</td>
              <td>{doc.uploaded_at}</td>
              <td className="actions-col">
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => onDelete(doc.source)}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
