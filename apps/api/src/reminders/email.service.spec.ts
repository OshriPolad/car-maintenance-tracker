import { DEFAULT_FROM, EmailService } from "./email.service";

const message = { to: "owner@example.test", subject: "s", html: "<p>h</p>", text: "t" };

describe("EmailService", () => {
  const service = new EmailService();
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;
  const originalKey = process.env.RESEND_API_KEY;
  const originalFrom = process.env.REMINDER_FROM_EMAIL;

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
    process.env.RESEND_API_KEY = "test-key";
    delete process.env.REMINDER_FROM_EMAIL;
  });

  afterAll(() => {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = originalKey;
    if (originalFrom === undefined) delete process.env.REMINDER_FROM_EMAIL;
    else process.env.REMINDER_FROM_EMAIL = originalFrom;
  });

  it("is not configured, and sends nothing, without an API key", async () => {
    delete process.env.RESEND_API_KEY;
    expect(service.isConfigured()).toBe(false);
    await expect(service.send(message)).resolves.toEqual({
      ok: false,
      retryable: false,
      reason: "not_configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the email to Resend with the key and the default sender", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    await expect(service.send(message)).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    expect(JSON.parse(init.body as string)).toEqual({
      from: DEFAULT_FROM,
      to: ["owner@example.test"],
      subject: "s",
      html: "<p>h</p>",
      text: "t",
    });
  });

  it("uses REMINDER_FROM_EMAIL when it is set", async () => {
    process.env.REMINDER_FROM_EMAIL = "Reminders <reminders@example.test>";
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    await service.send(message);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string).from).toBe("Reminders <reminders@example.test>");
  });

  it.each([
    [429, true],
    [500, true],
    [503, true],
    [400, false],
    [401, false],
    [403, false],
    [422, false],
  ])("reports status %i with retryable=%s", async (status, retryable) => {
    fetchMock.mockResolvedValue({ ok: false, status });
    await expect(service.send(message)).resolves.toEqual({
      ok: false,
      retryable,
      reason: `http_${status}`,
    });
  });

  it("reports a network error as retryable, without the error text", async () => {
    fetchMock.mockRejectedValue(new Error("connect ECONNREFUSED owner@example.test"));
    await expect(service.send(message)).resolves.toEqual({
      ok: false,
      retryable: true,
      reason: "network_error",
    });
  });
});
