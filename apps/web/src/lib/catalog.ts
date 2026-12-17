import { z } from "zod";
const named = z.object({ slug: z.string(), fr: z.string(), ar: z.string() });
const product = named.extend({
  price: z.string().regex(/^\d+\.\d{2}$/),
  media_url: z
    .string()
    .regex(/^\/api\/v1\/media\/[a-f0-9-]+$/)
    .nullish(),
  image: z.string().regex(/^\/food\/[\w-]+\.webp$/),
  description_fr: z.string(),
  description_ar: z.string(),
  available: z.boolean(),
  featured: z.boolean(),
});
export const contract = z.object({
  currency: z.literal("DZD"),
  categories: z.array(named.extend({ products: z.array(product) })),
});
export type Product = z.infer<typeof product>;
export type Categories = z.infer<typeof contract>["categories"];

export async function loadCatalog() {
  try {
    const response = await fetch(
      (process.env.API_ORIGIN || "http://127.0.0.1:8000") + "/api/v1/catalog",
      { cache: "no-store", signal: AbortSignal.timeout(5000) },
    );
    if (response.ok) return contract.parse(await response.json()).categories;
  } catch {
    console.error("Catalog unavailable or invalid");
  }
  return null;
}
