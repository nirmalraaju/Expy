const BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

function formatErrorDetail(detail, fallback) {
  if (!detail) return fallback;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => item?.msg || JSON.stringify(item))
      .join("; ");
  }
  return String(detail);
}

export async function apiRequest(path, options = {}) {
  const { body, headers: customHeaders = {}, ...rest } = options;
  const isFormData = body instanceof FormData;
  const headers = { ...customHeaders };

  let finalBody = body;
  if (body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
    finalBody = typeof body === "string" ? body : JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...rest,
    headers,
    body: finalBody,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = await response.json();
      message = formatErrorDetail(payload?.detail, message);
    } catch {
      if (response.statusText) {
        message = response.statusText;
      }
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }
  return response.json();
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      search.set(key, String(value).trim());
    }
  });
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export const getCategories = () => apiRequest("/categories");

export const getExpenses = (filters = {}) =>
  apiRequest(`/expenses${buildQuery(filters)}`);

export const createExpense = (data) =>
  apiRequest("/expenses", { method: "POST", body: data });

export const updateExpense = (id, data) =>
  apiRequest(`/expenses/${id}`, { method: "PUT", body: data });

export const deleteExpense = (id) =>
  apiRequest(`/expenses/${id}`, { method: "DELETE" });

export const getSummary = (filters = {}) =>
  apiRequest(`/summary${buildQuery(filters)}`);

export const sendChat = (messages, conversationId = null) =>
  apiRequest("/chat", {
    method: "POST",
    body: { messages, conversation_id: conversationId },
  });

export const getConversations = () => apiRequest("/conversations");

export const createConversation = (title = "New Conversation") =>
  apiRequest("/conversations", { method: "POST", body: { title } });

export const getConversation = (conversationId) =>
  apiRequest(`/conversations/${conversationId}`);

export const deleteConversation = (conversationId) =>
  apiRequest(`/conversations/${conversationId}`, { method: "DELETE" });

export const uploadDocument = (file) => {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest("/upload", { method: "POST", body: formData });
};

export const uploadDocuments = (files) => {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  return apiRequest("/uploads/batch", { method: "POST", body: formData });
};

export const getUploads = () => apiRequest("/uploads");

export const deleteUpload = (source) =>
  apiRequest(`/uploads${buildQuery({ source })}`, { method: "DELETE" });
