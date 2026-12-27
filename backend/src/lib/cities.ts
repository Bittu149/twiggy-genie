export const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  pune: { lat: 18.5204, lng: 73.8567 },
};

export function getCityCoords(city?: string): { lat: number; lng: number } {
  if (!city) return CITY_COORDS.bengaluru;
  const key = city.trim().toLowerCase();
  return CITY_COORDS[key] ?? CITY_COORDS.bengaluru;
}

export function normalizeDiet(diet?: string): "jain" | "veg" | "eggetarian" | "nonveg" {
  const val = (diet ?? "nonveg").trim().toLowerCase();
  if (val === "jain") return "jain";
  if (val === "veg" || val === "vegetarian") return "veg";
  if (val === "egg" || val === "eggetarian") return "eggetarian";
  return "nonveg";
}

export function normalizeAllergens(allergens?: string[]): string[] {
  if (!Array.isArray(allergens)) return [];
  const unique = new Set(
    allergens
      .map((a) => a.trim().toLowerCase())
      .filter((a) => a.length > 0)
  );
  return Array.from(unique);
}

// Haversine distance (km) -> travel time in minutes (~3.5 min/km + 5 min pickup)
export function calculateTravelMinutes(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const km = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const clampedKm = Math.min(km, 15);
  return Math.max(8, Math.round(clampedKm * 2.5 + 5));
}