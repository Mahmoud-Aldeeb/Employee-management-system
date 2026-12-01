import { expect, test } from "@playwright/test";

test.describe("dashboard", () => {
  test("the admin sees which manager each pending request is waiting for", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Explore as Admin" }).click();
    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();

    const pending = page.getByRole("region", { name: "Pending requests" });
    await expect(pending.getByRole("listitem").first()).toBeVisible();
    await expect(pending.getByText(/^Waiting for /).first()).toBeVisible();
    await expect(pending.getByRole("button")).toHaveCount(0);

    await expect(
      page
        .getByRole("region", { name: "Who's out today" })
        .getByText("Tamer Wahba"),
    ).toBeVisible();
  });

  test("the employee clocks in from the dashboard", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Explore as Employee" }).click();
    await expect(
      page.getByRole("heading", { name: "Welcome, Salma!" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Clock In" }).click();

    await expect(page.getByRole("button", { name: "Clock Out" })).toBeVisible();
  });
});
