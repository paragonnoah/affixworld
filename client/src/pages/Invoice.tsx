import { useState } from "react";
import { useRoute } from "wouter";
import { trpc } from "@/lib/trpc";
import { ksh } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import AffixLogoMark, { AffixLoader } from "@/components/AffixLogoMark";
import {
  PesapalCheckout,
  type PesapalFields,
} from "@/components/PesapalCheckout";
import { toast } from "sonner";
import { CreditCard, Download, Printer, Share2 } from "lucide-react";
import { createInvoicePdf, invoicePdfFilename } from "@/lib/invoicePdf";

export default function Invoice() {
  const [, params] = useRoute("/invoice/:token");
  const { data, isLoading, error } = trpc.invoices.getByToken.useQuery(
    { token: params?.token ?? "" },
    { enabled: (params?.token?.length ?? 0) === 64 }
  );
  const [payFields, setPayFields] = useState<PesapalFields | null>(null);
  const [partialAmount, setPartialAmount] = useState("");
  const [pdfAction, setPdfAction] = useState<"download" | "share" | null>(null);
  const payBalance = trpc.payments.initiateInvoiceBalancePayment.useMutation({
    onSuccess: r =>
      setPayFields({ checkoutUrl: r.checkoutUrl, orderRef: r.orderRef }),
    onError: e => toast.error(e.message),
  });
  if (payFields) return <PesapalCheckout fields={payFields} />;
  if (isLoading) return <AffixLoader label="Loading invoice…" />;
  if (error || !data)
    return (
      <div className="min-h-screen grid place-items-center">
        <p>Invoice not found or link is invalid.</p>
      </div>
    );
  const status =
    data.status === "paid"
      ? "PAID"
      : data.status === "partial_payment"
        ? "PARTIALLY PAID"
        : "AWAITING PAYMENT";
  const isOrder = data.subjectType === "order";
  const isManual = data.subjectType === "manual_booking";
  const downloadPdf = async () => {
    setPdfAction("download");
    try {
      const doc = await createInvoicePdf(data);
      doc.save(invoicePdfFilename(data.invoiceNumber));
    } catch (cause) {
      console.error(cause);
      toast.error("The invoice PDF could not be created. Please try again.");
    } finally {
      setPdfAction(null);
    }
  };
  const shareInvoice = async () => {
    setPdfAction("share");
    try {
      const doc = await createInvoicePdf(data);
      const file = new File(
        [doc.output("blob")],
        invoicePdfFilename(data.invoiceNumber),
        { type: "application/pdf" }
      );
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `Affix invoice ${data.invoiceNumber}`,
          text: `Invoice ${data.invoiceNumber}`,
          files: [file],
        });
      } else if (navigator.share) {
        await navigator.share({
          title: `Affix invoice ${data.invoiceNumber}`,
          text: `View invoice ${data.invoiceNumber}`,
          url: window.location.href,
        });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        toast.success("Invoice link copied.");
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      console.error(cause);
      toast.error("The invoice could not be shared. Please try again.");
    } finally {
      setPdfAction(null);
    }
  };
  return (
    <div className="invoice-page min-h-screen bg-muted/30 py-8 px-4 print:bg-white print:p-0">
      <main className="invoice-sheet mx-auto max-w-3xl bg-white border rounded-2xl shadow-sm p-8 md:p-12 print:shadow-none print:border-0">
        <div className="flex justify-between gap-6 border-b pb-6">
          <div>
            <span className="invoice-screen-logo">
              <AffixLogoMark height={48} />
            </span>
            <img
              src="/affix-logo-email.png"
              alt="Affix"
              className="invoice-print-logo hidden h-12 w-auto"
            />
            <p className="text-sm text-muted-foreground mt-2">
              Affix · Stay · Ride · Wear
            </p>
          </div>
          <div className="text-right">
            <h1 className="text-3xl font-bold">INVOICE</h1>
            <p className="font-mono">{data.invoiceNumber}</p>
            <p className="text-sm text-muted-foreground">
              Issued {new Date(data.issuedAt).toLocaleDateString("en-KE")}
            </p>
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-8 py-7">
          <div>
            <p className="text-xs uppercase text-muted-foreground">Bill to</p>
            <p className="font-bold text-lg">{data.clientName}</p>
          </div>
          <div className="md:text-right">
            <span
              className={`inline-block rounded-full px-4 py-2 text-xs font-bold ${data.status === "paid" ? "bg-green-100 text-green-700" : data.status === "partial_payment" ? "bg-amber-100 text-amber-800" : "bg-gray-100"}`}
            >
              {status}
            </span>
          </div>
        </div>
        {isOrder ? (
          <div className="rounded-xl border overflow-hidden">
            <div className="bg-muted/50 p-4 font-bold">
              Royale Wear · Order #{data.orderId}
            </div>
            <div className="p-4 space-y-2 text-sm">
              {data.items?.map((i: any, idx: number) => (
                <div key={idx} className="flex justify-between">
                  <span>
                    {i.quantity} × {i.name}
                    {i.size ? ` (${i.size})` : ""}
                    {i.color ? ` · ${i.color}` : ""}
                  </span>
                  <span>{ksh(i.price * i.quantity)}</span>
                </div>
              ))}
              {data.shippingAddress && (
                <div className="flex justify-between pt-2 border-t">
                  <span>Shipping</span>
                  <span>
                    {data.shippingMethod} — {data.shippingAddress}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : isManual ? (
          <div className="rounded-xl border overflow-hidden">
            <div className="bg-muted/50 p-4 font-bold">Service booking #{data.manualBookingId}</div>
            <div className="divide-y text-sm">
              {data.items?.map((item: any, idx: number) => (
                <div key={idx} className="p-4 grid gap-1 sm:grid-cols-[1fr_auto] sm:gap-6">
                  <div><strong>{item.description}</strong>{item.startAt && <p className="text-muted-foreground">{new Date(item.startAt).toLocaleString("en-KE", { timeZone: item.timezone || "Africa/Nairobi" })}</p>}{item.notes && <p className="text-muted-foreground">{item.notes}</p>}</div>
                  <div className="sm:text-right">{item.quantity} × {ksh(item.unitPrice)}<br/><strong>{ksh(item.lineTotal)}</strong></div>
                </div>
              ))}
              {data.notes && <div className="p-4"><strong>Notes</strong><p className="whitespace-pre-wrap text-muted-foreground">{data.notes}</p></div>}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border overflow-hidden">
            <div className="bg-muted/50 p-4 font-bold">{data.listingTitle}</div>
            <div className="p-4 grid gap-2 text-sm">
              <div className="flex justify-between">
                <span>Booking</span>
                <span>
                  #{data.bookingId} · {data.type}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Dates</span>
                <span>
                  {String(data.startDate).slice(0, 10)} —{" "}
                  {String(data.endDate).slice(0, 10)}
                </span>
              </div>
              {data.listingLocation && (
                <div className="flex justify-between">
                  <span>Location</span>
                  <span>{data.listingLocation}</span>
                </div>
              )}
            </div>
          </div>
        )}
        <div className="ml-auto mt-8 max-w-sm space-y-3">
          <div className="flex justify-between">
            <span>Total</span>
            <strong>{ksh(data.totalAmount)}</strong>
          </div>
          <div className="flex justify-between text-green-700">
            <span>Paid</span>
            <strong>{ksh(data.amountPaid)}</strong>
          </div>
          <div className="border-t pt-3 flex justify-between text-xl">
            <span>Balance</span>
            <strong>{ksh(data.balance)}</strong>
          </div>
        </div>
        <div className="mt-10 flex flex-col sm:flex-row flex-wrap gap-3 justify-end print:hidden">
          <Button
            variant="outline"
            disabled={pdfAction !== null}
            onClick={downloadPdf}
          >
            <Download className="size-4" />
            {pdfAction === "download" ? "Preparing PDF…" : "Download PDF"}
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" />
            Print
          </Button>
          <Button
            variant="outline"
            disabled={pdfAction !== null}
            onClick={shareInvoice}
          >
            <Share2 className="size-4" />
            {pdfAction === "share" ? "Preparing…" : "Share"}
          </Button>
          {data.balance > 0 && (
            <>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <label htmlFor="partial-payment" className="sr-only">Partial payment amount</label>
              <input id="partial-payment" type="number" min="1" max={Math.max(1, data.balance - 1)} step="0.01" value={partialAmount} onChange={event => setPartialAmount(event.target.value)} placeholder="Partial amount" className="h-10 w-36 rounded-md border px-3" />
              <Button variant="outline" disabled={payBalance.isPending || !(Number(partialAmount) > 0 && Number(partialAmount) < data.balance)} onClick={() => payBalance.mutate({ token: params!.token!, mode: "partial", amount: Number(partialAmount) })}>Pay Partial</Button>
            </div>
            <Button
              className="w-full sm:w-auto min-h-12 border-2 border-[#E8460A] bg-[#E8460A] px-6 text-base font-extrabold text-white shadow-md shadow-orange-950/20 hover:border-[#cf3d08] hover:bg-[#cf3d08] hover:text-white focus-visible:ring-2 focus-visible:ring-[#E8460A] focus-visible:ring-offset-2"
              disabled={payBalance.isPending}
              onClick={() => payBalance.mutate({ token: params!.token!, mode: "full" })}
            >
              <CreditCard className="size-5" />
              {payBalance.isPending ? "Preparing payment…" : `Pay Full ${ksh(data.balance)}`}
            </Button>
            </>
          )}
        </div>
        <p className="mt-10 pt-5 border-t text-xs text-muted-foreground">
          This invoice was generated automatically by Affix. For assistance
          contact support@affixworld.com.
        </p>
      </main>
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 10mm; }
          html, body { background: white !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          .invoice-page { min-height: 0 !important; }
          .invoice-screen-logo { display: none !important; }
          .invoice-print-logo { display: block !important; }
          .invoice-sheet {
            width: 100% !important;
            max-width: none !important;
            padding: 8mm !important;
            border-radius: 0 !important;
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .invoice-sheet > * { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>
    </div>
  );
}
