import { useCallback, useEffect, useState } from "react";
import { LogOut, Package, Sparkles, Store, User } from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import type { Cart, Order, UserProfile } from "./types";
import AuthView from "./components/AuthView";
import GenieChat from "./components/GenieChat";
import BrowseView from "./components/BrowseView";
import OrdersView from "./components/OrdersView";
import ProfileView from "./components/ProfileView";

type Tab = "genie" | "browse" | "orders" | "profile";

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<Tab>("genie");
  const [cart, setCart] = useState<Cart | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);

  const syncData = useCallback(async () => {
    try {
      const [cRes, oRes] = await Promise.all([api.getCart(), api.getOrders()]);
      setCart(cRes.cart);
      setOrders(oRes.orders);
    } catch {
      // ignore background sync errors
    }
  }, []);

  useEffect(() => {
    async function init() {
      const token = getStoredToken();
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const res = await api.getProfile();
        setUser(res.profile);
        await syncData();
      } catch {
        setStoredToken(null);
      } finally {
        setBooting(false);
      }
    }
    void init();
  }, [syncData]);

  function handleAuth(u: UserProfile) {
    setUser(u);
    void syncData();
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setCart(null);
    setOrders([]);
  }

  if (booting) {
    return (
      <div className="auth-wrap">
        <div className="card">Loading Twiggy + Genie...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuth={handleAuth} />;
  }

  return (
    <div>
      <header className="topbar">
        <div className="brand">
          <Sparkles size={20} />
          <span>Twiggy</span>
          <span className="sub">Genie AI</span>
        </div>

        <nav className="nav-tabs">
          <button
            type="button"
            className={`nav-tab ${tab === "genie" ? "active" : ""}`}
            onClick={() => setTab("genie")}
          >
            <Sparkles size={15} /> Genie Chat
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === "browse" ? "active" : ""}`}
            onClick={() => setTab("browse")}
          >
            <Store size={15} /> Browse{" "}
            {cart && cart.itemCount > 0 ? `(${cart.itemCount})` : ""}
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === "orders" ? "active" : ""}`}
            onClick={() => setTab("orders")}
          >
            <Package size={15} /> Orders ({orders.length})
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === "profile" ? "active" : ""}`}
            onClick={() => setTab("profile")}
          >
            <User size={15} /> Profile
          </button>
        </nav>

        <div className="user-pills">
          <span className="pill">{user.city}</span>
          <span className="pill green">{user.diet}</span>
          {user.allergens.length > 0 && (
            <span className="pill red">No: {user.allergens.join(", ")}</span>
          )}
          <button type="button" className="btn btn-sm" onClick={handleLogout}>
            <LogOut size={14} /> Logout
          </button>
        </div>
      </header>

      <main className="container">
        {tab === "genie" && (
          <GenieChat
            user={user}
            cart={cart}
            onSync={syncData}
            onOrderPlaced={() => setTab("orders")}
          />
        )}
        {tab === "browse" && <BrowseView user={user} onSync={syncData} />}
        {tab === "orders" && (
          <OrdersView orders={orders} onRefresh={syncData} />
        )}
        {tab === "profile" && (
          <ProfileView
            user={user}
            onUpdated={(u) => {
              setUser(u);
              void syncData();
            }}
          />
        )}
      </main>
    </div>
  );
}