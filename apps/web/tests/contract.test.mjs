import test from "node:test";
import assert from "node:assert/strict";
import { presets, schema } from "../src/lib/brand.ts";
import { contract } from "../src/lib/catalog.ts";
import seed from "../../../restaurants/demo/seed.json" with { type: "json" };
import { existsSync } from "node:fs";

test("presets differ, reject CSS injection and unknown versions", () => {
  const a = presets.demo,
    b = presets["second-demo"];
  assert.notEqual(a.style, b.style);
  assert.notEqual(a.motion, b.motion);
  for (const patch of [
    { accent: "url(x)" },
    { version: 2 },
    { sections: ["hero"] },
    { secret: "x" },
  ])
    assert.equal(schema.safeParse({ ...a, ...patch }).success, false);
});
test("all seed photos exist, decimal and file boundaries are strict", () => {
  const data = contract.parse({ currency: "DZD", categories: seed.categories });
  for (const p of data.categories.flatMap((c) => c.products))
    assert.ok(existsSync("public" + p.image));
  const p = data.categories[0].products[0];
  p.image = "/food/../private.webp";
  assert.equal(contract.safeParse(data).success, false);
  p.image = "/food/a.webp";
  p.price = 3.99;
  assert.equal(contract.safeParse(data).success, false);
});
