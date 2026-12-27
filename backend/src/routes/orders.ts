import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import {
  advanceOrderStatus,
  cancelOrder,
  getOrderById,
  listOrders,
  placeOrder,
  requestOrderConfirmation,
} from "../services/commerce.js";

const router = Router();

const confirmSchema = z
  .object({
    deliveryAddress: z.string().min(1).optional(),
  })
  .optional();

const placeOrderSchema = z.object({
  confirmation_id: z.string().min(1).optional(),
  confirmationId: z.string().min(1).optional(),
  deliveryAddress: z.string().min(1).optional(),
});

// Step 1 of ordering: generate confirmation_id & summary
router.post("/confirm", requireAuth, async (req, res) => {
  const parsed = confirmSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const confirmation = await requestOrderConfirmation(
    req.user!,
    parsed.data?.deliveryAddress
  );
  res.json(confirmation);
});

// Step 2 of ordering: requires confirmation_id
router.post("/", requireAuth, async (req, res) => {
  const parsed = placeOrderSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const confirmationId =
    parsed.data.confirmation_id || parsed.data.confirmationId || "";
  const order = await placeOrder(
    req.user!,
    confirmationId,
    parsed.data.deliveryAddress
  );
  res.status(201).json({ order });
});

router.get("/", requireAuth, async (req, res) => {
  const orders = await listOrders(req.user!);
  res.json({ orders });
});

router.get("/:id", requireAuth, async (req, res) => {
  const order = await getOrderById(req.user!, String(req.params.id));
  res.json({ order });
});

router.post("/:id/cancel", requireAuth, async (req, res) => {
  const order = await cancelOrder(req.user!, String(req.params.id));
  res.json({ order });
});

router.post("/:id/advance", requireAuth, async (req, res) => {
  const order = await advanceOrderStatus(req.user!, String(req.params.id));
  res.json({ order });
});

export default router;