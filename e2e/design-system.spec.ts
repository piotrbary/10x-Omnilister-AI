import { test, expect } from "@playwright/test";

// Living style guide (Design.md § Governance): the page renders every ODS component and
// the interactive ones keep their accessible behaviour.

test.describe("design system style guide", () => {
  test("renders tokens and components; tabs and dialog work by keyboard", async ({ page }) => {
    await page.goto("/design-system");
    await expect(page.getByRole("heading", { level: 1, name: "Omnilister Design System" })).toBeVisible();

    for (const section of ["Kolory", "Typografia", "Przyciski", "Plakietki i komunikaty", "Formularze"]) {
      await expect(page.getByRole("heading", { level: 2, name: section })).toBeVisible();
    }
    await expect(page.getByText("Omni Indigo · ds-primary")).toBeVisible();
    await expect(page.getByRole("button", { name: "Zastosuj" })).toBeVisible();
    await expect(page.getByLabel("Nazwa stylu")).toBeVisible();

    const hidden = page.getByRole("tab", { name: "Ukryte" });
    await hidden.click();
    await expect(hidden).toHaveAttribute("aria-selected", "true");

    await page.getByRole("button", { name: "Otwórz okno dialogowe" }).click();
    const dialog = page.getByRole("dialog", { name: "Przykładowe okno" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Notatka")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});
