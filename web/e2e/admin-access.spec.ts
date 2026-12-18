import { expect, test } from "@playwright/test";
import { ADMIN, BASE_URL } from "./constants";
import {
  createEmployeeViaApi,
  employeePayload,
  loginViaApi,
  openSession,
  uniqueEmail,
} from "./helpers";

test.describe.configure({ mode: "serial" });

const email = uniqueEmail("nour");
const password = "Temp#12345";

let admin: Awaited<ReturnType<typeof openSession>>;

test.beforeAll(async ({ browser }) => {
  admin = await openSession(browser, ADMIN, "admin");

  const employeeId = await createEmployeeViaApi(
    admin.context,
    employeePayload(email, { firstName: "Nour", lastName: "Access" }),
  );
  const granted = await admin.context.request.post("/api/admin-access/admins", {
    data: { employeeId, permissions: ["VIEW_SALARIES"] },
  });
  expect(granted.status()).toBe(201);
});

test.afterAll(async () => {
  await admin.context.close();
});

test("the owner removes admin access and the account stays as an employee", async ({
  browser,
}) => {
  const { page } = admin;
  await page.goto("/settings");
  await page.getByRole("button", { name: "Team access" }).click();

  const section = page.getByRole("region", { name: "Team access" });
  await expect(section).toBeVisible();
  await expect(section.getByText(email)).toBeVisible();

  // The owner's own row has no such control.
  await expect(
    section.getByRole("button", { name: `Remove admin access for ${ADMIN.email}` }),
  ).toHaveCount(0);

  await section
    .getByRole("button", { name: `Remove admin access for ${email}` })
    .click();

  const dialog = page.getByRole("dialog", { name: "Remove admin access?" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText(/becomes a normal employee account/),
  ).toBeVisible();
  await expect(dialog.getByText(/The account is kept/)).toBeVisible();

  await dialog.getByRole("button", { name: "Remove admin access" }).click();
  await expect(
    page.getByText(`${email} is now a normal employee account`),
  ).toBeVisible();

  // The row is gone because the account is no longer an admin.
  await expect(section.getByText(email)).toHaveCount(0);
  await expect(section.getByText(ADMIN.email)).toBeVisible();

  // Same account, same password: it signs in and lands on the employee role.
  const context = await browser.newContext({ baseURL: BASE_URL });
  await loginViaApi(context, { email, password }, "employee");

  const session = await context.request.get("/api/auth/session");
  expect(session.ok()).toBeTruthy();
  const body = (await session.json()) as { user: Record<string, unknown> };
  expect(body.user).toMatchObject({
    email,
    role: "EMPLOYEE",
    permissions: [],
    isOwnerAdmin: false,
  });

  expect((await context.request.get("/api/employees")).status()).toBe(403);
  expect((await context.request.get("/api/admin-access/admins")).status()).toBe(
    403,
  );
  const dashboard = await context.request.get("/api/dashboard");
  expect(dashboard.ok()).toBeTruthy();
  await context.close();

  // The audit log says who took the access away and from whom.
  await page.goto("/audit-log");
  const entries = page.getByRole("region", { name: "Audit entries" });
  await expect(
    entries.getByText("Admin access removed").first(),
  ).toBeVisible();
  await expect(entries.getByText(email).first()).toBeVisible();
});
