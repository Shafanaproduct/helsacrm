import { expect, test } from "@playwright/test";

const widgetId = process.env.E2E_TEST_WIDGET_ID;

test.describe("live chat post-conversation feedback", () => {
  test.describe.configure({ mode: "serial" });

  async function startChat(page: import("@playwright/test").Page, targetWidgetId = widgetId) {
    if (!targetWidgetId) throw new Error("A widget ID is required to start the test chat");
    await page.addInitScript(() => {
      localStorage.setItem(
        "wacrm.cookie-consent",
        JSON.stringify({
          decision: "declined",
          categories: { necessary: true, preferences: false, analytics: false, marketing: false },
          version: "v1",
          visitorId: "e2e-local-visitor",
          decidedAt: new Date().toISOString(),
        }),
      );
    });
    await page.goto(`/embed/w/${targetWidgetId}`);
    await expect(page.getByRole("heading", { name: "Before we start" })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByLabel("Full name").fill(`E2E Visitor ${Date.now()}`);
    await page.getByLabel("Email").fill(`e2e-${Date.now()}@example.test`);
    await page.getByLabel("Phone").fill("+15550000000");
    await page.getByRole("button", { name: "Start chat" }).click();

    const message = page.getByRole("textbox", { name: "Message" });
    await expect(message).toBeVisible();
    await message.fill("Hello, I am testing the post-chat feedback journey.");
    const chatResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/public/widget/chat") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Send message" }).click();
    const result = (await (await chatResponse).json()) as { reply?: string };
    expect(result.reply?.trim().length ?? 0).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Akhiri percakapan" }).click();
    await expect(page.getByRole("heading", { name: /Seberapa puas Anda/ })).toBeVisible();
  }

  async function getReviewUrl(
    request: import("@playwright/test").APIRequestContext,
    baseUrl: string,
  ) {
    const response = await request.get(
      `${baseUrl}/api/public/widget/config/${widgetId}?url=${encodeURIComponent(baseUrl)}&lang=id`,
    );
    expect(response.ok()).toBeTruthy();
    const widget = (await response.json()) as {
      config: { googleReviewEnabled?: boolean; googleReviewUrl?: string | null };
    };
    const url = widget.config.googleReviewUrl;
    test.skip(
      widget.config.googleReviewEnabled !== true || !url,
      "Configure the dedicated local widget with an HTTPS Google Review URL.",
    );
    if (!url) throw new Error("Google Review URL is not configured");
    expect(new URL(url).protocol).toBe("https:");
    return url;
  }

  test("runs the full feedback flow against an isolated mocked widget API", async ({ page }) => {
    test.setTimeout(120_000);
    const mockWidgetId = "00000000-0000-4000-8000-000000000001";
    const savedScores: Array<Record<string, number>> = [];
    await page.route("**/api/public/widget/**", async (route) => {
      const { pathname } = new URL(route.request().url());
      const method = route.request().method();
      if (pathname.endsWith(`/config/${mockWidgetId}`)) {
        await route.fulfill({
          json: {
            id: mockWidgetId,
            name: "Feedback E2E",
            chatbotId: "00000000-0000-4000-8000-000000000002",
            config: {
              googleReviewEnabled: true,
              googleReviewUrl: "https://g.page/r/test-review",
              googleReviewMinRating: 4,
              googleReviewPromptText: "Bagus! Mau berbagi pengalaman Anda di Google?",
              googleReviewButtonText: "Tulis ulasan Google",
            },
          },
        });
      } else if (pathname.endsWith("/session") && method === "GET") {
        await route.fulfill({
          json: {
            bot: {
              id: "00000000-0000-4000-8000-000000000002",
              name: "Feedback E2E",
              avatarUrl: null,
              welcomeMessage: "Hello, how can I help?",
              greeting: null,
              quickReplies: [],
            },
          },
        });
      } else if (pathname.endsWith("/session") && method === "POST") {
        await route.fulfill({
          json: {
            sessionId: "00000000-0000-4000-8000-000000000003",
            visitorToken: "mock-visitor-token-123456789",
            bot: {
              id: "00000000-0000-4000-8000-000000000002",
              name: "Feedback E2E",
              avatarUrl: null,
              welcomeMessage: "Hello, how can I help?",
              greeting: null,
              quickReplies: [],
            },
          },
        });
      } else if (pathname.endsWith("/chat") && method === "POST") {
        await route.fulfill({
          json: { reply: "This is a mocked assistant response.", handoff: false },
        });
      } else if (pathname.endsWith("/end") && method === "POST") {
        await route.fulfill({ json: { ok: true } });
      } else if (pathname.endsWith("/rate") && method === "POST") {
        savedScores.push(route.request().postDataJSON() as Record<string, number>);
        await route.fulfill({ json: { ok: true } });
      } else if (pathname.endsWith("/status")) {
        await route.fulfill({
          json: {
            sessionId: "00000000-0000-4000-8000-000000000003",
            status: "active",
            handoff: false,
            handoffState: "ai",
            assignedTo: null,
            queuePosition: null,
            queueStatus: null,
            agentTyping: false,
          },
        });
      } else if (pathname.endsWith("/history")) {
        await route.fulfill({ json: { messages: [] } });
      } else {
        await route.fulfill({ status: 204, body: "" });
      }
    });

    await startChat(page, mockWidgetId);
    await page.getByRole("button", { name: "CSAT 2" }).click();
    await page.getByRole("button", { name: "Lanjutkan" }).click();
    await expect(page.getByRole("heading", { name: /Seberapa mungkin/ })).toBeVisible();
    await page.getByRole("button", { name: "NPS 9" }).click();
    await page.getByRole("button", { name: "Lanjutkan" }).click();
    await expect(page.getByRole("heading", { name: /Seberapa mudah/ })).toBeVisible();
    await page.getByRole("button", { name: "CES 7" }).click();
    await page.getByRole("button", { name: "Selesai" }).click();

    await expect(page.getByRole("link", { name: "Tulis ulasan Google" })).toHaveAttribute(
      "href",
      "https://g.page/r/test-review",
    );
    expect(
      savedScores.map(({ rating, nps_score, ces_score }) => [
        rating ?? null,
        nps_score ?? null,
        ces_score ?? null,
      ]),
    ).toEqual([
      [2, null, null],
      [null, 9, null],
      [null, null, 7],
    ]);

    await page.getByRole("button", { name: "Mulai percakapan baru" }).click();
    await page.evaluate(
      (key) => localStorage.removeItem(key),
      `wacrm.widget.google-review.${mockWidgetId}`,
    );
    const secondMessage = page.getByRole("textbox", { name: "Message" });
    await secondMessage.fill("Testing a lower feedback score.");
    const secondChatResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/public/widget/chat") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Send message" }).click();
    const secondReply = (await (await secondChatResponse).json()) as { reply?: string };
    expect(secondReply.reply?.trim().length ?? 0).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Akhiri percakapan" }).click();
    await page.getByRole("button", { name: "CSAT 2" }).click();
    await page.getByRole("button", { name: "Lanjutkan" }).click();
    await page.getByRole("button", { name: "NPS 8" }).click();
    await page.getByRole("button", { name: "Lanjutkan" }).click();
    await page.getByRole("button", { name: "Lewati tahap" }).click();

    await expect(page.getByText("Terima kasih atas masukan Anda")).toBeVisible();
    await expect(page.getByRole("link", { name: "Tulis ulasan Google" })).toHaveCount(0);
    expect(
      savedScores.map(({ rating, nps_score, ces_score }) => [
        rating ?? null,
        nps_score ?? null,
        ces_score ?? null,
      ]),
    ).toEqual([
      [2, null, null],
      [null, 9, null],
      [null, null, 7],
      [2, null, null],
      [null, 8, null],
    ]);
  });

  test("sends a real chat through CSAT, NPS and CES before offering Google Review", async ({
    page,
    request,
  }) => {
    test.skip(!widgetId, "Set E2E_TEST_WIDGET_ID to a dedicated local test widget.");
    test.setTimeout(180_000);
    const baseUrl = process.env.E2E_BASE_URL ?? "http://localhost:8080";
    expect(new URL(baseUrl).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
    const reviewUrl = await getReviewUrl(request, baseUrl);

    await startChat(page);
    await page.getByRole("button", { name: "CSAT 2" }).click();
    const csatSave = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/public/widget/rate") &&
        response.request().postDataJSON()?.rating === 2,
    );
    await page.getByRole("button", { name: "Lanjutkan" }).click();
    expect((await csatSave).ok()).toBeTruthy();

    await expect(page.getByRole("heading", { name: /Seberapa mungkin/ })).toBeVisible();
    await page.getByRole("button", { name: "NPS 9" }).click();
    const npsSave = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/public/widget/rate") &&
        response.request().postDataJSON()?.nps_score === 9,
    );
    await page.getByRole("button", { name: "Lanjutkan" }).click();
    expect((await npsSave).ok()).toBeTruthy();

    await expect(page.getByRole("heading", { name: /Seberapa mudah/ })).toBeVisible();
    await page.getByRole("button", { name: "CES 7" }).click();
    const cesSave = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/public/widget/rate") &&
        response.request().postDataJSON()?.ces_score === 7,
    );
    await page.getByRole("button", { name: "Selesai" }).click();
    expect((await cesSave).ok()).toBeTruthy();

    const review = page.getByRole("link", { name: "Tulis ulasan Google" });
    await expect(review).toBeVisible();
    await expect(review).toHaveAttribute("href", reviewUrl);
    await expect(page).toHaveURL(new RegExp(`/embed/w/${widgetId}`));
  });

  test("does not offer Google Review for low scores and allows skipping CES", async ({
    page,
    request,
  }) => {
    test.skip(!widgetId, "Set E2E_TEST_WIDGET_ID to a dedicated local test widget.");
    test.setTimeout(180_000);
    const baseUrl = process.env.E2E_BASE_URL ?? "http://localhost:8080";
    expect(new URL(baseUrl).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
    await getReviewUrl(request, baseUrl);

    await startChat(page);
    await page.getByRole("button", { name: "CSAT 2" }).click();
    await page.getByRole("button", { name: "Lanjutkan" }).click();
    await expect(page.getByRole("heading", { name: /Seberapa mungkin/ })).toBeVisible();
    await page.getByRole("button", { name: "NPS 8" }).click();
    await page.getByRole("button", { name: "Lanjutkan" }).click();
    await expect(page.getByRole("heading", { name: /Seberapa mudah/ })).toBeVisible();
    await page.getByRole("button", { name: "Lewati tahap" }).click();

    await expect(page.getByText("Terima kasih atas masukan Anda")).toBeVisible();
    await expect(page.getByRole("link", { name: "Tulis ulasan Google" })).toHaveCount(0);
  });
});
