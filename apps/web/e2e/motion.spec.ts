import { test, expect } from "@playwright/test";

test("3D never loads before explicit selection", async ({ page }) => {
  const models: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/models/burger.glb")) models.push(request.url());
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/fr");
  await expect(page.locator("canvas")).toHaveCount(0);
  expect(models).toHaveLength(0);
  if (process.env.RESTAURANT === "second-demo") {
    await expect(page.getByText("Voir en 3D")).toHaveCount(0);
    return;
  }
  await page.getByText("Voir en 3D").click();
  await expect(page.locator(".modelTools")).toContainText(
    /Séparer|indisponible/,
    { timeout: 30000 },
  );
  if (await page.locator(".rendered").count()) {
    expect(models).toHaveLength(1);
    await page.getByText("Séparer").click();
    await page.getByLabel("Rotation").click();
    await page.getByText("Assembler").click();
    await page.getByText("Photo", { exact: true }).click();
    await expect(page.locator("canvas")).toHaveCount(0);
  }
  await expect(page.locator(".visual img")).toBeVisible();
  expect(errors).toEqual([]);
});
test("failed WebGL context preserves photo and menu", async ({ page }) => {
  test.skip(process.env.RESTAURANT === "second-demo", "no model configured");
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: () => null,
    });
  });
  await page.goto("/fr");
  await page.getByText("Voir en 3D").click();
  await expect(page.getByText(/3D indisponible/)).toBeVisible();
  await expect(page.locator(".visual img")).toBeVisible();
  await page.getByText("Voir le menu").click();
  await expect(page.locator(".tile")).toHaveCount(20);
});
test("mobile controls fit both languages", async ({ page }) => {
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    for (const language of ["fr", "ar"]) {
      await page.goto("/" + language);
      await expect(page.locator(".shopActions button")).toHaveCount(2);
      await page.locator(".tile").first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            Array.from(document.querySelectorAll("dialog")).every(
              (el) => el.scrollWidth <= el.clientWidth,
            ),
        ),
      ).toBe(true);
      await page.keyboard.press("Escape");
    }
  }
});

test("failed burger download keeps the original photo and menu", async ({ page }) => {
  test.skip(process.env.RESTAURANT === "second-demo", "no model configured");
  await page.route("**/models/burger.glb", (route) => route.abort());
  await page.goto("/fr");
  await page.getByText("Voir en 3D").click();
  await expect(page.getByText(/3D indisponible/)).toBeVisible();
  await expect(page.locator(".visual img")).toHaveCSS("opacity", "1");
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByText("Voir le menu").click();
  await expect(page.locator(".tile")).toHaveCount(20);
});
