import { expect, test, type Page } from "@playwright/test";

async function exploreAsEmployee(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore as Employee" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome, Salma!" }),
  ).toBeVisible();
  await page.goto("/attendance");
}

test.describe("attendance corrections", () => {
  test("the employee tracks a correction that waits for her manager", async ({
    page,
  }) => {
    await exploreAsEmployee(page);
    await page.getByRole("tab", { name: /My corrections/ }).click();

    const row = page
      .getByRole("row")
      .filter({ hasText: "I clocked in late by mistake after the stand-up" });
    await expect(row).toContainText("Waiting for Khaled Mansour");
    await row.getByRole("button", { name: "Track" }).click();

    const dialog = page.getByRole("dialog", { name: "Track correction" });
    await expect(dialog.getByText("Khaled Mansour")).toBeVisible();
    await expect(dialog.getByText("Waiting for a decision")).toBeVisible();
  });

  test("the manager approves a correction from her approvals tab", async ({
    page,
  }) => {
    await exploreAsEmployee(page);
    await page.getByRole("tab", { name: /Needs my approval/ }).click();

    const row = page
      .getByRole("row")
      .filter({ hasText: "I forgot to clock out after the content review" });
    await row
      .getByRole("button", { name: "Approve correction for Reem Shawky" })
      .click();

    await expect(row).toContainText("APPROVED");
    await expect(
      row.getByRole("button", { name: /Approve correction/ }),
    ).toHaveCount(0);
  });

  test("rejecting needs a reason", async ({ page }) => {
    await exploreAsEmployee(page);
    await page.getByRole("tab", { name: /Needs my approval/ }).click();

    const row = page
      .getByRole("row")
      .filter({ hasText: "The GPS never found the office" });
    await row
      .getByRole("button", { name: "Reject correction for Yara Emad" })
      .click();

    const dialog = page.getByRole("dialog", { name: "Reject request" });
    await dialog.getByRole("button", { name: "Reject request" }).click();
    await expect(dialog.getByText("Please give a reason")).toBeVisible();

    await dialog.getByLabel("Reason").fill("Please attach the ticket first");
    await dialog.getByRole("button", { name: "Reject request" }).click();

    await expect(dialog).toBeHidden();
    await expect(row).toContainText("REJECTED");
  });

  test("the employee asks for a correction from her history", async ({
    page,
  }) => {
    await exploreAsEmployee(page);

    // An absence can be corrected too, but it has no check-in for a wrong-time
    // request to change, so start from the newest day she actually worked: the
    // row shows a worked status and carries the correction button.
    await page
      .getByRole("row")
      .filter({ hasText: /PRESENT|LATE/ })
      .getByRole("button", { name: /Request a correction for/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog", { name: "Request a correction" });
    await dialog.getByLabel("What happened?").selectOption("WRONG_TIME");
    await dialog.getByLabel("Arrived at (optional)").fill("08:30");
    await dialog.getByLabel("Reason").fill("My phone clock was wrong that day");
    await dialog.getByRole("button", { name: "Send request" }).click();

    await expect(dialog).toBeHidden();
    await page.getByRole("tab", { name: /My corrections/ }).click();
    const row = page
      .getByRole("row")
      .filter({ hasText: "My phone clock was wrong that day" });
    await expect(row).toContainText("PENDING");
    await expect(row).toContainText("Waiting for Khaled Mansour");
  });

  test("the admin sees every request and can decide the pending ones", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Explore as Admin" }).click();
    await page.getByRole("link", { name: "Corrections" }).click();

    await expect(
      page.getByRole("heading", { name: "Attendance Corrections" }),
    ).toBeVisible();
    await expect(
      page.getByRole("row").filter({ hasText: "Tamer Wahba" }),
    ).toContainText("REJECTED");
    await expect(
      page.getByRole("row").filter({ hasText: /^Dalia Nasser/ }),
    ).toContainText("APPROVED");

    const pending = page.getByRole("row").filter({ hasText: "PENDING" }).first();
    await expect(
      pending.getByRole("button", { name: /Approve correction for/ }),
    ).toBeVisible();

    const decided = page.getByRole("row").filter({ hasText: /^Dalia Nasser/ });
    await expect(
      decided.getByRole("button", { name: /Approve correction|Reject correction/ }),
    ).toHaveCount(0);
  });
});
