import { expect, test, type Page } from "@playwright/test";

async function exploreAsEmployee(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore as Employee" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Salma!" })).toBeVisible();
  await page.goto("/leave");
}

test.describe("leave approvals", () => {
  test("the employee tracks a request that one manager already approved", async ({
    page,
  }) => {
    await exploreAsEmployee(page);
    await page.getByRole("tab", { name: "My requests" }).click();

    const row = page
      .getByRole("row")
      .filter({ hasText: "Passport renewal appointment" });
    await expect(row).toContainText("Waiting for Dalia Nasser");
    await row.getByRole("button", { name: "Track" }).click();

    const dialog = page.getByRole("dialog", { name: "Track request" });
    await expect(dialog.getByText("Khaled Mansour")).toBeVisible();
    await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Dalia Nasser")).toBeVisible();
    await expect(dialog.getByText("Waiting for a decision")).toBeVisible();
  });

  test("the manager approves a request and it moves up to the next manager", async ({
    page,
  }) => {
    await exploreAsEmployee(page);
    await expect(
      page.getByRole("tab", { name: /Needs my approval/ }),
    ).toHaveAttribute("aria-selected", "true");

    const row = page
      .getByRole("row")
      .filter({ hasText: "University graduation ceremony" });
    await row.getByRole("button", { name: "Approve leave for Reem Shawky" }).click();

    await expect(row).toContainText("Waiting for Khaled Mansour");
    await expect(
      row.getByRole("button", { name: "Approve leave for Reem Shawky" }),
    ).toHaveCount(0);
  });

  test("rejecting needs a reason and closes the request", async ({ page }) => {
    await exploreAsEmployee(page);

    const row = page.getByRole("row").filter({ hasText: "Cousin's wedding" });
    await row.getByRole("button", { name: "Reject leave for Yara Emad" }).click();

    const dialog = page.getByRole("dialog", { name: "Reject request" });
    await dialog.getByRole("button", { name: "Reject request" }).click();
    await expect(dialog.getByText("Please give a reason")).toBeVisible();

    await dialog.getByLabel("Reason").fill("The launch needs everyone that week");
    await dialog.getByRole("button", { name: "Reject request" }).click();

    await expect(dialog).toBeHidden();
    await expect(row).toContainText("REJECTED");
    await expect(row).toContainText("Rejected by Salma Farouk");
  });
});
