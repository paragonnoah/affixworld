import { useEffect, useState } from "react";
import { useSearch, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckCircle, XCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import PremiumHeader from "@/components/PremiumHeader";
import { AffixLoader } from "@/components/AffixLogoMark";

export default function PaymentReturn() {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const [result, setResult] = useState<"loading" | "success" | "failed">(
    "loading"
  );
  const [detail, setDetail] = useState<{
    type?: string;
    id?: number;
    amount?: string;
  }>({});
  const [merchantReference, setMerchantReference] = useState<string>("");

  const verifyMutation = trpc.payments.verifyReturn.useMutation({
    onSuccess: data => {
      if (data.success) {
        setResult("success");
        setDetail({ type: data.type, id: data.id });
      } else {
        setResult("failed");
      }
    },
    onError: () => setResult("failed"),
  });

  useEffect(() => {
    const params = new URLSearchParams(search);
    const reference = params.get("OrderMerchantReference") ?? "";
    setMerchantReference(reference);
    verifyMutation.mutate({
      trackingId: params.get("OrderTrackingId") ?? "",
      merchantReference: reference,
    });
  }, []);

  function getRetryPath() {
    if (merchantReference.startsWith("ORD-")) {
      const orderId = merchantReference.split("-")[1];
      return `/checkout?orderId=${orderId}`;
    }
    return "/dashboard";
  }

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader />
      <div className="container py-16 flex items-center justify-center min-h-[80vh]">
        <Card className="card-premium p-10 max-w-md w-full text-center">
          {result === "loading" && (
            <>
              <AffixLoader label="Verifying payment…" height={72} />
              <h2 className="text-xl font-semibold">Verifying payment…</h2>
              <p className="text-muted-foreground mt-2 text-sm">
                Please wait while we confirm your transaction.
              </p>
            </>
          )}

          {result === "success" && (
            <>
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <CheckCircle className="w-10 h-10 text-green-600" />
              </div>
              <h1 className="text-3xl font-bold mb-3">Payment Successful!</h1>
              <p className="text-muted-foreground mb-6">
                {detail.type === "booking"
                  ? "Your booking has been confirmed. Check your dashboard for details."
                  : detail.type === "manual_booking"
                    ? "Your service payment has been recorded and the invoice has been updated."
                  : "Your order has been placed and is now being processed."}
              </p>
              <div className="space-y-3">
                <Button
                  className="w-full bg-accent text-white"
                  onClick={() => setLocation("/dashboard")}
                >
                  Go to Dashboard
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setLocation("/")}
                >
                  Back to Home
                </Button>
              </div>
            </>
          )}

          {result === "failed" && (
            <>
              <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <XCircle className="w-10 h-10 text-red-600" />
              </div>
              <h1 className="text-3xl font-bold mb-3">Payment Not Completed</h1>
              <p className="text-muted-foreground mb-6">
                Your payment was not successful or was cancelled. No charges
                have been made.
              </p>
              <div className="space-y-3">
                <Button
                  className="w-full bg-accent text-white"
                  onClick={() => setLocation("/dashboard")}
                >
                  Go to Dashboard
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setLocation(getRetryPath())}
                >
                  Try Again
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
