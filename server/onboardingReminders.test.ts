import { beforeEach, describe, expect, it, vi } from "vitest";

const { execute, sendOnboardingReminder, sendOfflineWhatsApp } = vi.hoisted(
  () => ({
    execute: vi.fn(),
    sendOnboardingReminder: vi.fn(),
    sendOfflineWhatsApp: vi.fn(),
  })
);

vi.mock("./db", () => ({
  getRawPoolExport: vi.fn(async () => ({ execute })),
}));
vi.mock("./lib/email", () => ({ sendOnboardingReminder }));
vi.mock("./lib/offlineWhatsApp", () => ({
  reminderWhatsAppContent: vi.fn(() => ({ summary: "Reminder" })),
  sendOfflineWhatsApp,
}));

import { processOnboardingReminders } from "./lib/onboardingReminders";

const dueReminder = {
  id: 9,
  userId: 32,
  name: "Host",
  email: "host@example.com",
  phone: "+254700000000",
  passwordHash: "configured",
  subjectType: "booking",
  bookingId: 16,
  orderId: null,
  listingId: 17,
  listingType: "stay",
  listingStatus: "draft",
  listingTitle: "Draft stay",
  recipientRole: "host",
  stage: 0,
  totalAmount: 10_000,
  amountPaid: 0,
  invoiceToken: "invoice-token",
};

function mockDatabase(claimed = true) {
  execute.mockImplementation(async (sql: string) => {
    if (sql.includes("SELECT r.*")) return [[dueReminder]];
    if (sql.includes("INTERVAL 15 MINUTE"))
      return [{ affectedRows: claimed ? 1 : 0 }];
    return [{ affectedRows: 1 }];
  });
}

describe("onboarding reminder delivery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendOnboardingReminder.mockResolvedValue(undefined);
    sendOfflineWhatsApp.mockResolvedValue({ sent: true, errors: [] });
  });

  it("does not send when another worker already claimed the reminder", async () => {
    mockDatabase(false);

    await processOnboardingReminders();

    expect(sendOnboardingReminder).not.toHaveBeenCalled();
    expect(sendOfflineWhatsApp).not.toHaveBeenCalled();
  });

  it("advances a successful email before WhatsApp and does not repeat it when WhatsApp fails", async () => {
    mockDatabase();
    sendOfflineWhatsApp.mockRejectedValue(new Error("Meta unavailable"));

    await expect(processOnboardingReminders()).resolves.toBeUndefined();

    const progressionCall = execute.mock.calls.findIndex(([sql]) =>
      String(sql).includes("SET stage=1")
    );
    expect(progressionCall).toBeGreaterThan(-1);
    expect(sendOnboardingReminder).toHaveBeenCalledOnce();
    expect(sendOfflineWhatsApp).toHaveBeenCalledOnce();
    expect(execute.mock.invocationCallOrder[progressionCall]).toBeLessThan(
      sendOfflineWhatsApp.mock.invocationCallOrder[0]
    );
  });

  it("keeps the short lease for retry and does not send WhatsApp when email fails", async () => {
    mockDatabase();
    sendOnboardingReminder.mockRejectedValue(new Error("SMTP unavailable"));

    await processOnboardingReminders();

    expect(
      execute.mock.calls.some(([sql]) => String(sql).includes("SET stage="))
    ).toBe(false);
    expect(sendOfflineWhatsApp).not.toHaveBeenCalled();
    expect(
      execute.mock.calls.some(([sql]) =>
        String(sql).includes("INTERVAL 15 MINUTE")
      )
    ).toBe(true);
  });
});
