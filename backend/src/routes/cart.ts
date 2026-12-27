import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import {
  addToCart,
  clearCart,
  getCart,
  updateCartItem,
} from "../services/commerce.js";

const router = Router();

const addItemSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).optional(),
  replaceCart: z.boolean().optional(),
});

const updateItemSchema = z.object({
  quantity: z.number().int().min(0).max(20),
});

router.get("/", requireAuth, async (req, res) => {
  const cart = await getCart(req.user!);
  res.json({ cart });
});

router.post("/items", requireAuth, async (req, res) => {
  const parsed = addItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const cart = await addToCart(
    req.user!,
    parsed.data.dishId,
    parsed.data.quantity ?? 1,
    parsed.data.replaceCart ?? false
  );
  res.status(201).json({ cart });
});

router.patch("/items/:dishId", requireAuth, async (req, res) => {
  const parsed = updateItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const cart = await updateCartItem(
    req.user!,
    String(req.params.dishId),
    parsed.data.quantity
  );
  res.json({ cart });
});

router.delete("/items/:dishId", requireAuth, async (req, res) => {
  const cart = await updateCartItem(req.user!, String(req.params.dishId), 0);
  res.json({ cart });
});

router.delete("/", requireAuth, async (req, res) => {
  const cart = await clearCart(req.user!);
  res.json({ cart });
});

export default router;