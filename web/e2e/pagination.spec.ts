import { expect, test } from "@playwright/test";
import { ADMIN, BASE_URL } from "./constants";
import { createEmployeeViaApi, employeePayload, loginViaApi } from "./helpers";

const GROUP = `Pager${Date.now()}`;
const TOTAL = 25;

test.describe("infinite scroll", () => {
  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ baseURL: BASE_URL });
    await loginViaApi(context, ADMIN, "admin");
    for (let index = 0; index < TOTAL; index += 1) {
      await createEmployeeViaApi(
        context,
        employeePayload(`${GROUP.toLowerCase()}.${index}@e2e.test`, {
          firstName: `Scroll${String(index).padStart(2, "0")}`,
          lastName: GROUP,
        }),
      );
    }
    await context.close();
  });

  test.beforeEach(async ({ context }) => {
    await loginViaApi(context, ADMIN, "admin");
  });

  test("loads the rest of the employees while scrolling down", async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/api/employees") requests.push(url.search);
    });

    await page.goto("/employees");
    await page.getByLabel("Search employees").fill(GROUP);
    await expect(page.getByText(`${TOTAL} employees`)).toBeVisible();

    const cards = page.getByRole("button", { name: /^Edit Scroll/ });
    const main = page.getByRole("main");
    await expect(async () => {
      await main.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });
      await expect(cards).toHaveCount(TOTAL, { timeout: 1_000 });
    }).toPass();
    await expect(page.getByText("You've reached the end")).toBeVisible();

    expect(requests.some((search) => search.includes("limit=20"))).toBe(true);
    expect(requests.some((search) => search.includes("cursor="))).toBe(true);
    await expect(page.getByRole("navigation", { name: "Pagination" })).toHaveCount(0);
  });

  test("searches the whole company, not only what is loaded", async ({
    page,
  }) => {
    await page.goto("/employees");

    await page.getByLabel("Search employees").fill("Scroll07");

    await expect(page.getByText("1 employee", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: `Edit Scroll07 ${GROUP}` }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Edit Scroll/ })).toHaveCount(1);
  });

  test("offers the whole company in the manager list of the form", async ({
    page,
  }) => {
    await page.goto("/employees");
    await page.getByRole("button", { name: "Add Employee" }).click();

    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("option", { name: new RegExp(`Scroll24 ${GROUP}`) }),
    ).toBeAttached();
  });

  test("lists the payslip form employees from the directory", async ({
    page,
  }) => {
    await page.goto("/payslips");
    await page.getByRole("button", { name: "Generate Payslip" }).click();

    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("option", { name: new RegExp(`Scroll00 ${GROUP}`) }),
    ).toBeAttached();
  });
});
