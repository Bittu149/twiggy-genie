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
import {
  requireAuth,
  sanitizeUser,
  signUserJwt,
} from "../middleware/auth.js";

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).optional(),
  city: z.string().min(1).optional(),
  address: z.string().min(1).optional(),
  diet: z.string().optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().int().positive().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }

  const { email, password, name, city, address, diet, allergens, budget } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    res.status(409).json({ error: "Email already registered" });
    return;
  }

  const userCity = city?.trim() || "Bengaluru";
  const coords = getCityCoords(userCity);
  const passwordHash = await bcrypt.hash(password, 10);
  const apiToken = `twg_${crypto.randomBytes(24).toString("hex")}`;

  const user = await prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash,
      name: name?.trim() || "Twiggy User",
      city: userCity,
      address: address?.trim() || `${userCity} City Center`,
      lat: coords.lat,
      lng: coords.lng,
      diet: normalizeDiet(diet),
      allergens: normalizeAllergens(allergens),
      budget: budget ?? 500,
      apiToken,
    },
  });

  const jwtToken = signUserJwt(user.id);
  res.status(201).json({
    token: jwtToken,
    apiToken: user.apiToken,
    user: sanitizeUser(user),
  });
});

router.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const jwtToken = signUserJwt(user.id);
  res.json({
    token: jwtToken,
    apiToken: user.apiToken,
    user: sanitizeUser(user),
  });
});

router.get("/me", requireAuth, async (req, res) => {
  res.json({ user: sanitizeUser(req.user!) });
});

router.post("/rotate-token", requireAuth, async (req, res) => {
  const newToken = `twg_${crypto.randomBytes(24).toString("hex")}`;
  const updated = await prisma.user.update({
    where: { id: req.user!.id },
    data: { apiToken: newToken },
  });
  res.json({ apiToken: updated.apiToken, user: sanitizeUser(updated) });
});

export default router;