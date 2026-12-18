import { expect, test } from "@playwright/test";

/**
 * One screen, finished: the employee's attendance screen in Arabic and right to
 * left, with the rest of the app still English.
 */
test.describe("Arabic", () => {
  test("the employee switches to Arabic and keeps it", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Explore as Employee" }).click();
    await expect(page.getByRole("heading", { name: "Welcome, Salma!" })).toBeVisible();

    await page.goto("/attendance");
    await expect(page.getByRole("button", { name: "Clock In" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

    await page.getByRole("button", { name: "Switch to العربية" }).click();

    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "الحضور" })).toBeVisible();
    await expect(page.getByRole("button", { name: "تسجيل الحضور" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "تصحيحاتي" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "التاريخ" })).toBeVisible();
    await expect(page.getByText("أيام الحضور")).toBeVisible();

    // The dialog the screen opens, in Arabic too.
    await page.getByRole("button", { name: "طلب تصحيح", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "طلب تصحيح", exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("ما الذي حدث؟")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "إرسال الطلب" })).toBeVisible();
    await dialog.getByRole("button", { name: "إلغاء" }).click();

    // A reload and a fresh page both remember the choice.
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "الحضور" })).toBeVisible();

    // The shell follows the language, and the dashboard is Arabic too now: its
    // own heading, the stat cards, and no English left on the screen.
    await page.goto("/dashboard");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("link", { name: "الرئيسية", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "أهلًا، Salma!" })).toBeVisible();
    await expect(page.getByText("أيام الحضور")).toBeVisible();
    await expect(page.getByText("عرض كشوف المرتب")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Welcome, Salma!" })).toHaveCount(0);

    await page.goto("/attendance");
    await page.getByRole("button", { name: "التبديل إلى English" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("button", { name: "Clock In" })).toBeVisible();
  });

  test("the phone drawer opens from the right in Arabic", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");
    await page.getByRole("button", { name: "Explore as Employee" }).click();
    await expect(page.getByRole("heading", { name: "Welcome, Salma!" })).toBeVisible();

    await page.getByRole("button", { name: "Open menu" }).click();
    // The language lives in the address now, so switching is a move to the
    // Arabic address: the page comes back in Arabic with the drawer closed.
    await page.getByRole("button", { name: "Switch to العربية" }).click();
    await page.waitForURL(/\/ar\//);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    await page.getByRole("button", { name: "فتح القائمة" }).click();
    await expect(page.getByRole("link", { name: "الحضور", exact: true })).toBeVisible();

    const drawer = page.locator("aside").last();
    const box = await drawer.boundingBox();
    expect(box?.x ?? 0).toBeGreaterThan(0);

    await page.getByRole("link", { name: "الحضور", exact: true }).click();
    await expect(page.getByRole("heading", { name: "الحضور" })).toBeVisible();
    await expect(page.getByRole("button", { name: "تسجيل الحضور" })).toBeVisible();
  });
});
