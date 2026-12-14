import { expect, test } from "@playwright/test";

test.describe("audit log", () => {
  test("the admin reviews the activity and narrows it down", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Explore as Admin" }).click();
    await page.getByRole("link", { name: "Audit Log" }).click();
    await expect(
      page.getByRole("heading", { name: "Audit Log" }),
    ).toBeVisible();

    const entries = page.getByRole("region", { name: "Audit entries" });
    await expect(entries.getByText("Admin sign-in").first()).toBeVisible();

    await page.getByLabel("Event type").selectOption("EMPLOYEE_UPDATED");
    await expect(entries.getByText("Admin sign-in")).toHaveCount(0);

    await page.getByLabel("Search").fill("Tamer");
    await expect(entries.getByText(/Tamer Wahba/)).toHaveCount(1);
    await expect(entries.getByText(/Hana Younes/)).toHaveCount(0);

    await page.getByLabel("Search").fill("Hana");
    await expect(entries.getByText(/Hana Younes/)).toHaveCount(2);
    await expect(entries.getByText(/Tamer Wahba/)).toHaveCount(0);
  });

  test("the activity loads more as you scroll down", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Explore as Admin" }).click();
    await page.getByRole("link", { name: "Audit Log" }).click();

    const entries = page.getByRole("region", { name: "Audit entries" });
    await expect(entries.getByRole("listitem").first()).toBeVisible();

    const main = page.getByRole("main");
    await expect(async () => {
      await main.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });
      await expect(page.getByText("You've reached the end")).toBeVisible({
        timeout: 1_000,
      });
    }).toPass();

    expect(await entries.getByRole("listitem").count()).toBeGreaterThan(20);
    await expect(page.getByRole("navigation", { name: "Pagination" })).toHaveCount(0);
  });

  test("an employee does not see the audit log", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Explore as Employee" }).click();
    await expect(
      page.getByRole("link", { name: "Leave", exact: true }),
    ).toBeVisible();

    await expect(page.getByRole("link", { name: "Audit Log" })).toHaveCount(0);
  });
});
