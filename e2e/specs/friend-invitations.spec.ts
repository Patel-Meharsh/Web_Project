import { expect, test } from "@playwright/test";
import { runId } from "../helpers/session";

test("keeps an unshared friend in Pending invitations and allows invite revocation", async ({
  page,
}) => {
  const name = `E2E pending friend ${runId()}`;
  const phone = `+919${Date.now().toString().slice(-9)}`;
  const created = await page.request.post("/api/invites/friend", {
    data: { name, phone, currency: "INR" },
  });
  expect(created.status()).toBe(201);
  const invite = (await created.json()) as { ledgerId: string; code: string };

  const detailResponse = await page.request.get(`/api/ledgers/${invite.ledgerId}`);
  expect(detailResponse.ok()).toBe(true);
  const detail = (await detailResponse.json()) as {
    ledger: {
      members: Array<{ name: string; isPlaceholder: boolean; invitePending: boolean }>;
    };
  };
  expect(detail.ledger.members.find((member) => member.name === name)).toMatchObject({
    isPlaceholder: true,
    invitePending: true,
  });

  await page.goto("/splitshare");
  const pending = page.getByRole("region", { name: "Pending invitations" });
  await expect(pending).toBeVisible();
  await expect(pending.getByText(name)).toBeVisible();

  const revoked = await page.request.delete(`/api/invites/ledgers/${invite.ledgerId}`);
  expect(revoked.ok()).toBe(true);
  const unavailable = await page.request.get(`/api/invites/${invite.code}`);
  expect(unavailable.status()).toBe(404);

  const refreshed = await page.request.get(`/api/ledgers/${invite.ledgerId}`);
  expect(refreshed.ok()).toBe(true);
  const refreshedDetail = (await refreshed.json()) as {
    ledger: {
      members: Array<{ name: string; isPlaceholder: boolean; invitePending: boolean }>;
    };
  };
  expect(refreshedDetail.ledger.members.find((member) => member.name === name)).toMatchObject({
    isPlaceholder: true,
    invitePending: true,
  });
});
