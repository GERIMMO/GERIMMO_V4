import { expect, test } from "@playwright/test";

test("aperçu public • saisie fictive sans compte et sans envoi", async ({ page }) => {
  await page.goto("/outils/comparateur-gli-visale");
  await expect(page.getByTestId("cmp-gli-manque")).toContainText("le loyer");
  await page.locator("#cmp-loyer").fill("950");
  await expect(page.getByTestId("cmp-gli-manque")).not.toContainText("le loyer");
  await page.locator("#cmp-loyer").clear();
  await expect(page.getByTestId("cmp-gli-manque")).toContainText("le loyer");
});
