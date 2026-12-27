import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../api";
import type { Order } from "../types";

interface Props {
  orders: Order[];
  onRefresh: () => Promise<void>;
}

const STAGES: Order["status"][] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export default function OrdersView({ orders, onRefresh }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Auto-poll live order statuses every 8 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      void onRefresh();
    }, 8000);
    return () => clearInterval(timer);
  }, [onRefresh]);

  async function handleAdvance(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await api.advanceOrder(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to advance order");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await api.cancelOrder(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to cancel order");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 14,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 20 }}>Your Orders ({orders.length})</h2>
        <button type="button" className="btn btn-sm" onClick={() => onRefresh()}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {orders.length === 0 ? (
        <div className="card" style={{ color: "var(--muted)" }}>
          No orders yet. Ask Genie to order something or pick a dish from Browse!
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {orders.map((o) => {
            const stageIdx = STAGES.indexOf(o.status);
            const canCancel = o.status === "PLACED" || o.status === "ACCEPTED";
            const canAdvance =
              o.status !== "DELIVERED" && o.status !== "CANCELLED";

            return (
              <div key={o.id} className="card">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <div>
                    <strong>{o.restaurant.name}</strong>{" "}
                    <span className="pill">{o.restaurant.cuisine}</span>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      Order #{o.id} • ETA {o.etaMinutes} min • {o.deliveryAddress}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <strong style={{ fontSize: 16 }}>₹{o.totalAmount}</strong>
                    <div>
                      <span
                        className={`pill ${
                          o.status === "CANCELLED"
                            ? "red"
                            : o.status === "DELIVERED"
                              ? "green"
                              : "orange"
                        }`}
                      >
                        {o.status}
                      </span>
                    </div>
                  </div>
                </div>

                {o.status === "CANCELLED" ? (
                  <div className="stepper">
                    <div className="step cancelled">CANCELLED</div>
                  </div>
                ) : (
                  <div className="stepper">
                    {STAGES.map((st, idx) => (
                      <div
                        key={st}
                        className={`step ${
                          idx < stageIdx
                            ? "done"
                            : idx === stageIdx
                              ? "current"
                              : ""
                        }`}
                      >
                        {st.replace(/_/g, " ")}
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ fontSize: 13, marginBottom: 10 }}>
                  {o.items.map((i) => (
                    <div key={i.dishId}>
                      • {i.dishName} × {i.quantity} — ₹{i.lineTotal}
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  {canAdvance && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={busyId === o.id}
                      onClick={() => handleAdvance(o.id)}
                    >
                      Simulate Next Stage
                    </button>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      disabled={busyId === o.id}
                      onClick={() => handleCancel(o.id)}
                    >
                      Cancel Order
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}