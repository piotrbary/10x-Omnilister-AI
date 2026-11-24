import { test, expect } from "@playwright/test";
import { dbAs, signInViaUi, uniqueName } from "./fixtures";

// US-03 (#16) through the real UI: the moderator opens /moderation and sees the
// reported style as a card. Spec §4: AC2e (author short id), AC4 (prompt rendered
// as text, never HTML), AC5 (empty state).

const XSS_PROMPT = "<img src=x onerror=alert(1)>";

test.describe("moderation queue", () => {
  test("moderator sees a reported style; a hostile prompt is shown as plain text", async ({ page }) => {
    const name = uniqueName("E2E kolejka");
    const dbA = await dbAs("A");
    const { data: auth } = await dbA.auth.getUser();
    const authorId = auth.user?.id ?? "";
    const { data: style, error } = await dbA
      .from("styles")
      .insert({ name, category: "item", prompt: XSS_PROMPT, is_public: true, user_id: authorId })
      .select("id")
      .single();
    if (error) throw new Error(`setup insert failed: ${error.message}`);

    try {
      const dbB = await dbAs("B");
      const report = await dbB.rpc("report_style", {
        p_style_id: style.id,
        p_reason: "prompt_injection",
        p_comment: "próbuje wstrzyknąć HTML",
      });
      if (report.error) throw new Error(`setup report failed: ${report.error.message}`);

      const dialogs: string[] = [];
      page.on("dialog", (dialog) => {
        dialogs.push(dialog.message());
        void dialog.dismiss();
      });

      await signInViaUi(page, "M");
      await page.goto("/moderation");
      await expect(page.getByRole("tab", { name: "Do przeglądu", selected: true })).toBeVisible();

      const card = page.getByRole("article", { name });
      await expect(card).toBeVisible();
      await expect(card.getByText(`Autor: ${authorId.slice(0, 8)}`)).toBeVisible(); // AC2e
      await expect(card.getByText("Zgłoszenia: 1")).toBeVisible();
      await expect(card.getByText("Próba manipulacji modelem (prompt injection)")).toBeVisible();
      await expect(card.getByText("próbuje wstrzyknąć HTML")).toBeVisible();

      // AC4: the literal markup is visible text and no image element was created.
      await expect(card.getByText(XSS_PROMPT, { exact: true })).toBeVisible();
      await expect(card.getByRole("img")).toHaveCount(0);
      expect(dialogs).toEqual([]);
    } finally {
      await dbA.from("styles").delete().eq("id", style.id); // reports cascade
    }
  });

  test("empty queue shows 'Brak stylów do przejrzenia'", async ({ page }) => {
    // The real queue is shared with parallel specs, so it is never guaranteed to be
    // empty. Only this response is stubbed; access control and rendering are real.
    await page.route("**/api/moderation/queue?status=under_review*", (route) =>
      route.fulfill({ json: { items: [], next_offset: null } }),
    );
    await signInViaUi(page, "M");
    await page.goto("/moderation");
    await expect(page.getByText("Brak stylów do przejrzenia")).toBeVisible();
  });
});
