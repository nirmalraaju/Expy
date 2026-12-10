import { useCallback, useEffect, useRef, useState } from "react";
import ChatInput from "../components/ChatInput";
import ConfirmModal from "../components/ConfirmModal";
import MessageBubble from "../components/MessageBubble";
import {
  createConversation,
  deleteConversation,
  getConversation,
  getConversations,
  sendChat,
} from "../lib/api";

const ACTIVE_CONV_KEY = "expy_active_conversation_id";

const SUGGESTED_PROMPTS = [
  "I spent 450 on groceries today",
  "How much did I spend on food this month?",
  "What was the Amazon charge on my statement?",
  "What did we discuss in my previous conversations?",
];

export default function Chat() {
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(
    () => localStorage.getItem(ACTIVE_CONV_KEY) || null
  );
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [convToDelete, setConvToDelete] = useState(null);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  const refreshConversations = useCallback(async () => {
    try {
      const list = await getConversations();
      setConversations(list);
    } catch {
      // Sidebar refresh errors are non-fatal
    }
  }, []);

  const loadConversation = useCallback(async (id) => {
    if (!id) {
      setMessages([]);
      return;
    }
    setLoadingHistory(true);
    setError("");
    try {
      const detail = await getConversation(id);
      setConversationId(detail.id);
      localStorage.setItem(ACTIVE_CONV_KEY, detail.id);
      setMessages(
        (detail.messages || []).map((m) => ({
          role: m.role,
          content: m.content,
        }))
      );
    } catch {
      localStorage.removeItem(ACTIVE_CONV_KEY);
      setConversationId(null);
      setMessages([]);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    refreshConversations();
    if (conversationId) {
      loadConversation(conversationId);
    }
    // Load initial active conversation once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleNewChat = async () => {
    setError("");
    try {
      const created = await createConversation();
      setConversationId(created.id);
      localStorage.setItem(ACTIVE_CONV_KEY, created.id);
      setMessages([]);
      await refreshConversations();
    } catch (err) {
      setError(err.message || "Could not create a new conversation.");
    }
  };

  const handleSend = async (content) => {
    const nextMessages = [...messages, { role: "user", content }];
    setMessages(nextMessages);
    setLoading(true);
    setError("");

    try {
      const data = await sendChat(nextMessages, conversationId);
      if (data.conversation_id) {
        setConversationId(data.conversation_id);
        localStorage.setItem(ACTIVE_CONV_KEY, data.conversation_id);
      }
      setMessages([...nextMessages, { role: "assistant", content: data.reply }]);
      await refreshConversations();
    } catch (err) {
      setError(err.message || "Failed to get a response from the assistant.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!convToDelete) return;
    setDeleting(true);
    setError("");
    try {
      await deleteConversation(convToDelete.id);
      if (conversationId === convToDelete.id) {
        setConversationId(null);
        localStorage.removeItem(ACTIVE_CONV_KEY);
        setMessages([]);
      }
      setConvToDelete(null);
      await refreshConversations();
    } catch (err) {
      setError(err.message || "Failed to delete conversation.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div className="chat-title-wrap">
          <h1>Chat Assistant</h1>
          {conversationId && (
            <span className="conv-id-badge" title={conversationId}>
              ID: {conversationId.slice(0, 8)}
            </span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleNewChat}
          disabled={loading}
        >
          + New Chat
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="chat-layout">
        <aside className="card conv-sidebar" aria-label="Saved conversations">
          <div className="conv-sidebar-header">History</div>
          {!conversations.length ? (
            <div className="muted conv-empty">No saved conversations yet.</div>
          ) : (
            <ul className="conv-list">
              {conversations.map((conv) => (
                <li
                  key={conv.id}
                  className={`conv-item ${
                    conv.id === conversationId ? "conv-item-active" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="conv-select"
                    onClick={() => loadConversation(conv.id)}
                    disabled={loading}
                  >
                    <span className="conv-title">{conv.title}</span>
                    <span className="conv-meta">
                      {conv.id.slice(0, 8)} • {conv.updated_at.slice(0, 10)}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="conv-delete-btn"
                    title="Delete conversation"
                    onClick={() => setConvToDelete(conv)}
                    disabled={loading}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div className="card chat-card">
          <div className="chat-messages">
            {loadingHistory ? (
              <div className="chat-empty muted">Loading conversation...</div>
            ) : messages.length === 0 ? (
              <div className="chat-empty">
                <p className="muted">
                  Ask me to log an expense, total your spending, search uploaded receipts, or recall past conversations.
                </p>
                <div className="prompt-chips">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="prompt-chip"
                      onClick={() => handleSend(prompt)}
                      disabled={loading}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <MessageBubble key={idx} role={msg.role} content={msg.content} />
              ))
            )}

            {loading && (
              <div className="chat-row chat-row-assistant">
                <div className="chat-bubble chat-bubble-assistant typing-indicator">
                  Assistant is thinking...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <ChatInput onSend={handleSend} disabled={loading} />
        </div>
      </div>

      <ConfirmModal
        open={Boolean(convToDelete)}
        title="Delete Conversation"
        message={
          convToDelete
            ? `Delete conversation "${convToDelete.title}" (${convToDelete.id.slice(0, 8)})?`
            : ""
        }
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConvToDelete(null)}
      />
    </div>
  );
}
