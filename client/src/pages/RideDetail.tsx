import {
  earliestEndDate,
  durationDiscount,
  discountedTotal,
} from "@shared/bookingRules";
import { useState, useEffect } from "react";
import { useRoute, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Gauge,
  Users,
  ChevronLeft,
  ChevronRight,
  Star,
  Heart,
  Share2,
  Fuel,
  Cog,
  ShieldCheck,
  AlertTriangle,
  Flag,
} from "lucide-react";
import PremiumHeader from "@/components/PremiumHeader";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { ksh, discountPct, imgProxy } from "@/lib/currency";
import {
  PesapalCheckout,
  type PesapalFields,
} from "@/components/PesapalCheckout";
import { useSeo } from "@/lib/seo";
import { AffixLoader } from "@/components/AffixLogoMark";
import { isPosPickingActive, submitPosPickedListing } from "@/lib/posPicker";

const PICKUP_TIMES = [
  "Flexible",
  "00:00",
  "01:00",
  "02:00",
  "03:00",
  "04:00",
  "05:00",
  "06:00",
  "07:00",
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
  "19:00",
  "20:00",
  "21:00",
  "22:00",
  "23:00",
];

function SafetyBanner() {
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 mb-6">
      <ShieldCheck className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
      <div className="text-sm">
        <p className="font-semibold text-amber-900 mb-1">
          Your rental is protected by Affix
        </p>
        <ul className="text-amber-800 space-y-0.5 text-xs">
          <li>🔒 Never pay outside the Affix platform</li>
          <li>🚫 Rentals arranged outside Affix are not protected</li>
          <li>⚠️ Affix cannot guarantee vehicles rented externally</li>
          <li>📵 Host contact is only shared after payment is completed</li>
        </ul>
      </div>
    </div>
  );
}

function ReportModal({
  rideId,
  onClose,
}: {
  rideId: number;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const createReport = trpc.reports.create.useMutation({
    onSuccess: () => {
      toast.success("Report submitted. Thank you for keeping Affix safe.");
      onClose();
    },
    onError: e => toast.error(e.message),
  });
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <Card className="w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-4">
          <Flag className="w-5 h-5 text-red-500" />
          <h3 className="font-semibold text-lg">Report a Safety Issue</h3>
        </div>
        <div className="space-y-3">
          <div>
            <Label className="text-sm font-medium mb-1 block">
              What happened?
            </Label>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={reason}
              onChange={e => setReason(e.target.value)}
            >
              <option value="">Select a reason…</option>
              <option value="off_platform_payment">
                Host requested payment outside Affix
              </option>
              <option value="contact_sharing">
                Host shared contact details before payment
              </option>
              <option value="external_booking">
                Host requested external booking
              </option>
              <option value="suspicious_behaviour">Suspicious behaviour</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <Label className="text-sm font-medium mb-1 block">
              Additional details (optional)
            </Label>
            <Textarea
              placeholder="Describe what happened…"
              value={details}
              onChange={e => setDetails(e.target.value)}
              className="min-h-[80px]"
            />
          </div>
          <div className="flex gap-2 pt-2">
            <Button
              className="flex-1 bg-red-600 text-white hover:bg-red-700"
              disabled={!reason || createReport.isPending}
              onClick={() =>
                createReport.mutate({
                  targetType: "ride",
                  targetId: rideId,
                  reason,
                  details: details || undefined,
                })
              }
            >
              {createReport.isPending ? "Submitting…" : "Submit Report"}
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function RideDetail() {
  const [, params] = useRoute("/rides/:id");
  const [, setLocation] = useLocation();
  const rideId = params?.id ? parseInt(params.id) : null;
  const posPicking = isPosPickingActive();
  const handleAddListing = () => {
    if (!rideId) return;
    submitPosPickedListing({ type: "ride", listingId: rideId });
    toast.success("Listing added to the offline booking");
    setLocation("/admin");
  };

  const existingBookingId =
    typeof window !== "undefined"
      ? parseInt(
          new URLSearchParams(window.location.search).get("bookingId") ?? ""
        ) || null
      : null;

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [pickupDate, setPickupDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [preferredPickupTime, setPreferredPickupTime] = useState("Flexible");
  const [pickupLocation, setPickupLocation] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [withDriver, setWithDriver] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [bookingDraftReady, setBookingDraftReady] = useState(false);

  useEffect(() => {
    if (!rideId || existingBookingId || posPicking) return setBookingDraftReady(true);
    try {
      const saved = JSON.parse(localStorage.getItem(`affix-ride-booking-draft-${rideId}`) || "null");
      if (saved) {
        setPickupDate(saved.pickupDate ?? ""); setReturnDate(saved.returnDate ?? "");
        setPreferredPickupTime(saved.preferredPickupTime ?? "Flexible"); setPickupLocation(saved.pickupLocation ?? "");
        setSpecialRequests(saved.specialRequests ?? ""); setWithDriver(saved.withDriver ?? false);
        toast.info("Your unfinished rental request was restored.");
      }
    } catch { localStorage.removeItem(`affix-ride-booking-draft-${rideId}`); }
    setBookingDraftReady(true);
  }, [rideId, existingBookingId, posPicking]);

  useEffect(() => {
    if (!bookingDraftReady || !rideId || existingBookingId || posPicking) return;
    const timer = window.setTimeout(() => {
      const key = `affix-ride-booking-draft-${rideId}`;
      if (pickupDate || returnDate || pickupLocation || specialRequests) localStorage.setItem(key, JSON.stringify({ pickupDate, returnDate, preferredPickupTime, pickupLocation, specialRequests, withDriver }));
      else localStorage.removeItem(key);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [bookingDraftReady, rideId, existingBookingId, posPicking, pickupDate, returnDate, preferredPickupTime, pickupLocation, specialRequests, withDriver]);

  const { data: ride, isLoading } = trpc.rides.getById.useQuery(
    { id: rideId! },
    { enabled: !!rideId }
  );

  const ridePhotos = ride
    ? Array.isArray((ride as any).photos)
      ? ((ride as any).photos as string[])
      : []
    : [];
  useSeo({
    title: ride
      ? `${(ride as any).make} ${(ride as any).model} ${(ride as any).year ?? ""} — Car Hire Kenya`
      : "Car Hire Kenya",
    description: ride
      ? `Hire a ${(ride as any).year ?? ""} ${(ride as any).make} ${(ride as any).model} in Kenya. From ${ksh((ride as any).pricePerDay)} per day. ${(ride as any).seats ?? 5} seats.`
      : undefined,
    keywords: ride
      ? `${(ride as any).make} ${(ride as any).model} hire Kenya, ${(ride as any).make} rental Nairobi, car hire Kenya, self-drive ${(ride as any).make}`
      : undefined,
    image: ridePhotos[0] ? imgProxy(ridePhotos[0]) : undefined,
    path: `/rides/${rideId}`,
    schema: ride
      ? {
          "@context": "https://schema.org",
          "@type": "Product",
          name: `${(ride as any).make} ${(ride as any).model} ${(ride as any).year ?? ""}`.trim(),
          description: (ride as any).description ?? "",
          image: ridePhotos[0] ? imgProxy(ridePhotos[0]) : undefined,
          url: `https://affixworld.com/rides/${rideId}`,
          brand: { "@type": "Brand", name: (ride as any).make },
          offers: {
            "@type": "Offer",
            price: (ride as any).pricePerDay,
            priceCurrency: "KES",
            availability: "https://schema.org/InStock",
            seller: { "@type": "Organization", name: "Affix" },
          },
        }
      : null,
  });

  const { data: me } = trpc.auth.me.useQuery();

  const { data: existingBooking } = trpc.bookings.getById.useQuery(
    { id: existingBookingId! },
    { enabled: !!existingBookingId }
  );

  const [paymentFields, setPaymentFields] = useState<PesapalFields | null>(
    null
  );
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const initiatePayment = trpc.payments.initiateBookingPayment.useMutation({
    onSuccess: fields => {
      setPaymentFields(fields);
      setPaymentError(null);
    },
    onError: e => {
      const msg = e.message ?? "Could not initiate payment";
      setPaymentError(msg);
      toast.error(msg);
    },
  });

  const bookMutation = trpc.bookings.createRideRequest.useMutation({
    onSuccess: data => {
      if (rideId) localStorage.removeItem(`affix-ride-booking-draft-${rideId}`);
      toast.success(
        `Rental request sent! Booking #${data.bookingId} — you'll be notified when the host approves.`
      );
      setPickupDate("");
      setReturnDate("");
      setPickupLocation("");
      setSpecialRequests("");
      setPreferredPickupTime("Flexible");
    },
    onError: err => toast.error(err.message ?? "Failed to send rental request"),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <AffixLoader label="Loading ride details…" />
      </div>
    );
  }

  if (!ride) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-display font-semibold mb-2">
            Vehicle not found
          </h2>
          <p className="text-muted-foreground mb-6">
            The vehicle you're looking for doesn't exist.
          </p>
          <a href="/rides">
            <Button>Back to Rides</Button>
          </a>
        </div>
      </div>
    );
  }

  const photos = Array.isArray(ride.photos) ? (ride.photos as string[]) : [];
  const currentPhoto = photos[currentImageIndex] ?? "";
  const pricePerDay = parseFloat(String(ride.pricePerDay));
  const driverAvailable = !!(ride as any).withDriverAvailable;
  const driverPrice = (ride as any).withDriverPrice
    ? parseFloat(String((ride as any).withDriverPrice))
    : 0;
  const effectivePricePerDay =
    withDriver && driverAvailable ? pricePerDay + driverPrice : pricePerDay;

  const days =
    pickupDate && returnDate
      ? Math.max(
          0,
          Math.round(
            (new Date(returnDate).getTime() - new Date(pickupDate).getTime()) /
              86400000
          )
        )
      : 0;
  const basePrice = effectivePricePerDay * days;
  const minimumDays = ride.minimumBookingDays ?? 1;
  const discountPercent = durationDiscount(
    days,
    ride.weeklyDiscountPercent,
    ride.monthlyDiscountPercent
  );
  const totalPrice = discountedTotal(
    effectivePricePerDay,
    days,
    discountPercent
  );
  const today = new Date().toISOString().split("T")[0];

  const handleBook = () => {
    if (!me) {
      toast.error("Please sign in to book");
      return;
    }
    if (!pickupDate || !returnDate) {
      toast.error("Please select pickup and return dates");
      return;
    }
    if (days <= 0) {
      toast.error("Return date must be after pickup date");
      return;
    }
    if (days < minimumDays) {
      toast.error(`Minimum booking: ${minimumDays} days.`);
      return;
    }
    if (!pickupLocation.trim()) {
      toast.error("Please enter a pickup location");
      return;
    }
    const notes = [
      preferredPickupTime !== "Flexible"
        ? `Preferred pickup time: ${preferredPickupTime}`
        : "",
      withDriver ? "Option: With driver" : "Option: Self-drive",
      specialRequests,
    ]
      .filter(Boolean)
      .join("\n");
    bookMutation.mutate({
      rideId: rideId!,
      startDate: pickupDate,
      endDate: returnDate,
      pickupPoint: pickupLocation.trim(),
      withDriver,
      clientNotes: notes || undefined,
    });
  };

  if (paymentFields) return <PesapalCheckout fields={paymentFields} />;

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {showReport && rideId && (
        <ReportModal rideId={rideId} onClose={() => setShowReport(false)} />
      )}

      <PremiumHeader />

      {/* Breadcrumb / back strip */}
      <div className="border-b bg-background">
        <div className="container flex items-center justify-between h-12">
          <a
            href="/rides"
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Rides</span>
          </a>
          <div className="flex items-center gap-1">
            <button
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              title="Save"
            >
              <Heart className="w-4 h-4" />
            </button>
            <button
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              title="Share"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowReport(true)}
              className="p-2 hover:bg-red-50 text-muted-foreground hover:text-red-600 rounded-lg transition-colors"
              title="Report"
            >
              <Flag className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="container py-6 md:py-8">
        <div className="grid lg:grid-cols-3 gap-6 lg:gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 min-w-0">
            {/* Photo Gallery */}
            <div className="mb-8">
              <div className="relative bg-muted rounded-2xl overflow-hidden mb-3 aspect-[4/3]">
                {currentPhoto ? (
                  <img
                    src={imgProxy(currentPhoto)}
                    alt={`${ride.make} ${ride.model}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="text-6xl">🚗</span>
                  </div>
                )}
                {photos.length > 1 && (
                  <>
                    <button
                      onClick={() =>
                        setCurrentImageIndex(p =>
                          p === 0 ? photos.length - 1 : p - 1
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow transition-all"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() =>
                        setCurrentImageIndex(p => (p + 1) % photos.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow transition-all"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/50 text-white px-3 py-1 rounded-full text-sm font-medium">
                      {currentImageIndex + 1} / {photos.length}
                    </div>
                  </>
                )}
              </div>
              {photos.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {photos.map((photo, idx) => (
                    <button
                      key={idx}
                      onClick={() => setCurrentImageIndex(idx)}
                      className={`flex-shrink-0 rounded-lg overflow-hidden border-2 transition-colors ${idx === currentImageIndex ? "border-accent" : "border-border"}`}
                      style={{ width: 80, aspectRatio: "4/3" }}
                    >
                      <img
                        src={imgProxy(photo)}
                        alt={`${ride.make} ${ride.model} ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Details */}
            <div className="mb-8">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-6">
                <div className="min-w-0">
                  <h1 className="text-2xl md:text-4xl font-display font-bold mb-2 break-words">
                    {ride.make} {ride.model}
                  </h1>
                  <div className="flex flex-wrap items-center gap-3 text-muted-foreground text-sm">
                    <span>{ride.year}</span>
                    <div className="flex items-center gap-1">
                      <Star className="w-4 h-4 fill-yellow-400 text-yellow-400 flex-shrink-0" />
                      <span>4.9 (256 reviews)</span>
                    </div>
                  </div>
                </div>
                <div className="sm:text-right flex-shrink-0">
                  {(ride as any).compareAtPrice && (
                    <div className="flex items-center sm:justify-end gap-2 mb-1">
                      <span className="line-through text-muted-foreground text-sm">
                        {ksh((ride as any).compareAtPrice)}
                      </span>
                      <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">
                        {discountPct(
                          ride.pricePerDay,
                          (ride as any).compareAtPrice
                        )}
                        % OFF
                      </span>
                    </div>
                  )}
                  <div className="text-2xl md:text-3xl font-display font-bold">
                    {ksh(ride.pricePerDay)}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    per day (self-drive)
                  </div>
                  {driverAvailable && driverPrice > 0 && (
                    <div className="text-sm text-accent font-medium mt-1">
                      +{ksh(driverPrice)}/day with driver
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <Card className="p-4 text-center">
                  <Users className="w-6 h-6 mx-auto mb-2 text-accent" />
                  <div className="text-sm font-semibold">
                    {(ride as any).seats ?? 5}
                  </div>
                  <div className="text-xs text-muted-foreground">Seats</div>
                </Card>
                <Card className="p-4 text-center">
                  <Fuel className="w-6 h-6 mx-auto mb-2 text-accent" />
                  <div className="text-sm font-semibold">Petrol</div>
                  <div className="text-xs text-muted-foreground">Fuel</div>
                </Card>
                <Card className="p-4 text-center">
                  <Gauge className="w-6 h-6 mx-auto mb-2 text-accent" />
                  <div className="text-sm font-semibold">Auto</div>
                  <div className="text-xs text-muted-foreground">
                    Transmission
                  </div>
                </Card>
                <Card className="p-4 text-center">
                  <Cog className="w-6 h-6 mx-auto mb-2 text-accent" />
                  <div className="text-sm font-semibold">Full</div>
                  <div className="text-xs text-muted-foreground">Insurance</div>
                </Card>
              </div>

              <div className="mb-8">
                <h2 className="text-2xl font-display font-semibold mb-4">
                  About this vehicle
                </h2>
                <p className="text-muted-foreground leading-relaxed mb-6">
                  {ride.description}
                </p>
                <h3 className="text-xl font-display font-semibold mb-4">
                  Features & Amenities
                </h3>
                <div className="grid md:grid-cols-2 gap-3">
                  {Array.isArray(ride.features) &&
                    (ride.features as string[]).map((feature, idx) => (
                      <div key={idx} className="flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-accent" />
                        <span className="text-muted-foreground">{feature}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            <SafetyBanner />
            <button
              onClick={() => setShowReport(true)}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-red-600 transition-colors mb-8"
            >
              <AlertTriangle className="w-4 h-4" />
              Report this listing
            </button>
          </div>

          {/* Booking Sidebar */}
          <div className="lg:col-span-1 min-w-0">
            {posPicking ? (
              <Card className="card-premium p-4 md:p-6 lg:sticky lg:top-24">
                <h3 className="text-lg md:text-xl font-display font-semibold mb-1.5">
                  Add Listing
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Picking this listing for an offline booking recorded in the
                  admin POS.
                </p>
                <Button
                  onClick={handleAddListing}
                  className="w-full bg-accent hover:bg-accent/90 text-white"
                  size="lg"
                >
                  Add Listing
                </Button>
              </Card>
            ) : existingBooking ? (
              <Card className="card-premium p-4 md:p-6 lg:sticky lg:top-24">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-display font-semibold">
                    Your Booking
                  </h3>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                      existingBooking.status === "awaiting_payment"
                        ? "bg-blue-100 text-blue-700"
                        : existingBooking.status === "confirmed"
                          ? "bg-green-100 text-green-700"
                          : existingBooking.status === "pending_host_approval"
                            ? "bg-yellow-100 text-yellow-700"
                            : existingBooking.status === "checked_in"
                              ? "bg-purple-100 text-purple-700"
                              : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {(existingBooking.status ?? "").replace(/_/g, " ")}
                  </span>
                </div>
                <div className="space-y-2 text-sm mb-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-muted/40 rounded-lg p-3">
                      <p className="text-xs text-muted-foreground mb-0.5">
                        Pickup
                      </p>
                      <p className="font-semibold">
                        {new Date(
                          existingBooking.startDate!
                        ).toLocaleDateString("en-KE", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                    <div className="bg-muted/40 rounded-lg p-3">
                      <p className="text-xs text-muted-foreground mb-0.5">
                        Return
                      </p>
                      <p className="font-semibold">
                        {new Date(existingBooking.endDate!).toLocaleDateString(
                          "en-KE",
                          { day: "numeric", month: "short", year: "numeric" }
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="border-t pt-2 space-y-1">
                    <div className="flex justify-between font-bold text-base border-t pt-1">
                      <span>Total</span>
                      <span>
                        {ksh(parseFloat(String(existingBooking.totalPrice)))}
                      </span>
                    </div>
                  </div>
                </div>
                {existingBooking.status === "awaiting_payment" && (
                  <div className="space-y-2">
                    <button
                      onClick={() =>
                        initiatePayment.mutate({
                          bookingId: existingBooking.id,
                        })
                      }
                      disabled={initiatePayment.isPending}
                      className="block w-full text-center bg-accent text-white font-bold py-3.5 rounded-xl hover:bg-accent/90 transition-colors text-sm disabled:opacity-60 shadow-md"
                    >
                      {initiatePayment.isPending
                        ? "Loading payment…"
                        : "💳 Pay Now"}
                    </button>
                    {paymentError && (
                      <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700">
                        <p className="font-semibold mb-1">Payment failed:</p>
                        <p>{paymentError}</p>
                      </div>
                    )}
                  </div>
                )}
                {existingBooking.status === "pending_host_approval" && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 text-xs text-yellow-800">
                    <p className="font-semibold mb-0.5">
                      Waiting for host approval
                    </p>
                    <p>You'll receive an email once the host responds.</p>
                  </div>
                )}
                {existingBooking.status === "confirmed" && (
                  <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-xs text-green-800">
                    <p className="font-semibold mb-0.5">✓ Rental confirmed</p>
                    <p>
                      Payment is held securely in escrow until you confirm
                      pick-up.
                    </p>
                  </div>
                )}
                <a
                  href="/dashboard"
                  className="block mt-3 text-center text-xs text-accent hover:underline font-medium"
                >
                  View in My Dashboard →
                </a>
              </Card>
            ) : (
              <Card className="card-premium p-4 md:p-6 lg:sticky lg:top-24">
                <h3 className="text-lg md:text-xl font-display font-semibold mb-1.5">
                  Request to Rent
                </h3>
                <p className="text-sm text-muted-foreground mb-4 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                  Protected by Affix · Never pay outside this platform
                </p>

                <div className="space-y-3 mb-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <Label className="text-sm font-semibold mb-1 block">
                        Pickup Date
                      </Label>
                      <Input
                        type="date"
                        min={today}
                        value={pickupDate}
                        onChange={e => setPickupDate(e.target.value)}
                        className="w-full text-sm h-10"
                      />
                    </div>
                    <div>
                      <Label className="text-sm font-semibold mb-1 block">
                        Return Date
                      </Label>
                      <Input
                        type="date"
                        min={earliestEndDate(pickupDate || today, minimumDays)}
                        value={returnDate}
                        onChange={e => setReturnDate(e.target.value)}
                        className="w-full text-sm h-10"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm font-semibold mb-1 block">
                      Preferred Pickup Time
                    </Label>
                    <select
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm h-9"
                      value={preferredPickupTime}
                      onChange={e => setPreferredPickupTime(e.target.value)}
                    >
                      {PICKUP_TIMES.map(t => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-sm font-semibold mb-1 block">
                      Pickup Location
                    </Label>
                    <Input
                      type="text"
                      placeholder="Enter pickup location"
                      value={pickupLocation}
                      onChange={e => setPickupLocation(e.target.value)}
                      className="w-full text-sm h-10"
                    />
                  </div>

                  {driverAvailable && (
                    <div>
                      <Label className="text-sm font-semibold mb-1 block">
                        Driver Option
                      </Label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setWithDriver(false)}
                          className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${!withDriver ? "bg-accent text-white border-accent" : "border-border text-muted-foreground hover:border-accent"}`}
                        >
                          Self-Drive
                        </button>
                        <button
                          type="button"
                          onClick={() => setWithDriver(true)}
                          className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${withDriver ? "bg-accent text-white border-accent" : "border-border text-muted-foreground hover:border-accent"}`}
                        >
                          With Driver
                          {driverPrice > 0 && (
                            <span className="block text-xs opacity-80">
                              +{ksh(driverPrice)}/day
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <Label className="text-sm font-semibold mb-1 block">
                      Special Requests{" "}
                      <span className="font-normal text-muted-foreground">
                        (optional)
                      </span>
                    </Label>
                    <Textarea
                      placeholder="Any special requirements..."
                      value={specialRequests}
                      onChange={e => setSpecialRequests(e.target.value)}
                      className="w-full min-h-[72px] text-sm"
                    />
                  </div>
                </div>

                <p className="text-sm text-muted-foreground mb-2">
                  Minimum booking: {minimumDays} day
                  {minimumDays !== 1 ? "s" : ""}
                </p>
                {days > 0 && days < minimumDays && (
                  <p role="alert" className="text-sm text-amber-700 mb-2">
                    Choose at least {minimumDays} days.
                  </p>
                )}
                {discountPercent > 0 && (
                  <p className="text-sm text-green-700 mb-2">
                    {discountPercent}% {days >= 28 ? "monthly" : "weekly"}{" "}
                    discount applied
                  </p>
                )}
                {/* Price Breakdown */}
                <div className="border-t pt-3 mb-4 space-y-1.5 text-sm">
                  {days > 0 ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          {ksh(effectivePricePerDay)}/day × {days} day
                          {days !== 1 ? "s" : ""}
                        </span>
                        <span>{ksh(basePrice)}</span>
                      </div>
                      <div className="border-t pt-2 flex justify-between font-semibold">
                        <span>Total</span>
                        <span>{ksh(totalPrice)}</span>
                      </div>
                    </>
                  ) : (
                    <p className="text-muted-foreground text-sm text-center py-1">
                      Select dates to see your total price
                    </p>
                  )}
                </div>

                <Button
                  className="w-full bg-accent hover:bg-accent/90 text-white"
                  disabled={bookMutation.isPending || days < minimumDays}
                  onClick={handleBook}
                >
                  {bookMutation.isPending
                    ? "Sending request…"
                    : days > 0
                      ? `Request ${days} Day${days !== 1 ? "s" : ""} — ${ksh(totalPrice)}`
                      : "Select Dates to Rent"}
                </Button>

                <p className="text-xs text-center text-muted-foreground mt-3 leading-relaxed">
                  You won't be charged yet. The host must approve your request
                  within 24 hours. Payment and contact details are only
                  exchanged after approval.
                </p>

                <div className="mt-3 bg-green-50 border border-green-200 rounded-xl p-3 space-y-1">
                  <p className="text-xs font-semibold text-green-800">
                    Your booking is protected by Affix and payments are
                    protected by escrow.
                  </p>
                  <p className="text-xs text-green-700">
                    🔒 Never pay outside the Affix platform
                  </p>
                  <p className="text-xs text-green-700">
                    🚫 Bookings made outside Affix are not protected
                  </p>
                  <p className="text-xs text-green-700">
                    ⚠️ Affix cannot guarantee stays booked externally
                  </p>
                  <p className="text-xs text-green-700">
                    📵 Host contact details are only shared after payment is
                    completed
                  </p>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* Sticky mobile Pay Now bar — visible only on mobile when payment is pending */}
      {existingBooking?.status === "awaiting_payment" && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-background border-t border-border p-4 shadow-2xl">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div>
              <p className="text-sm font-semibold">Your Ride Booking</p>
              <p className="text-xs text-muted-foreground">
                Total: {ksh(parseFloat(String(existingBooking.totalPrice)))}
              </p>
            </div>
            <button
              onClick={() =>
                initiatePayment.mutate({ bookingId: existingBooking.id })
              }
              disabled={initiatePayment.isPending}
              className="bg-accent text-white font-bold px-6 py-3 rounded-xl hover:bg-accent/90 active:scale-95 transition-all disabled:opacity-60 text-sm"
            >
              {initiatePayment.isPending ? "Loading…" : "💳 Pay Now"}
            </button>
          </div>
          {paymentError && (
            <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">
              {paymentError}
            </p>
          )}
        </div>
      )}

      {/* Extra bottom padding on mobile so sticky bar doesn't overlap content */}
      {existingBooking?.status === "awaiting_payment" && (
        <div className="lg:hidden h-24" />
      )}
    </div>
  );
}
