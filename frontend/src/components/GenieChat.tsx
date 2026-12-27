import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Check,
  Minus,
  Plus,
  Send,
  ShoppingCart,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import type { Cart, ChatMessage, UserProfile } from "../types";

interface Props {
  user: UserProfile;
  cart: Cart | null;
  onSync: () => Promise<void>;
  onOrderPlaced: () => void;
}

const QUICK_PROMPTS = [
  "Order something spicy under 300 that arrives in 30 minutes",
  "Show me safe high-rated dishes under 250",
  "What's in my cart right now?",
  "Show my recent orders",
];

export default function GenieChat({
  user,
  cart,
  onSync,
  onOrderPlaced,
}: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: `Hi ${user.name}! I'm Genie, your Twiggy AI assistant.\nI enforce your profile rules (${user.city} • ${user.diet.toUpperCase()} • avoid: ${user.allergens.length ? user.allergens.join(", ") : "none"}) and always ask for your confirmation before placing any order.\n\nWhat would you like to eat today?`,
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function sendText(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setError(null);
    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: trimmed },
    ];
    setMessages(nextMessages);
    setInput("");
    setSending(true);

    try {
      // Send clean user/assistant history (skip the initial greeting if first turn)
      const historyPayload = nextMessages
        .slice(1)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await api.chat(historyPayload);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.reply,
          toolCalls: res.toolCalls,
          confirmation: res.confirmation,
          order: res.order,
          metrics: res.metrics,
        },
      ]);
      await onSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach Genie");
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendText(input);
  }

  async function handleUpdateQty(dishId: string, qty: number) {
    setCartBusy(true);
    try {
      await api.updateCartItem(dishId, qty);
      await onSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update cart");
    } finally {
      setCartBusy(false);
    }
  }

  async function handleClearCart() {
    setCartBusy(true);
    try {
      await api.clearCart();
      await onSync();
    } finally {
      setCartBusy(false);
    }
  }

  async function handleDirectCheckout() {
    setCartBusy(true);
    setError(null);
    try {
      const conf = await api.requestConfirmation();
      const ok = window.confirm(
        `Confirm order from ${conf.restaurant.name}?\nTotal: ₹${conf.totalAmount} • ETA: ${conf.etaMinutes} min\nAddress: ${conf.deliveryAddress}`
      );
      if (!ok) return;
      await api.placeOrder(conf.confirmation_id);
      await onSync();
      onOrderPlaced();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setCartBusy(false);
    }
  }

  return (
    <div className="chat-shell">
      <div className="chat-box">
        <div
          style={{
            padding: "12px 16px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
            <Sparkles size={18} color="var(--brand)" />
            <span>Genie AI Ordering Agent</span>
          </div>
          <span className="pill orange">MCP + Guardrails Active</span>
        </div>

        <div className="chat-messages">
          {messages.map((m, idx) => (
            <div key={idx} className={`msg ${m.role}`}>
              <div>{m.content}</div>

              {m.confirmation && (
                <div
                  className="trace-box"
                  style={{
                    borderColor: "#fdba74",
                    background: "#fff7ed",
                    marginTop: 10,
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>
                    Order Confirmation Ready ({m.confirmation.restaurant.name})
                  </div>
                  <div style={{ fontSize: 12, marginBottom: 8 }}>
                    Total: <strong>₹{m.confirmation.totalAmount}</strong> • ETA:{" "}
                    <strong>{m.confirmation.etaMinutes} min</strong> •{" "}
                    {m.confirmation.deliveryAddress}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={sending}
                    onClick={() =>
                      sendText("Yes, looks great! Please confirm and place the order.")
                    }
                  >
                    <Check size={14} /> Confirm &amp; Place Order
                  </button>
                </div>
              )}

              {m.order && (
                <div
                  className="trace-box"
                  style={{
                    borderColor: "#86efac",
                    background: "#f0fdf4",
                    marginTop: 10,
                  }}
                >
                  <div style={{ fontWeight: 700, color: "#166534" }}>
                    Order Placed! ({m.order.status}) — ₹{m.order.totalAmount}
                  </div>
                  <div style={{ fontSize: 12, margin: "4px 0 8px" }}>
                    ID: {m.order.id} • ETA: {m.order.etaMinutes} min
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onOrderPlaced}
                  >
                    Track Live Order
                  </button>
                </div>
              )}

              {m.toolCalls && m.toolCalls.length > 0 && (
                <details className="trace-box">
                  <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                    MCP Tool Trace ({m.toolCalls.length} calls
                    {m.metrics ? ` • ${(m.metrics.latencyMs / 1000).toFixed(1)}s • ${m.metrics.totalTokens} tokens` : ""})
                  </summary>
                  {m.toolCalls.map((tc, i) => (
                    <div key={i} className="trace-item">
                      <strong>{tc.name}</strong> ({tc.latencyMs}ms)
                      {tc.isError && <span className="pill red" style={{ marginLeft: 6 }}>error</span>}
                      <div style={{ color: "var(--muted)", wordBreak: "break-word" }}>
                        args: {JSON.stringify(tc.args)}
                      </div>
                    </div>
                  ))}
                </details>
              )}
            </div>
          ))}

          {sending && (
            <div className="msg assistant" style={{ color: "var(--muted)" }}>
              Genie is calling MCP tools...
            </div>
          )}

          {error && <div className="alert alert-error">{error}</div>}
          <div ref={bottomRef} />
        </div>

        <div className="quick-prompts">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              className="chip"
              disabled={sending}
              onClick={() => sendText(p)}
            >
              {p}
            </button>
          ))}
        </div>

        <form className="chat-input-bar" onSubmit={handleSubmit}>
          <input
            className="input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie to find or order food..."
            disabled={sending}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={sending || !input.trim()}
          >
            <Send size={16} />
            Send
          </button>
        </form>
      </div>

      {/* Live Cart Sidebar */}
      <div className="card">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
            <ShoppingCart size={18} color="var(--brand)" />
            <span>Live Cart</span>
          </div>
          {cart && cart.items.length > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              disabled={cartBusy}
              onClick={handleClearCart}
            >
              <Trash2 size={14} /> Clear
            </button>
          )}
        </div>

        {!cart || cart.items.length === 0 ? (
          <p style={{ color: "var(--muted)", fontSize: 14, margin: 0 }}>
            Your cart is empty. Ask Genie or browse restaurants to add dishes.
          </p>
        ) : (
          <>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
              {cart.restaurant?.name}{" "}
              <span style={{ color: "var(--muted)", fontWeight: 400 }}>
                ({cart.restaurant?.cuisine})
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {cart.items.map((item) => (
                <div
                  key={item.dishId}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    paddingBottom: 8,
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  <div style={{ fontSize: 13 }}>
                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                    <div style={{ color: "var(--muted)" }}>
                      ₹{item.price} × {item.quantity} = ₹{item.lineTotal}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={cartBusy}
                      onClick={() => handleUpdateQty(item.dishId, item.quantity - 1)}
                    >
                      <Minus size={12} />
                    </button>
                    <span style={{ minWidth: 18, textAlign: "center", fontWeight: 600 }}>
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={cartBusy}
                      onClick={() => handleUpdateQty(item.dishId, item.quantity + 1)}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 12, fontSize: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Total</span>
                <strong>₹{cart.totalAmount}</strong>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  color: "var(--muted)",
                  fontSize: 13,
                }}
              >
                <span>Estimated ETA</span>
                <span>{cart.etaMinutes} min</span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 12 }}
              disabled={cartBusy}
              onClick={handleDirectCheckout}
            >
              Confirm &amp; Checkout
            </button>
          </>
        )}
      </div>
    </div>
  );
}