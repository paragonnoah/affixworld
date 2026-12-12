import { useState } from "react";
import { MessageSquarePlus, X, Home, Car, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

type RequestType = "stay" | "ride";

interface SpecialRequestBannerProps {
  defaultType?: RequestType;
}

export default function SpecialRequestBanner({ defaultType = "stay" }: SpecialRequestBannerProps) {
  const [open, setOpen] = useState(false);
  const [requestType, setRequestType] = useState<RequestType>(defaultType);
  const [form, setForm] = useState({ location: "", dates: "", guests: "", details: "", budget: "", whatsapp: "" });

  const submitMutation = trpc.concierge.submit.useMutation({
    onSuccess: () => {
      toast.success("Request submitted! Our team will reach out via WhatsApp within 1 hour.");
      setOpen(false);
      setForm({ location: "", dates: "", guests: "", details: "", budget: "", whatsapp: "" });
    },
    onError: () => toast.error("Failed to submit request. Please try again."),
  });

  const handleSubmit = () => {
    if (!form.location || !form.details) {
      toast.error("Please fill in location and requirements");
      return;
    }
    if (!form.whatsapp) {
      toast.error("Please enter your WhatsApp number so we can reach you");
      return;
    }
    submitMutation.mutate({ type: requestType, ...form });
  };

  return (
    <>
      {/* Banner */}
      <div
        className="w-full rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-5 my-8"
        style={{
          background: "linear-gradient(135deg, #E8460A 0%, #c73d09 55%, #1a1a2e 100%)",
        }}
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
            <MessageSquarePlus className="w-6 h-6 text-white" />
          </div>
          <div>
            <p className="text-white/80 text-xs font-semibold uppercase tracking-wider mb-0.5">
              Personalised Concierge
            </p>
            <h3 className="text-white font-bold text-lg leading-snug">
              Couldn't find a suitable listing?
            </h3>
            <p className="text-white/80 text-sm mt-0.5">
              We can still find one for you — via WhatsApp within 1 hour!
            </p>
          </div>
        </div>
        <Button
          onClick={() => setOpen(true)}
          className="flex-shrink-0 bg-white text-[#E8460A] hover:bg-white/90 font-bold px-6 py-2.5 shadow-lg text-sm"
        >
          <MessageSquarePlus className="w-4 h-4 mr-2" />
          Make a Special Request
        </Button>
      </div>

      {/* Modal */}
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-xl font-bold">Special Request</h3>
                <p className="text-sm text-muted-foreground">
                  Tell us what you need — our team will find it for you.
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-1 hover:bg-muted rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Type toggle */}
            <div className="flex gap-2 mb-5">
              {(["stay", "ride"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setRequestType(t)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold border-2 transition-colors ${
                    requestType === t
                      ? "border-accent bg-accent text-white"
                      : "border-border text-muted-foreground hover:border-accent/50"
                  }`}
                >
                  {t === "stay" ? <Home className="w-4 h-4" /> : <Car className="w-4 h-4" />}
                  {t === "stay" ? "Special Stay" : "Special Ride"}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              <div>
                <Label>Location / Destination *</Label>
                <Input
                  className="mt-1"
                  placeholder={requestType === "stay" ? "e.g. Nairobi, Karen" : "e.g. Nairobi CBD → JKIA"}
                  value={form.location}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Dates</Label>
                  <Input
                    className="mt-1"
                    placeholder="e.g. 25–28 May"
                    value={form.dates}
                    onChange={(e) => setForm((f) => ({ ...f, dates: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>{requestType === "stay" ? "Guests" : "Passengers"}</Label>
                  <Input
                    className="mt-1"
                    type="number"
                    placeholder="2"
                    value={form.guests}
                    onChange={(e) => setForm((f) => ({ ...f, guests: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <Label>Budget (KSh)</Label>
                <Input
                  className="mt-1"
                  placeholder="e.g. 15,000"
                  value={form.budget}
                  onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))}
                />
              </div>
              <div>
                <Label className="flex items-center gap-1.5">
                  <span className="inline-flex w-4 h-4 items-center justify-center rounded-full bg-[#25D366]">
                    <Phone className="w-2.5 h-2.5 text-white" />
                  </span>
                  WhatsApp Number *
                </Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium select-none">+</span>
                  <Input
                    className="pl-6"
                    placeholder="Country code required, e.g. +254 712 345 678"
                    type="tel"
                    value={form.whatsapp}
                    onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.value }))}
                  />
                </div>
                <p className="text-xs text-muted-foreground mt-1">Include country code, e.g. 254712345678 for Kenya</p>
              </div>
              <div>
                <Label>Special Requirements *</Label>
                <textarea
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[90px] resize-none focus:outline-none focus:ring-2 focus:ring-accent/30"
                  placeholder={
                    requestType === "stay"
                      ? "e.g. Need a pet-friendly villa near the CBD with a pool, for 6 people…"
                      : "e.g. Need a 7-seater with a driver for 3 days, must have AC and child seat…"
                  }
                  value={form.details}
                  onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))}
                />
              </div>
              <Button
                className="w-full bg-accent text-white hover:bg-accent/90 font-semibold"
                onClick={handleSubmit}
                disabled={submitMutation.isPending}
              >
                <MessageSquarePlus className="w-4 h-4 mr-2" />
                {submitMutation.isPending ? "Submitting…" : "Submit Request"}
              </Button>
              <p className="text-xs text-center text-muted-foreground">
                Our concierge team will reach out via <span className="font-semibold text-[#25D366]">WhatsApp</span> within 1 hour.
              </p>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
