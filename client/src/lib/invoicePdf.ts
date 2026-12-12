import { jsPDF } from "jspdf";

type InvoiceItem = {
  name?: string;
  description?: string;
  quantity: number;
  size?: string | null;
  color?: string | null;
  price?: number;
  unitPrice?: number;
  lineTotal?: number;
  startAt?: string | Date | null;
  notes?: string | null;
};

export type InvoicePdfData = {
  subjectType: "booking" | "order" | "manual_booking";
  invoiceNumber: string;
  issuedAt: string | Date;
  clientName: string;
  status: string;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  bookingId?: number | null;
  orderId?: number | null;
  manualBookingId?: number | null;
  notes?: string | null;
  orderNumber?: string | null;
  type?: string | null;
  startDate?: string | Date | null;
  endDate?: string | Date | null;
  listingTitle?: string | null;
  listingLocation?: string | null;
  shippingAddress?: string | null;
  shippingMethod?: string | null;
  items?: InvoiceItem[];
};

const money = (value: number) =>
  `KSh ${Number(value || 0).toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const date = (value: string | Date | null | undefined) =>
  value ? new Date(value).toLocaleDateString("en-KE") : "-";

const loadLogo = () =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load the Affix logo."));
    image.src = "/affix-logo-email.png";
  });

export async function createInvoicePdf(data: InvoicePdfData) {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const logo = await loadLogo();
  const left = 18;
  const right = 192;

  doc.addImage(logo, "PNG", left, 14, 42, 15.6);
  doc.setTextColor(245, 73, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(25);
  doc.text("INVOICE", right, 20, { align: "right" });
  doc.setTextColor(25, 25, 25);
  doc.setFontSize(10);
  doc.text(data.invoiceNumber, right, 26, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setTextColor(105, 105, 105);
  doc.text(`Issued ${date(data.issuedAt)}`, right, 31, { align: "right" });
  doc.text("Affix - Stay - Ride - Wear", left, 34);
  doc.setDrawColor(225, 225, 225);
  doc.line(left, 39, right, 39);

  doc.setFontSize(8);
  doc.text("BILL TO", left, 49);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(20, 20, 20);
  doc.text(data.clientName || "Client", left, 56);

  const status =
    data.status === "paid"
      ? "PAID"
      : data.status === "partial_payment"
        ? "PARTIALLY PAID"
        : "AWAITING PAYMENT";
  doc.setFontSize(9);
  doc.setTextColor(
    data.status === "paid" ? 22 : 180,
    data.status === "paid" ? 135 : 95,
    55
  );
  doc.text(status, right, 54, { align: "right" });

  let y = 69;
  doc.setDrawColor(205, 205, 205);
  doc.roundedRect(
    left,
    y,
    right - left,
    data.subjectType === "order" ? 50 : 45,
    3,
    3
  );
  doc.setFillColor(248, 248, 248);
  doc.roundedRect(left, y, right - left, 12, 3, 3, "F");
  doc.rect(left, y + 6, 174, 6, "F");
  doc.setTextColor(25, 25, 25);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  const title =
    data.subjectType === "order"
      ? `Royale Wear - Order ${data.orderNumber || `#${data.orderId}`}`
      : data.subjectType === "manual_booking"
        ? `Service booking #${data.manualBookingId}`
      : data.listingTitle || "Booking";
  doc.text(doc.splitTextToSize(title, 164)[0], left + 5, y + 8);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  y += 20;

  if (data.subjectType === "order") {
    for (const item of (data.items || []).slice(0, 6)) {
      const details = [item.size, item.color].filter(Boolean).join(", ");
      doc.text(
        `${item.quantity} x ${item.name}${details ? ` (${details})` : ""}`,
        left + 5,
        y
      );
      doc.text(money((item.price || 0) * item.quantity), right - 5, y, {
        align: "right",
      });
      y += 6;
    }
    if (data.shippingAddress) {
      doc.text(`Shipping: ${data.shippingMethod || "Delivery"}`, left + 5, y);
      doc.text(doc.splitTextToSize(data.shippingAddress, 85)[0], right - 5, y, {
        align: "right",
      });
    }
    y = 128;
  } else if (data.subjectType === "manual_booking") {
    for (const item of (data.items || []).slice(0, 7)) {
      doc.text(`${item.quantity} x ${item.description || "Service"}`, left + 5, y);
      doc.text(money(item.lineTotal ?? (item.unitPrice || 0) * item.quantity), right - 5, y, { align: "right" });
      y += 6;
      if (item.startAt) { doc.setTextColor(105, 105, 105); doc.text(new Date(item.startAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" }), left + 8, y); doc.setTextColor(25, 25, 25); y += 6; }
    }
    y = Math.max(y + 8, 123);
  } else {
    const rows = [
      ["Booking", `#${data.bookingId} - ${data.type || "stay"}`],
      ["Dates", `${date(data.startDate)} - ${date(data.endDate)}`],
      ...(data.listingLocation ? [["Location", data.listingLocation]] : []),
    ];
    for (const [label, value] of rows) {
      doc.text(label, left + 5, y);
      doc.text(doc.splitTextToSize(String(value), 105)[0], right - 5, y, {
        align: "right",
      });
      y += 7;
    }
    y = 123;
  }

  const totalsLeft = 105;
  const totalRow = (
    label: string,
    value: number,
    bold = false,
    green = false
  ) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 12 : 10);
    doc.setTextColor(green ? 18 : 25, green ? 130 : 25, green ? 65 : 25);
    doc.text(label, totalsLeft, y);
    doc.text(money(value), right, y, { align: "right" });
    y += bold ? 10 : 8;
  };
  totalRow("Total", data.totalAmount);
  totalRow("Paid", data.amountPaid, false, true);
  doc.setDrawColor(180, 180, 180);
  doc.line(totalsLeft, y - 4, right, y - 4);
  totalRow("Balance", data.balance, true);

  doc.setDrawColor(220, 220, 220);
  doc.line(left, 268, right, 268);
  doc.setTextColor(110, 110, 110);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(
    "This invoice was generated automatically by Affix. For assistance contact support@affixworld.com.",
    left,
    274
  );
  return doc;
}

export function invoicePdfFilename(invoiceNumber: string) {
  return `${invoiceNumber.replace(/[^a-z0-9_-]+/gi, "-")}.pdf`;
}
