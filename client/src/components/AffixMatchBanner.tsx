import React, { useState } from "react";
import { Sparkles, X, Home, Car, ChevronRight, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";

type RequestType = "stay" | "ride";

const EXPIRY_OPTIONS = [
  { value: 1, label: "1 hour" },
  { value: 6, label: "6 hours" },
  { value: 24, label: "24 hours" },
];

const AMENITIES = ["Pool", "WiFi", "Parking", "Pet-friendly", "Kitchen", "AC", "Gym", "Garden", "Beach access"];

interface Props {
  defaultType?: RequestType;
}

export default function AffixMatchBanner({ defaultType = "stay" }: Props) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [requestType, setRequestType] = useState<RequestType>(defaultType);
  const [expiryHours, setExpiryHours] = useState(24);

  const CONTACT_PATTERN = /(\b\d{7,}\b|@|https?:\/\/|www\.|\.com\b|\.ke\b|wa\.me|whatsapp)/i;

  const [stayForm, setStayForm] = useState({
    location: "", checkIn: "", checkOut: "", preferredCheckInTime: "", checkOutTime: "",
    numberOfGuests: "", numberOfBedrooms: "", budgetMin: "", budgetMax: "",
    preferredAmenities: [] as string[], notes: "",
  });

  const [rideForm, setRideForm] = useState({
    location: "", rideStartDate: "", rideEndDate: "", numberOfDays: "", pickupTime: "",
    vehicleType: "", withDriver: false, budgetMin: "", budgetMax: "", notes: "",
  });

  const utils = trpc.useUtils();
  const submitMutation = trpc.affixMatch.submitRequest.useMutation({
    onSuccess: (data) => {
      toast.success(
        data.hostsNotified > 0
          ? `Request posted! ${data.hostsNotified} matching host${data.hostsNotified > 1 ? "s" : ""} notified.`
          : "Request posted! Hosts will be notified as soon as matching listings are found."
      );
      utils.affixMatch.getMyRequests.invalidate();
      setOpen(false);
      setTimeout(() => setLocation("/match"), 400);
    },
    onError: (e) => toast.error(e.message ?? "Failed to submit. Please try again."),
  });

  const handleSubmit = () => {
    if (!user) {
      setOpen(false);
      window.location.href = getLoginUrl();
      return;
    }
    if (requestType === "stay") {
      if (!stayForm.location) { toast.error("Please enter a location"); return; }
      if (stayForm.notes && CONTACT_PATTERN.test(stayForm.notes)) {
        toast.error("Notes must not contain phone numbers, emails, or links. Contact details are shared only after booking."); return;
      }
      submitMutation.mutate({
        type: "stay",
        location: stayForm.location || undefined,
        checkIn: stayForm.checkIn || undefined,
        checkOut: stayForm.checkOut || undefined,
        preferredCheckInTime: stayForm.preferredCheckInTime || undefined,
        checkOutTime: stayForm.checkOutTime || undefined,
        numberOfGuests: stayForm.numberOfGuests ? parseInt(stayForm.numberOfGuests) : undefined,
        numberOfBedrooms: stayForm.numberOfBedrooms ? parseInt(stayForm.numberOfBedrooms) : undefined,
        budgetMin: stayForm.budgetMin ? parseFloat(stayForm.budgetMin) : undefined,
        budgetMax: stayForm.budgetMax ? parseFloat(stayForm.budgetMax) : undefined,
        preferredAmenities: stayForm.preferredAmenities.join(", ") || undefined,
        notes: stayForm.notes || undefined,
        expiryHours,
      });
    } else {
      if (!rideForm.location) { toast.error("Please enter a pickup location"); return; }
      if (rideForm.notes && CONTACT_PATTERN.test(rideForm.notes)) {
        toast.error("Notes must not contain phone numbers, emails, or links. Contact details are shared only after booking."); return;
      }
      submitMutation.mutate({
        type: "ride",
        location: rideForm.location || undefined,
        rideStartDate: rideForm.rideStartDate || undefined,
        rideEndDate: rideForm.rideEndDate || undefined,
        numberOfDays: rideForm.numberOfDays ? parseInt(rideForm.numberOfDays) : undefined,
        pickupTime: rideForm.pickupTime || undefined,
        vehicleType: rideForm.vehicleType || undefined,
        withDriver: rideForm.withDriver,
        budgetMin: rideForm.budgetMin ? parseFloat(rideForm.budgetMin) : undefined,
        budgetMax: rideForm.budgetMax ? parseFloat(rideForm.budgetMax) : undefined,
        notes: rideForm.notes || undefined,
        expiryHours,
      });
    }
  };

  const toggleAmenity = (a: string) =>
    setStayForm(f => ({
      ...f,
      preferredAmenities: f.preferredAmenities.includes(a)
        ? f.preferredAmenities.filter(x => x !== a)
        : [...f.preferredAmenities, a],
    }));

  return (
    <>
      {/* Banner */}
      <div
        className="w-full rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-5 my-8"
        style={{ background: "linear-gradient(135deg, #E8460A 0%, #c73d09 55%, #1a1a2e 100%)" }}
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <div>
            <p className="text-white/80 text-xs font-semibold uppercase tracking-wider mb-0.5">
              Affix Match
            </p>
            <h3 className="text-white font-bold text-lg leading-snug">
              Can't find the perfect stay or ride?
            </h3>
            <p className="text-white/80 text-sm mt-0.5">
              Post your request and receive personalized offers from verified hosts and drivers.
            </p>
          </div>
        </div>
        <Button
          onClick={() => setOpen(true)}
          className="flex-shrink-0 bg-white text-[#E8460A] hover:bg-white/90 font-bold px-6 py-2.5 shadow-lg text-sm"
        >
          <Sparkles className="w-4 h-4 mr-2" />
          Post a Request
          <ChevronRight className="w-4 h-4 ml-1" />
        </Button>
      </div>

      {/* Modal */}
      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <Card className="w-full max-w-xl p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-accent" /> Affix Match Request
                </h3>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Post what you need — matching hosts will bid for your booking.
                </p>
              </div>
              <button onClick={() => setOpen(false)} className="p-1 hover:bg-muted rounded">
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
                    requestType === t ? "border-accent bg-accent text-white" : "border-border text-muted-foreground hover:border-accent/50"
                  }`}
                >
                  {t === "stay" ? <Home className="w-4 h-4" /> : <Car className="w-4 h-4" />}
                  {t === "stay" ? "Stay Request" : "Ride Request"}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              {requestType === "stay" ? (
                <>
                  <div>
                    <Label>Location / Area *</Label>
                    <Input className="mt-1" placeholder="e.g. Nairobi, Karen, Westlands"
                      value={stayForm.location} onChange={e => setStayForm(f => ({ ...f, location: e.target.value }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Check-in Date</Label>
                      <Input className="mt-1" type="date" value={stayForm.checkIn}
                        onChange={e => setStayForm(f => ({ ...f, checkIn: e.target.value }))} />
                    </div>
                    <div>
                      <Label>Check-out Date</Label>
                      <Input className="mt-1" type="date" value={stayForm.checkOut}
                        onChange={e => setStayForm(f => ({ ...f, checkOut: e.target.value }))} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Check-in Time</Label>
                      <Input className="mt-1" type="time" value={stayForm.preferredCheckInTime}
                        onChange={e => setStayForm(f => ({ ...f, preferredCheckInTime: e.target.value }))} />
                    </div>
                    <div>
                      <Label>Check-out Time</Label>
                      <Input className="mt-1" type="time" value={stayForm.checkOutTime}
                        onChange={e => setStayForm(f => ({ ...f, checkOutTime: e.target.value }))} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Number of Guests</Label>
                      <Input className="mt-1" type="number" min="1" placeholder="2"
                        value={stayForm.numberOfGuests} onChange={e => setStayForm(f => ({ ...f, numberOfGuests: e.target.value }))} />
                    </div>
                    <div>
                      <Label>Bedrooms</Label>
                      <select
                        className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                        style={{ colorScheme: "light", WebkitAppearance: "menulist", appearance: "auto" } as React.CSSProperties}
                        value={stayForm.numberOfBedrooms}
                        onChange={e => setStayForm(f => ({ ...f, numberOfBedrooms: e.target.value }))}>
                        <option value="">Any</option>
                        <option value="0">Studio</option>
                        {[1,2,3,4,5,6,7,8,9,10].map(n => <option key={n} value={n}>{n} Bedroom{n > 1 ? "s" : ""}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Budget Min (KSh)</Label>
                      <Input className="mt-1" type="number" placeholder="5,000"
                        value={stayForm.budgetMin} onChange={e => setStayForm(f => ({ ...f, budgetMin: e.target.value }))} />
                    </div>
                    <div>
                      <Label>Budget Max (KSh)</Label>
                      <Input className="mt-1" type="number" placeholder="20,000"
                        value={stayForm.budgetMax} onChange={e => setStayForm(f => ({ ...f, budgetMax: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <Label className="mb-2 block">Preferred Amenities</Label>
                    <div className="flex flex-wrap gap-2">
                      {AMENITIES.map(a => (
                        <button key={a} type="button"
                          onClick={() => toggleAmenity(a)}
                          className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${stayForm.preferredAmenities.includes(a) ? "border-accent bg-accent text-white" : "border-border text-muted-foreground hover:border-accent/50"}`}
                        >{a}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <Label>Special Requirements / Notes</Label>
                    <textarea
                      className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px] resize-none focus:outline-none focus:ring-2 focus:ring-accent/30"
                      placeholder="e.g. Pet-friendly, needs a pool, ground floor access..."
                      value={stayForm.notes} onChange={e => setStayForm(f => ({ ...f, notes: e.target.value }))}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <Label>Pickup Location / Area *</Label>
                    <Input className="mt-1" placeholder="e.g. Nairobi CBD, Westlands"
                      value={rideForm.location} onChange={e => setRideForm(f => ({ ...f, location: e.target.value }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Start Date</Label>
                      <Input className="mt-1" type="date" value={rideForm.rideStartDate}
                        onChange={e => setRideForm(f => ({ ...f, rideStartDate: e.target.value }))} />
                    </div>
                    <div>
                      <Label>End Date</Label>
                      <Input className="mt-1" type="date" value={rideForm.rideEndDate}
                        onChange={e => setRideForm(f => ({ ...f, rideEndDate: e.target.value }))} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Pickup Time</Label>
                      <Input className="mt-1" type="time" value={rideForm.pickupTime}
                        onChange={e => setRideForm(f => ({ ...f, pickupTime: e.target.value }))} />
                    </div>
                    <div>
                      <Label>Number of Days</Label>
                      <Input className="mt-1" type="number" min="1" placeholder="3"
                        value={rideForm.numberOfDays} onChange={e => setRideForm(f => ({ ...f, numberOfDays: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <Label>Vehicle Type</Label>
                    <select
                      className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                      value={rideForm.vehicleType} onChange={e => setRideForm(f => ({ ...f, vehicleType: e.target.value }))}
                    >
                      <option value="">Any type</option>
                      <option value="Small Car">Small Car — Demio, Vitz, Note</option>
                      <option value="Sedan">Sedan — Premio, Allion, Axela</option>
                      <option value="Mini Van">Mini Van — Hiace, Noah, Voxy</option>
                      <option value="Luxury Van">Luxury Van — Alphard, Vellfire</option>
                      <option value="Mini SUV">Mini SUV — Harrier, CX5, X-Trail, Rav4</option>
                      <option value="SUV">SUV — Prado</option>
                      <option value="Luxury SUV">Luxury SUV — V8, Range Rover, GLE, G-Wagon</option>
                      <option value="4x4">4x4 — Ranger, Hilux, D-Max</option>
                      <option value="Bus">Bus — Rosa, Coaster</option>
                      <option value="Mini Bus">Mini Bus — Matatu (14-seater)</option>
                      <option value="Luxury">Luxury — E-Class, S-Class, 7 Series</option>
                      <option value="Tours and Safari">Tours and Safari — Land Cruiser, Defender</option>
                    </select>
                  </div>
                  <div>
                    <Label className="mb-2 block">Driver</Label>
                    <div className="flex gap-2">
                      {[false, true].map(val => (
                        <button key={String(val)} type="button"
                          onClick={() => setRideForm(f => ({ ...f, withDriver: val }))}
                          className={`flex-1 py-2 rounded-lg text-sm font-semibold border-2 transition-colors ${rideForm.withDriver === val ? "border-accent bg-accent text-white" : "border-border text-muted-foreground hover:border-accent/50"}`}
                        >{val ? "With Driver" : "Self-drive"}</button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Budget Min (KSh/day)</Label>
                      <Input className="mt-1" type="number" placeholder="3,000"
                        value={rideForm.budgetMin} onChange={e => setRideForm(f => ({ ...f, budgetMin: e.target.value }))} />
                    </div>
                    <div>
                      <Label>Budget Max (KSh/day)</Label>
                      <Input className="mt-1" type="number" placeholder="10,000"
                        value={rideForm.budgetMax} onChange={e => setRideForm(f => ({ ...f, budgetMax: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <Label>Notes / Special Requirements</Label>
                    <textarea
                      className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px] resize-none focus:outline-none focus:ring-2 focus:ring-accent/30"
                      placeholder="e.g. Need AC, child seat, airport pickup, etc."
                      value={rideForm.notes} onChange={e => setRideForm(f => ({ ...f, notes: e.target.value }))}
                    />
                  </div>
                </>
              )}

              {/* Expiry */}
              <div>
                <Label className="flex items-center gap-1.5 mb-2">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground" /> Request expires in
                </Label>
                <div className="flex gap-2">
                  {EXPIRY_OPTIONS.map(opt => (
                    <button key={opt.value} type="button"
                      onClick={() => setExpiryHours(opt.value)}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold border-2 transition-colors ${expiryHours === opt.value ? "border-accent bg-accent/10 text-accent" : "border-border text-muted-foreground hover:border-accent/40"}`}
                    >{opt.label}</button>
                  ))}
                </div>
              </div>

              <Button
                className="w-full bg-accent text-white hover:bg-accent/90 font-semibold"
                onClick={handleSubmit}
                disabled={submitMutation.isPending}
              >
                <Sparkles className="w-4 h-4 mr-2" />
                {submitMutation.isPending ? "Posting Request…" : "Post Request & Notify Hosts"}
              </Button>
              <p className="text-xs text-center text-muted-foreground">
                Only hosts with matching listings will be notified. You'll receive offers in your dashboard.
              </p>
              <div className="bg-green-50 border border-green-200 rounded-xl p-3 space-y-1">
                <p className="text-[11px] font-semibold text-green-800">Your booking is protected by Affix and payments are protected by escrow.</p>
                <p className="text-[11px] text-green-700">🔒 Never pay outside the Affix platform</p>
                <p className="text-[11px] text-green-700">🚫 Bookings made outside Affix are not protected</p>
                <p className="text-[11px] text-green-700">⚠️ Affix cannot guarantee stays booked externally</p>
                <p className="text-[11px] text-green-700">📵 Host contact details are only shared after payment is completed</p>
              </div>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
