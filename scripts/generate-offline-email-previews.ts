import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const outputDir = path.resolve("artifacts/offline-email-previews");
process.env.EMAIL_PREVIEW_DIR = outputDir;
process.env.NODE_ENV = "production";
await mkdir(outputDir, { recursive: true });

const {
  sendOfflineBookingInvite,
  sendOfflineHostListingInvite,
  sendOfflineOrderInvite,
  sendOfflinePaymentUpdate,
  sendCheckinBalanceReminder,
  sendOnboardingReminder,
} = await import("../server/lib/email");

const setupUrl = "https://affixworld.com/complete-account?token=preview-token";
const invoiceUrl = "https://affixworld.com/invoice/preview-invoice-token";
const booking = {
  listingTitle: "Safari Chic 1BR Kitengela with Balcony",
  bookingType: "stay" as const,
  startDate: "2026-10-03",
  endDate: "2026-10-06",
  totalAmount: 9_450,
  baseAmount: 9_000,
  bookingId: 42,
  listingId: 13,
  invoiceUrl,
  paymentStatus: "partial_payment" as const,
  amountPaid: 4_000,
};

await sendOfflineBookingInvite({ ...booking, toEmail: "client@example.com", toName: "Amina Client", role: "client", setupUrl });
await sendOfflineBookingInvite({ ...booking, toEmail: "host@example.com", toName: "Cynthia Host", role: "host", setupUrl, newListing: true, listingStatus: "draft" });
await sendOfflineBookingInvite({ ...booking, listingTitle: "Toyota Esquire Hybrid", bookingType: "ride", bookingId: 43, listingId: 11, toEmail: "ride-host@example.com", toName: "James Host", role: "host", newListing: false, listingStatus: "active" });
await sendOfflineHostListingInvite({ toEmail: "host@example.com", toName: "Cynthia Host", listingTitle: "Coastal Studio Apartment", bookingType: "stay", setupUrl, listingId: 51, newListing: true, listingStatus: "draft" });
await sendOfflineOrderInvite({ toEmail: "wear-client@example.com", toName: "Wanjiku Client", orderId: 108, items: [{ name: "Ivory Stripe Set", quantity: 1, size: "L", color: "White", price: 5_250 }, { name: "Affix Classic Cap", quantity: 2, color: "Black", price: 1_200 }], total: 7_650, setupUrl, invoiceUrl, paymentStatus: "awaiting_payment", amountPaid: 0 });
await sendOfflinePaymentUpdate({ toEmail: "client@example.com", toName: "Amina Client", bookingId: 42, listingTitle: booking.listingTitle, totalAmount: 9_450, amountPaid: 4_000, paymentStatus: "partial_payment", invoiceUrl, kind: "booking" });
await sendOfflinePaymentUpdate({ toEmail: "wear-client@example.com", toName: "Wanjiku Client", bookingId: 108, listingTitle: "Royale Wear order", totalAmount: 7_650, amountPaid: 7_650, paymentStatus: "paid", invoiceUrl, kind: "order" });
await sendCheckinBalanceReminder({ toEmail: "client@example.com", toName: "Amina Client", bookingId: 42, listingTitle: booking.listingTitle, balance: 5_450, invoiceUrl });
await sendOnboardingReminder({ toEmail: "host@example.com", toName: "Cynthia Host", role: "host", setupUrl, listingNeedsCompletion: true, listingId: 13, listingType: "stay", bookingId: 42, stageLabel: "24-hour", kind: "booking", invoiceUrl, balance: 5_450 });
await sendOnboardingReminder({ toEmail: "client@example.com", toName: "Amina Client", role: "client", setupUrl, bookingId: 42, stageLabel: "4-day", kind: "booking", invoiceUrl, balance: 5_450 });
await sendOnboardingReminder({ toEmail: "host@example.com", toName: "Cynthia Host", role: "host", listingNeedsCompletion: true, listingId: 51, listingType: "stay", stageLabel: "15-day", kind: "listing" });
await sendOnboardingReminder({ toEmail: "wear-client@example.com", toName: "Wanjiku Client", role: "client", setupUrl, bookingId: 108, stageLabel: "30-day", kind: "order", invoiceUrl, balance: 7_650 });

const files = (await readdir(outputDir)).filter(file => file.endsWith(".html") && file !== "index.html").sort();
const labels = [
  "Offline Stay Booking — Client",
  "Offline Stay Booking — Host",
  "Existing Active Ride Booking — Host",
  "Host Account + Listing Only",
  "Offline Royale Wear Order — Client",
  "Partial Booking Payment Update",
  "Paid Wear Order Update",
  "Checked-in Balance Reminder",
  "24-hour Host Setup + Listing Reminder",
  "4-day Client Account + Payment Reminder",
  "15-day Host Listing Reminder",
  "30-day Wear Account + Payment Reminder",
];
const cards = files.map((file, index) => `<article><h2>${labels[index] ?? file}</h2><p><a href="${file}" target="_blank">Open this email in a new tab</a></p><iframe src="${file}" title="${labels[index] ?? file}"></iframe></article>`).join("");
const page = (title: string, content: string) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:Arial,sans-serif;background:#e8edf3;margin:0;padding:24px;color:#172033}header{max-width:1200px;margin:0 auto 24px}main{max-width:1200px;margin:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}article{background:white;border-radius:14px;padding:18px;box-shadow:0 8px 30px #1e293b18}h1{margin-bottom:8px}h2{font-size:18px;margin:0}p{margin:8px 0 14px}a{color:#e8460a;font-weight:700}iframe{width:100%;height:850px;border:1px solid #d8dee8;border-radius:10px;background:#f1f5f9}@media(max-width:600px){body{padding:12px}main{display:block}article{margin-bottom:18px;padding:10px}iframe{height:760px}}</style></head><body><header><h1>${title}</h1><p>Generated directly from the current production email templates. Buttons use preview links and do not perform real actions.</p></header><main>${content}</main></body></html>`;
await writeFile(path.join(outputDir, "index.html"), page("Affix Offline Email Previews", cards));
for (let group = 0; group < 3; group++) {
  const groupedCards = files.slice(group * 4, group * 4 + 4).map((file, offset) => {
    const index = group * 4 + offset;
    return `<article><h2>${labels[index] ?? file}</h2><p><a href="${file}" target="_blank">Open this email in a new tab</a></p><iframe src="${file}" title="${labels[index] ?? file}"></iframe></article>`;
  }).join("");
  await writeFile(path.join(outputDir, `preview-group-${group + 1}.html`), page(`Affix Offline Emails · Part ${group + 1} of 3`, groupedCards));
}
console.log(path.join(outputDir, "index.html"));
