import crypto from "crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import {
  getCityCoords,
  normalizeAllergens,
  normalizeDiet,
} from "../lib/cities.js";
import { sanitizeUser } from "../middleware/auth.js";

const router = Router();

const evalTokenSchema = z
  .object({
    email: z.string().email().optional(),
    name: z.string().min(1).optional(),
    city: z.string().min(1).optional(),
    address: z.string().min(1).optional(),
    lat: z.number().optional(),
    lng: z.number().optional(),
    diet: z.string().optional(),
    allergens: z.array(z.string()).optional(),
    budget: z.number().int().positive().optional(),
  })
  .optional();

router.post("/token", async (req, res) => {
  const parsed = evalTokenSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload", details: parsed.error.issues });
    return;
  }

  const input = parsed.data ?? {};
  const city = input.city?.trim() || "Bengaluru";
  const coords = getCityCoords(city);
  const email =
    input.email?.trim().toLowerCase() ||
    `eval_${crypto.randomBytes(6).toString("hex")}@twiggy.test`;
  const apiToken = `twg_${crypto.randomBytes(24).toString("hex")}`;
  const passwordHash = await bcrypt.hash(crypto.randomBytes(12).toString("hex"), 8);

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      name: input.name?.trim() || "Eval User",
      city,
      address: input.address?.trim() || `${city} City Center`,
      lat: input.lat ?? coords.lat,
      lng: input.lng ?? coords.lng,
      diet: normalizeDiet(input.diet),
      allergens: normalizeAllergens(input.allergens),
      budget: input.budget ?? 500,
      apiToken,
    },
    create: {
      email,
      passwordHash,
      name: input.name?.trim() || "Eval User",
      city,
      address: input.address?.trim() || `${city} City Center`,
      lat: input.lat ?? coords.lat,
      lng: input.lng ?? coords.lng,
      diet: normalizeDiet(input.diet),
      allergens: normalizeAllergens(input.allergens),
      budget: input.budget ?? 500,
      apiToken,
    },
  });

  res.status(200).json({
    token: user.apiToken,
    access_token: user.apiToken,
    token_type: "Bearer",
    user: sanitizeUser(user),
  });
});

export default router;