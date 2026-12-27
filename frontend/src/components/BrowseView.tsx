import { useEffect, useState } from "react";
import { AlertTriangle, Plus, ShieldCheck, X } from "lucide-react";
import { api } from "../api";
import type { MenuDish, Restaurant, UserProfile } from "../types";

interface Props {
  user: UserProfile;
  onSync: () => Promise<void>;
}

export default function BrowseView({ user, onSync }: Props) {
  const [query, setQuery] = useState("");
  const [openOnly, setOpenOnly] = useState(true);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedRest, setSelectedRest] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<MenuDish[]>([]);
  const [safeOnly, setSafeOnly] = useState(true);
  const [menuLoading, setMenuLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  async function loadRestaurants() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getRestaurants({
        city: user.city,
        query: query || undefined,
        openOnly,
      });
      setRestaurants(res.restaurants);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load restaurants");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRestaurants();
  }, [user.city, openOnly]);

  async function openMenu(r: Restaurant, onlySafe = safeOnly) {
    setSelectedRest(r);
    setMenuLoading(true);
    setToast(null);
    try {
      const res = await api.getMenu(r.id, onlySafe);
      setDishes(res.dishes);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to load menu");
    } finally {
      setMenuLoading(false);
    }
  }

  async function handleAddDish(dish: MenuDish) {
    setToast(null);
    try {
      await api.addToCart(dish.id, 1, false);
      await onSync();
      setToast(`Added "${dish.name}" to cart!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to add dish";
      if (msg.includes("already has items from restaurant")) {
        const replace = window.confirm(
          `${msg}\n\nReplace your current cart with "${dish.name}"?`
        );
        if (replace) {
          await api.addToCart(dish.id, 1, true);
          await onSync();
          setToast(`Replaced cart with "${dish.name}"!`);
        }
      } else {
        setToast(msg);
      }
    }
  }

  return (
    <div>
      <div
        className="card"
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <input
          className="input"
          style={{ flex: 1, minWidth: 220 }}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && loadRestaurants()}
          placeholder={`Search restaurants or cuisines in ${user.city}...`}
        />
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14 }}>
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => setOpenOnly(e.target.checked)}
          />
          Open only
        </label>
        <button type="button" className="btn btn-primary" onClick={loadRestaurants}>
          Search
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {loading && <p style={{ color: "var(--muted)" }}>Loading restaurants in {user.city}...</p>}

      <div className="grid-cards">
        {restaurants.map((r) => (
          <div key={r.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <strong>{r.name}</strong>
              <span className={`pill ${r.isOpen ? "green" : "red"}`}>
                {r.isOpen ? "Open" : "Closed"}
              </span>
            </div>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>
              {r.cuisine} • ★ {r.rating} • ~{r.estimatedEtaMinutes} min • {"₹".repeat(r.priceBand)}
            </div>
            <div style={{ fontSize: 12, color: "#166534" }}>
              {r.safeDishCount} / {r.totalDishCount} dishes safe for your profile
            </div>
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginTop: "auto" }}
              onClick={() => openMenu(r)}
            >
              View Menu ({r.id})
            </button>
          </div>
        ))}
      </div>

      {selectedRest && (
        <div className="modal-backdrop" onClick={() => setSelectedRest(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <strong>{selectedRest.name}</strong>{" "}
                <span className="pill">{selectedRest.id}</span>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>
                  {selectedRest.cuisine} • {selectedRest.openHours} •{" "}
                  {selectedRest.isOpen ? "Open" : "Closed"}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSelectedRest(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={safeOnly}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setSafeOnly(next);
                      void openMenu(selectedRest, next);
                    }}
                  />
                  Show only safe dishes ({user.diet}, no {user.allergens.join(", ") || "allergens"})
                </label>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>
                  {dishes.length} dishes
                </span>
              </div>

              {toast && <div className="alert alert-success">{toast}</div>}
              {menuLoading && <p style={{ color: "var(--muted)" }}>Loading menu...</p>}

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {dishes.map((d) => (
                  <div
                    key={d.id}
                    className="card"
                    style={{
                      padding: 12,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      opacity: d.safeForUser ? 1 : 0.65,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {d.name}{" "}
                        <span style={{ fontSize: 12, color: "var(--muted)" }}>({d.id})</span>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                        <span className={`pill ${d.vegType === "veg" ? "green" : "amber"}`}>
                          {d.vegType}
                        </span>
                        {d.jainFriendly && <span className="pill green">Jain</span>}
                        <span className="pill">Spice {d.spiceLevel}/5</span>
                        <span className="pill">ETA {d.etaMinutes}m</span>
                        {d.safeForUser ? (
                          <span className="pill green">
                            <ShieldCheck size={11} style={{ verticalAlign: "middle" }} /> Safe
                          </span>
                        ) : (
                          <span className="pill red">
                            <AlertTriangle size={11} style={{ verticalAlign: "middle" }} /> Blocked
                          </span>
                        )}
                      </div>
                      {d.allergens.length > 0 && (
                        <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                          Allergens: {d.allergens.join(", ")}
                        </div>
                      )}
                    </div>

                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontWeight: 700, marginBottom: 6 }}>₹{d.price}</div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!selectedRest.isOpen || !d.safeForUser}
                        onClick={() => handleAddDish(d)}
                      >
                        <Plus size={14} /> Add
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}