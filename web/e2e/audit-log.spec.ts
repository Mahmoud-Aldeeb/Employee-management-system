import { expect, test } from "@playwright/test";
import { ADMIN } from "./constants";
import {
  createEmployeeViaApi,
  employeePayload,
  openSession,
  uniqueEmail,
} from "./helpers";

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

  test("another admin cannot open it, even with every permission", async ({
    browser,
  }) => {
    const email = uniqueEmail("audit.admin");
    const owner = await openSession(browser, ADMIN, "admin");
    const employeeId = await createEmployeeViaApi(
      owner.context,
      employeePayload(email),
    );
    const granted = await owner.context.request.post(
      "/api/admin-access/admins",
      {
        data: {
          employeeId,
          permissions: ["VIEW_SALARIES", "RUN_PAYROLL", "EDIT_SETTINGS"],
        },
      },
    );
    expect(granted.status()).toBe(201);

    const second = await openSession(
      browser,
      { email, password: "Temp#12345" },
      "admin",
    );

    expect(
      (await second.context.request.get("/api/audit-logs")).status(),
    ).toBe(403);

    await second.page.goto("/dashboard");
    await expect(
      second.page.getByRole("link", { name: "Employees" }),
    ).toBeVisible();
    await expect(
      second.page.getByRole("link", { name: "Audit Log" }),
    ).toHaveCount(0);

    await second.page.goto("/audit-log");
    await expect(second.page).toHaveURL(/\/dashboard/);
    await expect(
      second.page.getByRole("heading", { name: "Audit Log" }),
    ).toHaveCount(0);

    await second.context.close();
    await owner.context.close();
  });
});
