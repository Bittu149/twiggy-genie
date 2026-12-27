import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import type { User } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || "twiggy-genie-dev-secret";
}

export function signUserJwt(userId: string): string {
  return jwt.sign({ sub: userId }, getJwtSecret(), { expiresIn: "7d" });
}

export function sanitizeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    city: user.city,
    address: user.address,
    lat: user.lat,
    lng: user.lng,
    diet: user.diet,
    allergens: user.allergens,
    budget: user.budget,
    apiToken: user.apiToken,
    createdAt: user.createdAt,
  };
}

export async function resolveUserFromToken(token: string): Promise<User | null> {
  if (!token) return null;

  // 1. Check direct API token (used by MCP clients & /api/eval/token)
  if (token.startsWith("twg_")) {
    return prisma.user.findUnique({ where: { apiToken: token } });
  }

  // 2. Fallback: verify JWT
  try {
    const payload = jwt.verify(token, getJwtSecret()) as { sub?: string };
    if (!payload.sub) return null;
    return prisma.user.findUnique({ where: { id: payload.sub } });
  } catch {
    return prisma.user.findUnique({ where: { apiToken: token } });
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid Authorization Bearer token" });
    return;
  }

  const token = header.slice("Bearer ".length).trim();
  const user = await resolveUserFromToken(token);

  if (!user) {
    res.status(401).json({ error: "Invalid or expired token" });
    return;
  }

  req.user = user;
  next();
}