import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import PremiumHeader from "@/components/PremiumHeader";
import {
  Sparkles, Home, Car, Clock, CheckCircle, ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
  Star, ShieldCheck, Zap, X, MessageSquare, BadgeCheck, CreditCard,
  MapPin, Users, BedDouble, Eye, EyeOff, AlertCircle,
} from "lucide-react";
import { ksh, imgProxy } from "@/lib/currency";
import { PesapalCheckout, type PesapalFields } from "@/components/PesapalCheckout";
import AffixMatchBanner from "@/components/AffixMatchBanner";

const REQUEST_STATUS_LABEL: Record<string, { label: string; color: string }> = {
  open: { label: "Open", color: "bg-green-100 text-green-700" },
  receiving_offers: { label: "Receiving Offers", color: "bg-blue-100 text-blue-700" },
  offer_accepted: { label: "Offer Accepted", color: "bg-purple-100 text-purple-700" },
  closed: { label: "Closed", color: "bg-gray-100 text-gray-500" },
  expired: { label: "Expired", color: "bg-orange-100 text-orange-600" },
};

const BOOKING_STATUS_LABEL: Record<string, { label: string; color: string }> = {
  awaiting_payment: { label: "Awaiting Payment", color: "bg-yellow-100 text-yellow-700" },
  confirmed: { label: "Confirmed", color: "bg-green-100 text-green-700" },
  pending_host_approval: { label: "Pending Host", color: "bg-blue-100 text-blue-700" },
  checked_in: { label: "Checked In", color: "bg-emerald-100 text-emerald-700" },
  completed: { label: "Completed", color: "bg-gray-100 text-gray-600" },
  cancelled: { label: "Cancelled", color: "bg-red-100 text-red-600" },
  host_declined: { label: "Host Declined", color: "bg-red-100 text-red-600" },
};

function RequestStatusBadge({ status }: { status: string }) {
  const s = REQUEST_STATUS_LABEL[status] ?? { label: status, color: "bg-gray-100 text-gray-500" };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.color}`}>{s.label}</span>;
}

function BookingStatusBadge({ status }: { status: string }) {
  const s = BOOKING_STATUS_LABEL[status] ?? { label: status, color: "bg-gray-100 text-gray-500" };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.color}`}>{s.label}</span>;
}

function OfferExpiry({ expiresAt }: { expiresAt: string | null }) {
  if (!expiresAt) return null;
  const exp = new Date(expiresAt);
  const now = new Date();
  const diffMs = exp.getTime() - now.getTime();
  if (diffMs <= 0) return <span className="text-xs text-red-500 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Offer expired</span>;
  const diffHrs = Math.floor(diffMs / 3600000);
  const diffMins = Math.floor((diffMs % 3600000) / 60000);
  const label = diffHrs > 0 ? `${diffHrs}h ${diffMins}m` : `${diffMins}m`;
  const urgent = diffMs < 3600000; // under 1 hour
  return (
    <span className={`text-xs flex items-center gap-1 ${urgent ? "text-orange-600 font-semibold" : "text-muted-foreground"}`}>
      <Clock className="w-3 h-3" /> Offer expires in {label}
    </span>
  );
}

function ListingPreview({ listing, type, bookingId }: { listing: any; type: "stay" | "ride"; bookingId?: number | null }) {
  const [expanded, setExpanded] = useState(false);
  const [photoIdx, setPhotoIdx] = useState(0);
  const photos: string[] = listing.photos ?? [];
  const amenities: string[] = listing.amenities ?? [];

  const prevPhoto = () => setPhotoIdx(i => (i - 1 + photos.length) % photos.length);
  const nextPhoto = () => setPhotoIdx(i => (i + 1) % photos.length);

  return (
    <div className="mt-2 rounded-xl border border-border overflow-hidden bg-muted/20">
      {/* Main preview row */}
      <div className="flex items-start gap-3 p-3">
        <div className="w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-muted">
          {photos[0]
            ? <img src={imgProxy(photos[0])} alt={listing.title} className="w-full h-full object-cover" />
            : <div className="w-full h-full flex items-center justify-center">
                {type === "stay" ? <Home className="w-5 h-5 text-muted-foreground" /> : <Car className="w-5 h-5 text-muted-foreground" />}
              </div>}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">{listing.title}</p>
          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
            <MapPin className="w-3 h-3 flex-shrink-0" /> {listing.location}
          </p>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {type === "stay" && listing.bedrooms != null && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <BedDouble className="w-3 h-3" /> {listing.bedrooms === 0 ? "Studio" : `${listing.bedrooms} bed`}
              </span>
            )}
            {type === "stay" && listing.maxGuests && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Users className="w-3 h-3" /> {listing.maxGuests} guests
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => setExpanded(v => !v)}
          className="text-xs text-accent hover:underline flex items-center gap-1 flex-shrink-0 mt-0.5"
        >
          {expanded ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          {expanded ? "Less" : "More"}
        </button>
      </div>

      {/* Expanded photo gallery + amenities */}
      {expanded && (
        <div className="border-t space-y-2">
          {photos.length > 0 && (
            <div className="relative w-full aspect-[16/9] bg-muted">
              <img
                src={imgProxy(photos[photoIdx])}
                alt=""
                className="w-full h-full object-cover"
              />
              {photos.length > 1 && (
                <>
                  <button
                    onClick={prevPhoto}
                    className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white rounded-full w-7 h-7 flex items-center justify-center transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={nextPhoto}
                    className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white rounded-full w-7 h-7 flex items-center justify-center transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded-full">
                    {photoIdx + 1} / {photos.length}
                  </span>
                </>
              )}
            </div>
          )}
          <div className="px-3 pb-3 space-y-2">
            {amenities.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {amenities.slice(0, 8).map((a: string) => (
                  <span key={a} className="text-xs bg-muted rounded-full px-2 py-0.5">{a}</span>
                ))}
              </div>
            )}
            {listing.description && (
              <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">{listing.description}</p>
            )}
            <a
              href={`/${type === "stay" ? "stays" : "rides"}/${listing.id}${bookingId ? `?bookingId=${bookingId}` : ""}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline pt-1"
            >
              View full listing <ChevronRight className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

function OfferCard({
  offer, onAccept, onReject, onPay, accepting, paying, requestClosed,
}: {
  offer: any;
  onAccept: () => void;
  onReject: () => void;
  onPay: () => void;
  accepting: boolean;
  paying: boolean;
  requestClosed: boolean;
}) {
  const isVerified = offer.verificationStatus === "verified";
  const isAccepted = offer.status === "accepted";

  return (
    <div className={`border rounded-xl p-4 transition-all ${
      isAccepted ? "border-green-400 bg-green-50/30"
      : offer.status === "rejected" ? "border-gray-200 opacity-50"
      : "border-border hover:border-accent/40"
    }`}>
      <div className="flex items-start gap-3">
        {/* Host avatar */}
        <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
          {offer.hostPhoto
            ? <img src={offer.hostPhoto} alt={offer.hostName} className="w-full h-full object-cover" />
            : <span className="text-sm font-bold text-accent">{(offer.hostName ?? "H")[0]}</span>}
        </div>

        <div className="flex-1 min-w-0">
          {/* Host name + badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm">{offer.hostName ?? "Host"}</span>
            {isVerified && (
              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 text-xs font-medium">
                <BadgeCheck className="w-3 h-3" /> Verified
              </span>
            )}
            {isAccepted && <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-medium"><CheckCircle className="w-3 h-3" /> Accepted</span>}
            {offer.status === "rejected" && <span className="px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500 text-xs">Declined</span>}
          </div>

          {/* Booking status for accepted offers */}
          {isAccepted && offer.bookingStatus && (
            <div className="mt-1.5 flex items-center gap-2 flex-wrap">
              <BookingStatusBadge status={offer.bookingStatus} />
              {offer.bookingId && <span className="text-xs text-muted-foreground">Booking #{offer.bookingId}</span>}
            </div>
          )}

          {/* Listing preview */}
          {offer.listing && <ListingPreview listing={offer.listing} type={offer.listingType} bookingId={offer.bookingId} />}

          {/* Price row */}
          <div className="mt-2 flex items-center gap-3 flex-wrap">
            <span className="text-xl font-bold text-accent">{offer.offeredPrice == null ? "Unavailable" : ksh(parseFloat(String(offer.offeredPrice)))}</span>
            {offer.estimatedResponseTime && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Zap className="w-3 h-3" /> {offer.estimatedResponseTime}
              </span>
            )}
          </div>

          {offer.unavailableReason && <p role="alert" className="text-sm text-destructive">{offer.unavailableReason}</p>}
          {/* Offer expiry (only for pending) */}
          {offer.status === "pending" && offer.offerExpiresAt && (
            <div className="mt-1">
              <OfferExpiry expiresAt={offer.offerExpiresAt} />
            </div>
          )}

          {/* Message */}
          {offer.message && (
            <div className="mt-2 p-2.5 bg-muted/50 rounded-lg text-xs text-muted-foreground flex items-start gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <span>{offer.message}</span>
            </div>
          )}

          {/* Extras */}
          {offer.extras && (
            <div className="mt-1.5 text-xs text-muted-foreground flex items-start gap-1.5">
              <Star className="w-3 h-3 flex-shrink-0 mt-0.5 text-yellow-500" />
              <span><span className="font-medium text-foreground">Extras:</span> {offer.extras}</span>
            </div>
          )}

          {/* Pay Now CTA for accepted + awaiting payment */}
          {isAccepted && offer.bookingStatus === "awaiting_payment" && (
            <Button
              size="sm"
              className="mt-3 w-full bg-accent text-white gap-2"
              onClick={onPay}
              disabled={paying}
            >
              <CreditCard className="w-3.5 h-3.5" />
              {paying ? "Loading payment…" : "Complete Payment"}
            </Button>
          )}
        </div>

        {/* Accept / Decline actions (pending only) */}
        {offer.status === "pending" && !requestClosed && (
          <div className="flex flex-col gap-2 flex-shrink-0">
            <Button size="sm" className="bg-accent text-white text-xs px-3 h-8" onClick={onAccept} disabled={accepting || !!offer.unavailableReason}>
              {accepting ? "…" : "Accept"}
            </Button>
            <Button size="sm" variant="outline" className="text-xs px-3 h-8" onClick={onReject}>
              Decline
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function RequestCard({ request }: { request: any }) {
  const [expanded, setExpanded] = useState(false);
  const [paymentFields, setPaymentFields] = useState<PesapalFields | null>(null);

  const { data: offers = [], refetch: refetchOffers } = trpc.affixMatch.getRequestOffers.useQuery(
    { requestId: request.id },
    { enabled: expanded }
  );

  const acceptOffer = trpc.affixMatch.acceptOffer.useMutation({
    onSuccess: (data) => {
      toast.success("Offer accepted! Proceeding to payment…");
      refetchOffers();
      initiatePayment.mutate({ bookingId: data.bookingId });
    },
    onError: (e) => toast.error(e.message),
  });

  const rejectOffer = trpc.affixMatch.rejectOffer.useMutation({
    onSuccess: () => { toast.success("Offer declined"); refetchOffers(); },
    onError: (e) => toast.error(e.message),
  });

  const closeRequest = trpc.affixMatch.closeRequest.useMutation({
    onSuccess: () => toast.success("Request closed"),
    onError: (e) => toast.error(e.message),
  });

  const initiatePayment = trpc.payments.initiateBookingPayment.useMutation({
    onSuccess: (fields) => setPaymentFields(fields),
    onError: (e) => toast.error(e.message ?? "Could not initiate payment"),
  });

  if (paymentFields) return <PesapalCheckout fields={paymentFields} />;

  const isClosed = ["offer_accepted", "closed", "expired"].includes(request.status);

  return (
    <Card className="card-premium overflow-hidden">
      {/* Header */}
      <div
        className="p-4 cursor-pointer hover:bg-muted/30 transition-colors"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
              {request.type === "stay" ? <Home className="w-4 h-4 text-accent" /> : <Car className="w-4 h-4 text-accent" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-sm truncate">{request.location || (request.type === "stay" ? "Stay Request" : "Ride Request")}</span>
                <RequestStatusBadge status={request.status} />
              </div>
              <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
                {request.checkIn && <span>{new Date(request.checkIn).toLocaleDateString("en-KE", { day: "numeric", month: "short" })}</span>}
                {request.checkOut && <span>→ {new Date(request.checkOut).toLocaleDateString("en-KE", { day: "numeric", month: "short" })}</span>}
                {request.budgetMax && <span>· Budget: {ksh(parseFloat(String(request.budgetMax)))}</span>}
                {request.numberOfGuests && <span>· {request.numberOfGuests} guest{request.numberOfGuests > 1 ? "s" : ""}</span>}
                {request.numberOfDays && <span>· {request.numberOfDays} day{request.numberOfDays > 1 ? "s" : ""}</span>}
                {request.vehicleType && <span>· {request.vehicleType}</span>}
              </div>
              {/* Matched listings count */}
              {request.matchedCount > 0 && (
                <p className="text-xs text-accent font-medium mt-0.5">
                  {request.matchedCount} matching listing{request.matchedCount !== 1 ? "s" : ""} found
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {request.offerCount > 0 && (
              <span className="bg-accent text-white text-xs font-bold px-2 py-0.5 rounded-full">
                {request.offerCount} offer{request.offerCount !== 1 ? "s" : ""}
              </span>
            )}
            {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </div>
        </div>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="border-t px-4 pb-4 pt-3 space-y-3">
          {request.notes && (
            <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg p-2.5">{request.notes}</p>
          )}

          {request.expiresAt && !isClosed && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="w-3.5 h-3.5" />
              Request expires {new Date(request.expiresAt).toLocaleString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </div>
          )}

          {offers.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground text-sm">
              {isClosed ? "This request is closed." : "No offers yet. Hosts have been notified and will respond soon."}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{offers.length} Offer{offers.length !== 1 ? "s" : ""} Received</p>
              {(offers as any[]).map((offer: any) => (
                <OfferCard
                  key={offer.id}
                  offer={offer}
                  requestClosed={isClosed}
                  accepting={acceptOffer.isPending}
                  paying={initiatePayment.isPending}
                  onAccept={() => acceptOffer.mutate({ offerId: offer.id })}
                  onReject={() => rejectOffer.mutate({ offerId: offer.id })}
                  onPay={() => offer.bookingId && initiatePayment.mutate({ bookingId: offer.bookingId })}
                />
              ))}
            </div>
          )}

          {!isClosed && (
            <Button
              size="sm" variant="outline"
              className="text-xs text-muted-foreground border-dashed"
              onClick={() => closeRequest.mutate({ requestId: request.id })}
              disabled={closeRequest.isPending}
            >
              <X className="w-3.5 h-3.5 mr-1" /> Close Request
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

export default function AffixMatchPage() {
  const { data: requests = [], isLoading } = trpc.affixMatch.getMyRequests.useQuery(undefined, { staleTime: 0, refetchOnMount: "always" });

  const openRequests = (requests as any[]).filter((r: any) => ["open", "receiving_offers"].includes(r.status));
  const closedRequests = (requests as any[]).filter((r: any) => !["open", "receiving_offers"].includes(r.status));

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader />

      <div className="container py-8 max-w-2xl mx-auto">
        {/* Hero */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-accent/10 rounded-xl flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-accent" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Affix Match</h1>
              <p className="text-sm text-muted-foreground">Your personalized bidding requests</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              { icon: <Sparkles className="w-4 h-4 text-accent" />, label: "Post Request", desc: "Tell us what you need" },
              { icon: <ShieldCheck className="w-4 h-4 text-accent" />, label: "Hosts Bid", desc: "Verified hosts submit offers" },
              { icon: <CheckCircle className="w-4 h-4 text-accent" />, label: "You Choose", desc: "Accept the best offer" },
            ].map(s => (
              <div key={s.label} className="text-center p-3 rounded-xl bg-muted/30 border border-border">
                <div className="flex justify-center mb-1">{s.icon}</div>
                <p className="text-xs font-semibold">{s.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <AffixMatchBanner />

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map(i => <div key={i} className="h-20 bg-muted/40 rounded-xl animate-pulse" />)}
          </div>
        ) : requests.length === 0 ? (
          <div className="text-center py-12">
            <Sparkles className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
            <h3 className="font-semibold mb-1">No requests yet</h3>
            <p className="text-sm text-muted-foreground">Post your first request above and let hosts come to you.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {openRequests.length > 0 && (
              <>
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Active Requests</h2>
                {openRequests.map((r: any) => <RequestCard key={r.id} request={r} />)}
              </>
            )}
            {closedRequests.length > 0 && (
              <>
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mt-4">Past Requests</h2>
                {closedRequests.map((r: any) => <RequestCard key={r.id} request={r} />)}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
