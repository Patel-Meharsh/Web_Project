import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { query } from "../helpers/db";
import { runId } from "../helpers/session";

const RECEIPT = fileURLToPath(new URL("../fixtures/receipt.png", import.meta.url));

test("create a group, add an equal split with a receipt, see it in thread and balances", async ({
  page,
}) => {
  const groupName = `E2E group ${runId()}`;
  await page.goto("/");

  await page.getByRole("button", { name: "New ledger" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New ledger" });
  await dialog.getByRole("button", { name: "Group" }).click();
  await dialog.getByLabel("Name").fill(groupName);
  await dialog.getByRole("button", { name: "Create ledger" }).click();
  await expect(page.getByRole("heading", { name: groupName })).toBeVisible();
  const ledgerId = new URL(page.url()).pathname.split("/")[2]!;

  await page.getByRole("button", { name: "Add expense" }).click();
  const drawer = page.getByRole("dialog", { name: "Add expense" });
  await drawer.getByLabel("Amount").fill("1500");
  await drawer.getByLabel("Description").fill("E2E dinner");
  const chooser = page.waitForEvent("filechooser");
  await drawer.getByRole("button", { name: "Attach receipt" }).click();
  await (await chooser).setFiles(RECEIPT);
  await expect(drawer.getByLabel("Remove receipt.png")).toBeVisible();
  await drawer.getByRole("button", { name: "Add", exact: true }).click();
  await expect(drawer).toBeHidden();

  // client: the bubble and its uploaded receipt render
  const bubble = page.locator("[data-entry-kind=expense]").filter({ hasText: "E2E dinner" });
  await expect(bubble).toContainText("₹1,500.00");
  const receipt = bubble.locator("img[src*='/api/attachments/']");
  await expect.poll(() => receipt.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(192);

  // server: the API returns the entry for this ledger
  const res = await page.request.get(`/api/ledgers/${ledgerId}/entries?limit=20`);
  expect(res.ok()).toBe(true);
  const { entries } = (await res.json()) as { entries: { note: string; amount: string }[] };
  expect(entries.find((e) => e.note === "E2E dinner")?.amount).toBe("150000");

  // product: shares in the database add up to the amount for both paid and owed
  const [shares] = await query<{ paid: string; owed: string; attachments: string }>(
    `select sum(s.paid_minor)::text as paid, sum(s.owed_minor)::text as owed,
            (select count(*) from public.attachments a where a.entry_id = e.id)::text as attachments
       from public.entries e join public.entry_shares s on s.entry_id = e.id
      where e.ledger_id = $1 and e.note = 'E2E dinner'
      group by e.id`,
    [ledgerId],
  );
  expect(shares).toEqual({ paid: "150000", owed: "150000", attachments: "1" });

  await page.getByRole("link", { name: "Balances and settle up" }).click();
  await expect(
    page.getByRole("region", { name: "Balances" }).getByText("settled up").first(),
  ).toBeVisible();
});
