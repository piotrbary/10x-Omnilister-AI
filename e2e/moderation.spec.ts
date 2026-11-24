import { test, expect, type Page } from "@playwright/test";
import { dbAs, signInViaUi, uniqueName, type SeedUser } from "./fixtures";

// US-04 (#17) through the real UI (spec §6, E2E row + AC5b):
// - three sellers report A's style with a hostile prompt → it is auto-hidden; the
//   moderator finds it under "Ukryte", sees the prompt as text and restores it;
//   B then sees it in the library again; A has no "Moderacja" link.
// - the moderator hides an under_review style; A sees "Ukryty przez moderatora".

const XSS_PROMPT = "<img src=x onerror=alert(1)>";

async function createStyleOfA(name: string, prompt: string) {
  const dbA = await dbAs("A");
  const { data: auth } = await dbA.auth.getUser();
  const { data, error } = await dbA
    .from("styles")
    .insert({ name, category: "item", prompt, is_public: true, user_id: auth.user?.id ?? "" })
    .select("id")
    .single();
  if (error) throw new Error(`setup insert failed: ${error.message}`);
  return {
    id: data.id,
    cleanup: async () => {
      await dbA.from("styles").delete().eq("id", data.id); // reports cascade
    },
  };
}

async function reportAs(users: SeedUser[], styleId: string) {
  for (const user of users) {
    const db = await dbAs(user);
    const { error } = await db.rpc("report_style", { p_style_id: styleId, p_reason: "spam" });
    if (error) throw new Error(`setup report as ${user} failed: ${error.message}`);
  }
}

async function openItemLibrary(page: Page) {
  await page.goto("/styles");
  await page.getByRole("button", { name: "Item" }).click();
}

test.describe("moderator decisions", () => {
  test("moderator restores an auto-hidden style with a hostile prompt; B sees it again", async ({ page }) => {
    const name = uniqueName("E2E ukryty");
    const style = await createStyleOfA(name, XSS_PROMPT);
    try {
      await reportAs(["B", "C", "D"], style.id); // 3rd report auto-hides

      const dialogs: string[] = [];
      page.on("dialog", (dialog) => {
        dialogs.push(dialog.message());
        void dialog.dismiss();
      });

      await signInViaUi(page, "M");
      await page.goto("/objects");
      await page.getByRole("link", { name: "Moderacja" }).click();
      await page.waitForURL((url) => url.pathname === "/moderation");
      await page.getByRole("tab", { name: "Ukryte" }).click();

      const card = page.getByRole("article", { name });
      await expect(card).toBeVisible();
      await expect(card.getByText(XSS_PROMPT, { exact: true })).toBeVisible();
      await expect(card.getByRole("img")).toHaveCount(0);
      await expect(card.getByRole("button", { name: "Ukryj" })).toHaveCount(0);

      await card.getByRole("button", { name: "Przywróć" }).click();
      const dialog = page.getByRole("dialog", { name: "Przywróć styl" });
      await expect(dialog).toBeVisible();
      await dialog.getByLabel("Notatka (opcjonalnie)").fill("Zgłoszenia bezpodstawne");
      await dialog.getByRole("button", { name: "Przywróć" }).click();

      await expect(dialog).toBeHidden();
      await expect(page.getByRole("status")).toContainText("Styl został przywrócony.");
      await expect(page.getByRole("article", { name })).toHaveCount(0);
      expect(dialogs).toEqual([]);

      // B sees the restored style in the library.
      await page.context().clearCookies();
      await signInViaUi(page, "B");
      await openItemLibrary(page);
      await expect(page.getByRole("article", { name })).toBeVisible();
    } finally {
      await style.cleanup();
    }
  });

  test("moderator hides an under_review style; the author sees the hidden badge", async ({ page }) => {
    const name = uniqueName("E2E do ukrycia");
    const style = await createStyleOfA(name, "Neutral background, keep every product detail unchanged.");
    try {
      await reportAs(["B"], style.id);

      await signInViaUi(page, "M");
      await page.goto("/moderation");
      const card = page.getByRole("article", { name });
      await card.getByRole("button", { name: "Ukryj" }).click();

      const dialog = page.getByRole("dialog", { name: "Ukryj styl" });
      // A note is required for hiding.
      await dialog.getByRole("button", { name: "Ukryj" }).click();
      await expect(dialog.getByRole("alert")).toContainText("min. 5 znaków");
      await dialog.getByLabel(/Uzasadnienie/).fill("Styl dodaje cechy, których produkt nie ma");
      await dialog.getByRole("button", { name: "Ukryj" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("status")).toContainText("Styl został ukryty.");

      // A (author) sees the badge and has no moderator link.
      await page.context().clearCookies();
      await signInViaUi(page, "A");
      await openItemLibrary(page);
      await expect(page.getByRole("article", { name }).getByText("Ukryty przez moderatora")).toBeVisible();
      await page.goto("/objects");
      await expect(page.getByRole("heading", { name: "Moje obiekty" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Moderacja" })).toHaveCount(0);
    } finally {
      await style.cleanup();
    }
  });
});
