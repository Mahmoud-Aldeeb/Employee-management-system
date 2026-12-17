import { expect, test } from "@playwright/test";
import { ADMIN } from "./constants";
import { openSession, uniqueEmail } from "./helpers";
import { employeeSheet, SHEET_MIME } from "./utils/sheet";

test.describe.configure({ mode: "serial" });

const lead = uniqueEmail("import.lead");
const member = uniqueEmail("import.member");
const refused = uniqueEmail("import.refused");

type Session = Awaited<ReturnType<typeof openSession>>;
let admin: Session;

const upload = (page: Session["page"], rows: string[][]) =>
  page.getByLabel("Employee sheet (.xlsx)").setInputFiles({
    name: "staff.xlsx",
    mimeType: SHEET_MIME,
    buffer: employeeSheet(rows),
  });

const staffRow = (overrides: Partial<Record<string, string>> = {}) => {
  const base: Record<string, string> = {
    firstName: "Mona",
    lastName: "Member",
    email: member,
    phone: "01000000000",
    position: "Developer",
    department: "Engineering",
    joinDate: "2026-02-01",
    salary: "5000",
    manager: "",
    ...overrides,
  };
  return [
    base.firstName,
    base.lastName,
    base.email,
    base.phone,
    base.position,
    base.department,
    base.joinDate,
    base.salary,
    base.manager,
  ];
};

test.beforeAll(async ({ browser }) => {
  admin = await openSession(browser, ADMIN, "admin");
});

test.afterAll(async () => {
  await admin.context.close();
});

test("shows every row of a sheet and writes nothing while one is wrong", async () => {
  const { page } = admin;
  await page.goto("/employees");
  await page.getByRole("link", { name: "Import from Excel" }).click();
  await expect(
    page.getByRole("heading", { name: "Import employees" }),
  ).toBeVisible();

  await upload(page, [
    staffRow({ firstName: "Sara", lastName: "Lead", email: lead, position: "Team lead" }),
    staffRow(),
    staffRow({ email: refused, department: "Legal" }),
  ]);

  await expect(page.getByText("3 rows: 2 ready, 1 to fix")).toBeVisible();
  await expect(page.getByText("Nothing has been imported yet.")).toBeVisible();
  await expect(
    page.getByText('"Legal" is not a department', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Import 2 employees" }),
  ).toBeDisabled();

  const response = await page.request.get(
    `/api/employees?search=${encodeURIComponent(refused)}`,
  );
  const body = (await response.json()) as { data: unknown[] };
  expect(body.data).toHaveLength(0);
});

test("imports the sheet on the second click, with the manager", async () => {
  const { page } = admin;

  await upload(page, [
    staffRow({
      firstName: "Sara",
      lastName: "Lead",
      email: lead,
      position: "Team lead",
    }),
    staffRow({ manager: lead }),
  ]);

  await expect(page.getByText("2 rows: 2 ready")).toBeVisible();
  // This API has no Inngest key, so no invitation could be queued anyway; the
  // server suite is where the queued invitation itself is checked.
  await page
    .getByLabel("Email each new employee an invitation to set a password")
    .uncheck();
  await page.getByRole("button", { name: "Import 2 employees" }).click();

  await expect(
    page.getByRole("heading", { name: "2 employees imported" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "No invitation was emailed. You can send one from the employees list whenever you like.",
    ),
  ).toBeVisible();

  await page.getByRole("link", { name: "Back to employees" }).click();
  await page.getByLabel("Search employees").fill(member);
  await expect(page.getByText("1 employee", { exact: true })).toBeVisible();

  const response = await page.request.get(
    `/api/employees?search=${encodeURIComponent(member)}`,
  );
  const body = (await response.json()) as {
    data: { email: string; managerName: string | null }[];
  };
  expect(body.data[0].managerName).toBe("Sara Lead");
});
