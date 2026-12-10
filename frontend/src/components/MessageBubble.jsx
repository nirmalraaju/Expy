export default function MessageBubble({ role, content }) {
  const isUser = role === "user";

  return (
    <div className={`chat-row ${isUser ? "chat-row-user" : "chat-row-assistant"}`}>
      <div className={`chat-bubble ${isUser ? "chat-bubble-user" : "chat-bubble-assistant"}`}>
        <div className="chat-role">{isUser ? "You" : "Assistant"}</div>
        <div className="chat-text">{content}</div>
      </div>
    </div>
  );
}
