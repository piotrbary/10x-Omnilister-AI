import { test, expect } from "@playwright/test";
import { signInViaUi } from "./fixtures";

// US-01 (#14) AC3 + AC6 through the real UI: only a moderator sees the
// "Moderacja" entry and can open /moderation; a seller gets "Brak uprawnień".

test.describe("moderator role", () => {
  test("moderator sees the Moderacja link and opens the moderation page", async ({ page }) => {
    await signInViaUi(page, "M");
    await page.goto("/objects");

    await page.getByRole("link", { name: "Moderacja" }).click();
    await page.waitForURL((url) => url.pathname === "/moderation");
    await expect(page.getByRole("heading", { name: "Moderacja" })).toBeVisible();
  });

  test("seller sees no Moderacja link and is refused on /moderation", async ({ page }) => {
    await signInViaUi(page, "A");
    await page.goto("/objects");
    await expect(page.getByRole("heading", { name: "Moje obiekty" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Moderacja" })).toHaveCount(0);

    const response = await page.goto("/moderation");
    expect(response?.status()).toBe(403);
    await expect(page.getByRole("heading", { name: "Brak uprawnień" })).toBeVisible();
  });

  test("guest is sent to sign-in from /moderation", async ({ page }) => {
    await page.goto("/moderation");
    await page.waitForURL((url) => url.pathname === "/auth/signin");
  });
});
