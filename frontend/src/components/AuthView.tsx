import { useState, type FormEvent } from "react";
import { Sparkles } from "lucide-react";
import { api, setStoredToken } from "../api";
import type { UserProfile } from "../types";

interface Props {
  onAuth: (user: UserProfile) => void;
}

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

export default function AuthView({ onAuth }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [allergensText, setAllergensText] = useState("peanut");
  const [budget, setBudget] = useState(500);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "login") {
        const res = await api.login({ email, password });
        setStoredToken(res.token);
        onAuth(res.user);
      } else {
        const allergens = allergensText
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        const res = await api.register({
          email,
          password,
          name: name || "Twiggy User",
          city,
          diet,
          allergens,
          budget,
        });
        setStoredToken(res.token);
        onAuth(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setError(null);
    setLoading(true);
    try {
      const res = await api.quickDemoLogin({
        name: "Demo User",
        city: "Bengaluru",
        diet: "veg",
        allergens: ["peanut"],
        budget: 500,
      });
      setStoredToken(res.token);
      onAuth(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand" style={{ marginBottom: 6 }}>
          <Sparkles size={22} />
          <span>Twiggy + Genie</span>
          <span className="sub">MCP AI Agent</span>
        </div>
        <p style={{ color: "var(--muted)", fontSize: 14, marginTop: 0 }}>
          Sign in to browse restaurants, chat with Genie, and track orders live.
        </p>

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: "100%", marginBottom: 14 }}
          onClick={handleDemoLogin}
          disabled={loading}
        >
          <Sparkles size={16} />
          1-Click Quick Demo (Bengaluru • Veg • No Peanuts)
        </button>

        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <button
            type="button"
            className={`btn ${mode === "login" ? "btn-primary" : ""}`}
            style={{ flex: 1 }}
            onClick={() => setMode("login")}
          >
            Login
          </button>
          <button
            type="button"
            className={`btn ${mode === "register" ? "btn-primary" : ""}`}
            style={{ flex: 1 }}
            onClick={() => setMode("register")}
          >
            Register
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {mode === "register" && (
            <div className="field">
              <label>Name</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                required
              />
            </div>
          )}

          <div className="field">
            <label>Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="field">
            <label>Password</label>
            <input
              className="input"
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 6 characters"
              required
            />
          </div>

          {mode === "register" && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field">
                  <label>City</label>
                  <select
                    className="select"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>Strict Diet</label>
                  <select
                    className="select"
                    value={diet}
                    onChange={(e) => setDiet(e.target.value)}
                  >
                    <option value="jain">Jain</option>
                    <option value="veg">Vegetarian</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-Veg</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field">
                  <label>Allergens (comma separated)</label>
                  <input
                    className="input"
                    value={allergensText}
                    onChange={(e) => setAllergensText(e.target.value)}
                    placeholder="peanut, dairy"
                  />
                </div>

                <div className="field">
                  <label>Default Budget (₹)</label>
                  <input
                    className="input"
                    type="number"
                    min={100}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value) || 500)}
                  />
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: 4 }}
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Login"
                : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}