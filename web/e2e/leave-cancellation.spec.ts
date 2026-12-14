import { expect, test } from "@playwright/test";
import { ADMIN } from "./constants";
import {
  createEmployeeViaApi,
  employeePayload,
  leaveWindow,
  openSession,
  uniqueEmail,
} from "./helpers";

test.describe.configure({ mode: "serial" });

const manager = employeePayload(uniqueEmail("lead"), {
  firstName: "Nader",
  lastName: "Fahmy",
  position: "Team Lead",
});
const person = employeePayload(uniqueEmail("canceller"), {
  firstName: "Hana",
  lastName: "Sabry",
  position: "Designer",
});

type Session = Awaited<ReturnType<typeof openSession>>;
let admin: Session;
let lead: Session;
let staff: Session;

const withdrawReason = `Plans changed ${Date.now()}`;
const cancelReason = `Trip cancelled ${Date.now()}`;

const fullName = `${person.firstName} ${person.lastName}`;

test.beforeAll(async ({ browser }) => {
  admin = await openSession(browser, ADMIN, "admin");
  const leadId = await createEmployeeViaApi(admin.context, manager);
  await createEmployeeViaApi(admin.context, { ...person, managerId: leadId });
  lead = await openSession(browser, manager, "employee");
  staff = await openSession(browser, person, "employee");
});

test.afterAll(async () => {
  await Promise.all(
    [admin, lead, staff].map((session) => session.context.close()),
  );
});

async function applyForLeave(session: Session, daysAhead: number, reason: string) {
  const { page } = session;
  const window = leaveWindow(daysAhead, 2);

  await page.goto("/leave");
  await page.getByRole("button", { name: "Apply for Leave" }).click();
  const dialog = page.getByRole("dialog", { name: "Apply for Leave" });
  await dialog.getByLabel("Leave Type").selectOption("ANNUAL");
  await dialog.getByLabel("From").fill(window.start);
  await dialog.getByLabel("To").fill(window.end);
  await dialog.getByLabel("Reason").fill(reason);
  await dialog.getByRole("button", { name: "Submit" }).click();
  await expect(dialog).toBeHidden();

  return page.getByRole("row").filter({ hasText: reason });
}

test("the employee takes back a request that is still waiting", async () => {
  const row = await applyForLeave(staff, 20, withdrawReason);
  await expect(row).toContainText("PENDING");

  await row.getByRole("button", { name: "Withdraw" }).click();
  const dialog = staff.page.getByRole("dialog", { name: "Withdraw this request" });
  await dialog.getByLabel("Reason (optional)").fill("Found another date");
  await dialog.getByRole("button", { name: "Withdraw request" }).click();

  await expect(dialog).toBeHidden();
  await expect(row).toContainText("CANCELLED");
  await expect(row).toContainText("Withdrawn by the employee");
  await expect(row.getByRole("button", { name: "Withdraw" })).toHaveCount(0);
});

test("an approved leave asks the manager for a cancellation", async () => {
  const row = await applyForLeave(staff, 30, cancelReason);
  await expect(row).toContainText("PENDING");

  await lead.page.goto("/leave");
  const inboxRow = lead.page.getByRole("row").filter({ hasText: cancelReason });
  await inboxRow
    .getByRole("button", { name: `Approve leave for ${fullName}` })
    .click();
  await expect(inboxRow).toContainText("APPROVED");

  await staff.page.reload();
  const approved = staff.page.getByRole("row").filter({ hasText: cancelReason });
  await expect(approved).toContainText("APPROVED");

  await approved.getByRole("button", { name: "Cancel leave" }).click();
  const dialog = staff.page.getByRole("dialog", { name: "Ask to cancel this leave" });
  await dialog.getByLabel("Reason (optional)").fill("The trip is off");
  await dialog.getByRole("button", { name: "Ask for cancellation" }).click();

  await expect(dialog).toBeHidden();
  await expect(approved).toContainText("Cancellation waiting for Nader Fahmy");
  await expect(approved.getByRole("button", { name: "Cancel leave" })).toHaveCount(0);
});

test("the manager approves the cancellation and the days come back", async () => {
  const { page } = lead;
  await page.reload();

  const row = page.getByRole("row").filter({ hasText: cancelReason });
  await expect(row).toContainText("Cancellation waiting for Nader Fahmy");
  await row
    .getByRole("button", { name: `Approve cancellation for ${fullName}` })
    .click();

  await expect(row).not.toContainText("Cancellation waiting for Nader Fahmy");

  await staff.page.reload();
  const cancelled = staff.page
    .getByRole("row")
    .filter({ hasText: cancelReason });
  await expect(cancelled).toContainText("CANCELLED");
  await expect(cancelled).toContainText(
    "Cancelled: the days are back in the balance",
  );
});
