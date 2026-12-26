import test from "node:test";
import assert from "node:assert/strict";
import { menuItems } from "../src/lib/menuItems.ts";

const categories = [
  { slug: "a", products: [
    { fr: "Crème", ar: "كريمة", available: false },
    { fr: "Thé", ar: "شَاي", available: true },
  ] },
  { slug: "b", products: [{ fr: "Café", ar: "قهوة", available: true }] },
];

test("available items lead without changing catalog order", () => {
  const items = menuItems(categories, "fr", "", "");
  assert.deepEqual(items.map(p => p.fr), ["Thé", "Café", "Crème"]);
  assert.equal(categories[0].products[0].available, false);
});

test("search respects category and ignores accents and Arabic marks", () => {
  assert.equal(menuItems(categories, "fr", "a", " CREME ")[0].available, false);
  assert.equal(menuItems(categories, "fr", "a", "cafe").length, 0);
  assert.equal(menuItems(categories, "ar", "", "شـاي").length, 1);
  assert.equal(menuItems(categories, "fr", "", "  ").length, 3);
});
