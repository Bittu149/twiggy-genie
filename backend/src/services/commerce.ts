import crypto from "crypto";
import type { User } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { calculateTravelMinutes } from "../lib/cities.js";
import { AppError } from "../lib/errors.js";
import {
  assertDishSafeForUser,
  evaluateDishSafety,
} from "../lib/guardrails.js";
import {
  getNextStage,
  syncOrderStatus,
} from "../lib/orderLifecycle.js";

const HIGH_VALUE_THRESHOLD = 1000;
const CONFIRMATION_TTL_MS = 10 * 60 * 1000; // 10 minutes

export interface SearchRestaurantsParams {
  city?: string;
  cuisine?: string;
  query?: string;
  openOnly?: boolean;
  maxPriceBand?: number;
  minRating?: number;
  maxEta?: number;
  limit?: number;
}

export async function searchRestaurants(
  user: User,
  params: SearchRestaurantsParams
) {
  const cityFilter = params.city?.trim() || user.city;
  const openOnly = params.openOnly ?? true;

  const restaurants = await prisma.restaurant.findMany({
    where: {
      ...(cityFilter
        ? { city: { equals: cityFilter, mode: "insensitive" } }
        : {}),
      ...(openOnly ? { isOpen: true } : {}),
      ...(params.cuisine
        ? { cuisine: { contains: params.cuisine.trim(), mode: "insensitive" } }
        : {}),
      ...(params.maxPriceBand ? { priceBand: { lte: params.maxPriceBand } } : {}),
      ...(params.minRating ? { rating: { gte: params.minRating } } : {}),
      ...(params.query
        ? {
            OR: [
              { name: { contains: params.query.trim(), mode: "insensitive" } },
              { cuisine: { contains: params.query.trim(), mode: "insensitive" } },
              { description: { contains: params.query.trim(), mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      dishes: true,
    },
    orderBy: { rating: "desc" },
  });

  const enriched = restaurants
    .map((r) => {
      const travelMinutes = calculateTravelMinutes(
        user.lat,
        user.lng,
        r.lat,
        r.lng
      );
      const safeDishes = r.dishes.filter(
        (d) => evaluateDishSafety(user, d).safe
      );
      const minPrep =
        safeDishes.length > 0
          ? Math.min(...safeDishes.map((d) => d.prepMinutes))
          : r.dishes.length > 0
            ? Math.min(...r.dishes.map((d) => d.prepMinutes))
            : 15;
      const estimatedEtaMinutes = minPrep + travelMinutes;

      return {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        openHours: r.openHours,
        isOpen: r.isOpen,
        priceBand: r.priceBand,
        travelMinutes,
        estimatedEtaMinutes,
        safeDishCount: safeDishes.length,
        totalDishCount: r.dishes.length,
      };
    })
    .filter((r) => (params.maxEta ? r.estimatedEtaMinutes <= params.maxEta : true));

  const limit = Math.min(Math.max(params.limit ?? 20, 1), 50);
  return {
    city: cityFilter,
    count: enriched.length,
    restaurants: enriched.slice(0, limit),
  };
}

export interface GetMenuParams {
  safeOnly?: boolean;
  maxPrice?: number;
  minSpice?: number;
  maxSpice?: number;
  maxEta?: number;
  query?: string;
}

export async function getRestaurantMenu(
  user: User,
  restaurantId: string,
  params: GetMenuParams = {}
) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    include: { dishes: { orderBy: { rating: "desc" } } },
  });

  if (!restaurant) {
    throw new AppError(404, "RESTAURANT_NOT_FOUND", `Restaurant ${restaurantId} not found`);
  }

  const travelMinutes = calculateTravelMinutes(
    user.lat,
    user.lng,
    restaurant.lat,
    restaurant.lng
  );

  const safeOnly = params.safeOnly ?? false;
  const queryLower = params.query?.trim().toLowerCase();

  const dishes = restaurant.dishes
    .map((d) => {
      const safety = evaluateDishSafety(user, d);
      const etaMinutes = d.prepMinutes + travelMinutes;
      return {
        id: d.id,
        restaurantId: d.restaurantId,
        name: d.name,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens,
        price: d.price,
        prepMinutes: d.prepMinutes,
        etaMinutes,
        rating: d.rating,
        safeForUser: safety.safe,
        dietCompatible: safety.dietCompatible,
        allergenSafe: safety.allergenSafe,
        conflictingAllergens: safety.conflictingAllergens,
      };
    })
    .filter((d) => {
      if (safeOnly && !d.safeForUser) return false;
      if (params.maxPrice !== undefined && d.price > params.maxPrice) return false;
      if (params.minSpice !== undefined && d.spiceLevel < params.minSpice) return false;
      if (params.maxSpice !== undefined && d.spiceLevel > params.maxSpice) return false;
      if (params.maxEta !== undefined && d.etaMinutes > params.maxEta) return false;
      if (queryLower && !d.name.toLowerCase().includes(queryLower)) return false;
      return true;
    });

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: restaurant.description,
      rating: restaurant.rating,
      openHours: restaurant.openHours,
      isOpen: restaurant.isOpen,
      priceBand: restaurant.priceBand,
      travelMinutes,
    },
    dishCount: dishes.length,
    dishes,
  };
}

export interface SearchDishesParams {
  city?: string;
  query?: string;
  cuisine?: string;
  maxPrice?: number;
  minSpice?: number;
  maxSpice?: number;
  maxEta?: number;
  openOnly?: boolean;
  safeOnly?: boolean;
  limit?: number;
}

export async function searchDishes(user: User, params: SearchDishesParams) {
  const cityFilter = params.city?.trim() || user.city;
  const openOnly = params.openOnly ?? true;
  const safeOnly = params.safeOnly ?? true;

  const dishes = await prisma.dish.findMany({
    where: {
      ...(params.maxPrice !== undefined ? { price: { lte: params.maxPrice } } : {}),
      ...(params.minSpice !== undefined ? { spiceLevel: { gte: params.minSpice } } : {}),
      ...(params.maxSpice !== undefined ? { spiceLevel: { lte: params.maxSpice } } : {}),
      ...(params.query
        ? {
            OR: [
              { name: { contains: params.query.trim(), mode: "insensitive" } },
              {
                restaurant: {
                  cuisine: { contains: params.query.trim(), mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
      restaurant: {
        ...(cityFilter
          ? { city: { equals: cityFilter, mode: "insensitive" } }
          : {}),
        ...(openOnly ? { isOpen: true } : {}),
        ...(params.cuisine
          ? { cuisine: { contains: params.cuisine.trim(), mode: "insensitive" } }
          : {}),
      },
    },
    include: {
      restaurant: true,
    },
    orderBy: [{ rating: "desc" }, { price: "asc" }],
  });

  const results = dishes
    .map((d) => {
      const safety = evaluateDishSafety(user, d);
      const travelMinutes = calculateTravelMinutes(
        user.lat,
        user.lng,
        d.restaurant.lat,
        d.restaurant.lng
      );
      const etaMinutes = d.prepMinutes + travelMinutes;

      return {
        id: d.id,
        name: d.name,
        restaurantId: d.restaurantId,
        restaurantName: d.restaurant.name,
        restaurantCuisine: d.restaurant.cuisine,
        restaurantRating: d.restaurant.rating,
        restaurantIsOpen: d.restaurant.isOpen,
        city: d.restaurant.city,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens,
        price: d.price,
        prepMinutes: d.prepMinutes,
        travelMinutes,
        etaMinutes,
        rating: d.rating,
        safeForUser: safety.safe,
        conflictingAllergens: safety.conflictingAllergens,
      };
    })
    .filter((d) => {
      if (safeOnly && !d.safeForUser) return false;
      if (params.maxEta !== undefined && d.etaMinutes > params.maxEta) return false;
      return true;
    });

  const limit = Math.min(Math.max(params.limit ?? 20, 1), 50);
  return {
    city: cityFilter,
    userDiet: user.diet,
    userAllergens: user.allergens,
    count: results.length,
    dishes: results.slice(0, limit),
  };
}

function computeCartHash(
  restaurantId: string,
  items: Array<{ dishId: string; quantity: number }>
): string {
  const canonical = items
    .map((i) => `${i.dishId}:${i.quantity}`)
    .sort()
    .join("|");
  return crypto
    .createHash("sha256")
    .update(`${restaurantId}::${canonical}`)
    .digest("hex");
}

export async function getCart(user: User) {
  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      restaurant: true,
      items: {
        include: { dish: true },
        orderBy: { dishId: "asc" },
      },
    },
  });

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    return {
      restaurant: null,
      items: [],
      itemCount: 0,
      subtotal: 0,
      deliveryFee: 0,
      totalAmount: 0,
      etaMinutes: 0,
      cartHash: "",
    };
  }

  const travelMinutes = calculateTravelMinutes(
    user.lat,
    user.lng,
    cart.restaurant.lat,
    cart.restaurant.lng
  );
  const maxPrep = Math.max(...cart.items.map((i) => i.dish.prepMinutes));
  const etaMinutes = maxPrep + travelMinutes;

  const items = cart.items.map((i) => ({
    id: i.id,
    dishId: i.dishId,
    name: i.dish.name,
    vegType: i.dish.vegType,
    jainFriendly: i.dish.jainFriendly,
    allergens: i.dish.allergens,
    price: i.dish.price,
    quantity: i.quantity,
    lineTotal: i.dish.price * i.quantity,
    prepMinutes: i.dish.prepMinutes,
  }));

  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const deliveryFee = 0;
  const totalAmount = subtotal + deliveryFee;

  return {
    restaurant: {
      id: cart.restaurant.id,
      name: cart.restaurant.name,
      city: cart.restaurant.city,
      cuisine: cart.restaurant.cuisine,
      isOpen: cart.restaurant.isOpen,
      rating: cart.restaurant.rating,
    },
    items,
    itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
    subtotal,
    deliveryFee,
    totalAmount,
    etaMinutes,
    cartHash: computeCartHash(cart.restaurant.id, cart.items),
  };
}

export async function addToCart(
  user: User,
  dishId: string,
  quantity = 1,
  replaceCart = false
) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    throw new AppError(400, "INVALID_QUANTITY", "Quantity must be an integer between 1 and 20");
  }

  const dish = await prisma.dish.findUnique({
    where: { id: dishId },
    include: { restaurant: true },
  });

  if (!dish) {
    throw new AppError(404, "DISH_NOT_FOUND", `Dish ${dishId} not found`);
  }

  if (!dish.restaurant.isOpen) {
    throw new AppError(
      400,
      "RESTAURANT_CLOSED",
      `Restaurant "${dish.restaurant.name}" (${dish.restaurant.id}) is currently closed and cannot accept orders`
    );
  }

  // Strict diet & allergen guardrails
  assertDishSafeForUser(user, dish);

  let cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: { items: true },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: { userId: user.id, restaurantId: dish.restaurantId },
      include: { items: true },
    });
  } else if (
    cart.items.length > 0 &&
    cart.restaurantId &&
    cart.restaurantId !== dish.restaurantId
  ) {
    if (!replaceCart) {
      throw new AppError(
        409,
        "CART_RESTAURANT_CONFLICT",
        `Your cart already has items from restaurant ${cart.restaurantId}. Clear the cart or pass replaceCart=true to switch to ${dish.restaurantId}.`,
        { currentRestaurantId: cart.restaurantId, requestedRestaurantId: dish.restaurantId }
      );
    }
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    await prisma.cart.update({
      where: { id: cart.id },
      data: { restaurantId: dish.restaurantId },
    });
  } else if (cart.restaurantId !== dish.restaurantId) {
    await prisma.cart.update({
      where: { id: cart.id },
      data: { restaurantId: dish.restaurantId },
    });
  }

  await prisma.cartItem.upsert({
    where: { cartId_dishId: { cartId: cart.id, dishId: dish.id } },
    update: { quantity: { increment: quantity } },
    create: {
      cartId: cart.id,
      dishId: dish.id,
      quantity,
      addedBy: user.name,
    },
  });

  return getCart(user);
}

export async function updateCartItem(
  user: User,
  dishId: string,
  quantity: number
) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
    throw new AppError(400, "INVALID_QUANTITY", "Quantity must be an integer between 0 and 20");
  }

  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: { items: true },
  });

  if (!cart) {
    throw new AppError(404, "CART_EMPTY", "Cart is empty");
  }

  const existing = cart.items.find((i) => i.dishId === dishId);
  if (!existing) {
    throw new AppError(404, "CART_ITEM_NOT_FOUND", `Dish ${dishId} is not in your cart`);
  }

  if (quantity === 0) {
    await prisma.cartItem.delete({ where: { id: existing.id } });
    const remaining = await prisma.cartItem.count({ where: { cartId: cart.id } });
    if (remaining === 0) {
      await prisma.cart.update({
        where: { id: cart.id },
        data: { restaurantId: null },
      });
    }
  } else {
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity },
    });
  }

  return getCart(user);
}

export async function clearCart(user: User) {
  const cart = await prisma.cart.findUnique({ where: { userId: user.id } });
  if (cart) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    await prisma.cart.update({
      where: { id: cart.id },
      data: { restaurantId: null },
    });
  }
  return getCart(user);
}

export async function requestOrderConfirmation(
  user: User,
  deliveryAddress?: string
) {
  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      restaurant: true,
      items: { include: { dish: true } },
    },
  });

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    throw new AppError(400, "CART_EMPTY", "Cannot confirm an empty cart");
  }

  if (!cart.restaurant.isOpen) {
    throw new AppError(
      400,
      "RESTAURANT_CLOSED",
      `Restaurant "${cart.restaurant.name}" is currently closed`
    );
  }

  // Re-verify diet and allergens on every item in cart
  for (const item of cart.items) {
    assertDishSafeForUser(user, item.dish);
  }

  const summary = await getCart(user);
  const requiresHighValueConfirm = summary.totalAmount >= HIGH_VALUE_THRESHOLD;
  const expiresAt = new Date(Date.now() + CONFIRMATION_TTL_MS);

  const confirmation = await prisma.orderConfirmation.create({
    data: {
      userId: user.id,
      restaurantId: cart.restaurant.id,
      cartHash: summary.cartHash,
      totalAmount: summary.totalAmount,
      etaMinutes: summary.etaMinutes,
      requiresHighValueConfirm,
      expiresAt,
    },
  });

  return {
    confirmation_id: confirmation.id,
    expiresAt: confirmation.expiresAt,
    requiresHighValueConfirm,
    deliveryAddress: deliveryAddress?.trim() || user.address,
    restaurant: summary.restaurant,
    items: summary.items,
    totalAmount: summary.totalAmount,
    etaMinutes: summary.etaMinutes,
    message: requiresHighValueConfirm
      ? `High-value order (Rs ${summary.totalAmount}). Ask the user for explicit confirmation before calling place_order with this confirmation_id.`
      : `Present this order summary to the user and get explicit confirmation before calling place_order with this confirmation_id.`,
  };
}

export async function placeOrder(
  user: User,
  confirmationId: string,
  deliveryAddress?: string
) {
  if (!confirmationId || !confirmationId.trim()) {
    throw new AppError(
      400,
      "CONFIRMATION_REQUIRED",
      "A valid confirmation_id from request_order_confirmation is required before placing an order"
    );
  }

  const confirmation = await prisma.orderConfirmation.findUnique({
    where: { id: confirmationId.trim() },
  });

  if (!confirmation || confirmation.userId !== user.id) {
    throw new AppError(
      400,
      "INVALID_CONFIRMATION",
      "Invalid confirmation_id"
    );
  }

  if (confirmation.usedAt) {
    throw new AppError(
      400,
      "CONFIRMATION_ALREADY_USED",
      "This confirmation_id has already been used"
    );
  }

  if (confirmation.expiresAt.getTime() < Date.now()) {
    throw new AppError(
      400,
      "CONFIRMATION_EXPIRED",
      "This confirmation_id has expired. Please request a fresh confirmation."
    );
  }

  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      restaurant: true,
      items: { include: { dish: true } },
    },
  });

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    throw new AppError(400, "CART_EMPTY", "Cart is empty");
  }

  if (!cart.restaurant.isOpen) {
    throw new AppError(
      400,
      "RESTAURANT_CLOSED",
      `Restaurant "${cart.restaurant.name}" is currently closed`
    );
  }

  // Re-verify diet and allergens before committing order
  for (const item of cart.items) {
    assertDishSafeForUser(user, item.dish);
  }

  const currentHash = computeCartHash(cart.restaurant.id, cart.items);
  if (currentHash !== confirmation.cartHash) {
    throw new AppError(
      409,
      "CART_MODIFIED",
      "Cart has changed since confirmation was created. Please request a new confirmation."
    );
  }

  const finalAddress = deliveryAddress?.trim() || user.address;

  const order = await prisma.$transaction(async (tx) => {
    await tx.orderConfirmation.update({
      where: { id: confirmation.id },
      data: { usedAt: new Date() },
    });

    const created = await tx.order.create({
      data: {
        userId: user.id,
        restaurantId: cart.restaurant!.id,
        status: "PLACED",
        totalAmount: confirmation.totalAmount,
        etaMinutes: confirmation.etaMinutes,
        deliveryAddress: finalAddress,
        items: {
          create: cart.items.map((item) => ({
            dishId: item.dishId,
            dishName: item.dish.name,
            price: item.dish.price,
            quantity: item.quantity,
          })),
        },
      },
      include: {
        restaurant: true,
        items: true,
      },
    });

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({
      where: { id: cart.id },
      data: { restaurantId: null },
    });

    return created;
  });

  return formatOrder(order);
}

function formatOrder(order: {
  id: string;
  status: string;
  totalAmount: number;
  etaMinutes: number;
  deliveryAddress: string;
  createdAt: Date;
  updatedAt: Date;
  restaurant: { id: string; name: string; city: string; cuisine: string };
  items: Array<{
    dishId: string;
    dishName: string;
    price: number;
    quantity: number;
  }>;
}) {
  return {
    id: order.id,
    status: order.status,
    totalAmount: order.totalAmount,
    etaMinutes: order.etaMinutes,
    deliveryAddress: order.deliveryAddress,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    restaurant: {
      id: order.restaurant.id,
      name: order.restaurant.name,
      city: order.restaurant.city,
      cuisine: order.restaurant.cuisine,
    },
    items: order.items.map((i) => ({
      dishId: i.dishId,
      dishName: i.dishName,
      price: i.price,
      quantity: i.quantity,
      lineTotal: i.price * i.quantity,
    })),
  };
}

export async function listOrders(user: User) {
  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    include: { restaurant: true, items: true },
    orderBy: { createdAt: "desc" },
  });

  const synced = await Promise.all(orders.map((o) => syncOrderStatus(o)));
  return synced.map(formatOrder);
}

export async function getOrderById(user: User, orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { restaurant: true, items: true },
  });

  if (!order || order.userId !== user.id) {
    throw new AppError(404, "ORDER_NOT_FOUND", `Order ${orderId} not found`);
  }

  const synced = await syncOrderStatus(order);
  return formatOrder(synced);
}

export async function cancelOrder(user: User, orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { restaurant: true, items: true },
  });

  if (!order || order.userId !== user.id) {
    throw new AppError(404, "ORDER_NOT_FOUND", `Order ${orderId} not found`);
  }

  const synced = await syncOrderStatus(order);
  if (synced.status !== "PLACED" && synced.status !== "ACCEPTED") {
    throw new AppError(
      400,
      "CANNOT_CANCEL_ORDER",
      `Order cannot be cancelled once it is ${synced.status}`
    );
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { status: "CANCELLED" },
    include: { restaurant: true, items: true },
  });

  return formatOrder(updated);
}

export async function advanceOrderStatus(user: User, orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { restaurant: true, items: true },
  });

  if (!order || order.userId !== user.id) {
    throw new AppError(404, "ORDER_NOT_FOUND", `Order ${orderId} not found`);
  }

  const synced = await syncOrderStatus(order);
  const next = getNextStage(synced.status);
  if (!next) {
    return formatOrder(synced);
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { status: next },
    include: { restaurant: true, items: true },
  });

  return formatOrder(updated);
}