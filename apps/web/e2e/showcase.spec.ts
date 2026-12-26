import { test, expect } from "@playwright/test";

test("live catalog, filter, keyboard detail and empty state", async ({
  page,
  request,
}) => {
  const response = await request.get("/api/v1/catalog");
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  await page.goto("/");
  await expect(page.locator("body")).toHaveAttribute(
    "data-style",
    process.env.RESTAURANT === "second-demo" ? "garden" : "ember",
  );
  await expect(page.locator(".tile")).toHaveCount(20);
  await page.getByText("Voir le menu").click();
  await page.getByRole("button", { name: "Poulet", exact: true }).click();
  await expect(page.locator(".tile")).toHaveCount(5);
  await page.locator(".tile").first().press("Enter");
  await expect(page.getByRole("dialog")).toContainText(
    (data.categories[1].products.find((p: { available: boolean }) => p.available) ?? data.categories[1].products[0]).fr,
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByRole("searchbox").fill("zzz");
  await expect(page.getByRole("status")).toContainText("Aucun produit");
  await page.getByRole("button", { name: "Voir toute la carte" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("");
  await expect(page.locator(".tile")).toHaveCount(20);
});
test("mobile RTL, static fallback, no overflow", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page
      .locator(".visual img")
      .evaluate((img: HTMLImageElement) => img.decode());
    await expect(page.locator(".tile")).toHaveCount(20);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page
        .locator(".visual img")
        .evaluate((el) => el.getAnimations().length),
    ).toBe(0);
  }
});
test("guest cannot read staff summary", async ({ page, request }) => {
  expect((await request.get("/api/v1/admin/summary")).status()).toBe(403);
  await page.goto("/admin");
  await expect(page.getByLabel("Identifiant")).toBeVisible();
});
test("staff login, persistence and logout", async ({ page }) => {
  test.skip(!process.env.E2E_PASSWORD, "Ephemeral staff required");
  await page.goto("/admin");
  await page.getByLabel("Identifiant").fill("smoke");
  await page.getByLabel("Mot de passe").fill(process.env.E2E_PASSWORD!);
  await page.getByText("Connexion", { exact: true }).click();
  await expect(page.getByText("Produits · 20")).toBeVisible();
  await page.reload();
  await page.getByText("Déconnexion").click();
  await expect(page.getByLabel("Identifiant")).toBeVisible();
});
