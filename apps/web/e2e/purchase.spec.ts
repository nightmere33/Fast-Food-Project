import { test, expect } from "@playwright/test";
test("customer places a pickup order on mobile", async ({ page }) => {
  test.skip(process.env.FLOW_TEST !== "1", "isolated database only");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/fr");
  await page.locator(".tile").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Standard", { exact: true }).click();
  await dialog.getByText("Cheddar", { exact: true }).click();
  await dialog.getByText("Ajouter au panier").click();
  await expect(dialog).toContainText("950");
  await page.reload();
  await page.locator(".bagButton").click();
  await dialog.getByText("Passer commande").click();
  await dialog.locator("[name=first]").fill("Demo");
  await dialog.locator("[name=last]").fill("Test");
  await dialog.locator("[name=phone]").fill("0555555555");
  await dialog.getByText("Vérifier le total").click();
  await expect(dialog).toContainText("950");
  await dialog.getByText("Confirmer la commande").click();
  await expect(dialog).toContainText("En attente");
  await expect(page).toHaveURL(/#track=[0-9a-f]{64}/);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "0555555555",
  );
  await page.reload();
  await expect(dialog).toContainText("En attente");
});
test("staff fulfills pickup, records cash and prints both widths", async ({
  page,
}) => {
  test.skip(process.env.FLOW_TEST !== "1", "isolated database only");
  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printed =
        document.querySelector("#thermal")?.textContent ?? "";
    };
  });
  await page.goto("/admin");
  await page.getByLabel("Identifiant").fill("smoke");
  await page.getByLabel("Mot de passe").fill(process.env.E2E_PASSWORD!);
  await page.getByText("Connexion", { exact: true }).click();
  const detail = page.locator(".detail");
  await detail.getByText("Accepter et imprimer").click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-printed",
    /Double Smash/,
  );
  await detail.getByText("Impression vérifiée").click();
  await detail.getByText("En préparation", { exact: true }).click();
  await detail.getByText("Prête à retirer", { exact: true }).click();
  page.on("dialog", (d) => d.accept());
  await detail.getByText("Encaisser").click();
  await expect(detail).toContainText("Payé");
  await detail.getByText("Terminée", { exact: true }).click();
  await expect(detail.locator(".badge")).toHaveText("Terminée");
  await detail.getByText("Imprimer · Reçu payé").click();
  await expect(page.locator("html")).toHaveAttribute("data-printed", /950/);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#thermal")).toBeVisible();
  await expect(page.locator(".console")).toBeHidden();
  await page.pdf({ width: "80mm", height: "190mm" });
  await page
    .locator("#thermal")
    .evaluate((node) => (node.style.width = "58mm"));
  await page.pdf({ width: "58mm", height: "190mm" });
});
