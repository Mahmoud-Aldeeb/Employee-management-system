import { expect, test } from "@playwright/test";
import { ADMIN } from "./constants";
import { openSession } from "./helpers";

test.describe.configure({ mode: "serial" });

interface SettingsBody {
  companyName: string;
  workdayStart: string;
  workdayEnd: string;
  lateGraceMinutes: number;
  weekendDays: number[];
  departments: string[];
}

let admin: Awaited<ReturnType<typeof openSession>>;

async function readSettings() {
  const response = await admin.context.request.get("/api/company-settings");
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as SettingsBody;
}

test.beforeAll(async ({ browser }) => {
  admin = await openSession(browser, ADMIN, "admin");
});

test.afterAll(async () => {
  // Other specs assume the shipped workday, so put it back.
  const current = await readSettings();
  await admin.context.request.put("/api/company-settings", {
    data: {
      ...current,
      companyName: "My Company",
      workdayStart: "09:00",
      workdayEnd: "17:00",
      lateGraceMinutes: 0,
    },
  });
  await admin.context.close();
});

test("the owner edits the company settings and they stick", async () => {
  const { page } = admin;
  await page.goto("/settings");
  await page.getByRole("button", { name: "Company details" }).click();

  const section = page.getByRole("region", { name: "Company settings" });
  await expect(section).toBeVisible();

  const name = section.getByLabel("Company name");
  await expect(name).toHaveValue("My Company");
  await expect(section.getByLabel("Workday starts")).toHaveValue("09:00");
  await expect(section.getByRole("checkbox", { name: "Friday" })).toBeChecked();

  await name.fill("Northwind Trading");
  await section.getByLabel("Late grace (minutes)").fill("10");
  await section.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Company settings saved")).toBeVisible();

  await page.reload();
  // A reload lands on the first section, so open the company one again.
  await page.getByRole("button", { name: "Company details" }).click();
  const reloaded = page.getByRole("region", { name: "Company settings" });
  await expect(reloaded.getByLabel("Company name")).toHaveValue(
    "Northwind Trading",
  );
  await expect(reloaded.getByLabel("Late grace (minutes)")).toHaveValue("10");
});

test("refuses a workday that ends before it starts", async () => {
  const { page } = admin;
  await page.goto("/settings");
  await page.getByRole("button", { name: "Company details" }).click();

  const section = page.getByRole("region", { name: "Company settings" });
  await section.getByLabel("Workday starts").fill("18:00");
  await section.getByRole("button", { name: "Save settings" }).click();

  await expect(section.getByRole("alert")).toHaveText(
    "The workday must start before it ends",
  );
});

test("adds a public holiday, keeps it and removes it", async () => {
  const { page } = admin;
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/settings");
  await page.getByRole("button", { name: "Public holidays" }).click();

  const section = page.getByRole("region", { name: "Public holidays" });
  await expect(section).toBeVisible();

  await section.getByLabel("Holiday name").fill("E2E Founders Day");
  await section.getByLabel("Date").fill("2027-11-23");
  await section.getByRole("checkbox", { name: "Repeats every year" }).check();
  await section.getByRole("button", { name: "Add holiday" }).click();

  // The company keeps the sample holidays too, so every check names its own row
  // instead of matching whatever else is in the section.
  const added = section
    .getByRole("listitem")
    .filter({ hasText: "E2E Founders Day" });
  await expect(added).toBeVisible();
  await expect(added.getByText("Every year", { exact: true })).toBeVisible();
  await expect(page.getByText("Holiday added").first()).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Public holidays" }).click();
  const reloaded = page.getByRole("region", { name: "Public holidays" });
  await expect(reloaded.getByText("E2E Founders Day")).toBeVisible();

  await page.goto("/audit-log");
  await expect(
    page
      .getByRole("region", { name: "Audit entries" })
      .getByText("Holiday added")
      .first(),
  ).toBeVisible();

  await page.goto("/settings");
  await page.getByRole("button", { name: "Public holidays" }).click();
  await page.getByRole("button", { name: "Remove E2E Founders Day" }).click();
  await expect(page.getByText("Holiday removed")).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Public holidays" })
      .getByText("E2E Founders Day"),
  ).toHaveCount(0);
});

test("writes the change to the audit log", async () => {
  const { page } = admin;
  await page.goto("/audit-log");

  const entries = page.getByRole("region", { name: "Audit entries" });
  await expect(
    entries.getByText("Company settings updated").first(),
  ).toBeVisible();
  await expect(entries.getByText("Northwind Trading").first()).toBeVisible();
});
