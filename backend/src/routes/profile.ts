import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import {
  getCityCoords,
  normalizeAllergens,
  normalizeDiet,
} from "../lib/cities.js";
import { requireAuth, sanitizeUser } from "../middleware/auth.js";

const router = Router();

const updateProfileSchema = z.object({
  name: z.string().min(1).optional(),
  city: z.string().min(1).optional(),
  address: z.string().min(1).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  diet: z.string().optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().int().positive().optional(),
});

router.get("/", requireAuth, async (req, res) => {
  res.json({ profile: sanitizeUser(req.user!) });
});

async function handleUpdateProfile(req: import("express").Request, res: import("express").Response) {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid profile data", details: parsed.error.issues });
    return;
  }

  const data = parsed.data;
  const updateData: Record<string, unknown> = {};

  if (data.name !== undefined) updateData.name = data.name.trim();
  if (data.address !== undefined) updateData.address = data.address.trim();
  if (data.diet !== undefined) updateData.diet = normalizeDiet(data.diet);
  if (data.allergens !== undefined) updateData.allergens = normalizeAllergens(data.allergens);
  if (data.budget !== undefined) updateData.budget = data.budget;

  if (data.city !== undefined) {
    const city = data.city.trim();
    updateData.city = city;
    if (data.lat === undefined && data.lng === undefined) {
      const coords = getCityCoords(city);
      updateData.lat = coords.lat;
      updateData.lng = coords.lng;
    }
  }
  if (data.lat !== undefined) updateData.lat = data.lat;
  if (data.lng !== undefined) updateData.lng = data.lng;

  const updated = await prisma.user.update({
    where: { id: req.user!.id },
    data: updateData,
  });

  res.json({ profile: sanitizeUser(updated) });
}

router.patch("/", requireAuth, handleUpdateProfile);
router.put("/", requireAuth, handleUpdateProfile);

export default router;