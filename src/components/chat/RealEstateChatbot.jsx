import { Link } from 'react-router-dom';

function formatInr(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount)) return 'INR 0';
  return `INR ${amount.toLocaleString('en-IN')}`;
}

export default function RealEstateChatbot({
  open,
  onToggle,
  messages,
  input,
  onInputChange,
  onSend,
  loading,
}) {
  return (
    <aside className={`chatbot-shell ${open ? 'open' : ''}`}>
      {open ? (
        <section className="chatbot-panel">
          <header className="chatbot-head">
            <div>
              <strong>S&amp;D Advisor</strong>
              <p>AI property recommendations</p>
            </div>
            <button className="btn ghost" onClick={onToggle}>Close</button>
          </header>
          <div className="chatbot-log">
            {messages.map((message) => (
              <article key={message.id} className={`chat-msg ${message.role === 'user' ? 'user' : 'assistant'}`}>
                <p>{message.text}</p>
                {message.role === 'assistant' && Array.isArray(message.recommendations) && message.recommendations.length > 0 ? (
                  <div className="chatbot-reco-list">
                    {message.recommendations.slice(0, 3).map((property) => (
                      <div key={property.id} className="chatbot-reco-item">
                        <div>
                          <strong>{property.title}</strong>
                          <span>{property.locality}, {property.district || property.city}, {property.state}</span>
                        </div>
                        <div className="chatbot-reco-meta">
                          <span>{formatInr(property.price)}</span>
                          <Link className="btn ghost" to={`/property/${property.id}`}>View</Link>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
            {loading ? <p className="chatbot-typing">Advisor is finding best matches...</p> : null}
          </div>
          <form
            className="chatbot-input"
            onSubmit={(event) => {
              event.preventDefault();
              onSend();
            }}
          >
            <input
              value={input}
              onChange={(event) => onInputChange(event.target.value)}
              placeholder="e.g. Need 3 BHK under 80 lakh in Pune for sale"
              disabled={loading}
            />
            <button className="btn primary" type="submit" disabled={loading || !String(input || '').trim()}>
              Send
            </button>
          </form>
        </section>
      ) : null}
      <button className="chatbot-toggle" onClick={onToggle}>
        Property Advisor
      </button>
    </aside>
  );
}
