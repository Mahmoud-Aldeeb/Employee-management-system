import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import SystemStatusSection from "@/components/settings/SystemStatusSection";
import type { SystemStatusReport } from "@/types";
import { server } from "../msw/server";
import { renderWithClient } from "../utils/render";

const report = (
  overrides: Partial<SystemStatusReport> = {},
): SystemStatusReport => ({
  email: {
    key: "email",
    level: "ok",
    code: "ok",
    values: { sender: "hr@test.local", hours: 2 },
    ranAt: "2026-12-18T06:00:00.000Z",
  },
  jobs: [
    {
      key: "absence-marking-cron",
      level: "warning",
      code: "late",
      values: { hours: 30, at: "00:10" },
      ranAt: "2026-12-17T00:10:00.000Z",
    },
    {
      key: "demo-reset",
      level: "unknown",
      code: "never",
      values: { at: "03:00" },
      ranAt: null,
    },
  ],
  database: {
    key: "database",
    level: "ok",
    code: "up",
    values: { ms: 4 },
    ranAt: "2026-12-18T08:00:00.000Z",
  },
  storage: {
    key: "storage",
    level: "problem",
    code: "down",
    values: {},
    ranAt: "2026-12-18T08:00:00.000Z",
  },
  app: {
    version: "0.1.0",
    commit: "abcdef1234567890",
    environment: "production",
    demoMode: true,
    uptimeSeconds: 120,
  },
  checkedAt: "2026-12-18T08:00:00.000Z",
  ...overrides,
});

describe("SystemStatusSection", () => {
  it("writes each row as a sentence with its numbers", async () => {
    server.use(
      http.get("/api/system-status", () => HttpResponse.json(report())),
    );
    renderWithClient(<SystemStatusSection />);

    expect(await screen.findByText("Email")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sending as hr@test.local. The last email left the server 2 hours ago.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Last ran 30 hours ago, later than its daily 00:10 run.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Scheduled daily at 03:00. It has not run yet."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Reachable, answered in 4 ms."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Not writable. Uploads will fail."),
    ).toBeInTheDocument();
    expect(screen.getByText("Late")).toBeInTheDocument();
    expect(screen.getByText("Not working")).toBeInTheDocument();
    expect(screen.getByText("abcdef1")).toBeInTheDocument();
    expect(screen.getByText("On")).toBeInTheDocument();
  });

  it("sends the test email only when the button is pressed", async () => {
    const user = userEvent.setup();
    const calls: string[] = [];
    server.use(
      http.get("/api/system-status", () => HttpResponse.json(report())),
      http.post("/api/system-status/test-email", () => {
        calls.push("sent");
        return HttpResponse.json({ sent: true, error: null });
      }),
    );
    renderWithClient(<SystemStatusSection />);

    await screen.findByText("Email");
    expect(calls).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Send a test email" }));

    await waitFor(() => expect(calls).toEqual(["sent"]));
    expect(
      await screen.findByText("The test email was sent to your address."),
    ).toBeInTheDocument();
  });

  it("reports a failed test email with its reason", async () => {
    const user = userEvent.setup();
    server.use(
      http.get("/api/system-status", () => HttpResponse.json(report())),
      http.post("/api/system-status/test-email", () =>
        HttpResponse.json({ sent: false, error: "Invalid login" }),
      ),
    );
    renderWithClient(<SystemStatusSection />);

    await screen.findByText("Email");
    await user.click(screen.getByRole("button", { name: "Send a test email" }));

    expect(
      await screen.findByText("The test email did not go out: Invalid login"),
    ).toBeInTheDocument();
  });
});
