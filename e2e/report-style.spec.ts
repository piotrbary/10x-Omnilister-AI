import { test, expect } from "@playwright/test";
import { dbAs, signInViaUi, uniqueName } from "./fixtures";

// US-02 (#15) AC9 through the real UI: a seller reports someone else's style from
// the library; the card then shows "Zgłoszono" and no report button. The author
// never gets a report button on their own style.

test.describe("report a style", () => {
  test("seller B reports A's public style from the library", async ({ page }) => {
    const name = uniqueName("E2E styl");
    const dbA = await dbAs("A");
    const { data: auth } = await dbA.auth.getUser();
    const { data: style, error } = await dbA
      .from("styles")
      .insert({
        name,
        category: "item",
        prompt: "Neutral background, keep every product detail unchanged.",
        is_public: true,
        user_id: auth.user?.id ?? "",
      })
      .select("id")
      .single();
    if (error) throw new Error(`setup insert failed: ${error.message}`);

    try {
      await signInViaUi(page, "B");
      await page.goto("/styles");
      await page.getByRole("button", { name: "Item" }).click();

      const card = page.getByRole("article", { name });
      await expect(card).toBeVisible();
      await card.getByRole("button", { name: "Zgłoś" }).click();

      const dialog = page.getByRole("dialog", { name: "Zgłoś styl" });
      await expect(dialog).toBeVisible();
      // "Inny powód" without a comment is refused client-side.
      await dialog.getByLabel("Inny powód").check();
      await dialog.getByRole("button", { name: "Wyślij zgłoszenie" }).click();
      await expect(dialog.getByRole("alert")).toContainText("min. 10 znaków");

      await dialog.getByLabel("Spam").check();
      await dialog.getByRole("button", { name: "Wyślij zgłoszenie" }).click();

      await expect(dialog).toBeHidden();
      await expect(page.getByRole("status")).toContainText("zgłoszenie trafiło do moderacji");
      await expect(card.getByText("Zgłoszono")).toBeVisible();
      await expect(card.getByRole("button", { name: "Zgłoś" })).toHaveCount(0);

      // Survives a reload: the flag comes from the server (reported_by_me).
      await page.reload();
      await page.getByRole("button", { name: "Item" }).click();
      await expect(page.getByRole("article", { name }).getByText("Zgłoszono")).toBeVisible();
    } finally {
      await dbA.from("styles").delete().eq("id", style.id); // reports cascade
    }
  });

  test("the author sees no report button on their own style", async ({ page }) => {
    const name = uniqueName("E2E mój styl");
    const dbA = await dbAs("A");
    const { data: auth } = await dbA.auth.getUser();
    const { data: style, error } = await dbA
      .from("styles")
      .insert({
        name,
        category: "item",
        prompt: "Neutral background, keep every product detail unchanged.",
        is_public: true,
        user_id: auth.user?.id ?? "",
      })
      .select("id")
      .single();
    if (error) throw new Error(`setup insert failed: ${error.message}`);

    try {
      await signInViaUi(page, "A");
      await page.goto("/styles");
      await page.getByRole("button", { name: "Item" }).click();
      const card = page.getByRole("article", { name });
      await expect(card.getByText("My style")).toBeVisible();
      await expect(card.getByRole("button", { name: "Zgłoś" })).toHaveCount(0);
    } finally {
      await dbA.from("styles").delete().eq("id", style.id);
    }
  });
});
