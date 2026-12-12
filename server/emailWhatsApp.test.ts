import { beforeEach, describe, expect, it, vi } from "vitest";

const { execute, insertInboxMessage, sendWhatsAppTemplate } = vi.hoisted(
  () => ({
    execute: vi.fn(),
    insertInboxMessage: vi.fn(),
    sendWhatsAppTemplate: vi.fn(),
  })
);

vi.mock("./db", () => ({
  getRawPoolExport: vi.fn(async () => ({ execute })),
  insertInboxMessage,
  getAppSetting: vi.fn(async () => null),
}));
vi.mock("./lib/broadcast", () => ({
  sendWhatsAppTemplate,
  isWhatsAppTemplateApproved: vi.fn(async () => true),
}));

import {
  sendBookingBalanceWhatsApp,
  sendConfirmCheckinWhatsApp,
  sendEmailWhatsAppCompanion,
} from "./lib/emailWhatsApp";

describe("email WhatsApp companions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendWhatsAppTemplate.mockResolvedValue({ ok: true, wamid: "wamid.test" });
  });

  it.each([
    ["user", "Account update", "", "affix_guest_dashboard_v1"],
    ["host", "New booking", "Review Request", "affix_review_booking_v1"],
    ["admin", "Platform alert", "Open Admin Panel", "affix_admin_action_v1"],
  ])(
    "uses a personalized action template for %s emails",
    async (role, subject, action, template) => {
      execute.mockResolvedValue([
        [{ name: "Nica", phone: "+254712345678", role }],
      ]);
      await sendEmailWhatsAppCompanion(
        "person@example.com",
        subject,
        `<a>${action}</a>`
      );
      expect(sendWhatsAppTemplate).toHaveBeenCalledWith(
        "+254712345678",
        template,
        "en",
        [{ type: "body", parameters: [{ type: "text", text: "Nica" }] }]
      );
      expect(sendWhatsAppTemplate.mock.calls[0]).toHaveLength(4);
      expect(insertInboxMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          senderId: "254712345678",
          messageType: "template",
          deliveryStatus: "sent",
        })
      );
    }
  );

  it("does not call Meta when the email recipient has no saved phone", async () => {
    execute.mockResolvedValue([[]]);
    await expect(
      sendEmailWhatsAppCompanion("external@example.com", "Notice")
    ).resolves.toEqual({
      attempted: false,
      reason: "recipient has no saved phone",
    });
    expect(sendWhatsAppTemplate).not.toHaveBeenCalled();
  });

  it("sends a deep-linked confirm check-in action", async () => {
    execute.mockResolvedValue([[{ phone: "+254712345678" }]]);
    await sendConfirmCheckinWhatsApp({
      email: "guest@example.com",
      name: "Adan",
      bookingId: 17,
      listingTitle: "Studio in Kilimani",
      dates: "28 Sep to 29 Sep",
    });
    expect(sendWhatsAppTemplate).toHaveBeenCalledWith(
      "+254712345678",
      "affix_confirm_checkin_v1",
      "en",
      expect.arrayContaining([
        expect.objectContaining({ type: "body" }),
        expect.objectContaining({ type: "button", index: "0" }),
      ])
    );
    expect(insertInboxMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("release the host payout"),
      })
    );
  });

  it("sends a balance reminder linked to the exact invoice", async () => {
    execute.mockResolvedValue([[{ phone: "+254712345678" }]]);
    await sendBookingBalanceWhatsApp({
      email: "guest@example.com",
      name: "Adan",
      bookingId: 17,
      listingTitle: "Studio in Kilimani",
      balance: 1500,
      invoiceUrl: "https://affixworld.com/invoice/invoice-token",
    });
    expect(sendWhatsAppTemplate).toHaveBeenCalledWith(
      "+254712345678",
      "affix_booking_balance_due_v2",
      "en",
      expect.arrayContaining([
        expect.objectContaining({ type: "button", index: "0" }),
      ])
    );
    expect(insertInboxMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("KSh 1,500") })
    );
  });
});
