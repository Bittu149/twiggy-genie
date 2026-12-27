export interface UserProfile {
  id: string;
  email: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  diet: "jain" | "veg" | "eggetarian" | "nonveg";
  allergens: string[];
  budget: number;
  apiToken: string;
  createdAt: string;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  travelMinutes: number;
  estimatedEtaMinutes: number;
  safeDishCount: number;
  totalDishCount: number;
}

export interface MenuDish {
  id: string;
  restaurantId: string;
  name: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  etaMinutes: number;
  rating: number;
  safeForUser: boolean;
  dietCompatible: boolean;
  allergenSafe: boolean;
  conflictingAllergens: string[];
}

export interface CartItem {
  id: string;
  dishId: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  allergens: string[];
  price: number;
  quantity: number;
  lineTotal: number;
  prepMinutes: number;
}

export interface Cart {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    isOpen: boolean;
    rating: number;
  } | null;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  etaMinutes: number;
  cartHash: string;
}

export interface OrderConfirmation {
  confirmation_id: string;
  expiresAt: string;
  requiresHighValueConfirm: boolean;
  deliveryAddress: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
  };
  items: CartItem[];
  totalAmount: number;
  etaMinutes: number;
  message: string;
}

export interface Order {
  id: string;
  status:
    | "PLACED"
    | "ACCEPTED"
    | "PREPARING"
    | "OUT_FOR_DELIVERY"
    | "DELIVERED"
    | "CANCELLED";
  totalAmount: number;
  etaMinutes: number;
  deliveryAddress: string;
  createdAt: string;
  updatedAt: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
  };
  items: Array<{
    dishId: string;
    dishName: string;
    price: number;
    quantity: number;
    lineTotal: number;
  }>;
}

export interface ToolCallTrace {
  name: string;
  args: Record<string, unknown>;
  result: unknown;
  isError: boolean;
  latencyMs: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolCallTrace[];
  confirmation?: OrderConfirmation | null;
  order?: Order | null;
  metrics?: {
    model: string;
    latencyMs: number;
    toolCallCount: number;
    totalTokens: number;
    estimatedCostUsd: number;
  };
}