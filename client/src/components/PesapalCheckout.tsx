import { useEffect, useState } from "react";
import { Lock, ShieldCheck, ArrowRight, ExternalLink } from "lucide-react";

export type PesapalFields = { checkoutUrl: string; orderRef: string };

export function PesapalCheckout({ fields }: { fields: PesapalFields }) {
  const [opened, setOpened] = useState(false);
  const openPayment = () => {
    window.open(fields.checkoutUrl, "_blank", "noopener");
    setOpened(true);
  };

  useEffect(() => { openPayment(); }, []);

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-6 px-4">
      <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-2">
        <ShieldCheck className="w-10 h-10 text-accent" />
      </div>
      {!opened ? (
        <>
          <h2 className="text-2xl font-bold text-foreground text-center">Ready to Pay</h2>
          <p className="text-muted-foreground text-sm text-center max-w-sm">Open PesaPal's secure payment page to complete your payment.</p>
          <button type="button" onClick={openPayment} className="flex items-center gap-3 bg-accent text-white font-bold text-lg px-8 py-4 rounded-2xl shadow-lg hover:bg-accent/90 active:scale-95 transition-all">
            <ExternalLink className="w-5 h-5" /> Continue to Payment
          </button>
        </>
      ) : (
        <>
          <h2 className="text-2xl font-bold text-foreground text-center">Payment page opened</h2>
          <p className="text-muted-foreground text-sm text-center max-w-sm">Complete your payment in the new tab. PesaPal will return you here for secure verification.</p>
          <div className="flex flex-col gap-3 w-full max-w-xs">
            <a href="/dashboard" className="flex items-center justify-center gap-2 bg-accent text-white font-semibold py-3 px-6 rounded-xl hover:bg-accent/90 transition-colors">Go to My Dashboard</a>
            <button type="button" onClick={openPayment} className="flex items-center justify-center gap-2 border border-border text-muted-foreground font-medium py-3 px-6 rounded-xl hover:bg-muted transition-colors text-sm">
              <ArrowRight className="w-4 h-4" /> Re-open payment tab
            </button>
          </div>
        </>
      )}
      <div className="flex items-center gap-2 text-xs text-muted-foreground border border-border rounded-full px-4 py-2">
        <Lock className="w-3 h-3" /> Secure checkout · Powered by PesaPal
      </div>
      <p className="text-xs text-muted-foreground">Available payment methods are shown securely by PesaPal.</p>
    </div>
  );
}
