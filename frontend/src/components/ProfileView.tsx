import { useState, type FormEvent } from "react";
import { Check, Copy } from "lucide-react";
import { API_BASE, api } from "../api";
import type { UserProfile } from "../types";

interface Props {
  user: UserProfile;
  onUpdated: (u: UserProfile) => void;
}

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

export default function ProfileView({ user, onUpdated }: Props) {
  const [name, setName] = useState(user.name);
  const [city, setCity] = useState(user.city);
  const [address, setAddress] = useState(user.address);
  const [diet, setDiet] = useState<UserProfile["diet"]>(user.diet);
  const [allergensText, setAllergensText] = useState(user.allergens.join(", "));
  const [budget, setBudget] = useState(user.budget);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    setError(null);
    try {
      const allergens = allergensText
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const res = await api.updateProfile({
        name,
        city,
        address,
        diet,
        allergens,
        budget,
      });
      onUpdated(res.profile);
      setStatus("Profile updated! Guardrails now use your new settings.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  function handleCopyToken() {
    void navigator.clipboard.writeText(user.apiToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 360px", gap: 16 }}>
      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Dietary &amp; Delivery Profile</h2>
        {status && <div className="alert alert-success">{status}</div>}
        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSave}>
          <div className="field">
            <label>Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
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
                onChange={(e) => setDiet(e.target.value as UserProfile["diet"])}
              >
                <option value="jain">Jain</option>
                <option value="veg">Vegetarian</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-Veg</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label>Delivery Address</label>
            <input
              className="input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="field">
              <label>Allergens (comma separated)</label>
              <input
                className="input"
                value={allergensText}
                onChange={(e) => setAllergensText(e.target.value)}
                placeholder="peanut, dairy, gluten"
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

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, fontSize: 16 }}>Remote MCP Connection</h3>
        <p style={{ fontSize: 13, color: "var(--muted)" }}>
          Use this Bearer token to connect external MCP clients directly to your
          Twiggy MCP server.
        </p>

        <div className="field">
          <label>MCP Endpoint</label>
          <input className="input" readOnly value={`${API_BASE}/mcp`} />
        </div>

        <div className="field">
          <label>Bearer API Token</label>
          <div style={{ display: "flex", gap: 6 }}>
            <input className="input" readOnly value={user.apiToken} />
            <button type="button" className="btn btn-sm" onClick={handleCopyToken}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}