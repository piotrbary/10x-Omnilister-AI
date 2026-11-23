import { test, expect } from "@playwright/test";
import { dbAs, signInViaUi, uniqueName } from "./fixtures";

// Risk: a seller can't get from sign-in to a saved object (core MVP flow), and
// sellers can see each other's objects (Risk #4, ownership). Both checked through
// the real UI against the real built app + local Supabase. No mocks.

const OBJECT_URL = /\/objects\/[0-9a-f-]{36}$/;

test.describe("objects", () => {
  test("seller signs in, creates an object and lands on its page", async ({ page }) => {
    const name = uniqueName("E2E kurtka");

    await signInViaUi(page, "A");
    await page.goto("/objects");
    await expect(page.getByRole("heading", { name: "Moje obiekty" })).toBeVisible();

    await page.getByRole("button", { name: "Create object" }).click();
    await page.getByLabel("Object name").fill(name);
    await page.getByRole("button", { name: "Create object" }).click();

    await page.waitForURL(OBJECT_URL);
    const objectId = new URL(page.url()).pathname.split("/").pop() ?? "";
    try {
      await expect(page.getByRole("heading", { name })).toBeVisible();

      // Back on the list the new object is there.
      await page.goto("/objects");
      await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    } finally {
      const db = await dbAs("A");
      await db.from("objects").delete().eq("id", objectId);
    }
  });

  test("another seller cannot open someone else's object", async ({ page }) => {
    const name = uniqueName("E2E prywatny");
    const dbA = await dbAs("A");
    const { data: auth } = await dbA.auth.getUser();
    const { data, error } = await dbA
      .from("objects")
      .insert({ name, user_id: auth.user?.id ?? "" })
      .select("id")
      .single();
    if (error) throw new Error(`setup insert failed: ${error.message}`);
    const objectId = data.id;

    try {
      await signInViaUi(page, "B");
      await page.goto(`/objects/${objectId}`);

      // The detail page refuses (redirect to B's own list) and never renders A's data.
      await page.waitForURL((url) => url.pathname === "/objects");
      await expect(page.getByRole("heading", { name: "Moje obiekty" })).toBeVisible();
      await expect(page.getByText(name)).toHaveCount(0);
    } finally {
      await dbA.from("objects").delete().eq("id", objectId);
    }
  });
});
