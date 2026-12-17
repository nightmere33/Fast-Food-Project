import { z } from "zod";
import ember from "../../../../restaurants/demo/brand.config.json" with { type: "json" };
import garden from "../../../../restaurants/second-demo/brand.config.json" with { type: "json" };

const color = z.string().regex(/^#[a-f0-9]{6}$/i);
export const schema = z.strictObject({
  version: z.literal(1),
  branch: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .default("centre"),
  model: z.boolean().default(false),
  name: z.string().min(1).max(40),
  style: z.enum(["ember", "garden"]),
  accent: color,
  paper: color,
  dark: color,
  motion: z.enum(["none", "push", "slide"]).default("none"),
  sections: z
    .array(z.enum(["hero", "menu"]))
    .refine((s) => s.includes("menu") && new Set(s).size === s.length),
});
export const presets = {
  demo: schema.parse(ember),
  "second-demo": schema.parse(garden),
};
export function brand() {
  const id = process.env.RESTAURANT ?? "demo";
  if (id !== "demo" && id !== "second-demo") throw Error("Unknown restaurant");
  return presets[id];
}
