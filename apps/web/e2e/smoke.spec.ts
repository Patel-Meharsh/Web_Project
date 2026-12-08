import { expect, test } from "@playwright/test";

const shot = (name: string, project: string) => `e2e/__screenshots__/${name}-${project}.png`;

test("chat list → thread → add an equal-split expense", async ({ page }, info) => {
  await page.goto("/");
  const goa = page.getByRole("link", { name: /Goa Trip 2026/ });
  await expect(goa).toBeVisible();
  await expect(page.getByRole("link", { name: /Annual family reunion/ })).toBeVisible();
  await page.screenshot({ path: shot("chat-list", info.project.name) });

  await goa.click();
  await expect(page).toHaveURL(/\/l\/l_goa$/);
  await expect(page.getByRole("heading", { name: "Goa Trip 2026" })).toBeVisible();
  const bubbles = page.locator("[data-entry-kind]");
  await expect(bubbles.first()).toBeVisible();
  await page.screenshot({ path: shot("thread", info.project.name) });

  await page.getByRole("button", { name: "Add expense" }).click();
  const drawer = page.getByRole("dialog", { name: "Add expense" });
  await expect(drawer).toBeVisible();
  await drawer.getByLabel("Amount").fill("1500");
  await drawer.getByLabel("Description").fill("Smoke test dinner");
  await expect(drawer.getByText("₹1,500.00 between 5")).toBeVisible();
  await page.screenshot({ path: shot("add-expense", info.project.name) });
  await drawer.getByRole("button", { name: "Add", exact: true }).click();
  await expect(drawer).toBeHidden();

  const bubble = bubbles.filter({ hasText: "Smoke test dinner" });
  await expect(bubble).toBeVisible();
  await expect(bubble).toContainText("₹1,500.00");
  await expect(bubble).toContainText("Split between 5");
  await expect(bubble).toContainText("You lent ₹1,200.00");
  await expect(bubble.getByRole("img", { name: "Saved" })).toBeVisible();
  await page.screenshot({ path: shot("thread-after-expense", info.project.name) });
});
