import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  getRestaurantMenu,
  searchDishes,
  searchRestaurants,
} from "../services/commerce.js";

const router = Router();

function toStr(val: unknown): string | undefined {
  if (typeof val === "string" && val.trim().length > 0) return val.trim();
  return undefined;
}

function toNum(val: unknown): number | undefined {
  if (typeof val === "string" && val.trim().length > 0) {
    const n = Number(val);
    if (!Number.isNaN(n)) return n;
  }
  return undefined;
}

function toBool(val: unknown): boolean | undefined {
  if (val === "true" || val === "1") return true;
  if (val === "false" || val === "0") return false;
  return undefined;
}

// GET /api/restaurants
router.get("/", requireAuth, async (req, res) => {
  const result = await searchRestaurants(req.user!, {
    city: toStr(req.query.city),
    cuisine: toStr(req.query.cuisine),
    query: toStr(req.query.query ?? req.query.q),
    openOnly: toBool(req.query.openOnly),
    maxPriceBand: toNum(req.query.maxPriceBand),
    minRating: toNum(req.query.minRating),
    maxEta: toNum(req.query.maxEta),
    limit: toNum(req.query.limit),
  });
  res.json(result);
});

// GET /api/restaurants/dishes/search
router.get("/dishes/search", requireAuth, async (req, res) => {
  const result = await searchDishes(req.user!, {
    city: toStr(req.query.city),
    query: toStr(req.query.query ?? req.query.q),
    cuisine: toStr(req.query.cuisine),
    maxPrice: toNum(req.query.maxPrice),
    minSpice: toNum(req.query.minSpice),
    maxSpice: toNum(req.query.maxSpice),
    maxEta: toNum(req.query.maxEta),
    openOnly: toBool(req.query.openOnly),
    safeOnly: toBool(req.query.safeOnly),
    limit: toNum(req.query.limit),
  });
  res.json(result);
});

// GET /api/restaurants/:id/menu
router.get("/:id/menu", requireAuth, async (req, res) => {
  const result = await getRestaurantMenu(req.user!, String(req.params.id), {
    safeOnly: toBool(req.query.safeOnly),
    maxPrice: toNum(req.query.maxPrice),
    minSpice: toNum(req.query.minSpice),
    maxSpice: toNum(req.query.maxSpice),
    maxEta: toNum(req.query.maxEta),
    query: toStr(req.query.query ?? req.query.q),
  });
  res.json(result);
});

export default router;