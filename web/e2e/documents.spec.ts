import { expect, test } from "@playwright/test";
import { ADMIN } from "./constants";
import {
  createEmployeeViaApi,
  employeePayload,
  openSession,
  uniqueEmail,
} from "./helpers";

test.describe.configure({ mode: "serial" });

let person: ReturnType<typeof employeePayload>;
let fullName = "";

const PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

type Session = Awaited<ReturnType<typeof openSession>>;
let admin: Session;
let staff: Session;

test.beforeAll(async ({ browser }) => {
  // A retry runs these hooks again, so the name has to differ per run or the
  // employee page holds two people with the same name.
  person = employeePayload(uniqueEmail("documented"), {
    firstName: "Yasmin",
    lastName: `Adel ${Date.now().toString(36)}`,
    position: "Accountant",
  });
  fullName = `${person.firstName} ${person.lastName}`;

  admin = await openSession(browser, ADMIN, "admin");
  await createEmployeeViaApi(admin.context, person);
  staff = await openSession(browser, person, "employee");
});

test.afterAll(async () => {
  await Promise.all([admin, staff].map((session) => session.context.close()));
});

async function openDocuments() {
  const { page } = admin;
  await page.goto("/employees");
  await page.getByLabel("Search employees").fill(person.lastName);
  await page
    .getByRole("button", { name: `Documents for ${fullName}` })
    .click();

  return page.getByRole("dialog", { name: "Employee documents" });
}

test("the admin uploads a contract and sees it listed", async () => {
  const dialog = await openDocuments();
  await expect(dialog.getByText("No documents yet")).toBeVisible();

  await dialog.getByLabel("Type").selectOption("CONTRACT");
  await dialog.getByLabel("Label (optional)").fill("2026 contract");
  await dialog.getByLabel("Choose a file").setInputFiles({
    name: "contract.pdf",
    mimeType: "application/pdf",
    buffer: PDF_BYTES,
  });
  await dialog.getByRole("button", { name: "Upload" }).click();

  await expect(dialog.getByText("2026 contract")).toBeVisible();
  await expect(
    dialog.getByText(/^Contract · contract\.pdf · \d+ B$/),
  ).toBeVisible();
});

test("the admin downloads the file as an attachment", async () => {
  const dialog = await openDocuments();

  const [download] = await Promise.all([
    admin.page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Download contract.pdf" }).click(),
  ]);

  expect(download.suggestedFilename()).toBe("contract.pdf");
});

test("the employee adds their own document and cannot remove the admin's", async () => {
  const { page } = staff;
  await page.goto("/settings");

  const section = page.getByRole("region", { name: "My documents" });
  await expect(section.getByText("2026 contract")).toBeVisible();
  await expect(
    section.getByRole("button", { name: "Delete contract.pdf" }),
  ).toHaveCount(0);

  await section.getByLabel("Type").selectOption("CERTIFICATE");
  await section.getByLabel("Label (optional)").fill("My certificate");
  await section.getByLabel("Choose a file").setInputFiles({
    name: "certificate.pdf",
    mimeType: "application/pdf",
    buffer: PDF_BYTES,
  });
  await section.getByRole("button", { name: "Upload" }).click();

  await expect(section.getByText("My certificate")).toBeVisible();
  await expect(
    section.getByRole("button", { name: "Delete certificate.pdf" }),
  ).toBeVisible();
});

test("the admin deletes the document", async () => {
  const dialog = await openDocuments();
  admin.page.on("dialog", (prompt) => void prompt.accept());

  await dialog.getByRole("button", { name: "Delete contract.pdf" }).click();

  // The employee's own file stays, the admin's contract goes.
  await expect(dialog.getByText("2026 contract")).toHaveCount(0);
  await expect(dialog.getByText("My certificate")).toBeVisible();
});
