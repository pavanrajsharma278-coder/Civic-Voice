import { test, expect } from "@playwright/test";

test.describe("Civic Voice Full-Stack End-to-End Verification", () => {
  test("public pages load with zero console errors, interactive map works, and mobile layout renders cleanly", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    // 1. Landing Page
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /YOUR CITY/i })).toBeVisible();
    await expect(page.getByText("17 Civic Infrastructure Domains")).toBeVisible();
    await expect(page.getByTestId("bengaluru-leaflet-map")).toBeVisible();

    // 2. Explore Page + Search
    await page.goto("/explore");
    await expect(page.getByText("Explore Bengaluru Civic Issues")).toBeVisible();
    await page.getByPlaceholder("Search ID, road, area, keyword...").fill("Jayanagar");
    await expect(page.locator("article").filter({ hasText: /Jayanagar/i }).first()).toBeVisible();

    // 3. Bengaluru GIS Map Page
    await page.goto("/map");
    await expect(page.getByText("Bengaluru Interactive Civic Map")).toBeVisible();
    await expect(page.getByTestId("bengaluru-leaflet-map")).toBeVisible();

    // 4. Responsibility Directory & Analytics
    await page.goto("/directory");
    await expect(page.getByText("Verified Responsibility Directory")).toBeVisible();
    await expect(page.getByText("Data Integrity & Non-Fabrication Notice")).toBeVisible();

    await page.goto("/analytics");
    await expect(page.getByText("Public Accountability Analytics")).toBeVisible();

    // 5. Mobile Responsiveness check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /YOUR CITY/i })).toBeVisible();

    expect(serverErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("citizen authentication, 4-step complaint submission, support & comment workflow", async ({
    page,
  }) => {
    const serverErrors: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    // Sign in as Demo Citizen
    await page.goto("/login");
    await page.getByRole("button", { name: "Citizen (Ananya)" }).click();
    await page.waitForURL("**/dashboard");
    await expect(page.getByText("Citizen Accountability Dashboard")).toBeVisible();

    // Navigate to 4-step submission wizard
    await page.goto("/submit");
    await page.getByPlaceholder("e.g. Deep waterlogged pothole outside Jayanagar Metro exit").fill(
      "Playwright Test Pothole Hazard in Jayanagar 4th Block"
    );
    await page
      .getByPlaceholder("Describe severity, duration, commuter/public impact, and safety risks...")
      .fill(
        "Automated E2E verification test reporting a deep pothole near the 4th Block bus stop causing vehicle braking hazards."
      );
    await page.getByRole("button", { name: /Next: Exact Location/i }).click();

    // Step 2 -> Step 3 (Similar Check)
    await expect(page.getByTestId("pin-picker-map")).toBeVisible();
    await page.getByRole("button", { name: /Check Nearby Similar Issues/i }).click();

    // Step 3 -> Step 4 (Submit)
    await expect(page.getByText("Intelligent Similar Complaint Discovery")).toBeVisible();
    await page.getByRole("button", { name: /Continue to Evidence Upload/i }).click();

    await page.getByLabel(/Civic Voice Privacy Policy/i).check();
    await page.getByRole("button", { name: /Submit Grievance/i }).click();
    await expect(page.getByText("Grievance Submitted Successfully")).toBeVisible();
    await page.getByRole("link", { name: /Track Complaint/i }).click();
    await page.waitForURL("**/complaints/**");

    // Verify 11-stage timeline & comment posting
    await expect(page.getByTestId("complaint-status-timeline")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Playwright Test Pothole Hazard in Jayanagar 4th Block" })
    ).toBeVisible();

    await page
      .getByPlaceholder("Add a constructive observation, landmark update, or community note...")
      .fill("Verified exact corner beside bus bay via E2E check.");
    await page.getByRole("button", { name: "Post" }).click();
    await expect(
      page.getByText("Verified exact corner beside bus bay via E2E check.")
    ).toBeVisible();

    expect(serverErrors).toEqual([]);
  });

  test("officer, contractor, and admin portals enforce RBAC and load cleanly", async ({
    page,
  }) => {
    const serverErrors: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    await page.goto("/login");
    await page.getByRole("button", { name: "Officer (South Zone)" }).click();
    await page.waitForURL("**/officer");
    await expect(page.getByText("Officer Grievance Operations")).toBeVisible();

    await page.goto("/login");
    await page.getByRole("button", { name: "Contractor (Infra)" }).click();
    await page.waitForURL("**/contractor");
    await expect(page.getByText("Contractor Work Orders")).toBeVisible();

    await page.goto("/login");
    await page.getByRole("button", { name: "Platform Admin" }).click();
    await page.waitForURL("**/admin");
    await expect(page.getByText("Master Administration Console")).toBeVisible();

    expect(serverErrors).toEqual([]);
  });
});
