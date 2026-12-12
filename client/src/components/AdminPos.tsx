import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader } from "@/components/ImageUploader";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { SHIPPING_ZONES, resolveShippingCost } from "@/lib/shipping";
import {
  startPosPicking,
  consumePosPickingResult,
  type PosPickedItem,
  type PosPickedListing,
} from "@/lib/posPicker";
import { toast } from "sonner";
import { Check } from "lucide-react";
import ManualBookingForm from "@/components/ManualBookingForm";

type Props = {
  users: any[];
  stays: any[];
  rides: any[];
  onCreated: () => void;
};
type PersonDraft = {
  existingUserId: string;
  name: string;
  email: string;
  phone: string;
};
const emptyPerson: PersonDraft = {
  existingUserId: "",
  name: "",
  email: "",
  phone: "",
};
const Field = ({ label, error, rightIcon, ...props }: any) => (
  <div>
    <Label>{label}</Label>
    <div className="relative">
      <Input
        {...props}
        className={`${error ? "border-destructive focus-visible:ring-destructive" : ""} ${rightIcon ? "pr-9" : ""}`}
      />
      {rightIcon && (
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
          {rightIcon}
        </div>
      )}
    </div>
    {error && <p className="text-xs text-destructive mt-1">{error}</p>}
  </div>
);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isValidEmail = (email: string) => !email || EMAIL_RE.test(email);

type WearDraft = {
  type: "wear";
  client: PersonDraft;
  items: PosPickedItem[];
  zoneId: string;
  address: string;
  wearPayment: {
    paymentStatus: "awaiting_payment" | "partial_payment" | "paid";
    amountPaid: string;
    reference: string;
    notes: string;
  };
};

type BookingDraft = {
  type: "stay" | "ride";
  includeBooking: boolean;
  client: PersonDraft;
  host: PersonDraft;
  booking: {
    startDate: string;
    endDate: string;
    baseAmount: string;
    totalAmount: string;
    paymentStatus: "awaiting_payment" | "partial_payment" | "paid";
    amountPaid: string;
    numberOfGuests: string;
    reference: string;
    notes: string;
  };
};

export default function AdminPos({ users, stays, rides, onCreated }: Props) {
  const [, setLocation] = useLocation();
  const [type, setType] = useState<"stay" | "ride" | "wear" | "manual">("stay");
  const [includeBooking, setIncludeBooking] = useState(true);
  const [client, setClient] = useState<PersonDraft>({ ...emptyPerson });
  const [host, setHost] = useState<PersonDraft>({ ...emptyPerson });
  const [listingMode, setListingMode] = useState<"existing" | "new">(
    "existing"
  );
  const [listingId, setListingId] = useState("");
  const [listing, setListing] = useState({
    title: "",
    description: "",
    location: "",
    pricePerUnit: "",
    minimumBookingDays: "1",
    platformMarkup: "0",
    maxGuests: "1",
    bedrooms: "",
    bathrooms: "",
    make: "",
    model: "",
    year: "",
    vehicleType: "",
    numberOfSeats: "",
    photos: [] as string[],
  });
  const [booking, setBooking] = useState({
    startDate: "",
    endDate: "",
    baseAmount: "",
    totalAmount: "",
    paymentStatus: "awaiting_payment" as
      | "awaiting_payment"
      | "partial_payment"
      | "paid",
    amountPaid: "0",
    numberOfGuests: "1",
    reference: "",
    notes: "",
  });
  const [items, setItems] = useState<PosPickedItem[]>([]);
  const [zoneId, setZoneId] = useState("pickup");
  const [address, setAddress] = useState("");
  const [wearPayment, setWearPayment] = useState({
    paymentStatus: "awaiting_payment" as
      | "awaiting_payment"
      | "partial_payment"
      | "paid",
    amountPaid: "0",
    reference: "",
    notes: "",
  });
  const [draftReady, setDraftReady] = useState(false);
  const available = type === "stay" ? stays : type === "ride" ? rides : [];

  // Restore an in-progress draft (and merge whatever was just picked) after a round trip to the storefront.
  useEffect(() => {
    const {
      draft,
      item,
      listing: pickedListing,
    } = consumePosPickingResult<WearDraft | BookingDraft>();
    if (draft?.type === "wear") {
      setType("wear");
      setClient(draft.client);
      setZoneId(draft.zoneId);
      setAddress(draft.address);
      setWearPayment(draft.wearPayment);
      setItems(item ? [...draft.items, item] : draft.items);
    } else if (draft && (draft.type === "stay" || draft.type === "ride")) {
      setType(draft.type);
      setIncludeBooking(draft.includeBooking);
      setClient(draft.client);
      setHost(draft.host);
      setBooking(draft.booking);
      setListingMode("existing");
      if (pickedListing) applyListingPick(draft.type, pickedListing.listingId);
    } else if (item) {
      setType("wear");
      setItems(rows => [...rows, item]);
    } else if (pickedListing) {
      setType(pickedListing.type);
      setListingMode("existing");
      applyListingPick(pickedListing.type, pickedListing.listingId);
    } else {
      try {
        const saved = JSON.parse(
          localStorage.getItem("affix-admin-pos-draft-v1") || "null"
        );
        if (saved) {
          setType(saved.type ?? "stay");
          setIncludeBooking(saved.includeBooking ?? true);
          setClient(saved.client ?? { ...emptyPerson });
          setHost(saved.host ?? { ...emptyPerson });
          setListingMode(saved.listingMode ?? "existing");
          setListingId(saved.listingId ?? "");
          setListing(current => ({ ...current, ...(saved.listing ?? {}) }));
          setBooking(current => ({ ...current, ...(saved.booking ?? {}) }));
          setItems(saved.items ?? []);
          setZoneId(saved.zoneId ?? "pickup");
          setAddress(saved.address ?? "");
          setWearPayment(current => ({
            ...current,
            ...(saved.wearPayment ?? {}),
          }));
          toast.info("Your unfinished offline sale was restored.");
        }
      } catch {
        localStorage.removeItem("affix-admin-pos-draft-v1");
      }
    }
    setDraftReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!draftReady) return;
    const timer = window.setTimeout(() => {
      const hasContent = Boolean(
        client.name ||
          host.name ||
          listing.title ||
          listingId ||
          items.length ||
          booking.startDate ||
          address
      );
      if (!hasContent) {
        localStorage.removeItem("affix-admin-pos-draft-v1");
        return;
      }
      localStorage.setItem(
        "affix-admin-pos-draft-v1",
        JSON.stringify({
          type,
          includeBooking,
          client,
          host,
          listingMode,
          listingId,
          listing,
          booking,
          items,
          zoneId,
          address,
          wearPayment,
        })
      );
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    draftReady,
    type,
    includeBooking,
    client,
    host,
    listingMode,
    listingId,
    listing,
    booking,
    items,
    zoneId,
    address,
    wearPayment,
  ]);

  const selectPerson = (id: string, setter: (p: PersonDraft) => void) => {
    const u = users.find(x => String(x.id) === id);
    setter(
      u
        ? {
            existingUserId: id,
            name: u.name ?? "",
            email: u.email ?? "",
            phone: u.phone ?? "",
          }
        : { ...emptyPerson }
    );
  };
  const selectedListing = useMemo(
    () => available.find(x => String(x.id) === listingId),
    [available, listingId]
  );
  // Looks up the listing directly from the stays/rides props (not the `available` closure,
  // which can be stale right after setType) — used both for manual selection and for restoring
  // a pick made on the real Stays/Rides pages.
  const applyListingPick = (
    pickType: "stay" | "ride",
    pickedListingId: number
  ) => {
    const pool = pickType === "stay" ? stays : rides;
    setListingId(String(pickedListingId));
    const item = pool.find((x: any) => x.id === pickedListingId);
    if (!item) return;
    const owner = users.find(x => x.id === item.hostId);
    if (owner)
      setHost({
        existingUserId: String(owner.id),
        name: owner.name ?? "",
        email: owner.email ?? "",
        phone: owner.phone ?? "",
      });
    setListing(x => ({
      ...x,
      title: item.title ?? "",
      location: item.location ?? "",
      pricePerUnit: String(item.pricePerNight ?? item.pricePerDay ?? ""),
      platformMarkup: String(item.platformMarkup ?? 0),
      minimumBookingDays: String(item.minimumBookingDays ?? 1),
    }));
  };
  const chooseListing = (id: string) =>
    applyListingPick(type as "stay" | "ride", Number(id));

  const browseExistingListing = () => {
    startPosPicking({
      type: type as "stay" | "ride",
      includeBooking,
      client,
      host,
      booking,
    } satisfies BookingDraft);
    setLocation(type === "stay" ? "/stays" : "/rides");
  };

  const wearSubtotal = useMemo(
    () => items.reduce((sum, it) => sum + it.price * it.quantity, 0),
    [items]
  );
  const selectedZone =
    SHIPPING_ZONES.find(z => z.id === zoneId) ?? SHIPPING_ZONES[0];
  const { cost: shippingCost, freeShippingApplied } = resolveShippingCost(
    zoneId,
    wearSubtotal
  );
  const wearTotal = wearSubtotal + shippingCost;

  const browseRoyaleWear = () => {
    startPosPicking({
      type: "wear",
      client,
      items,
      zoneId,
      address,
      wearPayment,
    } satisfies WearDraft);
    setLocation("/apparel");
  };

  const [justSaved, setJustSaved] = useState<string | null>(null);

  const resetForm = () => {
    setClient({ ...emptyPerson });
    setHost({ ...emptyPerson });
    setIncludeBooking(true);
    setListingMode("existing");
    setListingId("");
    setListing({
      title: "",
      description: "",
      location: "",
      pricePerUnit: "",
      minimumBookingDays: "1",
      platformMarkup: "0",
      maxGuests: "1",
      bedrooms: "",
      bathrooms: "",
      make: "",
      model: "",
      year: "",
      vehicleType: "",
      numberOfSeats: "",
      photos: [],
    });
    setBooking({
      startDate: "",
      endDate: "",
      baseAmount: "",
      totalAmount: "",
      paymentStatus: "awaiting_payment",
      amountPaid: "0",
      numberOfGuests: "1",
      reference: "",
      notes: "",
    });
    setItems([]);
    setZoneId("pickup");
    setAddress("");
    setWearPayment({
      paymentStatus: "awaiting_payment",
      amountPaid: "0",
      reference: "",
      notes: "",
    });
  };

  const createBooking = trpc.admin.createOfflineBooking.useMutation({
    onSuccess: r => {
      const msg = r.bookingId
        ? `Saved! Offline booking #${r.bookingId} recorded; ${r.emailsSent}/2 emails and ${r.whatsappsSent}/${r.whatsappsAttempted} WhatsApp messages sent.`
        : `Saved! Host & listing #${r.listingId} recorded; ${r.emailsSent ? "email sent" : "email failed"}; ${r.whatsappsSent}/${r.whatsappsAttempted} WhatsApp messages sent.`;
      toast.success(msg);
      setJustSaved(msg);
      resetForm();
      onCreated();
    },
    onError: e => toast.error(e.message),
  });
  const createOrder = trpc.admin.createOfflineOrder.useMutation({
    onSuccess: r => {
      const msg = `Saved! Offline order #${r.orderId} recorded${r.emailSent ? "; email sent" : "; email failed"}; ${r.whatsappsSent}/${r.whatsappsAttempted} WhatsApp messages sent.`;
      toast.success(msg);
      setJustSaved(msg);
      resetForm();
      onCreated();
    },
    onError: e => toast.error(e.message),
  });
  const isPending = createBooking.isPending || createOrder.isPending;

  const validatePerson = (p: PersonDraft, label: string) => {
    if (!p.name.trim() || !p.email.trim() || !p.phone.trim()) {
      toast.error(`Fill in the ${label}'s name, email, and phone.`);
      return false;
    }
    if (!isValidEmail(p.email)) {
      toast.error(`Enter a valid email address for the ${label}.`);
      return false;
    }
    return true;
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (type === "manual") return;
    if (type === "wear") {
      if (!validatePerson(client, "client")) return;
      if (items.length === 0) {
        toast.error("Add at least one item from Royale Wear first.");
        return;
      }
      createOrder.mutate({
        client: {
          existingUserId: client.existingUserId
            ? Number(client.existingUserId)
            : undefined,
          name: client.name,
          email: client.email,
          phone: client.phone,
        },
        items: items.map(it => ({
          productId: it.productId,
          quantity: it.quantity,
          size: it.size || undefined,
          color: it.color || undefined,
        })),
        shipping: {
          address:
            selectedZone.type === "pickup" ? "In Store Pick Up" : address,
          method: selectedZone.label,
          cost: shippingCost,
        },
        payment: {
          paymentStatus: wearPayment.paymentStatus,
          amountPaid: Number(wearPayment.amountPaid),
          reference: wearPayment.reference || undefined,
          notes: wearPayment.notes || undefined,
        },
      });
      return;
    }
    if (!validatePerson(host, "host")) return;
    if (includeBooking) {
      if (!validatePerson(client, "client")) return;
      if (
        !booking.startDate ||
        !booking.endDate ||
        !booking.baseAmount ||
        !booking.totalAmount
      ) {
        toast.error("Fill in the booking dates and amounts first.");
        return;
      }
    }
    createBooking.mutate({
      type,
      client: includeBooking
        ? {
            existingUserId: client.existingUserId
              ? Number(client.existingUserId)
              : undefined,
            name: client.name,
            email: client.email,
            phone: client.phone,
          }
        : undefined,
      host: {
        existingUserId: host.existingUserId
          ? Number(host.existingUserId)
          : undefined,
        name: host.name,
        email: host.email,
        phone: host.phone,
      },
      listing: {
        existingListingId:
          listingMode === "existing" ? Number(listingId) : undefined,
        title: listing.title,
        description: listing.description || undefined,
        location: listing.location,
        photos: listing.photos,
        pricePerUnit: Number(listing.pricePerUnit),
        minimumBookingDays: Number(listing.minimumBookingDays),
        platformMarkup: Number(listing.platformMarkup),
        maxGuests: type === "stay" ? Number(listing.maxGuests) : undefined,
        bedrooms: listing.bedrooms ? Number(listing.bedrooms) : undefined,
        bathrooms: listing.bathrooms ? Number(listing.bathrooms) : undefined,
        make: listing.make || undefined,
        model: listing.model || undefined,
        year: listing.year ? Number(listing.year) : undefined,
        vehicleType: listing.vehicleType || undefined,
        numberOfSeats: listing.numberOfSeats
          ? Number(listing.numberOfSeats)
          : undefined,
      },
      booking: includeBooking
        ? {
            startDate: booking.startDate,
            endDate: booking.endDate,
            baseAmount: Number(booking.baseAmount),
            totalAmount: Number(booking.totalAmount),
            paymentStatus: booking.paymentStatus,
            amountPaid: Number(booking.amountPaid),
            numberOfGuests:
              type === "stay" ? Number(booking.numberOfGuests) : undefined,
            reference: booking.reference || undefined,
            notes: booking.notes || undefined,
          }
        : undefined,
    });
  };

  const person = (
    title: string,
    value: PersonDraft,
    setter: (p: PersonDraft) => void,
    role?: string
  ) => (
    <Card className="p-5 space-y-3">
      <h3 className="font-bold">{title}</h3>
      <div>
        <Label>Select existing {role}</Label>
        <SearchableSelect
          items={users.filter(
            u =>
              !role ||
              role === "client" ||
              u.role === "host" ||
              u.role === "admin"
          )}
          value={value.existingUserId}
          onChange={id => selectPerson(id, setter)}
          getValue={u => String(u.id)}
          getLabel={u => u.name || "(no name)"}
          getSubLabel={u => u.email}
          placeholder="Create new or search existing..."
          searchPlaceholder="Search by name or email..."
        />
      </div>
      <div className="grid md:grid-cols-3 gap-3">
        <Field
          label="Name"
          required
          value={value.name}
          onChange={(e: any) => setter({ ...value, name: e.target.value })}
        />
        <Field
          label="Email"
          type="email"
          required
          value={value.email}
          onChange={(e: any) => {
            const email = e.target.value;
            const match = email.trim()
              ? users.find(
                  u =>
                    (u.email || "").toLowerCase() === email.trim().toLowerCase()
                )
              : undefined;
            if (match) {
              // Typed an existing account's email — link to it instead of
              // creating a duplicate, and pull in their saved name/phone so
              // this form can't silently overwrite them.
              setter({
                existingUserId: String(match.id),
                name: match.name ?? "",
                email: match.email ?? email,
                phone: match.phone ?? "",
              });
            } else {
              setter({ ...value, email, existingUserId: "" });
            }
          }}
          error={
            value.email && !isValidEmail(value.email)
              ? "Enter a valid email address"
              : undefined
          }
          rightIcon={
            value.email ? (
              isValidEmail(value.email) ? (
                <Check className="w-4 h-4 text-green-600" />
              ) : (
                <span className="block w-2.5 h-2.5 rounded-full bg-red-500" />
              )
            ) : undefined
          }
        />
        <Field
          label="Phone"
          required
          value={value.phone}
          onChange={(e: any) => setter({ ...value, phone: e.target.value })}
          placeholder="Country code required, e.g. +254 712 345 678"
        />
      </div>
      {value.existingUserId && (
        <p className="text-xs text-green-700 flex items-center gap-1">
          <Check className="w-3.5 h-3.5" />
          Matched an existing account — using their saved details instead of
          creating a new one.
        </p>
      )}
    </Card>
  );

  const paymentNote =
    "Awaiting-payment records remain unconfirmed. Partial and fully paid records are confirmed automatically.";
  // `variant="outline"` can win the generated CSS order on touch breakpoints.
  // Important utilities keep the selected state visible on mobile and desktop.
  const selectedClass =
    "!bg-accent hover:!bg-accent/90 !text-white !border-accent shadow-sm";

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold">Offline Sales POS</h2>
        <p className="text-muted-foreground">
          Onboard clients (and hosts, for stay/ride) and record a confirmed
          offline sale.
        </p>
      </div>
      {justSaved && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>✅ {justSaved} Ready for the next one.</span>
          <button
            type="button"
            className="text-green-700 hover:text-green-900 font-semibold"
            onClick={() => setJustSaved(null)}
          >
            Dismiss
          </button>
        </div>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(["stay", "ride", "wear", "manual"] as const).map(v => (
          <Button
            key={v}
            type="button"
            variant="outline"
            className={`min-w-0 px-2 text-xs sm:text-sm ${type === v ? selectedClass : ""}`}
            onClick={() => {
              setType(v);
              setListingId("");
            }}
          >
            {v === "stay"
              ? "Stay booking"
              : v === "ride"
                ? "Ride booking"
                : v === "wear" ? "Wear order" : "Manual services"}
          </Button>
        ))}
      </div>

      {(type === "stay" || type === "ride") && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={includeBooking ? selectedClass : undefined}
            onClick={() => setIncludeBooking(true)}
          >
            Host + client + booking
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={!includeBooking ? selectedClass : undefined}
            onClick={() => setIncludeBooking(false)}
          >
            Host + listing only (no client yet)
          </Button>
        </div>
      )}

      {type === "manual" && <ManualBookingForm onCreated={onCreated} />}
      {(type === "wear" || ((type === "stay" || type === "ride") && includeBooking)) &&
        person("Client", client, setClient, "client")}
      {(type === "stay" || type === "ride") && person("Host", host, setHost, "host")}

      {(type === "stay" || type === "ride") && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold">Listing</h3>
              {listingMode === "new" && (
                <p className="text-xs text-muted-foreground">
                  Leave details blank if unknown — the host completes them later
                  from their own Add Listing form, where every field is required
                  before it goes live.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className={
                  listingMode === "existing" ? selectedClass : undefined
                }
                onClick={() => setListingMode("existing")}
              >
                Existing
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className={listingMode === "new" ? selectedClass : undefined}
                onClick={() => setListingMode("new")}
              >
                Create new
              </Button>
            </div>
          </div>
          {listingMode === "existing" && (
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <Label>Select listing</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={`${selectedClass} w-full sm:w-auto whitespace-normal h-auto min-h-9`}
                  onClick={browseExistingListing}
                >
                  Browse {type === "stay" ? "Stays" : "Rides"} to add listing
                </Button>
              </div>
              <SearchableSelect
                items={available}
                value={listingId}
                onChange={chooseListing}
                getValue={x => String(x.id)}
                getLabel={x => x.title}
                getSubLabel={x => x.location}
                placeholder="Search listings..."
                searchPlaceholder="Search by title or location..."
              />
            </div>
          )}
          {(listingMode === "new" || selectedListing) && (
            <>
              <div className="grid md:grid-cols-2 gap-3">
                <Field
                  label="Title (optional — host can fill in later)"
                  value={listing.title}
                  onChange={(e: any) =>
                    setListing({ ...listing, title: e.target.value })
                  }
                />
                <Field
                  label="Location (optional — host can fill in later)"
                  value={listing.location}
                  onChange={(e: any) =>
                    setListing({ ...listing, location: e.target.value })
                  }
                />
                <Field
                  label={`${type === "stay" ? "Host payout per night" : "Host payout per day"} (optional)`}
                  type="number"
                  min="1"
                  value={listing.pricePerUnit}
                  onChange={(e: any) =>
                    setListing({ ...listing, pricePerUnit: e.target.value })
                  }
                />
                <p className="md:col-span-2 -mt-2 text-xs text-muted-foreground">
                  This is the payout amount. A 10% commission will be added to the client price.
                </p>
                <Field
                  label="Admin markup"
                  type="number"
                  min="0"
                  required
                  value={listing.platformMarkup}
                  onChange={(e: any) =>
                    setListing({ ...listing, platformMarkup: e.target.value })
                  }
                />
              </div>
              {listingMode === "new" && (
                <>
                  <Textarea
                    placeholder="Listing description"
                    value={listing.description}
                    onChange={e =>
                      setListing({ ...listing, description: e.target.value })
                    }
                  />
                  {type === "stay" ? (
                    <div className="grid md:grid-cols-3 gap-3">
                      <Field
                        label="Maximum guests"
                        type="number"
                        min="1"
                        value={listing.maxGuests}
                        onChange={(e: any) =>
                          setListing({ ...listing, maxGuests: e.target.value })
                        }
                      />
                      <Field
                        label="Bedrooms"
                        type="number"
                        min="0"
                        value={listing.bedrooms}
                        onChange={(e: any) =>
                          setListing({ ...listing, bedrooms: e.target.value })
                        }
                      />
                      <Field
                        label="Bathrooms"
                        type="number"
                        min="0"
                        value={listing.bathrooms}
                        onChange={(e: any) =>
                          setListing({ ...listing, bathrooms: e.target.value })
                        }
                      />
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-4 gap-3">
                      <Field
                        label="Make (optional)"
                        value={listing.make}
                        onChange={(e: any) =>
                          setListing({ ...listing, make: e.target.value })
                        }
                      />
                      <Field
                        label="Model (optional)"
                        value={listing.model}
                        onChange={(e: any) =>
                          setListing({ ...listing, model: e.target.value })
                        }
                      />
                      <Field
                        label="Year (optional)"
                        type="number"
                        value={listing.year}
                        onChange={(e: any) =>
                          setListing({ ...listing, year: e.target.value })
                        }
                      />
                      <Field
                        label="Seats"
                        type="number"
                        value={listing.numberOfSeats}
                        onChange={(e: any) =>
                          setListing({
                            ...listing,
                            numberOfSeats: e.target.value,
                          })
                        }
                      />
                    </div>
                  )}
                  <ImageUploader
                    value={listing.photos}
                    onChange={photos => setListing({ ...listing, photos })}
                    maxImages={50}
                    label="Listing Photos"
                  />
                </>
              )}
            </>
          )}
        </Card>
      )}

      {type === "wear" && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">Items</h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={selectedClass}
              onClick={browseRoyaleWear}
            >
              Browse Royale Wear to add item
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Royale Wear orders can only use existing listings — browse the real
            storefront and use "Add Item" on a product; new products can't be
            created from here.
          </p>
          {items.length === 0 && (
            <p className="text-sm text-muted-foreground italic">
              No items added yet.
            </p>
          )}
          {items.map((it, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 border-b pb-3 last:border-b-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="font-medium truncate">
                  {it.name}
                  {it.size ? ` (${it.size})` : ""}
                  {it.color ? ` · ${it.color}` : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {it.quantity} × KSh {it.price.toLocaleString()} = KSh{" "}
                  {(it.price * it.quantity).toLocaleString()}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setItems(rows => rows.filter((_, i) => i !== idx))
                }
              >
                Remove
              </Button>
            </div>
          ))}
          <div className="grid md:grid-cols-2 gap-3 pt-2 border-t">
            <div>
              <Label>Shipping method</Label>
              <select
                className="w-full h-10 rounded-md border bg-background px-3"
                value={zoneId}
                onChange={e => setZoneId(e.target.value)}
              >
                {SHIPPING_ZONES.map(z => (
                  <option key={z.id} value={z.id}>
                    {z.label} {z.cost > 0 ? `— KSh ${z.cost}` : "— Free"}
                  </option>
                ))}
              </select>
            </div>
            {selectedZone.type === "delivery" && (
              <Field
                label="Delivery address"
                required
                value={address}
                onChange={(e: any) => setAddress(e.target.value)}
              />
            )}
          </div>
          <div className="text-sm text-right space-y-1">
            <p className="text-muted-foreground">
              Subtotal: KSh {wearSubtotal.toLocaleString()}
            </p>
            <p className="text-muted-foreground">
              Shipping:{" "}
              {freeShippingApplied ? (
                <span className="text-green-700 font-medium">
                  Free (orders KSh 21,000+)
                </span>
              ) : (
                `KSh ${shippingCost.toLocaleString()}`
              )}
            </p>
            <p className="font-bold text-lg">
              Total: KSh {wearTotal.toLocaleString()}
            </p>
          </div>
        </Card>
      )}

      {type === "manual" ? null : type === "wear" ? (
        <Card className="p-5 space-y-4">
          <h3 className="font-bold">Payment</h3>
          <div className="grid md:grid-cols-3 gap-3">
            <div>
              <Label>Payment status</Label>
              <select
                className="w-full h-10 rounded-md border bg-background px-3"
                value={wearPayment.paymentStatus}
                onChange={e => {
                  const paymentStatus = e.target
                    .value as typeof wearPayment.paymentStatus;
                  setWearPayment({
                    ...wearPayment,
                    paymentStatus,
                    amountPaid:
                      paymentStatus === "paid" ? String(wearTotal) : "0",
                  });
                }}
              >
                <option value="awaiting_payment">Awaiting payment</option>
                <option value="partial_payment">Partial payment</option>
                <option value="paid">Paid</option>
              </select>
            </div>
            <Field
              label="Amount paid"
              type="number"
              min="0"
              max={wearTotal || undefined}
              required
              value={wearPayment.amountPaid}
              onChange={(e: any) =>
                setWearPayment({ ...wearPayment, amountPaid: e.target.value })
              }
            />
            <Field
              label="Offline reference"
              value={wearPayment.reference}
              onChange={(e: any) =>
                setWearPayment({ ...wearPayment, reference: e.target.value })
              }
            />
          </div>
          <p className="text-xs text-muted-foreground">{paymentNote}</p>
          <Textarea
            placeholder="Order notes"
            value={wearPayment.notes}
            onChange={e =>
              setWearPayment({ ...wearPayment, notes: e.target.value })
            }
          />
        </Card>
      ) : includeBooking ? (
        <Card className="p-5 space-y-4">
          <h3 className="font-bold">Booking and payment</h3>
          <div className="grid md:grid-cols-3 gap-3">
            <Field
              label="Start date"
              type="date"
              required
              value={booking.startDate}
              onChange={(e: any) =>
                setBooking({ ...booking, startDate: e.target.value })
              }
            />
            <Field
              label="End date"
              type="date"
              required
              value={booking.endDate}
              onChange={(e: any) =>
                setBooking({ ...booking, endDate: e.target.value })
              }
            />
            {type === "stay" && (
              <Field
                label="Guests"
                type="number"
                min="1"
                required
                value={booking.numberOfGuests}
                onChange={(e: any) =>
                  setBooking({ ...booking, numberOfGuests: e.target.value })
                }
              />
            )}
            <Field
              label="Host/base amount"
              type="number"
              min="0"
              required
              value={booking.baseAmount}
              onChange={(e: any) =>
                setBooking({ ...booking, baseAmount: e.target.value })
              }
            />
            <Field
              label="Client total amount"
              type="number"
              min="1"
              required
              value={booking.totalAmount}
              onChange={(e: any) =>
                setBooking({ ...booking, totalAmount: e.target.value })
              }
            />
            <div>
              <Label>Payment status</Label>
              <select
                className="w-full h-10 rounded-md border bg-background px-3"
                value={booking.paymentStatus}
                onChange={e => {
                  const paymentStatus = e.target
                    .value as typeof booking.paymentStatus;
                  setBooking({
                    ...booking,
                    paymentStatus,
                    amountPaid:
                      paymentStatus === "paid" ? booking.totalAmount : "0",
                  });
                }}
              >
                <option value="awaiting_payment">Awaiting payment</option>
                <option value="partial_payment">Partial payment</option>
                <option value="paid">Paid</option>
              </select>
            </div>
            <Field
              label="Amount paid"
              type="number"
              min="0"
              max={booking.totalAmount || undefined}
              required
              value={booking.amountPaid}
              onChange={(e: any) =>
                setBooking({ ...booking, amountPaid: e.target.value })
              }
            />
            <Field
              label="Offline reference"
              value={booking.reference}
              onChange={(e: any) =>
                setBooking({ ...booking, reference: e.target.value })
              }
            />
          </div>
          <p className="text-xs text-muted-foreground">{paymentNote}</p>
          <Textarea
            placeholder="Booking notes"
            value={booking.notes}
            onChange={e => setBooking({ ...booking, notes: e.target.value })}
          />
        </Card>
      ) : null}

      {type !== "manual" && <Button
        size="lg"
        type="submit"
        disabled={isPending}
        className="bg-accent hover:bg-accent/90 text-white"
      >
        {isPending
          ? "Recording and sending emails…"
          : type !== "wear" && !includeBooking
            ? "Add host & listing"
            : "Record offline sale"}
      </Button>}
    </form>
  );
}
