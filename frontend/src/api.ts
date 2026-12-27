import type {
  Cart,
  ChatMessage,
  MenuDish,
  Order,
  OrderConfirmation,
  Restaurant,
  ToolCallTrace,
  UserProfile,
} from "./types";

export const API_BASE =
  import.meta.env.VITE_API_URL?.replace(/\/$/, "") || "http://localhost:4000";

const TOKEN_KEY = "twiggy_auth_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  auth = true
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data.error === "string"
        ? data.error
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  register(payload: {
    email: string;
    password: string;
    name: string;
    city: string;
    diet: string;
    allergens: string[];
    budget: number;
  }) {
    return request<{ token: string; apiToken: string; user: UserProfile }>(
      "/api/auth/register",
      { method: "POST", body: JSON.stringify(payload) },
      false
    );
  },

  login(payload: { email: string; password: string }) {
    return request<{ token: string; apiToken: string; user: UserProfile }>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify(payload) },
      false
    );
  },

  quickDemoLogin(payload: {
    city?: string;
    diet?: string;
    allergens?: string[];
    budget?: number;
    name?: string;
  }) {
    return request<{ token: string; user: UserProfile }>(
      "/api/eval/token",
      { method: "POST", body: JSON.stringify(payload) },
      false
    );
  },

  getProfile() {
    return request<{ profile: UserProfile }>("/api/profile");
  },

  updateProfile(payload: Partial<UserProfile>) {
    return request<{ profile: UserProfile }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  getRestaurants(params: {
    city?: string;
    cuisine?: string;
    query?: string;
    openOnly?: boolean;
  }) {
    const qs = new URLSearchParams();
    if (params.city) qs.set("city", params.city);
    if (params.cuisine) qs.set("cuisine", params.cuisine);
    if (params.query) qs.set("query", params.query);
    if (params.openOnly !== undefined)
      qs.set("openOnly", String(params.openOnly));
    qs.set("limit", "40");
    return request<{ city: string; count: number; restaurants: Restaurant[] }>(
      `/api/restaurants?${qs.toString()}`
    );
  },

  getMenu(restaurantId: string, safeOnly = false) {
    return request<{
      restaurant: Restaurant;
      dishCount: number;
      dishes: MenuDish[];
    }>(`/api/restaurants/${restaurantId}/menu?safeOnly=${safeOnly}`);
  },

  getCart() {
    return request<{ cart: Cart }>("/api/cart");
  },

  addToCart(dishId: string, quantity = 1, replaceCart = false) {
    return request<{ cart: Cart }>("/api/cart/items", {
      method: "POST",
      body: JSON.stringify({ dishId, quantity, replaceCart }),
    });
  },

  updateCartItem(dishId: string, quantity: number) {
    return request<{ cart: Cart }>(`/api/cart/items/${dishId}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    });
  },

  clearCart() {
    return request<{ cart: Cart }>("/api/cart", { method: "DELETE" });
  },

  requestConfirmation(deliveryAddress?: string) {
    return request<OrderConfirmation>("/api/orders/confirm", {
      method: "POST",
      body: JSON.stringify(deliveryAddress ? { deliveryAddress } : {}),
    });
  },

  placeOrder(confirmationId: string, deliveryAddress?: string) {
    return request<{ order: Order }>("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        confirmation_id: confirmationId,
        ...(deliveryAddress ? { deliveryAddress } : {}),
      }),
    });
  },

  getOrders() {
    return request<{ orders: Order[] }>("/api/orders");
  },

  cancelOrder(orderId: string) {
    return request<{ order: Order }>(`/api/orders/${orderId}/cancel`, {
      method: "POST",
    });
  },

  advanceOrder(orderId: string) {
    return request<{ order: Order }>(`/api/orders/${orderId}/advance`, {
      method: "POST",
    });
  },

  chat(messages: Array<{ role: "user" | "assistant"; content: string }>) {
    return request<{
      reply: string;
      toolCalls: ToolCallTrace[];
      confirmation: OrderConfirmation | null;
      order: Order | null;
      metrics: ChatMessage["metrics"];
    }>("/api/chat", {
      method: "POST",
      body: JSON.stringify({ messages }),
    });
  },
};