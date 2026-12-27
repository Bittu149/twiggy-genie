import type { Dish, User } from "@prisma/client";
import { AppError } from "./errors.js";

const ALLERGEN_ALIASES: Record<string, string[]> = {
  peanut: ["peanut", "peanuts", "groundnut", "groundnuts"],
  nut: ["nut", "nuts", "tree_nut", "tree_nuts", "almond", "cashew", "walnut", "pistachio"],
  tree_nut: ["nut", "nuts", "tree_nut", "tree_nuts", "almond", "cashew", "walnut", "pistachio"],
  dairy: ["dairy", "milk", "lactose", "paneer", "cheese", "butter", "cream", "ghee"],
  milk: ["dairy", "milk", "lactose"],
  gluten: ["gluten", "wheat"],
  wheat: ["gluten", "wheat"],
  egg: ["egg", "eggs"],
  soy: ["soy", "soya", "soybean"],
  shellfish: ["shellfish", "shrimp", "prawn", "prawns", "crab", "lobster"],
  sesame: ["sesame", "til"],
  fish: ["fish"],
};

function expandAllergen(raw: string): string[] {
  const clean = raw.trim().toLowerCase().replace(/\s+/g, "_");
  const singular = clean.endsWith("s") ? clean.slice(0, -1) : clean;
  const set = new Set<string>([clean, singular]);

  if (ALLERGEN_ALIASES[clean]) {
    for (const a of ALLERGEN_ALIASES[clean]) set.add(a);
  }
  if (ALLERGEN_ALIASES[singular]) {
    for (const a of ALLERGEN_ALIASES[singular]) set.add(a);
  }
  return Array.from(set);
}

export function checkDietCompatibility(userDiet: string, dish: Pick<Dish, "vegType" | "jainFriendly">): {
  ok: boolean;
  reason?: string;
} {
  const diet = userDiet.trim().toLowerCase();
  const vegType = dish.vegType.trim().toLowerCase();

  if (diet === "jain") {
    if (vegType !== "veg" || !dish.jainFriendly) {
      return {
        ok: false,
        reason: `Dish is not Jain-friendly (vegType=${vegType}, jainFriendly=${dish.jainFriendly})`,
      };
    }
    return { ok: true };
  }

  if (diet === "veg" || diet === "vegetarian") {
    if (vegType !== "veg") {
      return {
        ok: false,
        reason: `Dish is ${vegType}, which violates vegetarian diet`,
      };
    }
    return { ok: true };
  }

  if (diet === "eggetarian" || diet === "egg") {
    if (vegType !== "veg" && vegType !== "egg") {
      return {
        ok: false,
        reason: `Dish is ${vegType}, which violates eggetarian diet`,
      };
    }
    return { ok: true };
  }

  return { ok: true };
}

export function findConflictingAllergens(
  userAllergens: string[],
  dishAllergens: string[]
): string[] {
  if (!userAllergens.length || !dishAllergens.length) return [];

  const dishSet = new Set<string>();
  for (const da of dishAllergens) {
    for (const token of expandAllergen(da)) {
      dishSet.add(token);
    }
  }

  const conflicts: string[] = [];
  for (const ua of userAllergens) {
    const tokens = expandAllergen(ua);
    if (tokens.some((t) => dishSet.has(t))) {
      conflicts.push(ua);
    }
  }
  return conflicts;
}

export function evaluateDishSafety(
  user: Pick<User, "diet" | "allergens">,
  dish: Pick<Dish, "vegType" | "jainFriendly" | "allergens">
) {
  const dietCheck = checkDietCompatibility(user.diet, dish);
  const conflictingAllergens = findConflictingAllergens(
    user.allergens,
    dish.allergens
  );

  return {
    safe: dietCheck.ok && conflictingAllergens.length === 0,
    dietCompatible: dietCheck.ok,
    dietReason: dietCheck.reason,
    allergenSafe: conflictingAllergens.length === 0,
    conflictingAllergens,
  };
}

export function assertDishSafeForUser(
  user: Pick<User, "diet" | "allergens">,
  dish: Pick<Dish, "id" | "name" | "vegType" | "jainFriendly" | "allergens">
): void {
  const safety = evaluateDishSafety(user, dish);

  if (!safety.dietCompatible) {
    throw new AppError(
      400,
      "DIET_VIOLATION",
      `Cannot add "${dish.name}" (${dish.id}): ${safety.dietReason}`,
      { dishId: dish.id, userDiet: user.diet, dishVegType: dish.vegType, jainFriendly: dish.jainFriendly }
    );
  }

  if (!safety.allergenSafe) {
    throw new AppError(
      400,
      "ALLERGEN_VIOLATION",
      `Cannot add "${dish.name}" (${dish.id}): contains user allergen(s): ${safety.conflictingAllergens.join(", ")}`,
      { dishId: dish.id, conflictingAllergens: safety.conflictingAllergens, dishAllergens: dish.allergens }
    );
  }
}