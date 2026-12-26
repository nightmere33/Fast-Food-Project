import type { Categories } from "./catalog";

function normalize(text: string) {
  return text.normalize("NFD").replace(/[\p{M}\u0640]/gu, "").trim().toLowerCase();
}

export function menuItems(
  categories: Categories,
  lang: "fr" | "ar",
  category: string,
  query: string,
) {
  const term = normalize(query);
  return categories
    .filter((c) => !category || category === c.slug)
    .flatMap((c) => c.products)
    .filter((p) => !term || normalize(p[lang]).includes(term))
    .sort((a, b) => Number(b.available) - Number(a.available));
}
